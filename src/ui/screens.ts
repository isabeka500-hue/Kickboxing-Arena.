import { ACHIEVEMENTS, COACHES, PREPS, SHOP, WEIGHT_CLASSES, buy, buyCoach, buyPrep, campCap, campCost, campUsed, equip, profile, resetProfile, saveProfile, trainStat, xpFor } from '../progression/progress';
import { ROSTER, ROSTER_BY_ID, RosterFighter, SKINS, Appearance, Gait, HairStyle, Build, Accessory } from '../characters/roster';
import { ARENAS } from '../game/arenas';
import { LESSONS, SECTIONS } from '../game/lessons';
import { CAREER_BELTS, CHALLENGES, MODES, MODE_LIST, Mode, ModeResult, FightSetup, bracket, careerLadder, dailyChallenge, league, playerSide } from '../modes/modes';
import { Settings, applyPreset, detectPreset, resetSettings, setSettings, settings, PRESETS, Preset } from '../settings/settings';
import { LAYOUTS } from '../controls/input';
import { AI_PROFILES } from '../ai/brain';
import type { FightResult, Stats, Tactic } from '../game/types';
import { audio } from '../audio/audio';
import { storage } from '../storage/save';

export interface Hooks {
  play(mode: Mode): void; next(s: FightSetup): void; preview(look: Appearance | null, gait?: Gait, stance?: 1 | -1): void;
  resume(): void; quit(): void; menu(): void; setTactic(t: Tactic): void; replay(): void; rematch(): void;
  editControls(on: boolean): void; saveControls(): void; resetControls(): void; resizeSel(d: number): void;
  onlineConnect(url: string, name: string): Promise<void>; onlineFind(): void; onlineCancel(): void;
  perfStats(): { fps: number; min: number; ms: number; calls: number; tris: number; mem: string; res: string; preset: string }; stress(): void;
  isTouch(): boolean;
}
const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const bar = (label: string, v: number, max = 10) => `<div class="stat"><label>${label}</label><div class="b"><i style="width:${(v / max) * 100}%"></i></div><span>${Math.round(v)}</span></div>`;
const statBars = (s: Stats) => bar('Сила', s.power) + bar('Скорость', s.speed) + bar('Защита', s.defense) + bar('Выносл.', s.stamina) + bar('Точность', s.accuracy);
const lvlName = (l: number) => (l < 4 ? 'Новичок' : l < 9 ? 'Любитель' : l < 15 ? 'Профи' : l < 22 ? 'Мастер' : 'Легенда');

type Def = { tab: string; key: keyof Settings; label: string; t: 'r' | 'b' | 's'; min?: number; max?: number; step?: number; opts?: [string, string][]; pct?: boolean };
const R = (tab: string, key: keyof Settings, label: string, min: number, max: number, step: number, pct = false): Def => ({ tab, key, label, t: 'r', min, max, step, pct });
const B = (tab: string, key: keyof Settings, label: string): Def => ({ tab, key, label, t: 'b' });
const S = (tab: string, key: keyof Settings, label: string, opts: [string, string][]): Def => ({ tab, key, label, t: 's', opts });
const Q3: [string, string][] = [['0', 'Низко'], ['1', 'Средне'], ['2', 'Высоко']];
export const DEFS: Def[] = [
  R('Управление', 'stickSens', 'Чувствительность джойстика', 0.5, 1.5, 0.05), R('Управление', 'stickDead', 'Мёртвая зона джойстика', 0, 0.4, 0.02), R('Управление', 'btnSize', 'Размер кнопок', 0.6, 1.5, 0.05), R('Управление', 'btnOpacity', 'Прозрачность кнопок', 0.2, 1, 0.05),
  R('Управление', 'btnSpacing', 'Расстояние между кнопками', 0.7, 1.4, 0.05), B('Управление', 'vibration', 'Вибрация'), S('Управление', 'layout', 'Раскладка', LAYOUTS.map(l => [l, ({ classic: 'Классика', compact: 'Компактная', wide: 'Широкая', thumbs: 'Большие пальцы', custom: 'Своя' } as Record<string, string>)[l]])), B('Управление', 'leftHanded', 'Для левши'),
  R('Звук', 'vMaster', 'Общая громкость', 0, 1, 0.05, true), R('Звук', 'vPunch', 'Удары руками', 0, 1, 0.05, true), R('Звук', 'vKick', 'Удары ногами', 0, 1, 0.05, true), R('Звук', 'vBlock', 'Блоки', 0, 1, 0.05, true), R('Звук', 'vSteps', 'Шаги и движение', 0, 1, 0.05, true),
  R('Звук', 'vHits', 'Попадания', 0, 1, 0.05, true), R('Звук', 'vKo', 'Нокауты', 0, 1, 0.05, true), R('Звук', 'vWin', 'Победа', 0, 1, 0.05, true), R('Звук', 'vLose', 'Поражение', 0, 1, 0.05, true), R('Звук', 'vCrowd', 'Толпа', 0, 1, 0.05, true),
  R('Звук', 'vReferee', 'Судья', 0, 1, 0.05, true), R('Звук', 'vMusic', 'Музыка', 0, 1, 0.05, true), R('Звук', 'vAmbient', 'Окружение', 0, 1, 0.05, true),
  R('Камера', 'camDist', 'Дальность камеры', 0.7, 1.5, 0.05), R('Камера', 'camHeight', 'Высота камеры', 0.7, 1.5, 0.05), R('Камера', 'camSens', 'Чувствительность камеры', 0.4, 2, 0.1), R('Камера', 'camShake', 'Тряска камеры', 0, 2, 0.1),
  B('Камера', 'cinematic', 'Кинематографические эффекты'), B('Камера', 'hitZoom', 'Приближение при ударах'), B('Камера', 'slowmo', 'Замедление времени'),
  S('Графика', 'mode', 'Режим', [['auto', 'Автоматический'], ['performance', 'Производительность'], ['quality', 'Качество'], ['power', 'Энергосбережение']]), S('Графика', 'preset', 'Пресет', [['low', 'Низкий'], ['medium', 'Средний'], ['high', 'Высокий'], ['ultra', 'Ультра']]),
  S('Графика', 'fpsCap', 'Ограничение FPS', [['0', 'Без лимита'], ['30', '30'], ['45', '45'], ['60', '60'], ['120', '120']]), S('Графика', 'shadows', 'Качество теней', [['0', 'Выкл'], ['1', 'Низкое'], ['2', 'Среднее'], ['3', 'Высокое']]),
  S('Графика', 'textures', 'Качество текстур', Q3), S('Графика', 'effects', 'Качество эффектов', Q3), R('Графика', 'particles', 'Количество частиц, %', 0, 100, 5), B('Графика', 'antialias', 'Сглаживание (перезапуск)'),
  R('Графика', 'resScale', 'Разрешение рендеринга', 0.5, 1.5, 0.05, true), B('Графика', 'dynamicRes', 'Динамическое разрешение'), B('Графика', 'postFx', 'Постобработка'), B('Графика', 'reflections', 'Отражения'),
  S('Графика', 'charQuality', 'Качество персонажей', Q3), S('Графика', 'envQuality', 'Качество окружения', Q3), S('Графика', 'animQuality', 'Качество анимаций', Q3), S('Графика', 'physQuality', 'Качество физики', [['0', 'Экономно'], ['1', 'Полное']]),
  S('Графика', 'lighting', 'Качество освещения', Q3), R('Графика', 'drawDist', 'Дальность прорисовки', 0.5, 1, 0.05, true), R('Графика', 'objects', 'Количество объектов', 0.2, 1, 0.05, true), B('Графика', 'showFps', 'Показывать FPS'),
  R('Игра', 'aiLevel', 'Сложность ИИ', 1, 5, 1), R('Игра', 'gameSpeed', 'Скорость игры/анимаций', 0.6, 1.4, 0.05), R('Игра', 'rounds', 'Раундов в бою', 1, 12, 1), S('Игра', 'roundTime', 'Длина раунда, сек', [['30', '30'], ['45', '45'], ['60', '60'], ['90', '90'], ['120', '120'], ['180', '180']]),
  S('Игра', 'judge', 'Тип судей', [['balanced', 'Сбалансированные'], ['aggressive', 'Любят атаку'], ['defensive', 'Любят защиту']]), B('Игра', 'koRule', 'Нокауты включены'), B('Игра', 'tutorial', 'Подсказки'),
];
const TABS = ['Управление', 'Звук', 'Камера', 'Графика', 'Игра'];

