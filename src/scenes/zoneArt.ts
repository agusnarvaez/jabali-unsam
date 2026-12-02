import * as Phaser from 'phaser';
import { MORDOR_LEVEL } from '../config';
import { CAMPUS, zoneFor } from '../story';

// The drawings of each zone (two thirds of all the art) load after the menu shows, not before: see loadCampus.
const MARCH = [...['militante-lado', 'militante-frente', 'militante-espaldas'].flatMap((s) => pieces(s, 8)), ...pieces('marcha', 6)];
const VEHICLES = { train: ['tren-mitre', 'tecnotren'], bus: ['tornabus'], march: MARCH };

/** Puppet pieces: <character>-<view>-<n> (scripts/import-art.mjs cuts them). */
export function pieces(sheet: string, n: number) {
  return Array.from({ length: n }, (_, i) => `${sheet}-${i}`);
}

/** The images a level needs besides the ones BootScene loads: background, what stands in front of it and what crosses it. */
export function zoneArt(level: number) {
  const zone = zoneFor(level);
  return [...new Set([zone.background, ...(zone.props ?? []).map((p) => p.key), ...(zone.lanes ?? []).flatMap((l) => VEHICLES[l.kind])])];
}

export const zoneReady = (textures: Phaser.Textures.TextureManager, level: number) => zoneArt(level).every((key) => textures.exists(key));

const loading = new Map<string, Promise<void>>(); // so the same image is not asked for twice

function loadImage(textures: Phaser.Textures.TextureManager, key: string) {
  if (textures.exists(key)) return Promise.resolve();
  let p = loading.get(key);
  if (!p) {
    p = (async () => {
      const img = new Image();
      img.src = `assets/${key}.webp`;
      await img.decode();
      const texture = textures.addImage(key, img);
      // The drawn characters are smooth cartoons, not pixel art (see BootScene).
      if (MARCH.includes(key)) texture?.setFilter(Phaser.Textures.FilterMode.LINEAR);
    })().finally(() => loading.delete(key));
    loading.set(key, p);
  }
  return p;
}

/** Loads what a level needs. Not through a scene's loader: it goes on from one screen to the next. */
export const loadZone = (textures: Phaser.Textures.TextureManager, level: number) =>
  Promise.all(zoneArt(level).map((key) => loadImage(textures, key)));

let started = false;
/** Loads the whole campus in the background, one zone after another, so playing on never waits and works offline. */
export async function loadCampus(textures: Phaser.Textures.TextureManager) {
  if (started) return;
  started = true;
  // A zone that fails is asked for again when they get to it.
  for (const level of [...CAMPUS.map((_, i) => i + 1), MORDOR_LEVEL]) await loadZone(textures, level).catch(() => undefined);
}
