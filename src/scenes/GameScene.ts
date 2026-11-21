import * as Phaser from 'phaser';
import { CELL, LIVES, MAX_TRAPS, TICK_MS } from '../config';
import type { Cell } from '../logic/board';
import { dropTrap, moveGuard, newGame, tick, trapsLeft, type GameEvent, type GameState } from '../logic/rules';
import type { Rng } from '../logic/rng';
import { zoneFor } from '../story';
import { onControl, type Control } from '../ui/controls';
import { COLORS, fit, isMuted, textButton, textStyle, toggleMute } from './ui';

const center = ({ x, y }: Cell) => ({ x: x * CELL + CELL / 2, y: y * CELL + CELL / 2 });
const MOVE: Record<Exclude<Control, 'trap'>, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const SIZE = { jabali: CELL * 0.95, rata: CELL * 0.85 } as const; // box each sprite is fitted into
const POWER_UP_ICON = { mate: '🧉', credencial: '🪪' } as const;
const tex = (base: string, facing: 'left' | 'right') => `${base}${facing === 'right' ? 'Der' : 'Izq'}`;

export class GameScene extends Phaser.Scene {
  private s!: GameState;
  private rng: Rng = Math.random;
  private bg!: Phaser.GameObjects.Image;
  private guard!: Phaser.GameObjects.Image;
  private enemySprites = new Map<number, Phaser.GameObjects.Image>();
  private moveTweens = new Map<Phaser.GameObjects.GameObject, Phaser.Tweens.Tween>();
  private trapSprites: Phaser.GameObjects.Image[] = [];
  private powerUpSprite?: Phaser.GameObjects.Text;
  private hearts: Phaser.GameObjects.Image[] = [];
  private stock: Phaser.GameObjects.Image[] = [];
  private hud!: Record<'clock' | 'score' | 'level' | 'combo', Phaser.GameObjects.Text>;
  private overlay?: Phaser.GameObjects.Container; // zone intro or pause menu; game time is paused while it is up

  constructor() { super('game'); }

  create() {
    const { width, height } = this.scale;
    this.s = newGame(this.rng);
    this.time.paused = false;
    this.enemySprites.clear();
    this.moveTweens.clear();
    this.overlay = undefined;
    this.powerUpSprite = undefined;

    this.bg = this.add.image(0, 0, 'tornaviasConBarra').setOrigin(0).setDisplaySize(width, height);
    this.add.rectangle(0, 0, width, CELL, 0x000000, 0.8).setOrigin(0).setDepth(20);

    this.trapSprites = Array.from({ length: MAX_TRAPS }, () => fit(this.add.image(0, 0, 'trampa'), CELL * 0.8, CELL * 0.8).setVisible(false));
    this.guard = this.add.image(0, 0, 'guardiaDer').setDepth(3).setOrigin(0.5, 0.9);
    this.placeGuard(false);

    // HUD (row 0)
    const y = CELL / 2;
    this.hearts = Array.from({ length: LIVES }, (_, i) => fit(this.add.image(32 + i * 46, y, 'corazonLleno'), 40, 46).setDepth(21));
    this.stock = Array.from({ length: MAX_TRAPS }, (_, i) => fit(this.add.image(180 + i * 40, y, 'trampa'), 36, 44).setDepth(21));
    this.hud = {
      clock: this.add.text(400, y, '', textStyle(22)).setOrigin(0, 0.5).setDepth(21),
      score: this.add.text(560, y, '', textStyle(22, COLORS.accent)).setOrigin(0, 0.5).setDepth(21),
      combo: this.add.text(800, y, '', textStyle(20, COLORS.danger)).setOrigin(0, 0.5).setDepth(21),
      level: this.add.text(width - 80, y, '', textStyle(16)).setOrigin(1, 0.5).setDepth(21),
    };
    this.add.text(width - 20, y, 'II', textStyle(24)).setOrigin(1, 0.5).setDepth(21)
      .setInteractive({ useHandCursor: true }).on('pointerdown', () => this.togglePause());

    const music = this.sound.get('musica') ?? this.sound.add('musica', { loop: true, volume: 0.5 });
    if (!music.isPlaying) music.play();

    this.time.addEvent({ delay: TICK_MS, loop: true, callback: () => this.handle(tick(this.s, this.rng)) });

    const kb = this.input.keyboard!;
    const keyMap: Record<string, Control> = { UP: 'up', DOWN: 'down', LEFT: 'left', RIGHT: 'right', SPACE: 'trap' };
    for (const [key, c] of Object.entries(keyMap)) kb.on(`keydown-${key}`, () => this.control(c));
    kb.on('keydown-ENTER', () => this.control('trap'));
    kb.on('keydown-P', () => this.togglePause());
    kb.on('keydown-ESC', () => this.togglePause());
    kb.on('keydown-M', () => toggleMute(this));
    const stop = onControl((c) => this.control(c));
    this.events.once('shutdown', stop);

    this.startZone();
  }

