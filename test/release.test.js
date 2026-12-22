const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const http = require('node:http');
const { Duplex } = require('node:stream');
const sharp = require('sharp');
const { readFiles } = require('../services/storage');
const content = require('../services/content');
const createAdmin = require('../routes/admin');
const { serve } = require('../services/media');

// Exercise Express over an in-memory socket without binding a second port.
function request(server, path, cookie = '', body) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    const socket = new Duplex({
      read() {},
      write(chunk, encoding, done) { chunks.push(chunk); done(); },
    });
    socket.remoteAddress = '127.0.0.1';
    socket.on('error', reject);
    socket.on('finish', () => {
      const [headers, ...parts] = Buffer.concat(chunks).toString().split('\r\n\r\n');
      resolve({ status: Number(headers.split(' ')[1]), text: parts.join('\r\n\r\n'),
        cookie: headers.match(/set-cookie: ([^;]+)/i)?.[1] });
    });
    server.emit('connection', socket);
    const data = body?.bytes ?? Buffer.from(new URLSearchParams(body).toString());
    const type = body?.type ?? 'application/x-www-form-urlencoded';
    socket.push(Buffer.concat([Buffer.from([
      (body ? 'POST' : 'GET') + ' ' + path + ' HTTP/1.1', 'Host: localhost:3000',
      'Connection: close', 'Cookie: ' + cookie, 'Content-Type: ' + type,
      'Content-Length: ' + data.length, '', '',
    ].join('\r\n')), data]));
  });
}

test('contact only sends validated messages to the published address and throttles retries', async () => {
  const { contact, mailer } = require('../routes/contact');
  const app = express();
  const sent = [];
  assert.equal(mailer({}), null);
  app.use('/contact', contact(async msg => {
    if (sent.length) throw new Error('offline');
    sent.push(msg);
  }, () => 'owner@example.com'));
  const server = http.createServer(app);
  const submit = fields => request(server, '/contact', '', {
    type: 'application/json',
    bytes: Buffer.from(JSON.stringify({ name: 'Visitor', email: 'user@example.com',
      side: 'development', message: 'Hello', ...fields })),
  });
  assert.equal((await submit({ website: 'spam' })).status, 422);
  assert.equal((await submit({ email: 'a@example.com\nCc: other@example.com' })).status, 422);
  assert.equal((await submit({ message: '  ' })).status, 422);
  assert.equal((await submit({ to: 'other@example.com' })).status, 202);
  assert.equal(sent[0].to, 'owner@example.com');
  assert.equal(sent[0].replyTo, 'user@example.com');
  assert.equal((await submit({})).status, 502);
  assert.equal((await submit({})).status, 429);
});

