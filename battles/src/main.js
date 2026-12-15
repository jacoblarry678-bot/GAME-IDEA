import './ui/styles.css';
import { App } from './app.js';

function boot() {
  const canvas = document.getElementById('game');
  const loading = document.getElementById('loading');
  try {
    const app = new App(canvas);
    window.__battles = app; // debug / test hook
  } catch (err) {
    console.error(err);
    if (loading) loading.innerHTML = `<div style="max-width:560px;text-align:center;letter-spacing:0.05em;line-height:1.6">Could not start the game.<br><small style="color:#aab">${String(err?.message || err).replace(/</g, '&lt;')}</small><br><small style="color:#889">This game needs WebGL. Try another browser or enable hardware acceleration.</small></div>`;
    return;
  }
  if (loading) { loading.classList.add('done'); setTimeout(() => loading.remove(), 700); }
}
// let the loading screen paint before the (synchronous) world build
requestAnimationFrame(() => setTimeout(boot, 30));
