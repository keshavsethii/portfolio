# Keshav Sethi portfolio

Node.js 24 LTS, Express and EJS. Run all commands from the repository root.

## Local preview

1. Run `npm ci --include=dev` to install the locked dependencies.
2. Run `npm run dev` and open `http://localhost:3000`. The server uses only port 3000.
3. Use `npm run watch:css` in another terminal when editing Tailwind styles or template classes.

For a production-style start, run `npm run build` followed by `npm start`. Build tools generate CSS and nine PNG social cards in ignored directories. Rebuild when editing content, icons, styles or templates. Restart the server after editing JSON or environment settings.

## Content

- Edit shared profile details, portrait path, updates and mode-specific copy in `data/profile.json`. Replace sample updates before launch. Place photos under `public/images` and reference them with a site-relative path.
- Edit education, skills and résumé in `data/background.json`, public links in `data/contact.json` and credentials in `data/achievements.json` and `data/certifications.json`.
- For each project, use a unique lowercase hyphenated slug in `data/projects.json`, a matching Markdown file under `content/projects` and a trusted preview template under `views/previews`. Keep public links and résumé details suitable for publication.
- The sitemap uses the project catalog. The canonical Development URL is the root. Old section URLs redirect to anchors.

## MongoDB and Mongoose

Without `MONGODB_URI` the portfolio reads local JSON and Markdown. With it, the build and server read the published MongoDB snapshot. A failed connection or missing record stops startup instead of silently showing older files.

1. Run `npm run db:check` to validate the source files offline.
2. For Atlas, create a database user with read/write access only to the portfolio database and allow the connecting machine's IP. Copy `.env.example` to `.env` if you have no local environment file yet.
3. Put the connection string in `MONGODB_URI` and set `MONGODB_DB` to a dedicated database name. It defaults to `portfolio` and overrides the database name in the URI. Keep credentials out of Git and chat.
4. Run `npm run db:seed` once. It inserts the versioned `published` document into `portfolios` only when absent. Repeating the command preserves existing edits. Keep the source files as a baseline and back up persistent data separately.
5. Run `npm run build` and `npm start`. Use the same database settings in both environments. Admin publishing refreshes the running server and its social cards. Restart after manual database edits. Clear `MONGODB_URI` and rebuild to switch back to file mode.

The single document holds public content and case-study text together. Media files, future owner credentials and sessions stay outside it. Port 3000 is reserved for Express during normal use.

## Owner sign-in

The private entry point is `/admin`. There is no public registration. The portal returns 503 until MongoDB, the owner email, Google OAuth credentials and a session secret are configured.

