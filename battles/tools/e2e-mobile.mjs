/**
 * Touch / phone end-to-end test in headless Chromium with phone emulation
 * (isMobile + hasTouch, coarse pointer). Input goes through real touch events
 * (Playwright taps and CDP Input.dispatchTouchEvent for drags and two fingers):
 *   tap-to-start gate → menus by touch → New Game → skip the opening with the
 *   SKIP button → floating stick (move, sprint past the ring) → drag-to-look →
 *   stick + look with two fingers → ATTACK / JUMP / hold-and-slide PORTAL →
 *   hints and objectives name buttons → USE button on an interactable →
 *   pause button, pause menu, touch settings (off / on) → Chapter 4 friend
 *   assist button → portrait layout and FOV → keyboard switches the touch
 *   layout off, a touch switches it back on → desktop has no touch layer.
 * Usage: node tools/e2e-mobile.mjs [url] [outDir]
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'fs';

const url = process.argv[2] || 'http://localhost:4190/';
const out = process.argv[3] || 'shots';
mkdirSync(out, { recursive: true });
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };

const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const W = 844, H = 390;
const ctx = await b.newContext({
  viewport: { width: W, height: H }, deviceScaleFactor: 1, isMobile: true, hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36',
});
const p = await ctx.newPage();
const errors = [];
p.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('Failed to load resource')) errors.push(m.text()); });
p.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message + '\n' + (e.stack || '').split('\n').slice(1, 4).join('\n')));
await p.addInitScript(() => {
  if (sessionStorage.getItem('init')) return;
  sessionStorage.setItem('init', '1');
  localStorage.clear();
  localStorage.setItem('battles.settings.v1', JSON.stringify({ graphics: 'minimal', gameVoice: false, tutorialHints: true }));
});
const S = (n) => p.screenshot({ path: `${out}/${n}.png` });
const ev = (fn, arg) => p.evaluate(fn, arg);
const wait = (ms) => p.waitForTimeout(ms);
const until = (fn, arg, ms = 60000) => p.waitForFunction(fn, arg, { timeout: ms, polling: 100 }).then(() => true, () => false);
const cdp = await ctx.newCDPSession(p);
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id, radiusX: 3, radiusY: 3, force: 1 })) });
const center = (sel) => ev((s) => { const e = document.querySelector(s); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null; }, sel);
const tapSel = async (sel) => { const c = await center(sel); if (!c) return false; await p.touchscreen.tap(c.x, c.y); return true; };
const tapText = async (sel, text) => {
  const c = await ev(([s, t]) => { const e = [...document.querySelectorAll(s)].find((x) => x.offsetParent && x.textContent.includes(t)); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, [sel, text]);
  if (!c) return false; await p.touchscreen.tap(c.x, c.y); return true;
};
/** Hold a finger on a point, optionally sliding to (x2, y2), for `ms`. */
const hold = async (x, y, ms, x2 = x, y2 = y, id = 1) => {
  await touch('touchStart', [[x, y, id]]);
  const n = Math.max(2, Math.round(ms / 120));
  for (let i = 1; i <= n; i++) { await touch('touchMove', [[x + ((x2 - x) * i) / n, y + ((y2 - y) * i) / n, id]]); await wait(ms / n); }
  return async () => touch('touchEnd', []);
};
/** Rects of the visible touch buttons, for bounds and overlap checks. */
const buttonRects = () => ev(() => [...document.querySelectorAll('#touch .tbtn, #touch .tas, #touch .tpause')].filter((e) => e.offsetParent).map((e) => { const r = e.getBoundingClientRect(); return { n: e.dataset.a || e.dataset.k || 'pause', x: r.x, y: r.y, w: r.width, h: r.height }; }));
const layoutOk = (rs, vw, vh) => {
  const outside = rs.filter((r) => r.x < 0 || r.y < 0 || r.x + r.w > vw + 0.5 || r.y + r.h > vh + 0.5).map((r) => r.n);
  const overlaps = [];
  for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
    const a = rs[i], c = rs[j];
    // buttons are round: compare centre distance with the radii
    if (Math.hypot(a.x + a.w / 2 - c.x - c.w / 2, a.y + a.h / 2 - c.y - c.h / 2) < (a.w + c.w) / 2 - 1) overlaps.push(`${a.n}/${c.n}`);
  }
  return { outside, overlaps };
};

