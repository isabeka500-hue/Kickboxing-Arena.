import { storage } from '../storage/save';
import { settings } from '../settings/settings';
import { ACTION_BY_ID } from '../combat/actions';

/** One controller sample. `strike` is set on the single tick of a press (or ''), never by holding a button. */
export interface Pad { x: number; y: number; strike: string; block: boolean; blockLow: boolean; dodge: boolean; clinch: boolean; dash: boolean; stance: boolean }
type Edge = 'dodge' | 'clinch' | 'dash' | 'stance';
const EDGES: Edge[] = ['dodge', 'clinch', 'dash', 'stance'];
const STRIKES = ['L_straight', 'R_straight', 'L_hook', 'R_hook', 'uppercut', 'body', 'L_mid', 'R_mid', 'L_low', 'R_low', 'high', 'knee', 'counter'];

interface BtnDef { id: string; label: string; icon: string; x: number; y: number; s: number; cls?: string }
const lab = (id: string) => ACTION_BY_ID[id]?.short ?? id;
/** Centre positions as fractions of the screen. Hands on the far right, legs next to them, defence in the middle. */
const BASE: BtnDef[] = [
  { id: 'L_straight', label: lab('L_straight'), icon: '👊', x: 0.875, y: 0.4, s: 0.82, cls: 'h' }, { id: 'R_straight', label: lab('R_straight'), icon: '👊', x: 0.945, y: 0.4, s: 0.82, cls: 'h' },
  { id: 'L_hook', label: lab('L_hook'), icon: '🥊', x: 0.875, y: 0.58, s: 0.82, cls: 'h' }, { id: 'R_hook', label: lab('R_hook'), icon: '🥊', x: 0.945, y: 0.58, s: 0.82, cls: 'h' },
  { id: 'uppercut', label: lab('uppercut'), icon: '⤴', x: 0.875, y: 0.76, s: 0.82, cls: 'h' }, { id: 'body', label: lab('body'), icon: '🎯', x: 0.945, y: 0.76, s: 0.82, cls: 'h' },
  { id: 'L_mid', label: lab('L_mid'), icon: '🦵', x: 0.725, y: 0.4, s: 0.82, cls: 'l' }, { id: 'R_mid', label: lab('R_mid'), icon: '🦵', x: 0.795, y: 0.4, s: 0.82, cls: 'l' },
  { id: 'L_low', label: lab('L_low'), icon: '🦶', x: 0.725, y: 0.58, s: 0.82, cls: 'l' }, { id: 'R_low', label: lab('R_low'), icon: '🦶', x: 0.795, y: 0.58, s: 0.82, cls: 'l' },
  { id: 'high', label: lab('high'), icon: '⬆', x: 0.725, y: 0.76, s: 0.82, cls: 'l' }, { id: 'knee', label: lab('knee'), icon: '⚡', x: 0.795, y: 0.76, s: 0.82, cls: 'l' },
  { id: 'block', label: 'БЛОК ГОЛ', icon: '🛡', x: 0.63, y: 0.82, s: 0.95, cls: 'd' }, { id: 'blockLow', label: 'БЛОК КОР', icon: '🛡', x: 0.63, y: 0.62, s: 0.85, cls: 'd' },
  { id: 'dodge', label: 'УКЛОН', icon: '💨', x: 0.63, y: 0.43, s: 0.8, cls: 'd' }, { id: 'counter', label: lab('counter'), icon: '↩', x: 0.545, y: 0.43, s: 0.7, cls: 'd' },
  { id: 'clinch', label: 'КЛИНЧ', icon: '🤼', x: 0.545, y: 0.62, s: 0.62, cls: 'd' }, { id: 'dash', label: 'РЫВОК', icon: '»', x: 0.545, y: 0.82, s: 0.62, cls: 'd' },
  { id: 'stance', label: 'СТОЙКА', icon: '⇄', x: 0.63, y: 0.25, s: 0.55, cls: 'd' },
];
const PRESETS: Record<string, (b: BtnDef[]) => BtnDef[]> = {
  classic: b => b,
  compact: b => b.map(x => ({ ...x, x: 0.5 + (x.x - 0.5) * 0.84 + 0.08, y: 0.5 + (x.y - 0.5) * 0.9 + 0.04, s: x.s * 0.92 })),
  wide: b => b.map(x => ({ ...x, x: 0.5 + (x.x - 0.5) * 1.1, s: x.s * 1.08 })),
  thumbs: b => b.map(x => ({ ...x, s: x.s * 1.18 })),
};
export const LAYOUTS = Object.keys(PRESETS).concat('custom');

