import * as Phaser from 'phaser';

export const FONT = '"Press Start 2P", monospace';
export const COLORS = { fg: '#f4ecd8', accent: '#e8a33d', danger: '#f25c54', panel: 0x1b1b24 };

export const textStyle = (size = 20, color = COLORS.fg): Phaser.Types.GameObjects.Text.TextStyle => ({
  fontFamily: FONT, fontSize: `${size}px`, color, stroke: '#000', strokeThickness: Math.max(3, size / 5),
});

/** Scales an image so it fits inside a w×h box, keeping aspect ratio. */
export function fit<T extends Phaser.GameObjects.Image>(img: T, w: number, h: number): T {
  return img.setScale(Math.min(w / img.width, h / img.height));
}

/** Clickable text that also highlights on hover. */
export function textButton(scene: Phaser.Scene, x: number, y: number, label: string, onClick: () => void, size = 24) {
  const t = scene.add.text(x, y, label, textStyle(size)).setOrigin(0.5).setInteractive({ useHandCursor: true });
  t.on('pointerover', () => t.setColor(COLORS.accent));
  t.on('pointerout', () => t.setColor(COLORS.fg));
  t.on('pointerdown', onClick);
  return t;
}

let muted = (() => {
  try { return localStorage.getItem('muted') === '1'; } catch { return false; }
})();
export const isMuted = () => muted;
export function toggleMute(scene: Phaser.Scene) {
  muted = !muted;
  scene.sound.mute = muted;
  try { localStorage.setItem('muted', muted ? '1' : '0'); } catch { /* private mode */ }
  scene.game.events.emit('mute', muted); // keeps every sound button in sync (M key, pause menu, buttons)
  return muted;
}

/** Speaker button (always on screen): one tap turns music and sounds off or on, and it is remembered. */
export function soundButton(scene: Phaser.Scene, x: number, y: number, depth = 0) {
  const icon = () => (muted ? '🔇' : '🔊');
  scene.add.circle(x, y, 26, 0x000000, 0.6).setStrokeStyle(2, 0xe8a33d).setDepth(depth); // readable on any background
  const b = scene.add.text(x, y, icon(), { fontSize: '28px' }).setOrigin(0.5).setDepth(depth)
    .setInteractive({ useHandCursor: true }).on('pointerdown', () => toggleMute(scene));
  const sync = () => b.setText(icon());
  scene.game.events.on('mute', sync);
  scene.events.once('shutdown', () => scene.game.events.off('mute', sync));
  return b;
}
