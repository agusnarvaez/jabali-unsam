// Original pixel-art sprites drawn as character grids -> PNG sprite sheets in public/assets.
// Each sheet is a horizontal strip of frames, all facing right (Phaser flips for left).
// Usage: node scripts/make-sprites.mjs [--preview]
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';

const PALETTE = {
  k: '#1a1420', // outline
  s: '#f0c08a', // skin
  S: '#c98f5f', // skin shade
  c: '#1f2a55', // cap
  n: '#2f4a8a', // uniform
  N: '#22356a', // uniform shade
  y: '#f2c94c', // reflective vest
  w: '#f4ecd8', // white / tusk
  b: '#4a3326', // boots
  d: '#4b3020', // boar dark (mane)
  m: '#7d5236', // boar body
  l: '#a8744e', // boar belly / light
  p: '#d99a8a', // pink snout / ears / tail
  g: '#8f8a99', // rat grey
  G: '#6b6675', // rat grey shade
  r: '#c0392b', // red
  o: '#e67e22', // orange
  e: '#3d8b3d', // mate green
  h: '#7a4a2a', // mate gourd / bread
  t: '#b8b8c0', // metal
};

const guardBody = [
  '................',
  '.....kkkkk......',
  '....kcccccck....',
  '....kcccccckkk..',
  '....ksssssk.....',
  '....ksssksk.....',
  '.....kSsssk.....',
  '....kknnnnkk....',
  '...knyynnyyNk...',
  '...knyynnyyNsk..',
  '...ksknnnnnk.k..',
  '....knnnnnnk....',
];
const guard = [
  [...guardBody, '....knnkknnk....', '....knk..knk....', '...kbbk..kbbk...', '...kkk....kkk...'],
  [...guardBody, '....knnnnnnk....', '.....knkknk.....', '.....kbbkbbk....', '.....kkkkkkk....'],
];

const boarBody = [
  '....................',
  '.....kk.kkkk.kk.....',
  '....kddkddddkddk....',
  '...kdmmmmmmmmmmdkk..',
  '..kdmmmmmmmmmmmmdpk.',
  '.kdmmmmmmmmmmmmmmkmk',
  'kpmmmmmmmmmmmmmmmmmpk',
  '.kmmmmmmmmmmmmmmmmppk',
  '.kmllllllllllmmmmwkk.',
  '..kllllllllllkkkwk...',
];
const boar = [
  [...boarBody, '..kmk.kmk...kmk.kmk.', '..kbk.kbk...kbk.kbk.', '..kk...kk...kk..kk..'],
  [...boarBody, '...kmkkmk...kmkkmk..', '...kbkkbk...kbkkbk..', '...kk..kk...kk..kk..'],
];

const ratBody = [
  '................',
  '..........kk....',
  '.........kppk...',
  '....kkkkkkggkk..',
  '...kggggggggkgk.',
];
const rat = [
  [...ratBody, 'kkkgggggggggggpk', '.kGGGGGGGGGGkk..', '..kgk..kgk......', '..kk...kk.......'],
  [...ratBody, '.kkgggggggggggpk', 'k..kGGGGGGGGkk..', '...kgkkgk.......', '...kk.kk........'],
];

const trap = [[
  '................',
  '....kkkkkkkk....',
  '...kttttttttk...',
  '..kt.t.tt.t.tk..',
  '..kt.t.tt.t.tk..',
  '..kt.t.tt.t.tk..',
  '..kt.t.tt.t.tk..',
  '..kt.t.tt.t.tk..',
  '..kttttttttttk..',
  '..kbbbbbbbbbbk..',
  '...kk......kk...',
  '................',
]];

const heart = [[
  '..........',
  '.kk...kk..',
  'krrk.krrk.',
  'krwrkrrrk.',
  'krrrrrrrk.',
  '.krrrrrk..',
  '..krrrk...',
  '...krk....',
  '....k.....',
]];
const heartEmpty = [heart[0].map((row) => row.replace(/[rw]/g, '.'))];

const mate = [[
  '............',
  '.......kk...',
  '......ktk...',
  '...kkkktkk..',
  '..keeeeeeek.',
  '..khhhhhhhk.',
  '..khhhhhhhk.',
  '..khhhhhhhk.',
  '...khhhhhk..',
  '....kkkkk...',
]];

const credencial = [[
  '..............',
  '.kkkkkkkkkkkk.',
  '.kwwwwwwwwwwk.',
  '.kwssswkkkkwk.',
  '.kwsksw.....k.',
  '.kwnnnwkkkwwk.',
  '.kwwwwwwwwwwk.',
  '.krrrrrrrrrrk.',
  '.kkkkkkkkkkkk.',
]];

const SHEETS = { guard, boar, rat, trap, heart, heartEmpty, mate, credencial };

/** Renders a list of same-size frames (rows of palette chars) into a horizontal strip. */
async function render(frames) {
  const h = frames[0].length;
  const w = Math.max(...frames.flat().map((r) => r.length));
  const buf = Buffer.alloc(w * frames.length * h * 4);
  frames.forEach((frame, f) =>
    frame.forEach((row, y) =>
      [...row].forEach((ch, x) => {
        const hex = PALETTE[ch];
        if (!hex) return;
        const i = (y * w * frames.length + f * w + x) * 4;
        buf.set([parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16), 255], i);
      })));
  return { img: sharp(buf, { raw: { width: w * frames.length, height: h, channels: 4 } }), w, h };
}

mkdirSync('public/assets', { recursive: true });
const meta = {};
for (const [name, frames] of Object.entries(SHEETS)) {
  const { img, w, h } = await render(frames);
  await img.png().toFile(`public/assets/${name}.png`);
  meta[name] = { frameWidth: w, frameHeight: h, frames: frames.length };
}
console.log(JSON.stringify(meta));

if (process.argv.includes('--preview')) {
  // 8x nearest-neighbour contact sheet for eyeballing the art.
  const tiles = await Promise.all(Object.keys(SHEETS).map(async (n) => {
    const m = await sharp(`public/assets/${n}.png`).metadata();
    return sharp(`public/assets/${n}.png`).resize(m.width * 8, m.height * 8, { kernel: 'nearest' }).toBuffer();
  }));
  let top = 0;
  const comps = [];
  for (const t of tiles) {
    const m = await sharp(t).metadata();
    comps.push({ input: t, left: 0, top });
    top += m.height + 8;
  }
  await sharp({ create: { width: 360, height: top, channels: 4, background: '#5f7f5a' } })
    .composite(comps).png().toFile(process.argv.at(-1).endsWith('.png') ? process.argv.at(-1) : 'preview.png');
}
