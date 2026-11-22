import * as Phaser from 'phaser';
import { firebaseEnabled } from '../firebase/app';
import { getPlayer, type Player } from '../firebase/player';
import { submitScore } from '../firebase/scores';
import { openAuth } from '../ui/authDialog';
import { onControl } from '../ui/controls';
import { COLORS, textButton, textStyle } from './ui';

export class GameOverScene extends Phaser.Scene {
  constructor() { super('gameover'); }

  create({ score, level }: { score: number; level: number }) {
    const { width, height } = this.scale;
    this.add.image(0, 0, 'fondoMenu').setOrigin(0).setDisplaySize(width, height).setTint(0x555555);
    this.add.text(width / 2, 150, 'GAME OVER', textStyle(60, COLORS.danger)).setOrigin(0.5);
    this.add.text(width / 2, 280, `${score} PUNTOS`, textStyle(40, COLORS.accent)).setOrigin(0.5);
    this.add.text(width / 2, 350, `Llegaste al nivel ${level}`, textStyle(22)).setOrigin(0.5);
    const status = this.add.text(width / 2, 450, '', { ...textStyle(18), align: 'center' }).setOrigin(0.5);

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

    if (firebaseEnabled && score > 0) {
      const p = getPlayer();
      if (p?.nickname) void save(p);
      else {
        const btn = textButton(this, width / 2, 450, 'INGRESÁ PARA GUARDAR', async () => {
          const player = await openAuth();
          if (player) { btn.destroy(); void save(player); }
        }, 22);
      }
    }

    const again = () => this.scene.start('game');
    textButton(this, width / 2, 600, 'JUGAR DE NUEVO', again, 28);
    textButton(this, width / 2, 690, 'MENÚ', () => this.scene.start('menu'), 24);
    if (firebaseEnabled) textButton(this, width / 2, 770, 'RANKING', () => this.scene.start('leaderboard'), 24);

    this.input.keyboard!.on('keydown-ENTER', again);
    const stop = onControl((c) => (c === 'trap' || c === 'tackle') && again());
    this.events.once('shutdown', stop);
  }
}
