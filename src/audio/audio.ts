import { Settings, settings } from '../settings/settings';

export type Cat = 'punch' | 'kick' | 'block' | 'steps' | 'hits' | 'ko' | 'win' | 'lose' | 'crowd' | 'referee' | 'music' | 'ambient';
const KEY: Record<Cat, keyof Settings> = { punch: 'vPunch', kick: 'vKick', block: 'vBlock', steps: 'vSteps', hits: 'vHits', ko: 'vKo', win: 'vWin', lose: 'vLose', crowd: 'vCrowd', referee: 'vReferee', music: 'vMusic', ambient: 'vAmbient' };

/** All audio is synthesised at runtime (original, licence-free): Web Audio oscillators and filtered noise. */
class AudioSys {
  ctx: AudioContext | null = null; private master!: GainNode; private bus = {} as Record<Cat, GainNode>; private noise!: AudioBuffer;
  private crowdGain!: GainNode; private crowdFilter!: BiquadFilterNode; private ambGain!: GainNode; private ambFilter!: BiquadFilterNode;
  private musicTimer = 0; private seq = 0; private intense = false; private musicOn = false; private excite = 0; private crowdBase = 0.15;

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext; if (!AC) return;
    const c = (this.ctx = new AC()); this.master = c.createGain(); this.master.connect(c.destination);
    for (const k of Object.keys(KEY) as Cat[]) { const g = c.createGain(); g.connect(this.master); this.bus[k] = g; }
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const loop = (cat: Cat, type: BiquadFilterType, f: number) => { const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; const g = c.createGain(); g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(this.bus[cat]); s.start(); return { g, fl }; };
    const cr = loop('crowd', 'bandpass', 700), am = loop('ambient', 'lowpass', 300); this.crowdGain = cr.g; this.crowdFilter = cr.fl; this.ambGain = am.g; this.ambFilter = am.fl;
    this.applyVolumes();
  }
  applyVolumes() { if (!this.ctx) return; this.master.gain.value = settings.vMaster; for (const k of Object.keys(KEY) as Cat[]) this.bus[k].gain.value = Number(settings[KEY[k]]); }

  private env(cat: Cat, t: number, a: number, d: number, peak: number): GainNode { const g = this.ctx!.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); g.connect(this.bus[cat]); return g; }
  private nz(cat: Cat, freq: number, q: number, dur: number, peak: number, type: BiquadFilterType = 'bandpass', sweep = 0, delay = 0) {
    const c = this.ctx; if (!c) return; const t = c.currentTime + delay; const s = c.createBufferSource(); s.buffer = this.noise; const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(40, freq * sweep), t + dur); f.Q.value = q;
    s.connect(f); f.connect(this.env(cat, t, 0.005, dur, peak)); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  private tone(cat: Cat, freq: number, dur: number, peak: number, type: OscillatorType = 'sine', slide = 1, delay = 0) {
    const c = this.ctx; if (!c) return; const t = c.currentTime + delay; const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
    o.connect(this.env(cat, t, 0.004, dur, peak)); o.start(t); o.stop(t + dur + 0.05);
  }
  swing(kick: boolean) { this.nz(kick ? 'kick' : 'punch', kick ? 900 : 1400, 0.8, 0.14, 0.18, 'bandpass', 0.35); }
  punch(power: number, part: string) { const p = Math.min(1, 0.3 + power * 2); this.nz('punch', 500, 0.6, 0.12, 0.5 * p); this.tone('punch', part === 'body' ? 90 : 140, 0.14, 0.7 * p, 'sine', 0.5); this.excite = Math.min(1, this.excite + 0.1); }
  kick(power: number, part: string) { const p = Math.min(1, 0.3 + power * 2); this.nz('kick', 350, 0.5, 0.16, 0.6 * p); this.tone('kick', part === 'legs' ? 75 : 100, 0.2, 0.8 * p, 'sine', 0.45); this.excite = Math.min(1, this.excite + 0.12); }
  hit(isKick: boolean, power: number, part: string) { if (isKick) this.kick(power, part); else this.punch(power, part); this.nz('hits', 2200, 1, 0.05, 0.25 * Math.min(1, 0.4 + power * 2)); }
  block(perfect: boolean) { this.nz('block', 3000, 2, 0.08, 0.4); this.tone('block', perfect ? 1500 : 800, 0.1, 0.25, 'square', 0.6); }
  step() { this.nz('steps', 180, 0.7, 0.05, 0.14, 'lowpass'); }
  move() { this.nz('steps', 1200, 0.6, 0.12, 0.05, 'bandpass', 0.5); }
  ko() { this.tone('ko', 70, 0.9, 1, 'sine', 0.3); this.nz('ko', 200, 0.4, 0.8, 0.8, 'lowpass', 0.3); this.cheer(1); }
  knockdown() { this.tone('hits', 60, 0.4, 0.8, 'sine', 0.5); this.nz('hits', 150, 0.5, 0.35, 0.5, 'lowpass'); this.cheer(0.6); }
  win() { [523, 659, 784, 1046].forEach((f, i) => this.tone('win', f, 0.32, 0.35, 'triangle', 1, i * 0.12)); this.cheer(1); }
  lose() { [392, 330, 262, 196].forEach((f, i) => this.tone('lose', f, 0.42, 0.35, 'triangle', 0.98, i * 0.18)); }
  bell(n = 1) { for (let i = 0; i < n; i++) { this.tone('referee', 1240, 1.1, 0.4, 'sine', 0.995, i * 0.35); this.tone('referee', 2480, 0.7, 0.18, 'sine', 0.99, i * 0.35); } }
  cheer(a: number) { this.excite = Math.min(1, this.excite + a); }
  say(text: string) {
    if (settings.vReferee <= 0 || settings.vMaster <= 0 || !('speechSynthesis' in window)) return;
    try { const u = new SpeechSynthesisUtterance(text); u.lang = 'ru-RU'; u.volume = settings.vReferee * settings.vMaster; u.rate = 1.05; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch { /* ignore */ }
  }
  uiClick() { this.tone('hits', 520, 0.05, 0.12, 'square', 1.2); }
  /** crowd + ambience per arena */
  atmosphere(kind: 'gym' | 'arena' | 'underground' | 'outdoor', base: number) {
    if (!this.ctx) return; this.crowdBase = base;
    const map = { gym: [300, 0.05], arena: [800, 0.2], underground: [120, 0.3], outdoor: [500, 0.18] } as const; const [f, g] = map[kind];
    this.ambFilter.frequency.value = f; this.ambGain.gain.value = g * 0.5;
  }
  tick(dt: number) {
    if (!this.ctx) return; this.excite = Math.max(0, this.excite - dt * 0.25);
    this.crowdGain.gain.value += ((this.crowdBase + this.excite * 0.5) - this.crowdGain.gain.value) * Math.min(1, dt * 3);
    this.crowdFilter.frequency.value = 500 + this.excite * 900;
  }
  // procedural music loop
  music(on: boolean, intense = false) {
    this.intense = intense; if (on === this.musicOn || !this.ctx) { this.musicOn = on; return; } this.musicOn = on;
    if (!on) { clearInterval(this.musicTimer); return; }
    let next = this.ctx.currentTime + 0.1; const bpm = () => (this.intense ? 132 : 108), notes = [55, 55, 65.4, 49, 55, 73.4, 65.4, 49];
    this.musicTimer = window.setInterval(() => {
      const c = this.ctx!; while (next < c.currentTime + 0.35) {
        const st = this.seq++, d = 60 / bpm() / 2, t = next - c.currentTime;
        if (st % 4 === 0) this.tone('music', 120, 0.18, 0.5, 'sine', 0.4, t);
        if (st % 8 === 4) this.nz('music', 1800, 0.8, 0.12, 0.3, 'bandpass', 1, t);
        if (this.intense || st % 2 === 0) this.nz('music', 7000, 1, 0.03, 0.12, 'highpass', 1, t);
        if (st % 2 === 0) this.tone('music', notes[(st >> 1) % notes.length], d * 1.8, 0.35, 'sawtooth', 1, t);
        if (this.intense && st % 16 === 12) this.tone('music', notes[(st >> 1) % notes.length] * 4, d * 3, 0.1, 'square', 1, t);
        next += d;
      }
    }, 100);
  }
}
export const audio = new AudioSys();
