const sharp = require('sharp');
const { createHash } = require('node:crypto');
const { current, revisionOf } = require('./releases');
const { saveDraft } = require('./editor');
const { validate } = require('./storage');
const { PDFDocument } = require('pdf-lib');

async function readResume(file) {
  if (file?.type !== 'application/pdf' || !file.size || file.size > 4 * 1024 * 1024) return null;
  const bytes = Buffer.from(await file.arrayBuffer());
  if (!bytes.subarray(0, 5).equals(Buffer.from('%PDF-')) || !/%%EOF\s*$/.test(bytes.subarray(-1024).toString('latin1'))) return null;
  const pdf = await PDFDocument.load(bytes, { throwOnInvalidObject: true, updateMetadata: false });
  if (!pdf.getPageCount()) return null;
  return bytes;
}

async function convert(file, portrait) {
  if (!file?.size || file.size > 4 * 1024 * 1024) return null;
  const formats = new Map([['image/png', 'png'], ['image/jpeg', 'jpeg'], ['image/webp', 'webp']]);
  if (!formats.has(file.type)) return null;
  const image = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 20000000, failOn: 'warning' });
  const info = await image.metadata();
  if (info.format !== formats.get(file.type) || info.pages > 1) return null;
  return image.rotate().resize(portrait ? 512 : 1280, portrait ? 512 : 800)
    .webp({ quality: 85 }).toBuffer();
}

function serve(media, getContent) {
  return async (req, res) => {
    const id = req.params.id;
    if (!/^[a-f0-9]{64}$/.test(id)) return res.sendStatus(404);
    const path = '/media/' + id;
    const content = await getContent();
    const pdf = (content.resumePdf || content.background?.resumePdf) === path;
    if (!pdf && content.profile.photo !== path && !content.projects.some(p => p.cover === path)) return res.sendStatus(404);
    const record = await media.findOne({ _id: id });
    if (!record) return res.sendStatus(404);
    if (pdf) res.attachment('resume.pdf').set('Content-Security-Policy', "default-src 'none'; sandbox");
    res.set('Cache-Control', 'private, no-store').type(pdf ? 'application/pdf' : 'image/webp').send(Buffer.from(record.bytes.buffer));
  };
}

function register(router, { portfolios, media }) {
  router.post('/resume', async (req, res) => {
    const data = await current(portfolios);
    const revision = revisionOf(data);
    if (String(revision) !== req.body.revision) return res.sendStatus(409);
    if (req.body.action === 'remove') {
      delete data.background.resumePdf;
    } else if (req.body.action === 'upload') {
      const bytes = await readResume(req.body.pdf).catch(() => null);
      if (!bytes) return res.status(422).send('Choose a readable, unencrypted PDF up to 4 MiB.');
      const id = createHash('sha256').update(bytes).digest('hex');
      await media.updateOne({ _id: id }, { $setOnInsert: { bytes } }, { upsert: true });
      data.background.resumePdf = '/media/' + id;
    } else return res.sendStatus(400);
    const doc = await validate({ ...data, _id: 'draft', __v: revision + 1 });
    if (!await saveDraft(portfolios, doc, revision)) return res.sendStatus(409);
    res.redirect(303, '/admin/release?result=saved#resume');
  });
  router.get('/preview/media/:id', serve(media, () => current(portfolios)));
  router.post('/image', async (req, res) => {
    const { target, alt, action, image } = req.body;
    const data = await current(portfolios);
    const revision = revisionOf(data);
    if (String(revision) !== req.body.revision) return res.sendStatus(409);
    const portrait = target === 'profile';
    const project = data.projects.find(p => 'project-' + p.slug === target);
    if (!portrait && !project) return res.sendStatus(404);
    if (action === 'remove') {
      if (portrait) data.profile.photo = '';
      else {
        delete project.cover;
        delete project.alt;
      }
    } else if (action === 'upload') {
      if (!portrait && (typeof alt !== 'string' || !alt.trim() || alt.length > 200)) {
        return res.status(422).send('Add a short image description for the project cover.');
      }
      const bytes = await convert(image, portrait).catch(() => null);
      if (!bytes) return res.status(422).send('Choose a valid JPEG, PNG or WebP under 4 MB and 20 megapixels.');
      const id = createHash('sha256').update(bytes).digest('hex');
      await media.updateOne({ _id: id }, { $setOnInsert: { bytes } }, { upsert: true });
      if (portrait) data.profile.photo = '/media/' + id;
      else Object.assign(project, { cover: '/media/' + id, alt: alt.trim() });
    } else return res.sendStatus(400);
    const doc = await validate({ ...data, _id: 'draft', __v: revision + 1 });
    if (!await saveDraft(portfolios, doc, revision)) return res.sendStatus(409);
    res.redirect(303, '/admin/release?result=saved#images');
  });
}

module.exports = { register, serve, convert };
