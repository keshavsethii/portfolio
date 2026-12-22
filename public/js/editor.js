const editor = document.querySelector('.editor > form');
const statusLabel = document.getElementById('save-state');
let dirty = Boolean(editor.querySelector('[role="alert"]'));
function updateEditor() {
  dirty = true;
  statusLabel.textContent = 'Unsaved changes';
}
if (dirty) updateEditor();
editor.addEventListener('input', updateEditor);
editor.addEventListener('submit', () => { dirty = false; });
document.getElementById('cancel-edit').addEventListener('click', event => {
  if (!event.ctrlKey && !event.metaKey && !event.shiftKey) dirty = false;
});
window.addEventListener('beforeunload', event => {
  if (!dirty) return;
  event.preventDefault();
  event.returnValue = true;
});
for (const field of editor.querySelectorAll('[maxlength="100"], [maxlength="300"]')) {
  const count = document.createElement('span');
  count.className = 'field-length';
  field.after(count);
  const update = () => { count.textContent = field.value.length + ' / ' + field.maxLength; };
  field.addEventListener('input', update);
  update();
}
