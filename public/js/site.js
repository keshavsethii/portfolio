const root = document.documentElement;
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
  let active;

  function updateNavigation() {
    const offset = (window.innerHeight + nav.offsetHeight) / 2;
    const index = sections.findLastIndex(section => section.getBoundingClientRect().top <= offset);
    const current = links[Math.max(index, 0)];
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
    updateNavigation();
  }

  measureLayout();
  const observer = new ResizeObserver(measureLayout);
  for (const element of [header, nav, footer]) observer.observe(element);
  window.addEventListener('scroll', updateNavigation, { passive: true });
  window.addEventListener('hashchange', updateNavigation);
  window.addEventListener('resize', updateNavigation);
  window.addEventListener('load', updateNavigation);

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let lastWheel = 0;
  let snapping = false;
  let distance = 0;

  window.addEventListener('wheel', event => {
    if (reducedMotion.matches || event.ctrlKey || event.shiftKey || !event.cancelable ||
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
    const index = links.indexOf(active);
    const next = sections[index + direction];
    const bounds = sections[index].getBoundingClientRect();
    const top = index === 0 ? -window.scrollY : bounds.top - nav.offsetHeight;
    const bottom = bounds.bottom + (index === 0 ? nav.offsetHeight : 0)
      + (index === sections.length - 1 ? footer.offsetHeight : 0);
    if (!next || (direction > 0 ? bottom > window.innerHeight + 2 : top < -2)) return;

    event.preventDefault();
    if (Math.sign(distance) !== direction) distance = 0;
    distance += event.deltaMode === 0 ? event.deltaY : event.deltaY * 24;
    if (Math.abs(distance) < 20) return;

    snapping = true;
    distance = 0;
    next.scrollIntoView({ block: direction > 0 ? 'start' : 'end', behavior: 'smooth' });
  }, { passive: false });
});
