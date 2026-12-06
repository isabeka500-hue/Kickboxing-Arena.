/**
 * Kickboxing Arena online server.
 *  - WebSocket matchmaking queue and game rooms
 *  - Lockstep input relay (4-tick input delay)
 *  - Server-side authoritative simulation: the server runs the SAME deterministic fight code with the relayed inputs,
 *    so the official result comes from the server, never from a client's claim. Clients also send periodic state hashes
 *    that the server compares with its own to detect desync / tampering.
 * Run:  npm run server     (env PORT, default 8080)
 */
import { createServer } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import { DT, Fight } from '../src/combat/fight';
import { FighterInit, InputFrame, Rules, emptyInput } from '../src/game/types';
import { INPUT_DELAY, decodeInput } from '../src/multiplayer/client';
import { sanitizeInit } from './sanitize';

interface Client { ws: WebSocket; id: number; name: string; init?: FighterInit; look?: unknown; arena?: string; room?: Room; slot?: 0 | 1; msgs: number; ready: boolean; lastIn: number }
interface Room { id: string; players: [Client, Client]; fight: Fight; inputs: [Map<number, InputFrame>, Map<number, InputFrame>]; frame: number; started: boolean; hashes: Map<number, number>; done: boolean }

const PORT = Number(process.env.PORT ?? 8080);
const RULES: Rules = { rounds: 3, roundTime: 60, breakTime: 6, koEnabled: true, threeKnockdown: true, judge: 'balanced' };
let nextId = 1; const queue: Client[] = []; const rooms = new Map<string, Room>();
const send = (c: Client, m: object) => { if (c.ws.readyState === WebSocket.OPEN) c.ws.send(JSON.stringify(m)); };

function startRoom(a: Client, b: Client) {
  const id = Math.random().toString(36).slice(2, 8), seed = (Math.random() * 2 ** 31) >>> 0;
  const p: [FighterInit, FighterInit] = [a.init!, b.init!];
  const room: Room = { id, players: [a, b], fight: new Fight(p[0], p[1], RULES, seed), inputs: [new Map(), new Map()], frame: 0, started: false, hashes: new Map(), done: false };
  for (let i = 0; i < INPUT_DELAY; i++) { room.inputs[0].set(i, emptyInput()); room.inputs[1].set(i, emptyInput()); }
  rooms.set(id, room);
  [a, b].forEach((c, i) => { c.room = room; c.slot = i as 0 | 1; c.ready = false; c.lastIn = Date.now(); send(c, { t: 'match', match: { room: id, seed, you: i, p, rules: RULES, arena: a.arena ?? 'club', names: [a.name, b.name], looks: [a.look, b.look] } }); });
}
function endRoom(room: Room, winner: number, method: string, reason: string) {
  if (room.done) return; room.done = true;
  for (const c of room.players) { send(c, { t: 'end', winner, method, reason }); c.room = undefined; c.slot = undefined; }
  rooms.delete(room.id);
}
function advance(room: Room) {
  while (!room.done && !room.fight.result && room.inputs[0].has(room.frame) && room.inputs[1].has(room.frame)) {
    room.fight.step(room.inputs[0].get(room.frame)!, room.inputs[1].get(room.frame)!, DT);
    room.inputs[0].delete(room.frame); room.inputs[1].delete(room.frame); room.frame++;
    if (room.fight.tick % 60 === 0) room.hashes.set(room.fight.tick, room.fight.hash());
  }
  const r = room.fight.result; if (r) endRoom(room, r.winner, r.method, 'server');
}
function leave(c: Client) {
  const qi = queue.indexOf(c); if (qi >= 0) queue.splice(qi, 1);
  const room = c.room; if (room && !room.done) { const other = room.players[1 - (c.slot ?? 0)]; endRoom(room, other.slot ?? 0, 'QUIT', 'disconnect'); }
}

const http = createServer((_req, res) => { res.writeHead(200, { 'content-type': 'text/plain' }); res.end('Kickboxing Arena server: ok\n'); });
const wss = new WebSocketServer({ server: http, maxPayload: 4096 });
wss.on('connection', ws => {
  const c: Client = { ws, id: nextId++, name: 'Боец', msgs: 0, ready: false, lastIn: Date.now() };
  send(c, { t: 'welcome', id: c.id });
  const rl = setInterval(() => { c.msgs = 0; }, 1000);
  ws.on('message', raw => {
    if (++c.msgs > 240) return; // flood protection
    let m: Record<string, unknown>; try { m = JSON.parse(String(raw)); } catch { return; }
    switch (m.t) {
      case 'hello': c.name = String(m.name ?? 'Боец').slice(0, 18); break;
      case 'queue': {
        if (c.room || queue.includes(c)) break;
        c.init = sanitizeInit(m.fighter as Partial<FighterInit>, c.name); c.look = m.look; c.arena = typeof m.arena === 'string' ? m.arena.slice(0, 12) : 'club';
        queue.push(c); send(c, { t: 'queued', n: queue.length });
        if (queue.length >= 2) { const a = queue.shift()!, b = queue.shift()!; startRoom(a, b); }
        break;
      }
      case 'cancel': { const i = queue.indexOf(c); if (i >= 0) queue.splice(i, 1); break; }
      case 'ready': {
        const room = c.room; if (!room || room.started) break; c.ready = true;
        if (room.players[0].ready && room.players[1].ready) { room.started = true; room.players.forEach(p => { p.lastIn = Date.now(); send(p, { t: 'start' }); }); }
        break;
      }
      case 'in': {
        const room = c.room, slot = c.slot; if (!room || slot === undefined || !room.started || room.done) break;
        const f = Math.floor(Number(m.f)); if (!Number.isFinite(f) || f < room.frame || f > room.frame + 90 || room.inputs[slot].has(f)) break;
        const inp = decodeInput(Number(m.m) | 0, Number(m.x) | 0, Number(m.y) | 0, Number(m.s) | 0); room.inputs[slot].set(f, inp); c.lastIn = Date.now();
        send(room.players[1 - slot], { t: 'in', f, m: Number(m.m) | 0, x: Number(m.x) | 0, y: Number(m.y) | 0, s: Number(m.s) | 0 });
        advance(room); break;
      }
      case 'h': {
        const room = c.room; if (!room) break; const sh = room.hashes.get(Number(m.f));
        if (sh !== undefined && sh !== (Number(m.h) >>> 0)) send(c, { t: 'error', msg: 'Рассинхронизация: результат определит сервер' });
        break;
      }
      case 'ping': send(c, { t: 'pong' }); break;
      default: break;
    }
  });
  ws.on('close', () => { clearInterval(rl); leave(c); });
  ws.on('error', () => { /* handled by close */ });
});
// forfeit players that stop sending input
setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    if (!room.started || room.done) continue;
    for (const c of room.players) if (now - c.lastIn > 10000) { endRoom(room, 1 - (c.slot ?? 0), 'QUIT', 'timeout'); break; }
  }
}, 2000);
http.listen(PORT, () => console.log(`Kickboxing Arena server on :${PORT}`));
