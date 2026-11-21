import * as Phaser from 'phaser';
import { CELL, LIVES, MORDOR_LEVEL, TICK_MS, TRAPS } from '../config';
import type { Cell } from '../logic/board';
import { dropTrap, moveGuard, newGame, tick, trapsLeft, type GameEvent, type GameState } from '../logic/rules';
import type { Rng } from '../logic/rng';
import { onControl, type Control } from '../ui/controls';
import { COLORS, fit, textStyle, toggleMute } from './ui';

const center = ({ x, y }: Cell) => ({ x: x * CELL + CELL / 2, y: y * CELL + CELL / 2 });
const MOVE: Record<Exclude<Control, 'trap'>, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

export class GameScene extends Phaser.Scene {
  private s!: GameState;
  private rng: Rng = Math.random;
  private bg!: Phaser.GameObjects.Image;
  private guard!: Phaser.GameObjects.Image;
  private enemySprites = new Map<number, Phaser.GameObjects.Image>();
  private trapSprites: Phaser.GameObjects.Image[] = [];
  private hearts: Phaser.GameObjects.Image[] = [];
  private stock: Phaser.GameObjects.Image[] = [];
  private hud!: { clock: Phaser.GameObjects.Text; score: Phaser.GameObjects.Text; level: Phaser.GameObjects.Text };
  private pausedText!: Phaser.GameObjects.Text;

  constructor() { super('game'); }

  create() {
    const { width, height } = this.scale;
    this.s = newGame(this.rng);
    this.time.paused = false;
    this.enemySprites.clear();

    this.bg = this.add.image(0, 0, 'tornaviasConBarra').setOrigin(0).setDisplaySize(width, height);
    this.add.rectangle(0, 0, width, CELL, 0x000000, 0.75).setOrigin(0);

    this.trapSprites = this.s.traps.map(() => fit(this.add.image(0, 0, 'trampa'), CELL * 0.8, CELL * 0.8).setVisible(false));
    this.guard = this.add.image(0, 0, 'guardiaDer').setDepth(2);
    this.placeGuard(false);

    // HUD (row 0)
    this.hearts = Array.from({ length: LIVES }, (_, i) => fit(this.add.image(30 + i * 48, CELL / 2, 'corazonLleno'), 42, 50));
    this.stock = Array.from({ length: TRAPS }, (_, i) => fit(this.add.image(190 + i * 44, CELL / 2, 'trampa'), 40, 50));
    this.hud = {
      clock: this.add.text(370, CELL / 2, '', textStyle(22)).setOrigin(0, 0.5),
      score: this.add.text(560, CELL / 2, '', textStyle(22, COLORS.accent)).setOrigin(0, 0.5),
      level: this.add.text(width - 20, CELL / 2, '', textStyle(18)).setOrigin(1, 0.5),
    };
    this.pausedText = this.add.text(width / 2, height / 2, 'PAUSA', textStyle(48)).setOrigin(0.5).setDepth(10).setVisible(false);

    this.syncEnemies();
    this.updateHud();
    this.banner(`NIVEL ${this.s.level}`);

    const music = this.sound.get('musica') ?? this.sound.add('musica', { loop: true, volume: 0.5 });
    if (!music.isPlaying) music.play();

    this.time.addEvent({ delay: TICK_MS, loop: true, callback: () => this.handle(tick(this.s, this.rng)) });

    const kb = this.input.keyboard!;
    const keyMap: Record<string, Control> = { UP: 'up', DOWN: 'down', LEFT: 'left', RIGHT: 'right', SPACE: 'trap' };
    for (const [key, c] of Object.entries(keyMap)) kb.on(`keydown-${key}`, () => this.control(c));
    kb.on('keydown-P', () => this.togglePause());
    kb.on('keydown-ESC', () => this.togglePause());
    kb.on('keydown-M', () => toggleMute(this));
    const stop = onControl((c) => this.control(c));
    this.events.once('shutdown', stop);
  }

  private control(c: Control) {
    if (this.time.paused || this.s.over) return;
    const events = c === 'trap' ? dropTrap(this.s, this.rng) : moveGuard(this.s, ...MOVE[c], this.rng);
    this.placeGuard(true);
    this.handle(events);
  }

  private togglePause() {
    if (this.s.over) return;
    this.time.paused = !this.time.paused;
    this.pausedText.setVisible(this.time.paused);
  }

