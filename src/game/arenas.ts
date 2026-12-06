import * as THREE from 'three';
import { settings } from '../settings/settings';
import { mat } from '../characters/builder';

export interface ArenaSpec {
  id: string; name: string; bg: string; fog: number; kind: 'ring' | 'cage' | 'open' | 'gym'; floor: string; accent: string; ropes: [string, string, string];
  crowd: number; hemi: [string, string, number]; dirColor: string; dirInt: number; spots: { color: string; x: number; z: number }[];
  banner: string; ambience: 'gym' | 'arena' | 'underground' | 'outdoor'; crowdBase: number; blurb: string;
}
export const ARENAS: ArenaSpec[] = [
  { id: 'gym', name: 'Тренировочный зал', bg: '#2a2622', fog: 0.02, kind: 'gym', floor: '#5b4a3a', accent: '#d9a441', ropes: ['#d9a441', '#d9a441', '#d9a441'], crowd: 0, hemi: ['#ffeed2', '#3a2f26', 0.8], dirColor: '#ffe9c4', dirInt: 1.1, spots: [{ color: '#ffd9a0', x: -3, z: 2 }], banner: 'GYM', ambience: 'gym', crowdBase: 0.02, blurb: 'Маты, груши и дерево' },
  { id: 'club', name: 'Клуб «Ринг»', bg: '#10131f', fog: 0.03, kind: 'ring', floor: '#1c3a6b', accent: '#e63946', ropes: ['#e63946', '#f1faee', '#3d7bff'], crowd: 120, hemi: ['#8aa4d6', '#10131f', 0.55], dirColor: '#fff2dd', dirInt: 1.2, spots: [{ color: '#ffffff', x: -3, z: 3 }, { color: '#ffd9a0', x: 3, z: -3 }], banner: 'RING CLUB', ambience: 'arena', crowdBase: 0.18, blurb: 'Профессиональный ринг' },
  { id: 'underground', name: 'Подвал', bg: '#07060c', fog: 0.05, kind: 'cage', floor: '#2a2a31', accent: '#ff2e93', ropes: ['#555', '#555', '#555'], crowd: 80, hemi: ['#5a3a7a', '#05040a', 0.4], dirColor: '#c7a8ff', dirInt: 0.8, spots: [{ color: '#ff2e93', x: -3, z: 3 }, { color: '#2ee6ff', x: 3, z: -3 }], banner: 'NO RULES', ambience: 'underground', crowdBase: 0.28, blurb: 'Клетка и неон' },
  { id: 'outdoor', name: 'Открытая площадка', bg: '#8fc4f0', fog: 0.012, kind: 'open', floor: '#7a8a5a', accent: '#ffffff', ropes: ['#fff', '#fff', '#fff'], crowd: 70, hemi: ['#cfe8ff', '#6a7a4a', 0.95], dirColor: '#fff6e0', dirInt: 1.6, spots: [], banner: 'STREET', ambience: 'outdoor', crowdBase: 0.1, blurb: 'Солнце и ветер' },
  { id: 'champ', name: 'Арена чемпионата', bg: '#0a0c18', fog: 0.02, kind: 'ring', floor: '#10204a', accent: '#ffd23f', ropes: ['#ffd23f', '#ffffff', '#ffd23f'], crowd: 220, hemi: ['#9ab4ff', '#0a0c18', 0.6], dirColor: '#ffffff', dirInt: 1.3, spots: [{ color: '#ffffff', x: -3, z: 3 }, { color: '#ffd23f', x: 3, z: -3 }, { color: '#7aa2ff', x: 0, z: 4 }], banner: 'CHAMPIONSHIP', ambience: 'arena', crowdBase: 0.3, blurb: 'Большой экран и прожекторы' },
  { id: 'intl', name: 'Международная арена', bg: '#06070e', fog: 0.018, kind: 'ring', floor: '#2b0f14', accent: '#ffd700', ropes: ['#ffd700', '#ffffff', '#d62828'], crowd: 300, hemi: ['#ffd9a8', '#06070e', 0.6], dirColor: '#fff0cc', dirInt: 1.4, spots: [{ color: '#ffd700', x: -3, z: 3 }, { color: '#ffffff', x: 3, z: -3 }, { color: '#d62828', x: 0, z: 4 }], banner: 'WORLD FINAL', ambience: 'arena', crowdBase: 0.38, blurb: 'Флаги и золотой свет' },
];
export const ARENA_BY_ID: Record<string, ArenaSpec> = Object.fromEntries(ARENAS.map(a => [a.id, a]));

