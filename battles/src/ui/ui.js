import * as THREE from 'three';
import { SPEAKERS } from '../data/story.js';
import { escapeHtml, clamp } from '../core/util.js';
import { touchText } from './touch.js';

const $ = (sel, root = document) => root.querySelector(sel);
export function el(tag, cls = '', html = '') {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
}

/**
 * In-game presentation layer: combat HUD, objective + waypoint, subtitles,
 * hints, popups, toasts, damage numbers, boss bar, letterbox and the scripted
 * opening / title / boss-card / reload overlays. Game code talks to it only
 * through the methods below; it reads player state once per frame in update().
 */
export class UI {
  constructor(app) {
    this.app = app;
    this.root = document.body;
    this.v = new THREE.Vector3();
    this.buildHud();
    this.buildOverlays();
    this.dmgPool = [];
    this.subT = 0; this.hintT = 0;
    this.lastCombo = 0;
    this.waypointPos = null;
  }

  get game() { return this.app.game; }
  get settings() { return this.app.settings; }

  buildHud() {
    const h = el('div', '', '');
    h.id = 'hud';
    h.innerHTML = `
      <div class="vignette"></div>
      <div class="toasts"></div>
      <div class="objective"><div class="t"></div><div class="o"></div><div class="s"></div></div>
      <div class="waypoint hidden"><div class="tri"></div><span class="d"></span></div>
      <div class="crosshair"></div>
      <div class="reticle hidden"></div>
      <div class="popups"></div>
      <div class="combo hidden"><div class="n">0</div><div class="l">HITS</div></div>
      <div class="bossbar hidden"><div class="n"></div><div class="bar"><div class="ghost"></div><div class="fill"></div><div class="pips"></div></div><div class="ph"></div></div>
      <div class="mate hidden"><div class="n"><span class="nm">Isaiah</span><span class="st"></span></div><div class="bar"><div class="fill"></div></div></div>
      <div class="shards hidden"><span class="ico"></span><span class="v">0</span><span class="l">GLITCH SHARDS</span></div>
      <div class="meters">
        <div class="who"><span class="n">COLTON</span><span class="lv">LV 1</span><span class="form">Base Form</span></div>
        <div class="bar hp"><div class="ghost"></div><div class="fill"></div><span class="txt"></span></div>
        <div class="bar sh thin hidden"><div class="fill"></div></div>
        <div class="bar cor hidden"><div class="fill"></div><span class="txt">CORRUPTION</span></div>
        <div class="bar spore hidden"><div class="fill"></div><span class="txt">SPORES</span></div>
        <div class="bar trust hidden"><div class="fill"></div><span class="txt">GAVIN'S TRUST</span></div>
        <div class="bar en"><div class="fill"></div><span class="txt"></span></div>
        <div class="bar ch thin"><div class="fill"></div></div>
        <div class="xp"><div></div></div>
      </div>
      <div class="abilities"></div>
      <div class="forgotlist hidden"></div>
      <div class="assists hidden"></div>
      <div class="subtitle"></div>
      <div class="hint"></div>
      <div class="prompt hidden"></div>
      <div class="pausehint">Esc — pause</div>
      <div class="dmgs"></div>`;
    document.body.appendChild(h);
    this.hud = h;
    const q = (s) => $(s, h);
    this.e = {
      vig: q('.vignette'), toasts: q('.toasts'), objT: q('.objective .t'), objO: q('.objective .o'), objS: q('.objective .s'),
      wp: q('.waypoint'), wpD: q('.waypoint .d'), cross: q('.crosshair'), ret: q('.reticle'), popups: q('.popups'),
      combo: q('.combo'), comboN: q('.combo .n'), boss: q('.bossbar'), bossN: q('.bossbar .n'), bossBar: q('.bossbar .bar'), bossFill: q('.bossbar .fill'), bossGhost: q('.bossbar .ghost'), bossPips: q('.bossbar .pips'), bossPh: q('.bossbar .ph'),
      mate: q('.mate'), mateFill: q('.mate .fill'), mateSt: q('.mate .st'), mateN: q('.mate .nm'), who: q('.meters .who .n'), meters: q('.meters'),
      shards: q('.shards'), shardsV: q('.shards .v'),
      lv: q('.meters .lv'), form: q('.meters .form'), hp: q('.bar.hp'), hpFill: q('.bar.hp .fill'), hpGhost: q('.bar.hp .ghost'), hpTxt: q('.bar.hp .txt'),
      sh: q('.bar.sh'), shFill: q('.bar.sh .fill'), cor: q('.bar.cor'), corFill: q('.bar.cor .fill'), spore: q('.bar.spore'), sporeFill: q('.bar.spore .fill'), sporeTxt: q('.bar.spore .txt'), trust: q('.bar.trust'), trustFill: q('.bar.trust .fill'), trustTxt: q('.bar.trust .txt'), en: q('.bar.en'), enFill: q('.bar.en .fill'), enTxt: q('.bar.en .txt'), ch: q('.bar.ch'), chFill: q('.bar.ch .fill'), xp: q('.xp > div'),
      abil: q('.abilities'), forgot: q('.forgotlist'), assists: q('.assists'), sub: q('.subtitle'), hint: q('.hint'), prompt: q('.prompt'), dmgs: q('.dmgs'),
    };
    const AB = [
      ['energy', 'E', 'Energy Blast', '18'], ['blink', 'F', 'Blink / Portal', '12/25'], ['dodge', '⇧', 'Dodge', ''],
      ['transform', 'T', 'Maximum Power', ''], ['ultimate', 'R', 'Ultimate', ''], ['team', 'V', 'Team Combo', ''], ['switch', 'C', 'Switch', ''],
    ];
    this.ab = {};
    for (const [id, k, l, c] of AB) {
      const d = el('div', 'ab', `<span class="kbd k">${k}</span><span class="l">${l}</span><span class="cost">${c}</span><div class="meter"></div>`);
      this.e.abil.appendChild(d);
      this.ab[id] = { el: d, meter: $('.meter', d), label: $('.l', d), cost: $('.cost', d) };
    }
    this.fadeEl = el('div', 'fadecover');
    document.body.appendChild(this.fadeEl);
    this.letterbox = el('div', 'letterbox');
    document.body.appendChild(this.letterbox);
    this.skipEl = el('div', 'skip', 'Enter — skip');
    document.body.appendChild(this.skipEl);
    this.capEl = el('div', 'clickcap hidden', 'Click to capture the mouse');
    document.body.appendChild(this.capEl);
    this.hudVisible(false);
  }

