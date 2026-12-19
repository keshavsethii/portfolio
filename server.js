const express = require('express');
const path = require('node:path');
const fs = require('node:fs');
const helmet = require('helmet');
const compression = require('compression');
const loadContent = require('./services/content');
const createSite = require('./services/site');
const createPages = require('./routes/pages');
const createAdmin = require('./routes/admin');
const adminConfig = require('./services/admin');
const storage = require('./services/storage');

async function start() {
  const db = process.env.MONGODB_URI?.trim() ? await storage.openDatabase() : null;
  let content = await loadContent(db ? await storage.readPublished() : undefined);
  let site = createSite(content);
  let pages = createPages(content);
  require('./services/activity')(content);
  let version = -1;
  const cards = new Map();
  const app = express();
  const port = 3000;

  app.disable('x-powered-by');
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        'default-src': ["'self'"],
        'style-src': ["'self'"],
        'font-src': ["'self'"],
        'frame-ancestors': ["'none'"],
        'upgrade-insecure-requests': site.published ? [] : null,
      },
    },
    strictTransportSecurity: site.published ? { maxAge: 31536000, includeSubDomains: false } : false,
    xFrameOptions: { action: 'deny' },
  }));
  app.use(compression());
  app.use((request, response, next) => {
    if (!site.published) response.set('X-Robots-Tag', 'noindex, nofollow');
    next();
  });

  app.get('/healthz', (request, response) => {
    response.set('Cache-Control', 'no-store').type('text').send('OK');
  });
  app.get('/robots.txt', (request, response) => {
    const rules = site.published ? 'Allow: /\nSitemap: ' + site.origin + '/sitemap.xml' : 'Disallow: /';
    response.type('text').send('User-agent: *\n' + rules + '\n');
  });
  app.get('/sitemap.xml', (request, response) => response.type('application/xml').send(site.sitemap));
  app.set('view engine', 'ejs');
  app.set('views', path.join(__dirname, 'views'));
  const admin = await adminConfig(site.origin, db?.connection);
  const traffic = require('./services/analytics').analytics(
    site.published && db ? db.connection.db.collection('trafficDaily') : null, () => site);
  app.post('/activity', traffic.record);
  if (db) {
    const media = db.connection.db.collection('media');
    app.get('/media/:id', require('./services/media').serve(media, () => content));
  }
  if (admin) {
    admin.analytics = traffic.dashboard;
    admin.refresh = async document => {
      const updated = await loadContent(document);
      if (version >= document.__v) return;
      version = document.__v;
      cards.clear();
      content = updated;
      site = createSite(content);
      pages = createPages(content);
    };
  }
  if (admin?.production) app.set('trust proxy', 1);
  app.use('/admin', createAdmin(admin));
  const { contact, mailer } = require('./routes/contact');
  const send = mailer();
  app.locals.directMail = Boolean(send);
  app.use('/contact', contact(send, () => content.contact.email));
  app.get('/social/:key.png', async (request, response) => {
    const page = site.pages.find(p => p.key === request.params.key);
    if (!page) return response.sendStatus(404);
    if (!cards.has(page.key)) {
      cards.set(page.key, require('./scripts/social')(content, page, site.origin));
    }
    response.type('png').send(await cards.get(page.key));
  });
  app.locals.icons = {};
  for (const name of ['x', 'arrow-up', 'mail', 'file-text', 'code-xml', 'book-open', 'sparkles']) {
    const file = path.join(__dirname, 'node_modules/lucide-static/icons', name + '.svg');
    app.locals.icons[name] = fs.readFileSync(file, 'utf8').replace('<svg', '<svg aria-hidden="true"');
  }
  app.get('/js/gsap.min.js', (request, response) => {
    response.sendFile(require.resolve('gsap/dist/gsap.min.js'));
  });
  app.use('/fonts', express.static(path.join(__dirname, 'node_modules/@fontsource-variable/space-grotesk/files'), { maxAge: '7d' }));
  app.use(express.static(path.join(__dirname, 'public')));
  app.use((request, response, next) => {
    response.locals.meta = site.metadata(request.path);
    next();
  });
  app.use((req, res, next) => pages(req, res, next));

  app.use((request, response) => {
    response.status(404).set('X-Robots-Tag', 'noindex').render('404', { title: 'Page not found', meta: null });
  });

  app.use((error, request, response, next) => {
    if (response.headersSent) return next(error);
    const status = error.status >= 400 && error.status < 500 ? error.status : 500;
    if (status === 500) console.error('Request failed', error.name);
    response.status(status).set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' })
      .type('text').send(status === 500 ? 'Something went wrong. Please try again later.' : 'Invalid request.');
  });

  app.listen(port, () => {
    console.log(`Portfolio listening on port ${port}`);
  });
}

start().catch(async error => {
  console.error(error.message);
  process.exitCode = 1;
  await require('mongoose').disconnect();
});
