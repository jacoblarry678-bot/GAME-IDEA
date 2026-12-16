/**
 * Chapter 5 end-to-end test in headless Chromium (SwiftShader):
 *   chapter select (+ Chapter 4 choice) → opening (skip) → temple gate → the
 *   Ancient Temple → Brady's camp → the lantern reveals a Sun Glyph for real
 *   (camera aimed at the wall) → hidden chamber, inscription, relic, journal →
 *   Glyph Door → Mirror Gallery (mirrors turned with G and by code, the beam
 *   charges the Sun Seal) → Guardian Court (stone skin, parry cracks it,
 *   Grasping Hands rise and root you) → save/load inside the temple →
 *   Corrupted Brady (phase I, phase II: the Hand shields him until it breaks,
 *   phase III: he resists from inside) → the choice → end card → Sunflare
 *   assist (key 5) → save/quit/continue → menus → sandbox in the Sanctum →
 *   free roam in the temple (guardian encounter, Devil's Grasp ultimate, gate
 *   home).
 * Test hooks (debugDamage / debugTeleport / flushTalk) only shorten fights and
 * walks; every step transition runs through the real mission code.
 * Usage: node tools/e2e5.mjs [url] [outDir]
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
    const left = await ev(() => { const g = window.__battles.game; for (const a of g.actors.filter((x) => x.team === 'enemy' && x.alive && !x.isBoss && !x.isElite && !x.isAnchor && !x.isBossPart)) { a.untargetable = false; a.spawnT = 0; a.iframes = 0; g.debugDamage(a, 9999); } return g.enemiesAlive(); });
    if (!left) return;
    await wait(400);
  }
};
// teleport to a point in the temple (coordinates relative to the temple origin, 0, -420)
const ztp = (x, z, yaw = Math.PI, y = null) => ev(([x, z, yaw, y]) => { window.__battles.game.debugTeleport(x, y, -420 + z, yaw); }, [x, z, yaw, y]);
const press = async (key, ms = 90) => { await p.keyboard.down(key); await wait(ms); await p.keyboard.up(key); };
const music = () => ev(() => { const m = window.__battles.music; return m.pending || m.cur?.id || m.wanted; });
const calm = async () => { for (let i = 0; i < 40 && await ev(() => window.__battles.game.inCombat); i++) { await killAll(); await wait(500); } };
const ach = (k) => ev((k) => !!window.__battles.profile.data.achievements[k], k);

await p.goto(url, { waitUntil: 'load' });
await until(() => window.__battles, null, 120000);
await p.mouse.click(640, 400);
await wait(600);
check('main menu', await ev(() => window.__battles.state === 'menu'));

// ---- chapter select with the Chapter 4 choice
await p.click('[data-id=new]'); await wait(300);
check('new game offers Chapter 5', await ev(() => !!document.querySelector('[data-ch="5"]')));
await p.click('[data-ch="5"]'); await wait(300);
check('chapter 5 asks for the Chapter 4 choice when none is saved', await ev(() => document.querySelectorAll('[data-kg]').length === 2 && !!document.querySelector('[data-kg=seal].sel')));
await p.click('[data-kg=ally]'); await wait(300);
await S('c5-newgame');
await p.click('#screen [data-act=start]');
await until(() => window.__battles.state === 'playing');
check('chapter 5 starts at level 14 with the friends (ally → the King too)', await ev(() => { const g = window.__battles.game; return g.chapter === 5 && g.player.level === 14 && g.unlocks.atomic && g.unlocks.forgotten && g.choices.king === 'ally' && ['spencer', 'paisley', 'boadie', 'king'].every((id) => g.assists.has(id)); }));
check('the opening plays', await ev(() => window.__battles.game.director.active));
await skipCine();
check('opening → temple gate step', await reach('c5_gate'));
check('the temple gate is open at the north-west intersection', await ev(() => { const g = window.__battles.game; return g.unlocks.temple && g.temple.cityGate.visible && g.secrets.items.find((i) => i.id === 'templeGateCity').active(); }));
await S('c5-gate');

// ---- through the gate (G)
await ev(() => window.__battles.game.debugTeleport(-46, null, -46, -Math.PI * 0.75));
await wait(600);
await press('KeyG');
await until(() => window.__battles.game.temple.inside, null, 15000).catch(() => {});
check('G at the gate → the Ancient Temple', await ev(() => { const g = window.__battles.game; return g.temple.inside && !g.city.group.visible && g.player.pos.z < -300 && g.zoneName === 'temple'; }));
await skipCine(20000);
check('arrival cutscene → camp step', await reach('c5_camp'));
check('temple music', (await music()) === 'temple');
check('achievement: Older Than the Desert', await ach('temple'));
await S('c5-arrive');

// ---- Brady's camp
await ztp(-8, 84, Math.PI);
await skipCine(20000);
check('Brady at the camp → reveal the Sun Glyphs', await reach('c5_glyphs', 15000));
check('Brady lends you the lantern and waits in the hall', await ev(() => { const Tm = window.__battles.game.temple; return Tm.lantern && Tm.npcState.brady === 'hall'; }));

// ---- the lantern: aim the camera at Sun Glyph s1 (west wall of the hall) and hold still
await ztp(-9, 52, -Math.PI / 2);
await ev(() => { const g = window.__battles.game; g.camera.pitch = 0.05; g.input.freeLook = false; });
let lit = false;
for (let i = 0; i < 24 && !lit; i++) {
  await ev(() => { const g = window.__battles.game; g.camera.yaw = -Math.PI / 2; g.camera.pitch = 0.05; g.player.yaw = -Math.PI / 2; });
  await wait(250);
  lit = await ev(() => window.__battles.game.temple.glyphs.s1.on);
}
check('the lantern beam resting on a Sun Glyph reveals it', lit, JSON.stringify(await ev(() => { const G = window.__battles.game.temple.glyphs.s1; return { lit: G.lit, on: G.on, cone: window.__battles.game.temple.cone.visible }; })));
await S('c5-lantern');
check('the hall is dark (lighting dims)', await ev(() => window.__battles.game.atmo.templeDark > 0.3));

// ---- a hidden chamber, its inscription, a relic, the journal
await ev(() => window.__battles.game.temple.revealGlyph('h1'));
await wait(1200);
check('a hidden hand glyph opens a chamber', await ev(() => { const Tm = window.__battles.game.temple; return Tm.chambersFound === 1 && Tm.hidden.h1.box.disabled; }));
await ztp(-24, 34, Math.PI);
await wait(600);
await ev(() => { const g = window.__battles.game; g.secrets.use(g.secrets.items.find((i) => i.id === 'inscription0')); });
await wait(400);
check('an inscription in the chamber can be read', await ev(() => window.__battles.game.temple.read.has(0)));
await ev(() => window.__battles.game.flushTalk());
await ztp(-26, 37.6, Math.PI);
await wait(1200);
check('a Temple Relic is collected', await ev(() => window.__battles.game.temple.relicsFound === 1));
await ev(() => { const g = window.__battles.game; g.secrets.use(g.secrets.items.find((i) => i.id === 'journal')); });
await wait(500);
check('Brady\'s journal (secret)', await ach('secret_journal'));
await p.keyboard.press('Escape'); await wait(300);
await ev(() => { if (window.__battles.menus.modalOpen) window.__battles.menus.closeModal?.(); });
await wait(300);
for (const id of ['s2', 's3']) await ev((id) => window.__battles.game.temple.revealGlyph(id), id);
check('three Sun Glyphs → the Glyph Door opens → gallery step', await reach('c5_gallery', 10000));
check('achievement: Read the Walls', await ach('glyphs'));

// ---- the Mirror Gallery
await ztp(0, 14, Math.PI);
await wait(1500);
await ev(() => window.__battles.game.flushTalk());
check('the light does not reach the seal yet', await ev(() => { const Tm = window.__battles.game.temple; return !Tm.seal.lit && !Tm.seal.solved && Tm.beamPath.length >= 2; }));
await ev(() => { const Tm = window.__battles.game.temple; for (let k = 0; k < 3; k++) { Tm.turnMirror(0); Tm.turnMirror(1); } });
await ztp(10, -8.6, Math.PI);
await wait(500);
await press('KeyG');
await wait(500);
check('G turns a mirror', await ev(() => window.__battles.game.temple.mirrors[2].dir === 0));
check('the beam now reaches the Sun Seal', await ev(() => window.__battles.game.temple.seal.lit));
await S('c5-mirrors');
check('the seal charges → the Sun Door opens → court step', await reach('c5_toCourt', 10000));
check('achievement: Bent Light', await ach('sunseal'));

// ---- the Guardian Court
await ztp(0, -32, Math.PI);
await skipCine(20000);
check('the statues wake → defeat the guardians', await reach('c5_guardians', 10000));
await wait(1500);
const gu = await ev(() => {
  const g = window.__battles.game, list = g.actors.filter((a) => a.type === 'guardian' && a.alive);
  const e = list[0];
  if (!e) return null;
  e.spawnT = 0; e.iframes = 0;
  const dir = new (g.player.pos.constructor)(0, 0, 1);
  const hp0 = e.hp;
  e.receive({ attacker: g.player, dmg: 40, poise: 0, knock: 0, dir, type: 'light' });
  const stoneLoss = hp0 - e.hp;
  e.parried();
  e.iframes = 0; e.hitstop = 0;
  const hp1 = e.hp;
  e.receive({ attacker: g.player, dmg: 40, poise: 0, knock: 0, dir, type: 'light' });
  return { n: list.length, stoneLoss, cracked: e.cracked, crackLoss: hp1 - e.hp };
});
check('two guardians wake', gu?.n === 2, JSON.stringify(gu));
check('stone skin shrugs off most damage; a parry cracks it', gu && gu.stoneLoss <= 12 && gu.cracked && gu.crackLoss >= 45, JSON.stringify(gu));
await ev(() => { window.__battles.game.mission.flags.graspT = 0; window.__battles.game.player.hp = window.__battles.game.player.maxHp; });
await wait(600);
check('Grasping Hands rise around you', await ev(() => window.__battles.game.actors.filter((a) => a.isGrasp && a.alive).length >= 2));
await S('c5-guardians');
const root = await ev(async () => {
  const g = window.__battles.game, pl = g.player;
  for (const a of g.actors) if (a.isGrasp && a.alive) { a.pos.set(pl.pos.x + 0.3, a.pos.y, pl.pos.z); a.phaseT = 99; }
  pl.iframes = 0; pl.invuln = false;
  await new Promise((r) => setTimeout(r, 2500));
  return { rooted: pl.rootT > 0 || g.profile.data.stats.graspedTimes > 0 || pl.hp < pl.maxHp };
});
check('a Hand that erupts under you hurts and holds you', root.rooted, JSON.stringify(root));
await ev(() => { const g = window.__battles.game; g.player.hp = g.player.maxHp; });
await killAll();
await skipCine(20000);
check('guardians down → follow Brady into the Sanctum', await reach('c5_toSanctum', 15000));
check('the Sanctum Gate is open and the Hand waits on the altar', await ev(() => { const Tm = window.__battles.game.temple; return Tm.doors.court.open && Tm.handOnAltar && Tm.npcState.brady === 'sanctum'; }));

// ---- save / load inside the temple
await calm();
for (let i = 0; i < 30 && !(await ev(() => window.__battles.game.canSave().ok)); i++) { await killAll(); await wait(500); }
await ev(() => { const a = window.__battles, g = a.game; window.__snap5 = g.snapshot(); a.loadSave(window.__snap5); });
await until(() => window.__battles.state === 'playing');
await wait(1500);
check('a save made in the temple loads there with the puzzles solved', await ev(() => { const g = window.__battles.game, Tm = g.temple; return g.chapter === 5 && Tm.inside && g.mission.step === 'c5_toSanctum' && Tm.seal.solved && Tm.doors.glyph.open && Tm.doors.sun.open && Tm.sunGlyphsLit === 3 && Tm.chambersFound === 1 && Tm.relicsFound === 1 && Tm.lantern && g.player.pos.z < -300; }));

// ---- Corrupted Brady
await ztp(0, -86, Math.PI);
await skipCine(25000);
check('the Hand takes Brady → boss fight', await reach('c5_boss', 10000));
check('boss is Corrupted Brady, phase I, fenced arena', await ev(() => { const g = window.__battles.game; return g.boss?.kind === 'brady' && g.boss.phase === 1 && g.bossFight && g.col.extraBound?.r < 30 && g.temple.locked && !g.temple.handOnAltar; }));
check('Brady music', (await music()) === 'brady1');
await S('c5-brady1');
await ev(() => { const g = window.__battles.game, bo = g.boss; bo.iframes = 0; g.debugDamage(bo, Math.ceil(bo.hp - bo.maxHp * 0.6)); });
await skipCine(20000);
await wait(1000);
const ph2 = await ev(() => {
  const g = window.__battles.game, bo = g.boss;
  bo.iframes = 0; bo.exposedT = 0;
  const hp = bo.hp;
  bo.receive({ attacker: g.player, dmg: 100, poise: 0, knock: 0, dir: new (g.player.pos.constructor)(0, 0, 1), type: 'heavy' });
  return { phase: bo.phase, hand: bo.handOut, lost: hp - bo.hp };
});
check('phase II: the Hand fights on its own and shields him', ph2.phase === 2 && ph2.hand && ph2.lost > 0 && ph2.lost <= 26, JSON.stringify(ph2));
check('Brady music phase II', (await music()) === 'brady2');
await S('c5-brady2');
await ev(() => { const g = window.__battles.game, h = g.boss.handPart; h.iframes = 0; g.debugDamage(h, 99999); });
await wait(800);
check('breaking the Hand exposes Brady', await ev(() => { const bo = window.__battles.game.boss; return !bo.handOut && bo.exposedT > 0; }));
check('achievement: handbreak', await ach('handbreak'));
await ev(() => { const g = window.__battles.game, bo = g.boss; bo.iframes = 0; g.debugDamage(bo, Math.ceil((bo.hp - bo.maxHp * 0.3) / 1.5) + 5); });
await skipCine(20000);
await wait(1000);
check('phase III: Brady fights back from inside', await ev(() => { const bo = window.__battles.game.boss; return bo.phase === 3; }));
const res = await ev(async () => {
  const g = window.__battles.game, bo = g.boss;
  bo.resistCd = 0.05;
  // he breaks free between moves (the software renderer runs slower than real time)
  for (let i = 0; i < 100 && !(bo.resistT > 0); i++) await new Promise((r) => setTimeout(r, 100));
  const on = bo.resistT > 0;
  bo.iframes = 0;
  bo.receive({ attacker: g.player, dmg: 10, poise: 0, knock: 0, dir: new (g.player.pos.constructor)(0, 0, 1), type: 'light' });
  return { on };
});
check('he resists: double damage window', res.on, JSON.stringify(res));
check('achievement: resist', await ach('resist'));
check('Brady music phase III', (await music()) === 'brady3');
await S('c5-brady3');
await ev(() => { const g = window.__battles.game, bo = g.boss; bo.iframes = 0; bo.exposedT = 0; g.player.hp = g.player.maxHp; g.debugDamage(bo, 99999); });
await skipCine(20000);
await until(() => window.__battles.state === 'modal' && !!document.querySelector('.choice'), null, 20000).catch(() => {});
check('choice appears after Brady', await ev(() => !!document.querySelector('.choice') && window.__battles.game.mission.step === 'c5_choice'));
await S('c5-choice');
await p.keyboard.press('Escape'); await wait(400);
check('Esc does not pick for you', await ev(() => window.__battles.state === 'modal' && !window.__battles.game.choices.hand));
await p.click('.choice [data-o="0"]');
await wait(500);
check('choice recorded (destroy) and Brady is a friend assist', await ev(() => { const a = window.__battles, g = a.game; return g.choices.hand === 'destroy' && a.profile.data.choices.hand === 'destroy' && g.assists.has('brady') && a.profile.data.assists.includes('brady') && !g.unlocks.grasp; }));
await skipCine(25000);
await until(() => window.__battles.state === 'modal' && /CHAPTER 5 COMPLETE/.test(document.querySelector('.modal:not(#pause) .box').textContent), null, 25000).catch(() => {});
check('chapter 5 end card', await ev(() => window.__battles.profile.data.chapter5Complete && window.__battles.game.mission.step === 'complete' && /CHAPTER 5 COMPLETE/.test(document.querySelector('.modal:not(#pause) .box').textContent)));
check('achievements: brady, chapter5, destroy_hand', await ev(() => { const a = window.__battles.profile.data.achievements; return ['brady', 'chapter5', 'destroy_hand', 'temple', 'glyphs', 'sunseal', 'handbreak', 'resist'].every((k) => a[k]); }));
await S('c5-endcard');
await p.click('.modal:not(#pause) [data-i="0"]');
await wait(800);
check('keep exploring: the temple stays open, Brady at the camp, gate home', await ev(() => { const g = window.__battles.game, Tm = g.temple; return window.__battles.state === 'playing' && Tm.inside && !Tm.locked && !g.boss && Tm.npcState.brady === 'camp' && g.secrets.items.find((i) => i.id === 'templeGateHome').active(); }));
check('HUD shows five friends', await ev(() => document.querySelectorAll('#hud .assists .as').length === 5));
await calm();
await ztp(0, 60, Math.PI);
await wait(400);
await ev(() => { const g = window.__battles.game; g.spawnEnemy('guardian', g.player.pos.clone().add(new (g.player.pos.constructor)(0, 0, -5)), {}); g.camera.yaw = Math.PI; g.player.yaw = Math.PI; });
await wait(1400);
await press('Digit5');
await wait(700);
const sf = await ev(() => { const g = window.__battles.game, e = g.actors.find((a) => a.type === 'guardian' && a.alive); return { cd: g.assists.cd.brady, cracked: e?.cracked, stun: e?.stunT || 0, state: e?.state }; });
check('press 5 → Brady\'s Sunflare stuns and cracks a guardian in front', sf.cd > 0 && sf.cracked, JSON.stringify(sf));
check('achievement: sunflare', await ach('sunflare'));
await S('c5-sunflare');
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
check('continue restores chapter 5 state in the temple', await ev(() => { const g = window.__battles.game, Tm = g.temple; return g.chapter === 5 && g.mission.step === 'complete' && Tm.inside && g.choices.hand === 'destroy' && g.choices.king === 'ally' && g.assists.list().length === 5 && Tm.relicsFound === 1 && Tm.chambersFound === 1; }));
await ev(() => window.__battles.toMenu()); await wait(500);

// ---- menus reflect Chapter 5
await p.click('[data-id=characters]'); await wait(400);
check('character collection lists Brady as a boss', await ev(() => /Boss variant/.test(document.querySelector('#screen [data-id=brady]')?.textContent || '')));
await p.click('#screen [data-id=brady]'); await wait(800);
check('a 3D preview of Brady', await ev(() => window.__battles.game.previews?.brady?.root.visible === true));
await ev(() => window.__battles.toMenu()); await wait(500);

// ---- sandbox in the Sanctum
await p.click('[data-id=sandbox]'); await wait(300);
check('sandbox offers Brady, guardians and Grasping Hands', await ev(() => !!document.querySelector('select[data-k=boss] option[value=brady]') && !!document.querySelector('input[data-k=guardian]') && !!document.querySelector('input[data-k=grasp]')));
await p.selectOption('#screen select[data-k=boss]', 'brady');
await p.selectOption('#screen select[data-k=bossPhase]', '2');
await ev(() => { for (const [k, v] of [['guardian', '1'], ['glitchling', '0'], ['sentry', '0']]) { const i = document.querySelector(`#screen input[data-k=${k}]`); i.value = v; i.dispatchEvent(new Event('input')); } });
await p.click('#screen [data-act=go]');
await until(() => window.__battles.state === 'playing');
await wait(2500);
check('sandbox: Brady in phase II in the Sanctum, a guardian, five friends', await ev(() => { const g = window.__battles.game; return g.mode === 'sandbox' && g.temple.inside && g.boss?.kind === 'brady' && g.boss.phase === 2 && g.boss.handOut && g.actors.some((a) => a.type === 'guardian' && a.alive) && g.assists.list().length === 5; }));
await S('c5-sandbox');
await ev(() => window.__battles.toMenu()); await wait(500);

// ---- free roam starting in the Ancient Temple (with the "bind" reward switched on in the profile)
await ev(() => { const P = window.__battles.profile; P.data.devilsGrasp = true; P.save(); });
await p.click('[data-id=multiverse]'); await wait(300);
check('the Ancient Temple is listed as available', await ev(() => !!document.querySelector('#screen [data-zone=temple]')));
await p.click('#screen [data-zone=temple]');
await until(() => window.__battles.state === 'playing');
await wait(1500);
check('free roam starts in the temple with every puzzle solved', await ev(() => { const g = window.__battles.game, Tm = g.temple; return g.mode === 'freeroam' && Tm.inside && g.unlocks.temple && Tm.seal.solved && Tm.doors.court.open && Tm.npcState.brady === 'camp' && g.assists.list().length === 5; }));
await ev(() => { const g = window.__battles.game; g.encounterT = 0; g.debugTeleport(0, null, -420 + 0, Math.PI); });
await wait(2500);
check('free roam: guardians wake in the big rooms', await ev(() => { const g = window.__battles.game; return !!g.encounter && g.actors.some((a) => a.type === 'guardian' && a.alive); }));
await S('c5-freeroam');
const gr = await ev(async () => {
  const g = window.__battles.game, pl = g.player;
  pl.ult = 100;
  const label = pl.abilityRows(g).find((a) => a.id === 'ultimate')?.label;
  return { label, grasp: g.unlocks.grasp };
});
await press('KeyR');
await wait(400);
const gr2 = await ev(() => { const pl = window.__battles.game.player; return { kind: pl.action?.kind, hand: !!pl._graspHand }; });
await until(() => window.__battles.game.player.action?.kind !== 'grasp', null, 20000).catch(() => {});
await wait(300);
const gr3 = await ev(() => { const pl = window.__battles.game.player; return { kind: pl.action?.kind || null, hand: !!pl._graspHand }; });
check('Devil\'s Grasp replaces Rift Barrage and cleans up after itself', gr.grasp && gr.label === "Devil's Grasp" && gr2.kind === 'grasp' && gr2.hand && gr3.kind !== 'grasp' && !gr3.hand, JSON.stringify({ gr, gr2, gr3 }));
check('achievement: devilsgrasp', await ach('devilsgrasp'));
await killAll();
await calm();
await ev(() => window.__battles.game.temple.travel('city'));
await wait(1500);
check('the gate takes you back to Battle City', await ev(() => { const g = window.__battles.game; return !g.temple.inside && g.city.group.visible && g.col.floor === 0 && g.player.pos.z > -100; }));

const fps = await ev(() => window.__battles.engine.fps);
console.log(`\nfps (software renderer): ${fps.toFixed(1)}`);
console.log(`${results.filter((r) => r.ok).length}/${results.length} checks passed`);
console.log('ERRORS:', errors.length ? '\n' + [...new Set(errors)].slice(0, 20).join('\n') : 'none');
await b.close();
process.exit(results.every((r) => r.ok) && !errors.length ? 0 : 1);