  buildOverlays() {
    // opening sequence
    const o = el('div', 'overlay hidden', '<div class="bigtri"></div><div class="vtext"></div>');
    o.id = 'opening';
    document.body.appendChild(o);
    const tri = $('.bigtri', o), txt = $('.vtext', o);
    let fadeTimer = 0;
    this.overlay = {
      show: () => { clearTimeout(fadeTimer); o.classList.remove('hidden', 'fade', 'glitch'); tri.classList.remove('on'); txt.textContent = ''; txt.className = 'vtext'; },
      text: (t, kind = '') => { txt.textContent = t; txt.className = 'vtext ' + kind; },
      triangle: (on) => tri.classList.toggle('on', on),
      glitch: (dur) => { o.classList.add('glitch'); setTimeout(() => o.classList.remove('glitch'), dur * 1000); },
      fadeOut: (dur) => { txt.textContent = ''; tri.classList.remove('on'); o.style.transitionDuration = dur + 's'; o.classList.add('fade'); fadeTimer = setTimeout(() => o.classList.add('hidden'), dur * 1000); },
      title: (on) => this.title.classList.toggle('on', on),
      hide: () => { o.classList.add('hidden'); this.title.classList.remove('on'); },
    };
    this.title = el('div', 'overlay', '<div class="the">THE</div><div class="name">BATTLES</div><div class="sub">MULTIVERSAL COLLAPSE</div>');
    this.title.id = 'titlecard';
    document.body.appendChild(this.title);
    this.bosscardEl = el('div', 'overlay', '<div><div class="n"></div><div class="s"></div></div>');
    this.bosscardEl.id = 'bosscard';
    document.body.appendChild(this.bosscardEl);
    this.reloadEl = el('div', 'overlay', '<div class="t">REALITY RELOAD</div><div class="s">Rewinding to the last checkpoint…</div>');
    this.reloadEl.id = 'reload';
    document.body.appendChild(this.reloadEl);
  }