  // ---------- input ----------

  private control(c: Control) {
    if (this.overlay?.name === 'intro') return this.closeOverlay(); // any input dismisses the zone intro
    if (this.time.paused || this.s.over) return;
    if (c === 'trap') return this.handle(dropTrap(this.s, this.rng));
    this.handle(moveGuard(this.s, ...MOVE[c], this.rng));
    this.placeGuard(true);
  }

  private togglePause() {
    if (this.s.over || this.overlay?.name === 'intro') return;
    if (this.overlay) return this.closeOverlay();
    const { width, height } = this.scale;
    const items: Phaser.GameObjects.GameObject[] = [
      this.add.rectangle(0, 0, width, height, 0x000000, 0.6).setInteractive(),
      this.add.rectangle(0, 0, 560, 420, COLORS.panel, 0.95).setStrokeStyle(4, 0xe8a33d),
      this.add.text(0, -150, 'PAUSA', textStyle(40)).setOrigin(0.5),
      textButton(this, 0, -50, 'CONTINUAR', () => this.closeOverlay(), 26),
    ];
    const sound = textButton(this, 0, 30, `SONIDO: ${isMuted() ? 'NO' : 'SÍ'}`, () => sound.setText(`SONIDO: ${toggleMute(this) ? 'NO' : 'SÍ'}`), 22);
    items.push(sound, textButton(this, 0, 110, 'SALIR AL MENÚ', () => this.scene.start('menu'), 22));
    this.openOverlay('pause', items);
  }

  private openOverlay(name: string, items: Phaser.GameObjects.GameObject[]) {
    this.overlay = this.add.container(this.scale.width / 2, this.scale.height / 2, items).setName(name).setDepth(50);
    this.time.paused = true;
  }

  private closeOverlay() {
    this.overlay?.destroy();
    this.overlay = undefined;
    this.time.paused = false;
  }

  // ---------- story ----------

  private startZone() {
    const zone = zoneFor(this.s.level);
    this.bg.setTexture(zone.background).setDisplaySize(this.scale.width, this.scale.height).setTint(zone.tint);
    const items: Phaser.GameObjects.GameObject[] = [
      this.add.rectangle(0, 0, this.scale.width, this.scale.height, 0x000000, 0.55).setInteractive()
        .on('pointerdown', () => this.closeOverlay()),
      this.add.rectangle(0, 0, 900, 380, COLORS.panel, 0.95).setStrokeStyle(4, 0xe8a33d),
      this.add.text(0, -130, `NIVEL ${this.s.level}`, textStyle(20, COLORS.accent)).setOrigin(0.5),
      this.add.text(0, -80, zone.name.toUpperCase(), textStyle(34)).setOrigin(0.5),
      this.add.text(0, 20, zone.intro, { ...textStyle(16), align: 'center', lineSpacing: 10, wordWrap: { width: 800 } }).setOrigin(0.5),
      this.add.text(0, 140, 'Tocá o apretá una tecla', textStyle(14, COLORS.accent)).setOrigin(0.5),
    ];
    this.openOverlay('intro', items);
    this.syncWorld();
    this.updateHud();
  }

