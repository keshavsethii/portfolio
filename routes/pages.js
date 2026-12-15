const express = require('express');
const pages = express.Router();

pages.get('/', (request, response) => {
  response.render('home', { title: 'Development & Cybersecurity' });
});

module.exports = pages;
