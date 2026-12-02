import * as Phaser from 'phaser';
import { CELL, COLS, COMBO_WINDOW, CROUCH_TIME, DIVE_REACH, DIVE_TIME, GUARD_SPEED, LAND_TIME, LIVES, ROWS, TRAPS, STEP, TACKLE_DISTANCE, VEHICLE_HALF_WIDTH } from '../config';
import { playerOrLast } from '../firebase/session';
import type { Side, Vec } from '../logic/board';
import { dailyZones } from '../logic/daily';
import { stride } from '../logic/gait';
import { doorSpot, dropTrap, leaveZone, newGame, step, tackle, trapsLeft, type Body, type GameEvent, type GameState, type Vehicle } from '../logic/rules';
import { seeded, type Rng } from '../logic/rng';
import { bananaFor, dyeFor } from '../logic/uniform';
import { CAMPUS, zoneFor } from '../story';
import { held, onControl, type Control } from '../ui/controls';
import { buildPuppet, militante, posePuppet, RIGS, shade, type Puppet, type Rig, type View } from './puppet';
import { COLORS, fit, isMuted, sfx, soundButton, textButton, textStyle, toggleMute } from './ui';
import { iconTexture } from './icons';
import { dressGuard } from './uniform';
import { loadZone, zoneReady } from './zoneArt';

const px = (v: number) => v * CELL;
const POWER_UP_ICON = { mate: '🧉', credencial: '🪪' } as const;
const points = (pts: number[][]) => pts.map(([x, y]) => new Phaser.Math.Vector2(x, y));
const ARROW = points([[30, 0], [-6, -30], [-6, -12], [-34, -12], [-34, 12], [-6, 12], [-6, 30]]);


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
  hurt: number; // guard only: seconds since a charge or a train knocked him over
  boing: number; // 1 → 0: a springy wobble after getting up or turning around
  pose?: Phaser.GameObjects.Image; // guard only: whole-body drawing for the dive and lying on the grass
}
// Subtle coat shades so a pack of jabalíes doesn't look copy-pasted.
/** One militant of a march: where it walks inside the crowd (cells, along its way and across) and its puppets. */
interface Marcher { sprite: Phaser.GameObjects.Container; views: Partial<Record<View, Puppet>>; along: number; across: number; phase: number }
// The crowd: three rows behind the banner; faces, flags and the bombo spread around.
const CROWD: [along: number, across: number, face: number, item?: 0 | 1 | 2][] = [
  [0.9, -0.55, 0], [0.9, 0.55, 1],
  [0, -0.75, 2, 0], [0.1, 0, 1, 2], [0, 0.75, 0, 1],
  [-0.9, -0.5, 1, 1], [-0.9, 0.5, 2, 0],
];
const COATS = [0xffffff, 0xf2e2d2, 0xe6d6c6, 0xfff2e6, 0xd8ccc0];
// How big each whole-body drawing is (its longest side, in cells), so the guard keeps the size of his walking puppet:
// the drawings come with very different framing (a lying body plus the fallen cap, a dive seen head-on...).
const POSE_SIZE: Record<string, number> = {
  'guardia-dive': 1.55, 'guardia-land': 1.75, 'guardia-dive-frente': 1.1, 'guardia-land-frente': 1.4,
  'guardia-dive-espaldas': 1.4, 'guardia-land-espaldas': 1.2, 'guardia-golpe-vuela': 1.4, 'guardia-golpe-tirado': 1.75,
};
const HIT_STOP = 0.07; // a blow freezes the game this long, so it is felt
const TRAP_DOWN = 90; // ms from the button to the trap touching the floor, while he crouches
const BUFFER = 0.15; // a button pressed this long before he can act still counts
const SQUEAL_AT = 0.38; // the squeal of grito.mp3 comes this late: catches skip to it
const HURT_FLIGHT = 0.35; // knocked over: seconds in the air before he hits the grass
const COIL_TIME = 0.03; // the guard crouches this long before he flies (part of DIVE_TIME, the dive itself is not delayed)
// Dev-only switches, saved in the browser so reloads (every code change) keep them.
const devFlag = (key: string) => import.meta.env.DEV && (() => { try { return localStorage.getItem(key) === '1'; } catch { return false; } })();
const saveFlag = (key: string, on: boolean) => { try { localStorage.setItem(key, on ? '1' : '0'); } catch { /* storage blocked: lasts until reload */ } };
const IMMORTAL_KEY = 'jabali-inmortal', FREE_KEY = 'jabali-mundo-libre';
let infiniteLives = devFlag(IMMORTAL_KEY); // key V: no hits, the clock's heart comes back
let freeRoam = devFlag(FREE_KEY); // key F: no animals, clock stopped, exit open, N skips to the next zone

