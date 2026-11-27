import * as Phaser from 'phaser';
import { firebaseEnabled } from '../firebase/app';
import { logout, onPlayer, type Player } from '../firebase/player';
import { openAuth } from '../ui/authDialog';
import { openContribute } from '../ui/contributeDialog';
import { onControl } from '../ui/controls';
import {
  COLORS, effectsOn, fit, isMuted, musicOn, soundButton, textStyle, toggleEffects, toggleMusic, toggleMute, toggleTouch, touchOn,
} from './ui';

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

interface Item { label: () => string; action: () => void; text?: Phaser.GameObjects.Text }
const yesNo = (on: boolean) => (on ? 'SÍ' : 'NO');

export class MenuScene extends Phaser.Scene {
  private selected = 0;
  private items: Item[] = [];
  private mainItems: Item[] = [];
  private configItems: Item[] = [];
  private box!: Phaser.GameObjects.Rectangle;
  private cursor!: Phaser.GameObjects.Image;
  private help?: Phaser.GameObjects.Container;
  private player: Player | null = null;
  private top = 0; // y of the first menu item

  constructor() { super('menu'); }

  create() {
    const { width, height } = this.scale;
    // The illustration is 3:2 and the screen 5:4: it goes whole at the bottom (the dive stays in view) and a blurred,
    // darker copy fills the band on top, where the title sits.
    const bg = this.add.image(width / 2, height / 2, 'menu');
    bg.setScale(1.05 * Math.max(width / bg.width, height / bg.height)).setTint(0x8a8a8a);
    if (this.renderer.type === Phaser.WEBGL) bg.enableFilters().filters!.internal.addBlur(1, 2, 2, 2);
    const art = fit(this.add.image(width / 2, height, 'menu').setOrigin(0.5, 1), width, height);
    const band = height - art.displayHeight;
    this.add.rectangle(width / 2, band, width, 3, 0xe8a33d, 0.8);
    fit(this.add.image(width / 2, band / 2, 'titulo'), 700, band - 10);
    soundButton(this, width - 45, 45);
    this.add.text(width / 2, band + 34, 'OPERACIÓN MIGUELETE', textStyle(20, COLORS.accent)).setOrigin(0.5);
    this.top = band + 90;
    this.box = this.add.rectangle(width / 2, 0, 0, 0, 0x000000, 0.55).setStrokeStyle(3, 0xe8a33d, 0.6);

    this.mainItems = [
      { label: () => 'JUGAR', action: () => this.scene.start('game') },
      { label: () => 'CÓMO JUGAR', action: () => this.toggleHelp() },
      ...(firebaseEnabled ? [{ label: () => 'RANKING', action: () => this.scene.start('leaderboard') }] : []),
      {
        label: () => (this.player?.nickname ? `SALIR (${this.player.nickname})` : 'INICIAR SESIÓN'),
        action: () => {
          if (!firebaseEnabled) this.toast('Iniciar sesión no está disponible en esta versión');
          else if (this.player?.nickname) void logout();
          else void openAuth(); // also asks for the nickname if the account has none yet
        },
      },
      { label: () => 'CONFIGURACIÓN', action: () => this.showItems(this.configItems) },
      ...(firebaseEnabled ? [{ label: () => 'COLABORAR', action: () => void openContribute() }] : []),
    ];
    this.configItems = [
      { label: () => `SONIDO: ${yesNo(!isMuted())}`, action: () => toggleMute(this) },
      { label: () => `MÚSICA: ${yesNo(musicOn())}`, action: () => toggleMusic(this) },
      { label: () => `EFECTOS: ${yesNo(effectsOn())}`, action: () => toggleEffects() },
      { label: () => `PANTALLA COMPLETA: ${yesNo(Boolean(document.fullscreenElement))}`, action: () => this.toggleFullscreen() },
      { label: () => `CONTROLES TÁCTILES: ${yesNo(touchOn())}`, action: () => toggleTouch(this) },
      { label: () => 'VOLVER', action: () => this.backToMain() },
    ];

    this.cursor = fit(this.add.image(0, 0, 'jabali-1'), 70, 70).setDepth(1);
    this.tweens.add({ targets: this.cursor, angle: { from: -6, to: 6 }, yoyo: true, repeat: -1, duration: 260, ease: 'Sine.easeInOut' });
    this.showItems(this.mainItems);

    const refresh = () => this.refreshLabels();
    this.game.events.on('mute', refresh);
    document.addEventListener('fullscreenchange', refresh);
    const stopPlayer = onPlayer((p) => {
      this.player = p;
      refresh();
    });
    const stopControls = onControl((c) => {
      if (c === 'up') this.select(this.selected - 1);
      if (c === 'down') this.select(this.selected + 1);
      if (c === 'trap' || c === 'tackle') this.activate(this.selected);
    });
    this.events.once('shutdown', () => {
      stopPlayer();
      stopControls();
      this.game.events.off('mute', refresh);
      document.removeEventListener('fullscreenchange', refresh);
    });

    const kb = this.input.keyboard!;
    kb.on('keydown-UP', () => this.select(this.selected - 1));
    kb.on('keydown-DOWN', () => this.select(this.selected + 1));
    // preventDefault: otherwise the same key press also clicks the first button of a dialog it opens (Google login).
    for (const key of ['ENTER', 'SPACE']) kb.on(`keydown-${key}`, (e: KeyboardEvent) => {
      e.preventDefault();
      this.activate(this.selected);
    });
    kb.on('keydown-ESC', () => {
      if (this.help) this.toggleHelp();
      else if (this.items === this.configItems) this.backToMain();
    });
    kb.on('keydown-M', () => toggleMute(this));
  }

