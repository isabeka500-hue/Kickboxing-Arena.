import * as THREE from 'three';
import { Appearance, proportions } from './roster';
import type { Joint } from '../animation/poses';

export interface Rig {
  root: THREE.Group; j: Record<Joint, THREE.Object3D>; chestMesh: THREE.Object3D;
  dims: { thigh: number; shin: number; ankle: number };
  tips: { gloveL: THREE.Object3D; gloveR: THREE.Object3D; footL: THREE.Object3D; footR: THREE.Object3D; head: THREE.Object3D };
  meshes: THREE.Mesh[]; lod: number; dispose(): void;
}
export interface BuildOpts { shirt?: string; pants?: string; tie?: boolean }

const mats = new Map<string, THREE.MeshStandardMaterial>();
export function mat(color: string, rough = 0.7, metal = 0): THREE.MeshStandardMaterial {
  const key = `${color}|${rough}|${metal}`; let m = mats.get(key);
  if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }); mats.set(key, m); }
  return m;
}
export function disposeMaterials() { mats.forEach(m => m.dispose()); mats.clear(); }

/** Smooth organic limb: rounded ends, muscle belly. Profile is revolved around Y, hanging from y=0 down to y=-len. */
function limbGeo(len: number, r0: number, r1: number, belly: number, bellyAt: number, seg: number): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [], n = 14;
  for (let i = 0; i <= n; i++) {
    const t = i / n; let r = r0 + (r1 - r0) * t;
    const d = (t - bellyAt) / (t < bellyAt ? bellyAt : 1 - bellyAt); r *= 1 + belly * Math.max(0, 1 - d * d);
    const cap = t < 0.12 ? Math.sqrt(Math.max(0, 1 - ((0.12 - t) / 0.12) ** 2)) : t > 0.88 ? Math.sqrt(Math.max(0, 1 - ((t - 0.88) / 0.12) ** 2)) : 1;
    pts.push(new THREE.Vector2(Math.max(0.0005, r * (0.35 + 0.65 * cap)), -len * t));
  }
  return new THREE.LatheGeometry(pts, seg);
}
/** Revolved torso section from a list of [height, radius]. */
function torsoGeo(profile: [number, number][], seg: number): THREE.BufferGeometry {
  return new THREE.LatheGeometry(profile.map(([y, r]) => new THREE.Vector2(r, y)), seg);
}

