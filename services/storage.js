const fs = require('node:fs');
const path = require('node:path');
const mongoose = require('mongoose');
const Portfolio = require('../models/portfolio');

const envPath = path.join(__dirname, '../.env');
if (fs.existsSync(envPath)) process.loadEnvFile(envPath);

async function validate(data) {
  const document = new Portfolio(data);
  await document.validate();
  return document.toObject({ flattenMaps: true });
}

function readFiles() {
  const projects = require('../data/projects.json').map(project => {
    if (!/^[a-z0-9-]+$/.test(project.slug)) throw new Error('Invalid project slug');
    const file = path.join(__dirname, '../content/projects', project.slug + '.md');
    return { ...project, markdown: fs.readFileSync(file, 'utf8') };
  });
  return validate({
    _id: 'published',
    schemaVersion: 1,
    projects,
    profile: require('../data/profile.json'),
    background: require('../data/background.json'),
    contact: require('../data/contact.json'),
    certifications: require('../data/certifications.json'),
    achievements: require('../data/achievements.json'),
  });
}

function databaseConfig() {
  const raw = process.env.MONGODB_URI?.trim();
  const uri = raw?.replace(/^(mongodb(?:\+srv)?:\/\/)([^/?#]+)@/, (match, scheme, credentials) =>
    scheme + credentials.replaceAll('@', '%40') + '@');
  if (!uri) throw new Error('Set MONGODB_URI in .env to enable database access.');
  return { uri, dbName: process.env.MONGODB_DB || 'portfolio' };
}

async function openDatabase() {
  const { uri, dbName } = databaseConfig();
  try {
    return await mongoose.connect(uri, {
      dbName,
      serverSelectionTimeoutMS: 8000,
      autoIndex: false,
    });
  } catch {
    throw new Error('MongoDB connection failed. Check the URI, database access and network settings.');
  }
}

async function withDatabase(operation) {
  await openDatabase();
  try {
    return await operation();
  } finally {
    await mongoose.disconnect();
  }
}

function loadPublished() {
  if (!process.env.MONGODB_URI?.trim()) return readFiles();
  return withDatabase(readPublished);
}

async function readPublished() {
  const data = await Portfolio.findById('published').lean();
  if (!data) throw new Error('No published portfolio found. Run npm run db:seed first.');
  return validate(data);
}

module.exports = { databaseConfig, loadPublished, readFiles, withDatabase, validate, openDatabase, readPublished };