test('owner workflow keeps previews private and restores history to a draft', async () => {
  const docs = { published: await readFiles() };
  docs.published.writeups = [
    { slug: 'listed', title: 'Listed', topic: 'Notes', summary: 'Summary', markdown: 'Text', visibility: 'listed' },
    { slug: 'private', title: 'Private', topic: 'Notes', summary: 'Summary', markdown: 'Text', visibility: 'private' },
  ];
  const images = new Map();
  let publicContent = await content(docs.published);
  const config = {
    secret: 'test-only-secret', production: false,
    async isOwner(subject) { return subject === 'owner'; },
    async authorization() { return { url: '/test', pending: { state: 'valid', expires: Date.now() + 60000 } }; },
    async verify() { return 'owner'; },
    client: { startSession: () => ({ withTransaction: fn => fn(), endSession() {} }) },
    async refresh(data) { publicContent = await content(data); },
    media: {
      updateOne({ _id }, update) { images.set(_id, { bytes: { buffer: update.$setOnInsert.bytes } }); },
      findOne({ _id }) { return images.get(_id); },
    },
    portfolios: {
      findOne({ _id, __v }, options) {
        const doc = structuredClone(docs[_id]);
        if (__v !== undefined && doc?.__v !== __v) return null;
        if (options?.projection?.archivedAt === 0) delete doc.archivedAt;
        return doc;
      },
      find: () => ({ sort: () => ({ limit: () => ({ toArray: () =>
        Object.values(docs).filter(d => d.archivedAt) }) }) }),
      insertOne(doc) { docs[doc._id] = doc; },
      replaceOne({ _id }, doc) { docs[_id] = doc; return { matchedCount: 1 }; },
      updateOne({ _id }) { docs[_id].__v++; },
    },
  };
  const app = express();
  app.set('view engine', 'ejs');
  app.locals.icons = {};
  app.use('/admin', createAdmin(config));
  app.get('/media/:id', serve(config.media, () => publicContent));
  const server = http.createServer(app);
  const login = await request(server, '/admin/auth/google');
  const { cookie } = await request(server, '/admin/auth/google/callback?state=valid&code=test', login.cookie);
  const get = path => request(server, path, cookie);
  const overview = await get('/admin');
  assert.match(overview.text, /<h1>Overview<\/h1>/);
  assert.doesNotMatch(overview.text, /Save draft|<textarea|name="revision"/);
  for (const panel of ['projects', 'writeups', 'images', 'resume', 'history']) {
    assert.equal((await get('/admin/' + panel)).status, 200);
  }
  const profile = await get('/admin/edit/shared');
  assert.match(profile.text, /shared\?group=0/);
  assert.doesNotMatch(profile.text, /Save draft|name="g0_name"/);
  const editing = await get('/admin/edit/shared?group=0');
  assert.match(editing.text, /name="g0_name"/);
  assert.doesNotMatch(editing.text, /name="g1_label"/);
  assert.equal((await get('/admin/edit/shared?group=99')).status, 404);
  assert.equal((await request(server, '/admin/analytics')).status, 303);
  assert.doesNotMatch((await get('/admin/preview/development')).text, /analytics\.js/);
  assert.equal((await request(server, '/admin/preview/writeups/private')).status, 303);
  assert.equal((await get('/admin/preview/writeups/private')).status, 200);
  assert.equal((await get('/admin/preview/writeups/listed')).status, 200);
  assert.match((await get('/admin/preview/cybersecurity')).text, /href="\/admin\/preview\/writeups\/listed"/);
  assert.doesNotMatch((await get('/admin/preview/development')).text, /#writeups/);
  assert.doesNotMatch((await get('/admin/preview/cybersecurity')).text, /writeups\/private/);
  assert.doesNotMatch((await get('/admin/preview/development')).text, /latest-card/);
  const home = (await get('/admin/preview/cybersecurity')).text;
  assert.match(home, /class="latest-card" href="\/admin\/preview\/writeups\/listed"/);
  assert.ok(home.indexOf('Latest writeups') < home.indexOf('id="about"'));
  assert.ok(home.includes('id="writeups"'));
  const review = await get('/admin/release');
  assert.equal(review.status, 200);
  const csrf = review.text.match(/name="csrf" value="([^"]+)"/)[1];
  assert.equal((await request(server, '/admin/edit/shared', cookie, { csrf, revision: '0' })).status, 400);
  assert.equal(docs.draft, undefined);
  const submit = fields => request(server, '/admin/release', cookie,
    { csrf, revision: String(docs.draft?.__v ?? 0), ...fields });
  assert.equal((await request(server, '/admin/preview/development')).status, 303);
  assert.equal((await submit({ csrf: 'bad' })).status, 403);
  const slug = docs.published.projects[0].slug;
  assert.equal((await submit({ slug, action: 'down' })).status, 303);
  assert.equal(docs.draft.projects[1].slug, slug);
  assert.equal((await submit({ slug, action: 'delete' })).status, 400);
  assert.equal((await submit({ slug, action: 'visibility' })).status, 303);
  assert.equal((await get('/admin/preview/projects/' + slug)).status, 404);
  assert.ok(publicContent.caseStudy(slug));
  const upload = async bytes => {
    const form = new FormData();
    form.set('csrf', csrf);
    form.set('target', 'profile');
    form.set('revision', String(docs.draft.__v));
    form.set('action', 'upload');
    form.set('image', new Blob([bytes], { type: 'image/png' }), 'test.png');
    const response = new Response(form);
    return request(server, '/admin/image', cookie, {
      type: response.headers.get('content-type'), bytes: Buffer.from(await response.arrayBuffer()),
    });
  };
  assert.equal((await upload('invalid')).status, 422);
  const png = await sharp({ create: { width: 20, height: 20, channels: 3, background: 'blue' } }).png().toBuffer();
  assert.equal((await upload(png)).status, 303);
  const uploadPdf = async bytes => {
    const form = new FormData();
    form.set('csrf', csrf);
    form.set('action', 'upload');
    form.set('revision', String(docs.draft.__v));
    form.set('pdf', new Blob([bytes], { type: 'application/pdf' }), 'resume.pdf');
    const response = new Response(form);
    return request(server, '/admin/resume', cookie, {
      type: response.headers.get('content-type'), bytes: Buffer.from(await response.arrayBuffer()),
    });
  };
  assert.equal((await uploadPdf(png)).status, 422);
  const pdf = await require('pdf-lib').PDFDocument.create();
  pdf.addPage();
  assert.equal((await uploadPdf(await pdf.save())).status, 303);
  const resume = docs.draft.background.resumePdf;
  assert.equal((await get(resume)).status, 404);
  assert.equal((await get('/admin/preview' + resume)).status, 200);
  assert.ok((await get('/admin/preview/development')).text.includes('/admin/preview' + resume));
  const path = docs.draft.profile.photo;
  assert.equal((await get(path)).status, 404);
  assert.equal((await get('/admin/preview' + path)).status, 200);
  for (const side of ['development', 'cybersecurity']) {
    const preview = await get('/admin/preview/' + side);
    assert.equal(preview.status, 200);
    assert.ok(preview.text.includes('href="/admin/preview/projects/'));
    assert.ok(preview.text.includes('action="/admin/preview/'));
  }
  assert.equal((await submit({ action: 'publish' })).status, 400);
  assert.equal((await submit({ action: 'publish', confirm: 'publish' })).status, 303);
  assert.equal(publicContent.caseStudy(slug), null);
  assert.equal((await get(path)).status, 200);
  assert.equal((await get(resume)).status, 200);
  assert.equal((await get('/admin/release')).status, 200);
  assert.equal((await submit({ action: 'restore', confirm: 'restore', version: 'release-0' })).status, 303);
  assert.equal(publicContent.caseStudy(slug), null);
  assert.equal((await get('/admin/preview/projects/' + slug)).status, 200);
  assert.equal((await submit({ action: 'publish', confirm: 'publish' })).status, 303);
  assert.ok(publicContent.caseStudy(slug));
  assert.equal((await get(path)).status, 404);
  assert.equal((await get(resume)).status, 404);
  assert.equal(publicContent.portfolioFor('development').resume, docs.published.background.resume);
  assert.equal((await submit({ action: 'delete', slug, confirm: slug })).status, 303);
  assert.equal((await get('/admin/preview/projects/' + slug)).status, 404);
  assert.equal((await request(server, '/admin/logout', cookie, { csrf })).status, 303);
  assert.equal((await get('/admin/release')).status, 303);
});

