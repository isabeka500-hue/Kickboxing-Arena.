import { storage } from '../storage/save';
import { MOVES } from '../combat/moves';
import { COMBOS } from '../combat/combos';
import { Appearance, DEFAULT_APPEARANCE, proportions } from '../characters/roster';
import type { FightResult, FighterInit, Stats, Traits } from '../game/types';

export interface ShopItem { id: string; slot: 'gloves' | 'shorts' | 'shoes' | 'gear' | 'accessory'; name: string; price: number; apply: Partial<Appearance>; bonus?: Partial<Stats>; minLevel?: number }
export const SHOP: ShopItem[] = [
  { id: 'g_red', slot: 'gloves', name: 'Перчатки «Красный угол»', price: 0, apply: { gloves: '#d62828' } },
  { id: 'g_blue', slot: 'gloves', name: 'Перчатки «Синий угол»', price: 0, apply: { gloves: '#3d7bff' } },
  { id: 'g_gold', slot: 'gloves', name: 'Золотые перчатки', price: 900, apply: { gloves: '#ffd700' }, bonus: { power: 1 }, minLevel: 6 },
  { id: 'g_black', slot: 'gloves', name: 'Чёрные кожаные', price: 350, apply: { gloves: '#1b1b1b' }, bonus: { accuracy: 1 } },
  { id: 's_navy', slot: 'shorts', name: 'Шорты «Нави»', price: 0, apply: { shorts: '#0b132b', shortsTrim: '#ffd23f' } },
  { id: 's_flame', slot: 'shorts', name: 'Шорты «Пламя»', price: 250, apply: { shorts: '#c1121f', shortsTrim: '#ffb703' } },
  { id: 's_ice', slot: 'shorts', name: 'Шорты «Лёд»', price: 250, apply: { shorts: '#caf0f8', shortsTrim: '#0077b6' } },
  { id: 's_champ', slot: 'shorts', name: 'Чемпионские шорты', price: 1200, apply: { shorts: '#111', shortsTrim: '#ffd700' }, bonus: { stamina: 1 }, minLevel: 8 },
  { id: 'sh_black', slot: 'shoes', name: 'Бойцовки чёрные', price: 0, apply: { shoes: '#222831' } },
  { id: 'sh_white', slot: 'shoes', name: 'Бойцовки белые', price: 200, apply: { shoes: '#f1f1f1' }, bonus: { speed: 1 } },
  { id: 'gear_head', slot: 'gear', name: 'Шлем', price: 400, apply: { headgear: true }, bonus: { defense: 1 } },
  { id: 'gear_chest', slot: 'gear', name: 'Защита корпуса', price: 450, apply: { chest: true }, bonus: { defense: 1 } },
  { id: 'gear_none', slot: 'gear', name: 'Без защиты', price: 0, apply: { headgear: false, chest: false } },
  { id: 'a_none', slot: 'accessory', name: 'Без аксессуара', price: 0, apply: { accessory: 'none' } },
  { id: 'a_band', slot: 'accessory', name: 'Повязка', price: 120, apply: { accessory: 'headband' } },
  { id: 'a_chain', slot: 'accessory', name: 'Цепь', price: 300, apply: { accessory: 'chain', accessoryColor: '#ffd700' } },
  { id: 'a_wraps', slot: 'accessory', name: 'Бинты', price: 100, apply: { accessory: 'wraps' } },
  { id: 'a_scar', slot: 'accessory', name: 'Шрам', price: 150, apply: { accessory: 'scar' } },
  { id: 'a_tat', slot: 'accessory', name: 'Татуировка', price: 200, apply: { accessory: 'tattoo' } },
];
export const COACHES = [
  { id: 'none', name: 'Без тренера', price: 0, desc: 'Рассчитываете на себя.', xp: 1, stats: {} as Partial<Stats> },
  { id: 'ivan', name: 'Иван Петрович', price: 600, desc: '+1 сила, +5% опыта', xp: 1.05, stats: { power: 1 } as Partial<Stats> },
  { id: 'mai', name: 'Май Тянь', price: 700, desc: '+1 скорость, +5% опыта', xp: 1.05, stats: { speed: 1 } as Partial<Stats> },
  { id: 'omar', name: 'Омар Диалло', price: 900, desc: '+1 защита, +1 выносливость', xp: 1, stats: { defense: 1, stamina: 1 } as Partial<Stats> },
  { id: 'coach_x', name: 'Мастер Икс', price: 1800, desc: '+10% опыта и +1 точность', xp: 1.1, stats: { accuracy: 1 } as Partial<Stats> },
];
export const PREPS = [
  { id: 'spar', name: 'Спарринг', price: 80, desc: '+20% опыта в следующем бою' },
  { id: 'diet', name: 'Диета', price: 60, desc: '+1 выносливость в следующем бою' },
  { id: 'video', name: 'Видеоанализ', price: 70, desc: '+1 точность в следующем бою' },
];
export const WEIGHT_CLASSES = [
  { id: 'light', name: 'Лёгкий', range: 'до 70 кг', mod: { speed: 1, power: -1 } as Partial<Stats> },
  { id: 'middle', name: 'Средний', range: '70–85 кг', mod: {} as Partial<Stats> },
  { id: 'heavy', name: 'Тяжёлый', range: 'от 85 кг', mod: { power: 1, speed: -1 } as Partial<Stats> },
];
export const ACHIEVEMENTS: { id: string; name: string; desc: string; reward: number; check: (p: Profile) => boolean }[] = [
  { id: 'first_win', name: 'Первая кровь', desc: 'Выиграйте бой', reward: 50, check: p => p.stats.wins >= 1 },
  { id: 'ko5', name: 'Нокаутёр', desc: '5 побед нокаутом', reward: 150, check: p => p.stats.kos >= 5 },
  { id: 'wins10', name: 'Рабочая лошадка', desc: '10 побед', reward: 200, check: p => p.stats.wins >= 10 },
  { id: 'combo5', name: 'Серийник', desc: 'Выполните 5 комбинаций', reward: 100, check: p => p.stats.combos >= 5 },
  { id: 'lvl5', name: 'Растущий', desc: 'Достигните 5 уровня', reward: 150, check: p => p.level >= 5 },
  { id: 'lvl10', name: 'Ветеран', desc: 'Достигните 10 уровня', reward: 400, check: p => p.level >= 10 },
  { id: 'perfect', name: 'Идеальный тайминг', desc: '10 идеальных блоков или уклонений', reward: 120, check: p => p.stats.perfects >= 10 },
  { id: 'cup', name: 'Кубок мой', desc: 'Выиграйте турнир', reward: 300, check: p => p.titles.includes('cup') },
  { id: 'belt', name: 'Чемпион дивизиона', desc: 'Получите чемпионский пояс', reward: 600, check: p => p.titles.some(t => t.startsWith('belt_')) },
  { id: 'survive5', name: 'Выживший', desc: 'Победите 5 бойцов подряд в «Выживании»', reward: 250, check: p => p.records.survival >= 5 },
  { id: 'endless10', name: 'Бесконечный', desc: '10 побед в «Бесконечной битве»', reward: 300, check: p => p.records.endless >= 10 },
  { id: 'rich', name: 'Богач', desc: 'Накопите 3000', reward: 0, check: p => p.money >= 3000 },
  { id: 'challenge3', name: 'Испытатель', desc: 'Пройдите 3 испытания', reward: 200, check: p => p.challengesDone.length >= 3 },
];

