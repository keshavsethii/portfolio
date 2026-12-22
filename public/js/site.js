const root = document.documentElement;
const navigationType = performance.getEntriesByType('navigation')[0]?.type;
let visited = document.referrer.startsWith(location.origin + '/');
try {
  visited ||= sessionStorage.getItem('portfolio:visited') === 'yes';
  sessionStorage.setItem('portfolio:visited', 'yes');
} catch { /* Referrer and navigation type still work without storage. */ }
if (!location.hash && !matchMedia('(prefers-reduced-motion: reduce)').matches &&
    (navigationType === 'reload' || (!visited && navigationType !== 'back_forward'))) {
  root.classList.add('intro-ready');
  const skip = () => root.classList.remove('intro-ready');
  window.addEventListener('keydown', skip, { once: true });
  window.addEventListener('pointerdown', skip, { once: true });
  window.addEventListener('wheel', skip, { once: true, passive: true });
  document.addEventListener('animationend', event => {
    if (event.animationName === 'intro-exit') skip();
  });
  window.addEventListener('pageshow', event => { if (event.persisted) skip(); });
}
const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
let preference;

try {
  preference = localStorage.getItem('theme');
} catch {
  preference = null;
}

root.dataset.theme = preference || (systemTheme.matches ? 'dark' : 'light');

document.addEventListener('DOMContentLoaded', () => {
  const theme = document.querySelector('#theme');

  function applyTheme(value) {
    root.dataset.theme = value;
    theme.setAttribute('aria-pressed', value === 'dark');
  }

  applyTheme(root.dataset.theme);
  theme.hidden = false;
  theme.addEventListener('click', () => {
    preference = root.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(preference);
    try {
      localStorage.setItem('theme', preference);
    } catch {
      return;
    }
  });

  systemTheme.addEventListener('change', event => {
    if (!preference) applyTheme(event.matches ? 'dark' : 'light');
  });

  const nav = document.querySelector('.toolbar');
  const links = Array.from(nav.querySelectorAll('a[href^="#"]'));
  if (!links.length) return;

  const sections = Array.from(document.querySelectorAll('main > section'));
  const mode = nav.querySelector('.mode');
  const destination = mode.action;
  const header = document.querySelector('header');
  const footer = document.querySelector('footer');
  const latest = document.querySelector('.latest-posts');
  let active;
  let stops = sections;
  let stopIndex = 0;

  function updateNavigation() {
    const offset = (window.innerHeight + nav.offsetHeight) / 2;
    stopIndex = Math.max(0, stops.findLastIndex(section => section.getBoundingClientRect().top <= offset));
    if (latest && stops[stopIndex]?.id === 'about' && latest.getBoundingClientRect().top >= nav.offsetHeight - 2 &&
        latest.hasAttribute('data-overflow')) stopIndex = 1;
    const current = links[Math.max(0, sections.indexOf(stops[stopIndex]))];
    if (current === active) return;
    for (const link of links) link.removeAttribute('aria-current');
    current.setAttribute('aria-current', 'location');
    const shared = !['#top', '#services', '#writeups'].includes(current.hash);
    mode.action = shared ? destination + current.hash : destination;
    active = current;
  }

  function measureLayout() {
    root.style.setProperty('--nav-height', nav.offsetHeight + 'px');
    root.style.setProperty('--header-height', header.offsetHeight + 'px');
    root.style.setProperty('--footer-height', footer.offsetHeight + 'px');
    if (latest) {
      root.style.setProperty('--latest-height', latest.offsetHeight + 'px');
      const end = latest.getBoundingClientRect().bottom + window.scrollY;
      latest.toggleAttribute('data-overflow', end > window.innerHeight + 2);
      stops = latest.hasAttribute('data-overflow') ? [sections[0], latest, ...sections.slice(1)] : sections;
    }
    updateNavigation();
  }

  measureLayout();
  const observer = new ResizeObserver(measureLayout);
  for (const element of [header, nav, footer]) observer.observe(element);
  if (latest) {
    observer.observe(latest);
    observer.observe(sections[0]);
  }
  window.addEventListener('scroll', updateNavigation, { passive: true });
  window.addEventListener('hashchange', updateNavigation);
  window.addEventListener('resize', updateNavigation);
  window.addEventListener('load', updateNavigation);

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let lastWheel = 0;
  let snapping = false;
  let distance = 0;

  window.addEventListener('wheel', event => {
    if (event.target.closest('textarea') || reducedMotion.matches || event.ctrlKey || event.shiftKey || !event.cancelable ||
        Math.abs(event.deltaX) >= Math.abs(event.deltaY) || document.querySelector('dialog[open]')) return;

    const now = performance.now();
    if (now - lastWheel > 160) distance = 0;
    if (snapping && now - lastWheel < 160) {
      event.preventDefault();
      lastWheel = now;
      return;
    }
    lastWheel = now;
    snapping = false;

    const direction = Math.sign(event.deltaY);
    const index = stopIndex;
    const next = stops[index + direction];
    const bounds = stops[index].getBoundingClientRect();
    const top = index === 0 ? -window.scrollY : bounds.top - nav.offsetHeight;
    const bottom = bounds.bottom + (index === 0 ? nav.offsetHeight : 0)
      + (index === stops.length - 1 ? footer.offsetHeight : 0);
    if (!next || (direction > 0 ? bottom > window.innerHeight + 2 : top < -2)) return;

    event.preventDefault();
    if (Math.sign(distance) !== direction) distance = 0;
    distance += event.deltaMode === 0 ? event.deltaY : event.deltaY * 24;
    if (Math.abs(distance) < 20) return;

    snapping = true;
    distance = 0;
    const alignStart = direction > 0 || next === latest || next === sections[0];
    next.scrollIntoView({ block: alignStart ? 'start' : 'end', behavior: 'smooth' });
  }, { passive: false });
});
