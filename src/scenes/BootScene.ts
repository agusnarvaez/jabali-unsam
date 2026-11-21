import * as Phaser from 'phaser';
import { isMuted, textStyle } from './ui';

// Backgrounds and title from the original TP (WebP); characters are original pixel art from scripts/make-sprites.mjs.
const IMAGES = ['tornaviasConBarra', 'fondoMenu', 'mordor', 'titulo'];
const SINGLE = ['trap', 'heart', 'heartEmpty', 'mate', 'credencial'];
const SHEETS = { guard: [16, 16], boar: [21, 13], rat: [16, 9] } as const;

export class BootScene extends Phaser.Scene {
  constructor() { super('boot'); }

  preload() {
    const { width, height } = this.scale;
    const bar = this.add.rectangle(width / 2 - 300, height / 2, 0, 24, 0xe8a33d).setOrigin(0, 0.5);
    this.add.rectangle(width / 2, height / 2, 604, 28).setStrokeStyle(2, 0xf4ecd8);
    this.load.on('progress', (p: number) => (bar.width = 600 * p));

    for (const key of IMAGES) this.load.image(key, `assets/${key}.webp`);
    for (const key of SINGLE) this.load.image(key, `assets/${key}.png`);
    for (const [key, [frameWidth, frameHeight]] of Object.entries(SHEETS))
      this.load.spritesheet(key, `assets/${key}.png`, { frameWidth, frameHeight });
    this.load.audio('musica', 'assets/elJabali.mp3');
    this.load.audio('grito', 'assets/jabaliGrito.mp3');
    this.load.audio('wilhelm', 'assets/wilhelm.mp3');
  }

  async create() {
    this.anims.create({ key: 'guard-step', frames: this.anims.generateFrameNumbers('guard', { frames: [1, 0] }), frameRate: 12 });
    this.anims.create({ key: 'jabali-walk', frames: this.anims.generateFrameNumbers('boar'), frameRate: 5, repeat: -1 });
    this.anims.create({ key: 'rata-walk', frames: this.anims.generateFrameNumbers('rat'), frameRate: 8, repeat: -1 });

    this.sound.mute = isMuted();
    // Phaser text needs the web font loaded first, or it renders with the fallback.
    await document.fonts.load('20px "Press Start 2P"').catch(() => undefined);
    this.add.text(0, 0, '', textStyle()); // warm up
    this.scene.start('menu');
  }
}
