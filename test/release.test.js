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

test('owner workflow keeps previews private and restores history to a draft', async () => {
  const docs = { published: await readFiles() };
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
  const review = await get('/admin/release');
  assert.equal(review.status, 200);
  const csrf = review.text.match(/name="csrf" value="([^"]+)"/)[1];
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
  assert.equal((await get('/admin/release')).status, 200);
  assert.equal((await submit({ action: 'restore', confirm: 'restore', version: 'release-0' })).status, 303);
  assert.equal(publicContent.caseStudy(slug), null);
  assert.equal((await get('/admin/preview/projects/' + slug)).status, 200);
  assert.equal((await submit({ action: 'publish', confirm: 'publish' })).status, 303);
  assert.ok(publicContent.caseStudy(slug));
  assert.equal((await get(path)).status, 404);
  assert.equal((await submit({ action: 'delete', slug, confirm: slug })).status, 303);
  assert.equal((await get('/admin/preview/projects/' + slug)).status, 404);
  assert.equal((await request(server, '/admin/logout', cookie, { csrf })).status, 303);
  assert.equal((await get('/admin/release')).status, 303);
});
