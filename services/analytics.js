const express = require('express');
const { rateLimit } = require('express-rate-limit');

function counters(body, pages) {
  if (!body || typeof body.path !== 'string') return null;
  const page = pages.find(p => p.path === body.path);
  if (!page) return null;
  const home = ['/', '/cybersecurity'].includes(page.path);
  if (home && ['contact', 'resume'].includes(body.event)) return { [body.event]: 1 };
  if (body.event === 'open' && (home || page.path === '/blockchain') &&
      typeof body.slug === 'string' && pages.some(p => p.path === '/projects/' + body.slug)) {
    return { ['open_' + body.slug]: 1 };
  }
  if (body.event !== 'view' || !['mobile', 'tablet', 'desktop'].includes(body.device)) return null;
  const counts = { views: 1, [body.device]: 1 };
  if (home) counts[page.side] = 1;
  if (page.path.startsWith('/projects/')) counts['project_' + page.key] = 1;
  if (page.path.startsWith('/writeups/')) counts['article_' + page.path.slice(10)] = 1;
  if (body.firstDay === true) counts.dailyVisitors = 1;
  if (body.firstMonth === true) counts.monthlyVisitors = 1;
  if (body.first === true) counts.visitors = 1;
  return counts;
}

function summarize(rows, pages, period, today) {
  const totals = Object.create(null);
  const month = today.slice(0, 7);
  const monthly = new Map();
  for (const row of rows) {
    const key = row._id.slice(0, 7);
    monthly.set(key, (monthly.get(key) || 0) + (row.views || 0));
    if ((period === 'today' && row._id !== today) || (period === 'month' && key !== month)) continue;
    for (const [name, n] of Object.entries(row)) {
      if (typeof n === 'number') totals[name] = (totals[name] || 0) + n;
    }
  }
  const visitors = totals[{ today: 'dailyVisitors', month: 'monthlyVisitors', all: 'visitors' }[period]] || 0;
  function ranking(prefix, path) {
    return pages.filter(p => p.path.startsWith(path)).map(p => ({
      title: p.title, count: totals[prefix + p.path.slice(path.length)] || 0,
    })).filter(p => p.count).sort((a, b) => b.count - a.count).slice(0, 5);
  }
  const daily = Array.from({ length: 7 }, (_, i) => {
    const day = new Date(Date.parse(today) - i * 86400000).toISOString().slice(0, 10);
    return [day, rows.find(row => row._id === day)?.views || 0];
  });
  return { totals, visitors, daily, monthly: [...monthly].sort(([a], [b]) => b.localeCompare(a)).slice(0, 6),
    projects: ranking('project_', '/projects/'), opens: ranking('open_', '/projects/'),
    articles: ranking('article_', '/writeups/') };
}

function analytics(collection, getSite, clock = () => new Date()) {
  const local = new Map();
  const day = () => clock().toISOString().slice(0, 10);
  const record = [
    rateLimit({ windowMs: 60000, limit: 90, standardHeaders: true, legacyHeaders: false }),
    express.json({ limit: '1kb' }),
    async (req, res) => {
      const site = getSite();
      if (req.get('sec-fetch-site') !== 'same-origin' || (site.published && req.get('origin') !== site.origin)) {
        return res.sendStatus(403);
      }
      const inc = counters(req.body, site.pages);
      if (!inc) return res.sendStatus(400);
      const _id = day();
      if (collection) {
        await collection.updateOne({ _id }, { $inc: inc }, { upsert: true });
      } else {
        const row = local.get(_id) || { _id };
        for (const key of Object.keys(inc)) row[key] = (row[key] || 0) + 1;
        local.set(_id, row);
      }
      res.sendStatus(204);
    },
  ];
  async function dashboard(req, res) {
    const period = ['today', 'month', 'all'].includes(req.query.period) ? req.query.period : 'month';
    const rows = collection ? await collection.find({}).toArray() : [...local.values()];
    res.render('analytics', { ...summarize(rows, getSite().pages, period, day()), period,
      persistent: Boolean(collection), csrf: req.session.csrf });
  }
  return { record, dashboard };
}

module.exports = { analytics, counters, summarize };
