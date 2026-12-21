import { Engine } from './core/engine.js';
import { Settings } from './core/settings.js';
import { Profile } from './core/save.js';
import { Input } from './core/input.js';
import { AudioSys } from './audio/audio.js';
import { Music, TRACKS, GALLERY } from './audio/music.js';
import { Voice } from './audio/voice.js';
import { UI, el } from './ui/ui.js';
import { Menus } from './ui/menus.js';
import { Triangles } from './ui/triangles.js';
import { TouchControls, isTouchDevice } from './ui/touch.js';
import { Game } from './game/game.js';
import { LORE } from './data/lore.js';
import { fmtTime } from './core/util.js';
import { BONDS12 } from './data/story12.js';
import { bondCount } from './game/chapter12.js';

/**
 * Application shell: owns the engine and shared services, switches between
 * the start gate, main menu, gameplay, pause and modal states, and runs the
 * frame loop.
 */
export class App {
  constructor(canvas) {
    this.canvas = canvas;
    this.settings = new Settings();
    this.profile = new Profile();
    this.engine = new Engine(canvas, this.settings);
    this.input = new Input(canvas);
    this.audio = new AudioSys(this.settings);
    this.music = new Music(this.audio);
    this.voice = new Voice(this.settings);
    this.audio.onReady = () => this.music.resumeWanted();
    this.music.onTrack = (id) => { if (this.profile.unlockTrack(id) && this.state !== 'menu') this.ui?.toast(`Soundtrack unlocked: ${this.trackTitle(id)}`, 'lore'); };
    this.tri = new Triangles();
    this.ui = new UI(this);
    this.game = new Game(this);
    this.menus = new Menus(this);
    this.touch = new TouchControls(this);
    this.state = 'gate';
    this.menus.showMain(false);
    this.input.onLockChange = (locked) => this.onLock(locked);
    this.input.onLockError = () => { if (this.state === 'playing') this.ui.showCapture(false); };
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'playing') this.pause(); });
    this.buildGate();
    this.fpsEl = /[?&]fps/.test(location.search) ? document.body.appendChild(el('div', 'fps')) : null;
    try { this.engine.renderer.compile(this.engine.scene, this.engine.camera); } catch { /* optional warm-up */ }
    this.frame = this.frame.bind(this);
    requestAnimationFrame(this.frame);
  }

  trackTitle(id) {
    const gal = GALLERY.find((x) => x.id === id);
    return gal?.title || TRACKS[gal?.track || id]?.title || id;
  }

  buildGate() {
    const touch = isTouchDevice() && this.touch.active;
    const gate = el('div', 'start-gate', `<div class="press">${touch ? 'TAP TO START' : 'CLICK OR PRESS ANY KEY'}</div>${touch ? '<div class="gate-tip">Touch controls are on. Landscape gives the widest view.</div>' : ''}`);
    document.body.appendChild(gate);
    this.ui.hudVisible(false);
    const go = () => {
      if (this.state !== 'gate') return;
      this.audio.init();
      this.music.play('menu', { now: true });
      this.audio.play('triangle');
      gate.remove();
      removeEventListener('keydown', go);
      this.state = 'menu';
      this.menus.showMain(true);
    };
    gate.addEventListener('click', go);
    addEventListener('keydown', go);
  }

  // ---------------------------------------------------------------- transitions
  beginPlay() {
    this.audio.init();
    this.voice.cancel();
    this.menus.showMain(false);
    this.menus.showPause(false);
    this.tri.show(false);
    this.ui.hudVisible(true);
    this.state = 'playing';
    this.input.clear();
    this.input.wantLock = true; this.input.freeLook = true;
    this.input.requestLock();
  }
  /** `choices` carries earlier chapters' decisions (Chapter 3 reacts to the Chapter 2 choice). */
  /** Earlier chapters' decisions for a chapter started from the New Game screen: this profile's, or the defaults. */
  defaultChoices(chapter) {
    const saved = this.profile.data.choices || {}, c = {};
    if (chapter >= 3) c.raylee = saved.raylee || 'restore';
    if (chapter >= 4) c.fragment = saved.fragment || 'give';
    if (chapter >= 5) c.king = saved.king || 'seal';
    if (chapter >= 6) c.hand = saved.hand || 'destroy';
    if (chapter >= 7) c.queen = saved.queen || 'burn';
    if (chapter >= 8) { c.ch7 = saved.ch7 || 'rig'; c.gavin = saved.gavin || (c.ch7 === 'forgive' || c.ch7 === 'exile' ? 'betrayed' : 'loyal'); }
    if (chapter >= 9) c.ch8 = saved.ch8 || 'remember';
    if (chapter >= 10) c.ch9 = saved.ch9 || 'recruit';
    if (chapter >= 11) c.ch10 = saved.ch10 || 'promise';
    if (chapter >= 12) c.ch11 = saved.ch11 || 'raise';
    return c;
  }
  newGame(chapter = 1, choices = null) {
    const def = this.defaultChoices(chapter);
    for (const k of Object.keys(def)) if (!choices?.[k]) choices = { ...(choices || {}), [k]: def[k] };
    if (this.menus.modalOpen) { this.menus.modalEl.classList.add('hidden'); this.menus.modalOpen = false; this.menus.modalLocked = false; this.onModal(false); }
    if (this.state !== 'menu') this.game.stop();
    this.beginPlay(); this.game.start('story', { chapter, choices: choices || {} });
  }
  loadSave(s) { this.beginPlay(); this.game.start(s.mode === 'freeroam' ? 'freeroam' : 'story', { save: s }); this.ui.toast('Game loaded', 'save'); }
  startFreeRoam(opts) { this.beginPlay(); this.game.start('freeroam', opts); }
  startSandbox(o) { this.beginPlay(); this.game.start('sandbox', { sandbox: o }); }

  toMenu() {
    this.voice.cancel();
    if (this.menus.modalOpen) { this.menus.modalEl.classList.add('hidden'); this.menus.modalOpen = false; this.menus.modalLocked = false; }
    this.game.stop();
    this.state = 'menu';
    this.menus.showPause(false);
    this.ui.hudVisible(false);
    this.ui.showCapture(false);
    this.tri.show(true);
    this.input.wantLock = false; this.input.freeLook = false;
    this.input.exitLock();
    this.music.setFlags({ maxpower: false, intensity: 0 });
    this.music.play('menu', { now: true });
    this.menus.showMain(true);
  }

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.input.freeLook = false;
    this.input.exitLock();
    this.ui.showCapture(false);
    this.menus.showPause(true);
    this.audio.play('ui_back');
    try { speechSynthesis?.pause(); } catch { /* ignore */ }
  }
  resume() {
    if (this.state !== 'paused') return;
    this.menus.showPause(false);
    this.state = 'playing';
    this.input.clear();
    this.input.freeLook = true;
    this.input.requestLock();
    try { speechSynthesis?.resume(); } catch { /* ignore */ }
  }

  onModal(open) {
    if (open && this.state === 'playing') { this.state = 'modal'; this.input.freeLook = false; this.input.exitLock(); }
    else if (!open && this.state === 'modal') { this.state = 'playing'; this.input.clear(); this.input.freeLook = true; this.input.requestLock(); }
  }

  /** Touch controls switched on or off (Settings, or the first touch / keypress in automatic mode). */
  onTouchMode(on) {
    this.ui.refreshKeys();
    if (on) this.ui.showCapture(false);
    else if (this.state === 'playing') this.input.freeLook = true;
  }

  onLock(locked) {
    if (locked) { this.ui.showCapture(false); return; }
    // the browser released the mouse (Esc): treat it as a pause
    if (this.state === 'playing' && !this.input.lockFailed) this.pause();
  }

  endCard(ch = 1) {
    const g = this.game, p = this.profile.data;
    const stats = [
      ['Play time', fmtTime((g.loadedPlaytime || 0) + g.playtime)],
      ['Level reached', g.player.level],
      ['Echoes defeated (all time)', p.stats.enemiesDefeated || 0],
      ['Building sections destroyed', p.stats.blocksDestroyed || 0],
      ['Lore pages', `${Object.keys(p.lore).length} / ${LORE.length}`],
      ['Achievements', Object.keys(p.achievements).length],
    ];
    const rl = (pick) => (pick === 'restore' ? 'Restored Raylee' : pick === 'absorb' ? 'Took her power' : '—');
    if (ch === 2) stats.splice(2, 0, ['Glitch Shards earned', g.upgrades.earned], ['Your choice', rl(g.choices?.raylee)]);
    if (ch === 3) {
      const f = g.choices?.fragment;
      stats.splice(2, 0, ['Glitch Shards earned', g.upgrades.earned], ['Chapter 2 choice', rl(g.choices?.raylee)], ['Chapter 3 choice', f === 'keep' ? 'Kept the fragment' : f === 'give' ? 'Gave it to Bryar' : '—'],
        ['Memory Shards', `${g.fractured.memoriesFound} / 6`]);
    }
    if (ch === 4) {
      const f = g.choices?.fragment, k = g.choices?.king;
      stats.splice(2, 0, ['Glitch Shards earned', g.upgrades.earned], ['Chapter 3 choice', f === 'keep' ? 'Kept the fragment' : f === 'give' ? 'Gave it to Bryar' : '—'],
        ['Chapter 4 choice', k === 'ally' ? 'Allied with the Storm Sand King' : k === 'seal' ? 'Sealed him away' : '—'],
        ['Friends rescued', `${['spencer', 'paisley', 'boadie'].filter((id) => g.assists.has(id)).length} / 3`],
        ['Friend assists called', g.assists.uses],
        ['Lost Save Files', `${g.forgotten.savesFound} / 6`], ['Abandoned Memories', `${g.forgotten.memoriesViewed} / 5`]);
    }
    if (ch === 5) {
      const k = g.choices?.king, h = g.choices?.hand;
      stats.splice(2, 0, ['Glitch Shards earned', g.upgrades.earned],
        ['Chapter 4 choice', k === 'ally' ? 'Allied with the Storm Sand King' : k === 'seal' ? 'Sealed him away' : '—'],
        ['Chapter 5 choice', h === 'destroy' ? 'Destroyed the Devil\'s Hand' : h === 'bind' ? 'Bound it to the fragments' : '—'],
        ['Hidden chambers', `${g.temple.chambersFound} / 4`], ['Temple Relics', `${g.temple.relicsFound} / 6`],
        ['Guardians cracked (all time)', p.stats.guardiansCracked || 0], ['Grasping Hands broken (all time)', p.stats.graspsBroken || 0]);
    }
    if (ch === 6) {
      const h = g.choices?.hand, q = g.choices?.queen;
      stats.splice(2, 0, ['Glitch Shards earned', g.upgrades.earned],
        ['Chapter 5 choice', h === 'destroy' ? 'Destroyed the Devil\'s Hand' : h === 'bind' ? 'Bound it to the fragments' : '—'],
        ['Chapter 6 choice', q === 'burn' ? 'Burned the Spore Heart' : q === 'cure' ? 'Cured the Fungus Queen' : '—'],
        ['Gavin', q === 'burn' ? 'Trusts you' : q === 'cure' ? 'Has doubts' : '—'],
        ['Lumen Seeds', `${g.spored.seedsFound} / 6`],
        ['Spore clouds burned (all time)', p.stats.cloudsBurned || 0], ['Mystery Box results seen', `${(p.boxResults || []).length} / 5`]);
    }
    if (ch === 7) {
      const q = g.choices?.queen, c7 = g.choices?.ch7, loyal = g.choices?.gavin !== 'betrayed';
      stats.splice(2, 0, ['Glitch Shards earned', g.upgrades.earned],
        ['Chapter 6 choice', q === 'burn' ? 'Burned the Spore Heart' : q === 'cure' ? 'Cured the Fungus Queen' : '—'],
        ['Gavin', loyal ? 'Stayed on your side' : 'Took the offer'],
        ['Chapter 7 choice', { rig: 'Re-tooled the Box Press', smash: 'Smashed the Box Press', forgive: 'Forgave Gavin', exile: 'Sent Gavin home' }[c7] || '—'],
        ['Overdue Notices', `${g.shorts.noticesFound} / 6`],
        ['Wheel buzzes that paid off (all time)', p.stats.wheelWins || 0], ['Couch hits (all time)', p.stats.couchHits || 0]);
    }
    if (ch === 8) {
      const c7 = g.choices?.ch7, c8 = g.choices?.ch8;
      stats.splice(2, 0, ['Glitch Shards earned', g.upgrades.earned],
        ['Chapter 7 ending', { rig: 'Re-tooled the Box Press', smash: 'Smashed the Box Press', forgive: 'Forgave Gavin', exile: 'Sent Gavin home' }[c7] || '—'],
        ['Chapter 8 choice', c8 === 'remember' ? 'Remembered everything' : c8 === 'release' ? 'Let the memories go' : '—'],
        ['Memory fragments', `${g.afterlife.memsFound} / 5`], ['1UPs', `${g.afterlife.livesFound} / 6`],
        ['Respawners erased (all time)', p.stats.respawnersErased || 0], ['Extra Lives spent (all time)', p.stats.extraLives || 0]);
    }
    if (ch === 9) {
      const c8 = g.choices?.ch8, c9 = g.choices?.ch9, cv = g.convergence;
      const champs = cv ? cv.fronts.filter((f) => f.state === 'held').map((f) => cv.championOf(f.i, g.choices)).filter(Boolean).length : 0;
      stats.splice(2, 0, ['Glitch Shards earned', g.upgrades.earned],
        ['Chapter 8 ending', c8 === 'remember' ? 'Remembered everything' : c8 === 'release' ? 'Let the memories go' : '—'],
        ['Chapter 9 choice', c9 === 'recruit' ? 'Recruited the variants' : c9 === 'break' ? 'Broke the Reality Engine' : '—'],
        ['Fronts held', `${cv ? cv.captured : 0} / 6`], ['Champions who answered', champs],
        ['Reality Shards', `${cv ? cv.shardsFound : 0} / 6`],
        ['Variants defeated (all time)', p.stats.variantsDown || 0], ['Highest Omnipotent level (all time)', p.stats.omniBest || 0], ['Reality Rewrites (all time)', p.stats.rewrites || 0]);
    }
    if (ch === 10) {
      const c9 = g.choices?.ch9, c10 = g.choices?.ch10, L = g.lostsave;
      stats.splice(2, 0, ['Glitch Shards earned', g.upgrades.earned],
        ['Chapter 9 ending', c9 === 'recruit' ? 'Spared Variant Prime' : c9 === 'break' ? 'Broke the Reality Engine' : '—'],
        ['Chapter 10 choice', c10 === 'promise' ? 'Kept the promise' : c10 === 'stop' ? 'Took the fragments back' : '—'],
        ['Save beacons lit', `${L ? L.loaded : 0} / 3`], ['Lost Tokens', `${L ? L.tokensFound : 0} / 6`],
        ['Abilities forgotten', g.forgetting?.taken || 0],
        ['Erasers destroyed (all time)', p.stats.erasersDown || 0], ['Save States broken (all time)', p.stats.savesBroken || 0], ['Memories caught (all time)', p.stats.memoriesCaught || 0]);
    }
    if (ch === 11) {
      const c10 = g.choices?.ch10, c11 = g.choices?.ch11, A = g.ascent;
      stats.splice(2, 0, ['Glitch Shards earned', g.upgrades.earned],
        ['Chapter 10 ending', c10 === 'promise' ? 'Kept the promise' : c10 === 'stop' ? 'Took the fragments back' : '—'],
        ['Chapter 11 choice', c11 === 'raise' ? 'Raised the ceiling' : c11 === 'shatter' ? 'Shattered the ceiling' : '—'],
        ['Level Gates opened', `${A ? A.gatesOpen : 0} / 4`], ['Halo Fragments', `${A ? A.halosFound : 0} / 6`],
        ['Enemies erased (all time)', p.stats.erased || 0], ['Forgotten Strikes (all time)', p.stats.forgottenStrikes || 0],
        ['Limiters destroyed (all time)', p.stats.limitersDown || 0], ['Hollow Crowns broken (all time)', p.stats.crownsDown || 0], ['Cap Pylons broken (all time)', p.stats.pylonsDown || 0]);
    }
    if (ch === 12) {
      const c11 = g.choices?.ch11, c12 = g.choices?.ch12, Z = g.zeropoint;
      const nb = bondCount(g);
      stats.splice(2, 0, ['Glitch Shards earned', g.upgrades.earned],
        ['Chapter 11 ending', c11 === 'raise' ? 'Raised the ceiling' : c11 === 'shatter' ? 'Shattered the ceiling' : '—'],
        ['The final decision', c12 === 'restore' ? 'Restored the multiverse' : c12 === 'recreate' ? 'Recreated the multiverse' : c12 === 'together' ? 'Held it up together' : '—'],
        ['Bonds', `${nb} / ${BONDS12.length}`], ['Rifts closed', `${Z ? Z.riftsClosed : 0} / 6`], ['Keepsakes', `${Z ? Z.keepsFound : 0} / 6`],
        ['Endings seen', `${(p.endingsSeen || []).length} / 3`],
        ['Singularities destroyed (all time)', p.stats.singularitiesDown || 0], ['Pulls broken (all time)', p.stats.pullsBroken || 0], ['World orbs broken (all time)', p.stats.orbsBroken || 0]);
    }
    this.menus.endCard(stats, ch);
  }

  // ---------------------------------------------------------------- loop
  frame() {
    requestAnimationFrame(this.frame);
    const dt = this.engine.tick();
    this.input.update();
    const g = this.game;
    if (this.state === 'gate' || this.state === 'menu') {
      g.updateMenu(dt);
      this.tri.update(dt);
      if (this.state === 'menu' && this.input.rawPressed('pause') && this.menus.screenId) this.menus.closeScreen();
    } else if (this.state === 'playing') {
      if (this.input.rawPressed('pause') && !g.director.active) this.pause();
      else {
        if (this.input.wantLock && !this.input.locked && !this.input.lockFailed && !this.input.touchMode) this.ui.showCapture(true);
        g.update(dt, this.engine.realDt);
        this.ui.update(this.engine.realDt);
      }
    } else if (this.state === 'paused') {
      if (this.input.rawPressed('pause')) this.resume();
    } else if (this.state === 'modal') {
      if (this.input.rawPressed('pause') || this.input.rawPressed('skip') || this.input.rawPressed('interact')) this.menus.closeModal(0, true);
    }
    this.touch.update();
    this.engine.render();
    if (this.fpsEl && this.engine.frame % 15 === 0) this.fpsEl.textContent = `${this.engine.fps.toFixed(0)} fps · ${this.engine.renderer.info.render.calls} calls`;
  }
}
