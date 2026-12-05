import * as THREE from 'three';
import { Appearance, proportions } from './roster';
import type { Joint } from '../animation/poses';

export interface Rig {
  root: THREE.Group; j: Record<Joint, THREE.Object3D>; chestMesh: THREE.Object3D;
  dims: { thigh: number; shin: number; ankle: number };
  tips: { gloveL: THREE.Object3D; gloveR: THREE.Object3D; footL: THREE.Object3D; footR: THREE.Object3D; head: THREE.Object3D };
  meshes: THREE.Mesh[]; lod: number; dispose(): void;
}

const mats = new Map<string, THREE.MeshStandardMaterial>();
export function mat(color: string, rough = 0.7, metal = 0, emissive?: string): THREE.MeshStandardMaterial {
  const key = `${color}|${rough}|${metal}|${emissive ?? ''}`;
  let m = mats.get(key);
  if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }); if (emissive) { m.emissive = new THREE.Color(emissive); } mats.set(key, m); }
  return m;
}
export function disposeMaterials() { mats.forEach(m => m.dispose()); mats.clear(); }

/** Builds a fully jointed procedural fighter (hierarchical skeleton of Object3D joints). */
export function buildFighter(a: Appearance, lod: 0 | 1 | 2 = 2): Rig {
  const p = proportions(a), s = p.scale, seg = [6, 8, 12][lod];
  const root = new THREE.Group(); root.rotation.order = 'YXZ';
  const meshes: THREE.Mesh[] = [];
  const j = {} as Record<Joint, THREE.Object3D>;
  const joint = (name: Joint, parent: THREE.Object3D, x = 0, y = 0, z = 0) => { const o = new THREE.Group(); o.position.set(x, y, z); parent.add(o); j[name] = o; return o; };
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => {
    const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.scale.set(sx, sy, sz); me.castShadow = true; parent.add(me); meshes.push(me); return me;
  };
  const skin = mat(a.skin, 0.62), glove = mat(a.gloves, 0.42, 0.05), shorts = mat(a.shorts, 0.8), trim = mat(a.shortsTrim, 0.7), shoe = mat(a.shoes, 0.6), gear = mat(a.gearColor, 0.55), hairM = mat(a.hairColor, 0.9);
  const caps = (r: number, len: number) => new THREE.CapsuleGeometry(r, Math.max(0.01, len), lod === 0 ? 2 : 4, seg);
  const sph = (r: number) => new THREE.SphereGeometry(r, seg, Math.max(5, seg - 2));
  const cyl = (rt: number, rb: number, h: number) => new THREE.CylinderGeometry(rt, rb, h, seg);

  const thighLen = 0.46 * s * p.legLen, shinLen = 0.45 * s * p.legLen, ankle = 0.085 * s;
  const hips = joint('hips', root); hips.position.y = thighLen + shinLen + ankle;
  const depth = p.chestDepth;
  add(sph(p.waist * 0.6), skin, hips, 0, 0.0, 0, 1, 0.7, depth / (p.waist * 0.6) * 0.8);
  add(cyl(p.waist * 0.62, p.waist * 0.66, 0.2 * s), shorts, hips, 0, -0.03 * s, 0, 1, 1, depth / (p.waist * 0.62) * 0.85);
  add(cyl(p.waist * 0.64, p.waist * 0.64, 0.03 * s), trim, hips, 0, 0.07 * s, 0, 1, 1, depth / (p.waist * 0.64) * 0.87);

  const spine = joint('spine', hips, 0, 0.07 * s);
  add(cyl(p.waist * 0.5, p.waist * 0.5, 0.26 * s), skin, spine, 0, 0.12 * s, 0, 1, 1, depth / (p.waist * 0.5) * 0.85);
  if (lod === 2) for (let r = 0; r < 3; r++) for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.045 * s, 0.032 * s, 0.012 * s), skin, spine, sx * 0.03 * s, (0.06 + r * 0.055) * s, depth * 0.84, 1, 1, 1);
  const chest = joint('chest', spine, 0, 0.23 * s);
  const chestMesh = new THREE.Group(); chest.add(chestMesh);
  add(new THREE.CylinderGeometry(p.shoulder * 0.52, p.waist * 0.52, 0.34 * s, seg), skin, chestMesh, 0, 0.13 * s, 0, 1, 1, depth / (p.shoulder * 0.52) * 0.95);
  if (lod >= 1) for (const sx of [-1, 1]) add(sph(0.062 * s), skin, chestMesh, sx * p.shoulder * 0.2, 0.2 * s, depth * 0.62, 1, 0.8, 0.65);
  if (a.chest) add(new THREE.BoxGeometry(p.shoulder * 0.95, 0.27 * s, depth * 0.3), gear, chestMesh, 0, 0.13 * s, depth * 0.86);
  if (a.accessory === 'chain') add(new THREE.TorusGeometry(0.085 * s, 0.008 * s, 6, 14), mat(a.accessoryColor, 0.25, 0.9), chestMesh, 0, 0.27 * s, depth * 0.45, 1, 1.1, 1);

  const neck = joint('neck', chest, 0, 0.32 * s);
  add(cyl(0.05 * s * (0.9 + 0.3 * a.muscle), 0.056 * s * (0.9 + 0.3 * a.muscle), 0.09 * s), skin, neck, 0, 0.02 * s);
  const headR = p.headSize * s;
  const head = joint('head', neck, 0, 0.07 * s);
  const skull = add(sph(headR), skin, head, 0, headR * 0.95, 0, 0.9, 1.08, 1.0);
  void skull;
  add(sph(headR * 0.7), skin, head, 0, headR * 0.45, headR * 0.28, (0.82 + 0.4 * a.jaw) * 0.9, 0.8, 0.9);
  const tipHead = new THREE.Object3D(); tipHead.position.set(0, headR * 1.0, headR * 0.6); head.add(tipHead);
  if (lod >= 1) {
    for (const sx of [-1, 1]) {
      add(sph(headR * 0.16), skin, head, sx * headR * 0.88, headR * 0.92, 0, 0.6, 1, 0.8);
      add(sph(0.014 * s), mat('#f4f4f4', 0.3), head, sx * headR * 0.36, headR * 1.05, headR * 0.82);
      add(sph(0.0085 * s), mat(a.eyeColor, 0.3), head, sx * headR * 0.36, headR * 1.05, headR * 0.82 + 0.01 * s);
      add(new THREE.BoxGeometry(headR * 0.4, 0.008 * s * (0.6 + a.brow), 0.012 * s), hairM, head, sx * headR * 0.36, headR * 1.17, headR * 0.82);
    }
    add(new THREE.BoxGeometry(0.018 * s, 0.04 * s * (0.7 + 0.6 * a.nose), 0.03 * s), skin, head, 0, headR * 0.8, headR * 0.95);
  }
  if (lod === 2 && a.mouthguard) add(new THREE.BoxGeometry(headR * 0.5, 0.012 * s, 0.01 * s), mat('#ffffff', 0.4), head, 0, headR * 0.5, headR * 0.93);
  // hair
  const cap = (r: number, k = 0.55) => new THREE.SphereGeometry(r, seg, Math.max(4, seg - 3), 0, Math.PI * 2, 0, Math.PI * k);
  switch (a.hair) {
    case 'buzz': add(cap(headR * 1.03), hairM, head, 0, headR * 0.95, -headR * 0.02, 0.9, 1.08, 1); break;
    case 'short': add(cap(headR * 1.07, 0.6), hairM, head, 0, headR * 0.97, -headR * 0.05, 0.92, 1.08, 1.02); break;
    case 'mohawk': add(new THREE.BoxGeometry(0.02 * s, 0.05 * s, headR * 1.7), hairM, head, 0, headR * 2.0, -headR * 0.1); add(cap(headR * 1.02, 0.4), hairM, head, 0, headR * 0.95, 0, 0.9, 1.08, 1); break;
    case 'long': add(cap(headR * 1.08, 0.62), hairM, head, 0, headR * 0.97, -headR * 0.05, 0.92, 1.08, 1.03); add(caps(0.05 * s, 0.2 * s), hairM, head, 0, headR * 0.35, -headR * 0.85); break;
    case 'afro': add(sph(headR * 1.5), hairM, head, 0, headR * 1.25, -headR * 0.15, 1, 0.95, 1); break;
    case 'bun': add(cap(headR * 1.05, 0.58), hairM, head, 0, headR * 0.97, -headR * 0.04, 0.9, 1.08, 1); add(sph(headR * 0.38), hairM, head, 0, headR * 1.95, -headR * 0.45); break;
    default: break;
  }
  if (a.headgear) {
    add(new THREE.SphereGeometry(headR * 1.12, seg, Math.max(4, seg - 3), 0, Math.PI * 2, 0, Math.PI * 0.64), gear, head, 0, headR * 0.95, -headR * 0.03, 0.95, 1.1, 1.05);
    for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.03 * s, headR * 0.9, headR * 0.7), gear, head, sx * headR * 0.95, headR * 0.7, headR * 0.1);
  }
  if (a.accessory === 'headband') add(new THREE.TorusGeometry(headR * 1.02, 0.012 * s, 6, 16), mat(a.accessoryColor, 0.6), head, 0, headR * 1.22, 0, 0.9, 1, 1.0).rotation.x = Math.PI / 2;
  if (a.accessory === 'scar') add(new THREE.BoxGeometry(0.008 * s, 0.05 * s, 0.006 * s), mat(a.accessoryColor, 0.8), head, headR * 0.45, headR * 0.95, headR * 0.86).rotation.z = 0.5;

  // arms
  const ual = 0.3 * s * p.armLen, fal = 0.26 * s * p.armLen;
  const arm = (side: 1 | -1, un: Joint, fn: Joint) => {
    const ua = joint(un, chest, side * (p.shoulder * 0.5 + 0.01 * s), 0.28 * s);
    add(sph(p.arm * 1.4), skin, ua, 0, 0, 0);
    add(caps(p.arm, ual - p.arm * 1.8), skin, ua, 0, -ual / 2, 0);
    if (lod >= 1) add(sph(p.arm * (1.05 + 0.35 * a.muscle)), skin, ua, 0, -ual * 0.38, 0.012 * s, 1, 1.25, 1);
    if (a.accessory === 'tattoo' && side === 1) add(new THREE.BoxGeometry(0.004 * s, ual * 0.35, p.arm * 1.4), mat(a.accessoryColor, 0.9), ua, side * p.arm * 0.95, -ual * 0.45, 0);
    const fa = joint(fn, ua, 0, -ual, 0);
    add(caps(p.arm * 0.85, fal - p.arm * 1.7), skin, fa, 0, -fal / 2, 0);
    if (a.accessory === 'wraps') add(cyl(p.arm * 0.95, p.arm * 0.95, 0.09 * s), mat(a.accessoryColor, 0.9), fa, 0, -fal * 0.85, 0);
    const g = new THREE.Group(); g.position.set(0, -fal - 0.018 * s, 0.01 * s); fa.add(g);
    add(sph(0.08 * s), glove, g, 0, 0, 0.012 * s, 1, 1.1, 1.15);
    add(cyl(0.062 * s, 0.056 * s, 0.07 * s), glove, g, 0, 0.065 * s, -0.005 * s);
    if (lod >= 1) add(new THREE.BoxGeometry(0.03 * s, 0.05 * s, 0.03 * s), glove, g, side * -0.05 * s, 0.0, 0.03 * s);
    return g;
  };
  const gloveL = arm(1, 'uaL', 'faL'), gloveR = arm(-1, 'uaR', 'faR');

  // legs
  const leg = (side: 1 | -1, tn: Joint, kn: Joint, fn: Joint) => {
    const th = joint(tn, hips, side * 0.095 * s, -0.02 * s);
    add(caps(p.thigh, thighLen - p.thigh * 1.6), skin, th, 0, -thighLen / 2, 0);
    add(cyl(p.thigh * 1.12, p.thigh * 1.2, 0.24 * s), shorts, th, 0, -0.1 * s, 0);
    if (lod >= 1) add(new THREE.BoxGeometry(0.006 * s, 0.22 * s, p.thigh * 1.3), trim, th, side * p.thigh * 1.18, -0.1 * s, 0);
    const kn_ = joint(kn, th, 0, -thighLen);
    add(caps(p.calf, shinLen - p.calf * 1.6), skin, kn_, 0, -shinLen / 2, 0);
    if (a.shin) add(new THREE.BoxGeometry(p.calf * 2.0, shinLen * 0.62, 0.03 * s), gear, kn_, 0, -shinLen * 0.5, p.calf * 0.95);
    const ft = joint(fn, kn_, 0, -shinLen);
    add(new THREE.BoxGeometry(0.095 * s, 0.07 * s, 0.27 * s), shoe, ft, 0, -ankle * 0.55, 0.07 * s);
    const tip = new THREE.Object3D(); tip.position.set(0, -ankle * 0.5, 0.18 * s); ft.add(tip);
    return tip;
  };
  const footL = leg(1, 'thL', 'shnL', 'ftL'), footR = leg(-1, 'thR', 'shnR', 'ftR');

  return {
    root, j, chestMesh, dims: { thigh: thighLen, shin: shinLen, ankle }, lod, meshes,
    tips: { gloveL, gloveR, footL, footR, head: tipHead },
    dispose() { for (const m of meshes) m.geometry.dispose(); },
  };
}
