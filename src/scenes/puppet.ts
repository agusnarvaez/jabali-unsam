import * as Phaser from 'phaser';
import { CELL } from '../config';
import { stride } from '../logic/gait';

/**
 * Cut-out puppets, one per view (side, front, back; side is the fallback). Each piece: texture (art/<sheet>.png cut by
 * scripts/import-art.mjs, loaded at 1/4 scale), its pivot (fraction of its size), where that pivot sits (sheet pixels
 * from the parent's pivot, or from the feet for the top-level pieces) and what drives it (see `posePuppet`).
 * `kids` hang from their parent's joint and turn with it (calf from the knee, head from the neck).
 * Top-level pieces are listed back to front; kids are drawn over their parent unless `back`.
 */
export type View = 'side' | 'front' | 'back';
type Drive = 'body' | 'head' | 'tail' | 'hip' | 'knee' | 'shoulder' | 'elbow' | 'hold' | 'flag'; // hold: an arm carrying something, still
type V2 = [number, number];
export interface RigPart {
  tex: string; o: V2; at: V2; drive: Drive;
  phase?: number; // which half of the stride (0 or 0.5); kids follow their parent
  far?: boolean; // the limb on the other side: same drawing, darker
  flip?: boolean; // mirrored
  back?: boolean; // drawn behind its parent (the tail behind the body)
  size?: V2; // stretch: the front-view limbs came drawn smaller than the rest
  kids?: RigPart[];
}
export interface Rig { parts: RigPart[]; scale: number }
const piece = (tex: string, o: V2, at: V2, drive: Drive, more: Partial<RigPart> = {}): RigPart => ({ tex, o, at, drive, ...more });
/** Side view: the limb on the far side, same drawing a bit behind, half a stride later. */
const far = (p: RigPart, dx: number): RigPart => ({ ...p, at: [p.at[0] + dx, p.at[1]], phase: (p.phase ?? 0) + 0.5, far: true });
/** Front and back views: the limb on the other side, mirrored, half a stride later. */
const mirror = (p: RigPart, phase = (p.phase ?? 0) + 0.5): RigPart => {
  const flip = (q: RigPart): RigPart => ({ ...q, flip: !q.flip, o: [1 - q.o[0], q.o[1]], at: [-q.at[0], q.at[1]], kids: q.kids?.map(flip) });
  return { ...flip(p), phase };
};
// Guard: thigh + calf and upper arm + forearm; the joints are the round knobs at the ends of each piece.
const gLimb = (upper: string, lower: string, drive: 'hip' | 'shoulder', at: V2, joint: V2, o: V2, lo: V2, size?: V2) =>
  piece(upper, o, at, drive, { size, phase: drive === 'hip' ? 0 : 0.5, kids: [piece(lower, lo, joint, drive === 'hip' ? 'knee' : 'elbow')] });
