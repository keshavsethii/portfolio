const path = require('node:path');
const fs = require('node:fs/promises');
const sharp = require('sharp');
const loadContent = require('../services/content');
const createSite = require('../services/site');

const output = path.join(__dirname, '../public/social');

function escapeXml(text) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

async function generate() {
  const content = await loadContent();
  const { pages, origin } = createSite(content);
  await fs.mkdir(output, { recursive: true });
  for (const page of pages) {
    await fs.writeFile(path.join(output, page.key + '.png'), await renderCard(content, page, origin));
  }
}

async function renderCard({ profile, categories }, page, origin) {
    const mode = profile[page.side];
    const title = page.title || (page.key === 'blockchain' ? categories.blockchain : profile.name);
    const label = page.title || page.key === 'blockchain' ? profile.name : mode.role;
    const accent = page.side === 'development' ? '#ff6031' : '#45d5b7';
    const size = Math.min(90, Math.floor(1050 / title.length));
    const canvas = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
      <rect width="1200" height="630" fill="#fcf9f1"/>
      <path d="M70 148H1130M70 505H1130" stroke="#191815" stroke-width="2"/>
      <g font-family="sans-serif" fill="#191815">
        <text x="70" y="105" font-size="55" font-weight="bold">KS</text>
        <circle cx="84" cy="225" r="11" fill="${accent}"/>
        <text x="112" y="234" font-size="26">${escapeXml(categories[page.side])}</text>
        <text x="67" y="350" font-size="${size}" font-weight="bold">${escapeXml(title)}</text>
        <text x="70" y="419" font-size="32">${escapeXml(label)}</text>
        <text x="70" y="574" font-size="27">${escapeXml(new URL(origin).host)}</text>
      </g>
    </svg>`);
    const artwork = path.join(__dirname, '../public/images', mode.illustration + '.svg');
    const image = await sharp(artwork).resize(440).png().toBuffer();
    return sharp(canvas).composite([{ input: image, top: 148, left: 710 }]).png().toBuffer();
}

module.exports = renderCard;
if (require.main === module) generate().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
