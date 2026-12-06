import { ACTIONS, ACTION_BY_ID, resolveStrike, strikeLabel } from '../combat/actions';
import { COMBOS, COMBO_BY_ID } from '../combat/combos';
import { MOVES } from '../combat/moves';
import { BODY_R, Fight } from '../combat/fight';
import { InputFrame, SimEvent, emptyInput } from './types';

export const SECTIONS = ['Руки', 'Ноги', 'Защита', 'Уклонения', 'Контратаки', 'Комбо'] as const;
export interface Lesson {
  id: string; section: (typeof SECTIONS)[number]; title: string; kind: 'strike' | 'block' | 'dodge' | 'counter' | 'combo';
  steps: string[]; need: number; how: string[]; trainer?: string; mode?: 'high' | 'low' | 'perfect';
}
const L: Lesson[] = [];
for (const a of ACTIONS.filter(x => x.id !== 'counter')) L.push({ id: 'k_' + a.id, section: a.group === 'hands' ? 'Руки' : 'Ноги', title: a.name, kind: 'strike', steps: [a.id], need: 3, how: [a.anim] });
L.push(
  { id: 'd_high', section: 'Защита', title: 'Блок головы', kind: 'block', steps: [], need: 3, mode: 'high', trainer: 'L_straight', how: ['Удерживайте БЛОК ГОЛ (клавиша L), когда тренер бьёт в голову.', 'Руки поднимаются к лицу, корпус подаётся вперёд, локти прижаты.'] },
  { id: 'd_low', section: 'Защита', title: 'Блок корпуса и ног', kind: 'block', steps: [], need: 3, mode: 'low', trainer: 'R_low', how: ['Удерживайте БЛОК КОР (клавиша G) против Low Kick.', 'Боец поднимает колено и подставляет голень, локти защищают корпус.'] },
  { id: 'e_dodge', section: 'Уклонения', title: 'Уклонение', kind: 'dodge', steps: [], need: 3, trainer: 'L_straight', how: ['Нажмите УКЛОН (Space), когда тренер начинает удар.', 'Стик вверх/вниз выбирает сторону. Корпус уходит в сторону с линии удара.'] },
  { id: 'e_perfect', section: 'Уклонения', title: 'Идеальное уклонение', kind: 'dodge', steps: [], need: 3, mode: 'perfect', trainer: 'R_straight', how: ['Нажмите УКЛОН в момент, когда кулак тренера уже летит: окно всего 0,15 с.', 'Идеальное уклонение даёт ускоренный и более сильный контрудар.'] },
  { id: 'c_block', section: 'Контратаки', title: 'Контрудар после блока', kind: 'counter', steps: [], need: 3, mode: 'high', trainer: 'L_straight', how: ['Заблокируйте удар в самый момент касания (идеальный блок).', 'Сразу после этого нажмите КОНТР (E) или любой удар: контр сильнее обычного.'] },
  { id: 'c_dodge', section: 'Контратаки', title: 'Контрудар после уклонения', kind: 'counter', steps: [], need: 3, mode: 'perfect', trainer: 'R_straight', how: ['Уклонитесь точно (первые 0,15 с), затем сразу ответьте КОНТР или прямым.', 'У вас около 1 секунды, пока соперник восстанавливается.'] },
);
for (const c of COMBOS) L.push({ id: 'combo_' + c.id, section: 'Комбо', title: c.name, kind: 'combo', steps: c.seq, need: 3, how: [c.hint || 'Нажимайте кнопки по очереди без длинных пауз.', `Пауза между ударами не больше ${c.maxGap.toFixed(1)} с, дистанция до ${c.maxDist.toFixed(1)} м.`] });
export const LESSONS = L;
export const LESSON_BY_ID: Record<string, Lesson> = Object.fromEntries(L.map(l => [l.id, l]));
export const nextLesson = (id: string): Lesson | null => { const i = L.findIndex(l => l.id === id); return i >= 0 && i + 1 < L.length ? L[i + 1] : null; };

