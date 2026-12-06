import type { Stats, Traits } from '../game/types';

export type Build = 'lean' | 'athletic' | 'heavy' | 'muscular';
export type HairStyle = 'bald' | 'buzz' | 'short' | 'mohawk' | 'long' | 'afro' | 'bun';
export type Accessory = 'none' | 'headband' | 'chain' | 'wraps' | 'scar' | 'tattoo';

export interface Appearance {
  skin: string; hair: HairStyle; hairColor: string; eyeColor: string;
  jaw: number; brow: number; nose: number;          // face shape 0..1
  build: Build; height: number; weight: number; muscle: number; // cm, kg, 0..1
  gloves: string; shorts: string; shortsTrim: string; shoes: string;
  headgear: boolean; shin: boolean; chest: boolean; mouthguard: boolean;
  gearColor: string; accessory: Accessory; accessoryColor: string;
}
export interface Gait { bounce: number; sway: number; stride: number; victory: 'arms' | 'roar' | 'bow' | 'kneel'; }
export interface RosterFighter {
  id: string; name: string; nick: string; country: string; style: string; blurb: string;
  stats: Stats; ai: string; traits: Traits; trait: string; weightClass: 'light' | 'middle' | 'heavy';
  stance: 1 | -1; look: Appearance; gait: Gait; rank: number;
}

export const SKINS = ['#f1c9a5', '#e0ac82', '#c68642', '#a06a3f', '#7a4a2b', '#5a3320'];
const A = (o: Partial<Appearance>): Appearance => ({
  skin: SKINS[1], hair: 'short', hairColor: '#2a1b12', eyeColor: '#3a2a1a', jaw: 0.5, brow: 0.5, nose: 0.5,
  build: 'athletic', height: 180, weight: 76, muscle: 0.5, gloves: '#d62828', shorts: '#1d3557', shortsTrim: '#f1faee',
  shoes: '#222831', headgear: false, shin: true, chest: false, mouthguard: true, gearColor: '#1d3557', accessory: 'none', accessoryColor: '#f1c40f', ...o,
});
const S = (power: number, speed: number, defense: number, stamina: number, accuracy: number): Stats => ({ power, speed, defense, stamina, accuracy });

