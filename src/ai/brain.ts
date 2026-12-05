import { Rng, clamp } from '../game/rng';
import { InputFrame, emptyInput } from '../game/types';
import { BODY_R, Fight, Fighter } from '../combat/fight';
import { MOVES, MOVE_INPUT, MoveDef } from '../combat/moves';
import { COMBOS, ComboDef } from '../combat/combos';

export interface AIProfile {
  id: string; name: string; aggression: number; defense: number; counter: number; tech: number;
  speed: number; power: number; error: number; range: number; blurb: string;
}
export const AI_PROFILES: Record<string, AIProfile> = {
  aggressive: { id: 'aggressive', name: 'Агрессивный', aggression: 0.95, defense: 0.35, counter: 0.2, tech: 0.35, speed: 0.6, power: 0.5, error: 0.12, range: 1.15, blurb: 'Давит и не отступает' },
  defensive: { id: 'defensive', name: 'Защитный', aggression: 0.4, defense: 0.95, counter: 0.5, tech: 0.4, speed: 0.55, power: 0.4, error: 0.08, range: 1.6, blurb: 'Закрывается и ждёт ошибки' },
  counter: { id: 'counter', name: 'Контратакующий', aggression: 0.5, defense: 0.75, counter: 0.95, tech: 0.5, speed: 0.8, power: 0.5, error: 0.08, range: 1.5, blurb: 'Наказывает за каждый промах' },
  technical: { id: 'technical', name: 'Технический', aggression: 0.65, defense: 0.6, counter: 0.5, tech: 0.95, speed: 0.65, power: 0.4, error: 0.06, range: 1.35, blurb: 'Работает сериями' },
  fast: { id: 'fast', name: 'Быстрый', aggression: 0.8, defense: 0.5, counter: 0.4, tech: 0.6, speed: 0.95, power: 0.25, error: 0.1, range: 1.3, blurb: 'Скорость вместо силы' },
  power: { id: 'power', name: 'Силовой', aggression: 0.6, defense: 0.45, counter: 0.3, tech: 0.3, speed: 0.4, power: 0.95, error: 0.1, range: 1.2, blurb: 'Каждый удар как таран' },
  allround: { id: 'allround', name: 'Универсальный', aggression: 0.6, defense: 0.6, counter: 0.55, tech: 0.55, speed: 0.6, power: 0.55, error: 0.08, range: 1.35, blurb: 'Без слабых мест' },
  champion: { id: 'champion', name: 'Чемпион', aggression: 0.85, defense: 0.85, counter: 0.75, tech: 0.85, speed: 0.85, power: 0.7, error: 0.03, range: 1.3, blurb: 'Ошибается редко' },
};

type Habit = { head: number; body: number; legs: number; punch: number; kick: number; hi: number; lo: number; n: number };

/** AI fighter. level 0..1 scales reaction time, defence quality and mistakes. */
export class Brain {
  prof: AIProfile; lvl: number; rng: Rng;
  private react = -1; private watch: MoveDef | null = null;
  private defHold = 0; private defHigh = true;
  private plan: string[] = []; private planWait = 0;
  private tDecide = 0.5; private circleDir = 1; private circleT = 0;
  private mashT = 0; private tacticT = 0; private aggBias = 0; private guardT = 0;
  private feint = false;
  habit: Habit = { head: 0, body: 0, legs: 0, punch: 0, kick: 0, hi: 0, lo: 0, n: 0 };
  private lastOppAttackT = -1;

  constructor(profile: string | AIProfile, level = 0.6, seed = 7) {
    this.prof = typeof profile === 'string' ? (AI_PROFILES[profile] ?? AI_PROFILES.allround) : profile;
    this.lvl = clamp(level, 0.05, 1); this.rng = new Rng(seed);
  }

  /** Called by the game between rounds so the AI can change tactics. */
  onRound(me: Fighter, opp: Fighter) {
    if (me.hp < opp.hp - 10) this.aggBias = clamp(this.aggBias + 0.2, -0.4, 0.4);
    else if (me.hp > opp.hp + 20) this.aggBias = clamp(this.aggBias - 0.15, -0.4, 0.4);
    this.plan = [];
  }

