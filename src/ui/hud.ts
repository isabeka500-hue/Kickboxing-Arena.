import type { Fight } from '../combat/fight';
import { ComboDef, comboProgress } from '../combat/combos';
import { DIR_ARROW, MOVES } from '../combat/moves';

const el = <T extends HTMLElement = HTMLElement>(html: string): T => { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstElementChild as T; };

export class Hud {
  root: HTMLElement; you = 0; private q: Record<string, HTMLElement> = {}; private lastCombo = 0; private dots: string[] = []; private fx: HTMLElement; private vig: HTMLElement;
  onPause: () => void = () => {}; onTactic: () => void = () => {};
  constructor(root: HTMLElement, fxLayer: HTMLElement) {
    this.root = root; this.fx = fxLayer;
    root.innerHTML = `
    <div class="hud-top">
      <div class="fp" id="fp0"><div class="nm"><span data-k="n0"></span> <small data-k="s0"></small></div><div class="hp"><div class="g" data-k="g0"></div><div class="f" data-k="f0"></div></div><div class="st"><i data-k="st0"></i></div><div class="mini"><span>ПОПАД <b data-k="l0">0</b></span><span>НД <b data-k="k0">0</b></span></div></div>
      <div class="mid"><div class="rnd" data-k="rnd"></div><div class="timer" data-k="tm">0:00</div><div class="pips" data-k="pips"></div></div>
      <div class="fp r" id="fp1"><div class="nm"><small data-k="s1"></small> <span data-k="n1"></span></div><div class="hp"><div class="g" data-k="g1"></div><div class="f" data-k="f1"></div></div><div class="st"><i data-k="st1"></i></div><div class="mini"><span>НД <b data-k="k1">0</b></span><span>ПОПАД <b data-k="l1">0</b></span></div></div>
    </div>
    <div class="combo" data-k="combo"></div><div class="hitind" data-k="hits"></div>
    <button class="tact" data-k="tact">ТАКТИКА</button><button class="pause" data-k="pause">❚❚</button><div class="hint" data-k="hint"></div>`;
    root.querySelectorAll<HTMLElement>('[data-k]').forEach(e => { this.q[e.dataset.k!] = e; });
    this.q.pause.addEventListener('click', () => this.onPause()); this.q.tact.addEventListener('click', () => this.onTactic());
    this.vig = el('<div class="vig"></div>'); fxLayer.appendChild(this.vig);
  }
  show(f: Fight, you: number, tactic: boolean, names: [string, string], stances = true) {
    this.you = you; this.root.style.display = 'block'; this.dots = []; this.q.hits.innerHTML = '';
    this.q.n0.textContent = names[0]; this.q.n1.textContent = names[1]; this.q.s0.textContent = stances ? '' : ''; this.q.s1.textContent = '';
    this.q.tact.style.display = tactic ? 'block' : 'none';
    this.q.pips.innerHTML = Array.from({ length: Math.min(f.rules.rounds, 12) }, () => '<i></i>').join(''); this.q.hint.innerHTML = ''; this.q.combo.innerHTML = '';
    if (f.rules.practice) { (this.root.querySelector('.mid') as HTMLElement).style.visibility = 'hidden'; } else (this.root.querySelector('.mid') as HTMLElement).style.visibility = 'visible';
  }
  hide() { this.root.style.display = 'none'; this.fx.querySelectorAll('.flash,.banner,.pop,.count').forEach(e => e.remove()); this.vig.classList.remove('low'); }
  update(f: Fight) {
    for (let i = 0; i < 2; i++) {
      const p = f.f[i], hp = Math.max(0, p.hp / p.maxHp) * 100, st = Math.max(0, p.stam / p.maxStam) * 100;
      this.q['f' + i].style.width = hp + '%'; this.q['g' + i].style.width = hp + '%'; (this.q['f' + i].parentElement as HTMLElement).classList.toggle('low', hp < 25);
      this.q['st' + i].style.width = st + '%'; (this.q['st' + i].parentElement as HTMLElement).classList.toggle('low', st < 22);
      this.q['l' + i].textContent = String(p.st.landed); this.q['k' + i].textContent = String(p.st.knockdowns);
    }
    const t = Math.max(0, f.roundT), m = Math.floor(t / 60), s = Math.floor(t % 60); this.q.tm.textContent = `${m}:${String(s).padStart(2, '0')}`;
    this.q.rnd.textContent = f.phase === 'break' ? 'ПЕРЕРЫВ' : `РАУНД ${f.round}`;
    this.q.pips.querySelectorAll('i').forEach((e, i) => e.classList.toggle('on', i < f.round));
    const me = f.f[this.you], cc = me.comboCount;
    if (cc >= 2) { if (cc !== this.lastCombo) { this.q.combo.innerHTML = `<b>${cc}</b>ПОПАДАНИЙ`; this.q.combo.classList.remove('hit'); void this.q.combo.offsetWidth; this.q.combo.classList.add('hit'); } } else if (this.lastCombo >= 2) this.q.combo.innerHTML = '';
    this.lastCombo = cc;
    this.vig.classList.toggle('low', me.hp / me.maxHp < 0.22 && f.phase === 'round');
  }
  hitDot(part: string) { this.dots.push(part === 'head' ? 'h' : part === 'body' ? 'b' : 'l'); if (this.dots.length > 8) this.dots.shift(); this.q.hits.innerHTML = this.dots.map(d => `<i class="${d}"></i>`).join(''); }
  /** training: show the combo sequence and how far the player got */
  hint(c: ComboDef | null, f: Fight) {
    if (!c) { this.q.hint.innerHTML = ''; return; }
    const prog = comboProgress(c, f.f[this.you].history, f.time);
    this.q.hint.innerHTML = `<span class="chip" style="border-color:var(--tape)">${c.name}</span>` + c.seq.map((id, i) => `<span class="chip ${i < prog ? 'done' : i === prog ? 'next' : ''}">${MOVES[id].name.split(' ')[0]} ${DIR_ARROW(id)}</span>`).join('');
  }
  banner(text: string, cls = '', ms = 1600) { const b = el(`<div class="banner ${cls}">${text}</div>`); b.style.animationDuration = ms + 'ms'; this.fx.appendChild(b); setTimeout(() => b.remove(), ms + 100); }
  pop(text: string, cls = '') { const p = el(`<div class="pop ${cls}">${text}</div>`); this.fx.appendChild(p); setTimeout(() => p.remove(), 1200); }
  count(n: number | string) { const c = el(`<div class="count">${n}</div>`); this.fx.appendChild(c); setTimeout(() => c.remove(), 650); }
  flash(color: string, ms = 250) { const f = el('<div class="flash"></div>'); f.style.background = color; f.style.animationDuration = ms + 'ms'; this.fx.appendChild(f); setTimeout(() => f.remove(), ms + 50); }
}
