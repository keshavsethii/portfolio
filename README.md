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

## Production preparation

Use a Render Node web service with the repository root as its working directory. Keep it separate from the existing domain until launch approval. Plan managed PostgreSQL and external object storage for the later admin portal. Do not store future uploads on the application filesystem.

| Setting | Value |
| --- | --- |
| Build | `npm ci --include=dev && npm run build` |
| Start | `npm start` |
| Node | 24 LTS |
| PORT | `3000` |
| Health check | `/healthz` |
| NODE_ENV | `production` |
| SITE_URL | `https://keshavsethi.app` |
| PUBLIC_SITE | `false` until launch |

Set variables on the host or copy `.env.example` to the ignored `.env` for local configuration. Do not commit secrets. Set the same origin at build time and runtime. Only production with `PUBLIC_SITE=true` enables indexing and HSTS. Preview mode sends a noindex header and disallows crawling. This does not restrict access to the site.

Before switching DNS, verify the preview host, save the old DNS records for rollback, and confirm the existing website can be replaced. After HTTPS works on the intended domain, enable public mode and restart. Verify `/robots.txt`, `/sitemap.xml`, canonical links, social image URLs, both portfolio modes, a case study and the 404 page. Check the contact and résumé destinations before sharing.
