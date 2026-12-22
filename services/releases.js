const { validate } = require('./storage');
const { saveDraft } = require('./editor');
const loadContent = require('./content');
const createPages = require('../routes/pages');
const { isDeepStrictEqual } = require('node:util');

function changes(data, live) {
  return Object.keys({ ...live, ...data }).filter(key => !key.startsWith('_') && !isDeepStrictEqual(live[key], data[key]));
}

async function current(collection) {
  return await collection.findOne({ _id: 'draft' }) ?? collection.findOne({ _id: 'published' });
}

function revisionOf(data) {
  return data._id === 'draft' ? data.__v : 0;
}

async function publish(config, revision) {
  const { client, portfolios } = config;
  const session = client.startSession();
  try {
    const published = await session.withTransaction(async () => {
      const draft = await portfolios.findOne({ _id: 'draft', __v: revision }, { session });
      if (!draft) return null;
      const live = await portfolios.findOne({ _id: 'published' }, { session });
      if (!changes(draft, live).length) return null;
      const version = live.__v ?? 0;
      const today = new Date().toISOString().slice(0, 10);
      for (const post of draft.writeups || []) {
        const previous = live.writeups?.find(item => item.slug === post.slug);
        if (post.visibility === 'listed' && !post.publishedOn && previous?.visibility !== 'listed') {
          post.publishedOn = previous?.publishedOn || today;
        }
      }
      const next = await validate({ ...draft, _id: 'published', __v: version + 1 });
      await portfolios.insertOne({ ...live, _id: 'release-' + version, archivedAt: new Date() }, { session });
      await portfolios.replaceOne({ _id: 'published' }, next, { session });
      await portfolios.replaceOne({ _id: 'draft' }, { ...draft, __v: revision + 1 }, { session });
      return next;
    });
    if (published) await config.refresh(published);
    return Boolean(published);
  } finally {
    await session.endSession();
  }
}

function changeProject(projects, slug, action, confirm) {
  const i = projects.findIndex(p => p.slug === slug);
  if (i < 0) return false;
  if (action === 'visibility') projects[i].hidden = !projects[i].hidden;
  else if (action === 'delete' && confirm === slug && projects.length > 1) projects.splice(i, 1);
  else if (action === 'up' && i > 0) projects.splice(i - 1, 0, projects.splice(i, 1)[0]);
  else if (action === 'down' && i < projects.length - 1) projects.splice(i + 1, 0, projects.splice(i, 1)[0]);
  else return false;
  return true;
}

module.exports = function releases(router, config) {
  const { portfolios } = config;
  const conflict = res => res.status(409).send('The draft changed. Reopen the review page and try again.');
  router.use('/preview', async (req, res, next) => {
    const data = await validate(await current(portfolios));
    const pages = createPages(await loadContent(data, true));
    pages(req, res, next);
  });
  router.get(['/', '/release', '/projects', '/writeups', '/images', '/resume', '/history'], async (req, res) => {
    const panel = req.path.split('/')[1] || 'overview';
    const data = await current(portfolios);
    const live = revisionOf(data) && ['overview', 'release'].includes(panel)
      ? await portfolios.findOne({ _id: 'published' }) : data;
    const history = panel === 'history' ? await portfolios.find({ _id: /^release-/ }, { projection: { archivedAt: 1 } })
      .sort({ archivedAt: -1 }).limit(20).toArray() : [];
    res.render('release', {
      panel, data, history, changed: changes(data, live), revision: revisionOf(data), csrf: req.session.csrf, result: req.query.result,
    });
  });
  router.post('/release', async (req, res) => {
    const { action, slug, confirm, version } = req.body;
    let data = await current(portfolios);
    const revision = revisionOf(data);
    if (req.body.revision !== String(revision)) return conflict(res);
    if (action === 'publish') {
      if (!revision || confirm !== 'publish') return res.sendStatus(400);
      if (!await publish(config, revision)) return conflict(res);
      return res.redirect(303, '/admin/release?result=published');
    }
    if (action === 'restore') {
      if (confirm !== 'restore' || typeof version !== 'string' || !/^release-\d+$/.test(version)) return res.sendStatus(400);
      data = await portfolios.findOne({ _id: version }, { projection: { archivedAt: 0 } });
      if (!data) return res.sendStatus(404);
    } else if (!changeProject(data.projects, slug, action, confirm)) {
      return res.status(400).send('Check the project and confirmation. Keep at least one project.');
    }
    const doc = await validate({ ...data, _id: 'draft', __v: revision + 1 });
    if (!await saveDraft(portfolios, doc, revision)) return conflict(res);
    res.redirect(303, action === 'restore' ? '/admin/release?result=saved' : '/admin/projects?result=saved');
  });
};
module.exports.current = current;
module.exports.revisionOf = revisionOf;
module.exports.publish = publish;
module.exports.changeProject = changeProject;
