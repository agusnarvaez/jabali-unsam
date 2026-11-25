import * as Phaser from 'phaser';
import { CELL, COMBO_WINDOW, CROUCH_TIME, DIVE_REACH, GUARD_SPEED, LIVES, MAX_TRAPS, STEP, TACKLE_DISTANCE } from '../config';
import type { Vec } from '../logic/board';
import { dropTrap, newGame, step, tackle, trapsLeft, type Body, type GameEvent, type GameState } from '../logic/rules';
import type { Rng } from '../logic/rng';
import { zoneFor } from '../story';
import { held, onControl, type Control } from '../ui/controls';
import { COLORS, fit, isMuted, soundButton, textButton, textStyle, toggleMute } from './ui';

const px = (v: number) => v * CELL;
const RATA_SIZE = [CELL * 0.95, CELL * 0.8] as const;
const POWER_UP_ICON = { mate: '🧉', credencial: '🪪' } as const;

/**
 * Cut-out puppets. Each piece: texture, its top-left in the original sheet (art/*-partes.png, loaded at 1/4 scale),
 * the pivot it turns around (fraction of its size), and what it does: swing (legs/arms, with a phase and amount),
 * head (nods) or body (bounces). Pieces are listed back to front; `feet` is the point that touches the floor.
 */
interface RigPart { key: string; tex?: string; x: number; y: number; ox: number; oy: number; role: 'body' | 'head' | 'swing'; phase?: number; amp?: number }
interface Rig { parts: RigPart[]; feet: Vec; scale: number }
const leg = (key: string, x: number, y: number, phase: number, amp = 1): RigPart => ({ key, x, y, ox: 0.5, oy: 0.08, role: 'swing', phase, amp });
const RIGS: Record<'jabali' | 'guardia', Rig> = {
  jabali: { // trot: diagonal leg pairs move together
    feet: { x: 545, y: 714 }, scale: (CELL * 1.25) / (1087 / 4),
    parts: [
      leg('jabali-3', 310, 425, Math.PI), leg('jabali-5', 590, 402, 0),
      { key: 'jabali-0', x: 0, y: 0, ox: 0.5, oy: 0.5, role: 'body' },
      leg('jabali-2', 180, 330, 0), leg('jabali-4', 470, 346, Math.PI),
      { key: 'jabali-1', x: 620, y: 30, ox: 0.2, oy: 0.75, role: 'head' },
    ],
  },
  guardia: { // arms swing against the legs
    feet: { x: 545, y: 1164 }, scale: (CELL * 1.5) / (1094 / 4),
    parts: [
      { ...leg('guardia-1', 330, 470, 0, 0.8), oy: 0.1 },
      leg('guardia-4', 370, 800, Math.PI), { key: 'guardia-2', x: 337, y: 445, ox: 0.5, oy: 0.5, role: 'body' },
      leg('guardia-5', 520, 800, 0),
      { key: 'guardia-0', x: 372, y: 70, ox: 0.45, oy: 0.9, role: 'head' },
      // The sheet's own near arm (guardia-3) holds a net; this one is drawn apart (art/guardia-brazo.png), empty-handed.
      { key: 'guardia-6', x: 582, y: 486, ox: 0.5, oy: 0.06, role: 'swing', phase: Math.PI, amp: 0.8 },
    ],
  },
};

/** A drawn character: a container (one image, or the boar's pieces) + floor shadow + animation state. */
interface Actor {
  base: 'guardia' | 'jabali' | 'rata';
  sprite: Phaser.GameObjects.Container;
  parts: Map<string, Phaser.GameObjects.Image>;
  shadow: Phaser.GameObjects.Ellipse;
  sx: number; sy: number; // fitted scale
  phase: number; // walk cycle
  pop: number; // 0..1 spawn grow, tweened
  right: boolean;
  seed: number; // de-syncs idle loops between animals
  head: number; tilt: number; // smoothed, so poses blend instead of snapping
  speed: number; // last frame's, to spot sudden stops
  tint: number; // each animal's own shade
  pose?: Phaser.GameObjects.Image; // guard only: whole-body drawing for the dive and lying on the grass
}
// Subtle coat shades so a pack of jabalíes doesn't look copy-pasted.
const COATS = [0xffffff, 0xf2e2d2, 0xe6d6c6, 0xfff2e6, 0xd8ccc0];