  hudVisible(on) { this.hud.classList.toggle('hidden', !on); this.hudOn = on; }

  resetHud() {
    this.e.toasts.innerHTML = ''; this.e.popups.innerHTML = ''; this.e.dmgs.innerHTML = '';
    this.dmgPool = [];
    this.clearSubtitle();
    this.e.hint.classList.remove('on'); this.hintT = 0;
    this.bossBar(null);
    this.waypoint(null);
    this.objective('', '', '');
    this.cinematic(false);
    this.overlay.hide();
    this.reloadEl.classList.remove('on');
    this.bosscardEl.classList.remove('on');
    this.e.vig.style.opacity = 0;
    this.fadeEl.classList.remove('on');
    this._shards = -1;
  }

  /** Black fade: fn runs at full black, then the screen fades back in. */
  fade(dur, fn) {
    this.fadeEl.style.transitionDuration = dur + 's';
    this.fadeEl.classList.add('on');
    clearTimeout(this._fadeT);
    this._fadeT = setTimeout(() => { try { fn?.(); } finally { setTimeout(() => this.fadeEl.classList.remove('on'), 120); } }, dur * 1000);
  }

  /** Glitch Shards gained (Chapter 2 workshop currency). */
  shards(total, n, reason) {
    if (n >= 20) this.toast(`+${n} Glitch Shards${reason ? ' — ' + reason : ''}`, 'save');
    this.e.shards.classList.remove('pop'); void this.e.shards.offsetWidth; this.e.shards.classList.add('pop');
  }

