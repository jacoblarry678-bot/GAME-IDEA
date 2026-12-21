import { trustOf } from '../game/cinematics7.js';
import { el } from './ui.js';
import { saves, SLOTS } from '../core/save.js';
import { GRAPHICS_MODES, DIFFICULTY, TOUCH_MODES } from '../core/settings.js';
import { CONTROLS_HELP } from '../core/input.js';

/** On-screen controls (shown on the Controls screen while touch controls are on). */
const TOUCH_HELP = [
  ['Move', 'Touch and drag on the left side — a stick appears under your thumb'], ['Sprint', 'Push the stick past its ring, or hold DODGE'],
  ['Camera', 'Drag on the right side of the screen'], ['Aim while holding a button', 'Slide the finger off the button (PORTAL, ENERGY, HEAVY, ATTACK, BLOCK, ULT)'],
  ['Jump / double jump', 'JUMP (tap twice)'], ['Dodge', 'DODGE (tap)'], ['Light attack', 'ATTACK'], ['Heavy attack (hold to charge)', 'HEAVY'],
  ['Block · Parry (tap on impact)', 'BLOCK'], ['Energy', 'ENERGY'], ['Colton: blink (tap) · portal (hold, slide to aim, release) · Isaiah: Barrier Dome', 'PORTAL / DOME'],
  ['Colton: tap = Maximum Power, hold = Atomic Zero (in Maximum Power, hold longer = Gaming Afterlife; in the Gaming Afterlife, hold = Omnipotent God) · Isaiah: Overcharge', 'POWER'], ['Ultimate', 'ULT'], ['Team combo', 'TEAM'], ['Switch hero', 'SWAP'], ['Lock on', 'LOCK'],
  ['Friend assists (Chapter 4)', 'The numbered round buttons'], ['Interact', 'The USE button that appears next to things you can use'], ['Pause', 'The pause button, top right'], ['Skip a cutscene', 'SKIP'],
];

const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
const fsOk = () => !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
import { ROSTER, STATUS_LABEL, WORLDS, MP_MODES } from '../data/characters.js';
import { FORMS, ARCHIVE } from '../data/forms.js';
import { LORE, SECRETS, ACHIEVEMENTS } from '../data/lore.js';
import { TRACKS, GALLERY } from '../audio/music.js';
import { escapeHtml, fmtTime, pick } from '../core/util.js';
import { BARKS } from '../data/story.js';
import { BONDS12, BONDS_NEEDED } from '../data/story12.js';

const esc = escapeHtml;

/**
 * Main menu, its sub-screens, the pause menu and modal dialogs. Every button
 * here does something; features outside this vertical slice are shown as
 * information and clearly labelled "Not in this build".
 */
export class Menus {
  constructor(app) {
    this.app = app;
    this.buildMain();
    this.buildPause();
    this.modalEl = el('div', 'overlay modal hidden', '<div class="box panel"></div>');
    document.body.appendChild(this.modalEl);
    this.modalBox = this.modalEl.firstChild;
    this.modalOpen = false;
  }

  get settings() { return this.app.settings; }
  get profile() { return this.app.profile; }
  click() { this.app.audio.play('ui_click'); }
  back() { this.app.audio.play('ui_back'); }

  // ================================================================ main menu
  buildMain() {
    const m = el('div', '', '');
    m.id = 'menu';
    m.innerHTML = `<div class="shade"></div>
      <div class="left">
        <div class="logo"><div class="the">THE</div><div class="name">BATTLES</div><div class="sub">MULTIVERSAL COLLAPSE</div></div>
        <nav class="items"></nav>
        <div class="menu-footer">Chapters 1–12 · “The First Glitch”, “Return to Battle City”, “The Broken Timeline”, “Forgotten Friends”, “The Devil’s Hand”, “The Spored World”, “Betrayal”, “The Gaming Afterlife”, “War of Realities”, “The Forgotten Player”, “Beyond Omnipotence” and “The Final Decision”.<br>An unofficial, alternate non-canon fan continuity. It does not alter or replace any official Benton Studios project.</div>
      </div>
      <div id="screen" class="panel hidden"><div class="head"><h2></h2><button class="btn small" data-act="close">Back</button></div><div class="body"></div></div>`;
    document.body.appendChild(m);
    this.menuEl = m;
    this.nav = m.querySelector('.items');
    this.screen = m.querySelector('#screen');
    this.screenTitle = this.screen.querySelector('h2');
    this.screenBody = this.screen.querySelector('.body');
    this.screen.querySelector('[data-act=close]').onclick = () => { this.back(); this.closeScreen(); };
    this.nav.addEventListener('mouseover', (e) => { if (e.target.closest('.menu-item')) this.app.audio.play('ui_hover'); });
  }

  showMain(on) {
    this.menuEl.classList.toggle('hidden', !on);
    if (on) { this.renderNav(); this.closeScreen(); }
  }

  renderNav() {
    const latest = saves.latest();
    const items = [
      ['continue', 'Continue', latest ? `${esc(latest.location || 'Battle City')} · ${new Date(latest.savedAt).toLocaleString()}` : 'No save yet', !latest],
      ['new', 'New Game', 'Chapters 1–12'],
      ['multiverse', 'Multiverse', 'Battle City free roam'],
      ['multiplayer', 'Multiplayer', 'Not in this build'],
      ['sandbox', 'Sandbox', 'Custom battles'],
      ['characters', 'Character Collection', ''],
      ['forms', 'Transformation Archive', ''],
      ['settings', 'Settings', ''],
      ['extras', 'Extras', 'Soundtrack · Lore · Achievements · Endings · Controls · Credits'],
    ];
    this.nav.innerHTML = items.map(([id, label, note, dis]) => `<button class="menu-item" data-id="${id}" ${dis ? 'disabled' : ''}><span>${label}</span>${note ? `<span class="note">${note}</span>` : ''}</button>`).join('');
    this.nav.querySelectorAll('.menu-item').forEach((b) => { b.onclick = () => { this.click(); this.open(b.dataset.id); }; });
  }

  open(id) {
    const a = this.app;
    if (id === 'continue') { const s = saves.latest(); if (s) a.loadSave(s); return; }
    const S = {
      new: ['New Game', () => this.newGameScreen()],
      multiverse: ['Multiverse', () => this.multiverseScreen()],
      multiplayer: ['Multiplayer', () => this.multiplayerScreen()],
      sandbox: ['Sandbox', () => this.sandboxScreen()],
      characters: ['Character Collection', () => this.charactersScreen()],
      forms: ['Transformation Archive', () => this.formsScreen()],
      settings: ['Settings', () => this.settingsPanel(this.screenBody)],
      extras: ['Extras', () => this.extrasScreen()],
    }[id];
    if (!S) return;
    this.screenId = id;
    this.menuEl.classList.toggle('preview', id === 'characters' || id === 'forms');
    this.screenTitle.textContent = S[0];
    this.screenBody.innerHTML = '';
    this.screen.classList.remove('hidden');
    S[1]();
    this.screenBody.scrollTop = 0;
  }

  closeScreen() {
    this.screen.classList.add('hidden');
    this.menuEl.classList.remove('preview');
    if (this.screenId === 'extras' && this.previewTrack) { this.previewTrack = null; this.app.music.play('menu', { now: true }); }
    this.screenId = null;
    this.app.game.menuFocus(null);
  }

