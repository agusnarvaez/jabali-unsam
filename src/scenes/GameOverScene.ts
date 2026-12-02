import * as Phaser from 'phaser';
import { firebaseEnabled } from '../firebase/config';
import { getPlayer, type Player } from '../firebase/session';
import { awardSkins, countStat, openAuth, rankFor, saveGuestScore, submitDaily, submitScore } from '../firebase/online';
import { argentinaDay } from '../logic/daily';
import { keepGuestScore } from '../logic/guestScore';
import { onControl } from '../ui/controls';
import { COLORS, hechoKey, loadHecho, textButton, textStyle, wholeArt } from './ui';

export class GameOverScene extends Phaser.Scene {
  constructor() { super('gameover'); }

  preload() { loadHecho(this); }

  /** `daily`: the day, when it was a run of the daily challenge, which has its own ranking. */
  create({ score, level, daily }: { score: number; level: number; daily?: number }) {
    const { width, height } = this.scale;
    // The tackle that failed, in black and white, and FALLASTE stamped on a dark band that fades in slowly.
    wholeArt(this, hechoKey(this), true);
    this.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.3);
    const band = this.add.rectangle(width / 2, 190, width, 150, 0x000000, 0.65).setAlpha(0);
    const title = this.add.text(width / 2, 190, 'FALLASTE', textStyle(76, '#d42a2a')).setOrigin(0.5).setAlpha(0).setScale(1.4);
    this.tweens.add({ targets: band, alpha: 1, duration: 500, delay: 300 });
    this.tweens.add({ targets: title, alpha: 1, scale: 1, duration: 900, delay: 300, ease: 'Cubic.easeOut' });
    this.add.text(width / 2, 320, `${score} PUNTOS`, textStyle(40, COLORS.accent)).setOrigin(0.5);
    const isDaily = daily !== undefined;
    this.add.text(width / 2, 385, `${isDaily ? 'Desafío del día: llegaste' : 'Llegaste'} al nivel ${level}`, textStyle(22)).setOrigin(0.5);
    const status = this.add.text(width / 2, 465, '', { ...textStyle(18), align: 'center' }).setOrigin(0.5);

    // Saving goes on if they leave this screen; by then there is no text to write on.
    const say = (text: string, color = COLORS.fg) => { if (status.active) status.setText(text).setColor(color); };

    // Uniforms this run wins (logic/skins.ts). Nothing to say if it can't be known now: MI CUENTA looks again.
    const award = async (p: Player, run: { best: number; level: number; daily?: boolean }) => {
      const names = await awardSkins(p, run).catch(() => []);
      if (names.length && status.active) this.add.text(width / 2, 525, `¡UNIFORME NUEVO: ${names.join(' y ')}!\nElegilo en MI CUENTA.`, { ...textStyle(16, COLORS.accent), align: 'center', lineSpacing: 8, wordWrap: { width: 900 } }).setOrigin(0.5);
    };

    const save = async (p: Player | null) => {
      if (!p?.nickname || score <= 0) return false;
      say('Guardando...');
      try {
        if (isDaily) {
          const r = await submitDaily(p, daily, score, level);
          say(!r ? 'Ese desafío ya cerró: hay uno nuevo' : r.record ? '¡TU MEJOR PUNTAJE DE HOY!' : `Tu mejor de hoy sigue siendo ${r.best}`);
          if (r) void award(p, { best: score, level, daily: true });
          return !!r;
        }
        const r = await submitScore(p, score, level);
        say(r.record ? '¡NUEVO RÉCORD PERSONAL!' : `Tu récord sigue siendo ${r.best}`);
        void award(p, { best: score, level });
        return true;
      } catch {
        say('No se pudo guardar el puntaje', COLORS.danger);
        return false;
      }
    };

    if (firebaseEnabled) countStat(getPlayer() ? 'member' : 'guest');
    if (firebaseEnabled && score > 0) {
      const p = getPlayer();
      if (p?.nickname) void save(p);
      else {
        if (!isDaily) keepGuestScore(score, level); // saved on this device until they sign in, here or later from the menu
        this.invite(score, say, award, daily, isDaily ? save : undefined);
      }
    }

    const again = () => this.scene.start('game', isDaily ? { daily: argentinaDay() } : {}); // the challenge may have changed
    textButton(this, width / 2, 600, 'JUGAR DE NUEVO', again, 28, 'retry');
    textButton(this, width / 2, 690, 'MENÚ', () => this.scene.start('menu'), 24, 'home');
    if (firebaseEnabled) textButton(this, width / 2, 770, 'RANKING', () => this.scene.start('leaderboard', { tab: isDaily ? 'hoy' : 'jugadores' }), 24, 'trophy');

    this.input.keyboard!.on('keydown-ENTER', again);
    const stop = onControl((c) => (c === 'trap' || c === 'tackle') && again());
    this.events.once('shutdown', stop);
  }

  /**
   * A guest's score is lost unless they sign in: say what it would be worth (its place in the ranking, points for their
   * school) and offer to keep it. stats counts how often the offer shows, is tapped and ends with the score saved.
   * `saveDaily` saves this run of the daily challenge; otherwise it is the best guest run kept on this device.
   */
  private invite(score: number, say: (text: string, color?: string) => void, award: (p: Player, run: { best: number; level: number }) => Promise<void>, daily?: number, saveDaily?: (p: Player) => Promise<boolean>) {
    const { width } = this.scale;
    const where = saveDaily ? 'el desafío de hoy' : 'el ranking';
    const pitch = this.add.text(width / 2, 445, `¡${score} puntos! Entrá y guardalos en ${where}`, textStyle(18, COLORS.accent)).setOrigin(0.5);
    const sub = this.add.text(width / 2, 478, saveDaily ? 'Todos juegan el mismo campus. Mañana hay otro.' : 'Con perfil UNSAM, suman para tu escuela y jugás con su uniforme.', textStyle(13)).setOrigin(0.5);
    rankFor(score, daily)
      .then((rank) => pitch.active && pitch.setText(`¡${score} puntos! Quedarías ${rank}.º en ${where}`))
      .catch(() => {}); // offline: the generic line stays
    countStat('invite');
    const btn = textButton(this, width / 2, 528, 'GUARDAR MI PUNTAJE', async () => {
      countStat('inviteTap');
      const player = await openAuth().catch(() => say('No se pudo conectar. Probá de nuevo.', COLORS.danger));
      if (!player) return;
      [btn, pitch, sub].forEach((o) => o.destroy());
      if (saveDaily) {
        if (await saveDaily(player)) countStat('inviteSaved');
        return;
      }
      say('Guardando...');
      try {
        const r = await saveGuestScore(player); // the best guest run on this device: this one or an earlier one
        if (!r) return say('Ya está guardado');
        countStat('inviteSaved');
        void award(player, { best: r.score, level: r.level });
        say(r.record ? `¡GUARDADO! ${r.score} PUNTOS EN EL RANKING` : `Tu récord sigue siendo ${r.best}`);
      } catch {
        say('No se pudo guardar: lo intentamos cuando vuelvas a entrar', COLORS.danger);
      }
    }, 24, 'user');
  }
}