  private observe(opp: Fighter) {
    const m = opp.move; if (!m) return;
    const h = this.habit; h.n++;
    h[m.part]++; h[m.type]++;
    for (const k of ['head', 'body', 'legs', 'punch', 'kick'] as const) h[k] *= 0.985;
  }

  private issue(inp: InputFrame, id: string) {
    const i = MOVE_INPUT[id]; if (!i) return;
    inp.punch = i.kind === 'punch'; inp.kick = i.kind === 'kick'; inp.fwd = i.fwd; inp.side = i.side; inp.special = i.special;
  }

  private pick(me: Fighter, gap: number): string | null {
    const p = this.prof;
    const cands: { id: string; w: number }[] = [];
    for (const id of Object.keys(MOVES)) {
      const m = MOVES[id];
      if (id === 'counter' || id === 'doubleJab' || id === 'combination') continue;
      if (me.unlocked && !me.unlocked.has(id)) continue;
      if (me.stam < m.stamina) continue;
      const reach = m.reach * me.reachMul + BODY_R + (m.lunge > 0.5 ? 0.3 : 0);
      if (gap > reach + 0.05 || (m.reach < 1 && gap > m.reach + BODY_R)) continue;
      let w = 1 + p.power * (m.power >= 12 ? 2 : 0) + p.speed * (m.power <= 8 ? 1.5 : 0);
      // adapt: the less the opponent blocks a height, the more we use it
      if (m.part === 'legs') w *= 1 + this.habit.hi * 0.01; else if (m.part === 'head') w *= 1 + this.habit.lo * 0.01;
      if (me.stam < me.maxStam * 0.3) w *= m.stamina > 12 ? 0.2 : 0.8;
      cands.push({ id, w });
    }
    if (!cands.length) return null;
    let sum = 0; for (const c of cands) sum += c.w;
    let r = this.rng.next() * sum;
    for (const c of cands) { r -= c.w; if (r <= 0) return c.id; }
    return cands[0].id;
  }

  private pickCombo(me: Fighter, gap: number): ComboDef | null {
    const ok = COMBOS.filter(c => (!me.known || me.known.has(c.id)) && me.stam >= c.stamina + 10 && gap <= c.maxDist
      && (!me.unlocked || c.seq.every(s => me.unlocked!.has(s))) && MOVES[c.seq[0]].reach * me.reachMul + BODY_R >= gap - 0.1);
    return ok.length ? this.rng.pick(ok) : null;
  }

