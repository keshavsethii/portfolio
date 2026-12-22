(() => {
  if (navigator.doNotTrack === '1' || navigator.globalPrivacyControl) return;
  const path = document.currentScript.dataset.path;
  function track(event, extra = {}) {
    fetch('/activity', {
      method: 'POST', keepalive: true, credentials: 'omit', referrerPolicy: 'origin',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ event, path, ...extra }),
    }).catch(() => {});
  }
  const today = new Date().toISOString().slice(0, 10);
  const view = { device: innerWidth < 640 ? 'mobile' : innerWidth < 1024 ? 'tablet' : 'desktop' };
  try {
    const previous = localStorage.getItem('portfolio:lastVisit');
    localStorage.setItem('portfolio:lastVisit', today);
    view.first = !previous;
    view.firstDay = previous !== today;
    view.firstMonth = previous?.slice(0, 7) !== today.slice(0, 7);
  } catch { /* Browser storage is optional. */ }
  track('view', view);
  document.addEventListener('click', event => {
    const target = event.target.closest('a,button');
    if (!target) return;
    if (target.matches('.project-card')) track('open', { slug: target.pathname.split('/').pop() });
    else if (target.matches('[data-resume]')) track('resume');
    else if (target.matches('#message-form button, a[href^="mailto:"], a[href="#contact"], .contact-links a')) track('contact');
  });
})();
