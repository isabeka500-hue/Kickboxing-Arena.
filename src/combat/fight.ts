import { Rng, clamp } from '../game/rng';
import {
  ActionState, FighterInit, FightResult, FightStat, InputFrame, Part, Rules, SimEvent, Stats, Tactic, Traits, emptyInput, newStat,
} from '../game/types';
import { MOVES, MoveDef } from './moves';
import { resolveStrike } from './actions';
import { HistItem, matchCombo } from './combos';
import { decide, judgeRound } from './judges';

// ---- Deterministic simulation: only + - * / and sqrt are used so every device agrees (needed for online lockstep). ----
export const DT = 1 / 60;
export const BODY_R = 0.3;
export const MIN_GAP = 0.62;
export const ARENA_R = 4.2;
export const START_X = 1.1;
export const INTRO_T = 2.4;
const DMG_SCALE = 0.36; // global damage tuning knob
export const PART_Y: Record<Part, number> = { head: 1.6, body: 1.1, legs: 0.45 };
const PART_MUL: Record<Part, number> = { head: 1.25, body: 1.0, legs: 0.85 };
const TAC: Record<Tactic, { o: number; d: number }> = {
  balanced: { o: 1, d: 1 }, aggressive: { o: 1.1, d: 1.1 }, defensive: { o: 0.92, d: 0.82 }, counter: { o: 0.95, d: 1 },
};

export interface Fighter {
  id: number; name: string; stats: Stats; height: number; reachMul: number; traits: Traits;
  x: number; z: number; fx: number; fz: number; vx: number; vz: number; mvx: number; mvz: number;
  hp: number; maxHp: number; stam: number; maxStam: number; baseStam: number; legs: number; balance: number;
  dmg: { head: number; body: number; legs: number };
  state: ActionState; t: number;
  move: MoveDef | null; atkX: number; atkZ: number; hitsDone: number; landedThis: boolean; comboBonus: number;
  wu: number; ac: number; rc: number;
  blockHigh: boolean; blockT: number; dodgeDir: number; dodgeFlip: number; dashDir: number;
  stunT: number; hitPart: Part; hitPow: number; hitDx: number; hitDz: number; streak: number; streakT: number;
  downT: number; count: number; mash: number; kdRound: number; kdTotal: number;
  stance: 1 | -1; stanceLock: number;
  lastMoveId: string; sinceMove: number; repeats: string[]; history: HistItem[];
  unlocked: Set<string> | null; known: Set<string> | null;
  tactic: Tactic; counterWindow: number;
  buffer: { strike: string } | null; bufferT: number; comboRecent: { id: string; t: number }[];
  comboCount: number; comboT: number; stepD: number; clinchT: number; clinchRole: number; air: number;
  st: FightStat; koType: '' | 'KO' | 'TKO';
}

export function makeFighter(id: number, init: FighterInit): Fighter {
  const maxHp = init.hp ?? 100;
  const baseStam = 60 + init.stats.stamina * 8;
  return {
    id, name: init.name, stats: { ...init.stats }, height: init.height, reachMul: init.reachMul ?? 1, traits: { ...(init.traits ?? {}) },
    x: id === 0 ? -START_X : START_X, z: 0, fx: id === 0 ? 1 : -1, fz: 0, vx: 0, vz: 0, mvx: 0, mvz: 0,
    hp: Math.max(1, maxHp * (init.hpFrac ?? 1)), maxHp, stam: baseStam * (init.stamFrac ?? 1), maxStam: baseStam, baseStam, legs: 0, balance: 1,
    dmg: { head: 0, body: 0, legs: 0 }, state: 'idle', t: 0,
    move: null, atkX: 1, atkZ: 0, hitsDone: 0, landedThis: false, comboBonus: 1, wu: 0, ac: 0, rc: 0,
    blockHigh: true, blockT: 0, dodgeDir: 1, dodgeFlip: 1, dashDir: 1,
    stunT: 0, hitPart: 'head', hitPow: 0, hitDx: 0, hitDz: 0, streak: 0, streakT: 0,
    downT: 0, count: 0, mash: 0, kdRound: 0, kdTotal: 0,
    stance: init.stance ?? 1, stanceLock: 0,
    lastMoveId: '', sinceMove: 9, repeats: [], history: [],
    unlocked: init.unlocked ? new Set(init.unlocked) : null, known: init.combos ? new Set(init.combos) : null,
    tactic: init.tactic ?? 'balanced', counterWindow: 0,
    buffer: null, bufferT: 0, comboRecent: [], comboCount: 0, comboT: 9, stepD: 0, clinchT: 0, clinchRole: 0, air: 0,
    st: newStat(), koType: '',
  };
}

