import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { settings, onSettings, firstRun, markFirstRunDone, detectPreset, applyPreset, setSettings, Settings } from '../settings/settings';
import { Fight, DT, Fighter, makeFighter } from '../combat/fight';
import { MOVES } from '../combat/moves';
import { LESSON_BY_ID, LessonRunner, nextLesson } from './lessons';
import { Brain } from '../ai/brain';
import { CameraRig } from '../camera/camera';
import { Effects } from '../effects/effects';
import { audio } from '../audio/audio';
import { Controls, Pad, vibrate } from '../controls/input';
import { buildFighter, disposeMaterials, Rig } from '../characters/builder';
import { makeFighter as mkFighter } from '../combat/fight';
import { Animator } from '../animation/animator';
import { Appearance, DEFAULT_APPEARANCE, Gait, SKINS } from '../characters/roster';
import { ARENA_BY_ID, ArenaInst, buildArena } from './arenas';
import { FightSetup, MODES, Mode, ModeResult, playerSide, restrictInit } from '../modes/modes';
import { applyResult, profile, saveProfile } from '../progression/progress';
import { UI } from '../ui/screens';
import { Hud } from '../ui/hud';
import { OnlineClient, INPUT_DELAY, MatchInfo, decodeInput, encodeInput } from '../multiplayer/client';
import { FighterInit, FightResult, InputFrame, SimEvent, Tactic, emptyInput } from './types';
import { storage } from '../storage/save';

