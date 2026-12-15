/**
 * The animated triangle layer behind the menus: drifting outlined triangles,
 * a few glowing ones and an occasional glitch slice.
 */
export class Triangles {
  constructor() {
    this.c = document.createElement('canvas');
    this.c.id = 'tri-canvas';
    document.body.appendChild(this.c);
    this.g = this.c.getContext('2d');
    this.tris = [];
    for (let i = 0; i < 46; i++) this.tris.push(this.make(true));
    this.on = true;
    this.resize();
    addEventListener('resize', () => this.resize());
    this.glitchT = 3;
  }
  make(init = false) {
    return {
      x: Math.random(), y: init ? Math.random() : 1.1,
      s: 6 + Math.random() * 38, r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.4,
      vy: 0.008 + Math.random() * 0.02, vx: (Math.random() - 0.5) * 0.006,
      hue: Math.random() < 0.6 ? 220 : 270, glow: Math.random() < 0.15, a: 0.15 + Math.random() * 0.4,
    };
  }
  resize() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    this.c.width = innerWidth * dpr; this.c.height = innerHeight * dpr;
    this.dpr = dpr;
  }
  show(on) { this.on = on; this.c.style.display = on ? '' : 'none'; }
  update(dt) {
    if (!this.on) return;
    const g = this.g, W = this.c.width, H = this.c.height, d = this.dpr;
    g.clearRect(0, 0, W, H);
    for (let i = 0; i < this.tris.length; i++) {
      const t = this.tris[i];
      t.y -= t.vy * dt; t.x += t.vx * dt; t.r += t.vr * dt;
      if (t.y < -0.1) this.tris[i] = this.make();
      const x = t.x * W, y = t.y * H, s = t.s * d;
      g.save();
      g.translate(x, y); g.rotate(t.r);
      g.beginPath();
      for (let k = 0; k < 3; k++) { const a = -Math.PI / 2 + (k * Math.PI * 2) / 3; g[k ? 'lineTo' : 'moveTo'](Math.cos(a) * s, Math.sin(a) * s); }
      g.closePath();
      const col = `hsla(${t.hue}, 100%, ${t.glow ? 70 : 62}%, ${t.a})`;
      if (t.glow) { g.shadowColor = `hsl(${t.hue}, 100%, 60%)`; g.shadowBlur = 18 * d; g.fillStyle = `hsla(${t.hue}, 100%, 65%, ${t.a * 0.35})`; g.fill(); }
      g.strokeStyle = col; g.lineWidth = 1.2 * d; g.stroke();
      g.restore();
    }
    this.glitchT -= dt;
    if (this.glitchT < 0) {
      if (this.glitchT < -0.12) this.glitchT = 2 + Math.random() * 5;
      g.fillStyle = 'rgba(120, 90, 255, 0.12)';
      for (let k = 0; k < 4; k++) g.fillRect(0, Math.random() * H, W, (2 + Math.random() * 10) * d);
    }
  }
}