interface Strike { a: number; k: number }
interface Outcome {
  a: number; d: number; k: number; m: MoveDef; kind: 'miss' | 'dodge' | 'pdodge' | 'block' | 'pblock' | 'hit' | 'guard';
  dist: number; part: Part; dmg: number; interrupt: boolean; crit: boolean; punish: boolean;
}

export class Fight {
  rules: Rules; f: [Fighter, Fighter]; rng: Rng; seed: number;
  tick = 0; time = 0; phase: 'intro' | 'round' | 'break' | 'over' = 'intro'; phaseT = 0;
  round = 1; roundT: number; events: SimEvent[] = [];
  cards: [number, number][][] = [[], [], []];
  result: FightResult | null = null;
  private judgeBias = [0.5, 1.2, 1.2];
  private lastCount = [0, 0];

  constructor(p0: FighterInit, p1: FighterInit, rules: Rules, seed = 1) {
    this.rules = { ...rules };
    this.seed = seed; this.rng = new Rng(seed);
    this.f = [makeFighter(0, p0), makeFighter(1, p1)];
    const sd = (rules.startDist ?? 2.2) / 2;
    this.f[0].x = -sd; this.f[1].x = sd;
    this.roundT = rules.roundTime;
  }

  private emit(type: string, who: number, o: Partial<SimEvent> = {}) {
    const f = this.f[who];
    this.events.push({ type, who, x: f.x, y: 1, z: f.z, ...o });
  }
  setTactic(id: number, t: Tactic) { this.f[id].tactic = t; }

  step(i0: InputFrame, i1: InputFrame, dt = DT) {
    this.events.length = 0; this.tick++; this.time += dt; this.phaseT += dt;
    const inputs = [this.sanitize(i0), this.sanitize(i1)];
    this.face();
    const live = this.phase === 'round';
    if (this.phase === 'intro' && this.phaseT >= (this.rules.introTime ?? INTRO_T)) this.startRound();
    else if (this.phase === 'break' && this.phaseT >= this.rules.breakTime) { this.round++; this.startRound(); }
    const strikes: Strike[] = [];
    for (let i = 0; i < 2; i++) this.tickFighter(this.f[i], this.f[1 - i], live ? inputs[i] : emptyInput(), dt, strikes);
    if (strikes.length) {
      const outs = strikes.map(s => this.evalStrike(s));
      for (const o of outs) this.applyOutcome(o);
    }
    this.separate();
    if (this.rules.practice) for (const f of this.f) { f.hp = f.maxHp; f.stam = f.maxStam; if (f.state === 'ko') f.state = 'idle'; }
    if (live && this.phase === 'round') {
      this.roundT -= dt;
      if (this.roundT <= 0) this.endRound();
    }
    for (let i = 0; i < 2; i++) {
      const f = this.f[i];
      if (f.state === 'down' && f.count !== this.lastCount[i]) { this.lastCount[i] = f.count; if (f.count > 0) this.emit('count', i, { n: f.count }); }
      if (f.state !== 'down') this.lastCount[i] = 0;
    }
  }

  private sanitize(i: InputFrame): InputFrame {
    return { ...i, fwd: clamp(Number(i.fwd) || 0, -1, 1), side: clamp(Number(i.side) || 0, -1, 1) };
  }

  private face() {
    const [a, b] = this.f;
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.sqrt(dx * dx + dz * dz);
    if (d > 1e-4) { a.fx = dx / d; a.fz = dz / d; b.fx = -a.fx; b.fz = -a.fz; }
  }
  dist(): number { const dx = this.f[1].x - this.f[0].x, dz = this.f[1].z - this.f[0].z; return Math.sqrt(dx * dx + dz * dz); }

  // ------------------------------------------------------------------ rounds
  private startRound() {
    this.phase = 'round'; this.phaseT = 0; this.roundT = this.rules.roundTime;
    const sd = (this.rules.startDist ?? 2.2) / 2;
    for (const f of this.f) {
      f.st.roundPts = 0; f.st.roundLanded = 0; f.st.roundDef = 0; f.kdRound = 0;
      if (this.round > 1) {
        f.x = f.id === 0 ? -sd : sd; f.z = 0; f.vx = f.vz = 0; f.state = 'idle'; f.t = 0; f.move = null; f.buffer = null;
        f.balance = 1; f.maxStam = f.baseStam * (1 - 0.04 * (this.round - 1)); f.stam = Math.min(f.maxStam, f.stam + f.maxStam * 0.35);
        f.legs *= 0.6; f.streak = 0;
      }
    }
    this.emit('bell', 0, { text: 'start', n: this.round });
  }

