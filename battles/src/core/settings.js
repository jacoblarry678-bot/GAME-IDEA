import { storage } from './storage.js';

const KEY = 'battles.settings.v1';

export const GRAPHICS_MODES = {
  quality: { label: 'Quality', pixelRatio: 2, shadows: true, bloom: true, particles: 1, drawDistance: 420, antialias: true },
  performance: { label: 'Performance', pixelRatio: 1, shadows: false, bloom: true, particles: 0.5, drawDistance: 300, antialias: false },
  minimal: { label: 'Minimal', pixelRatio: 0.75, shadows: false, bloom: false, particles: 0.35, drawDistance: 240, antialias: false },
};

export const DIFFICULTY = {
  story: { label: 'Story', dmgTaken: 0.5, dmgDealt: 1.25 },
  normal: { label: 'Normal', dmgTaken: 1, dmgDealt: 1 },
  hard: { label: 'Hard', dmgTaken: 1.5, dmgDealt: 0.85 },
};

const DEFAULTS = {
  graphics: 'quality',
  masterVolume: 0.8,
  musicVolume: 0.6,
  sfxVolume: 0.8,
  gameVoice: true, // browser text-to-speech for the GAME VOICE system lines
  subtitles: true,
  sensitivity: 1,
  invertY: false,
  cameraShake: 1,
  tutorialHints: true,
  difficulty: 'normal',
  fov: 70,
  touchControls: 'auto', // auto: shown on touch screens; 'on' / 'off' to force
  touchLook: 1, // camera speed for touch drags
  touchSize: 1, // on-screen button size
};

/** Phones and tablets start on the Performance graphics mode (it can be changed in Settings). */
function touchDefault() {
  try { return matchMedia('(pointer: coarse)').matches && (navigator.maxTouchPoints || 0) > 0; } catch { return false; }
}
export const TOUCH_MODES = { auto: 'Automatic', on: 'Always on', off: 'Off' };

export class Settings {
  constructor() {
    const saved = storage.get(KEY, {}) || {};
    this.data = { ...DEFAULTS, ...saved };
    if (saved.graphics == null && touchDefault()) this.data.graphics = 'performance';
    if (!GRAPHICS_MODES[this.data.graphics]) this.data.graphics = 'quality';
    if (!DIFFICULTY[this.data.difficulty]) this.data.difficulty = 'normal';
    if (!TOUCH_MODES[this.data.touchControls]) this.data.touchControls = 'auto';
    this.listeners = new Set();
  }
  get(k) { return this.data[k]; }
  set(k, v) {
    this.data[k] = v;
    storage.set(KEY, this.data);
    for (const fn of this.listeners) fn(k, v);
  }
  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  get gfx() { return GRAPHICS_MODES[this.data.graphics]; }
  get diff() { return DIFFICULTY[this.data.difficulty]; }
  reset() { this.data = { ...DEFAULTS }; if (touchDefault()) this.data.graphics = 'performance'; storage.set(KEY, this.data); for (const fn of this.listeners) fn('*'); }
}
