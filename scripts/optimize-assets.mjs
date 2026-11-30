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
// Pixel-art sprites: lossless WebP keeps hard edges.
// The characters are not here: they come from art/ via import-art.mjs (the TP guard was a Nintendo sprite).
const sprites = ['trampa', 'corazonLleno', 'corazonVacio', 'titulo'];
// ponytail: audio copied as-is (no ffmpeg dependency); re-encode to Opus when music is replaced.
const audio = ['wilhelm.mp3', 'jabaliGrito.mp3']; // the TP's music (elJabali.mp3) is left out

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

// PWA icons: the jabalí on the game's dark background.
mkdirSync('public/icons', { recursive: true });
for (const size of [192, 512]) {
  const boar = await sharp(join(src, 'jabaliDer.png')).resize(Math.round(size * 0.8), null, { kernel: 'nearest' }).toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background: '#1b1b24' } })
    .composite([{ input: boar, gravity: 'center' }]).png().toFile(`public/icons/icon-${size}.png`);
}