  // ---------- events ----------

  private handle(events: GameEvent[]) {
    for (const ev of events) {
      if (ev.type === 'catch') this.onCatch(ev.enemy.id, ev.points, ev.combo);
      if (ev.type === 'trapPlaced') this.sound.play('grito', { volume: 0.2, rate: 1.8 });
      if (ev.type === 'powerUpTaken') this.floatText(this.guard.x, this.guard.y - 40, ev.kind === 'mate' ? '+15 s' : '+1 TRAMPA', COLORS.accent);
      if (ev.type === 'levelUp') this.onLevelUp();
      if (ev.type === 'lifeLost') {
        this.cameras.main.shake(300, 0.01);
        this.banner('¡SE ACABÓ EL TIEMPO!', COLORS.danger);
      }
      if (ev.type === 'gameOver') this.onGameOver();
    }
    if (!events.some((e) => e.type === 'levelUp')) this.syncWorld();
    this.updateHud();
  }

  private onCatch(id: number, points: number, combo: number) {
    const sprite = this.enemySprites.get(id);
    if (!sprite) return;
    this.enemySprites.delete(id);
    this.tweens.killTweensOf(sprite); // stop move + waddle before the catch spin
    this.moveTweens.delete(sprite);
    this.sound.play('grito', { volume: 0.6, rate: 1 + (combo - 1) * 0.15 });
    this.burst(sprite.x, sprite.y);
    this.floatText(sprite.x, sprite.y - 20, combo > 1 ? `+${points} x${combo}` : `+${points}`, combo > 1 ? COLORS.danger : COLORS.accent);
    this.tweens.add({ targets: sprite, scale: 0, angle: 180, duration: 250, onComplete: () => sprite.destroy() });
  }

  private onLevelUp() {
    this.enemySprites.forEach((sp) => sp.destroy()); // old sprites belong to the previous level's enemy ids
    this.enemySprites.clear();
    for (const obj of [...this.moveTweens.keys()]) if (obj !== this.guard) this.moveTweens.delete(obj);
    this.time.delayedCall(450, () => this.startZone()); // let the last catch animation play
  }

  private onGameOver() {
    this.sound.stopByKey('musica');
    this.sound.play('wilhelm');
    this.banner('GAME OVER', COLORS.danger);
    this.time.delayedCall(1800, () => this.scene.start('gameover', { score: this.s.score, level: this.s.level }));
  }

  // ---------- rendering ----------

  private moveTo(obj: Phaser.GameObjects.Image, to: { x: number; y: number }, duration: number) {
    // Only the previous *move* tween is stopped, so spawn/catch tweens (scale, alpha) are never cut short.
    this.moveTweens.get(obj)?.stop();
    this.moveTweens.set(obj, this.tweens.add({ targets: obj, ...to, duration }));
  }

  private placeGuard(animate: boolean) {
    const { guard } = this.s;
    this.guard.setTexture(tex('guardia', guard.facing));
    fit(this.guard, CELL * 0.95, CELL * 1.05);
    const to = { x: center(guard).x, y: center(guard).y + CELL * 0.4 }; // origin is at the feet
    if (!animate) return this.guard.setPosition(to.x, to.y);
    this.moveTo(this.guard, to, 90);
    // Cartoon hop: quick squash and stretch on every step.
    const sx = this.guard.scaleX, sy = this.guard.scaleY;
    this.tweens.add({ targets: this.guard, scaleX: sx * 1.12, scaleY: sy * 0.88, duration: 60, yoyo: true });
  }