/** Distance window (centre to centre, metres) for the first technique of a lesson. */
export function lessonRange(l: Lesson): [number, number] {
  const m = MOVES[resolveStrike(l.steps[0] ?? l.trainer ?? 'L_straight', 1)]; const r = (m?.reach ?? 1.2) + BODY_R;
  return [Math.max(0.7, 0.55 * r), r - 0.05];
}
export const buttonText = (id: string) => { const a = ACTION_BY_ID[id]; return a ? `[${a.short}] (клавиша ${a.key})` : id; };

export interface LessonView { lesson: Lesson; ok: number; msg: string; good: boolean; pos: number; demo: boolean; done: boolean }

/** Watches fight events, grades the player's attempt and drives the trainer (the second fighter). */
export class LessonRunner {
  ok = 0; msg = ''; good = true; pos = 0; done = false; private pending = false; private lastT = -9; private comboWait = 0; private win = 0; private trainerT = 1.6; private demoQ: { t: number; s: string }[] | null = null; private demoT = 0;
  onDone: () => void = () => {};
  constructor(public lesson: Lesson) {
    this.msg = lesson.kind === 'strike' ? `Нажмите ${buttonText(lesson.steps[0])}` : lesson.kind === 'combo' ? 'Нажимайте по порядку без длинных пауз' : 'Тренер атакует — действуйте';
  }
  get demoing() { return !!this.demoQ; }
  private good1(m: string) { this.ok++; this.msg = `Верно! ${m}`; this.good = true; this.pos = 0; this.pending = false; if (this.ok >= this.lesson.need && !this.done) { this.done = true; this.msg = 'Урок пройден!'; this.onDone(); } }
  private bad(m: string) { this.msg = m; this.good = false; this.pending = false; }

  onEvent(ev: SimEvent, f: Fight, you = 0) {
    const l = this.lesson, mine = ev.who === you;
    if (ev.type === 'swing' && mine) {
      const alias = ev.text ?? '';
      if (l.kind === 'strike') { if (alias === l.steps[0]) this.pending = true; else this.bad(`Это «${strikeLabel(alias)}». Нужно «${strikeLabel(l.steps[0])}»: ${buttonText(l.steps[0])}`); }
      else if (l.kind === 'combo') {
        const c = COMBO_BY_ID[l.id.replace('combo_', '')], exp = l.steps[this.pos];
        if (alias === exp) {
          if (this.pos > 0 && f.time - this.lastT > c.maxGap) { this.bad(`Слишком медленно: пауза ${(f.time - this.lastT).toFixed(1)} с, нужно меньше ${c.maxGap.toFixed(1)} с`); this.pos = alias === l.steps[0] ? 1 : 0; }
          else { this.pos++; this.good = true; this.msg = this.pos < l.steps.length ? `Дальше: ${buttonText(l.steps[this.pos])}` : 'Комбинация набрана…'; }
          this.lastT = f.time; if (this.pos >= l.steps.length) { this.comboWait = 0.7; this.pos = 0; }
        } else { this.bad(`Неверный порядок: нужно «${strikeLabel(exp)}», вы нажали «${strikeLabel(alias)}»`); this.pos = alias === l.steps[0] ? 1 : 0; this.lastT = f.time; }
      }
    }
    if (ev.type === 'combo' && mine && l.kind === 'combo' && ev.moveId === l.id.replace('combo_', '')) { this.comboWait = 0; const r = f.f[you].history.length; void r; this.good1('Комбо выполнено'); }
    if (ev.type === 'comboRating' && mine && l.kind === 'combo' && ev.moveId === l.id.replace('combo_', '')) this.msg = `Верно! Комбо, оценка ${ev.text}`;
    if (ev.type === 'hit' && mine && l.kind === 'strike' && this.pending && ev.moveId === resolveStrike(l.steps[0], f.f[you].stance)) this.good1(ev.part === 'head' ? 'Попадание в голову' : ev.part === 'body' ? 'Попадание в корпус' : 'Попадание по ногам');
    if (ev.type === 'whiff' && mine && this.pending) { const d = ev.n ?? 0, r = ev.power ?? 1.5; this.bad(`Промах: вы на ${d.toFixed(1)} м, достаёт до ${r.toFixed(1)} м. ${d > r ? 'Подойдите ближе' : 'Подайтесь чуть назад или бейте под углом к сопернику'}`); }
    if (ev.type === 'hit' && ev.target === you && (l.kind === 'block' || l.kind === 'dodge' || l.kind === 'counter')) this.bad(l.kind === 'block' ? 'Удар прошёл: держите блок заранее' : 'Удар прошёл: нажмите УКЛОН раньше');
    if (l.kind === 'block' && mine && (ev.type === 'block' || ev.type === 'perfectBlock')) {
      const ok = l.mode === 'high' ? ev.part === 'head' : ev.part !== 'head';
      if (ok) this.good1(ev.type === 'perfectBlock' ? 'Идеальный блок!' : 'Блок'); else this.bad(l.mode === 'high' ? 'Нужен блок головы (БЛОК ГОЛ)' : 'Нужен нижний блок (БЛОК КОР)');
    }
    if (l.kind === 'dodge' && mine) {
      if (ev.type === 'perfectDodge') this.good1('Идеальное уклонение!');
      else if (ev.type === 'dodge') { if (l.mode === 'perfect') this.bad('Уклонились, но не идеально: окно 0,15 с'); else this.good1('Уклонение'); }
    }
    if (l.kind === 'counter') {
      if (mine && ((l.mode === 'high' && ev.type === 'perfectBlock') || (l.mode === 'perfect' && ev.type === 'perfectDodge'))) { this.win = 1.3; this.msg = 'Теперь контрудар — быстро!'; this.good = true; }
      if (mine && ev.type === 'hit' && this.win > 0 && ev.n === 1) { this.win = 0; this.good1('Контрудар прошёл'); }
    }
  }

