import type { Fight } from '../combat/fight';
import { ACTION_BY_ID } from '../combat/actions';
import { Lesson, LessonView, buttonText, lessonRange } from '../game/lessons';

const el = <T extends HTMLElement = HTMLElement>(html: string): T => { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstElementChild as T; };

export class Hud {
  root: HTMLElement; you = 0; private q: Record<string, HTMLElement> = {}; private lastCombo = 0; private dots: string[] = []; private fx: HTMLElement; private vig: HTMLElement; private lessonEl: HTMLElement | null = null; private lessonSig = '';
  onPause: () => void = () => {}; onTactic: () => void = () => {}; onLesson: (a: 'demo' | 'next' | 'exit') => void = () => {};
  constructor(root: HTMLElement, fxLayer: HTMLElement) {
    this.root = root; this.fx = fxLayer;
    root.innerHTML = `
    <div class="hud-top">
      <div class="fp" id="fp0"><div class="nm"><span data-k="n0"></span></div><div class="hp"><div class="g" data-k="g0"></div><div class="f" data-k="f0"></div></div><div class="st"><i data-k="st0"></i></div><div class="mini"><span>ОЧКИ <b class="pts" data-k="p0">0</b></span><span>ПОПАД <b data-k="l0">0</b></span><span>НД <b data-k="k0">0</b></span></div></div>
      <div class="mid"><div class="rnd" data-k="rnd"></div><div class="timer" data-k="tm">0:00</div><div class="pips" data-k="pips"></div><div class="mini" style="justify-content:center"><span data-k="cards"></span></div><div class="btnrow"><button data-k="tact">ТАКТИКА</button><button data-k="pause">❚❚</button></div></div>
      <div class="fp r" id="fp1"><div class="nm"><span data-k="n1"></span></div><div class="hp"><div class="g" data-k="g1"></div><div class="f" data-k="f1"></div></div><div class="st"><i data-k="st1"></i></div><div class="mini"><span>НД <b data-k="k1">0</b></span><span>ПОПАД <b data-k="l1">0</b></span><span>ОЧКИ <b class="pts" data-k="p1">0</b></span></div></div>
    </div>
    <div class="combo" data-k="combo"></div><div class="hitind" data-k="hits"></div>`;
    root.querySelectorAll<HTMLElement>('[data-k]').forEach(e => { this.q[e.dataset.k!] = e; });
    this.q.pause.addEventListener('click', () => this.onPause()); this.q.tact.addEventListener('click', () => this.onTactic());
    this.vig = el('<div class="vig"></div>'); fxLayer.appendChild(this.vig);
  }
  show(f: Fight, you: number, tactic: boolean, names: [string, string]) {
    this.you = you; this.root.style.display = 'block'; this.dots = []; this.q.hits.innerHTML = '';
    this.q.n0.textContent = names[0]; this.q.n1.textContent = names[1]; this.q.tact.style.display = tactic ? 'block' : 'none';
    this.q.pips.innerHTML = Array.from({ length: Math.min(f.rules.rounds, 12) }, () => '<i></i>').join(''); this.q.combo.innerHTML = ''; this.clearLesson();
    const mid = this.root.querySelector('.mid') as HTMLElement; mid.querySelectorAll('.rnd,.timer,.pips').forEach(e => ((e as HTMLElement).style.visibility = f.rules.practice ? 'hidden' : 'visible'));
  }
  hide() { this.root.style.display = 'none'; this.fx.querySelectorAll('.flash,.banner,.pop,.count,.intro').forEach(e => e.remove()); this.vig.classList.remove('low'); this.clearLesson(); }
  update(f: Fight) {
    for (let i = 0; i < 2; i++) {
      const p = f.f[i], hp = Math.max(0, p.hp / p.maxHp) * 100, st = Math.max(0, p.stam / p.maxStam) * 100;
      this.q['f' + i].style.width = hp + '%'; this.q['g' + i].style.width = hp + '%'; (this.q['f' + i].parentElement as HTMLElement).classList.toggle('low', hp < 25);
      this.q['st' + i].style.width = st + '%'; (this.q['st' + i].parentElement as HTMLElement).classList.toggle('low', st < 22);
      this.q['l' + i].textContent = String(p.st.landed); this.q['k' + i].textContent = String(p.st.knockdowns); this.q['p' + i].textContent = String(Math.round(p.st.score));
    }
    const t = Math.max(0, f.roundT), m = Math.floor(t / 60), s = Math.floor(t % 60); this.q.tm.textContent = `${m}:${String(s).padStart(2, '0')}`;
    this.q.rnd.textContent = f.phase === 'break' ? 'ПЕРЕРЫВ' : `РАУНД ${f.round}`;
    this.q.pips.querySelectorAll('i').forEach((e, i) => e.classList.toggle('on', i < f.round));
    if (f.cards[0].length) { const sum = (j: number, k: number) => f.cards[j].reduce((a, r) => a + r[k], 0); this.q.cards.innerHTML = 'СУДЬИ ' + [0, 1, 2].map(j => `${sum(j, 0)}–${sum(j, 1)}`).join(' · '); } else this.q.cards.textContent = '';
    const me = f.f[this.you], cc = me.comboCount;
    if (cc >= 2) { if (cc !== this.lastCombo) { this.q.combo.innerHTML = `<b>${cc}</b>ПОПАДАНИЙ`; this.q.combo.classList.remove('hit'); void this.q.combo.offsetWidth; this.q.combo.classList.add('hit'); } } else if (this.lastCombo >= 2) this.q.combo.innerHTML = '';
    this.lastCombo = cc; this.vig.classList.toggle('low', me.hp / me.maxHp < 0.22 && f.phase === 'round');
  }
  hitDot(part: string) { this.dots.push(part === 'head' ? 'h' : part === 'body' ? 'b' : 'l'); if (this.dots.length > 8) this.dots.shift(); this.q.hits.innerHTML = this.dots.map(d => `<i class="${d}"></i>`).join(''); }