  // ---------------------------------------------------------------- screens
  newGameScreen() {
    const b = this.screenBody;
    const diff = this.settings.get('difficulty');
    const P = this.profile.data;
    this.newChapter = this.newChapter || 1;
    const ch = this.newChapter;
    const chapters = [
      [1, 'Chapter 1 — The First Glitch', 'Battle City is coming apart. Find out why. Starts at level 1; Maximum Power is unlocked during the chapter.', P.chapter1Complete],
      [2, 'Chapter 2 — Return to Battle City', 'Alternate versions of your friends are coming through the fracture. Starts at level 5 with Maximum Power. Adds character switching, Atomic Zero, Bryar\'s workshop and Darth Raylee.', P.chapter2Complete],
      [3, 'Chapter 3 — The Broken Timeline', 'Through a rift gate into the Fractured Multiverse, where Colton meets corrupted versions of himself. Starts at level 8 with Atomic Zero. Floating islands, Timeline Locks, three corrupted Coltons and Corrupted Zero Colton.', P.chapter3Complete],
      [4, 'Chapter 4 — Forgotten Friends', 'Through a draft gate into the Forgotten Dimension, an unfinished world where deleted timelines end up. Starts at level 11. Render the world with energy, rescue three friends who become assists, and face the Storm Sand King.', P.chapter4Complete],
      [5, 'Chapter 5 — The Devil\'s Hand', 'Brady finds that an ancient artifact is reacting to the Zero Point fragments. Starts at level 14 with your friends. Read glyphs by lantern light, find hidden chambers, bend sunlight with mirrors, crack stone guardians and face Corrupted Brady.', P.chapter5Complete],
      [6, 'Chapter 6 — The Spored World', 'Gavin went after the thing with no face and vanished into a corrupted fungal universe. Starts at level 17 with your friends. Burn through mycelium, keep the spores off, cut Gavin out of a cocoon, ride bounce caps up the Canopy and face the Fungus Queen.', P.chapter6Complete],
      [7, 'Chapter 7 — Betrayal', 'A door painted on a wall leads into a cartoon, where someone is selling Gavin\'s boxes — and a Gavin of their own. Starts at level 20 with every friend. Gavin\'s trust (your earlier choices plus three moments here) decides who hosts the final show: a counterfeit, or Gavin himself.', P.chapter7Complete],
      [8, 'Chapter 8 — The Gaming Afterlife', 'Colton wakes up somewhere he has never been and remembers being there. Starts at level 23 with your friends. Cross floating platforms over nothing, erase Respawners before they come back, collect the erased memories, unlock the Gaming Afterlife form and face Alternate Omnipotent Colton on the Throne of Triangles.', P.chapter8Complete],
      [9, 'Chapter 9 — War of Realities', 'Every world Colton has visited is pulled into one place, and they go to war. Starts at level 26 with the Gaming Afterlife form. Capture fronts while natives and an army of alternate Coltons fight each other, recruit champions your earlier choices made friends, unlock Omnipotent God (Levels 1–12) and face Variant Prime at the Collision Point.', P.chapter9Complete],
      [10, 'Chapter 10 — The Forgotten Player', 'A pixel door leads into the Lost Save, a half-loaded town from Colton\'s erased memories. Starts at level 29 with Omnipotent God. Light three save beacons (Attract Ghosts that learn your attacks, two-player pads, Erasers that make you forget abilities), cross the bridge and face the Forgotten Player — and learn who they are.', P.chapter10Complete],
      [11, 'Chapter 11 — Beyond Omnipotence', 'A beam from the city leads up into the Ascent, a stair of floating tiers above the sky. Starts at level 32 with Omnipotent God. Climb past Level Gates III, VI, IX and XII (only Omnipotent God at that level opens them), Limiters that cap your damage, Hollow Crowns that steal your levels and a Cap Field, face the Limit at the Summit — and let go of the levels to become the Forgotten God.', P.chapter11Complete],
      [12, 'Chapter 12 — The Final Decision', 'Every triangle goes dark and every world starts falling toward the Zero Point. Starts at level 35 with the Forgotten God. Close six rifts (Singularities pull you in, the Collapsed split in two), fight the Collapse through four universes — and decide the fate of the multiverse. Three endings; the third needs enough bonds from your earlier choices and the rifts you close.', P.chapter12Complete],
    ];
    // Chapter 3 reacts to the Chapter 2 choice: use the saved one, or pick one here
    const savedPick = P.choices?.raylee;
    this.newRaylee = this.newRaylee || savedPick || 'restore';
    this.newFragment = this.newFragment || P.choices?.fragment || 'give';
    this.newKing = this.newKing || P.choices?.king || 'seal';
    this.newHand = this.newHand || P.choices?.hand || 'destroy';
    this.newQueen = this.newQueen || P.choices?.queen || 'burn';
    this.newCh7 = this.newCh7 || P.choices?.ch7 || 'rig';
    this.newCh8 = this.newCh8 || P.choices?.ch8 || 'remember';
    this.newCh9 = this.newCh9 || P.choices?.ch9 || 'recruit';
    this.newCh10 = this.newCh10 || P.choices?.ch10 || 'promise';
    this.newCh11 = this.newCh11 || P.choices?.ch11 || 'raise';
    const pickRow = ch === 3 ? `<div class="section-title">YOUR CHAPTER 2 CHOICE</div>
      <p class="muted">${savedPick ? `Your saved choice from Chapter 2 is selected. ` : 'No Chapter 2 choice is saved on this profile — pick one. '}It changes the Chapter 3 boss fight.</p>
      <div class="grid">${[['restore', 'Restored Raylee', 'She returns the favour: Raylee helps at the Zero Point and cleanses your corruption.'], ['absorb', 'Took her power', 'Corruption builds slower, and when it bursts it hurts Zero Colton instead of you.']].map(([id, n, d]) => `<div class="card click ${this.newRaylee === id ? 'sel' : ''}" data-rl="${id}"><h3>${n}</h3><p>${d}</p></div>`).join('')}</div>`
      : ch === 4 ? `<div class="section-title">YOUR CHAPTER 3 CHOICE</div>
      <p class="muted">${P.choices?.fragment ? 'Your saved choice from Chapter 3 is selected. ' : 'No Chapter 3 choice is saved on this profile — pick one. '}It changes how Chapter 4 opens and whether the Corrupted Colton form is available.</p>
      <div class="grid">${[['keep', 'Kept the fragment', `Colton carries it, and the Corrupted Colton form (hold ${this.app.touch?.active ? 'POWER' : 'T'} in Atomic Zero). The fragment hums names at night.`], ['give', 'Gave it to Bryar', 'Bryar keeps it sealed in the workshop, and the Zero Anchor upgrade is on sale.']].map(([id, n, d]) => `<div class="card click ${this.newFragment === id ? 'sel' : ''}" data-fr="${id}"><h3>${n}</h3><p>${d}</p></div>`).join('')}</div>`
      : ch === 5 ? `<div class="section-title">YOUR CHAPTER 4 CHOICE</div>
      <p class="muted">${P.choices?.king ? 'Your saved choice from Chapter 4 is selected. ' : 'No Chapter 4 choice is saved on this profile — pick one. '}It decides whether the Storm Sand King can be called in Chapter 5 and how the chapter opens. Earlier choices come from this profile${P.choices?.fragment ? '' : ' (or the defaults)'}.</p>
      <div class="grid">${[['ally', 'Allied with the King', 'He answers as a friend assist: Sandstorm (key 4).'], ['seal', 'Sealed him away', 'He stays in the old save file. Spencer, Paisley and Boadie still come along.']].map(([id, n, d]) => `<div class="card click ${this.newKing === id ? 'sel' : ''}" data-kg="${id}"><h3>${n}</h3><p>${d}</p></div>`).join('')}</div>`
      : ch === 6 ? `<div class="section-title">YOUR CHAPTER 5 CHOICE</div>
      <p class="muted">${P.choices?.hand ? 'Your saved choice from Chapter 5 is selected. ' : 'No Chapter 5 choice is saved on this profile — pick one. '}It decides whether Brady's Sunflare or the Devil's Grasp comes with you, and how the chapter opens. Earlier choices come from this profile${P.choices?.king ? '' : ' (or the defaults)'}.</p>
      <div class="grid">${[['destroy', 'Destroyed the Hand', 'Brady comes along as a friend assist: Sunflare (key 5).'], ['bind', 'Bound it to the fragments', 'Colton\'s base-form ultimate is Devil\'s Grasp.']].map(([id, n, d]) => `<div class="card click ${this.newHand === id ? 'sel' : ''}" data-hd="${id}"><h3>${n}</h3><p>${d}</p></div>`).join('')}</div>`
      : ch === 7 ? `<div class="section-title">YOUR CHAPTER 6 CHOICE</div>
      <p class="muted">${P.choices?.queen ? 'Your saved choice from Chapter 6 is selected. ' : 'No Chapter 6 choice is saved on this profile — pick one. '}It changes how the chapter opens and counts toward Gavin's trust, with the earlier choices from this profile${P.choices?.hand ? '' : ' (or the defaults)'}: ${trustOf({ ...this.app.defaultChoices(7), queen: this.newQueen }) >= 0 ? '+' : ''}${trustOf({ ...this.app.defaultChoices(7), queen: this.newQueen })} before Chapter 7 starts.</p>
      <div class="grid">${[['burn', 'Burned the Spore Heart', 'Gavin\'s plan. He trusts you more (+1).'], ['cure', 'Cured the Queen', 'Spore immunity carries over. Gavin has doubts (−1).']].map(([id, n, d]) => `<div class="card click ${this.newQueen === id ? 'sel' : ''}" data-qn="${id}"><h3>${n}</h3><p>${d}</p></div>`).join('')}</div>` : ch === 8 ? `<div class="section-title">HOW CHAPTER 7 ENDED</div>
      <p class="muted">${P.choices?.ch7 ? 'Your saved Chapter 7 ending is selected. ' : 'No Chapter 7 ending is saved on this profile — pick one. '}It decides whether Gavin is with you and how many shards you start with. Earlier choices come from this profile${P.choices?.queen ? '' : ' (or the defaults)'}.</p>
      <div class="grid">${[['rig', 'Gavin re-tooled the Box Press', 'Gavin stayed. His Mystery Box never rolls a rubber chicken and recharges faster.'], ['smash', 'Smashed the Box Press', 'Gavin stayed. +200 shards carried over.'], ['forgive', 'Gavin took the offer — forgiven', 'He lost the show, came back and is still on the team.'], ['exile', 'Gavin took the offer — sent home', 'Gavin is not with you. +250 shards carried over.']].map(([id, n, d]) => `<div class="card click ${this.newCh7 === id ? 'sel' : ''}" data-c7="${id}"><h3>${n}</h3><p>${d}</p></div>`).join('')}</div>` : ch === 9 ? `<div class="section-title">HOW CHAPTER 8 ENDED</div>
      <p class="muted">${P.choices?.ch8 ? 'Your saved Chapter 8 ending is selected. ' : 'No Chapter 8 ending is saved on this profile — pick one. '}It decides whether Alternate Omnipotent Colton can join the alliance and how many shards you start with. Earlier choices come from this profile${P.choices?.ch7 ? '' : ' (or the defaults)'} and decide which other champions can join: ${this.allianceNote({ ...this.app.defaultChoices(9), ch8: this.newCh8 })}.</p>
      <div class="grid">${[['remember', 'Took the memories back', 'Alternate Omnipotent Colton can join you on the Afterlife front. Two Extra Lives per Gaming Afterlife transformation.'], ['release', 'Left them in the Afterlife', 'He stays behind. The Gaming Afterlife form drains 25% less energy, and +200 shards carried over.']].map(([id, n, d]) => `<div class="card click ${this.newCh8 === id ? 'sel' : ''}" data-c8="${id}"><h3>${n}</h3><p>${d}</p></div>`).join('')}</div>` : ch === 10 ? `<div class="section-title">HOW CHAPTER 9 ENDED</div>
      <p class="muted">${P.choices?.ch9 ? 'Your saved Chapter 9 ending is selected. ' : 'No Chapter 9 ending is saved on this profile — pick one. '}It decides how many shards you start with. Earlier choices come from this profile${P.choices?.ch8 ? '' : ' (or the defaults)'} and decide which friends can be called.</p>
      <div class="grid">${[['recruit', 'Spared Variant Prime', 'The Reality Engine keeps the worlds steady and his army stood down.'], ['break', 'Broke the Reality Engine', 'No more engines. +300 shards carried over.']].map(([id, n, d]) => `<div class="card click ${this.newCh9 === id ? 'sel' : ''}" data-c9="${id}"><h3>${n}</h3><p>${d}</p></div>`).join('')}</div>` : ch === 11 ? `<div class="section-title">HOW CHAPTER 10 ENDED</div>
      <p class="muted">${P.choices?.ch10 ? 'Your saved Chapter 10 ending is selected. ' : 'No Chapter 10 ending is saved on this profile — pick one. '}It changes what Wren says before Colton goes up, and how she waits for him. Earlier choices come from this profile${P.choices?.ch9 ? '' : ' (or the defaults)'} and decide which friends can be called.</p>
      <div class="grid">${[['promise', 'Kept the promise', 'Wren waits at the foot of the Ascent; Colton promised to come back down.'], ['stop', 'Took the fragments back', 'Wren tries to stop him going up. She remembers what happened the last time someone climbed.']].map(([id, n, d]) => `<div class="card click ${this.newCh10 === id ? 'sel' : ''}" data-c10="${id}"><h3>${n}</h3><p>${d}</p></div>`).join('')}</div>` : ch === 12 ? `<div class="section-title">HOW CHAPTER 11 ENDED</div>
      <p class="muted">${P.choices?.ch11 ? 'Your saved Chapter 11 ending is selected. ' : 'No Chapter 11 ending is saved on this profile — pick one. '}It changes the shards you start with and one line of the epilogue. Every earlier choice comes from this profile${P.choices?.ch10 ? '' : ' (or the defaults)'}: they decide which friends can come through the rifts and how many bonds you bring to the final decision (bonds now: ${this.bondsNow()} of 8 from choices, plus one for closing all six rifts).</p>
      <div class="grid">${[['raise', 'Raised the ceiling', 'The Limit still measures — upward.'], ['shatter', 'Shattered the ceiling', 'Nothing above anyone. +400 shards carried over.']].map(([id, n, d]) => `<div class="card click ${this.newCh11 === id ? 'sel' : ''}" data-c11="${id}"><h3>${n}</h3><p>${d}</p></div>`).join('')}</div>` : '';
    b.innerHTML = `<p class="muted">Pick a chapter. Every chapter can be started directly. Cutscenes can be skipped with ${this.app.touch?.active ? 'the SKIP button' : 'Enter'}. Existing manual saves are kept; the autosave slot will be overwritten at the first checkpoint.</p>
      <div class="section-title">CHAPTER</div>
      <div class="grid">${chapters.map(([n, t, d, done]) => `<div class="card click ${n === ch ? 'sel' : ''}" data-ch="${n}"><h3>${esc(t)} ${done ? '<span class="tag ok">Completed</span>' : ''}</h3><p>${esc(d)}</p></div>`).join('')}</div>${pickRow}
      <div class="section-title">DIFFICULTY</div>
      <div class="grid">${Object.entries(DIFFICULTY).map(([k, d]) => `<div class="card click ${k === diff ? 'sel' : ''}" data-d="${k}"><h3>${d.label}</h3><p>Damage taken ×${d.dmgTaken} · dealt ×${d.dmgDealt}</p></div>`).join('')}</div>
      <div class="actions" style="margin-top:20px"><button class="btn primary" data-act="start">Start Chapter ${ch}</button></div>`;
    b.querySelectorAll('[data-ch]').forEach((c) => { c.onclick = () => { this.click(); this.newChapter = +c.dataset.ch; this.newGameScreen(); }; });
    b.querySelectorAll('[data-d]').forEach((c) => { c.onclick = () => { this.click(); this.settings.set('difficulty', c.dataset.d); this.newGameScreen(); }; });
    b.querySelectorAll('[data-rl]').forEach((c) => { c.onclick = () => { this.click(); this.newRaylee = c.dataset.rl; this.newGameScreen(); }; });
    b.querySelectorAll('[data-fr]').forEach((c) => { c.onclick = () => { this.click(); this.newFragment = c.dataset.fr; this.newGameScreen(); }; });
    b.querySelectorAll('[data-kg]').forEach((c) => { c.onclick = () => { this.click(); this.newKing = c.dataset.kg; this.newGameScreen(); }; });
    b.querySelectorAll('[data-hd]').forEach((c) => { c.onclick = () => { this.click(); this.newHand = c.dataset.hd; this.newGameScreen(); }; });
    b.querySelectorAll('[data-qn]').forEach((c) => { c.onclick = () => { this.click(); this.newQueen = c.dataset.qn; this.newGameScreen(); }; });
    b.querySelectorAll('[data-c7]').forEach((c) => { c.onclick = () => { this.click(); this.newCh7 = c.dataset.c7; this.newGameScreen(); }; });
    b.querySelectorAll('[data-c8]').forEach((c) => { c.onclick = () => { this.click(); this.newCh8 = c.dataset.c8; this.newGameScreen(); }; });
    b.querySelectorAll('[data-c9]').forEach((c) => { c.onclick = () => { this.click(); this.newCh9 = c.dataset.c9; this.newGameScreen(); }; });
    b.querySelectorAll('[data-c10]').forEach((c) => { c.onclick = () => { this.click(); this.newCh10 = c.dataset.c10; this.newGameScreen(); }; });
    b.querySelectorAll('[data-c11]').forEach((c) => { c.onclick = () => { this.click(); this.newCh11 = c.dataset.c11; this.newGameScreen(); }; });
    b.querySelector('[data-act=start]').onclick = () => { this.click(); this.app.newGame(ch, ch === 3 ? { raylee: this.newRaylee } : ch === 4 ? { fragment: this.newFragment } : ch === 5 ? { king: this.newKing } : ch === 6 ? { hand: this.newHand } : ch === 7 ? { queen: this.newQueen } : ch === 8 ? { ch7: this.newCh7, gavin: this.newCh7 === 'forgive' || this.newCh7 === 'exile' ? 'betrayed' : 'loyal' } : ch === 9 ? { ch8: this.newCh8 } : ch === 10 ? { ch9: this.newCh9 } : ch === 11 ? { ch10: this.newCh10 } : ch === 12 ? { ch11: this.newCh11 } : null); };
  }

