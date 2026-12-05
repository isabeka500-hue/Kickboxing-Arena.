import { MOVES } from '../src/combat/moves';
import type { FighterInit, Traits } from '../src/game/types';

const clamp = (v: unknown, a: number, b: number, d: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : d; };

/** Never trust a client's fighter: clamp every field to what the game can legitimately produce. */
export function sanitizeInit(raw: Partial<FighterInit> | undefined, name: string): FighterInit {
  const s = (raw?.stats ?? {}) as Record<string, unknown>;
  const stats = { power: clamp(s.power, 1, 10, 4), speed: clamp(s.speed, 1, 10, 4), defense: clamp(s.defense, 1, 10, 4), stamina: clamp(s.stamina, 1, 10, 4), accuracy: clamp(s.accuracy, 1, 10, 4) };
  let sum = stats.power + stats.speed + stats.defense + stats.stamina + stats.accuracy;
  if (sum > 50) { const k = 50 / sum; (Object.keys(stats) as (keyof typeof stats)[]).forEach(key => { stats[key] = Math.max(1, stats[key] * k); }); sum = 50; }
  const t = (raw?.traits ?? {}) as Record<string, unknown>; const traits: Traits = {};
  if (t.headDef !== undefined) traits.headDef = clamp(t.headDef, 0, 0.2, 0); if (t.legDef !== undefined) traits.legDef = clamp(t.legDef, 0, 0.2, 0);
  for (const k of ['kickMul', 'punchMul', 'counterMul'] as const) if (t[k] !== undefined) traits[k] = clamp(t[k], 1, 1.12, 1);
  if (t.regen !== undefined) traits.regen = clamp(t.regen, 0, 4, 0);
  const unlocked = Array.isArray(raw?.unlocked) ? (raw!.unlocked as string[]).filter(id => id in MOVES) : null;
  return { name: String(name).slice(0, 18) || 'Боец', stats, height: clamp(raw?.height, 150, 210, 180), reachMul: clamp(raw?.reachMul, 0.9, 1.15, 1), stance: raw?.stance === -1 ? -1 : 1, hp: 100, unlocked: unlocked && unlocked.length ? unlocked : null, combos: null, traits };
}

