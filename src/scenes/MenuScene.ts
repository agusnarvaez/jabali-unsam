import * as Phaser from 'phaser';
import { firebaseEnabled } from '../firebase/app';
import { logout, onPlayer, type Player } from '../firebase/player';
import { openAuth } from '../ui/authDialog';
import { openContribute } from '../ui/contributeDialog';
import { onControl } from '../ui/controls';
import { COLORS, fit, soundButton, textStyle, toggleMute } from './ui';

const HOW_TO = [
  'OPERACIÓN MIGUELETE',
  '',
  'Junio de 2018. Un jabalí se metió en el',
  'Campus Miguelete. Sos de seguridad:',
  'encerralo sin lastimarlo.',
  '',
  'FLECHAS / WASD / D-PAD: moverte',
  'ESPACIO / TACLEAR: tirarte de palomita',
  'E / TRAMPA: dejar una jaula adelante',
  'P / II: pausa    M: sonido',
  '',
  'Huyen si te acercás. Acorralados, embisten:',
  'esquivalos y tacleálos cuando se cansan.',
  'Si errás el tacle, quedás en el piso.',
  'Zona limpia: seguí la flecha a la próxima.',
  'Ojo con el tren y el Tornabús.',
  'Atrapar seguido suma COMBO (hasta x4).',
  'MATE: +15 s   CREDENCIAL: +1 trampa',
  'Si el reloj llega a 0 perdés una vida.',
  '',
  'Tocá o apretá ENTER para volver',
];

export class MenuScene extends Phaser.Scene {
  private selected = 0;
  private items: { label: () => string; action: () => void; text?: Phaser.GameObjects.Text }[] = [];
  private cursor!: Phaser.GameObjects.Image;
  private help?: Phaser.GameObjects.Container;
  private player: Player | null = null;

  constructor() { super('menu'); }

  create() {
    const { width, height } = this.scale;
    this.add.image(0, 0, 'menu').setOrigin(0).setDisplaySize(width, height);
    // Title and items sit over the sky and the building; the dive in the illustration stays visible below.
    this.add.rectangle(width / 2, 362, 470, 300, 0x000000, 0.45).setStrokeStyle(3, 0xe8a33d, 0.6);
    fit(this.add.image(width / 2, 100, 'titulo'), 700, 140);
    soundButton(this, width - 45, 45);
    this.add.text(width / 2, 188, 'OPERACIÓN MIGUELETE', textStyle(20, COLORS.accent)).setOrigin(0.5);

    this.items = [
      { label: () => 'JUGAR', action: () => this.scene.start('game') },
      { label: () => 'CÓMO JUGAR', action: () => this.toggleHelp() },
    ];
    if (firebaseEnabled) {
      this.items.push({ label: () => 'RANKING', action: () => this.scene.start('leaderboard') });
      this.items.push({
        label: () => (this.player?.nickname ? `SALIR (${this.player.nickname})` : 'INGRESAR'),
        action: () => (this.player ? void logout() : void openAuth()),
      });
      this.items.push({ label: () => 'COLABORAR', action: () => void openContribute() });
    }
    this.items.forEach((item, i) => {
      item.text = this.add.text(width / 2, 260 + i * 56, item.label(), textStyle(26)).setOrigin(0.5)
        .setInteractive({ useHandCursor: true })
        .on('pointerover', () => this.select(i))
        .on('pointerdown', () => this.activate(i));
    });
    this.cursor = fit(this.add.image(0, 0, 'jabali-1'), 70, 70);
    this.tweens.add({ targets: this.cursor, angle: { from: -6, to: 6 }, yoyo: true, repeat: -1, duration: 260, ease: 'Sine.easeInOut' });
    this.select(0);

    const stopPlayer = onPlayer((p) => {
      this.player = p;
      this.items.forEach((it) => it.text?.setText(it.label()));
      this.select(this.selected);
    });
    const stopControls = onControl((c) => {
      if (c === 'up') this.select(this.selected - 1);
      if (c === 'down') this.select(this.selected + 1);
      if (c === 'trap' || c === 'tackle') this.activate(this.selected);
    });
    this.events.once('shutdown', () => { stopPlayer(); stopControls(); });

    const kb = this.input.keyboard!;
    kb.on('keydown-UP', () => this.select(this.selected - 1));
    kb.on('keydown-DOWN', () => this.select(this.selected + 1));
    kb.on('keydown-ENTER', () => this.activate(this.selected));
    kb.on('keydown-SPACE', () => this.activate(this.selected));
    kb.on('keydown-ESC', () => this.help && this.toggleHelp());
    kb.on('keydown-M', () => toggleMute(this));
  }

  private select(i: number) {
    if (this.help) return;
    this.selected = Phaser.Math.Wrap(i, 0, this.items.length);
    this.items.forEach((it, j) => it.text?.setColor(j === this.selected ? COLORS.accent : COLORS.fg));
    const t = this.items[this.selected].text!;
    this.cursor.setPosition(t.x - t.width / 2 - 60, t.y);
  }

  private activate(i: number) {
    if (this.help) return this.toggleHelp();
    this.items[i].action();
  }

  private toggleHelp() {
    if (this.help) {
      this.help.destroy();
      this.help = undefined;
      return;
    }
    const { width, height } = this.scale;
    // Full-screen interactive backdrop: blocks the menu items below and closes on tap.
    const shade = this.add.rectangle(0, 0, width, height, 0x000000, 0.4).setInteractive()
      .on('pointerdown', () => this.toggleHelp());
    const bg = this.add.rectangle(0, 0, 960, 760, COLORS.panel, 0.95).setStrokeStyle(4, 0xe8a33d);
    const text = this.add.text(0, 0, HOW_TO.join('\n'), { ...textStyle(18), align: 'center', lineSpacing: 12 }).setOrigin(0.5);
    this.help = this.add.container(width / 2, height / 2, [shade, bg, text]);
  }
}
