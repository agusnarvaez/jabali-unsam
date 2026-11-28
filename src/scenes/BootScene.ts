import * as Phaser from 'phaser';
import { CAMPUS } from '../story';
import { buildPuppet, posePuppet, RIGS, shade, type Puppet } from './puppet';
import { isMuted, textStyle } from './ui';

// Backgrounds and HUD come from the original TP (scripts/optimize-assets.mjs); characters from art/ (scripts/import-art.mjs).
// Whole-body drawings of the guard: dive and landing from the front and the back, thrown back and lying after a hit.
const POSES = ['dive-frente', 'land-frente', 'dive-espaldas', 'land-espaldas', 'golpe-vuela', 'golpe-tirado'].map((p) => `guardia-${p}`);
const IMAGES = [
  'tornaviasConBarra', 'fondoMenu', 'mordor', 'titulo', 'trampa', 'corazonLleno', 'corazonVacio', 'fondo-1', 'fondo-2', 'fondo-3', 'fondo-4', 'fondo-5', 'fondo-6',
  'fondo-vias', 'fondo-rectorado', 'fondo-esculturas', 'fondo-3ia', 'fondo-aulario', 'fondo-its', 'fondo-tda', 'fondo-sociales', 'tren-mitre', 'tecnotren', 'tornabus', 'menu', 'guardia-dive', 'guardia-land',
  'jabali-1', // the menu cursor
  ...POSES, 'powerup-mate', 'powerup-credencial',
  ...CAMPUS.flatMap((z) => z.props ?? []).map((p) => p.key), // sculptures cut out of their zone's background
];
// Puppet pieces, <character>-<view>-<n> (scripts/import-art.mjs cuts them, RIGS in puppet.ts puts them together).
const PIECES: Record<string, number> = { 'guardia-lado': 6, 'guardia-frente': 6, 'guardia-espaldas': 6, 'jabali-lado': 7, 'jabali-frente': 4, 'jabali-patas': 4, 'jabali-espaldas': 5, 'rata-lado': 5, 'rata-frente': 4, 'rata-espaldas': 4,
  'militante-lado': 8, 'militante-frente': 8, 'militante-espaldas': 8, marcha: 6 };
const pieces = (sheet: string) => Array.from({ length: PIECES[sheet] }, (_, i) => `${sheet}-${i}`);
const RUNNERS = ['guardia-lado', 'jabali-lado', 'jabali-patas']; // loaded first: they run along the loading bar while the rest comes in
const BAR = 600;

export class BootScene extends Phaser.Scene {
  private progress = 0;
  private runners: Puppet[] = [];

  constructor() { super('boot'); }

  preload() {
    for (const key of RUNNERS.flatMap(pieces)) this.load.image(key, `assets/${key}.webp`);
  }

  create() {
    const { width, height } = this.scale;
    const bar = this.add.rectangle(width / 2 - BAR / 2, height / 2, 0, 24, 0xe8a33d).setOrigin(0, 0.5);
    this.add.rectangle(width / 2, height / 2, BAR + 4, 28).setStrokeStyle(2, 0xf4ecd8);
    // The loading bar is a chase: the boar runs just ahead of the progress, the guard right behind it.
    this.runners = [RIGS.guardia.side, RIGS.jabali.side].map((rig) => buildPuppet(this, rig));
    for (const p of this.runners) {
      p.root.setVisible(true);
      for (const j of p.joints) j.img.setTint(j.far ? shade(0xffffff) : 0xffffff);
    }
    this.load.on('progress', (p: number) => (bar.width = BAR * (this.progress = p)));
    const rest = Object.keys(PIECES).filter((s) => !RUNNERS.includes(s)).flatMap(pieces);
    for (const key of [...IMAGES, ...rest]) this.load.image(key, `assets/${key}.webp`);
    this.load.audio('musica', 'assets/elJabali.mp3');
    this.load.audio('grito', 'assets/jabaliGrito.mp3');
    this.load.audio('wilhelm', 'assets/wilhelm.mp3');
    this.load.once('complete', () => this.ready());
    this.load.start();
  }

  update(time: number) {
    const { width, height } = this.scale;
    const t = time / 1000, x = width / 2 - BAR / 2 + BAR * this.progress, feet = height / 2 - 16;
    const [guard, boar] = this.runners;
    posePuppet(guard, 'side', t * 2.4, 1.2, 0.1, 0, t);
    posePuppet(boar, 'side', t * 3 + 0.3, 1.3, -0.1, 0, t);
    guard.root.setPosition(Math.max(width / 2 - BAR / 2 + 30, x - 50), feet).setAngle(6); // leaning into the run
    boar.root.setPosition(x + 50, feet - Math.abs(Math.sin(t * 9.4)) * 4).setAngle(-2);
  }

  private async ready() {
    // The drawn characters are smooth cartoons, not pixel art: filter them smoothly when scaled and turned.
    for (const key of [...Object.keys(PIECES).flatMap(pieces), 'guardia-dive', 'guardia-land', 'jabali-1', ...POSES, 'powerup-mate', 'powerup-credencial'])
      this.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
    this.sound.mute = isMuted();
    // Phaser text needs the web font loaded first, or it renders with the fallback.
    await document.fonts.load('20px "Press Start 2P"').catch(() => undefined);
    this.add.text(0, 0, '', textStyle()); // warm up
    this.scene.start('menu');
  }
}