test('invalid sign-ins and revoked owner sessions cannot read or change drafts', async () => {
  const app = express();
  app.set('view engine', 'ejs');
  let allowed = true;
  let checks = 0;
  app.use('/admin', createAdmin({
    secret: 'isolated-test-session',
    analytics: require('../services/analytics').analytics(null, () => ({ pages: [] })).dashboard,
    async authorization() {
      return { url: '/test', pending: { state: 'expected', expires: Date.now() + 60000 } };
    },
    async verify(code) {
      checks++;
      return code === 'owner' ? 'owner' : null;
    },
    async isOwner(subject) { return allowed && subject === 'owner'; },
    portfolios: { findOne: async ({ _id }) => _id === 'published' ? readFiles() : null },
  }));
  const server = http.createServer(app);
  const start = () => request(server, '/admin/auth/google');
  const callback = (cookie, code, state = 'expected') =>
    request(server, '/admin/auth/google/callback?code=' + code + '&state=' + state, cookie);
  const pending = await start();
  assert.equal((await callback(pending.cookie, 'owner', 'wrong')).status, 403);
  assert.equal(checks, 0);
  assert.equal((await callback(pending.cookie, 'other')).status, 403);
  assert.equal((await callback(pending.cookie, 'owner')).status, 403);
  assert.equal(checks, 1);
  const login = await start();
  const { cookie } = await callback(login.cookie, 'owner');
  assert.notEqual(cookie, login.cookie);
  assert.equal((await request(server, '/admin', login.cookie)).status, 303);
  const editor = await request(server, '/admin', cookie);
  assert.equal(editor.status, 200);
  const analytics = await request(server, '/admin/analytics', cookie);
  assert.equal(analytics.status, 200);
  assert.match(analytics.text, /Visitor analytics/);
  const csrf = editor.text.match(/name="csrf" value="([^"]+)"/)[1];
  allowed = false;
  for (const path of ['/admin', '/admin/analytics', '/admin/preview/development', '/admin/preview/media/test', '/admin/release']) {
    assert.equal((await request(server, path, cookie)).status, 303);
  }
  for (const path of ['/admin/edit/shared', '/admin/resume', '/admin/image', '/admin/release']) {
    assert.equal((await request(server, path, cookie, { csrf })).status, 303);
  }
});
