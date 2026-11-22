// Converts the drawn characters in art/ into game assets in public/assets.
// Usage: node scripts/import-art.mjs
import sharp from 'sharp';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync } from 'node:fs';

const out = 'public/assets';
const webp = (img) => img.webp({ quality: 90, alphaQuality: 100 });

// Whole characters: trim the empty border, 256 px tall is plenty for a ~80 px sprite on a 2x screen.
for (const key of ['guardia', 'rata']) {
  await webp(sharp(`art/${key}.png`).trim().resize({ height: 256 })).toFile(`${out}/${key}.webp`);
}

// The jabalí comes as separate pieces; cut them out and keep them at 1/4 of the sheet size.
// Order (see cut-parts.mjs): 0 body, 1 head, 2 rear near leg, 3 rear far leg, 4 front near leg, 5 front far leg.
const tmp = 'art/.parts';
mkdirSync(tmp, { recursive: true });
execFileSync('node', ['scripts/cut-parts.mjs', 'art/jabali-partes.png', `${tmp}/jabali`], { stdio: 'inherit' });
for (const f of readdirSync(tmp)) {
  const { width } = await sharp(`${tmp}/${f}`).metadata();
  await webp(sharp(`${tmp}/${f}`).resize({ width: Math.round(width / 4) })).toFile(`${out}/${f.replace('.png', '.webp')}`);
}
rmSync(tmp, { recursive: true });
