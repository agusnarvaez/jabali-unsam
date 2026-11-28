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
  home: ['...##...', '..####..', '.######.', '########', '.#....#.', '.#.##.#.', '.#.##.#.', '.######.'],
  retry: ['..####.#', '.#....##', '#....###', '#.......', '#.......', '#......#', '.#....#.', '..####..'],
  login: ['....####', '....#..#', '..#.#..#', '#####..#', '..#.#..#', '....#..#', '....#..#', '....####'],
  userPlus: ['..##....', '.####...', '.####.#.', '..##.###', '......#.', '.####...', '######..', '######..'],
  key: ['........', '.##.....', '#..#....', '#..#####', '#..#.#.#', '.##.....', '........', '........'],
  close: ['##....##', '.##..##.', '..####..', '...##...', '..####..', '.##..##.', '##....##', '........'],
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

/** The same icon for HTML, as a CSS mask: elements with data-icon="name" get it before their text (style.css). */
export function iconMask(name: Icon) {
  const d = ICONS[name].flatMap((row, y) => [...row].map((c, x) => (c === '#' ? `M${x} ${y}h1v1h-1z` : ''))).join('');
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 8 8' shape-rendering='crispEdges'><path d='${d}'/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
