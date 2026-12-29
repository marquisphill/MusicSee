// STACK FALL · THREE REIMAGINED WORLDS (Phill, Dec 20)
// "Design 3 different worlds. Make them each unique visually ... reimagine [the joystick, laser and shapes]. The laser could be a frog
// tongue and the joystick the frog face and the shapes bugs. That's just one idea. Think outside the box."
// Same game, same rules, same openings and bounces (toy.js does all of that); each skin only redraws the parts:
//   FROG POND   laser = a sticky tongue, cannon = a frog's face whose eyes follow your aim, shapes = beetles (the opening is the mouth),
//               thumb blocks = lily pads, the water ripples where your thumbs land.
//   INK & PAPER laser = a fountain-pen ink line, cannon = the pen nib, shapes = hand-inked origami on ruled paper with a watercolour wash,
//               thumb blocks = sticky notes, bounces leave ink blots.
//   DEEP SEA    laser = a submarine's searchlight with sonar pings running along it, cannon = a little yellow sub, shapes = jellyfish
//               that glow brighter as they fill, thumb blocks = riveted porthole glass, bubbles rise where your thumbs land.
// toy.js calls these hooks when window.SF_SKIN is set; anything a skin leaves out is drawn the normal way.
(() => {
  'use strict';
  const hexRgb = (h) => { h = String(h || '#ffffff').replace('#', ''); if (h.length === 3) h = h.split('').map((c) => c + c).join(''); const n = parseInt(h.slice(0, 6), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const rgba = (h, a) => { const [r, g, b] = hexRgb(h); return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, a))})`; };
  const mix = (h1, h2, k) => { const a = hexRgb(h1), b = hexRgb(h2); return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
  const DPR = () => Math.min(2, devicePixelRatio || 1);
  const poly = (g, pts) => { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); };
  const segs = (g, list) => { g.beginPath(); for (const [A, B] of list) { g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); } };
  const pathLine = (g, pts) => { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); };
  const rnd = (seed) => { let x = Math.sin(seed * 9301 + 49297) * 233280; return x - Math.floor(x); };
  // a cached background canvas, rebuilt when the screen size changes
  function cached(key, W, H, paint) {
    const c = cached.m.get(key); if (c && c.W === W && c.H === H) return c;
    const cv = document.createElement('canvas'), d = DPR(); cv.width = Math.round(W * d); cv.height = Math.round(H * d); cv.W = W; cv.H = H;
    const q = cv.getContext('2d'); q.setTransform(d, 0, 0, d, 0, 0); paint(q, W, H); cached.m.set(key, cv); return cv;
  }
  cached.m = new Map();
  // the opening's outward direction (away from the shape's centre)
  const doorInfo = (s, door) => { if (!door) return null; const mx = (door[0][0] + door[1][0]) / 2, my = (door[0][1] + door[1][1]) / 2; let nx = mx - s.x, ny = my - s.y; const L = Math.hypot(nx, ny) || 1; return { mx, my, nx: nx / L, ny: ny / L }; };
  // particles each skin uses for its clear burst
  const P = [];
  const burst = (n, mk) => { for (let i = 0; i < n; i++) P.push(mk(i)); if (P.length > 160) P.splice(0, P.length - 160); };
  function stepParticles(g, t, dt, draw) { for (let i = P.length - 1; i >= 0; i--) { const p = P[i], e = t - p.t0; if (e > p.life) { P.splice(i, 1); continue; } p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.grav || 0) * dt; draw(g, p, e / p.life); } }
  const label = (g, info, x, y, col) => { if (!info.label) return; g.font = '500 10px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = col; g.fillText(info.label, x, y); };

  // ======================================================================
  // FROG POND
  // ======================================================================
  const FROG = {
    name: 'Frog Pond', ui: { ink: '#D8F5C8', edge: 'rgba(120,170,110,.55)' },
    bg(g, W, H, t) {
      g.drawImage(cached('frogbg', W, H, (q) => {
        const gr = q.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#0E2A22'); gr.addColorStop(1, '#061712'); q.fillStyle = gr; q.fillRect(0, 0, W, H);
        for (let i = 0; i < 7; i++) { const x = rnd(i + 1) * W, y = H * (.08 + rnd(i + 11) * .55), r = 26 + rnd(i + 21) * 34, a0 = rnd(i + 31) * 6.28;   // lily pads, faint, far away
          q.fillStyle = 'rgba(64,120,70,.16)'; q.beginPath(); q.moveTo(x, y); q.arc(x, y, r, a0 + .35, a0 + 6.0); q.closePath(); q.fill();
          q.strokeStyle = 'rgba(120,180,110,.10)'; q.lineWidth = 1; for (let k = 0; k < 6; k++) { const a = a0 + .7 + k * .9; q.beginPath(); q.moveTo(x, y); q.lineTo(x + Math.cos(a) * r * .9, y + Math.sin(a) * r * .9); q.stroke(); } }
        q.strokeStyle = 'rgba(30,70,45,.55)'; q.lineWidth = 2; q.lineCap = 'round';   // reeds at the edges
        for (let i = 0; i < 9; i++) for (const side of [0, 1]) { const x = side ? W - 6 - rnd(i + 40) * 26 : 6 + rnd(i + 50) * 26, h = 60 + rnd(i + 60) * 120, y0 = H * (.25 + rnd(i + 70) * .35);
          q.beginPath(); q.moveTo(x, y0 + h); q.quadraticCurveTo(x + (side ? -8 : 8), y0 + h * .4, x + (side ? -14 : 14), y0); q.stroke(); }
      }), 0, 0, W, H);
      for (let i = 0; i < 4; i++) { const ph = (t * .18 + i * .25) % 1, x = rnd(i + 80) * W, y = H * (.12 + rnd(i + 90) * .5);   // slow ripples on the water
        g.strokeStyle = `rgba(170,230,190,${.10 * (1 - ph)})`; g.lineWidth = 1; g.beginPath(); g.ellipse(x, y, 8 + ph * 46, 3 + ph * 15, 0, 0, 7); g.stroke(); }
    },
    zone(g, y, W, H, t) { g.strokeStyle = 'rgba(150,220,160,.28)'; g.lineWidth = 1; g.beginPath(); for (let x = 0; x <= W; x += 6) { const yy = y + Math.sin(x * .05 + t * 1.6) * 2; x ? g.lineTo(x, yy) : g.moveTo(x, yy); } g.stroke(); },
    shape(g, s, t, info) {   // a beetle: the shape is its shell, the opening is its mouth, legs wiggle from the side corners
      const shell = mix(s.col, '#0C1F16', .62), di = doorInfo(s, info.door);
      if (!info.solid) {   // legs first, so the shell sits on top
        g.strokeStyle = rgba(mix(s.col, '#1B140C', .55), .95); g.lineWidth = 2; g.lineCap = 'round';
        info.verts.forEach(([vx, vy], i) => { if (di && (vx - s.x) * di.nx + (vy - s.y) * di.ny > s.R * .45) return; if (i % 2) return;
          const ox = vx - s.x, oy = vy - s.y, L = Math.hypot(ox, oy) || 1, ux = ox / L, uy = oy / L, w = Math.sin(t * 9 + i * 1.7 + (s.id || 0)) * .35;
          const kx = vx + (ux * Math.cos(w) - uy * Math.sin(w)) * 9, ky = vy + (ux * Math.sin(w) + uy * Math.cos(w)) * 9;
          g.beginPath(); g.moveTo(vx, vy); g.lineTo(kx, ky); g.lineTo(kx + ux * 6 + uy * 3, ky + uy * 6 - ux * 3); g.stroke(); });
      }
      poly(g, info.verts); g.fillStyle = rgba(shell, .96); g.fill();
      g.save(); poly(g, info.verts); g.clip();   // fill rises as the light works on it
      g.fillStyle = rgba(s.col, .22 + .2 * info.fl); g.fillRect(s.x - s.R - 4, s.y + s.R - 2 * s.R * info.k, 2 * s.R + 8, 2 * s.R * info.k + 4);
      const sh = g.createLinearGradient(s.x - s.R, s.y - s.R, s.x + s.R * .3, s.y + s.R * .2); sh.addColorStop(0, 'rgba(255,255,255,.16)'); sh.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = sh; g.fillRect(s.x - s.R, s.y - s.R, 2 * s.R, 2 * s.R);   // shell sheen
      if (di) { g.strokeStyle = rgba('#000000', .35); g.lineWidth = 1.5; g.beginPath(); g.moveTo(s.x + di.nx * s.R * .5, s.y + di.ny * s.R * .5); g.lineTo(s.x - di.nx * s.R, s.y - di.ny * s.R); g.stroke(); }   // wing seam
      for (let i = 0; i < 4; i++) { const a = rnd((s.id || 1) * 7 + i) * 6.28, r = s.R * (.25 + rnd((s.id || 1) * 3 + i) * .35); g.fillStyle = rgba('#000000', .25); g.beginPath(); g.arc(s.x + Math.cos(a) * r, s.y + Math.sin(a) * r, 2.2 + rnd(i + (s.id || 1)) * 2, 0, 7); g.fill(); }   // spots
      g.restore();
      segs(g, info.walls); g.strokeStyle = rgba(s.col, .9); g.lineWidth = 2; g.lineCap = 'round'; g.stroke();
      if (info.solid) return;
      if (di) {   // the mouth: two little mandibles at the opening and antennae reaching out
        const [A, B] = info.door; g.strokeStyle = rgba('#F3E6B8', .85); g.lineWidth = 1.6;
        for (const [E, sg] of [[A, 1], [B, -1]]) { const ex = E[0] + di.nx * 5, ey = E[1] + di.ny * 5; g.beginPath(); g.moveTo(E[0], E[1]); g.quadraticCurveTo(ex, ey, (E[0] + di.mx) / 2 + di.nx * 3, (E[1] + di.my) / 2 + di.ny * 3); g.stroke();
          const w = Math.sin(t * 3 + sg + (s.id || 0)) * .25, ax = di.nx * Math.cos(w * sg) - di.ny * Math.sin(w * sg), ay = di.nx * Math.sin(w * sg) + di.ny * Math.cos(w * sg);
          g.strokeStyle = rgba(s.col, .55); g.lineWidth = 1; g.beginPath(); g.moveTo(E[0], E[1]); g.quadraticCurveTo(E[0] + ax * 12 + ay * sg * 6, E[1] + ay * 12 - ax * sg * 6, E[0] + ax * 20 + ay * sg * 12, E[1] + ay * 20 - ax * sg * 12); g.stroke();
          g.fillStyle = rgba(s.col, .7); g.beginPath(); g.arc(E[0] + ax * 20 + ay * sg * 12, E[1] + ay * 20 - ax * sg * 12, 1.6, 0, 7); g.fill(); g.strokeStyle = rgba('#F3E6B8', .85); g.lineWidth = 1.6; } }
      for (const [A, B] of info.holes) { g.fillStyle = rgba('#F3E6B8', .8); g.beginPath(); g.arc(A[0], A[1], 1.5, 0, 7); g.arc(B[0], B[1], 1.5, 0, 7); g.fill(); }
      g.font = `700 ${Math.max(13, Math.round(s.R * .42))}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#F6F1DA'; g.fillText(info.left, s.x, s.y + 1);
      label(g, info, s.x, s.y - s.R * .52, 'rgba(216,245,200,.7)');
    },
    inner(g, s, t, pts) {   // the tongue curls round inside the beetle
      g.globalCompositeOperation = 'source-over'; g.lineCap = 'round'; g.lineJoin = 'round';
      const wob = pts.map(([x, y], i) => [x + Math.sin(t * 7 + i) * 1.2, y + Math.cos(t * 6 + i) * 1.2]);
      g.strokeStyle = rgba('#9C2F4D', .55); g.lineWidth = 5; pathLine(g, wob); g.stroke(); g.strokeStyle = rgba('#FF7DA0', .8); g.lineWidth = 3; pathLine(g, wob); g.stroke();
      for (let i = 1; i < wob.length; i++) { g.fillStyle = rgba('#FFD3DF', .5 * Math.pow(.88, i)); g.beginPath(); g.arc(wob[i][0], wob[i][1], 2, 0, 7); g.fill(); }
    },
    beam(g, groups, t) {   // the tongue: thick and sticky, with a round tip; later bounces are faint dribbles
      g.lineCap = 'round'; g.lineJoin = 'round';
      const main = groups.filter((q) => q.k < 2), far = groups.filter((q) => q.k >= 2);
      for (const q of far) { g.strokeStyle = rgba('#FFB3C6', Math.max(.05, .22 * Math.pow(.8, q.k - 2))); g.lineWidth = 1; g.setLineDash([2, 5]); pathLine(g, q.pts); g.stroke(); } g.setLineDash([]);
      for (const q of main) { const w = q.k ? 3.4 : 5;
        g.strokeStyle = '#8E2843'; g.lineWidth = w + 2.4; pathLine(g, q.pts); g.stroke(); g.strokeStyle = '#FF6F91'; g.lineWidth = w; pathLine(g, q.pts); g.stroke();
        g.strokeStyle = 'rgba(255,214,224,.7)'; g.lineWidth = 1; pathLine(g, q.pts.map(([x, y]) => [x - .8, y - .8])); g.stroke(); }
      const last = main.length ? main[main.length - 1].pts : null; if (last) { const [x, y] = last[last.length - 1], r = 5 + Math.sin(t * 8) * .6;
        g.fillStyle = '#8E2843'; g.beginPath(); g.arc(x, y, r + 1.4, 0, 7); g.fill(); g.fillStyle = '#FF6F91'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.fillStyle = 'rgba(255,230,236,.8)'; g.beginPath(); g.arc(x - 1.5, y - 1.5, 1.6, 0, 7); g.fill(); }
    },
    cannon(g, c, ang, t) {   // the frog: a round face, eyes on top that look where you aim, the mouth opens toward the tongue
      const x = c.x, y = c.y, ex = Math.cos(ang), ey = Math.sin(ang);
      g.fillStyle = '#2E7D46'; g.beginPath(); g.ellipse(x, y + 4, 30, 22, 0, 0, 7); g.fill();
      g.fillStyle = '#4CAF64'; g.beginPath(); g.ellipse(x, y + 2, 27, 19, 0, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,170,170,.35)'; g.beginPath(); g.arc(x - 17, y + 8, 4.5, 0, 7); g.arc(x + 17, y + 8, 4.5, 0, 7); g.fill();   // cheeks
      for (const sx of [-13, 13]) { const cx = x + sx, cy = y - 15; g.fillStyle = '#4CAF64'; g.beginPath(); g.arc(cx, cy, 9.5, 0, 7); g.fill(); g.fillStyle = '#F6F1DA'; g.beginPath(); g.arc(cx, cy, 7, 0, 7); g.fill();
        g.fillStyle = '#101810'; g.beginPath(); g.arc(cx + ex * 3, cy + ey * 3, 3.6, 0, 7); g.fill(); g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(cx + ex * 3 - 1.2, cy + ey * 3 - 1.2, 1, 0, 7); g.fill(); }
      g.strokeStyle = '#1D4F2C'; g.lineWidth = 2; g.lineCap = 'round'; const mx = x + ex * 6, my = y + 4 + Math.max(-3, ey * 3);
      g.beginPath(); g.ellipse(mx, my, 9, 4.5, Math.atan2(ey, ex) + Math.PI / 2, 0, 7); g.fillStyle = '#7A1E35'; g.fill(); g.stroke();
    },
    block(g, b) {   // lily pads under your thumbs
      const { side, on, T, Bt, W } = b, cx = side < 0 ? W * .24 : W * .76, cy = (T + Bt) / 2 + 10, R = Math.max(Bt - T, W * .5) * .62;
      g.fillStyle = on ? 'rgba(28,70,40,.92)' : 'rgba(20,52,32,.85)'; g.fillRect(0, T, W, Bt - T + 20);
      const a0 = side < 0 ? -1.2 : -1.9;
      g.fillStyle = on ? '#3E8E55' : '#2F6E42'; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, R, a0 + .32, a0 + 6.0); g.closePath(); g.fill();
      g.strokeStyle = on ? 'rgba(200,245,200,.32)' : 'rgba(180,230,180,.18)'; g.lineWidth = 1.2; for (let k = 0; k < 9; k++) { const a = a0 + .6 + k * .64; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * R * .95, cy + Math.sin(a) * R * .95); g.stroke(); }
      g.font = '700 10px system-ui, sans-serif'; g.textBaseline = 'bottom'; g.textAlign = side < 0 ? 'left' : 'right'; g.fillStyle = on ? 'rgba(230,255,220,.7)' : 'rgba(220,250,210,.45)'; g.fillText(side < 0 ? 'H O P' : 'L I C K', side < 0 ? 22 : W - 22, Bt - 12);
    },
    touch(g, x, y, t, k = 1) { for (let i = 0; i < 2; i++) { const ph = (t * 1.2 + i * .5) % 1; g.strokeStyle = `rgba(210,250,215,${.45 * (1 - ph) * k})`; g.lineWidth = 1; g.beginPath(); g.ellipse(x, y, 10 + ph * 24, 6 + ph * 12, 0, 0, 7); g.stroke(); } },
    clear(s, t) { burst(10, (i) => { const a = i / 10 * 6.28; return { x: s.x, y: s.y, vx: Math.cos(a) * 70, vy: Math.sin(a) * 70 - 30, t0: t, life: .55, kind: i % 3 ? 'dot' : 'ring', col: s.col }; }); },
    drawClear(g, t, dt) { stepParticles(g, t, dt, (g, p, e) => { if (p.kind === 'ring') { g.strokeStyle = rgba('#D8F5C8', .5 * (1 - e)); g.lineWidth = 1; g.beginPath(); g.arc(p.x, p.y, 3 + e * 6, 0, 7); g.stroke(); } else { g.fillStyle = rgba(p.col, .8 * (1 - e)); g.beginPath(); g.arc(p.x, p.y, 2, 0, 7); g.fill(); } }); },
  };

  // ======================================================================
  // INK & PAPER
  // ======================================================================
  const INK = '#1E2348';
  const sketch = (g, list, seed, w, col) => {   // a hand-inked line: drawn twice with a tiny steady wobble
    g.strokeStyle = col; g.lineCap = 'round';
    for (let pass = 0; pass < 2; pass++) { g.lineWidth = pass ? w * .55 : w; g.beginPath();
      list.forEach(([A, B], i) => { const j = (n) => (rnd(seed + i * 13 + n + pass * 7) - .5) * 1.4; g.moveTo(A[0] + j(1), A[1] + j(2)); g.lineTo(B[0] + j(3), B[1] + j(4)); }); g.stroke(); }
  };
  const PAPER = {
    name: 'Ink & Paper', ui: { ink: '#2A2F5E', edge: 'rgba(42,47,94,.3)' },
    bg(g, W, H) {
      g.drawImage(cached('paperbg', W, H, (q) => {
        q.fillStyle = '#F3EEDF'; q.fillRect(0, 0, W, H);
        for (let i = 0; i < 1400; i++) { q.fillStyle = `rgba(120,100,60,${.03 + rnd(i) * .04})`; q.fillRect(rnd(i + .3) * W, rnd(i + .7) * H, 1, 1); }   // paper grain
        q.strokeStyle = 'rgba(90,140,200,.18)'; q.lineWidth = 1; for (let y = 84; y < H; y += 28) { q.beginPath(); q.moveTo(0, y + .5); q.lineTo(W, y + .5); q.stroke(); }   // ruled lines
        q.strokeStyle = 'rgba(220,80,80,.25)'; q.beginPath(); q.moveTo(36.5, 0); q.lineTo(36.5, H); q.stroke();   // the margin
      }), 0, 0, W, H);
    },
    zone(g, y, W) { g.strokeStyle = 'rgba(200,60,60,.45)'; g.lineWidth = 1.2; g.setLineDash([7, 5]); g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); g.setLineDash([]); },
    shape(g, s, t, info) {   // folded paper inked by hand, a watercolour wash rising as it fills
      const seed = (s.id || 1) * 17;
      g.save(); g.translate(2, 3); poly(g, info.verts); g.fillStyle = 'rgba(60,50,30,.10)'; g.fill(); g.restore();   // a soft shadow under the paper
      poly(g, info.verts); g.fillStyle = '#FBF8EE'; g.fill();
      g.save(); poly(g, info.verts); g.clip();
      g.fillStyle = rgba(mix(s.col, '#6A7BD8', .3), .22 + .15 * info.fl); g.fillRect(s.x - s.R - 4, s.y + s.R - 2 * s.R * info.k, 2 * s.R + 8, 2 * s.R * info.k + 4);
      if (info.k > .02) { const wy = s.y + s.R - 2 * s.R * info.k; g.strokeStyle = rgba(mix(s.col, '#3A4AB0', .4), .35); g.lineWidth = 1.2; g.beginPath(); for (let x = s.x - s.R; x <= s.x + s.R; x += 4) { const yy = wy + Math.sin(x * .3 + t * 2) * 1.2; x === s.x - s.R ? g.moveTo(x, yy) : g.lineTo(x, yy); } g.stroke(); }   // the wet edge
      g.strokeStyle = 'rgba(30,35,72,.10)'; g.lineWidth = 1; for (let i = 0; i < info.verts.length; i += 2) { g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(info.verts[i][0], info.verts[i][1]); g.stroke(); }   // fold creases
      g.restore();
      sketch(g, info.walls, seed, 1.8, rgba(INK, .9));
      if (info.solid) return;
      if (info.door) { const [A, B] = info.door; for (const E of [A, B]) { g.fillStyle = rgba(INK, .9); g.beginPath(); g.arc(E[0], E[1], 2.2, 0, 7); g.fill(); } }   // the opening: two ink dots
      for (const [A, B] of info.holes) { g.fillStyle = rgba(INK, .7); g.beginPath(); g.arc(A[0], A[1], 1.6, 0, 7); g.arc(B[0], B[1], 1.6, 0, 7); g.fill(); }
      g.font = `italic 700 ${Math.max(14, Math.round(s.R * .46))}px Georgia, "Times New Roman", serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = INK; g.fillText(info.left, s.x, s.y + 1);
      g.font = 'italic 10px Georgia, serif'; if (info.label) { g.fillStyle = 'rgba(30,35,72,.55)'; g.fillText(info.label, s.x, s.y - s.R * .52); }
    },
    inner(g, s, t, pts) {   // ink bleeding through the paper along the bounces
      g.globalCompositeOperation = 'source-over'; g.lineCap = 'round'; g.lineJoin = 'round';
      g.strokeStyle = rgba(mix(s.col, '#3A4AB0', .5), .18); g.lineWidth = 7; pathLine(g, pts); g.stroke();
      g.strokeStyle = rgba('#2B3A9E', .75); g.lineWidth = 1.1; pathLine(g, pts); g.stroke();
      for (let i = 1; i < pts.length; i++) { g.fillStyle = rgba('#2B3A9E', .55 * Math.pow(.9, i)); g.beginPath(); g.arc(pts[i][0], pts[i][1], 1.8 + rnd(i + (s.id || 0)) * 1.4, 0, 7); g.fill(); }
    },
    beam(g, groups) {   // the pen line: solid ink, then pencil for the faint bounces, an ink blot at every bank
      g.lineCap = 'round'; g.lineJoin = 'round';
      for (const q of groups) { if (q.k < 2) { g.strokeStyle = rgba(INK, q.k ? .7 : .92); g.lineWidth = q.k ? 1.6 : 2.2; pathLine(g, q.pts); g.stroke(); }
        else { g.strokeStyle = `rgba(90,90,100,${Math.max(.08, .32 * Math.pow(.82, q.k - 2))})`; g.lineWidth = .9; g.setLineDash([4, 4]); pathLine(g, q.pts); g.stroke(); g.setLineDash([]); }
        if (q.k > 0 && q.k < 4) { const [x, y] = q.pts[0]; g.fillStyle = rgba(INK, .75 / q.k); g.beginPath(); g.arc(x, y, 3.2 - q.k * .5, 0, 7); g.fill(); } }
    },
    cannon(g, c, ang) {   // a fountain pen nib on a round ink well
      g.fillStyle = '#1E2348'; g.beginPath(); g.arc(c.x, c.y, 22, 0, 7); g.fill(); g.fillStyle = '#2E3570'; g.beginPath(); g.arc(c.x, c.y - 2, 17, 0, 7); g.fill();
      g.save(); g.translate(c.x, c.y); g.rotate(ang);
      g.fillStyle = '#C9A24A'; g.beginPath(); g.moveTo(8, -9); g.lineTo(44, 0); g.lineTo(8, 9); g.quadraticCurveTo(2, 0, 8, -9); g.fill();   // the gold nib
      g.strokeStyle = '#1E2348'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(22, 0); g.lineTo(43, 0); g.stroke(); g.fillStyle = '#1E2348'; g.beginPath(); g.arc(20, 0, 2.4, 0, 7); g.fill();   // slit and breather hole
      g.restore();
    },
    block(g, b) {   // sticky notes, a little skewed, with a strip of tape
      const { side, on, T, Bt, W } = b; g.fillStyle = on ? '#FFE97A' : '#FFF1A6'; g.fillRect(0, T, W, Bt - T + 20);
      g.strokeStyle = 'rgba(150,120,30,.25)'; g.lineWidth = 1; for (let y = T + 34; y < Bt; y += 24) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
      const tx = side < 0 ? W * .18 : W * .82; g.save(); g.translate(tx, T + 4); g.rotate(side < 0 ? -.12 : .12); g.fillStyle = 'rgba(210,210,200,.7)'; g.fillRect(-26, -9, 52, 18); g.restore();
      g.font = 'italic 13px Georgia, serif'; g.textBaseline = 'bottom'; g.textAlign = side < 0 ? 'left' : 'right'; g.fillStyle = 'rgba(30,35,72,.6)'; g.fillText(side < 0 ? 'move' : 'aim', side < 0 ? 22 : W - 22, Bt - 12);
    },
    touch(g, x, y, t, k = 1) { g.strokeStyle = rgba(INK, .55 * k); g.lineWidth = 1.3; g.beginPath(); for (let i = 0; i <= 26; i++) { const a = i / 24 * 6.28, r = 16 + Math.sin(i * 2.3) * 1.5; i ? g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r) : g.moveTo(x + r, y); } g.stroke(); },
    clear(s, t) { burst(12, (i) => { const a = rnd(i + t) * 6.28, v = 40 + rnd(i * 3 + t) * 110; return { x: s.x, y: s.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t0: t, life: .5, r: 1.2 + rnd(i + 9) * 2.4, col: mix(s.col, '#2B3A9E', .5) }; }); },
    drawClear(g, t, dt) { stepParticles(g, t, dt, (g, p, e) => { p.vx *= .9; p.vy *= .9; g.fillStyle = rgba(e < .3 ? INK : p.col, .8 * (1 - e)); g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fill(); }); },
  };

  // ======================================================================
  // DEEP SEA
  // ======================================================================
  const SEA = {
    name: 'Deep Sea', ui: { ink: '#A8F0FF', edge: 'rgba(90,170,200,.4)' },
    bg(g, W, H, t) {
      g.drawImage(cached('seabg', W, H, (q) => { const gr = q.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#06244A'); gr.addColorStop(.6, '#03122A'); gr.addColorStop(1, '#010814'); q.fillStyle = gr; q.fillRect(0, 0, W, H); }), 0, 0, W, H);
      g.save(); g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 4; i++) { const x = W * (.1 + i * .27) + Math.sin(t * .2 + i) * 30, gr = g.createLinearGradient(x, 0, x + 120, H * .8); gr.addColorStop(0, 'rgba(120,200,255,.06)'); gr.addColorStop(1, 'rgba(120,200,255,0)');   // light from the surface
        g.fillStyle = gr; g.beginPath(); g.moveTo(x - 20, 0); g.lineTo(x + 30, 0); g.lineTo(x + 170, H * .8); g.lineTo(x + 60, H * .8); g.closePath(); g.fill(); }
      for (let i = 0; i < 40; i++) { const x = (rnd(i) * W + Math.sin(t * .3 + i) * 8) % W, y = (rnd(i + .5) * H + t * (6 + rnd(i + 2) * 10)) % H; g.fillStyle = `rgba(200,240,255,${.12 + rnd(i + 4) * .18})`; g.fillRect(x, y, 1.2, 1.2); }   // marine snow
      g.restore();
    },
    zone(g, y, W, H, t) { g.strokeStyle = 'rgba(120,220,255,.22)'; g.lineWidth = 1; g.beginPath(); for (let x = 0; x <= W; x += 8) { const yy = y + Math.sin(x * .03 - t) * 3; x ? g.lineTo(x, yy) : g.moveTo(x, yy); } g.stroke(); },
    shape(g, s, t, info) {   // a jellyfish: the shape is its glowing bell, tentacles drift below, it glows brighter as it fills
      const glow = .12 + .4 * info.k + .3 * info.fl, di = doorInfo(s, info.door);
      if (!info.solid) { g.lineCap = 'round';   // tentacles hang from the lower corners, away from the opening
        info.verts.forEach(([vx, vy], i) => { if (vy < s.y + s.R * .15) return; if (di && (vx - s.x) * di.nx + (vy - s.y) * di.ny > s.R * .5) return;
          g.strokeStyle = rgba(s.col, .28); g.lineWidth = 1.2; g.beginPath(); g.moveTo(vx, vy);
          for (let j = 1; j <= 6; j++) { const yy = vy + j * 5, xx = vx + Math.sin(t * 2 + j * .8 + i) * (1 + j * .7); g.lineTo(xx, yy); } g.stroke(); }); }
      g.save(); g.globalCompositeOperation = 'lighter';
      poly(g, info.verts); const rg = g.createRadialGradient(s.x, s.y - s.R * .3, 2, s.x, s.y, s.R * 1.1); rg.addColorStop(0, rgba(s.col, glow + .15)); rg.addColorStop(1, rgba(s.col, glow * .25)); g.fillStyle = rg; g.fill();
      segs(g, info.walls); g.strokeStyle = rgba(s.col, .18); g.lineWidth = 6; g.lineCap = 'round'; g.stroke(); g.strokeStyle = rgba(mix(s.col, '#FFFFFF', .35), .85); g.lineWidth = 1.5; g.stroke();
      g.restore();
      g.save(); poly(g, info.verts); g.clip(); g.strokeStyle = rgba(mix(s.col, '#FFFFFF', .5), .22); g.lineWidth = 1.2;   // the bell's inner loops
      for (let i = 0; i < 4; i++) { const a = i * 1.57 + t * .3; g.beginPath(); g.ellipse(s.x + Math.cos(a) * s.R * .28, s.y + Math.sin(a) * s.R * .28, s.R * .18, s.R * .1, a, 0, 7); g.stroke(); } g.restore();
      if (info.solid) return;
      if (info.door) { const [A, B] = info.door; g.fillStyle = 'rgba(200,255,255,.9)'; for (const E of [A, B]) { g.beginPath(); g.arc(E[0], E[1], 1.8, 0, 7); g.fill(); } }
      for (const [A, B] of info.holes) { g.fillStyle = 'rgba(200,255,255,.7)'; g.beginPath(); g.arc(A[0], A[1], 1.5, 0, 7); g.arc(B[0], B[1], 1.5, 0, 7); g.fill(); }
      g.font = `600 ${Math.max(13, Math.round(s.R * .42))}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#E8FBFF'; g.fillText(info.left, s.x, s.y + 1);
      label(g, info, s.x, s.y - s.R * .52, 'rgba(168,240,255,.6)');
    },
    inner(g, s, t, pts) {   // plankton lighting up along the path
      g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = rgba('#7FF3FF', .22); g.lineWidth = 4; pathLine(g, pts); g.stroke(); g.strokeStyle = rgba('#DFFCFF', .6); g.lineWidth = 1; pathLine(g, pts); g.stroke();
      for (let i = 1; i < pts.length; i++) { const f = .5 + .5 * Math.sin(t * 5 + i); g.fillStyle = rgba('#BFFBFF', .6 * f * Math.pow(.9, i)); g.beginPath(); g.arc(pts[i][0], pts[i][1], 2, 0, 7); g.fill(); }
    },
    beam(g, groups, t, info) {   // the searchlight: a soft cone of water lit cyan, a bright core, sonar pings travelling out along the path
      g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.lineJoin = 'round';
      const col = info.hole ? '#FFD36B' : '#8FF1FF';
      for (const q of groups) { if (q.k < 2) { g.strokeStyle = rgba(col, q.k ? .05 : .08); g.lineWidth = q.k ? 8 : 12; pathLine(g, q.pts); g.stroke(); g.strokeStyle = rgba(col, q.k ? .55 : .8); g.lineWidth = q.k ? 1.2 : 1.6; pathLine(g, q.pts); g.stroke(); }
        else { g.strokeStyle = rgba(col, Math.max(.04, .16 * Math.pow(.82, q.k - 2))); g.lineWidth = .9; pathLine(g, q.pts); g.stroke(); } }
      const main = groups.filter((q) => q.k < 2).flatMap((q) => q.pts); let L = 0; const seg = []; for (let i = 1; i < main.length; i++) { const l = Math.hypot(main[i][0] - main[i - 1][0], main[i][1] - main[i - 1][1]); seg.push(l); L += l; }
      if (L > 0) for (let k = 0; k < 3; k++) { let d = (t * 320 + k * L / 3) % L, i = 0; while (i < seg.length - 1 && d > seg[i]) { d -= seg[i]; i++; } const f = seg[i] ? d / seg[i] : 0, x = main[i][0] + (main[i + 1][0] - main[i][0]) * f, y = main[i][1] + (main[i + 1][1] - main[i][1]) * f;
        g.strokeStyle = rgba('#DFFCFF', .5); g.lineWidth = 1; g.beginPath(); g.arc(x, y, 3.5, 0, 7); g.stroke(); }
      g.restore();
    },
    cannon(g, c, ang, t) {   // a little yellow submarine with a searchlight that swivels to your aim
      const x = c.x, y = c.y + 4; g.fillStyle = '#E8B425'; g.beginPath(); g.ellipse(x, y, 30, 16, 0, 0, 7); g.fill();
      g.fillStyle = '#F7CC48'; g.beginPath(); g.ellipse(x, y - 2, 27, 12, 0, 0, 7); g.fill();
      g.fillStyle = '#E8B425'; g.fillRect(x - 8, y - 22, 16, 10); g.fillStyle = '#2B4A6B'; g.fillRect(x - 3, y - 30, 2, 9);   // tower and periscope
      for (const px of [-14, 0, 14]) { g.fillStyle = '#1A3550'; g.beginPath(); g.arc(x + px, y, 4.2, 0, 7); g.fill(); g.fillStyle = 'rgba(160,230,255,.8)'; g.beginPath(); g.arc(x + px - 1, y - 1, 2.6, 0, 7); g.fill(); }   // portholes
      g.save(); g.translate(c.x, c.y); g.rotate(ang); g.fillStyle = '#B88A14'; g.fillRect(4, -5, 22, 10); g.fillStyle = '#FFF3C4'; g.beginPath(); g.arc(27, 0, 4.5, 0, 7); g.fill(); g.restore();   // the lamp
      for (let i = 0; i < 3; i++) { const ph = (t * .8 + i / 3) % 1; g.strokeStyle = `rgba(200,240,255,${.5 * (1 - ph)})`; g.lineWidth = 1; g.beginPath(); g.arc(x - 34 - ph * 6, y - ph * 26, 1.5 + ph * 2, 0, 7); g.stroke(); }   // bubbles from the propeller
    },
    block(g, b) {   // riveted porthole glass
      const { side, on, T, Bt, W } = b; g.fillStyle = on ? 'rgba(14,60,90,.88)' : 'rgba(8,38,62,.82)'; g.fillRect(0, T, W, Bt - T + 20);
      const cx = side < 0 ? W * .25 : W * .75, cy = (T + Bt) / 2, R = Math.min(W * .19, (Bt - T) * .36);
      g.strokeStyle = on ? 'rgba(168,240,255,.45)' : 'rgba(120,190,220,.28)'; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.stroke(); g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, R - 6, 0, 7); g.stroke();
      g.fillStyle = on ? 'rgba(168,240,255,.5)' : 'rgba(120,190,220,.35)'; for (let k = 0; k < 8; k++) { const a = k * .785; g.beginPath(); g.arc(cx + Math.cos(a) * (R + 7), cy + Math.sin(a) * (R + 7), 1.8, 0, 7); g.fill(); }   // rivets
      g.strokeStyle = 'rgba(200,240,255,.12)'; g.lineWidth = 6; g.beginPath(); g.arc(cx, cy, R * .62, 3.6, 4.4); g.stroke();   // glint on the glass
      g.font = '700 10px system-ui, sans-serif'; g.textBaseline = 'bottom'; g.textAlign = side < 0 ? 'left' : 'right'; g.fillStyle = on ? 'rgba(200,245,255,.7)' : 'rgba(168,240,255,.4)'; g.fillText(side < 0 ? 'S T E E R' : 'L A M P', side < 0 ? 22 : W - 22, Bt - 12);
    },
    touch(g, x, y, t, k = 1) { for (let i = 0; i < 3; i++) { const ph = (t * .9 + i / 3) % 1; g.strokeStyle = `rgba(200,245,255,${.55 * (1 - ph) * k})`; g.lineWidth = 1; g.beginPath(); g.arc(x + Math.sin(i * 2 + t) * 4, y - ph * 34, 2 + ph * 4, 0, 7); g.stroke(); } g.strokeStyle = `rgba(168,240,255,${.5 * k})`; g.beginPath(); g.arc(x, y, 15, 0, 7); g.stroke(); },
    clear(s, t) { burst(14, (i) => { const a = rnd(i + t) * 6.28, v = 20 + rnd(i * 5 + t) * 60; return { x: s.x + Math.cos(a) * s.R * .4, y: s.y + Math.sin(a) * s.R * .4, vx: Math.cos(a) * v * .4, vy: -40 - v, t0: t, life: .9, r: 1.5 + rnd(i + 2) * 2.5, col: s.col }; }); },
    drawClear(g, t, dt) { stepParticles(g, t, dt, (g, p, e) => { g.strokeStyle = rgba('#CFF8FF', .7 * (1 - e)); g.lineWidth = 1; g.beginPath(); g.arc(p.x + Math.sin(e * 9 + p.r) * 2, p.y, p.r, 0, 7); g.stroke(); }); },
  };

  window.SF_SKINS = { frog: FROG, paper: PAPER, sea: SEA };
  const want = new URLSearchParams(location.search).get('skin') || window.SF_SKIN_NAME || 'frog';
  window.SF_SKIN = window.SF_SKINS[want] || FROG;
  document.documentElement.dataset.skin = want in window.SF_SKINS ? want : 'frog';
})();