function tex(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void, repeat = 1): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d')!; draw(g, size);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; if (repeat > 1) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); } return t;
}
function grain(g: CanvasRenderingContext2D, s: number, n: number, a = 0.06) { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * a})`; g.fillRect(Math.random() * s, Math.random() * s, 2, 2); } }

export interface ArenaInst { group: THREE.Group; spec: ArenaSpec; update(dt: number, excite: number): void; dispose(): void; lights: THREE.Light[]; sun: THREE.DirectionalLight }

export function buildArena(spec: ArenaSpec): ArenaInst {
  const q = settings.textures, ts = [128, 256, 512][q], seg = [8, 12, 20][settings.envQuality];
  const group = new THREE.Group(), disposables: { dispose(): void }[] = [], lights: THREE.Light[] = [];
  const keep = <T extends { dispose(): void }>(o: T) => { disposables.push(o); return o; };
  const mesh = (geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, shadow = false) => { const me = new THREE.Mesh(keep(geo), m); me.position.set(x, y, z); me.receiveShadow = true; me.castShadow = shadow; group.add(me); return me; };

  // --- floor with procedural texture and logo
  const floorTex = keep(tex(ts * 2, (g, s) => {
    g.fillStyle = spec.floor; g.fillRect(0, 0, s, s); grain(g, s, s * 8);
    if (spec.kind === 'gym') { for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? 'rgba(0,0,0,.12)' : 'rgba(255,255,255,.05)'; g.fillRect(0, i * s / 12, s, s / 12); } }
    g.strokeStyle = spec.accent; g.lineWidth = s * 0.012; g.beginPath(); g.arc(s / 2, s / 2, s * 0.3, 0, Math.PI * 2); g.stroke(); g.strokeRect(s * 0.06, s * 0.06, s * 0.88, s * 0.88);
    g.fillStyle = spec.accent; g.globalAlpha = 0.85; g.font = `900 ${s * 0.085}px Impact, 'Arial Narrow', sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('KICKBOXING', s / 2, s * 0.46); g.fillText('ARENA', s / 2, s * 0.56); g.globalAlpha = 1;
  }));
  const floorMat = keep(new THREE.MeshStandardMaterial({ map: floorTex, roughness: settings.reflections ? 0.35 : 0.75, metalness: settings.reflections ? 0.15 : 0 }));
  const isOctagon = spec.kind === 'cage', size = 10.4;
  if (isOctagon) mesh(new THREE.CylinderGeometry(5.6, 5.6, 0.5, 8), floorMat, 0, -0.25).rotation.y = Math.PI / 8;
  else if (spec.kind === 'open') mesh(new THREE.CylinderGeometry(6.2, 6.2, 0.3, seg + 8), floorMat, 0, -0.15);
  else mesh(new THREE.BoxGeometry(size, 0.5, size), floorMat, 0, -0.25);
  // surroundings
  const groundTex = keep(tex(ts, (g, s) => { g.fillStyle = spec.kind === 'open' ? '#4d6b3a' : '#14161d'; g.fillRect(0, 0, s, s); grain(g, s, s * 10, 0.1); }, 12));
  mesh(new THREE.CircleGeometry(60, 24), keep(new THREE.MeshStandardMaterial({ map: groundTex, roughness: 1 })), 0, -0.52).rotation.x = -Math.PI / 2;
  if (spec.kind !== 'open' && spec.kind !== 'gym') mesh(new THREE.BoxGeometry(size + 1.6, 0.18, size + 1.6), mat(spec.accent, 0.6), 0, -0.45);

  // --- ropes / cage / fence
  if (spec.kind === 'ring' || spec.kind === 'open') {
    const half = spec.kind === 'open' ? 5.4 : size / 2 - 0.2, ropeY = [0.55, 0.9, 1.25];
    if (spec.kind === 'ring') {
      for (const [sx, sz, c] of [[-1, -1, '#d62828'], [1, -1, '#3d7bff'], [-1, 1, '#3d7bff'], [1, 1, '#d62828']] as [number, number, string][]) {
        mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.5, 10), mat('#c9ced6', 0.4, 0.6), sx * half, 0.75, sz * half, true);
        mesh(new THREE.BoxGeometry(0.28, 0.9, 0.28), mat(c, 0.7), sx * half, 0.85, sz * half, true);
      }
      for (let i = 0; i < 3; i++) for (let side = 0; side < 4; side++) {
        const horizontal = side < 2, sgn = side % 2 ? 1 : -1, r = mesh(new THREE.CylinderGeometry(0.025, 0.025, half * 2, 6), mat(spec.ropes[i], 0.5), horizontal ? 0 : sgn * half, ropeY[i], horizontal ? sgn * half : 0, false);
        if (horizontal) r.rotation.z = Math.PI / 2; else r.rotation.x = Math.PI / 2;
      }
    } else {
      mesh(new THREE.TorusGeometry(5.8, 0.06, 6, seg + 12), mat('#ffffff', 0.5), 0, 0.5).rotation.x = Math.PI / 2;
    }
  } else if (spec.kind === 'cage') {
    const wire = keep(new THREE.MeshStandardMaterial({ color: '#8a8fa0', roughness: 0.4, metalness: 0.8, transparent: true, opacity: 0.35 }));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8, r = 5.2;
      const w = mesh(new THREE.BoxGeometry(4.3, 2.4, 0.05), wire, Math.cos(a) * r, 1.2, Math.sin(a) * r); w.rotation.y = -a + Math.PI / 2;
      mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.5, 8), mat('#4a4f60', 0.4, 0.8), Math.cos(a + Math.PI / 8) * 5.6, 1.25, Math.sin(a + Math.PI / 8) * 5.6, true);
    }
  } else if (spec.kind === 'gym') {
    for (let i = 0; i < 3; i++) { mesh(new THREE.CylinderGeometry(0.2, 0.2, 1, 12), mat(['#b5302a', '#2a5db5', '#444'][i], 0.7), -6 + i * 1.6, 2.4, -6.5, true); mesh(new THREE.CylinderGeometry(0.01, 0.01, 2, 4), mat('#aaa'), -6 + i * 1.6, 3.6, -6.5); }
    const wallTex = keep(tex(ts, (g, s) => { g.fillStyle = '#3b332c'; g.fillRect(0, 0, s, s); grain(g, s, s * 6); g.fillStyle = spec.accent; g.fillRect(0, s * 0.45, s, s * 0.04); }, 4));
    for (let i = 0; i < 4; i++) { const w = mesh(new THREE.PlaneGeometry(20, 6), keep(new THREE.MeshStandardMaterial({ map: wallTex, roughness: 1 })), Math.cos(i * Math.PI / 2) * 9, 3, Math.sin(i * Math.PI / 2) * 9); w.lookAt(0, 3, 0); }
  }
  // --- banners, big screen
  if (spec.kind !== 'gym') {
    const bt = keep(tex(512, (g, s) => { g.fillStyle = '#080a12'; g.fillRect(0, 0, s, s / 3); g.fillStyle = spec.accent; g.fillRect(0, 0, s, 10); g.fillRect(0, s / 3 - 10, s, 10); g.font = `900 ${s * 0.13}px Impact, 'Arial Narrow', sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(spec.banner, s / 2, s / 6); }));
    bt.repeat.set(1, 1);
    const bm = keep(new THREE.MeshBasicMaterial({ map: bt }));
    const n = spec.id === 'champ' || spec.id === 'intl' ? 4 : 2;
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + 0.4, b = mesh(new THREE.PlaneGeometry(7, 2.3), bm, Math.cos(a) * 15, 5.2, Math.sin(a) * 15); b.lookAt(0, 4, 0); }
  }
  // --- stands (stepped treads + risers) and the crowd seated on them (instanced, cheap)
  const N = Math.round(spec.crowd * (0.3 + 0.7 * settings.objects) * [0.5, 0.8, 1][settings.envQuality]);
  let crowdBody: THREE.InstancedMesh | null = null, crowdHead: THREE.InstancedMesh | null = null; const base: { x: number; y: number; z: number; p: number }[] = [];
  const dummy = new THREE.Object3D();
  if (N > 0) {
    const rows = spec.kind === 'open' ? 3 : 6, standMat = mat('#1e2230', 0.9), riserMat = mat('#141722', 0.95); riserMat.side = THREE.DoubleSide;
    for (let k = 0; k < rows; k++) {
      const rin = 7.2 + k * 1.2, rout = rin + 1.2, h = 0.45 + k * 0.5, hPrev = k === 0 ? -0.5 : 0.45 + (k - 1) * 0.5;
      mesh(new THREE.RingGeometry(rin, rout, 64, 1), standMat, 0, h, 0).rotation.x = -Math.PI / 2;
      mesh(new THREE.CylinderGeometry(rin, rin, h - hPrev, 64, 1, true), riserMat, 0, (h + hPrev) / 2, 0);
    }
    mesh(new THREE.CylinderGeometry(7.2 + rows * 1.2, 7.2 + rows * 1.2, 9, 64, 1, true), riserMat, 0, 4, 0);
    const bg = keep(new THREE.CapsuleGeometry(0.17, 0.34, 4, 10)), hg = keep(new THREE.SphereGeometry(0.115, 10, 8));
    crowdBody = new THREE.InstancedMesh(bg, keep(new THREE.MeshStandardMaterial({ roughness: 0.9 })), N); crowdHead = new THREE.InstancedMesh(hg, keep(new THREE.MeshStandardMaterial({ roughness: 0.8 })), N);
    const pal = ['#d62828', '#3d7bff', '#ffd23f', '#2a9d8f', '#e9ecef', '#7209b7', '#fb8500', '#222'], skins = ['#f1c9a5', '#c68642', '#7a4a2b', '#e0ac82'], col = new THREE.Color(), per = Math.ceil(N / rows);
    for (let i = 0; i < N; i++) {
      const row = i % rows, k = Math.floor(i / rows), a = (k / per) * Math.PI * 2 + row * 0.13, r = 7.2 + row * 1.2 + 0.62, h = 0.45 + row * 0.5;
      base.push({ x: Math.cos(a) * r, y: h + 0.34, z: Math.sin(a) * r, p: Math.random() * 6.28 });
      crowdBody.setColorAt(i, col.set(pal[(Math.random() * pal.length) | 0])); crowdHead.setColorAt(i, col.set(skins[(Math.random() * skins.length) | 0]));
    }
    crowdBody.castShadow = false; group.add(crowdBody, crowdHead);
  }
  // --- lights
  const hemi = new THREE.HemisphereLight(spec.hemi[0], spec.hemi[1], spec.hemi[2]); group.add(hemi); lights.push(hemi);
  const sun = new THREE.DirectionalLight(spec.dirColor, spec.dirInt); sun.position.set(-3, 9, 4); sun.target.position.set(0, 0, 0); group.add(sun, sun.target);
  sun.castShadow = settings.shadows > 0; const sm = [512, 1024, 2048][Math.max(0, settings.shadows - 1)] ?? 512; sun.shadow.mapSize.set(sm, sm);
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 22 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  lights.push(sun);
  const nSpots = settings.lighting === 0 ? 0 : settings.lighting === 1 ? Math.min(1, spec.spots.length) : spec.spots.length;
  for (let i = 0; i < nSpots; i++) { const s = spec.spots[i], l = new THREE.SpotLight(s.color, 40, 20, 0.6, 0.6, 1.5); l.position.set(s.x * 2, 8, s.z * 2); l.target.position.set(0, 0, 0); group.add(l, l.target); lights.push(l); }
  if (spec.kind === 'cage' || spec.id === 'club') { const pl = new THREE.PointLight(spec.accent, 8, 14); pl.position.set(0, 3, 0); group.add(pl); lights.push(pl); }

  let acc = 0;
  return {
    group, spec, lights, sun,
    update(dt: number, excite: number) {
      if (!crowdBody || !crowdHead) return; acc += dt; if (acc < 0.06) return; acc = 0; const t = performance.now() / 1000;
      for (let i = 0; i < base.length; i++) {
        const b = base[i], hop = Math.max(0, Math.sin(t * (4 + excite * 6) + b.p)) * (0.03 + excite * 0.22);
        dummy.position.set(b.x, b.y + hop, b.z); dummy.lookAt(0, b.y, 0); dummy.updateMatrix(); crowdBody.setMatrixAt(i, dummy.matrix);
        dummy.position.y += 0.47; dummy.updateMatrix(); crowdHead.setMatrixAt(i, dummy.matrix);
      }
      crowdBody.instanceMatrix.needsUpdate = true; crowdHead.instanceMatrix.needsUpdate = true;
    },
    dispose() { for (const d of disposables) d.dispose(); },
  };
}
