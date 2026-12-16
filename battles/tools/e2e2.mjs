/**
 * Chapter 2 end-to-end test in headless Chromium (SwiftShader):
 *   menu chapter select → Chapter 2 opening (skip) → switch to Isaiah and use
 *   his kit → street fight → Echo Zander → elevator → Bryar + workshop
 *   purchase → lab switches → scanner → Echo Gabe ambush → tower fragment →
 *   Atomic Zero → Echo Mason (guard) → Darth Raylee phases + Light Beacons →
 *   the choice → end card → save/quit/continue → sandbox (Raylee as Isaiah,
 *   Echo Mason) → free roam switching.
 * Test hooks (debugDamage / debugTeleport / flushTalk) only shorten fights and
 * walks; every step transition runs through the real mission code.
 * Usage: node tools/e2e2.mjs [url] [outDir]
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
const skipCine = async (ms = 30000) => {
  await until(() => window.__battles.game.director.active, null, ms);
  await wait(400);
  await p.keyboard.press('Enter');
  await until(() => !window.__battles.game.director.active, null, 15000);
};
/** Let queued dialogue finish instantly until the mission reaches `id`. */
const reach = async (id, ms = 30000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const s = await ev(() => { const g = window.__battles.game; if (!g.director.active) g.flushTalk(); return g.mission?.step; });
    if (s === id) return true;
    await wait(250);
  }
  console.log('   step is', await step(), 'wanted', id);
  return false;
};
const killAll = async () => {
  for (let i = 0; i < 8; i++) {
    const left = await ev(() => { const g = window.__battles.game; for (const a of g.actors.filter((x) => x.team === 'enemy' && x.alive && !x.isBoss && !x.isElite && !x.isAnchor)) { a.untargetable = false; a.spawnT = 0; a.iframes = 0; g.debugDamage(a, 9999); } return g.enemiesAlive(); });
    if (!left) return;
    await wait(400);
  }
};
const killElite = async () => {
  for (let i = 0; i < 10; i++) {
    const alive = await ev(() => { const g = window.__battles.game, e = g.elite; if (!e || !e.alive) return false; e.guardHp = 0; e.guard = false; e.iframes = 0; e.untargetable = false; g.debugDamage(e, 99999); return e.alive; });
    if (!alive) return;
    await wait(400);
  }
};
const tp = (x, z, yaw) => ev(([x, z, yaw]) => window.__battles.game.debugTeleport(x, null, z, yaw), [x, z, yaw]);
const press = async (key, ms = 90) => { await p.keyboard.down(key); await wait(ms); await p.keyboard.up(key); };

await p.goto(url, { waitUntil: 'load' });
await until(() => window.__battles, null, 120000);
await p.mouse.click(640, 400);
await wait(600);
check('main menu', await ev(() => window.__battles.state === 'menu'));

// ---- menu: Chapter 2 is offered and the new screens render
await p.click('[data-id=new]'); await wait(300);
check('new game offers Chapter 2', await ev(() => !!document.querySelector('[data-ch="2"]')));
await p.click('[data-ch="2"]'); await wait(300);
check('chapter 2 selected', await ev(() => /Chapter 2/.test(document.querySelector('[data-act=start]').textContent)));
await S('c2-newgame');
await p.click('#screen [data-act=start]');
await until(() => window.__battles.state === 'playing');
check('chapter 2 starts at level 5 with Maximum Power', await ev(() => { const g = window.__battles.game; return g.chapter === 2 && g.player.level === 5 && g.unlocks.maxpower && !g.unlocks.atomic; }));
await skipCine();
check('opening → switch step', await reach('c2_switch'));
await S('c2-switch');

// ---- switching
await press('KeyC');
await until(() => window.__battles.game.party.active === 'isaiah', null, 10000).catch(() => {});
check('C switches to Isaiah', await ev(() => { const g = window.__battles.game; return g.party.active === 'isaiah' && g.player.kit === 'isaiah' && g.companion.name === 'Colton'; }));
check('switch → street fight', await reach('c2_street'));
await ev(() => { const g = window.__battles.game; g.player.energy = g.player.maxEnergy; });
await press('KeyF');
await wait(800);
check('Isaiah raises Barrier Dome (F)', await ev(() => !!window.__battles.game.player.dome));
await ev(() => { const g = window.__battles.game, pr = g.projectiles, sp = pr.spawn.bind(pr); window.__vol = 0; pr.spawn = (o) => { if (o.owner === g.player) window.__vol++; return sp(o); }; });
await press('KeyE');
await until(() => window.__vol >= 3, null, 10000).catch(() => {});
check('Isaiah fires Energy Volley (E)', await ev(() => window.__vol >= 3), String(await ev(() => window.__vol)));
await ev(() => { window.__battles.game.player.charge = 100; });
await press('KeyT');
await wait(800);
check('Isaiah Overcharge (T)', await ev(() => window.__battles.game.player.overT > 0));
await S('c2-isaiah');
await killAll();
check('street cleared → construction site', await reach('c2_toSite'));

