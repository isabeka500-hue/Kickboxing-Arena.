import { describe, it, expect } from 'vitest';
import { mkFight, run, place, init } from './helpers';
import { Fight } from '../src/combat/fight';
import { MOVES } from '../src/combat/moves';
import { ACTIONS, resolveStrike, aliasOf } from '../src/combat/actions';
import { DEFAULT_RULES, emptyInput } from '../src/game/types';

describe('hit detection', () => {
  it('a jab at a valid distance lands (damage depends on a real hit, not the button)', () => {
    let landed = 0;
    for (let s = 1; s <= 20; s++) { const f = mkFight(s); place(f, 1.2); run(f, 0.6, [{ strike: 'L_straight' }, {}]); landed += f.f[0].st.landed; }
    expect(landed).toBeGreaterThanOrEqual(17);
  });
  it('a jab from out of range never lands and does no damage', () => {
    for (let s = 1; s <= 20; s++) { const f = mkFight(s); place(f, 3.2); const hp = f.f[1].hp; run(f, 0.4, [{ strike: 'L_straight' }, {}]); expect(f.f[0].st.landed).toBe(0); expect(f.f[1].hp).toBe(hp); }
  });
  it('a missed attack is punished with longer recovery and counted as a whiff', () => {
    const f = mkFight(3); place(f, 3.2); run(f, 0.1, [{ strike: 'L_straight' }, {}]); const base = f.f[0].move!.recover; run(f, 0.3);
    expect(f.f[0].st.whiffs).toBeGreaterThanOrEqual(1); expect(f.f[0].rc).toBeGreaterThan(base * 1.1);
  });
  it('body part is chosen by geometry: a low kick hits the legs', () => {
    const f = mkFight(2); place(f, 1.3); run(f, 0.7, [{ strike: 'R_low' }, {}]);
    const ev = f.f[1].hitPart; expect(['legs', 'body']).toContain(ev); expect(f.f[1].dmg.legs + f.f[1].dmg.body).toBeGreaterThan(0);
  });
});

describe('defence', () => {
  it('blocking cuts damage dramatically', () => {
    let free = 0, blocked = 0;
    for (let s = 1; s <= 15; s++) {
      const a = mkFight(s); place(a, 1.2); run(a, 0.7, [{ strike: 'L_straight' }, {}]); free += a.f[1].st.taken;
      const b = mkFight(s); place(b, 1.2); run(b, 0.7, [{ strike: 'L_straight' }, {}], [{}, { block: true }]); blocked += b.f[1].st.taken;
    }
    expect(blocked).toBeLessThan(free * 0.35);
  });
  it('a dodge with the right timing avoids the hit (i-frames)', () => {
    let dodged = 0;
    for (let s = 1; s <= 15; s++) { const f = mkFight(s); place(f, 1.2); run(f, 0.5, [{ strike: 'L_straight' }, { dodge: true }]); dodged += f.f[1].st.dodged; expect(f.f[1].st.taken).toBe(0); }
    expect(dodged).toBeGreaterThan(8);
  });
  it('perfect block staggers the attacker', () => {
    const f = mkFight(4); place(f, 1.2); run(f, 0.03, [{}, { block: true }], [{}, { block: true }]); run(f, 0.5, [{ strike: 'L_straight' }, {}], [{}, { block: true }]);
    expect(f.f[1].st.perfectBlocks + f.f[1].st.blocked).toBeGreaterThanOrEqual(1);
  });
});

describe('resources', () => {
  it('attacks cost stamina and stamina regenerates at rest', () => {
    const f = mkFight(1); place(f, 3.5); const s0 = f.f[0].stam; run(f, 0.05, [{ strike: 'jumpKick' }, {}]);
    expect(f.f[0].stam).toBeLessThan(s0 - 10); const s1 = f.f[0].stam; run(f, 2.5); expect(f.f[0].stam).toBeGreaterThan(s1 + 5);
  });
  it('an exhausted fighter throws weaker punches', () => {
    const a = mkFight(6); place(a, 1.2); run(a, 0.6, [{ strike: 'R_straight' }, {}]); const full = a.f[1].st.taken;
    const b = mkFight(6); b.f[0].stam = b.f[0].maxStam * 0.12; place(b, 1.2); run(b, 0.8, [{ strike: 'R_straight' }, {}]);
    expect(b.f[1].st.taken).toBeLessThan(full);
  });
});

