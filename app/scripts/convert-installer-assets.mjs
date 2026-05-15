/**
 * convert-installer-assets.mjs — turn source PNGs into the BMP/ICO files
 * the Inno Setup installer expects, at exact required dimensions.
 *
 * Lives in app/scripts/ so it can import `sharp` from app/node_modules,
 * but reads inputs from and writes outputs to the installer/ folder.
 *
 *   app/scripts/convert-installer-assets.mjs   ← this file
 *   installer/source/wizard-side.png           ← put your art here
 *   installer/source/wizard-header.png
 *   installer/source/app-icon.png
 *   installer/wizard-side.bmp                  ← gets written here
 *   installer/wizard-header.bmp
 *   installer/app-icon.ico
 *
 * Run from anywhere:
 *   node app/scripts/convert-installer-assets.mjs
 *
 * Or via npm script (we add one in package.json):
 *   npm run convert-installer-assets
 *
 * Anything missing from source\ is silently skipped (the stubs that
 * build.bat generates remain in place).
 */

import sharp from 'sharp';
import { existsSync, mkdirSync, writeFileSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// app/scripts → app → project root → installer
const INSTALLER = path.resolve(__dirname, '..', '..', 'installer');
const SOURCE    = path.join(INSTALLER, 'source');

if (!existsSync(INSTALLER)) {
  console.error(`Could not find installer folder at ${INSTALLER}`);
  process.exit(1);
}
if (!existsSync(SOURCE)) {
  mkdirSync(SOURCE, { recursive: true });
  console.log(`Created ${SOURCE}.`);
  console.log(`Drop your source PNGs there and re-run.`);
  process.exit(0);
}

/**
 * Encode raw RGB pixels (top-down, width*height*3 bytes) into a 24-bit
 * uncompressed Windows BMP buffer. Inno Setup wants BMP (it won't read
 * PNG for its wizard art) and modern sharp dropped BMP output — so we
 * write the container ourselves. Format is well-defined and trivial.
 */
function encodeBMP24(rgb, width, height) {
  const padding = (4 - ((width * 3) % 4)) % 4;    // each row 4-byte aligned
  const rowSize = width * 3 + padding;
  const pixelSize = rowSize * height;
  const fileSize = 54 + pixelSize;
  const out = Buffer.alloc(fileSize);

  // BITMAPFILEHEADER (14 bytes)
  out.write('BM', 0, 'ascii');
  out.writeUInt32LE(fileSize, 2);
  out.writeUInt32LE(0, 6);
  out.writeUInt32LE(54, 10);                       // pixel data offset

  // BITMAPINFOHEADER (40 bytes)
  out.writeUInt32LE(40, 14);                       // header size
  out.writeInt32LE(width, 18);
  out.writeInt32LE(height, 22);                    // positive = bottom-up
  out.writeUInt16LE(1, 26);                        // planes
  out.writeUInt16LE(24, 28);                       // bits per pixel
  out.writeUInt32LE(0, 30);                        // BI_RGB (no compression)
  out.writeUInt32LE(pixelSize, 34);
  out.writeInt32LE(2835, 38);                      // x ppm (~72 DPI)
  out.writeInt32LE(2835, 42);
  out.writeUInt32LE(0, 46);
  out.writeUInt32LE(0, 50);

  // Pixel data — BMP is BGR, bottom-up
  for (let y = 0; y < height; y++) {
    const srcRow = (height - 1 - y) * width * 3;   // flip vertical
    const dstRow = 54 + y * rowSize;
    for (let x = 0; x < width; x++) {
      out[dstRow + x * 3 + 0] = rgb[srcRow + x * 3 + 2]; // B
      out[dstRow + x * 3 + 1] = rgb[srcRow + x * 3 + 1]; // G
      out[dstRow + x * 3 + 2] = rgb[srcRow + x * 3 + 0]; // R
    }
    // remaining `padding` bytes are already zero (Buffer.alloc)
  }
  return out;
}

async function makeBmp(srcName, outName, width, height) {
  const src = path.join(SOURCE, srcName);
  if (!existsSync(src)) {
    console.log(`  - skip ${outName}  (no ${srcName} in source\\)`);
    return;
  }
  // Resize, flatten alpha onto obsidian, request raw RGB top-down
  const rgb = await sharp(src)
    .resize(width, height, { fit: 'cover', position: 'centre' })
    .flatten({ background: { r: 26, g: 15, b: 6 } })  // obsidian
    .removeAlpha()
    .raw()
    .toBuffer();
  const bmp = encodeBMP24(rgb, width, height);
  writeFileSync(path.join(INSTALLER, outName), bmp);
  console.log(`  + ${outName}  (${width}x${height})`);
}

async function makeIco() {
  const src = path.join(SOURCE, 'app-icon.png');
  if (!existsSync(src)) {
    console.log('  - skip app-icon.ico  (no app-icon.png in source\\)');
    return;
  }
  const sizes = [16, 32, 48, 256];
  const buffers = await Promise.all(
    sizes.map(s => sharp(src).resize(s, s, { fit: 'cover' }).png().toBuffer())
  );
  // ICONDIR header (6 bytes) + ICONDIRENTRY * N (16 bytes each)
  let offset = 6 + 16 * sizes.length;
  const entries = sizes.map((sz, i) => {
    const buf = buffers[i];
    const e = Buffer.alloc(16);
    e.writeUInt8(sz === 256 ? 0 : sz, 0);
    e.writeUInt8(sz === 256 ? 0 : sz, 1);
    e.writeUInt8(0, 2);
    e.writeUInt8(0, 3);
    e.writeUInt16LE(1, 4);
    e.writeUInt16LE(32, 6);
    e.writeUInt32LE(buf.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += buf.length;
    return e;
  });
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sizes.length, 4);
  writeFileSync(
    path.join(INSTALLER, 'app-icon.ico'),
    Buffer.concat([header, ...entries, ...buffers])
  );
  console.log(`  + app-icon.ico  (multi-size: ${sizes.join(', ')})`);
}

console.log(`Reading from: ${SOURCE}`);
console.log(`Writing to:   ${INSTALLER}`);
console.log('');
await makeBmp('wizard-side.png',   'wizard-side.bmp',   164, 314);
await makeBmp('wizard-header.png', 'wizard-header.bmp',  55,  58);
await makeIco();
console.log('\nDone.');