  private endRound() {
    this.emit('bell', 0, { text: 'end', n: this.round });
    for (let j = 0; j < 3; j++) this.cards[j].push(judgeRound(this.f[0].st, this.f[1].st, this.rules.judge, this.judgeBias[j], this.rng));
    if (this.round >= this.rules.rounds) {
      const d = decide(this.cards);
      this.finish(d.winner, d.winner < 0 ? 'DRAW' : 'DEC', d.decision);
    } else {
      this.phase = 'break'; this.phaseT = 0;
      for (const f of this.f) { f.state = f.state === 'down' ? 'idle' : f.state; f.t = 0; f.hp = Math.min(f.maxHp, f.hp + f.maxHp * 0.04); }
    }
  }

  private finish(winner: number, method: FightResult['method'], decision: FightResult['decision'] = '') {
    if (this.phase === 'over') return;
    this.phase = 'over'; this.phaseT = 0;
    const [a, b] = this.f;
    for (const f of this.f) f.st.score += Math.round(60 * (f.st.thrown ? f.st.landed / f.st.thrown : 0));
    for (const f of this.f) { f.move = null; f.buffer = null; f.vx *= 0.3; f.vz *= 0.3; }
    if (winner >= 0) {
      const w = this.f[winner], l = this.f[1 - winner];
      w.state = 'win'; w.t = 0;
      if (method === 'KO' || method === 'TKO') { l.state = 'ko'; l.koType = method; l.t = 0; } else { l.state = 'lose'; l.t = 0; }
    } else { a.state = 'idle'; b.state = 'idle'; }
    this.result = {
      winner, method, decision, round: this.round, time: this.rules.roundTime - this.roundT + (this.round - 1) * this.rules.roundTime,
      text: method, cards: this.cards.map(c => c.slice()) as [number, number][][], st: [a.st, b.st],
      hp: [a.hp, b.hp], names: [a.name, b.name], kd: [a.kdTotal, b.kdTotal],
    };
    this.emit(method === 'KO' || method === 'TKO' ? 'ko' : 'fightEnd', winner >= 0 ? 1 - winner : 0, { text: method });
  }

  quit(loser: number) { this.finish(1 - loser, 'QUIT'); }

  // ------------------------------------------------------------------ per fighter
  private speedMul(f: Fighter): number {
    const sf = f.stam / f.maxStam;
    return clamp((0.6 + 0.4 * sf) * (1 - f.legs * 0.35) * (1 - f.dmg.legs * 0.25), 0.4, 1.2);
  }
  private free(f: Fighter) { return f.state === 'idle' || f.state === 'move' || f.state === 'block'; }
  private set(f: Fighter, s: ActionState) { f.state = s; f.t = 0; }

