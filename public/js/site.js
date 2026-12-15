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
});
