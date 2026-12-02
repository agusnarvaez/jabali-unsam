import type * as Phaser from 'phaser';
import { dyePixels, type Cloth } from '../logic/uniform';

type Drawing = HTMLImageElement | HTMLCanvasElement;
const drawings = new Map<string, Drawing>(); // the guard's textures as drawn, kept to dye them again from scratch
let worn: Cloth | undefined;

/** Dresses the guard: recolours all his textures. Call it before drawing him; nothing to do if he already wears it. */
export function dressGuard(scene: Phaser.Scene, dye: Cloth | undefined) {
  if (dye === worn) return;
  for (const key of scene.textures.getTextureKeys().filter((k) => k.startsWith('guardia-'))) {
    const drawn = drawings.get(key) ?? (scene.textures.get(key).getSourceImage() as Drawing);
    if (!drawings.has(key)) {
      drawings.set(key, drawn);
      scene.textures.remove(key);
      scene.textures.createCanvas(key, drawn.width, drawn.height);
    }
    const texture = scene.textures.get(key) as Phaser.Textures.CanvasTexture;
    paintDyed(texture.getContext(), dye, (ctx) => ctx.drawImage(drawn, 0, 0));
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
