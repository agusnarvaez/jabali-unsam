// Converts the drawn characters in art/ into game assets in public/assets.
// Usage: node scripts/import-art.mjs
import sharp from 'sharp';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';

const out = 'public/assets';
const webp = (img) => img.webp({ quality: 90, alphaQuality: 100 });

// Puppets come as sheets of separate pieces, one sheet per view; cut them out and keep them at 1/4 of the sheet size.
// The texture is <character>-<view>-<piece number> (see cut-parts.mjs); RIGS in src/scenes/puppet.ts says which is which.
// ponytail: jabali-partes-2.png is the boar's side view (its two near legs came without hooves, RIGS doesn't use them).
const SHEETS = {
  'guardia-lado': 'guardia-lado', 'guardia-frente': 'guardia-frente', 'guardia-espaldas': 'guardia-espaldas',
  'jabali-lado': 'jabali-partes-2', 'jabali-frente': 'jabali-frente',
  'rata-lado': 'rata-lado', 'rata-frente': 'rata-frente', 'rata-espaldas': 'rata-espaldas',
  'jabali-patas': 'jabali-patas', 'jabali-espaldas': 'jabali-espaldas', // the second round, if it is there yet
};
const tmp = 'art/.parts';
mkdirSync(tmp, { recursive: true });
for (const [key, sheet] of Object.entries(SHEETS))
  if (existsSync(`art/${sheet}.png`)) execFileSync('node', ['scripts/cut-parts.mjs', `art/${sheet}.png`, `${tmp}/${key}`], { stdio: 'inherit' });
for (const f of readdirSync(tmp)) {
  const { width } = await sharp(`${tmp}/${f}`).metadata();
  await webp(sharp(`${tmp}/${f}`).resize({ width: Math.round(width / 4) })).toFile(`${out}/${f.replace('.png', '.webp')}`);
}
rmSync(tmp, { recursive: true });
copyFileSync(`${out}/jabali-lado-2.webp`, `${out}/jabali-1.webp`); // the menu cursor (MenuScene) is the boar's head

// Zone backgrounds (3:2 from ChatGPT): centre-cropped to the 1125x900 board. Obstacles in story.ts are traced
// on this crop, so keep the crop rule if you change it (x_cell = x_src * 0.01172 - 1.5, y_cell = y_src * 0.01172).
for (const f of readdirSync('art').filter((f) => /^fondo-[\w-]+\.png$/.test(f)))
  await sharp(`art/${f}`).resize(1125, 900, { fit: 'cover' }).webp({ quality: 80 }).toFile(`${out}/${f.replace('.png', '.webp')}`);

// Two whole-body poses of the guard for the tackle.
// ponytail: pose regions are the boxes cut-parts.mjs finds in art/guardia-tacle.png (dive + flying cap, lying + cap);
// re-check them if that sheet is redrawn.
const poses = { dive: { left: 156, top: 20, width: 1173, height: 569 }, land: { left: 86, top: 594, width: 1393, height: 414 } };
for (const [name, box] of Object.entries(poses))
  await webp(sharp('art/guardia-tacle.png').extract(box).resize({ width: 300 })).toFile(`${out}/guardia-${name}.webp`);

// More whole-body poses, two per sheet one above the other (split at the empty row nearest the middle):
// the dive and the landing seen from the front and from the back, and being knocked over (thrown back, then lying).
const POSE_SHEETS = {
  'guardia-tacle-frente': ['dive-frente', 'land-frente'], 'guardia-tacle-espaldas': ['dive-espaldas', 'land-espaldas'],
  'guardia-golpe': ['golpe-vuela', 'golpe-tirado'],
};
for (const [sheet, names] of Object.entries(POSE_SHEETS)) {
  if (!existsSync(`art/${sheet}.png`)) continue;
  const { data, info } = await sharp(`art/${sheet}.png`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const empty = (y) => { for (let x = 0; x < info.width; x++) if (data[(y * info.width + x) * 4 + 3] > 24) return false; return true; };
  let cut = info.height >> 1;
  for (let d = 0; d < info.height / 2; d++) if (empty(cut + d) || empty(cut - d)) { cut = empty(cut + d) ? cut + d : cut - d; break; }
  const halves = [{ top: 0, height: cut }, { top: cut, height: info.height - cut }];
  for (const [i, name] of names.entries()) {
    const half = await sharp(`art/${sheet}.png`).extract({ left: 0, width: info.width, ...halves[i] }).png().toBuffer();
    await webp(sharp(await sharp(half).trim().png().toBuffer()).resize({ width: 300, height: 300, fit: 'inside' })).toFile(`${out}/guardia-${name}.webp`);
  }
}

// Power-ups (one object per sheet).
for (const key of ['mate', 'credencial'])
  if (existsSync(`art/${key}.png`)) await webp(sharp(`art/${key}.png`).trim().resize({ height: 128 })).toFile(`${out}/powerup-${key}.webp`);

// Vehicles that cross some zones (drawn side-on, facing right).
for (const key of ['tren-mitre', 'tecnotren', 'tornabus'])
  if (existsSync(`art/${key}.png`)) await webp(sharp(`art/${key}.png`).trim().resize({ height: 220 })).toFile(`${out}/${key}.webp`);

// Menu illustration, cropped to the screen.
if (existsSync('art/menu.png')) await sharp('art/menu.png').resize(1125, 900, { fit: 'cover' }).webp({ quality: 80 }).toFile(`${out}/menu.webp`);
