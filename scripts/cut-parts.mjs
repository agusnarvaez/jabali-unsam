// Cuts a "paper doll" sheet (separate pieces on a transparent background) into one PNG per piece.
// Usage: node scripts/cut-parts.mjs <sheet.png> <outPrefix>  → <outPrefix>-0.png … ordered top-to-bottom, left-to-right.
import sharp from 'sharp';

const [src, prefix] = process.argv.slice(2);
const { data, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const { width: W, height: H } = info;
const solid = (i) => data[i * 4 + 3] > 24;
const label = new Int32Array(W * H).fill(-1);
const boxes = [];
for (let start = 0; start < W * H; start++) {
  if (!solid(start) || label[start] !== -1) continue;
  const box = { x0: W, y0: H, x1: 0, y1: 0, n: 0 };
  const stack = [start];
  label[start] = boxes.length;
  while (stack.length) { // flood fill, 8-connected
    const p = stack.pop(), x = p % W, y = (p / W) | 0;
    Object.assign(box, { x0: Math.min(box.x0, x), y0: Math.min(box.y0, y), x1: Math.max(box.x1, x), y1: Math.max(box.y1, y), n: box.n + 1 });
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy, q = ny * W + nx;
      if (nx >= 0 && ny >= 0 && nx < W && ny < H && label[q] === -1 && solid(q)) { label[q] = boxes.length; stack.push(q); }
    }
  }
  boxes.push(box);
}
boxes.forEach((b, id) => (b.id = id));
const parts = boxes.filter((b) => b.n > 2000) // drop specks
  .sort((a, b) => (Math.abs(a.y0 - b.y0) > 150 ? a.y0 - b.y0 : a.x0 - b.x0));
for (const [i, b] of parts.entries()) {
  const w = b.x1 - b.x0 + 1, h = b.y1 - b.y0 + 1;
  // Only this piece's pixels: a neighbour reaching into the box (the tail tip next to the body) stays out.
  const out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = (b.y0 + y) * W + b.x0 + x;
    if (label[p] === b.id) data.copy(out, (y * w + x) * 4, p * 4, p * 4 + 4);
  }
  await sharp(out, { raw: { width: w, height: h, channels: 4 } }).png().toFile(`${prefix}-${i}.png`);
  console.log(i, JSON.stringify({ x: b.x0, y: b.y0, w, h }));
}