  private tickFighter(f: Fighter, o: Fighter, inp: InputFrame, dt: number, strikes: Strike[]) {
    f.t += dt; f.sinceMove += dt; f.comboT += dt; f.streakT += dt;
    if (f.comboT > 1.6) f.comboCount = 0;
    if (f.streakT > 0.9) f.streak = 0;
    f.counterWindow = Math.max(0, f.counterWindow - dt);
    f.stanceLock = Math.max(0, f.stanceLock - dt);
    f.mvx = 0; f.mvz = 0;
    const alive = f.state !== 'down' && f.state !== 'ko';
    if (alive) f.balance = Math.min(1, f.balance + 0.3 * dt);
    const regen = (f.state === 'attack' ? 2 : f.state === 'block' ? 3 : f.state === 'move' ? 7 : 12) + f.stats.stamina * 1.1 + (f.traits.regen ?? 0);
    if (f.state !== 'down' && f.state !== 'ko') f.stam = Math.min(f.maxStam, f.stam + regen * dt * (f.state === 'attack' ? 0.4 : 1));
    f.legs = Math.max(0, f.legs - 0.015 * dt);
    f.x += f.vx * dt; f.z += f.vz * dt;
    const dec = Math.max(0, 1 - 7 * dt); f.vx *= dec; f.vz *= dec;
    if (f.state === 'clinch' || f.state === 'clinched') { this.tickClinch(f, o, dt); return; }

    switch (f.state) {
      case 'idle': case 'move': case 'block': this.tickFree(f, o, inp, dt); break;
      case 'attack': this.tickAttack(f, o, inp, dt, strikes); break;
      case 'dodge': {
        const sx = f.id === 0 ? f.fz : -f.fz, sz = f.id === 0 ? -f.fx : f.fx;
        const sp = 2.7 * (f.t < 0.28 ? 1 : 0.2) * f.dodgeDir;
        f.x += sx * sp * dt; f.z += sz * sp * dt; f.mvx = sx * sp; f.mvz = sz * sp;
        if (f.t >= 0.34) this.set(f, 'idle');
        break;
      }
      case 'dash': {
        const sp = f.dashDir > 0 ? 5.2 : 4.4;
        f.x += f.fx * sp * f.dashDir * dt; f.z += f.fz * sp * f.dashDir * dt; f.mvx = f.fx * sp * f.dashDir; f.mvz = f.fz * sp * f.dashDir;
        if (f.t >= 0.2) this.set(f, 'idle');
        break;
      }
      case 'hit': if (f.t >= f.stunT) { const low = f.balance < 0.3; this.set(f, low ? 'stagger' : 'idle'); if (low) f.stunT = 0.4; } break;
      case 'stagger': if (f.t >= f.stunT) this.set(f, 'idle'); break;
      case 'down': {
        f.downT += dt; f.count = Math.floor(f.downT / 0.6);
        if (inp.strike || inp.dodge || inp.dash) { f.mash++; f.downT += 0.35; }
        if (f.downT >= 2.4 && (f.mash >= 2 || f.downT >= 4.8)) {
          this.set(f, 'getup'); f.balance = 0.6; f.stam = Math.max(f.stam, f.maxStam * 0.35); f.mash = 0; f.streak = 0;
          this.emit('getup', f.id);
        }
        break;
      }
      case 'getup': if (f.t >= 0.9) this.set(f, 'idle'); break;
      default: break;
    }
  }

  private tickFree(f: Fighter, o: Fighter, inp: InputFrame, dt: number) {
    if (f.buffer) {
      f.bufferT -= dt;
      if (f.bufferT <= 0) f.buffer = null;
      else { const b = f.buffer; f.buffer = null; if (this.startAttack(f, o, b.strike)) return; }
    }
    const gap = Math.sqrt((o.x - f.x) ** 2 + (o.z - f.z) ** 2);
    if (inp.block && f.stam > 1) {
      if (f.state !== 'block') { this.set(f, 'block'); f.blockT = 0; }
      f.blockT += dt; f.blockHigh = !inp.blockLow; f.stam -= 2.2 * dt;
    } else if (f.state === 'block') this.set(f, 'idle');
    if (inp.stance && f.stanceLock <= 0) { f.stance = (f.stance === 1 ? -1 : 1); f.stanceLock = 0.4; f.stam -= 2; this.emit('stance', f.id); }
    if (inp.dodge && f.stam >= 6) {
      f.dodgeDir = inp.side > 0.3 ? 1 : inp.side < -0.3 ? -1 : f.dodgeFlip; f.dodgeFlip = -f.dodgeFlip;
      f.stam -= 7; this.set(f, 'dodge'); this.emit('dodgeStart', f.id); return;
    }
    if (inp.dash && f.stam >= 6) { f.dashDir = inp.fwd < -0.3 ? -1 : 1; f.stam -= 6; this.set(f, 'dash'); this.emit('dash', f.id); return; }
    if (inp.clinch && gap < 0.98 && f.stam > 5 && (o.state === 'idle' || o.state === 'move' || o.state === 'block')) {
      this.set(f, 'clinch'); f.clinchRole = 1; f.clinchT = 0; this.set(o, 'clinched'); o.clinchRole = 0; o.clinchT = 0; o.move = null;
      this.emit('clinch', f.id); return;
    }
    if (inp.strike && f.stam > 0.5) { if (this.startAttack(f, o, inp.strike)) return; }
    // movement
    const sp = 2.4 * this.speedMul(f) * (0.7 + 0.06 * f.stats.speed) * (f.state === 'block' ? 0.45 : 1);
    const sx = f.id === 0 ? f.fz : -f.fz, sz = f.id === 0 ? -f.fx : f.fx;
    const fwd = inp.fwd * (inp.fwd < 0 ? 0.75 : 1), side = inp.side * 0.8;
    const vx = (f.fx * fwd + sx * side) * sp, vz = (f.fz * fwd + sz * side) * sp;
    f.x += vx * dt; f.z += vz * dt; f.mvx = vx; f.mvz = vz;
    const spd = Math.sqrt(vx * vx + vz * vz);
    f.stepD += spd * dt;
    if (f.stepD > 0.6) { f.stepD = 0; if (spd > 0.5) this.emit('step', f.id); }
    if (f.state !== 'block') { const moving = Math.abs(inp.fwd) + Math.abs(inp.side) > 0.15; if (moving && f.state === 'idle') this.set(f, 'move'); else if (!moving && f.state === 'move') this.set(f, 'idle'); }
  }

