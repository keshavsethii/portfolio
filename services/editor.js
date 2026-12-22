const Portfolio = require('../models/portfolio');

function sections(data) {
  const { profile, contact, background } = data;
  const pages = [];
  function page(id, title) {
    const groups = [];
    pages.push({ id, title, groups });
    return (heading, target, fields, append) => {
      groups.push({ heading, target, append, fields: fields.map(([key, label, type = 'text', optional = false]) => ({
        key, label, type, optional, name: 'g' + groups.length + '_' + key,
        value: Array.isArray(target[key]) ? target[key].join('\n') : target[key] ?? '',
      })) });
    };
  }
  const shared = page('shared', 'Profile & updates');
  shared('Shared profile', profile, [['name', 'Name'], ['headline', 'Headline'],
    ['tagline', 'Tagline'], ['availability', 'Availability']]);
  profile.updates.forEach((item, i) => shared('Update ' + (i + 1), item,
    [['label', 'Label'], ['text', 'What’s new']]));
  const links = page('contact', 'Contact & education');
  links('Public contact', contact, [['email', 'Email', 'email'], ['github', 'GitHub', 'url'],
    ['linkedin', 'LinkedIn', 'url', true], ['fiverr', 'Fiverr', 'url', true]]);
  links('Résumé', background, [['resume', 'Résumé link', 'url', true]]);
  background.education.forEach(item => links('Education', item,
    [['title', 'Degree'], ['organization', 'School'], ['dates', 'Dates']]));
  for (const side of ['development', 'cybersecurity']) {
    const focus = profile[side];
    const add = page(side, side === 'development' ? 'Development' : 'Cybersecurity');
    add('About', focus, [['role', 'Role'], ['intro', 'Introduction', 'area'],
      ['bio', 'Biography · one paragraph per line', 'lines'], ['contactIntro', 'Contact introduction', 'area']]);
    const skills = background.skills[side];
    add('Skills · one per line', skills, Object.keys(skills).map(key => [key, key, 'lines']));
    if (side === 'development') {
      add('Services', focus.offerings, Object.keys(focus.offerings).map(key => [key, key, 'area']));
    }
    function entries(title, items, fields) {
      items.forEach((item, i) => add(title + ' ' + (i + 1), item, fields));
      add('Add ' + title.toLowerCase() + ' (optional)', {}, fields, items);
    }
    entries('Achievement', data.achievements[side], [['title', 'Title'], ['description', 'Description', 'area']]);
    entries('Certification', data.certifications[side], [['name', 'Name'], ['issuer', 'Issuer'],
      ['year', 'Year', 'text', true], ['url', 'Credential link', 'url', true]]);
  }
  const search = page('seo', 'Search & sharing');
  data.seo ??= {};
  for (const name of ['Development', 'Cybersecurity', 'Blockchain']) {
    const target = data.seo[name.toLowerCase()] ??= {};
    search(name, target, [['title', 'Page title', 'text', true], ['description', 'Description', 'area', true]]);
  }
  for (const project of [...data.projects, { preview: 'generic', categories: ['development'] }]) {
    const fresh = !project.slug;
    const add = page(fresh ? 'new' : 'project-' + project.slug, fresh ? '+ New project' : project.title);
    add('Project details', project,
      [...(fresh ? [['slug', 'URL slug · lowercase words separated by hyphens']] : []),
        ['title', 'Title'], ['type', 'Project type'], ['summary', 'Summary', 'area'],
        ['categories', 'Categories · development, cybersecurity or blockchain, one per line', 'lines'],
        ['stack', 'Stack · one per line', 'lines'], ['repository', 'Repository', 'url'],
        ...(fresh ? [['markdown', 'Case study · Markdown', 'markdown']] : [])]);
    if (!fresh) {
      add('Case study', project, [['markdown', 'Markdown', 'markdown']]);
      add('Search & sharing', project, [['seoTitle', 'Search title', 'text', true], ['seoDescription', 'Search description', 'area', true]]);
    }
  }
  for (const post of [{ visibility: 'private' }, ...(data.writeups || [])]) {
    const fresh = !post.slug;
    const add = page(fresh ? 'new-writeup' : 'writeup-' + post.slug, fresh ? '+ New writeup' : post.title);
    const article = ['markdown', 'Article · Markdown', 'markdown'];
    const settings = [['visibility', 'Visibility', 'visibility'],
      ['publishedOn', 'Publication date · leave blank for automatic dating on first publication', 'date', true]];
    add('Writeup details', post, [
        ...(fresh ? [['slug', 'Permanent URL slug · lowercase words separated by hyphens']] : []),
        ['title', 'Title'], ['topic', 'Topic'], ['summary', 'Summary', 'area'],
        ...(fresh ? [article, ...settings] : []),
      ]);
    if (!fresh) {
      add('Article', post, [article]);
      add('Publishing', post, settings);
    }
  }
  return pages;
}