export class GameScene extends Phaser.Scene {
  private s!: GameState;
  private rng: Rng = Math.random;
  private bg!: Phaser.GameObjects.Image;
  private guard!: Actor;
  private actors = new Map<number, Actor>();
  private trapSprites: Phaser.GameObjects.Image[] = [];
  private aim!: Phaser.GameObjects.Graphics; // where a dive would land; lights up when an animal is in the way
  private powerUpSprite?: Phaser.GameObjects.Text;
  private hearts: Phaser.GameObjects.Image[] = [];
  private stock: Phaser.GameObjects.Image[] = [];
  private hud!: Record<'clock' | 'score' | 'level' | 'combo', Phaser.GameObjects.Text>;
  private keys!: Record<'up' | 'down' | 'left' | 'right' | 'w' | 'a' | 's' | 'd', Phaser.Input.Keyboard.Key>;
  private overlay?: Phaser.GameObjects.Container; // zone intro or pause menu; the game is frozen while it is up
  private acc = 0; // unsimulated time (fixed-step accumulator)

  constructor() { super('game'); }

  create() {
    const { width, height } = this.scale;
    this.s = newGame(this.rng);
    this.time.paused = false;
    this.actors.clear();
    this.overlay = undefined;
    this.powerUpSprite = undefined;
    this.acc = 0;

    this.bg = this.add.image(0, 0, 'tornaviasConBarra').setOrigin(0).setDisplaySize(width, height);
    this.add.rectangle(0, 0, width, CELL, 0x000000, 0.8).setOrigin(0).setDepth(1000);

    this.aim = this.add.graphics();
    this.trapSprites = Array.from({ length: MAX_TRAPS }, () => fit(this.add.image(0, 0, 'trampa'), CELL * 0.8, CELL * 0.8).setVisible(false));
    this.guard = this.makeActor('guardia');
    this.guard.pop = 1;

    // HUD (row 0)
    const y = CELL / 2;
    this.hearts = Array.from({ length: LIVES }, (_, i) => fit(this.add.image(32 + i * 46, y, 'corazonLleno'), 40, 46).setDepth(1001));
    this.stock = Array.from({ length: MAX_TRAPS }, (_, i) => fit(this.add.image(180 + i * 40, y, 'trampa'), 36, 44).setDepth(1001));
    this.hud = {
      clock: this.add.text(380, y, '', textStyle(22)).setOrigin(0, 0.5).setDepth(1001),
      score: this.add.text(520, y, '', textStyle(22, COLORS.accent)).setOrigin(0, 0.5).setDepth(1001),
      combo: this.add.text(700, y, '', textStyle(18, COLORS.danger)).setOrigin(0, 0.5).setDepth(1001),
      level: this.add.text(width - 115, y, '', textStyle(16)).setOrigin(1, 0.5).setDepth(1001),
    };
    soundButton(this, width - 75, y, 1001);
    this.add.text(width - 20, y, 'II', textStyle(24)).setOrigin(1, 0.5).setDepth(1001)
      .setInteractive({ useHandCursor: true }).on('pointerdown', () => this.togglePause());

    const music = this.sound.get('musica') ?? this.sound.add('musica', { loop: true, volume: 0.5 });
    if (!music.isPlaying) music.play();

    const kb = this.input.keyboard!;
    const K = Phaser.Input.Keyboard.KeyCodes;
    this.keys = kb.addKeys({ up: K.UP, down: K.DOWN, left: K.LEFT, right: K.RIGHT, w: K.W, a: K.A, s: K.S, d: K.D }) as typeof this.keys;
    for (const key of ['UP', 'DOWN', 'LEFT', 'RIGHT', 'W', 'A', 'S', 'D']) kb.on(`keydown-${key}`, () => this.control('up'));
    for (const key of ['SPACE', 'J']) kb.on(`keydown-${key}`, () => this.control('tackle'));
    for (const key of ['E', 'K', 'ENTER']) kb.on(`keydown-${key}`, () => this.control('trap'));
    kb.on('keydown-P', () => this.togglePause());
    kb.on('keydown-ESC', () => this.togglePause());
    kb.on('keydown-M', () => toggleMute(this));
    if (import.meta.env.DEV) kb.on('keydown-O', () => this.toggleObstacles()); // to trace obstacles over a new background
    const stop = onControl((c) => this.control(c));
    this.events.once('shutdown', stop);

    this.startZone();
  }