1. In [Google Auth Platform](https://console.cloud.google.com/auth/clients), configure the app audience and branding. For an external app in testing, include your owner account as a test user.
2. Create a **Web application** OAuth client. Add the exact authorized redirect URI `http://localhost:3000/admin/auth/google/callback` for development. Use a separate production client with `https://keshavsethi.me/admin/auth/google/callback` after the portfolio has control of the domain.
3. Keep the existing MongoDB settings. Add `ADMIN_EMAIL=ks.keshavsethi@gmail.com`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `SESSION_SECRET` to the ignored local `.env`. Generate a fresh session secret with `node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"`. Never post secrets or commit this file.
4. Restart with `npm start`, open `http://localhost:3000/admin` and sign in. Use development mode locally. Production uses the HTTPS site origin, secure cookies and one trusted reverse proxy. Limit direct access to the origin behind that proxy.

Only the configured verified Google email can claim the singleton owner record. The first successful sign-in binds Google's subject identifier in `adminOwners`. Changing the email setting alone cannot transfer access. The login uses only the openid and email scopes. No OAuth tokens are retained. Sessions in `adminSessions` expire after 30 minutes. Use Sign out to end the current session.

If access is lost, recover the original Google account first. For a deliberate account transfer, stop the service, back up the database, rotate the session secret, revoke existing sessions and have the database administrator verify and reset the owner binding before configuring the replacement account. There is no public reset route.

### Editing private drafts

Open `/admin` for the read-only overview. Select a section and choose **Edit** beside the item you want to change. **Cancel** discards the form. **Save draft** changes only that group and returns to the summary. Open **Review draft** to preview both modes and publish. The first save copies published content into a separate `draft` document in the same MongoDB collection. Each save checks the revision across all sections. If a second tab saves first, copy your changes and reopen the editor before retrying. The public site reads only `published`.

1. Use **New project** to create a permanent URL slug. Enter one category per line, including development or cybersecurity. Use Markdown for the case study. Raw HTML is disabled.
2. Open **Projects → Manage** to reorder, hide, show or remove projects. Hiding also removes the direct project page and sitemap entry when published. Deleting requires typing the slug. Keep a separate copy of unpublished work before deleting it.
3. Under **Images**, choose a portrait or project cover and upload a JPEG, PNG or WebP up to 4 MiB and 20 megapixels. Add a description for covers. The server crops and converts images to WebP in MongoDB. The résumé field accepts a hosted HTTPS link.
4. Preview both modes through the private links. Publishing replaces the shared database's public snapshot for both modes, including when initiated on localhost. Use a separate database for staging. Confirm only after review.
5. Under **Version history**, restore a prior version to the draft, preview it and publish to roll back. Restoring replaces any unpublished edits. The latest 20 archives appear in the UI. Old versions and image blobs remain in the database for recovery.

Publishing requires a transaction-capable MongoDB deployment such as Atlas. Use one application instance. A publish refreshes the instance that handled the request. Restart other instances sharing the database to load the new version. Before production use, verify backups and rehearse restoring the portfolio and media collections together in isolation. Keep owner records secure and invalidate sessions after recovery.

Run `npm test` for isolated form and Express workflow tests. These use simulated identity and storage. They do not publish to Atlas or open a listening port.

### Résumé and search settings

Under **Library → Résumé**, upload a readable, unencrypted PDF up to 4 MiB. Download the saved draft to check it. The PDF takes precedence over the Contact & education link. Removing it restores the link, or hides the button if there is no link. Publish after review. Previous versions can retain older files.

Use **Search & sharing** for the Development, Cybersecurity and Blockchain titles and descriptions. Project editors have their own search fields. Blank values use the existing defaults. Check the browser title and page source in the private preview. Search indexing is still controlled by the production settings.

### Backups and recovery

Run `npm run db:backup` from the project root with a snapshot-capable MongoDB connection. The command creates a timestamped folder under Git-ignored `backups/`. It contains unencrypted BSON for published content, drafts, history, media and owner identity. Sessions and environment secrets are excluded. Keep the folder private and copy it to encrypted storage outside this machine. Backups are manual.

For recovery, use a trusted snapshot. Configure the shell's `MONGODB_URI` for an isolated recovery server with permission to create a database. Run `npm run db:restore -- snapshot-1234567890` using the actual folder name. The command checks file hashes, schemas and media references, writes a new randomly named recovery database and checks readback. Only use a database printed as verified. A failed run can leave a partial recovery database.

Set `MONGODB_DB` to the verified name on the recovery server and use a fresh session secret. Check the owner account, both portfolio modes, draft, history and downloads before switching production. Keep the previous database available for rollback.

### Cybersecurity writeups

Open `/admin/edit/new-writeup`, choose a permanent lowercase slug and save the Markdown draft. Use **Preview** on the saved article. New articles are private by default. A private article remains in the database and backups when you publish the portfolio, but has no public route or sitemap entry.

Choose **List on Cybersecurity when published**, save, then use **Review draft**. Listed entries appear newest first under Cybersecurity only. Set an entry back to private and publish to unlist it. The section disappears when the last post is unlisted. Titles and summaries supply search metadata. Raw HTML is escaped. Fenced code supports JavaScript, Python, Bash, JSON, HTML and CSS highlighting.

The Cybersecurity dashboard previews the three most recent listed writeups below the mode switch. Publication dates default to the UTC date on first publication. Older undated posts appear last. Add a known publication date in the editor to backfill them. Reading times use 220 words per minute.

### Contact form

Both modes include a message form directly in Contact. Without a configured provider the visitor reviews and sends the message in their own email app. Direct links remain available without JavaScript. Private previews disable form delivery.

The free Render service uses [Resend over HTTPS](https://resend.com/docs/api-reference/emails/send-email) because [Render blocks SMTP on free services](https://render.com/docs/free). Set `MAIL_PROVIDER=resend`, `RESEND_FROM` and `RESEND_API_KEY` on Render. Resend takes priority when a key is present. Leave those fields empty locally to keep Gmail SMTP.

For server delivery set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER` and `SMTP_PASS` in the ignored environment file and restart. Port 465 uses implicit TLS. Other ports require STARTTLS. Set `SMTP_FROM` to a verified sender address if the username is not an email. Messages go to the published contact email and replies go to the visitor. The app does not store messages in MongoDB. Each server process allows five attempts per IP per 15 minutes.

### Visitor analytics

Open **Analytics** in the private editor at `/admin/analytics`. Today, this month and all time use UTC. Mode visits count landing page views. Opening a project card and visiting a case study have separate counts. Contact totals include navigation to Contact, form button clicks and contact links. Résumé totals count clicks. Screen size is based on viewport width.

The public site stores the last visit date in the browser to estimate first visits per day, month and lifetime. Different browsers and clearing storage can increase counts. Blocked storage, disabled scripts, failed requests and privacy preferences can reduce them. The script skips Do Not Track and Global Privacy Control, admin previews and error pages. Public event counts are approximate and can include automated traffic.

With production mode, `PUBLIC_SITE=true` and MongoDB connected, one document per UTC day in `trafficDaily` stores aggregate counters. The dashboard uses the current public catalog for article and project rankings. The analytics collection contains no visitor identifiers, raw IP addresses or message contents. It is separate from content backups. Local and unpublished runs keep counters in memory only. Restart to clear those test visits.

### GitHub activity

Both dashboard modes show the most recently pushed featured repository among the profile's 100 most recently pushed public repositories. Forks, archived repositories and hidden projects are excluded. The server refreshes the cache in the background on visits at most once every 15 minutes. On failure the last response is usable for 24 hours. With no matching data only the manually edited updates appear. No GitHub token is required.

## Production preparation

Use a Render Node web service with the repository root as its working directory. Keep it separate from the existing domain until launch approval. Include the MongoDB media collection in backups.

| Setting | Value |
| --- | --- |
| Build | `npm ci --include=dev && npm test && npm run build` |
| Start | `npm start` |
| Node | 24 LTS |
| PORT | `3000` |
| Health check | `/healthz` |
| NODE_ENV | `production` |
| SITE_URL | `https://keshavsethi.me` |
| PUBLIC_SITE | `false` until launch |

Set variables on the host or copy `.env.example` to the ignored `.env` for local configuration. Do not commit secrets. Set the same origin at build time and runtime. Only production with `PUBLIC_SITE=true` enables indexing and HSTS. Preview mode sends a noindex header and disallows crawling. This does not restrict access to the site.

### Launch checklist

1. Review the public content, unlist the test writeup and back up Atlas. Preview deployments are accessible to anyone with the URL, even with indexing off.
2. [Verify the sending domain in Resend](https://resend.com/domains) using the DNS records it supplies for `contact.keshavsethi.me`. Create a sending-only API key scoped to that subdomain. The Blueprint uses `Portfolio <contact@contact.keshavsethi.me>` as the sender.
3. Configure the production Google OAuth client with `https://keshavsethi.me/admin/auth/google/callback`. Sign in from the custom domain once HTTPS is ready. Keep the development client for localhost.
4. After pushing to main, use New → Blueprint in Render and review `render.yaml`. Provide the Atlas URI, production Google client ID and secret, and Resend key through the Render prompts. Render generates the session secret. Allow the service's outbound addresses in Atlas. If the initial build cannot reach Atlas, retry after updating network access.
5. Run `npm run check:site -- https://YOUR-SERVICE.onrender.com` against the preview. Check both modes and email delivery. This script performs read-only checks and sends no mail.
6. Add `keshavsethi.me` to the Render service and use the DNS records shown by Render. Leave the existing .app website alone. Verify HTTPS, login, logout and contact delivery on the custom domain.
7. When ready to index, set `PUBLIC_SITE` to `"true"` in the Blueprint and sync. Run `npm run check:site -- https://keshavsethi.me --live`. Keep the prior DNS settings and release for rollback. Automatic Git deploys are disabled in the Blueprint.