  private startAttack(f: Fighter, o: Fighter, strike: string): boolean {
    let id = resolveStrike(strike, f.stance);
    if (!MOVES[id]) return false;
    if (f.unlocked && !f.unlocked.has(id)) id = MOVES[id].type === 'punch' ? 'jab' : 'midKick';
    if (f.unlocked && !f.unlocked.has(id)) return false;
    const m = MOVES[id];
    if (f.stam < m.stamina * 0.35) return false;
    f.stam = Math.max(0, f.stam - m.stamina);
    if (this.rules.practice) f.stam = f.maxStam;
    this.set(f, 'attack'); f.move = m; f.hitsDone = 0; f.landedThis = false; f.atkX = f.fx; f.atkZ = f.fz;
    const fat = 1 + (1 - f.stam / f.maxStam) * 0.25, tm = (1.25 - 0.05 * f.stats.speed) * fat * (f.counterWindow > 0 ? 0.85 : 1);
    f.wu = m.windup * tm; f.ac = m.active; f.rc = m.recover * tm;
    if (m.type === 'kick') f.legs = Math.min(1, f.legs + m.stamina * 0.006);
    f.st.thrown++;
    f.repeats.push(id); if (f.repeats.length > 4) f.repeats.shift();
    f.lastMoveId = id; f.sinceMove = 0; f.buffer = null;
    f.history.push({ id: strike, t: this.time }); if (f.history.length > 6) f.history.shift();
    f.comboBonus = 1;
    const dist = Math.sqrt((o.x - f.x) ** 2 + (o.z - f.z) ** 2);
    const mc = matchCombo(f.history, f.known, dist, f.stam, f.stance);
    if (mc) {
      // the same combo cannot be spammed: every repeat inside 14 s is worth much less
      f.comboRecent = f.comboRecent.filter(c => this.time - c.t < 14);
      const rep = f.comboRecent.filter(c => c.id === mc.combo.id).length; f.comboRecent.push({ id: mc.combo.id, t: this.time });
      const k = rep === 0 ? 1 : rep === 1 ? 0.5 : rep === 2 ? 0.2 : 0;
      f.comboBonus = 1 + (mc.mult - 1) * k;
      if (k > 0) {
        f.st.combos++; f.st.score += Math.round(30 * mc.combo.seq.length * ({ S: 2, A: 1.5, B: 1.2, C: 1 } as Record<string, number>)[mc.rating] * k);
        this.emit('combo', f.id, { text: mc.combo.name, moveId: mc.combo.id, n: mc.combo.seq.length, power: f.comboBonus }); this.emit('comboRating', f.id, { text: mc.rating, moveId: mc.combo.id });
      } else this.emit('comboStale', f.id, { text: mc.combo.name });
    }
    this.emit('swing', f.id, { moveId: id, power: m.power, text: strike, n: dist });
    return true;
  }

  private tickAttack(f: Fighter, o: Fighter, inp: InputFrame, dt: number, strikes: Strike[]) {
    const m = f.move!; const prev = f.t - dt;
    if (f.t < f.wu && inp.dodge && f.stam >= 4) { // feint
      f.stam -= m.stamina * 0.3; f.move = null; this.emit('feint', f.id);
      f.dodgeDir = inp.side >= 0 ? 1 : -1; this.set(f, 'dodge'); return;
    }
    if (f.t > f.wu && f.t < f.wu + f.ac && m.lunge > 0) {
      const gap = Math.sqrt((o.x - f.x) ** 2 + (o.z - f.z) ** 2);
      if (gap > MIN_GAP + 0.05) { const sp = m.lunge / f.ac; f.x += f.atkX * sp * dt; f.z += f.atkZ * sp * dt; }
    }
    f.air = m.id === 'jumpKick' ? (f.t > f.wu * 0.5 && f.t < f.wu + f.ac + f.rc * 0.4 ? 1 : 0) : 0;
    for (let k = 0; k < m.hits; k++) {
      const ct = f.wu + f.ac * (k + 0.5) / m.hits;
      if (prev < ct && f.t >= ct) strikes.push({ a: f.id, k });
    }
    if (inp.strike && f.t > f.wu) { f.buffer = { strike: inp.strike }; f.bufferT = 0.35; }
    if (f.t >= f.wu + f.ac + f.rc) { f.move = null; f.air = 0; this.set(f, 'idle'); }
  }

