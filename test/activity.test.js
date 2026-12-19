const test = require('node:test');
const assert = require('node:assert/strict');
const { createActivity } = require('../services/activity');
const tick = () => new Promise(resolve => setImmediate(resolve));

test('activity shares requests, filters projects and expires stale data', async () => {
  let time = 0;
  let calls = 0;
  const activity = createActivity(async () => {
    if (++calls > 1) throw new Error('offline');
    return { ok: true, json: async () => ['other', 'hidden', 'visible'].map(name =>
      ({ name, pushed_at: '2026-01-01T01:00:00Z' })) };
  }, () => time);
  const github = 'https://github.com/owner';
  const data = { contact: { github }, projects: [
    { title: 'Hidden', repository: github + '/hidden', hidden: true },
    { title: 'Visible', repository: github + '/Visible' },
  ] };
  assert.equal(activity(data, true), null);
  assert.equal(calls, 0);
  assert.equal(activity(data), null);
  assert.equal(activity(data), null);
  await tick();
  assert.equal(activity(data).title, 'Visible');
  assert.equal(calls, 1);
  time += 16 * 60_000;
  assert.equal(activity(data).date, '1 Jan 2026');
  await tick();
  assert.equal(calls, 2);
  assert.equal(activity(data, true).title, 'Visible');
  time += 86400000;
  assert.equal(activity(data), null);
});
