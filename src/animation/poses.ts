/** Procedural keyframe poses. Rotations are radians [x, y, z] in joint-local space; x<0 raises a limb forward.
 *  Poses are written for an orthodox stance (left foot/hand lead) and mirrored for southpaws. */
export const JOINTS = ['hips', 'spine', 'chest', 'neck', 'head', 'uaL', 'faL', 'uaR', 'faR', 'thL', 'shnL', 'thR', 'shnR', 'ftL', 'ftR'] as const;
export type Joint = (typeof JOINTS)[number];
export const EX = ['hy', 'hx', 'hz', 'rx', 'rz', 'py', 'air'] as const;
export const NJ = JOINTS.length;
export const PLEN = NJ * 3 + EX.length;
export const J = (n: Joint) => JOINTS.indexOf(n) * 3;
export const X = (n: (typeof EX)[number]) => NJ * 3 + EX.indexOf(n);

type Src = Partial<Record<Joint, number[]>> & Partial<Record<(typeof EX)[number], number>>;

const STANCE: Src = {
  hips: [0, -0.5, 0], spine: [0.12, 0.25, 0], chest: [0.05, 0.1, 0], neck: [0.05, 0, 0], head: [0.12, 0.15, 0],
  uaL: [-0.95, 0, 0.28], faL: [-1.95, 0, 0], uaR: [-0.75, 0, -0.22], faR: [-2.15, 0, 0],
  thL: [-0.42, 0.3, 0.12], shnL: [0.5, 0, 0], thR: [0.28, 0.3, -0.08], shnR: [0.55, 0, 0],
};
const MIRROR: Record<string, Joint> = { uaL: 'uaR', uaR: 'uaL', faL: 'faR', faR: 'faL', thL: 'thR', thR: 'thL', shnL: 'shnR', shnR: 'shnL', ftL: 'ftR', ftR: 'ftL' };

function compile(src: Src, base: Src | null): Float32Array {
  const a = new Float32Array(PLEN);
  const apply = (s: Src) => {
    for (const k of Object.keys(s)) {
      const v = (s as Record<string, number | number[]>)[k];
      if ((EX as readonly string[]).includes(k)) a[X(k as (typeof EX)[number])] = v as number;
      else { const o = J(k as Joint); const arr = v as number[]; a[o] = arr[0]; a[o + 1] = arr[1]; a[o + 2] = arr[2]; }
    }
  };
  if (base) apply(base);
  apply(src);
  return a;
}
function mirror(a: Float32Array): Float32Array {
  const m = new Float32Array(PLEN);
  for (const j of JOINTS) {
    const to = J((MIRROR[j] ?? j) as Joint), from = J(j);
    m[to] = a[from]; m[to + 1] = -a[from + 1]; m[to + 2] = -a[from + 2];
  }
  for (const e of EX) { const i = X(e); m[i] = e === 'hx' || e === 'rz' ? -a[i] : a[i]; }
  return m;
}

