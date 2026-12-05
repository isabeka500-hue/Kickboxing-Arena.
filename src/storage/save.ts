/** Persistent storage with an in-memory fallback (private mode, blocked storage). */
const KEY = 'kickboxing-arena:v1';
let mem: Record<string, unknown> = {};
let cache: Record<string, unknown> | null = null;

function load(): Record<string, unknown> {
  if (cache) return cache;
  try { const raw = localStorage.getItem(KEY); cache = raw ? JSON.parse(raw) : {}; } catch { cache = mem; }
  return cache!;
}
let timer: number | undefined;
function flush() {
  try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch { /* quota or private mode: stay in memory */ }
}
export const storage = {
  get<T>(k: string, def: T): T { const v = load()[k]; return (v === undefined ? def : (v as T)); },
  set(k: string, v: unknown) { load()[k] = v; if (timer) clearTimeout(timer); timer = setTimeout(flush, 150) as unknown as number; },
  flushNow() { if (timer) clearTimeout(timer); flush(); },
  remove(k: string) { delete load()[k]; flush(); },
  reset() { cache = {}; flush(); },
  exportAll(): string { return JSON.stringify(load()); },
};
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => storage.flushNow());
  document.addEventListener('visibilitychange', () => { if (document.hidden) storage.flushNow(); });
}
