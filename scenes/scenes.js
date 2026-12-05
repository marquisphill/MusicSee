// MusicSee · scene test: Docum as ChatGPT's super-object walking through every scene (neon style underneath).
// Story from story.js (window.STORY), audio events from events.js (window.EVENTS), drawing from neon.js.
(function () {
  const N = window.NEON, { P, rgba, dot, impact, ribbon, loop, wave, segRing, diamond, cr, smooth } = N;
  window.SO.init(window.SO_LIB);
  const S = window.STORY, EV = window.EVENTS, BAR = 60 / 175 * 4, L = 4 * BAR;
  const SND = document.body.dataset.snd || '../sounds/';
  const $ = s => document.querySelector(s);
  const cv = $('#cv'), g = cv.getContext('2d');
  const EMPTY = { kick: [], snare: [], hats: [], mid: [], high: [], pad: Array(64).fill(.3), sub: Array(64).fill(.2), hi: Array(64).fill(.2) };

  // ---------- scenes: location look + who is there by default ----------
  const SCENES = {
    S01: { loc: 'shop', cast: ['larry'], warm: .55 },
    S02: { loc: 'aisle', cast: ['hogarth', 'larry'], warm: .35 },
    S03: { loc: 'dump', cast: ['larry'], warm: .2 },
    S04: { loc: 'call', cast: ['larry'], warm: .25 },
    S05: { loc: 'porch', cast: ['hogarth'], warm: .7 },
  };
  const NAMES = { larry: /\bLarry\b/, hogarth: /\bHogarth\b/, martha: /\bMartha\b/, marcus: /\bMarcus\b/ };
  // ---------- decision looks, picked from the words in each choice ----------
  const STYLES = [
    { id: 'drink', re: /drink|swig|bar\b|bottle|wine|flask|liquor|shot|beer/i },
    { id: 'lie', re: /lie|blame|laugh it off|deny|pretend|cover|excuse|spilled|hide|secret/i },
    { id: 'honest', re: /own it|truth|honest|apolog|tell|admit|yeah|i'll be there|listen/i },
    { id: 'refuse', re: /closed|refuse|no\b|leave|walk|can't|won't|over my dead|stop|crazy/i },
    { id: 'go', re: /run|go\b|step out|confront|walk right in|follow|join|let .* in|accept|yes/i },
  ];
  const styleOf = (label, i) => { for (const s of STYLES) if (s.re.test(label)) return s.id; return i ? 'helix' : 'warm'; };

  // ---------- audio ----------
  let ctx, bufs = {}, cur = null, pending = null;
  async function load(id) { if (!id) return null; if (!bufs[id]) { try { const r = await fetch(SND + id + '.mp3'); if (!r.ok) throw 0; bufs[id] = await ctx.decodeAudioData(await r.arrayBuffer()); } catch (e) { bufs[id] = null; } } return bufs[id]; }
  function loopAt(buf, at) { if (!buf) return null; const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = 0;
    s.loopEnd = Math.max(1, Math.floor(buf.duration / L + 0.08)) * L; s.connect(master); s.start(at); return s; }
  let master;

  // ---------- layout ----------
  let W, H, U, dpr, land, bgCache = {}, glow, lay = {};
  const docum = new N.Docum();
  const chars = { larry: new N.Larry(), hogarth: new N.Hogarth(), martha: new N.Martha(), marcus: new N.Marcus() };
  Object.values(chars).forEach(c => { c.op = 0; c.target = 0; });
  let ws = 1, ox = 0, oy = 0; const WX = x => ox + x * 1600 * ws, WY = y => oy + y * 900 * ws;
  const depth = fy => .75 + (fy - .69) / .25 * .35; // feet height in world -> size
  let feetW = [.315, .85];
  function layout() {
    dpr = Math.min(devicePixelRatio || 1, 1.25); W = innerWidth; H = innerHeight; U = Math.min(H / 1080, W / 1300);
    ws = Math.max(W / 1600, H / 900); ox = (W - 1600 * ws) / 2; oy = (H - 900 * ws) / 2;
    cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
    land = W >= H * .9;
    lay = land ? { doc: [W * .28, H * .53], slots: [[W * .83, H * .58], [W * .7, H * .36], [W * .88, H * .3]], glassX: W * .66, A: [W * .47, H * .25], B: [W * .47, H * .79], one: [W * .5, H * .8] }
               : { doc: [W * .3, H * .62], slots: [[W * .8, H * .5], [W * .72, H * .3], [W * .25, H * .3]], glassX: W * .7, A: [W * .42, H * .3], B: [W * .42, H * .84], one: [W * .5, H * .84] };
    docum.u = U; Object.values(chars).forEach(c => c.u = U * (land ? 1 : .8));
    docum.x = WX(feetW[0]); docum.y = WY(feetW[1]);
    bgCache = {}; glow = null; placeButtons();
  }
  function background(loc) {
    if (bgCache[loc]) return bgCache[loc];
    const c = document.createElement('canvas'); c.width = W * dpr; c.height = H * dpr; const b = c.getContext('2d'); b.scale(dpr, dpr);
    const tint = { shop: '#22073F', aisle: '#0F0C3A', dump: '#1E0526', call: '#14052E', porch: '#2A0A3A' }[loc] || '#22073F';
    const gr = b.createRadialGradient(W * .45, H * .45, 40, W * .5, H * .5, Math.max(W, H) * .8); gr.addColorStop(0, tint); gr.addColorStop(.5, '#13032A'); gr.addColorStop(1, '#07010E'); b.fillStyle = gr; b.fillRect(0, 0, W, H);
    let s = { shop: 5, aisle: 9, dump: 13, call: 17, porch: 21 }[loc] || 3; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const skyCols = loc === 'aisle' ? [P.blue2, P.blue, P.indigo, P.violet] : loc === 'dump' ? [P.deep, P.plum, P.indigo, P.mag] : [P.indigo, P.violet, P.mag, P.blue2];
    if (loc !== 'aisle') { for (let l = 0; l < 3; l++) { const t = wave(-100, W + 100, H * .13 + l * 30 * U, 50 * U, 1.8 + l * .5 + s, .9), bt = wave(-100, W + 100, H * .13 + l * 30 * U + 60 * U, 40 * U, 2.4 + l * .5 + s, .9); ribbon(b, t, bt, skyCols, .06, .3, 12); }
      for (let i = 0; i < 60; i++) dot(b, R() * W, R() * H * .45, .8 + R() * 1.4, [P.blue, P.violet, P.cream][i % 3], .25 + R() * .3); }
    if (loc === 'aisle') { // long shelves: stacked horizontal ribbons, cool store light
      for (let r = 0; r < 4; r++) { const y = H * (.16 + r * .19); for (let l = 0; l < 3; l++) { const t = wave(-50, W + 50, y + l * 10 * U, 6 * U, r + l, .4, 10), bt = wave(-50, W + 50, y + l * 10 * U + 22 * U, 6 * U, r + l + .4, .4, 10); ribbon(b, t, bt, [P.blue2, P.blue, P.violet, P.indigo], .07, .45, 10); }
        for (let i = 0; i < 18; i++) diamond(b, (i + .5) / 18 * W + (R() - .5) * 30, y + 40 * U, (4 + R() * 5) * U, [P.blue, P.violet, P.peach][i % 3], .35); } }
    if (loc === 'dump') { // heaps of dim crystal debris and diamond litter
      for (let i = 0; i < 9; i++) { const x = R() * W, y = H * (.62 + R() * .3), sz = (30 + R() * 50) * U; for (let k = 0; k < 5; k++) { b.save(); b.globalCompositeOperation = 'lighter'; b.translate(x, y); b.rotate(-Math.PI / 2 + (k - 2) * .4 + R() * .2); b.beginPath(); b.moveTo(0, 0); b.lineTo(-sz * .12, sz * .5); b.lineTo(0, sz); b.lineTo(sz * .1, sz * .5); b.closePath(); b.fillStyle = N.lin(b, 0, 0, 0, sz, [P.deep, P.plum, P.indigo], .25); b.fill(); b.strokeStyle = rgba(P.plum, .4); b.stroke(); b.restore(); } }
      for (let i = 0; i < 70; i++) diamond(b, R() * W, H * (.55 + R() * .45), (2 + R() * 5) * U, [P.plum, P.indigo, P.gold, P.mag][i % 4], .3 + R() * .3); }
    // node-mesh ground everywhere but the aisle
    const rows = 8, cols = 24, pts = []; const y0 = H * .76;
    for (let j = 0; j < rows; j++) { const t = j / (rows - 1), y = y0 + Math.pow(t, 1.6) * (H - y0 + 40); pts.push([]);
      for (let i = 0; i < cols; i++) { const u = i / (cols - 1) - .5; pts[j].push([W / 2 + u * W * (1.1 + t * 1.6), y + Math.sin(u * 6 + t * 3 + s) * 16 * U + Math.sin(u * 13) * 5 * U]); } }
    const mc = loc === 'dump' ? [P.deep, P.plum, P.indigo] : loc === 'aisle' ? [P.blue2, P.blue, P.indigo] : [P.blue2, P.violet, P.mag, P.blue];
    b.save(); b.globalCompositeOperation = 'lighter';
    for (let j = 0; j < rows; j++) { b.beginPath(); cr(b, pts[j]); b.strokeStyle = N.lin(b, 0, 0, W, 0, mc, .14 + .1 * j / rows); b.lineWidth = 1.2; b.stroke(); }
    for (let i = 0; i < cols; i++) { b.beginPath(); cr(b, pts.map(r => r[i])); b.strokeStyle = rgba(mc[i % mc.length], .12); b.lineWidth = 1; b.stroke(); }
    b.restore(); pts.forEach((r, j) => r.forEach((p, i) => { if ((i + j) % 2 === 0) dot(b, p[0], p[1], 1.3 + j * .25, mc[(i + j) % mc.length], .5); }));
    const SL = (SOLAYERS[loc] || []); b.setTransform(1, 0, 0, 1, 0, 0); b.scale(dpr, dpr);
    for (const [id, r, o] of SL) SO.draw(b, id, WX(r[0]), WY(r[1]), r[2] * 1600 * ws, r[3] * 900 * ws, Object.assign({ glow: .5, ribbonAlpha: .4 }, o || {}));
    const out = { c, floor: pts.slice(1, 5).flatMap(r => r.filter(p => p[0] > W * .08 && p[0] < W * .92)) };
    return bgCache[loc] = out;
  }
  const S01I = window.SO_S01.instances.filter(i => !['SO.docum', 'SO.larry', 'SO.atmosphere'].includes(i.object)).sort((a, b) => a.layer - b.layer);
  const ALPHA = { 'SO.street': .6, 'SO.floor': .45, 'SO.shelf': .5, 'SO.door': .55, 'SO.checkout': .6, 'SO.pendant': .7, 'SO.ceiling-light': .7 };
  const SOLAYERS = {
    shop: S01I.map(i => [i.object, i.rect, { alpha: ALPHA[i.object] || .7, glow: i.object === 'SO.street' ? .35 : .55 }]),
    aisle: [['SO.floor', [0, .64, 1, .36], { alpha: .4 }], ['SO.shelf', [0, .08, .22, .68], { alpha: .55 }], ['SO.shelf', [.78, .08, .22, .68], { alpha: .55 }],
            ['SO.shelf', [.3, .2, .17, .5], { alpha: .45 }], ['SO.shelf', [.53, .2, .17, .5], { alpha: .45 }],
            ['SO.ceiling-light', [.1, .03, .25, .035], { alpha: .7 }], ['SO.ceiling-light', [.4, .03, .25, .035], { alpha: .7 }], ['SO.ceiling-light', [.7, .03, .25, .035], { alpha: .7 }]],
    dump: [['SO.street', [.05, .12, .9, .5], { alpha: .3, glow: .25 }], ['SO.floor', [0, .66, 1, .34], { alpha: .3 }]],
    call: [['SO.street', [0, .05, 1, .6], { alpha: .25, glow: .2 }]],
    porch: [['SO.street', [0, .04, 1, .58], { alpha: .45, glow: .3 }], ['SO.floor', [0, .64, 1, .36], { alpha: .4 }],
            ['SO.door', [.5, .14, .32, .54], { alpha: .6 }], ['SO.pendant', [.6, 0, .16, .3], { alpha: .75 }]],
  };
  function glowSprite() { if (glow) return glow; glow = document.createElement('canvas'); const gs = Math.ceil(760 * U); glow.width = glow.height = gs; const q = glow.getContext('2d');
    const wg = q.createRadialGradient(gs / 2, gs / 2, 4, gs / 2, gs / 2, gs / 2); wg.addColorStop(0, rgba(P.peach, .38)); wg.addColorStop(.6, rgba(P.plum, .1)); wg.addColorStop(1, rgba(P.plum, 0)); q.fillStyle = wg; q.fillRect(0, 0, gs, gs); return glow; }

  // ---------- state ----------
  let state = 'intro', t0 = 0, node = null, history = [], lastP = 0, lastT = 0, chosen = -1, tapT = 0, switchAt = 0, loops = 0;
  let choiceOp = 0, act = null, glassOpen = 0, shut = -9, replay = null, muted = false;
  const notesLive = [], impacts = [], knocks = [];
  const pos = t => ((t - t0) % L + L) % L;
  const crossed = (a, b, x) => a <= b ? (x > a && x <= b) : (x > a || x <= b);
  // lastP = -1 means 'just started': catch events from the downbeat without counting a loop
  const sceneOf = n => SCENES[n.id.slice(0, 3)] || SCENES.S01;
  const evOf = n => (n.sound && EV[n.sound]) || EMPTY;
  function cast(n) { const set = new Set(sceneOf(n).cast), txt = n.picked + ' ' + n.prompt; for (const k in NAMES) if (NAMES[k].test(txt)) set.add(k);
    if (/Larry walks off|Larry leaves|without Larry/i.test(txt)) set.delete('larry'); return [...set]; }
  function flags(hist) { // carry choices through the run (recomputed, so Back undoes them)
    let drink = 0, lie = 0, honest = 0; for (let i = 1; i < hist.length; i++) { const prev = S.nodes[hist[i - 1]], c = prev.choices.find(c => c.to === hist[i]); if (!c) continue; const st = styleOf(c.label, 0);
      if (st === 'drink') drink++; if (st === 'lie') lie++; if (st === 'honest') honest++; } return { drink, lie, honest }; }
  function applyFlags() { const f = flags(history); docum.tint = Math.min(1, f.drink * .34); docum.dim = Math.max(0, Math.min(.6, f.lie * .12 - f.honest * .06)); }

  function events(t, p0, p1) {
    const e = evOf(node), bg = background(sceneOf(node).loc);
    for (const [et, v] of e.kick) if (crossed(p0, p1, et)) { const p = bg.floor[Math.floor(Math.abs(Math.sin(et * 77.7 + node.id.length)) * bg.floor.length)];
      impacts.push({ x: p[0], y: p[1], t, c: [P.gold, P.peach, P.pink][Math.floor(et * 10) % 3], s: 1.2 + v * 1.6 }); docum.pulse(t); }
    const who = cast(node).map(k => chars[k]).filter(c => c.op > .3);
    for (const [et, v] of e.snare) if (crossed(p0, p1, et)) {
      const c = who[Math.floor(et * 3) % Math.max(1, who.length)];
      if (c) { c.jab(t); const kx = c.x - (c.h ? c.h * .05 : 70 * U), ky = c.y - (c.h ? c.h * .1 : 50 * U) + Math.sin(et * 31) * 30 * U;
        knocks.push({ x: kx, y: ky, t, s: .8 + v, d: Array.from({ length: 5 }, (_, i) => [Math.cos(i * 1.3 + et) * (20 + i * 9) * U, Math.sin(i * 1.7 + et) * (16 + i * 6) * U]) }); }
      else impacts.push({ x: W * .5 + Math.sin(et * 9) * W * .15, y: H * .2, t, c: P.cream, s: .9 });
    }
    for (const [et] of e.hats) if (crossed(p0, p1, et)) impacts.push({ x: (Math.abs(Math.sin(et * 51)) * .9 + .05) * W, y: H * (.08 + Math.abs(Math.cos(et * 23)) * .3), t, c: [P.blue, P.cream, P.violet][Math.floor(et * 7) % 3], s: .35, tiny: 1 });
    for (const [k, lo, hi, voice] of [['mid', 60, 72, 0], ['high', 80, 88, 1]]) for (const n of (e[k] || [])) if (crossed(p0, p1, n.t)) notesLive.push({ t, p: Math.max(0, Math.min(1, (n.m - lo) / (hi - lo))), v: n.v, voice });
  }

  function drawThreads(t) {
    const [cx0, cy0] = core(), span = 2.4, x0 = cx0 + 60 * U, x1 = Math.max(x0 + 260 * U, W * .66 - 30 * U), sp = (x1 - x0) / span;
    while (notesLive.length && t - notesLive[0].t > span) notesLive.shift();
    for (const voice of [0, 1]) {
      const ns = notesLive.filter(n => n.voice === voice); if (!ns.length) continue;
      const cols = voice ? [P.indigo, P.violet, P.blue, '#BFF4FF'] : [P.mag, P.peach, P.gold, P.cream];
      const sm = smooth(ns.map(n => { const a = t - n.t; return [x0 + a * sp, cy0 + (voice ? 50 : -50) * U - (n.p - .5) * 90 * U + Math.sin(a * 2.2 + t * 1.3 + voice * 2) * 34 * U * a]; }).reverse(), 2);
      if (sm.length > 3) { ribbon(g, sm.map(p => [p[0], p[1] - 10 * U]), sm.map((p, i) => [p[0], p[1] + (12 + Math.sin(i * .6 + t) * 8) * U]), cols, .14, .45, 0);
        g.save(); g.globalCompositeOperation = 'lighter';
        for (const [w, a] of [[12, .08], [4, .45], [1.6, .95]]) { g.beginPath(); cr(g, sm); const gr = g.createLinearGradient(sm[0][0], 0, sm[sm.length - 1][0], 0);
          gr.addColorStop(0, rgba(cols[3], a)); gr.addColorStop(.5, rgba(cols[1], a * .7)); gr.addColorStop(1, rgba(cols[0], 0)); g.strokeStyle = gr; g.lineWidth = w * U; g.stroke(); }
        g.restore(); }
      ns.forEach((n, i) => { const a = t - n.t, q = sm[ns.length - 1 - i]; if (!q) return; if (a < .6) impact(g, q[0], q[1], a, cols[2 + (i % 2)], (.5 + n.v) * U); else dot(g, q[0], q[1], U * (3.5 - a), cols[1 + (i % 2)], .7 * (1 - a / span)); });
    }
  }

  function drawLocation(t, loc, pad) {
    if (false) { const gx = lay.glassX, top = H * .16, bot = H * .8;
      for (let l = 0; l < 3; l++) { const off = (l - 1) * 16 * U + glassOpen * (l - 1) * 90 * U, lp = [], rp = [];
        for (let i = 0; i <= 10; i++) { const k = i / 10, y = top + (bot - top) * k, w = Math.sin(k * Math.PI * 1.1 + t * .4 + l) * 10 * U; lp.push([gx + off - 12 * U + w, y]); rp.push([gx + off + 12 * U + w, y]); }
        g.save(); g.globalCompositeOperation = 'lighter'; g.beginPath(); cr(g, lp); const r = rp.slice().reverse(); g.lineTo(r[0][0], r[0][1]); cr(g, r); g.closePath();
        g.fillStyle = N.lin(g, 0, top, 0, bot, [P.blue, P.violet, P.indigo, P.blue2], .08 + .04 * pad); g.fill(); g.lineWidth = 1.6; g.strokeStyle = N.lin(g, 0, top, 0, bot, [P.blue, P.violet, P.pink], .5); g.beginPath(); cr(g, lp); g.stroke(); g.restore(); } }
    if (loc === 'call') { const c = chars.larry; for (let i = 0; i < 3; i++) { const k = ((t * .6 + i / 3) % 1); segRing(g, c.x || W * .6, c.y || H * .5, (80 + k * 260) * U, 5 * U, 10, [P.gold, P.mag, P.indigo], .7 * (1 - k), t * .3 + i, .45, 5 + i); } }
    if (loc === 'porch') { const hg = chars.hogarth; segRing(g, hg.x || W * .8, hg.y || H * .5, 205 * U, 10 * U, 9, [P.gold, P.peach, P.pink, P.violet, P.blue], .55 + .2 * pad, t * .05, .35, 3); }
    const ca = t - shut; if (ca >= 0 && ca < 3) { const k = Math.min(1, ca / .4), fade = ca < 2 ? 1 : 1 - (ca - 2), x = shutAt[0], y = shutAt[1];
      segRing(g, x, y, (70 - 20 * k) * U, 7 * U, 8, [P.mag, P.plum, P.pink], .9 * fade, ca * .6, .45 - .35 * k); dot(g, x, y, 8 * U, P.mag, .8 * fade); }
    for (let i = knocks.length - 1; i >= 0; i--) { const k = knocks[i], a = t - k.t; if (a > .7) { knocks.splice(i, 1); continue; }
      impact(g, k.x, k.y, a, P.pink, k.s * U * 1.3, .7); k.d.forEach((d, j) => diamond(g, k.x + d[0] * (1 + a * 2), k.y + d[1] * (1 + a * 2), (5 + j) * U * (1 - a), [P.gold, P.pink, P.violet][j % 3], 1 - a / .7)); }
  }
  let shutAt = [0, 0];

  // ---------- decision shapes ----------
  function drawShape(style, x, y, s, t, a) {
    if (a <= .01) return; g.save(); g.globalAlpha = a;
    if (style === 'drink') { loop(g, x, y, 90 * s, 42 * s, .2, [P.plum, P.mag, P.pink, P.deep], .38, 44 * s, 2.5, t * .5); loop(g, x + 12 * s, y - 6 * s, 56 * s, 26 * s, -.4, [P.mag, P.violet, P.pink], .3, 24 * s, 3, t * .7);
      for (let k = 0; k < 20; k++) { const q = k / 20 * Math.PI * 2 + t * .3; dot(g, x + Math.cos(q) * 130 * s, y + Math.sin(q) * 55 * s, (1.5 + k % 3) * s, [P.mag, P.pink, P.plum][k % 3], .6); } }
    else if (style === 'lie') { for (let i = 0; i < 3; i++) loop(g, x + (i - 1) * 18 * s, y + (i - 1) * 8 * s, (70 - i * 14) * s, (38 - i * 6) * s, .4 + i * .5 + Math.sin(t * .4 + i) * .15, [P.deep, P.indigo, P.violet, P.plum], .26, 22 * s, 2, t * .3 + i); }
    else if (style === 'honest') { loop(g, x - 40 * s, y, 70 * s, 40 * s, -.3 + Math.sin(t * .5) * .1, [P.cream, P.peach, P.gold, P.cream], .35, 34 * s, 1.5, t * .4); loop(g, x + 40 * s, y, 70 * s, 40 * s, .3 - Math.sin(t * .5) * .1, [P.gold, P.peach, P.cream], .3, 30 * s, 1.5, t * .4 + 2); dot(g, x, y, 10 * s, P.cream, .95); }
    else if (style === 'refuse') { segRing(g, x, y, 62 * s, 8 * s, 9, [P.mag, P.plum, P.indigo, P.violet], .85, t * .5, .3); segRing(g, x, y, 40 * s, 4 * s, 12, [P.pink, P.mag], .6, -t * .7, .5, 9); dot(g, x, y, 8 * s, P.mag, .9); }
    else if (style === 'go' || style === 'warm') { for (let k = 0; k < 2; k++) { const c1 = [], c2 = []; for (let i = 0; i <= 16; i++) { const q = i / 16, xx = x - 130 * s + q * 260 * s, yy = y + 34 * s - q * 68 * s + Math.sin(q * Math.PI * 2.5 + k * Math.PI + t * 1.5) * 28 * s; c1.push([xx, yy]); c2.push([xx + 6 * s, yy + 14 * s]); }
        ribbon(g, c1, c2, k ? [P.peach, P.gold, P.cream] : [P.pink, P.peach, P.gold], .35, .9, 0); } dot(g, x + 132 * s, y - 36 * s, 8 * s, P.cream, 1); }
    else if (style === 'continue') { segRing(g, x, y, 46 * s, 5 * s, 6, [P.blue, P.violet, P.cream], .8, t * .8, .4, 4); for (let k = 0; k < 3; k++) dot(g, x - 20 * s + k * 20 * s, y, (3 + k) * s, P.cream, .4 + k * .25); }
    else { for (let k = 0; k < 2; k++) { const c1 = [], c2 = []; for (let i = 0; i <= 16; i++) { const q = i / 16, yy = y - 70 * s + q * 140 * s, xx = x + Math.sin(q * Math.PI * 3 + t * 1.2 + k * Math.PI) * 50 * s; c1.push([xx, yy]); c2.push([xx + 14 * s, yy + 6 * s]); }
        ribbon(g, c1, c2, k ? [P.blue, P.violet, P.blue2] : [P.indigo, P.blue, '#BFF4FF'], .3, .9, 0); } }
    g.restore();
  }
  function choicePos(i, n) { return n === 1 ? lay.one : i ? lay.B : lay.A; }
  function drawChoices(t, pad) {
    const cs = node.choices; if (!cs.length) return;
    cs.forEach((c, i) => { const st = cs.length === 1 ? 'continue' : styleOf(c.label, i), [x, y] = choicePos(i, cs.length);
      let a = state === 'idle' ? choiceOp : 0; if (state === 'pending') a = i === chosen ? 1 : Math.max(0, 1 - (t - tapT) / .5);
      const s = U * (1 + .05 * pad + (state === 'pending' && i === chosen ? Math.min(.25, (t - tapT) / (switchAt - tapT) * .25) : 0));
      drawShape(st, x, y, s, t, a); });
  }

  // ---------- frame ----------
  function frame() {
    requestAnimationFrame(frame); if (!node) return;
    const t = ctx ? ctx.currentTime : performance.now() / 1000, dt = Math.min(.1, (t - lastT) || .016); lastT = t;
    if (pending && t >= switchAt) commit();
    const p = pos(t);
    if (t < t0) { /* before the downbeat */ } else { if (state !== 'intro') { events(t, lastP, p); if (p < lastP && lastP >= 0) onLoop(t); } lastP = p; }
    const sc = sceneOf(node), e = evOf(node), idx = Math.min(63, Math.floor(p / L * 64)), pad = e.pad[idx], sub = e.sub[idx], bg = background(sc.loc);
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.drawImage(bg.c, 0, 0, W, H);
    g.save(); g.globalCompositeOperation = 'lighter'; const fg = g.createLinearGradient(0, H * .74, 0, H); fg.addColorStop(0, rgba(P.indigo, .12 * sub)); fg.addColorStop(1, rgba(P.indigo, 0)); g.fillStyle = fg; g.fillRect(0, H * .74, W, H * .26);
    const gs = glowSprite(), warm = sc.warm * (1 - docum.tint * .3); g.globalAlpha = Math.min(1, (.45 + .55 * pad) * warm * 1.4); const cc = core(); g.drawImage(gs, cc[0] - gs.width / 2, cc[1] - gs.height / 2); g.restore();
    for (let i = impacts.length - 1; i >= 0; i--) { const m = impacts[i], a = t - m.t; if (a > .6) { impacts.splice(i, 1); continue; } if (m.tiny) diamond(g, m.x, m.y, 4 * U * (1 - a / .6), m.c, 1 - a / .6); else impact(g, m.x, m.y, a, m.c, m.s * U * 1.4); }
    drawLocation(t, sc.loc, pad);
    drawThreads(t);
    drawChoices(t, pad);
    if (act) { let k = Math.min(1, Math.max(0, (t - act.t0) / (act.t1 - act.t0))); k = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      const path = act.path, sg = Math.min(path.length - 2, Math.floor(k * (path.length - 1))), f = k * (path.length - 1) - sg;
      const nx = path[sg][0] + (path[sg + 1][0] - path[sg][0]) * f, ny = path[sg][1] + (path[sg + 1][1] - path[sg][1]) * f;
      docum.vx = (nx - docum.x) / dt; docum.x = nx; docum.y = ny; if (act.on) act.on(k, t); if (t >= act.t1) { act = null; docum.vx = 0; } } else { docum.vx *= .8; docum.x = WX(feetW[0]); docum.y = WY(feetW[1]); }
    // characters ease toward their slot and presence
    const here = cast(node); let si = 0; const drawLater = [];
    for (const k in chars) { const c = chars[k], on = here.includes(k); c.target = on ? 1 : 0;
      if (on) { const fw = slotFor(k, si++); c.fx = c.fx == null ? fw[0] : c.fx + (fw[0] - c.fx) * Math.min(1, dt * 1.2); c.fy = c.fy == null ? fw[1] : c.fy + (fw[1] - c.fy) * Math.min(1, dt * 1.2); }
      c.op += (c.target - c.op) * Math.min(1, dt * 1.8); if (c.fx == null) continue;
      const sx = WX(c.fx), sy = WY(c.fy);
      if (k === 'larry') { const h = .52 * 900 * ws * depth(c.fy); c.x = sx; c.y = sy - h * .6; c.h = h;
        const draw = () => SO.draw(g, 'SO.larry', sx - h * .25, sy - h * .97, h * .5, h, { alpha: c.op, glow: .7, rot: { arm: (t - c.hit < .25) ? 10 : -4 } });
        if (c.fy < feetW[1]) draw(); else drawLater.push(draw); }
      else { c.x = sx; c.y = sy - 200 * U * depth(c.fy); c.draw(g, t); } }
    drawDocum(t, dt); drawLater.forEach(f => f());
    if (state === 'idle') { choiceOp = Math.min(1, Math.max(0, (t - t0 - BAR) / BAR)); if (replay) choiceOp = 0; }
    $('#choices').style.opacity = state === 'idle' ? choiceOp : 0; $('#choices').classList.toggle('live', state === 'idle' && choiceOp > .3);
    if (state === 'pending') $('#fill').style.width = (Math.min(1, (t - tapT) / (switchAt - tapT)) * 100).toFixed(1) + '%';
  }
  let facing = 1, walkPh = 0;
  function docBox() { const h = .55 * 900 * ws * depth(feetW[1]), w = h * .4525; return [docum.x - w * .53, docum.y - h * .97, w, h]; }
  function core() { const [x, y, w, h] = docBox(); return [x + w * (facing > 0 ? .525 : .475), y + h * .4]; }
  function slotFor(k, i) {
    const loc = sceneOf(node).loc;
    if (k === 'larry' && loc === 'shop') return glassOpen ? [.56, .8] : [.505, .63];
    if (loc === 'call') return [.62, .82];
    return [[.8, .84], [.9, .8], [.7, .78]][Math.min(i, 2)];
  }
  function drawDocum(t, dt) {
    const dx = docum.vx; if (Math.abs(dx) > 20) facing = dx > 0 ? 1 : -1;
    const sp = Math.min(1, Math.abs(dx) / (600 * U)); walkPh += Math.abs(dx) * dt / (60 * U);
    const amt = Math.min(1, sp * 3), sw = Math.sin(walkPh) * 10 * amt, bob = Math.abs(Math.cos(walkPh)) * 4 * U * amt;
    const [x, y, w, h] = docBox(); const e = Math.max(0, 1 - (t - docum.hit) / .25);
    if (sp > .05) for (let k = 1; k < 4; k++) SO.draw(g, 'SO.docum', x - facing * k * 26 * U * sp * 2, y - bob, w, h, { mirror: facing < 0, alpha: .16 / k, glow: .3, hide: ['core'] });
    SO.draw(g, 'SO.docum', x, y - bob, w, h, { mirror: facing < 0, rot: { 'front-leg': -sw, 'rear-leg': sw, arm: sw * .6, face: Math.sin(t * .8) * 2, hair: Math.sin(t * .8) * 2 },
      ribbonAlpha: .55 + .4 * sp, tint: { color: 'violet', amt: docum.tint * .35 }, dim: docum.dim, hide: ['core'] });
    const [cx, cy0] = core(), cy = cy0 - bob, cc = docum.tint > .5 ? P.violet : P.blue;
    N.impact(g, cx, cy, t - docum.hit, cc, U * .9, .45); dot(g, cx, cy, U * 9 * (1 + .35 * e), cc, 1 - docum.dim * .3);
    g.save(); g.globalCompositeOperation = 'lighter'; g.translate(cx, cy); g.rotate(-.35); g.beginPath(); g.ellipse(0, 0, w * .75, w * .25, 0, 0, 7); g.strokeStyle = rgba(P.blue, .35); g.lineWidth = 1.3; g.stroke(); g.restore();
    for (let k = 0; k < 3; k++) { const a = t * 1.1 + k * 2.1, ex = Math.cos(a) * w * .75, ey = Math.sin(a) * w * .25; dot(g, cx + ex * Math.cos(-.35) - ey * Math.sin(-.35), cy + ex * Math.sin(-.35) + ey * Math.cos(-.35), U * 3.4, k ? P.pink : P.cream, .9); }
  }
  function destFor(st, loc) {
    const D = { shop: { go: [.45, .72], refuse: [.45, .72], drink: [.68, .82], honest: [.62, .85], lie: [.6, .86], continue: [1.12, .86], helix: [.6, .86], warm: [.45, .74] },
      aisle: { go: [.6, .84], refuse: [.25, .86], drink: [.75, .86], honest: [.55, .82], lie: [.4, .76], continue: [1.12, .86], helix: [.38, .74], warm: [.6, .84] },
      porch: { go: [.62, .8], refuse: [.3, .88], drink: [.8, .86], honest: [.6, .82], lie: [.45, .86], continue: [1.12, .86], helix: [.45, .8], warm: [.62, .8] } };
    return (D[loc] || D.aisle)[st] || [.5, .84];
  }
  function walkTo(target, t0, t1, via) { const pts = [[feetW[0], feetW[1]]].concat(via || [], [target]);
    act = { t0, t1, path: pts.map(p => [WX(p[0]), WY(p[1])]), on: k => { const n = pts.length - 1, sg = Math.min(n - 1, Math.floor(k * n)), f = k * n - sg; feetW = [pts[sg][0] + (pts[sg + 1][0] - pts[sg][0]) * f, pts[sg][1] + (pts[sg + 1][1] - pts[sg][1]) * f]; } }; }
  function onLoop(t) {
    loops++;
    if (replay) { if (replay.i < replay.list.length - 1) { replay.i++; go(replay.list[replay.i], true); } else { replay = null; $('#songBtn').textContent = '▶ Play your whole song'; } return; }
    if (state === 'idle' && node.kind === 'cutscene' && loops >= 1 && node.choices.length === 1) choose(0);
  }

  // ---------- flow ----------
  function setNode(id) {
    node = S.nodes[id]; applyFlags(); loops = 0; notesLive.length = 0; glassOpen = 0;
    for (const k in chars) chars[k].slotOverride = null;
    if (/lets Larry in|rings him up/i.test(node.picked + node.prompt)) glassOpen = 1;
    $('#where').innerHTML = node.scene + ' <span>bars ' + node.bars + '</span>';
    $('#picked').textContent = node.picked.replace(/^Cutscene: /, ''); $('#prompt').textContent = node.prompt;
    const c = $('#caption'); c.classList.remove('fade'); void c.offsetWidth; c.classList.add('fade');
    $('#nosound').hidden = !!(node.sound && bufs[node.sound] !== null && EV[node.sound]);
    $('#backBtn').disabled = history.length < 2;
    $('#songBtn').hidden = node.choices.length > 0;
    renderButtons();
  }
  function renderButtons() {
    const box = $('#choices'); box.innerHTML = '';
    node.choices.forEach((c, i) => { const b = document.createElement('button'); b.className = 'choice'; b.setAttribute('aria-label', c.label);
      b.innerHTML = '<span></span>'; b.firstChild.textContent = c.label; b.onclick = () => choose(i); box.appendChild(b); });
    placeButtons();
  }
  function placeButtons() { if (!node) return; const bs = $('#choices').children, n = node.choices.length;
    [...bs].forEach((el, i) => { const p = choicePos(i, n), s = (n === 1 ? 100 : 130) * U; el.style.left = (p[0] - s / 2) + 'px'; el.style.top = (p[1] - s / 2) + 'px'; el.style.width = el.style.height = s + 'px'; }); }

  async function go(id, immediate) {
    const n = S.nodes[id]; const buf = await load(n.sound);
    for (const x of [cur, pending]) if (x && x.src) try { x.src.stop(); } catch (e) {}
    pending = null; act = null; state = 'idle'; t0 = ctx.currentTime + .06; lastP = -1;
    cur = { id, src: loopAt(buf, t0) }; if (!immediate) history.push(id); setNode(id);
    feetW = [.315, .85]; for (const k in chars) { chars[k].fx = null; chars[k].fy = null; }
  }
  async function choose(i) {
    if (state !== 'idle' || (choiceOp < .3 && node.kind !== 'cutscene')) return;
    const c = node.choices[i]; if (!c) return;
    chosen = i; state = 'pending'; tapT = ctx.currentTime;
    const next = S.nodes[c.to], st = node.choices.length === 1 ? 'continue' : styleOf(c.label, i);
    $('#pending').classList.add('on'); $('#pendingText').textContent = c.label.replace(/\s*▸$/, '') + '…';
    const buf = await load(next.sound);
    let at = t0 + Math.ceil((ctx.currentTime - t0 + .05) / L) * L; if (at - ctx.currentTime < BAR * .75) at += L;
    switchAt = at; if (cur.src) cur.src.stop(at); pending = { id: c.to, src: loopAt(buf, at) };
    // Docum walks it out until the loop ends, across the floor of this scene
    const loc = sceneOf(node).loc, dst = destFor(st, loc);
    if (st === 'refuse') { shutAt = choicePos(i, node.choices.length); walkTo([dst[0] - .04, dst[1] + .06], tapT, at, [dst]); setTimeout(() => { if (state === 'pending') shut = ctx.currentTime; }, (at - tapT) * 500); }
    else if (st === 'lie') walkTo([feetW[0] + .02, feetW[1]], tapT, at, [[feetW[0] + .12, feetW[1] + .03], [feetW[0] - .05, feetW[1] + .02]]);
    else if (st === 'drink') walkTo([dst[0] - .06, dst[1] + .03], tapT, at, [dst]);
    else walkTo(dst, tapT, at);
  }
  function commit() {
    t0 = switchAt; cur = pending; pending = null; state = 'idle'; lastP = -1; history.push(cur.id);
    $('#pending').classList.remove('on'); $('#fill').style.width = '0';
    if (S.nodes[cur.id].id.slice(0, 3) !== node.id.slice(0, 3) || feetW[0] > 1 || feetW[0] < 0) { feetW = [-.08, .86]; walkTo([.3, .85], t0, t0 + BAR * 1.5); }
    setNode(cur.id);
  }
  function back() { if (history.length < 2 || replay) return; history.pop(); const id = history[history.length - 1]; go(id, true); }
  function playSong() { if (replay) { replay = null; go(history[history.length - 1], true); $('#songBtn').textContent = '▶ Play your whole song'; return; }
    replay = { list: history.slice(), i: 0 }; $('#songBtn').textContent = '■ Stop'; go(replay.list[0], true); }

  async function start() {
    $('#intro').classList.add('gone');
    const el = document.documentElement; if (el.requestFullscreen && !document.fullscreenElement) el.requestFullscreen().catch(() => {});
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.connect(ctx.destination); await ctx.resume();
    $('#loading').classList.add('on'); history = []; const startId = (location.hash.slice(1).replace('-', '_') in S.nodes) ? location.hash.slice(1).replace('-', '_') : S.start;
    await go(startId); $('#loading').classList.remove('on');
    // preload this scene's sounds in the background
    Object.values(S.nodes).filter(n => n.id.slice(0, 3) === startId.slice(0, 3)).forEach(n => load(n.sound));
  }

  $('#startBtn').onclick = start; $('#backBtn').onclick = back; $('#songBtn').onclick = playSong;
  $('#restartBtn').onclick = () => { replay = null; history = []; go(S.start); };
  $('#muteBtn').onclick = () => { muted = !muted; if (master) master.gain.value = muted ? 0 : 1; $('#muteBtn').textContent = muted ? '🔇' : '🔊'; };
  $('#fsBtn').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {});
  addEventListener('keydown', e => { if (e.key === '1') choose(0); if (e.key === '2') choose(1); if (e.key === 'ArrowLeft' || e.key === 'Backspace') back(); });
  addEventListener('resize', () => { layout(); });
  layout(); frame();
  window.GAME = { start, choose, back, get state() { return state; }, get node() { return node && node.id; }, get history() { return history.slice(); } };
})();