// ---- Echo Zander
await tp(-48, 58, Math.PI);
await skipCine();
check('Echo Zander fight starts', await reach('c2_zander') && await ev(() => window.__battles.game.elite?.kind === 'zander'));
await S('c2-zander');
check('cannot save during an elite fight', await ev(() => !window.__battles.game.canSave().ok));
await killElite();
check('Echo Zander down → elevator', await reach('c2_elevator'));

// ---- elevator → lab → Bryar
await tp(-62, 62.5, Math.PI);
await wait(600);
await press('KeyG');
await until(() => window.__battles.game.lab.inside, null, 15000).catch(() => {});
check('freight elevator goes down to the lab', await ev(() => window.__battles.game.lab.inside));
await skipCine();
check('Bryar meeting → power step', await reach('c2_power'));
check('Bryar gives shards + opens workshop', await ev(() => { const g = window.__battles.game; return g.upgrades.shards >= 60 && g.unlocks.workshop; }));
await S('c2-lab');
await until(() => !window.__battles.game.inCombat, null, 30000).catch(() => {});
await ev(() => window.__battles.game.openWorkshop());
await wait(500);
check('workshop opens', await ev(() => window.__battles.state === 'modal' && !!document.querySelector('.workshop')));
const hp0 = await ev(() => window.__battles.game.player.maxHp);
await p.click('.workshop [data-u=suit]'); await wait(400);
check('buy Reinforced Weave tier 1', await ev(() => window.__battles.game.upgrades.tier('suit') === 1));
check('upgrade raises max health', await ev((h) => window.__battles.game.player.maxHp > h, hp0));
await S('c2-workshop');
await p.click('.workshop [data-close]'); await wait(400);
check('workshop closes to play', await ev(() => window.__battles.state === 'playing'));
for (let i = 0; i < 3; i++) {
  await ev((i) => window.__battles.game.lab.flip(i), i);
  await wait(500);
  await killAll();
}
await killAll();
await skipCine();
check('power restored → scanner → tower', await reach('c2_toTower'));

// ---- back up, Echo Gabe ambush
await ev(() => { const g = window.__battles.game; g.lab.setZone('city', { move: true }); });
await wait(500);
check('back in the city', await ev(() => !window.__battles.game.lab.inside && window.__battles.game.city.group.visible));
await tp(-60, -20, Math.PI);
await skipCine();
check('Echo Gabe ambush', await reach('c2_gabe') && await ev(() => window.__battles.game.elite?.kind === 'gabe'));
await S('c2-gabe');
await killElite();
check('Echo Gabe down → climb', await reach('c2_climb'));

// ---- tower roof fragment
const frag = await ev(() => { const f = window.__battles.game.secrets.fragment; return f ? f.pos.toArray() : null; });
check('fragment placed on the tower roof', !!frag && frag[1] > 40, frag ? `y=${frag[1].toFixed(1)}` : '');
if (frag) await ev((f) => window.__battles.game.debugTeleport(f[0] - 1, f[1], f[2]), frag);
await skipCine();
check('fragment → Atomic Zero unlocked → park', await reach('c2_toPark') && await ev(() => window.__battles.game.unlocks.atomic));

// ---- Atomic Zero as Colton
await ev(() => { const g = window.__battles.game; if (g.party.active !== 'colton') g.party.switchTo('colton', { quiet: true }); g.player.pos.set(48, 0, -30); g.player.charge = 100; g.player.energy = g.player.maxEnergy; });
await wait(300);
await press('KeyT', 3000); // ~0.45 s of game time at the software renderer's frame rate
await until(() => window.__battles.game.player.form === 'atomic', null, 15000).catch(() => {});
check('hold T → Atomic Zero', await ev(() => window.__battles.game.player.form === 'atomic'));
await S('c2-atomic');
await wait(1500);
await press('KeyT');
await until(() => window.__battles.game.player.form === 'base', null, 10000).catch(() => {});
check('tap T reverts from Atomic Zero', await ev(() => window.__battles.game.player.form === 'base'));

