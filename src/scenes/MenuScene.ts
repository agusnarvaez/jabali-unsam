import * as Phaser from 'phaser';
import { firebaseEnabled } from '../firebase/config';
import { countStat, openAccount, openAuth, recentScores, saveGuestScore, startOnline } from '../firebase/online';
import { openContribute } from '../ui/contributeDialog';
import { onPlayer, type Player } from '../firebase/session';
import { cupPitch, type CupPitch } from '../logic/cup';
import { argentinaDay } from '../logic/daily';
import { bySchool } from '../logic/rankingStats';
import { onControl } from '../ui/controls';
import { canOfferInstall, install } from '../ui/install';
import {
  challenge, COLORS, effectsOn, fit, FONT, isMuted, sfx, soundButton, textStyle, toggleEffects, toggleMute, toggleTouch, touchOn,
  wholeArt,
} from './ui';
import { iconTexture, schoolIcon, type Icon } from './icons';
import { loadCampus } from './zoneArt';

const STORY = 'Junio de 2018. Un jabalí se metió en el\nCampus Miguelete. Sos de seguridad:\nencerralo sin lastimarlo.';
// Keys drawn as keycaps (CÓMO JUGAR): labels, then what they do. 'o' is a plain "or" between two sets.
const KEYS: [string[], string][] = [
  [['▲', '◀', '▼', '▶', 'o', 'W', 'A', 'S', 'D'], 'moverte'],
  [['ESPACIO'], 'tacle de palomita'],
  [['E'], 'dejar una trampa'],
  [['P'], 'pausa'],
  [['M'], 'sonido sí / no'],
];
const TIPS = [
  'Huyen si te acercás. Acorralados, embisten:',
  'esquivalos y tacleálos cuando se cansan.',
  'Si errás el tacle, quedás en el piso.',
  'Zona limpia: seguí la flecha a la próxima.',
  'Ojo con el tren y el Tornabús.',
  'Atrapar seguido suma COMBO (hasta x4).',
  'MATE: +15 s   CREDENCIAL: +1 trampa',
  'Si el reloj llega a 0 perdés una vida.',
].join('\n');

