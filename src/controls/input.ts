import { storage } from '../storage/save';
import { settings } from '../settings/settings';

export interface Pad { x: number; y: number; punch: boolean; kick: boolean; block: boolean; dodge: boolean; special: boolean; clinch: boolean; dash: boolean; stance: boolean }
type Edge = 'punch' | 'kick' | 'dodge' | 'special' | 'clinch' | 'dash' | 'stance';
const EDGES: Edge[] = ['punch', 'kick', 'dodge', 'special', 'clinch', 'dash', 'stance'];

interface BtnDef { id: string; label: string; sub: string; x: number; y: number; s: number }
/** Layout presets: centre positions as fractions of the screen, s = relative size. */
const BASE: BtnDef[] = [
  { id: 'punch', label: 'РУКА', sub: '👊', x: 0.9, y: 0.56, s: 1.1 }, { id: 'kick', label: 'НОГА', sub: '🦵', x: 0.79, y: 0.76, s: 1.1 },
  { id: 'block', label: 'БЛОК', sub: '🛡', x: 0.66, y: 0.84, s: 0.95 }, { id: 'dodge', label: 'УКЛОН', sub: '💨', x: 0.92, y: 0.82, s: 0.85 },
  { id: 'special', label: 'СПЕЦ', sub: '★', x: 0.79, y: 0.4, s: 0.85 }, { id: 'clinch', label: 'КЛИНЧ', sub: '🤼', x: 0.66, y: 0.62, s: 0.7 },
  { id: 'dash', label: 'РЫВОК', sub: '»', x: 0.54, y: 0.86, s: 0.7 }, { id: 'stance', label: 'СТОЙКА', sub: '⇄', x: 0.95, y: 0.34, s: 0.62 },
];
const PRESETS: Record<string, (b: BtnDef[]) => BtnDef[]> = {
  classic: b => b,
  compact: b => b.map(x => ({ ...x, x: 0.5 + (x.x - 0.5) * 0.8 + 0.1, y: 0.5 + (x.y - 0.5) * 0.85 + 0.05, s: x.s * 0.88 })),
  wide: b => b.map(x => ({ ...x, x: 0.5 + (x.x - 0.5) * 1.12, y: x.y })),
  thumbs: b => b.map(x => x.id === 'punch' ? { ...x, x: 0.86, y: 0.68, s: 1.3 } : x.id === 'kick' ? { ...x, x: 0.72, y: 0.84, s: 1.3 } : x),
};
export const LAYOUTS = Object.keys(PRESETS).concat('custom');

export class Controls {
  private keys = new Set<string>(); private latch: [Record<Edge, boolean>, Record<Edge, boolean>] = [this.blank(), this.blank()];
  private blocked = [false, false]; private pause = false; local2p = false; private prevPad = new Map<number, boolean[]>();
  private tx = 0; private ty = 0; private sx = 0; private sy = 0; private tHeld = { block: false }; private touchOn = false;
  private root: HTMLElement; private layer: HTMLElement; private btns = new Map<string, HTMLElement>(); private joyEl!: HTMLElement; private knob!: HTMLElement;
  private custom: Record<string, { x: number; y: number; s: number }> = storage.get('touchLayout', {}); private editing = false; private sel = 'punch'; private joyPid = -1; private joyOx = 0; private joyOy = 0;
  onPause: () => void = () => {};
  constructor(root: HTMLElement) {
    this.root = root; this.layer = document.createElement('div'); this.layer.id = 'touch'; root.appendChild(this.layer); this.buildTouch();
    window.addEventListener('keydown', e => this.key(e, true)); window.addEventListener('keyup', e => this.key(e, false));
    window.addEventListener('blur', () => { this.keys.clear(); this.tHeld.block = false; });
    window.addEventListener('resize', () => this.layout()); root.addEventListener('contextmenu', e => e.preventDefault());
  }
  private blank(): Record<Edge, boolean> { return { punch: false, kick: false, dodge: false, special: false, clinch: false, dash: false, stance: false }; }
  private static P1: Record<string, Edge> = { KeyJ: 'punch', KeyK: 'kick', KeyU: 'dodge', KeyI: 'special', KeyO: 'clinch', Space: 'dash', KeyV: 'stance' };
  private static P2: Record<string, Edge> = { Numpad1: 'punch', Numpad2: 'kick', Numpad0: 'dodge', Numpad5: 'special', Numpad4: 'clinch', Numpad6: 'dash', Numpad9: 'stance', Comma: 'punch', Period: 'kick', Slash: 'dodge' };
  private key(e: KeyboardEvent, down: boolean) {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
    if (down) {
      if (e.repeat) return; this.keys.add(e.code);
      if (e.code === 'Escape' || e.code === 'KeyP') { this.pause = true; this.onPause(); }
      const a = Controls.P1[e.code]; if (a) this.latch[0][a] = true;
      const b = Controls.P2[e.code]; if (b) this.latch[this.local2p ? 1 : 0][b] = true;
    } else this.keys.delete(e.code);
  }
  consumePause() { const p = this.pause; this.pause = false; return p; }
  setLocal2p(v: boolean) { this.local2p = v; }

