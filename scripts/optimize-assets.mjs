// One-shot: optimizes the original Wollok assets into public/assets.
// Usage: node scripts/optimize-assets.mjs <path-to-wollok-assets>
import sharp from 'sharp';
import { copyFileSync, mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const src = process.argv[2];
if (!src) throw new Error('pass the source assets folder');
const out = 'public/assets';
mkdirSync(out, { recursive: true });

// Backgrounds: cover-crop to the 1125x900 board, lossy WebP.
const backgrounds = { tornaviasConBarra: 'tornaviasConBarra.png', fondoMenu: 'fondoMenu.png', mordor: 'mordor.jpg' };
// Lossless WebP keeps hard pixel edges. Characters are NOT taken from the TP (its guard was a Nintendo sprite):
// they are original art from scripts/make-sprites.mjs.
const sprites = ['titulo'];
// ponytail: audio copied as-is (no ffmpeg dependency); re-encode to Opus when music is replaced.
const audio = ['elJabali.mp3', 'wilhelm.mp3', 'jabaliGrito.mp3'];

const report = (from, to) => console.log(`${to}: ${statSync(from).size} -> ${statSync(to).size} bytes`);

for (const [key, file] of Object.entries(backgrounds)) {
  const to = join(out, `${key}.webp`);
  await sharp(join(src, file)).resize(1125, 900, { fit: 'cover' }).webp({ quality: 78 }).toFile(to);
  report(join(src, file), to);
}
for (const key of sprites) {
  const to = join(out, `${key}.webp`);
  await sharp(join(src, `${key}.png`)).webp({ lossless: true }).toFile(to);
  report(join(src, `${key}.png`), to);
}
for (const file of audio) copyFileSync(join(src, file), join(out, file));

// PWA icons: first frame of the original boar sprite on the game's dark background (run make-sprites first).
mkdirSync('public/icons', { recursive: true });
for (const size of [192, 512]) {
  const boar = await sharp('public/assets/boar.png').extract({ left: 0, top: 0, width: 21, height: 13 })
    .resize(Math.round(size * 0.8), null, { kernel: 'nearest' }).toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background: '#1b1b24' } })
    .composite([{ input: boar, gravity: 'center' }]).png().toFile(`public/icons/icon-${size}.png`);
}