await p.goto(url);
await until(() => window.__battles, null, 60000);

// ---------------------------------------------------------------- gate + menus by touch
const gate = await ev(() => ({ text: document.querySelector('.start-gate')?.innerText || '', active: window.__battles.touch.active, body: document.body.classList.contains('touch-ui'), gfx: window.__battles.settings.get('graphics') }));
check('touch controls are on for a phone (coarse pointer)', gate.active && gate.body);
check('gate says TAP TO START', /TAP TO START/.test(gate.text), gate.text.split('\n')[0]);
await S('m01-gate');
await p.touchscreen.tap(W / 2, H / 2);
check('a tap opens the main menu', await until(() => window.__battles.state === 'menu', null, 5000));
const nav = await ev(() => { const L = document.querySelector('#menu .left'); const items = [...document.querySelectorAll('#menu .menu-item')]; const last = items[items.length - 1].getBoundingClientRect(); return { n: items.length, lastBottom: last.bottom, scroll: L.scrollHeight > L.clientHeight + 2 && getComputedStyle(L).overflowY === 'auto', vh: innerHeight }; });
check('main menu fits a phone in landscape (or scrolls)', nav.lastBottom <= nav.vh || nav.scroll, JSON.stringify(nav));
await S('m02-menu');
check('tapping New Game opens the screen', (await tapText('#menu .menu-item', 'New Game')) && await until(() => window.__battles.menus.screenId === 'new', null, 3000));
const scr = await ev(() => { const r = document.querySelector('#screen').getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; });
check('New Game screen fits the viewport', scr.l >= 0 && scr.r <= W + 0.5 && scr.t >= 0 && scr.b <= H + 0.5, JSON.stringify(scr));
check('New Game text names the SKIP button', await ev(() => /SKIP button/.test(document.querySelector('#screen .body').innerText)));
await S('m03-newgame');
await tapSel('#screen [data-ch="1"]');
await wait(300);
check('Start Chapter 1 by touch', (await tapText('#screen [data-act=start]', 'Start Chapter 1')) && await until(() => window.__battles.state === 'playing', null, 5000));
check('no pointer lock or capture prompt on touch', await ev(() => !document.pointerLockElement && document.querySelector('.clickcap').classList.contains('hidden')));

// ---------------------------------------------------------------- skip the opening with the SKIP button
await until(() => window.__battles.game.director.active, null, 60000);
await wait(600);
const skipInfo = await ev(() => { const s = document.querySelector('.skip'); return { on: s.classList.contains('on'), text: s.textContent, pe: getComputedStyle(s).pointerEvents }; });
check('cutscene shows a tappable SKIP button', skipInfo.on && /SKIP/.test(skipInfo.text) && skipInfo.pe === 'auto', JSON.stringify(skipInfo));
await S('m04-skip');
await tapSel('.skip.on');
check('tapping SKIP ends the cutscene', await until(() => !window.__battles.game.director.active, null, 20000));
await until(() => !window.__battles.ui.cine, null, 10000);
await ev(() => window.__battles.game.flushTalk());
await wait(800);
const tl = await ev(() => ({ visible: !document.querySelector('#touch').classList.contains('hidden'), abil: getComputedStyle(document.querySelector('#hud .abilities')).display, hint: !!document.querySelector('#hud .hint.on .tkey'), kbd: !!document.querySelector('#hud .hint.on .kbd') }));
check('touch layer visible in play, key tiles hidden', tl.visible && tl.abil === 'none');
check('the first tutorial hint names buttons, not keys', tl.hint && !tl.kbd, await ev(() => document.querySelector('#hud .hint').innerText.slice(0, 120)));
const rects = await buttonRects();
const L1 = layoutOk(rects, W, H);
check('landscape: buttons inside the screen and not overlapping', !L1.outside.length && !L1.overlaps.length && rects.length >= 9, `${rects.length} buttons ${JSON.stringify(L1)}`);
await S('m05-play');

