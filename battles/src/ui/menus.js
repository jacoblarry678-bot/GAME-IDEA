import { el } from './ui.js';
import { saves, SLOTS } from '../core/save.js';
import { GRAPHICS_MODES, DIFFICULTY } from '../core/settings.js';
import { CONTROLS_HELP } from '../core/input.js';
import { ROSTER, STATUS_LABEL, WORLDS, MP_MODES } from '../data/characters.js';
import { FORMS, ARCHIVE } from '../data/forms.js';
import { LORE, SECRETS, ACHIEVEMENTS } from '../data/lore.js';
import { TRACKS, GALLERY } from '../audio/music.js';
import { escapeHtml, fmtTime } from '../core/util.js';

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
        <div class="menu-footer">Vertical slice · Chapter 1 “The First Glitch”.<br>An unofficial, alternate non-canon fan continuity. It does not alter or replace any official Benton Studios project.</div>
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
      ['new', 'New Game', 'Chapter 1 — The First Glitch'],
      ['multiverse', 'Multiverse', 'Battle City free roam'],
      ['multiplayer', 'Multiplayer', 'Not in this build'],
      ['sandbox', 'Sandbox', 'Custom battles'],
      ['characters', 'Character Collection', ''],
      ['forms', 'Transformation Archive', ''],
      ['settings', 'Settings', ''],
      ['extras', 'Extras', 'Soundtrack · Lore · Achievements · Controls · Credits'],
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
    b.innerHTML = `<p class="muted">Begin Chapter 1. Battle City is coming apart — find out why. The opening cutscene can be skipped with Enter. Existing manual saves are kept; the autosave slot will be overwritten at the first checkpoint.</p>
      <div class="section-title">DIFFICULTY</div>
      <div class="grid">${Object.entries(DIFFICULTY).map(([k, d]) => `<div class="card click ${k === diff ? 'sel' : ''}" data-d="${k}"><h3>${d.label}</h3><p>Damage taken ×${d.dmgTaken} · dealt ×${d.dmgDealt}</p></div>`).join('')}</div>
      <div class="actions" style="margin-top:20px"><button class="btn primary" data-act="start">Start Chapter 1</button></div>`;
    b.querySelectorAll('[data-d]').forEach((c) => { c.onclick = () => { this.click(); this.settings.set('difficulty', c.dataset.d); this.newGameScreen(); }; });
    b.querySelector('[data-act=start]').onclick = () => { this.click(); this.app.newGame(); };
  }

  multiverseScreen() {
    const b = this.screenBody;
    const tod = [['Night', 0.93], ['Dawn', 0.27], ['Day', 0.45], ['Dusk', 0.74]];
    b.innerHTML = `<p class="muted">Worlds connected through the fracture. Only Battle City exists in this vertical slice; the others are part of the planned multiverse and cannot be entered yet.</p>
      <div class="list">${WORLDS.map((w) => `<div class="card ${w.available ? '' : 'locked'}"><h3>${esc(w.name)} <span class="tag ${w.available ? 'ok' : 'no'}">${w.available ? 'Available' : 'Not in this build'}</span></h3><p>${esc(w.desc)}</p>
        ${w.available ? `<div class="actions" style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap">${tod.map(([n, t]) => `<button class="btn small" data-t="${t}">Free roam — ${n}</button>`).join('')}</div>
        <p>Glitch Rifts open around you as you explore; secrets, lore pages and the restoration terminal are all here. ${this.profile.data.forms.maxpower ? 'Maximum Power is unlocked.' : 'Maximum Power unlocks once you finish its part of Chapter 1.'}</p>` : ''}</div>`).join('')}</div>`;
    b.querySelectorAll('[data-t]').forEach((x) => { x.onclick = () => { this.click(); this.app.startFreeRoam({ time: parseFloat(x.dataset.t) }); }; });
  }

  multiplayerScreen() {
    this.screenBody.innerHTML = `<p class="muted"><b>Multiplayer is not in this build.</b> This vertical slice is single-player only. The modes below are part of the design and are listed so you know what is planned — none of them can be started yet. The code is split into modules (actors, combat, world, UI) so networked players can be added later.</p>
      <div class="grid">${MP_MODES.map(([n, d]) => `<div class="card locked"><h3>${esc(n)}</h3><p>${esc(d)}</p><p><span class="tag no">Not in this build</span></p></div>`).join('')}</div>
      <p class="muted" style="margin-top:14px">Want a custom fight right now? Sandbox lets you set up your own battle against echoes and Ezra.</p>
      <button class="btn" data-act="sb">Open Sandbox</button>`;
    this.screenBody.querySelector('[data-act=sb]').onclick = () => { this.click(); this.open('sandbox'); };
  }

  sandboxScreen() {
    const prev = this.profile.data.sandbox || {};
    const o = { glitchling: 4, sentry: 1, brute: 0, boss: false, bossPhase: 1, companion: true, waves: false, infiniteEnergy: false, startMax: false, time: 0.92, weather: 'clear', ...prev };
    const b = this.screenBody;
    const num = (k, label, max) => `<div class="row"><label>${label}</label><span><input type="range" min="0" max="${max}" step="1" value="${o[k]}" data-k="${k}"><span class="val">${o[k]}</span></span></div>`;
    const chk = (k, label) => `<div class="row"><label>${label}</label><input type="checkbox" data-k="${k}" ${o[k] ? 'checked' : ''}></div>`;
    b.innerHTML = `<p class="muted">Build a custom battle in Battle City Plaza. Everything you can use in Chapter 1 is available here, including Maximum Power. Sandbox battles are not saved.</p>
      <div class="section-title">ENEMIES</div>${num('glitchling', 'Glitchlings', 12)}${num('sentry', 'Sentries (flying)', 8)}${num('brute', 'Brutes', 4)}${chk('waves', 'Endless waves (respawn when cleared)')}
      <div class="section-title">BOSS</div>${chk('boss', 'Rift Master Ezra')}<div class="row"><label>Starting phase</label><select data-k="bossPhase">${[1, 2, 3].map((p) => `<option value="${p}" ${o.bossPhase == p ? 'selected' : ''}>Phase ${['I', 'II', 'III'][p - 1]}</option>`).join('')}</select></div>
      <div class="section-title">PLAYER</div>${chk('companion', 'Isaiah fights with you')}${chk('startMax', 'Start in Maximum Power')}${chk('infiniteEnergy', 'Infinite energy and meters')}
      <div class="section-title">ENVIRONMENT</div>
      <div class="row"><label>Time of day</label><select data-k="time">${[['Night', 0.92], ['Dawn', 0.27], ['Day', 0.45], ['Dusk', 0.74]].map(([n, t]) => `<option value="${t}" ${Math.abs(o.time - t) < 0.01 ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
      <div class="row"><label>Weather</label><select data-k="weather"><option value="clear" ${o.weather === 'clear' ? 'selected' : ''}>Clear</option><option value="rain" ${o.weather === 'rain' ? 'selected' : ''}>Storm</option></select></div>
      <div style="margin-top:18px"><button class="btn primary" data-act="go">Start battle</button></div>`;
    b.querySelectorAll('[data-k]').forEach((inp) => {
      const k = inp.dataset.k;
      inp.oninput = inp.onchange = () => {
        if (inp.type === 'checkbox') o[k] = inp.checked;
        else if (inp.type === 'range') { o[k] = parseInt(inp.value, 10); inp.nextElementSibling.textContent = inp.value; }
        else o[k] = k === 'weather' ? inp.value : parseFloat(inp.value);
      };
    });
    b.querySelector('[data-act=go]').onclick = () => {
      this.click();
      if (!o.boss && o.glitchling + o.sentry + o.brute === 0) { o.glitchling = 1; }
      this.profile.data.sandbox = { ...o }; this.profile.save();
      this.app.startSandbox(o);
    };
  }

  charactersScreen() {
    const b = this.screenBody;
    const tagCls = { playable: 'ok', companion: 'ally', boss: 'boss', planned: 'no', secret: 'secret' };
    const seenEzra = (this.profile.data.stats.bossesDefeated || 0) > 0 || this.profile.data.chapter1Complete;
    b.innerHTML = `<p class="muted">The full roster from the design. Colton is playable in this build; Isaiah fights alongside you; Ezra appears as a boss variant. Everyone else is planned for later builds. Click a 3D character to view them.</p>
      <div class="grid">${ROSTER.map((c) => {
        const secret = c.status === 'secret';
        const hidden = c.id === 'ezra' && !seenEzra;
        return `<div class="card ${c.look ? 'click' : 'locked'}" data-id="${c.id}"><h3>${secret ? '???' : esc(c.name)}</h3><span class="tag ${tagCls[c.status]}">${STATUS_LABEL[c.status]}</span><p>${secret ? 'A secret yet to be discovered.' : esc(c.style)}</p>${c.detail && !hidden ? `<p>${esc(c.detail)}</p>` : hidden ? '<p>Reach the plaza in Chapter 1 to learn more.</p>' : ''}</div>`;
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
    b.innerHTML = `<p class="muted">Colton's transformations. Base Form and Maximum Power are fully playable in this build — each changes how he fights, not just how he looks. Higher forms are part of the planned campaign and are not implemented yet.</p>
      ${['base', 'maxpower'].map((id) => {
        const f = FORMS[id];
        const ok = !!unlocked[id];
        return `<div class="card click" data-f="${id}" style="margin-bottom:10px"><h3>${f.name} <span class="tag ${ok ? 'ok' : 'no'}">${ok ? 'Unlocked' : 'Unlocks in Chapter 1'}</span></h3><p>${esc(f.desc)}</p><p>${f.traits.map((t) => '▸ ' + esc(t)).join('<br>')}</p>${id === 'maxpower' ? `<p>Energy cost: needs a full transformation charge (filled by fighting); drains ${f.drain}/s while active.</p>` : ''}</div>`;
      }).join('')}
      <div class="section-title">PLANNED FORMS</div>
      <div class="grid">${ARCHIVE.filter((f) => !FORMS[f.id]).map((f) => `<div class="card locked"><h3>${esc(f.name)}</h3><span class="tag no">Not in this build</span>${f.note ? `<p>${esc(f.note)}</p>` : ''}</div>`).join('')}</div>`;
    b.querySelectorAll('[data-f]').forEach((c) => { c.onclick = () => { this.click(); this.app.game.menuFocus('colton', c.dataset.f); }; });
    this.app.game.menuFocus('colton', 'base');
  }

  extrasScreen(tab = 'music') {
    const b = this.screenBody;
    const tabs = [['music', 'Soundtrack'], ['lore', 'Lore Archive'], ['ach', 'Achievements'], ['controls', 'Controls'], ['credits', 'Credits']];
    b.innerHTML = `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">${tabs.map(([id, n]) => `<button class="btn small ${id === tab ? 'primary' : ''}" data-tab="${id}">${n}</button>`).join('')}</div><div class="tabbody"></div>`;
    b.querySelectorAll('[data-tab]').forEach((x) => { x.onclick = () => { this.click(); this.extrasScreen(x.dataset.tab); }; });
    const t = b.querySelector('.tabbody');
    if (tab === 'music') this.musicTab(t);
    if (tab === 'lore') this.loreTab(t);
    if (tab === 'ach') this.achTab(t);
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
    t.innerHTML = `<p class="muted">${n} / ${LORE.length} pages found. Pages are hidden around Battle City — on streets, rooftops and stranger places.</p>` +
      LORE.map((l) => L[l.id] ? `<div class="card" style="margin-bottom:8px"><h3>${esc(l.title)}</h3><p>${esc(l.text)}</p></div>` : `<div class="card locked" style="margin-bottom:8px"><h3>??? — missing page</h3></div>`).join('');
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

  controlsHtml() {
    return `<table class="controls-table">${CONTROLS_HELP.map(([a, k]) => `<tr><td>${esc(a)}</td><td><span class="kbd">${esc(k)}</span></td></tr>`).join('')}</table>
      <p class="muted" style="margin-top:12px">Combat tips: chain light attacks (up to 4) and press heavy at the end of a chain for a finisher. Hold heavy to charge: a short hold launches enemies, a full charge is a ground breaker. In the air, light attacks juggle and the third spikes. Tap Q right before a hit to parry, then attack to counter. Dodge at the last moment for a perfect dodge. Gamepad: left stick move, right stick camera, A jump, B dodge, X light, Y heavy, LB block, RB energy, LT portal, RT transform, D-pad up ultimate, D-pad down team, D-pad left interact, R3 lock, Start pause.</p>`;
  }

  creditsHtml() {
    return `<h3 style="font-size:18px">THE BATTLES: MULTIVERSAL COLLAPSE — vertical slice</h3>
      <p class="muted">A fan-made, alternate and non-canon game continuity inspired by The Battles Cinematic Universe by Benton Studios. Its story is original and does not alter, replace or interfere with the official films or any official Benton Studios project.</p>
      <p class="muted">Everything here — 3D models, the city, effects, the soundtrack and sound effects — is generated in code at runtime. Character designs are original stylised figures. Built with three.js.</p>
      <div class="section-title">WHAT THIS BUILD CONTAINS</div>
      <p class="muted">Main menu, one destructible Battle City district, playable Colton, third-person movement and camera, combat with combos, dodge, block/parry/counter, energy attacks, portals, Maximum Power, AI enemies, Isaiah as an AI companion, a three-phase boss (Rift Master Ezra), health/energy systems, autosave and three manual save slots, Sandbox mode, secrets, lore and achievements.</p>
      <div class="section-title">NOT YET BUILT</div>
      <p class="muted">Other worlds, other playable characters, further transformations, Chapters 2–12 and multiple endings, multiplayer, character creator and skill trees. They are listed in the menus only as planned content.</p>`;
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
        if (lab) lab.textContent = ['masterVolume', 'musicVolume', 'sfxVolume', 'cameraShake'].includes(k) ? Math.round(v * 100) + '%' : k === 'sensitivity' ? v.toFixed(2) : v;
      };
      inp.oninput = apply; inp.onchange = apply;
    });
    container.querySelector('[data-act=reset]').onclick = () => { this.click(); S.reset(); this.settingsPanel(container); };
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
    c.innerHTML = `<h3 style="margin-bottom:6px">${esc(g.mission ? 'Chapter 1 — The First Glitch' : g.mode === 'sandbox' ? 'Sandbox' : 'Battle City — Free Roam')}</h3>
      <p class="muted">${esc(this.app.ui.e.objO.textContent || '')}</p>
      <div class="endcard"><div class="stats"><span>Level</span><span>${pl.level}</span><span>Play time</span><span>${fmtTime((g.loadedPlaytime || 0) + g.playtime)}</span><span>District damage</span><span>${g.city.destroyedCount} sections</span><span>Lore pages</span><span>${lore} / ${LORE.length}</span><span>Difficulty</span><span>${DIFFICULTY[this.settings.get('difficulty')].label}</span></div></div>`;
  }

  slotsPanel(c, mode) {
    const g = this.app.game;
    const can = g.canSave();
    const list = saves.list();
    const desc = (d) => d ? `<div class="name">${esc(d.location || 'Battle City')}${d.mode === 'freeroam' ? ' (free roam)' : ''}</div><div class="meta">Level ${d.player?.level || 1} · ${fmtTime(d.playtime || 0)} played · ${new Date(d.savedAt).toLocaleString()}</div>` : '<div class="name" style="color:var(--dim)">Empty slot</div>';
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
  modal(html, actions = [['Close', null, true]]) {
    this.modalBox.innerHTML = html + `<div class="actions">${actions.map(([label], i) => `<button class="btn ${i === 0 ? 'primary' : ''}" data-i="${i}">${esc(label)}</button>`).join('')}</div>`;
    this.modalEl.classList.remove('hidden');
    this.modalOpen = true;
    this.app.onModal(true);
    this.modalActions = actions;
    this.modalBox.querySelectorAll('[data-i]').forEach((b) => { b.onclick = () => { this.click(); this.closeModal(+b.dataset.i); }; });
    setTimeout(() => this.modalBox.querySelector('[data-i="0"]')?.focus(), 30);
  }
  closeModal(i = 0) {
    if (!this.modalOpen) return;
    this.modalEl.classList.add('hidden');
    this.modalOpen = false;
    const act = this.modalActions?.[i];
    this.app.onModal(false);
    act?.[1]?.();
  }
  loreModal(l) { this.modal(`<div class="section-title">LORE PAGE</div><h2>${esc(l.title)}</h2><p>${esc(l.text)}</p>`); }
  secretModal(s) { if (!s) return; this.modal(`<div class="section-title">SECRET FOUND</div><h2>${esc(s.title)}</h2><p>${esc(s.text)}</p>`); }
  endCard(stats) {
    this.modal(`<div class="endcard"><div class="section-title">END OF VERTICAL SLICE</div><h2>CHAPTER 1 COMPLETE</h2><p>The First Glitch is over — but the fracture is still open, and somewhere out there the Forgotten Player is remembering.</p>
      <div class="stats">${stats.map(([k, v]) => `<span>${esc(k)}</span><span>${esc(String(v))}</span>`).join('')}</div>
      <p class="muted">Chapters 2–12, more worlds and characters are not in this build. You can keep exploring Battle City: Glitch Rifts keep opening, and there are secrets left to find.</p></div>`,
    [['Keep exploring', null], ['Main menu', () => this.app.toMenu()]]);
  }
}
