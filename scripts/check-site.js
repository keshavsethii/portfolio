const assert = require('node:assert/strict');

const canonical = 'https://keshavsethi.me';
const target = new URL(process.argv[2] || 'http://localhost:3000');
const live = process.argv.includes('--live');
if (target.origin !== 'http://localhost:3000' && target.protocol !== 'https:') {
  throw new Error('Use localhost:3000 or an HTTPS host.');
}

async function check(path, status = 200) {
  const response = await fetch(new URL(path, target.origin), {
    signal: AbortSignal.timeout(30000), redirect: 'manual',
  });
  assert.equal(response.status, status, path + ' returned ' + response.status);
  return response;
}

async function run() {
  assert.equal((await (await check('/healthz')).text()).trim(), 'OK');
  const robots = await (await check('/robots.txt')).text();
  assert.ok(robots.includes(live ? 'Sitemap: ' + canonical + '/sitemap.xml' : 'Disallow: /'), 'Unexpected indexing mode');
  const sitemap = await (await check('/sitemap.xml')).text();
  const urls = Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g), match => new URL(match[1]));
  for (const path of ['/', '/cybersecurity', '/blockchain']) {
    assert.ok(urls.some(url => url.pathname === path), 'Missing sitemap page ' + path);
  }
  for (const url of urls) {
    assert.equal(url.origin, canonical);
    const response = await check(url.pathname);
    assert.equal(response.headers.get('x-robots-tag')?.includes('noindex') ?? false, !live);
    const html = await response.text();
    assert.ok(html.includes('rel="canonical" href="' + url.href + '"'), 'Canonical mismatch on ' + url.pathname);
    assert.ok(html.includes('property="og:image" content="' + canonical + '/social/'));
    if (url.pathname.startsWith('/writeups/test-')) console.warn('Review sample article before launch', url.pathname);
  }
  const card = await check('/social/development.png');
  assert.match(card.headers.get('content-type'), /^image\/png/);
  await card.arrayBuffer();
  for (const path of ['/admin', '/admin/analytics', '/admin/preview/development']) {
    const redirect = await check(path, 303);
    assert.equal(redirect.headers.get('location'), '/admin/login');
  }
  await check('/admin/login');
  await check('/missing-page-check', 404);
  console.log('Verified', urls.length, 'public pages, metadata, indexing mode, sign-in redirects and 404 handling.');
}

run().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