  trainerInput(f: Fight, dt: number): InputFrame {
    const i = emptyInput(); if (f.phase !== 'round') return i;
    const gap = f.dist();
    if (this.demoQ) {
      this.demoT += dt; const nx = this.demoQ[0];
      if (nx && this.demoT >= nx.t) { i.strike = nx.s; this.demoQ.shift(); }
      if (!this.demoQ.length && this.demoT > 1.2 + (this.demoQ.length ? 0 : 0.0) && f.f[1].state === 'idle') { this.demoQ = null; this.msg = 'Теперь повторите сами'; this.good = true; }
      return i;
    }
    if (this.comboWait > 0) { this.comboWait -= dt; if (this.comboWait <= 0 && this.lesson.kind === 'combo' && !this.done) this.bad('Комбо не засчитано: слишком далеко или не хватает выносливости'); }
    if (this.win > 0) { this.win -= dt; if (this.win <= 0) this.bad('Контрудар не успели: бейте сразу после блока или уклонения'); }
    const l = this.lesson;
    if (l.kind === 'block' || l.kind === 'dodge' || l.kind === 'counter') {
      this.trainerT -= dt;
      if (gap > 1.55) i.fwd = 1; else if (gap < 0.9) i.fwd = -1;
      else if (this.trainerT <= 0 && f.f[1].state === 'idle' && f.f[0].state !== 'down') { i.strike = l.trainer ?? 'L_straight'; this.trainerT = 2.6; }
    }
    return i;
  }
  /** Scripts the trainer to show the technique/combo (slow motion is applied by the game). */
  startDemo(f: Fight) {
    const l = this.lesson; const [a, b] = lessonRange(l), gap = (a + b) / 2;
    f.f[0].x = -gap / 2; f.f[1].x = gap / 2; f.f[0].z = f.f[1].z = 0;
    const seq = l.kind === 'strike' || l.kind === 'combo' ? l.steps : [l.trainer ?? 'L_straight'];
    const maxGap = l.kind === 'combo' ? COMBO_BY_ID[l.id.replace('combo_', '')].maxGap : 1;
    this.demoQ = seq.map((s, i) => ({ t: 0.5 + i * Math.min(0.75, maxGap * 0.8), s })); this.demoT = 0; this.msg = 'Смотрите, как выполняет тренер'; this.good = true; this.pos = 0; this.pending = false;
  }
  view(): LessonView { return { lesson: this.lesson, ok: this.ok, msg: this.msg, good: this.good, pos: this.pos, demo: !!this.demoQ, done: this.done }; }
}
