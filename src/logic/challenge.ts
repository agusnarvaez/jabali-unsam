// A challenge link: "I made 1300, beat me". Whoever shares it after losing sends ?reto=1300&de=Jose; whoever opens it
// sees the score to beat in the menu and, on losing, whether they beat it. Nothing is stored: it lives in the URL.

export interface Challenge { score: number; from: string }

const MAX_SCORE = 1_000_000;
const MAX_NAME = 20;

/** The link to send, from the page's own address (keeps path, drops any old challenge). */
export function challengeUrl(page: string, score: number, from?: string) {
  const url = new URL(page);
  url.search = '';
  url.hash = '';
  url.searchParams.set('reto', String(score));
  const name = cleanName(from);
  if (name) url.searchParams.set('de', name);
  return url.toString();
}

/** The text that goes with the link. */
export const challengeText = (score: number, level: number) =>
  `Hice ${score} puntos en Jabalí UNSAM y llegué al nivel ${level}. ¿Me ganás?`;

/** The challenge in a page's query string, or null if there is none or it is not a valid score. */
export function readChallenge(search: string): Challenge | null {
  const q = new URLSearchParams(search);
  const raw = q.get('reto');
  if (!raw || !/^\d+$/.test(raw)) return null;
  const score = Number(raw);
  if (score <= 0 || score > MAX_SCORE) return null;
  return { score, from: cleanName(q.get('de')) };
}

/** Letters, digits, spaces, dot, dash and underscore; short. Anything else is dropped. */
function cleanName(name?: string | null) {
  return (name ?? '').replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, MAX_NAME);
}
