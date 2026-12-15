for (const card of document.querySelectorAll('[data-dialog]')) {
  const dialog = document.getElementById(card.dataset.dialog);
  if (!dialog?.showModal) continue;

  card.setAttribute('aria-haspopup', 'dialog');
  card.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    dialog.showModal();
  });

  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) {
      dialog.close();
    }
  });
}
