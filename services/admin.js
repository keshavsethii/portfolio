const { randomBytes } = require('node:crypto');
const { OAuth2Client } = require('google-auth-library');
const { MongoStore } = require('connect-mongo');

async function adminConfig(origin, connection) {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const secret = process.env.SESSION_SECRET;
  if (!email || !clientId || !clientSecret || !secret || secret.length < 32 || !connection) {
    return null;
  }

  const production = process.env.NODE_ENV === 'production';
  const base = production ? origin : 'http://localhost:3000';
  const google = new OAuth2Client(clientId, clientSecret, base + '/admin/auth/google/callback');
  const owners = connection.db.collection('adminOwners');
  const store = MongoStore.create({
    client: connection.getClient(),
    dbName: connection.name,
    collectionName: 'adminSessions',
  });

  return {
    email, secret, store, production, portfolios: connection.db.collection('portfolios'),
    client: connection.getClient(), media: connection.db.collection('media'),
    async authorization() {
      const state = randomBytes(32).toString('base64url');
      const nonce = randomBytes(32).toString('base64url');
      const { codeVerifier, codeChallenge } = await google.generateCodeVerifierAsync();
      const url = google.generateAuthUrl({
        scope: ['openid', 'email'],
        prompt: 'select_account',
        state, nonce,
        code_challenge_method: 'S256',
        code_challenge: codeChallenge,
      });
      return { url, pending: { state, nonce, codeVerifier, expires: Date.now() + 300000 } };
    },
    async verify(code, pending) {
      const { tokens } = await google.getToken({ code, codeVerifier: pending.codeVerifier });
      const ticket = await google.verifyIdToken({ idToken: tokens.id_token, audience: clientId });
      const claims = ticket.getPayload();
      if (!claims?.sub || claims.nonce !== pending.nonce || claims.email_verified !== true ||
          claims.email?.toLowerCase() !== email) return null;

      const owner = await owners.findOneAndUpdate(
        { _id: 'owner' },
        { $setOnInsert: { subject: claims.sub, email, createdAt: new Date() } },
        { upsert: true, returnDocument: 'after' },
      );
      return owner.subject === claims.sub ? claims.sub : null;
    },
    async isOwner(subject) {
      return Boolean(await owners.findOne({ _id: 'owner', subject, email }));
    },
  };
}

module.exports = adminConfig;
