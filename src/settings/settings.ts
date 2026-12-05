import { storage } from '../storage/save';

export type Preset = 'low' | 'medium' | 'high' | 'ultra';
export interface Settings {
  // controls
  stickSens: number; stickDead: number; btnSize: number; btnOpacity: number; btnSpacing: number; vibration: boolean; layout: string; leftHanded: boolean;
  // audio (0..1)
  vMaster: number; vPunch: number; vKick: number; vBlock: number; vSteps: number; vHits: number; vKo: number; vWin: number; vLose: number; vCrowd: number; vReferee: number; vMusic: number; vAmbient: number;
  // camera
  camDist: number; camHeight: number; camSens: number; camShake: number; cinematic: boolean; hitZoom: boolean; slowmo: boolean;
  // graphics
  mode: 'auto' | 'performance' | 'quality' | 'power'; preset: Preset; fpsCap: number; shadows: 0 | 1 | 2 | 3; textures: 0 | 1 | 2; effects: 0 | 1 | 2; particles: number;
  antialias: boolean; resScale: number; dynamicRes: boolean; postFx: boolean; reflections: boolean; charQuality: 0 | 1 | 2; envQuality: 0 | 1 | 2;
  animQuality: 0 | 1 | 2; physQuality: 0 | 1; lighting: 0 | 1 | 2; drawDist: number; objects: number; showFps: boolean;
  // gameplay
  aiLevel: number; gameSpeed: number; rounds: number; roundTime: number; judge: 'balanced' | 'aggressive' | 'defensive'; koRule: boolean; tutorial: boolean;
}

export const PRESETS: Record<Preset, Partial<Settings>> = {
  low: { shadows: 0, textures: 0, effects: 0, particles: 25, antialias: false, resScale: 0.6, charQuality: 0, envQuality: 0, animQuality: 0, physQuality: 0, lighting: 0, drawDist: 0.6, objects: 0.3, postFx: false, reflections: false, fpsCap: 30 },
  medium: { shadows: 1, textures: 1, effects: 1, particles: 50, antialias: false, resScale: 0.8, charQuality: 1, envQuality: 1, animQuality: 1, physQuality: 1, lighting: 1, drawDist: 0.8, objects: 0.6, postFx: false, reflections: false, fpsCap: 60 },
  high: { shadows: 2, textures: 2, effects: 2, particles: 80, antialias: true, resScale: 1, charQuality: 2, envQuality: 2, animQuality: 2, physQuality: 1, lighting: 2, drawDist: 1, objects: 0.85, postFx: true, reflections: true, fpsCap: 60 },
  ultra: { shadows: 3, textures: 2, effects: 2, particles: 100, antialias: true, resScale: 1.25, charQuality: 2, envQuality: 2, animQuality: 2, physQuality: 1, lighting: 2, drawDist: 1, objects: 1, postFx: true, reflections: true, fpsCap: 0 },
};

export const DEFAULTS: Settings = {
  stickSens: 1, stickDead: 0.12, btnSize: 1, btnOpacity: 0.75, btnSpacing: 1, vibration: true, layout: 'classic', leftHanded: false,
  vMaster: 0.8, vPunch: 0.9, vKick: 0.9, vBlock: 0.8, vSteps: 0.5, vHits: 0.9, vKo: 1, vWin: 0.9, vLose: 0.8, vCrowd: 0.6, vReferee: 0.7, vMusic: 0.45, vAmbient: 0.5,
  camDist: 1, camHeight: 1, camSens: 1, camShake: 1, cinematic: true, hitZoom: true, slowmo: true,
  mode: 'auto', preset: 'medium', fpsCap: 60, shadows: 1, textures: 1, effects: 1, particles: 50, antialias: false, resScale: 0.8, dynamicRes: true, postFx: false,
  reflections: false, charQuality: 1, envQuality: 1, animQuality: 1, physQuality: 1, lighting: 1, drawDist: 0.8, objects: 0.6, showFps: false,
  aiLevel: 3, gameSpeed: 1, rounds: 3, roundTime: 90, judge: 'balanced', koRule: true, tutorial: true,
};

type Listener = (s: Settings, changed: (keyof Settings)[]) => void;
const listeners = new Set<Listener>();
export let settings: Settings = { ...DEFAULTS, ...storage.get<Partial<Settings>>('settings', {}) };
export const firstRun = storage.get<boolean>('firstRunDone', false) === false;

export function onSettings(fn: Listener) { listeners.add(fn); return () => listeners.delete(fn); }
export function setSettings(p: Partial<Settings>) {
  const changed = (Object.keys(p) as (keyof Settings)[]).filter(k => settings[k] !== p[k]);
  if (!changed.length) return;
  settings = { ...settings, ...p };
  storage.set('settings', settings);
  listeners.forEach(l => l(settings, changed));
}
export function applyPreset(p: Preset) { setSettings({ preset: p, ...PRESETS[p] }); }
export function resetSettings() { settings = { ...DEFAULTS }; storage.set('settings', settings); listeners.forEach(l => l(settings, Object.keys(DEFAULTS) as (keyof Settings)[])); }

/** Picks a graphics preset from what the browser tells us about the device. */
export function detectPreset(): { preset: Preset; reason: string } {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const cores = nav.hardwareConcurrency || 4, mem = nav.deviceMemory || 4;
  const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || ('ontouchstart' in window && Math.min(screen.width, screen.height) < 800);
  let gpu = '';
  try {
    const c = document.createElement('canvas'); const gl = (c.getContext('webgl') || c.getContext('experimental-webgl')) as WebGLRenderingContext | null;
    const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
    if (gl && ext) gpu = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL));
    if (!gl) return { preset: 'low', reason: 'WebGL недоступен' };
  } catch { /* ignore */ }
  const weakGpu = /Mali-[GT]?[2-6]\d\d|Adreno \(TM\) [2-5]\d\d|Adreno 5|PowerVR|SwiftShader|llvmpipe|Intel.*(HD|UHD) Graphics [2-5]\d\d/i.test(gpu);
  const strongGpu = /RTX|GTX 1[06]|RX [5-7]\d\d\d|Apple M|Adreno \(TM\) 7|Adreno 7|Mali-G7|Mali-G9/i.test(gpu);
  let score = cores * 1 + mem * 1.5 + (mobile ? -3 : 3) + (weakGpu ? -4 : 0) + (strongGpu ? 5 : 0);
  if (mem <= 2) score -= 3;
  const preset: Preset = score < 6 ? 'low' : score < 11 ? 'medium' : score < 16 ? 'high' : 'ultra';
  return { preset: mobile && preset === 'ultra' ? 'high' : preset, reason: `${cores} ядер, ${mem} ГБ, ${mobile ? 'мобильное' : 'ПК'}${gpu ? ', ' + gpu : ''}` };
}
export function markFirstRunDone() { storage.set('firstRunDone', true); }
export const savingsActive = () => settings.mode === 'power';