const G_SIDE = {
  leg: gLimb('guardia-lado-1', 'guardia-lado-5', 'hip', [0, -826], [-19, 355], [0.517, 0.136], [0.407, 0.112]),
  arm: gLimb('guardia-lado-2', 'guardia-lado-4', 'shoulder', [-72, -1251], [-19, 233], [0.558, 0.167], [0.49, 0.138]),
};
const G_FRONT = {
  leg: gLimb('guardia-frente-4', 'guardia-frente-5', 'hip', [-90, -790], [-5, 212], [0.531, 0.147], [0.474, 0.189], [1.45, 1.85]),
  arm: gLimb('guardia-frente-0', 'guardia-frente-2', 'shoulder', [-205, -1186], [-23, 173], [0.55, 0.15], [0.455, 0.135], [1.3, 1.3]),
};
const G_BACK = {
  leg: gLimb('guardia-espaldas-1', 'guardia-espaldas-5', 'hip', [-83, -836], [-5, 358], [0.5, 0.11], [0.5, 0.099]),
  arm: gLimb('guardia-espaldas-2', 'guardia-espaldas-4', 'shoulder', [-192, -1283], [-9, 235], [0.529, 0.15], [0.48, 0.118]),
};
// Boar legs in two pieces (art/jabali-patas.png): upper leg + lower leg with the hoof, drawn big, shrunk to fit.
const J_SIDE = {
  rear: piece('jabali-patas-1', [0.672, 0.113], [-119, -254], 'hip', { size: [0.4, 0.34], kids: [piece('jabali-patas-3', [0.485, 0.128], [-92, 391], 'knee')] }),
  front: piece('jabali-patas-0', [0.625, 0.125], [155, -254], 'hip', { phase: 0.5, size: [0.42, 0.36], kids: [piece('jabali-patas-2', [0.551, 0.124], [-28, 333], 'knee')] }),
};
const J_BACK = piece('jabali-espaldas-3', [0.54, 0.15], [-118, -250], 'hip', { size: [0.4, 0.4], kids: [piece('jabali-espaldas-4', [0.522, 0.15], [-29, 317], 'knee')] });
const J_FRONT = piece('jabali-frente-2', [0.5, 0.12], [-165, -260], 'hip', { size: [0.6, 0.4], kids: [piece('jabali-frente-3', [0.5, 0.1], [0, 273], 'knee')] });
const R_SIDE = { rear: piece('rata-lado-3', [0.62, 0.25], [-109, -240], 'hip'), front: piece('rata-lado-4', [0.55, 0.2], [152, -217], 'hip', { phase: 0.5 }) };
const R_FRONT = piece('rata-frente-3', [0.5, 0.15], [-115, -218], 'hip', { size: [0.7, 0.7] });
const R_BACK = piece('rata-espaldas-3', [0.5, 0.2], [-116, -203], 'hip', { size: [0.7, 0.7] });
export const RIGS: Record<'guardia' | 'jabali' | 'rata', Partial<Record<View, Rig>> & { side: Rig }> = {
  guardia: { // each arm swings with the opposite leg
    side: {
      scale: (CELL * 1.5) / (1789 / 4),
      parts: [far(G_SIDE.arm, -31), far(G_SIDE.leg, -20),
        piece('guardia-lado-3', [0.483, 0.885], [0, -826], 'body', { kids: [piece('guardia-lado-0', [0.459, 0.871], [-25, -525], 'head')] }),
        G_SIDE.leg, G_SIDE.arm],
    },
    front: {
      scale: (CELL * 1.5) / (1693 / 4),
      parts: [G_FRONT.leg, mirror(G_FRONT.leg),
        piece('guardia-frente-3', [0.52, 0.9], [0, -790], 'body', { kids: [piece('guardia-frente-1', [0.513, 0.875], [-9, -490], 'head')] }),
        G_FRONT.arm, mirror(G_FRONT.arm)],
    },
    back: {
      scale: (CELL * 1.5) / (1828 / 4),
      parts: [G_BACK.leg, mirror(G_BACK.leg),
        piece('guardia-espaldas-3', [0.512, 0.9], [0, -836], 'body', { kids: [piece('guardia-espaldas-0', [0.498, 0.898], [2, -550], 'head')] }),
        G_BACK.arm, mirror(G_BACK.arm)],
    },
  },
  jabali: { // trot: diagonal leg pairs move together
    side: {
      scale: (CELL * 1.25) / (1040 / 4),
      parts: [far(J_SIDE.rear, 25), far(J_SIDE.front, 25),
        piece('jabali-lado-0', [0.5, 0.5], [0, -391], 'body', {
          kids: [piece('jabali-lado-1', [0.753, 0.145], [-275, -44], 'tail', { back: true }), piece('jabali-lado-2', [0.18, 0.6], [257, -44], 'head')],
        }),
        J_SIDE.rear, J_SIDE.front],
    },
    front: {
      scale: (CELL * 1.25) / (1040 / 4),
      parts: [J_FRONT, mirror(J_FRONT), piece('jabali-frente-0', [0.5, 0.5], [0, -474], 'body', { kids: [piece('jabali-frente-1', [0.5, 0.9], [0, 184], 'head')] })],
    },
    back: { // from behind the rump is nearest: the head peeks out behind it, the tail hangs in front
      scale: (CELL * 1.25) / (1040 / 4),
      parts: [J_BACK, mirror(J_BACK), piece('jabali-espaldas-0', [0.5, 0.5], [0, -503], 'body', {
        kids: [piece('jabali-espaldas-1', [0.5, 0.8], [0, -200], 'head', { back: true }), piece('jabali-espaldas-2', [0.735, 0.172], [0, 80], 'tail')],
      })],
    },
  },
  rata: {
    side: {
      scale: (CELL * 0.95) / (1117 / 4),
      parts: [far(R_SIDE.rear, 20), far(R_SIDE.front, 20),
        piece('rata-lado-0', [0.5, 0.5], [0, -376], 'body', {
          kids: [piece('rata-lado-2', [0.8, 0.1], [-244, 45], 'tail', { back: true }), piece('rata-lado-1', [0.25, 0.7], [228, -45], 'head')],
        }),
        R_SIDE.rear, R_SIDE.front],
    },
    front: {
      scale: (CELL * 0.95) / (1117 / 4),
      parts: [R_FRONT, mirror(R_FRONT), piece('rata-frente-0', [0.5, 0.5], [0, -393], 'body', { kids: [piece('rata-frente-1', [0.5, 0.85], [0, 137], 'head')] })],
    },
    back: { // from behind the rump is nearest: the head peeks out behind it, the tail hangs in front
      scale: (CELL * 0.95) / (1117 / 4),
      parts: [R_BACK, mirror(R_BACK), piece('rata-espaldas-0', [0.5, 0.5], [0, -402], 'body', {
        kids: [piece('rata-espaldas-1', [0.5, 0.85], [0, -199], 'head', { back: true }), piece('rata-espaldas-2', [0.8, 0.15], [0, 199], 'tail')],
      })],
    },
  },
};

