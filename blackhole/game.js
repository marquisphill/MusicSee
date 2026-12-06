// Black Hole Dots · the game.
// Drag the black hole to swallow dots. Each swallowed wave brings a bigger one (1, 2, 4, 6, 8...).
// Then the storm hits on the song's drop: hundreds of dots explode into a bigger universe, and you clean them all up before time runs out.
(function () {
  const { P, CHOICES, DEFAULT, clone, loadLocalConfig, loadSong, secTime, chopSec } = window.BHD;
  const $ = (id) => document.getElementById(id);
  const cv = $('cv'); let g = cv.getContext('2d');
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const params = new URLSearchParams(location.search);
  // Four clearly different dot colours. Each wave picks one as the target: only those count, the rest are decoys.
  // Colour-blind safe: four colours far apart in brightness and hue (white, yellow, blue, orange; blue against orange stays
  // distinct for every common type of colour blindness), and every colour also has its own shape, so no one has to tell them apart by colour alone.
  const DOT_TYPES = [
    // pluck version: each shape has its own 6-note scale (all inside C major). The sound file is the scale's first note; the rest are pitched from it.
    { c: '#FFFFFF', name: 'white',  shape: 'circle',   glyph: '●', sound: 'sounds/circle-C5.wav',   hz: 523.25, scale: 'C major pentatonic', steps: [0, 2, 4, 7, 9, 12] },
    { c: '#FFE14D', name: 'yellow', shape: 'triangle', glyph: '▲', sound: 'sounds/triangle-A4.wav', hz: 440.00, scale: 'A aeolian',          steps: [0, 2, 3, 5, 7, 8] },
    { c: '#3D9BFF', name: 'blue',   shape: 'square',   glyph: '■', sound: 'sounds/square-G4.wav',   hz: 392.00, scale: 'G mixolydian',       steps: [0, 2, 4, 5, 7, 9] },
    { c: '#FF5A1F', name: 'orange', shape: 'plus',     glyph: '✚', sound: 'sounds/plus-D5.wav',     hz: 587.33, scale: 'D dorian',           steps: [0, 2, 3, 5, 7, 9] },
  ];
  const DOT_COLS = DOT_TYPES.map((t) => t.c);
  const TYPE_OF = Object.fromEntries(DOT_TYPES.map((t) => [t.c, t]));
  const COL_NAME = new Proxy({}, { get: (_, c) => TYPE_OF[c] ? `${TYPE_OF[c].glyph} ${TYPE_OF[c].name}` : '' });
  const ALL_COLS = [P.cream, P.peach, P.gold, P.pink, P.mag, P.plum, P.violet, P.indigo, P.blue2, P.blue];

  // ---------- drawing helpers (same glow language as the album game) ----------
  const rgbCache = {};
  function rgba(h, a) { let c = rgbCache[h]; if (!c) { const n = parseInt(h.slice(1), 16); c = rgbCache[h] = [n >> 16, (n >> 8) & 255, n & 255]; }
    return `rgba(${c[0]},${c[1]},${c[2]},${Math.max(0, Math.min(1, a)).toFixed(3)})`; }
  const spriteCache = {};
  function sprite(c) { let s = spriteCache[c]; if (s) return s; s = document.createElement('canvas'); s.width = s.height = 64; const q = s.getContext('2d');
    const gr = q.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.18, rgba(c, 1)); gr.addColorStop(.45, rgba(c, .35)); gr.addColorStop(1, rgba(c, 0));
    q.fillStyle = gr; q.fillRect(0, 0, 64, 64); return spriteCache[c] = s; }
  function glow(x, y, r, c, a = 1) { if (a <= .01 || r <= 0) return; g.globalAlpha = Math.min(1, a); g.drawImage(sprite(c), x - r * 4, y - r * 4, r * 8, r * 8); g.globalAlpha = 1; }
  function ring(x, y, r, c, a, w) { if (a <= .01 || r <= 0) return; g.lineWidth = w * 4; g.strokeStyle = rgba(c, a * .14); g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke();
    g.lineWidth = w; g.strokeStyle = rgba(c, a); g.stroke(); }
  function arc(x, y, r, a0, a1, c, a, w) { g.lineWidth = w * 3.5; g.strokeStyle = rgba(c, a * .16); g.beginPath(); g.arc(x, y, r, a0, a1); g.stroke();
    g.lineWidth = w; g.strokeStyle = rgba(c, a); g.stroke(); }
  // A dot drawn as its shape: solid fill, a dark edge for contrast, and a soft glow behind it. Hollow for level 3 crystals.
  function shape(x, y, r, c, kind, a, rot = 0, hollow = false) {
    if (a <= .01) return; glow(x, y, r * .7, c, a * .55);
    g.save(); g.globalCompositeOperation = 'source-over'; g.globalAlpha = Math.min(1, a); g.translate(x, y); g.rotate(rot); g.beginPath();
    if (kind === 'circle') g.arc(0, 0, r, 0, 7);
    else if (kind === 'triangle') { const k = r * 1.35; g.moveTo(0, -k); g.lineTo(k * .866, k * .5); g.lineTo(-k * .866, k * .5); g.closePath(); }
    else if (kind === 'square') { const k = r * .9; g.rect(-k, -k, k * 2, k * 2); }
    else { const k = r * 1.15, w = r * .42; g.moveTo(-w, -k); g.lineTo(w, -k); g.lineTo(w, -w); g.lineTo(k, -w); g.lineTo(k, w); g.lineTo(w, w); g.lineTo(w, k);
      g.lineTo(-w, k); g.lineTo(-w, w); g.lineTo(-k, w); g.lineTo(-k, -w); g.lineTo(-w, -w); g.closePath(); }
    g.lineJoin = 'round';
    if (hollow) { g.lineWidth = r * .32; g.strokeStyle = c; g.stroke(); }
    else { g.fillStyle = c; g.fill(); g.lineWidth = r * .18; g.strokeStyle = 'rgba(16,1,34,.85)'; g.stroke(); }
    g.restore();
  }
  // Dots are drawn from pre-made pictures (glow + shape), one per colour and shape, so a storm of a thousand dots stays smooth.
  const dotSprites = {};
  function dotSprite(c, kind, hollow) { const key = c + kind + hollow; let sp = dotSprites[key]; if (sp) return sp;
    sp = document.createElement('canvas'); sp.width = sp.height = 160; const q = g; g = sp.getContext('2d'); shape(80, 80, 24, c, kind, 1, 0, hollow); g = q; return dotSprites[key] = sp; }
  function drawDot(x, y, r, c, kind, a, rot, hollow) {
    const sp = dotSprite(c, kind, hollow); g.globalAlpha = Math.min(1, a);
    const k = r * 80 / 24; // the sprite is 160px with the shape 24px across its middle, glow included
    if (rot) { g.save(); g.translate(x, y); g.rotate(rot); g.drawImage(sp, -k, -k, k * 2, k * 2); g.restore(); }
    else g.drawImage(sp, x - k, y - k, k * 2, k * 2);
    g.globalAlpha = 1; }
  function diamond(x, y, s, c, a, rot = 0) { g.save(); g.translate(x, y); g.rotate(Math.PI / 4 + rot);
    g.fillStyle = rgba(c, a * .22); g.fillRect(-s, -s, s * 2, s * 2); g.fillStyle = rgba(c, a); g.fillRect(-s * .45, -s * .45, s * .9, s * .9); g.restore(); }
  const rnd = (a, b) => a + Math.random() * (b - a), pick = (arr) => arr[(Math.random() * arr.length) | 0];
  const ease = (k) => k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;

  // ---------- screen + camera ----------
  let W = 0, H = 0, DPR = 1;
  function resize() { DPR = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = W * DPR; cv.height = H * DPR; makeStars(); }
  const cam = { z: 1, from: 1, to: 1, t0: 0, dur: 0 };
  function zoomTo(z, dur) { cam.from = cam.z; cam.to = z; cam.t0 = clock(); cam.dur = dur; }
  // The universe is sized by where the camera is heading, so dots from the drop fly straight into the bigger universe while it zooms out.
  function bounds() { const z = Math.min(cam.z, cam.dur ? cam.to : cam.z); return { hx: W / 2 / z, hy: H / 2 / z }; }
  function toWorld(sx, sy) { return [(sx - W / 2) / cam.z, (sy - H / 2) / cam.z]; }

  // Stars live in world space, so zooming out pulls them toward the middle and the universe feels bigger.
  let stars = [], flatStars = null;
  function makeStars() {
    stars = []; const ex = W / 2 / .1, ey = H / 2 / .1;
    for (let i = 0; i < 1600; i++) { const k = Math.pow(Math.random(), .62); const a = Math.random() * 7;
      stars.push([Math.cos(a) * k * ex, Math.sin(a) * k * ey, pick(ALL_COLS), rnd(.25, .9)]); }
    flatStars = document.createElement('canvas'); flatStars.width = W * DPR; flatStars.height = H * DPR; const q = flatStars.getContext('2d');
    const neb = q.createRadialGradient(W * DPR * .5, H * DPR * .5, 0, W * DPR * .5, H * DPR * .5, Math.max(W, H) * DPR * .75);
    neb.addColorStop(0, '#1d0640'); neb.addColorStop(.6, '#12022a'); neb.addColorStop(1, P.bg); q.fillStyle = neb; q.fillRect(0, 0, W * DPR, H * DPR);
  }

  // ---------- audio ----------
  let ctx = null, buffer = null, cfg = clone(DEFAULT), songLabel = 'No song loaded: placeholder beat', muted = false, master = null;
  const clock = () => ctx ? ctx.currentTime : performance.now() / 1000;
  function beatSec() { return 60 / cfg.bpm; }

  // ---------- pluck mode (plucks.html) ----------
  // No song plays. The song's bar grid still runs silently to time the waves and storms,
  // and every dot makes its own sound when the hole swallows it: each shape has its own note (sounds/ folder, swap in your own files).
  const PLUCK = !!window.BHD_PLUCK, plucks = {};
  let pluckVoices = 0; const lastPluck = {}, noteIdx = {};
  async function loadPlucks() {
    await Promise.all(DOT_TYPES.map(async (t) => { try { const r = await within(5000, fetch(t.sound)); if (r && r.ok) plucks[t.c] = await ctx.decodeAudioData(await r.arrayBuffer()); } catch (e) {} }));
  }
  // While the thumb ring exists, a chord loop plays (sounds/ring-chords.wav: C - Am - F - G, one bar each, 4 bars at 175 BPM).
  // It starts on the next bar of the silent grid, gets louder as the ring gets denser, and fades out when the ring splits or is gone.
  const chords = { buf: null, src: null, gain: null, on: false };
  async function loadChords() { try { const r = await within(8000, fetch('sounds/ring-chords.wav')); if (r && r.ok) chords.buf = await ctx.decodeAudioData(await r.arrayBuffer()); } catch (e) {} }
  function chordsTick(now) {
    if (!PLUCK || !ctx || !chords.buf) return;
    let ringN = 0; for (const d of S.dots) if (d.ring && !d.dying) ringN++;
    const want = ringN >= 12 || (chords.on && ringN > 0);
    if (want && !chords.on) {
      const bar = beatSec() * 4, c = music.cur, at = c ? c.start + Math.ceil((now - c.start) / bar - .02) * bar : now + .05;
      const g = ctx.createGain(), src = ctx.createBufferSource(); g.gain.value = 0; g.connect(master);
      src.buffer = chords.buf; src.loop = true; src.connect(g); src.start(Math.max(now + .02, at));
      chords.src = src; chords.gain = g; chords.on = true;
    }
    if (chords.on) {
      const level = want ? .35 + .5 * Math.min(1, ringN / 400) : 0;          // denser ring = fuller chords
      chords.gain.gain.setTargetAtTime(level, ctx.currentTime, want ? .25 : .35);
      if (!want) { const src = chords.src; try { src.stop(ctx.currentTime + 1.6); } catch (e) {} chords.src = chords.gain = null; chords.on = false; }
    }
  }
  function pluck(c) {
    if (!PLUCK || !ctx || muted) return; const now = ctx.currentTime, t = TYPE_OF[c] || DOT_TYPES[0];
    if (now - (lastPluck[c] || 0) < .035 || pluckVoices > 14) return;       // a storm swallows hundreds at once: keep it a flurry, not a wall
    lastPluck[c] = now; pluckVoices++;
    const i = noteIdx[c] || 0; noteIdx[c] = (i + 1) % t.steps.length; const rate = Math.pow(2, t.steps[i] / 12);  // next note of this shape's scale, then cycle
    const g = ctx.createGain(); g.gain.value = .55; g.connect(master);
    let src;
    if (plucks[c]) { src = ctx.createBufferSource(); src.buffer = plucks[c]; src.playbackRate.value = rate; src.connect(g); src.start(now); }
    else { src = ctx.createOscillator(); src.type = 'triangle'; src.frequency.value = t.hz * rate; src.connect(g);  // stand-in if a file is missing
      g.gain.setValueAtTime(.5, now); g.gain.exponentialRampToValueAtTime(.001, now + .3); src.start(now); src.stop(now + .32); }
    src.onended = () => { pluckVoices--; };
  }

  // Plays sections of the song back to back on the bar grid. Asks the game which section comes next a moment before each one ends.
  const music = {
    cur: null, next: null, srcs: [],
    start(when) { this.cur = null; this.next = null; this.queue(when); this.cur = this.next; this.next = null; },
    queue(when) { const s = game.nextSection(when); this.play(s, when); this.next = { ...s, start: when, end: when + s.dur }; },
    tick(now) {
      if (!this.cur) return;
      if (!this.next && now > this.cur.end - .35) this.queue(this.cur.end);
      if (this.next && now >= this.next.start) { this.cur = this.next; this.next = null; game.onSection(this.cur.kind, now); }
    },
    stopAll() { for (const s of this.srcs) { try { s.stop(); } catch (e) {} } this.srcs = []; this.cur = this.next = null; },
    beat(now) { if (!this.cur) return now / beatSec(); return (now - this.cur.start) / beatSec(); },
    play(s, when) {
      if (PLUCK) return;
      if (buffer) {
        const src = ctx.createBufferSource(), gn = ctx.createGain(); src.buffer = buffer; src.connect(gn); gn.connect(master);
        gn.gain.setValueAtTime(0, when); gn.gain.linearRampToValueAtTime(1, when + .006);
        gn.gain.setValueAtTime(1, when + s.dur - .006); gn.gain.linearRampToValueAtTime(0, when + s.dur);
        src.start(when, Math.max(0, s.off), s.dur); this.srcs.push(src); src.onended = () => { this.srcs = this.srcs.filter((x) => x !== src); };
      } else synth(s, when);
    },
  };
  // Placeholder beat when no song is loaded, so the timing and the drop still work.
  function synth(s, when) {
    const b = beatSec(), n = Math.round(s.dur / b);
    for (let i = 0; i < n; i++) {
      const t = when + i * b, o = ctx.createOscillator(), gn = ctx.createGain(); o.connect(gn); gn.connect(master);
      o.frequency.setValueAtTime(s.kind === 'drop' ? 130 : 110, t); o.frequency.exponentialRampToValueAtTime(40, t + .12);
      gn.gain.setValueAtTime(s.kind === 'build' ? .35 : .6, t); gn.gain.exponentialRampToValueAtTime(.001, t + .22); o.start(t); o.stop(t + .25);
      if (s.kind !== 'build') { const h = ctx.createOscillator(), hg = ctx.createGain(); h.type = 'square'; h.frequency.value = 6200 + (i % 2) * 900; h.connect(hg); hg.connect(master);
        hg.gain.setValueAtTime(.025, t + b / 2); hg.gain.exponentialRampToValueAtTime(.0005, t + b / 2 + .05); h.start(t + b / 2); h.stop(t + b / 2 + .06); }
    }
    if (s.kind === 'drop') { const len = ctx.sampleRate * 1.2, nb = ctx.createBuffer(1, len, ctx.sampleRate), d = nb.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); const src = ctx.createBufferSource(), gn = ctx.createGain();
      src.buffer = nb; gn.gain.value = .35; src.connect(gn); gn.connect(master); src.start(when); }
  }

  // ---------- game state ----------
  const S = {
    phase: 'title', L: 0, lv: null, wave: 0, released: 0, totalReleased: 0, captured: 0, timeLeft: 0, dropAt: 0,
    target: '#FFFFFF', spots: [], storm: null, hole2: null, hole: { x: 0, y: 0, r: 30, a: 1, neon: false, flash: 0, drag: null, moved: false, old: null },
    dots: [], sucked: [], streams: [], surge: 0, lastStep: -1, fx: [], elements: [], dust: [], shards: [],
    decision: null, decided: [], banner: null, transition: null, lastT: 0,
  };

  const game = {
    onSection(kind, now) { if (S.storm && S.storm.phase === 'A' && kind !== 'drop' && S.phase === 'clean') splitRing(now); },
    nextSection(when) {
      const lv = S.lv || cfg.levels[0];
      if (S.phase === 'dropwait') { const d = cfg.drops[lv.drop] || cfg.drops[0]; S.phase = 'drop'; S.dropAt = when; return { ...secTime(cfg, d), kind: 'drop' }; }
      if (S.phase === 'build' || S.phase === 'title' || S.phase === 'transition') return { ...secTime(cfg, lv.build), kind: 'build' };
      return { ...secTime(cfg, lv.clean), kind: 'clean' };
    },
  };

  function levelScale(lv) { return lv.element === 'crystal' ? 1 / lv.zoom : 1; }
  function holeRadius(lv) { return lv.element === 'crystal' ? 36 / lv.zoom : 30; }
  function dotRadius(lv) { return lv.element === 'crystal' ? 10 / lv.zoom : 7; }
  function cruise(lv) { return 120 / Math.sqrt(lv.zoom); }

  function startLevel(i, opts = {}) {
    S.L = i; S.lv = cfg.levels[i]; const lv = S.lv;
    if (params.get('fast')) lv.wavesToDrop = Math.min(lv.wavesToDrop, 3);
    S.spots = []; S.storm = null; S.target2 = null; S.wave = 0; S.released = 0; S.captured = 0; S.timeLeft = lv.timer; S.dots = []; S.sucked = []; S.streams = []; S.elements = []; S.decision = null; S.decided = [];
    hideDecision();
    if (Math.abs(cam.z - lv.zoom) > .001) { if (opts.instant) cam.z = cam.from = cam.to = lv.zoom; else zoomTo(lv.zoom, 1); }
    const h = S.hole; h.r = holeRadius(lv); h.neon = lv.element === 'crystal';
    // once the second hole has appeared it stays for the rest of the game
    if (S.hole2) { const h2 = S.hole2; h2.r = h.r; h2.neon = h.neon; h2.drag = null; h2.born = clock(); h2.a = 1; }
    if (opts.center) { h.x = 0; h.y = 0; }
    S.phase = 'build'; S.banner = { text: lv.name, sub: i === 0 ? (ctrl === 'pad' ? 'Drag anywhere to steer the black hole' : 'Hold near the black hole and sweep to scoop up dots') : (opts.sub || 'Starts with one again'), t0: clock() };
    spawnWave(); hud();
  }
  function waveCount(w) { return w === 0 ? 1 : w * 2; }
  function newTarget() { const prev = S.target; S.target = pick(DOT_COLS.filter((c) => c !== prev)); S.announce = { t0: clock(), c: S.target }; S.shapeSince = clock(); S.shapeWaves = 0; hud(); }
  // Early waves are tiny, so a shape stays in play for at least 2 waves and 12 seconds before the next one is announced.
  const SHAPE_MIN_WAVES = 2, SHAPE_MIN_SEC = 12;
  const shapeDone = () => S.wave <= 1 || (S.shapeWaves >= SHAPE_MIN_WAVES && clock() - S.shapeSince >= SHAPE_MIN_SEC);
  const decoyCol = () => pick(DOT_COLS.filter((c) => c !== S.target && c !== S.target2));
  // Pluck version: when there are two spotlights, the left one (hole 2's) has a second target shape, S.target2.
  const spotCol = (i) => (S.spots[i] && S.spots[i].c) || S.target;
  const holeCol = (hh) => (hh === S.hole2 && S.target2) ? S.target2 : S.target;
  function secondTarget(now) {
    if (!PLUCK || S.spots.length < 2) return;
    S.target2 = pick(DOT_COLS.filter((c) => c !== S.target)); S.spots[0].c = S.target2; S.spots[1].c = S.target;
    for (const d of S.dots) if (d.c === S.target2) d.c = decoyCol();     // the new shape only exists inside its spotlight
    S.announce = { t0: now + .9, c: S.target2 }; hud();
  }
  // After the drop, a dot shows the target colour only while the spotlight is on it.
  const colOf = (d) => d.ring ? S.target : (S.spots.length && d.lit) ? spotCol(d.si) : d.c;
  const isTarget = (d) => { const c = colOf(d); return (c === S.target || (S.target2 && c === S.target2)) && !d.dying; };
  const targetsLeft = () => { let n = 0; for (const d of S.dots) if (S.spots.length ? !d.dying : isTarget(d)) n++; return n; };
  // Leftover decoys fade away when a wave or level is done, so the next one starts clean.
  function fadeDecoys() { const t = clock(); for (const d of S.dots) if (!d.dying) d.dying = t; }
  function spawnWave() {
    const n = waveCount(S.wave); S.wave++; fadeDecoys(); if (shapeDone()) newTarget(); S.shapeWaves++;
    for (let i = 0; i < n; i++) spawnDot(null, null, true, null, null, S.target);
    for (let i = 0; i < n; i++) spawnDot(null, null, true, null, null, decoyCol());
    hud();
  }
  function spawnDot(x, y, safe, vx, vy, col) {
    const lv = S.lv, { hx, hy } = bounds(), r = dotRadius(lv), h = S.hole;
    if (x == null) { let tries = 0; do { x = rnd(-hx + r * 3, hx - r * 3); y = rnd(-hy + r * 3, hy - r * 3); tries++; }
      while (safe && tries < 30 && Math.hypot(x - h.x, y - h.y) < h.r * 6); }
    if (vx == null) { const a = Math.random() * 7, v = cruise(lv) * rnd(.7, 1.2); vx = Math.cos(a) * v; vy = Math.sin(a) * v; }
    const d = { x, y, vx, vy, r, c: col || pick(DOT_COLS), born: clock(), spin: rnd(-2, 2), kind: lv.element };
    S.dots.push(d); if (S.spots.length || d.c === S.target) { S.released++; S.totalReleased++; }
    if (S.fx.length < 80) S.fx.push({ x, y, t0: clock(), c: d.c, s: r / 5, life: .5 });
    return d;
  }

  // ---------- decisions ----------
  function maybeDecision() {
    const dec = S.lv.decisions.find((d) => d.afterWave === S.wave && !S.decided.includes(d));
    if (!dec) return; S.decided.push(dec); S.decision = { dec, t0: clock(), until: clock() + Math.max(8, chopSec(cfg)) };
    const c = CHOICES[dec.kind]; $('optA').textContent = c.a; $('optB').textContent = c.b; $('decide').hidden = false;
    requestAnimationFrame(() => $('decide').classList.add('on'));
  }
  function hideDecision() { $('decide').classList.remove('on'); $('decide').hidden = true; }
  function choose(side) {
    if (!S.decision) return; const { dec } = S.decision, c = CHOICES[dec.kind]; S.decision = null; hideDecision();
    if (side === dec.correct) {
      const lv = S.lv, { hx, hy } = bounds(), s = 46 / lv.zoom;
      const el = { type: c.element, x: rnd(-hx * .6, hx * .6), y: rnd(-hy * .55, hy * .55), s, t0: clock(), ph: Math.random() * 7, cols: elementCols(c.element) };
      S.elements.push(el); toast(`${side === 'a' ? c.a : c.b}: +${lv.bonus} dots in the storm`);
      for (let i = 0; i < 3; i++) S.fx.push({ x: el.x, y: el.y, t0: clock() + i * .08, c: el.cols[i % el.cols.length], s: s / 14, life: .8 });
    } else toast(`${side === 'a' ? c.a : c.b}: nothing happens`, true);
  }
  function elementCols(type) { return { ring: [P.gold, P.pink, P.mag, P.blue], ribbon: [P.blue, P.indigo, P.violet, P.pink], crystal: [P.cream, P.blue, P.violet, P.pink], orbit: [P.peach, P.gold, P.mag, P.violet] }[type]; }
  let toastTimer = 0;
  function toast(text, dim, col) { const t = $('toast'); t.textContent = text; t.classList.toggle('dim', !!dim); t.style.color = col || ''; t.style.textShadow = col ? `0 0 14px ${col}88` : ''; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 2200); }

  // ---------- the drop ----------
  function explode() {
    const lv = S.lv, h = S.hole; S.phase = 'clean'; hideDecision(); S.decision = null;
    zoomTo(lv.zoomTo, 1.8);
    const { hx, hy } = { hx: W / 2 / lv.zoomTo, hy: H / 2 / lv.zoomTo };
    const v = cruise(lv);
    // the base burst: half blasts out of the black hole, half pops into existence across the new universe.
    // Every dot comes in a decoy colour; the spotlight paints the ones it touches in the colour to catch.
    fadeDecoys(); newTarget();
    const R = Math.min(W, H) * .17 / lv.zoomTo, sa = Math.random() * 7;
    if (S.hole2) { const { hx: bx } = { hx: W / 2 / lv.zoomTo }; // two holes: two spotlights from the start, one per half
      S.spots = [-1, 1].map((half) => ({ x: half * bx * .45, y: 0, vx: 0, vy: 0, R, tx: half * bx * .45, ty: 0, next: clock() + 1, half }));
      S.storm = { t0: clock(), perf: 0, phase: 'B', lastPerfect: -9 }; secondTarget(clock()); }
    else { S.spots = [{ x: h.x + Math.cos(sa) * R * 2.2, y: h.y + Math.sin(sa) * R * 2.2, vx: 0, vy: 0, R, tx: 0, ty: 0, next: 0 }];
      S.storm = { t0: clock(), perf: 0, phase: 'A', lastPerfect: -9 }; }
    for (let i = 0; i < lv.burst; i++) {
      const col = decoyCol();
      if (i % 2) { const a = Math.random() * 7, sp = v * rnd(2.5, 6); spawnDot(h.x + Math.cos(a) * h.r * 1.4, h.y + Math.sin(a) * h.r * 1.4, false, Math.cos(a) * sp, Math.sin(a) * sp, col); }
      else spawnDot(rnd(-hx * .95, hx * .95), rnd(-hy * .95, hy * .95), true, null, null, col);
    }
    // each visual element earned by a right answer explodes into bonus dots
    for (const el of S.elements) {
      for (let i = 0; i < lv.bonus; i++) { const a = Math.random() * 7, sp = v * rnd(2, 5.5); spawnDot(el.x, el.y, false, Math.cos(a) * sp, Math.sin(a) * sp, decoyCol()); }
      for (let i = 0; i < 26; i++) { const a = i / 26 * 7 + rnd(-.1, .1), sp = el.s * rnd(3, 7); S.shards.push({ x: el.x, y: el.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, c: pick(el.cols), t0: clock(), s: el.s * .12, rot: Math.random() * 7 }); }
      for (let i = 0; i < 4; i++) S.fx.push({ x: el.x, y: el.y, t0: clock() + i * .07, c: el.cols[i], s: el.s / 8, life: 1.1 });
    }
    S.fx.push({ x: h.x, y: h.y, t0: clock(), c: P.cream, s: 6, life: 1.2 }, { x: h.x, y: h.y, t0: clock() + .1, c: P.mag, s: 9, life: 1.4 });
    S.elements = []; S.flash = 1; hud();
  }

  function levelDone() {
    const next = cfg.levels[S.L + 1];
    if (!next) return finish();
    if (next.element !== S.lv.element) {
      // the big perspective shift: the old hole is now too small to see, the dots become pixels, and a new neon hole shows up
      S.phase = 'transition'; S.transition = { t0: clock(), dur: 3.2, next: S.L + 1 }; zoomTo(next.zoom, 3);
      S.hole.old = { x: S.hole.x, y: S.hole.y, r: S.hole.r };
      const ex = W / 2 / next.zoom, ey = H / 2 / next.zoom;
      S.dust = []; for (let i = 0; i < 700; i++) { const a = Math.random() * 7, sp = rnd(4, 18) / next.zoom * .2;
        S.dust.push({ x: rnd(-ex, ex), y: rnd(-ey, ey), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, c: pick(ALL_COLS), born: clock() + Math.random() * 2 }); }
      toast('The universe got bigger');
    } else startLevel(S.L + 1);
  }
  function finish() {
    S.phase = 'done'; hideDecision();
    if (buffer && !PLUCK) { music.stopAll(); const src = ctx.createBufferSource(); src.buffer = buffer; src.connect(master); src.start(ctx.currentTime + .05, Math.max(0, cfg.offset)); music.srcs.push(src); }
    showPanel('Universe clean', `You released ${S.totalReleased} dots and swallowed every one.`, buffer && !PLUCK ? 'The full song is playing.' : '', 'Play again');
  }
  function fail() {
    S.phase = 'fail'; hideDecision(); S.decision = null;
    showPanel("Time's up", `${targetsLeft()} ${COL_NAME[S.target]} dots are still loose in ${S.lv.name}.`, '', 'Try this level again');
  }
  function showPanel(title, body, small, btn) { $('panelTitle').textContent = title; $('panelBody').textContent = body; $('panelSmall').textContent = small; $('panelBtn').textContent = btn; $('panel').hidden = false; }

  // ---------- input: a small grip circle sits beside the hole, so your finger never covers the hole ----------
  // Phill's "point outward" arm (Dec 6), continuous version: the arm angle follows your thumb across the screen, no flip.
  //   thumb at the right side -> hole sticks out to the right; at the left side -> to the left
  //   in between, it swings over the thumb in the top half (straight up at top centre) and under it in the bottom half (straight down at bottom centre)
  //   lower on screen the arm tilts down, higher it tilts up (up to 45 degrees at the sides)
  const GRIP_R = 22, ARM_TILT = Math.PI / 4, ARM_SPREAD = .7;   // the swing is complete by 70% of the way to each side
  let hand = 'right'; try { hand = localStorage.getItem('bhd.hand') || 'right'; } catch (e) {}
  function setHand(h) { hand = h; try { localStorage.setItem('bhd.hand', h); } catch (e) {}
    $('handBtn').textContent = h === 'right' ? 'R' : 'L'; $('handBtn').title = h === 'right' ? 'Right hand (tap for left)' : 'Left hand (tap for right)'; }
  const smooth = (k) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
  // Where the arm wants to point (angle from thumb to hole, screen coords, y down), unwrapped so right = around 0 and left = around -PI:
  // a straight line between them passes -PI/2 (straight up), so the swing goes over the thumb.
  function armTarget(h) {
    let tx, ty; if (h.drag && !h.drag.pad && h.drag.fx != null) { tx = h.drag.fx; ty = h.drag.fy; }   // follow the thumb while dragging
    else { const sx = W / 2 + h.x * cam.z, sy = H / 2 + h.y * cam.z; if (h.armAng != null) return h.armAng; tx = sx; ty = sy; }
    const u = Math.max(-1, Math.min(1, (tx - W / 2) / (W / 2) / ARM_SPREAD)), k = Math.sin(u * Math.PI / 2);   // -1 left .. 0 centre .. 1 right
    const v = Math.max(-1, Math.min(1, (ty - H / 2) / (H * .38)));                                            // -1 top .. 0 middle .. 1 bottom
    // The hole points away from the middle of the screen: sides = out sideways (45 degrees at the corners),
    // top centre = straight up, bottom centre = straight down. Top and bottom halves mirror each other.
    return Math.atan2(v * Math.tan(ARM_TILT), k || 1e-6);
  }
  function aimArm(h, dt) { const t = armTarget(h); if (h.armAng == null) h.armAng = t; let d = t - h.armAng; d = Math.atan2(Math.sin(d), Math.cos(d)); h.armAng += d * Math.min(1, dt * 14); }
  // Offset from the hole's screen position to the grip's, in screen pixels (the thumb is opposite the way the hole points).
  function gripOffset(sx, sy, hh = S.hole) {
    const len = hh.r * cam.z + GRIP_R + 34, a = hh.armAng == null ? armTarget(hh) : hh.armAng;
    return [-Math.cos(a) * len, -Math.sin(a) * len];
  }
  function gripPos(h = S.hole) {
    if (LEASH) { if (h.drag && !h.drag.pad && h.drag.fx != null) return [h.drag.fx, h.drag.fy];          // the grip is wherever your thumb is
      const sx = W / 2 + h.x * cam.z, sy = H / 2 + h.y * cam.z; return [sx, sy + leashLen(h)]; }              // at rest it hangs below the hole
    const sx = W / 2 + h.x * cam.z, sy = H / 2 + h.y * cam.z, [ox, oy] = gripOffset(sx, sy, h); return [sx + ox, sy + oy]; }
  // ---------- leash steering (Claude's pick, Dec 6) ----------
  // The hole hangs on a springy leash from your thumb. Hold still and it floats just above your thumb.
  // Move and it swings out behind your movement, so sweeping curves scoop wide arcs; let go and it glides on a little.
  const LEASH = true, LEASH_K = 210, LEASH_DAMP = 15, LEASH_REST = 12, LEASH_GLIDE = 3.5;
  const leashLen = (h) => h.r * cam.z + GRIP_R + 45;
  function leashStep(h, dt) {
    const v = h.lv || (h.lv = { x: 0, y: 0 }), dragging = h.drag && !h.drag.pad && h.drag.fx != null;
    if (!dragging && Math.hypot(v.x, v.y) < 4) { v.x = v.y = 0; return; }
    let px = W / 2 + h.x * cam.z, py = H / 2 + h.y * cam.z;
    for (let i = 0, n = 3, st = dt / n; i < n; i++) {
      let ax, ay;
      if (dragging) { const fx = h.drag.fx, fy = h.drag.fy, L = leashLen(h); let dx = px - fx, dy = py - fy, dist = Math.hypot(dx, dy); if (dist < 1) { dx = 0; dy = -1; dist = 1; }
        const stretch = (dist - L) * LEASH_K; ax = -dx / dist * stretch - v.x * LEASH_DAMP + (fx - px) * LEASH_REST; ay = -dy / dist * stretch - v.y * LEASH_DAMP + (fy - L - py) * LEASH_REST; }
      else { const k = Math.exp(-LEASH_GLIDE * st); v.x *= k; v.y *= k; ax = ay = 0; }
      v.x += ax * st; v.y += ay * st; px += v.x * st; py += v.y * st;
    }
    const [wx, wy] = toWorld(px, py), { hx, hy } = bounds();
    if (Math.abs(wx) > hx) v.x = 0; if (Math.abs(wy) > hy) v.y = 0;
    h.x = Math.max(-hx, Math.min(hx, wx)); h.y = Math.max(-hy, Math.min(hy, wy));
  }
  const allHoles = () => S.hole2 ? [S.hole, S.hole2] : [S.hole];
  // Trackpad steering (the ✥ button): put your thumb anywhere and the hole moves by how far you drag, a bit faster than the thumb.
  const PAD_GAIN = 1.6;
  let ctrl = 'grip'; try { ctrl = localStorage.getItem('bhd.steer2') || 'grip'; } catch (e) {}   // leash is the default; trackpad via the button
  function setCtrl(m) { ctrl = m; try { localStorage.setItem('bhd.steer2', m); } catch (e) {}
    $('ctrlBtn').textContent = m === 'pad' ? '✥' : '◎'; $('ctrlBtn').title = m === 'pad' ? 'Trackpad steering: drag anywhere (tap for leash)' : 'Leash steering (tap for trackpad)';
    $('handBtn').hidden = true; }   // the arm picks its side by itself now
  cv.addEventListener('pointerdown', (e) => {
    if (!['build', 'dropwait', 'drop', 'clean'].includes(S.phase)) return;
    if (ctrl === 'pad') { const h = allHoles().find((hh) => !hh.drag); if (!h) return;
      h.drag = { id: e.pointerId, pad: true, lx: e.clientX, ly: e.clientY }; cv.setPointerCapture(e.pointerId); h.moved = true; return; }
    // two holes = two thumbs: each finger grabs the grip it lands on
    if (LEASH) { const h = allHoles().find((hh) => { const sx = W / 2 + hh.x * cam.z, sy = H / 2 + hh.y * cam.z, [gx, gy] = gripPos(hh);
        return !hh.drag && (Math.hypot(e.clientX - gx, e.clientY - gy) <= GRIP_R + 30 || Math.hypot(e.clientX - sx, e.clientY - sy) <= leashLen(hh) * 1.6); });
      if (!h) return; h.drag = { id: e.pointerId, gx: 0, gy: 0, fx: e.clientX, fy: e.clientY }; cv.setPointerCapture(e.pointerId); h.moved = true; return; }
    const h = allHoles().find((hh) => !hh.drag && Math.hypot(e.clientX - gripPos(hh)[0], e.clientY - gripPos(hh)[1]) <= GRIP_R + 22); if (!h) return;
    const [gx, gy] = gripPos(h);
    h.drag = { id: e.pointerId, gx: e.clientX - gx, gy: e.clientY - gy }; cv.setPointerCapture(e.pointerId); h.moved = true;
  });
  // While dragging, the grip stays under the finger and the hole sits wherever the arm puts it.
  // The arm's angle depends on the hole's position, so solve for it with a few quick refinement steps.
  cv.addEventListener('pointermove', (e) => { const h = allHoles().find((hh) => hh.drag && hh.drag.id === e.pointerId); if (!h) return;
    if (h.drag.pad) { const { hx, hy } = bounds(), dx = (e.clientX - h.drag.lx) * PAD_GAIN / cam.z, dy = (e.clientY - h.drag.ly) * PAD_GAIN / cam.z;
      h.drag.lx = e.clientX; h.drag.ly = e.clientY; h.x = Math.max(-hx, Math.min(hx, h.x + dx)); h.y = Math.max(-hy, Math.min(hy, h.y + dy)); return; }
    h.drag.fx = e.clientX - h.drag.gx; h.drag.fy = e.clientY - h.drag.gy; placeHole(h); });
  // The grip stays under the finger; the hole sits at the end of the arm (which keeps swinging as you move, see aimArm).
  function placeHole(h) {
    if (LEASH) return;
    if (!h.drag || h.drag.pad || h.drag.fx == null) return;
    const [ox, oy] = gripOffset(0, 0, h), [wx, wy] = toWorld(h.drag.fx - ox, h.drag.fy - oy), { hx, hy } = bounds();
    h.x = Math.max(-hx, Math.min(hx, wx)); h.y = Math.max(-hy, Math.min(hy, wy)); }
  const up = (e) => { for (const hh of allHoles()) if (hh.drag && hh.drag.id === e.pointerId) hh.drag = null; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  $('optA').onclick = () => choose('a'); $('optB').onclick = () => choose('b');
  addEventListener('keydown', (e) => { if (!S.decision) return; if (e.key === '1' || e.key === 'ArrowLeft') choose('a'); if (e.key === '2' || e.key === 'ArrowRight') choose('b'); });

  // ---------- update ----------
  // ---------- beat matching ----------
  // track.json carries a hit strength (0-9) for every 16th note of the song, per band: mid = arps and leads, high = hats, low = bass.
  // Each frame we work out where in the song the music is, and return the 16th notes that just went past.
  // With no beat map (a placeholder beat, or a song from the chopper), a steady 8th-note pattern stands in.
  function beatHits(now) {
    const c = music.cur; if (!c || now < c.start) return [];
    const six = 15 / cfg.bpm, songT = c.off + (now - c.start) + .02, step = Math.floor((songT - cfg.offset) / six);
    if (step < S.lastStep || step - S.lastStep > 4) S.lastStep = step - 1;
    const hits = [], B = cfg.beats;
    for (let k = S.lastStep + 1; k <= step; k++) {
      if (B && B.mid && !PLUCK) hits.push({ m: +B.mid[k] || 0, h: +B.high[k] || 0, l: +(B.low && B.low[k]) || 0 });
      else hits.push({ m: k % 2 ? 1 : (k % 4 ? 5 : 8), h: k % 4 === 2 ? 5 : 1, l: k % 4 ? 0 : 9 });
    }
    S.lastStep = step; return hits;
  }
  // Fire a batch of dots straight into the hole on an arp note. Each one takes a 16th note and a half to land: as fast as the arps.
  function launch(h, n, pullR, now) {
    const cand = [], perfect = h.spotIdx >= 0;
    for (const d of S.dots) { if (d.dying || d.ring || colOf(d) !== holeCol(h)) continue; const dist = Math.hypot(d.x - h.x, d.y - h.y);
      if (dist < pullR * 1.15 || (perfect && d.lit && d.si === h.spotIdx)) cand.push([dist, d]); }
    cand.sort((a, b) => a[0] - b[0]);
    for (const [, d] of cand.slice(0, n)) stream(d, h, now);
  }
  function stream(d, h, now) { const c = colOf(d); S.dots.splice(S.dots.indexOf(d), 1);
    S.streams.push({ x0: d.x, y0: d.y, t0: now, dur: 22.5 / cfg.bpm, c, r: d.r, kind: d.kind, bend: rnd(-.35, .35), h }); }

  // ---------- first storm extras: the thumb ring, then two spotlights and two black holes ----------
  // If you stayed dead centre for at least half of the storm so far, new dots spew out of your thumb (the grip)
  // on the arp notes and settle into a ring around the hole that keeps getting denser.
  // The particles shoot far out of the thumb, away from the hole, then swing round to join a wide ring around the spotlight.
  function spew(n, now) {
    const h = S.hole; let ring = 0; for (const d of S.dots) if (d.ring) ring++; if (ring > 900) return;
    const [gsx, gsy] = gripPos(h), [gx, gy] = toWorld(gsx, gsy), base = Math.atan2(gy - h.y, gx - h.x), vc = cruise(S.lv);
    for (let i = 0; i < n; i++) { const a = base + rnd(-.5, .5), sp = vc * rnd(6, 10);
      const d = spawnDot(gx, gy, false, Math.cos(a) * sp, Math.sin(a) * sp, S.target); d.ring = true; d.ra = base + rnd(-.5, .5); d.rj = Math.random(); d.fly = now; d.born = now; }
  }
  function ringDot(d, now, dt) {
    const h = S.hole, sp = S.spots[0] || h; d.ra += dt * (.9 + d.rj * .6);
    const R = sp.R || h.r * 3, rr = R * (1.05 + d.rj * .45), tx = sp.x + Math.cos(d.ra) * rr, ty = sp.y + Math.sin(d.ra) * rr;
    const flying = now - d.fly < .6; if (flying) { d.x += d.vx * dt; d.y += d.vy * dt; const damp = Math.exp(-dt * 3.5); d.vx *= damp; d.vy *= damp; }
    const k = Math.min(1, dt * (flying ? 1.2 * (now - d.fly) / .6 : 6)); d.x += (tx - d.x) * k; d.y += (ty - d.y) * k;
    if (Math.random() < dt * .03) stream(d, h, now); // a few here and there get sucked in
  }
  // For the first few loops of every storm, new particles keep forming inside each spotlight as the holes eat them,
  // so the cluster never runs dry. After that they stop forming and the storm dwindles.
  function replenish(now) {
    const st = S.storm, lv = S.lv; if (!st || (now - st.t0) > chopSec(cfg) * (lv.stormLoops || 4)) return;
    const vc = cruise(lv), want = Math.round(28 / Math.max(.5, S.spots.length));
    S.spots.forEach((sp, i) => { let lit = 0; for (const d of S.dots) if (!d.dying && !d.ring && d.lit && d.si === i) lit++;
      for (let k = 0; k < Math.min(6, want - lit); k++) { const a = Math.random() * 7, rr = Math.sqrt(Math.random()) * sp.R * .9;
        const d = spawnDot(sp.x + Math.cos(a) * rr, sp.y + Math.sin(a) * rr, false, sp.vx + rnd(-.3, .3) * vc, sp.vy + rnd(-.3, .3) * vc, decoyCol()); d.lit = true; d.si = i; } });
  }
  // When the storm's music loops, the ring splits into two spotlights, one roaming each half of the screen, and a second hole appears.
  // Phill (Dec 6): no second hole for now. When the storm loops, the thumb ring pours into the spotlight instead of splitting.
  // Set TWO_HOLES = true to bring back the split into two spotlights + a second black hole.
  const TWO_HOLES = false;
  function splitRing(now) {
    const st = S.storm; st.phase = 'B'; const ringDots = S.dots.filter((d) => d.ring && !d.dying);
    if (!S.spots.length) { for (const d of ringDots) d.ring = false; return; }
    if (!TWO_HOLES) { const sp = S.spots[0];
      for (const d of ringDots) { d.ring = false; d.vx = (sp.x - d.x) * 1.5; d.vy = (sp.y - d.y) * 1.5; }
      if (ringDots.length) { S.banner = { text: 'The ring pours in', sub: 'Stay dead centre', t0: now }; S.fx.push({ x: sp.x, y: sp.y, t0: now, c: S.target, s: sp.R / 40, life: 1 }); }
      return; } // the split always happens; the ring just makes it bigger
    const h = S.hole, R = S.spots[0].R, { hx, hy } = bounds(), off = R * 1.4;
    const mk = (x, half) => ({ x: Math.max(-hx + R, Math.min(hx - R, x)), y: h.y, vx: 0, vy: 0, R, tx: x, ty: h.y, next: now + 1.2, half });
    S.spots = [mk(h.x - off, -1), mk(h.x + off, 1)];
    for (const d of ringDots) { d.ring = false; const sp = S.spots[d.x < h.x ? 0 : 1]; d.vx = (sp.x - d.x) * 1.5; d.vy = (sp.y - d.y) * 1.5; }
    S.hole.side = 'right';
    S.hole2 = { x: S.spots[0].x, y: S.spots[0].y, r: h.r, a: 1, neon: h.neon, flash: 1, drag: null, moved: true, side: 'left', born: now };
    S.banner = { text: 'Two black holes', sub: 'One thumb on each spotlight', t0: now };
    secondTarget(now);
    for (const sp of S.spots) S.fx.push({ x: sp.x, y: sp.y, t0: now, c: sp.c || S.target, s: R / 40, life: 1 });
  }
  function update(now, dt) {
    if (cam.dur) { const k = Math.min(1, (now - cam.t0) / cam.dur); cam.z = cam.from + (cam.to - cam.from) * ease(k); if (k >= 1) cam.dur = 0; }
    const lv = S.lv; if (!lv) return; const h = S.hole, { hx, hy } = bounds();
    const playing = ['build', 'dropwait', 'drop', 'clean'].includes(S.phase);
    if (playing) { S.timeLeft -= dt; if (S.timeLeft <= 0) { S.timeLeft = 0; fail(); } }
    if (S.phase === 'drop' && now >= S.dropAt) explode();
    if (S.decision && now > S.decision.until) { S.decision = null; hideDecision(); toast('Too slow: no choice made', true); }
    h.x = Math.max(-hx, Math.min(hx, h.x)); h.y = Math.max(-hy, Math.min(hy, h.y)); h.flash = Math.max(0, h.flash - dt * 3);

    const pullR = h.r * (h.neon ? 3.6 : 4.2), vc = cruise(lv), canEat = h.a > .5 && S.phase !== 'transition';
    const holes = allHoles(), spots = S.spots;
    if (S.hole2) { const h2 = S.hole2; h2.x = Math.max(-hx, Math.min(hx, h2.x)); h2.y = Math.max(-hy, Math.min(hy, h2.y)); h2.flash = Math.max(0, h2.flash - dt * 3); }
    for (const sp of spots) moveSpot(sp, now, dt, hx, hy, vc);
    for (const hh of holes) { if (LEASH) leashStep(hh, dt); else { aimArm(hh, dt); placeHole(hh); } }
    for (const hh of holes) { hh.spotIdx = -1; if (canEat) spots.forEach((sp, i) => { if (Math.hypot(hh.x - sp.x, hh.y - sp.y) < sp.R * .22) hh.spotIdx = i; });
      hh.perfect = hh.spotIdx >= 0 ? Math.min(1, (hh.perfect || 0) + dt * 4) : Math.max(0, (hh.perfect || 0) - dt * 3); }
    const anyPerfect = holes.some((hh) => hh.spotIdx >= 0), double = holes.length > 1 && holes.every((hh) => hh.spotIdx >= 0);
    const st = S.storm;
    if (st && anyPerfect) { if (now - st.lastPerfect > 4) toast(double ? 'Double perfect!' : 'Perfect: dead centre!', false, S.target); st.lastPerfect = now; }
    // "in the cluster" = hole within half the spotlight's radius of its centre. Time spent there earns the thumb spew.
    const inCluster = canEat && holes.some((hh) => spots.some((sp) => Math.hypot(hh.x - sp.x, hh.y - sp.y) < sp.R * .5));
    if (st && st.phase === 'A' && inCluster) st.perf += dt;
    // how centred the main hole is in its spotlight: 1 = dead centre, 0 = at half the radius or further. More centred = denser ring
    const centred = spots.length ? Math.max(0, 1 - Math.min(...spots.map((sp) => Math.hypot(h.x - sp.x, h.y - sp.y) / (sp.R * .5)))) : 0;
    const spewing = lv.twin && st && st.phase === 'A' && inCluster && now - st.t0 > 1.5 && st.perf / (now - st.t0) >= .3;
    if (spewing && !st.spewSaid) { st.spewSaid = true; toast('Your thumb is making particles!', false, S.target); }
    S.surge *= Math.exp(-dt * 9);
    for (const hit of beatHits(now)) { const k = Math.max(hit.m, hit.h * .8);
      S.surge = Math.max(S.surge, k / 9);
      if (canEat && hit.m >= 3) for (const hh of holes)
        launch(hh, hh.spotIdx >= 0 ? Math.round((2 + hit.m / 2.5) * (1 + S.dots.length / 250) * (double ? 1.5 : 1)) : (1 + (hit.m >= 7 ? 1 : 0)) * (spots.length ? 2 : 1), pullR, now);
      if (spewing && hit.m >= 3) spew(Math.round((1 + hit.m / 4) * (1 + 7 * Math.pow(centred, 1.5))), now);
      if (S.spots.length && hit.m >= 2) replenish(now); }
    const mv = .55 + 1.1 * S.surge;   // dots move in bursts on the beat
    for (let i = S.dots.length - 1; i >= 0; i--) {
      const d = S.dots[i];
      if (d.dying) { d.x += d.vx * dt; d.y += d.vy * dt; if (now - d.dying > .5) S.dots.splice(i, 1); continue; }
      if (d.ring) { ringDot(d, now, dt); continue; }
      let hh = h, dist = Math.hypot(h.x - d.x, h.y - d.y);
      if (S.hole2) { const d2 = Math.hypot(S.hole2.x - d.x, S.hole2.y - d.y);
        if (S.target2 && d.lit) { if (spotCol(d.si) === S.target2) { hh = S.hole2; dist = d2; } }   // each hole only eats its own shape
        else if (d2 < dist) { hh = S.hole2; dist = d2; } }
      const dx = hh.x - d.x, dy = hh.y - d.y;
      let held = false;
      if (spots.length) { // the spotlight clusters: dots near one gather into a ring that travels with it
        let best = -1, ed = 1e9; spots.forEach((sp, k) => { const e = Math.hypot(sp.x - d.x, sp.y - d.y); if (e < ed) { ed = e; best = k; } });
        const sp = spots[best], ex = sp.x - d.x, ey = sp.y - d.y; ed = ed || 1; d.lit = ed < sp.R; d.si = best;
        if (ed < sp.R * 2) { held = true; const pull = (ed - sp.R * .6) / sp.R * vc * 2.2;
          d.vx += ex / ed * pull * dt + (sp.vx - d.vx) * dt * .9 + (-ey / ed) * vc * .5 * dt; d.vy += ey / ed * pull * dt + (sp.vy - d.vy) * dt * .9 + (ex / ed) * vc * .5 * dt; } }
      const tgt = colOf(d) === holeCol(hh), perfect = hh.spotIdx >= 0 && d.lit && d.si === hh.spotIdx;
      // only the colour to catch feels the pull. Dead centre of a spotlight: every dot it lights streams in, fast
      if (canEat && tgt && perfect) { const f = vc * 14; d.vx += dx / dist * f * dt; d.vy += dy / dist * f * dt; d.vx *= .97; d.vy *= .97; }
      else if (canEat && dist < pullR && tgt) { const f = Math.pow(1 - dist / pullR, 1.4) * vc * 9 + vc * .6; d.vx += dx / dist * f * dt; d.vy += dy / dist * f * dt; }
      else if (!held) { const s2 = Math.hypot(d.vx, d.vy) || 1, k = 1 + (vc / s2 - 1) * Math.min(1, dt * .9); d.vx *= k; d.vy *= k; }
      d.x += d.vx * dt * mv; d.y += d.vy * dt * mv;
      if (d.x < -hx + d.r) { d.x = -hx + d.r; d.vx = Math.abs(d.vx); bounce(d); } else if (d.x > hx - d.r) { d.x = hx - d.r; d.vx = -Math.abs(d.vx); bounce(d); }
      if (d.y < -hy + d.r) { d.y = -hy + d.r; d.vy = Math.abs(d.vy); bounce(d); } else if (d.y > hy - d.r) { d.y = hy - d.r; d.vy = -Math.abs(d.vy); bounce(d); }
      if (canEat && dist < hh.r * .85 && (tgt || !spots.length)) { S.dots.splice(i, 1); S.sucked.push({ a: Math.atan2(-dy, -dx), d: dist, c: d.c, r: d.r, t0: now, kind: d.kind, h: hh });
        pluck(colOf(d));
        if (tgt) { S.captured++; hh.flash = 1; }
        else wrongColour(d, now);
        hudSoon(); }
    }
    for (let i = S.streams.length - 1; i >= 0; i--) { const s2 = S.streams[i], th = s2.h || h; if (now - s2.t0 >= s2.dur) { S.streams.splice(i, 1); S.captured++; th.flash = 1; pluck(s2.c);
      if (S.fx.length < 70) S.fx.push({ x: th.x, y: th.y, t0: now, c: s2.c, s: th.r / 30, life: .3 }); hudSoon(); } }
    for (let i = S.sucked.length - 1; i >= 0; i--) { const s = S.sucked[i]; s.a += dt * 9; s.d *= Math.pow(.004, dt); if (now - s.t0 > .45) S.sucked.splice(i, 1); }
    for (let i = S.shards.length - 1; i >= 0; i--) { const s = S.shards[i]; s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= Math.pow(.25, dt); s.vy *= Math.pow(.25, dt); if (now - s.t0 > 1.4) S.shards.splice(i, 1); }
    for (let i = S.fx.length - 1; i >= 0; i--) if (now - S.fx[i].t0 > S.fx[i].life) S.fx.splice(i, 1);
    for (const p of S.dust) { const dx = h.x - p.x, dy = h.y - p.y, dist = Math.hypot(dx, dy);
      if (h.neon && canEat && dist < pullR) { p.vx += dx / dist * vc * 3 * dt; p.vy += dy / dist * vc * 3 * dt; if (dist < h.r * .8) p.gone = true; }
      p.x += p.vx * dt; p.y += p.vy * dt; if (Math.abs(p.x) > hx) p.vx *= -1; if (Math.abs(p.y) > hy) p.vy *= -1; }
    if (S.dust.length && S.dust.some((p) => p.gone)) S.dust = S.dust.filter((p) => !p.gone);

    if (S.phase === 'build' && !targetsLeft() && !S.sucked.length && !S.streams.length) {
      maybeDecision();
      if (S.wave >= lv.wavesToDrop) { S.phase = 'dropwait'; fadeDecoys(); toast('Here comes the storm'); } else spawnWave();
    }
    if (S.phase === 'clean' && !targetsLeft() && !S.sucked.length && !S.streams.length && !cam.dur) { S.spots = []; S.storm = null; S.target2 = null; hud(); fadeDecoys(); levelDone(); }
    if (S.phase === 'transition') { const tr = S.transition, k = (now - tr.t0) / tr.dur; h.a = k < .4 ? 1 - k / .4 : Math.min(1, (k - .55) / .35);
      if (k > .5 && !h.neon) { h.x = 0; h.y = 0; h.neon = true; h.r = holeRadius(cfg.levels[tr.next]); if (S.hole2) { S.hole2.x = -W / 4 / cam.to; S.hole2.y = 0; h.x = W / 4 / cam.to; } }
      if (k >= 1) { h.a = 1; startLevel(tr.next, { sub: 'New black hole. Catch the crystals' }); } }
  }
  // The spotlight drifts around the universe. Every few seconds it picks a new place to head for:
  // usually where the most dots still are, sometimes somewhere random, so you have to follow it.
  function moveSpot(sp, now, dt, hx, hy, vc) {
    if (now > sp.next) { sp.next = now + rnd(2.5, 4.5); let cx = 0, cy = 0, n = 0;
      const mine = (q) => !q.dying && !q.ring && (!sp.half || q.x * sp.half > -hx * .1); // with two spotlights, each keeps to its own half
      for (const d of S.dots) if (mine(d)) { cx += d.x; cy += d.y; n++; }
      if (n && n < 15) { const d = S.dots.find((q) => mine(q) && !q.lit) || S.dots.find(mine); sp.tx = d.x; sp.ty = d.y; sp.next = now + 1.5; } // last few: go fetch them
      else if (n && Math.random() < .6) { sp.tx = cx / n + rnd(-hx, hx) * .3; sp.ty = cy / n + rnd(-hy, hy) * .3; } else { sp.tx = rnd(-hx, hx) * .7; sp.ty = rnd(-hy, hy) * .7; }
      if (sp.half) sp.tx = sp.half * Math.max(hx * .15, Math.min(hx * .9, Math.abs(sp.tx) * (sp.tx * sp.half > 0 ? 1 : .3)));
      sp.R = Math.min(W, H) * (S.dots.length < 30 ? .22 : .17) / cam.z; }
    const ax = (sp.tx - sp.x) * 1.2 - sp.vx * 1.6, ay = (sp.ty - sp.y) * 1.2 - sp.vy * 1.6; sp.vx += ax * dt; sp.vy += ay * dt;
    const perf = Math.max(0, ...allHoles().map((hh) => hh.spotIdx >= 0 && S.spots[hh.spotIdx] === sp ? hh.perfect || 0 : 0)), v = Math.hypot(sp.vx, sp.vy), max = vc * .8 * (1 - .5 * perf); if (v > max) { sp.vx *= max / v; sp.vy *= max / v; }
    sp.x = Math.max(-hx + sp.R * .6, Math.min(hx - sp.R * .6, sp.x + sp.vx * dt)); sp.y = Math.max(-hy + sp.R * .6, Math.min(hy - sp.R * .6, sp.y + sp.vy * dt));
  }
  // Swallowing the wrong colour costs 2 seconds, and the hole spits out two more decoys: the dots multiply.
  function wrongColour(d, now) {
    const h = S.hole; S.timeLeft = Math.max(0, S.timeLeft - 2); h.bad = now; toast(`Wrong one: -2s. Catch ${COL_NAME[S.target]}`, true);
    if (S.dots.length - targetsLeft() > 80) return;
    for (let k = 0; k < 2; k++) { const a = Math.random() * 7, sp = cruise(S.lv) * 2.5;
      spawnDot(h.x + Math.cos(a) * h.r * 2.2, h.y + Math.sin(a) * h.r * 2.2, false, Math.cos(a) * sp, Math.sin(a) * sp, d.c); }
  }
  function bounce(d) { if (S.fx.length < 60 && S.dots.length < 150) S.fx.push({ x: d.x, y: d.y, t0: clock(), c: d.c, s: d.r / 9, life: .35 }); }

  // ---------- draw ----------
  function draw(now) {
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.drawImage(flatStars, 0, 0);
    const z = cam.z, beat = music.beat(now), bf = beat - Math.floor(beat), pulse = RM ? 0 : Math.exp(-bf * 5);
    g.setTransform(DPR * z, 0, 0, DPR * z, DPR * W / 2, DPR * H / 2);
    const px = 1 / z, { hx, hy } = bounds();
    g.globalCompositeOperation = 'lighter';
    for (const s of stars) { if (Math.abs(s[0]) > hx || Math.abs(s[1]) > hy) continue; g.fillStyle = rgba(s[2], s[3] * .55); g.fillRect(s[0], s[1], 1.6 * px, 1.6 * px); }
    // dust: the old dots, now pixels
    for (const p of S.dust) { const a = Math.min(1, Math.max(0, now - p.born)); if (a <= 0) continue; g.fillStyle = rgba(p.c, .75 * a); g.fillRect(p.x, p.y, 2 * px, 2 * px); }
    // screen-edge glow on the beat: the walls of the universe
    g.lineWidth = 3 * px; g.strokeStyle = rgba(P.violet, .1 + .2 * pulse); g.strokeRect(-hx + px, -hy + px, hx * 2 - 2 * px, hy * 2 - 2 * px);

    for (const el of S.elements) drawElement(el, now, pulse);
    if (S.hole2 && S.phase !== 'transition') { const h2 = S.hole2, k = Math.min(1, (now - h2.born) / .5); drawHoleBody(h2.x, h2.y, h2.r * k * (1 + .04 * pulse + .1 * h2.flash), k, h2.neon, now, pulse, px, holeCol(h2)); }
    drawHole(now, pulse, px);
    const crowd = S.dots.length > 300; // in a big storm, skip spinning to keep it smooth
    g.globalCompositeOperation = 'source-over';
    for (const d of S.dots) {
      const c = colOf(d), lit = c === S.target || c === S.target2, a = Math.min(1, (now - d.born) * 4) * (d.dying ? Math.max(0, 1 - (now - d.dying) / .5) : 1) * (lit || d.dying ? 1 : .7);
      const t = TYPE_OF[c] || DOT_TYPES[0], spin = t.shape === 'circle' ? 0 : now * d.spin * .5;
      const r = d.r * (d.kind === 'crystal' ? 1 : 1.15) * (1 + .28 * S.surge) * (S.spots.length && lit ? 1.2 : 1);
      // for 2 seconds after a new target is announced, the dots to catch glow extra bright so you can spot them at once
      const boost = lit && S.announce ? Math.max(0, Math.min(1, 1 - (now - S.announce.t0) / 2)) : 0;
      if (boost > 0) { glow(d.x, d.y, r * 1.6, c, boost * (.7 + .3 * Math.sin(now * 14))); ring(d.x, d.y, r * (2 + (now * 3 % 1) * 1.5), c, boost * .8, Math.max(1.5 / cam.z, r * .15)); }
      drawDot(d.x, d.y, r * (1 + .25 * boost), c, t.shape, a, crowd ? 0 : spin, d.kind === 'crystal');
    }
    g.globalCompositeOperation = 'lighter';
    const h = S.hole;
    for (const st of S.streams) { // a streak that speeds up into the hole
      const th = st.h || h, pos = (k) => { const e = k * k * k, bx = th.x - st.x0, by = th.y - st.y0, b = Math.sin(k * Math.PI) * st.bend;
        return [st.x0 + bx * e - by * b, st.y0 + by * e + bx * b]; };
      const k = Math.min(1, (now - st.t0) / st.dur), [x1, y1] = pos(k), [x0, y0] = pos(Math.max(0, k - .35));
      g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.lineWidth = st.r * 1.1 * (1 - k * .5); g.strokeStyle = rgba(st.c, .55);
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      shape(x1, y1, st.r * (1.1 - k * .6), st.c, (TYPE_OF[st.c] || DOT_TYPES[0]).shape, 1, 0, st.kind === 'crystal'); g.globalCompositeOperation = 'lighter'; }
    for (const s of S.sucked) { const k = (now - s.t0) / .45, sh = s.h || h, x = sh.x + Math.cos(s.a) * s.d, y = sh.y + Math.sin(s.a) * s.d; glow(x, y, s.r * (1 - k), s.c, 1 - k); }
    for (const s of S.shards) { const k = (now - s.t0) / 1.4; diamond(s.x, s.y, s.s * (1 - k * .6), s.c, 1 - k, s.rot + k * 4); }
    for (const f of S.fx) { const k = (now - f.t0) / f.life; if (k < 0) continue;
      for (let i = 0; i < 3; i++) { const kk = k - i * .16; if (kk <= 0) continue; ring(f.x, f.y, (6 + 60 * kk) * f.s, f.c, (1 - kk) * .8, (2.2 - i * .5) * px); } }
    g.globalCompositeOperation = 'source-over';
    drawGrip(now, pulse, S.hole); if (S.hole2 && S.phase !== 'transition') drawGrip(now, pulse, S.hole2);
    drawScreenUI(now, pulse);
  }

  function drawHole(now, pulse, px) {
    const h = S.hole;
    if (h.old && S.phase === 'transition') { const k = (now - S.transition.t0) / S.transition.dur; if (k < .45) drawHoleBody(h.old.x, h.old.y, h.old.r * (1 - k * 1.6), 1 - k / .45, false, now, pulse, px); }
    if (h.a <= .01) return;
    if (S.phase === 'transition' && !h.neon) return;
    drawHoleBody(h.x, h.y, h.r * (1 + .04 * pulse + .1 * h.flash), h.a, h.neon, now, pulse, px);
    for (const hh of allHoles()) if (hh.perfect > .01) { const k = (now * 2) % 1; ring(hh.x, hh.y, hh.r * (1.25 + k * .8), holeCol(hh), hh.perfect * (1 - k), 3 * px); ring(hh.x, hh.y, hh.r * 1.15, holeCol(hh), hh.perfect * .9, 2.5 * px); }
    // countdown to the drop: an arc that fills around the hole
    if ((S.phase === 'dropwait' || S.phase === 'drop') && music.cur) {
      const left = S.phase === 'drop' ? S.dropAt - now : music.cur.end - now, total = chopSec(cfg) * (S.lv.build.len || 1);
      const k = Math.max(0, Math.min(1, 1 - left / total)); arc(h.x, h.y, h.r * 1.9, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2, P.cream, .9, 3 * px);
    }
  }
  // The grip: a small neon circle tied to the hole by a thin line. Drawn in screen pixels so it stays finger-sized at every zoom.
  function drawGrip(now, pulse, h) {
    if (ctrl === 'pad') return;
    if (h.a <= .01 || !['build', 'dropwait', 'drop', 'clean'].includes(S.phase)) return;
    const [gx, gy] = gripPos(h), sx = W / 2 + h.x * cam.z, sy = H / 2 + h.y * cam.z, held = !!h.drag, gl = Math.hypot(gx - sx, gy - sy) || 1, ux = (gx - sx) / gl, uy = (gy - sy) / gl;
    g.setTransform(DPR, 0, 0, DPR, 0, 0); g.globalCompositeOperation = 'lighter';
    const c1 = holeCol(h), c2 = h.neon ? P.blue : P.violet;
    g.setLineDash([3, 5]); g.lineWidth = 1.5; g.strokeStyle = rgba(c1, .55 * h.a); g.beginPath(); g.moveTo(sx + ux * h.r * cam.z * 1.15, sy + uy * h.r * cam.z * 1.15); g.lineTo(gx - ux * GRIP_R, gy - uy * GRIP_R); g.stroke(); g.setLineDash([]);
    g.fillStyle = rgba(c2, (held ? .35 : .18) * h.a); g.beginPath(); g.arc(gx, gy, GRIP_R, 0, 7); g.fill();
    ring(gx, gy, GRIP_R * (held ? 1.12 : 1 + .05 * pulse), c1, (held ? 1 : .8) * h.a, 2);
    shape(gx, gy, 7, c1, (TYPE_OF[c1] || DOT_TYPES[0]).shape, h.a);
    if (!h.moved && S.L === 0) { const k = (now * .8) % 1; ring(gx, gy, GRIP_R * (1.2 + k * 1.4), P.cream, (1 - k) * .7, 2); }
    g.globalCompositeOperation = 'source-over';
  }
  function drawHoleBody(x, y, r, a, neon, now, pulse, px, col = S.target) {
    if (r <= 0 || a <= 0) return;
    g.globalCompositeOperation = 'lighter';
    const field = g.createRadialGradient(x, y, r * .8, x, y, r * 4); field.addColorStop(0, rgba(P.violet, .22 * a)); field.addColorStop(1, rgba(P.violet, 0));
    g.fillStyle = field; g.beginPath(); g.arc(x, y, r * 4, 0, 7); g.fill();
    // accretion swirls
    const cols = neon ? [P.gold, P.pink, P.blue, P.violet, P.mag, P.cream] : [P.mag, P.violet, P.blue, P.pink];
    for (let i = 0; i < (neon ? 6 : 4); i++) { const rr = r * (1.12 + i * .17), sp = (i % 2 ? -1 : 1) * (1.6 - i * .15), a0 = now * sp + i * 1.7;
      arc(x, y, rr, a0, a0 + 1.1 + .5 * Math.sin(now + i), cols[i % cols.length], (.75 - i * .08) * a, r * (neon ? .08 : .1)); }
    if (neon) for (let i = 0; i < 18; i++) { const a0 = now * .7 + i / 18 * Math.PI * 2; arc(x, y, r * 1.95, a0, a0 + .22, ALL_COLS[i % ALL_COLS.length], .8 * a, r * .06); }
    g.globalCompositeOperation = 'source-over';
    const core = g.createRadialGradient(x, y, 0, x, y, r); core.addColorStop(0, `rgba(0,0,0,${a})`); core.addColorStop(.8, `rgba(4,0,10,${a})`); core.addColorStop(1, `rgba(16,1,34,${a * .4})`);
    g.fillStyle = core; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    g.globalCompositeOperation = 'lighter';
    const bad = Math.max(0, 1 - (now - (S.hole.bad || -9)) / .6);
    ring(x, y, r, bad > 0 ? P.mag : col, (.7 + .3 * pulse) * a, Math.max(2 * px, r * (.06 + .06 * bad)));
    ring(x, y, r * 1.08, col, .35 * a, Math.max(1 * px, r * .03));
    if (neon) ring(x, y, r * 1.04, P.blue, .5 * a, Math.max(1 * px, r * .03));
  }
  function drawElement(el, now, pulse) {
    const s = el.s * (1 + .08 * pulse), t = now - el.t0, grow = Math.min(1, t * 2), x = el.x + Math.sin(now * .4 + el.ph) * s * .4, y = el.y + Math.cos(now * .33 + el.ph) * s * .3;
    const c = el.cols, w = s * .06;
    if (el.type === 'ring') { for (let i = 0; i < 10; i++) { const a0 = now * .8 + i / 10 * 7; arc(x, y, s * grow, a0, a0 + .4, c[i % 4], .9, w * 1.4); } ring(x, y, s * .55 * grow, c[1], .6, w); }
    else if (el.type === 'ribbon') { for (let k = 0; k < 3; k++) { g.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2;
      const rx = s * grow * (1.2 - k * .15), ry = s * .45 * grow, px = x + Math.cos(a) * rx, py = y + Math.sin(a * 2 + now * 1.4 + k) * ry; i ? g.lineTo(px, py) : g.moveTo(px, py); }
      g.lineWidth = w * 3; g.strokeStyle = rgba(c[k], .18); g.stroke(); g.lineWidth = w; g.strokeStyle = rgba(c[k], .9); g.stroke(); } }
    else if (el.type === 'crystal') { for (let i = 0; i < 8; i++) { const a = i / 8 * 7 + now * .3, d = s * .7 * grow; diamond(x + Math.cos(a) * d, y + Math.sin(a) * d, s * .16, c[i % 4], .9, now); } diamond(x, y, s * .38 * grow, c[0], 1, -now * .5); }
    else { ring(x, y, s * .9 * grow, c[0], .35, w * .6); for (let i = 0; i < 7; i++) { const a = now * (1 + i * .12) + i; glow(x + Math.cos(a) * s * .9 * grow, y + Math.sin(a) * s * .45 * grow, s * .07, c[i % 4], 1); } glow(x, y, s * .18, c[2], 1); }
  }
  function drawScreenUI(now, pulse) {
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    // a new target flashes big in the middle of the screen for about a second
    if (S.announce) { const k = (now - S.announce.t0) / 1.2;
      if (k >= 0 && k < 1) { const c = S.announce.c, t = TYPE_OF[c] || DOT_TYPES[0], a = (k < .08 ? k / .08 : k > .7 ? (1 - k) / .3 : 1) * (.8 + .2 * Math.sin(now * 30));
        const R = Math.min(W, H) * .085 * (1 + .35 * Math.max(0, 1 - k * 6)), cx = W / 2, cy = H / 2;
        g.globalCompositeOperation = 'source-over'; g.fillStyle = `rgba(16,1,34,${.6 * a})`; g.beginPath(); g.arc(cx, cy, R * 2.3, 0, 7); g.fill();
        g.globalCompositeOperation = 'lighter'; ring(cx, cy, R * 2.1, c, a * .9, 3); glow(cx, cy, R * .9, c, a * .6);
        shape(cx, cy - R * .38, R, c, t.shape, a);
        g.globalCompositeOperation = 'source-over'; g.textAlign = 'center'; g.fillStyle = rgba(c, a);
        g.font = `800 ${Math.round(R * .42)}px system-ui, sans-serif`; g.fillText(`CATCH ${t.name.toUpperCase()}`, cx, cy + R * 1.45); } }
    if (S.banner) { const k = (now - S.banner.t0) / 3.2; if (k > 1) S.banner = null; else { const a = k < .15 ? k / .15 : k > .7 ? (1 - k) / .3 : 1;
      g.textAlign = 'center'; g.fillStyle = rgba(P.cream, a); g.font = `800 ${Math.min(64, W * .11)}px system-ui, sans-serif`; g.fillText(S.banner.text.toUpperCase(), W / 2, H * .3);
      g.font = `600 ${Math.min(18, W * .04)}px system-ui, sans-serif`; g.fillStyle = rgba(P.pink, a); g.fillText(S.banner.sub, W / 2, H * .3 + 34); } }
    if (S.flash) { g.fillStyle = rgba(P.cream, S.flash * .35); g.fillRect(0, 0, W, H); S.flash = Math.max(0, S.flash - .04); }
  }

  // ---------- HUD ----------
  let hudPending = false;
  function hudSoon() { if (!hudPending) { hudPending = true; requestAnimationFrame(() => { hudPending = false; hud(); }); } }
  function hud() {
    if (!S.lv) return; $('hLevel').textContent = S.lv.name; $('hLoose').textContent = targetsLeft(); $('hTarget').textContent = TYPE_OF[S.target].glyph; $('hTarget').style.color = S.target; $('hTargetName').textContent = TYPE_OF[S.target].name;
    if (S.target2) { $('hTargetName').innerHTML = `${TYPE_OF[S.target].name} + <span style="color:${S.target2}">${TYPE_OF[S.target2].glyph}</span> ${TYPE_OF[S.target2].name}`; } $('hReleased').textContent = S.totalReleased;
    $('hWave').textContent = S.phase === 'build' ? `wave ${S.wave} of ${S.lv.wavesToDrop}` : S.phase === 'clean' ? 'clean up' : S.phase === 'transition' ? '' : 'storm';
  }
  function hudTimer() { if (!S.lv) return; const k = S.timeLeft / S.lv.timer; $('hTimeFill').style.transform = `scaleX(${Math.max(0, k)})`; $('hTime').textContent = Math.ceil(S.timeLeft) + 's';
    $('hTimeFill').classList.toggle('low', S.timeLeft < 15); }

  // ---------- loop ----------
  function frame() {
    const now = clock(), dt = Math.min(.05, Math.max(0, now - (S.lastT || now))); S.lastT = now;
    if (ctx && S.phase !== 'title') { music.tick(now); chordsTick(now); }
    update(now, dt); draw(now); if (S.lv) hudTimer();
    requestAnimationFrame(frame);
  }

  // ---------- start ----------
  // Nothing here may hold up the Start button: some viewers block browser storage or answer slowly, so every step has a time limit.
  const within = (ms, p) => Promise.race([p, new Promise((res) => setTimeout(() => res(null), ms))]);
  async function loadSetup() {
    const local = loadLocalConfig(); let song = null;
    try { if (!PLUCK) song = await within(1500, loadSong()); } catch (e) {}
    if (local && song && song.blob) { cfg = Object.assign(clone(DEFAULT), local); songLabel = `Your chopped song: ${song.name}`; return song.blob.arrayBuffer(); }
    try { const r = await within(5000, fetch('track.json', { cache: 'no-store' })); if (r && r.ok) { const j = await r.json(); cfg = Object.assign(clone(DEFAULT), j);
      if (PLUCK) { songLabel = 'Pluck mode: no song, every dot plays its own note'; return null; }
      if (j.audio) { $('songLabel').textContent = `Loading ${j.title || 'song'}…`; const a = await within(30000, fetch(j.audio)); if (a && a.ok) { songLabel = `Song: ${j.title || j.audio}`; return a.arrayBuffer(); } } } } catch (e) {}
    if (local) cfg = Object.assign(clone(DEFAULT), local);
    songLabel = 'Song not found: placeholder beat';
    return null;
  }
  let songBytes = null, ready = false;
  const loading = loadSetup().catch(() => null).then((b) => { songBytes = b; ready = true; $('songLabel').textContent = songLabel; return b; });
  $('startBtn').disabled = false;
  $('startBtn').onclick = async () => {
    $('startBtn').disabled = true; $('startBtn').textContent = 'Loading…';
    // Make the audio context inside the tap itself (phones only allow sound that starts from a tap), then wait for the song if it's still loading.
    ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.connect(ctx.destination); const resumed = ctx.resume();
    if (!ready) await within(30000, loading);
    await within(2000, resumed);
    if (PLUCK) await within(8000, Promise.all([loadPlucks(), loadChords()]));
    if (songBytes) { try { buffer = await ctx.decodeAudioData(songBytes.slice(0)); } catch (e) { buffer = null; songLabel = 'Could not read that song file: placeholder beat'; } }
    $('title').hidden = true; $('hud').hidden = false;
    const first = Math.max(0, Math.min(cfg.levels.length - 1, (parseInt(params.get('level'), 10) || 1) - 1));
    S.hole.x = 0; S.hole.y = 0; cam.z = cam.from = cam.to = cfg.levels[first].zoom;
    if (cfg.levels[first].element === 'crystal') S.hole.neon = true;
    startLevel(first, { instant: true, center: true }); S.lastT = clock(); music.start(ctx.currentTime + .08);
  };
  $('panelBtn').onclick = () => {
    $('panel').hidden = true; S.dots = []; S.sucked = []; S.streams = []; S.shards = [];
    if (S.phase === 'done') { music.stopAll(); S.totalReleased = 0; S.dust = []; S.hole2 = null; S.hole.side = null; S.hole.neon = false; S.hole.x = S.hole.y = 0; zoomTo(cfg.levels[0].zoom, 1.2); startLevel(0, { center: true }); music.start(ctx.currentTime + .08); return; }
    S.totalReleased -= S.released; zoomTo(S.lv.zoom, .8); startLevel(S.L, { sub: 'Try again' });
  };
  setCtrl(ctrl); $('ctrlBtn').onclick = () => setCtrl(ctrl === 'pad' ? 'grip' : 'pad');
  setHand(hand); $('handBtn').onclick = () => setHand(hand === 'right' ? 'left' : 'right');
  $('muteBtn').onclick = () => { muted = !muted; if (master) master.gain.value = muted ? 0 : 1; $('muteBtn').setAttribute('aria-pressed', muted); };

  addEventListener('resize', resize); resize(); requestAnimationFrame(frame);
  window.__bhd = { isTarget, S, cam, cfg: () => cfg, explode, choose, gripPos, splitRing, spew };
})();
