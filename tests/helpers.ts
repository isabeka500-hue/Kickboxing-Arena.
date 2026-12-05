import { Fight, DT } from '../src/combat/fight';
import { DEFAULT_RULES, FighterInit, InputFrame, Rules, emptyInput } from '../src/game/types';

export const STATS = { power: 5, speed: 5, defense: 5, stamina: 5, accuracy: 10 };
export const init = (name: string, o: Partial<FighterInit> = {}): FighterInit => ({ name, stats: { ...STATS }, height: 180, ...o });
export function mkFight(seed = 1, rules: Partial<Rules> = {}, a: Partial<FighterInit> = {}, b: Partial<FighterInit> = {}) {
  const f = new Fight(init('A', a), init('B', b), { ...DEFAULT_RULES, ...rules }, seed);
  let n = 0; while (f.phase === 'intro' && n++ < 1000) f.step(emptyInput(), emptyInput());
  return f;
}
export const inp = (o: Partial<InputFrame> = {}): InputFrame => ({ ...emptyInput(), ...o });
/** Steps `secs` seconds; `first` is applied on the first tick only (edge presses), `held` every tick. */
export function run(f: Fight, secs: number, first: [Partial<InputFrame>, Partial<InputFrame>] = [{}, {}], held: [Partial<InputFrame>, Partial<InputFrame>] = [{}, {}]) {
  const n = Math.round(secs / DT);
  for (let i = 0; i < n; i++) f.step(inp({ ...held[0], ...(i === 0 ? first[0] : {}) }), inp({ ...held[1], ...(i === 0 ? first[1] : {}) }));
}
export function place(f: Fight, gap: number) { f.f[0].x = -gap / 2; f.f[1].x = gap / 2; f.f[0].z = f.f[1].z = 0; }