  // ---------- loop ----------

  update(_time: number, delta: number) {
    if (!this.overlay && !this.s.over) {
      this.acc = Math.min(this.acc + delta / 1000, 0.25); // after a hiccup, catch up at most 1/4 s
      const input = this.readInput();
      const events: GameEvent[] = [];
      while (this.acc >= STEP) {
        events.push(...step(this.s, input, STEP, this.rng));
        this.acc -= STEP;
      }
      this.handle(events);
    }
    this.draw(delta / 1000);
  }

  private readInput(): Vec {
    const k = this.keys;
    const on = (c: Control, ...keys: Phaser.Input.Keyboard.Key[]) => held.has(c) || keys.some((key) => key.isDown);
    return {
      x: (on('right', k.right, k.d) ? 1 : 0) - (on('left', k.left, k.a) ? 1 : 0),
      y: (on('down', k.down, k.s) ? 1 : 0) - (on('up', k.up, k.w) ? 1 : 0),
    };
  }

  private control(c: Control) {
    if (this.overlay?.name === 'intro') return this.closeOverlay(); // any input dismisses the zone intro
    if (this.overlay || this.s.over) return;
    if (c === 'trap') this.handle(dropTrap(this.s, this.rng));
    if (c === 'tackle') this.handle(tackle(this.s));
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
    // ponytail: this label isn't synced if the speaker button is used while paused; the game is paused, nobody can reach it.
    items.push(sound, textButton(this, 0, 110, 'SALIR AL MENÚ', () => this.scene.start('menu'), 22));
    this.openOverlay('pause', items);
  }

  private openOverlay(name: string, items: Phaser.GameObjects.GameObject[]) {
    this.overlay = this.add.container(this.scale.width / 2, this.scale.height / 2, items).setName(name).setDepth(2000);
    this.time.paused = true;
  }

