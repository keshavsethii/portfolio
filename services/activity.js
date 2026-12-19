const formatDate = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
});

function createActivity(fetchRepos = fetch, now = Date.now) {
  let cache;
  return function activity(content, preview = false) {
    const user = /^https:\/\/github\.com\/([a-z0-9-]{1,39})\/?$/i.exec(content.contact.github)?.[1]?.toLowerCase();
    if (!user) return null;
    if (cache?.user !== user) {
      if (preview) return null;
      cache = { user, repos: [], retryAt: 0, expires: 0 };
    }
    const entry = cache;
    const time = now();
    if (!preview && time >= entry.retryAt) {
      // Refresh in the background so a slow API never delays page rendering.
      entry.retryAt = time + 15 * 60_000;
      fetchRepos('https://api.github.com/users/' + user + '/repos?type=owner&sort=pushed&direction=desc&per_page=100', {
        signal: AbortSignal.timeout(3500), redirect: 'error',
        headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'ks-portfolio' },
      }).then(async response => {
        if (!response.ok) return;
        const rows = await response.json();
        if (!Array.isArray(rows)) return;
        entry.repos = rows.filter(repo => repo && !repo.fork && !repo.private && !repo.archived &&
          /^[\w.-]+$/.test(repo.name) && Number.isFinite(Date.parse(repo.pushed_at)))
          .map(repo => ({ url: 'https://github.com/' + user + '/' + repo.name.toLowerCase(), date: new Date(repo.pushed_at) }));
        entry.expires = now() + 24 * 60 * 60_000;
      }).catch(() => { /* Retain the last successful response until it expires. */ });
    }
    if (time >= entry.expires) return null;
    for (const repo of entry.repos) {
      const project = content.projects.find(p => !p.hidden && p.repository.toLowerCase().replace(/\/$/, '') === repo.url);
      if (project) return { title: project.title, url: project.repository, iso: repo.date.toISOString(), date: formatDate.format(repo.date) };
    }
    return null;
  };
}

module.exports = createActivity();
module.exports.createActivity = createActivity;
