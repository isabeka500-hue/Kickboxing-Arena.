import { Rig } from '../characters/builder';
import type { Gait } from '../characters/roster';
import type { Fighter } from '../combat/fight';
import { EX, J, JOINTS, NJ, PLEN, POSES, X, blendInto, ease } from './poses';

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const WIN: Record<string, string> = { arms: 'winArms', roar: 'winRoar', bow: 'winBow', kneel: 'winKneel' };

/** Animation state machine + blending. Driven by the simulation state; no allocation per frame. */
export class Animator {
  cur = new Float32Array(PLEN); tgt = new Float32Array(PLEN);
  time = Math.random() * 10; phase = 0; yaw = 0; frozenYaw = 0; private first = true;
  constructor(public rig: Rig, public gait: Gait) { this.cur.set(POSES.stance[0]); }

  private sample(f: Fighter) {
    const si = f.stance === 1 ? 0 : 1, get = (n: string) => (POSES[n] ?? POSES.stance)[si], S = get('stance'), t = this.tgt;
    switch (f.state) {
      case 'attack': {
        const m = f.move; if (!m) { t.set(S); break; }
        const W = get(m.poseW), seq = m.poseSeq;
        if (f.t < f.wu) blendInto(t, S, W, ease(f.t / Math.max(1e-3, f.wu)));
        else if (f.t < f.wu + f.ac) {
          const p = (f.t - f.wu) / f.ac;
          if (seq) { const n = seq.length, idx = Math.min(n - 1, Math.floor(p * n)); blendInto(t, idx === 0 ? W : get(seq[idx - 1]), get(seq[idx]), ease(Math.min(1, (p * n - idx) * 2.5))); }
          else blendInto(t, W, get(m.poseA), ease(p * 1.6));
        } else blendInto(t, get(seq ? seq[seq.length - 1] : m.poseA), S, ease((f.t - f.wu - f.ac) / Math.max(1e-3, f.rc)));
        break;
      }
      case 'block': blendInto(t, S, get(f.blockHigh ? 'blockHigh' : 'blockLow'), ease(f.t / 0.08)); break;
      case 'dodge': {
        blendInto(t, S, get('dodgeA'), Math.sin(Math.min(1, f.t / 0.34) * Math.PI));
        const i = X('rz'); t[i] = Math.abs(t[i]) * f.dodgeDir * (f.id === 0 ? -1 : 1); break;
      }
      case 'dash': blendInto(t, S, get(f.dashDir > 0 ? 'dash' : 'dashBack'), ease(f.t / 0.07)); break;
      case 'hit': {
        const H = get(f.hitPart === 'head' ? 'hitHead' : f.hitPart === 'body' ? 'hitBody' : 'hitLegs');
        blendInto(t, S, H, clamp(f.hitPow * 2.2, 0.45, 1) * ease(f.t / 0.05) * (1 - 0.55 * clamp(f.t / Math.max(0.1, f.stunT), 0, 1))); break;
      }
      case 'stagger': blendInto(t, S, get('stagger'), 0.8 + 0.2 * Math.sin(this.time * 14)); t[X('rz')] += Math.sin(this.time * 9) * 0.08; break;
      case 'down': blendInto(t, S, get('down'), ease(f.t / 0.3)); break;
      case 'ko': blendInto(t, S, get('ko'), ease(f.t / 0.4)); break;
      case 'getup': blendInto(t, get('down'), S, ease(f.t / 0.9)); t[X('hy')] -= Math.sin(clamp(f.t / 0.9, 0, 1) * Math.PI) * 0.1; break;
      case 'win': blendInto(t, S, get(WIN[this.gait.victory]), ease(f.t / 0.5)); break;
      case 'lose': blendInto(t, S, get('lose'), ease(f.t / 0.6)); break;
      case 'clinch': case 'clinched': blendInto(t, S, get('clinch'), ease(f.t / 0.12)); break;
      default: t.set(S);
    }
  }

