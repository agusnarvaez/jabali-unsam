import * as Phaser from 'phaser';
import { getPlayer } from '../firebase/session';
import { allScores, dailyScores, type ScoreRow } from '../firebase/online';
import { byCareer, bySchool, type GroupStats } from '../logic/rankingStats';
import { SCHOOLS, careerLabel, type School } from '../logic/unsam';
import { iconTexture, schoolIcon, type Icon } from './icons';
import { COLORS, hechoKey, loadHecho, textButton, textStyle, wholeArt } from './ui';

const TOP = 10;
const TABS = [
  { key: 'jugadores', label: 'JUGADORES', icon: 'trophy' },
  { key: 'hoy', label: 'HOY', icon: 'calendar' },
  { key: 'escuelas', label: 'ESCUELAS', icon: 'EPyG' },
  { key: 'carreras', label: 'CARRERAS', icon: 'EH' },
] as const satisfies readonly { key: string; label: string; icon: Icon }[];
type Tab = (typeof TABS)[number]['key'];

const TAB_X = [-345, -115, 85, 335]; // from the centre
const LEFT = 120, RIGHT = 1005, TOP_Y = 215; // the table inside the box (82..1042 wide, 130..820 high)
const ACCENT = 0xe8a33d;

/**
 * RANKING in four tabs (arrows or a click change them): the players' best runs, today's daily challenge, the copa de escuelas (sum, average,
 * players and champion of each school) and the careers that add up the most points. Schools and careers come from
 * the UNSAM profile (tag and career in scores).
 */
export class LeaderboardScene extends Phaser.Scene {
  private rows: ScoreRow[] = [];
  private today: ScoreRow[] = []; // the daily challenge
  private tab: Tab = 'jugadores';
  private view?: Phaser.GameObjects.Container;
  private underline?: Phaser.GameObjects.Rectangle;
  private tabButtons: Phaser.GameObjects.Text[] = [];

  constructor() { super('leaderboard'); }

  preload() { loadHecho(this); }

  async create({ tab = 'jugadores' }: { tab?: Tab }) {
    const { width, height } = this.scale;
    this.tab = tab;
    this.tabButtons = [];
    // In honour of the real tackle: its drawing behind the table, still visible around it.
    wholeArt(this, hechoKey(this));
    this.add.rectangle(width / 2, 475, 960, 690, 0x000000, 0.6).setStrokeStyle(3, ACCENT, 0.6);
    this.add.text(width / 2, 55, 'RANKING', textStyle(44, COLORS.accent)).setOrigin(0.5);
    this.add.text(width / 2, 100, 'En honor al tacle del 14/6/2018 en el Campus Miguelete', textStyle(14)).setOrigin(0.5);
    TABS.forEach((t, i) => this.tabButtons.push(textButton(this, width / 2 + TAB_X[i], 165, t.label, () => this.show(t.key), 18, t.icon)));
    this.underline = this.add.rectangle(0, 188, 0, 5, ACCENT);
    const back = () => this.scene.start('menu');
    textButton(this, width / 2, height - 60, 'VOLVER', back, 24, 'back');
    const kb = this.input.keyboard!;
    kb.on('keydown-ESC', back);
    kb.on('keydown-ENTER', back);
    const step = (d: number) => this.show(TABS[(TABS.findIndex((t) => t.key === this.tab) + d + TABS.length) % TABS.length].key);
    kb.on('keydown-LEFT', () => step(-1));
    kb.on('keydown-RIGHT', () => step(1));

    const loading = this.add.text(width / 2, height / 2, 'Cargando...', textStyle(20)).setOrigin(0.5);
    try {
      // ponytail: reads every score per visit; an aggregated doc (or a Cloud Function) if the players reach thousands
      const [rows, today] = await Promise.all([allScores(), dailyScores()]);
      this.rows = rows.sort((a, b) => b.best - a.best);
      this.today = today;
      if (!this.scene.isActive()) return;
      loading.destroy();
      this.show(this.tab);
    } catch {
      loading.setText('No se pudo cargar el ranking').setColor(COLORS.danger);
    }
  }

  private show(tab: Tab) {
    this.tab = tab;
    const b = this.tabButtons[TABS.findIndex((t) => t.key === tab)];
    const icon = b.getData('icon') as Phaser.GameObjects.Image | undefined;
    const left = icon ? icon.x - icon.displayWidth / 2 : b.x - b.width / 2;
    this.underline!.setPosition((left + b.x + b.width / 2) / 2, 188).setSize(b.x + b.width / 2 - left, 5).setOrigin(0.5);
    this.view?.destroy();
    this.view = this.add.container(0, 0);
    if (tab === 'hoy') return this.challenge();
    if (!this.rows.length) return void this.view.add(this.center('¡Todavía nadie! Sé el primero'));
    if (tab === 'jugadores') this.players(this.rows);
    else if (tab === 'escuelas') this.schools();
    else this.careers();
  }

  private center(text: string) {
    return this.add.text(this.scale.width / 2, 470, text, { ...textStyle(18), align: 'center', wordWrap: { width: 800 } }).setOrigin(0.5);
  }

  /** The players' best runs: the top ten and, if lower, your own place. Under each name, school and career. */
  private players(rows: ScoreRow[]) {
    const me = getPlayer()?.uid;
    const mine = rows.findIndex((r) => r.uid === me);
    rows.slice(0, TOP).forEach((r, i) => this.playerRow(TOP_Y + i * 52, i + 1, r, r.uid === me));
    if (mine >= TOP) {
      this.view!.add(this.add.text(this.scale.width / 2, TOP_Y + TOP * 52 - 6, '···', textStyle(20)).setOrigin(0.5));
      this.playerRow(TOP_Y + (TOP + 1) * 52 - 20, mine + 1, rows[mine], true);
    }
  }