export interface Profile {
  name: string; level: number; xp: number; money: number; look: Appearance; weightClass: 'light' | 'middle' | 'heavy';
  camp: Stats; owned: string[]; coach: string; prep: string | null; playAs: string; // 'custom' or roster id
  stats: { fights: number; wins: number; losses: number; draws: number; kos: number; landed: number; thrown: number; damage: number; combos: number; perfects: number; knockdowns: number; playTime: number };
  history: { t: number; opp: string; res: 'W' | 'L' | 'D'; method: string; mode: string }[];
  titles: string[]; achievements: string[]; records: { survival: number; endless: number; bestCombo: number; fastestKo: number; mostDamage: number };
  career: { step: number; rank: number; points: number; rep: number; rival: string | null; wins: Record<string, number> };
  challengesDone: string[]; lessonsDone: string[]; dailyDone: string; knownCombos: string[]; ranking: number;
}
const freshProfile = (): Profile => ({
  name: 'Боец', level: 1, xp: 0, money: 300, look: { ...DEFAULT_APPEARANCE }, weightClass: 'middle',
  camp: { power: 0, speed: 0, defense: 0, stamina: 0, accuracy: 0 }, owned: ['g_red', 'g_blue', 's_navy', 'sh_black', 'gear_none', 'a_none'], coach: 'none', prep: null, playAs: 'custom',
  stats: { fights: 0, wins: 0, losses: 0, draws: 0, kos: 0, landed: 0, thrown: 0, damage: 0, combos: 0, perfects: 0, knockdowns: 0, playTime: 0 },
  history: [], titles: [], achievements: [], records: { survival: 0, endless: 0, bestCombo: 0, fastestKo: 0, mostDamage: 0 },
  career: { step: 0, rank: 12, points: 0, rep: 0, rival: null, wins: {} }, challengesDone: [], lessonsDone: [], dailyDone: '',
  knownCombos: COMBOS.filter(c => c.unlock <= 1).map(c => c.id), ranking: 999,
});

