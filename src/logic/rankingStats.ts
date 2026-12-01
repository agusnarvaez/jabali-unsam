// The ranking by school and by career, from every player's best run (scores/{uid} with its tag and career).

export interface ScoreLike { nickname: string; best: number; tag?: string; career?: string }
export interface GroupStats { key: string; total: number; avg: number; players: number; champion: { nickname: string; best: number } }

/** Groups the runs (only those with the group set), biggest total first: the copa de escuelas. */
function groupBy(rows: ScoreLike[], key: (r: ScoreLike) => string | undefined): GroupStats[] {
  const groups = new Map<string, ScoreLike[]>();
  for (const r of rows) {
    const k = key(r);
    if (k) groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  return [...groups].map(([k, rs]) => {
    const total = rs.reduce((sum, r) => sum + r.best, 0);
    const champion = rs.reduce((a, b) => (b.best > a.best ? b : a));
    return { key: k, total, avg: Math.round(total / rs.length), players: rs.length, champion: { nickname: champion.nickname, best: champion.best } };
  }).sort((a, b) => b.total - a.total || b.avg - a.avg);
}

export const bySchool = (rows: ScoreLike[]) => groupBy(rows, (r) => r.tag);
/** Careers are per school (Ing. Ambiental is in two): the key is "school/career". Posgrado and Otra are left out. */
export const byCareer = (rows: ScoreLike[]) =>
  groupBy(rows, (r) => (r.tag && r.career && r.career !== 'otra' && r.career !== 'posgrado' ? `${r.tag}/${r.career}` : undefined));
