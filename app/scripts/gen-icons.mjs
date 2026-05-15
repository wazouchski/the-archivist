/**
 * One-shot icon generator. Rasterizes a single medieval-themed SVG into the
 * PNG sizes the PWA manifest needs. Re-run after editing the SVG.
 *
 *   node scripts/gen-icons.mjs
 */
import sharp from 'sharp';
import { mkdirSync, writeFileSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(__dirname, '..', 'public');
const iconsDir = path.join(publicDir, 'icons');
mkdirSync(iconsDir, { recursive: true });

// Dark parchment background, gold ornament. Inline so the script is self-contained.
const svg = (size, maskable = false) => {
  // Maskable icons need their visual content within an 80% safe-area circle.
  const inset = maskable ? size * 0.1 : 0;
  const cx = size / 2;
  const cy = size / 2;
  const r = (size / 2) - inset;
  // Inner ornament — a stylised crown / open book symbol.
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}">
  <defs>
    <radialGradient id="bg" cx="50%" cy="50%" r="65%">
      <stop offset="0%" stop-color="#3d2b1f" />
      <stop offset="100%" stop-color="#1a0f06" />
    </radialGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#e0c878" />
      <stop offset="100%" stop-color="#8b6914" />
    </linearGradient>
  </defs>
  <rect width="${size}" height="${size}" fill="${maskable ? '#1a0f06' : 'url(#bg)'}" />
  ${maskable ? `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#bg)" />` : ''}
  <g transform="translate(${cx} ${cy})" stroke="url(#gold)" stroke-width="${size * 0.02}" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <!-- outer ring -->
    <circle r="${r * 0.78}" stroke="url(#gold)" stroke-width="${size * 0.015}" />
    <!-- four-pointed star -->
    <path d="M 0 ${-r * 0.55} L ${r * 0.12} ${-r * 0.12} L ${r * 0.55} 0 L ${r * 0.12} ${r * 0.12} L 0 ${r * 0.55} L ${-r * 0.12} ${r * 0.12} L ${-r * 0.55} 0 L ${-r * 0.12} ${-r * 0.12} Z" fill="url(#gold)" stroke="none" />
    <!-- inner circle -->
    <circle r="${r * 0.18}" fill="#1a0f06" stroke="url(#gold)" stroke-width="${size * 0.012}" />
  </g>
</svg>`;
};

async function render(size, file, maskable = false) {
  const buf = Buffer.from(svg(size, maskable));
  await sharp(buf).png().toFile(path.join(iconsDir, file));
  console.log(`  ${file} (${size}x${size}${maskable ? ' maskable' : ''})`);
}

async function main() {
  console.log('Generating PWA icons...');
  await render(192, 'icon-192.png');
  await render(512, 'icon-512.png');
  await render(512, 'icon-512-maskable.png', true);
  // Plain SVG favicon for the browser tab
  writeFileSync(path.join(publicDir, 'icon.svg'), svg(64));
  console.log('  icon.svg (favicon)');
  console.log('Done.');
}

main().catch(e => { console.error(e); process.exit(1); });