  update(f: Fighter, dt: number) {
    this.time += dt;
    const c = this.cur, t = this.tgt, r = this.rig, g = this.gait;
    this.sample(f);
    const free = f.state === 'idle' || f.state === 'move' || f.state === 'block';
    const stam = clamp(f.stam / f.maxStam, 0, 1);
    // breathing (faster and deeper when tired), idle bounce, footwork
    const breath = Math.sin(this.time * (2.3 + (1 - stam) * 3.2)) * (0.03 + (1 - stam) * 0.04);
    t[J('chest')] += breath; t[J('spine')] += breath * 0.5; t[J('neck')] -= breath * 0.4;
    if (free) {
      t[X('hy')] += Math.sin(this.time * 5.6 * g.bounce) * 0.012 * g.bounce;
      t[X('hx')] += Math.sin(this.time * 2.8) * 0.012 * g.sway;
      t[J('head')] += Math.sin(this.time * 1.7) * 0.03; // glancing
      const vf = f.mvx * f.fx + f.mvz * f.fz, sp = Math.sqrt(f.mvx * f.mvx + f.mvz * f.mvz);
      const amt = clamp(sp / 2.4, 0, 1);
      if (amt > 0.02) {
        this.phase += sp * dt * 3.4 * g.stride; const s = Math.sin(this.phase), co = Math.cos(this.phase), dir = vf >= -0.1 ? 1 : -1;
        t[J('thL')] += s * 0.42 * amt * dir; t[J('thR')] -= s * 0.42 * amt * dir;
        t[J('shnL')] += Math.max(0, co) * 0.5 * amt; t[J('shnR')] += Math.max(0, -co) * 0.5 * amt;
        t[X('hy')] += Math.abs(s) * 0.02 * amt;
      }
    }
    // damped blend toward the target pose (rate depends on state): no snapping
    const k = f.state === 'attack' ? 30 : f.state === 'hit' || f.state === 'stagger' ? 36 : f.state === 'down' ? 14 : 14;
    const a = this.first ? 1 : 1 - Math.exp(-k * dt); this.first = false;
    for (let i = 0; i < PLEN; i++) c[i] += (t[i] - c[i]) * a;

    // procedural foot grounding: hips are lowered so the support foot touches the floor (no floating / sinking)
    const hr = c[J('hips')];
    const reach = (th: number, kn: number, z: number) => (r.dims.thigh * Math.cos(th + hr) + r.dims.shin * Math.cos(th + kn + hr)) * Math.cos(z);
    const rl = reach(c[J('thL')], c[J('shnL')], c[J('thL') + 2]), rr = reach(c[J('thR')], c[J('shnR')], c[J('thR') + 2]);
    const lie = clamp(-c[X('rx')] / 1.3, 0, 1);
    const hipsY = (1 - lie) * (Math.max(rl, rr) + r.dims.ankle + c[X('hy')] + c[X('air')] * 0.5) + lie * 0.14;
    // yaw follows the opponent, but a fallen fighter keeps the yaw they fell with
    const want = Math.atan2(f.fx, f.fz);
    if (f.state === 'down' || f.state === 'ko') this.yaw = this.frozenYaw; else {
      let d = want - this.yaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      this.yaw += d * (1 - Math.exp(-14 * dt)); this.frozenYaw = this.yaw;
    }
    r.root.position.set(f.x, c[X('py')], f.z);
    r.root.rotation.set(c[X('rx')], this.yaw, c[X('rz')]);
    for (let i = 0; i < NJ; i++) { const o = i * 3; r.j[JOINTS[i]].rotation.set(c[o], c[o + 1], c[o + 2]); }
    // keep soles flat against the floor
    r.j.ftL.rotation.x = -(c[J('thL')] + c[J('shnL')] + hr) * 0.75; r.j.ftR.rotation.x = -(c[J('thR')] + c[J('shnR')] + hr) * 0.75;
    r.j.hips.position.set(c[X('hx')], hipsY, c[X('hz')]);
    const bs = 1 + breath * 0.5; r.chestMesh.scale.set(bs, 1, bs);
  }
}
void EX;