  /** Swaps the list on screen (main menu or CONFIGURACIÓN), keeping the same cursor and controls. */
  private showItems(items: Item[], selected = 0) {
    this.items.forEach((it) => it.text?.destroy());
    this.items = items;
    items.forEach((item, i) => {
      item.text = this.add.text(this.scale.width / 2, this.top + i * 50, item.label(), textStyle(24)).setOrigin(0.5)
        .setInteractive({ useHandCursor: true })
        .on('pointerover', () => this.select(i))
        .on('pointerdown', () => this.activate(i));
    });
    this.box.setPosition(this.box.x, this.top + (items.length - 1) * 25).setSize(0, items.length * 50 + 30);
    this.refreshLabels();
    this.select(Math.min(selected, items.length - 1));
  }

  private backToMain() {
    this.showItems(this.mainItems, this.mainItems.findIndex((it) => it.label() === 'CONFIGURACIÓN'));
  }

  private refreshLabels() {
    this.items.forEach((it) => it.text?.setText(it.label()));
    const widest = Math.max(...this.items.map((it) => it.text!.width));
    this.box.setSize(widest + 180, this.box.height).setOrigin(0.5); // room for the cursor on the left
    this.select(this.selected);
  }

  private select(i: number) {
    if (this.help) return;
    this.selected = Phaser.Math.Wrap(i, 0, this.items.length);
    this.items.forEach((it, j) => it.text?.setColor(j === this.selected ? COLORS.accent : COLORS.fg));
    const t = this.items[this.selected].text!;
    this.cursor.setPosition(t.x - t.width / 2 - 50, t.y);
  }

  private activate(i: number) {
    if (this.help) return this.toggleHelp();
    this.items[i].action();
    this.refreshLabels();
  }

  private toggleFullscreen() {
    if (!document.fullscreenEnabled) return this.toast('Este navegador no deja usar pantalla completa');
    // The whole page, not just the canvas: the touch controls and the login dialog live outside it.
    void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => undefined);
  }

  /** A short message under the menu that fades out by itself. */
  private toast(message: string) {
    const t = this.add.text(this.scale.width / 2, this.box.y + this.box.height / 2 + 40, message, {
      ...textStyle(16), align: 'center', wordWrap: { width: 900 }, backgroundColor: '#000000b0', padding: { x: 12, y: 10 },
    }).setOrigin(0.5, 0).setDepth(2);
    this.tweens.add({ targets: t, alpha: 0, delay: 2500, duration: 400, onComplete: () => t.destroy() });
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
    this.help = this.add.container(width / 2, height / 2, [shade, bg, text]).setDepth(3);
  }
}