  /** How many of the eight choice bonds the profile's saved (or default) choices hold. */
  bondsNow() { const c = this.app.defaultChoices(12); return BONDS12.filter((b) => b.id !== 'rifts' && b.test(c)).length; }
  /** Which champions the earlier choices would let into the Chapter 9 alliance. */
  allianceNote(c) {
    const n = [c.raylee !== 'absorb' ? 'Raylee' : null, c.king === 'ally' ? 'the Storm Sand King' : null, c.hand !== 'bind' ? 'Brady' : null, c.queen === 'cure' ? 'the Fungus Queen' : null, c.ch7 !== 'exile' ? 'Gavin' : null, c.ch8 === 'remember' ? 'Alternate Omnipotent Colton' : null].filter(Boolean);
    return n.length ? n.join(', ') : 'nobody';
  }

  multiverseScreen() {
    const b = this.screenBody;
    const tod = [['Night', 0.93], ['Dawn', 0.27], ['Day', 0.45], ['Dusk', 0.74]];
    const P = this.profile.data;
    b.innerHTML = `<p class="muted">Worlds connected through the fracture. Battle City, the first stretch of the Fractured Multiverse, the Forgotten Dimension, the Ancient Temple, the Spored Universe, the Animated Shorts Universe, the Gaming Afterlife, the Convergence, the Lost Save, the Ascent and the Zero Point exist in this build; the others are part of the planned multiverse and cannot be entered yet.</p>
      <div class="list">${WORLDS.map((w) => `<div class="card ${w.available ? '' : 'locked'}"><h3>${esc(w.name)} <span class="tag ${w.available ? 'ok' : 'no'}">${w.available ? 'Available' : 'Not in this build'}</span></h3><p>${esc(w.desc)}</p>
        ${w.id === 'fractured' ? (P.chapter3Complete ? `<div class="actions" style="margin-top:10px"><button class="btn small" data-zone="fractured">Free roam — start in the Fractured Multiverse</button></div>
        <p>Rewind Wraiths ambush you on the bigger islands. Six Memory Shards and three lore pages are hidden here, plus one quiet place. The rift gate on the first island goes back to Battle City.</p>` : '<p><span class="tag no">Locked</span> Complete Chapter 3 to roam here; after that the rift gate in the Battle City plaza leads in.</p>')
        : w.id === 'forgotten' ? (P.chapter4Complete ? `<div class="actions" style="margin-top:10px"><button class="btn small" data-zone="forgotten">Free roam — start in the Forgotten Dimension</button></div>
        <p>Nulls and Sand Soldiers roam the slabs; render drafts with energy to get around. Six Lost Save Files, five Abandoned Memories and three lore pages are here, plus one place nobody finished. Your friends wait at the camp, and the gate on the Loading Edge goes back to Battle City.</p>` : '<p><span class="tag no">Locked</span> Complete Chapter 4 to roam here; after that the draft gate at the west intersection leads in.</p>')
        : w.id === 'temple' ? (P.chapter5Complete ? `<div class="actions" style="margin-top:10px"><button class="btn small" data-zone="temple">Free roam — start in the Ancient Temple</button></div>
        <p>Stone guardians wake in the big rooms and the floor grows hands. Six Temple Relics, four hidden chambers, four inscriptions and two lore pages are here, plus one journal. The gate in the Sun Court goes back to Battle City.</p>` : '<p><span class="tag no">Locked</span> Complete Chapter 5 to roam here; after that the temple gate at the north-west intersection leads in.</p>')
        : w.id === 'spored' ? (P.chapter6Complete ? `<div class="actions" style="margin-top:10px"><button class="btn small" data-zone="spored">Free roam — start in the Spored Universe</button></div>
        <p>Sporelings, Cap Knights and Spore Spitters crawl out from under the caps. Six Lumen Seeds (three of them inside husks that only fire opens), two lore pages and one stash are here. ${P.sporeImmune ? 'The Queen is cured: the spores no longer overgrow you.' : 'Mind the spores; the Lumen Springs wash them off.'} The gate at the Landing goes back to Battle City.</p>` : '<p><span class="tag no">Locked</span> Complete Chapter 6 to roam here; after that the spore gate at the north-east intersection leads in.</p>')
        : w.id === 'shorts' ? (P.chapter7Complete ? `<div class="actions" style="margin-top:10px"><button class="btn small" data-zone="shorts">Free roam — start in the Animated Shorts Universe</button></div>
        <p>Wind-up Bots march out of the factory and some boxes breathe. Six Overdue Notices, two lore pages and a blooper reel are here; the lot restocks its boxes every visit, the prize wheel still spins if you hit the buzzer, and the couch is fine. ${P.choices?.ch7 === 'exile' ? 'Gavin is not here.' : 'Gavin sits by the fire at the title card.'} The painted door by the title card goes back to Battle City.</p>` : '<p><span class="tag no">Locked</span> Complete Chapter 7 to roam here; after that the painted door at the south-east intersection leads in.</p>')
        : w.id === 'afterlife' ? (P.chapter8Complete ? `<div class="actions" style="margin-top:10px"><button class="btn small" data-zone="afterlife">Free roam — start in the Gaming Afterlife</button></div>
        <p>Respawners and Pixel Wisps drift between the platforms; fall and you lose a little health and come back where you last stood. Five memory fragments (step on one to replay it), six 1UPs, two lore pages and one screen nobody should have to see are here. The Memory Core stays open and the triangle campfire burns on the Throne. The gate on the spawn platform goes back to Battle City.</p>` : '<p><span class="tag no">Locked</span> Complete Chapter 8 to roam here; after that the triangle gate at the far west road leads in.</p>')
        : w.id === 'convergence' ? (P.chapter9Complete ? `<div class="actions" style="margin-top:10px"><button class="btn small" data-zone="convergence">Free roam — start in the Convergence</button></div>
        <p>All six fronts are held, but skirmishes still break out: a front's natives and a Variant squad fight each other and you. ${P.choices?.ch9 === 'recruit' ? 'Variant Prime was spared: two War Variants fight beside you in every skirmish.' : P.choices?.ch9 === 'break' ? 'The Reality Engine is broken: no Reality Splicers.' : ''} Six Reality Shards (one per front), two lore pages and one quiet seam are here. The gate at the landing goes back to Battle City.</p>` : '<p><span class="tag no">Locked</span> Complete Chapter 9 to roam here; after that the convergence gate on the east road leads in.</p>')
        : w.id === 'lostsave' ? (P.chapter10Complete ? `<div class="actions" style="margin-top:10px"><button class="btn small" data-zone="lostsave">Free roam — start in the Lost Save</button></div>
        <p>The town is fully loaded, but Erasers and Attract Ghosts still turn up on the streets. Six Lost Tokens, two lore pages and the high score table are here. ${P.choices?.ch10 === 'promise' ? 'You kept your promise: forgotten abilities come back twice as fast here.' : P.choices?.ch10 === 'stop' ? 'You took the fragments back; the edges of the plaza are slowly unloading.' : ''} Wren waits on the bench at the Last Day plaza. The pixel door at the landing goes back to Battle City.</p>` : '<p><span class="tag no">Locked</span> Complete Chapter 10 to roam here; after that the pixel door on the south-west road leads in.</p>')
        : w.id === 'ascent' ? (P.chapter11Complete ? `<div class="actions" style="margin-top:10px"><button class="btn small" data-zone="ascent">Free roam — start in the Ascent</button></div>
        <p>Limiters and Hollow Crowns still patrol the tiers, and a Cap Pylon holds a Cap Field on the Ninth Level. Omnipotent God drains half as much up here and levels twice as fast${P.choices?.ch11 === 'raise' ? ' (twice again: you raised the ceiling)' : ''}. Six Halo Fragments, two lore pages and one place below the stair are here. ${P.choices?.ch11 === 'shatter' ? 'The ceiling over the Summit is gone, and the Forgotten God fades slower.' : P.choices?.ch11 === 'raise' ? 'The ceiling over the Summit was raised and still hangs there.' : ''} Wren waits at the camp on the Threshold. The beam at the Threshold goes back to Battle City.</p>` : '<p><span class="tag no">Locked</span> Complete Chapter 11 to roam here; after that the white beam on the far east road leads up.</p>')
        : w.id === 'zeropoint' ? (P.chapter12Complete ? `<div class="actions" style="margin-top:10px"><button class="btn small" data-zone="zeropoint">Free roam — start at the Zero Point</button></div>
        <p>ZERO is still now and the six rifts are closed, but Singularities and the Collapsed still climb out on the rift islands. Six Keepsakes (one per island), two lore pages and one save below the Landing are here. ${P.choices?.ch12 === 'recreate' ? 'You recreated the multiverse: ZERO is gone, and the floors are a blank page.' : P.choices?.ch12 === 'together' ? 'You held it up together: your friends sit around the fire on the Landing.' : P.choices?.ch12 === 'restore' ? 'You restored the multiverse: ZERO is whole, white and still.' : ''} Wren keeps the fire going on the Landing. The white door at the Landing goes back to Battle City.</p>` : '<p><span class="tag no">Locked</span> Complete Chapter 12 to roam here; after that the white door on the far north-west road leads in.</p>')
        : w.available ? `<div class="actions" style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap">${tod.map(([n, t]) => `<button class="btn small" data-t="${t}">Free roam — ${n}</button>`).join('')}</div>
        <p>Glitch Rifts open around you as you explore; secrets, lore pages and the restoration terminal are all here. Press C to switch between Colton and Isaiah. ${this.formsNote()}</p>` : ''}</div>`).join('')}</div>`;
    b.querySelectorAll('[data-t]').forEach((x) => { x.onclick = () => { this.click(); this.app.startFreeRoam({ time: parseFloat(x.dataset.t) }); }; });
    b.querySelectorAll('[data-zone]').forEach((x) => { x.onclick = () => { this.click(); this.app.startFreeRoam({ time: 0.93, zone: x.dataset.zone }); }; });
  }

  formsNote() {
    const P = this.profile.data;
    return [
      P.forms.maxpower ? 'Maximum Power is unlocked.' : 'Maximum Power unlocks in Chapter 1.',
      P.forms.atomic || P.chapter2Complete ? 'Atomic Zero is unlocked.' : 'Atomic Zero unlocks in Chapter 2.',
      P.labFound ? 'Bryar\'s workshop is open (elevator at the construction site); shards you earn here are spent there.' : 'Bryar\'s workshop opens in Chapter 2.',
      P.chapter3Complete ? 'The rift gate in the plaza leads to the Fractured Multiverse.' : '',
      P.chapter4Complete ? 'The draft gate at the west intersection leads to the Forgotten Dimension.' : '',
      P.chapter5Complete ? 'The temple gate at the north-west intersection leads to the Ancient Temple.' : '',
      P.chapter6Complete ? 'The spore gate at the north-east intersection leads to the Spored Universe.' : '',
      P.chapter7Complete ? 'The painted door at the south-east intersection leads to the Animated Shorts Universe.' : '',
      P.chapter8Complete ? 'The triangle gate on the far west road leads to the Gaming Afterlife.' : '',
      P.chapter9Complete ? 'The convergence gate on the east road leads to the Convergence.' : '',
      P.chapter10Complete ? 'The pixel door on the south-west road leads to the Lost Save.' : '',
      P.chapter11Complete ? 'The white beam on the far east road leads up to the Ascent.' : '',
      P.chapter12Complete ? 'The white door on the far north-west road leads to the Zero Point.' : '',
      P.devilsGrasp ? 'Devil\'s Grasp replaces Rift Barrage as Colton\'s base-form ultimate.' : '',
      (P.assists || []).length ? `Friend assists: ${(P.assists || []).length} (${this.assistKeys}).` : '',
      P.corruptedForm ? 'Corrupted Colton is unlocked (hold T in Atomic Zero).' : '',
      P.afterlifeForm ? `Gaming Afterlife is unlocked (keep holding ${this.app.touch?.active ? 'POWER' : 'T'} for about a second, past the Atomic Zero cue).` : '',
      P.omniGodForm || P.chapter9Complete ? `Omnipotent God is unlocked (in the Gaming Afterlife form, hold ${this.app.touch?.active ? 'POWER' : 'T'}).` : '',
      P.forgottenGodForm || P.chapter11Complete ? `The Forgotten God is unlocked (at Omnipotent God Level 12, hold ${this.app.touch?.active ? 'POWER' : 'T'}).` : '',
    ].filter(Boolean).join(' ');
  }