export class GameScene extends Phaser.Scene {
  private s!: GameState;
  private rng: Rng = Math.random;
  private zoneRng: Rng = Math.random; // sets up each zone
  private daily?: number; // the day, when playing the daily challenge
  private bg!: Phaser.GameObjects.Image;
  private guard!: Actor;
  private actors = new Map<number, Actor>();
  private trapSprites: Phaser.GameObjects.Image[] = [];
  private aim!: Phaser.GameObjects.Graphics; // where a dive would land; lights up when an animal is in the way
  private vehicleSprite?: Phaser.GameObjects.Image;
  private march?: { people: Marcher[]; banner: Phaser.GameObjects.Image }; // the march on screen, while there is one
  private laneWarn!: Phaser.GameObjects.Graphics; // the lane blinks before the train or the Tornabús comes
  private exitArrow!: Phaser.GameObjects.Graphics; // shows the way out once the zone is clear
  private props: Phaser.GameObjects.Image[] = []; // the zone's sculptures, over whoever is behind them
  private minimap!: Phaser.GameObjects.Container;
  private minimapDots!: Phaser.GameObjects.Graphics;
  private minimapLabel!: Phaser.GameObjects.Text;
  private powerUpSprite?: Phaser.GameObjects.Image | Phaser.GameObjects.Text;
  private hearts: Phaser.GameObjects.Image[] = [];
  private stock: Phaser.GameObjects.Image[] = [];
  private hud!: Record<'clock' | 'score' | 'level' | 'combo', Phaser.GameObjects.Text>;
  private keys!: Record<'up' | 'down' | 'left' | 'right' | 'w' | 'a' | 's' | 'd', Phaser.Input.Keyboard.Key>;
  private overlay?: Phaser.GameObjects.Container; // zone intro or pause menu; the game is frozen while it is up
  private freeze = 0; // seconds of hit stop left
  private pressed?: { c: Control; left: number }; // waiting for him to be able to act
  private flying = 0; // points of the animals still on their way to the score
  private acc = 0; // unsimulated time (fixed-step accumulator)

  constructor() { super('game'); }

  /** `daily`: the day of the challenge (src/logic/daily.ts). Start it with {} otherwise: Phaser keeps the last data. */
  create({ daily }: { daily?: number }) {
    const { width, height } = this.scale;
    this.daily = daily;
    let playing: GameState | undefined; // none yet while its first zone is set up
    this.rng = daily === undefined ? Math.random : seeded(daily);
    this.zoneRng = daily === undefined ? Math.random : dailyZones(daily, () => playing?.level ?? 1);
    this.s = playing = newGame(this.zoneRng);
    this.s.invulnerable = infiniteLives;
    this.time.paused = false;
    [this.freeze, this.flying, this.pressed] = [0, 0, undefined];
    this.actors.clear();
    this.overlay = undefined;
    this.powerUpSprite = undefined;
    this.props = [];
    this.acc = 0;

    this.bg = this.add.image(0, 0, zoneFor(1).background).setOrigin(0).setDisplaySize(width, height);
    this.add.rectangle(0, 0, width, CELL, 0x000000, 0.8).setOrigin(0).setDepth(1000);

    this.aim = this.add.graphics();
    this.laneWarn = this.add.graphics().setDepth(5);
    this.vehicleSprite = undefined;
    this.march = undefined;
    this.exitArrow = this.add.graphics().setDepth(1500).setVisible(false)
      .fillStyle(0xe8a33d).lineStyle(5, 0x000000)
      .fillPoints(ARROW, true).strokePoints(ARROW, true);
    this.buildMinimap();
    this.trapSprites = Array.from({ length: TRAPS }, () => fit(this.add.image(0, 0, 'trampa'), CELL * 0.8, CELL * 0.8).setVisible(false));
    dressGuard(this, dyeFor(playerOrLast()), bananaFor(playerOrLast())); // the reward for signing in
    this.guard = this.makeActor('guardia');
    this.guard.pop = 1;

    // HUD (row 0)
    const y = CELL / 2;
    this.hearts = Array.from({ length: LIVES }, (_, i) => fit(this.add.image(32 + i * 46, y, 'corazonLleno'), 40, 46).setDepth(1001));
    this.stock = Array.from({ length: TRAPS }, (_, i) => fit(this.add.image(180 + i * 40, y, 'trampa'), 36, 44).setDepth(1001));
    this.hud = {
      clock: this.add.text(392, y, '', textStyle(22)).setOrigin(0, 0.5).setDepth(1001),
      score: this.add.text(520, y, '', textStyle(22, COLORS.accent)).setOrigin(0, 0.5).setDepth(1001),
      combo: this.add.text(700, y, '', textStyle(18, COLORS.danger)).setOrigin(0, 0.5).setDepth(1001),
      level: this.add.text(width - 136, y, '', textStyle(16)).setOrigin(1, 0.5).setDepth(1001),
    };
    // Clock dial, drawn so it sits level with the digits (the ⏱ emoji didn't).
    this.add.circle(374, y, 11, 0xf4ecd8).setStrokeStyle(3, 0x000000).setDepth(1001);
    this.add.rectangle(374, y - 3, 2, 8, 0x000000).setDepth(1001);
    this.add.rectangle(377, y, 7, 2, 0x000000).setDepth(1001);
    this.add.rectangle(374, y - 14, 6, 4, 0x000000).setDepth(1001);
    soundButton(this, width - 96, y, 1001);
    // Pause: a round button like the speaker, with the usual two bars (it was a bare "II" nobody understood).
    const pause = width - 36;
    this.add.circle(pause, y, 26, 0x000000, 0.6).setStrokeStyle(2, 0xe8a33d).setDepth(1001)
      .setInteractive({ useHandCursor: true }).on('pointerdown', () => this.togglePause());
    for (const dx of [-7, 7]) this.add.rectangle(pause + dx, y, 7, 22, 0xf4ecd8).setStrokeStyle(2, 0x000000).setDepth(1001);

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
    if (import.meta.env.DEV) kb.on('keydown-V', () => { // infinite lives, to playtest every level
      infiniteLives = !infiniteLives;
      this.s.invulnerable = infiniteLives;
      if (infiniteLives) this.s.lives = LIVES;
      saveFlag(IMMORTAL_KEY, infiniteLives);
      this.banner(`INMORTAL ${infiniteLives ? 'ON' : 'OFF'}`);
    });
    if (import.meta.env.DEV) kb.on('keydown-F', () => { // free roam: walk every zone checking where you can and can't go
      freeRoam = !freeRoam;
      saveFlag(FREE_KEY, freeRoam);
      this.banner(`MUNDO LIBRE ${freeRoam ? 'ON' : 'OFF'}`);
      if (freeRoam) this.emptyZone();
    });
    if (import.meta.env.DEV) kb.on('keydown-N', () => { if (freeRoam && !this.overlay) this.handle(leaveZone(this.s, this.zoneRng)); });
    const stop = onControl((c) => this.control(c));
    document.body.classList.add('playing'); // touch controls: TRAMPA and TACLEAR only while playing (style.css)
    this.events.once('shutdown', () => { stop(); document.body.classList.remove('playing'); });

    this.startZone();
  }

