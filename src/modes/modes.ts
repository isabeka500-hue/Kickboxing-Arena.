import { Rng, hashStr } from '../game/rng';
import { DEFAULT_RULES, FighterInit, FightResult, Rules } from '../game/types';
import { Appearance, Gait, ROSTER, ROSTER_BY_ID, RosterFighter, proportions } from '../characters/roster';
import { Fight } from '../combat/fight';
import { Brain, difficultyToLevel } from '../ai/brain';
import { COMBOS } from '../combat/combos';
import { MOVES } from '../combat/moves';
import { Rewards, applyResult, gain, playerInit, profile, saveProfile, unlockedMoves } from '../progression/progress';
import { settings } from '../settings/settings';

export interface FightSetup {
  modeId: string; title: string; sub?: string;
  p0: FighterInit; p1: FighterInit; look0: Appearance; look1: Appearance; gait0: Gait; gait1: Gait; id0: string; id1: string;
  rules: Rules; arena: string; ai: { profile: string; level: number } | null; dummy?: boolean;
  local2p?: boolean; online?: boolean; lesson?: string; bonus: number; restrict?: 'punch' | 'kick';
}
export interface ModeResult { lines: string[]; rewards: Rewards | null; next?: FightSetup; end: boolean; won: boolean }
export interface Mode { id: string; title: string; first(): FightSetup; after(res: FightResult): ModeResult }
export interface ModeInfo { id: string; name: string; desc: string; icon: string }

export const MODE_LIST: ModeInfo[] = [
  { id: 'training', name: 'Тренировка', desc: 'Манекен, бесконечные силы, разучивание комбинаций', icon: '🥋' },
  { id: 'single', name: 'Одиночный бой', desc: 'Один бой с выбранным соперником', icon: '🥊' },
  { id: 'career', name: 'Карьера', desc: '12 боёв от новичка до чемпиона, пояса и соперники', icon: '🏆' },
  { id: 'online', name: 'Онлайн', desc: 'Живые игроки, комнаты, серверная проверка результата', icon: '🌐' },
  { id: 'endless', name: 'Бесконечная битва', desc: 'Волны бойцов, здоровье переносится', icon: '♾️' },
  { id: 'tournament', name: 'Турнир за кубок', desc: 'Сетка на 8 бойцов, остальные бои тоже сыграны', icon: '🏅' },
  { id: 'championship', name: 'Чемпионат', desc: 'Лига: каждый с каждым, таблица очков', icon: '📊' },
  { id: 'survival', name: 'Выживание', desc: 'Одна жизнь, без раундов, всё сложнее', icon: '💀' },
  { id: 'free', name: 'Свободный бой', desc: 'Любые бойцы, правила и 2 игрока', icon: '🎮' },
  { id: 'challenges', name: 'Испытания', desc: 'Особые условия и ежедневное задание', icon: '🎯' },
];

export function rosterInit(r: RosterFighter, over: Partial<FighterInit> = {}): FighterInit {
  return { name: r.name, stats: { ...r.stats }, height: r.look.height, weight: r.look.weight, reachMul: proportions(r.look).reachMul, stance: r.stance, traits: r.traits, unlocked: null, combos: null, hp: 100, ...over };
}
const customGait = (a: Appearance): Gait => ({ bounce: 1, sway: 0.7, stride: 1, victory: a.build === 'heavy' ? 'roar' : a.build === 'lean' ? 'bow' : 'arms' });

