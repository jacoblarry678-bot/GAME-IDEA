/**
 * Touch controls for phones and tablets.
 *
 * A floating move stick on the left half of the screen, drag-to-look on the
 * right half, and on-screen buttons that feed the same named actions as the
 * keyboard and gamepad (Input.update() merges them through sample()). Every
 * button supports tap and hold exactly like its key: tap Dodge to dodge, hold
 * it to sprint; hold Portal to aim and release to open; hold Power for Atomic
 * Zero. A button finger that slides off its start point also turns the
 * camera, so Portal, Energy and Heavy can be aimed without a second thumb.
 * Pushing the stick past its ring sprints.
 *
 * Layout is computed in JS on resize (bottom-right arc of action buttons,
 * small rows for lock / switch / team and friend assists, safe-area aware).
 * Buttons mirror the HUD ability state: hidden while an ability is locked,
 * dimmed when unaffordable or recharging, a ring for meters and cooldowns.
 */

const BTNS = [
  { a: 'light', label: 'ATTACK', big: true, look: true },
  { a: 'jump', label: 'JUMP', ring: 1, slot: 0 },
  { a: 'heavy', label: 'HEAVY', ring: 1, slot: 1, look: true },
  { a: 'dodge', label: 'DODGE', ring: 1, slot: 2 },
  { a: 'block', label: 'BLOCK', ring: 2, slot: 0, look: true },
  { a: 'energy', label: 'ENERGY', ring: 2, slot: 1, look: true, ab: 'energy' },
  { a: 'portal', label: 'PORTAL', isaiah: 'DOME', ring: 2, slot: 2, look: true, ab: 'blink' },
  { a: 'transform', label: 'POWER', ring: 2, slot: 3, ab: 'transform' },
  { a: 'ultimate', label: 'ULT', ring: 2, slot: 4, look: true, ab: 'ultimate' },
  { a: 'lock', label: 'LOCK', row: 0 },
  { a: 'switch', label: 'SWAP', row: 0 },
  { a: 'team', label: 'TEAM', row: 0, ab: 'team' },
];

/** Keyboard names in hint text → on-screen button names. */
const KEY_LABEL = { E: 'ENERGY', F: 'PORTAL', T: 'POWER', R: 'ULT', V: 'TEAM', C: 'SWAP', Q: 'BLOCK', G: 'USE', J: 'ATTACK', K: 'HEAVY', Tab: 'LOCK', Shift: 'DODGE', Space: 'JUMP', Esc: 'PAUSE', Enter: 'SKIP' };

