import type { MoveType, Part } from '../game/types';

export interface MoveDef {
  id: string; name: string; type: MoveType; part: Part;
  windup: number; active: number; recover: number; // seconds
  reach: number;     // metres from the fighter's centre
  power: number;     // base damage
  accuracy: number;  // 0.6..1
  stamina: number;   // cost
  cosA: number;      // direction tolerance (cos of the allowed angle)
  knock: number;     // knockback
  stun: number;      // hit-stun applied to a victim
  lunge: number;     // forward distance travelled during the active phase
  hits: number;      // number of contact points inside the active phase
  unlock: number;    // player level needed
  poseW: string; poseA: string; poseSeq?: string[];
}
const M = (id: string, name: string, type: MoveType, part: Part, t: [number, number, number],
  reach: number, power: number, stamina: number, o: Partial<MoveDef> & { poseW: string; poseA: string }): MoveDef => ({
  id, name, type, part, windup: t[0], active: t[1], recover: t[2], reach, power, accuracy: 0.85, stamina,
  cosA: 0.88, knock: 0.3, stun: 0.25, lunge: 0.15, hits: 1, unlock: 1, ...o,
});

export const MOVES: Record<string, MoveDef> = {};
const add = (m: MoveDef) => { MOVES[m.id] = m; };

// ---------- Hands ----------
add(M('jab', 'Левый джеб', 'punch', 'head', [0.08, 0.10, 0.16], 1.15, 5, 4, { cosA: 0.94, accuracy: 0.92, knock: 0.15, stun: 0.2, poseW: 'jabW', poseA: 'jabA' }));
add(M('cross', 'Правый прямой', 'punch', 'head', [0.12, 0.10, 0.22], 1.25, 9, 7, { cosA: 0.93, knock: 0.35, stun: 0.3, lunge: 0.25, poseW: 'crossW', poseA: 'crossA' }));
add(M('lHook', 'Левый хук', 'punch', 'head', [0.14, 0.12, 0.24], 1.0, 10, 8, { cosA: 0.85, knock: 0.45, stun: 0.32, poseW: 'lHookW', poseA: 'lHookA' }));
add(M('rHook', 'Правый хук', 'punch', 'head', [0.16, 0.12, 0.28], 1.0, 13, 10, { cosA: 0.85, knock: 0.6, stun: 0.36, poseW: 'rHookW', poseA: 'rHookA' }));
add(M('lUpper', 'Левый апперкот', 'punch', 'head', [0.15, 0.10, 0.26], 0.85, 11, 9, { cosA: 0.9, knock: 0.4, stun: 0.34, poseW: 'lUpperW', poseA: 'lUpperA' }));
add(M('rUpper', 'Правый апперкот', 'punch', 'head', [0.18, 0.10, 0.30], 0.85, 14, 11, { cosA: 0.9, knock: 0.55, stun: 0.4, poseW: 'rUpperW', poseA: 'rUpperA' }));
add(M('body', 'Удар в корпус', 'punch', 'body', [0.13, 0.10, 0.24], 1.0, 8, 7, { cosA: 0.9, knock: 0.3, stun: 0.3, poseW: 'bodyW', poseA: 'bodyA' }));
add(M('counter', 'Контрудар', 'punch', 'head', [0.09, 0.10, 0.22], 1.15, 8, 6, { cosA: 0.94, accuracy: 0.95, knock: 0.3, stun: 0.3, poseW: 'crossW', poseA: 'crossA' }));
add(M('doubleJab', 'Двойной джеб', 'punch', 'head', [0.06, 0.24, 0.20], 1.15, 4.5, 8, { cosA: 0.94, hits: 2, knock: 0.12, stun: 0.18, poseW: 'jabW', poseA: 'jabA', poseSeq: ['jabA', 'jabA'], unlock: 2 }));
add(M('combination', 'Комбинированная атака', 'punch', 'head', [0.10, 0.56, 0.34], 1.2, 7.5, 20, { cosA: 0.9, hits: 3, knock: 0.3, stun: 0.25, lunge: 0.5, poseW: 'jabW', poseA: 'jabA', poseSeq: ['jabA', 'crossA', 'lHookA'], unlock: 5 }));
// ---------- Legs ----------
add(M('lowKick', 'Low Kick', 'kick', 'legs', [0.16, 0.12, 0.28], 1.3, 8, 9, { cosA: 0.85, knock: 0.3, stun: 0.3, poseW: 'lowW', poseA: 'lowA' }));
add(M('midKick', 'Middle Kick', 'kick', 'body', [0.18, 0.12, 0.30], 1.35, 11, 11, { cosA: 0.85, knock: 0.5, stun: 0.34, poseW: 'midW', poseA: 'midA' }));
add(M('highKick', 'High Kick', 'kick', 'head', [0.22, 0.14, 0.34], 1.45, 14, 14, { cosA: 0.84, knock: 0.6, stun: 0.4, poseW: 'highW', poseA: 'highA', unlock: 2 }));
add(M('roundhouse', 'Roundhouse Kick', 'kick', 'head', [0.24, 0.14, 0.38], 1.4, 16, 15, { cosA: 0.8, knock: 0.75, stun: 0.45, poseW: 'roundW', poseA: 'roundA', unlock: 3 }));
add(M('frontKick', 'Front Kick', 'kick', 'body', [0.15, 0.10, 0.26], 1.55, 7, 8, { cosA: 0.92, knock: 0.8, stun: 0.25, poseW: 'frontW', poseA: 'frontA' }));
add(M('sideKick', 'Side Kick', 'kick', 'body', [0.22, 0.12, 0.34], 1.5, 13, 12, { cosA: 0.9, knock: 0.9, stun: 0.38, poseW: 'sideW', poseA: 'sideA', unlock: 4 }));
add(M('pushKick', 'Push Kick', 'kick', 'body', [0.14, 0.10, 0.28], 1.5, 4, 7, { cosA: 0.92, accuracy: 0.9, knock: 1.3, stun: 0.12, poseW: 'pushW', poseA: 'pushA' }));
add(M('spinningBack', 'Spinning Back Kick', 'kick', 'head', [0.30, 0.12, 0.44], 1.4, 20, 20, { cosA: 0.82, accuracy: 0.78, knock: 1.0, stun: 0.5, poseW: 'spinW', poseA: 'spinA', unlock: 6 }));
add(M('knee', 'Knee Strike', 'kick', 'body', [0.14, 0.10, 0.26], 0.75, 12, 10, { cosA: 0.9, knock: 0.45, stun: 0.36, lunge: 0.25, poseW: 'kneeW', poseA: 'kneeA', unlock: 3 }));
add(M('jumpKick', 'Jumping Kick', 'kick', 'head', [0.30, 0.16, 0.48], 1.9, 18, 22, { cosA: 0.85, accuracy: 0.8, knock: 0.9, stun: 0.45, lunge: 0.9, poseW: 'jumpW', poseA: 'jumpA', unlock: 7 }));