  private challenge() {
    if (this.today.length) this.players(this.today);
    else this.view!.add(this.center('Nadie jugó todavía el desafío de hoy.\n¡Sé el primero!'));
    if (this.today.length <= TOP) this.footnote('Desafío del día: el mismo campus para todos. Cambia a la medianoche.');
  }

  private playerRow(y: number, rank: number, r: ScoreRow, mine: boolean) {
    const color = mine ? COLORS.accent : COLORS.fg;
    const add = <T extends Phaser.GameObjects.GameObject>(o: T) => (this.view!.add(o), o);
    add(this.add.text(LEFT, y, `${rank}.`, textStyle(20, color)));
    add(this.add.text(200, y - 4, r.nickname, textStyle(20, color)));
    if (r.tag) {
      add(this.add.image(209, y + 27, iconTexture(this, schoolIcon(r.tag))).setScale(0.45).setTint(ACCENT));
      const career = careerLabel(r.tag, r.career);
      add(this.add.text(224, y + 19, career ? `${r.tag} · ${career}` : r.tag, textStyle(12, COLORS.accent)));
    }
    add(this.add.text(RIGHT - 160, y, `${r.best}`, textStyle(20, color)).setOrigin(1, 0));
    add(this.add.text(RIGHT, y, `N${r.level}`, textStyle(16, color)).setOrigin(1, 0));
  }

  /** The copa de escuelas: bars with each school's total, then its average per player, players and champion. */
  private schools() {
    const groups = bySchool(this.rows);
    if (!groups.length) return this.noProfiles();
    const head = (x: number, text: string, origin = 0) => this.view!.add(this.add.text(x, TOP_Y - 8, text, textStyle(12, COLORS.accent)).setOrigin(origin, 0));
    head(LEFT, 'ESCUELA');
    head(560, 'PUNTOS', 1);
    head(680, 'PROM.', 1);
    head(760, 'JUG.', 1);
    head(790, 'CAMPEÓN');
    const rowH = Math.min(46, 560 / groups.length);
    groups.forEach((g, i) => {
      const y = TOP_Y + 24 + i * rowH;
      this.view!.add([
        this.add.image(LEFT + 14, y + 12, iconTexture(this, schoolIcon(g.key))).setScale(0.75).setTint(ACCENT),
        this.add.text(LEFT + 38, y + 2, g.key, textStyle(16)),
        ...this.bar(290, y + 4, 190, g.total / groups[0].total),
        this.add.text(560, y + 2, `${g.total}`, textStyle(16)).setOrigin(1, 0),
        this.add.text(680, y + 2, `${g.avg}`, textStyle(16)).setOrigin(1, 0),
        this.add.text(760, y + 2, `${g.players}`, textStyle(16)).setOrigin(1, 0),
        this.add.text(790, y + 4, g.champion.nickname, textStyle(14, COLORS.accent)),
      ]);
    });
    this.footnote(`${SCHOOLS[groups[0].key as School]} lleva la copa. PROM.: récord promedio por jugador.`);
  }

  /** The careers that add up the most points, with their players. */
  private careers() {
    const groups = byCareer(this.rows).slice(0, TOP);
    if (!groups.length) return this.noProfiles();
    groups.forEach((g: GroupStats, i) => {
      const [school, career] = g.key.split('/') as [School, string];
      const y = TOP_Y + i * 52;
      this.view!.add([
        this.add.text(LEFT, y + 4, `${i + 1}.`, textStyle(16)),
        this.add.image(LEFT + 72, y + 14, iconTexture(this, schoolIcon(school))).setScale(0.7).setTint(ACCENT),
        this.add.text(LEFT + 94, y, careerLabel(school, career) ?? career, textStyle(14)),
        this.add.text(LEFT + 94, y + 22, `${school} · ${g.players} ${g.players === 1 ? 'jugador' : 'jugadores'} · campeón ${g.champion.nickname}`, textStyle(11, COLORS.accent)),
        ...this.bar(650, y + 6, 220, g.total / groups[0].total),
        this.add.text(RIGHT, y + 4, `${g.total}`, textStyle(16)).setOrigin(1, 0),
      ]);
    });
    this.footnote('Puntos: la suma de los récords de quienes estudian o trabajan en cada carrera.');
  }

  /** A pixel bar: a dark track and the accent fill with a lighter top edge, in whole 6 px steps. */
  private bar(x: number, y: number, w: number, share: number) {
    const fill = Math.max(6, Math.round((w * share) / 6) * 6);
    return [
      this.add.rectangle(x, y, w, 18, 0x000000, 0.5).setOrigin(0).setStrokeStyle(2, 0xf4ecd8, 0.25),
      this.add.rectangle(x, y, fill, 18, ACCENT).setOrigin(0),
      this.add.rectangle(x, y, fill, 4, 0xf6c77a).setOrigin(0),
    ];
  }

  private footnote(text: string) {
    this.view!.add(this.add.text(this.scale.width / 2, 790, text, { ...textStyle(11), align: 'center', wordWrap: { width: 880 } }).setOrigin(0.5));
  }

  private noProfiles() {
    this.view!.add(this.center('Todavía nadie tiene perfil UNSAM.\nCompletalo en MI CUENTA y sumá puntos para tu escuela.'));
  }
}
