// One full-screen beat: Scene 5 · Hogarth's Porch · "Late for Sunday dinner" (S05_C00, bars 73–76).
(function () {
  const A = window.MS_ASSETS, { Sprite, Pool, Docum, RM } = window.MSE;
  const BAR = 60 / 175 * 4, L = 4 * BAR;
  const SND = document.body.dataset.snd || '../sounds/';
  const ST = A.story, EV = A.events;
  const $ = s => document.querySelector(s);
  const art = $('#art'), ui = $('#ui');

  const NODES = {
    S05_C00: { picked: 'Sunday evening. Docum is late for dinner.', prompt: 'Hogarth: "Dinner\'s getting cold."' },
    S05_C01: { picked: 'Docum runs straight to Hogarth\'s.', prompt: 'Out of breath on the porch, Docum hears Larry through the screen door pitching "national."' },
    S05_C02: { picked: 'Docum stops for a bottle of wine (and a quick drink).', prompt: 'Docum arrives late, smelling of liquor. Hogarth\'s face drops.' },
  };

  // ---------- audio ----------
  let ctx, bufs = {}, cur = null, pending = null;
  async function load(id) {
    if (bufs[id]) return bufs[id];
    const r = await fetch(SND + id + '.mp3'); bufs[id] = await ctx.decodeAudioData(await r.arrayBuffer());
    return bufs[id];
  }
  function loopAt(buf, at, offset = 0) {
    const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = 0;
    s.loopEnd = Math.max(1, Math.floor(buf.duration / L + 0.08)) * L;
    s.connect(ctx.destination); s.start(at, offset); return s;
  }

  // ---------- scene ----------
  let W, H, U, sc;
  function layout() {
    W = innerWidth; H = innerHeight; U = Math.min(H, W * 0.75) / 100;
    if (sc) sc.place();
  }
  function build() {
    art.innerHTML = '';
    const s = {};
    const town = ST['W.town'].palette, s5 = ST.S05.palette, hog = ST['C.hogarth'].palette, lar = ST['C.larry'].palette;
    // Layer 1: the world. EL03 veils tinted by the town and Scene 5 ("warm offset membrane").
    s.veil = new Sprite(art, 'EL03', { pal: s5, w: 0.4 });
    s.townA = new Sprite(art, 'EL03', { pal: town, w: 0.36, layer: 1 });
    s.townB = new Sprite(art, 'EL03', { pal: town, w: 0.5, layer: 1 });
    // Hogarth's porch: his soft folded glow (EL03) over a sub-bass slab (EL08) = the house he holds up.
    s.porch = new Sprite(art, 'EL08', { pal: hog, w: 0.5, layer: 2 });
    s.hogarth = new Sprite(art, 'EL03', { pal: hog, w: 0.55, layer: 2 });
    // Larry: already inside. Slanted, compressed stabs, faint behind the screen door; they press on the snare.
    s.larry = new Sprite(art, 'EL12', { pal: lar, w: 0.55, layer: 2 });
    s.larry.skew = -14; s.larry.sy = 0.78;
    // The road between them: kick fold underfoot, arp fragments along the way, snare facets, hats at the edges.
    s.kick = new Sprite(art, 'EL04', { pal: s5, w: 0.3 });
    s.arp1 = new Pool(art, 'EL01', { pal: s5, w: 0.3, life: 0.45 });
    s.arpA = new Pool(art, 'EL02', { pal: ['#55B7F1', '#55B7F1', '#AD58EF', '#55B7F1'], w: 0.35, max: 6, life: 0.45 });
    s.arpB = new Pool(art, 'EL02', { pal: ['#F77AB8', '#F326A6', '#F77AB8', '#FFAD89'], w: 0.35, max: 6, life: 0.45 });
    s.snare = new Pool(art, 'EL05', { pal: s5, w: 0.25, life: 0.3, peak: 0.7 });
    s.hats = new Pool(art, 'EL06', { max: 6, life: 0.18, peak: 0.6 });
    // Docum, the player.
    s.docum = new Docum(art);
    // Decisions: visual elements that fade in. Run = EL13 riser in the sober palette; wine = EL09 liquid slide in the drink palette.
    s.dRun = new Sprite(art, 'EL13', { pal: ST['F.sober'].palette, w: 0.55, layer: 7 });
    s.dWine = new Sprite(art, 'EL09', { pal: ST['F.drink'].palette, w: 0.55, layer: 7 });
    s.place = function () {
      s.veil.x = W / 2; s.veil.y = H / 2; s.veil.size = Math.max(W, H) * 1.25;
      s.townA.x = W * 0.25; s.townA.y = H * 0.3; s.townA.size = Math.max(W, H) * 0.8;
      s.townB.x = W * 0.8; s.townB.y = H * 0.75; s.townB.size = Math.max(W, H) * 0.7;
      const land = W >= H * 0.9;
      s.porchX = W * (land ? 0.8 : 0.66); s.porchY = H * (land ? 0.5 : 0.24);
      s.docHome = land ? [W * 0.17, H * 0.52] : [W * 0.3, H * 0.74];
      if (!s.docum.action && state === 'intro' || state === 'idle') s.docum.place(s.docHome[0], s.docHome[1], U);
      s.docum.u = U;
      s.runPos = land ? [W * 0.52, H * 0.27] : [W * 0.74, H * 0.53]; s.winePos = land ? [W * 0.42, H * 0.7] : [W * 0.26, H * 0.47];
      layoutChoices();
    };
    sc = s; s.place();
  }

  // ---------- state ----------
  let state = 'intro', t0 = 0, curId = 'S05_C00', lastPos = 0, lastT = 0, choiceT = null, chosen = -1;
  let switchAt = 0, tapT = 0, kickFlashes = [], endShown = false, loopsInNext = 0;
  let choiceOp = 0, drinkW = 0, hogWarm = 0.5, larryOp = 0.22;

  function pos(t) { return ((t - t0) % L + L) % L; }
  function crossed(a, b, x) { return a <= b ? (x > a && x <= b) : (x > a || x <= b); }

  function onEvents(t, p0, p1) {
    const ev = EV[curId];
    for (const [et, v] of ev.kick) if (crossed(p0, p1, et)) {
      sc.kick.vel = 0; // size pulse always; accent flash capped at 3/s
      kickFlashes = kickFlashes.filter(x => t - x < 1);
      sc.kick.hit(t, kickFlashes.length < 3 ? v : v * 0.3); if (kickFlashes.length < 3) kickFlashes.push(t);
      sc.docum.beat(t, v);
    }
    for (const [et, v] of ev.snare) if (crossed(p0, p1, et)) {
      sc.snare.spawn(t, v, s => { const k = Math.sin(et * 91.7); s.x = W * (0.45 + 0.18 * k); s.y = H * (0.2 + 0.08 * Math.cos(et * 13)); s.size = U * 20; s.rot = k * 30; });
      sc.larry.hit(t, v * 0.8);
    }
    for (const [et, v] of ev.hats) if (crossed(p0, p1, et)) {
      sc.hats.spawn(t, v, s => { const k = Math.sin(et * 57.3), side = k > 0 ? 1 : 0; s.x = side ? W - U * 6 : U * 6; s.y = H * (0.5 + 0.4 * Math.cos(et * 23)); s.size = U * 9; s.rot = et * 200; });
    }
    if (ev.arps) {
      const [a1, a2] = ev.arps, half = L / 2;
      const ax = sc.docHome[0], ay = sc.docHome[1], bx = sc.porchX, by = sc.porchY;
      const len = Math.hypot(bx - ax, by - ay), nx = -(by - ay) / len, ny = (bx - ax) / len;
      const road = (p, off) => { const f = 0.15 + 0.7 * (p / L); return [ax + (bx - ax) * f + nx * off, ay + (by - ay) * f + ny * off]; };
      for (const n of a1) if (crossed(p0, p1, n.t)) {
        const p01 = (n.m - 58) / 28, v = Math.min(1, 0.4 + n.v * 2.5);
        if (n.t < half) sc.arp1.spawn(t, v, s => { [s.x, s.y] = road(n.t, (p01 - 0.5) * U * 40); s.size = U * 16; s.rot = (p01 - 0.5) * 80; });
        else sc.arpA.spawn(t, v, s => { [s.x, s.y] = road(n.t, -U * 12 - p01 * U * 8); s.size = U * 18; s.rot = (p01 - 0.5) * 50; s.sx = 1.2; });
        sc.docum.note(t, p01, v);
      }
      for (const n of a2) if (crossed(p0, p1, n.t)) {
        const p01 = (n.m - 79) / 31, v = Math.min(1, 0.4 + n.v * 2.5);
        sc.arpB.spawn(t, v, s => { [s.x, s.y] = road(n.t, U * 12 - p01 * U * 8); s.size = U * 18; s.rot = -(p01 - 0.5) * 50; s.sx = 1.2; });
      }
    }
    if (crossed(p0, p1, 0.001) && curId === 'S05_C00') { sc.hogarth.hit(t, 1); buzz(); }
  }
  function envAt(arr, p) { return arr[Math.min(arr.length - 1, Math.floor(p / L * arr.length))]; }

  function frame() {
    requestAnimationFrame(frame);
    if (!sc) return;
    const t = ctx ? ctx.currentTime : performance.now() / 1000, dt = Math.min(0.1, t - lastT || 0.016); lastT = t;
    if (pending && t >= switchAt) commit();
    const p = pos(t);
    if (state !== 'intro') { onEvents(t, lastPos, p); if (p < lastPos && curId !== 'S05_C00') loopsInNext++; }
    lastPos = p;
    const ev = EV[curId], pad = envAt(ev.pad, p), sub = envAt(ev.sub, p), drift = RM ? 0.3 : 1;

    // world
    sc.veil.rot = Math.sin(t * 2 * Math.PI * 0.008) * 8 * drift; sc.veil.op = 0.1 + 0.16 * pad; sc.veil.render(t);
    sc.townA.rot = 20 + Math.sin(t * 0.05) * 10 * drift; sc.townA.op = 0.07 + 0.06 * pad; sc.townA.render(t);
    sc.townB.rot = -30 + Math.cos(t * 0.04) * 10 * drift; sc.townB.op = 0.07; sc.townB.render(t);
    // Hogarth: attract (S05.motion) pulls his glow toward Docum within 8% of the screen.
    const pull = state === 'intro' ? 0 : (0.5 + 0.5 * Math.sin(t * 0.4)) * 0.04 * W;
    const hx = sc.porchX - pull * (chosen === 1 ? -0.5 : 1);
    sc.hogarth.x = hx; sc.hogarth.y = sc.porchY - U * 6; sc.hogarth.size = U * 62; sc.hogarth.rot = Math.sin(t * 0.3) * 6 * drift;
    sc.hogarth.op = 0.18 + 0.4 * hogWarm; sc.hogarth.render(t);
    sc.porch.x = hx; sc.porch.y = sc.porchY + U * 20; sc.porch.size = U * 46; sc.porch.sy = 0.55 + 0.45 * sub; sc.porch.op = 0.35 + 0.4 * sub; sc.porch.render(t);
    sc.larry.x = hx + U * 9; sc.larry.y = sc.porchY - U * 4; sc.larry.size = U * 18; sc.larry.op = larryOp; sc.larry.render(t);
    sc.kick.x = W * 0.5; sc.kick.y = H * 0.93; sc.kick.size = U * 30; sc.kick.sy = 0.45; sc.kick.op = 0.45; sc.kick.render(t);
    sc.arp1.render(t); sc.arpA.render(t); sc.arpB.render(t); sc.snare.render(t); sc.hats.render(t);

    // decisions fade in during bar 2 of the first loop, then breathe with the pad
    if (state === 'idle') {
      const since = t - t0;
      choiceOp = Math.min(1, Math.max(0, (since - BAR) / BAR));
      $('#choices').style.opacity = choiceOp; $('#choices').classList.toggle('live', choiceOp > 0.3);
    }
    for (const [i, d] of [[0, sc.dRun], [1, sc.dWine]]) {
      const P = i ? sc.winePos : sc.runPos;
      let op = choiceOp, size = U * 24 * (1 + 0.05 * pad);
      if (state === 'pending' || state === 'after') {
        const k = Math.min(1, (t - tapT) / 0.5);
        op = i === chosen ? (state === 'after' ? Math.max(0, 1 - (t - switchAt) / 0.6) : 1) : Math.max(0, 1 - k);
        if (i === chosen) size *= 1 + 0.25 * Math.min(1, (t - tapT) / Math.max(0.2, switchAt - tapT));
      }
      d.x = P[0]; d.y = P[1]; d.size = size; d.rot = Math.sin(t * 0.6 + i * 2) * 8 * drift; d.op = op; d.render(t);
    }

    // Docum
    sc.docum.update(t, dt);
    if (state === 'pending') {
      const k = Math.min(1, (t - tapT) / (switchAt - tapT));
      $('#fill').style.width = (k * 100).toFixed(1) + '%';
      if (chosen === 1) { drinkW = Math.min(ST['F.drink'].weightPerChoice || 0.11, drinkW + dt * 0.05); sc.docum.wobble = drinkW * 6; sc.docum.clarity = 1 - drinkW * 2; }
    }
    if (state === 'after' && loopsInNext >= 1 && !endShown) { endShown = true; $('#end').classList.add('on'); }
  }

  function buzz() {
    const b = $('#buzz'); b.classList.remove('on'); void b.offsetWidth; b.classList.add('on');
  }

  function layoutChoices() {
    const c = $('#choices').children;
    [[sc.runPos, c[0]], [sc.winePos, c[1]]].forEach(([P, el]) => {
      el.style.left = (P[0] - U * 14) + 'px'; el.style.top = (P[1] - U * 14) + 'px';
      el.style.width = el.style.height = (U * 28) + 'px';
    });
  }

  async function choose(i) {
    if (state !== 'idle' || choiceOp < 0.3) return;
    chosen = i; state = 'pending'; tapT = ctx.currentTime;
    const next = i ? 'S05_C02' : 'S05_C01';
    $('#choices').classList.remove('live'); $('#choices').style.opacity = 0;
    $('#pending').classList.add('on');
    $('#pendingText').textContent = i ? 'Stopping for wine…' : 'Running to Hogarth\'s…';
    const buf = await load(next);
    let at = t0 + Math.ceil((ctx.currentTime - t0 + 0.05) / L) * L;
    if (at - ctx.currentTime < BAR * 0.75) at += L; // leave time for Docum's action to read
    switchAt = at;
    cur.src.stop(at);
    pending = { id: next, src: loopAt(buf, at) };
    // Docum's action runs exactly until the loop boundary.
    const D = sc.docum, from = [D.x, D.y];
    if (i === 0) {
      const r = sc.runPos; D.act([from, [(from[0] + r[0]) / 2, (from[1] + r[1]) / 2 + U * 4], [r[0], r[1] + U * 6], [sc.porchX - U * 16, sc.porchY + U * 4]], tapT, at);
    } else {
      const w = sc.winePos;
      D.act([from, [w[0] - U * 4, w[1] - U * 8], [w[0] + U * 2, w[1] - U * 6], [(w[0] + sc.porchX) / 2, (w[1] + sc.porchY) / 2 + U * 6]], tapT, at);
      setTimeout(() => { if (chosen === 1) D.addCarry('EL09', ST['F.drink'].palette); }, Math.max(0, (at - tapT) * 0.45 * 1000));
    }
  }

  function commit() {
    t0 = switchAt; cur = pending; curId = pending.id; pending = null; state = 'after'; lastPos = 0; loopsInNext = 0;
    sc.arp1.clear(); sc.arpA.clear(); sc.arpB.clear();
    $('#pending').classList.remove('on');
    const n = NODES[curId];
    $('#picked').textContent = n.picked; $('#prompt').textContent = n.prompt;
    $('#caption').classList.remove('fade'); void $('#caption').offsetWidth; $('#caption').classList.add('fade');
    if (chosen === 0) { hogWarm = 0.9; larryOp = 0.5; }          // warm porch; Larry audible through the door
    else { hogWarm = 0.15; larryOp = 0.35; sc.hogarth.div.style.filter = 'saturate(.55)'; } // his face drops
  }

  async function start() {
    $('#intro').classList.add('gone');
    const el = document.documentElement;
    if (el.requestFullscreen && !document.fullscreenElement) el.requestFullscreen().catch(() => {});
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    await ctx.resume();
    $('#loading').classList.add('on');
    const buf = await load('S05_C00');
    load('S05_C01'); load('S05_C02');
    $('#loading').classList.remove('on');
    reset(buf);
  }
  function reset(buf) {
    if (cur) try { cur.src.stop(); } catch (e) {}
    if (pending) try { pending.src.stop(); } catch (e) {}
    pending = null; chosen = -1; curId = 'S05_C00'; endShown = false; choiceOp = 0; drinkW = 0; hogWarm = 0.5; larryOp = 0.22;
    build(); layout();
    t0 = ctx.currentTime + 0.08; lastPos = L - 0.01; state = 'idle';
    cur = { id: 'S05_C00', src: loopAt(buf || bufs.S05_C00, t0) };
    sc.docum.place(sc.docHome[0], sc.docHome[1], U);
    $('#end').classList.remove('on'); $('#fill').style.width = '0';
    $('#picked').textContent = NODES.S05_C00.picked; $('#prompt').textContent = '';
    $('#caption').classList.remove('fade'); void $('#caption').offsetWidth; $('#caption').classList.add('fade');
  }

  // ---------- wiring ----------
  $('#startBtn').onclick = start;
  $('#replay').onclick = () => reset();
  $('#fsBtn').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {});
  [...$('#choices').children].forEach((b, i) => b.onclick = () => choose(i));
  addEventListener('keydown', e => { if (e.key === '1') choose(0); if (e.key === '2') choose(1); });
  addEventListener('resize', layout);
  build(); layout(); frame();
  window.BEAT = { start, choose, get state() { return state; }, get t() { return ctx && ctx.currentTime; } };
})();