/**
 * A militant of a march (art/militante-*.png): one body, three faces (0–2), carrying a flag (art/marcha-cosas.png:
 * 0 Argentina, 1 red) or a bombo (2) or nothing. The raised hand holds a stick; the flag's pole goes over it.
 */
export function militante(face: number, item?: 0 | 1 | 2): Partial<Record<View, Rig>> & { side: Rig } {
  const flag = (at: V2): RigPart[] => (item === 0 || item === 1 ? [piece(`marcha-${item}`, [0.17, 0.75], at, 'flag', { size: [1.3, 1.3] })] : []);
  const bombo = (at: V2, back: boolean): RigPart[] => (item === 2 ? [piece('marcha-2', [0.5, 0.5], at, 'hold', { size: [0.55, 0.55], back })] : []);
  interface Fit { torso: V2; neck: V2; hip: V2; knee: V2; thigh: V2; calf: V2; shoulder: V2; elbow: V2; arm: V2; fore: V2; fist: V2; drum: V2 }
  const view = (sheet: string, faces: V2[], o: Fit, height: number, sideOn: boolean): Rig => {
    const leg = piece(`${sheet}-6`, o.thigh, o.hip, 'hip', { kids: [piece(`${sheet}-7`, o.calf, o.knee, 'knee')] });
    const arm = (withFlag: boolean) => piece(`${sheet}-4`, o.arm, o.shoulder, 'hold', {
      kids: [piece(`${sheet}-5`, o.fore, o.elbow, 'hold', { kids: withFlag ? flag(o.fist) : [] })],
    });
    const torso = piece(`${sheet}-3`, o.torso, [0, o.hip[1]], 'body', {
      kids: [...bombo(o.drum, sheet.endsWith('espaldas')), piece(`${sheet}-${face}`, faces[face], o.neck, 'head')],
    });
    const parts = sideOn
      ? [far(arm(false), -30), far(leg, -20), torso, leg, arm(true)]
      : [{ ...leg, at: [-o.hip[0], o.hip[1]] as V2 }, mirror({ ...leg, at: [-o.hip[0], o.hip[1]] as V2 }), torso, arm(true), mirror(arm(false), 0)];
    return { scale: (CELL * 1.35) / (height / 4), parts };
  };
  return {
    side: view('militante-lado', [[0.45, 0.9], [0.37, 0.95], [0.5, 0.95]], {
      torso: [0.6, 0.92], neck: [15, -401], hip: [0, -628], thigh: [0.687, 0.132], knee: [-70, 266], calf: [0.545, 0.113],
      shoulder: [8, -954], arm: [0.67, 0.125], elbow: [-15, 267], fore: [0.09, 0.43], fist: [207, 8], drum: [130, -210],
    }, 1443, true),
    front: view('militante-frente', [[0.5, 0.85], [0.54, 0.93], [0.52, 0.93]], {
      torso: [0.52, 0.9], neck: [16, -395], hip: [58, -704], thigh: [0.564, 0.114], knee: [-26, 289], calf: [0.503, 0.102],
      shoulder: [165, -1024], arm: [0.569, 0.119], elbow: [5, 282], fore: [0.12, 0.46], fist: [172, 0], drum: [0, -200],
    }, 1490, false),
    back: view('militante-espaldas', [[0.55, 0.88], [0.53, 0.95], [0.5, 0.95]], {
      torso: [0.51, 0.9], neck: [3, -405], hip: [50, -689], thigh: [0.511, 0.13], knee: [-6, 273], calf: [0.482, 0.114],
      shoulder: [155, -1019], arm: [0.588, 0.131], elbow: [-36, 276], fore: [0.12, 0.47], fist: [173, -9], drum: [0, -200],
    }, 1500, false),
  };
}