export const ROSTER: RosterFighter[] = [
  { id: 'rys', name: 'Артём Волков', nick: 'Рысь', country: 'RU', style: 'Быстрый', blurb: 'Скоростной левша: серии джебов и низкие ноги.', stats: S(4, 9, 5, 6, 8), ai: 'fast', traits: { punchMul: 1.05 }, trait: 'Рефлексы: быстрые руки', weightClass: 'light', stance: -1, rank: 1,
    look: A({ skin: SKINS[0], hair: 'buzz', hairColor: '#4a3a2a', build: 'lean', height: 174, weight: 66, muscle: 0.35, gloves: '#2a9d8f', shorts: '#264653', shortsTrim: '#e9c46a', jaw: 0.35, accessory: 'headband', accessoryColor: '#e9c46a' }), gait: { bounce: 1.3, sway: 0.7, stride: 1.1, victory: 'arms' } },
  { id: 'kamen', name: 'Диего Ортега', nick: 'Камень', country: 'MX', style: 'Силовой', blurb: 'Тяжёлые хуки и апперкоты. Держит удар.', stats: S(9, 3, 6, 7, 5), ai: 'power', traits: { headDef: 0.18, punchMul: 1.08 }, trait: 'Стальной подбородок: -18% урона в голову', weightClass: 'heavy', stance: 1, rank: 5,
    look: A({ skin: SKINS[3], hair: 'short', hairColor: '#111', build: 'heavy', height: 187, weight: 98, muscle: 0.85, gloves: '#e76f51', shorts: '#2b2d42', shortsTrim: '#e76f51', jaw: 0.9, brow: 0.8, accessory: 'tattoo', accessoryColor: '#1b1b1b' }), gait: { bounce: 0.5, sway: 1.1, stride: 0.9, victory: 'roar' } },
  { id: 'sensei', name: 'Кенджи Ямада', nick: 'Сэнсэй', country: 'JP', style: 'Технический', blurb: 'Точные серии, комбинации по учебнику.', stats: S(5, 6, 7, 6, 9), ai: 'technical', traits: { counterMul: 1.15 }, trait: 'Мастер серий: контрудары сильнее', weightClass: 'middle', stance: 1, rank: 3,
    look: A({ skin: SKINS[1], hair: 'short', hairColor: '#0b0b0b', build: 'athletic', height: 176, weight: 72, muscle: 0.5, gloves: '#f1faee', shorts: '#9d0208', shortsTrim: '#f1faee', jaw: 0.4, nose: 0.3, accessory: 'wraps' }), gait: { bounce: 0.9, sway: 0.5, stride: 1, victory: 'bow' } },
  { id: 'wall', name: 'Игорь Бронников', nick: 'Стена', country: 'BY', style: 'Защитный', blurb: 'Закрывается и ждёт. Не любит торопиться.', stats: S(5, 4, 9, 8, 6), ai: 'defensive', traits: { legDef: 0.2 }, trait: 'Крепкие ноги: -20% урона по ногам', weightClass: 'heavy', stance: 1, rank: 4,
    look: A({ skin: SKINS[0], hair: 'bald', build: 'muscular', height: 185, weight: 92, muscle: 0.8, gloves: '#6c757d', shorts: '#343a40', shortsTrim: '#adb5bd', jaw: 0.8, brow: 0.7, headgear: true, gearColor: '#495057' }), gait: { bounce: 0.4, sway: 0.8, stride: 0.9, victory: 'arms' } },
  { id: 'cobra', name: 'Ники Сомчай', nick: 'Кобра', country: 'TH', style: 'Контратакующий', blurb: 'Ждёт ошибку и бьёт ногой в голову.', stats: S(6, 8, 6, 6, 8), ai: 'counter', traits: { kickMul: 1.12, counterMul: 1.2 }, trait: 'Муай-тай: ноги и контры сильнее', weightClass: 'light', stance: 1, rank: 2,
    look: A({ skin: SKINS[2], hair: 'short', hairColor: '#0b0b0b', build: 'lean', height: 172, weight: 64, muscle: 0.45, gloves: '#ffd166', shorts: '#06d6a0', shortsTrim: '#073b4c', shoes: '#073b4c', accessory: 'wraps', accessoryColor: '#ffd166' }), gait: { bounce: 1.2, sway: 0.9, stride: 1, victory: 'bow' } },
  { id: 'hurricane', name: 'Лео Дюбуа', nick: 'Ураган', country: 'FR', style: 'Агрессивный', blurb: 'Бросается вперёд, не оставляя пауз.', stats: S(7, 7, 4, 7, 6), ai: 'aggressive', traits: { regen: 2 }, trait: 'Второе дыхание: быстрее восстанавливает силы', weightClass: 'middle', stance: 1, rank: 6,
    look: A({ skin: SKINS[4], hair: 'afro', hairColor: '#111', build: 'athletic', height: 181, weight: 79, muscle: 0.65, gloves: '#3a86ff', shorts: '#ffbe0b', shortsTrim: '#3a86ff', accessory: 'chain', accessoryColor: '#ffd700' }), gait: { bounce: 1.4, sway: 1, stride: 1.1, victory: 'roar' } },
  { id: 'tank', name: 'Виктор Кравец', nick: 'Танк', country: 'UA', style: 'Силовой', blurb: 'Медленный, но каждый удар может быть последним.', stats: S(10, 2, 5, 8, 4), ai: 'power', traits: { punchMul: 1.12, kickMul: 1.1 }, trait: 'Тяжёлая рука: +12% урона', weightClass: 'heavy', stance: 1, rank: 8,
    look: A({ skin: SKINS[1], hair: 'buzz', hairColor: '#7a5a3a', build: 'heavy', height: 192, weight: 112, muscle: 0.9, gloves: '#023e8a', shorts: '#ffd60a', shortsTrim: '#023e8a', jaw: 1, brow: 0.9, chest: true, gearColor: '#023e8a' }), gait: { bounce: 0.3, sway: 1.2, stride: 0.8, victory: 'roar' } },
  { id: 'phantom', name: 'Эмиль Нкози', nick: 'Фантом', country: 'ZA', style: 'Универсальный', blurb: 'Меняет стойку и темп, читает соперника.', stats: S(6, 7, 7, 7, 7), ai: 'allround', traits: { counterMul: 1.1, regen: 1 }, trait: 'Читает бой: адаптируется быстрее', weightClass: 'middle', stance: -1, rank: 7,
    look: A({ skin: SKINS[5], hair: 'mohawk', hairColor: '#1b1b1b', build: 'athletic', height: 183, weight: 80, muscle: 0.6, gloves: '#7209b7', shorts: '#240046', shortsTrim: '#c77dff', accessory: 'scar', accessoryColor: '#8d5a5a' }), gait: { bounce: 1, sway: 0.8, stride: 1.05, victory: 'kneel' } },
  { id: 'storm', name: 'Саша Лундгрен', nick: 'Шторм', country: 'SE', style: 'Быстрый', blurb: 'Длинные ноги и бесконечная выносливость.', stats: S(5, 8, 5, 10, 7), ai: 'fast', traits: { regen: 4, kickMul: 1.06 }, trait: 'Машина: огромный запас выносливости', weightClass: 'middle', stance: 1, rank: 9,
    look: A({ skin: SKINS[0], hair: 'long', hairColor: '#d4a64a', build: 'lean', height: 190, weight: 78, muscle: 0.4, gloves: '#ef476f', shorts: '#118ab2', shortsTrim: '#ffd166', jaw: 0.3, accessory: 'headband', accessoryColor: '#ef476f' }), gait: { bounce: 1.1, sway: 0.6, stride: 1.2, victory: 'arms' } },
  { id: 'monk', name: 'Рашид Алиев', nick: 'Монах', country: 'AZ', style: 'Защитный', blurb: 'Спокойный, терпеливый, смертельно точный.', stats: S(6, 5, 8, 8, 9), ai: 'defensive', traits: { headDef: 0.1, counterMul: 1.25 }, trait: 'Терпение: сильные контратаки', weightClass: 'light', stance: -1, rank: 10,
    look: A({ skin: SKINS[2], hair: 'bun', hairColor: '#1a1a1a', build: 'athletic', height: 177, weight: 70, muscle: 0.55, gloves: '#fb8500', shorts: '#8ecae6', shortsTrim: '#023047', accessory: 'wraps', accessoryColor: '#fb8500' }), gait: { bounce: 0.7, sway: 0.4, stride: 1, victory: 'bow' } },
  { id: 'jackal', name: 'Матео Руис', nick: 'Шакал', country: 'ES', style: 'Агрессивный', blurb: 'Грязный, быстрый, неудобный в клинче.', stats: S(6, 8, 4, 7, 6), ai: 'aggressive', traits: { punchMul: 1.04, regen: 2 }, trait: 'Неудобный: давит и мешает ритму', weightClass: 'light', stance: 1, rank: 11,
    look: A({ skin: SKINS[2], hair: 'short', hairColor: '#111', build: 'lean', height: 175, weight: 68, muscle: 0.5, gloves: '#d00000', shorts: '#000000', shortsTrim: '#d00000', brow: 0.9, accessory: 'scar', headgear: false }), gait: { bounce: 1.3, sway: 1, stride: 1.1, victory: 'roar' } },
  { id: 'king', name: 'Максимилиан Рейн', nick: 'Король', country: 'DE', style: 'Чемпион', blurb: 'Действующий чемпион. Нет слабых мест.', stats: S(8, 7, 8, 8, 9), ai: 'champion', traits: { headDef: 0.1, punchMul: 1.05, kickMul: 1.05, counterMul: 1.1 }, trait: 'Чемпион: всё лучше обычного', weightClass: 'heavy', stance: 1, rank: 12,
    look: A({ skin: SKINS[0], hair: 'short', hairColor: '#cdb78b', build: 'muscular', height: 188, weight: 94, muscle: 0.85, gloves: '#ffd700', shorts: '#111111', shortsTrim: '#ffd700', shoes: '#ffd700', headgear: false, shin: true, accessory: 'chain', accessoryColor: '#ffd700', gearColor: '#ffd700' }), gait: { bounce: 0.8, sway: 0.7, stride: 1.05, victory: 'arms' } },
];
export const ROSTER_BY_ID: Record<string, RosterFighter> = Object.fromEntries(ROSTER.map(r => [r.id, r]));

