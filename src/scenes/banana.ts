// The banana the guard wears instead of his cap (uniform "Recibido"), drawn over his drawings in their own pixels.
type Ctx = CanvasRenderingContext2D;
type P = [x: number, y: number];

/** Room over the head drawings: the banana is taller than the cap. */
export const HEADROOM = 46;

/** Worn: the cap to erase, where the banana sits on the head (left, right) its tip and how far its edge dips. */
const WORN: Record<string, { cap: P[]; left: P; right: P; tip: P; dip?: number }> = {
  'guardia-lado-0': { cap: [[0, 0], [123, 0], [123, 50], [98, 46], [60, 46], [42, 50], [10, 58], [0, 50]], left: [8, 58], right: [100, 52], tip: [108, -34] },
  'guardia-frente-1': { cap: [[0, 0], [108, 0], [108, 46], [92, 48], [54, 40], [16, 48], [0, 46]], left: [14, 51], right: [94, 51], tip: [97, -34] },
  'guardia-espaldas-0': { cap: [[0, 0], [102, 0], [102, 52], [88, 54], [51, 64], [14, 54], [0, 52]], left: [11, 57], right: [91, 57], tip: [7, -34], dip: 20 },
};

/** Loose, flying or on the grass: the cap to erase, and the banana's centre, length and turn (degrees). */
const LOOSE: Record<string, { cap: P[]; at: P; length: number; turn: number }> = {
  'guardia-dive': { cap: [[147, 15], [165, 0], [185, 0], [207, 8], [205, 16], [178, 31], [153, 39], [147, 35]], at: [176, 17], length: 52, turn: -20 },
  'guardia-dive-frente': { cap: [[92, 35], [110, 0], [150, 0], [182, 10], [180, 22], [150, 32], [100, 55], [92, 50]], at: [137, 25], length: 78, turn: -20 },
  'guardia-dive-espaldas': { cap: [[133, 30], [145, 3], [170, 0], [214, 12], [212, 22], [185, 36], [148, 52], [138, 50]], at: [174, 24], length: 72, turn: -20 },
  'guardia-land': { cap: [[252, 60], [258, 50], [272, 49], [290, 58], [300, 70], [300, 83], [252, 80]], at: [276, 68], length: 44, turn: 8 },
  'guardia-land-frente': { cap: [[220, 128], [223, 90], [240, 76], [265, 76], [282, 95], [300, 116], [300, 130], [222, 130]], at: [261, 108], length: 72, turn: 8 },
  'guardia-land-espaldas': { cap: [[220, 148], [224, 112], [245, 100], [262, 100], [282, 112], [300, 138], [300, 152], [220, 150]], at: [261, 130], length: 72, turn: 8 },
  'guardia-golpe-vuela': { cap: [[20, 50], [28, 5], [55, 0], [119, 0], [119, 25], [82, 41], [54, 62], [40, 64]], at: [68, 28], length: 84, turn: -25 },
  'guardia-golpe-tirado': { cap: [[236, 112], [250, 101], [262, 90], [280, 93], [300, 116], [300, 130], [236, 130]], at: [269, 113], length: 58, turn: 8 },
};

function erase(ctx: Ctx, cap: P[]) {
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  cap.forEach(([x, y]) => ctx.lineTo(x, y));
  ctx.fill();
  ctx.restore();
}

function skin(ctx: Ctx, line: number) {
  ctx.lineWidth = line;
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.strokeStyle = '#15110c';
  ctx.fillStyle = '#ffd93b';
  ctx.fill();
  ctx.stroke();
}
function stem(ctx: Ctx, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = '#6b4a22';
  ctx.fill();
  ctx.stroke();
}

/** Swaps the cap for the banana in a drawing; the ones without a cap stay as they are. */
export function wearBanana(ctx: Ctx, key: string) {
  const worn = WORN[key], loose = LOOSE[key];
  if (worn) {
    const { cap, left: [lx, ly], right: [rx, ry], tip: [tx, ty], dip = -8 } = worn, mid = (lx + rx) / 2, side = Math.sign(tx - mid);
    erase(ctx, cap);
    const [ox, nx] = side > 0 ? [lx, rx] : [rx, lx]; // the foot away from the tip and the one under it
    ctx.beginPath(); // bulges on one side, hollow on the other, and narrows to the stem
    ctx.moveTo(ox, ly);
    ctx.bezierCurveTo(ox - side * 10, ly - 62, mid - side * 8, ty + 2, tx - side * 3, ty - 4);
    ctx.lineTo(tx + side * 2, ty + 9);
    ctx.bezierCurveTo(mid + side * 18, ty + 14, mid + side * 26, ry - 34, nx + side * 3, ry - 18);
    ctx.lineTo(nx, ry);
    ctx.quadraticCurveTo(mid, Math.min(ly, ry) + dip, ox, ly);
    ctx.closePath();
    skin(ctx, 4);
    ctx.beginPath(); // its ridges
    for (const k of [0.3, 0.62]) {
      const x = ox + (nx - ox) * k;
      ctx.moveTo(x, ly - 11);
      ctx.bezierCurveTo(x - side * 6, ly - 50, mid, ty + 10 + k * 8, tx - side * 6, ty + 3);
    }
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#b8861b';
    ctx.stroke();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#15110c';
    stem(ctx, tx, ty, 6);
  } else if (loose) {
    erase(ctx, loose.cap);
    ctx.save();
    ctx.translate(...loose.at);
    ctx.rotate((loose.turn * Math.PI) / 180);
    const h = loose.length / 2;
    ctx.beginPath(); // a crescent
    ctx.moveTo(-h, -h * 0.3);
    ctx.quadraticCurveTo(0, h * 0.45, h, -h * 0.35);
    ctx.quadraticCurveTo(h * 0.5, h * 0.75, -h * 0.1, h * 0.6);
    ctx.quadraticCurveTo(-h * 0.8, h * 0.4, -h, -h * 0.3);
    ctx.closePath();
    skin(ctx, 3);
    stem(ctx, h * 0.95, -h * 0.32, Math.max(3, h * 0.09));
    ctx.restore();
  }
}