const P: Record<string, Src> = {
  stance: {},
  // --- punches
  jabW: { uaL: [-0.7, 0, 0.3], faL: [-2.3, 0, 0], chest: [0.05, -0.1, 0] },
  jabA: { uaL: [-1.5, 0, 0.05], faL: [-0.05, 0, 0], hips: [0, -0.35, 0], spine: [0.12, 0.45, 0], head: [0.15, 0.2, 0], hz: 0.06 },
  crossW: { hips: [0, -0.8, 0], spine: [0.1, 0.3, 0], uaR: [-0.5, 0, -0.3], faR: [-2.4, 0, 0], thR: [0.35, 0.3, -0.1], shnR: [0.8, 0, 0], hz: -0.04 },
  crossA: { hips: [0, 0.05, 0], spine: [0.15, 0.4, 0], chest: [0, 0.2, 0], uaR: [-1.5, 0, -0.1], faR: [-0.05, 0, 0], thR: [0.15, 0.3, 0], shnR: [1.0, 0, 0], uaL: [-1.1, 0, 0.4], faL: [-2.2, 0, 0], hz: 0.15, head: [0.15, -0.1, 0] },
  lHookW: { hips: [0, -0.8, 0], uaL: [-0.9, 0, 1.0], faL: [-1.6, 0, 0], chest: [0, -0.25, 0] },
  lHookA: { hips: [0, 0.2, 0], spine: [0.1, 0.7, 0], uaL: [-0.35, 0, 1.4], faL: [-1.55, 0, 0], head: [0.1, 0, 0], hz: 0.08 },
  rHookW: { hips: [0, -1.0, 0], spine: [0.1, -0.1, 0], uaR: [-0.9, 0, -1.0], faR: [-1.7, 0, 0], thR: [0.35, 0.3, -0.1], shnR: [0.8, 0, 0] },
  rHookA: { hips: [0, 0.35, 0], spine: [0.1, 0.8, 0], chest: [0, 0.2, 0], uaR: [-0.35, 0, -1.45], faR: [-1.55, 0, 0], thR: [0.15, 0.3, 0], shnR: [1.0, 0, 0], hz: 0.12 },
  lUpperW: { hips: [0, -0.6, 0], spine: [0.35, -0.1, 0], uaL: [-0.35, 0, 0.2], faL: [-1.0, 0, 0], thL: [-0.8, 0.3, 0.12], shnL: [0.95, 0, 0], thR: [0.4, 0.3, -0.08], shnR: [0.9, 0, 0] },
  lUpperA: { hips: [0, -0.1, 0], spine: [-0.05, 0.35, 0], uaL: [-1.35, 0, 0.15], faL: [-2.3, 0, 0], head: [-0.1, 0, 0], thL: [-0.6, 0.3, 0.1], shnL: [0.6, 0, 0], hz: 0.1 },
  rUpperW: { hips: [0, -0.9, 0], spine: [0.4, -0.1, 0], uaR: [-0.3, 0, -0.2], faR: [-1.0, 0, 0], thL: [-0.8, 0.3, 0.12], shnL: [0.95, 0, 0], thR: [0.5, 0.3, -0.08], shnR: [1.0, 0, 0] },
  rUpperA: { hips: [0, 0.15, 0], spine: [-0.1, 0.5, 0], uaR: [-1.4, 0, -0.1], faR: [-2.4, 0, 0], thR: [0.1, 0.3, 0], shnR: [0.7, 0, 0], head: [-0.1, 0, 0], hz: 0.14 },
  bodyW: { spine: [0.5, 0, 0], uaL: [-0.6, 0, 0.3], faL: [-1.6, 0, 0], thL: [-0.9, 0.3, 0.12], shnL: [1.2, 0, 0], thR: [0.5, 0.3, -0.08], shnR: [1.1, 0, 0] },
  bodyA: { spine: [0.6, 0.35, 0], uaL: [-1.2, 0, 0.1], faL: [-0.5, 0, 0], thL: [-1.0, 0.3, 0.1], shnL: [1.3, 0, 0], thR: [0.5, 0.3, -0.08], shnR: [1.2, 0, 0], head: [0.2, 0, 0], hz: 0.1 },
  // --- kicks (rear leg unless noted)
  lowW: { hips: [0, -0.9, 0], spine: [0.1, 0.1, 0], thR: [0.4, 0.3, -0.1], shnR: [0.9, 0, 0], uaL: [-0.8, 0, 0.5], uaR: [-0.6, 0, -0.4] },
  lowA: { hips: [0, 0.4, 0], spine: [0.15, 0.55, 0], thR: [-0.95, 0.3, -0.2], shnR: [0.15, 0, 0], thL: [-0.15, 0.3, 0.12], shnL: [0.3, 0, 0], uaL: [-0.6, 0, 0.9], uaR: [-0.6, 0, -0.8] },
  midW: { hips: [0, -0.7, 0], spine: [-0.1, 0.2, 0], thR: [0.5, 0.3, -0.1], shnR: [1.3, 0, 0], thL: [-0.2, 0.3, 0.12], shnL: [0.3, 0, 0] },
  midA: { hips: [0, 0.1, 0], spine: [-0.35, 0.3, 0], thR: [-1.45, 0.3, -0.35], shnR: [0.2, 0, 0], thL: [-0.1, 0.3, 0.12], shnL: [0.25, 0, 0], uaL: [-0.7, 0, 0.8], uaR: [-0.8, 0, -0.7], rx: 0.0 },
  highW: { hips: [0, -0.7, 0], spine: [-0.15, 0.2, 0], thR: [0.5, 0.3, -0.1], shnR: [1.4, 0, 0], thL: [-0.2, 0.3, 0.12], shnL: [0.3, 0, 0] },
  highA: { hips: [0, 0.1, 0], spine: [-0.55, 0.3, 0], thR: [-2.1, 0.3, -0.45], shnR: [0.15, 0, 0], thL: [0.0, 0.3, 0.12], shnL: [0.15, 0, 0], uaL: [-0.5, 0, 0.9], uaR: [-0.5, 0, -0.9], head: [-0.1, 0, 0] },
  roundW: { hips: [0, -1.0, 0], spine: [0, 0.2, 0], thR: [0.5, 0.3, -0.2], shnR: [1.4, 0, 0], thL: [-0.2, 0.3, 0.12], shnL: [0.3, 0, 0], uaL: [-0.9, 0, 0.5] },
  roundA: { hips: [0, 0.6, 0], spine: [-0.45, 0.6, 0], thR: [-1.7, 0.3, -0.7], shnR: [0.25, 0, 0], thL: [0, 0.3, 0.12], shnL: [0.2, 0, 0], uaL: [-0.5, 0, 1.0], uaR: [-0.4, 0, -1.1] },
  frontW: { thL: [-0.5, 0.3, 0.12], shnL: [1.5, 0, 0], spine: [0, 0.2, 0] },
  frontA: { thL: [-1.55, 0.3, 0.05], shnL: [0.1, 0, 0], spine: [-0.25, 0.3, 0], thR: [0.05, 0.3, -0.08], shnR: [0.25, 0, 0], hz: 0.04 },
  sideW: { hips: [0, -1.3, 0], thL: [-0.6, 0.3, 0.12], shnL: [1.4, 0, 0], spine: [0, 0.6, 0] },
  sideA: { hips: [0, -1.35, 0], thL: [-1.4, 0.3, 0.15], shnL: [0.1, 0, 0], spine: [-0.2, 0.7, 0], thR: [0.0, 0.3, -0.08], shnR: [0.2, 0, 0], uaL: [-0.6, 0, 0.7], uaR: [-0.6, 0, -0.7] },
  pushW: { hips: [0, -0.6, 0], thR: [0.3, 0.3, -0.1], shnR: [1.4, 0, 0], spine: [0, 0.2, 0] },
  pushA: { hips: [0, -0.3, 0], thR: [-1.3, 0.3, -0.1], shnR: [0.2, 0, 0], spine: [-0.4, 0.3, 0], thL: [0.05, 0.3, 0.12], shnL: [0.2, 0, 0] },
  spinW: { hips: [0, -2.2, 0], spine: [0, -0.5, 0], head: [0.1, -0.6, 0], thR: [0.2, 0.3, -0.1], shnR: [0.6, 0, 0] },
  spinA: { hips: [0, -3.1, 0], spine: [-0.2, -0.3, 0], thR: [-1.45, 0.3, -0.1], shnR: [0.1, 0, 0], thL: [0.0, 0.3, 0.12], shnL: [0.2, 0, 0], uaL: [-0.7, 0, 0.9], uaR: [-0.7, 0, -0.9], head: [0.1, 0.3, 0] },
  kneeW: { spine: [0.1, 0, 0], uaL: [-1.2, 0, 0.3], uaR: [-1.2, 0, -0.3], faL: [-1.5, 0, 0], faR: [-1.5, 0, 0], thR: [0.3, 0.3, -0.1], shnR: [0.9, 0, 0] },
  kneeA: { spine: [0.25, 0, 0], thR: [-1.7, 0.3, -0.1], shnR: [2.0, 0, 0], uaL: [-1.0, 0, 0.2], uaR: [-1.0, 0, -0.2], faL: [-2.3, 0, 0], faR: [-2.3, 0, 0], thL: [0.0, 0.3, 0.12], shnL: [0.2, 0, 0], hz: 0.12 },
  jumpW: { hips: [0, -0.7, 0], thR: [0.5, 0.3, -0.1], shnR: [1.2, 0, 0], thL: [-0.8, 0.3, 0.12], shnL: [1.3, 0, 0], spine: [0.2, 0.2, 0] },
  jumpA: { air: 1, spine: [-0.4, 0.3, 0], thR: [-1.9, 0.3, -0.2], shnR: [0.2, 0, 0], thL: [-0.6, 0.3, 0.12], shnL: [1.0, 0, 0], uaL: [-0.6, 0, 0.9], uaR: [-0.6, 0, -0.9], hz: 0.2 },
  midLeadW: { hips: [0, -0.3, 0], spine: [-0.05, 0.2, 0], thL: [0.4, 0.3, 0.12], shnL: [1.3, 0, 0], thR: [-0.2, 0.3, -0.08], shnR: [0.3, 0, 0], uaL: [-0.8, 0, 0.5] },
  midLeadA: { hips: [0, 0.4, 0], spine: [-0.35, 0.35, 0], thL: [-1.45, 0.3, 0.35], shnL: [0.2, 0, 0], thR: [-0.1, 0.3, -0.08], shnR: [0.25, 0, 0], uaL: [-0.6, 0, 0.8], uaR: [-0.9, 0, -0.6] },
  lowLeadW: { hips: [0, -0.4, 0], spine: [0.1, 0.1, 0], thL: [0.3, 0.3, 0.12], shnL: [0.9, 0, 0], thR: [-0.2, 0.3, -0.08], shnR: [0.3, 0, 0] },
  lowLeadA: { hips: [0, 0.45, 0], spine: [0.15, 0.5, 0], thL: [-0.9, 0.3, 0.3], shnL: [0.15, 0, 0], thR: [-0.1, 0.3, -0.08], shnR: [0.3, 0, 0], uaL: [-0.6, 0, 0.8], uaR: [-0.7, 0, -0.7] },
  // --- defence
  blockHigh: { uaL: [-1.25, 0, 0.2], faL: [-2.5, 0, 0], uaR: [-1.15, 0, -0.2], faR: [-2.6, 0, 0], head: [0.3, 0.15, 0], spine: [0.3, 0.25, 0], hz: -0.05 },
  blockLow: { uaL: [-0.45, 0, 0.2], faL: [-1.9, 0, 0], uaR: [-0.5, 0, -0.2], faR: [-1.9, 0, 0], thL: [-1.15, 0.3, 0.15], shnL: [1.4, 0, 0], spine: [0.35, 0.25, 0], head: [0.25, 0.15, 0] },
  dodgeA: { spine: [0.25, 0.25, 0.0], head: [0.3, 0.15, 0], rz: 0.4, hy: -0.05 },
  dash: { spine: [0.35, 0.25, 0], rx: 0.18, hz: 0.1 },
  dashBack: { spine: [-0.15, 0.25, 0], rx: -0.1, hz: -0.1 },
  // --- reactions
  hitHead: { head: [-0.55, 0.15, 0], neck: [-0.25, 0, 0], spine: [-0.3, 0.25, 0], chest: [-0.15, 0.1, 0], uaL: [-0.4, 0, 0.6], uaR: [-0.4, 0, -0.6], faL: [-1.2, 0, 0], faR: [-1.2, 0, 0], hz: -0.12 },
  hitBody: { spine: [0.65, 0.25, 0], head: [0.35, 0.15, 0], chest: [0.2, 0.1, 0], uaL: [-0.9, 0, 0.2], uaR: [-0.9, 0, -0.1], faL: [-2.2, 0, 0], faR: [-2.3, 0, 0], hz: -0.08, hy: -0.04 },
  hitLegs: { thL: [-0.6, 0.3, 0.12], shnL: [1.2, 0, 0], thR: [0.5, 0.3, -0.08], shnR: [1.2, 0, 0], spine: [0.3, 0.25, 0], uaL: [-0.6, 0, 0.7], uaR: [-0.6, 0, -0.7], hz: -0.05 },
  stagger: { spine: [-0.3, 0.2, 0.15], head: [-0.2, 0.15, 0], uaL: [-0.3, 0, 0.9], uaR: [-0.3, 0, -0.9], faL: [-0.8, 0, 0], faR: [-0.8, 0, 0], thL: [-0.3, 0.3, 0.12], shnL: [0.4, 0, 0], thR: [-0.6, 0.3, -0.08], shnR: [0.2, 0, 0], hz: -0.1 },
  down: { rx: -1.5, py: 0.16, hips: [0, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0], neck: [-0.1, 0, 0], head: [-0.15, 0, 0], uaL: [0, 0, 0.9], faL: [-0.4, 0, 0], uaR: [0, 0, -0.9], faR: [-0.4, 0, 0], thL: [-0.45, 0, 0.25], shnL: [0.9, 0, 0], thR: [-0.2, 0, -0.25], shnR: [0.6, 0, 0] },
  ko: { rx: -1.52, py: 0.16, hips: [0, 0.2, 0], spine: [0, -0.1, 0], neck: [-0.05, 0.3, 0], head: [-0.1, 0.5, 0], uaL: [0.1, 0, 1.1], faL: [-0.2, 0, 0], uaR: [0.1, 0, -1.2], faR: [-0.1, 0, 0], thL: [-0.1, 0, 0.35], shnL: [0.3, 0, 0], thR: [0.0, 0, -0.4], shnR: [0.2, 0, 0] },
  clinch: { uaL: [-1.3, 0, 0.5], faL: [-1.2, 0, 0], uaR: [-1.3, 0, -0.5], faR: [-1.2, 0, 0], spine: [0.35, 0.25, 0], head: [0.35, 0.15, 0], hz: 0.1 },
  // --- emotes
  winArms: { uaL: [-2.9, 0, 0.5], faL: [-0.4, 0, 0], uaR: [-2.9, 0, -0.5], faR: [-0.4, 0, 0], spine: [-0.15, 0, 0], hips: [0, 0, 0], head: [-0.2, 0, 0], thL: [0, 0, 0.1], shnL: [0.1, 0, 0], thR: [0, 0, -0.1], shnR: [0.1, 0, 0] },
  winRoar: { uaL: [-1.2, 0, 1.3], faL: [-1.9, 0, 0], uaR: [-1.2, 0, -1.3], faR: [-1.9, 0, 0], spine: [-0.25, 0, 0], head: [-0.5, 0, 0], hips: [0, 0, 0], thL: [-0.2, 0, 0.3], shnL: [0.4, 0, 0], thR: [-0.2, 0, -0.3], shnR: [0.4, 0, 0] },
  winBow: { uaL: [-0.3, 0, 0.1], faL: [-1.2, 0, 0], uaR: [-0.3, 0, -0.1], faR: [-1.2, 0, 0], spine: [0.7, 0, 0], head: [0.4, 0, 0], hips: [0, 0, 0], thL: [0, 0, 0.05], shnL: [0.05, 0, 0], thR: [0, 0, -0.05], shnR: [0.05, 0, 0] },
  winKneel: { uaL: [-2.6, 0, 0.4], faL: [-0.6, 0, 0], uaR: [-0.6, 0, -0.2], faR: [-1.6, 0, 0], spine: [-0.1, 0, 0], head: [-0.5, 0, 0], hips: [0, 0, 0], thL: [-1.5, 0, 0.1], shnL: [1.6, 0, 0], thR: [0.2, 0, -0.1], shnR: [2.2, 0, 0] },
  lose: { spine: [0.6, 0, 0], head: [0.55, 0, 0], neck: [0.2, 0, 0], uaL: [0.1, 0, 0.15], faL: [-0.15, 0, 0], uaR: [0.1, 0, -0.15], faR: [-0.15, 0, 0], hips: [0, 0, 0], thL: [0, 0, 0.05], shnL: [0.1, 0, 0], thR: [0, 0, -0.05], shnR: [0.1, 0, 0] },
};

export const POSES: Record<string, [Float32Array, Float32Array]> = {};
const baseArr = compile(STANCE, null);
for (const k of Object.keys(P)) {
  const o = compile(P[k], STANCE);
  POSES[k] = [o, mirror(o)];
}
POSES.stance = [baseArr, mirror(baseArr)];
export const ease = (t: number) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
export function blendInto(out: Float32Array, a: Float32Array, b: Float32Array, t: number) {
  for (let i = 0; i < PLEN; i++) out[i] = a[i] + (b[i] - a[i]) * t;
}