export interface Joint { part: RigPart; c: Phaser.GameObjects.Container; img: Phaser.GameObjects.Image; y0: number; phase: number; far: boolean; sx: number; sy: number }
export interface Puppet { root: Phaser.GameObjects.Container; joints: Joint[]; knees: boolean }

/** Darker version of a tint, for the limbs on the far side. */
export const shade = (c: number, f = 0.72) => ((((c >> 16) & 255) * f) << 16) | ((((c >> 8) & 255) * f) << 8) | ((c & 255) * f);

/** Builds one view of a character, hidden. Each piece sits in a container at its pivot, so its kids ride on its joint. */
export function buildPuppet(scene: Phaser.Scene, rig: Rig): Puppet {
  const root = scene.add.container(0, 0).setScale(rig.scale).setVisible(false);
  const joints: Joint[] = [];
  const add = (part: RigPart, parent: Phaser.GameObjects.Container, phase: number, isFar: boolean) => {
    const img = scene.add.image(0, 0, part.tex).setOrigin(...part.o).setFlipX(!!part.flip);
    const [sx, sy] = part.size ?? [1, 1];
    const c = scene.add.container(part.at[0] / 4, part.at[1] / 4, [img]).setScale(sx, sy);
    if (part.back) parent.addAt(c, 0);
    else parent.add(c);
    const j = { part, c, img, y0: c.y, phase: part.phase ?? phase, far: part.far ?? isFar, sx, sy };
    joints.push(j);
    for (const kid of part.kids ?? []) add(kid, c, j.phase, j.far);
  };
  for (const part of rig.parts) add(part, root, 0, false);
  return { root, joints, knees: joints.some((j) => j.part.drive === 'knee') };
}

/**
 * Puts a puppet in its pose at stride position u. Side-on, limbs turn at their joints; seen from the front or the
 * back they swing toward or away from the camera, so they shorten instead (a lifted knee looks short).
 * swing scales the stride, crouch (0..1) bends the knees.
 */
export function posePuppet(p: Puppet, view: View, u: number, swing: number, head: number, crouch: number, now: number) {
  const lift = -stride(u).bob * Math.min(swing, 1.2) * 5; // all but the legs ride on the hips
  const bend = Math.min(swing, 1.2);
  const run = Math.min(1, Math.max(0, (swing - 0.5) * 2)); // at full speed the arms pump: wider swing, elbows bent
  const flat = view !== 'side';
  for (const { part, c, y0, phase, sx, sy } of p.joints) {
    const s = stride(u + phase);
    let deg = 0;
    if (part.drive === 'head') { // side-on it nods; facing the camera it dips instead of tilting
      if (flat) c.setRotation(head * 0.15).setY(y0 + head * 60);
      else c.setRotation(head);
    }
    if (part.drive === 'tail') deg = Math.sin(now * 9) * (10 + 12 * swing);
    if (part.drive === 'flag') deg = Math.sin(now * 5 + phase * 9) * 6; // flaps as they walk
    if (part.drive === 'hip') deg = -s.hip * swing - (part.kids ? crouch * 35 : 0); // forward is anticlockwise
    if (part.drive === 'knee') deg = s.knee * bend * 1.3 + crouch * 70; // a bit more than real, so the knee reads at this size
    if (part.drive === 'shoulder') deg = -s.hip * swing * (0.8 + 0.9 * run);
    if (part.drive === 'elbow') deg = -(10 + Math.max(0, s.hip) * 0.8) * bend - 65 * run;
    if (c.parentContainer === p.root && part.drive !== 'hip') c.y = y0 + lift;
    if (part.drive === 'head' || part.drive === 'body') continue;
    if (!flat || part.drive === 'tail' || part.drive === 'flag') c.setAngle(deg);
    else c.setAngle(deg * 0.1).setScale(sx, sy * (1 - Math.min(0.4, Math.abs(deg) / 160)));
  }
}
