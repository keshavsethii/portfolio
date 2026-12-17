const express = require('express');
const path = require('node:path');
const fs = require('node:fs');
const helmet = require('helmet');
const compression = require('compression');
if (fs.existsSync(path.join(__dirname, '.env'))) process.loadEnvFile(path.join(__dirname, '.env'));
const site = require('./services/site');
const pages = require('./routes/pages');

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
app.use(pages);

app.use((request, response) => {
  response.status(404).set('X-Robots-Tag', 'noindex').render('404', { title: 'Page not found', meta: null });
});

app.use((error, request, response, next) => {
  if (response.headersSent) return next(error);
  const status = error.status >= 400 && error.status < 500 ? error.status : 500;
  if (status === 500) console.error(error);
  response.status(status).set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' })
    .type('text').send(status === 500 ? 'Something went wrong. Please try again later.' : 'Invalid request.');
});

app.listen(port, () => {
  console.log(`Portfolio listening on port ${port}`);
});