  private tickClinch(f: Fighter, o: Fighter, dt: number) {
    f.clinchT += dt; f.stam = Math.max(0, f.stam - 3 * dt);
    if (f.clinchRole === 1 && f.clinchT >= 1.1) {
      const gap = Math.max(1e-3, Math.sqrt((o.x - f.x) ** 2 + (o.z - f.z) ** 2));
      const dmg = 5 * DMG_SCALE * (0.6 + 0.08 * f.stats.power) / (0.7 + 0.08 * o.stats.defense);
      if (!this.rules.practice) o.hp = Math.max(this.rules.koEnabled ? 0 : 1, o.hp - dmg);
      f.st.damage += dmg; o.st.taken += dmg; f.st.roundPts += dmg; f.st.landed++; f.st.roundLanded++;
      this.emit('hit', f.id, { target: o.id, part: 'body', power: 0.1, moveId: 'knee', x: o.x, y: 1.1, z: o.z });
      const nx = (o.x - f.x) / gap, nz = (o.z - f.z) / gap;
      o.vx += nx * 2.2; o.vz += nz * 2.2; f.vx -= nx * 1.4; f.vz -= nz * 1.4;
      this.set(f, 'idle'); this.set(o, 'idle'); o.balance = Math.max(0.35, o.balance - 0.25);
      if (o.hp <= 0 && this.rules.koEnabled) { this.knockdown(o, f, 'body', true); }
    }
  }

  // ------------------------------------------------------------------ hit resolution
  private evalStrike(s: Strike): Outcome {
    const a = this.f[s.a], d = this.f[1 - s.a], m = a.move!;
    const dx = d.x - a.x, dz = d.z - a.z; let dist = Math.sqrt(dx * dx + dz * dz); if (dist < 1e-4) dist = 1e-4;
    const base: Outcome = { a: a.id, d: d.id, k: s.k, m, kind: 'miss', dist, part: m.part, dmg: 0, interrupt: false, crit: false, punish: false };
    if (d.state === 'down' || d.state === 'ko' || d.state === 'getup' || d.state === 'win' || d.state === 'lose') return base;
    const maxD = m.reach * a.reachMul + BODY_R;
    const cos = (a.atkX * dx + a.atkZ * dz) / dist;
    if (dist > maxD || cos < m.cosA) return base;
    const chance = clamp(0.62 + 0.03 * a.stats.accuracy + (m.accuracy - 0.8) * 0.5 - Math.max(0, 0.4 - a.balance) * 0.8 - (m.type === 'kick' ? a.legs * 0.1 : 0), 0.4, 1);
    if (this.rng.next() > chance) return base;
    const ay = PART_Y[m.part] * (a.height / 1.8), hd = d.height / 1.8;
    const part: Part = ay < 0.85 * hd ? 'legs' : ay < 1.38 * hd ? 'body' : 'head';
    base.part = part;
    if (d.state === 'dodge' && d.t >= 0.04 && d.t <= 0.26) { base.kind = d.t <= 0.15 ? 'pdodge' : 'dodge'; return base; }
    const covers = part === 'head' ? d.blockHigh : part === 'legs' ? !d.blockHigh : true;
    // damage
    const closeness = dist / maxD;
    let dmg = m.power * (0.6 + 0.08 * a.stats.power) * PART_MUL[part];
    dmg *= clamp(1.1 - 0.9 * Math.abs(closeness - 0.85), 0.6, 1.1);
    dmg *= 0.65 + 0.35 * (a.stam / a.maxStam);
    if (m.type === 'kick') dmg *= (1 - 0.35 * a.legs) * (a.traits.kickMul ?? 1); else dmg *= a.traits.punchMul ?? 1;
    let reps = 0; for (const r of a.repeats) if (r === m.id) reps++;
    dmg *= Math.max(0.5, 1 - 0.15 * Math.max(0, reps - 1));
    dmg /= 0.7 + 0.08 * d.stats.defense;
    if (part === 'head') dmg *= 1 - (d.traits.headDef ?? 0); else if (part === 'legs') dmg *= 1 - (d.traits.legDef ?? 0);
    dmg *= 1 + d.dmg[part] * 0.35;
    dmg *= TAC[a.tactic].o * TAC[d.tactic].d;
    const attacking = d.state === 'attack' && d.move;
    base.interrupt = !!attacking && d.t < d.wu + d.ac;
    base.punish = !!attacking && !base.interrupt;
    if (base.interrupt) dmg *= 1.5 + (a.tactic === 'counter' ? 0.2 : 0) * (a.traits.counterMul ?? 1);
    else if (base.punish) dmg *= 1.25;
    if (a.counterWindow > 0) dmg *= 1.25;
    if (this.rng.next() < 0.04 + 0.012 * a.stats.accuracy) { base.crit = true; dmg *= 1.5; }
    dmg *= Math.max(0.55, 1 - 0.09 * d.streak);
    dmg *= a.comboBonus * DMG_SCALE;
    base.dmg = dmg;
    if (d.state === 'block' && covers) {
      if (d.blockT <= 0.16) base.kind = 'pblock'; else { base.kind = d.stam - dmg * 0.9 <= 0 ? 'guard' : 'block'; }
      return base;
    }
    base.kind = 'hit';
    return base;
  }

