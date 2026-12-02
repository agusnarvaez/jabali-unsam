// The interaction sounds, made by code: each one is loudest right at the start, so it is heard when the thing happens.
export const SOUND_RATE = 22050;

/** One note: pitch (Hz) sliding from → to over `time` seconds; `noise` 0..1 mixes in hiss. */
interface Note { from: number; to: number; time: number; noise?: number; square?: boolean }

const SOUNDS = {
  dive: [{ from: 420, to: 160, time: 0.2, noise: 0.75 }],
  land: [{ from: 130, to: 45, time: 0.2, noise: 0.25 }],
  tackle: [{ from: 240, to: 60, time: 0.16, noise: 0.4, square: true }],
  trap: [{ from: 320, to: 200, time: 0.05, square: true }, { from: 480, to: 420, time: 0.07, square: true }],
  snap: [{ from: 1200, to: 300, time: 0.09, noise: 0.5, square: true }],
  hit: [{ from: 180, to: 50, time: 0.32, noise: 0.35, square: true }],
  windup: [{ from: 75, to: 130, time: 0.35, noise: 0.15, square: true }],
  alarm: [440, 330, 440, 330].map((f) => ({ from: f, to: f, time: 0.12, square: true })),
  pick: [523, 659, 784].map((f) => ({ from: f, to: f, time: 0.07, square: true })),
  score: [988, 1319].map((f) => ({ from: f, to: f, time: 0.06, square: true })),
  clear: [523, 659, 784, 1047].map((f) => ({ from: f, to: f, time: 0.11, square: true })),
  deny: [{ from: 140, to: 110, time: 0.12, square: true }],
  click: [{ from: 660, to: 620, time: 0.04, square: true }],
} satisfies Record<string, Note[]>;
export type SoundName = keyof typeof SOUNDS;
export const SOUND_NAMES = Object.keys(SOUNDS) as SoundName[];

/** The samples (-1..1) of a sound. */
export function soundSamples(name: SoundName): Float32Array<ArrayBuffer> {
  const notes: Note[] = SOUNDS[name];
  const out = new Float32Array(notes.reduce((n, note) => n + Math.floor(note.time * SOUND_RATE), 0));
  let at = 0;
  for (const { from, to, time, noise = 0, square } of notes) {
    const n = Math.floor(time * SOUND_RATE);
    let turns = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      turns += (from + (to - from) * t) / SOUND_RATE;
      const wave = Math.sin(turns * Math.PI * 2);
      const tone = square ? Math.sign(wave) * 0.5 : wave;
      const attack = Math.min(1, i / (SOUND_RATE * 0.003)); // 3 ms: no click at the start, no delay either
      out[at++] = (tone * (1 - noise) + (Math.random() * 2 - 1) * noise) * attack * (1 - t) ** 1.5;
    }
  }
  return out;
}
