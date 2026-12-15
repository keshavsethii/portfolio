const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const markdown = require('markdown-it')();
const projects = require('../data/projects.json');
const pages = express.Router();

const categories = {
  development: 'Development',
  cybersecurity: 'Cybersecurity',
  blockchain: 'Blockchain',
};

pages.use((request, response, next) => {
  response.locals.categories = categories;
  next();
});

pages.get('/', (request, response) => {
  response.render('home', { title: 'Development & Cybersecurity', projects, category: null });
});

for (const [category, title] of Object.entries(categories)) {
  pages.get('/' + category, (request, response) => {
    const matches = projects.filter(project => project.categories.includes(category));
    response.render('category', { title, category, projects: matches });
  });
}

pages.get('/projects/:slug', async (request, response, next) => {
  const project = projects.find(item => item.slug === request.params.slug);
  if (!project) return next();

  const file = path.join(__dirname, '../content/projects', project.slug + '.md');
  const source = await fs.promises.readFile(file, 'utf8');
  response.render('project', {
    title: project.title,
    project,
    article: markdown.render(source),
  });
});

module.exports = pages;
