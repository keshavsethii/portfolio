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
  const menu = document.querySelector('#menu');
  const navigation = document.querySelector('#navigation');
  const desktop = window.matchMedia('(min-width: 768px)');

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

  function setMenu(open) {
    menu.hidden = desktop.matches;
    menu.setAttribute('aria-expanded', open);
    navigation.hidden = !desktop.matches && !open;
  }

  setMenu(false);
  desktop.addEventListener('change', () => setMenu(false));
  menu.addEventListener('click', () => setMenu(navigation.hidden));
  navigation.addEventListener('click', event => {
    if (event.target.closest('a')) setMenu(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !menu.hidden && !navigation.hidden) {
      setMenu(false);
      menu.focus();
    }
  });
});