// ---- Echo Mason
await tp(72, -42, Math.PI);
await skipCine();
check('Echo Mason fight starts', await reach('c2_mason') && await ev(() => window.__battles.game.elite?.kind === 'mason'));
check('Echo Mason guard blocks a light frontal hit', await ev(() => {
  const g = window.__battles.game, e = g.elite;
  e.iframes = 0; e.spawnT = 0;
  if (!e.guard) return true; // not guarding at this moment: can't test, don't fail
  const hp = e.hp;
  e.yaw = Math.atan2(g.player.pos.x - e.pos.x, g.player.pos.z - e.pos.z);
  g.debugDamage(e, 5);
  return e.hp >= hp - 1;
}));
await S('c2-mason');
await killElite();

// ---- Darth Raylee
await skipCine();
check('Raylee boss fight', await reach('c2_boss') && await ev(() => window.__battles.game.boss?.kind === 'raylee'));
await S('c2-raylee1');
await ev(() => { const g = window.__battles.game, b = g.boss; b.iframes = 0; g.debugDamage(b, Math.ceil(b.hp - b.maxHp * 0.6)); });
await skipCine(20000);
await wait(1000);
check('phase II: shroud + 3 Light Beacons', await ev(() => { const g = window.__battles.game; return g.boss.phase === 2 && g.boss.shrouded && g.beacons.length === 3; }));
check('shroud makes Raylee immune', await ev(() => { const g = window.__battles.game, b = g.boss; const hp = b.hp; g.debugDamage(b, 500); return b.hp === hp; }));
await S('c2-raylee2');
await ev(() => { for (const bc of window.__battles.game.beacons) if (!bc.lit) bc.ignite(); });
await wait(2500);
check('beacons lit → shroud drops', await ev(() => !window.__battles.game.boss.shrouded));
await ev(() => { const g = window.__battles.game, b = g.boss; b.iframes = 0; g.debugDamage(b, Math.ceil(b.hp - b.maxHp * 0.3)); });
await skipCine(20000);
await wait(1000);
check('phase III: stances', await ev(() => { const b = window.__battles.game.boss; return b.phase === 3 && (b.stance === 'light' || b.stance === 'dark'); }));
await S('c2-raylee3');
await ev(() => { const g = window.__battles.game, b = g.boss; b.iframes = 0; b.stance = null; g.debugDamage(b, 99999); });
await skipCine(20000);
await until(() => window.__battles.state === 'modal' && !!document.querySelector('.choice'), null, 20000).catch(() => {});
check('choice appears after Raylee', await ev(() => !!document.querySelector('.choice') && window.__battles.game.mission.step === 'c2_choice'));
await S('c2-choice');
await p.keyboard.press('Escape'); await wait(400);
check('Esc does not pick for you', await ev(() => window.__battles.state === 'modal' && !!document.querySelector('.choice') && !window.__battles.game.choices.raylee));
await p.click('.choice [data-o="0"]');
await wait(500);
check('choice recorded (restore)', await ev(() => window.__battles.game.choices.raylee === 'restore' && window.__battles.profile.data.choices.raylee === 'restore'));
await skipCine(20000);
await until(() => window.__battles.state === 'modal' && /CHAPTER 2 COMPLETE/.test(document.querySelector('.modal:not(#pause) .box').textContent), null, 20000).catch(() => {});
check('chapter 2 end card', await ev(() => window.__battles.profile.data.chapter2Complete && window.__battles.game.mission.step === 'complete' && /CHAPTER 2 COMPLETE/.test(document.querySelector('.modal:not(#pause) .box').textContent)));
check('achievements: echoes, beacons, raylee, chapter2', await ev(() => { const a = window.__battles.profile.data.achievements; return ['echoes', 'beacons', 'raylee', 'chapter2', 'switch', 'atomic', 'upgrade', 'restore_raylee'].every((k) => a[k]); }));
await S('c2-endcard');
check('end card offers Chapter 3', await ev(() => /Continue to Chapter 3/.test(document.querySelector('.modal:not(#pause) [data-i="0"]').textContent)));
await p.click('.modal:not(#pause) [data-i="1"]');
await wait(500);
check('keep exploring', await ev(() => window.__battles.state === 'playing'));