interface Item {
  icon: () => Icon; label: () => string; action: () => void;
  text?: Phaser.GameObjects.Text; iconImg?: Phaser.GameObjects.Image;
}
const yesNo = (on: boolean) => (on ? 'SÍ' : 'NO');
let challengeCounted = false;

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
  private cup?: Phaser.GameObjects.Container; // the copa de escuelas line

  constructor() { super('menu'); }

  create() {
    // First what makes the menu complete (the session, the copa), then the rest of the campus.
    void startOnline().catch(() => undefined).then(() => loadCampus(this.textures));
    const { width } = this.scale;
    const { band } = wholeArt(this, 'menu'); // the title sits in the band on top
    this.add.rectangle(width / 2, band, width, 3, 0xe8a33d, 0.8);
    fit(this.add.image(width / 2, band / 2, 'titulo'), 700, band - 10);
    soundButton(this, width - 45, 45);
    const dare = challenge && `${(challenge.from || 'TE DESAFIARON').toUpperCase()}${challenge.from ? ' TE DESAFÍA' : ''}: SUPERÁ ${challenge.score}`;
    this.add.text(width / 2, band + 34, dare || 'OPERACIÓN MIGUELETE', textStyle(20, COLORS.accent)).setOrigin(0.5);
    if (challenge && firebaseEnabled && !challengeCounted) {
      challengeCounted = true; // once per visit, not every time the menu shows
      countStat('challenged');
    }
    this.top = band + 90;
    this.box = this.add.rectangle(width / 2, 0, 0, 0, 0x000000, 0.55).setStrokeStyle(3, 0xe8a33d, 0.6);

    this.mainItems = [
      { icon: () => 'play', label: () => 'JUGAR', action: () => this.scene.start('game', {}) },
      ...(firebaseEnabled ? [{ icon: (): Icon => 'calendar', label: () => 'DESAFÍO DEL DÍA', action: () => this.scene.start('game', { daily: argentinaDay() }) }] : []),
      { icon: () => 'help', label: () => 'CÓMO JUGAR', action: () => this.toggleHelp() },
      ...(firebaseEnabled ? [{ icon: (): Icon => 'trophy', label: () => 'RANKING', action: () => this.scene.start('leaderboard', { tab: 'jugadores' }) }] : []),
      {
        icon: () => 'user',
        label: () => (this.player?.nickname ? `MI CUENTA (${this.player.nickname})` : 'INICIAR SESIÓN'),
        action: () => {
          if (!firebaseEnabled) this.toast('Iniciar sesión no está disponible en esta versión');
          else if (this.player?.nickname) void this.online(openAccount); // linked accounts, UNSAM profile, SALIR
          else void this.online(openAuth); // also asks for the nickname if the account has none yet
        },
      },
      ...(canOfferInstall() ? [{ icon: (): Icon => 'download', label: () => 'INSTALAR APP', action: () => void install().then((how) => how && this.toast(how)) }] : []),
      { icon: () => 'gear', label: () => 'CONFIGURACIÓN', action: () => this.showItems(this.configItems) },
      // Asks for code or art (a GitHub invitation), not money: the name and the icon say so.
      { icon: () => 'code', label: () => 'SUMÁ CÓDIGO O ARTE', action: () => void openContribute() }, // links to the public repo: no login
    ];
    this.configItems = [
      { icon: () => (isMuted() ? 'soundOff' : 'soundOn'), label: () => `SONIDO: ${yesNo(!isMuted())}`, action: () => toggleMute(this) },
      { icon: () => 'burst', label: () => `EFECTOS: ${yesNo(effectsOn())}`, action: () => toggleEffects() },
      {
        icon: () => 'fullscreen', label: () => `PANTALLA COMPLETA: ${yesNo(Boolean(document.fullscreenElement))}`,
        action: () => this.toggleFullscreen(),
      },
      { icon: () => 'dpad', label: () => `CONTROLES TÁCTILES: ${yesNo(touchOn())}`, action: () => toggleTouch(this) },
      { icon: () => 'back', label: () => 'VOLVER', action: () => this.backToMain() },
    ];

    this.cursor = fit(this.add.image(0, 0, 'jabali-1'), 70, 70).setDepth(1);
    this.tweens.add({ targets: this.cursor, angle: { from: -6, to: 6 }, yoyo: true, repeat: -1, duration: 260, ease: 'Sine.easeInOut' });
    this.showItems(this.mainItems);

    this.cup = undefined; // the one of an earlier visit went with its scene
    const refresh = () => this.refreshLabels();
    this.game.events.on('mute', refresh);
    document.addEventListener('fullscreenchange', refresh);
    const stopPlayer = onPlayer((p) => {
      this.player = p;
      refresh();
      void this.showCup();
      // Signed in after playing as a guest: their best run from this device goes to the ranking (src/logic/guestScore.ts).
      if (p?.nickname)
        void saveGuestScore(p)
          .then((r) => {
            if (!r || !this.scene.isActive()) return;
            this.toast(r.record ? `Guardamos tus ${r.score} puntos de antes` : `Tu récord sigue siendo ${r.best}`);
            void this.showCup(); // those points count for their school
          })
          .catch(() => {}); // offline: kept for the next login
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
    this.items.forEach((it) => { it.text?.destroy(); it.iconImg?.destroy(); });
    this.items = items;
    items.forEach((item, i) => {
      const y = this.top + i * 50;
      item.text = this.add.text(0, y, item.label(), textStyle(24)).setOrigin(0, 0.5);
      item.iconImg = this.add.image(0, y, iconTexture(this, item.icon()));
      for (const t of [item.text, item.iconImg]) t.setInteractive({ useHandCursor: true })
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

  /** Labels in a left-aligned column, icons in a column on their left, the cursor further left. */
  private refreshLabels() {
    this.items.forEach((it) => { it.text?.setText(it.label()); it.iconImg?.setTexture(iconTexture(this, it.icon())); });
    const widest = Math.max(...this.items.map((it) => it.text!.width));
    const left = this.scale.width / 2 - widest / 2 + 25;
    this.items.forEach((it) => { it.text!.setX(left); it.iconImg!.setX(left - 30); });
    this.box.setSize(widest + 210, this.box.height).setOrigin(0.5).setX(this.scale.width / 2 - 20);
    this.select(this.selected);
  }

  private select(i: number) {
    if (this.help) return;
    const before = this.selected;
    this.selected = Phaser.Math.Wrap(i, 0, this.items.length);
    if (this.selected !== before) sfx(this, 'click', { volume: 0.12, rate: 0.8 });
    this.items.forEach((it, j) => {
      const on = j === this.selected;
      it.text?.setColor(on ? COLORS.accent : COLORS.fg);
      it.iconImg?.setTint(Phaser.Display.Color.HexStringToColor(on ? COLORS.accent : COLORS.fg).color);
    });
    const t = this.items[this.selected].text!;
    this.cursor.setPosition(t.x - 95, t.y);
  }

  private activate(i: number) {
    if (this.help) return this.toggleHelp();
    sfx(this, 'click', { volume: 0.25 });
    this.items[i].action();
    this.refreshLabels();
  }

  private toggleFullscreen() {
    if (!document.fullscreenEnabled) return this.toast('Este navegador no deja usar pantalla completa');
    // The whole page, not just the canvas: the touch controls and the login dialog live outside it.
    void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => undefined);
  }

  /**
   * The copa de escuelas at the foot of the menu: how the player's school is doing or, without a UNSAM profile, an
   * invitation to join. Without connection there is no line.
   */
  private async showCup() {
    if (!firebaseEnabled) return;
    const rows = await recentScores().catch(() => null);
    if (!rows || !this.scene.isActive()) return;
    const pitch = cupPitch(bySchool(rows), this.player?.school); // the player now, who may have changed meanwhile
    this.cup?.destroy();
    const { width, height } = this.scale;
    const text = this.add.text(0, 0, pitch.text, { ...textStyle(18), align: 'center', wordWrap: { width: 920 }, lineSpacing: 6 }).setOrigin(0.5);
    const icon = this.add.image(-text.width / 2 - 30, 0, iconTexture(this, pitch.school ? schoolIcon(pitch.school) : 'trophy')).setTint(0xe8a33d);
    const back = this.add.rectangle(-16, 0, text.width + 100, text.height + 26, 0x000000, 0.65).setStrokeStyle(3, 0xe8a33d, 0.6)
      .setInteractive({ useHandCursor: true })
      .on('pointerover', () => text.setColor(COLORS.accent))
      .on('pointerout', () => text.setColor(COLORS.fg))
      .on('pointerdown', () => void this.openCup(pitch.goal));
    this.cup = this.add.container(width / 2 + 16, height - 24 - back.height / 2, [back, icon, text]);
  }

  private async openCup(goal: CupPitch['goal']) {
    if (this.help) return;
    if (goal === 'ranking') return void this.scene.start('leaderboard', { tab: 'escuelas' });
    await this.online(async () => {
      const p = await openAuth(); // at once if they are already signed in
      if (p && !p.school) await openAccount(); // the UNSAM profile is there
    });
  }

  /** Does something that needs Firebase, which may still be downloading. */
  private async online(action: () => Promise<unknown>) {
    const slow = this.time.delayedCall(500, () => this.toast('Conectando...'));
    try {
      await startOnline();
    } catch {
      if (this.scene.isActive()) this.toast('No se pudo conectar. Probá de nuevo.');
      return;
    } finally {
      slow.remove();
    }
    if (this.scene.isActive()) await action();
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
    const keys = this.add.graphics();
    const parts: Phaser.GameObjects.GameObject[] = [shade, this.add.rectangle(0, 0, 1000, 850, COLORS.panel).setStrokeStyle(4, 0xe8a33d), keys];
    const text = (x: number, y: number, s: string, size = 16, color = COLORS.fg, originX = 0.5) =>
      parts.push(this.add.text(x, y, s, { ...textStyle(size, color), align: 'center', lineSpacing: 8 }).setOrigin(originX, 0.5));
    // A keycap: light top over a darker edge, label in dark ink. Returns where the next key starts.
    const key = (x: number, y: number, label: string) => {
      const w = label.length > 2 ? 200 : 46;
      keys.fillStyle(0x8a7f6a).fillRoundedRect(x, y - 19, w, 44, 8);
      keys.fillStyle(0xf4ecd8).fillRoundedRect(x, y - 23, w, 42, 8).lineStyle(2, 0x000000).strokeRoundedRect(x, y - 23, w, 42, 8);
      const arrow = '▲◀▼▶'.includes(label); // the pixel font has no arrows: a system font draws them bigger
      parts.push(this.add.text(x + w / 2, y - 2, label, { fontFamily: arrow ? 'sans-serif' : FONT, fontSize: arrow ? '22px' : '16px', color: '#1b1b24' })
        .setOrigin(0.5));
      return x + w + 8;
    };

    text(0, -390, 'CÓMO JUGAR', 26, COLORS.accent);
    text(0, -315, STORY);
    KEYS.forEach(([labels, what], i) => {
      const y = -215 + i * 68;
      let x = -440;
      for (const l of labels) {
        if (l !== 'o') x = key(x, y, l);
        else { text(x + 12, y, 'o'); x += 32; }
      }
      text(60, y, what, 18, COLORS.fg, 0);
    });
    text(0, 120, 'En el celular: D-PAD para moverte, TACLEAR y TRAMPA', 14, COLORS.accent);
    text(0, 262, TIPS);
    text(0, 395, 'Tocá o apretá ENTER para volver', 14, COLORS.accent);
    this.help = this.add.container(width / 2, height / 2, parts).setDepth(3);
  }

}
