const express = require('express');
const activity = require('../services/activity');

module.exports = function createPages(content) {
  const pages = express.Router();

  pages.use((request, response, next) => {
    response.locals.base = request.baseUrl;
    if (request.baseUrl) response.locals.meta = require('../services/site')(content).metadata(request.path);
    response.locals.profile = content.profile;
    response.locals.contact = content.contact;
    response.locals.credentialsLabel = content.credentialsLabel;
    response.locals.categories = content.categories;
    response.locals.sections = content.sections;
    response.locals.writeups = content.writeups;
    response.locals.portfolio = false;
    response.locals.section = 'dashboard';
    response.locals.side = 'development';
    next();
  });

  for (const side of ['development', 'cybersecurity']) {
    const paths = side === 'development' ? ['/', '/development'] : '/cybersecurity';
    pages.get(paths, (request, response) => {
      if (request.path === '/' && ['blockchain', 'cybersecurity'].includes(request.query.category)) {
        return response.redirect(request.baseUrl + '/' + request.query.category);
      }
      const options = content.portfolioFor(side);
      options.activity = activity(content, Boolean(request.baseUrl));
      if (options.resume?.startsWith('/media/')) options.resume = request.baseUrl + options.resume;
      response.render('home', options);
    });

    for (const key of Object.keys(content.sections)) {
      if (key === 'services' && side !== 'development') continue;
      if (key === 'writeups' && side !== 'cybersecurity') continue;
      pages.get('/' + side + '/' + key, (request, response) => {
        response.redirect(request.baseUrl + '/' + side + '#' + key);
      });
    }
  }

  pages.get('/blockchain', (request, response) => {
    response.render('category', {
      title: content.categories.blockchain,
      category: 'blockchain',
      section: 'projects',
      side: 'cybersecurity',
      projects: content.projectsFor('blockchain'),
    });
  });

  pages.get('/writeups/:slug', (request, response, next) => {
    const post = content.writeup(request.params.slug);
    if (!post) return next();
    response.render('writeup', post);
  });

  pages.get('/projects/:slug', (request, response, next) => {
    const study = content.caseStudy(request.params.slug);
    if (!study) return next();
    response.render('project', study);
  });

  return pages;
};