  think(me: Fighter, opp: Fighter, fight: Fight, dt: number): InputFrame {
    const inp = emptyInput();
    if (fight.phase !== 'round') return inp;
    const p = this.prof, L = this.lvl;
    if (me.state === 'down') { this.mashT -= dt; if (this.mashT <= 0) { inp.punch = true; this.mashT = 0.2 + (1 - L) * 0.35; } return inp; }
    const dx = opp.x - me.x, dz = opp.z - me.z, gap = Math.sqrt(dx * dx + dz * dz);

    // watch the opponent
    if (opp.state === 'attack' && opp.move && opp.t < 0.03 && this.lastOppAttackT !== opp.sinceMove) { this.observe(opp); }
    if (opp.state === 'block') { if (opp.blockHigh) this.habit.hi++; else this.habit.lo++; }
    this.tacticT += dt;
    if (this.tacticT > 6) { this.tacticT = 0; if (me.stam < me.maxStam * 0.3) this.aggBias = clamp(this.aggBias - 0.15, -0.4, 0.4); else if (me.hp < opp.hp - 15) this.aggBias = clamp(this.aggBias + 0.1, -0.4, 0.4); }

    // incoming attack -> delayed reaction (a human-like mistake window)
    const incoming = opp.state === 'attack' && !!opp.move && opp.t < opp.wu + opp.ac * 0.7 && gap <= opp.move.reach * opp.reachMul + BODY_R + 0.45;
    if (incoming && this.react < 0 && !this.watch && me.state !== 'dodge' && me.state !== 'hit') {
      this.react = (0.3 - 0.2 * p.speed) * (1.35 - 0.7 * L) + this.rng.range(0, 0.06); this.watch = opp.move;
    }
    if (this.react >= 0) {
      this.react -= dt;
      if (this.react < 0) {
        const m = this.watch; this.watch = null;
        const still = opp.state === 'attack' && opp.move === m && opp.t < opp.wu + opp.ac;
        if (still && m && me.state !== 'attack' && this.rng.next() < clamp(p.defense * L * 0.9 + 0.1 - p.error * 0.5, 0, 0.95)) {
          if (this.rng.next() < (p.counter + p.speed) * 0.3) { inp.dodge = true; inp.side = this.rng.chance(0.5) ? 1 : -1; this.plan = this.rng.chance(p.counter * L) ? ['counter'] : []; }
          else { this.defHold = 0.42; this.defHigh = m.part === 'legs' ? false : true; if (m.part === 'body') this.defHigh = this.rng.chance(0.6); }
        }
      }
    }
    // pre-emptive guard from learned habits
    this.guardT -= dt;
    if (this.defHold <= 0 && this.guardT <= 0 && gap < 2.3 && opp.state !== 'attack') {
      this.guardT = this.rng.range(0.8, 1.8);
      if (this.rng.next() < p.defense * 0.5 * L) { this.defHold = this.rng.range(0.35, 0.8); const h = this.habit; this.defHigh = h.legs > h.head + h.body ? false : true; }
    }
    if (this.defHold > 0 && (me.state === 'idle' || me.state === 'move' || me.state === 'block')) { this.defHold -= dt; inp.block = true; inp.side = this.defHigh ? 0.4 : -1; }

    // counter after a block/dodge while the opponent recovers
    if ((me.counterWindow > 0) && opp.state === 'attack' && opp.t > opp.wu + opp.ac && this.plan.length === 0 && this.rng.next() < p.counter * L * 0.15) {
      const id = this.pick(me, gap); if (id) this.plan = [id];
    }

    const canAct = me.state === 'idle' || me.state === 'move' || me.state === 'block';
    // positioning
    if (canAct && !inp.block) {
      this.circleT -= dt; if (this.circleT <= 0) { this.circleT = this.rng.range(0.8, 2); this.circleDir = this.rng.chance(0.5) ? 1 : -1; }
      const rng = p.range + (me.stam < me.maxStam * 0.2 ? 0.5 : 0) - this.aggBias * 0.3;
      if (gap > rng + 0.2) inp.fwd = 1; else if (gap < rng - 0.25) inp.fwd = -0.8; else inp.side = this.circleDir * 0.5;
      if (this.rng.chance(0.002 * p.speed) && gap > 2 && me.stam > 20) inp.dash = true;
    }
    // plan execution
    this.planWait -= dt;
    if (this.plan.length && this.planWait <= 0 && (canAct || (me.state === 'attack' && me.t >= me.wu + me.ac))) {
      const id = this.plan.shift()!;
      this.issue(inp, id === 'doubleJab' ? 'jab' : id); inp.block = false;
      this.planWait = 0.06 + (1 - L) * 0.18 + this.rng.range(0, 0.08);
    } else {
      this.tDecide -= dt;
      if (this.tDecide <= 0 && canAct && !inp.block) {
        this.tDecide = this.rng.range(0.2, 0.6) / (0.6 + p.aggression * 0.8 + this.aggBias) * (1.4 - 0.5 * L);
        const eff = p.aggression * (0.5 + 0.5 * L) + 0.15 + this.aggBias;
        if (this.rng.next() < eff) {
          const combo = this.rng.next() < p.tech * (0.3 + 0.7 * L) ? this.pickCombo(me, gap) : null;
          if (combo) { this.plan = combo.seq.map(s => (s === 'doubleJab' ? 'jab' : s)); this.planWait = 0; }
          else {
            let id = this.pick(me, gap);
            if (id && this.rng.chance(p.error * (1.3 - L) * 0.6)) id = this.rng.pick(['highKick', 'rHook', 'jumpKick'].filter(x => !me.unlocked || me.unlocked.has(x))) ?? id; // misjudged distance
            if (id) this.plan = [id];
          }
          this.feint = this.rng.chance(p.tech * 0.07) && this.plan.length > 0;
        }
      }
    }
    if (this.feint && me.state === 'attack' && me.t < me.wu * 0.7 && me.t > 0.03) { inp.dodge = true; inp.side = 1; this.feint = false; }
    if (me.state === 'attack' && me.t > me.wu && this.plan.length === 0) { /* let it finish */ }
    return inp;
  }
}
export function difficultyToLevel(d: number): number { return clamp(0.2 + (d - 1) * 0.2, 0.15, 1); }
