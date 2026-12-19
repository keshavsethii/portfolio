const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const mongoose = require('mongoose');
const { withDatabase, validate } = require('../services/storage');
const { BSON } = mongoose.mongo;
const root = path.resolve(__dirname, '../backups');
const collections = ['portfolios', 'media', 'adminOwners'];
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

async function backup(db, folder) {
  await fs.mkdir(folder, { mode: 0o700 });
  const entries = [];
  const session = db.client.startSession({ snapshot: true });
  try {
    for (const name of collections) {
      for await (const doc of db.collection(name).find({}, { session })) {
        const bytes = BSON.serialize(doc);
        await fs.writeFile(path.join(folder, entries.length + '.bson'), bytes, { flag: 'wx', mode: 0o600 });
        entries.push({ name, digest: hash(bytes) });
      }
    }
  } finally {
    await session.endSession();
  }
  await fs.writeFile(path.join(folder, 'manifest.json'), JSON.stringify(entries), { flag: 'wx', mode: 0o600 });
}

async function restore(client, folder) {
  const entries = JSON.parse(await fs.readFile(path.join(folder, 'manifest.json'), 'utf8'));
  const db = client.db('portfolio_recovery_' + randomUUID().replaceAll('-', ''));
  const references = new Set();
  const media = new Set();
  let published = false;
  async function read(i) {
    const { name, digest } = entries[i];
    const bytes = await fs.readFile(path.join(folder, i + '.bson'));
    if (!collections.includes(name) || hash(bytes) !== digest) throw new Error('Invalid backup entry');
    return BSON.deserialize(bytes);
  }
  for (let i = 0; i < entries.length; i++) {
    const doc = await read(i);
    if (entries[i].name === 'portfolios') {
      const { archivedAt, ...snapshot } = doc;
      await validate(snapshot);
      if (doc._id === 'published') published = true;
      for (const url of [doc.profile.photo, doc.background.resumePdf, ...doc.projects.map(p => p.cover)]) {
        if (url?.startsWith('/media/')) references.add(url.slice(7));
      }
    } else if (entries[i].name === 'media') {
      if (hash(doc.bytes.buffer) !== doc._id) throw new Error('Invalid media');
      media.add(doc._id);
    }
  }
  if (!published || [...references].some(id => !media.has(id))) throw new Error('Incomplete backup');
  for (let i = 0; i < entries.length; i++) {
    const doc = await read(i);
    const collection = db.collection(entries[i].name);
    await collection.insertOne(doc);
    const check = await collection.findOne({ _id: doc._id });
    if (hash(BSON.serialize(check)) !== entries[i].digest) throw new Error('Readback mismatch');
  }
  return db;
}

if (require.main === module) {
  withDatabase(async () => {
    const db = mongoose.connection.db;
    if (process.argv[2] === '--restore') {
      const id = process.argv[3] || '';
      if (!/^snapshot-\d+$/.test(id)) throw new Error('Supply a snapshot name');
      const restored = await restore(db.client, path.join(root, id));
      console.log('Verified recovery database', restored.databaseName);
    } else {
      await fs.mkdir(root, { recursive: true, mode: 0o700 });
      const id = 'snapshot-' + Date.now();
      await backup(db, path.join(root, id));
      console.log('Backup saved in backups/' + id);
    }
  }).catch(error => {
    console.error('Backup or recovery failed', error.name, error.codeName || error.code || '');
    process.exitCode = 1;
  });
}
module.exports = { backup, restore };
