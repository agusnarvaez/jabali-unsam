import * as Phaser from 'phaser';
import { CAMPUS } from '../story';
import { buildPuppet, posePuppet, RIGS, shade, type Puppet } from './puppet';
import { isMuted, textStyle } from './ui';

// Backgrounds and HUD come from the original TP (scripts/optimize-assets.mjs); characters from art/ (scripts/import-art.mjs).
// Whole-body drawings of the guard: dive and landing from the front and the back, thrown back and lying after a hit.
const POSES = ['dive-frente', 'land-frente', 'dive-espaldas', 'land-espaldas', 'golpe-vuela', 'golpe-tirado'].map((p) => `guardia-${p}`);
const IMAGES = [
  'tornaviasConBarra', 'fondoMenu', 'mordor', 'titulo', 'trampa', 'trampa-cerrada', 'corazonLleno', 'corazonVacio', 'fondo-1', 'fondo-2', 'fondo-3', 'fondo-4', 'fondo-5', 'fondo-6',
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

const SCENE = 'fondo-2'; // the strip of campus the chase runs across while loading

export class BootScene extends Phaser.Scene {
  private progress = 0;
  private runners: Puppet[] = [];
  private ground?: Phaser.GameObjects.TileSprite;

  constructor() { super('boot'); }

  preload() {
    for (const key of RUNNERS.flatMap(pieces)) this.load.image(key, `assets/${key}.webp`);
    this.load.image(SCENE, `assets/${SCENE}.webp`);
  }

  create() {
    const { width, height } = this.scale, cx = width / 2, cy = height / 2;
    // The chase: a strip of campus scrolls by while the guard runs after the boar; the bar fills underneath.
    this.ground = this.add.tileSprite(cx, cy - 40, BAR, 230, SCENE).setTileScale(0.75);
    this.add.rectangle(cx, cy - 40, BAR + 6, 236).setStrokeStyle(4, 0xe8a33d);
    const bar = this.add.rectangle(cx - BAR / 2, cy + 110, 0, 20, 0xe8a33d).setOrigin(0, 0.5);
    this.add.rectangle(cx, cy + 110, BAR + 4, 24).setStrokeStyle(2, 0xf4ecd8);
    this.runners = [RIGS.guardia.side, RIGS.jabali.side].map((rig) => buildPuppet(this, rig));
    for (const p of this.runners) {
      p.root.setVisible(true);
      for (const j of p.joints) j.img.setTint(j.far ? shade(0xffffff) : 0xffffff);
    }
    this.load.on('progress', (p: number) => (bar.width = BAR * (this.progress = p)));
    const rest = Object.keys(PIECES).filter((s) => !RUNNERS.includes(s)).flatMap(pieces);
    for (const key of [...IMAGES.filter((k) => k !== SCENE), ...rest]) this.load.image(key, `assets/${key}.webp`);
    this.load.audio('musica', 'assets/elJabali.mp3');
    this.load.audio('grito', 'assets/jabaliGrito.mp3');
    this.load.audio('wilhelm', 'assets/wilhelm.mp3');
    this.load.once('complete', () => this.ready());
    this.load.start();
  }

  update(time: number, delta: number) {
    const { width, height } = this.scale;
    const t = time / 1000, feet = height / 2 + 55, cx = width / 2;
    this.ground!.tilePositionX += delta * 0.45; // the campus rushes by
    const [guard, boar] = this.runners;
    posePuppet(guard, 'side', t * 3.2, 1.5, 0.15, 0, t); // flat out, head down
    posePuppet(boar, 'side', t * 3.8 + 0.3, 1.5, -0.1, 0, t);
    // The boar keeps its lead, the guard gains a little as the bar fills and drops back now and then.
    const gap = 210 - this.progress * 70 + Math.sin(t * 1.3) * 25;
    boar.root.setPosition(cx + 120, feet - Math.abs(Math.sin(t * 11.9)) * 6).setAngle(-3);
    guard.root.setPosition(cx + 120 - gap, feet - Math.abs(Math.sin(t * 10)) * 5).setAngle(12); // leaning into the run
    if (Math.random() < 0.3) for (const r of this.runners) this.puff(r.root.x - 25, feet);
  }

  /** A puff of dust kicked up behind a runner, blown back by the scrolling ground. */
  private puff(x: number, y: number) {
    const d = this.add.circle(x, y, 5 + Math.random() * 5, 0xd8c8a8, 0.8);
    this.tweens.add({ targets: d, x: x - 60, y: y - 8, scale: 2, alpha: 0, duration: 400, onComplete: () => d.destroy() });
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
