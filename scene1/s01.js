// Scene 1 · The Pet Shop · first beat (S01_C00, bars 1–4), in the approved neon style.
(function () {
  const N = window.NEON, { P, rgba, dot, ring, impact, ribbon, loop, wave, segRing, diamond, cr, smooth } = N;
  const D = window.S1DATA, BAR = 60 / 175 * 4, L = 4 * BAR;
  const SND = document.body.dataset.snd || '../sounds/';
  const $ = s => document.querySelector(s);
  const cv = $('#cv'), g = cv.getContext('2d');
  const NODES = {
    S01_C00: { picked: '9:00 PM. Docum is alone, closing the pet shop for the night.', prompt: '' },
    S01_C01: { picked: 'Docum lets Larry in after close.', prompt: 'While Docum rings him up, Larry leans in: "Rough day? You smell like a bar."' },
    S01_C02: { picked: 'Docum points at the CLOSED sign.', prompt: 'Larry walks off. Alone, Docum grabs his jacket. The flask is in the pocket.' },
  };

  // ---------- audio ----------
  let ctx, bufs = {}, cur = null, pending = null;
  async function load(id) { if (!bufs[id]) { const r = await fetch(SND + id + '.mp3'); bufs[id] = await ctx.decodeAudioData(await r.arrayBuffer()); } return bufs[id]; }
  function loopAt(buf, at) { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = 0;
    s.loopEnd = Math.max(1, Math.floor(buf.duration / L + 0.08)) * L; s.connect(ctx.destination); s.start(at); return s; }

  // ---------- layout + pre-rendered scenery ----------
  let W, H, U, dpr, bg, glow, floorPts = [], lay = {};
  const docum = new N.Docum(), larry = new N.Larry();
  function layout() {
    dpr = Math.min(devicePixelRatio || 1, 1.25); W = innerWidth; H = innerHeight; U = Math.min(H / 1080, W / 1300);
    cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
    const land = W >= H * .9;
    lay = land ? { doc: [W * .3, H * .53], glassX: W * .66, larry: [W * .83, H * .6], letIn: [W * .47, H * .25], closed: [W * .47, H * .79] }
               : { doc: [W * .3, H * .6], glassX: W * .7, larry: [W * .87, H * .5], letIn: [W * .42, H * .3], closed: [W * .42, H * .84] };
    docum.u = U; larry.u = U * (land ? 1 : .8);
    if (state !== 'pending' && state !== 'after') { docum.x = lay.doc[0]; docum.y = lay.doc[1]; larry.x = lay.larry[0]; larry.y = lay.larry[1]; }
    prerender(); placeButtons();
  }
  function prerender() {
    bg = document.createElement('canvas'); bg.width = W * dpr; bg.height = H * dpr; const b = bg.getContext('2d'); b.scale(dpr, dpr);
    const gr = b.createRadialGradient(W * .45, H * .45, 40, W * .5, H * .5, Math.max(W, H) * .8);
    gr.addColorStop(0, '#22073F'); gr.addColorStop(.5, '#13032A'); gr.addColorStop(1, '#07010E'); b.fillStyle = gr; b.fillRect(0, 0, W, H);
    // night sky over the town
    for (let l = 0; l < 3; l++) { const t = wave(-100, W + 100, H * .13 + l * 30 * U, 50 * U, 1.8 + l * .5, .9), bt = wave(-100, W + 100, H * .13 + l * 30 * U + 60 * U, 40 * U, 2.4 + l * .5, .9);
      ribbon(b, t, bt, [P.indigo, P.violet, P.mag, P.blue2], .06, .3, 12); }
    let s = 5; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 60; i++) dot(b, R() * W, R() * H * .45, .8 + R() * 1.4, [P.blue, P.violet, P.cream][i % 3], .25 + R() * .3);
    // node-mesh ground (the town outside)
    const rows = 8, cols = 24, pts = []; const y0 = H * .76;
    for (let j = 0; j < rows; j++) { const t = j / (rows - 1), y = y0 + Math.pow(t, 1.6) * (H - y0 + 40); pts.push([]);
      for (let i = 0; i < cols; i++) { const u = i / (cols - 1) - .5; pts[j].push([W / 2 + u * W * (1.1 + t * 1.6), y + Math.sin(u * 6 + t * 3) * 16 * U + Math.sin(u * 13) * 5 * U]); } }
    b.save(); b.globalCompositeOperation = 'lighter';
    for (let j = 0; j < rows; j++) { b.beginPath(); cr(b, pts[j]); b.strokeStyle = N.lin(b, 0, 0, W, 0, [P.blue2, P.violet, P.mag, P.blue], .14 + .1 * j / rows); b.lineWidth = 1.2; b.stroke(); }
    for (let i = 0; i < cols; i++) { b.beginPath(); cr(b, pts.map(r => r[i])); b.strokeStyle = rgba([P.blue2, P.violet, P.mag][i % 3], .12); b.lineWidth = 1; b.stroke(); }
    b.restore();
    pts.forEach((r, j) => r.forEach((p, i) => { if ((i + j) % 2 === 0) dot(b, p[0], p[1], 1.3 + j * .25, [P.blue, P.violet, P.mag][(i + j) % 3], .5); }));
    glow = document.createElement('canvas'); const gs = Math.ceil(760 * U); glow.width = glow.height = gs; const q = glow.getContext('2d');
    const wg = q.createRadialGradient(gs / 2, gs / 2, 4, gs / 2, gs / 2, gs / 2); wg.addColorStop(0, rgba(P.peach, .38)); wg.addColorStop(.6, rgba(P.plum, .1)); wg.addColorStop(1, rgba(P.plum, 0)); q.fillStyle = wg; q.fillRect(0, 0, gs, gs);
    floorPts = pts.slice(1, 5).flatMap(r => r.filter(p => p[0] > W * .08 && p[0] < W * .92));
  }

  // ---------- state ----------
  let state = 'intro', t0 = 0, curId = 'S01_C00', lastP = 0, lastT = 0, chosen = -1, tapT = 0, switchAt = 0, loops = 0;
  let choiceOp = 0, glassOpen = 0, closedFlash = -9, warmth = .55, act = null;
  const notesLive = [], impacts = [], knocks = [];
  const pos = t => ((t - t0) % L + L) % L;
  const crossed = (a, b, x) => a <= b ? (x > a && x <= b) : (x > a || x <= b);

  function events(t, p0, p1) {
    const e = D[curId];
    for (const [et, v] of e.kick) if (crossed(p0, p1, et)) {
      const p = floorPts[Math.floor(Math.abs(Math.sin(et * 77.7)) * floorPts.length)];
      impacts.push({ x: p[0], y: p[1], t, c: [P.gold, P.peach, P.pink][Math.floor(et * 10) % 3], s: 1.2 + v * 1.6 });
      docum.pulse(t);
    }
    for (const [et, v] of e.snare) if (crossed(p0, p1, et)) {
      // the knock on the glass: rings where Larry raps, shards jab, diamonds fly
      if (larry.op > .2 && !(chosen === 0 && state === 'after')) {
        const ky = larry.y - 60 * U + Math.sin(et * 31) * 40 * U;
        knocks.push({ x: lay.glassX + 6 * U, y: ky, t, s: .9 + v, d: Array.from({ length: 5 }, (_, i) => [Math.cos(i * 1.3 + et) * (20 + i * 9) * U, Math.sin(i * 1.7 + et) * (16 + i * 6) * U]) });
        larry.jab(t);
      } else impacts.push({ x: W * .5 + Math.sin(et * 9) * W * .15, y: H * .2, t, c: P.cream, s: .9 });
    }
    for (const [et, v] of e.hats) if (crossed(p0, p1, et)) impacts.push({ x: (Math.abs(Math.sin(et * 51)) * .9 + .05) * W, y: H * (.08 + Math.abs(Math.cos(et * 23)) * .3), t, c: [P.blue, P.cream, P.violet][Math.floor(et * 7) % 3], s: .35, tiny: 1 });
    for (const [k, lo, hi, col] of [['mid', 60, 72, 0], ['high', 80, 88, 1]]) for (const n of (e[k] || [])) if (crossed(p0, p1, n.t))
      notesLive.push({ t, p: (n.m - lo) / (hi - lo), v: n.v, voice: col });
  }

  function drawThreads(t) {
    // notes are born at Docum and drift out toward the glass as fluid, glowing threads
    const span = 2.4, x0 = docum.x + 110 * U, x1 = Math.max(x0 + 200 * U, lay.glassX - 30 * U), sp = (x1 - x0) / span;
    while (notesLive.length && t - notesLive[0].t > span) notesLive.shift();
    for (const voice of [0, 1]) {
      const ns = notesLive.filter(n => n.voice === voice); if (!ns.length) continue;
      const cols = voice ? [P.indigo, P.violet, P.blue, '#BFF4FF'] : [P.mag, P.peach, P.gold, P.cream], main = voice ? P.blue : P.gold;
      const pts = ns.map(n => { const a = t - n.t; return [x0 + a * sp, docum.y + (voice ? 50 : -50) * U - (n.p - .5) * 90 * U + Math.sin(a * 2.2 + t * 1.3 + voice * 2) * 34 * U * a]; }).reverse();
      const sm = smooth(pts, 2);
      if (sm.length > 3) {
        ribbon(g, sm.map(p => [p[0], p[1] - 10 * U]), sm.map((p, i) => [p[0], p[1] + (12 + Math.sin(i * .6 + t) * 8) * U]), cols, .14, .45, 0);
        g.save(); g.globalCompositeOperation = 'lighter';
        for (const [w, a] of [[12, .08], [4, .45], [1.6, .95]]) { g.beginPath(); cr(g, sm); const gr = g.createLinearGradient(sm[0][0], 0, sm[sm.length - 1][0], 0);
          gr.addColorStop(0, rgba(cols[3], a)); gr.addColorStop(.5, rgba(cols[1], a * .7)); gr.addColorStop(1, rgba(cols[0], 0)); g.strokeStyle = gr; g.lineWidth = w * U; g.stroke(); }
        g.restore();
      }
      ns.forEach((n, i) => { const a = t - n.t, q = sm[ns.length - 1 - i]; if (!q) return;
        if (a < .6) impact(g, q[0], q[1], a, cols[2 + (i % 2)], (.5 + n.v) * U); else dot(g, q[0], q[1], U * (3.5 - a), cols[1 + (i % 2)], .7 * (1 - a / span)); });
    }
  }

  function drawGlass(t, pad) {
    // the shop window: tall stacked translucent panes; they slide apart when Docum lets Larry in
    const gx = lay.glassX, top = H * .16, bot = H * .8, open = glassOpen;
    for (let l = 0; l < 3; l++) {
      const off = (l - 1) * 16 * U + open * (l === 1 ? 0 : (l - 1) * 70 * U) + open * 40 * U * (l === 2 ? 1 : 0);
      const side = open * 80 * U;
      const lp = [], rp = [];
      for (let i = 0; i <= 10; i++) { const k = i / 10, y = top + (bot - top) * k, w = Math.sin(k * Math.PI * 1.1 + t * .4 + l) * 10 * U;
        lp.push([gx + off - 12 * U + w - side * (l === 0 ? 1 : 0), y]); rp.push([gx + off + 12 * U + w + side * (l === 2 ? 1 : 0), y]); }
      // vertical ribbon: draw as filled area between two curves (rotate concept by building a polygon)
      g.save(); g.globalCompositeOperation = 'lighter'; g.beginPath(); cr(g, lp); const r = rp.slice().reverse(); g.lineTo(r[0][0], r[0][1]); cr(g, r); g.closePath();
      g.fillStyle = N.lin(g, 0, top, 0, bot, [P.blue, P.violet, P.indigo, P.blue2], .08 + .04 * pad); g.fill();
      g.lineWidth = 1.6; g.strokeStyle = N.lin(g, 0, top, 0, bot, [P.blue, P.violet, P.pink], .55); g.beginPath(); cr(g, lp); g.stroke(); g.restore();
    }
    // knocks
    for (let i = knocks.length - 1; i >= 0; i--) { const k = knocks[i], a = t - k.t; if (a > .7) { knocks.splice(i, 1); continue; }
      impact(g, k.x, k.y, a, P.pink, k.s * U * 1.4, .7); k.d.forEach((d, j) => diamond(g, k.x + d[0] * (1 + a * 2), k.y + d[1] * (1 + a * 2), (5 + j) * U * (1 - a), [P.gold, P.pink, P.violet][j % 3], 1 - a / .7)); }
    // CLOSED: a magenta segmented ring snapping shut on the glass
    const ca = t - closedFlash; if (ca >= 0 && ca < 3) { const k = Math.min(1, ca / .4), fade = ca < 2 ? 1 : 1 - (ca - 2);
      segRing(g, gx, H * .42, (70 - 20 * k) * U, 7 * U, 8, [P.mag, P.plum, P.pink], .9 * fade, ca * .6, .45 - .35 * k); dot(g, gx, H * .42, 8 * U, P.mag, .8 * fade); }
  }

  function drawChoices(t, pad) {
    const show = state === 'idle' ? choiceOp : state === 'pending' ? 1 : 0;
    const k = state === 'pending' ? Math.min(1, (t - tapT) / .5) : 0;
    // Let Larry in: a warm gold loop that opens outward
    let a0 = state === 'pending' ? (chosen === 0 ? 1 : 1 - k) : show;
    if (a0 > .01) { const [x, y] = lay.letIn, s = U * (1 + .05 * pad + (chosen === 0 ? k * .2 : 0));
      g.save(); g.globalAlpha = a0;
      loop(g, x - 40 * s, y, 70 * s, 40 * s, -.3 + Math.sin(t * .5) * .1, [P.pink, P.peach, P.gold, P.cream], .35, 34 * s, 1.5, t * .4, 0);
      loop(g, x + 40 * s, y, 70 * s, 40 * s, .3 - Math.sin(t * .5) * .1, [P.gold, P.peach, P.cream], .3, 30 * s, 1.5, t * .4 + 2, 0);
      dot(g, x, y, 9 * s, P.cream, .9); g.restore(); }
    // Point at the CLOSED sign: a tight magenta/indigo segmented ring
    let a1 = state === 'pending' ? (chosen === 1 ? 1 : 1 - k) : show;
    if (a1 > .01) { const [x, y] = lay.closed, s = U * (1 + .05 * pad);
      g.save(); g.globalAlpha = a1; segRing(g, x, y, 62 * s, 8 * s, 9, [P.mag, P.plum, P.indigo, P.violet], .85, t * .5, .3); segRing(g, x, y, 40 * s, 4 * s, 12, [P.pink, P.mag], .6, -t * .7, .5, 9);
      dot(g, x, y, 8 * s, P.mag, .9); g.restore(); }
    $('#choices').style.opacity = state === 'idle' ? choiceOp : 0;
    $('#choices').classList.toggle('live', state === 'idle' && choiceOp > .3);
  }

  function frame() {
    requestAnimationFrame(frame);
    const t = ctx ? ctx.currentTime : performance.now() / 1000, dt = Math.min(.1, (t - lastT) || .016); lastT = t;
    if (pending && t >= switchAt) commit();
    const p = pos(t);
    if (state !== 'intro') { events(t, lastP, p); if (p < lastP && state === 'after') loops++; }
    lastP = p;
    const e = D[curId], idx = Math.min(63, Math.floor(p / L * 64)), pad = e.pad[idx], sub = e.sub[idx];
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    if (bg) { g.drawImage(bg, 0, 0, W, H); }
    // floor pulses with the sub
    g.save(); g.globalCompositeOperation = 'lighter'; const fg = g.createLinearGradient(0, H * .74, 0, H); fg.addColorStop(0, rgba(P.indigo, .12 * sub)); fg.addColorStop(1, rgba(P.indigo, 0)); g.fillStyle = fg; g.fillRect(0, H * .74, W, H * .26); g.restore();
    // inside the shop: low warm light around Docum that breathes with the chords
    const [dx, dy] = lay.doc;
    g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = Math.min(1, (.45 + .55 * pad) * warmth * 1.4); g.drawImage(glow, dx - glow.width / 2, dy - glow.height / 2); g.restore();
    // soft interior folds (the shop), faint
    for (let l = 0; l < 2; l++) { const tw = wave(dx - 260 * U, lay.glassX - 40 * U, dy + (110 + l * 26) * U, 14 * U, t * .3 + l, .7, 12), bw = wave(dx - 260 * U, lay.glassX - 40 * U, dy + (150 + l * 26) * U, 12 * U, t * .3 + l + .7, .7, 12);
      ribbon(g, tw, bw, [P.deep, P.plum, P.peach, P.violet], (.05 + .05 * pad) * warmth * 1.4, .25 * warmth, 0); }
    // impacts (kick on the floor, hats in the sky)
    for (let i = impacts.length - 1; i >= 0; i--) { const m = impacts[i], a = t - m.t; if (a > .6) { impacts.splice(i, 1); continue; }
      if (m.tiny) diamond(g, m.x, m.y, 4 * U * (1 - a / .6), m.c, 1 - a / .6); else impact(g, m.x, m.y, a, m.c, m.s * U * 1.4); }
    drawGlass(t, pad);
    drawThreads(t);
    drawChoices(t, pad);
    // actions: Docum moves until the loop boundary
    if (act) { let k = Math.min(1, Math.max(0, (t - act.t0) / (act.t1 - act.t0))); k = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      const path = act.path, sg = Math.min(path.length - 2, Math.floor(k * (path.length - 1))), f = k * (path.length - 1) - sg;
      const nx = path[sg][0] + (path[sg + 1][0] - path[sg][0]) * f, ny = path[sg][1] + (path[sg + 1][1] - path[sg][1]) * f;
      docum.vx = (nx - docum.x) / dt; docum.x = nx; docum.y = ny; if (act.on) act.on(k, t); if (t >= act.t1) { act = null; docum.vx = 0; } } else docum.vx *= .8;
    larry.draw(g, t);
    docum.draw(g, t);
    if (state === 'pending') $('#fill').style.width = (Math.min(1, (t - tapT) / (switchAt - tapT)) * 100).toFixed(1) + '%';
    if (state === 'after' && loops >= 1) $('#end').classList.add('on');
  }

  async function choose(i) {
    if (state !== 'idle' || choiceOp < .3) return;
    chosen = i; state = 'pending'; tapT = ctx.currentTime;
    const next = i ? 'S01_C02' : 'S01_C01';
    $('#pending').classList.add('on'); $('#pendingText').textContent = i ? 'Pointing at the CLOSED sign…' : 'Unlocking the door…';
    const buf = await load(next);
    let at = t0 + Math.ceil((ctx.currentTime - t0 + .05) / L) * L; if (at - ctx.currentTime < BAR * .75) at += L;
    switchAt = at; cur.src.stop(at); pending = { id: next, src: loopAt(buf, at) };
    const from = [docum.x, docum.y], gx = lay.glassX;
    if (i === 0) act = { t0: tapT, t1: at, path: [from, [(from[0] + gx) / 2, from[1] - 30 * U], [gx - 90 * U, larry.y - 40 * U]], on: k => { glassOpen = Math.max(0, (k - .6) / .4); } };
    else act = { t0: tapT, t1: at, path: [from, [gx - 110 * U, H * .45], [gx - 100 * U, H * .43]], on: (k, t) => { if (k > .55 && closedFlash < tapT) closedFlash = t; } };
  }
  function commit() {
    t0 = switchAt; cur = pending; curId = pending.id; pending = null; state = 'after'; lastP = 0; loops = 0; notesLive.length = 0;
    $('#pending').classList.remove('on'); caption(NODES[curId]);
    if (chosen === 0) { // Larry comes inside, into the warm light
      act = { t0: t0, t1: t0 + BAR * 2, path: [[docum.x, docum.y], [docum.x - 60 * U, docum.y + 20 * U], [lay.doc[0] + 60 * U, lay.doc[1]]] };
      const lx0 = larry.x; larryMove = { t0: t0, t1: t0 + BAR * 2, from: [lx0, larry.y], to: [lay.glassX - 140 * U, lay.doc[1] + 60 * U] }; warmth = .9;
    } else { // Larry walks off; Docum alone, the flask tint creeps in
      larryMove = { t0: t0, t1: t0 + BAR * 3, from: [larry.x, larry.y], to: [W + 200 * U, larry.y + 30 * U], fade: true };
      act = { t0: t0, t1: t0 + BAR * 2, path: [[docum.x, docum.y], [lay.doc[0] + 40 * U, lay.doc[1] + 10 * U]] }; warmth = .3; docum.tint = 1; docum.dim = .3;
    }
  }
  let larryMove = null;
  (function larryTick() { requestAnimationFrame(larryTick); if (!larryMove || !ctx) return; const t = ctx.currentTime, m = larryMove;
    let k = Math.min(1, Math.max(0, (t - m.t0) / (m.t1 - m.t0))); k = k * k * (3 - 2 * k);
    larry.x = m.from[0] + (m.to[0] - m.from[0]) * k; larry.y = m.from[1] + (m.to[1] - m.from[1]) * k; if (m.fade) larry.op = 1 - k; if (k >= 1 && !m.fade) larryMove = null; })();

  function caption(n) { $('#picked').textContent = n.picked; $('#prompt').textContent = n.prompt; const c = $('#caption'); c.classList.remove('fade'); void c.offsetWidth; c.classList.add('fade'); }
  function placeButtons() { const c = $('#choices').children;
    [[lay.letIn, c[0], 60], [lay.closed, c[1], 70]].forEach(([p, el, r]) => { const s = r * U * 2; el.style.left = (p[0] - s / 2) + 'px'; el.style.top = (p[1] - s / 2) + 'px'; el.style.width = el.style.height = s + 'px'; }); }

  async function start() {
    $('#intro').classList.add('gone');
    const el = document.documentElement; if (el.requestFullscreen && !document.fullscreenElement) el.requestFullscreen().catch(() => {});
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); await ctx.resume();
    $('#loading').classList.add('on'); const buf = await load('S01_C00'); load('S01_C01'); load('S01_C02'); $('#loading').classList.remove('on');
    reset(buf);
  }
  function reset(buf) {
    for (const x of [cur, pending]) if (x) try { x.src.stop(); } catch (e) {}
    pending = null; chosen = -1; curId = 'S01_C00'; choiceOp = 0; glassOpen = 0; closedFlash = -9; warmth = .55; act = null; larryMove = null;
    notesLive.length = 0; impacts.length = 0; knocks.length = 0; docum.tint = 0; docum.dim = 0; larry.op = 1; state = 'idle'; layout();
    t0 = ctx.currentTime + .08; lastP = L - .001; cur = { id: 'S01_C00', src: loopAt(buf || bufs.S01_C00, t0) };
    $('#end').classList.remove('on'); $('#fill').style.width = '0'; caption(NODES.S01_C00);
    fadeTimer();
  }
  function fadeTimer() { (function f() { if (state !== 'idle') return; const since = ctx.currentTime - t0; choiceOp = Math.min(1, Math.max(0, (since - BAR) / BAR)); if (choiceOp < 1) requestAnimationFrame(f); })(); }

  $('#startBtn').onclick = start; $('#replay').onclick = () => reset();
  $('#fsBtn').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {});
  [...$('#choices').children].forEach((b, i) => b.onclick = () => choose(i));
  addEventListener('keydown', e => { if (e.key === '1') choose(0); if (e.key === '2') choose(1); });
  addEventListener('resize', layout);
  layout(); frame();
  window.SCENE = { start, choose, get state() { return state; } };
})();