function applyFields(page, body) {
  for (const group of page.groups) {
    for (const field of group.fields) {
      field.value = typeof body[field.name] === 'string' ? body[field.name] : '';
    }
  }
  for (const { fields, target, append } of page.groups) {
    if (append && fields.every(f => typeof body[f.name] === 'string' && !body[f.name].trim())) continue;
    for (const field of fields) {
      const { key, label, type, optional } = field;
      const value = field.value.trim();
      if (!value && optional) {
        delete target[key];
        continue;
      }
      if (!value || value.length > (type === 'markdown' ? 60000 : 3000)) return 'Check the length of ' + label;
      if (type === 'url' && (!/^https:\/\/[^\s]+$/.test(value) || !URL.canParse(value) ||
          new URL(value).username || new URL(value).password)) return 'Enter a valid HTTPS link for ' + label;
      target[key] = type === 'lines' ? value.split(/\r?\n/).map(s => s.trim()).filter(Boolean) : value;
    }
    if (append) append.push(target);
  }
}

module.exports = function editor(collection) {
  return async (req, res) => {
    const draft = await collection.findOne({ _id: 'draft' });
    const data = draft ?? await collection.findOne({ _id: 'published' });
    if (!data) return res.sendStatus(503);
    const revision = draft?.__v ?? 0;
    const pages = sections(data);
    const page = pages.find(p => p.id === (req.params.section ?? 'shared'));
    if (!page) return res.sendStatus(404);
    const fresh = ['new', 'new-writeup'].includes(page.id);
    const selected = fresh ? '0' : req.query.group;
    const group = page.groups.find((_, index) => String(index) === selected);
    if (selected !== undefined && !group) return res.sendStatus(404);
    const render = (status, message) => res.status(status).render('editor', {
      pages, page, group, selected, fresh, revision, csrf: req.session.csrf, message, error: status >= 400,
    });
    if (req.method !== 'POST') return render(200, req.query.saved === String(revision) && draft ? 'Draft saved' : '');
    const conflict = () => res.status(409).send('A newer draft exists. Go back and copy your changes before reopening the editor.');
    if (req.body.revision !== String(revision)) return conflict();
    if (!group) return res.sendStatus(400);
    const problem = applyFields({ groups: [group] }, req.body);
    if (problem) return render(422, problem);
    let destination = page.id;
    if (page.id === 'new-writeup') {
      const post = page.groups[0].target;
      data.writeups ??= [];
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(post.slug) || post.slug.length > 90 ||
          data.writeups.some(item => item.slug === post.slug)) return render(422, 'Choose a unique lowercase URL slug.');
      data.writeups.unshift(post);
      destination = 'writeup-' + post.slug;
    }
    if (page.id === 'new') {
      const project = page.groups[0].target;
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(project.slug) || project.slug.length > 90 ||
          ['development', 'cybersecurity', 'blockchain'].includes(project.slug) ||
          data.projects.some(p => p.slug === project.slug)) return render(422, 'Choose a unique lowercase URL slug.');
      data.projects.push(project);
      destination = 'project-' + project.slug;
    }
    if (data.projects.some(p => !p.categories.some(c => ['development', 'cybersecurity'].includes(c)))) {
      return render(422, 'Include development or cybersecurity for each project.');
    }
    const next = new Portfolio({ ...data, _id: 'draft', __v: revision + 1 });
    try {
      await next.validate();
    } catch (err) {
      if (err.name !== 'ValidationError') throw err;
      return render(422, 'Check the required fields, categories, links and field lengths.');
    }
    const document = next.toObject({ flattenMaps: true });
    if (!await saveDraft(collection, document, revision)) return conflict();
    return res.redirect(303, '/admin/edit/' + destination + '?saved=' + document.__v);
  };
};

async function saveDraft(collection, document, revision) {
  if (revision) {
    const result = await collection.replaceOne({ _id: 'draft', __v: revision }, document);
    return Boolean(result.matchedCount);
  }
  try {
    await collection.insertOne(document);
    return true;
  } catch (err) {
    if (err.code === 11000) return false;
    throw err;
  }
}
module.exports.saveDraft = saveDraft;
