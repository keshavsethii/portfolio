const fs = require('node:fs');
const path = require('node:path');
const markdown = require('markdown-it')();
const projects = require('../data/projects.json');
const certifications = require('../data/certifications.json');
const achievements = require('../data/achievements.json');
const contact = require('../data/contact.json');
const background = require('../data/background.json');
const profile = require('../data/profile.json');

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
    resume: background.resume,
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

async function caseStudy(slug) {
  const project = projects.find(item => item.slug === slug);
  if (!project) return null;

  const file = path.join(__dirname, '../content/projects', project.slug + '.md');
  const source = await fs.promises.readFile(file, 'utf8');
  return {
    title: project.title,
    section: 'projects',
    side: project.categories.includes('cybersecurity') ? 'cybersecurity' : 'development',
    project,
    article: markdown.render(source),
  };
}

module.exports = { profile, contact, categories, sections, credentialsLabel, projects, projectsFor, portfolioFor, caseStudy };
