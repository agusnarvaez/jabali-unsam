import * as Phaser from 'phaser';
import { CELL, COMBO_WINDOW, CROUCH_TIME, DIVE_REACH, DIVE_TIME, GUARD_SPEED, LAND_TIME, LIVES, MAX_TRAPS, STEP, TACKLE_DISTANCE } from '../config';
import { edgeSpot, type Side, type Vec } from '../logic/board';
import { stride } from '../logic/gait';
import { dropTrap, newGame, step, tackle, trapsLeft, type Body, type GameEvent, type GameState } from '../logic/rules';
import type { Rng } from '../logic/rng';
import { CAMPUS, zoneFor } from '../story';
import { held, onControl, type Control } from '../ui/controls';
import { COLORS, fit, isMuted, soundButton, textButton, textStyle, toggleMute } from './ui';

const px = (v: number) => v * CELL;
const POWER_UP_ICON = { mate: '🧉', credencial: '🪪' } as const;
const points = (pts: number[][]) => pts.map(([x, y]) => new Phaser.Math.Vector2(x, y));
const ARROW = points([[30, 0], [-6, -30], [-6, -12], [-34, -12], [-34, 12], [-6, 12], [-6, 30]]);

/**
 * Cut-out puppets, one per view (side, front, back; side is the fallback). Each piece: texture (art/<sheet>.png cut by
 * scripts/import-art.mjs, loaded at 1/4 scale), its pivot (fraction of its size), where that pivot sits (sheet pixels
 * from the parent's pivot, or from the feet for the top-level pieces) and what drives it (see `posePuppet`).
 * `kids` hang from their parent's joint and turn with it (calf from the knee, head from the neck).
 * Top-level pieces are listed back to front; kids are drawn over their parent unless `back`.
 */
type View = 'side' | 'front' | 'back';
type Drive = 'body' | 'head' | 'tail' | 'hip' | 'knee' | 'shoulder' | 'elbow';
type V2 = [number, number];
interface RigPart {
  tex: string; o: V2; at: V2; drive: Drive;
  phase?: number; // which half of the stride (0 or 0.5); kids follow their parent
  far?: boolean; // the limb on the other side: same drawing, darker
  flip?: boolean; // mirrored
  back?: boolean; // drawn behind its parent (the tail behind the body)
  size?: V2; // stretch: the front-view limbs came drawn smaller than the rest
  kids?: RigPart[];
}
interface Rig { parts: RigPart[]; scale: number }
const piece = (tex: string, o: V2, at: V2, drive: Drive, more: Partial<RigPart> = {}): RigPart => ({ tex, o, at, drive, ...more });
/** Side view: the limb on the far side, same drawing a bit behind, half a stride later. */
const far = (p: RigPart, dx: number): RigPart => ({ ...p, at: [p.at[0] + dx, p.at[1]], phase: (p.phase ?? 0) + 0.5, far: true });
/** Front and back views: the limb on the other side, mirrored, half a stride later. */
const mirror = (p: RigPart, phase = (p.phase ?? 0) + 0.5): RigPart => {
  const flip = (q: RigPart): RigPart => ({ ...q, flip: !q.flip, o: [1 - q.o[0], q.o[1]], at: [-q.at[0], q.at[1]], kids: q.kids?.map(flip) });
  return { ...flip(p), phase };
};
// Guard: thigh + calf and upper arm + forearm; the joints are the round knobs at the ends of each piece.
const gLimb = (upper: string, lower: string, drive: 'hip' | 'shoulder', at: V2, joint: V2, o: V2, lo: V2, size?: V2) =>
  piece(upper, o, at, drive, { size, phase: drive === 'hip' ? 0 : 0.5, kids: [piece(lower, lo, joint, drive === 'hip' ? 'knee' : 'elbow')] });