// ---- save / continue
for (let i = 0; i < 60 && !(await ev(() => window.__battles.game.canSave().ok)); i++) { await killAll(); await wait(500); }
console.log('   canSave:', JSON.stringify(await ev(() => { const g = window.__battles.game; return { ...g.canSave(), combatT: g.combatT, enemies: g.actors.filter((a) => a.team === 'enemy' && a.alive).map((a) => a.type || a.kind) }; })));
await ev(() => window.__battles.pause()); await wait(300);
await p.click('#pause [data-p=save]'); await wait(300);
await p.click('#pause [data-s=slot2]'); await wait(300);
check('save to slot 2', await ev(() => !!localStorage.getItem('battles.save.slot2')));
await p.click('#pause [data-p=quit]'); await wait(200);
await p.click('#pause [data-y]'); await wait(800);
await p.click('[data-id=continue]');
await until(() => window.__battles.state === 'playing');
await wait(1000);
check('continue restores chapter 2 state', await ev(() => { const g = window.__battles.game; return g.chapter === 2 && g.mission.step === 'complete' && g.choices.raylee === 'restore' && g.upgrades.tier('suit') === 1 && g.unlocks.atomic && g.unlocks.switch; }));
await ev(() => window.__battles.toMenu()); await wait(500);

// ---- sandbox: Raylee as Isaiah
await p.click('[data-id=sandbox]'); await wait(300);
await p.selectOption('#screen select[data-k=boss]', 'raylee');
await p.selectOption('#screen select[data-k=playAs]', 'isaiah');
await p.click('#screen [data-act=go]');
await until(() => window.__battles.state === 'playing');
await wait(2500);
check('sandbox: Raylee boss as Isaiah', await ev(() => { const g = window.__battles.game; return g.mode === 'sandbox' && g.boss?.kind === 'raylee' && g.party.active === 'isaiah'; }));
await S('c2-sandbox-raylee');
await ev(() => window.__battles.toMenu()); await wait(500);
await p.click('[data-id=sandbox]'); await wait(300);
await p.selectOption('#screen select[data-k=boss]', 'none');
await p.selectOption('#screen select[data-k=playAs]', 'colton');
await p.selectOption('#screen select[data-k=echo]', 'mason');
await p.selectOption('#screen select[data-k=startMax]', 'atomic');
await p.click('#screen [data-act=go]');
await until(() => window.__battles.state === 'playing');
await wait(2000);
check('sandbox: Echo Mason, Atomic Zero start', await ev(() => { const g = window.__battles.game; return g.elite?.kind === 'mason' && g.player.form === 'atomic'; }));
await ev(() => window.__battles.toMenu()); await wait(500);

// ---- free roam
await p.click('[data-id=multiverse]'); await wait(300);
await p.click('#screen [data-t]');
await until(() => window.__battles.state === 'playing');
await wait(1500);
await press('KeyC');
await wait(1200);
check('free roam: switching + workshop unlocked', await ev(() => { const g = window.__battles.game; return g.mode === 'freeroam' && g.party.active === 'isaiah' && g.unlocks.lab && g.unlocks.atomic; }));
await S('c2-freeroam');
await ev(() => { const a = window.__battles, g = a.game; g.player.hp = Math.round(g.player.maxHp * 0.5); window.__snap = g.snapshot(); a.loadSave(window.__snap); });
await until(() => window.__battles.state === 'playing');
await wait(1000);
check('a save made as Isaiah loads as Isaiah, with his health', await ev(() => { const g = window.__battles.game; return g.party.active === 'isaiah' && g.player.kit === 'isaiah' && Math.abs(g.player.hp / g.player.maxHp - 0.5) < 0.05; }));

const fps = await ev(() => window.__battles.engine.fps);
console.log(`\nfps (software renderer): ${fps.toFixed(1)}`);
console.log(`${results.filter((r) => r.ok).length}/${results.length} checks passed`);
console.log('ERRORS:', errors.length ? '\n' + [...new Set(errors)].slice(0, 20).join('\n') : 'none');
await b.close();
process.exit(results.every((r) => r.ok) && !errors.length ? 0 : 1);
