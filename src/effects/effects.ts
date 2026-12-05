import * as THREE from 'three';
import { settings } from '../settings/settings';

const MAXP = 480;
const VERT = `attribute float size; attribute float alpha; attribute vec3 pcol; varying float vA; varying vec3 vC;
void main(){ vA=alpha; vC=pcol; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=size*(320.0/-mv.z); gl_Position=projectionMatrix*mv; }`;
const FRAG = `varying float vA; varying vec3 vC; void main(){ float d=length(gl_PointCoord-0.5); if(d>0.5) discard; gl_FragColor=vec4(vC, smoothstep(0.5,0.05,d)*vA); }`;

interface Ring { mesh: THREE.Mesh; life: number; max: number; size: number }

/** Pooled GPU-point particles + ring shockwaves. Nothing is allocated per frame or per effect. */
export class Effects {
  private pos = new Float32Array(MAXP * 3); private col = new Float32Array(MAXP * 3); private size = new Float32Array(MAXP); private alpha = new Float32Array(MAXP);
  private vel = new Float32Array(MAXP * 3); private life = new Float32Array(MAXP); private maxLife = new Float32Array(MAXP); private grav = new Float32Array(MAXP); private base = new Float32Array(MAXP);
  private next = 0; private geo = new THREE.BufferGeometry(); private points: THREE.Points; private rings: Ring[] = []; private tmpC = new THREE.Color();
  flash: (c: string, ms?: number) => void = () => {};
  constructor(private scene: THREE.Scene, private camera: THREE.Camera) {
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); this.geo.setAttribute('pcol', new THREE.BufferAttribute(this.col, 3));
    this.geo.setAttribute('size', new THREE.BufferAttribute(this.size, 1)); this.geo.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1));
    const m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.points = new THREE.Points(this.geo, m); this.points.frustumCulled = false; scene.add(this.points);
    const rg = new THREE.RingGeometry(0.85, 1, 28);
    for (let i = 0; i < 8; i++) { const mesh = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); mesh.visible = false; scene.add(mesh); this.rings.push({ mesh, life: 0, max: 1, size: 1 }); }
  }
  private get q() { return [0.35, 0.7, 1][settings.effects] * (settings.particles / 100); }

  burst(x: number, y: number, z: number, n: number, speed: number, color: string, size = 0.12, life = 0.45, grav = 4, up = 0.3) {
    n = Math.round(n * this.q); this.tmpC.set(color);
    for (let k = 0; k < n; k++) {
      const i = this.next; this.next = (this.next + 1) % MAXP;
      const a = Math.random() * 6.283, e = (Math.random() - 0.3) * 2, sp = speed * (0.4 + Math.random() * 0.8);
      this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
      this.vel[i * 3] = Math.cos(a) * sp; this.vel[i * 3 + 1] = e * sp * 0.6 + up * speed; this.vel[i * 3 + 2] = Math.sin(a) * sp;
      this.col[i * 3] = this.tmpC.r; this.col[i * 3 + 1] = this.tmpC.g; this.col[i * 3 + 2] = this.tmpC.b;
      this.base[i] = size * (0.6 + Math.random() * 0.8); this.life[i] = this.maxLife[i] = life * (0.6 + Math.random() * 0.6); this.grav[i] = grav;
    }
  }
  ring(x: number, y: number, z: number, color: string, size = 0.9, life = 0.3) {
    if (this.q <= 0.05) return;
    const r = this.rings.find(r => r.life <= 0) ?? this.rings[0]; r.life = r.max = life; r.size = size;
    r.mesh.position.set(x, y, z); (r.mesh.material as THREE.MeshBasicMaterial).color.set(color); r.mesh.visible = true;
  }
  update(dt: number) {
    for (let i = 0; i < MAXP; i++) {
      if (this.life[i] <= 0) { this.alpha[i] = 0; continue; }
      this.life[i] -= dt; const t = Math.max(0, this.life[i] / this.maxLife[i]);
      this.vel[i * 3 + 1] -= this.grav[i] * dt; const dr = Math.max(0, 1 - 2.2 * dt); this.vel[i * 3] *= dr; this.vel[i * 3 + 2] *= dr;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] = Math.max(0.02, this.pos[i * 3 + 1] + this.vel[i * 3 + 1] * dt); this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.alpha[i] = t; this.size[i] = this.base[i] * (0.4 + t * 0.8);
    }
    (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true; (this.geo.attributes.pcol as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.attributes.size as THREE.BufferAttribute).needsUpdate = true; (this.geo.attributes.alpha as THREE.BufferAttribute).needsUpdate = true;
    for (const r of this.rings) {
      if (r.life <= 0) { r.mesh.visible = false; continue; }
      r.life -= dt; const p = 1 - Math.max(0, r.life / r.max);
      r.mesh.scale.setScalar(r.size * (0.2 + p)); (r.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - p; r.mesh.quaternion.copy(this.camera.quaternion);
    }
  }
  clear() { this.life.fill(0); for (const r of this.rings) { r.life = 0; r.mesh.visible = false; } }
  dispose() { this.scene.remove(this.points); this.geo.dispose(); (this.points.material as THREE.Material).dispose(); for (const r of this.rings) { this.scene.remove(r.mesh); (r.mesh.material as THREE.Material).dispose(); } }

  // ---- the 15 effects
  hitFlash(x: number, y: number, z: number) { this.burst(x, y, z, 10, 2.6, '#fff4c2', 0.12, 0.25); this.ring(x, y, z, '#ffffff', 0.5, 0.18); }                              // 1
  heavyHit(x: number, y: number, z: number) { this.burst(x, y, z, 26, 4.2, '#ffb347', 0.17, 0.5); this.ring(x, y, z, '#ffd23f', 1.2, 0.3); }                              // 2
  critical(x: number, y: number, z: number) { this.burst(x, y, z, 40, 5.5, '#ff4d4d', 0.2, 0.6); this.ring(x, y, z, '#ff4d4d', 1.6, 0.4); this.ring(x, y, z, '#ffffff', 0.9, 0.25); this.flash('rgba(255,70,70,.35)', 160); } // 3
  dust(x: number, z: number, n = 6) { this.burst(x, 0.05, z, n, 1.1, '#9aa3b2', 0.2, 0.7, -0.5, 0.1); }                                                                       // 4
  speedTrail(x: number, y: number, z: number) { this.burst(x, y, z, 2, 0.4, '#8fd3ff', 0.1, 0.3, 0, 0); }                                                                    // 5
  footTrail(x: number, y: number, z: number) { this.burst(x, y, z, 3, 0.5, '#ffd9a0', 0.14, 0.32, 0, 0); }                                                                   // 6
  handTrail(x: number, y: number, z: number) { this.burst(x, y, z, 2, 0.4, '#ffffff', 0.09, 0.26, 0, 0); }                                                                   // 7
  koFlash(x: number, y: number, z: number) { this.burst(x, y, z, 70, 6, '#ffffff', 0.25, 0.9); this.ring(x, y, z, '#ffffff', 3, 0.7); this.ring(x, y, z, '#ff4d4d', 2, 0.5); this.flash('rgba(255,255,255,.7)', 260); } // 8
  headHit(x: number, y: number, z: number) { this.burst(x, y, z, 18, 3.4, '#ffe08a', 0.14, 0.45); this.burst(x, y + 0.1, z, 6, 1.5, '#ffffff', 0.2, 0.6, -1, 0.5); this.ring(x, y, z, '#ffe08a', 0.9, 0.25); } // 9
  blockFx(x: number, y: number, z: number) { this.burst(x, y, z, 14, 3, '#6bb6ff', 0.1, 0.35); this.ring(x, y, z, '#6bb6ff', 0.9, 0.22); }                                // 10
  counterFx(x: number, y: number, z: number) { this.burst(x, y, z, 22, 4, '#ffd23f', 0.15, 0.5); this.ring(x, y, z, '#ffd23f', 1.4, 0.3); this.flash('rgba(255,210,63,.25)', 140); } // 11
  perfectDodgeFx(x: number, z: number) { this.ring(x, 1, z, '#7dffd0', 1.6, 0.45); this.burst(x, 1, z, 14, 2, '#7dffd0', 0.1, 0.5, 0, 0.2); }                              // 12
  bodyHit(x: number, y: number, z: number) { this.burst(x, y, z, 14, 3, '#ff9f68', 0.15, 0.4); this.ring(x, y, z, '#ff9f68', 0.8, 0.22); }                                 // 13
  landing(x: number, z: number) { this.burst(x, 0.05, z, 18, 1.8, '#b8c0cc', 0.24, 0.8, -0.5, 0.15); this.ring(x, 0.05, z, '#b8c0cc', 1.2, 0.4); }                           // 14
  victory(x: number, z: number) {                                                                                                                                            // 15
    const cols = ['#ffd23f', '#ff4d4d', '#3d7bff', '#7dffd0', '#ffffff'];
    for (let i = 0; i < 5; i++) this.burst(x + (Math.random() - 0.5) * 2, 2.5, z + (Math.random() - 0.5) * 2, 14, 2.4, cols[i], 0.14, 1.6, 2.5, 0.8);
  }
}
