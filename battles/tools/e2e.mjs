/**
 * End-to-end flow test in headless Chromium (SwiftShader):
 *   gate → menu screens → new game → opening (skip) → each Chapter 1 step
 *   (real attacks + portal travel, test hooks to speed up kills) → fragment →
 *   Maximum Power → breach waves → boss phases I-III → end card → save slot →
 *   quit → continue → sandbox → free roam.
 * Usage: node tools/e2e.mjs [url] [outDir]
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'fs';

const url = process.argv[2] || 'http://localhost:4190/';
const out = process.argv[3] || 'shots';
mkdirSync(out, { recursive: true });
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };

const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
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
const until = (fn, arg, ms = 60000) => p.waitForFunction(fn, arg, { timeout: ms, polling: 100 });
const step = () => ev(() => window.__battles.game.mission?.step);
const skipCine = async () => { await until(() => window.__battles.game.director.active, null, 20000); await wait(400); await p.keyboard.press('Enter'); await until(() => !window.__battles.game.director.active, null, 10000); };
const killAll = async () => {
  for (let i = 0; i < 6; i++) {
    const left = await ev(() => { const g = window.__battles.game; for (const a of g.actors.filter((x) => x.team === 'enemy' && x.alive && !x.isBoss)) { a.untargetable = false; a.spawnT = 0; a.iframes = 0; g.debugDamage(a, 9999); } return g.enemiesAlive(); });
    if (!left) return;
    await wait(300);
  }
};

await p.goto(url, { waitUntil: 'load' });
await until(() => window.__battles, null, 120000);
check('boots to start gate', await ev(() => window.__battles.state === 'gate'));
await p.mouse.click(640, 400);
await wait(600);
check('gate → main menu', await ev(() => window.__battles.state === 'menu'));
check('Continue disabled without a save', await ev(() => document.querySelector('[data-id=continue]').disabled));

// ---- menu screens
for (const id of ['multiverse', 'multiplayer', 'sandbox', 'characters', 'forms', 'settings', 'extras']) {
  await p.click(`[data-id=${id}]`);
  await wait(500);
  const ok = await ev(() => !document.querySelector('#screen').classList.contains('hidden') && document.querySelector('#screen .body').children.length > 0);
  check(`menu screen opens: ${id}`, ok);
  await S(`e2e-menu-${id}`);
  if (id !== 'extras') { await p.click('#screen [data-act=close]'); await wait(300); }
}
await p.click('[data-tab=lore]'); await wait(200);
await p.click('[data-tab=ach]'); await wait(200);
await p.click('[data-tab=music]'); await wait(200);
await p.click('[data-g=menu]'); await wait(300);
check('soundtrack gallery plays a track', await ev(() => window.__battles.menus.previewTrack === 'menu'));
await p.click('#screen [data-act=close]');
// settings persist
await p.click('[data-id=settings]'); await wait(300);
await p.selectOption('#screen select[data-k=difficulty]', 'story');
check('settings change persists', await ev(() => JSON.parse(localStorage.getItem('battles.settings.v1')).difficulty === 'story'));
await p.selectOption('#screen select[data-k=difficulty]', 'normal');
await p.click('#screen [data-act=close]');

// ---- new game + opening
await p.click('[data-id=new]'); await wait(300);
await p.click('[data-act=start]');
await until(() => window.__battles.state === 'playing');
check('new game starts story mode', await ev(() => window.__battles.game.mode === 'story'));
await wait(2500);
await S('e2e-opening');
check('opening cutscene running', await ev(() => window.__battles.game.director.active));
await p.keyboard.press('Enter');
await until(() => window.__battles.game.mission.step === 'basics', null, 15000);
check('opening skippable → basics', true);
check('fracture opened in the sky', await ev(() => window.__battles.game.atmo.fractureMat.uniforms.uOpen.value > 0.95));
await S('e2e-basics');

// ---- movement (real input)
const p0 = await ev(() => window.__battles.game.player.pos.toArray());
await p.keyboard.down('KeyW'); await wait(1800); await p.keyboard.up('KeyW');
const p1 = await ev(() => window.__battles.game.player.pos.toArray());
check('WASD moves Colton', Math.hypot(p1[0] - p0[0], p1[2] - p0[2]) > 0.8, `moved ${Math.hypot(p1[0] - p0[0], p1[2] - p0[2]).toFixed(2)} m`);
await p.keyboard.press('Space'); await wait(250);
check('jump leaves the ground', await ev(() => window.__battles.game.player.pos.y > 0.3));
await wait(1500);

// ---- first fight
await ev(() => window.__battles.game.debugTeleport(30, 0, 96, Math.PI / 2));
await until(() => window.__battles.game.mission.step === 'firstFight', null, 10000);
await wait(2500);
const nEnemies = await ev(() => window.__battles.game.enemiesAlive());
check('first fight spawns glitchlings', nEnemies === 3, `${nEnemies} enemies`);
// real attacks against the nearest one
const hp0 = await ev(() => { const g = window.__battles.game; const e = g.actors.find((a) => a.team === 'enemy' && a.alive); g.debugTeleport(e.pos.x - 1.6, 0, e.pos.z, Math.PI / 2); g.player.yaw = Math.atan2(e.pos.x - g.player.pos.x, e.pos.z - g.player.pos.z); window.__t = e; return e.hp; });
for (let i = 0; i < 6; i++) { await p.keyboard.press('KeyJ'); await wait(260); }
const hp1 = await ev(() => window.__t.hp);
check('light attacks damage an enemy', hp1 < hp0, `${hp0} → ${hp1.toFixed(0)}`);
await p.keyboard.down('KeyK'); await wait(500); await p.keyboard.up('KeyK'); await wait(900);
await p.keyboard.press('KeyE'); await wait(900);
await S('e2e-combat');
await killAll();
await until(() => window.__battles.game.mission.step === 'signal', null, 40000);
check('first fight cleared → signal tower', true);
check('XP gained from kills', await ev(() => window.__battles.game.player.xp > 0 || window.__battles.game.player.level > 1));

// ---- signal tower fight
await ev(() => window.__battles.game.debugTeleport(48, 0, 44, Math.PI));
await until(() => window.__battles.game.mission.sub === 1, null, 10000);
await wait(2500);
check('signal fight spawns sentries', await ev(() => window.__battles.game.actors.some((a) => a.type === 'sentry' && a.alive)));
await killAll();
await until(() => window.__battles.game.mission.step === 'portalUp', null, 40000);
check('signal cleared → portal step', true);

// ---- portal up the tower (real F hold/release aimed at the roof edge)
const aimInfo = await ev(() => {
  const g = window.__battles.game;
  const roof = g.city.roofOf('signal');
  const b = g.city.byName.signal;
  // stand on the street west of the tower facing its wall
  const x = b.ox - 15, z = roof.z;
  g.debugTeleport(x, 0, z, Math.PI / 2);
  g.camera.pitch = -0.6;
  return { roofY: roof.y, x, z };
});
await wait(600);
await p.keyboard.down('KeyF'); await wait(700);
// adjust pitch until the aim lands near the top of the wall
const aimOk = await ev(() => {
  const g = window.__battles.game;
  for (let i = 0; i < 80; i++) {
    g.camera.update(0.016, 0.016);
    const h = g.camera.aimHit(95);
    if (h && h.box && h.box.maxY - h.point.y < 5 && h.normal.y < 0.5) return true;
    g.camera.pitch -= 0.01;
  }
  return false;
});
await p.keyboard.up('KeyF'); await wait(800);
const portals = await ev(() => window.__battles.game.portals.pairs?.length ?? window.__battles.game.portals.list?.length ?? null);
check('aimed at roof edge', aimOk);
await S('e2e-portal');
// walk into the portal
await p.keyboard.down('KeyW'); await wait(2600); await p.keyboard.up('KeyW');
await wait(500);
const yNow = await ev(() => window.__battles.game.player.pos.y);
check('portal travel reaches the roof', yNow > aimInfo.roofY - 1, `y=${yNow.toFixed(1)} roof=${aimInfo.roofY}`);
if (yNow < aimInfo.roofY - 1) { const r = aimInfo; await ev((r) => window.__battles.game.debugTeleport(72, r.roofY, 28), r); }
// fragment pickup
await ev(() => { const g = window.__battles.game; const f = g.secrets.fragment; if (f) g.debugTeleport(f.pos.x, f.pos.y, f.pos.z + 1, Math.PI); });
await until(() => window.__battles.game.director.active || window.__battles.game.mission.step === 'breach', null, 15000);
await wait(1500);
await S('e2e-fragment');
await p.keyboard.press('Enter');
await until(() => window.__battles.game.mission.step === 'breach', null, 15000);
check('fragment → Maximum Power unlocked', await ev(() => window.__battles.game.unlocks.maxpower && window.__battles.profile.data.forms.maxpower));
check('autosave written at checkpoint', await ev(() => !!localStorage.getItem('battles.save.auto')));
// transform
await wait(500);
await p.keyboard.press('KeyT');
// the transformation animation runs in game time: poll rather than wait a fixed time
check('T transforms into Maximum Power', await until(() => window.__battles.game.player.form === 'maxpower', null, 12000).then(() => true, () => false));
await S('e2e-maxpower');
check('energy drains in Maximum Power', await ev(async () => { const pl = window.__battles.game.player; const e0 = pl.energy; await new Promise((r) => setTimeout(r, 1500)); return pl.energy < e0; }));
await p.keyboard.press('KeyT'); await wait(600);
check('T again reverts', await ev(() => window.__battles.game.player.form === 'base'));

// ---- breach waves
await ev(() => window.__battles.game.debugTeleport(48, 0, 62, Math.PI));
await until(() => window.__battles.game.mission.sub === 1, null, 10000);
for (let w = 1; w <= 3; w++) {
  await until((w) => window.__battles.game.mission.wave === w, w, 20000);
  await wait(2200);
  if (w === 3) check('wave 3 has a brute', await ev(() => window.__battles.game.actors.some((a) => a.type === 'brute' && a.alive)));
  await killAll();
}
await until(() => window.__battles.game.mission.step === 'toPlaza', null, 60000);
check('breach closed → plaza', true);
await S('e2e-breach-done');

// ---- destruction persists in the save
await ev(() => { const g = window.__battles.game; g.city.damageSphere(g.city.roofOf('anchorS').setY(6), 6, 600); });
await wait(1500);
const destroyed = await ev(() => window.__battles.game.city.destroyedCount);
check('buildings can be destroyed', destroyed > 0, `${destroyed} sections`);

// ---- boss
await ev(() => window.__battles.game.debugTeleport(0, 0, 28, Math.PI));
await until(() => window.__battles.game.director.active, null, 15000);
await wait(5000);
await S('e2e-boss-intro');
await p.keyboard.press('Enter');
await until(() => window.__battles.game.mission.step === 'boss', null, 15000);
check('boss intro → fight', await ev(() => !!window.__battles.game.boss?.alive && window.__battles.game.bossFight));
await wait(4000);
await S('e2e-boss-p1');
check('player still alive after a few seconds of phase I', await ev(() => window.__battles.game.player.alive));
// phase 2
await ev(() => { const g = window.__battles.game; g.debugDamage(g.boss, 2000); });
await until(() => window.__battles.game.director.active, null, 10000);
await wait(1500);
await p.keyboard.press('Enter');
await until(() => !window.__battles.game.director.active, null, 10000);
check('phase II: boss shielded with 3 anchors', await ev(() => { const g = window.__battles.game; return g.boss.phase === 2 && g.boss.shielded && g.actors.filter((a) => a.isAnchor && a.alive).length === 3; }));
check('shield blocks damage', await ev(() => { const g = window.__battles.game; const h = g.boss.hp; g.debugDamage(g.boss, 100); return g.boss.hp === h; }));
await wait(1500);
await S('e2e-boss-p2');
await ev(() => { const g = window.__battles.game; for (const a of g.actors.filter((x) => x.isAnchor && x.alive)) g.debugDamage(a, 999); });
await wait(800);
check('anchors destroyed → shield down', await ev(() => !window.__battles.game.boss.shielded));
// phase 3
await ev(() => { const g = window.__battles.game; g.boss.vulnMul = 1; g.debugDamage(g.boss, 2000); });
await until(() => window.__battles.game.director.active, null, 10000);
await wait(2500);
await S('e2e-boss-p3-cine');
await p.keyboard.press('Enter');
await until(() => !window.__battles.game.director.active, null, 10000);
check('phase III: enraged + rift sky', await ev(() => { const g = window.__battles.game; return g.boss.phase === 3 && g.boss.enraged && g.atmo.riftTarget === 1; }));
await wait(2500);
await S('e2e-boss-p3');
// player death → reload at checkpoint
// record the boss's health at the instant of respawn (Isaiah may hit him a moment later)
await ev(() => { const g = window.__battles.game; const orig = g.respawnPlayer.bind(g); g.respawnPlayer = () => { orig(); window.__respawnBoss = { hp: g.boss?.hp, maxHp: g.boss?.maxHp, phase: g.boss?.phase }; }; });
await ev(() => { const g = window.__battles.game; g.player.invuln = false; g.player.iframes = 0; g.player.hp = 1; g.player.receive({ dmg: 50, dir: g.player.forward, attacker: g.boss, poise: 50 }); });
await wait(300);
check('player death shows reality reload', await ev(() => document.getElementById('reload').classList.contains('on')));
await until(() => window.__battles.game.player.alive, null, 15000);
{
  const r = await ev(() => window.__respawnBoss);
  check('respawn at checkpoint; boss resets to phase start', !!r && r.phase === 3 && r.hp >= Math.ceil(r.maxHp * 0.33), JSON.stringify(r));
}
// defeat
await ev(() => { const g = window.__battles.game; g.boss.stunT = 0; g.debugDamage(g.boss, 99999); });
await until(() => window.__battles.game.director.active, null, 10000);
await wait(5000);
await S('e2e-boss-defeat');
await p.keyboard.press('Enter');
await until(() => window.__battles.state === 'modal', null, 15000);
check('boss defeated → chapter complete card', await ev(() => window.__battles.profile.data.chapter1Complete && window.__battles.game.mission.step === 'complete'));
await S('e2e-endcard');
check('chapter 1 card offers Chapter 2', await ev(() => /Chapter 2/.test(document.querySelector('.modal:not(#pause) [data-i="0"]')?.textContent || '')));
await p.click('.modal:not(#pause) [data-i="1"]');
await wait(500);
check('keep exploring returns to play', await ev(() => window.__battles.state === 'playing'));

// ---- pause, save to slot 1, quit, continue
console.log('canSave:', JSON.stringify(await ev(() => window.__battles.game.canSave())));
for (let i = 0; i < 40 && !(await ev(() => window.__battles.game.canSave().ok)); i++) { await killAll(); await wait(500); }
check('saving allowed once the area is calm', await ev(() => window.__battles.game.canSave().ok));
await ev(() => window.__battles.pause());
await wait(300);
check('pause menu opens', await ev(() => window.__battles.state === 'paused' && !document.getElementById('pause').classList.contains('hidden')));
await p.click('#pause [data-p=save]'); await wait(300);
await p.click('#pause [data-s=slot1]'); await wait(300);
check('manual save to slot 1', await ev(() => !!localStorage.getItem('battles.save.slot1')));
await S('e2e-pause-save');
await p.click('#pause [data-p=quit]'); await wait(200);
await p.click('#pause [data-y]'); await wait(800);
check('quit to menu', await ev(() => window.__battles.state === 'menu'));
check('Continue enabled', await ev(() => !document.querySelector('[data-id=continue]').disabled));
await p.click('[data-id=continue]');
await until(() => window.__battles.state === 'playing');
await wait(1000);
check('continue restores chapter state + destruction', await ev(() => { const g = window.__battles.game; return g.mission.step === 'complete' && g.unlocks.maxpower && g.city.destroyedCount === 0 && g.city.serialize().replace(/A/g, '').length > 2; }));
await ev(() => window.__battles.toMenu());
await wait(500);

// ---- sandbox
await p.click('[data-id=sandbox]'); await wait(300);
await p.click('#screen [data-act=go]');
await until(() => window.__battles.state === 'playing');
await wait(3000);
check('sandbox spawns enemies', await ev(() => window.__battles.game.mode === 'sandbox' && window.__battles.game.enemiesAlive() > 0));
await S('e2e-sandbox');
await ev(() => window.__battles.toMenu()); await wait(500);

// ---- free roam
await p.click('[data-id=multiverse]'); await wait(300);
await p.click('#screen [data-t]');
await until(() => window.__battles.state === 'playing');
await wait(1500);
check('free roam starts', await ev(() => window.__battles.game.mode === 'freeroam' && !window.__battles.game.mission));
await S('e2e-freeroam');

const fps = await ev(() => window.__battles.engine.fps);
console.log(`\nfps (software renderer): ${fps.toFixed(1)}`);
console.log(`${results.filter((r) => r.ok).length}/${results.length} checks passed`);
console.log('ERRORS:', errors.length ? '\n' + [...new Set(errors)].slice(0, 20).join('\n') : 'none');
await b.close();
process.exit(results.every((r) => r.ok) && !errors.length ? 0 : 1);