const KEYS1: Record<string, string> = { KeyJ: 'L_straight', KeyK: 'R_straight', KeyU: 'L_hook', KeyI: 'R_hook', KeyO: 'uppercut', KeyH: 'body', KeyZ: 'L_mid', KeyX: 'R_mid', KeyC: 'L_low', KeyV: 'R_low', KeyB: 'high', KeyN: 'knee', KeyE: 'counter' };
const KEYS2: Record<string, string> = { Numpad1: 'L_straight', Numpad2: 'R_straight', Numpad4: 'L_hook', Numpad5: 'R_hook', Numpad7: 'uppercut', Numpad8: 'body', Numpad6: 'R_mid', NumpadSubtract: 'L_mid', Numpad9: 'high', NumpadAdd: 'knee' };
const EDGE1: Record<string, Edge> = { Space: 'dodge', KeyQ: 'clinch', KeyR: 'dash', KeyT: 'stance' };
const EDGE2: Record<string, Edge> = { Numpad0: 'dodge', NumpadMultiply: 'clinch', NumpadDivide: 'dash', Enter: 'stance' };

export class Controls {
  private keys = new Set<string>(); private q: [string[], string[]] = [[], []]; private latch: [Record<Edge, boolean>, Record<Edge, boolean>] = [this.blank(), this.blank()];
  private pause = false; local2p = false; private prevPad = new Map<number, boolean[]>();
  private tx = 0; private ty = 0; private sx = 0; private sy = 0; private tHeld = { block: false, blockLow: false }; private touchOn = false;
  private root: HTMLElement; private layer: HTMLElement; private btns = new Map<string, HTMLElement>(); private joyEl!: HTMLElement; private knob!: HTMLElement;
  private custom: Record<string, { x: number; y: number; s: number }> = storage.get('touchLayout', {}); private editing = false; private sel = 'L_straight'; private joyPid = -1; private joyOx = 0; private joyOy = 0;
  onPause: () => void = () => {};
  constructor(root: HTMLElement) {
    this.root = root; this.layer = document.createElement('div'); this.layer.id = 'touch'; root.appendChild(this.layer); this.buildTouch();
    window.addEventListener('keydown', e => this.key(e, true)); window.addEventListener('keyup', e => this.key(e, false));
    window.addEventListener('blur', () => { this.keys.clear(); this.tHeld.block = false; this.tHeld.blockLow = false; });
    window.addEventListener('resize', () => this.layout()); root.addEventListener('contextmenu', e => e.preventDefault());
  }
  private blank(): Record<Edge, boolean> { return { dodge: false, clinch: false, dash: false, stance: false }; }
  private push(slot: number, id: string) { const q = this.q[slot]; if (q.length < 3) q.push(id); }
  private key(e: KeyboardEvent, down: boolean) {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
    if (!down) { this.keys.delete(e.code); return; }
    if (e.repeat) return; // holding a key never repeats a strike
    this.keys.add(e.code);
    if (e.code === 'Escape' || e.code === 'KeyP') { this.pause = true; this.onPause(); }
    const s1 = KEYS1[e.code]; if (s1) this.push(0, s1);
    const e1 = EDGE1[e.code]; if (e1) this.latch[0][e1] = true;
    const s2 = KEYS2[e.code]; if (s2) this.push(this.local2p ? 1 : 0, s2);
    const e2 = EDGE2[e.code]; if (e2) this.latch[this.local2p ? 1 : 0][e2] = true;
  }
  consumePause() { const p = this.pause; this.pause = false; return p; }
  setLocal2p(v: boolean) { this.local2p = v; }
  private pads(): Gamepad[] { try { return Array.from(navigator.getGamepads?.() ?? []).filter((g): g is Gamepad => !!g && g.connected); } catch { return []; } }

