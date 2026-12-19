const markdown = require('markdown-it')();
const { loadPublished } = require('./storage');

async function loadContent(source) {
  const { projects: catalog, certifications, achievements, contact, background, profile, seo } = source ?? await loadPublished();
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
    resumePdf: background.resumePdf, seo };
}

module.exports = loadContent;
