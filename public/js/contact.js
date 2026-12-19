(() => {
  const dialog = document.querySelector('#enquiry');
  if (!dialog?.showModal) return;
  const trigger = document.querySelector('#write-message');
  const form = document.querySelector('#message-form');
  const status = form.querySelector('[role=status]');
  const submit = form.querySelector('button');
  const initial = status.textContent;
  trigger.hidden = false;
  trigger.addEventListener('click', () => dialog.showModal());
  form.addEventListener('input', () => { status.textContent = initial; });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const data = Object.fromEntries(new FormData(form));
    if (!data.name.trim() || !data.message.trim()) {
      status.textContent = 'Enter your name and a message.';
      return;
    }
    if (form.dataset.direct !== 'true') {
      const subject = encodeURIComponent('Portfolio enquiry · ' + data.side);
      const body = encodeURIComponent(data.name + ' <' + data.email + '>\n\n' + data.message);
      location.href = 'mailto:' + form.dataset.email + '?subject=' + subject + '&body=' + body;
      return;
    }
    submit.disabled = true;
    status.textContent = 'Sending…';
    try {
      const response = await fetch(form.action, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
      });
      if (response.status === 202) {
        form.reset();
        status.textContent = 'Message sent. Thanks for reaching out!';
      } else if (response.status === 429) {
        status.textContent = 'Too many attempts. Try again in 15 minutes.';
      } else if (response.status === 422) {
        status.textContent = 'Check your name, email and message.';
      } else throw new Error();
    } catch {
      status.textContent = 'Could not confirm delivery. Email ' + form.dataset.email + ' directly.';
    } finally {
      submit.disabled = false;
    }
  });
})();