type State = 'menu' | 'fight' | 'paused' | 'result' | 'replay' | 'wait';
const NUM = ['', 'один', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять', 'десять'];
const HEX = /^#[0-9a-fA-F]{6}$/;

/** Keeps only known, well-typed fields of an opponent's look received from the network. */
export function safeLook(o: unknown): Appearance {
  const out: Record<string, unknown> = { ...DEFAULT_APPEARANCE }, src = (o && typeof o === 'object' ? o : {}) as Record<string, unknown>;
  for (const k of Object.keys(DEFAULT_APPEARANCE)) {
    const def = (DEFAULT_APPEARANCE as unknown as Record<string, unknown>)[k], v = src[k];
    if (typeof def === 'string' && typeof v === 'string') { if (HEX.test(def) ? HEX.test(v) : /^[a-z]{2,12}$/.test(v)) out[k] = v; }
    else if (typeof def === 'number' && typeof v === 'number' && Number.isFinite(v)) out[k] = Math.max(0, Math.min(250, v));
    else if (typeof def === 'boolean' && typeof v === 'boolean') out[k] = v;
  }
  return out as unknown as Appearance;
}

export class Game {
  app: HTMLElement; canvas: HTMLCanvasElement; renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); rig!: CameraRig; fx!: Effects; controls!: Controls; ui!: UI; hud!: Hud;
  state: State = 'menu'; arena: ArenaInst | null = null; arenaId = ''; env: THREE.Texture | null = null;
  fight: Fight | null = null; setup: FightSetup | null = null; mode: Mode | null = null; brain: Brain | null = null; lastMR: ModeResult | null = null; lastRes: FightResult | null = null;
  rigs: (Rig | null)[] = [null, null, null]; anims: (Animator | null)[] = [null, null, null]; looks: (Appearance | null)[] = [null, null, null]; shows: Fighter[] = []; lessonRun: LessonRunner | null = null; refDummy: Fighter | null = null; refT = 0;
  you = 0; acc = 0; endT = 0; tPrev = 0; lastRender = 0; frame = 0; slowT = 0; slowScale = 1; tacticPauses = 2; showT = 0; dirtyScene = false; previewKey = '';
  rec: { a: InputFrame[]; b: InputFrame[]; dt: number[] } = { a: [], b: [], dt: [] }; replayFight: Fight | null = null; replayEnd = 0;
  // online
  online = new OnlineClient(); private localQ = new Map<number, InputFrame>(); private remoteQ = new Map<number, InputFrame>(); private onlineGo = false; private onlineEnd: { winner: number; method: string; reason: string } | null = null; stalled = 0;
  // perf
  private ft: number[] = []; private fps = 60; private minFps = 60; private dyn = 1; private lowT = 0; private highT = 0; private lastAdapt = 0; private perfAcc = 0; private stressT = 0; private stressLog: number[] = []; private fpsBox!: HTMLElement; private tmpV = new THREE.Vector3();
  private trailT = [0, 0]; private dustT = [0, 0]; private drag = { on: false, x: 0 };

  constructor() {
    this.app = document.getElementById('app')!;
    this.canvas = document.createElement('canvas'); this.canvas.id = 'gl'; this.app.prepend(this.canvas);
    let r: THREE.WebGLRenderer;
    try { r = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: settings.antialias, powerPreference: 'high-performance', alpha: false }); }
    catch { this.app.innerHTML = '<div style="padding:30px;font:18px sans-serif">WebGL недоступен в этом браузере/устройстве.</div>'; throw new Error('no webgl'); }
    this.renderer = r; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; r.outputColorSpace = THREE.SRGBColorSpace;
    if (firstRun) { const d = detectPreset(); applyPreset(d.preset); markFirstRunDone(); } // silent: no on-screen notice
    this.rig = new CameraRig(innerWidth / innerHeight); this.fx = new Effects(this.scene, this.rig.cam);
    const hudEl = document.getElementById('hud')!, fxEl = document.getElementById('fx')!, uiEl = document.getElementById('ui')!;
    this.controls = new Controls(this.app); this.hud = new Hud(hudEl, fxEl); this.fx.flash = (c, ms) => this.hud.flash(c, ms);
    this.fpsBox = document.createElement('div'); this.fpsBox.style.cssText = 'position:absolute;right:6px;bottom:4px;font:700 11px monospace;color:#7dffd0;z-index:60;pointer-events:none;text-shadow:0 1px 2px #000'; this.app.appendChild(this.fpsBox);
    this.ui = new UI(uiEl, this.hooks());
    this.hud.onPause = () => this.pause(); this.hud.onTactic = () => this.pause(true); this.controls.onPause = () => this.pause();
    this.applyRender(true); this.loadArena('club'); this.bind();
    onSettings((s, ch) => this.onSettings(s, ch));
    this.state = 'menu'; this.ui.menu(); this.audioSync();
    setTimeout(() => document.getElementById('boot')?.classList.add('off'), 350); setTimeout(() => document.getElementById('boot')?.remove(), 1000);
    requestAnimationFrame(t => { this.tPrev = t; this.loop(t); });
  }

  // ------------------------------------------------------------------ platform glue
  private bind() {
    const resize = () => { this.applyRender(); this.rig.resize(innerWidth / innerHeight); this.controls.layout(); };
    addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 200));
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.pauseBackground(); audio.music(false); } else this.audioSync(); });
    this.canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.ui.toast('Графический контекст потерян — восстанавливаю…'); });
    this.canvas.addEventListener('webglcontextrestored', () => { this.rebuildScene(); this.ui.toast('Графика восстановлена'); });
    let fs = false;
    this.app.addEventListener('pointerdown', async () => {
      audio.init(); if (fs) return; fs = true;
      try { if (!matchMedia('(display-mode: standalone)').matches && !document.fullscreenElement) await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' } as FullscreenOptions); await (screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.('landscape'); } catch { /* not supported / denied: fine */ }
    }, { once: false });
    // drag to rotate the showroom model
    this.app.addEventListener('pointerdown', e => { if (this.state === 'menu' && !(e.target as HTMLElement).closest('.btn,.card,.tab,input,select,.toggle,.pick,.scroll,.panel')) { this.drag = { on: true, x: e.clientX }; } });
    addEventListener('pointermove', e => { if (this.drag.on) { this.rig.showAng -= (e.clientX - this.drag.x) * 0.012; this.drag.x = e.clientX; } });
    addEventListener('pointerup', () => { this.drag.on = false; });
    import('@capacitor/app').then(({ App }) => { App.addListener('pause', () => this.pauseBackground()); App.addListener('resume', () => this.audioSync()); }).catch(() => { /* not running inside Capacitor */ });
    import('@capacitor/status-bar').then(({ StatusBar }) => { StatusBar.hide().catch(() => {}); }).catch(() => {});
  }
  private pauseBackground() { if (this.state === 'fight' && !this.setup?.online) this.pause(); storage.flushNow(); }
  private audioSync() { audio.applyVolumes(); audio.atmosphere(ARENA_BY_ID[this.arenaId]?.ambience ?? 'arena', ARENA_BY_ID[this.arenaId]?.crowdBase ?? 0.1); audio.music(settings.vMusic > 0 && !document.hidden, this.state === 'fight'); }
  private onSettings(s: Settings, ch: (keyof Settings)[]) {
    const has = (...k: (keyof Settings)[]) => k.some(x => ch.includes(x));
    if (has('resScale', 'shadows', 'fpsCap', 'postFx', 'reflections', 'drawDist', 'mode', 'preset')) this.applyRender();
    if (has('btnSize', 'btnOpacity', 'btnSpacing', 'layout', 'leftHanded')) this.controls.layout();
    if (ch.some(k => String(k).startsWith('v'))) { audio.applyVolumes(); audio.music(settings.vMusic > 0, this.state === 'fight'); }
    if (has('lighting', 'envQuality', 'objects', 'textures', 'charQuality', 'reflections', 'shadows')) { if (this.state === 'fight' || this.state === 'paused') this.dirtyScene = true; else this.rebuildScene(); }
    this.fpsBox.style.display = s.showFps ? 'block' : 'none';
  }
  applyRender(init = false) {
    const r = this.renderer, w = innerWidth, h = innerHeight;
    r.setPixelRatio(Math.min(devicePixelRatio || 1, 2) * settings.resScale * this.dyn); r.setSize(w, h, false);
    r.shadowMap.enabled = settings.shadows > 0; r.shadowMap.type = settings.shadows >= 2 ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap; r.shadowMap.needsUpdate = true;
    this.rig.cam.far = 40 + 60 * settings.drawDist; this.rig.cam.updateProjectionMatrix();
    this.canvas.style.filter = settings.postFx ? 'contrast(1.07) saturate(1.12)' : 'none';
    this.setEnv(settings.reflections);
    this.fpsBox.style.display = settings.showFps ? 'block' : 'none'; void init;
  }
  private setEnv(on: boolean) {
    if (on && !this.env) { const pm = new THREE.PMREMGenerator(this.renderer); this.env = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); }
    this.scene.environment = on ? this.env : null; this.scene.environmentIntensity = 0.45;
    if (!on && this.env) { this.env.dispose(); this.env = null; }
  }
  rebuildScene() {
    const id = this.arenaId; this.arenaId = ''; this.loadArena(id || 'club'); this.dirtyScene = false; disposeMaterials();
    for (let i = 0; i < 2; i++) if (this.looks[i]) this.loadFighter(i, this.looks[i]!, this.anims[i]?.gait ?? { bounce: 1, sway: 0.7, stride: 1, victory: 'arms' });
  }

  // ------------------------------------------------------------------ scene
  loadArena(id: string) {
    if (id === this.arenaId && this.arena) return;
    if (this.arena) { this.scene.remove(this.arena.group); this.arena.dispose(); }
    const spec = ARENA_BY_ID[id] ?? ARENA_BY_ID.club; this.arena = buildArena(spec); this.arenaId = spec.id; this.scene.add(this.arena.group);
    this.scene.background = new THREE.Color(spec.bg); this.scene.fog = new THREE.FogExp2(spec.bg, spec.fog);
    audio.atmosphere(spec.ambience, spec.crowdBase); this.fx.clear();
  }
  loadFighter(slot: number, look: Appearance, gait: Gait) {
    const old = this.rigs[slot]; if (old) { this.scene.remove(old.root); old.dispose(); }
    const rig = buildFighter(look, settings.charQuality as 0 | 1 | 2); this.scene.add(rig.root); this.rigs[slot] = rig; this.looks[slot] = look; this.anims[slot] = new Animator(rig, gait);
  }
  clearFighters() { for (let i = 0; i < 3; i++) { const r = this.rigs[i]; if (r) { this.scene.remove(r.root); r.dispose(); } this.rigs[i] = null; this.anims[i] = null; this.looks[i] = null; } }
  preview(look: Appearance | null, gait?: Gait, stance: 1 | -1 = 1) {
    if (this.state !== 'menu') return;
    if (!look) { this.clearFighters(); return; }
    const key = JSON.stringify(look) + stance + (gait?.victory ?? ''); if (key === this.previewKey && this.rigs[0]) return; this.previewKey = key;
    this.loadFighter(0, look, gait ?? { bounce: 1, sway: 0.7, stride: 1, victory: 'arms' });
    if (this.rigs[1]) { this.scene.remove(this.rigs[1]!.root); this.rigs[1]!.dispose(); this.rigs[1] = null; this.anims[1] = null; }
    const f = makeFighter(0, { name: 'show', stats: { power: 5, speed: 5, defense: 5, stamina: 5, accuracy: 5 }, height: look.height, stance }); f.x = 0; f.z = 0; this.shows = [f];
    this.loadArenaShowroom();
  }
  private loadArenaShowroom() { if (this.arenaId !== 'club' && this.arenaId !== 'gym') this.loadArena('club'); }

  // ------------------------------------------------------------------ referee
  private loadReferee(on: boolean) {
    const old = this.rigs[2]; if (old) { this.scene.remove(old.root); old.dispose(); this.rigs[2] = null; this.anims[2] = null; }
    if (!on) { this.refDummy = null; return; }
    const look: Appearance = { ...DEFAULT_APPEARANCE, skin: SKINS[1], hair: 'short', hairColor: '#2a2a2a', gloves: SKINS[1], shorts: '#111114', shoes: '#111114', shin: false, headgear: false, chest: false, mouthguard: false, accessory: 'none', height: 178, build: 'athletic', muscle: 0.4 };
    const rig = buildFighter(look, settings.charQuality as 0 | 1 | 2, { shirt: '#f4f4f6', pants: '#14141a', tie: true }); this.scene.add(rig.root); this.rigs[2] = rig;
    this.anims[2] = new Animator(rig, { bounce: 0.4, sway: 0.4, stride: 1, victory: 'arms' }); this.refDummy = mkFighter(0, { name: 'ref', stats: { power: 5, speed: 5, defense: 5, stamina: 5, accuracy: 5 }, height: 178 });
  }
  private updateReferee(f: Fight, dt: number) {
    const r = this.rigs[2], a = this.anims[2], d = this.refDummy; if (!r || !a || !d) return;
    const mx = (f.f[0].x + f.f[1].x) / 2, mz = (f.f[0].z + f.f[1].z) / 2, ang = this.rig.ang; this.refT += dt;
    const tx = mx - Math.cos(ang) * 1.9, tz = mz - Math.sin(ang) * 1.9; d.x += (tx - d.x) * (1 - Math.exp(-3 * dt)); d.z += (tz - d.z) * (1 - Math.exp(-3 * dt));
    const dx = mx - d.x, dz = mz - d.z, L = Math.max(1e-3, Math.hypot(dx, dz)); d.fx = dx / L; d.fz = dz / L; d.state = 'idle'; d.stance = 1;
    a.update(d, dt);
    const counting = f.f[0].state === 'down' || f.f[1].state === 'down';
    if (counting) { r.j.uaR.rotation.set(-1.5 + Math.sin(this.refT * 9) * 0.55, 0, -0.45); r.j.faR.rotation.set(-0.5, 0, 0); r.j.uaL.rotation.set(-0.7, 0, 0.3); }
  }

  // ------------------------------------------------------------------ fights
  startFight(setup: FightSetup) {
    this.ui.clear(); this.setup = setup; this.state = 'fight'; this.endT = 0; this.slowT = 0; this.tacticPauses = 2; this.rec = { a: [], b: [], dt: [] }; this.you = setup.online ? (this.online.match?.you ?? 0) : 0;
    this.loadArena(setup.arena);
    let p0: FighterInit = setup.p0, p1: FighterInit = setup.p1;
    if (setup.restrict) p0 = restrictInit(p0, setup.restrict);
    const seed = setup.online ? this.online.match!.seed : (Math.random() * 2 ** 31) >>> 0;
    const rules = { ...setup.rules }; if (!setup.online && rules.introTime === undefined) rules.introTime = settings.cinematic ? 6.5 : 2.4;
    this.fight = new Fight(p0, p1, rules, seed); this.replayInit = { p0, p1, rules, seed };
    this.loadFighter(0, setup.look0, setup.gait0); this.loadFighter(1, setup.look1, setup.gait1);
    this.brain = setup.ai && !setup.local2p && !setup.online && !setup.dummy ? new Brain(setup.ai.profile, setup.ai.level, seed ^ 0x5bd1) : null;
    this.controls.setLocal2p(!!setup.local2p); this.controls.clearLatches(); this.controls.showTouch(this.controls.isTouchDevice());
    this.hud.show(this.fight, this.you, !setup.online && !setup.rules.practice, [p0.name, p1.name]);
    this.lessonRun = null; this.loadReferee(!setup.rules.practice && !setup.dummy);
    if (setup.lesson && LESSON_BY_ID[setup.lesson]) {
      const lr = new LessonRunner(LESSON_BY_ID[setup.lesson]); this.lessonRun = lr;
      lr.onDone = () => { if (!profile.lessonsDone.includes(lr.lesson.id)) { profile.lessonsDone.push(lr.lesson.id); saveProfile(); } this.hud.pop('УРОК ПРОЙДЕН', 'good'); audio.win(); };
      this.hud.onLesson = a => this.lessonAction(a);
    }
    this.rig.introDur = rules.introTime ?? 2.4; this.rig.setMode('intro'); this.acc = 0;
    if (!setup.lesson) this.hud.banner(setup.title, '', 2200);
    if ((rules.introTime ?? 0) > 4 && !setup.online) {
      const info = (i: FighterInit) => `${Math.round(i.height)} см${i.weight ? ' · ' + Math.round(i.weight) + ' кг' : ''}`;
      setTimeout(() => this.state === 'fight' && this.hud.intro({ name: p0.name, info: info(p0) }, { name: p1.name, info: info(p1) }, 5200), 700);
      audio.say(`Леди и джентльмены! Бой по правилам кикбоксинга. В синем углу — ${p0.name}. В красном углу — ${p1.name}.`);
    }
    if (setup.sub) setTimeout(() => this.hud.pop(setup.sub!), 400);
    audio.init(); audio.music(settings.vMusic > 0, true); audio.cheer(0.4);
    if (settings.tutorial && profile.stats.fights === 0 && !setup.online) { const tips = ['Стик + РУКА / НОГА = направленные удары', 'БЛОК удерживайте, стик вниз — низкий блок', 'УКЛОН в момент удара — идеальное уклонение']; tips.forEach((t, i) => setTimeout(() => this.state === 'fight' && this.hud.pop(t, 'blue'), 3800 + i * 2600)); }
    if (setup.online) { this.state = 'wait'; this.onlineGo = false; this.localQ.clear(); this.remoteQ.clear(); this.onlineEnd = null; for (let i = 0; i < INPUT_DELAY; i++) { this.localQ.set(i, emptyInput()); this.remoteQ.set(i, emptyInput()); } this.online.ready(); this.ui.toast('Ожидание соперника…'); }
  }
  private replayInit: { p0: FighterInit; p1: FighterInit; rules: FightSetup['rules']; seed: number } | null = null;

  private toInput(p: Pad, id: number): InputFrame {
    return { fwd: p.x * (id === 0 ? 1 : -1), side: p.y, strike: p.strike, block: p.block, blockLow: p.blockLow, dodge: p.dodge, clinch: p.clinch, dash: p.dash, stance: p.stance };
  }
  private quant(i: InputFrame): InputFrame { const e = encodeInput(i); return decodeInput(e.m, e.x, e.y); }

  pause(tactic = false) {
    if (this.state !== 'fight') return;
    if (this.setup?.online) { this.ui.pause(false); this.state = 'paused'; return; }
    if (tactic) { if (this.tacticPauses <= 0) { this.ui.toast('Тактические паузы закончились'); return; } this.tacticPauses--; }
    this.state = 'paused'; this.controls.showTouch(false); this.ui.pause(tactic || !this.setup?.rules.practice);
  }
  resume() { if (this.state !== 'paused') return; this.ui.clear(); this.state = this.setup?.online && !this.onlineGo ? 'wait' : 'fight'; this.controls.showTouch(this.controls.isTouchDevice()); this.controls.clearLatches(); if (this.state === 'fight' && this.setup?.online) this.state = 'fight'; }
  quitFight() {
    if (!this.fight) return this.toMenu();
    if (this.setup?.online) { this.online.close(); this.toMenu(); return; }
    this.ui.clear(); this.state = 'fight'; this.fight.quit(0); this.finishFight();
  }
  toMenu() {
    this.ui.clear(); this.hud.hide(); this.controls.showTouch(false); this.fight = null; this.replayFight = null; this.brain = null; this.fx.clear(); this.state = 'menu'; this.previewKey = '';
    this.clearFighters(); this.loadArena(this.dirtyScene ? this.arenaId : 'club'); if (this.dirtyScene) this.rebuildScene(); this.rig.setMode('showroom'); audio.music(settings.vMusic > 0, false); this.ui.menu();
  }

  private finishFight() {
    const f = this.fight!, res = f.result!, setup = this.setup!;
    if (setup.lesson) { this.toMenu(); this.ui.openTraining(); return; }
    this.state = 'result'; this.lastRes = res; this.controls.showTouch(false); this.hud.hide(); this.rig.setMode('fight');
    let mr: ModeResult;
    if (setup.online) {
      const r = this.onlineEnd; const final: FightResult = { ...res, winner: r ? r.winner : res.winner, method: (r?.method as FightResult['method']) ?? res.method };
      const rw = applyResult(final, setup.p1.name === profile.name ? setup.p0.name : (this.you === 0 ? setup.p1.name : setup.p0.name), 'Онлайн', 1);
      mr = { lines: [r?.reason === 'disconnect' ? 'Соперник отключился' : r?.reason === 'timeout' ? 'Соперник не отвечал' : 'Результат подтверждён сервером'], rewards: rw, end: true, won: final.winner === this.you };
      this.lastRes = final; this.ui.result(setup, final, mr, true); audio.music(false); this.online.close(); this.lastMR = mr; return;
    }
    mr = this.mode ? this.mode.after(res) : { lines: [], rewards: null, end: true, won: res.winner === 0 };
    this.lastMR = mr; audio.music(false); res.winner === 0 ? audio.win() : audio.lose(); this.ui.result(setup, res, mr);
  }

  // ------------------------------------------------------------------ replay (deterministic re-simulation of the last seconds)
  replay() {
    if (!this.replayInit || !this.rec.a.length) return;
    const ri = this.replayInit; const f = new Fight(ri.p0, ri.p1, ri.rules, ri.seed); const total = this.rec.a.length, from = Math.max(0, total - 60 * 7);
    for (let i = 0; i < from; i++) f.step(this.rec.a[i], this.rec.b[i], this.rec.dt[i]);
    this.replayFight = f; this.replayEnd = total; this.state = 'replay'; this.ui.clear(); this.fx.clear(); this.rig.setMode('replay'); this.hud.show(f, 0, false, [ri.p0.name, ri.p1.name]); this.hud.banner('ПОВТОР', '', 1200); this.endT = 0; this.acc = 0;
  }
  private endReplay() { this.replayFight = null; this.hud.hide(); this.rig.setMode('fight'); this.state = 'result'; if (this.setup && this.lastRes && this.lastMR) this.ui.result(this.setup, this.lastRes, this.lastMR, !!this.setup.online); }

  // ------------------------------------------------------------------ events
  private onEvent(ev: SimEvent, f: Fight) {
    this.lessonRun?.onEvent(ev, f, this.you);
    const mine = ev.who === this.you || ev.target === this.you, n = (ev.power ?? 0);
    switch (ev.type) {
      case 'comboStale': if (ev.who === this.you) this.hud.pop('КОМБО УСТАРЕЛО — МЕНЯЙТЕ СЕРИИ', 'blue'); break;
      case 'swing': audio.swing(MOVES[ev.moveId!]?.type === 'kick'); break;
      case 'hit': {
        const kick = MOVES[ev.moveId ?? '']?.type === 'kick', heavy = n > 0.1;
        if (ev.part === 'head') this.fx.headHit(ev.x, ev.y, ev.z); else if (ev.part === 'body') this.fx.bodyHit(ev.x, ev.y, ev.z); else this.fx.hitFlash(ev.x, ev.y, ev.z);
        if (heavy) this.fx.heavyHit(ev.x, ev.y, ev.z);
        audio.hit(kick, n, ev.part ?? 'body'); this.rig.impact(Math.min(1, n * 2.2)); if (ev.target === this.you) vibrate(heavy ? 60 : 25);
        if (ev.who === this.you) this.hud.hitDot(ev.part ?? 'body');
        if (ev.text === 'counter') this.hud.pop('КОНТРУДАР!', 'crit'); else if (ev.text === 'punish') this.hud.pop('НАКАЗАНИЕ', 'good'); else if (ev.text === 'crit') this.hud.pop('КРИТ!', 'crit');
        break;
      }
      case 'crit': this.fx.critical(ev.x, ev.y, ev.z); break;
      case 'counter': this.fx.counterFx(ev.x, ev.y, ev.z); break;
      case 'block': this.fx.blockFx(ev.x, ev.y, ev.z); audio.block(false); break;
      case 'perfectBlock': this.fx.blockFx(ev.x, ev.y, ev.z); this.fx.ring(ev.x, ev.y, ev.z, '#ffffff', 1.4, 0.3); audio.block(true); if (mine) { this.hud.pop('ИДЕАЛЬНЫЙ БЛОК', 'blue'); this.slow(0.3, 0.45); } break;
      case 'guardBreak': if (mine) this.hud.pop('ГАРД ПРОБИТ', 'crit'); break;
      case 'dodge': audio.step(); break;
      case 'perfectDodge': this.fx.perfectDodgeFx(f.f[ev.who].x, f.f[ev.who].z); if (mine) { this.hud.pop('ИДЕАЛЬНОЕ УКЛОНЕНИЕ', 'good'); this.slow(0.3, 0.45); } break;
      case 'knockdown': this.fx.landing(ev.x, ev.z); audio.knockdown(); this.rig.impact(0.5); this.hud.banner('НОКДАУН', 'ko', 1400); this.slow(0.7, 0.35); break;
      case 'count': if (ev.n! <= 10) { this.hud.count(ev.n!); audio.say(NUM[ev.n!]); } break;
      case 'getup': audio.uiClick(); break;
      case 'ko': {
        const loser = f.f[ev.who]; this.fx.koFlash(loser.x, 1.1, loser.z); audio.ko(); this.rig.impact(1); this.hud.banner(ev.text === 'KO' ? 'НОКАУТ!' : 'ТКО!', 'ko', 2400); this.slow(1.4, 0.25); this.endT = 0; break;
      }
      case 'bell':
        if (ev.text === 'start') { audio.bell(1); this.hud.banner(`РАУНД ${ev.n}`, '', 1100); setTimeout(() => this.state === 'fight' && this.hud.banner('БОЙ!', 'win', 900), 900); audio.say(`Раунд ${ev.n}`); this.rig.setMode('fight'); if (ev.n! > 1 && this.brain) this.brain.onRound(f.f[1], f.f[0]); }
        else { audio.bell(3); this.hud.banner('КОНЕЦ РАУНДА', '', 1500); }
        break;
      case 'fightEnd': this.hud.banner(ev.text === 'DRAW' ? 'НИЧЬЯ' : 'ГОНГ!', 'win', 1600); audio.bell(3); break;
      case 'combo': this.hud.pop(`КОМБО: ${ev.text}`, 'good'); audio.cheer(0.15); break;
      case 'comboRating': if (ev.who === this.you) this.hud.pop(`Оценка ${ev.text}`, ev.text === 'S' ? 'crit' : ''); break;
      case 'feint': if (mine) this.hud.pop('ФИНТ', 'blue'); break;
      case 'clinch': audio.step(); this.fx.dust(f.f[ev.who].x, f.f[ev.who].z, 5); break;
      case 'dash': this.fx.dust(f.f[ev.who].x, f.f[ev.who].z, 5); audio.step(); break;
      case 'step': if (ev.who === this.you || this.setup?.local2p) audio.step(); break;
      default: break;
    }
  }
  private slow(sec: number, scale: number) { if (!settings.slowmo || !settings.cinematic || this.setup?.online) return; this.slowT = Math.max(this.slowT, sec); this.slowScale = scale; }

  // ------------------------------------------------------------------ main loop
  private loop = (t: number) => {
    requestAnimationFrame(this.loop);
    const cap = settings.fpsCap; if (cap && t - this.lastRender < 1000 / cap - 1.5) return;
    const real = Math.min(0.1, (t - this.tPrev) / 1000); this.tPrev = t; this.lastRender = t; this.frame++;
    this.perf(real);
    const dt = this.state === 'paused' ? 0 : real;
    if (this.state === 'fight' || this.state === 'wait') this.fightFrame(dt);
    else if (this.state === 'replay') this.replayFrame(dt);
    else if (this.state === 'menu') this.menuFrame(dt);
    else if (this.state === 'result' && this.fight) { this.acc += dt; let k = 0; while (this.acc >= DT && k++ < 4) { this.acc -= DT; this.fight.step(emptyInput(), emptyInput()); } this.animate(this.fight, dt, false); this.rig.update(dt, this.fight.f[0], this.fight.f[1], this.fight.f[this.fight.result && this.fight.result.winner >= 0 ? this.fight.result.winner : 0]); }
    this.fx.update(dt); audio.tick(dt); this.arena?.update(dt, this.fight ? Math.min(1, (this.fight.f[0].comboCount + this.fight.f[1].comboCount) / 6) : 0.2);
    if (this.stressT > 0) this.stressFrame(real);
    this.renderer.render(this.scene, this.rig.cam);
  };

  private fightFrame(real: number) {
    const f = this.fight!; if (!f) return;
    let scale = settings.gameSpeed; if (this.lessonRun?.demoing) scale *= 0.6;
    if (this.slowT > 0) { this.slowT -= real; scale *= this.slowScale; }
    if (this.setup?.online) {
      if (this.onlineGo) this.onlineSteps(real); else this.rig.update(real, f.f[0], f.f[1]);
    } else {
      this.acc += real * scale; const half = settings.physQuality === 0 && this.fps < 42, sdt = half ? 2 * DT : DT; let n = 0;
      while (this.acc >= sdt && n++ < 6) { this.acc -= sdt; this.simTick(f, sdt); }
      if (n >= 6) this.acc = 0;
    }
    this.animate(f, real, false); this.updateReferee(f, real);
    const focus = f.phase === 'over' && f.result && f.result.winner >= 0 && settings.cinematic && (f.result.method === 'KO' || f.result.method === 'TKO') ? f.f[1 - f.result.winner] : undefined;
    if (focus && this.rig.mode !== 'replay') this.rig.setMode('replay'); else if (!focus && f.phase === 'round' && this.rig.mode === 'intro' && !settings.cinematic) this.rig.setMode('fight');
    this.rig.update(real, f.f[0], f.f[1], focus);
    this.hud.update(f); if (this.lessonRun && f.tick % 6 === 0) this.hud.lesson(this.lessonRun.view(), f.dist());
    if (f.phase === 'over') { this.endT += real; if (this.endT > (f.result && (f.result.method === 'KO' || f.result.method === 'TKO') ? 4.6 : 3.2) && !(this.setup?.online && !this.onlineEnd && this.endT < 8)) this.finishFight(); }
  }
  private lessonAction(a: 'demo' | 'next' | 'exit') {
    if (!this.lessonRun || !this.fight) return;
    if (a === 'demo') this.lessonRun.startDemo(this.fight);
    else if (a === 'next') { const n = nextLesson(this.lessonRun.lesson.id); if (n) { this.mode = MODES.training(n.id); this.startFight(this.mode.first()); } else this.quitFight(); }
    else this.quitFight();
  }

  private simTick(f: Fight, dt: number) {
    const s = this.setup!; const p0 = this.controls.poll(0, dt); const i0 = this.toInput(p0, 0);
    let i1: InputFrame;
    if (s.local2p) i1 = this.toInput(this.controls.poll(1, dt), 1);
    else if (this.lessonRun) i1 = this.lessonRun.trainerInput(f, dt);
    else if (this.brain) i1 = this.brain.think(f.f[1], f.f[0], f, dt);
    else i1 = emptyInput();
    if (this.rec.a.length < 60 * 60 * 12) { this.rec.a.push(i0); this.rec.b.push(i1); this.rec.dt.push(dt); }
    f.step(i0, i1, dt); for (const ev of f.events) this.onEvent(ev, f);
    if (this.controls.consumePause()) this.pause();
  }

  private onlineSteps(real: number) {
    const f = this.fight!; this.acc += real; let n = 0;
    while (this.acc >= DT && n++ < 4) {
      const k = f.tick, l = this.localQ.get(k), r = this.remoteQ.get(k);
      if (!l || !r) { this.stalled += real; if (this.stalled > 0.8) this.hud.pop('Ожидание соперника…', 'blue'); this.acc = Math.min(this.acc, DT * 2); break; }
      this.stalled = 0; this.acc -= DT; this.localQ.delete(k); this.remoteQ.delete(k);
      f.step(this.you === 0 ? l : r, this.you === 0 ? r : l, DT); for (const ev of f.events) this.onEvent(ev, f);
      const inp = this.quant(this.toInput(this.controls.poll(0, DT), this.you)); this.online.sendInput(k + INPUT_DELAY, inp); this.localQ.set(k + INPUT_DELAY, inp);
      if (f.tick % 60 === 0) this.online.sendHash(f.tick, f.hash());
      if (this.controls.consumePause()) this.pause();
    }
  }

  private replayFrame(real: number) {
    const f = this.replayFight!; this.acc += real * 0.55; let n = 0;
    while (this.acc >= DT && n++ < 4) { this.acc -= DT; if (f.tick < this.replayEnd) { f.step(this.rec.a[f.tick], this.rec.b[f.tick], this.rec.dt[f.tick]); for (const ev of f.events) this.onEvent(ev, f); } else this.endT += DT; }
    this.animate(f, real, false); const loser = f.result && f.result.winner >= 0 ? f.f[1 - f.result.winner] : undefined;
    this.rig.update(real, f.f[0], f.f[1], loser); this.hud.update(f);
    if (this.endT > 2.2 || this.controls.consumePause()) this.endReplay();
  }

  private menuFrame(dt: number) {
    this.showT += dt; const f = this.shows[0], a = this.anims[0]; if (f && a) { f.state = this.showT % 9 > 6.5 ? 'win' : 'idle'; if (f.state === 'win' && this.showT % 9 < 6.5 + dt) f.t = 0; f.t += dt; f.stam = f.maxStam; a.update(f, dt); }
    this.rig.setMode('showroom'); const r = this.rigs[0]; this.rig.update(dt, { x: 0, z: 0 }, { x: 1, z: 0 }, { x: r ? r.root.position.x : 0, z: 0 });
    if (!this.drag.on) this.rig.showAng += dt * 0.12;
  }

  private animate(f: Fight, dt: number, still: boolean) {
    if (this.settings_anim(dt)) return;
    for (let i = 0; i < 2; i++) {
      const a = this.anims[i], fi = f.f[i]; if (!a) continue; a.update(fi, still ? 0 : dt);
      // trails and dust
      const rig = this.rigs[i]!, m = fi.move;
      if (fi.state === 'attack' && m && fi.t > fi.wu * 0.7 && fi.t < fi.wu + fi.ac + 0.06) {
        const lead = fi.stance === 1, hand = ['cross', 'rHook', 'rUpper', 'counter'].includes(m.id) ? (lead ? 'gloveR' : 'gloveL') : (lead ? 'gloveL' : 'gloveR');
        const rear = lead ? 'footR' : 'footL', front = lead ? 'footL' : 'footR', limb = m.type === 'punch' ? hand : ['frontKick', 'sideKick', 'midKickLead', 'lowKickLead'].includes(m.id) ? front : rear;
        (rig.tips as unknown as Record<string, THREE.Object3D>)[limb].getWorldPosition(this.tmpV); m.type === 'punch' ? this.fx.handTrail(this.tmpV.x, this.tmpV.y, this.tmpV.z) : this.fx.footTrail(this.tmpV.x, this.tmpV.y, this.tmpV.z);
      }
      if ((fi.state === 'dash' || fi.state === 'dodge') && (this.dustT[i] -= dt) < 0) { this.dustT[i] = 0.06; this.fx.speedTrail(fi.x, 1.1, fi.z); this.fx.dust(fi.x, fi.z, 1); }
    }
  }
  private settings_anim(dt: number): boolean { return settings.animQuality === 0 && (this.frame & 1) === 1 && dt < 0.03; } // low quality: skeletons update every 2nd frame

  // ------------------------------------------------------------------ performance monitor, dynamic resolution, stress test
  private perf(real: number) {
    this.ft.push(real); if (this.ft.length > 120) this.ft.shift(); this.perfAcc += real;
    if (this.perfAcc < 1) return; this.perfAcc = 0;
    const sum = this.ft.reduce((a, b) => a + b, 0) / this.ft.length; this.fps = Math.round(1 / Math.max(sum, 1e-3)); const worst = Math.max(...this.ft); this.minFps = Math.round(1 / Math.max(worst, 1e-3));
    if (settings.showFps) this.fpsBox.textContent = `${this.fps} FPS · ${(sum * 1000).toFixed(1)} мс · x${(settings.resScale * this.dyn).toFixed(2)}`;
    if (this.state !== 'fight' && this.state !== 'menu') return;
    const target = settings.fpsCap || 60;
    if (settings.dynamicRes && this.fps < target * 0.8) { this.lowT++; this.highT = 0; } else if (this.fps >= target * 0.97) { this.highT++; this.lowT = 0; } else { this.lowT = 0; this.highT = 0; }
    if (this.lowT >= 3 && performance.now() - this.lastAdapt > 4000) { this.lowT = 0; this.lastAdapt = performance.now(); if (this.dyn > 0.65) { this.dyn = Math.max(0.65, this.dyn - 0.05); this.applyRender(); } else if (settings.mode === 'auto') this.autoDowngrade(); }
    if (this.highT >= 8 && this.dyn < 1 && performance.now() - this.lastAdapt > 4000) { this.highT = 0; this.lastAdapt = performance.now(); this.dyn = Math.min(1, this.dyn + 0.05); this.applyRender(); }
  }
  /** Silent: no on-screen message. Heavy changes (shadows) only between fights so nothing visibly "pops" mid-fight. */
  private autoDowngrade() {
    if (settings.particles > 20) setSettings({ particles: settings.particles - 10 });
    else if (this.state !== 'fight') { if (settings.shadows > 0) setSettings({ shadows: (settings.shadows - 1) as Settings['shadows'] }); else if (settings.effects > 0) setSettings({ effects: (settings.effects - 1) as Settings['effects'] }); }
  }
  perfStats() {
    const i = this.renderer.info, mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
    return { fps: this.fps, min: this.minFps, ms: Math.round((1000 / Math.max(1, this.fps)) * 10) / 10, calls: i.render.calls, tris: i.render.triangles, mem: mem ? Math.round(mem.usedJSHeapSize / 1048576) + ' МБ' : 'н/д', res: `${this.renderer.domElement.width}×${this.renderer.domElement.height}`, preset: settings.preset };
  }
  stress() {
    if (this.state !== 'menu') return; this.ui.clear(); this.stressT = 10; this.stressLog = []; this.loadArena('champ'); this.preview(DEFAULT_APPEARANCE); this.loadFighter(1, { ...DEFAULT_APPEARANCE, gloves: '#d62828' }, { bounce: 1, sway: 0.7, stride: 1, victory: 'arms' });
    this.ui.toast('Стресс-тест 10 секунд…');
  }
  private stressFrame(real: number) {
    this.stressT -= real; this.stressLog.push(1 / Math.max(real, 1e-3));
    for (let i = 0; i < 3; i++) this.fx.burst((Math.random() - 0.5) * 4, 1 + Math.random(), (Math.random() - 0.5) * 2, 20, 4, '#ffd23f', 0.15, 0.5);
    if (this.rigs[1]) this.rigs[1]!.root.position.x = 1.2;
    this.rig.showAng += real * 0.8;
    if (this.stressT <= 0) {
      const l = this.stressLog.slice(10), avg = Math.round(l.reduce((a, b) => a + b, 0) / Math.max(1, l.length)), min = Math.round(Math.min(...l)); this.stressT = 0;
      this.toMenu(); const rec = avg >= 55 ? 'Можно поднять качество' : avg >= 35 ? 'Текущие настройки подходят' : 'Лучше снизить пресет';
      setTimeout(() => this.ui.toast(`Стресс-тест: ${avg} FPS средний, ${min} мин. ${rec}`), 400);
    }
  }

  // ------------------------------------------------------------------ online
  private hooks() {
    return {
      play: (m: Mode) => { this.mode = m; this.startFight(m.first()); },
      next: (s: FightSetup) => this.startFight(s),
      preview: (l: Appearance | null, g?: Gait, st?: 1 | -1) => this.preview(l, g, st ?? 1),
      resume: () => this.resume(), quit: () => this.quitFight(), menu: () => this.toMenu(),
      setTactic: (t: Tactic) => this.fight?.setTactic(0, t), replay: () => this.replay(), rematch: () => { if (this.mode) this.startFight(this.mode.first()); },
      editControls: (on: boolean) => { this.controls.edit(on); this.controls.showTouch(on); }, saveControls: () => this.controls.saveCustom(), resetControls: () => this.controls.resetLayout(), resizeSel: (d: number) => this.controls.resizeSel(d),
      onlineConnect: (url: string, name: string) => this.onlineConnect(url, name), onlineFind: () => this.onlineFind(), onlineCancel: () => { this.online.cancel(); this.online.close(); },
      perfStats: () => this.perfStats(), stress: () => this.stress(), isTouch: () => this.controls.isTouchDevice(),
    };
  }
  private async onlineConnect(url: string, name: string) {
    this.online.onStatus = s => this.ui.setOnlineStatus(s);
    this.online.onMatch = m => this.onlineMatch(m);
    this.online.onStart = () => { this.onlineGo = true; this.state = 'fight'; this.ui.clear(); };
    this.online.onInput = (f, i) => this.remoteQ.set(f, i);
    this.online.onEnd = r => { this.onlineEnd = r; if (this.state !== 'fight' && this.state !== 'wait' && this.state !== 'paused') return; if (this.fight && this.fight.phase !== 'over') { this.fight.quit(r.winner === this.you ? 1 - this.you : this.you); } if (this.state !== 'fight') { this.state = 'fight'; this.ui.clear(); } this.endT = 99; };
    this.online.onLeft = () => this.ui.toast('Соперник отключился');
    await this.online.connect(url, name);
  }
  private onlineFind() { this.online.queue(playerSide().init, profile.look, 'club'); }
  private onlineMatch(m: MatchInfo) {
    const you = m.you, opp = 1 - you, looks = (m.looks ?? []) as unknown[];
    const ml = you === 0 ? profile.look : safeLook(looks[0]), ol = safeLook(looks[opp]);
    const s: FightSetup = { modeId: 'online', title: `Онлайн: ${m.names[0]} vs ${m.names[1]}`, p0: m.p[0], p1: m.p[1], look0: you === 0 ? ml : ol, look1: you === 1 ? profile.look : ol, gait0: { bounce: 1, sway: 0.7, stride: 1, victory: 'arms' }, gait1: { bounce: 1, sway: 0.7, stride: 1, victory: 'arms' }, id0: 'net', id1: 'net', rules: m.rules, arena: m.arena, ai: null, online: true, bonus: 1 };
    this.mode = null; this.startFight(s);
  }
}
