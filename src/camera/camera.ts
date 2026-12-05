import * as THREE from 'three';
import { settings } from '../settings/settings';
import { INTRO_T } from '../combat/fight';

const ease = (t: number) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
export type CamMode = 'fight' | 'intro' | 'replay' | 'showroom';

/** Dynamic fight camera: follows and frames both fighters, auto-orbits when they circle, shakes and punches in on big hits. */
export class CameraRig {
  cam: THREE.PerspectiveCamera;
  mode: CamMode = 'fight'; t = 0; ang = Math.PI / 2; shake = 0; kick = 0;
  private pos = new THREE.Vector3(0, 2, 6); private look = new THREE.Vector3(0, 1.2, 0);
  private tmp = new THREE.Vector3(); private baseFov = 40;
  showAng = 0.6; showDist = 3.4; showY = 1.1; // showroom, user-draggable
  constructor(aspect: number) { this.cam = new THREE.PerspectiveCamera(this.baseFov, aspect, 0.1, 80); }
  resize(aspect: number) { this.cam.aspect = aspect; this.cam.updateProjectionMatrix(); }
  setMode(m: CamMode) { this.mode = m; this.t = 0; }
  impact(power: number) { this.shake = Math.min(1, this.shake + power * 1.5); if (settings.hitZoom && settings.cinematic) this.kick = Math.min(1, this.kick + power * 2); }

  update(dt: number, a: { x: number; z: number }, b: { x: number; z: number }, focus?: { x: number; z: number }) {
    this.t += dt;
    const cam = this.cam, dx = b.x - a.x, dz = b.z - a.z, sep = Math.sqrt(dx * dx + dz * dz) || 1;
    if (this.mode === 'showroom') {
      const f = focus ?? a;
      this.tmp.set(f.x + Math.cos(this.showAng) * this.showDist, this.showY + 0.4, f.z + Math.sin(this.showAng) * this.showDist);
      this.pos.lerp(this.tmp, 1 - Math.exp(-6 * dt)); this.look.set(f.x, this.showY, f.z);
      cam.position.copy(this.pos); cam.lookAt(this.look); cam.fov = 34; cam.updateProjectionMatrix(); return;
    }
    const ax = dx / sep, az = dz / sep, target = Math.atan2(ax, -az); // camera sits on the normal side of the fighter axis
    let d = target - this.ang; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    this.ang += d * (1 - Math.exp(-2.6 * settings.camSens * dt));
    const midx = (a.x + b.x) / 2, midz = (a.z + b.z) / 2;
    const vfov = (this.baseFov * Math.PI) / 180, need = (sep / 2 + 1.1) / (Math.tan(vfov / 2) * cam.aspect);
    const dist = Math.max(4.4, need, 3.4 + sep * 0.7) * settings.camDist;
    const h = (1.45 + dist * 0.1) * settings.camHeight;
    const nx = Math.cos(this.ang), nz = Math.sin(this.ang);
    this.tmp.set(midx + nx * dist, h, midz + nz * dist);
    if (this.mode === 'intro' && settings.cinematic) {
      const p = this.t / INTRO_T, oa = this.ang + (1 - ease(p)) * 1.6;
      this.tmp.lerp(new THREE.Vector3(midx + Math.cos(oa) * (dist + 1.5), 1.6 + (1 - ease(p)) * 1.2, midz + Math.sin(oa) * (dist + 1.5)), 1 - ease(p));
    } else if (this.mode === 'replay' && focus) {
      const ra = this.t * 0.5 + this.ang; this.tmp.set(focus.x + Math.cos(ra) * 3.4, 1.4, focus.z + Math.sin(ra) * 3.4);
    }
    const r = Math.sqrt(this.tmp.x * this.tmp.x + this.tmp.z * this.tmp.z); if (r > 11) { this.tmp.x *= 11 / r; this.tmp.z *= 11 / r; } // keep inside the venue
    this.pos.lerp(this.tmp, 1 - Math.exp(-5 * settings.camSens * dt));
    this.shake = Math.max(0, this.shake - dt * 3.2); this.kick = Math.max(0, this.kick - dt * 3);
    const s = this.shake * this.shake * 0.12 * settings.camShake;
    cam.position.set(this.pos.x + (Math.random() - 0.5) * s, this.pos.y + (Math.random() - 0.5) * s, this.pos.z + (Math.random() - 0.5) * s);
    const ft = focus && this.mode === 'replay' ? focus : { x: midx, z: midz };
    this.look.lerp(this.tmp.set(ft.x, 1.1, ft.z), 1 - Math.exp(-8 * dt));
    cam.lookAt(this.look);
    const fov = this.baseFov - this.kick * 5; if (Math.abs(fov - cam.fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }
}
