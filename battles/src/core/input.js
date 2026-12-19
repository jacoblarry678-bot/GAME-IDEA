/**
 * Input: keyboard + mouse (pointer lock) + standard gamepad + touch, mapped to
 * named actions. Systems ask `down(action)`, `pressed(action)` (this frame) and
 * `released(action)`; mouse and touch look accumulate into lookX/lookY. Touch
 * controls (ui/touch.js) attach as `input.touch` and are merged in update().
 */
const KEYMAP = {
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  jump: ['Space'],
  dodge: ['ShiftLeft', 'ShiftRight'],
  light: ['KeyJ'],
  heavy: ['KeyK'],
  block: ['KeyQ'],
  energy: ['KeyE'],
  portal: ['KeyF'],
  transform: ['KeyT'],
  ultimate: ['KeyR'],
  team: ['KeyV'],
  switch: ['KeyC'],
  lock: ['Tab', 'KeyL'],
  interact: ['KeyG'],
  pause: ['Escape', 'KeyP'],
  skip: ['Enter'],
  // Chapter 4 friend assists
  assist1: ['Digit1'], assist2: ['Digit2'], assist3: ['Digit3'], assist4: ['Digit4'], assist5: ['Digit5'], assist6: ['Digit6'],
  assistCall: ['KeyX'], assistNext: ['KeyZ'],
};