// make the test calm: no enemies nearby, hero on open ground
await ev(() => { const g = window.__battles.game; for (const a of g.actors) if (a.team === 'enemy') { a.alive = false; a.hp = 0; } g.debugTeleport(0, null, 40, Math.PI); });
await wait(500);

// ---------------------------------------------------------------- floating stick
const p0 = await ev(() => { const pl = window.__battles.game.player; return { x: pl.pos.x, z: pl.pos.z }; });
let release = await hold(130, 280, 900, 130, 230);
const mid = await ev(() => ({ ax: window.__battles.input.moveAxis(), stick: document.querySelector('.tstick').classList.contains('on') }));
await wait(1200);
const p1 = await ev(() => { const pl = window.__battles.game.player; return { x: pl.pos.x, z: pl.pos.z }; });
check('stick appears under the thumb and gives a forward axis', mid.stick && mid.ax.y > 0.6, JSON.stringify(mid.ax));
check('the hero walks while the stick is held', Math.hypot(p1.x - p0.x, p1.z - p0.z) > 0.8, `${Math.hypot(p1.x - p0.x, p1.z - p0.z).toFixed(2)} m`);
// push past the ring → sprint
await touch('touchMove', [[130, 170, 1]]);
const spr = await until(() => { const a = window.__battles; return a.input.down('sprint') && a.game.player.sprinting; }, null, 6000);
check('pushing the stick past its ring sprints', spr && await ev(() => document.querySelector('.tstick').classList.contains('sprint')));
await release();
check('releasing the stick stops movement', await until(() => { const a = window.__battles.input.moveAxis(); return a.x === 0 && a.y === 0; }, null, 3000));

// ---------------------------------------------------------------- drag to look
const y0 = await ev(() => window.__battles.game.camera.yaw);
release = await hold(560, 150, 700, 680, 150, 2);
await release();
await wait(400);
const y1 = await ev(() => window.__battles.game.camera.yaw);
check('dragging on the right turns the camera', Math.abs(y1 - y0) > 0.15, `Δyaw ${(y1 - y0).toFixed(2)}`);

// two fingers: stick + look at once
const q0 = await ev(() => { const g = window.__battles.game; return { x: g.player.pos.x, z: g.player.pos.z, yaw: g.camera.yaw }; });
await touch('touchStart', [[130, 280, 1]]);
await touch('touchMove', [[130, 235, 1]]);
await touch('touchStart', [[130, 235, 1], [560, 160, 2]]);
for (let i = 1; i <= 8; i++) { await touch('touchMove', [[130, 235, 1], [560 + i * 14, 160, 2]]); await wait(150); }
await wait(600);
const q1 = await ev(() => { const g = window.__battles.game; return { x: g.player.pos.x, z: g.player.pos.z, yaw: g.camera.yaw }; });
await touch('touchEnd', []);
check('two fingers: move and look at the same time', Math.hypot(q1.x - q0.x, q1.z - q0.z) > 0.5 && Math.abs(q1.yaw - q0.yaw) > 0.1, `moved ${Math.hypot(q1.x - q0.x, q1.z - q0.z).toFixed(2)} m, Δyaw ${(q1.yaw - q0.yaw).toFixed(2)}`);
check('all fingers up: no held actions left', await until(() => window.__battles.touch.held.size === 0 && !window.__battles.touch.stick, null, 2000));