  multiplayerScreen() {
    this.screenBody.innerHTML = `<p class="muted"><b>Multiplayer is not in this build.</b> This vertical slice is single-player only. The modes below are part of the design and are listed so you know what is planned — none of them can be started yet. The code is split into modules (actors, combat, world, UI) so networked players can be added later.</p>
      <div class="grid">${MP_MODES.map(([n, d]) => `<div class="card locked"><h3>${esc(n)}</h3><p>${esc(d)}</p><p><span class="tag no">Not in this build</span></p></div>`).join('')}</div>
      <p class="muted" style="margin-top:14px">Want a custom fight right now? Sandbox lets you set up your own battle against glitches, Echo variants, corrupted Coltons, Nulls, Sand Soldiers, Ezra, Darth Raylee, Corrupted Zero Colton, the Storm Sand King, stone guardians, Corrupted Brady, the Fungus Queen, either Gavin, Alternate Omnipotent Colton, War Variants, Variant Prime, Erasers, Attract Ghosts, the Forgotten Player, Limiters, Hollow Crowns, the Limit, Singularities, the Collapsed or the Collapse.</p>
      <button class="btn" data-act="sb">Open Sandbox</button>`;
    this.screenBody.querySelector('[data-act=sb]').onclick = () => { this.click(); this.open('sandbox'); };
  }

  sandboxScreen() {
    const prev = this.profile.data.sandbox || {};
    const corrOk = !!(this.profile.data.corruptedForm || this.profile.data.chapter3Complete);
    const afterOk = !!(this.profile.data.afterlifeForm || this.profile.data.chapter8Complete);
    const omniOk = !!(this.profile.data.omniGodForm || this.profile.data.chapter9Complete);
    const fgOk = !!(this.profile.data.forgottenGodForm || this.profile.data.chapter11Complete);
    const nAssist = (this.profile.data.assists || []).length;
    const o = { glitchling: 4, sentry: 1, brute: 0, wraith: 0, null: 0, sandsoldier: 0, guardian: 0, grasp: 0, sporeling: 0, capKnight: 0, spitter: 0, windupBot: 0, mimic: 0, respawner: 0, wisp: 0, warVariant: 0, splicer: 0, eraser: 0, attractGhost: 0, limiter: 0, hollowCrown: 0, singularity: 0, collapsed: 0, assists: true, boss: 'none', bossPhase: 1, echo: 'none', companion: true, playAs: 'colton', waves: false, infiniteEnergy: false, startMax: 'none', atomic: true, time: 0.92, weather: 'clear', ...prev };
    if (o.boss === true) o.boss = 'ezra'; if (o.boss === false) o.boss = 'none';
    if (o.startMax === true) o.startMax = 'maxpower'; if (o.startMax === false) o.startMax = 'none';
    if (o.startMax === 'corrupted' && !corrOk) o.startMax = 'atomic';
    if (o.startMax === 'afterlife' && !afterOk) o.startMax = 'maxpower';
    if (o.startMax === 'omnigod' && !omniOk) o.startMax = afterOk ? 'afterlife' : 'maxpower';
    if (o.startMax === 'forgottengod' && !fgOk) o.startMax = omniOk ? 'omnigod' : 'maxpower';
    const b = this.screenBody;
    const num = (k, label, max) => `<div class="row"><label>${label}</label><span><input type="range" min="0" max="${max}" step="1" value="${o[k]}" data-k="${k}"><span class="val">${o[k]}</span></span></div>`;
    const chk = (k, label) => `<div class="row"><label>${label}</label><input type="checkbox" data-k="${k}" ${o[k] ? 'checked' : ''}></div>`;
    const sel = (k, label, opts) => `<div class="row"><label>${label}</label><select data-k="${k}">${opts.map(([v, n]) => `<option value="${v}" ${String(o[k]) === String(v) ? 'selected' : ''}>${n}</option>`).join('')}</select></div>`;
    b.innerHTML = `<p class="muted">Build a custom battle. Everything from Chapters 1–12 is available here, including Maximum Power, Atomic Zero and switching to Isaiah${corrOk ? ' and Corrupted Colton' : ' (Corrupted Colton after Chapter 3)'}. Picking Corrupted Zero Colton moves the fight to the Zero Point, the Storm Sand King to the Deleted Desert, Corrupted Brady to the Sanctum of the Hand, the Fungus Queen to her garden, either Gavin to the BOX OFFICE soundstage, Alternate Omnipotent Colton to the Throne of Triangles in the Gaming Afterlife, Variant Prime to the Collision Point, the Forgotten Player to the Last Day plaza the Limit to the Summit of the Ascent (in its last phase, hold T in Base Form to let go into the Forgotten God) and the Collapse to the Core of the Zero Point (it still moves the fight through Battle City, the Gaming Afterlife and the Convergence; pick a phase to start in another universe). Friend assists you have earned in the story can be called here (${nAssist ? `${nAssist} earned` : 'none earned yet — rescue friends in Chapter 4'}). Sandbox battles are not saved.</p>
      <div class="section-title">ENEMIES</div>${num('glitchling', 'Glitchlings', 12)}${num('sentry', 'Sentries (flying)', 8)}${num('brute', 'Brutes', 4)}${num('wraith', 'Rewind Wraiths', 6)}${num('null', 'Nulls (energy renders them)', 8)}${num('sandsoldier', 'Sand Soldiers', 6)}${num('guardian', 'Temple guardians (parry to crack)', 4)}${num('grasp', 'Grasping Hands (rise under you)', 6)}${num('sporeling', 'Sporelings (burst into spores)', 10)}${num('capKnight', 'Cap Knights (flank or burn the cap)', 4)}${num('spitter', 'Spore Spitters (rooted)', 4)}${num('windupBot', 'Wind-up Bots (hit them while they rewind)', 6)}${num('mimic', 'Box Mimics', 6)}${num('respawner', 'Respawners (break the triangle they leave)', 6)}${num('wisp', 'Pixel Wisps (flying, phase out)', 6)}${num('warVariant', 'War Variants (rally in groups of 3)', 8)}${num('splicer', 'Reality Splicers (flying, splice the ground)', 4)}${num('eraser', 'Erasers (make you forget an ability)', 6)}${num('attractGhost', 'Attract Ghosts (learn repeated attacks)', 6)}${num('limiter', 'Limiters (flying, cap your damage)', 4)}${num('hollowCrown', 'Hollow Crowns (steal Omnipotent God levels)', 4)}${num('singularity', 'Singularities (flying, pull you in)', 4)}${num('collapsed', 'The Collapsed (split in two)', 4)}${chk('waves', 'Endless waves (respawn when cleared)')}
      ${sel('echo', 'Elite', [['none', 'None'], ['zander', 'Echo Zander'], ['gabe', 'Echo Gabe'], ['mason', 'Echo Mason'], ['burnout', 'Burnout Colton'], ['hollow', 'Hollow Colton'], ['rift', 'Rift Colton']])}
      <div class="section-title">BOSS</div>${sel('boss', 'Boss', [['none', 'None'], ['ezra', 'Rift Master Ezra (plaza)'], ['raylee', 'Darth Raylee (park)'], ['zero', 'Corrupted Zero Colton (Zero Point)'], ['king', 'The Storm Sand King (Deleted Desert)'], ['brady', 'Corrupted Brady (Sanctum of the Hand)'], ['queen', 'The Fungus Queen (Queen\'s Garden)'], ['gavin', 'Gavin™ — the Counterfeit (BOX OFFICE)'], ['gavinreal', 'Gavin, Unboxed (BOX OFFICE)'], ['omni', 'Alternate Omnipotent Colton (Throne of Triangles)'], ['prime', 'Variant Prime (Collision Point)'], ['player2', 'The Forgotten Player (Last Day plaza)'], ['limit', 'The Limit (Summit of the Ascent)'], ['collapse', 'The Collapse (Zero Point → four universes)']])}
      ${sel('bossPhase', 'Starting phase', [[1, 'Phase I'], [2, 'Phase II'], [3, 'Phase III']])}
      <div class="section-title">PLAYER</div>${chk('companion', 'Bring the second hero (C switches)')}${sel('playAs', 'Start as', [['colton', 'Colton'], ['isaiah', 'Isaiah']])}
      ${sel('startMax', 'Colton starts in', [['none', 'Base Form'], ['maxpower', 'Maximum Power'], ['atomic', 'Atomic Zero'], ...(corrOk ? [['corrupted', 'Corrupted Colton']] : []), ...(afterOk ? [['afterlife', 'Gaming Afterlife']] : []), ...(omniOk ? [['omnigod', 'Omnipotent God (Level 1)']] : []), ...(fgOk ? [['forgottengod', 'Forgotten God']] : [])])}${chk('atomic', `Atomic Zero available (hold ${this.app.touch?.active ? 'POWER' : 'T'})`)}${chk('infiniteEnergy', 'Infinite energy and meters')}${nAssist ? chk('assists', `Friend assists (${this.assistKeys})`) : ''}
      <div class="section-title">ENVIRONMENT</div>
      ${sel('time', 'Time of day', [[0.92, 'Night'], [0.27, 'Dawn'], [0.45, 'Day'], [0.74, 'Dusk']])}
      ${sel('weather', 'Weather', [['clear', 'Clear'], ['rain', 'Storm']])}
      <div style="margin-top:18px"><button class="btn primary" data-act="go">Start battle</button></div>`;
    b.querySelectorAll('[data-k]').forEach((inp) => {
      const k = inp.dataset.k;
      inp.oninput = inp.onchange = () => {
        if (inp.type === 'checkbox') o[k] = inp.checked;
        else if (inp.type === 'range') { o[k] = parseInt(inp.value, 10); inp.nextElementSibling.textContent = inp.value; }
        else o[k] = k === 'time' || k === 'bossPhase' ? parseFloat(inp.value) : inp.value;
      };
    });
    b.querySelector('[data-act=go]').onclick = () => {
      this.click();
      if (o.boss === 'none' && o.echo === 'none' && o.glitchling + o.sentry + o.brute + o.wraith + o.null + o.sandsoldier + (o.guardian || 0) + (o.sporeling || 0) + (o.capKnight || 0) + (o.spitter || 0) + (o.windupBot || 0) + (o.mimic || 0) + (o.respawner || 0) + (o.wisp || 0) + (o.warVariant || 0) + (o.splicer || 0) + (o.eraser || 0) + (o.attractGhost || 0) + (o.limiter || 0) + (o.hollowCrown || 0) + (o.singularity || 0) + (o.collapsed || 0) === 0) { o.glitchling = 1; }
      this.profile.data.sandbox = { ...o }; this.profile.save();
      const run = { ...o, boss: o.boss === 'none' ? false : o.boss, echo: o.echo === 'none' ? null : o.echo, startMax: o.startMax === 'none' ? false : o.startMax };
      if (run.startMax === 'atomic' || run.startMax === 'corrupted' || run.startMax === 'afterlife' || run.startMax === 'omnigod' || run.startMax === 'forgottengod') run.atomic = true;
      this.app.startSandbox(run);
    };
  }