// Standard gamepad layout indices.
const PADMAP = {
  jump: [0], dodge: [1], light: [2], heavy: [3], block: [4], energy: [5],
  portal: [6], transform: [7], ultimate: [12], team: [13], interact: [14], lock: [11], pause: [9], skip: [0], switch: [15], assistCall: [8], assistNext: [10],
};

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.mouse = new Set();
    // presses seen since the last frame sample, so a tap released before the next frame still counts
    this.tapKeys = new Set();
    this.tapMouse = new Set();
    this.prev = new Set();
    this.cur = new Set();
    this.lookX = 0;
    this.lookY = 0;
    this.enabled = true;
    this.locked = false;
    this.wantLock = false;
    this.padIndex = null;
    this.padAxes = { mx: 0, my: 0, lx: 0, ly: 0 };
    this.lastDevice = 'kbm';
    this.onLockChange = null;
    this.touch = null; // TouchControls, when attached
    this.touchMode = false; // touch layout active: no pointer lock

    addEventListener('keydown', (e) => {
      if (e.code === 'Tab') e.preventDefault();
      if (e.code === 'Space' && document.activeElement === document.body) e.preventDefault();
      this.keys.add(e.code);
      if (!e.repeat) this.tapKeys.add(e.code);
      this.lastDevice = 'kbm';
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.mouse.clear(); this.tapKeys.clear(); this.tapMouse.clear(); });
    canvas.addEventListener('mousedown', (e) => {
      this.mouse.add(e.button);
      this.tapMouse.add(e.button);
      this.lastDevice = 'kbm';
      if (this.wantLock && !this.locked) this.requestLock();
    });
    addEventListener('mouseup', (e) => this.mouse.delete(e.button));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => {
      // without pointer lock (refused by the page host) the camera follows plain mouse movement
      if (!this.locked && !(this.lockFailed && this.freeLook)) return;
      this.lookX += e.movementX || 0;
      this.lookY += e.movementY || 0;
    });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      if (!this.locked) { this.keys.clear(); this.mouse.clear(); }
      this.onLockChange?.(this.locked);
    });
    document.addEventListener('pointerlockerror', () => { this.lockFailed = true; this.onLockError?.(); });
    addEventListener('gamepadconnected', (e) => { this.padIndex = e.gamepad.index; });
    addEventListener('gamepaddisconnected', () => { this.padIndex = null; });
  }

  requestLock() {
    if (this.touchMode) return;
    try {
      if (!this.canvas.requestPointerLock) { this.lockFailed = true; return; }
      const p = this.canvas.requestPointerLock();
      if (p && p.catch) p.catch(() => {});
    } catch { this.lockFailed = true; /* sandboxed frames may refuse */ }
  }
  exitLock() { try { if (document.pointerLockElement) document.exitPointerLock(); } catch { /* ignore */ } }

  /** Call once per frame before systems read input. */
  update() {
    this.prev = this.cur;
    this.cur = new Set();
    const key = (c) => this.keys.has(c) || this.tapKeys.has(c);
    const btn = (b) => this.mouse.has(b) || this.tapMouse.has(b);
    for (const [action, codes] of Object.entries(KEYMAP)) {
      if (codes.some(key)) this.cur.add(action);
    }
    if (btn(0)) this.cur.add('light');
    if (btn(2)) this.cur.add('heavy');
    if (btn(1)) this.cur.add('lock');
    this.tapKeys.clear(); this.tapMouse.clear();
    this.touch?.sample(this.cur);
    this.pollPad();
  }

  pollPad() {
    this.padAxes.lx = this.padAxes.ly = this.padAxes.mx = this.padAxes.my = 0;
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = this.padIndex != null ? pads[this.padIndex] : [...pads].find(Boolean);
    if (!pad) return;
    const dz = (v) => (Math.abs(v) < 0.15 ? 0 : v);
    this.padAxes.lx = dz(pad.axes[0] || 0);
    this.padAxes.ly = dz(pad.axes[1] || 0);
    this.padAxes.mx = dz(pad.axes[2] || 0);
    this.padAxes.my = dz(pad.axes[3] || 0);
    let any = Math.abs(this.padAxes.lx) + Math.abs(this.padAxes.ly) + Math.abs(this.padAxes.mx) > 0;
    for (const [action, idx] of Object.entries(PADMAP)) {
      if (idx.some((i) => pad.buttons[i]?.pressed)) { this.cur.add(action); any = true; }
    }
    if (any) this.lastDevice = 'pad';
  }

  down(a) { return this.enabled && this.cur.has(a); }
  pressed(a) { return this.enabled && this.cur.has(a) && !this.prev.has(a); }
  released(a) { return this.enabled && !this.cur.has(a) && this.prev.has(a); }
  /** Raw (works while input is disabled) — used by menus/cinematic skip. */
  rawPressed(a) { return this.cur.has(a) && !this.prev.has(a); }

  moveAxis() {
    if (!this.enabled) return { x: 0, y: 0 };
    let x = 0, y = 0;
    if (this.cur.has('left')) x -= 1;
    if (this.cur.has('right')) x += 1;
    if (this.cur.has('forward')) y += 1;
    if (this.cur.has('back')) y -= 1;
    x += this.padAxes.lx; y -= this.padAxes.ly;
    if (this.touch?.active) { x += this.touch.axis.x; y += this.touch.axis.y; }
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    return { x, y };
  }

  consumeLook(dt) {
    let x = this.lookX, y = this.lookY;
    this.lookX = this.lookY = 0;
    x += this.padAxes.mx * 900 * dt;
    y += this.padAxes.my * 600 * dt;
    if (!this.enabled) return { x: 0, y: 0 };
    return { x, y };
  }

  clear() { this.keys.clear(); this.mouse.clear(); this.tapKeys.clear(); this.tapMouse.clear(); this.cur.clear(); this.prev.clear(); this.lookX = this.lookY = 0; this.touch?.releaseAll(); }
}

export const CONTROLS_HELP = [
  ['Move', 'W A S D'], ['Camera', 'Mouse'], ['Jump / double jump', 'Space'], ['Dodge (tap) · Sprint (hold)', 'Shift'],
  ['Light attack', 'Left click / J'], ['Heavy attack (hold to charge)', 'Right click / K'], ['Block · Parry (tap on impact)', 'Q'],
  ['Energy (Colton: blast · Isaiah: homing volley)', 'E'], ['Colton: portal (tap blink, hold pair) · Isaiah: Barrier Dome', 'F'],
  ['Colton: tap = Maximum Power, hold = Atomic Zero (in Maximum Power, hold longer = Gaming Afterlife; in Gaming Afterlife, hold = Omnipotent God) · Isaiah: Overcharge', 'T'],
  ['Ultimate', 'R'], ['Team combo', 'V'], ['Switch hero (Colton ⇄ Isaiah)', 'C'], ['Friend assists (from Chapter 4): call a friend', '1 2 3 4 5 6'], ['Call the selected friend · next friend', 'X · Z'], ['Lock on', 'Tab / Middle click'], ['Interact', 'G'], ['Pause', 'Esc / P'],
];