  // ---------- loop ----------

  update(_time: number, delta: number) {
    if (!this.overlay && this.freeze > 0) {
      this.freeze -= delta / 1000;
      delta = 0;
    } else if (!this.overlay && !this.s.over) {
      this.retry(delta / 1000);
      this.acc = Math.min(this.acc + delta / 1000, 0.25); // after a hiccup, catch up at most 1/4 s
      const input = this.readInput();
      const events: GameEvent[] = [];
      while (this.acc >= STEP) {
        events.push(...step(this.s, input, STEP, this.rng, this.zoneRng));
        if (infiniteLives) this.s.lives = LIVES; // refilled before the HUD reads it, so no heart ever looks lost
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
    if (c !== 'trap' && c !== 'tackle') return;
    this.pressed = undefined;
    if (this.act(c)) return;
    if (c === 'trap' && !trapsLeft(this.s)) this.deny();
    else this.pressed = { c, left: BUFFER };
  }

  private act(c: Control) {
    const events = c === 'trap' ? dropTrap(this.s) : tackle(this.s);
    this.handle(events);
    return events.length > 0;
  }

  /** A button pressed a moment too early (still getting up, say) works as soon as he can act. */
  private retry(dt: number) {
    const p = this.pressed;
    if (!p) return;
    this.pressed = undefined;
    if (this.act(p.c)) return;
    if ((p.left -= dt) > 0) this.pressed = p;
    else if (p.c === 'trap') this.deny();
  }

  /** No trap can go there, or none are left: says so instead of doing nothing. */
  private deny() {
    sfx(this, 'deny', { volume: 0.3 });
    this.bump(this.stock);
  }

  private togglePause() {
    if (this.s.over || this.overlay?.name === 'intro' || this.overlay?.name === 'loading') return;
    if (this.overlay) return this.closeOverlay();
    const { width, height } = this.scale;
    const items: Phaser.GameObjects.GameObject[] = [
      this.add.rectangle(0, 0, width, height, 0x000000, 0.6).setInteractive(),
      this.add.rectangle(0, 0, 560, 420, COLORS.panel, 0.95).setStrokeStyle(4, 0xe8a33d),
      this.add.text(0, -150, 'PAUSA', textStyle(40)).setOrigin(0.5),
    ];
    // Each button comes with its pixel icon (a separate image): both go into the overlay.
    const add = (b: Phaser.GameObjects.Text) => (items.push(b, b.getData('icon')), b);
    add(textButton(this, 0, -50, 'CONTINUAR', () => this.closeOverlay(), 26, 'play'));
    const sound = add(textButton(this, 0, 30, `SONIDO: ${isMuted() ? 'NO' : 'SÍ'}`, () => {
      const off = toggleMute(this);
      sound.setText(`SONIDO: ${off ? 'NO' : 'SÍ'}`);
      (sound.getData('icon') as Phaser.GameObjects.Image).setTexture(iconTexture(this, off ? 'soundOff' : 'soundOn'));
    }, 22, isMuted() ? 'soundOff' : 'soundOn'));
    // ponytail: this label isn't synced if the speaker button is used while paused; the game is paused, nobody can reach it.
    add(textButton(this, 0, 110, 'SALIR AL MENÚ', () => this.scene.start('menu'), 22, 'home'));
    this.openOverlay('pause', items);
  }

  private openOverlay(name: string, items: Phaser.GameObjects.GameObject[]) {
    this.overlay = this.add.container(this.scale.width / 2, this.scale.height / 2, items).setName(name).setDepth(2000);
    this.time.paused = true;
    this.tweens.pauseAll();
    this.pressed = undefined;
  }

  private closeOverlay() {
    this.overlay?.destroy();
    this.overlay = undefined;
    this.time.paused = false;
    this.tweens.resumeAll();
    this.acc = 0;
  }

  // ---------- story ----------

  /** Freezes the game until the zone's drawings arrive (a slow connection, or somebody who plays faster than it). */
  private async waitForZone() {
    const { s } = this;
    const text = this.add.text(0, -60, 'Cargando la zona...', { ...textStyle(22), align: 'center', lineSpacing: 10 }).setOrigin(0.5);
    const leave = textButton(this, 0, 120, 'SALIR AL MENÚ', () => this.scene.start('menu'), 20, 'home');
    this.openOverlay('loading', [
      this.add.rectangle(0, 0, this.scale.width, this.scale.height, 0x000000, 0.8).setInteractive(),
      this.add.rectangle(0, 0, 720, 380, COLORS.panel, 0.95).setStrokeStyle(4, 0xe8a33d), text, leave, leave.getData('icon'),
    ]);
    const loaded = await loadZone(this.textures, s.level).then(() => true, () => false);
    if (this.s !== s || !this.overlay?.active || this.overlay.name !== 'loading') return; // they left meanwhile
    if (loaded) {
      this.closeOverlay();
      return this.startZone();
    }
    text.setText('No se pudo cargar la zona.\nRevisá tu conexión.');
    const retry = textButton(this, 0, 50, 'REINTENTAR', () => {
      this.closeOverlay();
      void this.waitForZone();
    }, 24, 'retry');
    this.overlay.add([retry, retry.getData('icon')]);
  }

  private startZone() {
    if (!zoneReady(this.textures, this.s.level)) return void this.waitForZone();
    void loadZone(this.textures, this.s.level + 1).catch(() => undefined); // the next one, ahead of the rest of the campus
    const zone = zoneFor(this.s.level);
    this.bg.setTexture(zone.background).setDisplaySize(this.scale.width, this.scale.height).setTint(zone.tint);
    this.props.forEach((p) => p.destroy());
    this.props = (zone.props ?? []).map((p) => this.add.image(px(p.x), px(p.y), p.key).setOrigin(0).setDepth(px(p.ground)).setTint(zone.tint));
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
    if (this.obstacleDebug) { this.toggleObstacles(); this.toggleObstacles(); } // redraw them for this zone
    if (freeRoam) this.emptyZone();
    this.syncWorld();
    this.updateHud();
    this.refreshMinimap();
  }

  // ---------- events ----------

  private handle(events: GameEvent[]) {
    for (const ev of events) {
      if (ev.type === 'catch') this.onCatch(ev.enemy.id, ev.points, ev.combo, ev.by);
      if (ev.type === 'trapPlaced') sfx(this, 'trap', { volume: 0.4, delay: TRAP_DOWN / 1000 });
      if (ev.type === 'dive') {
        sfx(this, 'dive', { volume: 0.4 });
        for (let i = 0; i < 3; i++) this.dust(px(this.s.guard.x), px(this.s.guard.y) + CELL * 0.35);
      }
      if (ev.type === 'landed') sfx(this, 'land', { volume: 0.5 });
      if (ev.type === 'landed') for (let i = 0; i < 6; i++) this.dust(this.guard.sprite.x + (i - 3) * 8, this.guard.sprite.y);
      if (ev.type === 'windup') sfx(this, 'windup', { volume: 0.3 });
      if (ev.type === 'windup') this.floatText(px(ev.enemy.x), px(ev.enemy.y) - 50, '!', COLORS.danger);
      if (ev.type === 'guardHit' || ev.type === 'runOver' || ev.type === 'lifeLost') this.heartLost();
      if (ev.type === 'guardHit' || ev.type === 'runOver') {
        this.freeze = HIT_STOP;
        this.impact(px(this.s.guard.x), px(this.s.guard.y), 0xf25c54);
      }
      if (ev.type === 'guardHit') {
        this.cameras.main.shake(200, 0.012);
        sfx(this, 'hit', { volume: 0.6 });
      }
      if (ev.type === 'powerUpTaken') this.onPowerUp(ev.kind);
      if (ev.type === 'powerUpTaken') this.floatText(this.guard.sprite.x, this.guard.sprite.y - 60, ev.kind === 'mate' ? '+15 s' : 'TRAMPA DE VUELTA', COLORS.accent);
      if (ev.type === 'levelUp') this.onLevelUp();
      if (ev.type === 'zoneCleared') this.onCleared(ev.side);
      if (ev.type === 'vehicleWarn') {
        sfx(this, 'alarm', { volume: 0.25 });
        const v = ev.vehicle, edge = (size: number) => (v.dir > 0 ? 110 : size - 110);
        const [x, y] = v.vertical ? [px(v.x), edge(this.scale.height)] : [edge(this.scale.width), px(v.y) - 20];
        this.floatText(x, y, { train: '¡TREN!', bus: '¡TORNABÚS!', march: '¡MARCHA!' }[v.kind], COLORS.danger);
      }
      if (ev.type === 'runOver') {
        this.cameras.main.shake(250, 0.015);
        sfx(this, 'hit', { volume: 0.7, rate: 0.7 });
        this.floatText(this.guard.sprite.x, this.guard.sprite.y - 70, '¡PIIIII!', COLORS.danger);
      }
      if (ev.type === 'lifeLost') {
        sfx(this, 'hit', { volume: 0.5 });
        this.cameras.main.shake(300, 0.01);
        this.banner('¡SE ACABÓ EL TIEMPO!', COLORS.danger);
      }
      if (ev.type === 'gameOver') this.onGameOver();
    }
    if (events.length && !events.some((e) => e.type === 'levelUp')) this.syncWorld();
    for (const ev of events) if (ev.type === 'trapPlaced') this.popTrap(ev.trap.id); // once syncWorld shows it
    this.updateHud();
  }

  /**
   * Caught. By a trap: the jaws snap shut on its leg, it rattles while it struggles. By a tackle: a cartoon scuffle cloud with
   * stars, it pops up dazed. Either way it then flies up into the score.
   */
  private onCatch(id: number, points: number, combo: number, by: 'tackle' | 'trap') {
    const a = this.actors.get(id);
    if (!a) return;
    this.actors.delete(id);
    a.shadow.destroy();
    sfx(this, by === 'trap' ? 'snap' : 'tackle', { volume: 0.6 });
    sfx(this, 'grito', { volume: 0.6, rate: 1 + (combo - 1) * 0.15, seek: SQUEAL_AT });
    this.freeze = HIT_STOP;
    this.flying += points;
    this.impact(a.sprite.x, a.sprite.y, 0xffe066);
    const s = a.sprite, x = s.x, y = s.y, caught: Phaser.GameObjects.GameObject[] = [s];
    this.floatText(x, y - 60, combo > 1 ? `+${points} x${combo}` : `+${points}`, combo > 1 ? COLORS.danger : COLORS.accent);
    if (by === 'trap') {
      // the jaws snap shut on its leg: the closed trap at its feet, a quick squash and a puff of dust
      const jaws = fit(this.add.image(x, y, 'trampa-cerrada'), CELL * 0.9, CELL * 0.9).setOrigin(0.5, 0.6).setDepth(s.depth + 1);
      caught.push(jaws);
      this.tweens.add({ targets: jaws, scaleX: { from: jaws.scaleX * 1.3, to: jaws.scaleX }, scaleY: { from: jaws.scaleY * 0.6, to: jaws.scaleY }, duration: 160, ease: 'Back.easeOut', onComplete: () => this.dust(x, y) });
      this.tweens.add({ targets: s, scaleY: s.scaleY * 0.8, duration: 80, yoyo: true, delay: 100 });
      this.tweens.add({ targets: caught, angle: { from: -7, to: 7 }, duration: 60, yoyo: true, repeat: 1, delay: 200 });
    } else {
      for (let i = 0; i < 8; i++) { // the scuffle: a puff of dust balls and spinning stars
        const ang = (i / 8) * Math.PI * 2;
        const puff = this.add.circle(x + Math.cos(ang) * 18, y - 20 + Math.sin(ang) * 12, 14, 0xe8dcc0).setStrokeStyle(3, 0x000000).setDepth(s.depth + 1);
        this.tweens.add({ targets: puff, x: puff.x + Math.cos(ang) * 30, y: puff.y + Math.sin(ang) * 20, scale: 0.2, alpha: 0, duration: 300, ease: 'Quad.easeOut', onComplete: () => puff.destroy() });
      }
      for (let i = 0; i < 3; i++) {
        const star = this.add.star(x, y - 40, 5, 5, 11, 0xffe066).setStrokeStyle(2, 0x000000).setDepth(1500), ang = -Math.PI / 2 + (i - 1) * 0.8;
        this.tweens.add({ targets: star, x: x + Math.cos(ang) * 60, y: y - 40 + Math.sin(ang) * 60, angle: 360, scale: 0.3, duration: 380, ease: 'Quad.easeOut', onComplete: () => star.destroy() });
      }
      this.tweens.add({ targets: s, y: y - 30, scaleY: s.scaleY * 1.15, duration: 110, yoyo: true, ease: 'Quad.easeOut' });
    }
    // Then off to the score, in an arc, shrinking; the score bumps when it lands.
    const to = this.hud.score, wait = by === 'trap' ? 460 : 260;
    this.tweens.add({ targets: caught, x: to.x + 40, duration: 380, delay: wait, ease: 'Sine.easeIn' });
    this.tweens.add({
      targets: caught, y: to.y, scaleX: '*=0.15', scaleY: '*=0.15', alpha: 0.6, duration: 380, delay: wait, ease: 'Cubic.easeIn',
      onComplete: () => {
        caught.forEach((o) => o.destroy());
        this.flying -= points;
        this.updateHud();
        sfx(this, 'score', { volume: 0.25 });
        this.bump([to]);
      },
    });
  }

  /** A HUD element jumps, to point at what just changed. */
  private bump(targets: (Phaser.GameObjects.Text | Phaser.GameObjects.Image)[]) {
    for (const t of targets) {
      const base = (t.getData('base') as number | undefined) ?? t.scale; // a second bump mid-jump goes back to the real size
      t.setData('base', base);
      this.tweens.killTweensOf(t);
      this.tweens.add({ targets: t, scale: { from: base * 1.35, to: base }, duration: 220, ease: 'Back.easeOut' });
    }
  }

  /** A ring that opens where the blow landed. */
  private impact(x: number, y: number, color: number) {
    const ring = this.add.circle(x, y - 40, 34).setStrokeStyle(7, color).setDepth(1500).setScale(0.4);
    this.tweens.add({ targets: ring, scale: 1.5, alpha: 0, duration: 220, ease: 'Quad.easeOut', onComplete: () => ring.destroy() });
  }

  /** Taken: it jumps and fades instead of just vanishing, and the HUD shows what it gave. */
  private onPowerUp(kind: 'mate' | 'credencial') {
    sfx(this, 'pick', { volume: 0.35 });
    const p = this.powerUpSprite;
    this.powerUpSprite = undefined;
    if (p) {
      this.tweens.killTweensOf(p);
      this.tweens.add({ targets: p.setAlpha(1), y: p.y - 50, scale: p.scale * 1.5, alpha: 0, duration: 280, ease: 'Quad.easeOut', onComplete: () => p.destroy() });
    }
    this.bump(kind === 'mate' ? [this.hud.clock] : this.stock);
  }

  /** A trap just put down springs open: it pops up from the grass with a bounce, when his hands reach the floor. */
  private popTrap(i: number) {
    const sp = this.trapSprites[i];
    if (!sp?.visible) return;
    const base = (CELL * 0.8) / Math.max(sp.width, sp.height);
    this.tweens.killTweensOf(sp);
    sp.setScale(0.1).setAngle(-25);
    this.tweens.add({ targets: sp, scale: base, angle: 0, delay: TRAP_DOWN, duration: 260, ease: 'Back.easeOut' });
  }

  /** Everyone caught: the exit opens; an arrow on that edge shows the way to the next zone. */
  private onCleared(side: Side) {
    sfx(this, 'clear', { volume: 0.3 });
    this.banner('¡ZONA LIMPIA!', COLORS.accent);
    const spot = doorSpot(this.s, side);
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
    this.clearMarch();
    this.cameras.main.fadeOut(140, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.startZone();
      this.cameras.main.fadeIn(220, 0, 0, 0);
    });
  }

  /** Mundo libre: the animals go away and the exit opens, so the zone can be walked end to end (the clock stops). */
  private emptyZone() {
    this.actors.forEach((a) => { a.sprite.destroy(); a.shadow.destroy(); });
    this.actors.clear();
    this.s.enemies.forEach((e) => (e.caught = true));
    if (!this.s.cleared) {
      this.s.cleared = true;
      this.onCleared(this.s.exit);
    }
  }

  private onGameOver() {
    sfx(this, 'wilhelm');
    this.banner('GAME OVER', COLORS.danger);
    this.time.delayedCall(1800, () => this.scene.start('gameover', { score: this.s.score, level: this.s.level, daily: this.daily }));
  }

  // ---------- rendering ----------

  private makeActor(base: Actor['base'], id = 0, pace = 1): Actor {
    const sprite = this.add.container(0, 0);
    const views: Actor['views'] = {};
    for (const [view, rig] of Object.entries(RIGS[base]) as [View, Rig][]) {
      const p = (views[view] = buildPuppet(this, rig));
      sprite.add(p.root.setVisible(view === 'side'));
    }
    const w = base === 'jabali' ? CELL * 1.1 : base === 'rata' ? CELL * 0.95 : CELL * 0.8;
    const shadow = this.add.ellipse(0, 0, w * 0.7, CELL * 0.22, 0x000000, 0.3);
    const size = base === 'guardia' ? 1 : 1.1 - (pace - 0.85) * 0.66; // the slow ones are the big ones
    const pose = base === 'guardia' ? this.add.image(0, 0, 'guardia-dive').setOrigin(0.5, 0.8).setVisible(false) : undefined;
    return {
      pose, base, sprite, views, view: 'side', shadow, sx: size, sy: size, phase: Math.random() * 6, pop: 0, right: true, boing: 0, hurt: 0,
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
      const drawn = `powerup-${p.kind}`; // art/mate.png, art/credencial.png; the emoji until they exist
      this.powerUpSprite = (this.textures.exists(drawn) ? fit(this.add.image(px(p.x), px(p.y), drawn), CELL * 0.9, CELL * 0.9)
        : this.add.text(px(p.x), px(p.y), POWER_UP_ICON[p.kind], { fontSize: '48px' })).setOrigin(0.5).setDepth(px(p.y)).setName(p.kind);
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

  /** The train, the Tornabús or a march: its lane blinks during the warning, then it comes across. */
  private drawVehicle() {
    const v = this.s.vehicle;
    this.laneWarn.clear();
    if (v?.kind !== 'march') this.clearMarch();
    if (!v || v.kind === 'march') {
      this.vehicleSprite?.destroy();
      this.vehicleSprite = undefined;
      if (v) this.drawMarch(v);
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

  /**
   * A march: a crowd of militant puppets walking down the street behind a banner, side-on when it goes across, from
   * the front when it comes down and from behind when it goes up.
   */
  private drawMarch(v: Vehicle) {
    const wide = VEHICLE_HALF_WIDTH.march;
    if (v.warn > 0) {
      const on = Math.floor(this.time.now / 150) % 2 === 0;
      this.laneWarn.fillStyle(0xf25c54, on ? 0.35 : 0.1);
      if (v.vertical) this.laneWarn.fillRect(px(v.x - wide), CELL, px(wide * 2), px(ROWS - 1));
      else this.laneWarn.fillRect(0, px(v.y - wide), px(COLS), px(wide * 2));
      return;
    }
    const view: View = v.vertical ? (v.dir > 0 ? 'front' : 'back') : 'side';
    if (!this.march) {
      const people = CROWD.map(([along, across, face, item], i) => {
        const sprite = this.add.container(0, 0), views: Marcher['views'] = {};
        for (const [k, rig] of Object.entries(militante(face, item)) as [View, Rig][]) sprite.add((views[k] = buildPuppet(this, rig)).root);
        for (const p of Object.values(views)) for (const j of p.joints) j.img.setTint(j.far ? shade(COATS[i % COATS.length]) : COATS[i % COATS.length]);
        return { sprite, views, along, across, phase: i * 0.37 };
      });
      this.march = { people, banner: this.add.image(0, 0, 'marcha-4').setOrigin(0.5, 0.95) };
    }
    const t = this.time.now / 1000;
    const at = (along: number, across: number) => (v.vertical ? { x: v.x + across, y: v.y + along * v.dir } : { x: v.x + along * v.dir, y: v.y + across });
    for (const m of this.march.people) {
      const { x, y } = at(m.along, m.across), feet = px(y) + CELL * 0.35;
      for (const [k, p] of Object.entries(m.views) as [View, Puppet][]) p.root.setVisible(k === view);
      posePuppet(m.views[view]!, view, t * 1.9 + m.phase, 0.9, Math.sin(t * 6 + m.phase * 5) * 0.08, 0, t + m.phase); // they chant
      m.sprite.setPosition(px(x), feet).setDepth(feet).setScale(view === 'side' && v.dir < 0 ? -1 : 1, 1);
    }
    // The banner leads, held up by the front row: its cloth from the front or the back, its edge side-on.
    // Side-on a banner is only its edge, so it shows from the front or behind, its poles on the ground just ahead.
    // It sits just ahead of the front row (along 0.9), as wide as their outstretched arms, so its poles are in their hands.
    const lead = at(1.0, 0), feet = px(lead.y) + CELL * 0.35, b = this.march.banner.setVisible(view !== 'side');
    // never mirrored: from behind it still reads EDUCACIÓN PÚBLICA
    b.setScale((CELL * 1.7) / b.width).setPosition(px(lead.x), feet + Math.abs(Math.sin(t * 6)) * -2).setDepth(feet);
    if (Math.random() < 0.25) this.dust(px(at(-1.4, (Math.random() - 0.5) * 1.4).x), px(at(-1.4, 0).y) + CELL * 0.35);
  }

  private clearMarch() {
    this.march?.people.forEach((m) => m.sprite.destroy());
    this.march?.banner.destroy();
    this.march = undefined;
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
    posePuppet(puppet, a.view, a.phase / (Math.PI * 2), swing, head, crouch, now);
    for (const j of puppet.joints) j.img.setTint(j.far ? shade(t) : t);
    a.sprite.setPosition(x, y).setAngle(angle).setDepth(y)
      .setScale(a.sx * stretchX * a.pop * (a.right || a.view !== 'side' ? 1 : -1), a.sy * stretchY * a.pop);
    a.shadow.setPosition(x, y).setDepth(y - 1).setScale(a.pop);
    if (a.pose) this.drawPose(a, x, y, mode, dt);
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
   * Whole-body drawings instead of the puppet, when there is one. Dive: stretched by the jump, toward where he jumped
   * (side-on and tilted for diagonals, from the front or the back when he jumps down or up). Land: squashed on the
   * grass, then bounces back. Hit by a charge or a train: flies back, thuds down and lies on his back seeing stars.
   */
  private drawPose(a: Actor, x: number, y: number, mode: string, dt: number) {
    const g = this.s.guard, pose = a.pose!;
    a.hurt = mode === 'stun' ? a.hurt + dt : 0;
    const view = Math.abs(g.face.y) > Math.abs(g.face.x) * 1.4 ? (g.face.y > 0 ? '-frente' : '-espaldas') : '';
    let key = mode === 'land' ? 'guardia-land' : mode === 'dive' && g.dive <= DIVE_TIME - COIL_TIME ? 'guardia-dive' : '';
    if (key && this.textures.exists(key + view)) key += view;
    if (mode === 'stun') key = a.hurt < HURT_FLIGHT ? 'guardia-golpe-vuela' : 'guardia-golpe-tirado';
    const posed = !!key && this.textures.exists(key);
    if (pose.visible && !posed) a.boing = 1; // springs back up
    a.sprite.setVisible(!posed);
    pose.setVisible(posed);
    if (!posed) return;
    const side = !key.endsWith('-frente') && !key.endsWith('-espaldas');
    let tilt = 0, sx = 1, sy = 1, lift = 0, flip = !a.right;
    if (mode === 'dive') {
      if (side) tilt = (Math.atan2(g.face.y, Math.abs(g.face.x)) * 180) / Math.PI * 0.8 * (a.right ? 1 : -1);
      const t = 1 - g.dive / (DIVE_TIME - COIL_TIME); // 0 at take-off, 1 touching down
      [sx, sy, lift] = [1.2 - 0.2 * t, 0.86 + 0.14 * t, CELL * 0.35];
    } else if (mode === 'land' || a.hurt >= HURT_FLIGHT) { // squashed by the fall, bounces back
      const since = mode === 'land' ? LAND_TIME - g.land : a.hurt - HURT_FLIGHT;
      sy = 0.72 + 0.28 * Phaser.Math.Easing.Back.Out(Math.min(1, since / 0.3));
      sx = 1 + (1 - sy) * 0.7;
      if (mode === 'stun') flip = g.vx > 0; // lands the way he was thrown
    } else { // thrown back: an arc off the ground, spinning a little, his back to where he is going
      const t = a.hurt / HURT_FLIGHT;
      [lift, tilt, flip] = [Math.sin(t * Math.PI) * CELL * 0.6, (g.vx > 0 ? 1 : -1) * 25 * t, g.vx > 0];
    }
    pose.setTexture(key);
    const scale = (CELL * POSE_SIZE[key]) / Math.max(pose.width, pose.height);
    pose.setFlipX(side && flip).setAngle(tilt).setPosition(x, y - lift).setDepth(y)
      .setTint(a.tint).setScale(scale * sx, scale * sy);
    a.shadow.setScale(1.6 - lift / CELL, 1);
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
    this.hud.clock.setText(`${clock}`).setColor(clock <= 15 ? COLORS.danger : COLORS.fg);
    this.hud.score.setText(`${this.s.score - this.flying} PTS`);
    const comboLive = this.s.combo > 1 && this.s.time - this.s.lastCatchAt <= COMBO_WINDOW;
    this.hud.combo.setText(comboLive ? `COMBO x${this.s.combo}` : '');
    this.hud.level.setText(`${freeRoam ? 'LIBRE   ' : infiniteLives ? 'INMORTAL   ' : this.daily !== undefined ? 'DESAFÍO   ' : ''}NIVEL ${this.s.level}`);
  }

  /** The heart that was just lost jumps and fades, with a "-1 VIDA" next to it. */
  private heartLost() {
    const h = this.hearts[this.s.lives];
    if (!h) return;
    this.tweens.add({ targets: h, scale: h.scale * 1.8, yoyo: true, duration: 180, ease: 'Quad.easeOut' });
    this.floatText(h.x + 40, h.y + 40, '-1 VIDA', COLORS.danger);
  }

  private floatText(x: number, y: number, msg: string, color: string) {
    const t = this.add.text(x, y, msg, textStyle(20, color)).setOrigin(0.5).setDepth(1500);
    this.tweens.add({ targets: t, scale: { from: 0.5, to: 1 }, duration: 140, ease: 'Back.easeOut' });
    this.tweens.add({ targets: t, y: y - 60, duration: 800, ease: 'Quad.easeOut' });
    this.tweens.add({ targets: t, alpha: 0, delay: 450, duration: 350, onComplete: () => t.destroy() });
  }

  private banner(msg: string, color = COLORS.fg) {
    const t = this.add.text(this.scale.width / 2, this.scale.height / 2, msg, textStyle(44, color)).setOrigin(0.5).setDepth(1600);
    this.tweens.add({ targets: t, scale: { from: 0.5, to: 1 }, duration: 220, ease: 'Back.easeOut' });
    this.tweens.add({ targets: t, alpha: 0, delay: 1000, duration: 400, onComplete: () => t.destroy() });
  }
}
