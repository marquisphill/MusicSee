// MusicSee toy · Scene 1 of ChatGPT's "cinematic neon theatre" concept (MusicSee-Toy-Concept-v1),
// built on the real pieces: story graph (game/story.js), analysed note events (game/events.js),
// neon engine (game/neon.js), super-object renderer (game/so/so.js + scenes/so_data.js) and the real MP3s.
// The Web Audio clock is the only timeline: choices land on the next four-bar boundary of the playing phrase.
(function () {
  'use strict';
  const N = window.NEON, { P, rgba, dot, impact, ribbon, loop, wave, segRing, diamond, cr, smooth } = N;
  const SO = window.SO; SO.init(window.SO_LIB);
  const S = window.STORY, EV = window.EVENTS, BAR = 60 / 175 * 4, L = 4 * BAR;
  const SND = document.body.dataset.snd || '../sounds/';
  const RM = N.RM;
  const $ = s => document.querySelector(s);
  const cv = $('#cv'), g = cv.getContext('2d');
  const EMPTY = { kick: [], snare: [], hats: [], mid: [], high: [], pad: Array(64).fill(.3), sub: Array(64).fill(.2) };
  const SCENE = 'S01';

  // ---------- decision looks (same word rules as the live game) ----------
  const STYLES = [
    { id: 'drink', re: /drink|swig|bar\b|bottle|wine|flask|liquor|shot|beer/i },
    { id: 'lie', re: /lie|blame|laugh it off|deny|pretend|cover|excuse|spilled|hide|secret/i },
    { id: 'honest', re: /own it|truth|honest|apolog|tell|admit|yeah|i'll be there|listen/i },
    { id: 'refuse', re: /closed|refuse|no\b|leave|walk|can't|won't|over my dead|stop|crazy/i },
    { id: 'go', re: /run|go\b|step out|confront|walk right in|follow|join|let .* in|accept|yes/i },
  ];
  const styleOf = (label, i) => { for (const s of STYLES) if (s.re.test(label)) return s.id; return i ? 'helix' : 'warm'; };
  const SO_ICON = { go: 'SO.decision-let-in', refuse: 'SO.decision-closed', honest: 'SO.decision-honest', lie: 'SO.decision-lie' };

  // ---------- audio (Web Audio clock is the source of truth) ----------
  let ctx = null, master = null, muted = false;
  const bufs = {}, loading = {};
  function load(id) {
    if (!id) return Promise.resolve(null);
    if (id in bufs) return Promise.resolve(bufs[id]);
    if (!loading[id]) loading[id] = fetch(SND + id + '.mp3').then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then(a => ctx.decodeAudioData(a)).then(b => (bufs[id] = b)).catch(() => (bufs[id] = null));
    return loading[id];
  }
  const phraseLen = buf => Math.max(1, Math.floor(buf.duration / L + 0.08)) * L;
  function loopAt(buf, at) { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = 0; s.loopEnd = phraseLen(buf); s.connect(master); s.start(at); return s; }
  const now = () => ctx ? ctx.currentTime : performance.now() / 1000;
  const stopSrc = (s, at) => { if (s) try { s.stop(at); } catch (e) {} };

  // ---------- world camera (SO world is 1600x900, normalized coords) ----------
  let W = 0, H = 0, dpr = 1, U = 1, ws = 1, ox = 0, oy = 0, portrait = false, camF = .4, world = null;
  const WX = x => ox + x * 1600 * ws, WY = y => oy + y * 900 * ws;
  const depth = fy => .75 + (fy - .69) / .25 * .35;
  const HOME = [.315, .85];
  const S01I = window.SO_S01.instances.filter(i => !['SO.docum', 'SO.larry', 'SO.atmosphere'].includes(i.object)).sort((a, b) => a.layer - b.layer);
  const ALPHA = { 'SO.street': .6, 'SO.floor': .45, 'SO.shelf': .5, 'SO.door': .55, 'SO.checkout': .6, 'SO.pendant': .7, 'SO.ceiling-light': .7 };
  const ANCH = window.SO_S01.anchors;
  let floorPts = [];

  function layout() {
    dpr = Math.min(devicePixelRatio || 1, 1.25); W = innerWidth; H = innerHeight; portrait = H > W;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ws = portrait ? Math.max(H * .6 / 900, W / 1600 * 1.6) : Math.max(H * 1.02 / 900, W / 1600 * .9);
    U = ws * .85; oy = portrait ? Math.max(0, H * .02) : (H - 900 * ws) * .4;
    prerender(); placeCam(true);
  }
  function placeCam(snap) {
    const target = .40 + (feet[0] - HOME[0]) * .55;
    camF = snap || RM ? target : camF + (target - camF) * .04;
    const sx = portrait ? W * .5 : W * .68, Ww = 1600 * ws;
    ox = sx - camF * Ww; ox = Math.min(ox, portrait ? 0 : W * .42); ox = Math.max(ox, W - Ww);
  }
  // Static scenery is drawn once per resize into a world-sized canvas, then panned by the camera.
  function prerender() {
    const Ww = 1600 * ws, Hw = 900 * ws; world = document.createElement('canvas'); world.width = Math.ceil(Ww * dpr); world.height = Math.ceil(Hw * dpr);
    const b = world.getContext('2d'); b.scale(dpr, dpr);
    const gr = b.createRadialGradient(Ww * .45, Hw * .45, 40, Ww * .5, Hw * .5, Math.max(Ww, Hw) * .8); gr.addColorStop(0, '#22073F'); gr.addColorStop(.5, '#13032A'); gr.addColorStop(1, '#07010E');
    b.fillStyle = gr; b.fillRect(0, 0, Ww, Hw);
    let s = 5; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let l = 0; l < 3; l++) { const t = wave(-100, Ww + 100, Hw * .13 + l * 30 * U, 50 * U, 1.8 + l * .5 + s, .9), bt = wave(-100, Ww + 100, Hw * .13 + l * 30 * U + 60 * U, 40 * U, 2.4 + l * .5 + s, .9); ribbon(b, t, bt, [P.indigo, P.violet, P.mag, P.blue2], .06, .3, 12); }
    for (let i = 0; i < 60; i++) dot(b, R() * Ww, R() * Hw * .45, .8 + R() * 1.4, [P.blue, P.violet, P.cream][i % 3], .25 + R() * .3);
    const rows = 8, cols = 24, pts = [], y0 = Hw * .76;
    for (let j = 0; j < rows; j++) { const t = j / (rows - 1), y = y0 + Math.pow(t, 1.6) * (Hw - y0 + 40); pts.push([]);
      for (let i = 0; i < cols; i++) { const u = i / (cols - 1) - .5; pts[j].push([Ww / 2 + u * Ww * (1.1 + t * 1.6), y + Math.sin(u * 6 + t * 3 + s) * 16 * U + Math.sin(u * 13) * 5 * U]); } }
    const mc = [P.blue2, P.violet, P.mag, P.blue];
    b.save(); b.globalCompositeOperation = 'lighter';
    for (let j = 0; j < rows; j++) { b.beginPath(); cr(b, pts[j]); b.strokeStyle = N.lin(b, 0, 0, Ww, 0, mc, .14 + .1 * j / rows); b.lineWidth = 1.2; b.stroke(); }
    for (let i = 0; i < cols; i++) { b.beginPath(); cr(b, pts.map(r => r[i])); b.strokeStyle = rgba(mc[i % mc.length], .12); b.lineWidth = 1; b.stroke(); }
    b.restore(); pts.forEach((r, j) => r.forEach((p, i) => { if ((i + j) % 2 === 0) dot(b, p[0], p[1], 1.3 + j * .25, mc[(i + j) % mc.length], .5); }));
    floorPts = pts.slice(1, 5).flatMap(r => r.filter(p => p[0] > Ww * .08 && p[0] < Ww * .92)).map(p => [p[0] / Ww, p[1] / Hw]);
    for (const i of S01I) { const r = i.rect; SO.draw(b, i.object, r[0] * Ww, r[1] * Hw, r[2] * Ww, r[3] * Hw, { alpha: ALPHA[i.object] || .7, glow: i.object === 'SO.street' ? .35 : .55, ribbonAlpha: .4 }); }
    // soft edges so a panned world melts into the night instead of showing a hard border
    const fade = (x0, y0, x1, y1) => { const f = b.createLinearGradient(x0, y0, x1, y1); f.addColorStop(0, rgba(P.bg, 1)); f.addColorStop(1, rgba(P.bg, 0)); return f; };
    b.fillStyle = fade(0, 0, Ww * .1, 0); b.fillRect(0, 0, Ww * .1, Hw);
    b.fillStyle = fade(Ww, 0, Ww * .9, 0); b.fillRect(Ww * .9, 0, Ww * .1, Hw);
    b.fillStyle = fade(0, Hw, 0, Hw * .9); b.fillRect(0, Hw * .9, Ww, Hw * .1);
  }
  let glow = null;
  function glowSprite() { const gs = Math.ceil(760 * U); if (glow && glow.width === gs) return glow; glow = document.createElement('canvas'); glow.width = glow.height = gs; const q = glow.getContext('2d');
    const wg = q.createRadialGradient(gs / 2, gs / 2, 4, gs / 2, gs / 2, gs / 2); wg.addColorStop(0, rgba(P.peach, .38)); wg.addColorStop(.6, rgba(P.plum, .1)); wg.addColorStop(1, rgba(P.plum, 0)); q.fillStyle = wg; q.fillRect(0, 0, gs, gs); return glow; }

  // ---------- state ----------
  // mode: title | story | track | ending.  phase (story): idle | held | outro
  let mode = 'title', phase = 'idle', node = S.nodes[S.start];
  let t0 = 0, cur = null, held = null, outroAt = 0;
  let route = [];               // committed fragments: {id, sound, bars, style, len}  (append-only within a run)
  let perf = null;              // song playback: {items:[{i,at,end,src}], end}
  let vis = { node, t0: 0 };    // what the canvas performs
  let lastP = -1, lastT = 0, lastBar = -1;
  let feet = HOME.slice(), act = null, facing = 1, walkPh = 0;
  const docum = { x: 0, y: 0, vx: 0, hit: -9, tint: 0, dim: 0, pulse(t) { this.hit = t; } };
  const larry = { fx: null, fy: null, op: 0, hit: -9, x: 0, y: 0, h: 0, jab(t) { this.hit = t; } };
  const hogarth = new N.Hogarth(); hogarth.op = 0; hogarth.fx = null; hogarth.fy = null;
  const notesLive = [], impacts = [], knocks = []; let shut = -9, shutAt = [0, 0], glassOpen = 0;
  const timing = [];            // boundary log for testing: scheduled vs exact grid
  const pos = t => ((t - vis.t0) % L + L) % L;
  const crossed = (a, b, x) => a <= b ? (x > a && x <= b) : (x > a || x <= b);
  const evOf = n => (n && n.sound && EV[n.sound]) || EMPTY;
  const inCast = (n, who) => {
    const txt = n.picked + ' ' + n.prompt;
    if (who === 'larry') return !/Larry walks off|Larry leaves|without Larry/i.test(txt) && (/\bLarry\b/.test(txt) || n.id === S.start || /rings him up/.test(txt));
    if (who === 'hogarth') return /\bHogarth\b/.test(txt);
  };
  const showFlask = n => /flask|swig/i.test(n.picked + ' ' + n.prompt);

  // ---------- canvas performance ----------
  function events(t, p0, p1) {
    const e = evOf(vis.node);
    for (const [et, v] of e.kick) if (crossed(p0, p1, et)) { const p = floorPts[Math.floor(Math.abs(Math.sin(et * 77.7 + vis.node.id.length)) * floorPts.length)] || [.5, .85];
      impacts.push({ wx: p[0], wy: p[1], t, c: [P.gold, P.peach, P.pink][Math.floor(et * 10) % 3], s: 1.2 + v * 1.6 }); docum.pulse(t); }
    const who = [larry, hogarth].filter(c => c.op > .3);
    for (const [et, v] of e.snare) if (crossed(p0, p1, et)) {
      const c = who[Math.floor(et * 3) % Math.max(1, who.length)];
      if (c) { c.jab(t); const outside = c === larry && !glassOpen;
        knocks.push({ wx: outside ? ANCH.larryOutside[0] - .02 : c.fx - .02, wy: (outside ? .42 : c.fy - .3) + Math.sin(et * 31) * .03, t, s: .8 + v, seed: et }); }
      else impacts.push({ sx: .5 + Math.sin(et * 9) * .15, sy: .2, t, c: P.cream, s: .9 });
    }
    for (const [et] of e.hats) if (crossed(p0, p1, et)) impacts.push({ sx: Math.abs(Math.sin(et * 51)) * .9 + .05, sy: .08 + Math.abs(Math.cos(et * 23)) * .3, t, c: [P.blue, P.cream, P.violet][Math.floor(et * 7) % 3], s: .35, tiny: 1 });
    for (const [k, lo, hi, voice] of [['mid', 60, 72, 0], ['high', 80, 88, 1]]) for (const n of (e[k] || [])) if (crossed(p0, p1, n.t)) notesLive.push({ t, p: Math.max(0, Math.min(1, (n.m - lo) / (hi - lo))), v: n.v, voice });
  }
  function drawThreads(t) {
    const [cx0, cy0] = core(), span = 2.4, x0 = cx0 + 60 * U, x1 = Math.max(x0 + 260 * U, Math.min(W - 20, WX(.7))), sp = (x1 - x0) / span;
    while (notesLive.length && t - notesLive[0].t > span) notesLive.shift();
    for (const voice of [0, 1]) {
      const ns = notesLive.filter(n => n.voice === voice); if (!ns.length) continue;
      const cols = voice ? [P.indigo, P.violet, P.blue, '#BFF4FF'] : [P.mag, P.peach, P.gold, P.cream];
      const sm = smooth(ns.map(n => { const a = t - n.t; return [x0 + a * sp, cy0 + (voice ? 50 : -50) * U - (n.p - .5) * 90 * U + (RM ? 0 : Math.sin(a * 2.2 + t * 1.3 + voice * 2) * 34 * U * a)]; }).reverse(), 2);
      if (sm.length > 3) { ribbon(g, sm.map(p => [p[0], p[1] - 10 * U]), sm.map((p, i) => [p[0], p[1] + (12 + Math.sin(i * .6 + t) * 8) * U]), cols, .14, .45, 0);
        g.save(); g.globalCompositeOperation = 'lighter';
        for (const [w, a] of [[12, .08], [4, .45], [1.6, .95]]) { g.beginPath(); cr(g, sm); const gr = g.createLinearGradient(sm[0][0], 0, sm[sm.length - 1][0], 0);
          gr.addColorStop(0, rgba(cols[3], a)); gr.addColorStop(.5, rgba(cols[1], a * .7)); gr.addColorStop(1, rgba(cols[0], 0)); g.strokeStyle = gr; g.lineWidth = w * U; g.stroke(); }
        g.restore(); }
      ns.forEach((n, i) => { const a = t - n.t, q = sm[ns.length - 1 - i]; if (!q) return; if (a < .6 && !RM) impact(g, q[0], q[1], a, cols[2 + (i % 2)], (.5 + n.v) * U); else dot(g, q[0], q[1], U * Math.max(.5, 3.5 - a), cols[1 + (i % 2)], .7 * (1 - a / span)); });
    }
  }
  function docBox() { const h = .55 * 900 * ws * depth(feet[1]), w = h * .4525; return [docum.x - w * .53, docum.y - h * .97, w, h]; }
  function core() { const [x, y, w, h] = docBox(); return [x + w * (facing > 0 ? .525 : .475), y + h * .4]; }
  function drawDocum(t, dt) {
    const dx = docum.vx; if (Math.abs(dx) > 20) facing = dx > 0 ? 1 : -1;
    const sp = Math.min(1, Math.abs(dx) / (600 * U)); walkPh += Math.abs(dx) * dt / (60 * U);
    const amt = Math.min(1, sp * 3), sw = Math.sin(walkPh) * 10 * amt, bob = Math.abs(Math.cos(walkPh)) * 4 * U * amt;
    const [x, y, w, h] = docBox(); const e = Math.max(0, 1 - (t - docum.hit) / .25);
    if (sp > .05 && !RM) for (let k = 1; k < 4; k++) SO.draw(g, 'SO.docum', x - facing * k * 26 * U * sp * 2, y - bob, w, h, { mirror: facing < 0, alpha: .16 / k, glow: .3, hide: ['core'] });
    SO.draw(g, 'SO.docum', x, y - bob, w, h, { mirror: facing < 0, rot: { 'front-leg': -sw, 'rear-leg': sw, arm: sw * .6, face: RM ? 0 : Math.sin(t * .8) * 2, hair: RM ? 0 : Math.sin(t * .8) * 2 },
      ribbonAlpha: .55 + .4 * sp, tint: { color: 'violet', amt: docum.tint * .35 }, dim: docum.dim, hide: ['core'] });
    const [cx, cy0] = core(), cy = cy0 - bob, cc = docum.tint > .5 ? P.violet : P.blue;
    if (!RM) impact(g, cx, cy, t - docum.hit, cc, U * .9, .45);
    dot(g, cx, cy, U * 9 * (1 + .35 * e), cc, 1 - docum.dim * .3);
    g.save(); g.globalCompositeOperation = 'lighter'; g.translate(cx, cy); g.rotate(-.35); g.beginPath(); g.ellipse(0, 0, w * .75, w * .25, 0, 0, 7); g.strokeStyle = rgba(P.blue, .35); g.lineWidth = 1.3; g.stroke(); g.restore();
    for (let k = 0; k < 3; k++) { const a = (RM ? 0 : t * 1.1) + k * 2.1, ex = Math.cos(a) * w * .75, ey = Math.sin(a) * w * .25; dot(g, cx + ex * Math.cos(-.35) - ey * Math.sin(-.35), cy + ex * Math.sin(-.35) + ey * Math.cos(-.35), U * 3.4, k ? P.pink : P.cream, .9); }
  }
  function walkTo(target, a, b, via) {
    const pts = [feet.slice()].concat(via || [], [target]);
    if (RM || b - a < .05) { feet = target.slice(); act = null; return; }
    act = { t0: a, t1: b, pts };
  }
  function stepAct(t) {
    if (!act) return;
    let k = Math.min(1, Math.max(0, (t - act.t0) / (act.t1 - act.t0))); k = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    const p = act.pts, n = p.length - 1, sg = Math.min(n - 1, Math.floor(k * n)), f = k * n - sg;
    feet = [p[sg][0] + (p[sg + 1][0] - p[sg][0]) * f, p[sg][1] + (p[sg + 1][1] - p[sg][1]) * f];
    if (t >= act.t1) act = null;
  }

  function frame() {
    requestAnimationFrame(frame);
    const t = now(), dt = Math.min(.1, Math.max(.001, (t - lastT) || .016)); lastT = t;
    tick(t);
    // performance events follow the audio clock of whatever is sounding
    if (sounding() && t >= vis.t0) { const p = pos(t); events(t, lastP < 0 ? -1e-6 : lastP, p); lastP = p; }
    const e = evOf(vis.node), p = mode === 'title' ? (t % L) : pos(t), idx = Math.min(63, Math.floor(p / L * 64)), pad = e.pad[idx], sub = e.sub[idx];
    const px = docum.x; stepAct(t); placeCam(false);
    docum.x = WX(feet[0]); docum.y = WY(feet[1]); docum.vx = act ? (docum.x - px) / dt : 0;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    g.fillStyle = P.bg; g.fillRect(0, 0, W, H);
    g.drawImage(world, ox, oy, 1600 * ws, 900 * ws);
    g.save(); g.globalCompositeOperation = 'lighter';
    const fy = WY(.74), fg = g.createLinearGradient(0, fy, 0, WY(1)); fg.addColorStop(0, rgba(P.indigo, .12 * sub)); fg.addColorStop(1, rgba(P.indigo, 0)); g.fillStyle = fg; g.fillRect(0, fy, W, WY(1) - fy);
    const gs = glowSprite(), warm = .55 * (1 - docum.tint * .3), cc = core(); g.globalAlpha = Math.min(1, (.45 + .55 * pad) * warm * 1.4); g.drawImage(gs, cc[0] - gs.width / 2, cc[1] - gs.height / 2); g.restore();
    for (let i = impacts.length - 1; i >= 0; i--) { const m = impacts[i], a = t - m.t; if (a > .6 || a < 0) { impacts.splice(i, 1); continue; }
      const x = m.wx != null ? WX(m.wx) : m.sx * W, y = m.wy != null ? WY(m.wy) : m.sy * H;
      if (m.tiny) diamond(g, x, y, 4 * U * (1 - a / .6), m.c, 1 - a / .6); else if (RM) dot(g, x, y, 4 * U, m.c, .7 * (1 - a / .6)); else impact(g, x, y, a, m.c, m.s * U * 1.4); }
    // a refusal leaves a closing ring at the glass
    const ca = t - shut; if (ca >= 0 && ca < 3) { const k = Math.min(1, ca / .4), fade = ca < 2 ? 1 : 1 - (ca - 2), x = WX(shutAt[0]), y = WY(shutAt[1]);
      segRing(g, x, y, (70 - 20 * k) * U, 7 * U, 8, [P.mag, P.plum, P.pink], .9 * fade, ca * .6, .45 - .35 * k); dot(g, x, y, 8 * U, P.mag, .8 * fade); }
    for (let i = knocks.length - 1; i >= 0; i--) { const k = knocks[i], a = t - k.t; if (a > .7 || a < 0) { knocks.splice(i, 1); continue; } const x = WX(k.wx), y = WY(k.wy);
      if (!RM) impact(g, x, y, a, P.pink, k.s * U * 1.3, .7);
      for (let j = 0; j < 5; j++) { const d = [Math.cos(j * 1.3 + k.seed) * (20 + j * 9) * U, Math.sin(j * 1.7 + k.seed) * (16 + j * 6) * U], sp = RM ? 1 : 1 + a * 2;
        diamond(g, x + d[0] * sp, y + d[1] * sp, (5 + j) * U * (1 - a), [P.gold, P.pink, P.violet][j % 3], 1 - a / .7); } }
    drawThreads(t);
    // flask only when the story text puts it in the scene
    flaskOp += ((showFlask(vis.node) ? 1 : 0) - flaskOp) * Math.min(1, dt * 2);
    if (flaskOp > .02) { const fx = WX(ANCH.flask[0]), fyy = WY(ANCH.flask[1]), fw = .035 * 1600 * ws; SO.draw(g, 'SO.flask', fx - fw / 2, fyy - fw * 1.1, fw, fw * 1.6, { alpha: flaskOp, glow: .9 }); }
    // cast: Larry (super-object) and Hogarth (neon), eased toward their marks
    const ln = vis.node, lOn = inCast(ln, 'larry'), hOn = inCast(ln, 'hogarth'), drawLater = [];
    const lSlot = glassOpen ? ANCH.larryInside : ANCH.larryOutside;
    larry.fx = larry.fx == null ? lSlot[0] : larry.fx + (lSlot[0] - larry.fx) * Math.min(1, dt * 1.2); larry.fy = larry.fy == null ? lSlot[1] : larry.fy + (lSlot[1] - larry.fy) * Math.min(1, dt * 1.2);
    larry.op += ((lOn ? 1 : 0) - larry.op) * Math.min(1, dt * 1.8);
    if (larry.op > .01) { const sx = WX(larry.fx), sy = WY(larry.fy), h = .52 * 900 * ws * depth(larry.fy); larry.x = sx; larry.y = sy - h * .6; larry.h = h;
      const d = () => SO.draw(g, 'SO.larry', sx - h * .25, sy - h * .97, h * .5, h, { alpha: larry.op, glow: .7, rot: { arm: (t - larry.hit < .25) ? 10 : -4 } });
      if (larry.fy < feet[1]) d(); else drawLater.push(d); }
    const hSlot = [.82, .86]; hogarth.fx = hSlot[0]; hogarth.fy = hSlot[1]; hogarth.op += ((hOn ? 1 : 0) - hogarth.op) * Math.min(1, dt * 1.8);
    if (hogarth.op > .01) { hogarth.u = U * (portrait ? .8 : 1); hogarth.x = WX(hogarth.fx); hogarth.y = WY(hogarth.fy) - 200 * U * depth(hogarth.fy); hogarth.draw(g, t); }
    drawDocum(t, dt); drawLater.forEach(f => f());
    ui(t);
    frames.push(performance.now()); if (frames.length > 900) frames.splice(0, 300);
  }
  let flaskOp = 0; const frames = [];
  const sounding = () => !!perf || ((mode === 'story' || mode === 'track') && !!cur);

  // ---------- timeline driven by the audio clock ----------
  function tick(t) {
    const live = mode === 'story' || mode === 'track';
    if (live && phase === 'held' && held && t >= held.at) commit();
    if (live && phase === 'outro' && t >= outroAt) showEnding();
    if (perf) {
      const it = perf.items.find(x => t >= x.at && t < x.end);
      if (it && perf.cur !== it.i) { perf.cur = it.i; vis = { node: S.nodes[route[it.i].id], t0: it.at }; lastP = -1; markPlaying(it.i); }
      if (t >= perf.end) endPerf(true);
    }
  }
  function ui(t) {
    if (mode !== 'story') return;
    const p = pos(t), bar = Math.min(3, Math.floor(p / BAR));
    let frac = p / L; if (phase === 'held' && held) frac = Math.min(1, 1 - (held.at - t) / L);
    $('#fill').style.transform = 'scaleX(' + Math.max(0, Math.min(1, frac)).toFixed(3) + ')';
    if (bar !== lastBar) { lastBar = bar; $('#barTxt').textContent = 'BAR ' + (bar + 1) + ' / 4'; }
  }

  // ---------- story flow ----------
  const say = msg => { const l = $('#live'); l.textContent = ''; setTimeout(() => (l.textContent = msg), 30); };
  function chapterOf(n) { const [a, b] = n.scene.split(' · '); const num = (a.match(/\d+/) || ['1'])[0]; return [num.padStart(2, '0'), b || a]; }
  function applyFlags() {
    let drink = 0, lie = 0, honest = 0; route.slice(1).forEach(f => { if (f.style === 'drink') drink++; if (f.style === 'lie') lie++; if (f.style === 'honest') honest++; });
    docum.tint = Math.min(1, drink * .34); docum.dim = Math.max(0, Math.min(.6, lie * .12 - honest * .06));
  }
  function showNode(n, first) {
    node = n; vis = { node: n, t0 }; lastP = -1; lastBar = -1; notesLive.length = 0;
    glassOpen = /lets Larry in|rings him up/i.test(n.picked + ' ' + n.prompt) || (glassOpen && inCast(n, 'larry')) ? 1 : 0;
    applyFlags();
    const [num, name] = chapterOf(n);
    const fill = () => {
      $('#chNum').textContent = num; $('#chName').textContent = name; $('#where').textContent = 'SCENE ' + num;
      $('#picked').textContent = n.picked; $('#prompt').textContent = n.prompt;
      renderChoices(n);
      $('#copy').classList.remove('swap');
    };
    if (first || RM) fill(); else { $('#copy').classList.add('swap'); setTimeout(fill, 180); }
    // preload both destinations as soon as the node is on screen
    n.choices.forEach(c => { const d = S.nodes[c.to]; if (d && d.id.startsWith(SCENE)) load(d.sound); });
    updatePill();
  }
  function renderChoices(n) {
    const box = $('#choices'), note = $('#note'); box.innerHTML = ''; note.hidden = true; note.className = 'note';
    if (n.kind === 'end') { note.hidden = false; note.textContent = 'End of Scene 1. This phrase plays out, then you hear your song.'; box.hidden = true; return; }
    box.hidden = false;
    n.choices.forEach((c, i) => {
      const b = document.createElement('button'); b.className = 'choice'; b.type = 'button';
      const cvs = document.createElement('canvas'); cvs.setAttribute('aria-hidden', 'true'); b.appendChild(cvs);
      const s = document.createElement('span'); s.textContent = c.label; b.appendChild(s);
      b.addEventListener('click', () => choose(i)); box.appendChild(b);
      requestAnimationFrame(() => drawIcon(cvs, styleOf(c.label, i), c.to));
    });
    // choices are always reachable by keyboard and screen readers; they finish fading in by bar 2
    const left = Math.max(.25, BAR * 2 - Math.max(0, now() - t0));
    box.style.setProperty('--rv', left.toFixed(2) + 's'); box.classList.remove('reveal'); void box.offsetWidth; box.classList.add('reveal');
  }
  async function choose(i) {
    if (mode !== 'story' || phase !== 'idle') return;
    const c = node.choices[i], dst = c && S.nodes[c.to]; if (!dst) return;
    phase = 'held';   // blocks double taps while the sound is fetched
    const btns = [...$('#choices').children]; btns.forEach((b, k) => { b.disabled = true; b.classList.toggle('held', k === i); b.classList.toggle('dim', k !== i); });
    const buf = await load(dst.sound);
    if (mode !== 'story' || phase !== 'held') return;
    if (!buf) { phase = 'idle'; btns.forEach(b => { b.disabled = false; b.classList.remove('held', 'dim'); });
      const note = $('#note'); note.hidden = false; note.className = 'note warn'; note.textContent = 'That phrase\'s sound isn\'t available yet, so the story stays here. Try again or pick the other path.';
      say(note.textContent); return; }
    const tn = now(); let at = t0 + Math.ceil((tn - t0 + .25) / L) * L;
    stopSrc(cur && cur.src, at);
    held = { i, to: c.to, at, src: loopAt(buf, at), style: styleOf(c.label, i), len: phraseLen(buf), tap: tn };
    timing.push({ from: node.id, to: c.to, tap: tn, at, grid: (at - t0) / L, lead: at - tn });
    const note = $('#note'); note.hidden = false; note.className = 'note'; note.textContent = 'Choice held · lands at the next four-bar boundary.';
    say('Choice held: ' + c.label + '. It lands at the next four-bar boundary.');
    // Docum acts it out and arrives exactly at the boundary (audio time, not frame count)
    const st = held.style;
    if (st === 'go') walkTo([ANCH.door[0] - .02, ANCH.door[1] + .04], tn, at, [[ANCH.door[0] - .06, .78]]);
    else if (st === 'refuse') { shutAt = [ANCH.larryOutside[0] - .03, .45]; walkTo([ANCH.door[0] - .1, .8], tn, at, [[ANCH.door[0] - .05, .72]]);
      const when = tn + (at - tn) * .5; const id = held; setTimeout(() => { if (held === id) shut = now(); }, (when - tn) * 1000); }
    else if (st === 'drink') walkTo([ANCH.flask[0] - .06, .82], tn, at, [[.55, .86]]);
    else if (st === 'lie') walkTo([feet[0] + .02, feet[1]], tn, at, [[feet[0] + .12, feet[1] + .03], [feet[0] - .05, feet[1] + .02]]);
    else if (st === 'honest') walkTo([.5, .84], tn, at);
    else walkTo([.46, .8], tn, at);
  }
  function commit() {
    const h = held; held = null; phase = 'idle';
    cur = { id: h.to, src: h.src }; t0 = h.at;
    const dst = S.nodes[h.to];
    route.push({ id: dst.id, sound: dst.sound, bars: dst.bars, style: h.style, len: h.len });
    timing[timing.length - 1].committedAt = now();
    showNode(dst);
    bumpPill();
    say('Phrase ' + route.length + ' added to your song.');
    if (mode === 'track') { renderFrags($('#trackFrags'), true); $('#trackSum').textContent = totals(); }
    if (dst.kind === 'end') { phase = 'outro'; outroAt = t0 + h.len; stopSrc(cur.src, outroAt); walkTo([.42, .85], t0, t0 + BAR * 2); }
    else if (Math.abs(feet[0] - HOME[0]) > .08 || Math.abs(feet[1] - HOME[1]) > .04) walkTo(HOME, t0 + BAR * .5, t0 + BAR * 2);
  }

  // ---------- route / song ----------
  function updatePill() { $('#songCount').textContent = route.length; $('#songPill').setAttribute('aria-label', 'My song: ' + route.length + ' phrase' + (route.length === 1 ? '' : 's') + '. Open your night fragments.'); }
  function bumpPill() { updatePill(); const p = $('#songPill'); p.classList.remove('bump'); void p.offsetWidth; p.classList.add('bump'); }
  const totals = () => { const s = route.reduce((a, f) => a + f.len, 0); return route.length + ' phrase' + (route.length === 1 ? '' : 's') + ' · ' + route.length * 4 + ' bars · ' + s.toFixed(1) + ' seconds'; };
  function renderFrags(el, isNew) {
    el.innerHTML = '';
    route.forEach((f, i) => {
      const li = document.createElement('li'); li.className = 'frag' + (isNew && i === route.length - 1 ? ' new' : ''); li.dataset.i = i;
      const top = document.createElement('div'); top.innerHTML = '<span class="n"></span> <span class="id"></span>';
      top.firstChild.textContent = String(i + 1).padStart(2, '0'); top.lastChild.textContent = '· ' + f.sound;
      const c = document.createElement('canvas'); c.setAttribute('aria-hidden', 'true');
      const b = document.createElement('div'); b.textContent = 'Bars ' + f.bars;
      li.append(top, c, b); li.setAttribute('aria-label', 'Phrase ' + (i + 1) + ', ' + f.sound + ', bars ' + f.bars); el.appendChild(li);
      requestAnimationFrame(() => drawIcon(c, i === 0 ? 'open' : f.style, f.id, i));
    });
  }
  function markPlaying(i) { document.querySelectorAll('.frag').forEach(li => li.classList.toggle('on', +li.dataset.i === i)); }
  async function playSong(btn, label) {
    if (perf) { endPerf(false); return; }
    // pause the story loop first; the route itself never changes during playback
    stopSrc(cur && cur.src); cur = null; if (held) { stopSrc(held.src); held = null; phase = 'idle'; act = null; }
    const list = await Promise.all(route.map(f => load(f.sound)));
    let at = now() + .12; const items = [];
    list.forEach((buf, i) => { const len = route[i].len; if (buf) { const s = ctx.createBufferSource(); s.buffer = buf; s.connect(master); s.start(at); s.stop(at + len); items.push({ i, at, end: at + len, src: s }); } at += len; });
    perf = { items, end: at, cur: -1, btn, label }; btn.textContent = '■ Stop';
    say('Playing your song, ' + route.length + ' phrases.');
  }
  function endPerf(finished) {
    if (!perf) return; perf.items.forEach(x => stopSrc(x.src)); perf.btn.textContent = perf.label; perf = null; markPlaying(-1);
    if (mode === 'ending') vis = { node, t0: now() };
    if (finished) say('Your song finished.');
  }

  // ---------- screens ----------
  function setMode(m) {
    mode = m;
    $('#title').hidden = m !== 'title'; $('#story').hidden = m !== 'story'; $('#track').hidden = m !== 'track'; $('#ending').hidden = m !== 'ending';
    document.body.classList.toggle('panelOpen', m === 'track' || m === 'ending');
    $('#songPill').hidden = m === 'title' || m === 'ending'; $('#muteBtn').hidden = m === 'title';
    $('#songPill').setAttribute('aria-expanded', m === 'track');
  }
  function openTrack() { if (mode !== 'story') return; renderFrags($('#trackFrags')); $('#trackSum').textContent = totals(); setMode('track'); $('#where').textContent = 'SCENE ' + chapterOf(node)[0]; $('#trackPlay').focus(); }
  function closeTrack() {
    if (mode !== 'track') return;
    const wasPlaying = !!perf || !cur; endPerf(false);
    setMode('story');
    if (wasPlaying) {   // story loop was paused for playback: restart the exact node, no new fragment
      const buf = bufs[node.sound]; t0 = now() + .08; vis = { node, t0 }; lastP = -1;
      cur = buf ? { id: node.id, src: loopAt(buf, t0) } : null;
      if (phase === 'outro') { outroAt = t0 + route[route.length - 1].len; stopSrc(cur && cur.src, outroAt); }
      renderChoices(node);
    }
    $('#songPill').focus();
  }
  function showEnding() {
    phase = 'idle'; cur = null; setMode('ending'); $('#where').textContent = 'YOUR PERFORMANCE';
    $('#endSum').textContent = totals() + '. This is the music your choices made.';
    renderFrags($('#endFrags')); const c = node.choices[0]; $('#nextLink').textContent = c ? c.label : 'Scene 2'; $('#nextLink').href = '../game/#' + (c ? c.to : 'S02_C00');
    vis = { node, t0: now() }; $('#endPlay').focus();
  }
  async function begin() {
    // AudioContext is created and resumed inside the trusted tap
    try {
      if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.connect(ctx.destination); }
      const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, 22050); s.connect(ctx.destination); s.start(0);
      await ctx.resume();
    } catch (e) { $('#audioErr').hidden = false; return; }
    $('#beginBtn').disabled = true; $('#beginBtn').firstChild.textContent = 'Loading sound… ';
    const start = S.nodes[S.start], buf = await load(start.sound);
    $('#beginBtn').disabled = false; $('#beginBtn').firstChild.textContent = 'Begin the night ';
    if (!buf || ctx.state !== 'running') { $('#audioErr').hidden = false; return; }
    $('#audioErr').hidden = true;
    route = [{ id: start.id, sound: start.sound, bars: start.bars, style: 'open', len: phraseLen(buf) }];
    phase = 'idle'; held = null; feet = HOME.slice(); act = null; glassOpen = 0; larry.fx = null; t0 = ctx.currentTime + .08;
    cur = { id: start.id, src: loopAt(buf, t0) };
    setMode('story'); showNode(start, true);
    say('Scene 1 begins. ' + start.picked + ' ' + start.prompt);
    Object.values(S.nodes).filter(n => n.id.startsWith(SCENE)).forEach(n => load(n.sound));
  }
  function restart() { endPerf(false); stopSrc(cur && cur.src); cur = null; setMode('title'); begin(); }

  // ---------- small abstract icons (choice tiles + night fragments) ----------
  function hash(s) { let h = 7; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) % 9973; return h; }
  function drawIcon(c, style, id, idx) {
    const r = c.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2), w = Math.max(40, r.width), h = Math.max(24, r.height);
    c.width = Math.round(w * d); c.height = Math.round(h * d); const q = c.getContext('2d'); q.scale(d, d);
    const hs = hash(id || ''), x = w / 2, y = h / 2, s = h / 90, ph = hs * .37;
    if (idx != null) { const hue = [P.deep, P.blue2, P.plum, P.indigo][hs % 4]; const bg = q.createRadialGradient(x + ((hs % 7) - 3) * 3, y, 2, x, y, w * .7); bg.addColorStop(0, rgba(hue, .55)); bg.addColorStop(1, rgba(hue, 0)); q.fillStyle = bg; q.fillRect(0, 0, w, h); }
    if (SO_ICON[style]) { SO.draw(q, SO_ICON[style], x - h * .9, y - h * .45, h * 1.8, h * .9, { glow: 1, ribbonAlpha: .9 }); }
    else if (style === 'drink') { loop(q, x, y, 70 * s, 32 * s, .2 + ph % .6, [P.plum, P.mag, P.pink, P.deep], .5, 30 * s, 2.5, ph); dot(q, x + 20 * s, y - 8 * s, 4 * s, P.pink, 1); }
    else if (style === 'open') { segRing(q, x, y, 30 * s, 5 * s, 7, [P.blue, P.violet, P.cream], .9, ph, .35, 4); dot(q, x, y, 7 * s, P.cream, 1); }
    else { for (let k = 0; k < 2; k++) { const c1 = [], c2 = []; for (let i = 0; i <= 12; i++) { const t = i / 12, xx = x - 80 * s + t * 160 * s, yy = y + Math.sin(t * Math.PI * 2.2 + k * Math.PI + ph) * 18 * s; c1.push([xx, yy]); c2.push([xx + 5 * s, yy + 10 * s]); }
        ribbon(q, c1, c2, k ? [P.peach, P.gold, P.cream] : [P.blue, P.violet, P.pink], .4, .9, 0); } }
    if (idx != null) dot(q, 6 + (hs % 5) * 2, h - 6, 2, [P.gold, P.blue, P.pink][idx % 3], .9);
  }

  // ---------- wiring ----------
  $('#beginBtn').addEventListener('click', begin);
  $('#retryBtn').addEventListener('click', begin);
  $('#songPill').addEventListener('click', () => mode === 'track' ? closeTrack() : openTrack());
  $('#trackBack').addEventListener('click', closeTrack);
  $('#trackPlay').addEventListener('click', e => playSong(e.currentTarget, '▶ Play my song so far'));
  $('#endPlay').addEventListener('click', e => playSong(e.currentTarget, '▶ Play my whole song'));
  $('#againBtn').addEventListener('click', restart);
  $('#muteBtn').addEventListener('click', e => { muted = !muted; if (master) master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, .02); e.currentTarget.setAttribute('aria-pressed', muted); e.currentTarget.setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound'); });
  addEventListener('keydown', e => {
    if (e.target.closest && e.target.closest('button,a') && (e.key === 'Enter' || e.key === ' ')) return;
    if (mode === 'story' && (e.key === '1' || e.key === '2')) choose(+e.key - 1);
    if (e.key === 'Escape' && mode === 'track') closeTrack();
  });
  // background tab / audio interruption: resume and keep reading the audio clock; nothing is inferred from frames
  document.addEventListener('visibilitychange', () => { if (!document.hidden && ctx && ctx.state !== 'running') ctx.resume(); });
  addEventListener('resize', layout);
  layout(); requestAnimationFrame(frame);

  // ?debug: a small read-out of the audio clock, boundary accuracy and frame rate (for testing on real devices)
  if (/[?&]debug/.test(location.search)) {
    const d = document.createElement('pre'); d.id = 'debug';
    d.style.cssText = 'position:fixed;right:6px;bottom:6px;z-index:9;margin:0;padding:6px 8px;max-width:96vw;white-space:pre-wrap;font:11px/1.35 ui-monospace,monospace;background:#000c;color:#bff4ff;border:1px solid #47acfe66;border-radius:8px;pointer-events:none';
    document.body.appendChild(d);
    setInterval(() => {
      const f = frames.filter(x => x > performance.now() - 2000), fps = f.length > 1 ? ((f.length - 1) / ((f[f.length - 1] - f[0]) / 1000)).toFixed(0) : '-';
      const loaded = Object.values(bufs).filter(Boolean).length, missing = Object.keys(bufs).filter(k => !bufs[k]);
      const T = timing[timing.length - 1];
      const tl = T ? `last: ${T.from}->${T.to}  grid ${T.grid.toFixed(6)} (err ${(Math.abs(T.grid - Math.round(T.grid)) * L * 1e6).toFixed(1)} us)  lead ${T.lead.toFixed(2)} s  ` + (T.committedAt ? `UI commit +${((T.committedAt - T.at) * 1000).toFixed(1)} ms` : 'held') : 'last: -';
      d.textContent = `audio ${ctx ? ctx.state + ' ' + ctx.currentTime.toFixed(3) + ' s  base latency ' + ((ctx.baseLatency || 0) * 1000).toFixed(1) + ' ms' : 'not started'}\n` +
        `mode ${mode}/${phase}  node ${node.id}  route ${route.length}  boundaries ${timing.filter(x => x.committedAt).length}\n${tl}\n` +
        `fps ${fps}  ${W}x${H} dpr ${dpr}  sounds ${loaded} decoded${missing.length ? ', missing ' + missing.join(' ') : ''}` + (perf ? `  playing frag ${perf.cur + 1}/${route.length}` : '');
    }, 250);
  }

  window.TOY = {
    get mode() { return mode; }, get phase() { return phase; }, get node() { return node.id; }, get route() { return route.map(f => f.id); },
    get t0() { return t0; }, get time() { return now(); }, get ctxState() { return ctx && ctx.state; }, get playing() { return perf ? perf.cur : -1; },
    timing, frames, choose, begin, L,
  };
})();