export let profile: Profile = { ...freshProfile(), ...storage.get<Partial<Profile>>('profile', {}) };
profile.stats = { ...freshProfile().stats, ...profile.stats }; profile.career = { ...freshProfile().career, ...profile.career }; profile.records = { ...freshProfile().records, ...profile.records };
export const saveProfile = () => storage.set('profile', profile);
export function resetProfile() { profile = freshProfile(); saveProfile(); }

export const xpFor = (lvl: number) => Math.round(80 * Math.pow(lvl, 1.35));
export const MAX_LEVEL = 30;
export const campCap = () => 4 + Math.floor(profile.level / 4);
export const campUsed = () => Object.values(profile.camp).reduce((a, b) => a + b, 0);

export interface Rewards { xp: number; money: number; levelUps: number[]; newMoves: string[]; newCombos: string[]; achievements: string[]; lines: string[] }

export function unlockedMoves(level = profile.level): string[] { return Object.values(MOVES).filter(m => m.unlock <= level).map(m => m.id); }

export function playerStats(): { stats: Stats; traits: Traits } {
  const base: Stats = { power: 4, speed: 4, defense: 4, stamina: 4, accuracy: 4 };
  const add = (s: Partial<Stats>, k = 1) => { for (const key of Object.keys(s) as (keyof Stats)[]) base[key] += (s[key] ?? 0) * k; };
  add(profile.camp); add({ power: Math.floor(profile.level / 3), speed: Math.floor(profile.level / 4), defense: Math.floor(profile.level / 4), stamina: Math.floor(profile.level / 3), accuracy: Math.floor(profile.level / 5) });
  add(WEIGHT_CLASSES.find(w => w.id === profile.weightClass)?.mod ?? {});
  const co = COACHES.find(c => c.id === profile.coach); if (co) add(co.stats);
  for (const id of profile.owned) { const it = SHOP.find(s => s.id === id); if (it?.bonus && equipped(it)) add(it.bonus); }
  if (profile.prep === 'diet') base.stamina += 1; if (profile.prep === 'video') base.accuracy += 1;
  for (const k of Object.keys(base) as (keyof Stats)[]) base[k] = Math.max(1, Math.min(10, base[k]));
  return { stats: base, traits: {} };
}
function equipped(it: ShopItem): boolean { return Object.entries(it.apply).every(([k, v]) => (profile.look as unknown as Record<string, unknown>)[k] === v); }

export function playerInit(): FighterInit {
  const { stats } = playerStats(); const pr = proportions(profile.look);
  return { name: profile.name, stats, height: profile.look.height, weight: profile.look.weight, reachMul: pr.reachMul, stance: 1, unlocked: unlockedMoves(), combos: profile.knownCombos, hp: 100 };
}

