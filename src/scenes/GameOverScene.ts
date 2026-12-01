import * as Phaser from 'phaser';
import { firebaseEnabled } from '../firebase/app';
import { getPlayer, type Player } from '../firebase/player';
import { countPlay, submitScore } from '../firebase/scores';
import { openAuth } from '../ui/authDialog';
import { onControl } from '../ui/controls';
import { COLORS, hechoKey, loadHecho, textButton, textStyle, wholeArt } from './ui';

export class GameOverScene extends Phaser.Scene {
  constructor() { super('gameover'); }

  preload() { loadHecho(this); }

  create({ score, level }: { score: number; level: number }) {
    const { width, height } = this.scale;
    // The tackle that failed, in black and white, and FALLASTE stamped on a dark band that fades in slowly.
    wholeArt(this, hechoKey(this), true);
    this.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.3);
    const band = this.add.rectangle(width / 2, 190, width, 150, 0x000000, 0.65).setAlpha(0);
    const title = this.add.text(width / 2, 190, 'FALLASTE', textStyle(76, '#d42a2a')).setOrigin(0.5).setAlpha(0).setScale(1.4);
    this.tweens.add({ targets: band, alpha: 1, duration: 500, delay: 300 });
    this.tweens.add({ targets: title, alpha: 1, scale: 1, duration: 900, delay: 300, ease: 'Cubic.easeOut' });
    this.add.text(width / 2, 320, `${score} PUNTOS`, textStyle(40, COLORS.accent)).setOrigin(0.5);
    this.add.text(width / 2, 385, `Llegaste al nivel ${level}`, textStyle(22)).setOrigin(0.5);
    const status = this.add.text(width / 2, 465, '', { ...textStyle(18), align: 'center' }).setOrigin(0.5);

    const save = async (p: Player | null) => {
      if (!p?.nickname || score <= 0) return;
      status.setText('Guardando...');
      try {
        const r = await submitScore(p, score, level);
        status.setText(r.record ? '¡NUEVO RÉCORD PERSONAL!' : `Tu récord sigue siendo ${r.best}`);
      } catch {
        status.setText('No se pudo guardar el puntaje').setColor(COLORS.danger);
      }
    };

    if (firebaseEnabled) countPlay(!!getPlayer());
    if (firebaseEnabled && score > 0) {
      const p = getPlayer();
      if (p?.nickname) void save(p);
      else {
        const btn = textButton(this, width / 2, 465, 'INGRESÁ PARA GUARDAR', async () => {
          const player = await openAuth();
          if (player) { btn.destroy(); void save(player); }
        }, 22, 'user');
      }
    }

    const again = () => this.scene.start('game');
    textButton(this, width / 2, 600, 'JUGAR DE NUEVO', again, 28, 'retry');
    textButton(this, width / 2, 690, 'MENÚ', () => this.scene.start('menu'), 24, 'home');
    if (firebaseEnabled) textButton(this, width / 2, 770, 'RANKING', () => this.scene.start('leaderboard'), 24, 'trophy');

    this.input.keyboard!.on('keydown-ENTER', again);
    const stop = onControl((c) => (c === 'trap' || c === 'tackle') && again());
    this.events.once('shutdown', stop);
  }
}
