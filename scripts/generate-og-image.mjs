// Builds public/og-image.png (2400x1260), the social-share preview, same
// layout as the sibling NoodleGames (see weave/scripts/generate-og-image.mjs).
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import sharp from 'sharp';

const __dirname = dirname(fileURLToPath(import.meta.url));
const WIDTH = 2400;
const HEIGHT = 1260;
const INK = '#ffcf33';
const LIGHT = '#f4f2ec';
const TEXT_SECONDARY = '#bdb9ae';
const TEXT_DIM = '#7a776f';

// Same quill mark as GameLogo.jsx, scaled from its 48x48 viewBox.
const icon = `
  <g transform="translate(830, 300) scale(3.6)">
    <path d="M 42 5 C 28 7 17 17 13 31 C 22 30 33 24 38 15 C 34 16 31 16 29 15 C 34 13 39 10 42 5 Z" fill="${LIGHT}" />
    <path d="M 42 5 C 30 14 20 25 12 37" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round" />
    <path d="M 12 37 L 8 43 L 14.5 39.5 Z" fill="${INK}" />
    <path d="M 6 45 H 30" stroke="${INK}" stroke-width="2.6" stroke-linecap="round" />
  </g>`;

const svg = `
<svg width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#1c1c1c" />
      <stop offset="55%" stop-color="#121212" />
      <stop offset="100%" stop-color="#0a0a0a" />
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="25%" r="55%">
      <stop offset="0%" stop-color="${INK}" stop-opacity="0.2" />
      <stop offset="100%" stop-color="${INK}" stop-opacity="0" />
    </radialGradient>
  </defs>
  <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#bg)" />
  <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#glow)" />
  ${icon}
  <text x="1030" y="470" font-family="Arial, Helvetica, sans-serif" font-weight="800" font-size="200" fill="${LIGHT}">Quill</text>
  <text x="${WIDTH / 2}" y="660" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="62" fill="${TEXT_SECONDARY}">A daily mini crossword with a twist.</text>
  <text x="${WIDTH / 2}" y="740" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="62" fill="${TEXT_SECONDARY}">Crack the category hiding in the grid.</text>
  <text x="${WIDTH / 2}" y="880" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="38" letter-spacing="4" fill="${TEXT_DIM}">NOODLEGAMES · DAILY WORD PUZZLE</text>
</svg>`;

const out = join(__dirname, '../public/og-image.png');
await sharp(Buffer.from(svg)).png().toFile(out);
console.log(`Wrote ${out}`);