  charactersScreen() {
    const b = this.screenBody;
    const tagCls = { playable: 'ok', assist: 'ally', companion: 'ally', boss: 'boss', echo: 'boss', variant: 'boss', enemy: 'boss', ally: 'ally', planned: 'no', secret: 'secret' };
    const seenEzra = (this.profile.data.stats.bossesDefeated || 0) > 0 || this.profile.data.chapter1Complete;
    const seenZero = !!(this.profile.data.chapter3Complete || this.profile.data.achievements?.zero);
    const seenKing = !!(this.profile.data.chapter4Complete || this.profile.data.achievements?.sandking);
    const seenBrady = !!(this.profile.data.chapter5Complete || this.profile.data.achievements?.brady);
    const seenQueen = !!(this.profile.data.chapter6Complete || this.profile.data.achievements?.queen);
    const seenFake = !!(this.profile.data.chapter7Complete || this.profile.data.achievements?.gavin_boss);
    const seenOmni = !!(this.profile.data.chapter8Complete || this.profile.data.achievements?.omni_boss);
    const seenPrime = !!(this.profile.data.chapter9Complete || this.profile.data.achievements?.prime_boss);
    const seenWren = !!(this.profile.data.chapter10Complete || this.profile.data.achievements?.reveal);
    const seenLimit = !!(this.profile.data.chapter11Complete || this.profile.data.achievements?.limit_boss);
    const seenCollapse = !!(this.profile.data.chapter12Complete || this.profile.data.achievements?.collapse_boss);
    b.innerHTML = `<p class="muted">The full roster from the design. Colton and Isaiah are playable (press C to switch). Ezra, Darth Raylee and Corrupted Zero Colton are boss variants; Zander, Gabe and Mason appear as hostile Echo variants, and Burnout, Hollow and Rift Colton as corrupted Coltons from broken timelines; Bryar runs the workshop. Spencer, Paisley and Boadie are friend assists from deleted timelines, Jluws and Chaos keep the camp in the Forgotten Dimension, and the Storm Sand King rules its desert. Brady is the Chapter 5 boss, taken by the Devil's Hand. Gavin is rescued in Chapter 6 and joins as a friend assist; the Fungus Queen is its boss. In Chapter 7 a counterfeit Gavin™ hosts a game show — or Gavin does, if he stops trusting you. In Chapter 8 Colton meets the version of himself that kept going: Alternate Omnipotent Colton. Everyone else is planned for later builds. Click a 3D character to view them.</p>
      <div class="grid">${ROSTER.map((c) => {
        const secret = c.status === 'secret';
        const hidden = (c.id === 'ezra' && !seenEzra) || (c.id === 'zero' && !seenZero) || (c.id === 'sandking' && !seenKing) || (c.id === 'brady' && !seenBrady) || (c.id === 'fungusqueen' && !seenQueen) || (c.id === 'gavinfake' && !seenFake) || (c.id === 'omnicolton' && !seenOmni) || (c.id === 'variantprime' && !seenPrime) || (c.id === 'forgottenplayer' && !seenWren) || (c.id === 'limit' && !seenLimit) || (c.id === 'collapse' && !seenCollapse);
        return `<div class="card ${c.look ? 'click' : 'locked'}" data-id="${c.id}"><h3>${secret ? '???' : esc(c.name)}</h3><span class="tag ${tagCls[c.status]}">${STATUS_LABEL[c.status]}</span><p>${secret ? 'A secret yet to be discovered.' : esc(c.style)}</p>${c.detail && !hidden ? `<p>${esc(c.detail)}</p>` : hidden ? `<p>${c.id === 'zero' ? 'Reach the Zero Point in Chapter 3 to learn more.' : c.id === 'sandking' ? 'Reach the Deleted Desert in Chapter 4 to learn more.' : c.id === 'brady' ? 'Reach the Sanctum of the Hand in Chapter 5 to learn more.' : c.id === 'fungusqueen' ? 'Reach the Queen\'s Garden in Chapter 6 to learn more.' : c.id === 'gavinfake' ? 'Reach the BOX OFFICE soundstage in Chapter 7 to learn more.' : c.id === 'omnicolton' ? 'Reach the Throne of Triangles in Chapter 8 to learn more.' : c.id === 'variantprime' ? 'Reach the Collision Point in Chapter 9 to learn more.' : c.id === 'forgottenplayer' ? 'Reach the Last Day plaza in Chapter 10 to learn more.' : c.id === 'limit' ? 'Reach the Summit of the Ascent in Chapter 11 to learn more.' : c.id === 'collapse' ? 'Reach the Core of the Zero Point in Chapter 12 to learn more.' : 'Reach the plaza in Chapter 1 to learn more.'}</p>` : ''}</div>`;
      }).join('')}</div>`;
    b.querySelectorAll('.card.click').forEach((c) => {
      c.onclick = () => {
        this.click();
        b.querySelectorAll('.card').forEach((x) => x.classList.remove('sel'));
        c.classList.add('sel');
        this.app.game.menuFocus(c.dataset.id);
      };
    });
    this.app.game.menuFocus('colton');
    b.querySelector('[data-id=colton]').classList.add('sel');
  }

