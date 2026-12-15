const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const markdown = require('markdown-it')();
const projects = require('../data/projects.json');
const certifications = require('../data/certifications.json');
const achievements = require('../data/achievements.json');
const contact = require('../data/contact.json');
const pages = express.Router();

const categories = {
  development: 'Development',
  cybersecurity: 'Cybersecurity',
  blockchain: 'Blockchain',
};

const sections = {
  dashboard: 'Dashboard',
  about: 'About',
  projects: 'Projects',
  achievements: 'Achievements & Certifications',
  contact: 'Contact',
};

pages.use((request, response, next) => {
  response.locals.categories = categories;
  response.locals.sections = sections;
  response.locals.section = 'dashboard';
  response.locals.side = 'development';
  next();
});

for (const side of ['development', 'cybersecurity']) {
  const matches = projects.filter(project => project.categories.includes(side));
  for (const [section, label] of Object.entries(sections)) {
    const dashboard = section === 'dashboard';
    const route = dashboard ? '/' + side : '/' + side + '/' + section;
    const paths = route === '/development' ? ['/', route] : route;
    pages.get(paths, (request, response) => {
      if (request.path === '/' && ['blockchain', 'cybersecurity'].includes(request.query.category)) {
        return response.redirect('/' + request.query.category);
      }
      const view = dashboard ? 'home' : section === 'projects' ? 'category' : 'section';
      response.render(view, {
        title: label + ' · ' + categories[side],
        category: side,
        side,
        section,
        certifications: certifications[side],
        achievements: achievements[side],
        contact,
        projects: section === 'projects' ? matches : [],
      });
    });
  }
}

pages.get('/blockchain', (request, response) => {
  response.render('category', {
    title: categories.blockchain,
    category: 'blockchain',
    section: 'projects',
    side: 'cybersecurity',
    projects: projects.filter(project => project.categories.includes('blockchain')),
  });
});

pages.get('/projects/:slug', async (request, response, next) => {
  const project = projects.find(item => item.slug === request.params.slug);
  if (!project) return next();

  const file = path.join(__dirname, '../content/projects', project.slug + '.md');
  const source = await fs.promises.readFile(file, 'utf8');
  response.render('project', {
    title: project.title,
    section: 'projects',
    side: project.categories.includes('cybersecurity') ? 'cybersecurity' : 'development',
    project,
    article: markdown.render(source),
  });
});

module.exports = pages;
