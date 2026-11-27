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
  'jabali-patas': 'jabali-patas', 'jabali-espaldas': 'jabali-espaldas',
  // The march: militants (0–2 faces, 3 torso, 4 upper arm, 5 forearm with a stick, 6 thigh, 7 calf) and what they carry
  // (0 Argentine flag, 1 red flag, 2 bombo, 3 mallet, 4 banner from the front, 5 banner side-on).
  'militante-lado': 'militante-lado', 'militante-frente': 'militante-frente', 'militante-espaldas': 'militante-espalda',
  marcha: 'marcha-cosas',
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

// More whole-body poses, two per sheet one above the other: the dive and the landing seen from the front and from
// the back, and being knocked over (thrown back, then lying). Every blob of the drawing (body, flying cap, swirl, sweat)
// goes with the nearer (centre to centre) of the two biggest ones, so a pose reaching past the other is not cut in half.
const POSE_SHEETS = {
  'guardia-tacle-frente': ['dive-frente', 'land-frente'], 'guardia-tacle-espalda': ['dive-espaldas', 'land-espaldas'],
  'guardia-golpe': ['golpe-vuela', 'golpe-tirado'],
};
for (const [sheet, names] of Object.entries(POSE_SHEETS)) {
  if (!existsSync(`art/${sheet}.png`)) continue;
  const { data, info } = await sharp(`art/${sheet}.png`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = info, N = W * H, solid = (p) => data[p * 4 + 3] > 24;
  const label = new Int32Array(N).fill(-1), blobs = [];
  for (let p0 = 0; p0 < N; p0++) {
    if (!solid(p0) || label[p0] !== -1) continue;
    const b = { n: 0, x0: W, y0: H, x1: 0, y1: 0 }, stack = [p0];
    label[p0] = blobs.length;
    while (stack.length) {
      const p = stack.pop(), x = p % W, y = (p / W) | 0;
      Object.assign(b, { n: b.n + 1, x0: Math.min(b.x0, x), x1: Math.max(b.x1, x), y0: Math.min(b.y0, y), y1: Math.max(b.y1, y) });
      for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W])
        if (q >= 0 && q < N && label[q] === -1 && solid(q)) { label[q] = blobs.length; stack.push(q); }
    }
    blobs.push(b);
  }
  const [top, bottom] = [...blobs].sort((p, q) => q.n - p.n).slice(0, 2).sort((p, q) => p.y0 - q.y0);
  const dist = (o, t) => Math.hypot(o.x0 + o.x1 - t.x0 - t.x1, o.y0 + o.y1 - t.y0 - t.y1);
  const pose = blobs.map((b) => (dist(b, top) <= dist(b, bottom) ? 0 : 1));
  for (const [i, name] of names.entries()) {
    const px = Buffer.alloc(N * 4);
    for (let p = 0; p < N; p++) if (label[p] >= 0 && pose[label[p]] === i) data.copy(px, p * 4, p * 4, p * 4 + 4);
    const trimmed = await sharp(px, { raw: { width: W, height: H, channels: 4 } }).trim().png().toBuffer();
    await webp(sharp(trimmed).resize({ width: 300, height: 300, fit: 'inside' })).toFile(`${out}/guardia-${name}.webp`);
  }
}

// Power-ups (one object per sheet).
for (const key of ['mate', 'credencial'])
  if (existsSync(`art/${key}.png`)) await webp(sharp(`art/${key}.png`).trim().resize({ height: 128 })).toFile(`${out}/powerup-${key}.webp`);

// Vehicles that cross some zones (drawn side-on, facing right).
for (const key of ['tren-mitre', 'tecnotren', 'tornabus'])
  if (existsSync(`art/${key}.png`)) await webp(sharp(`art/${key}.png`).trim().resize({ height: 220 })).toFile(`${out}/${key}.webp`);

// The drawing of the real tackle of 14/6/2018 (RANKING in colour, GAME OVER in black and white), 3:2 like the menu.
if (existsSync('art/hecho.png')) await sharp('art/hecho.png').resize({ height: 900 }).webp({ quality: 80 }).toFile(`${out}/hecho.webp`);

// Menu illustration, whole (3:2, not cropped): MenuScene fits it on the screen and fills the rest with a blurred copy.
if (existsSync('art/menu.png')) await sharp('art/menu.png').resize({ height: 900 }).webp({ quality: 80 }).toFile(`${out}/menu.webp`);

// Polaroids for the side bands (index.html): square photos of the story, new ones (not art already in the game).
// Until there is an art/polaroid-N.png, that polaroid shows as not developed yet.
for (const f of readdirSync('art').filter((f) => /^polaroid-\d+\.png$/.test(f)))
  await sharp(`art/${f}`).resize(480, 480, { fit: 'cover' }).webp({ quality: 80 }).toFile(`${out}/${f.replace('.png', '.webp')}`);
