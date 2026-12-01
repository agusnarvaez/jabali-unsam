import * as Phaser from 'phaser';
import { COLS, CELL, ROWS } from './config';
import { BootScene } from './scenes/BootScene';
import { GameOverScene } from './scenes/GameOverScene';
import { GameScene } from './scenes/GameScene';
import { LeaderboardScene } from './scenes/LeaderboardScene';
import { MenuScene } from './scenes/MenuScene';
import { iconMask, type Icon } from './scenes/icons';
import './ui/install';

// Pixel icons for the HTML buttons (see [data-icon] in style.css).
document.querySelectorAll<HTMLElement>('[data-icon]').forEach((el) => el.style.setProperty('--icon', iconMask(el.dataset.icon as Icon)));
document.documentElement.style.setProperty('--icon-spin', iconMask('retry')); // busy buttons (style.css)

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

// While a dialog (login, colaborar) is open the game must not see clicks or keys typed into the form.
// Re-enable a moment after the last one closes so the closing click does not land on the canvas.
const dialogs = [...document.querySelectorAll('dialog')];
const anyOpen = () => dialogs.some((d) => d.open);
const setEnabled = (on: boolean) => {
  game.input.enabled = on;
  if (game.input.keyboard) game.input.keyboard.enabled = on;
};
const observer = new MutationObserver(() => {
  if (anyOpen()) setEnabled(false);
  else setTimeout(() => !anyOpen() && setEnabled(true), 300);
});
dialogs.forEach((d) => observer.observe(d, { attributes: true, attributeFilter: ['open'] }));

// Test hook for Playwright (read-only peek at the running scene).
if (import.meta.env.DEV) Object.assign(window, { __game: game });
