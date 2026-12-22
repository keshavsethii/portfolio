const markdown = require('markdown-it')();
const Prism = require('prismjs');
require('prismjs/components/prism-python');
require('prismjs/components/prism-bash');
require('prismjs/components/prism-json');
const languages = new Set(['javascript', 'js', 'python', 'bash', 'json', 'html', 'css']);
const writing = require('markdown-it')({
  highlight(code, language) {
    return languages.has(language) ? Prism.highlight(code, Prism.languages[language], language) : '';
  },
});
const { loadPublished } = require('./storage');

async function loadContent(source, preview = false) {
  const { projects: catalog, certifications, achievements, contact, background, profile, seo, writeups: posts = [] } = source ?? await loadPublished();
  const dateFormat = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
  });
  const articles = posts.map(post => ({
    ...post,
    minutes: Math.max(1, Math.ceil(post.markdown.trim().split(/\s+/).length / 220)),
    dateLabel: post.publishedOn ? dateFormat.format(new Date(post.publishedOn)) : '',
  }));
  const writeups = articles.filter(post => post.visibility === 'listed')
    .sort((a, b) => (b.publishedOn || '').localeCompare(a.publishedOn || ''));
  function writeup(slug) {
    const post = (preview ? articles : writeups).find(item => item.slug === slug);
    if (!post) return null;
    return { post, title: post.title, side: 'cybersecurity', section: 'writeups', article: writing.render(post.markdown) };
  }
  const projects = catalog.filter(project => !project.hidden);

  function projectsFor(category) {
    return projects.filter(project => project.categories.includes(category));
  }

  function portfolioFor(side) {
    return {
      title: categories[side],
      category: side,
      side,
      portfolio: true,
      certifications: certifications[side],
      achievements: achievements[side],
      education: background.education,
      skills: background.skills[side],
      resume: background.resumePdf || background.resume,
      projects: projectsFor(side),
    };
  }

  const categories = {
    development: 'Development',
    cybersecurity: 'Cybersecurity',
    blockchain: 'Blockchain',
  };

  const sections = {
    dashboard: 'Dashboard',
    about: 'About',
    projects: 'Projects',
    services: 'Services',
    ...(writeups.length ? { writeups: 'Writeups' } : {}),
    achievements: 'Achievements & Certifications',
    contact: 'Contact',
  };

  function credentialsLabel(side) {
    const labels = [];
    if (achievements[side].length) labels.push('Achievements');
    if (certifications[side].length) labels.push('Certifications');
    return labels.join(' & ') || sections.achievements;
  }

  function caseStudy(slug) {
    const project = projects.find(item => item.slug === slug);
    if (!project) return null;

    return {
      title: project.title,
      section: 'projects',
      side: project.categories.includes('cybersecurity') ? 'cybersecurity' : 'development',
      project,
      article: markdown.render(project.markdown),
    };
  }

  return { profile, contact, categories, sections, credentialsLabel, projects, projectsFor, portfolioFor, caseStudy,
    resumePdf: background.resumePdf, seo, writeups, writeup };
}

module.exports = loadContent;