// ---------------------------------------------------------------- buttons
await ev(() => {
  const pl = window.__battles.game.player;
  window.__t = { attack: 0, blink: 0, portal: 0 };
  const wrap = (k, n) => { const f = pl[n].bind(pl); pl[n] = (...a) => { window.__t[k]++; return f(...a); }; };
  wrap('attack', 'startAttack'); wrap('blink', 'blink'); wrap('portal', 'openPortalAtAim');
  pl.energy = pl.maxEnergy;
});
await tapSel('#touch .tbtn[data-a=light]');
check('ATTACK starts a light attack', await until(() => window.__t.attack > 0, null, 5000));
await wait(800);
await tapSel('#touch .tbtn[data-a=jump]');
check('JUMP jumps', await until(() => { const pl = window.__battles.game.player; return !pl.grounded || pl.vel.y > 1; }, null, 5000));
await until(() => window.__battles.game.player.grounded && !window.__battles.game.player.action, null, 8000);
await ev(() => { window.__battles.game.player.blinkCd = 0; window.__battles.game.player.energy = window.__battles.game.player.maxEnergy; });
await tapSel('#touch .tbtn[data-a=portal]');
check('tap PORTAL blinks', await until(() => window.__t.blink > 0, null, 5000));
await until(() => !window.__battles.game.player.action, null, 6000);
await ev(() => { const pl = window.__battles.game.player; pl.blinkCd = 0; pl.energy = pl.maxEnergy; });
const pc = await center('#touch .tbtn[data-a=portal]');
const ya = await ev(() => window.__battles.game.camera.yaw);
await touch('touchStart', [[pc.x, pc.y, 3]]);
const aiming = await until(() => window.__battles.game.player.aiming, null, 8000);
for (let i = 1; i <= 6; i++) { await touch('touchMove', [[pc.x - i * 12, pc.y - i * 6, 3]]); await wait(120); }
await wait(300);
const yb = await ev(() => window.__battles.game.camera.yaw);
check('hold PORTAL aims; sliding the same finger turns the camera', aiming && Math.abs(yb - ya) > 0.05, `Δyaw ${(yb - ya).toFixed(2)}`);
await touch('touchEnd', []);
check('releasing PORTAL opens the portal (or blinks if nothing to aim at)', await until(() => window.__t.portal > 0 || window.__t.blink > 1, null, 5000) && await until(() => !window.__battles.game.player.aiming, null, 3000));
await S('m06-buttons');

// ---------------------------------------------------------------- text names buttons
const txt = await ev(() => {
  const a = window.__battles;
  a.ui.objective('TEST', 'Step through the gate', 'Walk up to it and press G');
  a.ui.hint('Portals: hold F and aim at the top of a wall or a roof, then release. The exit opens up there — walk through. Tap F to blink forward.', 20);
  a.ui.popup('Unrendered — hit Nulls with energy (E) first', 'warn');
  return { sub: document.querySelector('.objective .s').textContent, hint: document.querySelector('.hint').innerText, pop: document.querySelector('.popups').innerText };
});
check('objective text names the USE button', /tap USE/.test(txt.sub), txt.sub);
check('portal hint says hold PORTAL and slide', /hold PORTAL and slide/.test(txt.hint) && !/\bF\b/.test(txt.hint), txt.hint.slice(0, 90));
check('popups name buttons', /\(ENERGY\)/.test(txt.pop), txt.pop);

