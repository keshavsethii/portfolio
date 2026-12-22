const test = require('node:test');
const assert = require('node:assert/strict');
const { mailer } = require('../routes/contact');

const settings = { MAIL_PROVIDER: 'resend', RESEND_API_KEY: 'fake-key', RESEND_FROM: 'contact@example.com' };
const message = { to: 'owner@example.com', replyTo: 'visitor@example.org', subject: 'Enquiry', text: 'Hello' };

test('Resend uses the configured sender and the visitor as reply-to', async () => {
  const send = mailer(settings, async (url, options) => {
    assert.equal(url, 'https://api.resend.com/emails');
    assert.equal(options.method, 'POST');
    assert.equal(options.headers.Authorization, 'Bearer fake-key');
    assert.deepEqual(JSON.parse(options.body), {
      from: settings.RESEND_FROM, to: [message.to], reply_to: message.replyTo,
      subject: message.subject, text: message.text,
    });
    return Response.json({ id: 'test' });
  });
  await send(message);
});

test('incomplete configuration disables sending and rejected messages do not report success', async () => {
  assert.equal(mailer({ ...settings, RESEND_API_KEY: '' }), null);
  for (const status of [200, 401, 429, 500]) {
    const send = mailer(settings, async () => Response.json({}, { status }));
    await assert.rejects(send(message));
  }
});