  private hitPoint(a: Fighter, d: Fighter, part: Part): { x: number; y: number; z: number } {
    const dx = d.x - a.x, dz = d.z - a.z, L = Math.max(1e-3, Math.sqrt(dx * dx + dz * dz));
    return { x: d.x - (dx / L) * 0.22, y: PART_Y[part] * d.height / 1.8, z: d.z - (dz / L) * 0.22 };
  }

  private applyOutcome(o: Outcome) {
    const a = this.f[o.a], d = this.f[o.d], m = o.m;
    const last = o.k === m.hits - 1;
    const pt = this.hitPoint(a, d, o.part);
    switch (o.kind) {
      case 'miss':
        if (last && !a.landedThis) { a.st.whiffs++; a.rc *= 1.3; a.stam = Math.max(0, a.stam - 1.5); }
        a.history.length = 0; this.emit('whiff', a.id, { moveId: m.id, n: o.dist, power: m.reach * a.reachMul + BODY_R }); return;
      case 'dodge': case 'pdodge':
        d.st.dodged++; d.st.roundDef += 1; a.history.length = 0; d.st.score += 10; this.emit('dodge', d.id, { target: a.id, moveId: m.id });
        if (o.kind === 'pdodge') { d.st.perfectDodges++; d.st.score += 25; d.counterWindow = 0.9; a.stam = Math.max(0, a.stam - 4); this.emit('perfectDodge', d.id, { target: a.id }); }
        return;
      case 'block': case 'guard': case 'pblock': {
        d.st.blocked++; d.st.roundDef += 1.5; a.history.length = 0; d.st.score += 6;
        if (o.kind === 'pblock') {
          d.st.perfectBlocks++; d.st.score += 25; d.stam = Math.min(d.maxStam, d.stam + 6); d.counterWindow = 0.7;
          a.move = null; a.buffer = null; this.set(a, 'hit'); a.stunT = 0.4;
          this.emit('perfectBlock', d.id, { target: a.id, part: o.part, x: pt.x, y: pt.y, z: pt.z });
        } else {
          d.stam = Math.max(0, d.stam - o.dmg * 0.9);
          if (!this.rules.practice) d.hp = Math.max(this.rules.koEnabled ? 0.01 : 1, d.hp - o.dmg * 0.1);
          d.vx += (d.x - a.x) * 0.5 * m.knock; d.vz += (d.z - a.z) * 0.5 * m.knock;
          this.emit('block', d.id, { target: a.id, part: o.part, power: o.dmg / d.maxHp, x: pt.x, y: pt.y, z: pt.z });
          if (o.kind === 'guard') { d.move = null; this.set(d, 'hit'); d.stunT = 0.6; this.emit('guardBreak', d.id); }
        }
        return;
      }
      case 'hit': break;
    }
    // ---- a clean hit
    const dx = d.x - a.x, dz = d.z - a.z, L = Math.max(1e-3, Math.sqrt(dx * dx + dz * dz));
    d.hp -= o.dmg;
    if (d.hp <= 0 && (!this.rules.koEnabled || this.rules.practice)) d.hp = 1;
    d.st.taken += o.dmg; a.st.damage += o.dmg; a.st.landed++; a.st.roundLanded++; a.landedThis = true;
    a.st.roundPts += o.dmg + (o.part === 'head' ? 2 : 0);
    a.st.score += Math.round(8 + o.dmg * 1.2 + (o.crit ? 10 : 0) + (o.interrupt ? 15 : 0)); d.history.length = 0;
    if (o.crit) a.st.crits++;
    if (o.interrupt) a.st.counters++;
    a.comboCount++; a.comboT = 0; a.st.maxCombo = Math.max(a.st.maxCombo, a.comboCount);
    a.stam = Math.min(a.maxStam, a.stam + 1.5);
    d.dmg[o.part] = Math.min(1, d.dmg[o.part] + o.dmg / (d.maxHp * 0.6));
    if (o.part === 'body') d.stam = Math.max(0, d.stam - o.dmg * 0.6);
    if (o.part === 'legs') d.legs = Math.min(1, d.legs + o.dmg * 0.012);
    const impact = m.knock * 0.22 + (o.dmg / d.maxHp) * 1.2 + (o.part === 'head' ? 0.05 : 0);
    d.balance -= impact; d.hitPart = o.part; d.hitPow = impact; d.hitDx = dx / L; d.hitDz = dz / L;
    d.vx += (dx / L) * m.knock * 2.4; d.vz += (dz / L) * m.knock * 2.4;
    d.streak++; d.streakT = 0;
    if (d.state === 'attack') { d.move = null; d.buffer = null; d.air = 0; }
    const stun = Math.max(0.1, m.stun * (1 - 0.12 * Math.min(d.streak - 1, 4)));
    this.emit('hit', a.id, { target: d.id, part: o.part, power: o.dmg / d.maxHp, moveId: m.id, x: pt.x, y: pt.y, z: pt.z, n: a.counterWindow > 0 ? 1 : 0, text: o.crit ? 'crit' : o.interrupt ? 'counter' : o.punish ? 'punish' : '' });
    if (o.interrupt) this.emit('counter', a.id, { target: d.id, x: pt.x, y: pt.y, z: pt.z });
    if (o.crit) this.emit('crit', a.id, { target: d.id, x: pt.x, y: pt.y, z: pt.z });
    if (d.hp <= 0) this.knockdown(d, a, o.part, true);
    else if (d.balance <= 0 || o.dmg >= 0.28 * d.maxHp) this.knockdown(d, a, o.part, false);
    else if (d.balance < 0.3 || impact > 0.5) { this.set(d, 'stagger'); d.stunT = 0.55; }
    else { this.set(d, 'hit'); d.stunT = stun; }
  }