const G_SIDE = {
  leg: gLimb('guardia-lado-1', 'guardia-lado-5', 'hip', [0, -826], [-19, 355], [0.517, 0.136], [0.407, 0.112]),
  arm: gLimb('guardia-lado-2', 'guardia-lado-4', 'shoulder', [-72, -1251], [-19, 233], [0.558, 0.167], [0.49, 0.138]),
};
const G_FRONT = {
  leg: gLimb('guardia-frente-4', 'guardia-frente-5', 'hip', [-90, -790], [-5, 212], [0.531, 0.147], [0.474, 0.189], [1.45, 1.85]),
  arm: gLimb('guardia-frente-0', 'guardia-frente-2', 'shoulder', [-205, -1186], [-23, 173], [0.55, 0.15], [0.455, 0.135], [1.3, 1.3]),
};
const G_BACK = {
  leg: gLimb('guardia-espaldas-1', 'guardia-espaldas-5', 'hip', [-83, -836], [-5, 358], [0.5, 0.11], [0.5, 0.099]),
  arm: gLimb('guardia-espaldas-2', 'guardia-espaldas-4', 'shoulder', [-192, -1283], [-9, 235], [0.529, 0.15], [0.48, 0.118]),
};
const J_SIDE = { rear: piece('jabali-lado-4', [0.593, 0.105], [-119, -327], 'hip'), front: piece('jabali-lado-6', [0.503, 0.111], [155, -327], 'hip', { phase: 0.5 }) };
const J_FRONT = piece('jabali-frente-2', [0.5, 0.12], [-165, -324], 'hip', { size: [0.6, 0.5], kids: [piece('jabali-frente-3', [0.5, 0.1], [0, 273], 'knee')] });
const R_SIDE = { rear: piece('rata-lado-3', [0.62, 0.25], [-109, -240], 'hip'), front: piece('rata-lado-4', [0.55, 0.2], [152, -217], 'hip', { phase: 0.5 }) };
const R_FRONT = piece('rata-frente-3', [0.5, 0.15], [-115, -218], 'hip', { size: [0.7, 0.7] });
const R_BACK = piece('rata-espaldas-3', [0.5, 0.2], [-116, -203], 'hip', { size: [0.7, 0.7] });
const RIGS: Record<'guardia' | 'jabali' | 'rata', Partial<Record<View, Rig>> & { side: Rig }> = {
  guardia: { // each arm swings with the opposite leg
    side: {
      scale: (CELL * 1.5) / (1789 / 4),
      parts: [far(G_SIDE.arm, -31), far(G_SIDE.leg, -20),
        piece('guardia-lado-3', [0.483, 0.885], [0, -826], 'body', { kids: [piece('guardia-lado-0', [0.459, 0.871], [-25, -525], 'head')] }),
        G_SIDE.leg, G_SIDE.arm],
    },
    front: {
      scale: (CELL * 1.5) / (1693 / 4),
      parts: [G_FRONT.leg, mirror(G_FRONT.leg),
        piece('guardia-frente-3', [0.52, 0.9], [0, -790], 'body', { kids: [piece('guardia-frente-1', [0.513, 0.875], [-9, -490], 'head')] }),
        G_FRONT.arm, mirror(G_FRONT.arm)],
    },
    back: {
      scale: (CELL * 1.5) / (1828 / 4),
      parts: [G_BACK.leg, mirror(G_BACK.leg),
        piece('guardia-espaldas-3', [0.512, 0.9], [0, -836], 'body', { kids: [piece('guardia-espaldas-0', [0.498, 0.898], [2, -550], 'head')] }),
        G_BACK.arm, mirror(G_BACK.arm)],
    },
  },
  jabali: { // trot: diagonal leg pairs move together
    side: {
      scale: (CELL * 1.25) / (1040 / 4),
      parts: [far(J_SIDE.rear, 25), far(J_SIDE.front, 25),
        piece('jabali-lado-0', [0.5, 0.5], [0, -481], 'body', {
          kids: [piece('jabali-lado-1', [0.753, 0.145], [-275, -44], 'tail', { back: true }), piece('jabali-lado-2', [0.18, 0.6], [257, -44], 'head')],
        }),
        J_SIDE.rear, J_SIDE.front],
    },
    front: {
      scale: (CELL * 1.25) / (1040 / 4),
      parts: [J_FRONT, mirror(J_FRONT), piece('jabali-frente-0', [0.5, 0.5], [0, -538], 'body', { kids: [piece('jabali-frente-1', [0.5, 0.9], [0, 184], 'head')] })],
    },
  },
  rata: {
    side: {
      scale: (CELL * 0.95) / (1117 / 4),
      parts: [far(R_SIDE.rear, 20), far(R_SIDE.front, 20),
        piece('rata-lado-0', [0.5, 0.5], [0, -376], 'body', {
          kids: [piece('rata-lado-2', [0.8, 0.1], [-244, 45], 'tail', { back: true }), piece('rata-lado-1', [0.25, 0.7], [228, -45], 'head')],
        }),
        R_SIDE.rear, R_SIDE.front],
    },
    front: {
      scale: (CELL * 0.95) / (1117 / 4),
      parts: [R_FRONT, mirror(R_FRONT), piece('rata-frente-0', [0.5, 0.5], [0, -393], 'body', { kids: [piece('rata-frente-1', [0.5, 0.85], [0, 137], 'head')] })],
    },
    back: { // from behind the rump is nearest: the head peeks out behind it, the tail hangs in front
      scale: (CELL * 0.95) / (1117 / 4),
      parts: [R_BACK, mirror(R_BACK), piece('rata-espaldas-0', [0.5, 0.5], [0, -402], 'body', {
        kids: [piece('rata-espaldas-1', [0.5, 0.85], [0, -199], 'head', { back: true }), piece('rata-espaldas-2', [0.8, 0.15], [0, 199], 'tail')],
      })],
    },
  },
};

