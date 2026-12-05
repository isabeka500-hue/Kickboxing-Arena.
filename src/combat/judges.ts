import type { FightStat, JudgeStyle } from '../game/types';
import type { Rng } from '../game/rng';

/** Returns a 10-point-must score for one round from one judge. */
export function judgeRound(a: FightStat, b: FightStat, style: JudgeStyle, judgeBias: number, rng: Rng): [number, number] {
  const wp = 1, wl = style === 'aggressive' ? 0.9 : 0.35, wd = style === 'defensive' ? 0.9 : 0.3;
  const sc = (x: FightStat) => x.roundPts * wp + x.roundLanded * wl + x.roundDef * wd + x.knockdowns * 0 + rng.range(-0.8, 0.8) * judgeBias;
  const sa = sc(a), sb = sc(b), tot = Math.max(1, Math.abs(sa) + Math.abs(sb));
  const diff = (sa - sb) / tot;
  if (Math.abs(diff) < 0.07) return [10, 10];
  const big = Math.abs(diff) > 0.5 ? 8 : 9;
  return diff > 0 ? [10, big] : [big, 10];
}

export function decide(cards: [number, number][][]): { winner: number; decision: 'unanimous' | 'majority' | 'split' | 'draw' } {
  let a = 0, b = 0;
  for (const judge of cards) {
    const ta = judge.reduce((s, r) => s + r[0], 0), tb = judge.reduce((s, r) => s + r[1], 0);
    if (ta > tb) a++; else if (tb > ta) b++;
  }
  if (a === b) return { winner: -1, decision: 'draw' };
  const w = a > b ? 0 : 1, wv = Math.max(a, b), lv = Math.min(a, b);
  if (lv === 0) return { winner: w, decision: 'unanimous' };
  if (wv > lv && cards.length - wv - lv > 0) return { winner: w, decision: 'majority' };
  return { winner: w, decision: 'split' };
}