export const PUNCH_IDS = Object.values(MOVES).filter(m => m.type === 'punch').map(m => m.id);
export const KICK_IDS = Object.values(MOVES).filter(m => m.type === 'kick').map(m => m.id);

/** Shadow-Fight style directional selection. fwd: +1 toward opponent. side: +1 stick up, -1 stick down. */
export function selectMove(kind: MoveType, fwd: number, side: number, special: boolean, afterJab: boolean): string {
  const up = side > 0.5, down = side < -0.5, f = fwd > 0.5, b = fwd < -0.5;
  if (kind === 'punch') {
    if (special) return 'combination';
    if (up) return f ? 'rHook' : 'lHook';
    if (down) return b ? 'lUpper' : f ? 'rUpper' : 'body';
    if (f) return 'cross';
    if (b) return 'counter';
    return afterJab ? 'doubleJab' : 'jab';
  }
  if (special) return 'jumpKick';
  if (up) return f ? 'sideKick' : b ? 'spinningBack' : 'highKick';
  if (down) return f ? 'frontKick' : b ? 'knee' : 'lowKick';
  if (f) return 'roundhouse';
  if (b) return 'pushKick';
  return 'midKick';
}

/** Inverse table: which input produces which move (used by the AI and the training hints). */
export const MOVE_INPUT: Record<string, { kind: MoveType; fwd: number; side: number; special: boolean }> = {};
for (const kind of ['punch', 'kick'] as MoveType[])
  for (const special of [false, true])
    for (const fwd of [0, 1, -1])
      for (const side of [0, 1, -1]) {
        const id = selectMove(kind, fwd, side, special, false);
        if (!MOVE_INPUT[id]) MOVE_INPUT[id] = { kind, fwd, side, special };
      }
MOVE_INPUT['doubleJab'] = { kind: 'punch', fwd: 0, side: 0, special: false };

export const DIR_ARROW = (id: string): string => {
  const i = MOVE_INPUT[id]; if (!i) return '';
  const a = i.side > 0 ? '↑' : i.side < 0 ? '↓' : '';
  const b = i.fwd > 0 ? '→' : i.fwd < 0 ? '←' : '';
  return (i.special ? '★' : '') + a + b;
};
