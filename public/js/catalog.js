const filters = document.querySelectorAll('[data-filter]');
const cards = document.querySelectorAll('[data-categories]');
const total = document.querySelector('#total');

function filterProjects() {
  const selection = new URLSearchParams(location.search).get('category');
  const active = Array.from(filters).find(link => link.dataset.filter === selection) || filters[0];
  const category = active.dataset.filter;
  let count = 0;

  for (const link of filters) link.setAttribute('aria-current', link === active);
  for (const card of cards) {
    card.hidden = category !== 'all' && !card.dataset.categories.split(' ').includes(category);
    if (!card.hidden) count++;
  }
  total.textContent = count + (count === 1 ? ' project' : ' projects');
}

for (const link of filters) {
  link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (link.getAttribute('aria-current') === 'true') return;
    const category = link.dataset.filter;
    const url = category === 'all' ? '/#work' : '/?category=' + category + '#work';
    history.pushState(null, '', url);
    filterProjects();
  });
}

window.addEventListener('popstate', filterProjects);
filterProjects();