  /** Creates sprites for new enemies, moves existing ones, and shows traps and the power-up. */
  private syncWorld() {
    for (const e of this.s.enemies) {
      if (e.caught) continue;
      const to = center(e);
      let sp = this.enemySprites.get(e.id);
      if (!sp) {
        sp = fit(this.add.image(to.x, to.y, tex(e.kind, e.facing)), SIZE[e.kind], SIZE[e.kind]).setDepth(2);
        const full = sp.scale;
        sp.setScale(0);
        this.tweens.add({ targets: sp, scale: full, duration: 250, ease: 'Back.easeOut' });
        // Cartoon waddle, out of sync between animals (rats are jumpier).
        this.tweens.add({
          targets: sp, angle: { from: -7, to: 7 }, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
          duration: e.kind === 'rata' ? 140 : 240, delay: Math.random() * 240,
        });
        this.enemySprites.set(e.id, sp);
      }
      if (sp.texture.key !== tex(e.kind, e.facing)) sp.setTexture(tex(e.kind, e.facing));
      if (sp.x !== to.x || sp.y !== to.y) this.moveTo(sp, to, e.kind === 'rata' ? 120 : 200);
    }
    this.trapSprites.forEach((sp, i) => {
      const t = this.s.traps[i];
      sp.setVisible(!!t?.placed);
      if (t?.placed) sp.setPosition(center(t).x, center(t).y);
    });
    const p = this.s.powerUp;
    if (p && this.powerUpSprite?.name !== p.kind) {
      this.powerUpSprite?.destroy();
      this.powerUpSprite = this.add.text(center(p).x, center(p).y, POWER_UP_ICON[p.kind], { fontSize: '48px' }).setOrigin(0.5).setDepth(1).setName(p.kind);
      this.tweens.add({ targets: this.powerUpSprite, y: '-=8', yoyo: true, repeat: -1, duration: 400 });
    }
    if (!p && this.powerUpSprite) {
      this.powerUpSprite.destroy();
      this.powerUpSprite = undefined;
    }
    if (p && p.ttl < 12) this.powerUpSprite?.setAlpha(p.ttl % 2 ? 0.3 : 1); // blink before expiring
  }

  private updateHud() {
    this.hearts.forEach((h, i) => h.setTexture(i < this.s.lives ? 'corazonLleno' : 'corazonVacio'));
    const left = trapsLeft(this.s);
    this.stock.forEach((t, i) => t.setVisible(i < this.s.traps.length).setAlpha(i < left ? 1 : 0.25));
    this.hud.clock.setText(`⏱${this.s.clock}`).setColor(this.s.clock <= 15 ? COLORS.danger : COLORS.fg);
    this.hud.score.setText(`${this.s.score} PTS`);
    const comboLive = this.s.combo > 1 && this.s.tick - this.s.lastCatchTick <= 12;
    this.hud.combo.setText(comboLive ? `COMBO x${this.s.combo}` : '');
    this.hud.level.setText(`NIVEL ${this.s.level}`);
  }

  private floatText(x: number, y: number, msg: string, color: string) {
    const t = this.add.text(x, y, msg, textStyle(20, color)).setOrigin(0.5).setDepth(30);
    this.tweens.add({ targets: t, y: y - 60, alpha: 0, duration: 900, onComplete: () => t.destroy() });
  }

  private burst(x: number, y: number) {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const dot = this.add.rectangle(x, y, 8, 8, i % 2 ? 0xe8a33d : 0xf4ecd8).setDepth(30);
      this.tweens.add({ targets: dot, x: x + Math.cos(a) * 60, y: y + Math.sin(a) * 60, alpha: 0, duration: 400, onComplete: () => dot.destroy() });
    }
  }

  private banner(msg: string, color = COLORS.fg) {
    const t = this.add.text(this.scale.width / 2, this.scale.height / 2, msg, textStyle(44, color)).setOrigin(0.5).setDepth(40);
    this.tweens.add({ targets: t, scale: { from: 0.5, to: 1 }, alpha: { from: 1, to: 0 }, duration: 1400, ease: 'Cubic.easeIn', onComplete: () => t.destroy() });
  }
}
