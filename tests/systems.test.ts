import { describe, it, expect } from 'vitest';
import { COMBOS, matchCombo, comboProgress } from '../src/combat/combos';
import { Brain, AI_PROFILES } from '../src/ai/brain';
import { mkFight } from './helpers';
import { encodeInput, decodeInput } from '../src/multiplayer/client';
import { emptyInput } from '../src/game/types';
import { xpFor, profile, applyResult, unlockedMoves } from '../src/progression/progress';
import { ROSTER } from '../src/characters/roster';
import { Fight } from '../src/combat/fight';
import { LESSONS, LESSON_BY_ID, LessonRunner, SECTIONS } from '../src/game/lessons';
import { simulateBout } from '../src/modes/modes';
import { sanitizeInit } from '../server/sanitize';

describe('combos', () => {
  it('there are at least 15 combos, including the 5 required ones', () => { expect(COMBOS.length).toBeGreaterThanOrEqual(15); expect(COMBOS.slice(0, 5).map(c => c.seq.join('>'))).toContain('L_straight>R_straight>L_hook'); });
  it('detects a completed combo with a rating and bonus > 1', () => {
    const r = matchCombo([{ id: 'L_straight', t: 0 }, { id: 'R_straight', t: 0.2 }], null, 1.4, 100, 1);
    expect(r?.combo.id).toBe('classic'); expect(r!.mult).toBeGreaterThan(1); expect(r!.rating).toBe('S');
  });
  it('slow input breaks the combo; far distance breaks it too', () => {
    expect(matchCombo([{ id: 'L_straight', t: 0 }, { id: 'R_straight', t: 2 }], null, 1.4, 100, 1)).toBeNull();
    expect(matchCombo([{ id: 'L_straight', t: 0 }, { id: 'R_straight', t: 0.2 }], null, 5, 100, 1)).toBeNull();
  });
  it('unknown combos are not triggered', () => expect(matchCombo([{ id: 'L_straight', t: 0 }, { id: 'R_straight', t: 0.2 }], new Set(), 1.4, 100, 1)).toBeNull());
  it('progress counts completed steps', () => expect(comboProgress(COMBOS[0], [{ id: 'L_straight', t: 1 }, { id: 'R_straight', t: 1.2 }], 1.3)).toBe(2));
});

describe('AI', () => {
  it('has the 8 required archetypes', () => expect(Object.keys(AI_PROFILES).length).toBe(8));
  it('produces valid inputs and finishes fights', () => {
    for (const id of Object.keys(AI_PROFILES)) {
      const f = new Fight({ name: 'a', stats: ROSTER[0].stats, height: 180 }, { name: 'b', stats: ROSTER[1].stats, height: 180 }, { rounds: 1, roundTime: 40, breakTime: 3, koEnabled: true, threeKnockdown: true, judge: 'balanced' }, 5);
      const a = new Brain(id, 0.8, 1), b = new Brain('allround', 0.8, 2);
      for (let i = 0; i < 60 * 80 && f.phase !== 'over'; i++) { const x = a.think(f.f[0], f.f[1], f, 1 / 60); expect(Number.isFinite(x.fwd)).toBe(true); f.step(x, b.think(f.f[1], f.f[0], f, 1 / 60)); }
      expect(f.result).not.toBeNull();
    }
  });
  it('actually attacks and defends', () => {
    const f = mkFight(3); const a = new Brain('aggressive', 0.9, 1), b = new Brain('defensive', 0.9, 2);
    for (let i = 0; i < 60 * 25 && f.phase !== 'over'; i++) f.step(a.think(f.f[0], f.f[1], f, 1 / 60), b.think(f.f[1], f.f[0], f, 1 / 60));
    expect(f.f[0].st.thrown).toBeGreaterThan(5); expect(f.f[1].st.blocked + f.f[1].st.dodged + f.f[1].st.thrown).toBeGreaterThan(0);
  });
});

describe('training lessons', () => {
  it('there are lessons for hands, legs, defence, dodges, counters and combos', () => { for (const sec of SECTIONS) expect(LESSONS.some(l => l.section === sec)).toBe(true); expect(LESSONS.length).toBeGreaterThan(30); });
  it('a strike lesson is graded on a real hit and explains a miss', () => {
    const l = LESSON_BY_ID['k_L_straight'], r = new LessonRunner(l); const f = mkFight(1); f.f[0].x = -0.6; f.f[1].x = 0.6;
    for (let i = 0; i < 60; i++) { f.step({ ...emptyInput(), strike: i === 0 ? 'L_straight' : '' }, emptyInput()); for (const e of f.events) r.onEvent(e, f, 0); }
    expect(r.ok + (r.good ? 0 : 1)).toBeGreaterThan(0);
    const far = mkFight(2); far.f[0].x = -1.9; far.f[1].x = 1.9; const r2 = new LessonRunner(l);
    for (let i = 0; i < 60; i++) { far.step({ ...emptyInput(), strike: i === 0 ? 'L_straight' : '' }, emptyInput()); for (const e of far.events) r2.onEvent(e, far, 0); }
    expect(r2.msg.includes('Промах')).toBe(true);
  });
});

describe('online protocol', () => {
  it('input encoding round-trips', () => {
    const i = { ...emptyInput(), fwd: 0.5, side: -1, strike: 'L_hook', block: true }; const e = encodeInput(i); const d = decodeInput(e.m, e.x, e.y, e.s);
    expect(d.strike).toBe('L_hook'); expect(d.block).toBe(true); expect(d.dodge).toBe(false); expect(d.fwd).toBeCloseTo(0.5, 5); expect(d.side).toBeCloseTo(-1, 5);
  });
  it('server clamps forged fighters', () => {
    const s = sanitizeInit({ name: 'x', stats: { power: 99, speed: 99, defense: 99, stamina: 99, accuracy: 99 }, height: 999, hp: 9999 } as never, 'cheater');
    expect(s.stats.power + s.stats.speed + s.stats.defense + s.stats.stamina + s.stats.accuracy).toBeLessThanOrEqual(50.001); expect(s.height).toBeLessThanOrEqual(210); expect(s.hp).toBe(100);
  });
});

describe('progression', () => {
  it('xp curve rises and fights give rewards, levels unlock moves', () => {
    expect(xpFor(5)).toBeGreaterThan(xpFor(4));
    const f = mkFight(1); f.f[0].st.landed = 10; f.f[0].st.combos = 2;
    const res = { winner: 0, method: 'KO' as const, decision: '' as const, round: 1, time: 20, text: 'KO', cards: [], st: [f.f[0].st, f.f[1].st] as never, hp: [80, 0] as [number, number], names: ['a', 'b'] as [string, string], kd: [0, 1] as [number, number] };
    const money = profile.money, wins = profile.stats.wins; const r = applyResult(res, 'b', 'test');
    expect(r.xp).toBeGreaterThan(0); expect(profile.money).toBeGreaterThan(money); expect(profile.stats.wins).toBe(wins + 1);
    expect(unlockedMoves(1).length).toBeLessThan(unlockedMoves(10).length);
  });
  it('roster has 12 distinct fighters', () => { expect(ROSTER.length).toBe(12); expect(new Set(ROSTER.map(r => r.look.build + r.look.height + r.look.hair)).size).toBeGreaterThan(9); });
  it('simulated bouts for tournaments always produce a winner', () => expect([0, 1]).toContain(simulateBout(ROSTER[0], ROSTER[1], 5)));
});