  private closeOverlay() {
    this.overlay?.destroy();
    this.overlay = undefined;
    this.time.paused = false;
    this.acc = 0;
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
      if (ev.type === 'dive') this.sound.play('grito', { volume: 0.15, rate: 2.2 });
      if (ev.type === 'landed') for (let i = 0; i < 6; i++) this.dust(this.guard.sprite.x + (i - 3) * 8, this.guard.sprite.y);
      if (ev.type === 'windup') this.floatText(px(ev.enemy.x), px(ev.enemy.y) - 50, '!', COLORS.danger);
      if (ev.type === 'guardHit') {
        this.cameras.main.shake(200, 0.012);
        this.sound.play('grito', { volume: 0.5, rate: 0.7 });
      }
      if (ev.type === 'powerUpTaken') this.floatText(this.guard.sprite.x, this.guard.sprite.y - 60, ev.kind === 'mate' ? '+15 s' : '+1 TRAMPA', COLORS.accent);
      if (ev.type === 'levelUp') this.onLevelUp();
      if (ev.type === 'lifeLost') {
        this.cameras.main.shake(300, 0.01);
        this.banner('¡SE ACABÓ EL TIEMPO!', COLORS.danger);
      }
      if (ev.type === 'gameOver') this.onGameOver();
    }
    if (events.length && !events.some((e) => e.type === 'levelUp')) this.syncWorld();
    this.updateHud();
  }

  private onCatch(id: number, points: number, combo: number) {
    const a = this.actors.get(id);
    if (!a) return;
    this.actors.delete(id);
    a.shadow.destroy();
    this.sound.play('grito', { volume: 0.6, rate: 1 + (combo - 1) * 0.15 });
    this.burst(a.sprite.x, a.sprite.y);
    this.floatText(a.sprite.x, a.sprite.y - 30, combo > 1 ? `+${points} x${combo}` : `+${points}`, combo > 1 ? COLORS.danger : COLORS.accent);
    this.tweens.add({ targets: a.sprite, scale: 0, angle: 360, duration: 300, ease: 'Back.easeIn', onComplete: () => a.sprite.destroy() });
  }

  private onLevelUp() {
    this.actors.forEach((a) => { a.sprite.destroy(); a.shadow.destroy(); }); // old ids belong to the previous level
    this.actors.clear();
    this.time.delayedCall(450, () => this.startZone()); // let the last catch animation play
  }

  private onGameOver() {
    this.sound.stopByKey('musica');
    this.sound.play('wilhelm');
    this.banner('GAME OVER', COLORS.danger);
    this.time.delayedCall(1800, () => this.scene.start('gameover', { score: this.s.score, level: this.s.level }));
  }

  // ---------- rendering ----------

  private makeActor(base: Actor['base'], id = 0, pace = 1): Actor {
    const sprite = this.add.container(0, 0);
    const parts = new Map<string, Phaser.GameObjects.Image>();
    let scale = 1, w: number;
    if (base === 'rata') {
      const img = fit(this.add.image(0, 0, base).setOrigin(0.5, 1), RATA_SIZE[0], RATA_SIZE[1]);
      parts.set(base, img);
      sprite.add(img);
      w = RATA_SIZE[0];
    } else {
      const rig = RIGS[base];
      for (const part of rig.parts) {
        const img = this.add.image(0, 0, part.tex ?? part.key).setOrigin(part.ox, part.oy);
        img.setPosition((part.x + img.width * 4 * part.ox - rig.feet.x) / 4, (part.y + img.height * 4 * part.oy - rig.feet.y) / 4);
        img.setData('y0', img.y);
        parts.set(part.key, img);
        sprite.add(img);
      }
      scale = rig.scale;
      w = base === 'jabali' ? CELL * 1.1 : CELL * 0.8;
    }
    const shadow = this.add.ellipse(0, 0, w * 0.7, CELL * 0.22, 0x000000, 0.3);
    const size = base === 'guardia' ? 1 : 1.1 - (pace - 0.85) * 0.66; // the slow ones are the big ones
    const pose = base === 'guardia' ? this.add.image(0, 0, 'guardia-dive').setOrigin(0.5, 0.8).setVisible(false) : undefined;
    return {
      pose, base, sprite, parts, shadow, sx: scale * size, sy: scale * size, phase: Math.random() * 6, pop: 0, right: true,
      seed: Math.random() * 10, head: 0, tilt: 0, speed: 0, tint: base === 'guardia' ? 0xffffff : COATS[id % COATS.length],
    };
  }

  /** Creates sprites for new enemies and shows traps and the power-up (positions are drawn every frame). */
  private syncWorld() {
    for (const e of this.s.enemies) {
      if (e.caught || this.actors.has(e.id)) continue;
      const a = this.makeActor(e.kind, e.id, e.pace);
      this.tweens.add({ targets: a, pop: 1, duration: 300, ease: 'Back.easeOut', delay: e.id * 40 });
      this.actors.set(e.id, a);
    }
    this.trapSprites.forEach((sp, i) => {
      const t = this.s.traps[i];
      sp.setVisible(!!t?.placed);
      if (t?.placed) sp.setPosition(px(t.x), px(t.y)).setDepth(px(t.y) - 20);
    });
    const p = this.s.powerUp;
    if (p && this.powerUpSprite?.name !== p.kind) {
      this.powerUpSprite?.destroy();
      this.powerUpSprite = this.add.text(px(p.x), px(p.y), POWER_UP_ICON[p.kind], { fontSize: '48px' }).setOrigin(0.5).setDepth(px(p.y)).setName(p.kind);
      this.tweens.add({ targets: this.powerUpSprite, y: '-=8', yoyo: true, repeat: -1, duration: 400 });
    }
    if (!p && this.powerUpSprite) {
      this.powerUpSprite.destroy();
      this.powerUpSprite = undefined;
    }
  }

  private draw(dt: number) {
    const g = this.s.guard;
    this.animate(this.guard, g, dt, GUARD_SPEED, g.dive > 0 ? 'dive' : g.land > 0 ? 'land' : g.stun > 0 ? 'stun' : g.crouch > 0 ? 'crouch' : 'walk');
    this.drawAim();
    for (const e of this.s.enemies) {
      const a = this.actors.get(e.id);
      if (a && !e.caught) this.animate(a, e, dt, e.kind === 'rata' ? 3 : 2.5, e.mode, Math.hypot(e.x - g.x, e.y - g.y));
    }
    const p = this.s.powerUp;
    if (p && p.ttl < 3) this.powerUpSprite?.setAlpha(Math.floor(p.ttl * 4) % 2 ? 0.3 : 1); // blink before expiring
  }

  /** Cartoon motion from velocity: lean and squash while moving; puppets swing legs and arms, the rat hops. */
  private animate(a: Actor, b: Body, dt: number, topSpeed: number, mode: string, guardDistance = Infinity) {
    const speed = Math.hypot(b.vx, b.vy);
    const now = this.time.now / 1000 + a.seed;
    const k = Math.min(1, speed / topSpeed);
    a.phase += dt * (4 + speed * 3.2);
    const rig = a.base === 'rata' ? undefined : RIGS[a.base];
    const hop = Math.abs(Math.sin(a.phase)) * k * (rig ? 0.3 : 1); // puppets walk with their legs, the rat hops
    if (a === this.guard) a.right = this.s.guard.side > 0; // the drawing looks where the net goes
    else if (Math.abs(b.vx) > 0.15) a.right = b.vx > 0;
    let x = px(b.x), angle = (rig ? 0 : Math.sin(a.phase) * 8 * k) + b.vx * 1.5;
    const y = px(b.y) + CELL * 0.35;
    let stretchX = 1 + (1 - hop) * 0.06 * k, stretchY = 1 - (1 - hop) * 0.06 * k;
    let tint: number | undefined, head = Math.sin(a.phase * 2) * 0.06 * k, legSwing = 0.45 * k, legSpeed = 1;
    if (mode === 'windup') { // trembles, turns red and lowers the head before charging
      x += Math.sin(this.time.now / 18) * 4;
      tint = 0xff9090;
      [stretchX, stretchY, angle, head, legSwing, legSpeed] = [1.08, 0.92, 0, 0.3, 0.5, 3];
    } else if (mode === 'charge') {
      [stretchX, stretchY, head, legSwing, legSpeed] = [1.15, 0.9, 0.25, 0.8, 1.6];
      angle = b.vx * 0.8;
      if (Math.random() < 0.5) this.dust(x, y);
    } else if (mode === 'tired') {
      angle = Math.sin(this.time.now / 120) * 6;
      tint = 0xc0c0ff;
      head = 0.35 + Math.sin(this.time.now / 200) * 0.05; // droops
    } else if (mode === 'stun') { // knocked over: wobbles and flails
      angle = Math.sin(this.time.now / 40) * 20;
      tint = 0xffb0b0;
      [head, legSwing, legSpeed] = [Math.sin(this.time.now / 70) * 0.3, 1.1, 0];
    } else if (mode === 'dive' || mode === 'land') { // drawn with the whole-body pose (below), not the puppet
      if (mode === 'dive' && Math.random() < 0.6) this.dust(x, y);
    } else if (mode === 'crouch') { // squats to put the trap down, then springs back up
      const c = Math.sin((1 - this.s.guard.crouch / CROUCH_TIME) * Math.PI);
      [stretchX, stretchY, head, legSwing, legSpeed] = [1 + 0.1 * c, 1 - 0.25 * c, 0.35 * c, 0, 0];
    } else if (mode === 'graze') { // nose down, rooting; every few seconds a head shake
      legSwing = 0;
      head = now % 3 < 0.35 ? Math.sin(now * 40) * 0.25 : 0.45 + Math.sin(now * 11) * 0.08;
    } else if (mode === 'dash' && Math.random() < 0.3) this.dust(x, y);
    else if (mode === 'walk' && a.base === 'jabali' && guardDistance < 4.5) head = -0.15; // head up: it has seen you
    if (mode === 'walk' && speed < 0.3) stretchY *= 1 + Math.sin(now * 2.5) * 0.02; // breathing when still
    if (a.speed - speed > dt * 6 && speed > 1) this.dust(x, y); // skids when it brakes hard
    a.speed = speed;
    // Blend toward the new pose: no snapping between walk, root, alert, charge.
    const blend = 1 - Math.exp(-dt * (mode === 'walk' || mode === 'flee' || mode === 'charge' ? 12 : 40)); // shakes stay sharp
    a.head += (head - a.head) * blend;
    a.tilt += (angle - a.tilt) * blend;
    [head, angle] = [a.head, a.tilt];
    if (rig) {
      const t = mode === 'windup' || mode === 'stun' ? this.time.now / 60 : a.phase * legSpeed;
      for (const part of rig.parts) {
        const img = a.parts.get(part.key)!;
        if (part.role === 'swing') img.setRotation(Math.sin(t + part.phase!) * legSwing * part.amp!);
        if (part.role === 'head') img.setRotation(head);
        if (part.role === 'body') img.setY(img.getData('y0') - Math.abs(Math.cos(a.phase)) * 6 * k); // bounces on the legs
      }
    }
    a.parts.forEach((img) => img.setTint(tint ?? a.tint));
    a.sprite.setPosition(x, y - hop * CELL * 0.18).setAngle(angle).setDepth(y)
      .setScale(a.sx * stretchX * a.pop * (a.right ? 1 : -1), a.sy * stretchY * a.pop);
    a.shadow.setPosition(x, y).setDepth(y - 1).setScale((1 - hop * 0.25) * a.pop);
    if (a.pose) this.drawPose(a, x, y, mode);
  }

  /** Dive: flying, tilted the way he jumped. Land: face down on the grass. Otherwise the puppet is shown. */
  private drawPose(a: Actor, x: number, y: number, mode: string) {
    const posed = mode === 'dive' || mode === 'land';
    a.sprite.setVisible(!posed);
    a.pose!.setVisible(posed);
    if (!posed) return;
    const g = this.s.guard, side = a.right ? 1 : -1;
    const tilt = mode === 'dive' ? (Math.atan2(g.face.y, Math.abs(g.face.x)) * 180) / Math.PI * 0.8 * side : 0;
    a.pose!.setTexture(mode === 'dive' ? 'guardia-dive' : 'guardia-land').setFlipX(!a.right).setAngle(tilt)
      .setPosition(x, y - (mode === 'dive' ? CELL * 0.35 : 0)).setDepth(y).setTint(a.tint);
    a.pose!.setScale((CELL * 1.9) / a.pose!.width);
    a.shadow.setScale(1.6, 1);
  }

  /** A dotted line on the floor to where a dive would land; orange when an animal is in the way. */
  private drawAim() {
    const g = this.s.guard;
    this.aim.clear();
    if (g.dive > 0 || g.land > 0 || g.stun > 0) return;
    const to = { x: g.x + g.face.x * DIVE_REACH, y: g.y + g.face.y * DIVE_REACH };
    const target = this.s.enemies.some((e) => {
      if (e.caught) return false;
      const t = Math.max(0, Math.min(1, ((e.x - g.x) * g.face.x + (e.y - g.y) * g.face.y) / DIVE_REACH));
      return Math.hypot(e.x - (g.x + g.face.x * DIVE_REACH * t), e.y - (g.y + g.face.y * DIVE_REACH * t)) < TACKLE_DISTANCE;
    });
    const color = target ? 0xe8a33d : 0xf4ecd8, alpha = target ? 0.95 : 0.4, feet = CELL * 0.35;
    this.aim.setDepth(px(g.y) + feet - 2).fillStyle(color, alpha);
    for (let i = 1; i <= 6; i++) {
      const t = i / 6;
      this.aim.fillCircle(px(g.x + (to.x - g.x) * t), px(g.y + (to.y - g.y) * t) + feet, i === 6 ? 7 : 4);
    }
  }

  private obstacleDebug?: Phaser.GameObjects.Graphics;
  private toggleObstacles() {
    if (this.obstacleDebug) {
      this.obstacleDebug.destroy();
      this.obstacleDebug = undefined;
      return;
    }
    const gfx = (this.obstacleDebug = this.add.graphics().setDepth(1500));
    gfx.lineStyle(3, 0xff00ff).fillStyle(0xff00ff, 0.25);
    for (const o of this.s.obstacles) {
      if (o.kind === 'circle') gfx.fillCircle(px(o.x), px(o.y), px(o.r)).strokeCircle(px(o.x), px(o.y), px(o.r));
      else if (o.kind === 'arena') gfx.strokeEllipse(px(o.x), px(o.y), px(o.a * 2), px(o.b * 2));
      else gfx.fillRect(px(o.x), px(o.y), px(o.w), px(o.h)).strokeRect(px(o.x), px(o.y), px(o.w), px(o.h));
    }
    for (let c = 0; c <= 15; c++) gfx.lineStyle(1, 0xffffff, 0.2).lineBetween(px(c), 0, px(c), px(12));
    for (let r = 0; r <= 12; r++) gfx.lineBetween(0, px(r), px(15), px(r));
  }

  private dust(x: number, y: number) {
    const d = this.add.circle(x + (Math.random() - 0.5) * 20, y, 6 + Math.random() * 6, 0xd8c8a8, 0.7).setDepth(y - 2);
    this.tweens.add({ targets: d, scale: 2, alpha: 0, y: y - 10, duration: 350, onComplete: () => d.destroy() });
  }

  private updateHud() {
    this.hearts.forEach((h, i) => h.setTexture(i < this.s.lives ? 'corazonLleno' : 'corazonVacio'));
    const left = trapsLeft(this.s);
    this.stock.forEach((t, i) => t.setVisible(i < this.s.traps.length).setAlpha(i < left ? 1 : 0.25));
    const clock = Math.ceil(this.s.clock);
    this.hud.clock.setText(`⏱${clock}`).setColor(clock <= 15 ? COLORS.danger : COLORS.fg);
    this.hud.score.setText(`${this.s.score} PTS`);
    const comboLive = this.s.combo > 1 && this.s.time - this.s.lastCatchAt <= COMBO_WINDOW;
    this.hud.combo.setText(comboLive ? `COMBO x${this.s.combo}` : '');
    this.hud.level.setText(`NIVEL ${this.s.level}`);
  }

  private floatText(x: number, y: number, msg: string, color: string) {
    const t = this.add.text(x, y, msg, textStyle(20, color)).setOrigin(0.5).setDepth(1500);
    this.tweens.add({ targets: t, y: y - 60, alpha: 0, duration: 900, onComplete: () => t.destroy() });
  }

  private burst(x: number, y: number) {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const dot = this.add.rectangle(x, y, 8, 8, i % 2 ? 0xe8a33d : 0xf4ecd8).setDepth(1500);
      this.tweens.add({ targets: dot, x: x + Math.cos(a) * 60, y: y + Math.sin(a) * 60, alpha: 0, duration: 400, onComplete: () => dot.destroy() });
    }
  }

  private banner(msg: string, color = COLORS.fg) {
    const t = this.add.text(this.scale.width / 2, this.scale.height / 2, msg, textStyle(44, color)).setOrigin(0.5).setDepth(1600);
    this.tweens.add({ targets: t, scale: { from: 0.5, to: 1 }, alpha: { from: 1, to: 0 }, duration: 1400, ease: 'Cubic.easeIn', onComplete: () => t.destroy() });
  }
}