export const DEFAULT_APPEARANCE: Appearance = A({ gloves: '#3d7bff', shorts: '#0b132b', shortsTrim: '#ffd23f', hair: 'short' });

/** Maps appearance parameters to physical proportions used by the model builder and the sim. */
export function proportions(a: Appearance) {
  const h = a.height / 180;
  const bulk = { lean: 0.86, athletic: 1, heavy: 1.2, muscular: 1.12 }[a.build];
  const w = (a.weight / (a.height - 100)) / 0.95; // weight index
  const m = a.muscle;
  return {
    scale: h, shoulder: 0.33 * h * (0.94 + 0.1 * bulk + 0.08 * m), waist: 0.25 * h * (0.85 + 0.2 * w * bulk), chestDepth: 0.2 * h * (0.9 + 0.15 * bulk + 0.08 * m),
    arm: 0.043 * h * (0.85 + 0.35 * m + 0.1 * bulk), thigh: 0.075 * h * (0.85 + 0.25 * m + 0.15 * bulk), calf: 0.05 * h * (0.9 + 0.2 * m),
    headSize: 0.115 * (0.95 + 0.05 * h), legLen: 0.92 + (a.build === 'lean' ? 0.04 : 0), armLen: 1 + (a.build === 'lean' ? 0.03 : 0),
    reachMul: clampN(0.92 + (a.height - 160) * 0.003, 0.9, 1.15),
  };
}
const clampN = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