/** Fully jointed procedural fighter built from smooth lathe/ellipsoid meshes (no cubes for body parts). */
export function buildFighter(a: Appearance, lod: 0 | 1 | 2 = 2, opts: BuildOpts = {}): Rig {
  const p = proportions(a), s = p.scale, seg = [12, 16, 24][lod];
  const root = new THREE.Group(); root.rotation.order = 'YXZ';
  const meshes: THREE.Mesh[] = []; const j = {} as Record<Joint, THREE.Object3D>;
  const joint = (name: Joint, parent: THREE.Object3D, x = 0, y = 0, z = 0) => { const o = new THREE.Group(); o.position.set(x, y, z); parent.add(o); j[name] = o; return o; };
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => {
    const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.scale.set(sx, sy, sz); me.castShadow = true; parent.add(me); meshes.push(me); return me;
  };
  const skin = mat(a.skin, 0.58), glove = mat(a.gloves, 0.4, 0.06), shorts = mat(a.shorts, 0.78), trim = mat(a.shortsTrim, 0.7), shoe = mat(a.shoes, 0.55), gear = mat(a.gearColor, 0.5), hairM = mat(a.hairColor, 0.9);
  const shirt = opts.shirt ? mat(opts.shirt, 0.85) : null, pants = opts.pants ? mat(opts.pants, 0.85) : null;
  const sph = (r: number) => new THREE.SphereGeometry(r, seg, Math.max(8, seg - 4));

  const thighLen = 0.46 * s * p.legLen, shinLen = 0.45 * s * p.legLen, ankle = 0.085 * s;
  const hips = joint('hips', root); hips.position.y = thighLen + shinLen + ankle;
  const sh = p.shoulder, W = p.waist * 0.5, depthK = (p.chestDepth * 0.5) / (sh * 0.5 * 0.95);

  // ---- pelvis + shorts / trousers
  add(sph(W * 1.05), skin, hips, 0, 0, 0, 1, 0.75, depthK * 0.95);
  const lowerMat = pants ?? shorts;
  add(torsoGeo([[-0.12 * s, W * 1.12], [-0.04 * s, W * 1.18], [0.04 * s, W * 1.08], [0.09 * s, W * 1.0], [0.1 * s, 0.001]], seg), lowerMat, hips, 0, 0, 0, 1, 1, depthK * 0.95);
  add(torsoGeo([[0.075 * s, W * 1.01], [0.105 * s, W * 1.0]], seg), pants ? lowerMat : trim, hips, 0, 0, 0, 1, 1, depthK * 0.95);

  // ---- abdomen -> chest (one continuous V-taper, rounded shoulders)
  const spine = joint('spine', hips, 0, 0.07 * s);
  add(torsoGeo([[-0.09 * s, W * 1.0], [0.0, W * 0.93], [0.1 * s, W * 0.97], [0.2 * s, W * 1.07], [0.23 * s, W * 1.1]], seg), skin, spine, 0, 0, 0, 1, 1, depthK * 0.9);
  if (lod === 2) for (let r = 0; r < 3; r++) for (const sx of [-1, 1]) add(sph(0.026 * s), skin, spine, sx * 0.03 * s, (0.05 + r * 0.055) * s, W * depthK * 0.9, 1.15, 0.8, 0.45);
  const chest = joint('chest', spine, 0, 0.23 * s);
  const chestMesh = new THREE.Group(); chest.add(chestMesh);
  const R = sh * 0.5;
  add(torsoGeo([[-0.04 * s, W * 1.1], [0.05 * s, R * 0.9], [0.12 * s, R * 0.97], [0.2 * s, R * 0.9], [0.26 * s, R * 0.62], [0.31 * s, R * 0.3], [0.335 * s, 0.001]], seg), skin, chestMesh, 0, 0, 0, 1, 1, depthK);
  if (lod >= 1) for (const sx of [-1, 1]) add(sph(0.06 * s), skin, chestMesh, sx * R * 0.42, 0.16 * s, R * depthK * 0.72, 1, 0.78, 0.55); // pectorals
  if (shirt) { add(torsoGeo([[-0.1 * s, W * 1.08], [0.05 * s, R * 0.97], [0.14 * s, R * 1.02], [0.22 * s, R * 0.94], [0.28 * s, R * 0.66], [0.33 * s, R * 0.34], [0.345 * s, 0.001]], seg), shirt, chestMesh, 0, 0, 0, 1, 1, depthK * 1.02); add(torsoGeo([[-0.0 * s, W * 1.14], [0.12 * s, W * 1.2], [0.23 * s, W * 1.16]], seg), shirt, spine, 0, 0, 0, 1, 1, depthK * 0.95); }
  if (a.chest) add(new THREE.CylinderGeometry(R * 0.98, R * 0.9, 0.24 * s, seg, 1, true, -1.15, 2.3), gear, chestMesh, 0, 0.12 * s, R * depthK * 0.1, 1.0, 1, depthK * 1.06).material.side = THREE.DoubleSide;
  if (a.accessory === 'chain') add(new THREE.TorusGeometry(0.085 * s, 0.008 * s, 8, 20), mat(a.accessoryColor, 0.25, 0.9), chestMesh, 0, 0.27 * s, R * depthK * 0.5, 1, 1.1, 1);

  // ---- neck + head
  const neck = joint('neck', chest, 0, 0.32 * s);
  add(limbGeo(0.1 * s, 0.05 * s * (0.9 + 0.3 * a.muscle), 0.046 * s, 0.1, 0.5, seg), skin, neck, 0, 0.07 * s, 0);
  const headR = p.headSize * s, head = joint('head', neck, 0, 0.07 * s);
  add(sph(headR), skin, head, 0, headR * 0.98, 0, 0.88, 1.08, 1.0);
  add(sph(headR * 0.68), skin, head, 0, headR * 0.42, headR * 0.3, (0.8 + 0.4 * a.jaw) * 0.9, 0.78, 0.9);
  add(sph(headR * 0.22), skin, head, 0, headR * 0.12, headR * 0.5, 0.9 + 0.5 * a.jaw, 0.8, 0.9); // chin
  const tipHead = new THREE.Object3D(); tipHead.position.set(0, headR * 1.0, headR * 0.6); head.add(tipHead);
  if (lod >= 1) {
    for (const sx of [-1, 1]) {
      add(sph(headR * 0.16), skin, head, sx * headR * 0.86, headR * 0.92, 0, 0.5, 1, 0.8);
      add(sph(0.014 * s), mat('#f4f4f4', 0.3), head, sx * headR * 0.36, headR * 1.05, headR * 0.82);
      add(sph(0.0085 * s), mat(a.eyeColor, 0.3), head, sx * headR * 0.36, headR * 1.05, headR * 0.82 + 0.008 * s);
      add(sph(headR * 0.22), hairM, head, sx * headR * 0.36, headR * 1.17, headR * 0.8, 1.2, 0.2 + 0.2 * a.brow, 0.4);
    }
    add(sph(0.017 * s), skin, head, 0, headR * 0.78, headR * 0.93, 0.9, 1.4 + 0.8 * a.nose, 1.1);
  }
  if (lod === 2 && a.mouthguard) add(sph(headR * 0.2), mat('#ffffff', 0.4), head, 0, headR * 0.5, headR * 0.9, 1.5, 0.35, 0.3);
  if (opts.tie) add(sph(0.022 * s), mat('#111111', 0.6), chestMesh, 0, 0.3 * s, R * depthK * 0.55, 1.6, 0.8, 0.8);
  const cap = (r: number, k = 0.55) => new THREE.SphereGeometry(r, seg, Math.max(6, seg - 6), 0, Math.PI * 2, 0, Math.PI * k);
  switch (a.hair) {
    case 'buzz': add(cap(headR * 1.03), hairM, head, 0, headR * 0.98, -headR * 0.02, 0.88, 1.08, 1); break;
    case 'short': add(cap(headR * 1.07, 0.6), hairM, head, 0, headR * 0.99, -headR * 0.05, 0.9, 1.08, 1.02); break;
    case 'mohawk': add(sph(headR * 0.3), hairM, head, 0, headR * 1.95, -headR * 0.1, 0.4, 0.9, 2.6); add(cap(headR * 1.02, 0.4), hairM, head, 0, headR * 0.98, 0, 0.88, 1.08, 1); break;
    case 'long': add(cap(headR * 1.08, 0.62), hairM, head, 0, headR * 0.99, -headR * 0.05, 0.9, 1.08, 1.03); add(limbGeo(0.22 * s, 0.06 * s, 0.03 * s, 0.1, 0.4, seg), hairM, head, 0, headR * 1.2, -headR * 0.85); break;
    case 'afro': add(sph(headR * 1.5), hairM, head, 0, headR * 1.25, -headR * 0.15, 1, 0.95, 1); break;
    case 'bun': add(cap(headR * 1.05, 0.58), hairM, head, 0, headR * 0.99, -headR * 0.04, 0.88, 1.08, 1); add(sph(headR * 0.38), hairM, head, 0, headR * 1.95, -headR * 0.45); break;
    default: break;
  }
  if (a.headgear) {
    add(new THREE.SphereGeometry(headR * 1.12, seg, Math.max(6, seg - 6), 0, Math.PI * 2, 0, Math.PI * 0.64), gear, head, 0, headR * 0.97, -headR * 0.03, 0.93, 1.1, 1.05);
    for (const sx of [-1, 1]) add(sph(headR * 0.4), gear, head, sx * headR * 0.92, headR * 0.7, headR * 0.1, 0.45, 1.1, 0.9);
  }
  if (a.accessory === 'headband') add(new THREE.TorusGeometry(headR * 1.02, 0.012 * s, 8, 24), mat(a.accessoryColor, 0.6), head, 0, headR * 1.22, 0, 0.9, 1, 1.0).rotation.x = Math.PI / 2;
  if (a.accessory === 'scar') add(sph(0.01 * s), mat(a.accessoryColor, 0.8), head, headR * 0.45, headR * 0.95, headR * 0.86, 0.4, 4, 0.4).rotation.z = 0.5;

  // ---- arms
  const ual = 0.3 * s * p.armLen, fal = 0.26 * s * p.armLen;
  const arm = (side: 1 | -1, un: Joint, fn: Joint) => {
    const ua = joint(un, chest, side * R * 0.98, 0.265 * s);
    add(sph(p.arm * 1.18), skin, ua, side * p.arm * 0.12, -0.012 * s, 0, 0.95, 1.12, 1.0); // deltoid cap
    add(limbGeo(ual, p.arm * 1.0, p.arm * 0.8, 0.16 + 0.14 * a.muscle, 0.35, seg), shirt ?? skin, ua, 0, 0, 0);
    if (shirt) add(limbGeo(ual * 0.55, p.arm * 1.08, p.arm * 0.98, 0.05, 0.4, seg), shirt, ua, 0, 0, 0);
    if (lod >= 1) add(sph(p.arm * 0.95), skin, ua, 0, -ual * 0.3, p.arm * 0.2, 1, 1.4 + 0.5 * a.muscle, 1); // biceps
    if (a.accessory === 'tattoo' && side === 1) add(limbGeo(ual * 0.38, p.arm * 1.02, p.arm * 0.96, 0, 0.5, seg), mat(a.accessoryColor, 0.9), ua, 0, -ual * 0.08, 0, 1.03, 1, 1.03);
    const fa = joint(fn, ua, 0, -ual, 0);
    add(sph(p.arm * 0.82), skin, fa, 0, 0, 0); // elbow
    add(limbGeo(fal, p.arm * 0.84, p.arm * 0.58, 0.2, 0.3, seg), skin, fa, 0, 0, 0);
    if (a.accessory === 'wraps') add(limbGeo(0.1 * s, p.arm * 0.7, p.arm * 0.64, 0.04, 0.5, seg), mat(a.accessoryColor, 0.9), fa, 0, -fal * 0.72, 0, 1.05, 1, 1.05);
    const g = new THREE.Group(); g.position.set(0, -fal - 0.018 * s, 0.01 * s); fa.add(g);
    if (opts.shirt) { add(sph(0.045 * s), skin, g, 0, -0.01 * s, 0.01 * s, 1, 1.15, 0.9); } // referee: bare hands
    else {
      add(sph(0.08 * s), glove, g, 0, 0, 0.014 * s, 1, 1.08, 1.12); // fist
      add(limbGeo(0.075 * s, 0.062 * s, 0.056 * s, 0.05, 0.5, seg), glove, g, 0, 0.1 * s, -0.004 * s); // cuff
      if (lod >= 1) add(sph(0.034 * s), glove, g, side * -0.052 * s, 0.0, 0.034 * s, 0.9, 1.3, 1); // thumb
    }
    return g;
  };
  const gloveL = arm(1, 'uaL', 'faL'), gloveR = arm(-1, 'uaR', 'faR');

  // ---- legs
  const leg = (side: 1 | -1, tn: Joint, kn: Joint, fn: Joint) => {
    const th = joint(tn, hips, side * 0.092 * s, -0.02 * s);
    add(limbGeo(thighLen, p.thigh * 1.08, p.thigh * 0.7, 0.14 + 0.1 * a.muscle, 0.3, seg), pants ?? skin, th, 0, 0, 0);
    if (!pants) {
      add(limbGeo(0.27 * s, p.thigh * 1.2, p.thigh * 1.2, 0.04, 0.4, seg), shorts, th, 0, 0.01 * s, 0);
      if (lod >= 1) add(limbGeo(0.24 * s, p.thigh * 1.24, p.thigh * 1.22, 0, 0.5, seg), trim, th, side * p.thigh * 0.04, 0.0, 0, 1.0, 0.98, 1.0).scale.x = 1.0;
    }
    const knee = joint(kn, th, 0, -thighLen);
    add(sph(p.thigh * 0.72), pants ?? skin, knee, 0, 0, 0);
    add(limbGeo(shinLen, p.calf * 1.0, p.calf * 0.56, 0.2, 0.28, seg), pants ?? skin, knee, 0, 0, 0);
    if (a.shin && !pants) add(new THREE.CylinderGeometry(p.calf * 1.14, p.calf * 0.78, shinLen * 0.62, seg, 1, true, -1.1, 2.2), gear, knee, 0, -shinLen * 0.5, 0, 1, 1, 1).material.side = THREE.DoubleSide;
    const ft = joint(fn, knee, 0, -shinLen);
    add(sph(0.04 * s), pants ?? skin, ft, 0, 0.0, 0, 1, 1, 1); // ankle
    add(sph(0.05 * s), shoe, ft, 0, -ankle * 0.55, 0.075 * s, 0.95, 0.62, 2.2); // shoe body
    add(sph(0.036 * s), shoe, ft, 0, -ankle * 0.3, -0.02 * s, 1.1, 1.0, 1.1); // heel
    const tip = new THREE.Object3D(); tip.position.set(0, -ankle * 0.5, 0.18 * s); ft.add(tip);
    return tip;
  };
  const footL = leg(1, 'thL', 'shnL', 'ftL'), footR = leg(-1, 'thR', 'shnR', 'ftR');
  return { root, j, chestMesh, dims: { thigh: thighLen, shin: shinLen, ankle }, lod, meshes, tips: { gloveL, gloveR, footL, footR, head: tipHead }, dispose() { for (const m of meshes) m.geometry.dispose(); } };
}
