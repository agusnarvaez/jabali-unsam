import * as Phaser from 'phaser';
import { getPlayer } from '../firebase/player';
import { myRank, topScores } from '../firebase/scores';
import { COLORS, hechoKey, loadHecho, textButton, textStyle, wholeArt } from './ui';

const TOP = 10;

export class LeaderboardScene extends Phaser.Scene {
  constructor() { super('leaderboard'); }

  preload() { loadHecho(this); }

  async create() {
    const { width, height } = this.scale;
    // In honour of the real tackle: its drawing behind the table, still visible around it.
    wholeArt(this, hechoKey(this));
    this.add.rectangle(width / 2, 475, 960, 690, 0x000000, 0.6).setStrokeStyle(3, 0xe8a33d, 0.6);
    this.add.text(width / 2, 55, 'RANKING', textStyle(44, COLORS.accent)).setOrigin(0.5);
    this.add.text(width / 2, 108, 'En honor al tacle del 14/6/2018 en el Campus Miguelete', textStyle(14)).setOrigin(0.5);
    const back = () => this.scene.start('menu');
    textButton(this, width / 2, height - 60, 'VOLVER', back, 24, 'back');
    this.input.keyboard!.on('keydown-ESC', back);
    this.input.keyboard!.on('keydown-ENTER', back);

    const loading = this.add.text(width / 2, height / 2, 'Cargando...', textStyle(20)).setOrigin(0.5);
    try {
      const me = getPlayer();
      const [rows, mine] = await Promise.all([topScores(TOP), me ? myRank(me.uid) : null]);
      if (!this.scene.isActive()) return;
      loading.destroy();
      if (!rows.length) this.add.text(width / 2, height / 2, '¡Todavía nadie! Sé el primero', textStyle(20)).setOrigin(0.5);
      rows.forEach((r, i) => this.row(160 + i * 58, i + 1, r.nickname, r.best, r.level, r.uid === me?.uid, r.tag));
      if (mine && mine.rank > TOP) {
        this.add.text(width / 2, 160 + TOP * 58, '···', textStyle(20)).setOrigin(0.5);
        this.row(160 + (TOP + 1) * 58, mine.rank, mine.nickname, mine.best, mine.level, true, mine.tag);
      }
    } catch {
      loading.setText('No se pudo cargar el ranking').setColor(COLORS.danger);
    }
  }

  private row(y: number, rank: number, nick: string, best: number, level: number, mine: boolean, tag?: string) {
    const color = mine ? COLORS.accent : COLORS.fg;
    this.add.text(120, y, `${rank}.`, textStyle(22, color));
    const name = this.add.text(220, y, nick, textStyle(22, color));
    if (tag) this.add.text(name.x + name.width + 14, y + 5, tag, textStyle(13, COLORS.accent)); // school, from the UNSAM profile
    this.add.text(this.scale.width - 300, y, `${best}`, textStyle(22, color)).setOrigin(1, 0);
    this.add.text(this.scale.width - 120, y, `N${level}`, textStyle(18, color)).setOrigin(1, 0);
  }
}
