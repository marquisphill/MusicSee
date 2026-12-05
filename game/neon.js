// MusicSee neon engine (canvas). Style approved by Phill from mock v2:
// glowing translucent ribbons, dots with expanding impact rings, fluid threads from real note timings.
// Static scenery is pre-rendered once per resize; only moving parts are drawn each frame.
(function () {
  const P = { cream:'#FDE8B9', peach:'#FEAC83', gold:'#FDC626', pink:'#FD80C3', mag:'#F525C4', plum:'#BE14BB',
              violet:'#AC4FFB', indigo:'#6D3BF8', blue2:'#4541D6', blue:'#47ACFE', deep:'#4A0E6D', bg:'#100122' };
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rgbCache = {};
  function rgba(h, a) { let c = rgbCache[h]; if (!c) { const n = parseInt(h.slice(1), 16); c = rgbCache[h] = [n >> 16, (n >> 8) & 255, n & 255]; }
    return `rgba(${c[0]},${c[1]},${c[2]},${Math.max(0, Math.min(1, a)).toFixed(3)})`; }
  function lin(g, x0, y0, x1, y1, cols, a) { const gr = g.createLinearGradient(x0, y0, x1, y1); cols.forEach((c, i) => gr.addColorStop(i / Math.max(1, cols.length - 1), rgba(c, a))); return gr; }
  function cr(g, pts, close) { const n = pts.length; if (n < 2) return; g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 0; i < (close ? n : n - 1); i++) { const p1 = pts[i], p2 = pts[(i + 1) % n];
      const a = close ? pts[(i - 1 + n) % n] : pts[Math.max(0, i - 1)], d = close ? pts[(i + 2) % n] : pts[Math.min(n - 1, i + 2)];
      g.bezierCurveTo(p1[0] + (p2[0] - a[0]) / 6, p1[1] + (p2[1] - a[1]) / 6, p2[0] - (d[0] - p1[0]) / 6, p2[1] - (d[1] - p1[1]) / 6, p2[0], p2[1]); } }
  function wave(x0, x1, y, amp, ph, freq, n = 24) { const p = []; for (let i = 0; i <= n; i++) { const t = i / n;
    p.push([x0 + (x1 - x0) * t, y + Math.sin(t * Math.PI * 2 * freq + ph) * amp + Math.sin(t * Math.PI * 5.3 * freq + ph * 1.7) * amp * .3]); } return p; }
  function ribbon(g, top, bot, cols, a, edge = .8, blur = 16) {
    g.save(); g.globalCompositeOperation = 'lighter';
    let x0 = 1e9, x1 = -1e9; for (const p of top) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); }
    g.beginPath(); cr(g, top); const b = bot.slice().reverse(); g.lineTo(b[0][0], b[0][1]); cr(g, b); g.closePath();
    g.fillStyle = lin(g, x0, 0, x1, 0, cols, a); g.fill();
    if (blur) { g.shadowBlur = blur; g.shadowColor = rgba(cols[1], .9); }
    else { g.lineWidth = 7; g.beginPath(); cr(g, top); g.strokeStyle = lin(g, x0, 0, x1, 0, cols, edge * .12); g.stroke(); }
    g.lineWidth = 2;
    g.beginPath(); cr(g, top); g.strokeStyle = lin(g, x0, 0, x1, 0, cols, edge); g.stroke();
    g.beginPath(); cr(g, bot); g.strokeStyle = lin(g, x0, 0, x1, 0, cols, edge * .6); g.stroke();
    g.restore();
  }
  function loopPts(cx, cy, rx, ry, rot, w, twist, ph = 0) { const N = 36, top = [], bot = [];
    for (let i = 0; i <= N; i++) { const t = i / N * Math.PI * 2; const ww = w * (.4 + .6 * Math.abs(Math.sin(t * twist + .6 + ph)));
      const x = Math.cos(t) * rx, y = Math.sin(t) * ry * (1 + .25 * Math.sin(2 * t + ph)); const nx = Math.cos(t), ny = Math.sin(t);
      const f = (x, y) => [cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)];
      top.push(f(x + nx * ww / 2, y + ny * ww / 2)); bot.push(f(x - nx * ww / 2, y - ny * ww / 2)); } return [top, bot]; }
  function loop(g, cx, cy, rx, ry, rot, cols, a, w = 38, twist = 1, ph = 0, blur = 0) { const [t, b] = loopPts(cx, cy, rx, ry, rot, w, twist, ph); ribbon(g, t, b, cols, a, .95, blur); }
  // Cheap glow dot: radial gradient, no shadowBlur.
  const dotCache = {};
  function dotSprite(c) { let s = dotCache[c]; if (s) return s; s = document.createElement('canvas'); s.width = s.height = 64; const q = s.getContext('2d');
    const gr = q.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.18, rgba(c, 1)); gr.addColorStop(1, rgba(c, 0));
    q.fillStyle = gr; q.fillRect(0, 0, 64, 64); return dotCache[c] = s; }
  // Glow dot: cached sprite, no per-frame gradients.
  function dot(g, x, y, r, c, a = 1) { if (a <= 0.01 || r <= 0) return; const prevA = g.globalAlpha, prevC = g.globalCompositeOperation;
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = prevA * Math.min(1, a); g.drawImage(dotSprite(c), x - r * 4, y - r * 4, r * 8, r * 8);
    g.globalAlpha = prevA; g.globalCompositeOperation = prevC; }
  function ring(g, x, y, r, c, a, w = 2) { if (a <= 0.01) return; g.save(); g.globalCompositeOperation = 'lighter';
    g.lineWidth = w * 4; g.strokeStyle = rgba(c, a * .12); g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke();
    g.lineWidth = w; g.strokeStyle = rgba(c, a); g.stroke(); g.restore(); }
  // A hit: bright dot plus up to three rings spreading out.
  function impact(g, x, y, age, c, size = 1, life = .6) { const k = Math.min(1, age / life); if (k >= 1) return;
    dot(g, x, y, 5 * size * (1 - .5 * k), c, 1 - .7 * k);
    for (let i = 0; i < 3; i++) { const kk = k - i * .18; if (kk <= 0) continue; ring(g, x, y, (8 + 60 * kk) * size, c, (1 - kk) * .8, 2.2 - i * .5); } }
  function segRing(g, cx, cy, r, w, n, cols, a, rot, gap = .35, seed = 3) { let s = seed; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
    g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    for (let i = 0; i < n; i++) { const a0 = rot + i / n * Math.PI * 2, a1 = a0 + (1 - gap) * Math.PI * 2 / n * (.5 + R()); const c = cols[i % cols.length], al = a * (.5 + .5 * R()), ww = w * (.6 + .8 * R());
      g.beginPath(); g.arc(cx, cy, r, a0, a1); g.lineWidth = ww * 3; g.strokeStyle = rgba(c, al * .15); g.stroke(); g.lineWidth = ww; g.strokeStyle = rgba(c, al); g.stroke(); }
    g.restore(); }
  function diamond(g, x, y, s, c, a) { g.save(); g.globalCompositeOperation = 'lighter'; g.translate(x, y); g.rotate(Math.PI / 4);
    g.fillStyle = rgba(c, a * .25); g.fillRect(-s, -s, s * 2, s * 2); g.fillStyle = rgba(c, a); g.fillRect(-s / 2, -s / 2, s, s); g.restore(); }
  function smooth(arr, k = 2) { return arr.map((p, i) => { let sx = 0, sy = 0, n = 0; for (let j = Math.max(0, i - k); j <= Math.min(arr.length - 1, i + k); j++) { sx += arr[j][0]; sy += arr[j][1]; n++; } return [sx / n, sy / n]; }); }

  // ---- characters: same look in every scene ----
  // Docum (player): bright blue core, two tilted orbits with spark dots, a soft knot ribbon, a striped wake when he moves.
  class Docum {
    constructor() { this.x = 0; this.y = 0; this.vx = 0; this.u = 1; this.hit = -9; this.trail = []; this.tint = 0; this.dim = 0; }
    pulse(t) { this.hit = t; }
    draw(g, t) {
      const u = this.u, x = this.x, y = this.y, sp = Math.min(1, Math.abs(this.vx) / (u * 600));
      // wake: points drift back and wave; when he moves, they string out behind him
      for (const p of this.trail) { p[0] -= u * 1.6; p[1] += Math.sin(t * 2.4 + p[2]) * u * .35; }
      this.trail.unshift([x - u * 20, y, t * 3]); if (this.trail.length > 24) this.trail.pop();
      g.save(); g.globalCompositeOperation = 'lighter'; const cols = [P.blue, P.violet, P.pink, P.blue];
      for (let i = 1; i < this.trail.length; i++) { const [x0, y0] = this.trail[i - 1], [x1, y1] = this.trail[i];
        const k = 1 - i / this.trail.length, ww = u * (5 + 12 * sp) * k;
        g.save(); g.translate(x1, y1); g.rotate(Math.atan2(y1 - y0, x1 - x0));
        g.fillStyle = rgba(cols[i % 4], .6 * k); g.fillRect(-u * 2, -ww, u * 4, ww * 2); g.restore(); }
      g.restore();
      const e = Math.max(0, 1 - (t - this.hit) / .25);
      loop(g, x, y, u * 60, u * 26, .15 + Math.sin(t * .5) * .2 - this.vx / (u * 4000), [P.blue, P.indigo, P.violet, this.tint > .5 ? P.plum : P.pink], .3 * (1 - this.dim * .5), u * 26, 2, t * .6, 0);
      for (const [rx, ry, rot, c, sp2] of [[u * 105, u * 36, -.35, P.blue, .9], [u * 88, u * 42, .5, P.pink, -1.2]]) {
        g.save(); g.globalCompositeOperation = 'lighter'; g.translate(x, y); g.rotate(rot + Math.sin(t * .3) * .1);
        g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, 7); g.strokeStyle = rgba(c, .45 * (1 - this.dim * .4)); g.lineWidth = 1.5; g.stroke();
        g.restore();
        for (let k = 0; k < 3; k++) { const a = t * sp2 + k * 2.1, cx = Math.cos(a) * rx, cy = Math.sin(a) * ry;
          dot(g, x + cx * Math.cos(rot) - cy * Math.sin(rot), y + cx * Math.sin(rot) + cy * Math.cos(rot), u * 3.2 * (1 + e * .6), k ? c : P.cream, .9); }
      }
      dot(g, x, y, u * 11 * (1 + .35 * e), this.tint > .5 ? P.violet : P.blue, 1 - this.dim * .3);
      impact(g, x, y, t - this.hit, P.blue, u * .8, .45);
    }
  }
  // Larry: a crystal burst (indigo/magenta/gold), shards press outward on his hits.
  class Larry {
    constructor() { this.x = 0; this.y = 0; this.u = 1; this.hit = -9; this.op = 1; this.s = 1; }
    jab(t) { this.hit = t; }
    draw(g, t) {
      if (this.op <= 0.01) return;
      const u = this.u * this.s, e = Math.max(0, 1 - (t - this.hit) / .3), cols = [P.gold, P.mag, P.indigo];
      g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = this.op;
      for (let i = 0; i < 7; i++) { const ang = -Math.PI / 2 + (i - 3) * .32 + Math.sin(t * .7 + i) * .04, len = u * 150 * (.55 + ((i * 37) % 10) / 16) * (1 - Math.abs(i - 3) * .12) * (1 + e * .18), w = u * 18;
        g.save(); g.translate(this.x, this.y); g.rotate(ang + Math.PI / 2); g.transform(1, 0, -.25, 1, 0, 0);
        g.beginPath(); g.moveTo(0, 0); g.lineTo(-w, -len * .6); g.lineTo(0, -len); g.lineTo(w * .7, -len * .55); g.closePath();
        g.fillStyle = lin(g, 0, 0, 0, -len, cols, .38 + e * .25); g.fill(); g.strokeStyle = rgba(P.indigo, .85); g.lineWidth = 1.2; g.stroke(); g.restore(); }
      g.restore();
      dot(g, this.x, this.y, u * 7 * (1 + e), P.gold, .9 * this.op);
    }
  }


  // Hogarth: warm filled loops with a slow segmented halo (steady, holding things together).
  class Hogarth {
    constructor() { this.x = 0; this.y = 0; this.u = 1; this.hit = -9; this.op = 1; this.s = 1; this.warm = 1; }
    jab(t) { this.hit = t; }
    draw(g, t) { if (this.op <= .01) return; const u = this.u * this.s, e = Math.max(0, 1 - (t - this.hit) / .35);
      g.save(); g.globalAlpha = this.op;
      dot(g, this.x, this.y, u * 60, P.peach, .12 * this.warm);
      segRing(g, this.x, this.y, u * 105 * (1 + e * .05), u * 6, 9, [P.gold, P.peach, P.pink, P.violet], .7 * (.4 + .6 * this.warm), t * .15, .35, 3);
      loop(g, this.x, this.y, u * 64, u * 44, -.35 + Math.sin(t * .3) * .08, [P.gold, P.peach, P.pink, P.mag], .3 * (.5 + .5 * this.warm), u * 34, 1.5, t * .25);
      loop(g, this.x + 4 * u, this.y + 3 * u, u * 46, u * 58, .9, [P.pink, P.violet, P.peach], .22, u * 22, 2, t * .3);
      dot(g, this.x, this.y, u * 9 * (1 + e * .5), P.cream, .85 * this.warm + .1);
      g.restore(); }
  }
  // Martha: a pink/blue helix. Marcus: faint scattered diamonds (presence as absence).
  class Martha { constructor() { this.x = 0; this.y = 0; this.u = 1; this.hit = -9; this.op = 1; this.s = 1; } jab(t) { this.hit = t; }
    draw(g, t) { if (this.op <= .01) return; const u = this.u * this.s, e = Math.max(0, 1 - (t - this.hit) / .3); g.save(); g.globalAlpha = this.op;
      for (let s = 0; s < 2; s++) { const c1 = [], c2 = []; for (let k = 0; k <= 16; k++) { const q = k / 16, y = this.y - 120 * u + q * 240 * u, x = this.x + Math.sin(q * Math.PI * 3 + t * 1.2 + s * Math.PI) * 40 * u * (1 + e * .2); c1.push([x, y]); c2.push([x + 14 * u, y + 6 * u]); }
        ribbon(g, c1, c2, s ? [P.blue, P.violet, P.pink] : [P.pink, P.mag, P.peach], .3, .8, 0); } g.restore(); } }
  class Marcus { constructor() { this.x = 0; this.y = 0; this.u = 1; this.hit = -9; this.op = 1; this.s = 1; } jab(t) { this.hit = t; }
    draw(g, t) { if (this.op <= .01) return; const u = this.u * this.s; g.save(); g.globalAlpha = this.op * .6;
      for (let i = 0; i < 14; i++) { const a = i * 2.4 + t * .1, d = (20 + (i * 37) % 90) * u; diamond(g, this.x + Math.cos(a) * d, this.y + Math.sin(a) * d * .7, (4 + i % 4) * u, [P.blue2, P.violet, P.deep][i % 3], .6); } g.restore(); } }
  function mixHex(a, b, w) { const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16); const f = (s) => Math.round(((A >> s) & 255) * (1 - w) + ((B >> s) & 255) * w);
    return '#' + [16, 8, 0].map(s => f(s).toString(16).padStart(2, '0')).join(''); }
  window.NEON = { P, RM, rgba, lin, cr, wave, ribbon, loop, dot, ring, impact, segRing, diamond, smooth, Docum, Larry, Hogarth, Martha, Marcus, mixHex };
})();
