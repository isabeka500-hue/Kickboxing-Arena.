import { ACTION_BY_ID } from './actions';

export interface ComboDef {
  id: string; name: string; seq: string[]; maxGap: number; bonus: number;
  unlock: number; maxDist: number; stamina: number; stance: 0 | 1 | -1; hint: string;
}
const C = (id: string, name: string, seq: string[], unlock: number, o: Partial<ComboDef> = {}): ComboDef => ({
  id, name, seq, maxGap: 0.85, bonus: 1.15 + 0.12 * (seq.length - 2), unlock, maxDist: 2.1, stamina: 0, stance: 0, hint: '', ...o,
});

/** Sequences are button aliases (L_straight ...), so a combo works the same in either stance. */
export const COMBOS: ComboDef[] = [
  C('c1', 'Комбо 1: Три удара', ['L_straight', 'R_straight', 'L_hook'], 1, { hint: 'Левый прямой, правый прямой, левый боковой.' }),
  C('c2', 'Комбо 2: Серия с ногой', ['L_straight', 'R_straight', 'R_mid'], 1, { hint: 'Два прямых и Middle Kick правой.' }),
  C('c3', 'Комбо 3: Снизу вверх', ['L_hook', 'uppercut', 'R_low'], 2, { stamina: 20 }),
  C('c4', 'Комбо 4: Колено', ['L_straight', 'R_hook', 'knee'], 2, { maxDist: 1.5 }),
  C('c5', 'Комбо 5: Нога между руками', ['L_straight', 'R_mid', 'R_straight'], 2),
  C('classic', 'Классика', ['L_straight', 'R_straight'], 1, { hint: 'Джеб и прямой — основа основ.' }),
  C('bodyhead', 'Корпус — голова', ['body', 'R_hook'], 1),
  C('lowline', 'Разрыв линии', ['L_straight', 'R_straight', 'L_low'], 2),
  C('windmill', 'Мельница', ['L_hook', 'R_hook', 'uppercut'], 3, { stamina: 20 }),
  C('finisher', 'Апперкот-финиш', ['body', 'L_hook', 'uppercut'], 3, { stamina: 25 }),
  C('torso', 'Прямой и в корпус', ['R_straight', 'R_mid'], 1),
  C('headlegs', 'Голова — ноги', ['L_straight', 'R_low', 'high'], 4, { stamina: 25 }),
  C('thaiwave', 'Тайский натиск', ['R_low', 'R_low', 'high'], 4, { stamina: 30 }),
  C('kneecross', 'Колено после прямого', ['R_straight', 'knee'], 3, { maxDist: 1.4 }),
  C('thunder', 'Гром', ['R_hook', 'L_mid'], 4, { stamina: 25 }),
  C('legsmix', 'Левая-правая', ['L_mid', 'R_mid'], 3, { stamina: 20 }),
  C('ringking', 'Король ринга', ['L_straight', 'R_straight', 'R_hook', 'uppercut', 'high'], 8, { stamina: 45, maxGap: 0.95 }),
];
export const COMBO_BY_ID: Record<string, ComboDef> = Object.fromEntries(COMBOS.map(c => [c.id, c]));
for (const c of COMBOS) for (const s of c.seq) if (!ACTION_BY_ID[s]) throw new Error('combo uses unknown technique ' + s);

export interface HistItem { id: string; t: number }

/** Finds the longest combo completed by the tail of history. known === null means everything is known. */
export function matchCombo(hist: HistItem[], known: Set<string> | null, dist: number, stam: number, stance: number): { combo: ComboDef; rating: 'S' | 'A' | 'B' | 'C'; mult: number } | null {
  let best: ComboDef | null = null, bestQ = 9;
  for (const c of COMBOS) {
    if (known && !known.has(c.id)) continue;
    const n = c.seq.length; if (hist.length < n) continue;
    if (best && n < best.seq.length) continue;
    if (dist > c.maxDist || stam < c.stamina) continue;
    if (c.stance !== 0 && c.stance !== stance) continue;
    let ok = true, gaps = 0;
    for (let i = 0; i < n; i++) {
      const h = hist[hist.length - n + i];
      if (h.id !== c.seq[i]) { ok = false; break; }
      if (i > 0) { const g = h.t - hist[hist.length - n + i - 1].t; if (g > c.maxGap) { ok = false; break; } gaps += g / c.maxGap; }
    }
    if (!ok) continue;
    if (!best || n > best.seq.length) { best = c; bestQ = gaps / Math.max(1, n - 1); }
  }
  if (!best) return null;
  const rating = bestQ < 0.35 ? 'S' : bestQ < 0.55 ? 'A' : bestQ < 0.8 ? 'B' : 'C';
  const k = rating === 'S' ? 1 : rating === 'A' ? 0.85 : rating === 'B' ? 0.7 : 0.55;
  return { combo: best, rating, mult: 1 + (best.bonus - 1) * k };
}

/** Completed steps of a combo according to recent history (HUD / training). */
export function comboProgress(c: ComboDef, hist: HistItem[], now: number): number {
  for (let n = Math.min(c.seq.length, hist.length); n >= 1; n--) {
    let ok = true;
    for (let i = 0; i < n; i++) {
      const h = hist[hist.length - n + i];
      if (h.id !== c.seq[i]) { ok = false; break; }
      if (i > 0 && h.t - hist[hist.length - n + i - 1].t > c.maxGap) { ok = false; break; }
    }
    if (ok && now - hist[hist.length - 1].t <= c.maxGap + 0.4) return n;
  }
  return 0;
}