export function applyResult(res: FightResult, opp: string, mode: string, bonusMul = 1): Rewards {
  const won = res.winner === 0, draw = res.winner < 0, st = res.st[0];
  const co = COACHES.find(c => c.id === profile.coach);
  let xp = Math.round((20 + st.landed * 1.2 + st.combos * 8 + st.perfectBlocks * 3 + st.perfectDodges * 3 + (won ? 60 : draw ? 25 : 10) + (res.method === 'KO' && won ? 30 : 0)) * bonusMul * (co?.xp ?? 1) * (profile.prep === 'spar' ? 1.2 : 1));
  let money = Math.round((won ? 120 : draw ? 60 : 30) * bonusMul + st.damage * 0.4 + (res.method === 'KO' && won ? 50 : 0));
  const r: Rewards = { xp, money, levelUps: [], newMoves: [], newCombos: [], achievements: [], lines: [] };
  const s = profile.stats; s.fights++; if (won) s.wins++; else if (draw) s.draws++; else s.losses++;
  if (won && (res.method === 'KO' || res.method === 'TKO')) s.kos++;
  s.landed += st.landed; s.thrown += st.thrown; s.damage += st.damage; s.combos += st.combos; s.perfects += st.perfectBlocks + st.perfectDodges; s.knockdowns += st.knockdowns;
  profile.records.bestCombo = Math.max(profile.records.bestCombo, st.maxCombo); profile.records.mostDamage = Math.max(profile.records.mostDamage, Math.round(st.damage));
  if (won && (res.method === 'KO' || res.method === 'TKO') && (!profile.records.fastestKo || res.time < profile.records.fastestKo)) profile.records.fastestKo = Math.round(res.time);
  profile.history.unshift({ t: Date.now(), opp, res: won ? 'W' : draw ? 'D' : 'L', method: res.method, mode }); profile.history.length = Math.min(profile.history.length, 30);
  profile.prep = null;
  return gain(r, xp, money);
}
export function gain(r: Rewards, xp: number, money: number): Rewards {
  profile.xp += xp; profile.money += money;
  while (profile.level < MAX_LEVEL && profile.xp >= xpFor(profile.level)) {
    profile.xp -= xpFor(profile.level); profile.level++; r.levelUps.push(profile.level);
    for (const m of Object.values(MOVES)) if (m.unlock === profile.level) r.newMoves.push(m.name);
    for (const c of COMBOS) if (c.unlock === profile.level && !profile.knownCombos.includes(c.id)) { profile.knownCombos.push(c.id); r.newCombos.push(c.name); }
  }
  for (const a of ACHIEVEMENTS) if (!profile.achievements.includes(a.id) && a.check(profile)) { profile.achievements.push(a.id); profile.money += a.reward; r.achievements.push(a.name); }
  saveProfile(); return r;
}
export const learnCombo = (id: string) => { if (!profile.knownCombos.includes(id)) { profile.knownCombos.push(id); saveProfile(); } };

export function buy(id: string): string {
  const it = SHOP.find(s => s.id === id); if (!it) return 'Нет такого предмета';
  if (profile.owned.includes(id)) return 'Уже куплено';
  if ((it.minLevel ?? 1) > profile.level) return `Нужен уровень ${it.minLevel}`;
  if (profile.money < it.price) return 'Не хватает денег';
  profile.money -= it.price; profile.owned.push(id); saveProfile(); return 'ok';
}
export function equip(id: string) { const it = SHOP.find(s => s.id === id); if (!it || !profile.owned.includes(id)) return; profile.look = { ...profile.look, ...it.apply }; saveProfile(); }
export function buyCoach(id: string): string {
  const c = COACHES.find(x => x.id === id); if (!c) return 'Нет тренера';
  if (profile.coach === id) return 'Уже нанят'; if (profile.money < c.price) return 'Не хватает денег';
  profile.money -= c.price; profile.coach = id; saveProfile(); return 'ok';
}
export function buyPrep(id: string): string {
  const p = PREPS.find(x => x.id === id); if (!p) return 'Нет такой подготовки';
  if (profile.prep) return 'Подготовка уже выбрана'; if (profile.money < p.price) return 'Не хватает денег';
  profile.money -= p.price; profile.prep = id; saveProfile(); return 'ok';
}
export function trainStat(k: keyof Stats): string {
  const cost = 100 + campUsed() * 60;
  if (campUsed() >= campCap()) return 'Лимит лагеря. Повышайте уровень';
  if (profile.money < cost) return `Нужно ${cost}`;
  profile.money -= cost; profile.camp[k]++; saveProfile(); return 'ok';
}
export const campCost = () => 100 + campUsed() * 60;
