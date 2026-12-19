const configured = process.env.SITE_URL?.trim();
const address = new URL(configured || 'https://keshavsethi.app');
if (configured && (address.protocol !== 'https:' || address.username || address.password ||
    address.pathname !== '/' || address.search || address.hash)) {
  throw new Error('SITE_URL must be an HTTPS origin without a path, query or credentials.');
}

const origin = address.origin;
const published = process.env.PUBLIC_SITE === 'true' && process.env.NODE_ENV === 'production';
module.exports = function createSite(content) {
  const pages = [
    { path: '/', key: 'development', side: 'development', description: content.profile.development.intro },
    { path: '/cybersecurity', key: 'cybersecurity', side: 'cybersecurity', description: content.profile.cybersecurity.intro },
    { path: '/blockchain', key: 'blockchain', side: 'cybersecurity', description: 'Explore Ethereum projects covering product tracking, role permissions and public audit trails.' },
    ...content.writeups.map(post => ({
      path: '/writeups/' + post.slug, key: 'writeup.' + post.slug, side: 'cybersecurity',
      title: post.title, description: post.summary,
    })),
    ...content.projects.map(project => ({
      path: '/projects/' + project.slug,
      key: project.slug,
      side: project.categories.includes('development') ? 'development' : 'cybersecurity',
      description: project.summary,
      title: project.title,
      seo: { title: project.seoTitle, description: project.seoDescription },
    })),
  ];

  const sitemap = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...pages.map(page => '  <url><loc>' + origin + page.path + '</loc></url>'),
    '</urlset>',
  ].join('\n');

  function metadata(path) {
    const route = path.toLowerCase().replace(/\/$/, '') || '/';
    const page = pages.find(item => item.path === (route === '/development' ? '/' : route));
    if (!page) return null;
    const seo = page.seo || content.seo?.[page.key];
    return {
      ...page,
      description: seo?.description || page.description,
      url: origin + page.path,
      image: origin + '/social/' + page.key + '.png',
      title: seo?.title || (page.title || content.categories[page.key]) + ' — ' + content.profile.name,
    };
  }

  return { origin, published, pages, sitemap, metadata };
};
