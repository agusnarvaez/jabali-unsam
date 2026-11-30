import * as Phaser from 'phaser';
import { iconTexture, type Icon } from './icons';

export const FONT = '"Press Start 2P", monospace';
export const COLORS = { fg: '#f4ecd8', accent: '#e8a33d', danger: '#f25c54', panel: 0x1b1b24 };

export const textStyle = (size = 20, color = COLORS.fg): Phaser.Types.GameObjects.Text.TextStyle => ({
  fontFamily: FONT, fontSize: `${size}px`, color, stroke: '#000', strokeThickness: Math.max(3, size / 5),
});

/** Scales an image so it fits inside a w×h box, keeping aspect ratio. */
export function fit<T extends Phaser.GameObjects.Image>(img: T, w: number, h: number): T {
  return img.setScale(Math.min(w / img.width, h / img.height));
}

/**
 * A 3:2 illustration on the 5:4 screen: whole at the bottom, over a blurred darker copy that fills the band on top.
 * `gray` turns both black and white (game over). Returns the band height, where titles go.
 */
export function wholeArt(scene: Phaser.Scene, key: string, gray = false) {
  const { width, height } = scene.scale;
  const webgl = scene.renderer.type === Phaser.WEBGL;
  const bg = scene.add.image(width / 2, height / 2, key);
  bg.setScale(1.05 * Math.max(width / bg.width, height / bg.height)).setTint(0x8a8a8a);
  const art = fit(scene.add.image(width / 2, height, key).setOrigin(0.5, 1), width, height);
  if (webgl) bg.enableFilters().filters!.internal.addBlur(1, 2, 2, 2);
  if (gray && webgl) for (const img of [bg, art]) img.enableFilters().filters!.internal.addColorMatrix().colorMatrix.grayscale(1);
  else if (gray) art.setTint(0x999999); // canvas renderer: no filters, just darker
  return { band: height - art.displayHeight };
}

/**
 * The drawing of the real tackle of 14/6/2018 (art/hecho.png), loaded by the scenes that show it. Until that file
 * exists the load fails quietly and they use the menu illustration instead.
 */
export const loadHecho = (scene: Phaser.Scene) => scene.load.image('hecho', 'assets/hecho.webp');
export const hechoKey = (scene: Phaser.Scene) => (scene.textures.exists('hecho') ? 'hecho' : 'menu');

/**
 * Clickable text that also highlights on hover, with its pixel icon on the left (every button has one,
 * CONTRIBUTING.md). The icon is a separate image, kept as the text's 'icon' data: inside a container, add both.
 */
export function textButton(scene: Phaser.Scene, x: number, y: number, label: string, onClick: () => void, size = 24, icon?: Icon) {
  const t = scene.add.text(x, y, label, textStyle(size)).setOrigin(0.5).setInteractive({ useHandCursor: true });
  const s = size / 28;
  const img = icon && scene.add.image(0, y, iconTexture(scene, icon)).setScale(s).setInteractive({ useHandCursor: true });
  if (img) {
    t.setX(x + 22 * s); // the pair (icon + text) stays centred on x
    img.setX(t.x - t.width / 2 - 26 * s);
    t.setData('icon', img).once('destroy', () => img.destroy());
  }
  const paint = (c: string) => {
    t.setColor(c);
    img?.setTint(Phaser.Display.Color.HexStringToColor(c).color);
  };
  paint(COLORS.fg);
  for (const o of img ? [t, img] : [t]) {
    o.on('pointerover', () => paint(COLORS.accent)).on('pointerout', () => paint(COLORS.fg)).on('pointerdown', onClick);
  }
  return t;
}

// Settings are remembered in localStorage as '1' / '0'.
function stored(key: string, fallback: boolean) {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v === '1';
  } catch { return fallback; }
}
function store(key: string, on: boolean) {
  try { localStorage.setItem(key, on ? '1' : '0'); } catch { /* private mode */ }
}

// Master switch (speaker button, M key): silences everything. Music and effects can also be turned off on their own.
let muted = stored('muted', false);
let music = stored('music', true);
let effects = stored('sfx', true);
export const isMuted = () => muted;
export const musicOn = () => music;
export const effectsOn = () => effects;
export function toggleMute(scene: Phaser.Scene) {
  muted = !muted;
  scene.sound.mute = muted;
  store('muted', muted);
  scene.game.events.emit('mute', muted); // keeps every sound button in sync (M key, pause menu, buttons)
  return muted;
}
export function toggleMusic(scene: Phaser.Scene) {
  music = !music;
  store('music', music);
  musicTrack(scene).setMute(!music);
  return music;
}
export function toggleEffects() {
  effects = !effects;
  store('sfx', effects);
  return effects;
}
/** The looping background music (one instance for the whole game). */
export const musicTrack = (scene: Phaser.Scene) =>
  (scene.sound.get('musica') ?? scene.sound.add('musica', { loop: true, volume: 0.5, mute: !music })) as Phaser.Sound.WebAudioSound;
/** Plays a sound effect unless effects are off. */
export function sfx(scene: Phaser.Scene, key: string, config?: Phaser.Types.Sound.SoundConfig) {
  if (effects) scene.sound.play(key, config);
}

// On-screen touch controls: shown by default on touch screens, can be forced on or off.
let touch = stored('touch', matchMedia('(pointer: coarse)').matches);
document.body.classList.toggle('touch', touch);
export const touchOn = () => touch;
export function toggleTouch(scene: Phaser.Scene) {
  touch = !touch;
  store('touch', touch);
  document.body.classList.toggle('touch', touch);
  // The controls bar changes the room left for the canvas; refresh() alone keeps the old parent size.
  scene.scale.getParentBounds();
  scene.scale.refresh();
  return touch;
}

/** Speaker button (always on screen): one tap turns music and sounds off or on, and it is remembered. */
export function soundButton(scene: Phaser.Scene, x: number, y: number, depth = 0) {
  const icon = () => iconTexture(scene, muted ? 'soundOff' : 'soundOn');
  scene.add.circle(x, y, 26, 0x000000, 0.6).setStrokeStyle(2, 0xe8a33d).setDepth(depth); // readable on any background
  const b = scene.add.image(x, y, icon()).setScale(0.85).setTint(0xf4ecd8).setDepth(depth)
    .setInteractive({ useHandCursor: true }).on('pointerdown', () => toggleMute(scene));
  const sync = () => b.setTexture(icon());
  scene.game.events.on('mute', sync);
  scene.events.once('shutdown', () => scene.game.events.off('mute', sync));
  return b;
}
