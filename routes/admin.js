const express = require('express');
const session = require('express-session');
const { rateLimit } = require('express-rate-limit');
const { randomBytes } = require('node:crypto');
const { promisify } = require('node:util');

module.exports = function createAdmin(config) {
  const router = express.Router();
  router.use((request, response, next) => {
    response.set({
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
      'Referrer-Policy': 'no-referrer',
    });
    if (!config) return response.status(503).render('admin', { state: 'disabled' });
    next();
  });
  if (!config) return router;

  const name = 'portfolio.admin';
  const cookie = { path: '/admin', secure: config.production, httpOnly: true, sameSite: 'lax' };
  router.use(session({
    name, store: config.store, secret: config.secret,
    resave: false, saveUninitialized: false,
    cookie: { ...cookie, maxAge: 30 * 60 * 1000 },
  }));

  const limit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false });
  router.get('/login', (request, response) => {
    response.render('admin', { state: 'login' });
  });
  router.get('/auth/google', limit, async (request, response) => {
    const { url, pending } = await config.authorization();
    request.session.pending = pending;
    await promisify(request.session.save).call(request.session);
    response.redirect(url);
  });
  router.get('/auth/google/callback', limit, async (request, response) => {
    const pending = request.session.pending;
    const { state, code } = request.query;
    if (!pending || pending.expires <= Date.now() || pending.state !== state ||
        typeof code !== 'string' || !code) {
      return response.status(403).render('admin', { state: 'denied' });
    }
    delete request.session.pending;
    await promisify(request.session.save).call(request.session);
    const subject = await config.verify(code, pending).catch(() => null);
    if (!subject) return response.status(403).render('admin', { state: 'denied' });

    await promisify(request.session.regenerate).call(request.session);
    request.session.subject = subject;
    request.session.csrf = randomBytes(32).toString('hex');
    await promisify(request.session.save).call(request.session);
    response.redirect('/admin');
  });

  router.use(express.urlencoded({ extended: false, limit: '512kb' }));
  router.use(async (request, response, next) => {
    const { subject } = request.session;
    if (!subject || !await config.isOwner(subject)) return response.redirect(303, '/admin/login');
    next();
  });
  router.post(['/image', '/resume'], express.raw({ type: 'multipart/form-data', limit: '4200kb' }), async (req, res, next) => {
    if (!Buffer.isBuffer(req.body)) return res.sendStatus(415);
    try {
      const form = await new Response(req.body, { headers: { 'Content-Type': req.get('Content-Type') } }).formData();
      req.body = Object.fromEntries(form);
    } catch {
      return res.sendStatus(400);
    }
    next();
  });
  router.use((request, response, next) => {
    const { csrf } = request.session;
    if (!['GET', 'HEAD'].includes(request.method) && (!csrf || request.body?.csrf !== csrf)) {
      return response.sendStatus(403);
    }
    next();
  });

  const edit = require('../services/editor')(config.portfolios);
  if (config.analytics) router.get('/analytics', config.analytics);
  require('../services/media').register(router, config);
  require('../services/releases')(router, config);
  router.get(['/', '/edit/:section'], edit);
  router.post('/edit/:section', edit);
  router.post('/logout', async (request, response) => {
    await promisify(request.session.destroy).call(request.session);
    response.clearCookie(name, cookie);
    response.redirect(303, '/admin/login');
  });
  router.use((request, response) => response.sendStatus(404));
  return router;
};