interface Joint { part: RigPart; c: Phaser.GameObjects.Container; img: Phaser.GameObjects.Image; y0: number; phase: number; far: boolean; sx: number; sy: number }
interface Puppet { root: Phaser.GameObjects.Container; joints: Joint[]; knees: boolean }

/** A drawn character: a container with a puppet per view + floor shadow + animation state. */
interface Actor {
  base: 'guardia' | 'jabali' | 'rata';
  sprite: Phaser.GameObjects.Container;
  views: Partial<Record<View, Puppet>>;
  view: View;
  shadow: Phaser.GameObjects.Ellipse;
  sx: number; sy: number; // fitted scale
  phase: number; // walk cycle
  pop: number; // 0..1 spawn grow, tweened
  right: boolean;
  seed: number; // de-syncs idle loops between animals
  head: number; tilt: number; // smoothed, so poses blend instead of snapping
  speed: number; // last frame's, to spot sudden stops
  tint: number; // each animal's own shade
  boing: number; // 1 → 0: a springy wobble after getting up or turning around
  pose?: Phaser.GameObjects.Image; // guard only: whole-body drawing for the dive and lying on the grass
}
// Subtle coat shades so a pack of jabalíes doesn't look copy-pasted.
const COATS = [0xffffff, 0xf2e2d2, 0xe6d6c6, 0xfff2e6, 0xd8ccc0];
/** Darker version of a tint, for the limbs on the far side. */
const shade = (c: number, f = 0.72) => ((((c >> 16) & 255) * f) << 16) | ((((c >> 8) & 255) * f) << 8) | ((c & 255) * f);
const COIL_TIME = 0.07; // the guard crouches this long before he flies (part of DIVE_TIME, the dive itself is not delayed)