  /** Reads one controller slot for one simulation tick. At most one strike per tick; presses are queued, holds are ignored. */
  poll(slot: 0 | 1, dt = 1 / 60): Pad {
    const k = this.keys; let x = 0, y = 0, block = false, blockLow = false;
    if (slot === 0) {
      x = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0); y = (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0);
      block = k.has('KeyL') || k.has('ShiftLeft'); blockLow = k.has('KeyG');
      if (!this.local2p) { x += (k.has('ArrowRight') ? 1 : 0) - (k.has('ArrowLeft') ? 1 : 0); y += (k.has('ArrowUp') ? 1 : 0) - (k.has('ArrowDown') ? 1 : 0); }
    } else { x = (k.has('ArrowRight') ? 1 : 0) - (k.has('ArrowLeft') ? 1 : 0); y = (k.has('ArrowUp') ? 1 : 0) - (k.has('ArrowDown') ? 1 : 0); }
    if (this.local2p ? slot === 1 : slot === 0) { if (k.has('Numpad3')) block = true; if (k.has('NumpadDecimal')) blockLow = true; }
    const out: Pad = { x, y, strike: '', block: block || blockLow, blockLow, dodge: false, clinch: false, dash: false, stance: false };
    const pads = this.pads(), pad = this.local2p ? pads[slot] : pads[0];
    if (pad && (slot === 0 || this.local2p)) {
      const dz = 0.2, ax = pad.axes[0] ?? 0, ay = -(pad.axes[1] ?? 0); if (Math.abs(ax) > dz) x += ax; if (Math.abs(ay) > dz) y += ay;
      const now = pad.buttons.map(b => b.pressed), prev = this.prevPad.get(pad.index) ?? []; this.prevPad.set(pad.index, now);
      const edge = (i: number) => !!now[i] && !prev[i], legs = !!now[4];
      if (edge(2)) this.push(slot, legs ? 'L_mid' : 'L_straight'); if (edge(3)) this.push(slot, legs ? 'R_mid' : 'R_straight'); if (edge(0)) this.push(slot, legs ? 'L_low' : 'L_hook'); if (edge(1)) this.push(slot, legs ? 'R_low' : 'R_hook');
      if (edge(12)) this.push(slot, 'high'); if (edge(13)) this.push(slot, 'knee'); if (edge(14)) this.push(slot, 'uppercut'); if (edge(15)) this.push(slot, 'body'); if (edge(11)) this.push(slot, 'counter');
      if (edge(6)) this.latch[slot].dodge = true; if (edge(7)) this.latch[slot].dash = true; if (edge(10)) this.latch[slot].clinch = true; if (edge(8)) this.latch[slot].stance = true; if (edge(9)) { this.pause = true; this.onPause(); }
      if (now[5]) { out.block = true; if (ay < -0.5) out.blockLow = true; }
    }
    if (slot === 0 && this.touchOn) {
      const a = 1 - Math.exp(-22 * dt); this.sx += (this.tx - this.sx) * a; this.sy += (this.ty - this.sy) * a; x += this.sx; y += this.sy;
      if (this.tHeld.block) out.block = true; if (this.tHeld.blockLow) { out.block = true; out.blockLow = true; }
    }
    out.x = Math.max(-1, Math.min(1, x)); out.y = Math.max(-1, Math.min(1, y));
    const nxt = this.q[slot].shift(); if (nxt) out.strike = nxt;
    for (const e of EDGES) { if (this.latch[slot][e]) { out[e] = true; this.latch[slot][e] = false; } }
    return out;
  }
  clearLatches() { this.q = [[], []]; this.latch = [this.blank(), this.blank()]; }

  // ------------------------------------------------------------ touch UI
  private buildTouch() {
    const L = this.layer; L.innerHTML = '';
    this.joyEl = document.createElement('div'); this.joyEl.className = 'joyzone'; const base = document.createElement('div'); base.className = 'joybase'; this.knob = document.createElement('div'); this.knob.className = 'joyknob'; base.appendChild(this.knob); this.joyEl.appendChild(base); L.appendChild(this.joyEl);
    const jz = this.joyEl;
    jz.addEventListener('pointerdown', e => { if (this.editing || this.joyPid >= 0) return; this.joyPid = e.pointerId; jz.setPointerCapture(e.pointerId); const r = jz.getBoundingClientRect(); this.joyOx = e.clientX; this.joyOy = e.clientY; base.style.left = e.clientX - r.left + 'px'; base.style.top = e.clientY - r.top + 'px'; base.classList.add('on'); this.move(e); });
    jz.addEventListener('pointermove', e => { if (e.pointerId === this.joyPid) this.move(e); });
    const end = (e: PointerEvent) => { if (e.pointerId !== this.joyPid) return; this.joyPid = -1; this.tx = this.ty = 0; this.knob.style.transform = ''; base.classList.remove('on'); };
    jz.addEventListener('pointerup', end); jz.addEventListener('pointercancel', end);
    for (const b of BASE) {
      const el = document.createElement('button'); el.className = `tbtn ${b.cls ?? ''}`; el.dataset.id = b.id; el.innerHTML = `<i>${b.icon}</i><span>${b.label}</span>`; L.appendChild(el); this.btns.set(b.id, el);
      el.addEventListener('pointerdown', e => {
        e.preventDefault(); if (this.editing) { this.sel = b.id; this.markSel(); el.setPointerCapture(e.pointerId); (el as unknown as { _d: boolean })._d = true; return; }
        el.setPointerCapture(e.pointerId); el.classList.add('down');
        if (b.id === 'block') this.tHeld.block = true; else if (b.id === 'blockLow') this.tHeld.blockLow = true;
        else if (STRIKES.includes(b.id)) this.push(0, b.id); else this.latch[0][b.id as Edge] = true;
        if (settings.vibration && navigator.vibrate) navigator.vibrate(6);
      });
      el.addEventListener('pointermove', e => { if (!this.editing || !(el as unknown as { _d: boolean })._d) return; const r = this.root.getBoundingClientRect(); const c = this.custom[b.id] ?? this.pos(b.id); this.custom[b.id] = { x: Math.max(0.03, Math.min(0.97, (e.clientX - r.left) / r.width)), y: Math.max(0.08, Math.min(0.95, (e.clientY - r.top) / r.height)), s: c.s }; this.layout(true); });
      const up = () => { (el as unknown as { _d: boolean })._d = false; el.classList.remove('down'); if (b.id === 'block') this.tHeld.block = false; if (b.id === 'blockLow') this.tHeld.blockLow = false; };
      el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
    }
    this.layout();
  }
  private move(e: PointerEvent) {
    const R = 58 * Math.max(0.8, settings.btnSize), dx = e.clientX - this.joyOx, dy = e.clientY - this.joyOy, len = Math.hypot(dx, dy) || 1, raw = Math.min(1, len / R);
    const dead = settings.stickDead; let v = raw < dead ? 0 : ((raw - dead) / (1 - dead)) * settings.stickSens; v = Math.min(1, v);
    this.tx = (dx / len) * v; this.ty = (-dy / len) * v; const kk = Math.min(len, R); this.knob.style.transform = `translate(${(dx / len) * kk}px,${(dy / len) * kk}px)`;
  }
  private pos(id: string): { x: number; y: number; s: number } {
    let list = (PRESETS[settings.layout] ?? PRESETS.classic)(BASE); if (settings.leftHanded) list = list.map(b => ({ ...b, x: 1 - b.x }));
    const b = list.find(x => x.id === id)!; const cx = settings.leftHanded ? 0.2 : 0.8, cy = 0.6, sp = settings.btnSpacing;
    return { x: cx + (b.x - cx) * sp, y: cy + (b.y - cy) * sp, s: b.s };
  }
  layout(live = false) {
    const W = this.root.clientWidth || innerWidth, H = this.root.clientHeight || innerHeight, base = Math.min(W, H * 1.8) * 0.072 * settings.btnSize;
    for (const [id, el] of this.btns) {
      const p = settings.layout === 'custom' || live ? (this.custom[id] ?? this.pos(id)) : this.pos(id);
      el.style.left = p.x * 100 + '%'; el.style.top = p.y * 100 + '%'; el.style.width = el.style.height = Math.max(40, base * p.s * 1.12) + 'px'; el.style.opacity = String(settings.btnOpacity);
    }
    this.joyEl.style.left = settings.leftHanded ? '50%' : '0'; this.joyEl.style.opacity = String(Math.max(0.5, settings.btnOpacity)); this.markSel();
  }
  private markSel() { for (const [id, el] of this.btns) el.classList.toggle('sel', this.editing && id === this.sel); }
  showTouch(v: boolean) { this.touchOn = v; this.layer.style.display = v ? 'block' : 'none'; if (v) this.layout(); }
  edit(on: boolean) { this.editing = on; this.layer.classList.toggle('editing', on); this.markSel(); if (on && !Object.keys(this.custom).length) for (const b of BASE) this.custom[b.id] = this.pos(b.id); }
  resizeSel(d: number) { const c = this.custom[this.sel] ?? this.pos(this.sel); this.custom[this.sel] = { ...c, s: Math.max(0.4, Math.min(2, c.s + d)) }; this.layout(true); }
  saveCustom() { storage.set('touchLayout', this.custom); }
  resetLayout() { this.custom = {}; storage.set('touchLayout', {}); this.layout(); }
  selected() { return this.sel; }
  isTouchDevice() { return 'ontouchstart' in window || navigator.maxTouchPoints > 0 || matchMedia('(pointer:coarse)').matches; }
}
export function vibrate(ms: number) { if (settings.vibration && navigator.vibrate) navigator.vibrate(ms); }