// ---------------------------------------------------------------- USE button on an interactable
await ev(() => window.__battles.game.debugTeleport(64, null, -77.5, Math.PI));
check('USE button appears next to an interactable', await until(() => !document.querySelector('#touch .tuse').classList.contains('hidden'), null, 8000), await ev(() => document.querySelector('#touch .tuse').innerText));
await S('m07-use');
await tapSel('#touch .tuse');
check('tapping USE interacts (opens the examine card)', await until(() => window.__battles.state === 'modal', null, 8000));
await wait(400);
await S('m08-modal');
const closed = await ev(() => { const b = [...document.querySelectorAll('.modal:not(.hidden) .actions .btn')].find((x) => x.offsetParent); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
if (closed) await p.touchscreen.tap(closed.x, closed.y);
check('the card closes by touch and play resumes', !!closed && await until(() => window.__battles.state === 'playing', null, 5000));
await ev(() => window.__battles.game.debugTeleport(0, null, 40, Math.PI));

// ---------------------------------------------------------------- pause button and touch settings
await wait(400);
await tapSel('#touch .tpause');
check('pause button pauses', await until(() => window.__battles.state === 'paused', null, 4000));
const pz = await ev(() => { const r = document.querySelector('#pause .box').getBoundingClientRect(); return { t: r.top, b: r.bottom, l: r.left, r: r.right }; });
check('pause menu fits the screen', pz.t >= 0 && pz.b <= H + 0.5 && pz.l >= 0 && pz.r <= W + 0.5, JSON.stringify(pz));
check('touch layer hidden while paused', await ev(() => document.querySelector('#touch').classList.contains('hidden')));
await tapText('#pause .menu-item', 'Settings');
await wait(300);
const set = await ev(() => ({ sel: !!document.querySelector('#pause select[data-k=touchControls]'), look: !!document.querySelector('#pause input[data-k=touchLook]'), size: !!document.querySelector('#pause input[data-k=touchSize]') }));
check('Settings has touch controls, camera speed and button size', set.sel && set.look && set.size);
await S('m09-settings');
await ev(() => { const s = document.querySelector('#pause select[data-k=touchControls]'); s.value = 'off'; s.dispatchEvent(new Event('change')); });
check('Touch controls: Off removes the touch layout', await ev(() => !window.__battles.touch.active && !document.body.classList.contains('touch-ui')));
await ev(() => { const s = document.querySelector('#pause select[data-k=touchControls]'); s.value = 'auto'; s.dispatchEvent(new Event('change')); });
check('Touch controls: Automatic brings it back on a phone', await ev(() => window.__battles.touch.active && document.body.classList.contains('touch-ui')));
await ev(() => { const r = document.querySelector('#pause input[data-k=touchSize]'); r.value = '1.2'; r.dispatchEvent(new Event('input')); });
await tapText('#pause .menu-item', 'Controls');
await wait(200);
check('Controls page lists the touch controls', await ev(() => /TOUCH CONTROLS/.test(document.querySelector('#pause .content').innerText)));
await tapText('#pause .menu-item', 'Resume');
check('Resume by touch', await until(() => window.__battles.state === 'playing', null, 4000));
await wait(600);
const big = await ev(() => document.querySelector('#touch .tbtn[data-a=light]').getBoundingClientRect().width);
const L2 = layoutOk(await buttonRects(), W, H);
check('bigger buttons (120%) still fit without overlapping', big > 80 && !L2.outside.length && !L2.overlaps.length, `${big.toFixed(0)}px ${JSON.stringify(L2)}`);
await ev(() => window.__battles.settings.set('touchSize', 1));

// ---------------------------------------------------------------- Chapter 4: friend assist buttons
await ev(() => window.__battles.newGame(4, { fragment: 'give' }));
await until(() => window.__battles.game.director.active, null, 60000);
await wait(500);
await tapSel('.skip.on');
check('Chapter 4 opening skipped by touch', await until(() => !window.__battles.game.director.active, null, 20000));
await until(() => !window.__battles.ui.cine, null, 10000);
await ev(() => { const g = window.__battles.game; g.flushTalk(); g.assists.unlock('spencer', { quiet: true }); g.assists.unlock('paisley', { quiet: true }); g.assists.unlock('boadie', { quiet: true }); });
check('friend assist buttons appear (1, 2, 3)', await until(() => document.querySelectorAll('#touch .tas').length === 3, null, 5000));
const order = await ev(() => [...document.querySelectorAll('#touch .tas')].map((e) => [e.dataset.k, e.getBoundingClientRect().x]));
check('friend buttons read 1, 2, 3 from left to right', order.map((o) => o[0]).join('') === '123' && order[0][1] < order[1][1] && order[1][1] < order[2][1]);
await tapSel('#touch .tas[data-k="1"]');
check('tapping Spencer\'s button calls his drone', await until(() => (window.__battles.game.assists.cd.spencer || 0) > 0, null, 6000));
await wait(600);
const L3 = layoutOk(await buttonRects(), W, H);
check('layout with assists: inside the screen, no overlaps', !L3.outside.length && !L3.overlaps.length, JSON.stringify(L3));
await S('m10-assists');

// ---------------------------------------------------------------- portrait
await p.setViewportSize({ width: 390, height: 844 });
await wait(900);
const por = await ev(() => ({ cls: document.body.classList.contains('touch-portrait'), fov: window.__battles.engine.camera.fov, set: window.__battles.settings.get('fov') }));
const L4 = layoutOk(await buttonRects(), 390, 844);
check('portrait: layout switches, buttons inside and not overlapping', por.cls && !L4.outside.length && !L4.overlaps.length, JSON.stringify(L4));
check('portrait: the camera widens its view', por.fov > por.set + 5, `fov ${por.fov.toFixed(1)} (setting ${por.set})`);
await ev(() => window.__battles.ui.hint('Shoot the wireframe bridge with an energy blast (E) to render it. Rendered objects fade back after a while.', 20));
await wait(500);
const hudOv = await ev(() => {
  const r = (s) => { const e = document.querySelector(s); if (!e || !e.offsetParent || getComputedStyle(e).opacity === '0') return null; const b = e.getBoundingClientRect(); return b.width ? b : null; };
  const els = ['.meters', '.objective', '.hint.on', '.mate:not(.hidden)'].map((s) => [s, r(s)]).filter((x) => x[1]);
  const bad = [];
  for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) { const a = els[i][1], c = els[j][1]; if (a.left < c.right - 2 && c.left < a.right - 2 && a.top < c.bottom - 2 && c.top < a.bottom - 2) bad.push(els[i][0] + '/' + els[j][0]); }
  return bad;
});
check('portrait: top HUD panels do not overlap', !hudOv.length, hudOv.join(', '));
await S('m11-portrait');
await p.setViewportSize({ width: W, height: H });
await wait(700);
check('back to landscape', await ev(() => !document.body.classList.contains('touch-portrait')));

// ---------------------------------------------------------------- automatic mode: keyboard off, touch on
await p.keyboard.press('KeyW');
await wait(300);
check('a keyboard press switches the touch layout off (automatic mode)', await ev(() => !window.__battles.touch.active && !document.body.classList.contains('touch-ui')));
check('objective text goes back to key names', await ev(() => !/tap USE/.test(document.querySelector('.objective').innerText)));
await p.touchscreen.tap(300, 120);
await wait(300);
check('a touch switches it back on', await ev(() => window.__battles.touch.active && document.body.classList.contains('touch-ui')));
await S('m12-final');

// ---------------------------------------------------------------- desktop: no touch layer
const dp = await b.newPage({ viewport: { width: 1280, height: 720 } });
await dp.goto(url);
await dp.waitForFunction(() => window.__battles, null, { timeout: 60000 });
const d = await dp.evaluate(() => ({ active: window.__battles.touch.active, gate: document.querySelector('.start-gate')?.innerText || '', body: document.body.classList.contains('touch-ui') }));
check('desktop: touch layout off, gate says CLICK OR PRESS ANY KEY', !d.active && !d.body && /CLICK OR PRESS ANY KEY/.test(d.gate));
await dp.close();

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
await b.close();
process.exit(failed.length ? 1 : 0);
