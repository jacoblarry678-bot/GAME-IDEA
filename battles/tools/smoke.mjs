/**
 * Quick boot smoke test: gate → menu → new game → skip opening → a few seconds
 * of play. Prints console errors and saves screenshots.
 * Usage: node tools/smoke.mjs [url] [outDir]
 */
import { chromium } from 'playwright';
const url = process.argv[2] || 'http://localhost:4190/';
const out = process.argv[3] || 'shots';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
p.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('Failed to load resource')) errors.push(m.text()); });
p.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message + '\n' + (e.stack || '').split('\n').slice(1, 4).join('\n')));
await p.addInitScript(() => { if (!sessionStorage.getItem('init')) { sessionStorage.setItem('init', '1'); localStorage.clear(); localStorage.setItem('battles.settings.v1', JSON.stringify({ graphics: 'minimal', gameVoice: false })); } });
const t0 = Date.now();
await p.goto(url, { waitUntil: 'load' });
await p.waitForFunction(() => window.__battles, null, { timeout: 120000 });
console.log('booted in', Date.now() - t0, 'ms');
await p.waitForTimeout(1500);
await p.screenshot({ path: `${out}/s01-gate.png` });
await p.mouse.click(640, 400);
await p.waitForTimeout(1200);
await p.screenshot({ path: `${out}/s02-menu.png` });
await p.click('[data-id=new]');
await p.waitForTimeout(400);
await p.screenshot({ path: `${out}/s03-newgame.png` });
await p.click('[data-act=start]');
await p.waitForTimeout(6000);
await p.screenshot({ path: `${out}/s04-opening.png` });
await p.waitForTimeout(8000);
await p.screenshot({ path: `${out}/s05-opening2.png` });
await p.keyboard.press('Enter');
await p.waitForTimeout(2500);
await p.screenshot({ path: `${out}/s06-play.png` });
const st = await p.evaluate(() => { const a = window.__battles, g = a.game; return { state: a.state, step: g.mission?.step, pos: g.player.pos.toArray().map((v) => +v.toFixed(1)), fps: a.engine.fps.toFixed(1), actors: g.actors.length }; });
console.log(JSON.stringify(st));
console.log('ERRORS:', errors.length ? '\n' + errors.slice(0, 15).join('\n') : 'none');
await b.close();