  private placeGuard(animate: boolean) {
    const { guard } = this.s;
    this.guard.setTexture(guard.facing === 'right' ? 'guardiaDer' : 'guardiaIzq');
    fit(this.guard, CELL * 0.95, CELL * 0.95);
    const to = center(guard);
    this.tweens.killTweensOf(this.guard);
    if (animate) this.tweens.add({ targets: this.guard, ...to, duration: 80 });
    else this.guard.setPosition(to.x, to.y);
  }

  private handle(events: GameEvent[]) {
    for (const ev of events) {
      if (ev.type === 'catch') this.onCatch(ev.enemy.id);
      if (ev.type === 'levelUp') this.onLevelUp();
      if (ev.type === 'lifeLost') {
        this.cameras.main.shake(300, 0.01);
        this.banner('¡SE ACABÓ EL TIEMPO!', COLORS.danger);
      }
      if (ev.type === 'gameOver') this.onGameOver();
    }
    this.syncEnemies();
    this.updateHud();
  }

  private onCatch(id: number) {
    const sprite = this.enemySprites.get(id);
    if (!sprite) return;
    this.enemySprites.delete(id);
    this.sound.play('grito', { volume: 0.6 });
    const pts = this.add.text(sprite.x, sprite.y - 20, '+20', textStyle(20, COLORS.accent)).setOrigin(0.5).setDepth(5);
    this.tweens.add({ targets: pts, y: pts.y - 50, alpha: 0, duration: 700, onComplete: () => pts.destroy() });
    this.tweens.add({ targets: sprite, scale: 0, angle: 180, duration: 250, onComplete: () => sprite.destroy() });
  }

  private onLevelUp() {
    // Old sprites belong to the previous level's enemy ids.
    this.enemySprites.forEach((sp) => sp.destroy());
    this.enemySprites.clear();
    if (this.s.level >= MORDOR_LEVEL) this.bg.setTexture('mordor').setDisplaySize(this.scale.width, this.scale.height);
    this.banner(`NIVEL ${this.s.level}`);
  }

  private onGameOver() {
    this.sound.stopByKey('musica');
    this.sound.play('wilhelm');
    this.banner('GAME OVER', COLORS.danger);
    this.time.delayedCall(1800, () => this.scene.start('gameover', { score: this.s.score, level: this.s.level }));
  }

  /** Creates sprites for new enemies and tweens existing ones to their logic position. */
  private syncEnemies() {
    for (const e of this.s.enemies) {
      if (e.caught) continue;
      const key = `${e.kind}${e.facing === 'right' ? 'Der' : 'Izq'}`;
      const to = center(e);
      let sp = this.enemySprites.get(e.id);
      if (!sp) {
        sp = this.add.image(to.x, to.y, key).setDepth(1);
        fit(sp, CELL * 0.9, CELL * 0.9);
        sp.setAlpha(0);
        this.tweens.add({ targets: sp, alpha: 1, duration: 200 }); // < one tick, so a move tween never cuts it
        this.enemySprites.set(e.id, sp);
        continue;
      }
      if (sp.texture.key !== key) sp.setTexture(key);
      if (sp.x !== to.x || sp.y !== to.y) {
        this.tweens.killTweensOf(sp);
        this.tweens.add({ targets: sp, ...to, duration: e.kind === 'rata' ? 120 : 200 });
      }
    }
    this.s.traps.forEach((t, i) => {
      this.trapSprites[i].setVisible(t.placed);
      if (t.placed) this.trapSprites[i].setPosition(center(t).x, center(t).y);
    });
  }

  private updateHud() {
    this.hearts.forEach((h, i) => h.setTexture(i < this.s.lives ? 'corazonLleno' : 'corazonVacio'));
    const left = trapsLeft(this.s);
    this.stock.forEach((t, i) => t.setAlpha(i < left ? 1 : 0.2));
    this.hud.clock.setText(`⏱${this.s.clock}`).setColor(this.s.clock <= 15 ? COLORS.danger : COLORS.fg);
    this.hud.score.setText(`${this.s.score} PTS`);
    this.hud.level.setText(`NIVEL ${this.s.level}`);
  }

  private banner(msg: string, color = COLORS.fg) {
    const t = this.add.text(this.scale.width / 2, this.scale.height / 2, msg, textStyle(44, color)).setOrigin(0.5).setDepth(10);
    this.tweens.add({ targets: t, scale: { from: 0.5, to: 1 }, alpha: { from: 1, to: 0 }, duration: 1400, ease: 'Cubic.easeIn', onComplete: () => t.destroy() });
  }
}