  formsScreen() {
    const b = this.screenBody;
    const unlocked = this.profile.data.forms;
    b.innerHTML = `<p class="muted">Colton's transformations. Base Form, Maximum Power, Atomic Zero, Corrupted Colton, the Gaming Afterlife, Omnipotent God (Levels 1–12) and the Forgotten God are fully playable in this build — each changes how he fights, not just how he looks. The forms below that are not built are listed as planned.</p>
      ${['base', 'maxpower', 'atomic', 'corrupted', 'afterlife', 'omnigod', 'forgottengod'].map((id) => {
        const f = FORMS[id];
        const ok = !!unlocked[id] || (id === 'atomic' && this.profile.data.chapter2Complete) || (id === 'corrupted' && this.profile.data.corruptedForm) || (id === 'afterlife' && (this.profile.data.afterlifeForm || this.profile.data.chapter8Complete)) || (id === 'omnigod' && (this.profile.data.omniGodForm || this.profile.data.chapter9Complete)) || (id === 'forgottengod' && (this.profile.data.forgottenGodForm || this.profile.data.chapter11Complete));
        const cost = id === 'maxpower' ? `<p>Energy cost: needs a full transformation charge (filled by fighting); drains ${f.drain}/s while active. Tap T.</p>`
          : id === 'atomic' ? `<p>Energy cost: hold T with a full charge, or hold T in Maximum Power for 25 energy. Drains ${f.drain}/s — running dry causes a meltdown: 10 s exhausted and 20% less max health until you next respawn.</p>`
          : id === 'corrupted' ? `<p>Cost: hold T in Atomic Zero with at least 35% health. Uses no energy — it drains ${f.hpDrain}% of your health per second instead, and attacks heal you a little. Below 15% health it throws you out and leaves you exhausted.</p>`
          : id === 'afterlife' ? `<p>Energy cost: keep holding T past the Atomic Zero cue (about a second) — with a full transformation charge, or from Maximum Power for 30 energy. Drains ${f.drain}/s; running dry leaves you exhausted for 8 s. One Extra Life per transformation (two if Colton remembered in Chapter 8).</p>`
          : id === 'omnigod' ? `<p>Energy cost: from the Gaming Afterlife form, hold T for 40 energy. Drains ${f.drain} + 1.1 × level energy per second (6.1/s at Level 1, 18.2/s at Level 12), so every level you climb makes the form harder to keep. Landed hits give a little back. Running dry leaves you exhausted for 10 s.</p>`
          : id === 'forgottengod' ? `<p>Cost: no energy drain — energy regenerates as in Base Form. Reach Omnipotent God Level 12 and keep holding T for about a second (in the Limit's last phase, hold T in Base Form). The price is FADING: every 8 s Colton forgets one ability (block, blink, friend assists, switching heroes). Forgotten Strikes buy time, killing an erased enemy brings one back, and when there is nothing left to forget he falls out of the form, exhausted. Reverting remembers everything.</p>` : '';
        const lockTxt = id === 'corrupted' ? 'Chapter 3 — keep the fragment' : id === 'afterlife' ? 'Unlocks in Chapter 8' : id === 'omnigod' ? 'Unlocks in Chapter 9' : id === 'forgottengod' ? 'Unlocks in Chapter 11' : `Unlocks in Chapter ${f.chapter || 1}`;
        return `<div class="card click" data-f="${id}" style="margin-bottom:10px"><h3>${f.name} <span class="tag ${ok ? 'ok' : 'no'}">${ok ? 'Unlocked' : lockTxt}</span></h3><p>${esc(f.desc)}</p><p>${f.traits.map((t) => '▸ ' + esc(t)).join('<br>')}</p>${cost}</div>`;
      }).join('')}
      <div class="section-title">PLANNED FORMS</div>
      <div class="grid">${ARCHIVE.filter((f) => !FORMS[f.id]).map((f) => `<div class="card locked"><h3>${esc(f.name)}</h3><span class="tag no">Not in this build</span>${f.note ? `<p>${esc(f.note)}</p>` : ''}</div>`).join('')}</div>`;
    b.querySelectorAll('[data-f]').forEach((c) => { c.onclick = () => { this.click(); this.app.game.menuFocus('colton', c.dataset.f); }; });
    this.app.game.menuFocus('colton', 'base');
  }

  extrasScreen(tab = 'music') {
    const b = this.screenBody;
    const tabs = [['music', 'Soundtrack'], ['lore', 'Lore Archive'], ['ach', 'Achievements'], ['endings', 'Endings'], ['controls', 'Controls'], ['credits', 'Credits']];
    b.innerHTML = `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">${tabs.map(([id, n]) => `<button class="btn small ${id === tab ? 'primary' : ''}" data-tab="${id}">${n}</button>`).join('')}</div><div class="tabbody"></div>`;
    b.querySelectorAll('[data-tab]').forEach((x) => { x.onclick = () => { this.click(); this.extrasScreen(x.dataset.tab); }; });
    const t = b.querySelector('.tabbody');
    if (tab === 'music') this.musicTab(t);
    if (tab === 'lore') this.loreTab(t);
    if (tab === 'ach') this.achTab(t);
    if (tab === 'endings') this.endingsTab(t);
    if (tab === 'controls') t.innerHTML = this.controlsHtml();
    if (tab === 'credits') t.innerHTML = this.creditsHtml();
  }

  musicTab(t) {
    const tracks = this.profile.data.tracks;
    const render = () => {
      t.innerHTML = `<p class="muted">Original procedural score, synthesised live. Tracks unlock as you hear them in game.</p>` + GALLERY.map((gal) => {
        const ok = !!tracks[gal.id];
        const tr = TRACKS[gal.track];
        const title = gal.title || tr.title;
        return `<div class="track ${this.previewTrack === gal.id ? 'playing' : ''}"><div class="tn"><b>${ok ? esc(title) : '??? — locked'}</b><span>${ok ? `${tr.bpm} BPM` : 'Keep playing to unlock'}</span></div>${ok ? `<button class="btn small" data-g="${gal.id}">${this.previewTrack === gal.id ? 'Playing' : 'Play'}</button>` : ''}</div>`;
      }).join('') + `<div style="margin-top:8px"><button class="btn small" data-g="__menu">Back to menu theme</button></div>`;
      t.querySelectorAll('[data-g]').forEach((x) => {
        x.onclick = () => {
          this.click();
          const id = x.dataset.g;
          const m = this.app.music;
          if (id === '__menu') { this.previewTrack = null; m.setFlags({ maxpower: false, intensity: 0 }); m.play('menu', { now: true }); render(); return; }
          const gal = GALLERY.find((q) => q.id === id);
          this.previewTrack = id;
          m.setFlags({ maxpower: false, intensity: 0, ...gal.flags });
          m.play(gal.track, { now: true });
          render();
        };
      });
    };
    render();
  }

  loreTab(t) {
    const L = this.profile.data.lore;
    const n = LORE.filter((l) => L[l.id]).length;
    t.innerHTML = `<p class="muted">${n} / ${LORE.length} pages found. Pages are hidden around Battle City — on streets, rooftops and stranger places — and on the islands of the Fractured Multiverse.</p>` +
      LORE.map((l) => L[l.id] ? `<div class="card" style="margin-bottom:8px"><h3>${esc(l.title)}</h3><p>${esc(l.text)}</p></div>` : `<div class="card locked" style="margin-bottom:8px"><h3>??? — missing page</h3></div>`).join('');
  }

  /** The three endings of Chapter 12 and the bonds that decide the third. */
  endingsTab(t) {
    const P = this.profile.data, seen = new Set(P.endingsSeen || []);
    const c = this.app.defaultChoices(12);
    const E = [
      ['restore', 'Restore — Everything As It Was', 'Put the Zero Point back together. Every world returns to the way it was before it broke.'],
      ['recreate', 'Recreate — A Blank Page', 'Draw every world again, fresh, with nothing underneath to fall into.'],
      ['together', 'Together — Everyone Came', `Share the Zero Point out so nobody holds it alone. Needs ${BONDS_NEEDED} of the ${BONDS12.length} bonds at the final decision.`],
    ];
    t.innerHTML = `<p class="muted">${seen.size} / 3 endings seen. The ending is chosen at the end of Chapter 12; play it again (New Game → Chapter 12) to choose differently. ${P.bondsBest ? `Most bonds brought to the decision: ${P.bondsBest} / ${BONDS12.length}.` : ''}</p>
      <div class="grid">${E.map(([id, n, d]) => `<div class="card ${seen.has(id) ? '' : 'locked'}"><h3>${esc(n)} ${seen.has(id) ? '<span class="tag ok">Seen</span>' : '<span class="tag no">Not seen</span>'}</h3><p>${esc(d)}</p>${seen.has(id) && P.choices?.ch12 === id ? '<p class="note">Your current ending (free roam follows it).</p>' : ''}</div>`).join('')}</div>
      <div class="section-title">BONDS (FROM THIS PROFILE'S CHOICES${P.choices?.ch10 ? '' : ' — DEFAULTS WHERE NONE ARE SAVED'})</div>
      <div class="grid">${BONDS12.map((b) => { const held = b.id === 'rifts' ? null : !!b.test(c); return `<div class="card ${held === false ? 'locked' : ''}"><h3>${esc(b.name)} ${held === true ? '<span class="tag ok">Bond</span>' : held === false ? '<span class="tag no">No bond</span>' : '<span class="tag">Chapter 12</span>'}</h3><p>${esc(b.yes)}</p></div>`; }).join('')}</div>`;
  }

  achTab(t) {
    const A = this.profile.data.achievements;
    const n = ACHIEVEMENTS.filter((a) => A[a.id]).length;
    t.innerHTML = `<p class="muted">${n} / ${ACHIEVEMENTS.length} unlocked. Secret achievements stay hidden until found.</p><div class="grid">` +
      ACHIEVEMENTS.map((a) => {
        const ok = !!A[a.id];
        const hide = a.secret && !ok;
        return `<div class="card ${ok ? '' : 'locked'}"><h3>${hide ? 'Secret achievement' : esc(a.name)} ${ok ? '<span class="tag ok">✓</span>' : ''}</h3><p>${hide ? 'Find it in Battle City.' : esc(a.desc)}</p></div>`;
      }).join('') + '</div>';
  }

  /** How friend assists are called with the current controls. */
  get assistKeys() { return this.app.touch?.active ? 'their round buttons' : 'keys 1–6'; }

  controlsHtml() {
    const touch = this.app.touch?.active ? `<div class="section-title" style="margin-top:0">TOUCH CONTROLS</div><table class="controls-table">${TOUCH_HELP.map(([a, k]) => `<tr><td>${esc(a)}</td><td><span class="tkey">${esc(k)}</span></td></tr>`).join('')}</table>
      <p class="muted" style="margin-top:10px">Button size and camera speed are in Settings → Touch. A keyboard, mouse or gamepad still works and switches the on-screen controls off until the screen is touched again.</p><div class="section-title">KEYBOARD AND MOUSE</div>` : '';
    return `${touch}<table class="controls-table">${CONTROLS_HELP.map(([a, k]) => `<tr><td>${esc(a)}</td><td><span class="kbd">${esc(k)}</span></td></tr>`).join('')}</table>
      <p class="muted" style="margin-top:12px">Combat tips: chain light attacks (up to 4) and press heavy at the end of a chain for a finisher. Hold heavy to charge: a short hold launches enemies, a full charge is a ground breaker. In the air, light attacks juggle and the third spikes. Tap Q right before a hit to parry, then attack to counter. Dodge at the last moment for a perfect dodge. Gamepad: left stick move, right stick camera, A jump, B dodge, X light, Y heavy, LB block, RB energy, LT portal, RT transform, D-pad up ultimate, D-pad down team, D-pad left interact, D-pad right switch hero, R3 lock, View call friend, L3 next friend, Start pause.</p>
      <p class="muted">Isaiah: his blocks refill energy, and his heavy finisher is a shield hammer. Atomic Zero hits hardest but drains fast — if energy hits zero you suffer a meltdown, so drop out (tap T) before it runs dry.</p>`;
  }

  creditsHtml() {
    return `<h3 style="font-size:18px">THE BATTLES: MULTIVERSAL COLLAPSE — Chapters 1–12</h3>
      <p class="muted">A fan-made, alternate and non-canon game continuity inspired by The Battles Cinematic Universe by Benton Studios. Its story is original and does not alter, replace or interfere with the official films or any official Benton Studios project.</p>
      <p class="muted">Everything here — 3D models, the city, effects, the soundtrack and sound effects — is generated in code at runtime. Character designs are original stylised figures. Built with three.js.</p>
      <div class="section-title">WHAT THIS BUILD CONTAINS</div>
      <p class="muted">Chapter 1: one destructible Battle City district, playable Colton, third-person movement and camera, combat with combos, dodge, block/parry/counter, energy attacks, portals, Maximum Power, AI enemies, Isaiah as an AI companion and a three-phase boss (Rift Master Ezra).</p>
      <p class="muted">Chapter 2: Isaiah playable with his own defensive kit and free switching between the two heroes, Atomic Zero with meltdown risk, Echo variants of Zander, Gabe and Mason, Bryar's underground workshop with shard upgrades earned in play, a three-phase Darth Raylee fight with Light Beacons, and a saved end-of-chapter choice.</p>
      <p class="muted">Chapter 3: the first stretch of the Fractured Multiverse — floating islands of broken timelines with void falls, phasing bridges and Timeline Locks — Rewind Wraiths, three corrupted Coltons (Burnout, Hollow and Rift), a three-phase Corrupted Zero Colton who adapts to your attacks, splits and corrupts you, the Corrupted Colton form, and a second saved choice. The Chapter 2 choice changes the Chapter 3 boss fight.</p>
      <p class="muted">Chapter 4: the Forgotten Dimension — an unfinished world of wireframe drafts that energy attacks render solid — Nulls and Sand Soldiers, three friends from deleted timelines (Spencer, Paisley and Boadie) rescued as callable friend assists, Jluws and Chaos's camp, abandoned memories and Lost Save Files, a three-phase Storm Sand King with a moving storm eye and Sandfall shelters, and a third saved choice. The Chapter 3 choice changes how Chapter 4 opens.</p>
      <p class="muted">Chapter 5: the Ancient Temple — a dark Hall of Glyphs read by Brady's lantern, four hidden chambers behind cracked walls, a Gallery of Mirrors that bends sunlight onto a seal, stone guardians that only crack when parried or caught after a slam, Grasping Hands that rise from the floor, a three-phase Corrupted Brady (the Hand detaches and fights on its own, then Brady fights back from inside), and a fourth saved choice that gives either a fifth friend assist or a new ultimate.</p>
      <p class="muted">Chapter 6: the Spored Universe — a corrupted fungal world with spore clouds that overgrow you, Lumen Springs that wash them off, a mycelium wall and Root Locks that only fire (energy) burns, bounce caps up to shelf fungi, Sporelings, Cap Knights and Spore Spitters, Gavin rescued from a cocoon as a sixth friend assist (Mystery Box), a three-phase Fungus Queen (Spore Hearts, then uprooted, then the Great Bloom), and a fifth saved choice that sets how much Gavin trusts you.</p>
      <p class="muted">Chapter 7: the Animated Shorts Universe — a comedic cartoon world with ink outlines and cartoon physics (big falls squash you instead of hurting) — Wind-up Bots that run down and rewind, Box Mimics hiding among mystery boxes, a keycard hunt in the Box Lot, a conveyor-belt rescue, Overdue Notices and a couch that is fine; Gavin's trust (your earlier choices plus three moments in the chapter) decides whether the counterfeit Gavin™ or Gavin himself hosts BOX OFFICE, a three-phase game-show boss with a prize wheel you buzz, a shell game and an anvil finale; and a sixth saved choice (re-tool or smash the Box Press, or forgive or exile Gavin).</p>
      <p class="muted">Chapter 8: the Gaming Afterlife — floating platforms over a blue void (falling costs a little health and puts you back where you last stood), phase tiles that blink on a beat, bounce pads up to hidden ledges, Respawners that come back unless you break the triangle they leave, Pixel Wisps that phase out, five erased memories replayed as ghost scenes, 1UPs and a CONTINUE? screen, the Memory Core, the Gaming Afterlife form (Extra Life, Triangle Blast marks), a three-phase Alternate Omnipotent Colton whose crown of triangles grows to Level Twelve (break the crown to make him mortal, and interrupt or shelter from his Reality Rewrite), and a seventh saved choice (remember or release the memories). The Chapter 7 ending decides whether Gavin is there.</p>
      <p class="muted">Chapter 9: the Convergence — one round battlefield cut into six fronts, a slice of every world so far, each with its own ground and sky — a faction war where each world's natives and an army of alternate Coltons (War Variants, Variant Captains and Reality Splicers) fight each other as well as you, Reality Anchors to capture, champions who join the alliance if your earlier choices made them friends, the playable Omnipotent God form (Levels 1–12, earned hit by hit, with Reality Rewrite at Level Twelve), a three-phase Variant Prime with War Banners, world splicing and Total Convergence, and a choice about the Reality Engine.</p>
      <p class="muted">Chapter 10: the Lost Save — a half-loaded town from Colton's erased memories that loads in as you light its save beacons — Attract Ghosts that learn attacks you repeat, two-player pads solved by switching heroes, Erasers whose hits make you forget an ability, the reveal of the Forgotten Player, a three-phase boss fight with Memories, Save States and the NOBODY CAME channel, and a choice about the fragments.</p>
      <p class="muted">Chapter 11: the Ascent — a stair of floating tiers above the sky, reached by a beam from Battle City, where Omnipotent God drains half as much and levels twice as fast — Level Gates that only open for Omnipotent God at Level III, VI, IX and XII, Level Wells, Limiters that cap your damage and lock your level, Hollow Crowns that steal your levels, a Cap Field, the exclusive non-canon Forgotten God form (Erase, Unseen Step, UNWRITE, and Fading: it costs abilities, not energy), a three-phase Limit (damage caps, Cap Pylons that hold you at Maximum Power, then a falling ceiling and the Re-measure beam) and a choice about the ceiling.</p>
      <p class="muted">Chapter 12: the Zero Point — white floors over an ink-black void around ZERO, reached by a white door from Battle City — six rifts that pour the earlier worlds into ZERO (beat what comes through, break the Rift Heart; friends your choices earned come through closed rifts), Singularities that pull you in, the Collapsed that split into two enemies, a four-phase final boss, the Collapse, that adapts to the form you use and moves the fight from the Zero Point to Battle City, the Gaming Afterlife and the Convergence with a new piece of music in each (the Pull, Falling Worlds, GAME OVER triangles, the ZERO COUNTDOWN), and the final decision: restore or recreate the multiverse — or, with enough bonds, hold it up together. Three endings, epilogues for every bond, credits and an Endings gallery.</p>
      <p class="muted">Also: autosave and three manual save slots, Sandbox mode, free roam, secrets, lore and achievements.</p>
      <div class="section-title">NOT YET BUILT</div>
      <p class="muted">Other worlds, the rest of the playable roster (the friends from Chapters 4–7 are assists, not playable characters), further transformations, multiplayer, character creator and skill trees. They are listed in the menus only as planned content. The story itself is complete: all twelve chapters and the three endings are in this build.</p>`;
  }

  // ---------------------------------------------------------------- settings (shared)
  settingsPanel(container) {
    const S = this.settings;
    const row = (label, input) => `<div class="row"><label>${label}</label><span>${input}</span></div>`;
    const range = (k, min, max, step, fmt = (v) => v) => `<input type="range" min="${min}" max="${max}" step="${step}" value="${S.get(k)}" data-k="${k}"><span class="val" data-v="${k}">${fmt(S.get(k))}</span>`;
    const chk = (k) => `<input type="checkbox" data-k="${k}" ${S.get(k) ? 'checked' : ''}>`;
    const pct = (v) => Math.round(v * 100) + '%';
    container.innerHTML = `
      <div class="section-title">GRAPHICS</div>
      ${row('Graphics mode', `<select data-k="graphics">${Object.entries(GRAPHICS_MODES).map(([k, g]) => `<option value="${k}" ${S.get('graphics') === k ? 'selected' : ''}>${g.label}</option>`).join('')}</select>`)}
      ${row('Field of view', range('fov', 55, 95, 1))}
      ${row('Camera shake', range('cameraShake', 0, 1.5, 0.1, pct))}
      <div class="section-title">AUDIO</div>
      ${row('Master volume', range('masterVolume', 0, 1, 0.05, pct))}
      ${row('Music volume', range('musicVolume', 0, 1, 0.05, pct))}
      ${row('Effects volume', range('sfxVolume', 0, 1, 0.05, pct))}
      ${row('GAME VOICE (speech synthesis)', chk('gameVoice'))}
      <div class="section-title">GAMEPLAY</div>
      ${row('Difficulty', `<select data-k="difficulty">${Object.entries(DIFFICULTY).map(([k, d]) => `<option value="${k}" ${S.get('difficulty') === k ? 'selected' : ''}>${d.label}</option>`).join('')}</select>`)}
      ${row('Mouse sensitivity', range('sensitivity', 0.3, 2.5, 0.05, (v) => (+v).toFixed(2)))}
      ${row('Invert Y axis', chk('invertY'))}
      ${row('Subtitles', chk('subtitles'))}
      ${row('Tutorial hints', chk('tutorialHints'))}
      <div class="section-title">TOUCH</div>
      ${row('On-screen touch controls', `<select data-k="touchControls">${Object.entries(TOUCH_MODES).map(([k, l]) => `<option value="${k}" ${S.get('touchControls') === k ? 'selected' : ''}>${l}</option>`).join('')}</select>`)}
      ${row('Touch camera speed', range('touchLook', 0.4, 2.5, 0.05, (v) => (+v).toFixed(2)))}
      ${row('Button size', range('touchSize', 0.75, 1.3, 0.05, pct))}
      ${fsOk() ? row('Fullscreen', `<button class="btn small" data-act="fs">${fsEl() ? 'Exit fullscreen' : 'Go fullscreen'}</button>`) : ''}
      <div style="margin-top:16px"><button class="btn small danger" data-act="reset">Reset to defaults</button></div>`;
    container.querySelectorAll('[data-k]').forEach((inp) => {
      const k = inp.dataset.k;
      const apply = () => {
        let v;
        if (inp.type === 'checkbox') v = inp.checked;
        else if (inp.type === 'range') v = parseFloat(inp.value);
        else v = inp.value;
        S.set(k, v);
        const lab = container.querySelector(`[data-v="${k}"]`);
        if (lab) lab.textContent = ['masterVolume', 'musicVolume', 'sfxVolume', 'cameraShake', 'touchSize'].includes(k) ? Math.round(v * 100) + '%' : k === 'sensitivity' || k === 'touchLook' ? v.toFixed(2) : v;
      };
      inp.oninput = apply; inp.onchange = apply;
    });
    container.querySelector('[data-act=reset]').onclick = () => { this.click(); S.reset(); this.settingsPanel(container); };
    const fs = container.querySelector('[data-act=fs]');
    if (fs) fs.onclick = () => { this.click(); this.toggleFullscreen().finally(() => setTimeout(() => this.settingsPanel(container), 300)); };
  }

  /** Fullscreen (where the browser allows it); on a phone it also asks for landscape. */
  async toggleFullscreen() {
    try {
      if (fsEl()) { await (document.exitFullscreen || document.webkitExitFullscreen).call(document); return; }
      const root = document.documentElement;
      await (root.requestFullscreen || root.webkitRequestFullscreen).call(root);
      if (this.app.touch?.active) await screen.orientation?.lock?.('landscape').catch(() => {});
    } catch { this.app.ui?.toast('Fullscreen is not available here', 'warn'); }
  }

  // ================================================================ pause
  buildPause() {
    const p = el('div', 'overlay modal hidden', '');
    p.id = 'pause';
    p.innerHTML = `<div class="box panel"><div class="side"><h2 style="font-size:20px;margin-bottom:10px">PAUSED</h2>
      <button class="menu-item" data-p="resume">Resume</button>
      <button class="menu-item" data-p="save">Save Game</button>
      <button class="menu-item" data-p="load">Load Game</button>
      <button class="menu-item" data-p="settings">Settings</button>
      <button class="menu-item" data-p="restore">Restore District</button>
      <button class="menu-item" data-p="controls">Controls</button>
      <button class="menu-item" data-p="quit">Quit to Main Menu</button></div><div class="content"></div></div>`;
    document.body.appendChild(p);
    this.pauseEl = p;
    this.pauseContent = p.querySelector('.content');
    p.querySelectorAll('[data-p]').forEach((b) => { b.onclick = () => { this.click(); this.pauseAction(b.dataset.p); }; });
  }

  showPause(on) {
    this.pauseEl.classList.toggle('hidden', !on);
    if (on) this.pauseAction('status');
  }

  pauseAction(id) {
    const a = this.app, g = a.game, c = this.pauseContent;
    if (id === 'resume') { a.resume(); return; }
    if (id === 'quit') {
      c.innerHTML = `<h3>Quit to the main menu?</h3><p class="muted">${g.mode === 'sandbox' ? 'Sandbox battles are not saved.' : 'Progress since your last save will be lost.'}</p><div class="actions" style="display:flex;gap:10px;margin-top:14px"><button class="btn danger" data-y>Quit</button><button class="btn" data-n>Cancel</button></div>`;
      c.querySelector('[data-y]').onclick = () => { this.click(); a.toMenu(); };
      c.querySelector('[data-n]').onclick = () => { this.back(); this.pauseAction('status'); };
      return;
    }
    if (id === 'settings') { this.settingsPanel(c); return; }
    if (id === 'controls') { c.innerHTML = this.controlsHtml(); return; }
    if (id === 'save') { this.slotsPanel(c, 'save'); return; }
    if (id === 'load') { this.slotsPanel(c, 'load'); return; }
    if (id === 'restore') {
      const busy = g.inCombat || g.boss?.alive;
      c.innerHTML = `<h3>Zero Point restoration</h3><p class="muted">Rebuilds every destroyed building and object in the district. Destruction otherwise persists through missions and is stored in your saves. There is also a restoration terminal at the south edge of the plaza.</p>
        ${busy ? '<p class="muted" style="color:var(--warn)">Not available during combat.</p>' : '<button class="btn primary" data-r>Restore now</button>'}`;
      c.querySelector('[data-r]')?.addEventListener('click', () => { this.click(); a.resume(); g.restoreDistrict(); });
      return;
    }
    // status
    const pl = g.player;
    const lore = Object.keys(this.profile.data.lore).length;
    const shards = g.shardsOn ? `<span>Glitch Shards</span><span>${g.upgrades.shards}</span>` : '';
    c.innerHTML = `<h3 style="margin-bottom:6px">${esc(g.mission ? g.mission.title : g.mode === 'sandbox' ? 'Sandbox' : 'Battle City — Free Roam')}</h3>
      <p class="muted">${esc(this.app.ui.e.objO.textContent || '')}</p>
      <div class="endcard"><div class="stats"><span>Level</span><span>${pl.level}</span><span>Play time</span><span>${fmtTime((g.loadedPlaytime || 0) + g.playtime)}</span><span>District damage</span><span>${g.city.destroyedCount} sections</span><span>Lore pages</span><span>${lore} / ${LORE.length}</span><span>Difficulty</span><span>${DIFFICULTY[this.settings.get('difficulty')].label}</span>${shards}</div></div>`;
  }

  slotsPanel(c, mode) {
    const g = this.app.game;
    const can = g.canSave();
    const list = saves.list();
    const desc = (d) => d ? `<div class="name">${d.mode === 'freeroam' ? '' : `Ch. ${d.chapter || 1} · `}${esc(d.location || 'Battle City')}${d.mode === 'freeroam' ? ' (free roam)' : ''}</div><div class="meta">Level ${d.player?.level || 1} · ${fmtTime(d.playtime || 0)} played · ${new Date(d.savedAt).toLocaleString()}</div>` : '<div class="name" style="color:var(--dim)">Empty slot</div>';
    c.innerHTML = `<h3 style="margin-bottom:10px">${mode === 'save' ? 'Save game' : 'Load game'}</h3>` +
      (mode === 'save' && !can.ok ? `<p class="muted" style="color:var(--warn)">Can't save right now: ${esc(can.why)}.</p>` : '') +
      list.filter((s) => mode === 'load' || s.slot !== 'auto').map(({ slot, data }) => `<div class="slot"><div><div class="meta">${slot === 'auto' ? 'AUTOSAVE' : 'SLOT ' + slot.slice(-1)}</div>${desc(data)}</div><div style="display:flex;gap:6px">${mode === 'save' ? `<button class="btn small" data-s="${slot}" ${can.ok ? '' : 'disabled'}>${data ? 'Overwrite' : 'Save'}</button>` : `<button class="btn small" data-l="${slot}" ${data ? '' : 'disabled'}>Load</button>`}${data && slot !== 'auto' ? `<button class="btn small danger" data-x="${slot}">Delete</button>` : ''}</div></div>`).join('');
    c.querySelectorAll('[data-s]').forEach((b) => {
      b.onclick = () => {
        const ok = saves.write(b.dataset.s, g.snapshot());
        this.app.audio.play(ok ? 'achievement' : 'ui_deny');
        this.app.ui.toast(ok ? 'Game saved' : 'Save failed — storage unavailable', ok ? 'save' : 'warn');
        this.slotsPanel(c, mode);
      };
    });
    c.querySelectorAll('[data-l]').forEach((b) => { b.onclick = () => { this.click(); const d = saves.read(b.dataset.l); if (d) this.app.loadSave(d); }; });
    c.querySelectorAll('[data-x]').forEach((b) => { b.onclick = () => { this.back(); saves.remove(b.dataset.x); this.slotsPanel(c, mode); }; });
  }

  // ================================================================ modals
  /** `dismiss` is the action Esc / Enter / G pick, and the one focused first. */
  modal(html, actions = [['Close', null, true]], { dismiss = 0 } = {}) {
    this.modalDismiss = dismiss;
    this.modalBox.innerHTML = html + `<div class="actions">${actions.map(([label], i) => `<button class="btn ${i === 0 ? 'primary' : ''}" data-i="${i}">${esc(label)}</button>`).join('')}</div>`;
    this.modalEl.classList.remove('hidden');
    this.modalOpen = true;
    this.app.onModal(true);
    this.modalActions = actions;
    this.modalBox.querySelectorAll('[data-i]').forEach((b) => { b.onclick = () => { this.click(); this.closeModal(+b.dataset.i); }; });
    setTimeout(() => this.modalBox.querySelector(`[data-i="${dismiss}"]`)?.focus(), 30);
  }
  closeModal(i = 0, fromKey = false) {
    if (!this.modalOpen || (fromKey && this.modalLocked)) return;
    if (fromKey) i = this.modalDismiss || 0;
    this.modalEl.classList.add('hidden');
    this.modalOpen = false;
    const act = this.modalActions?.[i];
    this.app.onModal(false);
    act?.[1]?.();
  }
  loreModal(l) { this.modal(`<div class="section-title">LORE PAGE</div><h2>${esc(l.title)}</h2><p>${esc(l.text)}</p>`); }
  secretModal(s) { if (!s) return; this.modal(`<div class="section-title">SECRET FOUND</div><h2>${esc(s.title)}</h2><p>${esc(s.text)}</p>`); }
  endCard(stats, ch = 1) {
    const st = `<div class="stats">${stats.map(([k, v]) => `<span>${esc(k)}</span><span>${esc(String(v))}</span>`).join('')}</div>`;
    if (ch === 2) {
      this.modal(`<div class="endcard"><div class="section-title">END OF THIS BUILD</div><h2>CHAPTER 2 COMPLETE</h2><p>Battle City is quiet for one night. Two fragments are accounted for. The fracture is not closed — and whatever Raylee saw on the other side of it saw her back.</p>
        ${st}
        <p class="muted">Chapter 3 continues the story and reacts to your choice. You can start it now, or keep exploring first — Glitch Rifts keep opening, the workshop stays open, and Chapter 3 is also on the New Game screen.</p></div>`,
      [['Continue to Chapter 3', () => this.app.newGame(3, { ...this.app.game.choices })], ['Keep exploring', null], ['Main menu', () => this.app.toMenu()]], { dismiss: 1 });
      return;
    }
    if (ch === 3) {
      this.modal(`<div class="endcard"><div class="section-title">END OF THIS BUILD</div><h2>CHAPTER 3 COMPLETE</h2><p>Zero Colton is gone, back into the Zero Point. Colton came out of the Fractured Multiverse still himself, with Isaiah next to him — and with the knowledge that someone has been collecting broken timelines.</p>
        ${st}
        <p class="muted">Chapter 4 continues the story and reacts to your choice. You can start it now, or keep exploring first — the rift gate in the plaza leads back to the Fractured Multiverse, Memory Shards are still out there, and Chapter 4 is also on the New Game screen.</p></div>`,
      [['Continue to Chapter 4', () => this.app.newGame(4, { ...this.app.game.choices })], ['Keep exploring', null], ['Main menu', () => this.app.toMenu()]], { dismiss: 1 });
      return;
    }
    if (ch === 4) {
      this.modal(`<div class="endcard"><div class="section-title">END OF THIS BUILD</div><h2>CHAPTER 4 COMPLETE</h2><p>Four deleted friends have a camp, a team and their names back. Somewhere past the edge of the unfinished world, something without a face is reading what you did.</p>
        ${st}
        <p class="muted">Chapter 5 continues the story and reacts to your choice. You can start it now, or keep exploring first — the draft gate at the west intersection leads back to the Forgotten Dimension, your friends can still be called (${this.assistKeys}), and Chapter 5 is also on the New Game screen.</p></div>`,
      [['Continue to Chapter 5', () => this.app.newGame(5, { ...this.app.game.choices })], ['Keep exploring', null], ['Main menu', () => this.app.toMenu()]], { dismiss: 1 });
      return;
    }
    if (ch === 5) {
      this.modal(`<div class="endcard"><div class="section-title">END OF THIS BUILD</div><h2>CHAPTER 5 COMPLETE</h2><p>Brady is himself again, and the Devil's Hand no longer holds anyone. It reached for the brightest thing it could find — the fragments — and it will not be the last thing that does.</p>
        ${st}
        <p class="muted">Chapter 6 continues the story and reacts to your choice. You can start it now, or keep exploring first — the temple gate at the north-west intersection leads back to the Ancient Temple, your friends can still be called (${this.assistKeys}), and Chapter 6 is also on the New Game screen.</p></div>`,
      [['Continue to Chapter 6', () => this.app.newGame(6, { ...this.app.game.choices })], ['Keep exploring', null], ['Main menu', () => this.app.toMenu()]], { dismiss: 1 });
      return;
    }
    if (ch === 6) {
      const cure = this.app.game.choices.queen === 'cure';
      this.modal(`<div class="endcard"><div class="section-title">END OF THIS BUILD</div><h2>CHAPTER 6 COMPLETE</h2><p>${cure ? 'The Queen sits at her throne, awake, and her world has started to heal. Gavin keeps writing in his notebook and will not say what.' : 'The Spore Heart is ash and the clouds are thinning. Gavin says he will not forget that you trusted him.'} PLAYER_UNKNOWN went through the garden toward the next world over.</p>
        ${st}
        <p class="muted">Chapter 7 continues the story and reacts to your choices — Gavin's trust is built from all of them. You can start it now, or keep exploring first — the spore gate at the north-east intersection leads back to the Spored Universe, the Lumen Seeds are still there, your friends can still be called (${this.assistKeys}), and Chapter 7 is also on the New Game screen.</p></div>`,
      [['Continue to Chapter 7', () => this.app.newGame(7, { ...this.app.game.choices })], ['Keep exploring', null], ['Main menu', () => this.app.toMenu()]], { dismiss: 1 });
      return;
    }
    if (ch === 7) {
      const c = this.app.game.choices, loyal = c.gavin !== 'betrayed';
      const end = { rig: 'Gavin re-tooled the Box Press: his boxes are his again, minus the chickens.', smash: 'The Box Press is a pile of springs. Nobody gets copied again.', forgive: 'Gavin is still on the team, a little quieter than before.', exile: 'Gavin went home through the painted door alone. He left a box on the step that says "sorry".' }[c.ch7] || '';
      this.modal(`<div class="endcard"><div class="section-title">END OF THIS BUILD</div><h2>CHAPTER 7 COMPLETE</h2><p>${loyal ? 'The counterfeit is folded flat and Gavin stayed.' : 'Gavin took the offer, hosted the show and lost.'} ${end} PLAYER_UNKNOWN was never in the cartoon — it only watched through the screens, testing the team one at a time.</p>
        ${st}
        <p class="muted">Chapter 8 continues the story and reacts to how this one ended. You can start it now, or keep exploring first — the painted door at the south-east intersection leads back to the Animated Shorts Universe, the Overdue Notices are still there, your friends can still be called (${this.assistKeys}), and Chapter 8 is also on the New Game screen.</p></div>`,
      [['Continue to Chapter 8', () => this.app.newGame(8, { ...this.app.game.choices })], ['Keep exploring', null], ['Main menu', () => this.app.toMenu()]], { dismiss: 1 });
      return;
    }
    if (ch === 8) {
      const c = this.app.game.choices, rem = c.ch8 === 'remember';
      this.modal(`<div class="endcard"><div class="section-title">END OF THIS BUILD</div><h2>CHAPTER 8 COMPLETE</h2><p>Alternate Omnipotent Colton is gone — not erased, just finished. ${rem ? 'Colton kept every memory, including the ones that hurt, and the face he could not see is a little clearer now.' : 'Colton let the memories go back into the Afterlife. He is lighter for it, and he does not know what he gave up.'} Somewhere past the edge of the platforms, PLAYER_UNKNOWN pressed CONTINUE.</p>
        ${st}
        <p class="muted">Chapter 9 continues the story, and every choice so far decides who can fight beside you in it. You can start it now, or keep exploring first — the triangle gate on the far west road leads back to the Gaming Afterlife, the memory fragments can be replayed there, your friends can still be called (${this.assistKeys}), and Chapter 9 is also on the New Game screen.</p></div>`,
      [['Continue to Chapter 9', () => this.app.newGame(9, { ...this.app.game.choices })], ['Keep exploring', null], ['Main menu', () => this.app.toMenu()]], { dismiss: 1 });
      return;
    }
    if (ch === 9) {
      const c = this.app.game.choices, rec = c.ch9 === 'recruit';
      this.modal(`<div class="endcard"><div class="section-title">END OF THIS BUILD</div><h2>CHAPTER 9 COMPLETE</h2><p>Variant Prime lost his first war. ${rec ? 'He kept the Reality Engine running to hold the worlds steady, and his army stood down — on Colton\'s side, for now.' : 'The Reality Engine is broken; the worlds still touch, but nothing is pulling them any more, and the Variant army scattered.'} Then PLAYER_UNKNOWN stepped out of nowhere at the Collision Point and took every fused fragment of the Zero Point with them.</p>
        ${st}
        <p class="muted">Chapter 10 continues the story. You can start it now, or keep exploring first — the convergence gate on the east road leads back to the Convergence, where the fronts still skirmish, your friends can still be called (${this.assistKeys}), and Chapter 10 is also on the New Game screen.</p></div>`,
      [['Continue to Chapter 10', () => this.app.newGame(10, { ...this.app.game.choices })], ['Keep exploring', null], ['Main menu', () => this.app.toMenu()]], { dismiss: 1 });
      return;
    }
    if (ch === 10) {
      const c = this.app.game.choices, kept = c.ch10 === 'promise';
      this.modal(`<div class="endcard"><div class="section-title">END OF THIS BUILD</div><h2>CHAPTER 10 COMPLETE</h2><p>The Forgotten Player has a name again: Wren, player two, row two of the high score table. ${kept ? 'Colton made the promise again — and this time Wren is waiting for someone who is actually coming.' : 'Colton took the fragments back; the worlds he saved stay saved, and the Lost Save is slowly unloading around a friend who is, at last, remembered.'}</p>
        ${st}
        <p class="muted">Chapter 11 continues the story. You can start it now, or keep exploring first — the pixel door on the south-west road leads back to the Lost Save, where Wren waits on the bench, your friends can still be called (${this.assistKeys}), and Chapter 11 is also on the New Game screen.</p></div>`,
      [['Continue to Chapter 11', () => this.app.newGame(11, { ...this.app.game.choices })], ['Keep exploring', null], ['Main menu', () => this.app.toMenu()]], { dismiss: 1 });
      return;
    }
    if (ch === 11) {
      const c = this.app.game.choices, raised = c.ch11 === 'raise';
      this.modal(`<div class="endcard"><div class="section-title">END OF THIS BUILD</div><h2>CHAPTER 11 COMPLETE</h2><p>Past Level Twelve there was no Level Thirteen, so Colton stopped counting — and the Limit could not measure what it could not count. ${raised ? 'He let the ceiling stand, one level higher, and it hangs over the Summit like a floor for whoever climbs next.' : 'He shattered the ceiling; there is nothing above anyone now, and the sky over the Summit is open.'} Wren was waiting at the bottom of the stair, the way she said she would.</p>
        ${st}
        <p class="muted">Chapter 12 — the last chapter — continues the story, and every choice you have made decides how it can end. You can start it now, or keep exploring first: the white beam on the far east road leads back up to the Ascent, where Wren waits at the camp on the Threshold, the Forgotten God is yours (at Omnipotent God Level 12, hold ${this.app.touch?.active ? 'POWER' : 'T'}), your friends can still be called (${this.assistKeys}), and Chapter 12 is also on the New Game screen.</p></div>`,
      [['Continue to Chapter 12', () => this.app.newGame(12, { ...this.app.game.choices })], ['Keep exploring', null], ['Main menu', () => this.app.toMenu()]], { dismiss: 1 });
      return;
    }
    if (ch === 12) {
      const c = this.app.game.choices, e = c.ch12;
      const P = this.profile.data;
      const name = e === 'restore' ? 'RESTORE — Everything As It Was' : e === 'recreate' ? 'RECREATE — A Blank Page' : e === 'together' ? 'TOGETHER — Everyone Came' : '—';
      this.modal(`<div class="endcard"><div class="section-title">THE END</div><h2>CHAPTER 12 COMPLETE</h2><p>The Collapse was only ever what happens when nobody decides — and Colton decided. ${e === 'restore' ? 'He put the Zero Point back together, and every world drifted home.' : e === 'recreate' ? 'He used it to draw every world again, with nothing underneath to fall into.' : 'He did not hold it alone: everyone who came took a piece home, and the worlds hold each other up.'} Ending: <b>${esc(name)}</b>.</p>
        ${st}
        <p class="muted">The story is complete. You have seen ${(P.endingsSeen || []).length} of 3 endings (Extras → Endings); play Chapter 12 again from New Game to choose differently. You can keep exploring: the fire is lit on the Landing at the Zero Point, Wren is there, six Keepsakes are hidden on the rift islands, and the white door on the far north-west road connects it to Battle City.</p></div>`,
      [['Keep exploring', null], ['Endings', () => { this.app.toMenu(); setTimeout(() => { this.open('extras'); this.extrasScreen('endings'); }, 50); }], ['Main menu', () => this.app.toMenu()]]);
      return;
    }
    this.modal(`<div class="endcard"><div class="section-title">CHAPTER COMPLETE</div><h2>CHAPTER 1 COMPLETE</h2><p>The First Glitch is over — but the fracture is still open, and somewhere out there the Forgotten Player is remembering.</p>
      ${st}
      <p class="muted">Chapter 2 continues the story. You can start it now, or keep exploring Battle City first — Chapter 2 is also on the New Game screen.</p></div>`,
    [['Continue to Chapter 2', () => this.app.newGame(2)], ['Keep exploring', null], ['Main menu', () => this.app.toMenu()]], { dismiss: 1 });
  }

  /** A decision that must be made: no Close button, Esc does not pick for you. */
  choiceModal({ title, text, options }, cb) {
    this.modalBox.innerHTML = `<div class="choice"><div class="section-title">DECISION</div><h2>${esc(title)}</h2><p class="muted">${esc(text)}</p>
      <div class="options">${options.map((o, i) => `<button class="card click opt${o.locked ? ' locked' : ''}" data-o="${i}"${o.locked ? ' disabled aria-disabled="true"' : ''}><h3>${o.locked ? '🔒 ' : ''}${esc(o.label)}</h3><p>${esc(this.app.ui.plainKeys(o.desc))}</p>${o.locked ? `<p class="note">${esc(o.locked)}</p>` : ''}</button>`).join('')}</div></div>`;
    this.modalEl.classList.remove('hidden');
    this.modalOpen = true;
    this.modalLocked = true;
    this.app.onModal(true);
    this.modalActions = null;
    this.modalBox.querySelectorAll('[data-o]').forEach((b) => {
      b.onclick = () => {
        if (options[+b.dataset.o].locked) return;
        this.click();
        this.modalLocked = false;
        this.closeModal(-1);
        cb(options[+b.dataset.o].id);
      };
    });
  }

  /** Bryar's workbench: spend Glitch Shards on upgrades for both heroes. */
  workshop() {
    const g = this.app.game, U = g.upgrades;
    const quote = (k) => `Bryar: “${pick(BARKS.bryar[k])}”`;
    const render = (msg = '', bad = false) => {
      this.modalBox.innerHTML = `<div class="workshop"><div class="section-title">BRYAR'S WORKSHOP</div>
        <h2>Glitch Shards: <span class="shard-count">${U.shards}</span></h2>
        <p class="muted">Shards drop from enemies, Echo variants and bosses. Upgrades apply to Colton and Isaiah and are kept in this save. Nothing here costs real money.</p>
        <p class="wmsg ${bad ? 'bad' : ''}">${esc(msg)}</p>
        <div class="ulist">${U.list.map((u) => {
          const t = U.tier(u.id), cost = U.nextCost(u.id), max = cost == null;
          const pips = u.costs.map((_, i) => `<i class="${i < t ? 'on' : ''}"></i>`).join('');
          return `<div class="urow"><div class="ui"><b>${esc(u.name)}</b> <span class="pips">${pips}</span><p>${esc(u.desc)}</p><p class="note">${esc(u.note)}</p></div>
            <button class="btn small ${max ? '' : U.shards >= cost ? 'primary' : ''}" data-u="${u.id}" ${max || U.shards < cost ? 'disabled' : ''}>${max ? 'Max' : `Buy · ${cost}`}</button></div>`;
        }).join('')}</div>
        <div class="actions"><button class="btn" data-close>Done</button></div></div>`;
      this.modalBox.querySelector('[data-close]').onclick = () => { this.back(); this.closeModal(0); };
      this.modalBox.querySelectorAll('[data-u]').forEach((b) => {
        b.onclick = () => {
          const r = U.buy(b.dataset.u);
          if (r.ok) render(`${U.def(b.dataset.u).name} → tier ${U.tier(b.dataset.u)}. ${quote('buy')}`);
          else { this.app.audio.play('ui_deny'); render(`${r.why}. ${quote('broke')}`, true); }
        };
      });
    };
    render(quote('hello'));
    this.modalEl.classList.remove('hidden');
    this.modalOpen = true;
    this.app.onModal(true);
    this.modalActions = [['Done', null]];
    this.modalDismiss = 0;
  }
}