export class GameScene extends Phaser.Scene {
  private s!: GameState;
  private rng: Rng = Math.random;
  private bg!: Phaser.GameObjects.Image;
  private guard!: Actor;
  private actors = new Map<number, Actor>();
  private trapSprites: Phaser.GameObjects.Image[] = [];
  private aim!: Phaser.GameObjects.Graphics; // where a dive would land; lights up when an animal is in the way
  private vehicleSprite?: Phaser.GameObjects.Image;
  private laneWarn!: Phaser.GameObjects.Graphics; // the lane blinks before the train or the Tornabús comes
  private exitArrow!: Phaser.GameObjects.Graphics; // shows the way out once the zone is clear
  private minimap!: Phaser.GameObjects.Container;
  private minimapDots!: Phaser.GameObjects.Graphics;
  private minimapLabel!: Phaser.GameObjects.Text;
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
    this.laneWarn = this.add.graphics().setDepth(5);
    this.vehicleSprite = undefined;
    this.exitArrow = this.add.graphics().setDepth(1500).setVisible(false)
      .fillStyle(0xe8a33d).lineStyle(5, 0x000000)
      .fillPoints(ARROW, true).strokePoints(ARROW, true);
    this.buildMinimap();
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
    if (c === 'trap') this.handle(dropTrap(this.s));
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
    this.refreshMinimap();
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
      if (ev.type === 'zoneCleared') this.onCleared(ev.side);
      if (ev.type === 'vehicleWarn') {
        const fromLeft = ev.vehicle.dir > 0;
        this.floatText(fromLeft ? 110 : this.scale.width - 110, px(ev.vehicle.y) - 20, ev.vehicle.kind === 'train' ? '¡TREN!' : '¡TORNABÚS!', COLORS.danger);
      }
      if (ev.type === 'runOver') {
        this.cameras.main.shake(250, 0.015);
        this.sound.play('grito', { volume: 0.5, rate: 0.6 });
        this.floatText(this.guard.sprite.x, this.guard.sprite.y - 70, '¡PIIIII!', COLORS.danger);
      }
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