/** The side the human controls: their custom fighter or a chosen roster fighter. */
export function playerSide(): { init: FighterInit; look: Appearance; gait: Gait; id: string } {
  if (profile.playAs !== 'custom' && ROSTER_BY_ID[profile.playAs]) {
    const r = ROSTER_BY_ID[profile.playAs]; return { init: rosterInit(r), look: r.look, gait: r.gait, id: r.id };
  }
  return { init: playerInit(), look: profile.look, gait: customGait(profile.look), id: 'custom' };
}
export function rules(over: Partial<Rules> = {}): Rules {
  return { ...DEFAULT_RULES, rounds: settings.rounds, roundTime: settings.roundTime, judge: settings.judge, koEnabled: settings.koRule, ...over };
}
export function build(modeId: string, title: string, opp: RosterFighter, o: Partial<FightSetup> & { oppInit?: Partial<FighterInit>; meInit?: Partial<FighterInit> } = {}): FightSetup {
  const me = playerSide();
  return {
    modeId, title, p0: { ...me.init, ...(o.meInit ?? {}) }, p1: rosterInit(opp, o.oppInit), look0: me.look, look1: opp.look, gait0: me.gait, gait1: opp.gait, id0: me.id, id1: opp.id,
    rules: rules(), arena: 'club', ai: { profile: opp.ai, level: difficultyToLevel(settings.aiLevel) }, bonus: 1, ...o,
  };
}
const byRank = () => [...ROSTER].sort((a, b) => a.rank - b.rank);
const winLine = (res: FightResult) => res.winner === 0 ? 'Победа!' : res.winner < 0 ? 'Ничья' : 'Поражение';
const settle = (res: FightResult, opp: string, mode: string, bonus: number) => applyResult(res, opp, mode, bonus);

