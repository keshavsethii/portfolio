const { test } = require('node:test');
const assert = require('node:assert/strict');
const { counters, summarize, analytics } = require('../services/analytics');

const pages = [
  { path: '/', side: 'development' }, { path: '/cybersecurity', side: 'cybersecurity' },
  { path: '/projects/demo', title: 'Demo', key: 'demo' },
  { path: '/writeups/post', title: 'Post', key: 'writeup.post' },
];
test('analytics only increments approved counters for public paths', () => {
  const view = { path: '/', event: 'view', device: 'desktop', first: true, firstMonth: true, firstDay: true };
  assert.deepEqual(counters(view, pages), {
    views: 1, desktop: 1, development: 1, visitors: 1, monthlyVisitors: 1, dailyVisitors: 1,
  });
  assert.equal(counters({ ...view, path: '/admin/preview/development' }, pages), null);
  assert.equal(counters({ ...view, device: 'arbitrary' }, pages), null);
  assert.equal(counters({ ...view, event: 'open', slug: 'private' }, pages), null);
  assert.deepEqual(counters({ ...view, event: 'resume' }, pages), { resume: 1 });
  assert.deepEqual(counters({ ...view, event: 'contact' }, pages), { contact: 1 });
  assert.deepEqual(counters({ ...view, event: 'open', slug: 'demo' }, pages), { open_demo: 1 });
});

test('visitor estimates and rankings respect calendar boundaries', () => {
  const rows = [
    { _id: '2026-12-31', views: 5, visitors: 3, monthlyVisitors: 3 },
    { _id: '2027-01-01', views: 3, visitors: 1, monthlyVisitors: 2, dailyVisitors: 2 },
    { _id: '2027-01-02', views: 2, dailyVisitors: 1, article_post: 1, project_demo: 1 },
  ];
  const report = period => summarize(rows, pages, period, '2027-01-02');
  assert.equal(report('today').visitors, 1);
  assert.equal(report('month').visitors, 2);
  assert.equal(report('all').visitors, 4);
  assert.equal(report('month').totals.views, 5);
  assert.equal(report('month').projects[0].title, 'Demo');
  assert.equal(report('month').articles[0].title, 'Post');
  assert.deepEqual(report('all').daily[2], ['2026-12-31', 5]);
});

test('production writes one aggregate increment and rejects off-site submissions', async () => {
  const calls = [];
  const tracker = analytics({ updateOne: (...args) => calls.push(args) },
    () => ({ published: true, origin: 'https://example.org', pages }), () => new Date('2026-12-19'));
  const submit = origin => tracker.record.at(-1)({
    get: key => key === 'origin' ? origin : 'same-origin',
    body: { path: '/writeups/post', device: 'mobile', event: 'view', email: 'ignored' },
  }, { sendStatus() {} });
  await submit('https://other.example');
  await submit('https://example.org');
  assert.deepEqual(calls, [[{ _id: '2026-12-19' }, { $inc: { views: 1, mobile: 1, article_post: 1 } }, { upsert: true }]]);
});