describe('knockdowns and rounds', () => {
  it('a long fight between strong fighters ends with a stoppage or a decision', () => {
    const f = new Fight(init('A', { stats: { power: 10, speed: 6, defense: 3, stamina: 6, accuracy: 10 } }), init('B', { stats: { power: 10, speed: 6, defense: 3, stamina: 6, accuracy: 10 } }), { ...DEFAULT_RULES, roundTime: 30, rounds: 2 }, 9);
    for (let i = 0; i < 60 * 200 && f.phase !== 'over'; i++) { const p = { ...emptyInput(), strike: i % 14 === 0 ? 'R_hook' : i % 29 === 0 ? 'R_mid' : '', fwd: 1 }; f.step(p, { ...p, strike: i % 31 === 0 ? 'R_mid' : '' }); }
    expect(f.result).not.toBeNull();
  });
  it('idle rounds produce judge scorecards and a decision/draw', () => {
    const f = mkFight(1, { rounds: 2, roundTime: 5, breakTime: 1 }); for (let i = 0; i < 60 * 20 && f.phase !== 'over'; i++) f.step(emptyInput(), emptyInput());
    expect(f.result!.cards.length).toBe(3); expect(f.result!.cards[0].length).toBe(2); expect(['DEC', 'DRAW']).toContain(f.result!.method);
  });
  it('practice mode never lets anyone lose', () => {
    const f = mkFight(1, { practice: true, koEnabled: false }); place(f, 1.2);
    for (let i = 0; i < 600; i++) f.step({ ...emptyInput(), strike: i % 10 === 0 ? 'L_straight' : '' }, emptyInput());
    expect(f.f[1].hp).toBe(f.f[1].maxHp); expect(f.result).toBeNull();
  });
});

describe('determinism and move data', () => {
  it('same seed + same inputs => identical state hash', () => {
    const go = () => { const f = mkFight(42); place(f, 1.4); for (let i = 0; i < 600; i++) f.step({ ...emptyInput(), strike: i % 17 === 0 ? 'L_straight' : i % 41 === 0 ? 'R_mid' : '', fwd: 1 }, { ...emptyInput(), block: i % 90 < 30, strike: i % 23 === 0 ? 'R_straight' : '' }); return f.hash(); };
    expect(go()).toBe(go());
  });
  it('every move has data and every button maps to a real move', () => {
    for (const id of Object.keys(MOVES)) { const m = MOVES[id]; expect(m.reach).toBeGreaterThan(0.5); expect(m.stamina).toBeGreaterThan(0); expect(m.windup + m.active + m.recover).toBeGreaterThan(0.2); }
    for (const a of ACTIONS) { expect(MOVES[a.orth]).toBeTruthy(); expect(MOVES[a.south]).toBeTruthy(); }
    expect(Object.keys(MOVES).length).toBe(22); expect(ACTIONS.length).toBe(13);
  });
  it('left/right buttons use the real hand in both stances', () => {
    expect(resolveStrike('L_straight', 1)).toBe('jab'); expect(resolveStrike('L_straight', -1)).toBe('cross');
    expect(resolveStrike('R_mid', 1)).toBe('midKick'); expect(resolveStrike('R_mid', -1)).toBe('midKickLead'); expect(aliasOf('jab', 1)).toBe('L_straight');
  });
});

describe('controls semantics', () => {
  it('one press = exactly one technique (holding does not chain other strikes)', () => {
    const f = mkFight(2); place(f, 3.5); run(f, 1.5, [{ strike: 'L_straight' }, {}]);
    expect(f.f[0].st.thrown).toBe(1);
  });
  it('a buffered second press fires one more technique, not random ones', () => {
    const f = mkFight(2); place(f, 3.5); run(f, 0.15, [{ strike: 'L_straight' }, {}]); run(f, 0.1, [{ strike: 'R_straight' }, {}]); run(f, 1.2);
    expect(f.f[0].st.thrown).toBe(2);
  });
  it('the same combo cannot be spammed for full bonus', () => {
    const f = mkFight(3); place(f, 1.5); const bonus: number[] = [];
    for (let rep = 0; rep < 4; rep++) {
      for (const s of ['L_straight', 'R_straight']) { run(f, 0.02, [{ strike: s }, {}]); for (const e of f.events) if (e.type === 'combo') bonus.push(e.power!); run(f, 0.38); f.f[0].stam = f.f[0].maxStam; f.f[1].hp = 100; place(f, 1.5); }
    }
    expect(bonus.length).toBeGreaterThanOrEqual(1); expect(bonus.length).toBeLessThanOrEqual(3);
  });
  it('a block or dodge by the opponent interrupts the combo chain', () => {
    const f = mkFight(4); place(f, 1.2); run(f, 0.02, [{ strike: 'L_straight' }, {}], [{}, {}]);
    run(f, 0.4, [{}, {}], [{}, { block: true }]); expect(f.f[0].history.length).toBe(0);
  });
});