// ---------------------------------------------------------------- 1 training
function training(lesson?: string): Mode {
  return {
    id: 'training', title: 'Тренировка',
    first: () => build('training', 'Тренировка', ROSTER_BY_ID['monk'], { arena: 'gym', dummy: true, ai: null, lesson, oppInit: { name: 'Тренер' }, meInit: { unlocked: null, combos: null }, rules: rules({ practice: true, rounds: 99, roundTime: 9999, koEnabled: false, introTime: 0.6 }), bonus: 0 }),
    after: res => ({ lines: [`Серия: ${res.st[0].maxCombo}`, `Комбинаций выполнено: ${res.st[0].combos}`], rewards: res.st[0].combos ? gain({ xp: res.st[0].combos * 6, money: 0, levelUps: [], newMoves: [], newCombos: [], achievements: [], lines: [] }, res.st[0].combos * 6, 0) : null, end: true, won: true }),
  };
}
// ---------------------------------------------------------------- 2 single
function single(oppId: string, arena: string): Mode {
  const opp = ROSTER_BY_ID[oppId] ?? ROSTER[0];
  return {
    id: 'single', title: 'Одиночный бой', first: () => build('single', 'Одиночный бой', opp, { arena }),
    after: res => ({ lines: [winLine(res)], rewards: settle(res, opp.name, 'Одиночный бой', 1), end: true, won: res.winner === 0 }),
  };
}
// ---------------------------------------------------------------- 3 career
export const CAREER_BELTS: Record<number, { id: string; name: string }> = {
  3: { id: 'belt_light', name: 'Пояс лёгкого дивизиона' }, 7: { id: 'belt_middle', name: 'Пояс среднего дивизиона' }, 11: { id: 'belt_heavy', name: 'Пояс чемпиона мира' },
};
export const careerLadder = () => byRank();
function career(): Mode {
  const mk = (): FightSetup => {
    const step = Math.min(profile.career.step, 11), opp = byRank()[step], belt = CAREER_BELTS[step];
    const rival = profile.career.rival === opp.id;
    return build('career', belt ? `Бой за титул: ${belt.name}` : `Карьера · бой ${step + 1} из 12`, opp, {
      sub: rival ? 'Реванш: личный счёт' : opp.blurb,
      arena: belt ? (step === 11 ? 'intl' : 'champ') : step < 3 ? 'gym' : step < 6 ? 'club' : step < 9 ? 'underground' : 'outdoor',
      rules: rules({ rounds: belt ? 5 : 3 }), ai: { profile: opp.ai, level: Math.min(1, 0.25 + step * 0.065) }, bonus: belt ? 2 : 1,
    });
  };
  return {
    id: 'career', title: 'Карьера', first: mk,
    after: res => {
      const step = Math.min(profile.career.step, 11), opp = byRank()[step], belt = CAREER_BELTS[step], lines: string[] = [winLine(res)];
      const rw = settle(res, opp.name, 'Карьера', belt ? 2 : 1);
      if (res.winner === 0) {
        profile.career.points += 10 + (res.method === 'KO' ? 5 : 0); profile.career.rep += belt ? 5 : 2; profile.career.wins[opp.id] = (profile.career.wins[opp.id] ?? 0) + 1;
        if (profile.career.rival === opp.id) { profile.career.rival = null; profile.career.rep += 3; lines.push('Реванш взят! Репутация растёт.'); }
        if (belt && !profile.titles.includes(belt.id)) { profile.titles.push(belt.id); lines.push(`Получен титул: ${belt.name}`); }
        profile.career.step = Math.min(12, profile.career.step + 1); profile.career.rank = Math.max(1, 12 - profile.career.step); profile.ranking = Math.max(1, 100 - profile.career.step * 8);
        lines.push(profile.career.step >= 12 ? 'Вы — легенда ринга!' : `Следующий соперник: ${byRank()[profile.career.step].name}`);
      } else if (res.winner > 0) { profile.career.rival = opp.id; profile.career.rep = Math.max(0, profile.career.rep - 1); lines.push(`${opp.name} запомнит этот бой. Ждите реванша.`); }
      saveProfile();
      return { lines, rewards: rw, end: true, won: res.winner === 0 };
    },
  };
}
// ---------------------------------------------------------------- 5 endless / 8 survival
function wave(kind: 'endless' | 'survival'): Mode {
  let n = 0, hpFrac = 1;
  const survival = kind === 'survival';
  const mk = (): FightSetup => {
    const pool = byRank(); const rng = new Rng(hashStr(kind) + n * 77 + Date.now() % 1000);
    const idx = Math.min(pool.length - 1, Math.floor((n * (survival ? 0.9 : 0.6)) + rng.range(0, 2.5)));
    const opp = pool[idx];
    return build(kind, `${survival ? 'Выживание' : 'Бесконечная битва'} · бой ${n + 1}`, opp, {
      arena: ['underground', 'outdoor', 'club', 'champ'][n % 4], ai: { profile: opp.ai, level: Math.min(1, 0.3 + n * (survival ? 0.08 : 0.05)) },
      rules: rules({ rounds: 1, roundTime: survival ? 120 : 75, koEnabled: true, threeKnockdown: false }), bonus: 1 + n * 0.1,
      meInit: { hpFrac, stamFrac: survival ? 0.7 : 1 },
    });
  };
  return {
    id: kind, title: survival ? 'Выживание' : 'Бесконечная битва', first: mk,
    after: res => {
      const won = res.winner === 0, opp = res.names[1], lines: string[] = [];
      const rw = settle(res, opp, survival ? 'Выживание' : 'Бесконечная', 1 + n * 0.1);
      if (won) {
        n++; hpFrac = Math.min(1, Math.max(0.2, res.hp[0] / 100) + (survival ? 0.15 : 0.3));
        lines.push(`Волна ${n} пройдена`, `Здоровье: ${Math.round(hpFrac * 100)}%`);
        return { lines, rewards: rw, next: mk(), end: false, won: true };
      }
      profile.records[kind] = Math.max(profile.records[kind], n); gain(rw, 0, 0);
      lines.push(`Серия завершена: побед ${n}`, `Рекорд: ${profile.records[kind]}`); saveProfile();
      return { lines, rewards: rw, end: true, won: false };
    },
  };
}
// ---------------------------------------------------------------- simulate AI vs AI (real fights, headless)
export function simulateBout(a: RosterFighter, b: RosterFighter, seed: number): number {
  const f = new Fight(rosterInit(a), rosterInit(b), { ...DEFAULT_RULES, rounds: 2, roundTime: 45 }, seed);
  const b0 = new Brain(a.ai, 0.8, seed), b1 = new Brain(b.ai, 0.8, seed + 1); let n = 0;
  while (f.phase !== 'over' && n < 60 * 60 * 3) { f.step(b0.think(f.f[0], f.f[1], f, 1 / 60), b1.think(f.f[1], f.f[0], f, 1 / 60)); n++; }
  const w = f.result?.winner ?? -1;
  return w >= 0 ? w : new Rng(seed).chance(0.5) ? 0 : 1;
}
// ---------------------------------------------------------------- 6 tournament
export interface Bracket { names: string[]; rounds: { a: string; b: string; w: string }[][]; stage: number }
export let bracket: Bracket | null = null;
function tournament(): Mode {
  const rng = new Rng(Date.now() % 100000);
  const field = [...ROSTER].sort(() => rng.next() - 0.5).slice(0, 7);
  const ids = ['Вы', ...field.map(f => f.id)]; // player + 7
  let alive = ids.slice(); let stage = 0; bracket = { names: ids.map(i => (i === 'Вы' ? profile.name : ROSTER_BY_ID[i].name)), rounds: [], stage: 0 };
  const label = ['Четвертьфинал', 'Полуфинал', 'Финал'];
  const mk = (): FightSetup => {
    const idx = alive.indexOf('Вы'), opp = ROSTER_BY_ID[alive[idx % 2 === 0 ? idx + 1 : idx - 1]];
    return build('tournament', `Кубок · ${label[stage]}`, opp, { arena: stage === 2 ? 'champ' : 'club', rules: rules({ rounds: 2, roundTime: 60 }), bonus: 1 + stage * 0.4 });
  };
  const nm = (i: string) => (i === 'Вы' ? profile.name : ROSTER_BY_ID[i].name);
  return {
    id: 'tournament', title: 'Турнир за кубок', first: mk,
    after: res => {
      const idx = alive.indexOf('Вы'), partner = alive[idx % 2 === 0 ? idx + 1 : idx - 1]; const won = res.winner === 0;
      const rw = settle(res, nm(partner), 'Турнир', 1 + stage * 0.4);
      const next: string[] = [], rd: { a: string; b: string; w: string }[] = [];
      for (let i = 0; i < alive.length; i += 2) {
        const a = alive[i], b = alive[i + 1]; let w: string;
        if (a === 'Вы' || b === 'Вы') w = won ? 'Вы' : (a === 'Вы' ? b : a);
        else w = simulateBout(ROSTER_BY_ID[a], ROSTER_BY_ID[b], hashStr(a + b) + stage) === 0 ? a : b;
        next.push(w); rd.push({ a: nm(a), b: nm(b), w: nm(w) });
      }
      bracket!.rounds.push(rd); alive = next; stage++; bracket!.stage = stage;
      if (!won) { return { lines: ['Вы вылетели из турнира.'], rewards: rw, end: true, won: false }; }
      if (stage >= 3) {
        if (!profile.titles.includes('cup')) profile.titles.push('cup');
        const r2 = gain(rw, 400, 500); r2.lines.push('Кубок ваш!'); saveProfile();
        return { lines: ['Вы выиграли кубок!', '+500 денег, +400 опыта'], rewards: r2, end: true, won: true };
      }
      return { lines: [`Вы прошли дальше: ${label[stage]}`], rewards: rw, next: mk(), end: false, won: true };
    },
  };
}
// ---------------------------------------------------------------- 7 championship (league)
export interface Table { rows: { name: string; pts: number; w: number; l: number }[] }
export let league: Table | null = null;
function championship(): Mode {
  const opps = byRank().slice(2, 7); let g = 0;
  const everyone = ['Вы', ...opps.map(o => o.id)];
  const pts: Record<string, { pts: number; w: number; l: number }> = Object.fromEntries(everyone.map(i => [i, { pts: 0, w: 0, l: 0 }]));
  const nm = (i: string) => (i === 'Вы' ? profile.name : ROSTER_BY_ID[i].name);
  const sync = () => { league = { rows: everyone.map(i => ({ name: nm(i), ...pts[i] })).sort((a, b) => b.pts - a.pts) }; };
  sync();
  const mk = (): FightSetup => build('championship', `Чемпионат · тур ${g + 1} из ${opps.length}`, opps[g], { arena: g % 2 ? 'underground' : 'club', rules: rules({ rounds: 3, roundTime: 60 }), bonus: 1.2 });
  return {
    id: 'championship', title: 'Чемпионат', first: mk,
    after: res => {
      const opp = opps[g], won = res.winner === 0;
      const rw = settle(res, opp.name, 'Чемпионат', 1.2);
      if (won) { pts['Вы'].pts += 3 + (res.method === 'KO' ? 1 : 0); pts['Вы'].w++; pts[opp.id].l++; } else if (res.winner > 0) { pts[opp.id].pts += 3; pts[opp.id].w++; pts['Вы'].l++; } else { pts['Вы'].pts++; pts[opp.id].pts++; }
      // the others play each other this round
      const rest = opps.filter(o => o.id !== opp.id);
      for (let i = 0; i < rest.length; i += 2) if (rest[i + 1]) { const w = simulateBout(rest[i], rest[i + 1], hashStr(rest[i].id + rest[i + 1].id) + g); const W = w === 0 ? rest[i] : rest[i + 1], Lz = w === 0 ? rest[i + 1] : rest[i]; pts[W.id].pts += 3; pts[W.id].w++; pts[Lz.id].l++; }
      g++; sync();
      if (g >= opps.length) {
        const first = league!.rows[0].name === profile.name; const lines = ['Сезон завершён', `Ваше место: ${league!.rows.findIndex(r => r.name === profile.name) + 1}`];
        if (first) { if (!profile.titles.includes('league')) profile.titles.push('league'); gain(rw, 300, 600); lines.push('Вы — чемпион лиги!'); saveProfile(); }
        return { lines, rewards: rw, end: true, won: first };
      }
      return { lines: [winLine(res), `Очки: ${pts['Вы'].pts}`], rewards: rw, next: mk(), end: false, won: won };
    },
  };
}
// ---------------------------------------------------------------- 9 free
export interface FreeOpts { id1: string; id0: string; arena: string; level: number; local2p: boolean; rounds: number; roundTime: number; ko: boolean }
function free(o: FreeOpts): Mode {
  const opp = ROSTER_BY_ID[o.id1] ?? ROSTER[0];
  return {
    id: 'free', title: 'Свободный бой',
    first: () => {
      const s = build('free', 'Свободный бой', opp, { arena: o.arena, ai: o.local2p ? null : { profile: opp.ai, level: o.level }, local2p: o.local2p, rules: rules({ rounds: o.rounds, roundTime: o.roundTime, koEnabled: o.ko }), bonus: 0.6 });
      if (o.id0 !== 'custom' && ROSTER_BY_ID[o.id0]) { const r = ROSTER_BY_ID[o.id0]; s.p0 = rosterInit(r); s.look0 = r.look; s.gait0 = r.gait; s.id0 = r.id; }
      return s;
    },
    after: res => ({ lines: [winLine(res)], rewards: o.local2p ? null : settle(res, opp.name, 'Свободный бой', 0.6), end: true, won: res.winner === 0 }),
  };
}
// ---------------------------------------------------------------- 10 challenges
export interface Challenge { id: string; name: string; desc: string; opp: string; apply?: (s: FightSetup) => void; check: (r: FightResult) => boolean; reward: number }
const won = (r: FightResult) => r.winner === 0;
export const CHALLENGES: Challenge[] = [
  { id: 'noblock', name: 'Без блока', desc: 'Победите, ни разу не заблокировав удар', opp: 'sensei', check: r => won(r) && r.st[0].blocked === 0, reward: 200 },
  { id: 'fastko', name: 'Быстрый нокаут', desc: 'Нокаутируйте соперника в первом раунде', opp: 'hurricane', check: r => won(r) && (r.method === 'KO' || r.method === 'TKO') && r.round === 1, reward: 250 },
  { id: 'hands', name: 'Только руки', desc: 'Ноги запрещены. Победите', opp: 'wall', apply: s => { s.restrict = 'kick'; }, check: won, reward: 220 },
  { id: 'legs', name: 'Только ноги', desc: 'Руки запрещены. Победите', opp: 'jackal', apply: s => { s.restrict = 'punch'; }, check: won, reward: 220 },
  { id: 'combo3', name: 'Мастер серий', desc: 'Выполните 3 комбинации в бою', opp: 'kamen', check: r => r.st[0].combos >= 3, reward: 180 },
  { id: 'nokd', name: 'Ни одного падения', desc: 'Победите, ни разу не упав', opp: 'cobra', check: r => won(r) && r.kd[0] === 0, reward: 200 },
  { id: 'half', name: 'Через боль', desc: 'Начните бой с 50% здоровья и победите', opp: 'rys', apply: s => { s.p0.hpFrac = 0.5; }, check: won, reward: 260 },
  { id: 'perfect', name: 'Чистая защита', desc: '4 идеальных блока или уклонения', opp: 'phantom', check: r => r.st[0].perfectBlocks + r.st[0].perfectDodges >= 4, reward: 220 },
  { id: 'marathon', name: 'Марафон', desc: '5 раундов. Победите любым способом', opp: 'monk', apply: s => { s.rules.rounds = 5; s.rules.roundTime = 60; }, check: won, reward: 280 },
  { id: 'counter5', name: 'Контрудары', desc: 'Нанесите 5 контрударов', opp: 'storm', check: r => r.st[0].counters >= 5, reward: 220 },
  { id: 'tired', name: 'На последнем дыхании', desc: 'Выносливость 50%. Победите', opp: 'tank', apply: s => { s.p0.stamFrac = 0.5; }, check: won, reward: 240 },
  { id: 'king', name: 'Свергнуть короля', desc: 'Победите чемпиона', opp: 'king', apply: s => { s.rules.rounds = 3; }, check: won, reward: 400 },
];
export const dailyChallenge = (): { c: Challenge; key: string } => {
  const day = Math.floor(Date.now() / 86400000); return { c: CHALLENGES[day % CHALLENGES.length], key: String(day) };
};
function challenge(id: string, daily = false): Mode {
  const c = CHALLENGES.find(x => x.id === id) ?? CHALLENGES[0]; const opp = ROSTER_BY_ID[c.opp];
  return {
    id: 'challenges', title: c.name,
    first: () => {
      const s = build('challenges', daily ? `Ежедневное: ${c.name}` : `Испытание: ${c.name}`, opp, { sub: c.desc, rules: rules({ rounds: 3, roundTime: 75 }), arena: 'underground', bonus: 0.5 });
      c.apply?.(s); return s;
    },
    after: res => {
      const rw = settle(res, opp.name, 'Испытание', 0.5); const ok = c.check(res); const lines = [ok ? `Испытание пройдено: ${c.name}` : `Не выполнено: ${c.desc}`];
      if (ok) {
        const mul = daily ? 2 : 1;
        if (!profile.challengesDone.includes(c.id)) profile.challengesDone.push(c.id); else if (!daily) lines.push('Награда уже получена');
        if (daily && profile.dailyDone === dailyChallenge().key) lines.push('Ежедневная награда уже получена');
        else { if (daily) profile.dailyDone = dailyChallenge().key; gain(rw, c.reward * mul * 0.5, c.reward * mul); lines.push(`+${c.reward * mul} денег`); }
        saveProfile();
      }
      return { lines, rewards: rw, end: true, won: ok };
    },
  };
}
export const MODES = { training, single, career, wave, tournament, championship, free, challenge };

/** Applies per-challenge move restrictions to an init (punch-only / kick-only). */
export function restrictInit(init: FighterInit, r?: 'punch' | 'kick'): FighterInit {
  if (!r) return init;
  const all = init.unlocked ?? Object.keys(MOVES);
  return { ...init, unlocked: all.filter(id => MOVES[id].type !== r) };
}
export const knownCombosList = () => COMBOS.filter(c => profile.knownCombos.includes(c.id));
export { unlockedMoves };