const PHRASES = [
  [/Move with WASD, look with the mouse \(click the game to capture it\)\. Space jumps \(press twice for a double jump\)\. Hold Shift to sprint\./,
    'Move: touch and drag anywhere on the left. Look: drag on the right. Tap Space to jump (twice for a double jump). Push the stick past its ring, or hold Shift, to sprint.'],
  [/Isaiah: E Energy Volley · F Barrier Dome \(blocks projectiles\) · Q wide guard · T Overcharge · R Bastion Nova\./,
    "Isaiah's buttons: E fires his Energy Volley · \u0001DOME\u0002 raises the Barrier Dome (blocks projectiles) · Q is a wide guard · T is Overcharge · R is Bastion Nova."],
  [/Left click \/ J/g, 'J'], [/hold Right click/gi, 'hold K'], [/Right click \/ K/g, 'K'], [/Right click/g, 'K'],
  [/Tab or the middle mouse button/g, 'Tab'], [/\s*\(or the gamepad's D-pad right\)/g, ''], [/\s*\(X calls the selected friend, Z switches\)/g, ''],
  [/:\s*keys 1–[3456]\./g, ' — tap their buttons.'], [/\bkeys 1–[3456]\b/g, 'the friend buttons'], [/\bPress [56] to call\./g, 'Tap his round button to call.'], [/\bpress 1 to call Spencer's drone\b/gi, "tap Spencer's button to call his drone"],
  [/hold F and aim\b/g, 'hold F and slide your thumb to aim'], [/hold F to aim\b/g, 'hold F and slide to aim'], [/hold F, aim high/g, 'hold F and slide to aim high'],
  [/\b([Pp])ress(?= (?:[EFTRVCQGJK]|Shift|Space|Tab|Esc|Enter)\b)/g, (m, p) => (p === 'P' ? 'Tap' : 'tap')],
];

/**
 * Rewrite a tutorial line for touch play. Returns text with \u0001NAME\u0002
 * markers around button names so the caller can escape and then style them.
 */
export function touchText(text, kit = 'colton') {
  let s = String(text);
  for (const [re, rep] of PHRASES) s = s.replace(re, rep);
  return s.replace(/\b(Shift|Space|Tab|Esc|Enter|[EFTRVCQGJK])\b(?=[ ,.:;)/—–-]|$)/g, (m, k) => `\u0001${k === 'F' && kit === 'isaiah' ? 'DOME' : KEY_LABEL[k]}\u0002`);
}

const coarse = () => { try { return matchMedia('(pointer: coarse)').matches; } catch { return false; } };
/** Whether this device has a touch screen at all (used for defaults). */
export function isTouchDevice() { return coarse() || (navigator.maxTouchPoints || 0) > 0 || 'ontouchstart' in window; }

export class TouchControls {
  constructor(app) {
    this.app = app;
    this.input = app.input;
    this.settings = app.settings;
    this.ptrs = new Map(); // pointerId -> { kind, ... }
    this.held = new Map(); // action -> hold count
    this.taps = new Set();
    this.axis = { x: 0, y: 0 };
    this.sprint = false;
    this.used = false; // a touch has been seen this session
    this.mouseMoved = 0;
    this.active = false;
    this.visible = false;
    this.input.touch = this;
    this.build();
    this.refreshMode();
    this.settings.onChange((k) => {
      if (k === 'touchControls' || k === '*') this.refreshMode();
      if (k === 'touchSize' || k === '*') this.layout();
    });
    // automatic mode: a touch turns the controls on, a real keyboard or mouse turns them off again
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' || e.pointerType === 'pen') this.sawTouch(); }, true);
    addEventListener('touchstart', () => this.sawTouch(), { capture: true, passive: true });
    addEventListener('keydown', (e) => { if (!e.repeat && this.active && this.settings.get('touchControls') === 'auto') this.sawKbm(); });
    addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || !this.active || this.settings.get('touchControls') !== 'auto') return;
      this.mouseMoved += Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0);
      if (this.mouseMoved > 240) this.sawKbm();
    });
    addEventListener('resize', () => this.layout());
    addEventListener('orientationchange', () => setTimeout(() => this.layout(), 250));
    addEventListener('blur', () => this.releaseAll());
  }

  sawTouch() {
    this.mouseMoved = 0;
    if (this.used) return;
    this.used = true;
    this.refreshMode();
  }
  sawKbm() { this.used = false; this.kbm = true; this.mouseMoved = 0; this.refreshMode(); }

  /** Auto: on with a touch screen until a keyboard or mouse is used; or forced on / off in Settings. */
  refreshMode() {
    const m = this.settings.get('touchControls');
    const on = m === 'on' || (m !== 'off' && (this.used || (coarse() && !this.kbm)));
    if (on === this.active) return;
    this.active = on;
    this.input.touchMode = on;
    document.body.classList.toggle('touch-ui', on);
    if (on) {
      this.input.exitLock();
      this.app.ui?.showCapture(false);
      this.layout();
    } else this.releaseAll();
    this.app.onTouchMode?.(on);
  }

  // ---------------------------------------------------------------- DOM
  build() {
    const root = document.createElement('div');
    root.id = 'touch';
    root.className = 'hidden';
    root.innerHTML = `
      <div class="tzone"></div>
      <div class="tstick"><div class="base"></div><div class="knob"></div></div>
      <button class="tpause" aria-label="Pause"><i></i><i></i></button>
      <button class="tuse hidden"><b>USE</b><span></span></button>
      <div class="tassists"></div>`;
    document.body.appendChild(root);
    this.root = root;
    this.zone = root.querySelector('.tzone');
    this.stickEl = root.querySelector('.tstick');
    this.knob = root.querySelector('.knob');
    this.pauseBtn = root.querySelector('.tpause');
    this.useBtn = root.querySelector('.tuse');
    this.useTxt = root.querySelector('.tuse span');
    this.assistBox = root.querySelector('.tassists');
    this.btns = {};
    for (const b of BTNS) {
      const e = document.createElement('button');
      e.className = 'tbtn' + (b.big ? ' big' : '') + (b.row != null ? ' small' : '');
      e.dataset.a = b.a;
      e.innerHTML = `<span class="ring"></span><span class="lb">${b.label}</span>`;
      root.appendChild(e);
      this.btns[b.a] = { def: b, el: e, lb: e.querySelector('.lb'), label: b.label, shown: true };
    }
    // pointer routing: buttons first, then the stick / look zone
    root.addEventListener('pointerdown', (e) => this.onDown(e));
    addEventListener('pointermove', (e) => this.onMove(e), { passive: false });
    addEventListener('pointerup', (e) => this.onUp(e));
    addEventListener('pointercancel', (e) => this.onUp(e));
    root.addEventListener('contextmenu', (e) => e.preventDefault());
    // the cutscene skip label lives in the UI layer; touch makes it a button
    const skip = this.app.ui?.skipEl;
    if (skip) {
      this.skipEl = skip;
      skip.addEventListener('pointerdown', (e) => { if (!this.active) return; e.preventDefault(); this.tap('skip'); });
    }
    this.probe = document.createElement('div');
    this.probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
    document.body.appendChild(this.probe);
  }

  safe() {
    const cs = getComputedStyle(this.probe);
    return { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
  }

  /** Place the button arc and rows for the current screen. */
  layout() {
    if (!this.active) return;
    const W = innerWidth, H = innerHeight, sa = this.safe();
    const portrait = H > W;
    const k = Math.max(0.72, Math.min(1.15, Math.min(W, H) / 430)) * (this.settings.get('touchSize') || 1);
    this.k = k;
    document.body.classList.toggle('touch-portrait', portrait);
    const big = 78 * k, s1 = 58 * k, s2 = 50 * k, s3 = 44 * k;
    const cx = W - sa.r - 16 * k - big / 2, cy = H - sa.b - 14 * k - big / 2;
    const r1 = 100 * k, r2 = 172 * k;
    const place = (b, x, y, size) => {
      const st = b.el.style;
      st.width = st.height = size + 'px';
      st.left = (x - size / 2) + 'px'; st.top = (y - size / 2) + 'px';
      st.fontSize = Math.max(9, size * 0.2) + 'px';
    };
    // rings: angle 180° = left, 270° = straight up
    const ringAt = (n, slot, count) => 180 + (count === 1 ? 45 : (90 * slot) / (count - 1));
    let leftmost = cx - big / 2;
    for (const b of Object.values(this.btns)) {
      const d = b.def;
      if (d.big) place(b, cx, cy, big);
      else if (d.ring) {
        const count = d.ring === 1 ? 3 : 5, r = d.ring === 1 ? r1 : r2, size = d.ring === 1 ? s1 : s2;
        const ang = (ringAt(d.ring, d.slot, count) * Math.PI) / 180;
        const x = cx + Math.cos(ang) * r, y = cy + Math.sin(ang) * r;
        place(b, x, y, size);
        leftmost = Math.min(leftmost, x - size / 2);
      }
    }
    // small rows: lock / switch / team, then friend assists. Landscape: left of the arc, bottom-aligned.
    // Portrait: stacked above the arc, right-aligned.
    const gap = 6 * k;
    const rowY = (i) => (portrait ? cy - r2 - s2 / 2 - 14 * k - s3 / 2 - i * (s3 + gap + 12 * k) : H - sa.b - 12 * k - s3 / 2 - i * (s3 + gap + 12 * k));
    const rowEnd = portrait ? W - sa.r - 12 * k : leftmost - 12 * k;
    this.rowGeom = { rowY, rowEnd, s3, gap };
    const smalls = BTNS.filter((d) => d.row === 0).map((d) => this.btns[d.a]);
    let x = rowEnd - s3 / 2;
    for (const b of smalls) { place(b, x, rowY(0), s3); x -= s3 + gap; }
    this.stickR = 58 * k;
    this.stickHome = { x: sa.l + 26 * k + this.stickR * 1.25, y: H - sa.b - 26 * k - this.stickR * 1.25 };
    if (!this.stick) this.drawStick(null);
    this._asSig = null;
    const ps = 42 * k;
    Object.assign(this.pauseBtn.style, { width: ps + 'px', height: ps + 'px', left: '', right: (sa.r + 10) + 'px', top: (sa.t + 8) + 'px' });
    document.documentElement.style.setProperty('--tk', k.toFixed(3));
    document.documentElement.style.setProperty('--tsafe-l', sa.l + 'px');
    document.documentElement.style.setProperty('--tsafe-r', sa.r + 'px');
    document.documentElement.style.setProperty('--tsafe-t', sa.t + 'px');
    document.documentElement.style.setProperty('--tarc-w', (W - leftmost + 8) + 'px');
  }

  drawStick(st) {
    const R = this.stickR || 58;
    const home = this.stickHome || { x: 110, y: innerHeight - 110 };
    const bx = st ? st.ox : home.x, by = st ? st.oy : home.y;
    const base = this.stickEl.firstElementChild;
    Object.assign(base.style, { width: R * 2 + 'px', height: R * 2 + 'px', left: bx - R + 'px', top: by - R + 'px' });
    const kx = st ? bx + this.axis.x * R : bx, ky = st ? by - this.axis.y * R : by;
    const kr = R * 0.48;
    Object.assign(this.knob.style, { width: kr * 2 + 'px', height: kr * 2 + 'px', left: kx - kr + 'px', top: ky - kr + 'px' });
    this.stickEl.classList.toggle('on', !!st);
    this.stickEl.classList.toggle('sprint', !!st && this.sprint);
  }

  // ---------------------------------------------------------------- pointers
  hold(a) { this.held.set(a, (this.held.get(a) || 0) + 1); this.taps.add(a); }
  unhold(a) { const n = (this.held.get(a) || 0) - 1; if (n > 0) this.held.set(a, n); else this.held.delete(a); }
  /** One-frame press (works while held actions are being sampled). */
  tap(a) { this.taps.add(a); this.input.lastDevice = 'touch'; }

  onDown(e) {
    if (!this.active || !this.visible) return;
    if (e.pointerType === 'mouse' && this.settings.get('touchControls') !== 'on') return;
    const t = e.target;
    this.input.lastDevice = 'touch';
    if (t.closest('.tpause')) { e.preventDefault(); this.app.pause(); return; }
    if (t.closest('.tuse')) { e.preventDefault(); this.tap('interact'); return; }
    const as = t.closest('.tas');
    if (as) { e.preventDefault(); this.tap('assist' + as.dataset.k); as.classList.add('press'); setTimeout(() => as.classList.remove('press'), 140); return; }
    const btn = t.closest('.tbtn');
    e.preventDefault();
    try { this.root.setPointerCapture?.(e.pointerId); } catch { /* not supported */ }
    if (btn) {
      const a = btn.dataset.a;
      this.hold(a);
      btn.classList.add('press');
      this.ptrs.set(e.pointerId, { kind: 'btn', a, el: btn, sx: e.clientX, sy: e.clientY, lx: e.clientX, ly: e.clientY, look: !!this.btns[a]?.def.look, dragging: false });
      return;
    }
    // stick on the left part of the screen, look anywhere else
    const leftZone = e.clientX < innerWidth * (innerHeight > innerWidth ? 0.5 : 0.42) && e.clientY > innerHeight * 0.25;
    if (leftZone && !this.stick) {
      const R = this.stickR || 58;
      const ox = Math.max(R + 6, Math.min(innerWidth * 0.5, e.clientX)), oy = Math.max(R + 6, Math.min(innerHeight - R - 6, e.clientY));
      this.stick = { id: e.pointerId, ox, oy };
      this.ptrs.set(e.pointerId, { kind: 'stick' });
      this.moveStick(e.clientX, e.clientY);
      return;
    }
    this.ptrs.set(e.pointerId, { kind: 'look', lx: e.clientX, ly: e.clientY });
  }

  onMove(e) {
    const p = this.ptrs.get(e.pointerId);
    if (!p) return;
    if (e.cancelable) e.preventDefault();
    if (p.kind === 'stick') { this.moveStick(e.clientX, e.clientY); return; }
    if (p.kind === 'look') { this.look(e.clientX - p.lx, e.clientY - p.ly); p.lx = e.clientX; p.ly = e.clientY; return; }
    if (p.kind === 'btn' && p.look) {
      if (!p.dragging && Math.hypot(e.clientX - p.sx, e.clientY - p.sy) > 14) { p.dragging = true; p.lx = e.clientX; p.ly = e.clientY; }
      if (p.dragging) { this.look(e.clientX - p.lx, e.clientY - p.ly); p.lx = e.clientX; p.ly = e.clientY; }
    }
  }

  onUp(e) {
    const p = this.ptrs.get(e.pointerId);
    if (!p) return;
    this.ptrs.delete(e.pointerId);
    if (p.kind === 'btn') { this.unhold(p.a); if (![...this.ptrs.values()].some((q) => q.el === p.el)) p.el.classList.remove('press'); }
    if (p.kind === 'stick') { this.stick = null; this.axis.x = this.axis.y = 0; this.sprint = false; this.drawStick(null); }
  }

  moveStick(x, y) {
    const st = this.stick, R = this.stickR || 58;
    let dx = x - st.ox, dy = y - st.oy;
    let d = Math.hypot(dx, dy);
    // the base trails a finger that runs far past it, so coming back is quick
    if (d > R * 1.7) { const k = (d - R * 1.7) / d; st.ox += dx * k; st.oy += dy * k; dx = x - st.ox; dy = y - st.oy; d = Math.hypot(dx, dy); }
    const m = Math.min(1, d / R);
    const dz = 0.12;
    const mag = m < dz ? 0 : (m - dz) / (1 - dz);
    this.axis.x = d > 0 ? (dx / d) * mag : 0;
    this.axis.y = d > 0 ? (-dy / d) * mag : 0;
    this.sprint = d > R * 1.3;
    this.drawStick(st);
  }

  look(dx, dy) {
    // the camera scales look by the mouse sensitivity; touch has its own speed
    const k = (1.7 * (this.settings.get('touchLook') || 1)) / (this.settings.get('sensitivity') || 1);
    this.input.lookX += dx * k;
    this.input.lookY += dy * k;
  }

  releaseAll() {
    for (const p of this.ptrs.values()) if (p.el) p.el.classList.remove('press');
    this.ptrs.clear(); this.held.clear(); this.taps.clear();
    this.stick = null; this.axis.x = this.axis.y = 0; this.sprint = false;
    if (this.stickEl) this.drawStick(null);
  }

  /** Called by Input.update(): merge held buttons and taps into the frame's action set. */
  sample(cur) {
    if (!this.active) { this.taps.clear(); return; }
    for (const a of this.held.keys()) cur.add(a);
    for (const a of this.taps) cur.add(a);
    if (this.sprint) cur.add('sprint');
    this.taps.clear();
  }

  // ---------------------------------------------------------------- per frame
  update() {
    const app = this.app, g = app.game;
    const show = this.active && app.state === 'playing' && !!g?.mode;
    if (show !== this.visible) {
      this.visible = show;
      this.root.classList.toggle('hidden', !show);
      if (!show) this.releaseAll();
      else this.layout();
    }
    if (this.skipEl) {
      const t = this.active ? 'SKIP ▸' : 'Enter — skip';
      if (this.skipEl.textContent !== t) this.skipEl.textContent = t;
    }
    if (!show) return;
    const cine = !!app.ui.cine || g.director?.active;
    this.root.classList.toggle('cine', cine);
    const pl = g.player;
    if (!pl) return;
    // ability state, mirrored from the HUD rows
    const rows = {};
    for (const r of pl.abilityRows(g)) rows[r.id] = r;
    const isaiah = pl.kit === 'isaiah';
    for (const b of Object.values(this.btns)) {
      const d = b.def;
      let shown = true, off = false, ready = false, meter = null, label = d.label;
      if (d.a === 'portal' && isaiah) label = d.isaiah;
      const r = d.ab ? rows[d.ab] : null;
      if (r) { off = !!r.off; ready = !!r.ready; meter = r.meter ?? null; if (r.locked) shown = false; }
      if (d.a === 'transform' && r && /^Revert/.test(r.label || '')) label = 'REVERT';
      if (d.a === 'dodge') off = !!rows.dodge?.off;
      if (d.a === 'switch') { shown = !!g.unlocks?.switch; const why = g.party?.blocked?.(); off = !!why && why !== 'Switch recharging'; }
      if (d.a === 'team') shown = !!g.companion?.enabled;
      if (d.a === 'lock') ready = !!g.camera?.lock;
      if (b.shown !== shown) { b.shown = shown; b.el.classList.toggle('hidden', !shown); }
      b.el.classList.toggle('off', off);
      b.el.classList.toggle('ready', ready);
      if (b.label !== label) { b.label = label; b.lb.textContent = label; }
      const mv = meter == null ? '' : String(Math.max(0, Math.min(1, meter)).toFixed(3));
      if (b._m !== mv) { b._m = mv; b.el.style.setProperty('--m', mv || '0'); b.el.classList.toggle('metered', mv !== ''); }
    }
    // friend assists: one round button each, with a recharge ring
    const as = g.assists?.rows?.() || [];
    const sig = as.map((r) => r.id).join(',') + '|' + (this.k || 1);
    if (sig !== this._asSig) {
      this._asSig = sig;
      this.assistBox.innerHTML = as.map((r) => `<button class="tas" data-k="${r.key}" style="color:${r.color}"><span class="ring"></span><span class="n">${r.key}</span><span class="w">${r.who.replace('The Storm Sand ', '').toUpperCase()}</span></button>`).join('');
      this._asEls = [...this.assistBox.children];
      const G = this.rowGeom;
      if (G) this._asEls.forEach((e, i) => {
        const size = G.s3;
        Object.assign(e.style, { width: size + 'px', height: size + 'px', left: (G.rowEnd - size / 2 - (as.length - 1 - i) * (size + G.gap)) - size / 2 + 'px', top: G.rowY(1) - size / 2 + 'px', fontSize: Math.max(8, size * 0.18) + 'px' });
      });
    }
    as.forEach((r, i) => {
      const e = this._asEls[i];
      if (!e) return;
      const ready = r.cd <= 0;
      e.classList.toggle('ready', ready && !r.active);
      e.classList.toggle('off', !ready && !r.active);
      e.classList.toggle('on', r.active);
      e.style.setProperty('--m', ready ? '1' : Math.max(0, Math.min(1, 1 - r.cd / r.max)).toFixed(3));
    });
    // contextual USE button for the interact prompt
    const it = g.secrets?.prompt;
    const txt = it && !cine ? ((typeof it.prompt === 'function' ? it.prompt() : it.prompt) || 'Examine') : '';
    if (txt !== this._use) { this._use = txt; this.useTxt.textContent = txt; this.useBtn.classList.toggle('hidden', !txt); }
  }
}