  private knockdown(d: Fighter, a: Fighter, part: Part, fatal: boolean) {
    this.set(d, 'down'); d.downT = 0; d.count = 0; d.mash = 0; d.kdRound++; d.kdTotal++; d.balance = 0.4;
    d.move = null; d.buffer = null; d.streak = 0; d.air = 0;
    a.st.knockdowns++; a.st.roundPts += 7;
    this.emit('knockdown', d.id, { target: a.id, part, x: d.x, y: 0.3, z: d.z });
    if (this.rules.practice || !this.rules.koEnabled) return;
    if (fatal) this.finish(a.id, part === 'head' ? 'KO' : 'TKO');
    else if (this.rules.threeKnockdown && d.kdRound >= 3) this.finish(a.id, 'TKO');
  }

  private separate() {
    const [a, b] = this.f;
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.sqrt(dx * dx + dz * dz);
    const locked = (f: Fighter) => f.state === 'clinch' || f.state === 'clinched';
    if (d < MIN_GAP && d > 1e-4 && !(locked(a) && locked(b))) {
      const push = (MIN_GAP - d), nx = dx / d, nz = dz / d;
      const ah = a.state === 'down' || a.state === 'ko', bh = b.state === 'down' || b.state === 'ko';
      const wa = ah ? 0 : bh ? 1 : 0.5, wb = 1 - wa;
      a.x -= nx * push * wa; a.z -= nz * push * wa; b.x += nx * push * wb; b.z += nz * push * wb;
    }
    for (const f of this.f) {
      const r = Math.sqrt(f.x * f.x + f.z * f.z);
      if (r > ARENA_R) { f.x *= ARENA_R / r; f.z *= ARENA_R / r; f.vx *= 0.3; f.vz *= 0.3; }
    }
  }

  /** Cheap state fingerprint used for online desync detection. */
  hash(): number {
    let h = 2166136261 >>> 0;
    const mix = (v: number) => { h ^= (Math.round(v * 1000) | 0) >>> 0; h = Math.imul(h, 16777619) >>> 0; };
    mix(this.tick);
    for (const f of this.f) { mix(f.x); mix(f.z); mix(f.hp); mix(f.stam); mix(f.balance); mix(f.kdTotal); mix(f.st.landed); }
    return h >>> 0;
  }
}
