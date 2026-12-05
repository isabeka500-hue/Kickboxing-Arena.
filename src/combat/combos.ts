import { MOVES } from './moves';

export interface ComboDef {
  id: string; name: string; seq: string[]; maxGap: number; bonus: number;
  unlock: number; maxDist: number; stamina: number; stance: 0 | 1 | -1;
  hint: string;
}
const C = (id: string, name: string, seq: string[], unlock: number, o: Partial<ComboDef> = {}): ComboDef => ({
  id, name, seq, maxGap: 0.8, bonus: 1.15 + 0.12 * (seq.length - 2), unlock, maxDist: 2.1, stamina: 0, stance: 0, hint: '', ...o,
});

export const COMBOS: ComboDef[] = [
  C('classic', 'Классика', ['jab', 'cross'], 1, { hint: 'Джеб и прямой — основа основ.' }),
  C('onetwohook', 'Раз-два-хук', ['jab', 'cross', 'lHook'], 1),
  C('twinjab', 'Двойной и прямой', ['doubleJab', 'cross'], 2),
  C('bodyhead', 'Корпус-голова', ['body', 'rHook'], 2),
  C('lowline', 'Разрыв линии', ['jab', 'cross', 'lowKick'], 2),
  C('windmill', 'Мельница', ['lHook', 'rHook', 'rUpper'], 3, { stamina: 20 }),
  C('finisher', 'Апперкот-финиш', ['body', 'lUpper', 'rUpper'], 3, { stamina: 25 }),
  C('torso', 'Прямой и в корпус', ['cross', 'midKick'], 2),
  C('headlegs', 'Голова-ноги', ['jab', 'lowKick', 'highKick'], 4, { stamina: 25 }),
  C('thaiwave', 'Тайский натиск', ['lowKick', 'lowKick', 'roundhouse'], 4, { stamina: 30 }),
  C('kneecross', 'Колено после прямого', ['cross', 'knee'], 3, { maxDist: 1.4 }),
  C('turn', 'Разворот', ['jab', 'cross', 'spinningBack'], 6, { stamina: 35 }),
  C('thunder', 'Гром', ['rHook', 'roundhouse'], 5, { stamina: 25 }),
  C('tape', 'Тип-тап', ['frontKick', 'cross', 'rHook'], 4),
  C('ringking', 'Король ринга', ['doubleJab', 'rHook', 'rUpper', 'highKick'], 8, { stamina: 45, maxGap: 0.9 }),
  C('leap', 'Прыжок', ['pushKick', 'jumpKick'], 7, { maxGap: 1.1, maxDist: 2.6 }),
];
export const COMBO_BY_ID: Record<string, ComboDef> = Object.fromEntries(COMBOS.map(c => [c.id, c]));
for (const c of COMBOS) for (const s of c.seq) if (!MOVES[s]) throw new Error('combo uses unknown move ' + s);

export interface HistItem { id: string; t: number }

/** Finds a combo completed by the tail of history. known === null means everything is known. */
export function matchCombo(hist: HistItem[], known: Set<string> | null, dist: number, stam: number, stance: number): { combo: ComboDef; rating: 'S' | 'A' | 'B' | 'C'; mult: number } | null {
  let best: ComboDef | null = null, bestQ = 9;
  for (const c of COMBOS) {
    if (known && !known.has(c.id)) continue;
    const n = c.seq.length; if (hist.length < n) continue;
    if (best && c.seq.length < best.seq.length) continue;
    if (dist > c.maxDist || stam < c.stamina) continue;
    if (c.stance !== 0 && c.stance !== stance) continue;
    let ok = true, gaps = 0;
    for (let i = 0; i < n; i++) {
      const h = hist[hist.length - n + i];
      if (h.id !== c.seq[i]) { ok = false; break; }
      if (i > 0) { const g = h.t - hist[hist.length - n + i - 1].t; if (g > c.maxGap) { ok = false; break; } gaps += g / c.maxGap; }
    }
    if (!ok) continue;
    const q = gaps / Math.max(1, n - 1);
    if (!best || n > best.seq.length) { best = c; bestQ = q; }
  }
  if (!best) return null;
  const rating = bestQ < 0.35 ? 'S' : bestQ < 0.55 ? 'A' : bestQ < 0.8 ? 'B' : 'C';
  const k = rating === 'S' ? 1 : rating === 'A' ? 0.85 : rating === 'B' ? 0.7 : 0.55;
  return { combo: best, rating, mult: 1 + (best.bonus - 1) * k };
}

/** How many steps of the given combo are currently completed by recent history (for HUD/training). */
export function comboProgress(c: ComboDef, hist: HistItem[], now: number): number {
  for (let n = Math.min(c.seq.length, hist.length); n >= 1; n--) {
    let ok = true;
    for (let i = 0; i < n; i++) {
      const h = hist[hist.length - n + i];
      if (h.id !== c.seq[i]) { ok = false; break; }
      if (i > 0 && h.t - hist[hist.length - n + i - 1].t > c.maxGap) { ok = false; break; }
    }
    if (ok && now - hist[hist.length - 1].t <= c.maxGap + 0.2) return n;
  }
  return 0;
}
