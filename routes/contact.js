const express = require('express');
const { rateLimit } = require('express-rate-limit');
const nodemailer = require('nodemailer');

function mailer(env = process.env) {
  const { SMTP_HOST: host, SMTP_USER: user, SMTP_PASS: pass } = env;
  const port = Number(env.SMTP_PORT || 465);
  if (!host || !user || !pass || !Number.isInteger(port) || port < 1 || port > 65535) return null;
  const transport = nodemailer.createTransport({
    host, port, secure: port === 465, requireTLS: true, auth: { user, pass },
    connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 15000,
    disableFileAccess: true, disableUrlAccess: true,
  });
  return message => transport.sendMail({ ...message, from: env.SMTP_FROM || user });
}

function contact(send, recipient) {
  const router = express.Router();
  const limit = rateLimit({ windowMs: 15 * 60_000, limit: 5, standardHeaders: true, legacyHeaders: false });
  router.post('/', limit, express.json({ limit: '16kb' }), async (req, res) => {
    if (!send) return res.sendStatus(503);
    if (!req.is('application/json')) return res.sendStatus(415);
    const { name, email, message, side, website } = req.body || {};
    if (website || !['development', 'cybersecurity'].includes(side) ||
        typeof name !== 'string' || !name.trim() || name.length > 80 || /[\x00-\x1f]/.test(name) ||
        typeof email !== 'string' || email.length > 254 || !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email) ||
        typeof message !== 'string' || !message.trim() || message.length > 2000) {
      return res.sendStatus(422);
    }
    try {
      await send({
        to: recipient(), replyTo: email,
        subject: 'Portfolio enquiry · ' + side,
        text: name.trim() + ' <' + email + '>\n\n' + message.trim(),
      });
      res.sendStatus(202);
    } catch {
      res.sendStatus(502);
    }
  });
  return router;
}

module.exports = { contact, mailer };