  private pads(): Gamepad[] { try { return Array.from(navigator.getGamepads?.() ?? []).filter((g): g is Gamepad => !!g && g.connected); } catch { return []; } }
  /** Reads one controller slot for one simulation tick. Edge presses are consumed. */
  poll(slot: 0 | 1, dt = 1 / 60): Pad {
    const k = this.keys; let x = 0, y = 0, block = false;
    if (slot === 0) {
      x = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0); y = (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0); block = k.has('KeyL');
      if (!this.local2p) { x += (k.has('ArrowRight') ? 1 : 0) - (k.has('ArrowLeft') ? 1 : 0); y += (k.has('ArrowUp') ? 1 : 0) - (k.has('ArrowDown') ? 1 : 0); block = block || k.has('Numpad3') || k.has('KeyB'); }
    } else { x = (k.has('ArrowRight') ? 1 : 0) - (k.has('ArrowLeft') ? 1 : 0); y = (k.has('ArrowUp') ? 1 : 0) - (k.has('ArrowDown') ? 1 : 0); block = k.has('Numpad3') || k.has('KeyB'); }
    const out: Pad = { x, y, punch: false, kick: false, block, dodge: false, special: false, clinch: false, dash: false, stance: false };
    // gamepad
    const pads = this.pads(), pad = this.local2p ? pads[slot] : pads[0];
    if (pad && (slot === 0 || this.local2p)) {
      const dz = 0.2, ax = pad.axes[0] ?? 0, ay = -(pad.axes[1] ?? 0);
      if (Math.abs(ax) > dz) x += ax; if (Math.abs(ay) > dz) y += ay;
      const b = (i: number) => !!pad.buttons[i]?.pressed; if (b(14)) x -= 1; if (b(15)) x += 1; if (b(12)) y += 1; if (b(13)) y -= 1;
      const prev = this.prevPad.get(pad.index) ?? [], now = pad.buttons.map(bb => bb.pressed); this.prevPad.set(pad.index, now);
      const edge = (i: number) => !!now[i] && !prev[i];
      if (edge(2)) this.latch[slot].punch = true; if (edge(0)) this.latch[slot].kick = true; if (edge(1)) this.latch[slot].dodge = true; if (edge(3)) this.latch[slot].special = true;
      if (edge(4)) this.latch[slot].clinch = true; if (edge(6)) this.latch[slot].dash = true; if (edge(8)) this.latch[slot].stance = true; if (edge(9)) { this.pause = true; this.onPause(); }
      if (b(5) || b(7)) out.block = true; out.x = x; out.y = y;
    }
    if (slot === 0 && this.touchOn) {
      // smoothed touch stick
      const a = 1 - Math.exp(-22 * dt); this.sx += (this.tx - this.sx) * a; this.sy += (this.ty - this.sy) * a; x += this.sx; y += this.sy; if (this.tHeld.block) out.block = true;
    }
    out.x = Math.max(-1, Math.min(1, x)); out.y = Math.max(-1, Math.min(1, y));
    for (const e of EDGES) { if (this.latch[slot][e]) { out[e] = true; this.latch[slot][e] = false; } }
    return out;
  }
  /** Any press on any slot (used to mash out of a knockdown etc.). */
  clearLatches() { this.latch = [this.blank(), this.blank()]; }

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
      const el = document.createElement('button'); el.className = 'tbtn'; el.dataset.id = b.id; el.innerHTML = `<i>${b.sub}</i><span>${b.label}</span>`; L.appendChild(el); this.btns.set(b.id, el);
      el.addEventListener('pointerdown', e => {
        e.preventDefault(); if (this.editing) { this.sel = b.id; this.markSel(); el.setPointerCapture(e.pointerId); (el as unknown as { _d: boolean })._d = true; return; }
        el.setPointerCapture(e.pointerId); el.classList.add('down');
        if (b.id === 'block') this.tHeld.block = true; else this.latch[0][b.id as Edge] = true;
        if (settings.vibration && navigator.vibrate) navigator.vibrate(8);
      });
      el.addEventListener('pointermove', e => { if (!this.editing || !(el as unknown as { _d: boolean })._d) return; const r = this.root.getBoundingClientRect(); const c = this.custom[b.id] ?? this.pos(b.id); this.custom[b.id] = { x: Math.max(0.03, Math.min(0.97, (e.clientX - r.left) / r.width)), y: Math.max(0.08, Math.min(0.95, (e.clientY - r.top) / r.height)), s: c.s }; this.layout(true); });
      const up = () => { (el as unknown as { _d: boolean })._d = false; el.classList.remove('down'); if (b.id === 'block') this.tHeld.block = false; };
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
    const b = list.find(x => x.id === id)!; const cx = settings.leftHanded ? 0.2 : 0.8, cy = 0.68, sp = settings.btnSpacing;
    return { x: cx + (b.x - cx) * sp, y: cy + (b.y - cy) * sp, s: b.s };
  }
  layout(live = false) {
    const W = this.root.clientWidth || innerWidth, H = this.root.clientHeight || innerHeight, base = Math.min(W, H * 1.7) * 0.075 * settings.btnSize;
    for (const [id, el] of this.btns) {
      const p = settings.layout === 'custom' || live ? (this.custom[id] ?? this.pos(id)) : this.pos(id); const s = base * p.s * (settings.layout === 'custom' ? 1 : 1);
      el.style.left = p.x * 100 + '%'; el.style.top = p.y * 100 + '%'; el.style.width = el.style.height = Math.max(46, s * 1.6) + 'px'; el.style.opacity = String(settings.btnOpacity);
    }
    this.joyEl.style.left = settings.leftHanded ? '50%' : '0'; this.joyEl.style.opacity = String(Math.max(0.5, settings.btnOpacity));
    this.markSel();
  }
  private markSel() { for (const [id, el] of this.btns) el.classList.toggle('sel', this.editing && id === this.sel); }
  showTouch(v: boolean) { this.touchOn = v; this.layer.style.display = v ? 'block' : 'none'; if (v) this.layout(); }
  /** Editor: drag buttons, resize the selected one, save / reset. */
  edit(on: boolean) { this.editing = on; this.layer.classList.toggle('editing', on); this.markSel(); if (on) { if (!Object.keys(this.custom).length) for (const b of BASE) this.custom[b.id] = this.pos(b.id); } }
  resizeSel(d: number) { const c = this.custom[this.sel] ?? this.pos(this.sel); this.custom[this.sel] = { ...c, s: Math.max(0.4, Math.min(2, c.s + d)) }; this.layout(true); }
  saveCustom() { storage.set('touchLayout', this.custom); }
  resetLayout() { this.custom = {}; storage.set('touchLayout', {}); this.layout(); }
  selected() { return this.sel; }
  isTouchDevice() { return 'ontouchstart' in window || navigator.maxTouchPoints > 0 || matchMedia('(pointer:coarse)').matches; }
}
export function vibrate(ms: number) { if (settings.vibration && navigator.vibrate) navigator.vibrate(ms); }