  // ---- training lesson card
  clearLesson() { this.lessonEl?.remove(); this.lessonEl = null; this.lessonSig = ''; }
  lesson(v: LessonView, dist: number) {
    const l = v.lesson; if (!this.lessonEl) {
      this.lessonEl = el('<div class="lesson"></div>'); this.root.appendChild(this.lessonEl);
      this.lessonEl.addEventListener('click', e => { const a = (e.target as HTMLElement).dataset.l as 'demo' | 'next' | 'exit' | undefined; if (a) this.onLesson(a); });
    }
    const [lo, hi] = lessonRange(l), pct = (m: number) => Math.min(100, (m / 3) * 100);
    const needDist = l.kind === 'strike' || l.kind === 'combo';
    const sig = [v.ok, v.msg, v.pos, v.demo, v.done, needDist ? Math.round(dist * 10) : 0].join('|'); if (sig === this.lessonSig) return; this.lessonSig = sig;
    const chips = l.steps.length ? `<div class="steps">${l.steps.map((s, i) => `<span class="chip ${l.kind === 'combo' && i < v.pos ? 'done' : l.kind === 'combo' && i === v.pos ? 'next' : ''}">${i + 1}. ${ACTION_BY_ID[s]?.short ?? s} <small>${ACTION_BY_ID[s]?.key ?? ''}</small></span>`).join('')}</div>` : '';
    this.lessonEl.innerHTML = `<h4>${l.title}</h4>
      ${l.steps.length ? `<div class="st1">${l.steps.map(buttonText).join(' → ')}</div>` : ''}${chips}
      <div class="st1">${l.how.join(' ')}</div>
      ${needDist ? `<div class="st1">Дистанция ${lo.toFixed(1)}–${hi.toFixed(1)} м · сейчас <b style="color:${dist >= lo && dist <= hi ? 'var(--good)' : 'var(--bad)'}">${dist.toFixed(1)} м</b></div><div class="dist"><i style="left:${pct(lo)}%;width:${pct(hi) - pct(lo)}%"></i><b style="left:${pct(dist)}%"></b></div>` : ''}
      <div class="dots">${Array.from({ length: l.need }, (_, i) => `<i class="${i < v.ok ? 'on' : ''}"></i>`).join('')}</div>
      <div class="res ${v.good ? 'ok' : 'no'}">${v.msg}</div>
      <div class="row2"><button data-l="demo">ПОКАЗАТЬ</button><button data-l="next">ДАЛЬШЕ ›</button><button data-l="exit">ВЫХОД</button></div>`;
  }
  banner(text: string, cls = '', ms = 1600) { const b = el(`<div class="banner ${cls}">${text}</div>`); b.style.animationDuration = ms + 'ms'; this.fx.appendChild(b); setTimeout(() => b.remove(), ms + 100); }
  pop(text: string, cls = '') { const p = el(`<div class="pop ${cls}">${text}</div>`); this.fx.appendChild(p); setTimeout(() => p.remove(), 1200); }
  count(n: number | string) { const c = el(`<div class="count">${n}</div>`); this.fx.appendChild(c); setTimeout(() => c.remove(), 650); }
  flash(color: string, ms = 250) { const f = el('<div class="flash"></div>'); f.style.background = color; f.style.animationDuration = ms + 'ms'; this.fx.appendChild(f); setTimeout(() => f.remove(), ms + 50); }
  /** pre-fight presentation of the fighters */
  intro(a: { name: string; info: string }, b: { name: string; info: string }, ms = 4200) {
    const i = el(`<div class="intro"><div class="who"><b>${a.name}</b><span>${a.info}</span></div><div class="who r"><b>${b.name}</b><span>${b.info}</span></div></div>`); this.fx.appendChild(i); setTimeout(() => i.remove(), ms);
  }
}
export type { Lesson };
