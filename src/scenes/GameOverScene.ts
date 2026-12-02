import * as Phaser from 'phaser';
import { firebaseEnabled } from '../firebase/app';
import { getPlayer, type Player } from '../firebase/player';
import { countStat, rankFor, saveGuestScore, submitScore } from '../firebase/scores';
import { keepGuestScore } from '../logic/guestScore';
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
      if (!p?.nickname || score <= 0) return false;
      status.setText('Guardando...');
      try {
        const r = await submitScore(p, score, level);
        status.setText(r.record ? '¡NUEVO RÉCORD PERSONAL!' : `Tu récord sigue siendo ${r.best}`);
        return true;
      } catch {
        status.setText('No se pudo guardar el puntaje').setColor(COLORS.danger);
        return false;
      }
    };

    if (firebaseEnabled) countStat(getPlayer() ? 'member' : 'guest');
    if (firebaseEnabled && score > 0) {
      const p = getPlayer();
      if (p?.nickname) void save(p);
      else {
        keepGuestScore(score, level); // saved on this device until they sign in, here or later from the menu
        this.invite(score, status);
      }
    }

    const again = () => this.scene.start('game');
    textButton(this, width / 2, 600, 'JUGAR DE NUEVO', again, 28, 'retry');
    textButton(this, width / 2, 690, 'MENÚ', () => this.scene.start('menu'), 24, 'home');
    if (firebaseEnabled) textButton(this, width / 2, 770, 'RANKING', () => this.scene.start('leaderboard', { tab: 'jugadores' }), 24, 'trophy');

    this.input.keyboard!.on('keydown-ENTER', again);
    const stop = onControl((c) => (c === 'trap' || c === 'tackle') && again());
    this.events.once('shutdown', stop);
  }

  /**
   * A guest's score is lost unless they sign in: say what it would be worth (its place in the ranking, points for their
   * school) and offer to keep it. stats counts how often the offer shows, is tapped and ends with the score saved.
   */
  private invite(score: number, status: Phaser.GameObjects.Text) {
    const { width } = this.scale;
    const pitch = this.add.text(width / 2, 445, `¡${score} puntos! Entrá y guardalos en el ranking`, textStyle(18, COLORS.accent)).setOrigin(0.5);
    const sub = this.add.text(width / 2, 478, 'Un toque con Google. Con tu perfil UNSAM, también suman para tu escuela.', textStyle(13)).setOrigin(0.5);
    rankFor(score)
      .then((rank) => pitch.active && pitch.setText(`¡${score} puntos! Quedarías ${rank}.º en el ranking`))
      .catch(() => {}); // offline: the generic line stays
    countStat('invite');
    const btn = textButton(this, width / 2, 528, 'GUARDAR MI PUNTAJE', async () => {
      countStat('inviteTap');
      const player = await openAuth();
      if (!player) return;
      [btn, pitch, sub].forEach((o) => o.destroy());
      status.setText('Guardando...');
      try {
        const r = await saveGuestScore(player); // the best guest run on this device: this one or an earlier one
        if (!r) return void status.setText('Ya está guardado');
        countStat('inviteSaved');
        status.setText(r.record ? `¡GUARDADO! ${r.score} PUNTOS EN EL RANKING` : `Tu récord sigue siendo ${r.best}`);
      } catch {
        status.setText('No se pudo guardar: lo intentamos cuando vuelvas a entrar').setColor(COLORS.danger);
      }
    }, 24, 'user');
  }
}
