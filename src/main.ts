import * as Phaser from 'phaser';
import { COLS, CELL, ROWS } from './config';
import { BootScene } from './scenes/BootScene';
import { GameOverScene } from './scenes/GameOverScene';
import { GameScene } from './scenes/GameScene';
import { LeaderboardScene } from './scenes/LeaderboardScene';
import { MenuScene } from './scenes/MenuScene';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  backgroundColor: '#1b1b24',
  pixelArt: true,
  scale: {
    parent: 'game',
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: COLS * CELL,
    height: ROWS * CELL,
  },
  scene: [BootScene, MenuScene, GameScene, GameOverScene, LeaderboardScene],
});

// While the login dialog is open the game must not see clicks or keys typed into the form.
// Re-enable a moment after close so the closing click does not land on the canvas.
const dialog = document.querySelector<HTMLDialogElement>('#auth')!;
new MutationObserver(() => {
  const setEnabled = (on: boolean) => {
    game.input.enabled = on;
    if (game.input.keyboard) game.input.keyboard.enabled = on;
  };
  if (dialog.open) setEnabled(false);
  else setTimeout(() => !dialog.open && setEnabled(true), 300);
}).observe(dialog, { attributes: true, attributeFilter: ['open'] });

// Test hook for Playwright (read-only peek at the running scene).
if (import.meta.env.DEV) Object.assign(window, { __game: game });
