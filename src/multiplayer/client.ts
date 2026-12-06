import type { FighterInit, InputFrame, Rules } from '../game/types';
import { emptyInput } from '../game/types';
import { STRIKE_LIST } from '../combat/actions';

export const INPUT_DELAY = 4; // ticks of input delay for lockstep
export interface MatchInfo { room: string; seed: number; you: 0 | 1; p: [FighterInit, FighterInit]; rules: Rules; arena: string; names: [string, string]; looks?: [unknown, unknown] }
export type Msg = { t: string; [k: string]: unknown };

const BITS: (keyof InputFrame)[] = ['block', 'blockLow', 'dodge', 'clinch', 'dash', 'stance'];
/** Quantised wire format. Both clients and the server decode the same numbers, so the simulation stays identical. */
export function encodeInput(i: InputFrame): { m: number; x: number; y: number; s: number } {
  let m = 0; BITS.forEach((k, n) => { if (i[k]) m |= 1 << n; });
  return { m, x: Math.round(i.fwd * 20), y: Math.round(i.side * 20), s: Math.max(0, STRIKE_LIST.indexOf(i.strike)) };
}
export function decodeInput(m: number, x: number, y: number, s = 0): InputFrame {
  const o = emptyInput(); BITS.forEach((k, n) => { (o as unknown as Record<string, boolean>)[k as string] = !!(m & (1 << n)); });
  o.fwd = Math.max(-20, Math.min(20, x | 0)) / 20; o.side = Math.max(-20, Math.min(20, y | 0)) / 20;
  o.strike = STRIKE_LIST[Math.max(0, Math.min(STRIKE_LIST.length - 1, s | 0))] ?? ''; return o;
}

export class OnlineClient {
  ws: WebSocket | null = null; status = 'offline'; match: MatchInfo | null = null;
  onStatus: (s: string) => void = () => {}; onMatch: (m: MatchInfo) => void = () => {}; onInput: (f: number, i: InputFrame) => void = () => {};
  onEnd: (r: { winner: number; method: string; reason: string }) => void = () => {}; onStart: () => void = () => {}; onLeft: () => void = () => {};
  private pingT = 0;
  connect(url: string, name: string): Promise<void> {
    return new Promise((res, rej) => {
      this.close(); this.set('Подключение…');
      let ws: WebSocket; try { ws = new WebSocket(url); } catch (e) { this.set('Неверный адрес сервера'); rej(e); return; }
      this.ws = ws; const to = setTimeout(() => { if (ws.readyState !== 1) { ws.close(); this.set('Сервер не отвечает'); rej(new Error('timeout')); } }, 6000);
      ws.onopen = () => { clearTimeout(to); this.send({ t: 'hello', name }); this.set('Подключено'); res(); };
      ws.onerror = () => { this.set('Ошибка соединения'); rej(new Error('ws')); };
      ws.onclose = () => { this.set('Соединение закрыто'); this.ws = null; clearInterval(this.pingT); };
      ws.onmessage = ev => { let m: Msg; try { m = JSON.parse(String(ev.data)); } catch { return; } this.handle(m); };
      this.pingT = window.setInterval(() => this.send({ t: 'ping' }), 8000);
    });
  }
  private set(s: string) { this.status = s; this.onStatus(s); }
  private handle(m: Msg) {
    switch (m.t) {
      case 'queued': this.set(`Поиск соперника… (в очереди: ${m.n})`); break;
      case 'match': this.match = m.match as MatchInfo; this.set('Соперник найден'); this.onMatch(this.match); break;
      case 'start': this.onStart(); break;
      case 'in': this.onInput(m.f as number, decodeInput(m.m as number, m.x as number, m.y as number, m.s as number)); break;
      case 'end': this.onEnd({ winner: m.winner as number, method: String(m.method), reason: String(m.reason ?? '') }); break;
      case 'left': this.onLeft(); break;
      case 'error': this.set(String(m.msg)); break;
      default: break;
    }
  }
  send(m: Msg) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
  queue(init: FighterInit, look: unknown, arena: string) { this.send({ t: 'queue', fighter: init, look, arena }); this.set('Поиск соперника…'); }
  cancel() { this.send({ t: 'cancel' }); this.set('Поиск отменён'); }
  ready() { this.send({ t: 'ready' }); }
  sendInput(f: number, i: InputFrame) { const e = encodeInput(i); this.send({ t: 'in', f, ...e }); }
  sendHash(f: number, h: number) { this.send({ t: 'h', f, h }); }
  close() { clearInterval(this.pingT); try { this.ws?.close(); } catch { /* ignore */ } this.ws = null; this.match = null; }
}
