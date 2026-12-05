import './ui/styles.css';
import { Game } from './game/game';

declare global { interface Window { __game?: Game } }

async function boot() {
  try {
    window.__game = new Game();
  } catch (e) {
    console.error(e);
    const b = document.getElementById('boot'); if (b) b.innerHTML = '<div style="padding:24px;font:16px sans-serif;text-align:center">Не удалось запустить игру.<br>Нужен браузер с WebGL.</div>';
  }
  // PWA: register the service worker (works on https / localhost) and tell the player when an update is ready
  if (import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol !== 'file:') {
    try {
      const reg = await navigator.serviceWorker.register('./service-worker.js');
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing; nw?.addEventListener('statechange', () => { if (nw.state === 'installed' && navigator.serviceWorker.controller) window.__game?.ui.toast('Доступно обновление — перезапустите игру'); });
      });
    } catch { /* offline caching is optional */ }
  }
}
boot();
