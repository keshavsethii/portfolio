const mongoose = require('mongoose');
const fs = require('node:fs');
const path = require('node:path');

const text = { type: String, required: true, trim: true };
const link = { type: String, match: /^https:\/\/[^\s]+$/ };
const list = { type: [text], validate: values => values.length > 0 };
const record = fields => new mongoose.Schema(fields, { _id: false, strict: 'throw' });
const modes = type => ({ development: type, cybersecurity: type });
const previews = fs.readdirSync(path.join(__dirname, '../views/previews'))
  .filter(name => name.endsWith('.ejs')).map(name => name.slice(0, -4));

const focus = record({
  illustration: { ...text, enum: ['computer', 'shield'] },
  role: text,
  intro: text,
  bio: list,
  contactIntro: text,
  offerings: { type: Map, of: text, required: true },
});

const project = record({
  seoTitle: { type: String, maxlength: 100 },
  seoDescription: { type: String, maxlength: 300 },
  hidden: Boolean,
  cover: { type: String, match: /^\/media\/[a-f0-9]{64}$/ },
  alt: String,
  slug: { ...text, match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/ },
  type: text,
  title: text,
  categories: { ...list, enum: ['development', 'cybersecurity', 'blockchain'] },
  summary: text,
  stack: list,
  preview: { ...text, enum: previews },
  repository: { ...link, required: true },
  markdown: { type: String, required: true },
});

const schema = new mongoose.Schema({
  _id: text,
  schemaVersion: { type: Number, required: true, enum: [1] },
  profile: {
    name: text,
    photo: { type: String, match: /^\/(?:images\/[\w.-]+|media\/[a-f0-9]{64})$/ },
    headline: text,
    tagline: text,
    availability: text,
    updates: [record({
      icon: { ...text, enum: ['code-xml', 'book-open', 'sparkles'] },
      label: text,
      text,
    })],
    ...modes({ type: focus, required: true }),
  },
  background: {
    resumePdf: { type: String, match: /^\/media\/[a-f0-9]{64}$/ },
    resume: link,
    education: [record({ title: text, organization: text, dates: text })],
    skills: modes({ type: Map, of: list, required: true }),
  },
  seo: Object.fromEntries(['development', 'cybersecurity', 'blockchain'].map(key =>
    [key, { title: { type: String, maxlength: 100 }, description: { type: String, maxlength: 300 } }])),
  contact: {
    email: { ...text, match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/ },
    github: { ...link, required: true },
    linkedin: link,
    fiverr: link,
  },
  achievements: modes([record({ title: text, description: text })]),
  certifications: modes([record({ name: text, issuer: text, year: String, url: link })]),
  writeups: {
    type: [record({
      slug: { ...text, maxlength: 90, match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/ },
      title: { ...text, maxlength: 100 },
      summary: { ...text, maxlength: 300 },
      topic: { ...text, maxlength: 50 },
      markdown: { ...text, maxlength: 60000 },
      visibility: { ...text, enum: ['private', 'listed'] },
      publishedOn: {
        type: String,
        validate: value => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) &&
          new Date(value).toISOString().slice(0, 10) === value,
      },
    })],
    default: undefined,
    validate: items => !items || new Set(items.map(item => item.slug)).size === items.length,
  },
  projects: {
    type: [project],
    validate: {
      validator: items => items.length > 0 && new Set(items.map(item => item.slug)).size === items.length,
      message: 'The project catalog must contain unique slugs.',
    },
  },
}, { strict: 'throw', optimisticConcurrency: true, autoCreate: false });

module.exports = mongoose.model('Portfolio', schema);