export class UI {
  root: HTMLElement; cur: HTMLElement | null = null; private perfT = 0; private opp = 'rys'; private arena = 'club'; private lvl = 3; private free = { id0: 'custom', id1: 'rys', arena: 'club', level: 0.6, local2p: false, rounds: 3, roundTime: 90, ko: true };
  private onlineStatus = ''; private lastTab = 'Управление'; private back: () => void = () => this.menu();
  constructor(root: HTMLElement, public hooks: Hooks) { this.root = root; }

  // ---------------------------------------------------------------- core
  go(html: string, handlers: Record<string, (v: string, el: HTMLElement) => void> = {}, cls = 'bg') {
    clearInterval(this.perfT);
    const old = this.cur; if (old) { old.classList.add('leave'); setTimeout(() => old.remove(), 230); }
    const s = document.createElement('div'); s.className = `screen ${cls}`; s.innerHTML = html; this.root.appendChild(s); this.cur = s;
    s.addEventListener('click', e => {
      const t = (e.target as HTMLElement).closest('[data-a]') as HTMLElement | null; if (!t || !s.contains(t)) return;
      audio.init(); audio.uiClick(); const h = handlers[t.dataset.a!]; if (h) h(t.dataset.v ?? '', t);
    });
    s.addEventListener('input', e => { const t = e.target as HTMLElement; if (t.dataset.i && handlers[t.dataset.i]) handlers[t.dataset.i]((t as HTMLInputElement).value, t); });
    s.addEventListener('change', e => { const t = e.target as HTMLElement; if (t.dataset.c && handlers[t.dataset.c]) handlers[t.dataset.c]((t as HTMLInputElement).value, t); });
    // lightweight count-up animation for reward numbers
    s.querySelectorAll<HTMLElement>('[data-count]').forEach(n => { const to = Number(n.dataset.count), t0 = performance.now(); const f = () => { const p = Math.min(1, (performance.now() - t0) / 900); n.textContent = String(Math.round(to * (1 - Math.pow(1 - p, 3)))); if (p < 1) requestAnimationFrame(f); }; f(); });
    return s;
  }
  clear() { clearInterval(this.perfT); if (this.cur) { const o = this.cur; o.classList.add('leave'); setTimeout(() => o.remove(), 230); this.cur = null; } }
  toast(msg: string) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; this.root.appendChild(t); setTimeout(() => t.remove(), 3300); }
  setOnlineStatus(s: string) { this.onlineStatus = s; const e = this.cur?.querySelector('#ostat'); if (e) e.textContent = s; }
  private head(title: string, back: string | null = 'back', extra = '') { return `<div class="row"><h2>${title}</h2><div class="sp"></div>${extra}${back ? `<button class="btn small" data-a="${back}">← Назад</button>` : ''}</div>`; }

  // ---------------------------------------------------------------- menu
  menu() {
    const side = playerSide(); this.hooks.preview(side.look, side.gait);
    const need = xpFor(profile.level), pct = Math.min(100, (profile.xp / need) * 100);
    const items: [string, string][] = [['play', '▶ Играть'], ['training', 'Тренировка'], ['career', 'Карьера'], ['online', 'Онлайн'], ['tourn', 'Турниры'], ['roster', 'Персонажи'], ['shop', 'Магазин'], ['stats', 'Статистика'], ['settings', 'Настройки']];
    this.go(`<div class="logo"><h1>KICKBOXING<br><b>ARENA</b><small>3D КИКБОКСИНГ</small></h1></div>
      <div class="row grow" style="align-items:flex-start;gap:20px"><div class="menu btns">${items.map(([a, l], i) => `<button class="btn ${i === 0 ? 'pri' : ''}" style="animation-delay:${i * 45}ms" data-a="${a}">${l}</button>`).join('')}</div>
      <div class="panel prof"><div class="mut">${lvlName(profile.level)}</div><div class="big">${esc(profile.name)}</div><div>Уровень <b class="num">${profile.level}</b></div><div class="xp"><i style="width:${pct}%"></i></div>
      <div class="mut">${profile.xp} / ${need} опыта</div><div class="kv"><span>Деньги</span><b class="money">${profile.money}</b></div><div class="kv"><span>Победы / поражения</span><b>${profile.stats.wins} / ${profile.stats.losses}</b></div>
      <div class="kv"><span>Нокаутов</span><b>${profile.stats.kos}</b></div><div class="kv"><span>Играете за</span><b>${profile.playAs === 'custom' ? 'Свой боец' : ROSTER_BY_ID[profile.playAs]?.nick}</b></div></div></div>`, {
      play: () => this.play(), training: () => this.trainingSetup(), career: () => this.career(), online: () => this.online(), tourn: () => this.tournaments(), roster: () => this.roster(), shop: () => this.shop(), stats: () => this.stats(), settings: () => this.settings(this.lastTab, () => this.menu()),
    }, 'bg menu');
  }
  private play() {
    this.go(`${this.head('Режимы игры')}<div class="grid scroll grow">${MODE_LIST.map((m, i) => `<div class="card" style="animation-delay:${i * 30}ms" data-a="mode" data-v="${m.id}"><div style="font-size:26px">${m.icon}</div><h3>${m.name}</h3><div class="mut">${m.desc}</div></div>`).join('')}</div>`, { back: () => this.menu(), mode: v => this.openMode(v) }, 'bgfull');
  }
  private openMode(id: string) {
    switch (id) {
      case 'training': return this.trainingSetup();
      case 'single': return this.single();
      case 'career': return this.career();
      case 'online': return this.online();
      case 'endless': case 'survival': return this.waveInfo(id);
      case 'tournament': case 'championship': return this.tournaments(id);
      case 'free': return this.freeSetup();
      case 'challenges': return this.challenges();
    }
  }
  private tournaments(pre?: string) {
    this.go(`${this.head('Турниры')}<div class="grid grow"><div class="card" data-a="t" data-v="tournament"><div style="font-size:34px">🏅</div><h3>Турнир за кубок</h3><div class="mut">8 бойцов, 3 боя на вылет. Остальные пары реально сыграны ИИ.</div></div>
      <div class="card" data-a="t" data-v="championship"><div style="font-size:34px">📊</div><h3>Чемпионат</h3><div class="mut">Лига из 6 участников, 3 очка за победу. Победитель — чемпион лиги.</div></div></div>
      <div class="mut">Титулы: ${profile.titles.length ? profile.titles.map(t => ({ cup: '🏅 Кубок', league: '📊 Чемпион лиги', belt_light: '🥉 Пояс лёгкого', belt_middle: '🥈 Пояс среднего', belt_heavy: '🥇 Пояс чемпиона мира' } as Record<string, string>)[t] ?? t).join(' · ') : 'пока нет'}</div>`,
      { back: () => this.menu(), t: v => this.hooks.play(MODES[v as 'tournament' | 'championship']()) }, 'bgfull');
    void pre;
  }

  // ---------------------------------------------------------------- setups
  openTraining() { this.trainingSetup(); }
  private trainingSetup() {
    const done = (id: string) => profile.lessonsDone.includes(id), total = LESSONS.length, n = LESSONS.filter(l => done(l.id)).length;
    this.go(`${this.head('Тренировка и обучение', 'back', `<span class="mut">Пройдено ${n} / ${total}</span>`)}<div class="mut">Выберите урок: тренер покажет технику («ПОКАЗАТЬ»), панель слева объяснит кнопки, дистанцию и оценит каждую попытку. Все приёмы доступны в тренировке.</div>
      <div class="scroll grow">${SECTIONS.map(sec => `<h3 style="margin:10px 0 6px">${sec}</h3><div class="grid">${LESSONS.filter(l => l.section === sec).map(l => `<div class="card ${done(l.id) ? 'sel' : ''}" data-a="go" data-v="${l.id}"><h3>${l.title} ${done(l.id) ? '✓' : ''}</h3><div class="mut">${l.steps.length ? l.steps.map(x => ({ L_straight: 'Л.ПРЯМ', R_straight: 'П.ПРЯМ', L_hook: 'Л.БОК', R_hook: 'П.БОК', uppercut: 'АППЕР', body: 'КОРПУС', L_mid: 'Л.MID', R_mid: 'П.MID', L_low: 'Л.LOW', R_low: 'П.LOW', high: 'HIGH', knee: 'КОЛЕНО', counter: 'КОНТР' } as Record<string, string>)[x] ?? x).join(' → ') : l.how[0]}</div></div>`).join('')}</div>`).join('')}
      <h3 style="margin:10px 0 6px">Свободная тренировка</h3><button class="btn pri" data-a="go" data-v="">Манекен без урока</button></div>`, { back: () => this.menu(), go: v => this.hooks.play(MODES.training(v || undefined)) }, 'bgfull');
  }
  private oppPicker(sel: string, act: string) { return `<div class="pick">${ROSTER.map(r => `<div class="card ${r.id === sel ? 'sel' : ''}" data-a="${act}" data-v="${r.id}"><h3>${r.nick}</h3><div class="mut">${r.name}<br>${r.style}</div></div>`).join('')}</div>`; }
  private single() {
    const r = ROSTER_BY_ID[this.opp];
    this.go(`${this.head('Одиночный бой')}<h3>Соперник</h3>${this.oppPicker(this.opp, 'opp')}<div class="row wrap"><div class="panel grow"><b>${r.name}</b> «${r.nick}» · ${r.style}<div class="mut">${r.blurb}</div>${statBars(r.stats)}<div class="mut">Особенность: ${r.trait}</div></div>
      <div class="col" style="min-width:230px"><div class="set"><label>Арена</label><select data-c="arena">${ARENAS.map(a => `<option value="${a.id}" ${a.id === this.arena ? 'selected' : ''}>${a.name}</option>`).join('')}</select></div><div class="set"><label>Сложность ${this.lvl}/5</label><input type="range" min="1" max="5" step="1" value="${this.lvl}" data-i="lvl"></div><button class="btn pri" data-a="go">В бой</button></div></div>`, {
      back: () => this.play(), opp: v => { this.opp = v; this.single(); }, arena: v => { this.arena = v; }, lvl: v => { this.lvl = Number(v); setSettings({ aiLevel: this.lvl }); (this.cur!.querySelector('.set label:nth-child(1)') as HTMLElement); },
      go: () => { setSettings({ aiLevel: this.lvl }); this.hooks.play(MODES.single(this.opp, this.arena)); },
    }, 'bgfull');
  }
  private waveInfo(kind: 'endless' | 'survival') {
    const surv = kind === 'survival';
    this.go(`${this.head(surv ? 'Выживание' : 'Бесконечная битва')}<div class="panel">${surv ? 'Одна жизнь без перерыва: здоровье не восстанавливается между боями (+15% за победу), силы ограничены, каждый следующий боец сильнее.' : 'Бойцы идут волнами. Здоровье переносится в следующий бой (+30% за победу). Проигрыш завершает серию.'}</div>
      <div class="kv"><span>Рекорд побед</span><b>${profile.records[kind]}</b></div><button class="btn pri" data-a="go">Начать</button>`, { back: () => this.play(), go: () => this.hooks.play(MODES.wave(kind)) }, 'bgfull');
  }
  private freeSetup() {
    const f = this.free;
    this.go(`${this.head('Свободный бой')}<div class="scroll grow"><h3>Ваш боец</h3><div class="pick"><div class="card ${f.id0 === 'custom' ? 'sel' : ''}" data-a="p0" data-v="custom"><h3>Свой</h3><div class="mut">${esc(profile.name)}</div></div>${ROSTER.map(r => `<div class="card ${r.id === f.id0 ? 'sel' : ''}" data-a="p0" data-v="${r.id}"><h3>${r.nick}</h3></div>`).join('')}</div>
      <h3>Соперник</h3>${this.oppPicker(f.id1, 'p1')}<div class="set"><label>Режим</label><select data-c="mode2p"><option value="ai" ${!f.local2p ? 'selected' : ''}>Против ИИ</option><option value="2p" ${f.local2p ? 'selected' : ''}>2 игрока (клавиатура/геймпады)</option></select></div>
      <div class="set"><label>Арена</label><select data-c="arena">${ARENAS.map(a => `<option value="${a.id}" ${a.id === f.arena ? 'selected' : ''}>${a.name}</option>`).join('')}</select></div>
      <div class="set"><label>Сложность ИИ</label><input type="range" min="0.15" max="1" step="0.05" value="${f.level}" data-i="lvl"></div><div class="set"><label>Раундов</label><input type="range" min="1" max="12" step="1" value="${f.rounds}" data-i="rounds"></div>
      <div class="set"><label>Секунд в раунде</label><input type="range" min="30" max="180" step="15" value="${f.roundTime}" data-i="rt"></div><div class="set"><label>Нокауты</label><div class="toggle ${f.ko ? 'on' : ''}" data-a="ko"></div></div>
      <div class="mut">2 игрока: P1 — WASD, удары J K U I O H / Z X C V B N, блок L, уклон Space; P2 — стрелки, Numpad 1 2 4 5 7 8, блок Numpad3, уклон Numpad0 (или второй геймпад).</div><button class="btn pri" data-a="go">В бой</button></div>`, {
      back: () => this.play(), p0: v => { f.id0 = v; this.freeSetup(); }, p1: v => { f.id1 = v; this.freeSetup(); }, mode2p: v => { f.local2p = v === '2p'; }, arena: v => { f.arena = v; }, lvl: v => { f.level = Number(v); },
      rounds: v => { f.rounds = Number(v); }, rt: v => { f.roundTime = Number(v); }, ko: (_v, el) => { f.ko = !f.ko; el.classList.toggle('on', f.ko); }, go: () => this.hooks.play(MODES.free({ ...f })),
    }, 'bgfull');
  }
  private challenges() {
    const d = dailyChallenge(), doneToday = profile.dailyDone === d.key;
    this.go(`${this.head('Испытания')}<div class="panel row"><div style="font-size:30px">📅</div><div class="grow"><h3>Ежедневное: ${d.c.name}</h3><div class="mut">${d.c.desc} · награда x2</div></div><button class="btn small pri ${doneToday ? 'off' : ''}" data-a="daily">${doneToday ? 'Выполнено' : 'Принять'}</button></div>
      <div class="grid scroll grow">${CHALLENGES.map(c => `<div class="card ${profile.challengesDone.includes(c.id) ? 'sel' : ''}" data-a="ch" data-v="${c.id}"><h3>${c.name} ${profile.challengesDone.includes(c.id) ? '✓' : ''}</h3><div class="mut">${c.desc}</div><div class="money">+${c.reward}</div></div>`).join('')}</div>`, {
      back: () => this.play(), ch: v => this.hooks.play(MODES.challenge(v)), daily: () => this.hooks.play(MODES.challenge(d.c.id, true)),
    }, 'bgfull');
  }

  // ---------------------------------------------------------------- career
  private career(tab = 'ladder') {
    const c = profile.career, ladder = careerLadder(), step = Math.min(c.step, 11), done = c.step >= 12;
    const tabs = [['ladder', 'Лестница'], ['camp', 'Лагерь'], ['coach', 'Тренер'], ['prep', 'Подготовка'], ['class', 'Дивизион']];
    let body = '';
    if (tab === 'ladder') body = `<div class="grid">${ladder.map((r, i) => { const belt = CAREER_BELTS[i]; const st = i < c.step ? '✓ пройден' : i === step && !done ? 'следующий' : 'закрыт'; return `<div class="card ${i === step && !done ? 'sel' : ''} ${i > step ? 'lock' : ''}"><div class="mut">Бой ${i + 1} ${belt ? '· <span class="tag gold">ТИТУЛ</span>' : ''}</div><h3>${r.nick}</h3><div class="mut">${r.name}, ${r.style}</div><div class="mut">${st}${c.rival === r.id ? ' · <span class="tag new">РЕВАНШ</span>' : ''}</div></div>`; }).join('')}</div>`;
    if (tab === 'camp') body = `<div class="panel"><div class="mut">Тренировочный лагерь: вкладывайте деньги в характеристики. Использовано ${campUsed()} / ${campCap()} (лимит растёт с уровнем). Цена следующего очка: ${campCost()}.</div>${(['power', 'speed', 'defense', 'stamina', 'accuracy'] as const).map(k => `<div class="row">${bar({ power: 'Сила', speed: 'Скорость', defense: 'Защита', stamina: 'Выносл.', accuracy: 'Точность' }[k], profile.camp[k] + 4, 10).replace('class="stat"', 'class="stat" style="flex:1"')}<button class="btn small" data-a="train" data-v="${k}">+1</button></div>`).join('')}</div>`;
    if (tab === 'coach') body = `<div class="grid">${COACHES.map(k => `<div class="card ${profile.coach === k.id ? 'sel' : ''}" data-a="coach" data-v="${k.id}"><h3>${k.name}</h3><div class="mut">${k.desc}</div><div class="money">${profile.coach === k.id ? 'Нанят' : k.price}</div></div>`).join('')}</div>`;
    if (tab === 'prep') body = `<div class="mut">Подготовка перед боем действует на следующий бой.</div><div class="grid">${PREPS.map(p => `<div class="card ${profile.prep === p.id ? 'sel' : ''}" data-a="prep" data-v="${p.id}"><h3>${p.name}</h3><div class="mut">${p.desc}</div><div class="money">${profile.prep === p.id ? 'Выбрано' : p.price}</div></div>`).join('')}</div>`;
    if (tab === 'class') body = `<div class="grid">${WEIGHT_CLASSES.map(w => `<div class="card ${profile.weightClass === w.id ? 'sel' : ''}" data-a="wc" data-v="${w.id}"><h3>${w.name}</h3><div class="mut">${w.range}</div><div class="mut">${Object.entries(w.mod).map(([k, v]) => `${({ power: 'сила', speed: 'скорость' } as Record<string, string>)[k]} ${(v as number) > 0 ? '+' : ''}${v}`).join(', ') || 'без изменений'}</div></div>`).join('')}</div>`;
    this.go(`${this.head('Карьера', 'back', `<span class="mut">Ранг ${c.rank} · очки ${c.points} · репутация ${c.rep} · <span class="money">${profile.money}</span></span>`)}
      <div class="tabs">${tabs.map(([k, l]) => `<button class="tab ${k === tab ? 'on' : ''}" data-a="tab" data-v="${k}">${l}</button>`).join('')}</div><div class="scroll grow">${body}</div>
      <div class="row">${done ? '<span class="tag gold">Вы — легенда ринга!</span>' : `<span class="mut">Следующий: <b>${ladder[step].name}</b> «${ladder[step].nick}»${CAREER_BELTS[step] ? ' — бой за ' + CAREER_BELTS[step].name : ''}</span>`}<div class="sp"></div><button class="btn pri ${done ? 'off' : ''}" data-a="fight">В бой</button></div>`, {
      back: () => this.menu(), tab: v => this.career(v), fight: () => this.hooks.play(MODES.career()),
      train: v => { const r = trainStat(v as keyof Stats); if (r !== 'ok') this.toast(r); this.career('camp'); }, coach: v => { const r = buyCoach(v); if (r !== 'ok') this.toast(r); this.career('coach'); },
      prep: v => { const r = buyPrep(v); if (r !== 'ok') this.toast(r); this.career('prep'); }, wc: v => { profile.weightClass = v as 'light'; saveProfile(); this.career('class'); },
    }, 'bgfull');
  }

  // ---------------------------------------------------------------- online
  private online() {
    const url = storage.get('serverUrl', 'ws://localhost:8080');
    this.go(`${this.head('Онлайн')}<div class="panel"><div class="mut">Настоящие игроки через WebSocket-сервер. Результат определяет сервер (он запускает ту же симуляцию на ваших пересланных вводах), а не вы. Сервер: <code>npm run server</code>. С GitHub Pages (https) нужен адрес <b>wss://</b>.</div></div>
      <div class="set"><label>Адрес сервера</label><input type="text" id="surl" value="${esc(url)}" style="width:min(300px,50vw)" data-c="url"></div><div class="set"><label>Имя в сети</label><input type="text" maxlength="18" value="${esc(profile.name)}" data-c="nm"></div>
      <div class="live" id="ostat">${esc(this.onlineStatus || 'Не подключено')}</div><div class="row"><button class="btn pri" data-a="find">Найти соперника</button><button class="btn" data-a="cancel">Отмена</button></div>`, {
      back: () => { this.hooks.onlineCancel(); this.menu(); }, url: v => storage.set('serverUrl', v.trim()), nm: v => { profile.name = v.trim().slice(0, 18) || 'Боец'; saveProfile(); },
      find: async () => { const u = (this.cur!.querySelector('#surl') as HTMLInputElement).value.trim(); storage.set('serverUrl', u); try { await this.hooks.onlineConnect(u, profile.name); this.hooks.onlineFind(); } catch { /* status shown */ } },
      cancel: () => this.hooks.onlineCancel(),
    }, 'bgfull');
  }

  // ---------------------------------------------------------------- roster / editor / shop
  private roster(sel?: string) {
    const r = ROSTER_BY_ID[sel ?? (profile.playAs !== 'custom' ? profile.playAs : ROSTER[0].id)] as RosterFighter; this.hooks.preview(r.look, r.gait, r.stance);
    this.go(`${this.head('Персонажи')}<div class="pick">${ROSTER.map(x => `<div class="card ${x.id === r.id ? 'sel' : ''}" data-a="sel" data-v="${x.id}"><h3>${x.nick}</h3><div class="mut">${x.country} · ${x.style}</div></div>`).join('')}</div>
      <div class="hero"><div class="panel col" style="width:min(340px,48vw)"><div class="big">${r.name}</div><div class="mut">«${r.nick}» · ${r.style} · ${r.stance === 1 ? 'правша' : 'левша'}</div>${statBars(r.stats)}
      <div class="kv"><span>Рост / вес</span><b>${r.look.height} см / ${r.look.weight} кг</b></div><div class="kv"><span>Телосложение</span><b>${({ lean: 'Худой', athletic: 'Атлетичный', heavy: 'Массивный', muscular: 'Мускулистый' } as Record<string, string>)[r.look.build]}</b></div><div class="kv"><span>ИИ-стиль</span><b>${AI_PROFILES[r.ai].name}</b></div><div class="mut">${r.trait}</div><div class="mut">${r.blurb}</div></div>
      <div class="col"><button class="btn pri" data-a="use" data-v="${r.id}">Играть за него</button><button class="btn" data-a="mine">Свой боец</button><button class="btn" data-a="edit">Редактор персонажа</button></div></div>`, {
      back: () => this.menu(), sel: v => this.roster(v), use: v => { profile.playAs = v; saveProfile(); this.toast(`Вы играете за: ${ROSTER_BY_ID[v].nick}`); }, mine: () => { profile.playAs = 'custom'; saveProfile(); this.toast('Вы играете за своего бойца'); }, edit: () => this.editor(),
    }, 'bg');
  }
  private editor(tab = 'Лицо') {
    const L = profile.look; this.hooks.preview(L, { bounce: 1, sway: 0.7, stride: 1, victory: 'arms' }); const upd = (p: Partial<Appearance>) => { Object.assign(profile.look, p); saveProfile(); this.hooks.preview(profile.look); };
    const sw = (key: keyof Appearance, list: string[]) => `<div class="sw">${list.map(c => `<i style="background:${c}" class="${L[key] === c ? 'on' : ''}" data-a="sw" data-v="${key}|${c}"></i>`).join('')}</div>`;
    const sl = (key: keyof Appearance, label: string, min: number, max: number, step: number) => `<div class="set"><label>${label}</label><input type="range" min="${min}" max="${max}" step="${step}" value="${L[key] as number}" data-i="r:${key}"><span class="v">${L[key]}</span></div>`;
    const col = (key: keyof Appearance, label: string) => `<div class="set"><label>${label}</label><input type="color" value="${L[key] as string}" data-i="c:${key}"></div>`;
    const sel = (key: keyof Appearance, label: string, opts: [string, string][]) => `<div class="set"><label>${label}</label><select data-c="s:${key}">${opts.map(([v, n]) => `<option value="${v}" ${L[key] === v ? 'selected' : ''}>${n}</option>`).join('')}</select></div>`;
    const tg = (key: keyof Appearance, label: string) => `<div class="set"><label>${label}</label><div class="toggle ${L[key] ? 'on' : ''}" data-a="tg" data-v="${key}"></div></div>`;
    const tabs: Record<string, string> = {
      'Лицо': `<div class="set"><label>Имя</label><input type="text" maxlength="18" value="${esc(profile.name)}" data-c="name"></div><label class="mut">Цвет кожи</label>${sw('skin', SKINS)}${sl('jaw', 'Челюсть', 0, 1, 0.05)}${sl('brow', 'Брови', 0, 1, 0.05)}${sl('nose', 'Нос', 0, 1, 0.05)}${col('eyeColor', 'Цвет глаз')}
        ${sel('hair', 'Причёска', [['bald', 'Лысый'], ['buzz', 'Ёжик'], ['short', 'Короткая'], ['mohawk', 'Ирокез'], ['long', 'Длинные'], ['afro', 'Афро'], ['bun', 'Пучок']])}${col('hairColor', 'Цвет волос')}`,
      'Тело': `${sel('build', 'Телосложение', [['lean', 'Худой'], ['athletic', 'Атлетичный'], ['heavy', 'Массивный'], ['muscular', 'Мускулистый']])}${sl('height', 'Рост, см', 160, 205, 1)}${sl('weight', 'Вес, кг', 55, 120, 1)}${sl('muscle', 'Мышечная масса', 0, 1, 0.05)}`,
      'Одежда': `${col('gloves', 'Перчатки')}${col('shorts', 'Шорты')}${col('shortsTrim', 'Окантовка шорт')}${col('shoes', 'Обувь')}${sel('accessory', 'Аксессуар', [['none', 'Нет'], ['headband', 'Повязка'], ['chain', 'Цепь'], ['wraps', 'Бинты'], ['scar', 'Шрам'], ['tattoo', 'Татуировка']])}${col('accessoryColor', 'Цвет аксессуара')}`,
      'Защита': `${tg('headgear', 'Шлем')}${tg('chest', 'Защита корпуса')}${tg('shin', 'Щитки на голени')}${tg('mouthguard', 'Капа')}${col('gearColor', 'Цвет экипировки')}`,
    };
    this.go(`${this.head('Редактор персонажа')}<div class="tabs">${Object.keys(tabs).map(t => `<button class="tab ${t === tab ? 'on' : ''}" data-a="tab" data-v="${t}">${t}</button>`).join('')}</div>
      <div class="row grow" style="align-items:stretch;min-height:0"><div class="scroll panel" style="width:min(420px,60vw)">${tabs[tab]}</div><div class="sp"></div></div><div class="mut">Перетащите по экрану, чтобы вращать бойца. Рост и вес меняют пропорции и дальность ударов.</div>`, {
      back: () => this.menu(), tab: v => this.editor(v), sw: v => { const [k, c] = v.split('|'); upd({ [k]: c } as Partial<Appearance>); this.editor(tab); },
      tg: (v, el) => { upd({ [v]: !(profile.look as unknown as Record<string, boolean>)[v] } as Partial<Appearance>); el.classList.toggle('on'); }, name: v => { profile.name = v.trim().slice(0, 18) || 'Боец'; saveProfile(); },
    }, 'bg');
    this.cur!.addEventListener('input', e => { const t = e.target as HTMLInputElement; const d = t.dataset.i; if (!d) return; const [k, key] = d.split(':'); if (k === 'r') { upd({ [key]: Number(t.value) } as Partial<Appearance>); (t.nextElementSibling as HTMLElement).textContent = t.value; } if (k === 'c') upd({ [key]: t.value } as Partial<Appearance>); });
    this.cur!.addEventListener('change', e => { const t = e.target as HTMLSelectElement; const d = t.dataset.c; if (!d || !d.startsWith('s:')) return; const key = d.slice(2); upd({ [key]: t.value as HairStyle | Build | Accessory } as Partial<Appearance>); });
  }
  private shop(tab = 'gloves') {
    this.hooks.preview(profile.look, { bounce: 1, sway: 0.7, stride: 1, victory: 'arms' });
    const tabs: [string, string][] = [['gloves', 'Перчатки'], ['shorts', 'Шорты'], ['shoes', 'Обувь'], ['gear', 'Защита'], ['accessory', 'Аксессуары']];
    const items = SHOP.filter(i => i.slot === tab);
    this.go(`${this.head('Магазин', 'back', `<span class="money big">${profile.money}</span>`)}<div class="tabs">${tabs.map(([k, l]) => `<button class="tab ${k === tab ? 'on' : ''}" data-a="tab" data-v="${k}">${l}</button>`).join('')}</div>
      <div class="scroll grow" style="width:min(520px,62vw)">${items.map(i => { const own = profile.owned.includes(i.id), on = Object.entries(i.apply).every(([k, v]) => (profile.look as unknown as Record<string, unknown>)[k] === v); return `<div class="panel row" style="margin-bottom:8px"><div class="grow"><b>${i.name}</b><div class="mut">${i.bonus ? Object.entries(i.bonus).map(([k, v]) => `+${v} ${({ power: 'сила', speed: 'скорость', defense: 'защита', stamina: 'выносл.', accuracy: 'точность' } as Record<string, string>)[k]}`).join(', ') : 'Косметика'}${i.minLevel ? ` · ур. ${i.minLevel}` : ''}</div></div>
        ${own ? `<button class="btn small ${on ? 'sel' : ''}" data-a="eq" data-v="${i.id}">${on ? 'Надето' : 'Надеть'}</button>` : `<button class="btn small pri" data-a="buy" data-v="${i.id}">${i.price}</button>`}</div>`; }).join('')}</div>`, {
      back: () => this.menu(), tab: v => this.shop(v), eq: v => { equip(v); this.shop(tab); }, buy: v => { const r = buy(v); this.toast(r === 'ok' ? 'Куплено!' : r); if (r === 'ok') equip(v); this.shop(tab); },
    }, 'bg');
  }

  // ---------------------------------------------------------------- stats
  private stats() {
    const s = profile.stats, acc = s.thrown ? Math.round((s.landed / s.thrown) * 100) : 0;
    const world = [...ROSTER.map(r => ({ n: r.name, p: r.rank * 80 })), { n: profile.name + ' (вы)', p: profile.career.points * 6 + profile.level * 20 + s.wins * 10 }].sort((a, b) => b.p - a.p);
    this.go(`${this.head('Статистика')}<div class="scroll grow"><div class="grid"><div class="panel"><h3>Карьера</h3><div class="kv"><span>Боёв</span><b>${s.fights}</b></div><div class="kv"><span>Побед / ничьих / поражений</span><b>${s.wins} / ${s.draws} / ${s.losses}</b></div><div class="kv"><span>Нокаутов</span><b>${s.kos}</b></div><div class="kv"><span>Точность</span><b>${acc}%</b></div><div class="kv"><span>Нанесено урона</span><b>${Math.round(s.damage)}</b></div><div class="kv"><span>Комбинаций</span><b>${s.combos}</b></div><div class="kv"><span>Идеальных защит</span><b>${s.perfects}</b></div></div>
      <div class="panel"><h3>Рекорды</h3><div class="kv"><span>Макс. серия попаданий</span><b>${profile.records.bestCombo}</b></div><div class="kv"><span>Быстрейший нокаут, сек</span><b>${profile.records.fastestKo || '—'}</b></div><div class="kv"><span>Максимум урона за бой</span><b>${profile.records.mostDamage}</b></div><div class="kv"><span>Выживание</span><b>${profile.records.survival}</b></div><div class="kv"><span>Бесконечная битва</span><b>${profile.records.endless}</b></div><div class="kv"><span>Репутация</span><b>${profile.career.rep}</b></div></div>
      <div class="panel"><h3>Мировой рейтинг</h3>${world.slice(0, 8).map((w, i) => `<div class="kv"><span>${i + 1}. ${esc(w.n)}</span><b>${w.p}</b></div>`).join('')}</div></div>
      <h3 style="margin:12px 0 6px">История боёв</h3><table><tr><th>Итог</th><th>Соперник</th><th>Способ</th><th>Режим</th></tr>${profile.history.slice(0, 10).map(h => `<tr><td class="${h.res === 'D' ? '' : h.res}">${h.res === 'W' ? 'ПОБЕДА' : h.res === 'L' ? 'ПОРАЖ.' : 'НИЧЬЯ'}</td><td>${esc(h.opp)}</td><td>${h.method}</td><td>${h.mode}</td></tr>`).join('') || '<tr><td colspan="4" class="mut">Пока пусто</td></tr>'}</table>
      <h3 style="margin:12px 0 6px">Достижения</h3><div class="grid">${ACHIEVEMENTS.map(a => `<div class="card ${profile.achievements.includes(a.id) ? 'sel' : 'lock'}"><h3>${a.name}</h3><div class="mut">${a.desc}</div>${a.reward ? `<div class="money">+${a.reward}</div>` : ''}</div>`).join('')}</div></div>`, { back: () => this.menu() }, 'bgfull');
  }

  // ---------------------------------------------------------------- settings
  settings(tab: string, back: () => void) {
    this.lastTab = tab; this.back = back; const aa = settings.antialias;
    const rows = DEFS.filter(d => d.tab === tab).map(d => {
      const v = settings[d.key];
      if (d.t === 'b') return `<div class="set"><label>${d.label}</label><div class="toggle ${v ? 'on' : ''}" data-a="tg" data-v="${d.key}"></div></div>`;
      if (d.t === 's') return `<div class="set"><label>${d.label}</label><select data-c="s:${d.key}">${d.opts!.map(([o, n]) => `<option value="${o}" ${String(v) === o ? 'selected' : ''}>${n}</option>`).join('')}</select></div>`;
      return `<div class="set"><label>${d.label}</label><input type="range" min="${d.min}" max="${d.max}" step="${d.step}" value="${v}" data-i="r:${d.key}"><span class="v">${d.pct ? Math.round(Number(v) * 100) + '%' : String(Math.round(Number(v) * 100) / 100)}</span></div>`;
    }).join('');
    const extra = tab === 'Управление' ? `<div class="row wrap"><button class="btn small" data-a="edit">Редактор раскладки</button><button class="btn small red" data-a="rst">Сбросить раскладку</button></div>`
      : tab === 'Графика' ? `<div class="row wrap"><button class="btn small" data-a="perf">Экран FPS</button><button class="btn small" data-a="stress">Стресс-тест</button><button class="btn small" data-a="auto">Определить автоматически</button></div>`
      : tab === 'Игра' ? `<div class="row wrap"><button class="btn small red" data-a="reset">Сбросить настройки</button><button class="btn small red" data-a="wipe">Стереть прогресс</button></div>` : '';
    const s = this.go(`${this.head('Настройки')}<div class="tabs">${TABS.map(t => `<button class="tab ${t === tab ? 'on' : ''}" data-a="tab" data-v="${t}">${t}</button>`).join('')}</div><div class="scroll grow panel">${rows}</div>${extra}`, {
      back: () => { if (settings.antialias !== aa) { this.toast('Перезапуск для применения сглаживания'); setTimeout(() => location.reload(), 900); return; } back(); },
      tab: v => this.settings(v, back), tg: (v, el) => { setSettings({ [v]: !settings[v as keyof Settings] } as Partial<Settings>); el.classList.toggle('on'); },
      edit: () => this.controlEditor(), rst: () => { this.hooks.resetControls(); this.toast('Раскладка сброшена'); }, perf: () => this.perf(), stress: () => this.hooks.stress(),
      auto: () => { const d = detectPreset(); applyPreset(d.preset); this.toast(`Пресет: ${d.preset} (${d.reason})`); this.settings(tab, back); },
      reset: () => { resetSettings(); this.toast('Настройки сброшены'); this.settings(tab, back); }, wipe: () => { if (confirm('Стереть весь прогресс?')) { resetProfile(); this.toast('Прогресс стёрт'); this.menu(); } },
    }, 'bgfull');
    s.addEventListener('input', e => { const t = e.target as HTMLInputElement; const d = t.dataset.i; if (!d?.startsWith('r:')) return; const key = d.slice(2) as keyof Settings, def = DEFS.find(x => x.key === key)!; setSettings({ [key]: Number(t.value) } as Partial<Settings>); (t.nextElementSibling as HTMLElement).textContent = def.pct ? Math.round(Number(t.value) * 100) + '%' : String(Math.round(Number(t.value) * 100) / 100); });
    s.addEventListener('change', e => {
      const t = e.target as HTMLSelectElement; const d = t.dataset.c; if (!d?.startsWith('s:')) return; const key = d.slice(2) as keyof Settings; const cur = settings[key];
      const val = typeof cur === 'number' ? Number(t.value) : t.value; setSettings({ [key]: val } as Partial<Settings>);
      if (key === 'preset') applyPreset(t.value as Preset);
      if (key === 'mode') { const m = t.value; if (m === 'performance') applyPreset('low'); else if (m === 'quality') applyPreset('high'); else if (m === 'power') { applyPreset('low'); setSettings({ fpsCap: 30, resScale: 0.7 }); } else applyPreset(detectPreset().preset); setSettings({ mode: m as Settings['mode'] }); this.settings(tab, back); }
      if (key === 'preset') this.settings(tab, back);
    });
    void PRESETS;
  }
  private controlEditor() {
    this.clear(); this.hooks.editControls(true);
    const bar = document.createElement('div'); bar.className = 'editbar'; bar.innerHTML = `<span class="mut">Перетаскивайте кнопки пальцем</span><button class="btn small" data-m="-">Меньше</button><button class="btn small" data-m="+">Больше</button><label class="mut">Прозр. <input type="range" min="0.2" max="1" step="0.05" value="${settings.btnOpacity}" data-o></label><button class="btn small pri" data-s>Сохранить</button><button class="btn small red" data-r>Сброс</button>`;
    this.root.appendChild(bar);
    bar.addEventListener('click', e => { const t = e.target as HTMLElement; if (t.dataset.m) this.hooks.resizeSel(t.dataset.m === '+' ? 0.1 : -0.1); if (t.hasAttribute('data-s')) { this.hooks.saveControls(); setSettings({ layout: 'custom' }); this.hooks.editControls(false); bar.remove(); this.toast('Раскладка сохранена'); this.settings('Управление', this.back); } if (t.hasAttribute('data-r')) { this.hooks.resetControls(); this.toast('Сброшено'); } });
    bar.addEventListener('input', e => { const t = e.target as HTMLInputElement; if (t.hasAttribute('data-o')) setSettings({ btnOpacity: Number(t.value) }); });
  }
  private perf() {
    const s = this.go(`${this.head('Проверка производительности')}<div class="panel grid" id="pf"></div><div class="row"><button class="btn" data-a="stress">Стресс-тест (10 с)</button></div><div class="mut">Показатели берутся с работающей 3D-сцены. FPS ниже 30 — снизьте пресет.</div>`, { back: () => this.settings('Графика', this.back), stress: () => this.hooks.stress() }, 'bgfull');
    const draw = () => { const p = this.hooks.perfStats(), el = s.querySelector('#pf'); if (el) el.innerHTML = [['FPS', p.fps], ['Мин. FPS', p.min], ['Кадр, мс', p.ms], ['Draw calls', p.calls], ['Треугольников', p.tris], ['Память', p.mem], ['Разрешение', p.res], ['Пресет', p.preset]].map(([k, v]) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`).join(''); };
    draw(); this.perfT = window.setInterval(draw, 300);
  }

  // ---------------------------------------------------------------- pause / result
  pause(canTactic: boolean) {
    this.go(`<div class="col" style="margin:auto;align-items:stretch;width:min(340px,80vw)"><h2>Пауза</h2><button class="btn pri" data-a="resume">Продолжить</button>
      ${canTactic ? `<h3>Тактика (тактическая пауза)</h3><div class="row wrap">${(['balanced', 'aggressive', 'defensive', 'counter'] as Tactic[]).map(t => `<button class="chipbtn" data-a="tac" data-v="${t}">${({ balanced: 'Баланс', aggressive: 'Атака', defensive: 'Защита', counter: 'Контратака' })[t]}</button>`).join('')}</div>` : ''}
      <button class="btn" data-a="set">Настройки</button><button class="btn red" data-a="quit">Выйти из боя</button></div>`, {
      resume: () => this.hooks.resume(), tac: (v, el) => { this.hooks.setTactic(v as Tactic); el.parentElement!.querySelectorAll('.chipbtn').forEach(c => c.classList.remove('on')); el.classList.add('on'); this.toast('Тактика выбрана'); },
      set: () => this.settings(this.lastTab, () => this.pause(canTactic)), quit: () => this.hooks.quit(),
    }, 'bgfull');
  }
  result(setup: FightSetup, res: FightResult, mr: ModeResult, online = false) {
    const won = res.winner === 0, rw = mr.rewards, st = res.st;
    const how = res.method === 'KO' ? 'НОКАУТ' : res.method === 'TKO' ? 'ТЕХНИЧЕСКИЙ НОКАУТ' : res.method === 'QUIT' ? 'ПРОТИВНИК ВЫБЫЛ' : res.method === 'DRAW' ? 'НИЧЬЯ' : `РЕШЕНИЕ СУДЕЙ${res.decision ? ' · ' + ({ unanimous: 'единогласное', majority: 'большинством', split: 'раздельное', draw: '' })[res.decision] : ''}`;
    const cards = res.cards.length && res.cards[0].length ? `<table><tr><th>Судья</th>${res.cards[0].map((_, i) => `<th>Р${i + 1}</th>`).join('')}<th>Итого</th></tr>${res.cards.map((j, i) => `<tr><td>${i + 1}</td>${j.map(r => `<td>${r[0]}–${r[1]}</td>`).join('')}<td><b>${j.reduce((a, r) => a + r[0], 0)}–${j.reduce((a, r) => a + r[1], 0)}</b></td></tr>`).join('')}</table>` : '';
    const row = (k: string, a: number | string, b: number | string) => `<tr><td>${a}</td><th style="text-align:center">${k}</th><td style="text-align:right">${b}</td></tr>`;
    const bracketHtml = bracket && setup.modeId === 'tournament' ? `<div class="mut">${bracket.rounds.map((r, i) => `<b>${['1/4', '1/2', 'Финал'][i]}:</b> ${r.map(m => `${esc(m.a)} – ${esc(m.b)} → <b>${esc(m.w)}</b>`).join('; ')}`).join('<br>')}</div>` : '';
    const leagueHtml = league && setup.modeId === 'championship' ? `<table><tr><th>Участник</th><th>О</th><th>В</th><th>П</th></tr>${league.rows.map(r => `<tr><td>${esc(r.name)}</td><td><b>${r.pts}</b></td><td>${r.w}</td><td>${r.l}</td></tr>`).join('')}</table>` : '';
    this.go(`<div class="col scroll grow" style="align-items:center;text-align:center;gap:6px;width:100%">${won && (CAREER_BELTS && profile.titles.length) && mr.lines.some(l => l.includes('Получен титул') || l.includes('кубок')) ? '<div class="trophy">🏆</div>' : ''}
      <div class="big" style="font-size:clamp(40px,9vw,84px)">${won ? 'ПОБЕДА' : res.winner < 0 ? 'НИЧЬЯ' : 'ПОРАЖЕНИЕ'}</div><h3>${how}</h3><div class="mut">${esc(res.names[0])} vs ${esc(res.names[1])} · раунд ${res.round}</div>
      <table style="max-width:420px">${row('Попадания', st[0].landed + '/' + st[0].thrown, st[1].landed + '/' + st[1].thrown)}${row('Урон', Math.round(st[0].damage), Math.round(st[1].damage))}${row('Блоки', st[0].blocked, st[1].blocked)}${row('Уклонения', st[0].dodged, st[1].dodged)}${row('Комбо', st[0].combos, st[1].combos)}${row('Нокдауны', st[0].knockdowns, st[1].knockdowns)}</table>${cards}${bracketHtml}${leagueHtml}
      ${mr.lines.map(l => `<div class="mut" style="color:var(--text)">${esc(l)}</div>`).join('')}
      ${rw ? `<div class="row wrap" style="justify-content:center"><div class="panel">+<b class="num" data-count="${rw.xp}">0</b> опыта</div><div class="panel">+<b class="num money" data-count="${rw.money}">0</b> денег</div></div>
      ${rw.levelUps.length ? `<div class="panel unlock"><span class="tag new">УРОВЕНЬ ${rw.levelUps[rw.levelUps.length - 1]}</span> ${rw.newMoves.length ? 'Новые удары: ' + rw.newMoves.join(', ') + '. ' : ''}${rw.newCombos.length ? 'Новые комбинации: ' + rw.newCombos.join(', ') : ''}</div>` : ''}
      ${rw.achievements.map(a => `<div class="panel unlock"><span class="tag gold">ДОСТИЖЕНИЕ</span> ${a}</div>`).join('')}` : ''}</div>
      <div class="row wrap" style="justify-content:center">${mr.next ? '<button class="btn pri" data-a="next">Следующий бой</button>' : ''}${!online && !mr.next ? '<button class="btn" data-a="again">Реванш</button>' : ''}${!online ? '<button class="btn" data-a="replay">Повтор</button>' : ''}<button class="btn ${mr.next || online ? '' : 'pri'}" data-a="menu">В меню</button></div>`, {
      next: () => this.hooks.next(mr.next!), again: () => this.hooks.rematch(), replay: () => this.hooks.replay(), menu: () => this.hooks.menu(),
    }, `bgfull result ${won ? 'win' : 'lose'}`);
  }
}
void esc;
