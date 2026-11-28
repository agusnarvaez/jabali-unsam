import * as Phaser from 'phaser';

// Monochrome 8×8 pixel icons for the menu and CONFIGURACIÓN. Drawn white with a black outline, then tinted with the
// colour of their label (it changes when selected).
const ICONS = {
  play: ['..#.....', '..##....', '..###...', '..####..', '..####..', '..###...', '..##....', '..#.....'],
  help: ['..####..', '.##..##.', '.....##.', '....##..', '...##...', '...##...', '........', '...##...'],
  trophy: ['########', '#.####.#', '#.####.#', '.######.', '..####..', '...##...', '..####..', '.######.'],
  user: ['...##...', '..####..', '..####..', '...##...', '........', '.######.', '########', '########'],
  logout: ['####....', '#..#....', '#..#..#.', '#..#####', '#..#..#.', '#..#....', '#..#....', '####....'],
  gear: ['...##...', '.######.', '.##..##.', '###..###', '###..###', '.##..##.', '.######.', '...##...'],
  pencil: ['......##', '.....###', '....###.', '...###..', '..###...', '.###....', '##......', '#.......'],
  soundOn: ['...#....', '..##.#..', '####..#.', '####..#.', '####..#.', '####..#.', '..##.#..', '...#....'],
  soundOff: ['...#....', '..##....', '####.#.#', '####..#.', '####.#.#', '####....', '..##....', '...#....'],
  music: ['..######', '..#....#', '..#....#', '..#....#', '..#....#', '.##...##', '###..###', '.#....#.'],
  burst: ['#..#..#.', '.#.#.#..', '..###...', '#######.', '..###...', '.#.#.#..', '#..#..#.', '........'],
  fullscreen: ['###..###', '#......#', '#......#', '........', '........', '#......#', '#......#', '###..###'],
  dpad: ['..####..', '..#..#..', '###..###', '#......#', '#......#', '###..###', '..#..#..', '..####..'],
  back: ['...#....', '..##....', '.#######', '########', '.#######', '..##....', '...#....', '........'],
} satisfies Record<string, string[]>;
export type Icon = keyof typeof ICONS;

const S = 4; // screen pixels per icon pixel

/** Texture key of an icon; the texture is drawn the first time it is asked for. */
export function iconTexture(scene: Phaser.Scene, name: Icon) {
  const key = `icon-${name}`;
  if (scene.textures.exists(key)) return key;
  const g = scene.make.graphics({}, false);
  for (const [color, grow] of [[0x000000, 2], [0xffffff, 0]] as const) {
    ICONS[name].forEach((row, y) => [...row].forEach((c, x) => {
      if (c === '#') g.fillStyle(color).fillRect(2 + x * S - grow, 2 + y * S - grow, S + 2 * grow, S + 2 * grow);
    }));
  }
  g.generateTexture(key, 8 * S + 4, 8 * S + 4);
  g.destroy();
  return key;
}
