import type * as Phaser from 'phaser';
import { HEADROOM, wearBanana } from './banana';
import { dyePixels, type Cloth } from '../logic/uniform';

type Drawing = HTMLImageElement | HTMLCanvasElement;
const drawings = new Map<string, Drawing>(); // the guard's textures as drawn, kept to dye them again from scratch
const HEADS = ['guardia-lado-0', 'guardia-frente-1', 'guardia-espaldas-0'];
let worn: Cloth | undefined;

/** Dresses the guard: recolours all his textures. Call it before drawing him; nothing to do if he already wears it. */
export function dressGuard(scene: Phaser.Scene, dye: Cloth | undefined, banana = false) {
  if (dye === worn) return;
  for (const key of scene.textures.getTextureKeys().filter((k) => k.startsWith('guardia-'))) {
    const drawn = drawings.get(key) ?? (scene.textures.get(key).getSourceImage() as Drawing);
    if (!drawings.has(key)) {
      drawings.set(key, drawn);
      scene.textures.remove(key);
      const { width, height } = drawn;
      const room = HEADS.includes(key) ? HEADROOM : 0; // above the drawing; trimmed, so its size and pivot stay the same
      scene.textures.createCanvas(key, width, height + room)!.get().setTrim(width, height, 0, -room, width, height + room);
    }
    const texture = scene.textures.get(key) as Phaser.Textures.CanvasTexture;
    const ctx = texture.getContext();
    const room = texture.height - drawn.height;
    paintDyed(ctx, dye, () => ctx.drawImage(drawn, 0, room));
    if (banana) {
      ctx.save();
      ctx.translate(0, room);
      wearBanana(ctx, key);
      ctx.restore();
    }
    texture.refresh();
  }
  worn = dye;
}

/** Clears a canvas, draws on it and dyes the cloth in what was drawn. */
export function paintDyed(ctx: CanvasRenderingContext2D, dye: Cloth | undefined, draw: (ctx: CanvasRenderingContext2D) => void) {
  const { width, height } = ctx.canvas;
  ctx.clearRect(0, 0, width, height);
  draw(ctx);
  if (!dye) return;
  const image = ctx.getImageData(0, 0, width, height);
  dyePixels(image.data, dye, width);
  ctx.putImageData(image, 0, 0);
}
