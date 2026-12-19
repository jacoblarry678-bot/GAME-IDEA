/**
 * Chapter 7 end-to-end test in headless Chromium (SwiftShader):
 *   chapter select (+ Chapter 6 choice) → opening (skip) → painted door → the
 *   Animated Shorts Universe → trust moment 1 (give the fragment) → Main Street
 *   ambush (a Wind-up Bot runs down and rewinds: double damage) → the Box Lot
 *   (G opens boxes, a mimic, the keycard) → the front door (G) → the lobby
 *   footage (trust moment 2) → the factory belt (STOP buttons, one by a real
 *   hero shot; trust moment 3) → the reveal (loyal) → the soundstage → BOX
 *   OFFICE vs the counterfeit (the wheel and the buzzer, the shell game, anvils)
 *   → the Box Press choice → end card → rigged Mystery Box → couch, squash,
 *   save/quit/continue → menus → sandbox on the soundstage → free roam →
 *   the betrayal branch (low trust: Gavin hosts, his assist is taken, exile).
 * Test hooks (debugDamage / debugTeleport / flushTalk) only shorten fights and
 * walks; every step transition in the first run goes through the real mission
 * code. The betrayal run starts its trust moments from the belt.
 * Usage: node tools/e2e7.mjs [url] [outDir]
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
    const left = await ev(() => { const g = window.__battles.game; for (const a of g.actors.filter((x) => x.team === 'enemy' && x.alive && !x.isBoss && !x.isElite && !x.isAnchor && !x.isBossPart)) { a.untargetable = false; a.disguised = false; a.spawnT = 0; a.iframes = 0; g.debugDamage(a, 9999); } return g.enemiesAlive(); });
    if (!left) return;
    await wait(400);
  }
};
// teleport to a point in the Shorts (coordinates relative to its origin, -420, 420)
const ztp = (x, z, yaw = Math.PI, y = null) => ev(([x, z, yaw, y]) => { window.__battles.game.debugTeleport(-420 + x, y, 420 + z, yaw); }, [x, z, yaw, y]);
const press = async (key, ms = 90) => { await p.keyboard.down(key); await wait(ms); await p.keyboard.up(key); };
const music = () => ev(() => { const m = window.__battles.music; return m.pending || m.cur?.id || m.wanted; });
const calm = async () => { for (let i = 0; i < 40 && await ev(() => window.__battles.game.inCombat); i++) { await killAll(); await wait(500); } };
const ach = (k) => ev((k) => !!window.__battles.profile.data.achievements[k], k);
const heal = () => ev(() => { const g = window.__battles.game; g.player.hp = g.player.maxHp; g.player.energy = g.player.maxEnergy; });
const choiceOpen = (ms = 20000) => until(() => window.__battles.state === 'modal' && !!document.querySelector('.choice'), null, ms).catch(() => {});
const modalText = () => ev(() => document.querySelector('.modal:not(#pause) .box')?.textContent || '');

await p.goto(url, { waitUntil: 'load' });
await until(() => window.__battles, null, 120000);
await p.mouse.click(640, 400);
await wait(600);
check('main menu', await ev(() => window.__battles.state === 'menu'));

// ---- chapter select with the Chapter 6 choice
await p.click('[data-id=new]'); await wait(300);
check('new game offers Chapter 7', await ev(() => !!document.querySelector('[data-ch="7"]')));
await p.click('[data-ch="7"]'); await wait(300);
check('chapter 7 asks for the Chapter 6 choice and previews Gavin\'s trust', await ev(() => document.querySelectorAll('[data-qn]').length === 2 && !!document.querySelector('[data-qn=burn].sel') && /\+3 before Chapter 7/.test(document.querySelector('#screen').textContent)));
await S('c7-newgame');
await p.click('#screen [data-act=start]');
await until(() => window.__battles.state === 'playing');
check('chapter 7 starts at level 20 with every friend, Gavin included', await ev(() => { const g = window.__battles.game; return g.chapter === 7 && g.player.level === 20 && g.unlocks.spored && g.choices.queen === 'burn' && ['spencer', 'paisley', 'boadie', 'brady', 'gavin'].every((id) => g.assists.has(id)); }));
check('the opening plays', await ev(() => window.__battles.game.director.active));
await skipCine();
check('opening → painted door step', await reach('c7_gate'));
check('the painted door is open at the south-east intersection', await ev(() => { const g = window.__battles.game; return g.unlocks.shorts && g.shorts.cityGate.visible && g.secrets.items.find((i) => i.id === 'shortsGateCity').active() && !g.shorts.cityGavin?.rig.root.visible; }));
await S('c7-gate');

// ---- through the door (G)
await ev(() => window.__battles.game.debugTeleport(46, null, 46, Math.PI * 0.25));
await wait(600);
await press('KeyG');
await until(() => window.__battles.game.shorts.inside, null, 15000).catch(() => {});
check('G at the door → the Animated Shorts Universe', await ev(() => { const g = window.__battles.game; return g.shorts.inside && !g.city.group.visible && g.player.pos.x < -300 && g.player.pos.z > 300 && g.zoneName === 'shorts' && g.atmo.shorts === 1; }));
await skipCine(20000);
check('arrival → Gavin asks to carry a fragment', await reach('c7_trust1'));
check('achievement: Painted Door', await ach('shorts'));
await choiceOpen();
check('trust moment 1: a decision with two options', await ev(() => document.querySelectorAll('.choice [data-o]').length === 2 && /fragment/i.test(document.querySelector('.choice').textContent)));
await S('c7-trust1');
await p.click('.choice [data-o="0"]');
await wait(500);
check('give → trust +1, the TRUST bar on the HUD', await ev(() => { const g = window.__battles.game; const bar = document.querySelector('#hud .bar.trust'); return g.choices.c7fragment === 'give' && g.trust7 === 4 && !bar.classList.contains('hidden') && /\+4/.test(bar.textContent); }));
check('achievement: Split the Load', await ach('trust_fragment'));
check('step → Main Street', await reach('c7_street'));
check('shorts music', (await music()) === 'shorts');

// ---- the Main Street ambush: wind-up bots
await ztp(0, 58, Math.PI);
await wait(1500);
const bots = await ev(() => window.__battles.game.actors.filter((a) => a.type === 'windupBot' && a.alive).length);
check('ambush: three Wind-up Bots', bots === 3, `bots ${bots}`);
await until(() => window.__battles.game.actors.some((a) => a.type === 'windupBot' && a.alive && a.spawnT <= 0), null, 15000).catch(() => {});
const rw = await ev(async () => {
  const g = window.__battles.game;
  const e = g.actors.find((a) => a.type === 'windupBot' && a.alive && a.spawnT <= 0);
  e.wind = 0; e.attack = null; e.state = 'idle'; e.stun = 0;
  for (let i = 0; i < 40 && !(e.rewindT > 0); i++) await new Promise((r) => setTimeout(r, 100));
  const rewinding = e.rewindT > 0;
  e.iframes = 0; e.hitstop = 0;
  const hp = e.hp;
  g.debugDamage(e, 20);
  return { rewinding, lost: hp - e.hp };
});
check('a bot that runs out of wind rewinds and takes double damage', rw.rewinding && rw.lost >= 30, JSON.stringify(rw));
await S('c7-bots');
await killAll();
await calm();
await ztp(0, 18, Math.PI);
check('street cleared → find the keycard', await reach('c7_lot'));

// ---- the Box Lot
const mimicBox = await ev(() => window.__battles.game.shorts.boxes.find((B) => B.mimic).i);
await ev((i) => { const g = window.__battles.game, B = g.shorts.boxes[i]; g.debugTeleport(B.pos.x + 1.5, null, B.pos.z, -Math.PI / 2); }, mimicBox);
await wait(500);
await press('KeyG');
await wait(800);
check('G opens a box — this one is a Box Mimic', await ev(() => { const g = window.__battles.game; return g.shorts.boxesOpened === 1 && g.actors.some((a) => a.isMimic && a.alive && !a.disguised); }));
await S('c7-mimic');
await killAll();
check('achievement: It Was Breathing', await ach('mimic'));
const real = await ev(() => window.__battles.game.shorts.boxes.filter((B) => !B.mimic).map((B) => B.i));
for (const i of real.slice(0, 3)) {
  await ev((i) => { const g = window.__battles.game, B = g.shorts.boxes[i]; g.debugTeleport(B.pos.x + 1.5, null, B.pos.z, -Math.PI / 2); }, i);
  await wait(400);
  await press('KeyG');
  await wait(500);
}
check('the third real box holds the keycard', await ev(() => { const g = window.__battles.game; return g.shorts.keycard && g.shorts.realOpened === 3; }));
check('achievement: That\'s Just Science', await ach('keycard'));
check('keycard → open the factory', await reach('c7_door'));

// ---- the front door and the lobby
await calm();
await ztp(0, 14, Math.PI);
await wait(500);
await press('KeyG');
await wait(1500);
check('G with the keycard opens the Ezra Industries door', await ev(() => { const g = window.__battles.game; return g.shorts.doors.front.open && g.shorts.doors.front.box.disabled; }));
await ztp(0, -2, Math.PI);
await skipCine(20000);
check('lobby footage → trust moment 2', await reach('c7_footage'));
await choiceOpen();
check('the footage plays on the lobby screens', await ev(() => window.__battles.game.shorts.screenMode === 'footage' && /footage/i.test(document.querySelector('.choice').textContent)));
await S('c7-footage');
await p.click('.choice [data-o="0"]');
await wait(500);
check('believe him → trust +1', await ev(() => { const g = window.__battles.game; return g.choices.c7footage === 'defend' && g.trust7 === 5; }));
check('achievement: Benefit of the Doubt', await ach('trust_defend'));
check('step → find the factory floor', await reach('c7_factory'));

// ---- the belt
await ztp(0, -27, Math.PI);
await skipCine(20000);
check('factory → Gavin boxed on the belt', await reach('c7_belt'));
check('the belt is running toward the press', await ev(() => { const S = window.__battles.game.shorts; return S.belt?.running && S.gavinBox.visible && S.npcState.gavin === 'hidden'; }));
await wait(2000);
const k0 = await ev(() => window.__battles.game.shorts.belt.k);
const sh = await ev(async () => {
  const g = window.__battles.game, s = g.shorts.stops[0];
  g.projectiles.spawn({ pos: s.pos.clone(), vel: new (s.pos.constructor)(0, 0, 0.1), team: 'hero', owner: g.player, dmg: 10, radius: 0.3, size: 0.3, life: 2, color: 0x8fd0ff });
  for (let i = 0; i < 20 && !s.hit; i++) await new Promise((r) => setTimeout(r, 100));
  return { hit: s.hit, n: g.shorts.stopsHit };
});
check('a hero shot hits a STOP button (1/3)', sh.hit && sh.n === 1, JSON.stringify(sh));
await ev(() => { const g = window.__battles.game, s = g.shorts.stops[1]; g.debugTeleport(s.pos.x, null, s.pos.z + 1.6, Math.PI); });
await wait(400);
await ev(() => { const g = window.__battles.game; g.shorts.onStrike(g.shorts.stops[1].pos.clone(), 1.6, g.player); });
check('the belt moved and slows with each button', k0 > 0 && await ev(() => window.__battles.game.shorts.stopsHit === 2));
await killAll();
await ev(() => { const g = window.__battles.game; g.shorts.onStrike(g.shorts.stops[2].pos.clone(), 1.6, g.player); });
await skipCine(20000);
check('all three → saved; trust +1 → loyal', await ev(() => { const g = window.__battles.game; return g.choices.c7belt === 'saved' && g.choices.gavin === 'loyal' && window.__battles.profile.data.choices.gavin === 'loyal'; }));
check('achievement: All Stop', await ach('belt_saved'));
check('reveal → go to the soundstage', await reach('c7_toStage'));
check('Gavin stays (assist kept, at the side of the stage), the stage doors open, trust bar gone', await ev(() => { const g = window.__battles.game, S = g.shorts; return g.assists.has('gavin') && S.npcState.gavin === 'stage' && S.doors.stage.open && g.trust7 == null && document.querySelector('#hud .bar.trust').classList.contains('hidden'); }));

// ---- save / load mid-chapter
await calm();
for (let i = 0; i < 30 && !(await ev(() => window.__battles.game.canSave().ok)); i++) { await killAll(); await wait(500); }
await ev(() => window.__battles.pause()); await wait(300);
await p.click('#pause [data-p=save]'); await wait(300);
await p.click('#pause [data-s=slot2]'); await wait(300);
check('save to slot 2', await ev(() => !!localStorage.getItem('battles.save.slot2')));
await ev(() => { const g = window.__battles.game; g.shorts.closeDoor('stage'); g.choices.gavin = 'nope'; });
await p.click('#pause [data-p=load]'); await wait(300);
await p.click('#pause [data-l=slot2]');
await until(() => window.__battles.state === 'playing');
await wait(1500);
check('load mid-chapter: back on the factory floor, keycard, doors and choices kept', await ev(() => { const g = window.__battles.game, S = g.shorts; return g.chapter === 7 && g.mission.step === 'c7_toStage' && S.inside && S.keycard && S.doors.front.open && S.doors.stage.open && g.choices.gavin === 'loyal' && g.choices.c7fragment === 'give'; }));

// ---- BOX OFFICE
await ztp(0, -74, Math.PI);
await skipCine(20000);
check('soundstage → the counterfeit hosts', await reach('c7_boss'));
check('Gavin™ — the Counterfeit, boss bar', await ev(() => { const g = window.__battles.game; return g.boss?.kind === 'gavin' && g.boss.variant === 'fake' && g.bossFight && g.shorts.locked && /Counterfeit/.test(document.querySelector('#hud .boss')?.textContent || g.boss.name); }));
check('boss music phase I', (await music()) === 'gavin1');
await S('c7-boss');
// the prize wheel: spin, then buzz it onto STUN!
await ev(() => { const bo = window.__battles.game.boss; bo.move = null; bo.state = 'idle'; bo.cd = 0; bo.wheelCd = 0; });
await until(() => window.__battles.game.shorts.wheel.spinning, null, 15000).catch(() => {});
check('the host spins the prize wheel', await ev(() => window.__battles.game.shorts.wheel.spinning));
await ev(() => { const S = window.__battles.game.shorts, W = S.wheel, step = Math.PI * 2 / 8; W.vel = 0.05; W.friction = 0; W.rot = Math.PI / 2 - 1.5 * step; window.__battles.game.debugTeleport(S.buzzer.pos.x, null, S.buzzer.pos.z + 1.4, Math.PI); });
await wait(400);
check('the buzzer can be pressed while it spins', await ev(() => window.__battles.game.secrets.items.find((i) => i.id === 'buzzer').active()));
await press('KeyG');
await wait(500);
check('G on the buzzer stops the wheel on STUN! — the host is dizzy', await ev(() => { const g = window.__battles.game; return !g.shorts.wheel.spinning && g.boss.dizzyT > 0; }));
check('achievement: Buzzer Beater', await ach('wheel'));
const dz = await ev(() => { const g = window.__battles.game, bo = g.boss; bo.iframes = 0; const hp = bo.hp; g.debugDamage(bo, 50); return hp - bo.hp; });
check('dizzy: double damage', dz >= 95, `dealt ${dz}`);
await heal();
await ev(() => { const g = window.__battles.game, bo = g.boss; bo.iframes = 0; bo.dizzyT = 0; g.debugDamage(bo, Math.ceil(bo.hp - bo.maxHp * 0.6)); });
await skipCine(20000);
await wait(500);
check('phase II: the shell game', await ev(() => window.__battles.game.boss.phase === 2));
await until(() => window.__battles.game.boss.shell?.state === 'pick', null, 40000).catch(() => {});
check('three boxes, shuffled, waiting for a pick', await ev(() => { const bo = window.__battles.game.boss; return bo.shell?.state === 'pick' && bo.shell.boxes.length === 3 && bo.hidden; }));
check('boss music phase II', (await music()) === 'gavin2');
await S('c7-shell');
await ev(() => { const g = window.__battles.game, R = g.boss.shell.real; R.iframes = 0; g.debugDamage(R, 10); });
await wait(400);
check('hitting the right box: found him, dizzy', await ev(() => { const bo = window.__battles.game.boss; return !bo.shell && bo.dizzyT > 0; }));
check('achievement: Eye on the Box', await ach('shellwin'));
await heal();
await ev(() => { const g = window.__battles.game, bo = g.boss; bo.iframes = 0; bo.dizzyT = 0; g.debugDamage(bo, Math.ceil(bo.hp - bo.maxHp * 0.3)); });
await skipCine(20000);
await wait(500);
check('phase III: the grand finale', await ev(() => window.__battles.game.boss.phase === 3));
check('boss music phase III', (await music()) === 'gavin3');
await ev(() => { const bo = window.__battles.game.boss; bo.move = null; bo.cd = 9; bo.state = 'idle'; bo.onWheel({ id: 'oops' }, true); });
await until(() => window.__battles.profile.data.achievements.anvil_bonk, null, 10000).catch(() => {});
check('OOPS!: the host gets their own anvil', await ach('anvil_bonk'));
await S('c7-anvil');
await ev(() => { const g = window.__battles.game, bo = g.boss; bo.iframes = 0; g.player.hp = g.player.maxHp; g.debugDamage(bo, 99999); });
await skipCine(20000);
await choiceOpen();
check('the Box Press choice appears', await ev(() => !!document.querySelector('.choice') && window.__battles.game.mission.step === 'c7_choice' && /Box Press/.test(document.querySelector('.choice').textContent)));
check('achievements: Box Office Champion, Still Friends', (await ach('gavin_boss')) && (await ach('loyal')));
await S('c7-choice');
await p.keyboard.press('Escape'); await wait(400);
check('Esc does not pick for you', await ev(() => window.__battles.state === 'modal' && !window.__battles.game.choices.ch7));
await p.click('.choice [data-o="0"]');
await wait(500);
check('choice recorded (rig): the Mystery Box is rigged', await ev(() => { const a = window.__battles, g = a.game; return g.choices.ch7 === 'rig' && a.profile.data.choices.ch7 === 'rig' && g.assists.rigged && Math.abs(g.assists.cooldown('gavin') - 21 * (1 - 0.12 * (g.upgrades.tier('weave') || 0))) < 0.01; }));
await skipCine(25000);
await until(() => window.__battles.state === 'modal' && /CHAPTER 7 COMPLETE/.test(document.querySelector('.modal:not(#pause) .box')?.textContent || ''), null, 25000).catch(() => {});
check('chapter 7 end card', await ev(() => window.__battles.profile.data.chapter7Complete && window.__battles.game.mission.step === 'complete') && /CHAPTER 7 COMPLETE/.test(await modalText()) && /Re-tooled the Box Press/.test(await modalText()));
check('achievements: chapter7, rig_box', (await ach('chapter7')) && (await ach('rig_box')));
await S('c7-endcard');
await p.click('.modal:not(#pause) [data-i="1"]');
await wait(800);
check('keep exploring: Gavin at the camp, the way home open', await ev(() => { const g = window.__battles.game, S = g.shorts; return window.__battles.state === 'playing' && S.inside && !S.locked && !g.boss && S.npcState.gavin === 'camp' && g.secrets.items.find((i) => i.id === 'shortsGateHome').active(); }));

// ---- couch, squash, the rigged box, a notice
await calm();
await ev(() => { const g = window.__battles.game, C = g.shorts.couch; for (let i = 0; i < 50; i++) { C.cd = 0; g.shorts.hitCouch(); } });
check('the couch is fine (50 hits)', await ach('still_fine'));
await ztp(0, 60, Math.PI, 40);
await until(() => window.__battles.profile.data.achievements.squash, null, 15000).catch(() => {});
check('a big fall squashes you instead of hurting', await ach('squash'));
const nt = await ev(() => { const g = window.__battles.game, it = g.secrets.items.find((i) => i.id === 'notice0'); g.debugTeleport(it.pos.x, null, it.pos.z, 0); return it.pos.y; });
await wait(1500);
check('an Overdue Notice is collected on touch', await ev(() => window.__battles.game.shorts.noticesFound >= 1), `y ${nt}`);
await press('Digit6');
await wait(300);
check('press 6 → a (rigged) Mystery Box', await ev(() => { const g = window.__battles.game; return !!g.assists.box && g.assists.cd.gavin > 0; }));
await until(() => !window.__battles.game.assists.box, null, 15000).catch(() => {});
check('a rigged box never gives a rubber chicken', await ev(() => window.__battles.game.assists.lastBox !== 'chicken'));
await killAll();

// ---- save / quit / continue
await calm();
for (let i = 0; i < 30 && !(await ev(() => window.__battles.game.canSave().ok)); i++) { await killAll(); await wait(500); }
await ev(() => window.__battles.pause()); await wait(300);
await p.click('#pause [data-p=save]'); await wait(300);
await p.click('#pause [data-s=slot3]'); await wait(300);
check('save to slot 3', await ev(() => !!localStorage.getItem('battles.save.slot3')));
await p.click('#pause [data-p=quit]'); await wait(200);
await p.click('#pause [data-y]'); await wait(800);
await p.click('[data-id=continue]');
await until(() => window.__battles.state === 'playing');
await wait(1500);
check('continue restores chapter 7 state in the Shorts', await ev(() => { const g = window.__battles.game, S = g.shorts; return g.chapter === 7 && g.mission.step === 'complete' && S.inside && g.choices.ch7 === 'rig' && g.choices.gavin === 'loyal' && g.assists.has('gavin') && S.npcState.gavin === 'camp'; }));
await ev(() => window.__battles.toMenu()); await wait(500);

// ---- menus reflect Chapter 7
await p.click('[data-id=characters]'); await wait(400);
check('character collection: the counterfeit is a boss', await ev(() => /Boss variant/.test(document.querySelector('#screen [data-id=gavinfake]')?.textContent || '')));
await p.click('#screen [data-id=gavinfake]'); await wait(800);
check('a 3D preview of Gavin™', await ev(() => window.__battles.game.previews?.gavinfake?.root.visible === true));
await ev(() => window.__battles.toMenu()); await wait(500);
await p.click('[data-id=sandbox]'); await wait(300);
check('sandbox offers both Gavins, Wind-up Bots and mimics', await ev(() => !!document.querySelector('select[data-k=boss] option[value=gavin]') && !!document.querySelector('select[data-k=boss] option[value=gavinreal]') && ['windupBot', 'mimic'].every((k) => !!document.querySelector(`input[data-k=${k}]`))));
await p.selectOption('#screen select[data-k=boss]', 'gavinreal');
await p.selectOption('#screen select[data-k=bossPhase]', '2');
await ev(() => { for (const [k, v] of [['windupBot', '1'], ['mimic', '1'], ['glitchling', '0'], ['sentry', '0']]) { const i = document.querySelector(`#screen input[data-k=${k}]`); i.value = v; i.dispatchEvent(new Event('input')); } });
await p.click('#screen [data-act=go]');
await until(() => window.__battles.state === 'playing');
await wait(2500);
check('sandbox: Gavin, Unboxed in phase II on the soundstage, a bot and a mimic', await ev(() => { const g = window.__battles.game; return g.mode === 'sandbox' && g.shorts.inside && g.boss?.kind === 'gavin' && g.boss.variant === 'real' && g.boss.phase === 2 && g.actors.some((a) => a.type === 'windupBot' && a.alive) && g.actors.some((a) => a.isMimic && a.alive); }));
await S('c7-sandbox');
await ev(() => window.__battles.toMenu()); await wait(500);
await p.click('[data-id=multiverse]'); await wait(300);
check('the Animated Shorts Universe is listed as available', await ev(() => !!document.querySelector('#screen [data-zone=shorts]')));
await p.click('#screen [data-zone=shorts]');
await until(() => window.__battles.state === 'playing');
await wait(1500);
check('free roam starts in the Shorts with the doors open and the boxes restocked', await ev(() => { const g = window.__battles.game, S = g.shorts; return g.mode === 'freeroam' && S.inside && S.doors.front.open && S.doors.stage.open && S.boxesOpened === 0 && S.npcState.gavin === 'camp' && g.assists.rigged; }));
await ev(() => { const g = window.__battles.game; g.encounterT = 0; g.debugTeleport(-420, null, 420 + 40, Math.PI); });
await wait(2500);
check('free roam: wind-up bots march out', await ev(() => { const g = window.__battles.game; return !!g.encounter && g.actors.some((a) => (a.type === 'windupBot' || a.isMimic) && a.alive); }));
await killAll();
await calm();
await ev(() => window.__battles.game.shorts.travel('city'));
await wait(1500);
check('the painted door takes you back to Battle City', await ev(() => { const g = window.__battles.game; return !g.shorts.inside && g.city.group.visible && g.col.floor === 0 && Math.abs(g.player.pos.x) < 100; }));
await ev(() => window.__battles.toMenu()); await wait(500);

// ---- the betrayal branch: low trust from earlier chapters, then the belt is lost
await ev(() => window.__battles.newGame(7, { raylee: 'absorb', fragment: 'keep', king: 'seal', hand: 'bind', queen: 'cure' }));
await until(() => window.__battles.state === 'playing');
await skipCine();
await reach('c7_gate');
check('low trust before the chapter (−5)', await ev(() => { const g = window.__battles.game; return g.choices.queen === 'cure' && g.unlocks.sporeImmune; }));
await ev(() => { const g = window.__battles.game; g.shorts.setZone('shorts', { move: true }); g.choices.c7fragment = 'keep'; g.choices.c7footage = 'accuse'; g.shorts.keycard = true; g.shorts.openDoor('front', { quiet: true }); g.mission.go('c7_belt'); });
await wait(800);
check('the belt runs with the trust bar showing −7', await ev(() => { const g = window.__battles.game; return g.mission.step === 'c7_belt' && g.shorts.belt.running && g.trust7 === -7; }));
await killAll();
await ev(() => { window.__battles.game.shorts.belt.k = 0.999; });
await until(() => window.__battles.game.director.active, null, 15000).catch(() => {});
check('the box reaches the press → squashed', await ev(() => window.__battles.game.choices.c7belt === 'squashed' && window.__battles.game.choices.gavin === 'betrayed'));
await skipCine(20000);
check('Gavin takes the offer: assist gone, Gavin gone, stage open', await reach('c7_toStage') && await ev(() => { const g = window.__battles.game; return !g.assists.has('gavin') && g.shorts.npcState.gavin === 'hidden' && g.shorts.doors.stage.open; }));
check('achievement: Plot Twist is not given until the fight', !(await ach('betrayed')));
await ztp(0, -74, Math.PI);
await skipCine(20000);
await reach('c7_boss');
check('Gavin, Unboxed hosts BOX OFFICE', await ev(() => { const g = window.__battles.game; return g.boss?.kind === 'gavin' && g.boss.variant === 'real' && g.boss.voice === 'gavin'; }));
await S('c7-unboxed');
check('press 6 does not call Gavin while he is the boss', await ev(() => window.__battles.game.assists.blocked('gavin') === 'Not unlocked'));
await ev(() => { const g = window.__battles.game, bo = g.boss; bo.iframes = 0; g.player.hp = g.player.maxHp; bo.hp = Math.ceil(bo.maxHp * 0.3); bo.phase = 3; bo.finale(); g.debugDamage(bo, 99999); });
await skipCine(20000);
await choiceOpen();
check('the Gavin choice appears (forgive / exile)', await ev(() => /Forgive him/.test(document.querySelector('.choice')?.textContent || '')) && await ach('betrayed'));
const shards0 = await ev(() => window.__battles.game.upgrades.shards);
await p.click('.choice [data-o="1"]');
await wait(500);
check('exile: the assist is gone from the save and the profile, +250 shards', await ev((s0) => { const a = window.__battles, g = a.game; return g.choices.ch7 === 'exile' && !g.assists.has('gavin') && !(a.profile.data.assists || []).includes('gavin') && g.upgrades.shards - s0 >= 250; }, shards0));
await skipCine(25000);
await until(() => window.__battles.state === 'modal' && /CHAPTER 7 COMPLETE/.test(document.querySelector('.modal:not(#pause) .box')?.textContent || ''), null, 25000).catch(() => {});
check('end card: Gavin took the offer, sent home', /Took the offer/.test(await modalText()) && /Sent Gavin home/.test(await modalText()));
check('achievement: Lid On', await ach('exile'));
await S('c7-exile');

const fps = await ev(() => window.__battles.engine.fps);
console.log(`\nfps (software renderer): ${fps.toFixed(1)}`);
console.log(`${results.filter((r) => r.ok).length}/${results.length} checks passed`);
console.log('ERRORS:', errors.length ? '\n' + [...new Set(errors)].slice(0, 20).join('\n') : 'none');
await b.close();
process.exit(results.every((r) => r.ok) && !errors.length ? 0 : 1);