  // ------------------------------------------------------------ text channels
  objective(title, text, sub) {
    this._obj = [title, text, sub];
    const k = (t) => this.plainKeys(t || '');
    this.e.objT.textContent = title; this.e.objO.textContent = k(text); this.e.objO.style.display = text ? '' : 'none'; this.e.objS.textContent = k(sub);
  }
  /** Redraw text that names keys (after touch controls switch on or off). */
  refreshKeys() { if (this._obj) this.objective(...this._obj); }
  /** Plain text with keys named for the current controls (touch: on-screen button names). */
  plainKeys(text) {
    if (!this.app.touch?.active || !text) return text;
    return touchText(text, this.game?.player?.kit).replace(/[\u0001\u0002]/g, '');
  }
  waypoint(pos) { this.waypointPos = pos ? pos.clone() : null; this.e.wp.classList.toggle('hidden', !pos); }
  clearHint() { this.e.hint.classList.remove('on'); this.hintT = 0; }
  hint(text, dur = 6) {
    if (!this.settings.get('tutorialHints')) return;
    this.e.hint.innerHTML = this.keyHtml(text);
    this.e.hint.classList.add('on');
    this.hintT = dur;
  }
  /** Tutorial text with its keys styled; with touch controls on, keys become the on-screen button names. */
  keyHtml(text) {
    if (this.app.touch?.active) {
      return escapeHtml(touchText(text, this.game?.player?.kit)).replace(/\u0001([^\u0002]*)\u0002/g, '<span class="tkey">$1</span>');
    }
    return escapeHtml(text).replace(/\b(WASD|Space|Shift|Esc|Tab|Enter|[EFTRVCQGJKLXZP]|[1-6])\b(?=[ ,.:)/—–-])/g, (m, k, i, str) => {
      // digits only in "key" contexts such as "press 1" or "keys 1–3"
      if (/^[1-6]$/.test(k) && !/(?:press|keys?|tap)\s$/i.test(str.slice(Math.max(0, i - 6), i))) return m;
      return `<span class="kbd">${k}</span>`;
    });
  }
  subtitle({ who, text }, dur = 3) {
    if (!this.settings.get('subtitles') && who !== 'game') { this.subT = 0; return; }
    const sp = SPEAKERS[who] || { name: who, color: '#fff' };
    this.e.sub.innerHTML = `<b style="color:${sp.color}">${escapeHtml(sp.name)}:</b>${escapeHtml(text)}`;
    this.e.sub.classList.add('on');
    this.subT = dur;
  }
  clearSubtitle() { this.e.sub.classList.remove('on'); this.subT = 0; }
  popup(text, kind = 'info') {
    const p = el('div', 'popup ' + kind);
    if (this.app.touch?.active && /[(][A-Z][)]/.test(text)) p.innerHTML = this.keyHtml(text);
    else p.textContent = text;
    this.e.popups.appendChild(p);
    while (this.e.popups.children.length > 3) this.e.popups.firstChild.remove();
    setTimeout(() => p.remove(), 1650);
  }
  toast(text, kind = '') {
    const t = el('div', 'toast ' + kind);
    t.textContent = text;
    this.e.toasts.appendChild(t);
    while (this.e.toasts.children.length > 4) this.e.toasts.firstChild.remove();
    setTimeout(() => t.remove(), 4600);
  }
  achievement(def) {
    const t = el('div', 'toast ach', `<span class="big">${def.secret ? 'SECRET ' : ''}ACHIEVEMENT UNLOCKED</span>${escapeHtml(def.name)} — <span style="color:#aab">${escapeHtml(def.desc)}</span>`);
    this.e.toasts.appendChild(t);
    setTimeout(() => t.remove(), 4600);
  }
  damageNumber(pos, dmg, kind) {
    if (!(dmg > 0)) return;
    const d = this.dmgPool.find((x) => x.t <= 0) || (() => { const x = { el: el('div', 'dmg'), t: 0, p: new THREE.Vector3() }; this.e.dmgs.appendChild(x.el); this.dmgPool.push(x); return x; })();
    if (this.dmgPool.length > 40) return;
    d.el.className = 'dmg ' + kind;
    d.el.textContent = Math.round(dmg);
    d.p.copy(pos).add(new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.4, (Math.random() - 0.5) * 0.8));
    d.t = 0.9;
  }
  hurt() { this.hurtT = 0.5; }
  reload(on) { this.reloadEl.classList.toggle('on', on); }
  bossCard(name, sub) {
    $('.n', this.bosscardEl).textContent = name; $('.s', this.bosscardEl).textContent = sub;
    this.bosscardEl.classList.add('on');
    clearTimeout(this._bc); this._bc = setTimeout(() => this.bosscardEl.classList.remove('on'), 3200);
  }
  bossBar(boss) {
    this.bossRef = boss;
    this.e.boss.classList.toggle('hidden', !boss);
    this.hud.classList.toggle('bossing', !!boss);
    if (!boss) return;
    this.e.bossN.textContent = boss.name.toUpperCase();
    this.e.bossPips.innerHTML = (boss.phaseThresholds || []).map((t) => `<div class="pip" style="left:${t * 100}%"></div>`).join('');
    this.e.boss.classList.toggle('elite', !!boss.isElite);
    this.e.boss.classList.toggle('zero', boss.kind === 'zero');
    this.e.boss.classList.toggle('king', boss.kind === 'sandking');
  }
  cinematic(on, letterbox = true, skippable = true) {
    this.cine = on;
    this.letterbox.classList.toggle('on', on && letterbox);
    this.skipEl.classList.toggle('on', on && skippable);
    this.hud.classList.toggle('off', on);
  }
  showCapture(on) { this.capEl.classList.toggle('hidden', !on); }

  // delegate modal content to the menu layer
  showLore(l) { this.app.menus.loreModal(l); }
  showSecret(s) { this.app.menus.secretModal(s); }
  endCard(ch = 1) { this.app.endCard(ch); }

  // ------------------------------------------------------------ per-frame
  update(dt) {
    const g = this.game;
    if (!g?.mode || !this.hudOn) return;
    const pl = g.player, e = this.e;
    // timers
    if (this.subT > 0) { this.subT -= dt; if (this.subT <= 0) e.sub.classList.remove('on'); }
    if (this.hintT > 0) { this.hintT -= dt; if (this.hintT <= 0) e.hint.classList.remove('on'); }
    this.hurtT = Math.max(0, (this.hurtT || 0) - dt);
    const low = pl.hp / pl.maxHp < 0.3 && pl.alive;
    e.vig.style.opacity = Math.max(this.hurtT * 1.6, low ? 0.45 + Math.sin(g.realTime * 6) * 0.15 : 0);
    // meters
    const hpk = clamp(pl.hp / pl.maxHp, 0, 1);
    e.hpFill.style.transform = `scaleX(${hpk})`; e.hpGhost.style.transform = `scaleX(${hpk})`;
    e.hpTxt.textContent = `${Math.ceil(pl.hp)} / ${pl.maxHp}`;
    e.hp.classList.toggle('low', low);
    e.sh.classList.toggle('hidden', !(pl.shield > 0));
    if (pl.shield > 0) e.shFill.style.transform = `scaleX(${clamp(pl.shield / (pl.shieldMax || 90), 0, 1)})`;
    e.enFill.style.transform = `scaleX(${clamp(pl.energy / pl.maxEnergy, 0, 1)})`;
    e.enTxt.textContent = g.infiniteEnergy ? '∞' : pl.exhausted > 0 ? 'EXHAUSTED' : `${Math.floor(pl.energy)}`;
    e.en.classList.toggle('mp', pl.transformed);
    e.chFill.style.transform = `scaleX(${clamp(pl.charge / 100, 0, 1)})`;
    e.ch.classList.toggle('full', pl.charge >= 100 && (g.unlocks.maxpower || pl.kit === 'isaiah') && !pl.transformed);
    e.en.classList.toggle('atomic', pl.form === 'atomic');
    e.en.classList.toggle('corrupted', pl.form === 'corrupted');
    const cor = g.corruption;
    e.cor.classList.toggle('hidden', cor == null);
    if (cor != null) { e.corFill.style.transform = `scaleX(${clamp(cor / 100, 0, 1)})`; e.cor.classList.toggle('high', cor > 70); }
    const sp = g.spore;
    e.spore.classList.toggle('hidden', sp == null);
    if (sp != null) {
      e.sporeFill.style.transform = `scaleX(${clamp(sp / 100, 0, 1)})`;
      const og = !!g.spored?.overgrown;
      e.spore.classList.toggle('high', og || sp > 70);
      const txt = og ? 'OVERGROWN' : 'SPORES';
      if (e.sporeTxt.textContent !== txt) e.sporeTxt.textContent = txt;
    }
    const tr = g.trust7;
    e.trust.classList.toggle('hidden', tr == null);
    if (tr != null) {
      e.trustFill.style.transform = `scaleX(${clamp((tr + 4) / 8, 0.04, 1)})`;
      e.trust.classList.toggle('low', tr < 1);
      const txt = `GAVIN'S TRUST ${tr > 0 ? '+' : ''}${tr}`;
      if (e.trustTxt.textContent !== txt) e.trustTxt.textContent = txt;
    }
    e.xp.style.width = `${clamp(pl.xp / pl.xpNeeded(), 0, 1) * 100}%`;
    e.lv.textContent = `LV ${pl.level}`;
    const fl = pl.formLabel ?? pl.F.name;
    if (e.form.textContent !== fl) e.form.textContent = fl;
    e.form.style.color = pl.transformed ? '#ffffff' : '';
    // abilities
    const A = this.ab;
    const setAb = (id, { ready = false, off = false, locked = false, meter = null, label = null, cost = null }) => {
      const a = A[id];
      a.el.classList.toggle('ready', ready); a.el.classList.toggle('off', off); a.el.classList.toggle('locked', locked);
      a.meter.style.width = meter == null ? '0' : `${clamp(meter, 0, 1) * 100}%`;
      if (label != null && a.label.textContent !== label) a.label.textContent = label;
      if (cost != null && a.cost.textContent !== cost) a.cost.textContent = cost;
    };
    const fg = g.forgetting;
    for (const r0 of pl.abilityRows(g)) {
      // Chapter 10: a forgotten ability shows FORGOTTEN and its countdown
      const lost = fg?.has(r0.id);
      const r = lost ? { ...r0, off: true, ready: false, label: 'FORGOTTEN', cost: fg.src[r0.id] === 'fading' ? 'FADED' : `${Math.ceil(fg.t[r0.id])}s` } : r0;
      A[r.id].el.classList.toggle('forgot', !!lost);
      if (!lost && r0.cost == null && A[r.id].cost.textContent) A[r.id].cost.textContent = '';
      setAb(r.id, r);
      const k = A[r.id].el.querySelector('.k');
      if (k.textContent !== r.k) k.textContent = r.k;
    }
    const fl2 = fg?.list() || [];
    e.forgot.classList.toggle('hidden', !fl2.length);
    e.assists.classList.toggle('forgot', !!fg?.has('assist'));
    if (fl2.length) { const t = 'FORGOTTEN: ' + fl2.map((f) => `${f.name.toUpperCase()} ${f.faded ? '(faded)' : Math.ceil(f.t) + 's'}`).join(' · '); if (e.forgot.textContent !== t) e.forgot.textContent = t; }
    const c = g.companion;
    const sw = g.party?.blocked();
    A.switch.el.classList.toggle('hidden', !g.unlocks.switch);
    if (g.unlocks.switch) setAb('switch', { off: !!sw && sw !== 'Switch recharging', label: `Switch to ${g.party.other === 'isaiah' ? 'Isaiah' : 'Colton'}` });
    // teammate
    e.mate.classList.toggle('hidden', !c.enabled);
    if (c.enabled) {
      if (e.mateN.textContent !== c.name) e.mateN.textContent = c.name;
      e.mateFill.style.transform = `scaleX(${clamp(c.hp / c.maxHp, 0, 1)})`;
      e.mateSt.textContent = c.downed ? `DOWN ${Math.ceil(Math.max(0, c.downTimer))}s` : c.pos.distanceTo(pl.pos) > 30 ? 'catching up' : '';
    }
    e.mate.classList.toggle('colton', c.name === 'Colton');
    const nm = pl.name.toUpperCase();
    if (e.who.textContent !== nm) { e.who.textContent = nm; e.meters.classList.toggle('isaiah', pl.kit === 'isaiah'); }
    // friend assists (Chapter 4): one chip per rescued friend, with its recharge meter
    const rows = g.assists?.rows() || [];
    const sig = rows.map((r) => r.id + (r.sel ? '*' : '')).join(',');
    if (sig !== this._asSig) {
      this._asSig = sig;
      e.assists.innerHTML = rows.map((r) => `<div class="as ${r.sel ? 'sel' : ''}" style="color:${r.color}" title="${escapeHtml(`${r.who} — ${r.name}`)}"><span class="k">${r.key} · ${escapeHtml(r.who.replace('The Storm Sand ', '').toUpperCase())}</span><span class="l">${escapeHtml(r.name)}</span><div class="m"></div></div>`).join('');
      this._asEls = [...e.assists.children];
    }
    e.assists.classList.toggle('hidden', !rows.length);
    rows.forEach((r, i) => {
      const el = this._asEls[i];
      const ready = r.cd <= 0;
      el.classList.toggle('ready', ready && !r.active);
      el.classList.toggle('cd', !ready && !r.active);
      el.classList.toggle('on', r.active);
      el.lastChild.style.width = `${ready ? 100 : clamp(1 - r.cd / r.max, 0, 1) * 100}%`;
    });
    // glitch shards
    const showSh = !!g.shardsOn;
    e.shards.classList.toggle('hidden', !showSh);
    if (showSh && g.upgrades.shards !== this._shards) { this._shards = g.upgrades.shards; e.shardsV.textContent = this._shards; }
    // combo
    const cn = g.combo.n;
    e.combo.classList.toggle('hidden', cn < 3);
    if (cn !== this.lastCombo && cn >= 3) { e.comboN.textContent = cn; e.combo.classList.remove('pop'); void e.combo.offsetWidth; e.combo.classList.add('pop'); }
    this.lastCombo = cn;
    // boss
    const b = this.bossRef;
    if (b) {
      const k = clamp(b.hp / b.maxHp, 0, 1);
      e.bossFill.style.transform = `scaleX(${k})`; e.bossGhost.style.transform = `scaleX(${k})`;
      e.bossBar.classList.toggle('shield', !!b.shielded);
      const vul = b.state === 'stunned' || b.state === 'fallen' ? ' — VULNERABLE' : '';
      if (b.isElite) e.bossPh.textContent = b.alive ? (b.hudText ?? `ECHO${b.guardBroken > 0 ? ' — GUARD BROKEN' : ''}${vul}`) : 'DESTABILISED';
      else if (b.kind === 'raylee' || b.kind === 'zero' || b.kind === 'sandking' || b.kind === 'omni' || b.kind === 'prime') e.bossPh.textContent = b.alive ? `PHASE ${['I', 'II', 'III'][b.phase - 1] || ''} — ${b.subtitle}${vul}` : 'DEFEATED';
      else e.bossPh.textContent = b.alive ? `PHASE ${['I', 'II', 'III'][b.phase - 1] || ''}${b.shielded ? ' — SHIELDED' : ''}${vul}` : 'DEFEATED';
    }
    // prompt
    const it = g.secrets.prompt;
    const promptText = it && !this.cine ? `<span class="kbd">G</span> ${escapeHtml((typeof it.prompt === 'function' ? it.prompt() : it.prompt) || 'Examine')}` : '';
    if (promptText !== this._prompt) { this._prompt = promptText; e.prompt.innerHTML = promptText; e.prompt.classList.toggle('hidden', !promptText); }
    // crosshair while aiming a portal
    e.cross.classList.toggle('on', !!pl.aiming);
    if (pl.aiming) { const h = g.camera.aimHit(95); e.cross.classList.toggle('bad', !h); }
    // screen-space elements
    const cam = this.app.engine.camera;
    const W = window.innerWidth, H = window.innerHeight;
    const project = (p) => { this.v.copy(p).project(cam); return { x: (this.v.x * 0.5 + 0.5) * W, y: (-this.v.y * 0.5 + 0.5) * H, front: this.v.z < 1 }; };
    // waypoint, clamped to screen edges
    if (this.waypointPos && !this.cine) {
      const wp = this.waypointPos;
      const s = project(wp);
      let x = s.x, y = s.y;
      if (!s.front) { x = W - x; y = H - 40; }
      x = clamp(x, 40, W - 40); y = clamp(y, 60, H - 60);
      e.wp.style.left = x + 'px'; e.wp.style.top = y + 'px';
      e.wpD.textContent = `${Math.round(pl.pos.distanceTo(wp))} m`;
      e.wp.classList.remove('hidden');
    } else e.wp.classList.add('hidden');
    // lock-on reticle
    const lt = g.camera.lock;
    if (lt?.alive && !this.cine) {
      const s = project(lt.center);
      e.ret.classList.toggle('hidden', !s.front);
      e.ret.style.left = s.x + 'px'; e.ret.style.top = s.y + 'px';
    } else e.ret.classList.add('hidden');
    // damage numbers
    for (const d of this.dmgPool) {
      if (d.t <= 0) { if (d.el.style.display !== 'none') d.el.style.display = 'none'; continue; }
      d.t -= dt;
      d.p.y += dt * 1.6;
      const s = project(d.p);
      if (!s.front) { d.el.style.display = 'none'; continue; }
      d.el.style.display = '';
      d.el.style.left = s.x + 'px'; d.el.style.top = s.y + 'px';
      d.el.style.opacity = Math.min(1, d.t * 3);
    }
  }
}
