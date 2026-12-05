// Super-object adapter: draws ChatGPT's SO recipes (normalized vector parts) with the neon treatment.
// Solid silhouettes source-over first, then additive glowing rims, ribbons and accents.
(function () {
  const N = window.NEON;
  let PAL = {}, OBJ = {};
  function init(lib) { PAL = lib.palette; OBJ = {}; lib.objects.forEach(o => { o.parts.sort((a, b) => a.layer - b.layer); o.parts.forEach(p => { if (p.d) p.path = new Path2D(p.d); }); OBJ[o.id] = o; }); }
  const col = n => PAL[n] || n;
  // per-object joint pivots (from the README); parts rotate about them
  const PIVOTS = { 'SO.docum': { 'rear-leg': [.48, .64], 'front-leg': [.60, .64], arm: [.62, .34], face: [.53, .24], hair: [.53, .24], neck: [.53, .24] },
                   'SO.larry': { arm: [.6, .36] } };
  // opts: rot{partId:deg}, mirror, tint{color, amt}, dim, alpha, glow (0..1 rim strength), scale{partId:s}
  function draw(g, id, x, y, w, h, o = {}) {
    const obj = OBJ[id]; if (!obj) return; const piv = PIVOTS[id] || {};
    const A = o.alpha ?? 1; if (A <= .01) return;
    for (const p of obj.parts) {
      if (o.hide && o.hide.includes(p.id)) continue;
      let m = new DOMMatrix();
      if (o.mirror) m = m.translate(x + w / 2, 0).scale(-1, 1).translate(-(x + w / 2), 0);
      const deg = (o.rot && o.rot[p.id]) || 0, sc = (o.scale && o.scale[p.id]) || 1, pv = piv[p.id];
      if (deg || sc !== 1) { const c = pv || centroid(p); m = m.translate(x + c[0] * w, y + c[1] * h).rotate(deg).scale(sc).translate(-(x + c[0] * w), -(y + c[1] * h)); }
      m = m.translate(x, y).scale(w, h);
      let cols = p.colors.map(col); if (o.tint && o.tint.amt > 0) cols = cols.map(c => N.mixHex ? N.mixHex(c, col(o.tint.color), o.tint.amt) : c);
      const a = p.alpha * A * (1 - (o.dim || 0) * .4);
      if (p.type === 'ribbon') {
        const T = pt => { const q = m.transformPoint(new DOMPoint(pt[0], pt[1])); return [q.x, q.y]; };
        N.ribbon(g, p.top.map(T), p.bot.map(T), cols, a * (o.ribbonAlpha ?? .6), .7 * (o.glow ?? 1), 0); continue;
      }
      const path = new Path2D(); path.addPath(p.path, m);
      // solid body
      g.save(); g.globalCompositeOperation = 'source-over';
      const q0 = m.transformPoint(new DOMPoint(0, 1)), q1 = m.transformPoint(new DOMPoint(1, 0));
      const gr = g.createLinearGradient(q0.x, q0.y, q1.x, q1.y); cols.forEach((c, i) => gr.addColorStop(i / Math.max(1, cols.length - 1), N.rgba(c, a)));
      g.fillStyle = gr; g.fill(path, p.fillRule || 'nonzero'); g.restore();
      // inner light + glowing rim (additive)
      if ((o.glow ?? 1) > 0) { g.save(); g.globalCompositeOperation = 'lighter';
        g.fillStyle = N.rgba(cols[cols.length - 1], .10 * a * (o.glow ?? 1)); g.fill(path);
        g.lineJoin = 'round'; g.strokeStyle = N.rgba(cols[cols.length - 1], .16 * (o.glow ?? 1) * A); g.lineWidth = 6; g.stroke(path);
        g.strokeStyle = N.rgba(cols[Math.min(1, cols.length - 1)], .85 * (o.glow ?? 1) * A); g.lineWidth = 1.4; g.stroke(path); g.restore(); }
    }
  }
  function centroid(p) { if (p.top) { const all = p.top.concat(p.bot); return [all.reduce((s, q) => s + q[0], 0) / all.length, all.reduce((s, q) => s + q[1], 0) / all.length]; }
    const n = (p.d.match(/-?\d*\.?\d+/g) || []).map(Number); let sx = 0, sy = 0, k = 0; for (let i = 0; i + 1 < n.length; i += 2) { sx += n[i]; sy += n[i + 1]; k++; } return k ? [sx / k, sy / k] : [.5, .5]; }
  window.SO = { init, draw, get objects() { return OBJ; }, get palette() { return PAL; } };
})();