  /** Everyone caught: the exit opens; an arrow on that edge shows the way to the next zone. */
  private onCleared(side: Side) {
    this.banner('¡ZONA LIMPIA!', COLORS.accent);
    const spot = edgeSpot(side, this.s.obstacles);
    if (spot) {
      const inward = { left: [1, 0], right: [-1, 0], up: [0, 1], down: [0, -1] }[side];
      const angle = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }[side];
      const x = px(spot.x) + inward[0] * 45, y = px(spot.y) + inward[1] * 45;
      this.exitArrow.setPosition(x, y).setRotation(angle).setVisible(true).setAlpha(1);
      this.tweens.add({ targets: this.exitArrow, x: x - inward[0] * 15, y: y - inward[1] * 15, yoyo: true, repeat: -1, duration: 350 });
    }
    this.refreshMinimap();
  }

  /** Walked out through the exit: quick fade, then the next zone (its intro card pauses the game). */
  private onLevelUp() {
    this.tweens.killTweensOf(this.exitArrow);
    this.exitArrow.setVisible(false);
    this.actors.forEach((a) => { a.sprite.destroy(); a.shadow.destroy(); }); // old ids belong to the previous level
    this.actors.clear();
    this.vehicleSprite?.destroy();
    this.vehicleSprite = undefined;
    this.cameras.main.fadeOut(140, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.startZone();
      this.cameras.main.fadeIn(220, 0, 0, 0);
    });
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
    const views: Actor['views'] = {};
    for (const [view, rig] of Object.entries(RIGS[base]) as [View, Rig][]) {
      const root = this.add.container(0, 0).setScale(rig.scale).setVisible(view === 'side');
      const joints: Joint[] = [];
      // Each piece sits in a container at its pivot, so its kids ride on its joint.
      const add = (part: RigPart, parent: Phaser.GameObjects.Container, phase: number, isFar: boolean) => {
        const img = this.add.image(0, 0, part.tex).setOrigin(...part.o).setFlipX(!!part.flip);
        const [sx, sy] = part.size ?? [1, 1];
        const c = this.add.container(part.at[0] / 4, part.at[1] / 4, [img]).setScale(sx, sy);
        if (part.back) parent.addAt(c, 0);
        else parent.add(c);
        const j = { part, c, img, y0: c.y, phase: part.phase ?? phase, far: part.far ?? isFar, sx, sy };
        joints.push(j);
        for (const kid of part.kids ?? []) add(kid, c, j.phase, j.far);
      };
      for (const part of rig.parts) add(part, root, 0, false);
      sprite.add(root);
      views[view] = { root, joints, knees: joints.some((j) => j.part.drive === 'knee') };
    }
    const w = base === 'jabali' ? CELL * 1.1 : base === 'rata' ? CELL * 0.95 : CELL * 0.8;
    const shadow = this.add.ellipse(0, 0, w * 0.7, CELL * 0.22, 0x000000, 0.3);
    const size = base === 'guardia' ? 1 : 1.1 - (pace - 0.85) * 0.66; // the slow ones are the big ones
    const pose = base === 'guardia' ? this.add.image(0, 0, 'guardia-dive').setOrigin(0.5, 0.8).setVisible(false) : undefined;
    return {
      pose, base, sprite, views, view: 'side', shadow, sx: size, sy: size, phase: Math.random() * 6, pop: 0, right: true, boing: 0,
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
    this.drawVehicle();
    // The minimap fades out of the way when the guard walks under it.
    const m = this.minimap, gx = this.guard.sprite.x, gy = this.guard.sprite.y;
    m.setAlpha(gx > m.x - 40 && gy > m.y - 60 ? 0.25 : 0.92);
  }

  /** The train or the Tornabús: its lane blinks during the warning, then it drives across kicking up dust. */
  private drawVehicle() {
    const v = this.s.vehicle;
    this.laneWarn.clear();
    if (!v) {
      this.vehicleSprite?.destroy();
      this.vehicleSprite = undefined;
      return;
    }
    const tex = v.kind === 'bus' ? 'tornabus' : v.variant ? 'tecnotren' : 'tren-mitre';
    if (this.vehicleSprite?.texture.key !== tex) {
      this.vehicleSprite?.destroy();
      this.vehicleSprite = this.add.image(0, 0, tex).setOrigin(0.5, 0.95);
    }
    const img = this.vehicleSprite!;
    const ground = px(v.y + 0.6); // its wheels run along the far edge of the lane
    const bob = v.kind === 'bus' ? Math.sin(this.time.now / 70) * 1.5 : Math.sin(this.time.now / 40) * 0.8;
    img.setScale(px(v.length) / img.width).setFlipX(v.dir < 0).setPosition(px(v.x), ground + bob).setDepth(ground).setVisible(v.warn <= 0);
    if (v.warn > 0) {
      const on = Math.floor(this.time.now / 150) % 2 === 0;
      this.laneWarn.fillStyle(0xf25c54, on ? 0.35 : 0.1).fillRect(0, px(v.y - 0.6), this.scale.width, px(1.2));
    } else if (Math.random() < 0.35) this.dust(px(v.x - (v.dir * v.length) / 2), ground);
  }

  // ---------- minimap ----------

  private static readonly MAP = { w: 300, h: 96, pad: 10 };

  /** A small drawing of Campus Miguelete (a long strip along the Mitre tracks) with every zone of the walk. */
  private buildMinimap() {
    const { w, h, pad } = GameScene.MAP;
    const iw = w - pad * 2, ih = h - pad * 2 - 12;
    const at = (x: number, y: number) => ({ x: pad + x * iw, y: pad + 12 + y * ih });
    const shape = points([[0.02, 0.55], [0.08, 0.22], [0.6, 0.16], [0.86, 0.06], [0.99, 0.1], [0.97, 0.98], [0.04, 0.98]].map(([x, y]) => [at(x, y).x, at(x, y).y]));
    const g = this.add.graphics()
      .fillStyle(COLORS.panel, 0.85).fillRoundedRect(0, 0, w, h, 10).lineStyle(2, 0xe8a33d, 0.8).strokeRoundedRect(0, 0, w, h, 10)
      .fillStyle(0x6d8f3a, 0.9).fillPoints(shape, true).lineStyle(1, 0x2b3a14).strokePoints(shape, true)
      .lineStyle(3, 0x5a5048).lineBetween(at(0.04, 0.12).x, at(0.04, 0.12).y, at(0.6, 0.06).x, at(0.6, 0.06).y)
      .lineBetween(at(0.6, 0.06).x, at(0.6, 0.06).y, at(0.99, -0.02).x, at(0.99, -0.02).y); // Mitre tracks
    this.minimapDots = this.add.graphics();
    this.minimapLabel = this.add.text(pad, 6, '', textStyle(9, COLORS.accent));
    this.minimap = this.add.container(this.scale.width - w - 12, this.scale.height - h - 12, [g, this.minimapDots, this.minimapLabel]).setDepth(1400);
  }

  private refreshMinimap() {
    const { w, h, pad } = GameScene.MAP;
    const iw = w - pad * 2, ih = h - pad * 2 - 12;
    const at = (m: { x: number; y: number }) => ({ x: pad + m.x * iw, y: pad + 12 + m.y * ih });
    const here = (this.s.level - 1) % CAMPUS.length, lap = Math.floor((this.s.level - 1) / CAMPUS.length);
    const d = this.minimapDots.clear();
    // the way walked so far, then every stop: done (orange), here (white), still ahead (grey)
    d.lineStyle(2, 0xe8a33d, 0.9);
    for (let i = 1; i <= (lap ? CAMPUS.length - 1 : here); i++) d.lineBetween(at(CAMPUS[i - 1].map).x, at(CAMPUS[i - 1].map).y, at(CAMPUS[i].map).x, at(CAMPUS[i].map).y);
    CAMPUS.forEach((z, i) => {
      const p = at(z.map);
      if (i === here) d.fillStyle(0xffffff).fillCircle(p.x, p.y, 6).lineStyle(2, 0x000000).strokeCircle(p.x, p.y, 6);
      else d.fillStyle(lap || i < here ? 0xe8a33d : 0x9a9a9a).fillCircle(p.x, p.y, lap || i < here ? 4 : 3);
    });
    if (this.s.cleared) { // dashed hint toward the next stop
      const a = at(CAMPUS[here].map), b = at(CAMPUS[(here + 1) % CAMPUS.length].map);
      d.lineStyle(2, 0xffffff, 0.9);
      for (let t = 0; t < 1; t += 0.2) d.lineBetween(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.x + (b.x - a.x) * (t + 0.1), a.y + (b.y - a.y) * (t + 0.1));
    }
    this.minimapLabel.setText(zoneFor(this.s.level).name.toUpperCase());
  }

  /** Cartoon motion from velocity: lean and squash while moving, legs and arms walking with key poses. */
  private animate(a: Actor, b: Body, dt: number, topSpeed: number, mode: string, guardDistance = Infinity) {
    const speed = Math.hypot(b.vx, b.vy);
    const now = this.time.now / 1000 + a.seed;
    const k = Math.min(1, speed / topSpeed);
    const puppet = this.turn(a, b, mode);
    const bob = stride(a.phase / (Math.PI * 2)).bob * k; // hips: low after each footfall, high on the push
    if (a === this.guard) a.right = this.s.guard.side > 0; // the drawing looks where the net goes
    else if (Math.abs(b.vx) > 0.15) a.right = b.vx > 0;
    let x = px(b.x), angle = b.vx * 1.5;
    const y = px(b.y) + CELL * 0.35;
    let stretchX = 1 - bob * 0.025, stretchY = 1 + bob * 0.04;
    let tint: number | undefined, head = -bob * 0.05, swing = k, rate = 1, crouch = 0;
    if (mode === 'windup') { // trembles, turns red, lowers the head and paws the ground before charging
      x += Math.sin(this.time.now / 18) * 4;
      tint = 0xff9090;
      [stretchX, stretchY, angle, head, swing, rate] = [1.08, 0.92, 0, 0.3, 0.9, 4];
    } else if (mode === 'charge') {
      [stretchX, stretchY, head, swing, rate] = [1.15, 0.9, 0.25, 1.5, 1.6];
      angle = b.vx * 0.8;
      if (Math.random() < 0.5) this.dust(x, y);
    } else if (mode === 'tired') {
      angle = Math.sin(this.time.now / 120) * 6;
      tint = 0xc0c0ff;
      head = 0.35 + Math.sin(this.time.now / 200) * 0.05; // droops
    } else if (mode === 'stun') { // knocked over: wobbles and flails
      angle = Math.sin(this.time.now / 40) * 20;
      tint = 0xffb0b0;
      [head, swing, rate] = [Math.sin(this.time.now / 70) * 0.3, 1.8, 3];
    } else if (mode === 'dive' && this.s.guard.dive > DIVE_TIME - COIL_TIME) { // anticipation: coils and leans back
      [stretchX, stretchY, head, swing, crouch] = [1.14, puppet.knees ? 0.88 : 0.8, 0.25, 0, 1];
      angle = a.right ? -14 : 14;
    } else if (mode === 'dive' || mode === 'land') { // drawn with the whole-body pose (drawPose), not the puppet
      if (mode === 'dive' && Math.random() < 0.6) this.dust(x, y);
    } else if (mode === 'crouch') { // squats to put the trap down, then springs back up
      const c = Math.sin((1 - this.s.guard.crouch / CROUCH_TIME) * Math.PI);
      [stretchX, stretchY, head, swing, crouch] = [1 + 0.1 * c, 1 - (puppet.knees ? 0.1 : 0.25) * c, 0.35 * c, 0, c];
    } else if (mode === 'graze') { // nose down, rooting; every few seconds a head shake
      swing = 0;
      head = now % 3 < 0.35 ? Math.sin(now * 40) * 0.25 : 0.45 + Math.sin(now * 11) * 0.08;
    } else if (mode === 'dash' && Math.random() < 0.3) this.dust(x, y);
    else if (mode === 'walk' && a.base === 'jabali' && guardDistance < 4.5) head = -0.15; // head up: it has seen you
    if (mode === 'walk' && speed < 0.3) stretchY *= 1 + Math.sin(now * 2.5) * 0.02; // breathing when still
    if (a.speed - speed > dt * 6 && speed > 1) this.dust(x, y); // skids when it brakes hard
    a.speed = speed;
    a.phase += dt * (4 + speed * 3.2) * rate;
    a.boing = Math.max(0, a.boing - dt * 3);
    const wobble = Math.sin(a.boing * Math.PI * 3) * 0.12 * a.boing; // damped spring after getting up or turning
    stretchY *= 1 + wobble;
    stretchX *= 1 - wobble * 0.6;
    // Blend toward the new pose: no snapping between walk, root, alert, charge.
    const blend = 1 - Math.exp(-dt * (mode === 'walk' || mode === 'flee' || mode === 'charge' ? 12 : 40)); // shakes stay sharp
    a.head += (head - a.head) * blend;
    a.tilt += (angle - a.tilt) * blend;
    [head, angle] = [a.head, a.tilt];
    const t = tint ?? a.tint;
    this.posePuppet(puppet, a.view, a.phase / (Math.PI * 2), swing, head, crouch, now);
    for (const j of puppet.joints) j.img.setTint(j.far ? shade(t) : t);
    a.sprite.setPosition(x, y).setAngle(angle).setDepth(y)
      .setScale(a.sx * stretchX * a.pop * (a.right || a.view !== 'side' ? 1 : -1), a.sy * stretchY * a.pop);
    a.shadow.setPosition(x, y).setDepth(y - 1).setScale(a.pop);
    if (a.pose) this.drawPose(a, x, y, mode);
  }

  /** Side, front or back, from the way it walks; standing still or busy it keeps the last one. Returns that puppet. */
  private turn(a: Actor, b: Body, mode: string): Puppet {
    const [ax, ay] = [Math.abs(b.vx), Math.abs(b.vy)];
    let view = a.view;
    if (mode === 'crouch' || mode === 'dive' || mode === 'land') view = 'side'; // the trap goes to his side; the dive is drawn side-on
    else if (['walk', 'flee', 'charge', 'tired', 'dash'].includes(mode) && ax + ay > 0.4) {
      if (ay > ax * 1.4) view = b.vy > 0 ? 'front' : 'back';
      else if (ax > ay * 0.9) view = 'side'; // in between: keeps the last one, so diagonals don't flicker
    }
    if (!a.views[view]) view = 'side';
    if (view !== a.view) {
      a.views[a.view]!.root.setVisible(false);
      a.views[view]!.root.setVisible(true);
      a.view = view;
      a.boing = Math.max(a.boing, 0.5); // a little squash hides the swap
    }
    return a.views[view]!;
  }

  /**
   * Puts a puppet in its pose at stride position u. Side-on, limbs turn at their joints; seen from the front or the
   * back they swing toward or away from the camera, so they shorten instead (a lifted knee looks short).
   * swing scales the stride, crouch (0..1) bends the knees.
   */
  private posePuppet(p: Puppet, view: View, u: number, swing: number, head: number, crouch: number, now: number) {
    const lift = -stride(u).bob * Math.min(swing, 1.2) * 5; // all but the legs ride on the hips
    const bend = Math.min(swing, 1.2);
    const flat = view !== 'side';
    for (const { part, c, y0, phase, sx, sy } of p.joints) {
      const s = stride(u + phase);
      let deg = 0;
      if (part.drive === 'head') { // side-on it nods; facing the camera it dips instead of tilting
        if (flat) c.setRotation(head * 0.15).setY(y0 + head * 60);
        else c.setRotation(head);
      }
      if (part.drive === 'tail') deg = Math.sin(now * 9) * (10 + 12 * swing);
      if (part.drive === 'hip') deg = -s.hip * swing - (part.kids ? crouch * 35 : 0); // forward is anticlockwise
      if (part.drive === 'knee') deg = s.knee * bend + crouch * 70;
      if (part.drive === 'shoulder') deg = -s.hip * swing * 0.8;
      if (part.drive === 'elbow') deg = -(10 + Math.max(0, s.hip) * 0.8) * bend;
      if (c.parentContainer === p.root && part.drive !== 'hip') c.y = y0 + lift;
      if (part.drive === 'head' || part.drive === 'body') continue;
      if (!flat || part.drive === 'tail') c.setAngle(deg);
      else c.setAngle(deg * 0.1).setScale(sx, sy * (1 - Math.min(0.4, Math.abs(deg) / 160)));
    }
  }

  /** Dive: stretched by the jump, flying tilted the way he jumped. Land: squashed on the grass, then bounces back. */
  private drawPose(a: Actor, x: number, y: number, mode: string) {
    const g = this.s.guard, pose = a.pose!;
    const posed = (mode === 'dive' && g.dive <= DIVE_TIME - COIL_TIME) || mode === 'land';
    if (pose.visible && !posed) a.boing = 1; // springs up from the grass
    a.sprite.setVisible(!posed);
    pose.setVisible(posed);
    if (!posed) return;
    let tilt = 0, sx: number, sy: number;
    if (mode === 'dive') {
      tilt = (Math.atan2(g.face.y, Math.abs(g.face.x)) * 180) / Math.PI * 0.8 * (a.right ? 1 : -1);
      const t = 1 - g.dive / (DIVE_TIME - COIL_TIME); // 0 at take-off, 1 touching down
      [sx, sy] = [1.2 - 0.2 * t, 0.86 + 0.14 * t];
    } else {
      sy = 0.72 + 0.28 * Phaser.Math.Easing.Back.Out(Math.min(1, (LAND_TIME - g.land) / 0.3));
      sx = 1 + (1 - sy) * 0.7;
    }
    pose.setTexture(mode === 'dive' ? 'guardia-dive' : 'guardia-land');
    const scale = (CELL * 1.9) / pose.width;
    pose.setFlipX(!a.right).setAngle(tilt).setPosition(x, y - (mode === 'dive' ? CELL * 0.35 : 0)).setDepth(y)
      .setTint(a.tint).setScale(scale * sx, scale * sy);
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
