import * as Phaser from 'phaser';
import { isMuted, textStyle } from './ui';

// Backgrounds and HUD come from the original TP (scripts/optimize-assets.mjs); characters from art/ (scripts/import-art.mjs).
const IMAGES = [
  'tornaviasConBarra', 'fondoMenu', 'mordor', 'titulo', 'trampa', 'corazonLleno', 'corazonVacio', 'fondo-1', 'fondo-2', 'fondo-3', 'fondo-4', 'fondo-5', 'fondo-6',
  'fondo-vias', 'fondo-rectorado', 'fondo-esculturas', 'fondo-3ia', 'fondo-aulario', 'fondo-its', 'fondo-tda', 'fondo-sociales', 'tren-mitre', 'tecnotren', 'tornabus', 'menu', 'guardia-dive', 'guardia-land',
  'jabali-1', // the menu cursor
  // Puppet pieces, <character>-<view>-<n> (scripts/import-art.mjs cuts them, RIGS in GameScene.ts puts them together).
  ...Object.entries({ 'guardia-lado': 6, 'guardia-frente': 6, 'guardia-espaldas': 6, 'jabali-lado': 7, 'jabali-frente': 4, 'rata-lado': 5, 'rata-frente': 4, 'rata-espaldas': 4 })
    .flatMap(([sheet, n]) => Array.from({ length: n }, (_, i) => `${sheet}-${i}`)),
];

export class BootScene extends Phaser.Scene {
  constructor() { super('boot'); }

  preload() {
    const { width, height } = this.scale;
    const bar = this.add.rectangle(width / 2 - 300, height / 2, 0, 24, 0xe8a33d).setOrigin(0, 0.5);
    this.add.rectangle(width / 2, height / 2, 604, 28).setStrokeStyle(2, 0xf4ecd8);
    this.load.on('progress', (p: number) => (bar.width = 600 * p));

    for (const key of IMAGES) this.load.image(key, `assets/${key}.webp`);
    this.load.audio('musica', 'assets/elJabali.mp3');
    this.load.audio('grito', 'assets/jabaliGrito.mp3');
    this.load.audio('wilhelm', 'assets/wilhelm.mp3');
  }

  async create() {
    this.sound.mute = isMuted();
    // Phaser text needs the web font loaded first, or it renders with the fallback.
    await document.fonts.load('20px "Press Start 2P"').catch(() => undefined);
    this.add.text(0, 0, '', textStyle()); // warm up
    this.scene.start('menu');
  }
}
