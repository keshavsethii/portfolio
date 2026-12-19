const test = require('node:test');
const assert = require('node:assert/strict');
const ejs = require('ejs');
const editor = require('../services/editor');
const { readFiles } = require('../services/storage');

test('all editor forms save privately and reject stale or invalid changes', async () => {
  const published = await readFiles();
  const records = { published };
  const edit = editor({
    findOne: ({ _id }) => structuredClone(records[_id]),
    insertOne(doc) { records[doc._id] = doc; },
    replaceOne(filter, doc) {
      assert.equal(filter.__v, records.draft.__v);
      records[filter._id] = doc;
      return { matchedCount: 1 };
    },
  });
  const run = (section, body) => edit({
    params: { section }, method: body ? 'POST' : 'GET', query: {}, session: { csrf: 'test' }, body,
  }, {
    status(code) { this.code = code; return this; },
    send() { return this.code; },
    redirect(code) { return code; },
    async render(view, locals) {
      const html = await ejs.renderFile('views/' + view + '.ejs', locals);
      assert.match(html, /Save draft/);
      return this.code === 200 ? locals : this.code;
    },
  });
  for (const { id } of (await run()).pages) {
    const { page, revision } = await run(id);
    const body = { revision: String(revision) };
    for (const group of page.groups) {
      for (const field of group.fields) body[field.name] = field.value;
    }
    if (id === 'shared') body.g0_name = 'Draft name';
    if (id === 'new-writeup') Object.assign(body, {
      g0_slug: 'test-post', g0_title: 'Test note', g0_topic: 'Notes', g0_summary: 'Summary',
      g0_markdown: '<script>alert(1)</script>\n\n~~~js\nconst a = 1;\n~~~',
    });
    if (id === 'seo') Object.assign(body, { g0_title: 'My portfolio', g1_description: 'Security work' });
    if (id === 'project-acm-inventory') body.g0_seoTitle = 'Project metadata';
    if (id === 'new') Object.assign(body, {
      g0_slug: 'test-project', g0_title: 'Test', g0_type: 'App', g0_summary: 'Test app',
      g0_stack: 'Node', g0_repository: 'https://github.com/example/test', g0_markdown: 'Test',
    });
    if (id === 'contact') assert.equal(await run(id, { ...body, g0_github: 'javascript:void(0)' }), 422);
    if (id === 'cybersecurity') {
      const cert = page.groups.at(-1);
      for (const field of cert.fields) if (!field.optional) body[field.name] = 'Test';
    }
    assert.equal(await run(id, body), 303, id);
    assert.equal(await run(id, body), 409);
    assert.equal(records.draft.__v, revision + 1);
  }
  assert.equal(records.draft.profile.name, 'Draft name');
  const load = require('../services/content');
  assert.equal((await load(records.draft)).writeup('test-post'), null);
  const preview = await load(records.draft, true);
  const post = preview.writeup('test-post');
  assert.doesNotMatch(post.article, /<script>/);
  assert.match(post.article, /token keyword/);
  assert.doesNotMatch(require('../services/site')(preview).sitemap, /test-post/);
  const { page: postPage, revision } = await run('writeup-test-post');
  const update = Object.fromEntries(postPage.groups[0].fields.map(field => [field.name, field.value]));
  assert.equal(await run(postPage.id, { ...update, revision: String(revision), g0_visibility: 'listed' }), 303);
  const listed = await load(records.draft);
  assert.equal(listed.writeup('test-post').title, 'Test note');
  assert.match(require('../services/site')(listed).sitemap, /writeups\/test-post/);
  const site = require('../services/site')(await require('../services/content')(records.draft));
  assert.equal(site.metadata('/').title, 'My portfolio');
  assert.equal(site.metadata('/cybersecurity').description, 'Security work');
  assert.equal(site.metadata('/projects/acm-inventory').title, 'Project metadata');
  assert.equal(records.draft.projects.at(-1).slug, 'test-project');
  assert.equal(records.draft.certifications.cybersecurity.at(-1).issuer, 'Test');
  assert.deepEqual(records.published, await readFiles());
});
