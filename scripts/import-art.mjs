// Converts the drawn characters in art/ into game assets in public/assets.
// Usage: node scripts/import-art.mjs
import sharp from 'sharp';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';

const out = 'public/assets';
const webp = (img) => img.webp({ quality: 90, alphaQuality: 100 });

// Whole characters: trim the empty border, 256 px tall is plenty for a ~80 px sprite on a 2x screen.
await webp(sharp('art/rata.png').trim().resize({ height: 256 })).toFile(`${out}/rata.webp`);

// Puppets come as separate pieces; cut them out and keep them at 1/4 of the sheet size.
// The piece numbers (see cut-parts.mjs) are what RIGS in GameScene.ts refers to:
// jabali: 0 body, 1 head, 2 rear near leg, 3 rear far leg, 4 front near leg, 5 front far leg.
// guardia: 0 head, 1 far arm, 2 torso, 3 near arm with net, 4 far leg, 5 near leg.
const tmp = 'art/.parts';
mkdirSync(tmp, { recursive: true });
for (const key of ['jabali', 'guardia'])
  execFileSync('node', ['scripts/cut-parts.mjs', `art/${key}-partes.png`, `${tmp}/${key}`], { stdio: 'inherit' });
for (const f of readdirSync(tmp)) {
  const { width } = await sharp(`${tmp}/${f}`).metadata();
  await webp(sharp(`${tmp}/${f}`).resize({ width: Math.round(width / 4) })).toFile(`${out}/${f.replace('.png', '.webp')}`);
}
rmSync(tmp, { recursive: true });

// Zone backgrounds (3:2 from ChatGPT): centre-cropped to the 1125x900 board. Obstacles in story.ts are traced
// on this crop, so keep the crop rule if you change it (x_cell = x_src * 0.01172 - 1.5, y_cell = y_src * 0.01172).
for (const f of readdirSync('art').filter((f) => /^fondo-[\w-]+\.png$/.test(f)))
  await sharp(`art/${f}`).resize(1125, 900, { fit: 'cover' }).webp({ quality: 80 }).toFile(`${out}/${f.replace('.png', '.webp')}`);

// Guard extras: an empty-handed near arm (replaces the one holding a net) and two whole-body poses for the tackle.
// ponytail: pose regions are the boxes cut-parts.mjs finds in art/guardia-tacle.png (dive + flying cap, lying + cap);
// re-check them if that sheet is redrawn.
await webp(sharp('art/guardia-brazo.png').trim().resize({ height: 100 })).toFile(`${out}/guardia-6.webp`);
const poses = { dive: { left: 156, top: 20, width: 1173, height: 569 }, land: { left: 86, top: 594, width: 1393, height: 414 } };
for (const [name, box] of Object.entries(poses))
  await webp(sharp('art/guardia-tacle.png').extract(box).resize({ width: 300 })).toFile(`${out}/guardia-${name}.webp`);

// Vehicles that cross some zones (drawn side-on, facing right).
for (const key of ['tren-mitre', 'tecnotren', 'tornabus'])
  if (existsSync(`art/${key}.png`)) await webp(sharp(`art/${key}.png`).trim().resize({ height: 220 })).toFile(`${out}/${key}.webp`);

// Menu illustration, whole (3:2, not cropped): MenuScene fits it on the screen and fills the rest with a blurred copy.
if (existsSync('art/menu.png')) await sharp('art/menu.png').resize({ height: 900 }).webp({ quality: 80 }).toFile(`${out}/menu.webp`);

// Polaroids for the side bands (index.html): square photos of the story. Until there is an art/polaroid-N.png,
// public/assets has placeholder crops of the menu and zone art.
for (const f of readdirSync('art').filter((f) => /^polaroid-\d+\.png$/.test(f)))
  await sharp(`art/${f}`).resize(480, 480, { fit: 'cover' }).webp({ quality: 80 }).toFile(`${out}/${f.replace('.png', '.webp')}`);
