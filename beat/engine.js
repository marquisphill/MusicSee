// MusicSee visual engine: turns ChatGPT's element SVGs into live sprites.
// Rules from the Design Package README: inline each SVG with prefixed ids, animate the
// core / accent / trail / idle groups around the centre, hit envelope e = max(0, 1 - age/decay)^2,
// scale = 1 + (hitScale - 1) * vel * e, accent opacity = vel * e, keep >= 45% of the element's colour.
(function () {
  const A = window.MS_ASSETS;
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let uid = 0;

  // ---- colour ----
  const toLin = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  const toSrgb = c => Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055));
  function hexRgb(h) { h = h.replace('#', ''); return [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16)); }
  function mix(a, b, w) {
    w = Math.min(w, 0.55); // signature floor: element keeps at least 45%
    const A1 = hexRgb(a).map(toLin), B1 = hexRgb(b).map(toLin);
    return '#' + A1.map((v, i) => toSrgb(v * (1 - w) + B1[i] * w).toString(16).padStart(2, '0')).join('').toUpperCase();
  }

  function buildSvg(eid, pal, w) {
    const p = A.el[eid], key = 'k' + (uid++);
    let s = p.svg;
    if (pal && w > 0) {
      const map = {};
      p.palette.forEach((c, i) => { map[c.toUpperCase()] = mix(c, pal[i % pal.length], w); });
      s = s.replace(/#[0-9A-Fa-f]{6}/g, m => map[m.toUpperCase()] || m);
    }
    s = s.replace(/id="(g\d)"/g, `id="${key}-$1"`).replace(/url\(#(g\d)\)/g, `url(#${key}-$1)`)
         .replace(/id="(core|accent|trail|idle)"/g, 'class="$1"')
         .replace(/ width="320" height="320"/, '');
    return s;
  }

  class Sprite {
    constructor(parent, eid, opt = {}) {
      this.p = A.el[eid]; this.eid = eid;
      const d = this.div = document.createElement('div');
      d.className = 'spr';
      d.style.zIndex = String((opt.layer || this.p.layer) * 10);
      d.style.mixBlendMode = opt.blend || 'screen';
      d.innerHTML = buildSvg(eid, opt.pal, opt.w ?? 0.4);
      parent.appendChild(d);
      this.core = d.querySelector('.core'); this.accent = d.querySelector('.accent');
      this.trail = d.querySelector('.trail'); this.idleG = d.querySelector('.idle');
      this.x = 0; this.y = 0; this.size = 100; this.rot = 0; this.sx = 1; this.sy = 1; this.skew = 0;
      this.op = 1; this.hitT = -99; this.vel = 0; this.amp = RM ? 0.4 : 1; this.born = -99; this.life = 0;
      this.flashMin = 0; this.lastFlash = -99;
    }
    hit(t, v = 1) { this.hitT = t; this.vel = Math.min(1, v); }
    env(t) { const a = t - this.hitT; return a < 0 ? 0 : Math.pow(Math.max(0, 1 - a / this.p.decay), 2); }
    render(t) {
      const e = this.env(t);
      const sc = 1 + (this.p.hitScale - 1) * this.vel * e * this.amp;
      const s = this.size;
      this.div.style.width = this.div.style.height = s + 'px';
      this.div.style.transform =
        `translate(${(this.x - s / 2).toFixed(1)}px,${(this.y - s / 2).toFixed(1)}px) rotate(${this.rot.toFixed(2)}deg) skewX(${this.skew}deg) scale(${(sc * this.sx).toFixed(3)},${(sc * this.sy).toFixed(3)})`;
      this.div.style.opacity = Math.max(0, Math.min(1, this.op)).toFixed(3);
      if (this.accent) this.accent.setAttribute('opacity', (this.vel * e * this.amp).toFixed(3));
      if (this.trail) {
        const a = t - this.hitT, tl = this.p.decay + this.p.trail;
        this.trail.setAttribute('opacity', (a >= 0 && a < tl ? this.vel * 0.6 * (1 - a / tl) : 0).toFixed(3));
      }
    }
    hide() { this.op = 0; this.div.style.opacity = '0'; }
  }

  // Pool for elements that spawn a new piece per hit (recycle the oldest; cap at maxPieces).
  class Pool {
    constructor(parent, eid, opt = {}) {
      const n = Math.min(opt.max || A.el[eid].maxPieces, RM ? 3 : 99);
      this.items = Array.from({ length: n }, () => { const s = new Sprite(parent, eid, opt); s.hide(); return s; });
      this.i = 0; this.life = opt.life || Math.max(0.3, A.el[eid].decay + A.el[eid].trail); this.peak = opt.peak || 0.9;
    }
    spawn(t, v, set) {
      const s = this.items[this.i++ % this.items.length];
      s.born = t; s.hit(t, v); set(s); return s;
    }
    render(t) {
      for (const s of this.items) {
        const a = t - s.born;
        if (a < 0 || a > this.life) { if (s.op !== 0) s.hide(); continue; }
        s.op = this.peak * (0.35 + 0.65 * s.vel) * (1 - a / this.life);
        s.render(t);
      }
    }
    clear() { this.items.forEach(s => { s.born = -99; s.hide(); }); }
  }

  // ---- Docum: the main character. Same build in every scene. ----
  // Built only from visual elements, tinted with C.docum's palette:
  //   body  = EL15 lead fold (his voice; folds to a new angle on melody/arp notes)
  //   wake  = EL02 braid (two strands = "diverging folds"; stretches when he moves)
  //   sparks= three EL01 fragments that split away and orbit irregularly
  // Flags he carries (e.g. drink) are added as small tinted pieces that stay with him.
  class Docum {
    constructor(parent) {
      const pal = A.story['C.docum'].palette;
      this.g = document.createElement('div'); this.g.className = 'docum'; parent.appendChild(this.g);
      this.wake = new Sprite(this.g, 'EL02', { pal, w: 0.55, layer: 5 });
      this.body = new Sprite(this.g, 'EL15', { pal, w: 0.55, layer: 6 });
      this.sparks = [0, 1, 2].map(() => new Sprite(this.g, 'EL01', { pal, w: 0.55, layer: 6 }));
      this.carry = [];
      this.x = 0; this.y = 0; this.u = 8; this.tilt = 0; this.tiltTarget = 0;
      this.action = null; this.speed = 0; this.clarity = 1; this.wobble = 0;
    }
    place(x, y, u) { this.x = x; this.y = y; this.u = u; }
    note(t, pitch01, v) { this.tiltTarget = (pitch01 - 0.5) * 70; this.body.hit(t, v * 0.8); }
    beat(t, v) { this.body.hit(t, Math.max(this.body.vel * 0.5, v * 0.5)); }
    addCarry(eid, pal) { const s = new Sprite(this.g, eid, { pal, w: 0.55, layer: 6 }); this.carry.push(s); return s; }
    // Move along a path of points between t0 and t1 (audio-clock seconds).
    act(path, t0, t1, ease = 'inout') { this.action = { path, t0, t1, ease }; }
    update(t, dt) {
      let vx = 0;
      if (this.action) {
        const { path, t0, t1 } = this.action;
        let k = Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
        k = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        const seg = Math.min(path.length - 2, Math.floor(k * (path.length - 1)));
        const f = k * (path.length - 1) - seg;
        const nx = path[seg][0] + (path[seg + 1][0] - path[seg][0]) * f;
        const ny = path[seg][1] + (path[seg + 1][1] - path[seg][1]) * f;
        vx = (nx - this.x) / Math.max(dt, 0.001);
        this.y += (ny - this.y); this.x = nx;
        if (t >= t1) this.action = null;
      }
      this.speed += (Math.abs(vx) - this.speed) * 0.15;
      this.tilt += (this.tiltTarget - this.tilt) * 0.2;
      const u = this.u, drift = Math.sin(t * 2 * Math.PI * 0.12) * u * 0.6;
      const wob = this.wobble * Math.sin(t * 3.1) * u * 0.8;
      const lean = Math.max(-25, Math.min(25, vx / (u * 4)));
      const b = this.body; b.x = this.x + wob; b.y = this.y + drift; b.size = u * 26; b.rot = this.tilt * 0.5 + lean;
      b.op = 0.95 * this.clarity; b.render(t);
      const w = this.wake, stretch = 1 + Math.min(1.6, this.speed / (u * 30));
      w.x = this.x - u * 6 * stretch + wob * 0.5; w.y = this.y + drift * 0.6 + u * 2; w.size = u * 18;
      w.sx = stretch; w.sy = 1 / Math.sqrt(stretch); w.rot = lean * 0.4; w.op = 0.55 * this.clarity; w.render(t);
      this.sparks.forEach((s, i) => {
        const ph = t * (0.35 + i * 0.13) + i * 2.1;
        const r = u * (9 + 3 * Math.sin(t * 0.7 + i)) * (1 + 0.6 * Math.min(1, this.speed / (u * 40)));
        s.x = b.x + Math.cos(ph) * r * 1.2 - (this.speed > u * 5 ? u * 4 * i : 0);
        s.y = b.y + Math.sin(ph * 1.3) * r * 0.7; s.size = u * 7; s.rot = ph * 40;
        s.vel = b.vel; s.hitT = b.hitT; s.op = 0.7 * this.clarity; s.render(t);
      });
      this.carry.forEach((s, i) => {
        s.x = b.x + u * (5 - i * 3); s.y = b.y + u * 7; s.size = u * 10; s.rot = -20 + Math.sin(t * 1.4) * 15;
        s.op = 0.75; s.render(t);
      });
    }
  }

  window.MSE = { Sprite, Pool, Docum, mix, RM };
})();
