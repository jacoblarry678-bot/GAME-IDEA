/**
 * Presentation screenshots in Quality mode (slow on the software renderer).
 * Usage: node tools/shots.mjs [url] [outDir] [graphics]
 */
import { chromium } from 'playwright';
const url = process.argv[2] || 'http://localhost:4190/';
const out = process.argv[3] || 'shots';
const gfx = process.argv[4] || 'quality';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.addInitScript((gfx) => { if (!sessionStorage.getItem('i')) { sessionStorage.setItem('i', '1'); localStorage.clear(); localStorage.setItem('battles.settings.v1', JSON.stringify({ graphics: gfx, gameVoice: false, tutorialHints: false })); } }, gfx);
const ev = (fn, a) => p.evaluate(fn, a);
const wait = (ms) => p.waitForTimeout(ms);
await p.goto(url); await p.waitForFunction(() => window.__battles, null, { timeout: 120000 });
await p.mouse.click(640, 400); await wait(4000);
await p.screenshot({ path: `${out}/q-menu.png` });
await p.click('[data-id=characters]'); await wait(9000);
await p.screenshot({ path: `${out}/q-characters.png` });
await p.click('#screen [data-act=close]');
// sandbox fight at night with Ezra
await ev(() => window.__battles.startSandbox({ glitchling: 3, sentry: 1, brute: 1, boss: false, companion: true, time: 0.92, weather: 'clear' }));
await wait(5000);
await ev(() => { const g = window.__battles.game; g.camera.yaw = Math.PI; g.camera.pitch = 0.25; });
await wait(2500);
await p.screenshot({ path: `${out}/q-night-fight.png` });
await ev(() => { const g = window.__battles.game; g.player.setForm('maxpower'); });
await wait(2500);
await p.screenshot({ path: `${out}/q-maxpower.png` });
await ev(() => window.__battles.toMenu()); await wait(500);
await ev(() => window.__battles.startSandbox({ glitchling: 0, sentry: 0, brute: 0, boss: true, bossPhase: 1, companion: true, time: 0.45, weather: 'clear' }));
await wait(6000);
await p.screenshot({ path: `${out}/q-day-boss.png` });
await ev(() => { const g = window.__battles.game; g.city.damageSphere(new (g.player.pos.constructor)(-26, 10, -26), 7, 800); g.city.damageSphere(new (g.player.pos.constructor)(26, 6, -26), 6, 800); g.debugTeleport(0, 0, 18, Math.PI); });
await wait(4000);
await p.screenshot({ path: `${out}/q-destruction.png` });
await ev(() => window.__battles.toMenu()); await wait(500);
await ev(() => window.__battles.startSandbox({ glitchling: 2, sentry: 0, brute: 0, boss: true, bossPhase: 3, companion: true, time: 0.74, weather: 'rain' }));
await wait(7000);
await p.screenshot({ path: `${out}/q-phase3-storm.png` });
console.log('errors:', errors.length ? errors.join('\n') : 'none', '| fps', (await ev(() => window.__battles.engine.fps)).toFixed(1));
await b.close();
