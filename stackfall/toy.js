// Arp Cannon · MusicSee v3 toy
// A cannon rides a rail along the bottom. Touch the bottom strip to slide it under your thumb; touch anywhere above to point the barrel at your thumb (the toy fires while held).
// Chord stacks sit around the screen. Each ball that lands in a stack holds one of its notes (lowest free note first) for a few seconds.
// Every stack runs an arpeggiator over the notes that are held right now, like FL Studio's channel arpeggiator:
// direction Up / Down / Up-Down / Up-Down with doubled ends / Random, Time (1/8, 1/16, 1/32), Gate (note length) and Range (octaves).
// All stacks share one clock, so they always play in time together. One pluck sound for now (sounds/toy-pluck-C4.wav).
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  // ---------- RELEASE SCREENS HOOKS (Dec 20): screens.js listens for game events; options it sets are read here ----------
  const SFH = {}, sfEmit = (e, d) => { for (const f of SFH[e] || []) try { f(d); } catch (err) { console.error(err); } };
  const OPT = window.SF_OPTS = window.SF_OPTS || {};
  // CALM LOOK (Phill, Dec 20): "drastically change the joysticks and the overall graphics ... I want the game itself to look like [Dot's
  // opening screens]. Sleek and simple. Subtle. Calm and gentle." On by default; Settings > Suggested > Calm game look turns it off to compare.
  // Calm = Dot's Violet Signal screens carried into play: flat matte violet surfaces, 1 px quiet edges, cream and ice ink, no neon halos,
  // no textures or wobble, small slow effects. Drawing only: every rule of play, aim and timing is the same either way.
  const CALM = () => OPT.calm !== false;
  // SKINS (Phill, Dec 20): "design 3 different worlds ... reimagine [the joystick, laser and shapes]". A page can set window.SF_SKIN
  // before this file loads (stackfall-worlds/skins.js: Frog Pond, Ink & Paper, Deep Sea). Each hook below, when the skin has it, draws
  // that part instead of the default. Drawing only: shapes, openings, the beam's path, bounces and the controls work exactly the same.
  // Without SF_SKIN (the normal game) nothing here runs.
  const SKIN = window.SF_SKIN || null;   // noAngles, vibrate, reduce (reduced motion), volume 0-1
  const RM = () => !!OPT.reduce;
  const cv = $('cv'); let g = cv.getContext('2d');
  let W = 0, H = 0, DPR = 1;
  function resize() { DPR = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = W * DPR; cv.height = H * DPR; }
  addEventListener('resize', resize); resize();

  const COLS = ['#FD80C3', '#47ACFE', '#FDC626', '#AC4FFB', '#FEAC83', '#F525C4'];
  const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const QUALS = { maj: [0, 4, 7], min: [0, 3, 7], '7': [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], sus2: [0, 2, 7], sus4: [0, 5, 7], add9: [0, 4, 7, 14] };
  const DIRS = [['up', '↑ Up'], ['down', '↓ Down'], ['updown', '↑↓ Up-Down'], ['updown2', '↑↓ Doubled ends'], ['random', '? Random']];
  const DIR_ICON = { up: '↑', down: '↓', updown: '↑↓', updown2: '↑↓²', random: '?' };
  const RATES = [[2, '1/8'], [4, '1/16'], [8, '1/32']];   // steps per beat
  const MAXN = 6, KEY_LO = 60, KEY_N = 24;                  // up to 6 notes per stack; note keyboard C4..B5
  const BAR_H = 24, STACK_W = 104, DOOR = 40, BALL_R = 4, FIRE_RATE = 16, BALL_SPEED = 560, BALL_LIFE = 6;
  const nn = (m) => NAMES[m % 12] + (Math.floor(m / 12) - 1);
  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------- state ----------
  const chordNotes = (root, qual) => QUALS[qual].map((iv) => KEY_LO + root + iv).filter((m) => m < KEY_LO + KEY_N).sort((a, b) => a - b);
  let nextId = 1;
  function makeStack(o) {
    const s = Object.assign({ x: .5, y: .3, root: 0, qual: 'maj', dir: 'up', rate: 4, range: 1, gate: .6, hold: 4, col: COLS[0], sound: 'pluck', door: 'auto' }, o);
    s.id = nextId++; if (!s.notes) s.notes = chordNotes(s.root, s.qual);
    s.held = []; s.i = 0; s.next = 0; s.fx = []; s.flash = 0; return s;
  }
  const DEFAULT_STACKS = [
    { x: .22, y: .3, root: 0, qual: 'maj', dir: 'up', col: COLS[0] },
    { x: .78, y: .3, root: 9, qual: 'min', dir: 'down', col: COLS[1] },
    { x: .26, y: .76, root: 5, qual: 'maj7', dir: 'updown', col: COLS[2] },
    { x: .74, y: .76, root: 7, qual: 'sus4', dir: 'updown2', rate: 2, col: COLS[3] },
  ];
  // ---------- presets: chord-stack layouts that sound good together ----------
  // positions: four corners around the cannon, plus a top-centre and bottom-centre slot
  const P4 = [[.22, .3], [.78, .3], [.26, .76], [.74, .76]], TOP = [.5, .2], BOT = [.5, .82];
  const st = (pos, root, qual, dir, rate = 4, range = 1, gate = .6, extra = {}) => Object.assign({ x: pos[0], y: pos[1], root, qual, dir, rate, range, gate }, extra);
  const PRESETS = [
    { name: 'Pop Loop', desc: 'I–V–vi–IV in C: C, G, Am, F', bpm: 120, stacks: [
      st(P4[0], 0, 'maj', 'up'), st(P4[1], 7, 'maj', 'down'), st(P4[2], 9, 'min', 'updown'), st(P4[3], 5, 'maj', 'up', 2)] },
    { name: 'Buzz Town Night', desc: 'G# minor like your song: G#m, E, B, F#', bpm: 175, stacks: [
      st(P4[0], 8, 'min', 'up'), st(P4[1], 4, 'maj', 'updown'), st(P4[2], 11, 'maj', 'down', 8, 1, .4), st(P4[3], 6, 'maj', 'updown2', 2, 2)] },
    { name: 'Dreamy Sevenths', desc: 'Jazzy ii–V–I: Dm7, G7, Cmaj7, Am7', bpm: 92, stacks: [
      st(P4[0], 2, 'm7', 'up', 4, 2), st(P4[1], 7, '7', 'down', 4, 2), st(P4[2], 0, 'maj7', 'updown', 2, 2, .9), st(P4[3], 9, 'm7', 'updown2', 4, 1)] },
    { name: 'Sus Shimmer', desc: 'Open, floaty sus chords at 1/32', bpm: 140, stacks: [
      st(P4[0], 0, 'sus2', 'up', 8, 2, .35), st(P4[1], 5, 'sus2', 'down', 8, 2, .35), st(P4[2], 7, 'sus4', 'updown', 8, 1, .35), st(P4[3], 2, 'sus2', 'random', 4, 2, .5)] },
    { name: 'Andalusian', desc: 'Dark and Spanish: Am, G, F, E', bpm: 110, stacks: [
      st(P4[0], 9, 'min', 'down'), st(P4[1], 7, 'maj', 'down'), st(P4[2], 5, 'maj', 'down'), st(P4[3], 4, 'maj', 'updown2', 4, 2)] },
    { name: 'Add9 Sunrise', desc: 'Bright add9 chords: C, G, F plus Em', bpm: 128, stacks: [
      st(P4[0], 0, 'add9', 'up', 4, 1), st(P4[1], 7, 'add9', 'updown'), st(P4[2], 5, 'add9', 'down'), st(P4[3], 4, 'min', 'up', 2, 2)] },
    { name: 'Call and Answer', desc: 'Two stacks: C up, Am down. Easy to play', bpm: 150, stacks: [
      st([.25, .4], 0, 'maj', 'up', 4, 2), st([.75, .4], 9, 'min', 'down', 4, 2)] },
    { name: 'Arp Storm', desc: 'One big 6-note stack on random 1/32, with a bass pulse', bpm: 175, stacks: [
      st(TOP, 0, 'custom', 'random', 8, 3, .3, { notes: [60, 64, 67, 71, 74, 79] }), st(BOT, 9, 'custom', 'up', 2, 1, .8, { notes: [57 + 12, 64 + 12] }),
      st(P4[0], 5, 'maj7', 'updown', 4, 1), st(P4[1], 7, 'sus4', 'down', 4, 1)] },
  ];
  // a sound for each preset stack, in order
  const PRESET_SOUNDS = { 'Pop Loop': ['pluck', 'bell', 'pad', 'bass'], 'Buzz Town Night': ['lead', 'pluck', 'chip', 'bass'], 'Dreamy Sevenths': ['keys', 'bell', 'pad', 'marimba'],
    'Sus Shimmer': ['bell', 'chip', 'pluck', 'pad'], 'Andalusian': ['marimba', 'pluck', 'keys', 'lead'], 'Add9 Sunrise': ['keys', 'pluck', 'bell', 'bass'],
    'Call and Answer': ['pluck', 'marimba'], 'Arp Storm': ['chip', 'bass', 'pad', 'bell'] };
  for (const p of PRESETS) p.stacks.forEach((o, k) => { o.sound = (PRESET_SOUNDS[p.name] || [])[k] || 'pluck'; });
  const T = { bpm: 175, stacks: [], balls: [], sparks: [], sel: null, muted: false };
  function save() {
    try { localStorage.setItem('bhd.toy', JSON.stringify({ bpm: T.bpm, stacks: T.stacks.map(({ x, y, root, qual, notes, dir, rate, range, gate, hold, col, sound, door }) => ({ x, y, root, qual, notes, dir, rate, range, gate, hold, col, sound, door })) })); } catch (e) {}
  }
  function load() {
    let d = null; try { d = JSON.parse(localStorage.getItem('bhd.toy') || 'null'); } catch (e) {}
    T.bpm = (d && d.bpm) || 175; T.stacks = ((d && d.stacks && d.stacks.length) ? d.stacks : DEFAULT_STACKS).map(makeStack);
  }
  load();
  function applyPreset(p) {
    try { localStorage.setItem('bhd.toy.prev', localStorage.getItem('bhd.toy') || ''); } catch (e) {}   // keep your own layout so it can come back
    T.bpm = p.bpm; T.stacks = p.stacks.map((o, k) => makeStack(Object.assign({ col: COLS[k % COLS.length] }, o, o.notes ? { notes: o.notes.slice() } : {})));
    T.balls = []; select(null); save(); syncBpm(); if (ctx) realign(); showPresets(false); toast(`${p.name} · ${p.bpm} BPM`);
  }
  function restorePrev() {
    let d = null; try { d = JSON.parse(localStorage.getItem('bhd.toy.prev') || 'null'); } catch (e) {}
    if (!d || !d.stacks) return toast('No earlier layout saved');
    try { localStorage.setItem('bhd.toy.prev', localStorage.getItem('bhd.toy') || ''); } catch (e) {}
    T.bpm = d.bpm || 175; T.stacks = d.stacks.map(makeStack); T.balls = []; select(null); save(); syncBpm(); if (ctx) realign(); showPresets(false); toast('Back to your last layout');
  }

  // ---------- audio ----------
  let ctx = null, master = null, pluckBuf = null, t0 = 0;
  const now = () => ctx ? ctx.currentTime : performance.now() / 1000;
  async function loadPluck() { try { const pre = window.SF_PREFETCH && await window.SF_PREFETCH; if (pre) { pluckBuf = await ctx.decodeAudioData(pre.slice(0)); return; } const r = await fetch('sounds/toy-pluck-C4.wav'); if (r.ok) pluckBuf = await ctx.decodeAudioData(await r.arrayBuffer()); } catch (e) {} }
  // ---------- sounds: every stack picks one ----------
  // pluck = the sample file; the rest are small Web Audio synths; "Your sample" = a file you load (recorded at C4, pitched for every note)
  // Phill (Dec 12): smoother main-arp options for the lasered shape: synth, smooth, airy, milky (milk/air/silk/glass)
  const SOUNDS = [['milk', 'Milk'], ['air', 'Air'], ['silk', 'Silk synth'], ['glass', 'Glass'], ['pluck', 'Pluck'], ['bell', 'Bell'], ['marimba', 'Marimba'], ['keys', 'Keys'], ['pad', 'Pad'], ['lead', 'Saw lead'], ['chip', 'Chiptune'], ['bass', 'Bass']];
  const samples = {};   // name -> AudioBuffer, for sounds you load yourself
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  function env(gn, when, peak, a, len, rel) { rel *= relMul; gn.gain.setValueAtTime(0, when); gn.gain.linearRampToValueAtTime(peak, when + a); gn.gain.setValueAtTime(peak, when + Math.max(a, len)); gn.gain.linearRampToValueAtTime(0, when + Math.max(a, len) + rel); return when + Math.max(a, len) + rel + .02; }
  function osc(type, f, when, end, out, detune = 0) { const o = ctx.createOscillator(); setWave(o, type); o.frequency.value = f; o.detune.value = detune; o.connect(out); o.start(when); o.stop(end); return o; }
  // ---------- SOUND REPOLISH (Phill, Dec 20): soft, synth, airy; everything melds ----------
  // Same notes, rhythms and triggers as before; only the tone and the mix changed:
  //  - soft waves: every saw/square is a rolled-off PeriodicWave (warm, no fizz), so pads, arps and chords sound softer and fuller
  //  - MIX bus on the way out: clean sub (high-pass 30 Hz), warm low shelf, a mud cut at 300 Hz, a little focus at 2.4 kHz,
  //    the harsh 4-5 kHz band tamed, an AIR shelf that lifts during runs, a gentle glue compressor, then the old limiter
  //  - PADS go through a bus that ducks a little under the main arp and clears (so what you do stays in front) and a stereo
  //    ensemble (wide, airy); reverbs share one bus with a pre-delay and their low end cut (no boom, no mud)
  //  - ECHO: a soft tempo-synced ping-pong echo for the arps and sparkles
  //  - SPARKLE: light high chimes on clears that climb and grow as clears chain into a run (diamonds and blasts sparkle most)
  let WAV = null, padBus = null, wideBus = null, verbBus = null, airShelf = null, echoN = null;
  function waves() {
    if (WAV && WAV.ctx === ctx) return WAV;
    const N = 48, re = new Float32Array(N + 1), sw = new Float32Array(N + 1), sq = new Float32Array(N + 1);
    for (let n = 1; n <= N; n++) { sw[n] = Math.exp(-n / 11) / n; if (n % 2) sq[n] = Math.exp(-n / 8) / n; }
    return (WAV = { ctx, saw: ctx.createPeriodicWave(re, sw), sq: ctx.createPeriodicWave(re, sq) });
  }
  // VOICE BUDGET (Dec 22, Phill: crackle on his Android phone). Busy play measured up to ~180 synth oscillators at once, more than a phone's
  // audio thread can render in time (it falls behind = crackle). Short, decorative voices (crossing chords, bounced-beam notes, sparkles,
  // the 1/64 arp) ask for room first and are skipped when VOICE_CAP is reached; the player's own main-arp notes always play.
  const VOICE_CAP = 48; let liveV = 0;
  function budget(n, last) { if (liveV + n > VOICE_CAP) return false; liveV += n; last.addEventListener('ended', () => { liveV -= n; }); return true; }
  function setWave(o, type) { if (type === 'sawtooth') o.setPeriodicWave(waves().saw); else if (type === 'square') o.setPeriodicWave(waves().sq); else o.type = type; }
  const biq = (type, f, q, gain) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q != null) b.Q.value = q; if (gain != null) b.gain.value = gain; return b; };
  const panner = (v) => { if (!ctx.createStereoPanner) return ctx.createGain(); const p = ctx.createStereoPanner(); p.pan.value = v; return p; };
  function mixBuild(out) {   // master -> EQ -> glue -> out (the limiter)
    const chain = [biq('highpass', 30, .7), biq('lowshelf', 110, null, 2.5), biq('peaking', 300, 1, -2.5), biq('peaking', 2400, .8, 1.5), biq('peaking', 4700, 1.2, -2.5), (airShelf = biq('highshelf', 8000, null, 0))];
    const glue = ctx.createDynamicsCompressor(); glue.threshold.value = -20; glue.knee.value = 12; glue.ratio.value = 2.2; glue.attack.value = .025; glue.release.value = .3;
    const mk = ctx.createGain(); mk.gain.value = 1.12; chain.push(glue, mk);
    master.connect(chain[0]); for (let i = 0; i < chain.length - 1; i++) chain[i].connect(chain[i + 1]); chain[chain.length - 1].connect(out);
    // reverbs: one bus, 18 ms pre-delay, low end cut (keeps the bass clean), top rolled off (soft, airy tails)
    verbBus = ctx.createGain(); const pd = ctx.createDelay(.1); pd.delayTime.value = .018; const vh = biq('highpass', 240, .6), vs = biq('highshelf', 6000, null, -4);
    verbBus.connect(pd); pd.connect(vh); vh.connect(vs); vs.connect(master);
    // wide bus: a two-voice stereo ensemble (slowly moving short delays, panned apart) for pads and melodies
    wideBus = ctx.createGain(); const dry = ctx.createGain(); dry.gain.value = .8; wideBus.connect(dry); dry.connect(master);
    for (const [d0, rate, pan] of [[.012, .53, -.75], [.019, .41, .75]]) { const dl = ctx.createDelay(.1), lfo = ctx.createOscillator(), lg = ctx.createGain(), wg = ctx.createGain(), pn = panner(pan);
      dl.delayTime.value = d0; lfo.frequency.value = rate; lg.gain.value = .0025; lfo.connect(lg); lg.connect(dl.delayTime); lfo.start(); wg.gain.value = .35;
      wideBus.connect(dl); dl.connect(wg); wg.connect(pn); pn.connect(master); }
    // pad bus: sustained pads, ducked a little under the player's notes, then widened
    padBus = ctx.createGain(); padBus.connect(wideBus);
  }
  const padOut = () => padBus || master, wideOut = () => wideBus || master, verbOut = () => verbBus || master;
  // SHARED REVERBS (Dec 20, crackle fix): the game had five long stereo convolution reverbs running at once (soft, bank, black hole, melody,
  // laser), the heaviest thing in the sound on a phone. Now there are two: a SHORT room (1.8 s) and a LONG hall (3.2 s). Each old reverb
  // keeps its own name and send level, it just feeds one of these two.
  const sharedVerbs = {};
  function sharedVerb(kind) {
    const v = sharedVerbs[kind]; if (v && v.context === ctx) return v;
    const sec = kind === 'long' ? 2.6 : 1.4,   /* Dec 22: shorter impulses = less work per sample on phones */ pw = kind === 'long' ? 2.3 : 2.6, len = Math.floor(ctx.sampleRate * sec), buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { lp += ((Math.random() * 2 - 1) - lp) * .35; d[i] = lp * Math.pow(1 - i / len, pw) * 1.6; } }
    const cv = ctx.createConvolver(); cv.buffer = buf; cv.connect(verbOut()); return (sharedVerbs[kind] = cv);
  }
  const verbSend = (kind, amt) => { const gn = ctx.createGain(); gn.gain.value = amt; gn.connect(sharedVerb(kind)); return gn; };
  function duck(t, depth) {   // the pads step back for a moment so the main arp and clears read clearly in the middle
    if (!padBus) return; const g0 = padBus.gain; hold(g0, t); g0.setTargetAtTime(1 - depth, t, .025); g0.setTargetAtTime(1, t + .08, .16);   // Dec 20: softer dip (8 ms dips on every note ticked)
  }
  function echo() {   // tempo-synced ping-pong echo (dotted 8th each side), filtered soft
    if (!echoN || echoN.ctx !== ctx) {
      const inp = ctx.createGain(), hp = biq('highpass', 500, .5), lp = biq('lowpass', 4200, .4), dL = ctx.createDelay(2), dR = ctx.createDelay(2), fb = ctx.createGain(), pL = panner(-.6), pR = panner(.6), o = ctx.createGain();
      fb.gain.value = .3; o.gain.value = .8; inp.connect(hp); hp.connect(lp); lp.connect(dL); dL.connect(pL); dL.connect(dR); dR.connect(pR); dR.connect(fb); fb.connect(dL); pL.connect(o); pR.connect(o); o.connect(master);
      const w = ctx.createGain(); w.gain.value = .3; o.connect(w); w.connect(verbOut());
      echoN = { ctx, inp, dL, dR, bpm: 0 };
    }
    if (echoN.bpm !== T.bpm) { echoN.bpm = T.bpm; const d = 45 / (T.bpm || 120); echoN.dL.delayTime.setTargetAtTime(d, ctx.currentTime, .05); echoN.dR.delayTime.setTargetAtTime(d, ctx.currentTime, .05); }
    return echoN.inp;
  }
  function sendTo(src, dest, amt) { const w = ctx.createGain(); w.gain.value = amt; src.connect(w); w.connect(dest); return w; }
  // SPARKLE: light highs that sprinkle in as the player chains clears (Level Designer: a run = clears within about 1.5 s of each other;
  // diamond clears and band blasts are the most satisfying). Each clear in a run plays a few high chord-tone chimes on the 32nd grid,
  // starting a step higher each time (the run climbs), and the AIR shelf opens up a little; it all settles once the run ends.
  const RUN_GAP = 1.5;
  function runSparkle(t, kind) {
    G.run = t - (G.runAt == null ? -9 : G.runAt) < RUN_GAP ? (G.run || 0) + 1 : 1; G.runAt = t;
    if (!ctx || T.muted || !G.on) return;
    const heat = Math.min(1, (G.run - 1) / 8);
    if (airShelf) { const a = airShelf.gain; hold(a, t); a.setTargetAtTime(3.5 * heat, t, .08); a.setTargetAtTime(0, t + RUN_GAP, 1.2); }
    if (t - (G.sparkAt || -9) < .08) return;   // a blast clears many at once: one cascade G.sparkAt = t;
    const ch = GPROG[Math.max(0, G.chord)] || GPROG[0], b = 84 + ch.root - (ch.root > 6 ? 12 : 0);
    const tones = [0, ch.iv[1], ch.iv[2], ch.iv[3], 12, 12 + ch.iv[1], 12 + ch.iv[2], 12 + ch.iv[3], 24].map((iv) => b + iv);
    const n = Math.min(7, (G.run < 2 ? 1 : 2 + Math.floor(G.run / 2)) + (kind === 'diamond' ? 2 : 0) + (kind === 'blast' ? 4 : 0));
    const step = 15 / (T.bpm || 120) / 2, lvl = .016 + .014 * heat + (kind ? .006 : 0), first = Math.min(4, Math.floor((G.run - 1) / 2));
    for (let i = 0; i < n; i++) chime(tones[Math.min(tones.length - 1, first + i)], t + .01 + i * step, lvl * (1 - i * .06));
  }
  function chime(m, at, lvl) {   // a soft glassy bell: sine + a light, fast-fading FM shimmer, panned, into the echo and the reverb
    if (liveV + 2 > VOICE_CAP) return;
    const f = hz(m), out = ctx.createGain(), pn = panner((Math.random() * 2 - 1) * .6), car = ctx.createOscillator(), mod = ctx.createOscillator(), mg = ctx.createGain();
    car.frequency.value = f; mod.frequency.value = f * 3.5; mg.gain.setValueAtTime(f * .6, at); mg.gain.exponentialRampToValueAtTime(f * .01, at + .25); mod.connect(mg); mg.connect(car.frequency);
    out.gain.setValueAtTime(0, at); out.gain.linearRampToValueAtTime(lvl, at + .003); out.gain.exponentialRampToValueAtTime(.0003, at + .9);
    car.connect(out); out.connect(pn); pn.connect(master); sendTo(pn, echo(), .35); sendTo(pn, verbOut(), .5);
    car.start(at); mod.start(at); car.stop(at + 1); mod.stop(at + 1); budget(2, car);
  }
  let relMul = 1, lastVoice = null, voiceDest = null;   // voiceDest: send the next voices somewhere other than master (reverb)   // relMul stretches/shrinks every release (the game's Sustain); lastVoice = the newest voice's gain, for choking
  function voice(sound, m, when, len) {
    const gn = ctx.createGain(); gn.connect(master); if (voiceDest) gn.connect(voiceDest); const f = hz(m); lastVoice = { gn, at: when };
    const buf = sound === 'pluck' ? pluckBuf : sound.startsWith('sample:') ? samples[sound.slice(7)] : null;
    if (buf || sound === 'pluck' || sound.startsWith('sample:')) {
      if (!buf) return voice('keys', m, when, len);                      // file not loaded: stand in with a synth
      const src = ctx.createBufferSource(); src.buffer = buf; src.playbackRate.value = Math.pow(2, (m - 60) / 12); src.connect(gn);
      const end = env(gn, when, .42, .003, len, .05); src.start(when); src.stop(end); return; }
    if (sound === 'milk' || sound === 'air' || sound === 'silk' || sound === 'glass') return softSynth(sound, gn, f, when, len);
    if (sound === 'bell') {     // FM bell: rings past the gate
      const end = env(gn, when, .32, .004, len * .3, 1.1), mod = ctx.createOscillator(), mg = ctx.createGain(), car = ctx.createOscillator();
      mod.frequency.value = f * 3.5; mg.gain.setValueAtTime(f * 2.2, when); mg.gain.exponentialRampToValueAtTime(f * .05, end); mod.connect(mg); car.frequency.value = f; mg.connect(car.frequency); car.connect(gn);
      mod.start(when); car.start(when); mod.stop(end); car.stop(end); return; }
    if (sound === 'marimba') {  // sine + quick 4th-partial knock
      const end = env(gn, when, .5, .002, .02, .45); osc('sine', f, when, end, gn);
      const k = ctx.createGain(); k.connect(gn); k.gain.setValueAtTime(.5, when); k.gain.exponentialRampToValueAtTime(.001, when + .08); osc('sine', f * 4, when, when + .1, k); return; }
    if (sound === 'keys') {     // soft electric-piano style: triangle + a touch of the octave
      const end = env(gn, when, .32, .005, len, .25); osc('triangle', f, when, end, gn); const o2 = ctx.createGain(); o2.gain.value = .25; o2.connect(gn); osc('sine', f * 2, when, end, o2); return; }
    if (sound === 'pad') {      // two detuned saws through a soft filter, slow attack
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400; lp.connect(gn);
      const end = env(gn, when, .16, .06, len, .3); osc('sawtooth', f, when, end, lp, -9); osc('sawtooth', f, when, end, lp, 9); return; }
    if (sound === 'lead') {     // saw lead with a filter blip
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 6; lp.frequency.setValueAtTime(4200, when); lp.frequency.exponentialRampToValueAtTime(700, when + .18); lp.connect(gn);
      const end = env(gn, when, .2, .004, len, .06); osc('sawtooth', f, when, end, lp); return; }
    if (sound === 'chip') {     // square wave, short and bright
      const end = env(gn, when, .12, .001, len * .8, .02); osc('square', f, when, end, gn).type = 'square'; return; }   // chiptune keeps its raw square
    if (sound === 'bass') {     // an octave down: sine + triangle
      const end = env(gn, when, .5, .004, len, .08); osc('sine', f / 2, when, end, gn); const t2 = ctx.createGain(); t2.gain.value = .35; t2.connect(gn); osc('triangle', f / 2, when, end, t2); return; }
    return voice('pluck', m, when, len);
  }
  // Smooth synth voices (Phill, Dec 12). All go through the voice's own gain (so the Sustain slider and choking still work)
  // plus a gentle send into their own soft reverb (softVerb), so nothing else in the game changes.
  let softVerbIn = null, softNoise = null;
  function softVerb() {
    if (softVerbIn && softVerbIn.context === ctx) return softVerbIn;
    return (softVerbIn = verbSend('long', 1));
  }
  function noiseBuf() {
    if (softNoise && softNoise.sampleRate === ctx.sampleRate) return softNoise;
    const n = ctx.sampleRate, b = ctx.createBuffer(1, n, n), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; return (softNoise = b);
  }
  function softSynth(sound, gn, f, when, len) {
    const send = (amt) => { const w = ctx.createGain(); w.gain.value = amt; gn.connect(w); w.connect(softVerb()); sendTo(gn, echo(), .12); };   // Dec 20: + a soft dotted-8th echo
    if (sound === 'milk') {     // milky: round sine + two softly detuned triangles (slow chorus), warm low-pass, no click
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.min(2400, f * 5); lp.Q.value = .3; lp.connect(gn);
      const end = env(gn, when, .3, .018, len, .5), tri = ctx.createGain(); tri.gain.value = .35; tri.connect(lp);
      osc('sine', f, when, end, lp); osc('triangle', f, when, end, tri, -7); osc('triangle', f, when, end, tri, 7);
      const sub = ctx.createGain(); sub.gain.value = .18; sub.connect(lp); osc('sine', f / 2, when, end, sub); send(.22); return; }
    if (sound === 'air') {      // airy: breathy triangles with a puff of filtered noise on top and a high sine shimmer, more reverb
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3600; lp.Q.value = .2; lp.connect(gn);
      const end = env(gn, when, .27, .03, len, .7); osc('triangle', f, when, end, lp, -10); osc('triangle', f, when, end, lp, 10);
      const hi = ctx.createGain(); hi.gain.value = .12; hi.connect(lp); osc('sine', f * 2, when, end, hi, 4);
      const nz = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), ng = ctx.createGain(); nz.buffer = noiseBuf(); nz.loop = true;
      bp.type = 'bandpass'; bp.frequency.value = Math.min(9000, f * 6); bp.Q.value = 1.2; ng.gain.setValueAtTime(0, when); ng.gain.linearRampToValueAtTime(.32, when + .03); ng.gain.exponentialRampToValueAtTime(.06, when + .25);
      nz.connect(bp); bp.connect(ng); ng.connect(gn); nz.start(when); nz.stop(end); send(.45); return; }
    if (sound === 'silk') {     // smooth synth: three detuned saws through a soft low-pass that blooms open, then settles
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = .7; lp.frequency.setValueAtTime(500, when); lp.frequency.linearRampToValueAtTime(2300, when + .05); lp.frequency.setTargetAtTime(1300, when + .06, .12); lp.connect(gn);
      const end = env(gn, when, .21, .025, len, .45); for (const d of [-12, 0, 12]) osc('sawtooth', f, when, end, lp, d);
      const sub = ctx.createGain(); sub.gain.value = .6; sub.connect(gn); osc('sine', f, when, end, sub); send(.3); return; }
    // glass: soft FM (low index, fading) for a glassy, milky e-piano shimmer, plus a quiet octave
    const end = env(gn, when, .4, .012, len, .8), mod = ctx.createOscillator(), mg = ctx.createGain(), car = ctx.createOscillator();
    mod.frequency.value = f * 2; mg.gain.setValueAtTime(f * .9, when); mg.gain.exponentialRampToValueAtTime(f * .06, when + .35); mod.connect(mg); mg.connect(car.frequency);
    car.frequency.value = f; car.connect(gn); mod.start(when); car.start(when); mod.stop(end); car.stop(end);
    const oc = ctx.createGain(); oc.gain.value = .14; oc.connect(gn); osc('sine', f * 2, when, end, oc, 3); send(.32);
  }
  // your own samples are kept in the browser (IndexedDB) so they come back next time
  const idb = () => new Promise((res, rej) => { const r = indexedDB.open('bhd-toy', 1); r.onupgradeneeded = () => r.result.createObjectStore('samples'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const within = (ms, p) => Promise.race([p, new Promise((r) => setTimeout(r, ms))]);
  async function storeSample(name, bytes) { try { const db = await within(1500, idb()); if (!db) return; db.transaction('samples', 'readwrite').objectStore('samples').put(bytes, name); } catch (e) {} }
  async function loadSamples() {
    try { const db = await within(1500, idb()); if (!db) return; const tx = db.transaction('samples'), os = tx.objectStore('samples');
      const keys = await new Promise((res) => { const r = os.getAllKeys(); r.onsuccess = () => res(r.result); r.onerror = () => res([]); });
      for (const k of keys) { const bytes = await new Promise((res) => { const r = db.transaction('samples').objectStore('samples').get(k); r.onsuccess = () => res(r.result); r.onerror = () => res(null); });
        if (bytes) try { samples[k] = await ctx.decodeAudioData(bytes.slice(0)); } catch (e) {} } } catch (e) {}
  }
  const stepDur = (s) => 60 / T.bpm / s.rate;
  function realign() { t0 = now() + .05; for (const s of T.stacks) s.next = 0; }

  // ---------- the arpeggiator ----------
  // Only notes held by a ball right now are in the sequence. With Range > 1 the held notes repeat an octave up, then two.
  const heldIdx = (s, when) => s.notes.map((_, i) => i).filter((i) => s.held[i] && s.held[i].exp > when);
  function sequence(s, idx) {
    const L = []; for (let o = 0; o < s.range; o++) for (const i of idx) L.push({ m: s.notes[i] + 12 * o, i, o });
    if (s.dir === 'down') return L.reverse();
    if (s.dir === 'updown') return L.length > 2 ? L.concat(L.slice(1, -1).reverse()) : L;
    if (s.dir === 'updown2') return L.concat(L.slice().reverse());
    return L;
  }
  function step(s, when) {
    const idx = heldIdx(s, when); if (!idx.length) { s.i = 0; return; }
    const seq = sequence(s, idx), n = s.dir === 'random' ? seq[Math.floor(Math.random() * seq.length)] : seq[s.i % seq.length]; s.i++;
    if (!T.muted) voice(s.sound || 'pluck', n.m, when, Math.max(.03, stepDur(s) * s.gate));
    s.fx.push({ at: when, i: n.i, o: n.o, len: stepDur(s) * s.gate });
  }
  function schedule() {
    if (G.on) return;   // in the game, notes play when balls enter, not on a timer
    if (!ctx) return; const t = now();
    for (const s of (G.on ? G.stacks : T.stacks)) {
      const d = stepDur(s); if (!s.next || s.next < t - .2) s.next = t0 + Math.ceil((t - t0) / d) * d;
      while (s.next < t + .12) { step(s, s.next); s.next += d; }
    }
  }

  // ---------- geometry ----------
  const stackH = (s) => s.notes.length * BAR_H + 16;
  const stackRect = (s) => { const h = stackH(s), cx = s.x * W, cy = s.y * H; return { x: cx - STACK_W / 2, y: cy - h / 2, w: STACK_W, h }; };
  const barY = (s, r, i) => r.y + r.h - 8 - (i + 1) * BAR_H;   // lowest note at the bottom
  const inRect = (r, x, y, pad = 0) => x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad;
  // the cannon rides an invisible rail along the bottom of the screen
  let railX = .5; try { railX = +(localStorage.getItem('bhd.toy.rail') || .5); } catch (e) {}
  // Phill (Dec 7): the top of the screen is an invisible bumper. It used to sit behind the score bar, so balls vanished under the
  // bar before bouncing; now the bounce line is the bar's lower edge, nothing drawn. (Seen from the falling shapes it rises.)
  const CEIL = () => 0;   // Phill (Dec 7): balls and the laser bounce exactly at the top edge of the screen (invisible)
  let orbC = null;   // floating-balls mode: the cannon floats wherever the right ball is
  const RAIL_PAD = 40, cannon = () => orbC ? { x: orbC.x, y: orbC.y } : ({ x: clamp(railX * W, RAIL_PAD, W - RAIL_PAD), y: H - 46 });
  // each stack is a box with a door in one wall. "auto" puts the door on the wall that faces the cannon.
  function doorSide(s) {
    if (s.door && s.door !== 'auto') return s.door;
    const dx = W / 2 - s.x * W, dy = H - s.y * H; return Math.abs(dx) * .8 > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'bottom' : 'top');
  }
  const full = (s) => s.notes.every((_, i) => s.held[i]);
  // the door's span along its wall: [from, to] in screen px, on the x axis for top/bottom walls, the y axis for left/right walls
  function doorSpan(s, r) { const side = doorSide(s), mid = side === 'left' || side === 'right' ? r.y + r.h / 2 : r.x + r.w / 2; return [mid - DOOR / 2, mid + DOOR / 2]; }

  // A ball that gets in through the door holds the lowest free note for the stack's Hold time, bouncing around inside.
  // When its time is up it pops; if it bounces back out through the door, its note lets go. A full stack closes its door.
  function enter(s, b, t) {
    const k = s.notes.findIndex((_, i) => !s.held[i]); if (k < 0) return false;
    b.inside = s; b.note = k; b.tin = t; s.held[k] = { exp: t + s.hold, ball: b }; s.flash = t; burst(b.x, b.y, s.col, t, 6); return true;
  }
  function leave(b) { const s = b.inside; if (s && s.held[b.note] && s.held[b.note].ball === b) s.held[b.note] = null; b.inside = null; b.note = -1; }
  function burst(x, y, c, t, n) { for (let j = 0; j < n; j++) { const a = Math.random() * 7; T.sparks.push({ x, y, vx: Math.cos(a) * 90, vy: Math.sin(a) * 90, t0: t, c }); } }
  // move a ball one step against one stack's walls; returns true if it went through the door
  function collide(b, s, x0, y0, t) {
    const r = stackRect(s), side = doorSide(s), [d0, d1] = doorSpan(s, r), open = !full(s) || b.inside === s, R = BALL_R;
    if (b.inside === s) {   // inside: bounce off the inner walls, except through the door
      const L = r.x + R, Rr = r.x + r.w - R, T0 = r.y + R, B = r.y + r.h - R;
      const through = (w, along) => side === w && along > d0 + R && along < d1 - R;
      if (b.x < L) { if (through('left', b.y)) { leave(b); return; } b.x = L; b.vx = Math.abs(b.vx); }
      else if (b.x > Rr) { if (through('right', b.y)) { leave(b); return; } b.x = Rr; b.vx = -Math.abs(b.vx); }
      if (b.y < T0) { if (through('top', b.x)) { leave(b); return; } b.y = T0; b.vy = Math.abs(b.vy); }
      else if (b.y > B) { if (through('bottom', b.x)) { leave(b); return; } b.y = B; b.vy = -Math.abs(b.vy); }
      return;
    }
    // outside: if this step crossed into the box, see which wall it crossed and where
    const L = r.x - R, Rr = r.x + r.w + R, T0 = r.y - R, B = r.y + r.h + R;
    if (!(b.x > L && b.x < Rr && b.y > T0 && b.y < B)) return;
    const dx = b.x - x0, dy = b.y - y0; let best = null;
    const tryWall = (w, tc, along) => { if (tc >= 0 && tc <= 1.0001 && (!best || tc < best.tc)) best = { w, tc, along }; };
    if (x0 <= L && dx > 0) { const tc = (L - x0) / dx; tryWall('left', tc, y0 + dy * tc); }
    if (x0 >= Rr && dx < 0) { const tc = (Rr - x0) / dx; tryWall('right', tc, y0 + dy * tc); }
    if (y0 <= T0 && dy > 0) { const tc = (T0 - y0) / dy; tryWall('top', tc, x0 + dx * tc); }
    if (y0 >= B && dy < 0) { const tc = (B - y0) / dy; tryWall('bottom', tc, x0 + dx * tc); }
    if (!best) { best = { w: Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'left' : 'right') : (dy > 0 ? 'top' : 'bottom'), tc: 0, along: 0 }; }
    if (best.w === side && open && best.along > d0 + R && best.along < d1 - R && enter(s, b, t)) return;   // in through the door
    // hit the outside of a wall: bounce off, no sound
    b.x = x0 + dx * best.tc; b.y = y0 + dy * best.tc;
    if (best.w === 'left') { b.x = L - .5; b.vx = -Math.abs(b.vx); } else if (best.w === 'right') { b.x = Rr + .5; b.vx = Math.abs(b.vx); }
    else if (best.w === 'top') { b.y = T0 - .5; b.vy = -Math.abs(b.vy); } else { b.y = B + .5; b.vy = Math.abs(b.vy); }
  }

  // ---------- input ----------
  // Thumb controls (Claude's pick): the screen has two zones.
  //   bottom strip (where the cannon rides): touch or slide there and the cannon glides to sit right under your thumb
  //   anywhere above it: the barrel points straight at your thumb (in the toy, it also fires while you hold)
  // Zones go by where the thumb is right now, so one thumb can slide along the bottom, then push up to aim. Two thumbs work too.
  // Touches that start on a stack still pick it up / open its editor.
  const AIM_MIN = -Math.PI + .12, AIM_MAX = -.12, stripH = () => Math.max(96, H * .16);
  let aimAng = -Math.PI / 2; try { aimAng = clamp(+(localStorage.getItem('bhd.toy.aim') || -Math.PI / 2), AIM_MIN, AIM_MAX); } catch (e) {}
  let aim = { x: Math.cos(aimAng), y: Math.sin(aimAng) }, firing = null, fireAcc = 0, drag = null, railTarget = railX;
  const pads = new Map();   // pointer id -> where that thumb is
  function setAimAng(a) { if (!isFinite(a)) return; aimAng = clamp(a, AIM_MIN, AIM_MAX); aim = { x: Math.cos(aimAng), y: Math.sin(aimAng) }; }
  function padsChanged() {
    let aimPad = null; for (const p of pads.values()) { if (p.y >= H - stripH()) railTarget = clamp(p.x / W, RAIL_PAD / W, 1 - RAIL_PAD / W); else aimPad = p; }
    firing = aimPad; pointAt();
  }
  // Phill (Dec 6): aim like a laptop trackpad. Touching above the strip no longer snaps the barrel to the thumb;
  // sliding the aim thumb sideways turns the barrel from where it is, with mouse-style acceleration, so a small thumb move
  // can swing it far. Slow moves stay fine for precise aiming. The rail slide is unchanged.
  const AIM_PAD = true, AIM_SLOW = .0042, AIM_FAST = .021, AIM_ACCEL_PX = 26;   // radians per pixel at slow / fast thumb speed
  function padAim(p, x) {   // p = the aim thumb, x = its new screen x
    if (p.ax == null) { p.ax = x; return; }
    const dx = x - p.ax; p.ax = x; if (!dx) return;
    const k = Math.min(1, Math.abs(dx) / AIM_ACCEL_PX), gain = AIM_SLOW + (AIM_FAST - AIM_SLOW) * k * k;
    setAimAng(aimAng + dx * gain);
  }
  // Phill (Dec 8): on slab phones the laser aims straight at the finger (no trackpad feel): touch anywhere above the rail strip and
  // the barrel points through the finger, and keeps tracking it however fast it moves. Moving the cannon is unchanged.
  const slabDirect = () => !foldMode();
  function aimAtFinger(x, y) { const c = cannon(); setAimAng(Math.atan2(Math.min(y, c.y - 20) - c.y, x - c.x)); }
  function pointAt() { if (AIM_PAD || !firing || firing.key) return; const c = cannon(); setAimAng(Math.atan2(Math.min(firing.y, c.y - 20) - c.y, firing.x - c.x)); }
  function controlsStep(dt) { railX += (railTarget - railX) * Math.min(1, dt * 14); pointAt(); sweetControls(); }   // the cannon glides
  cv.addEventListener('pointerdown', (e) => {
    if (!ctx) return;
    const hit = G.on || e.clientY >= H - stripH() ? null : [...T.stacks].reverse().find((s) => inRect(stackRect(s), e.clientX, e.clientY, 10));
    if (hit && !drag) { drag = { id: e.pointerId, s: hit, ox: e.clientX - hit.x * W, oy: e.clientY - hit.y * H, sx: e.clientX, sy: e.clientY, moved: false }; cv.setPointerCapture(e.pointerId); return; }
    pads.set(e.pointerId, { x: e.clientX, y: e.clientY, ax: e.clientY < H - stripH() ? e.clientX : null }); cv.setPointerCapture(e.pointerId); padsChanged();
    if (slabDirect() && e.clientY < H - stripH()) aimAtFinger(e.clientX, e.clientY);
  });
  cv.addEventListener('pointermove', (e) => {
    if (drag && drag.id === e.pointerId) {
      if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 8) drag.moved = true;
      if (drag.moved) { drag.s.x = clamp((e.clientX - drag.ox) / W, .05, .95); drag.s.y = clamp((e.clientY - drag.oy) / H, .1, .95); }
    }
    const p = pads.get(e.pointerId); if (p) {
      if (slabDirect()) { if (e.clientY < H - stripH()) aimAtFinger(e.clientX, e.clientY); }   // slab: aim right at the finger
      else if (AIM_PAD) { if (e.clientY < H - stripH()) padAim(p, e.clientX); else p.ax = null; }   // trackpad aim only above the strip
      p.x = e.clientX; p.y = e.clientY; padsChanged(); }
  });
  const up = (e) => {
    if (drag && drag.id === e.pointerId) { if (!drag.moved) select(drag.s); else save(); drag = null; }
    if (pads.delete(e.pointerId)) { padsChanged(); try { localStorage.setItem('bhd.toy.aim', aimAng); localStorage.setItem('bhd.toy.rail', railTarget); } catch (err) {} }
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  // keyboard on a computer: ← → move, ↑ ↓ aim, space fires
  addEventListener('keydown', (e) => { if (!ctx || e.target.tagName === 'INPUT') return;
    if (e.key === 'ArrowLeft') railTarget = clamp(railTarget - .03, 0, 1); else if (e.key === 'ArrowRight') railTarget = clamp(railTarget + .03, 0, 1);
    else if (e.key === 'ArrowUp') setAimAng(aimAng + .06); else if (e.key === 'ArrowDown') setAimAng(aimAng - .06);
    else if (e.key === ' ') { firing = firing || { key: true }; e.preventDefault(); } });
  addEventListener('keyup', (e) => { if (e.key === ' ' && firing && firing.key) firing = null; });

  // ---------- edit panel ----------
  function chips(el, items, cur, on) {
    el.innerHTML = ''; for (const [v, label] of items) { const b = document.createElement('button'); b.className = 'chip' + (v === cur ? ' on' : ''); b.textContent = label; b.onclick = () => on(v); el.appendChild(b); }
  }
  function renderEdit() {
    const s = T.sel; if (!s) return;
    chips($('roots'), NAMES.map((n, i) => [i, n]), s.qual === 'custom' ? -1 : s.root, (v) => { s.root = v; if (s.qual === 'custom') s.qual = 'maj'; setNotes(s, chordNotes(s.root, s.qual)); });
    chips($('quals'), ['maj', 'min', '7', 'maj7', 'm7', 'sus2', 'sus4', 'add9'].map((q) => [q, q]).concat([['custom', 'custom']]), s.qual, (v) => { if (v === 'custom') return; s.qual = v; setNotes(s, chordNotes(s.root, s.qual)); });
    const keys = $('keys'); keys.innerHTML = '';
    for (let k = 0; k < KEY_N; k++) { const m = KEY_LO + k, b = document.createElement('button'), black = [1, 3, 6, 8, 10].includes(m % 12);
      b.className = 'key' + (black ? ' black' : '') + (s.notes.includes(m) ? ' on' : ''); b.textContent = m % 12 === 0 ? nn(m) : ''; b.title = nn(m);
      b.onclick = () => { let ns = s.notes.slice(); if (ns.includes(m)) { if (ns.length > 1) ns = ns.filter((x) => x !== m); } else if (ns.length < MAXN) ns.push(m); else return toast('Up to 6 notes per stack');
        s.qual = 'custom'; setNotes(s, ns.sort((a, b) => a - b)); }; keys.appendChild(b); }
    chips($('dirs'), DIRS, s.dir, (v) => { s.dir = v; s.i = 0; changed(); });
    chips($('rates'), RATES, s.rate, (v) => { s.rate = v; s.next = 0; changed(); });
    chips($('doors'), [['auto', 'Auto'], ['left', '← Left'], ['right', 'Right →'], ['top', '↑ Top'], ['bottom', '↓ Bottom']], s.door || 'auto', (v) => { s.door = v; changed(); });
    chips($('ranges'), [[1, '1 oct'], [2, '2'], [3, '3']], s.range, (v) => { s.range = v; changed(); });
    const snd = SOUNDS.concat(Object.keys(samples).map((k) => ['sample:' + k, '♪ ' + k.replace(/\.[^.]+$/, '').slice(0, 14)])).concat([['load', '＋ Your sample']]);
    chips($('sounds'), snd, s.sound || 'pluck', (v) => { if (v === 'load') return $('sampleFile').click(); s.sound = v; changed(); preview(s); });
    $('gate').value = s.gate; $('hold').value = s.hold; $('holdVal').textContent = s.hold + 's';
  }
  function preview(s) { if (!ctx || T.muted) return; voice(s.sound || 'pluck', s.notes[0], ctx.currentTime + .02, .25); }
  $('sampleFile').onchange = async (e) => {
    const f = e.target.files && e.target.files[0]; e.target.value = ''; const forGame = sampleForGame; sampleForGame = false; if (!f || !ctx) return;
    try { const bytes = await f.arrayBuffer(); samples[f.name] = await ctx.decodeAudioData(bytes.slice(0)); storeSample(f.name, bytes);
      if (forGame) setGSound('sample:' + f.name); else if (T.sel) { T.sel.sound = 'sample:' + f.name; changed(); preview(T.sel); } toast(`${f.name} loaded. It plays as C4 and is pitched for each note`); }
    catch (err) { toast('Could not read that file. Try a WAV or MP3'); }
  };
  function setNotes(s, ns) { for (const b of T.balls) if (b.inside === s) leave(b); s.notes = ns; s.held = []; s.i = 0; changed(); }
  function changed() { save(); renderEdit(); }
  $('gate').oninput = (e) => { if (T.sel) { T.sel.gate = +e.target.value; save(); } };
  $('hold').oninput = (e) => { if (T.sel) { T.sel.hold = +e.target.value; $('holdVal').textContent = T.sel.hold + 's'; save(); } };
  function select(s) { T.sel = s; $('edit').hidden = !s; renderEdit(); }
  $('doneBtn').onclick = () => select(null);
  $('delBtn').onclick = () => { if (!T.sel) return; T.stacks = T.stacks.filter((x) => x !== T.sel); select(null); save(); };
  // new stacks cycle through the diatonic chords of C major: C, Dm, Em, F, G, Am
  const DIATONIC = [[0, 'maj'], [2, 'min'], [4, 'min'], [5, 'maj'], [7, 'maj'], [9, 'min']];
  let addN = 0;
  $('addBtn').onclick = () => {
    const [root, qual] = DIATONIC[addN % DIATONIC.length], a = Math.random() * 7;
    const s = makeStack({ x: clamp(.5 + Math.cos(a) * .3, .1, .9), y: clamp(.5 + Math.sin(a) * .28, .18, .85), root, qual, col: COLS[(T.stacks.length) % COLS.length] });
    addN++; T.stacks.push(s); s.next = 0; save(); select(s); toast(`${NAMES[root]}${qual === 'min' ? 'm' : ''} added: hold and drag it anywhere`);
  };
  let clearArm = 0;
  $('clearBtn').onclick = () => { const t = performance.now();
    if (t - clearArm < 2500) { T.stacks = []; T.balls = []; select(null); save(); $('clearBtn').textContent = 'Clear'; clearArm = 0; return; }
    clearArm = t; $('clearBtn').textContent = 'Tap again to clear'; setTimeout(() => { if (performance.now() - clearArm >= 2400) $('clearBtn').textContent = 'Clear'; }, 2600); };
  function syncBpm() { $('bpm').value = T.bpm; $('bpmVal').textContent = T.bpm; }
  syncBpm();
  function showPresets(on) {
    const el = $('presets'); el.hidden = !on; if (!on) return; const list = $('presetList'); list.innerHTML = '';
    for (const p of PRESETS) { const b = document.createElement('button'); b.className = 'preset'; b.innerHTML = `<b>${p.name}</b><span>${p.desc} · ${p.bpm} BPM</span>`; b.onclick = () => applyPreset(p); list.appendChild(b); }
    const b = document.createElement('button'); b.className = 'preset ghost'; b.innerHTML = '<b>↩ My last layout</b><span>Undo the last preset</span>'; b.onclick = restorePrev; list.appendChild(b);
  }
  $('gameBtn').onclick = () => { gStart(); gTut(true); };   // Phill: the two-thumb picture shows when the game starts
  function gTut(on) {   // pauses the game while it's up (same pause as the sound picker)
    if (on) { burnSound(0, null); bhDrone(0, false); G.paused = true; G.pauseAt = performance.now(); }
    else if (G.paused) { G.paused = false; const pd = (performance.now() - G.pauseAt) / 1000; G.t0 += pd; G.boostUntil += pd; G.sweetNext += pd; G.ct0 += pd; }
    $('gtut').hidden = !on;
  }
  $('gTutGo').onclick = () => gTut(false);
  $('gExit').onclick = () => { const c = G.custom; gExit(); if (c) bOpen(true); };
  // full screen (Phill): ⛶ in both bars toggles it; the title card can start straight into it. Hidden where the browser can't do it.
  const fsEl = document.documentElement, fsOK = !!(fsEl.requestFullscreen || fsEl.webkitRequestFullscreen);
  const fsOn = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  function fsToggle() {
    try { if (fsOn()) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      else { const p = (fsEl.requestFullscreen || fsEl.webkitRequestFullscreen).call(fsEl, { navigationUI: 'hide' }); if (p && p.catch) p.catch(() => toast('Full screen isn’t allowed here')); } } catch (e) { toast('Full screen isn’t allowed here'); }
  }
  document.querySelectorAll('.fsBtn').forEach((b) => { if (!fsOK) b.hidden = true; });
  document.querySelectorAll('.fsToggle').forEach((b) => b.onclick = fsToggle);
  const fsSync = () => document.querySelectorAll('.fsToggle').forEach((b) => { b.textContent = fsOn() ? '⤡' : '⛶'; b.title = fsOn() ? 'Exit full screen' : 'Full screen'; });
  document.addEventListener('fullscreenchange', fsSync); document.addEventListener('webkitfullscreenchange', fsSync);
  $('fsStart').onclick = () => { if (!fsOn()) fsToggle(); $('startBtn').click(); };
  // the game's sound picker: pauses the game while it's open
  let sampleForGame = false;
  function renderGSounds() {
    const snd = SOUNDS.concat(Object.keys(samples).map((k) => ['sample:' + k, '♪ ' + k.replace(/\.[^.]+$/, '').slice(0, 14)])).concat([['load', '＋ Your sample']]);
    chips($('gSounds'), snd, G.sound, (v) => { if (v === 'load') { sampleForGame = true; return $('sampleFile').click(); } setGSound(v); });
  }
  function setGSound(v) {
    G.sound = v; try { localStorage.setItem('bhd.toy.gsound2', v); } catch (e) {}
    for (const s of G.stacks) s.sound = v; renderGSounds();
    if (ctx && !T.muted) [60, 64, 67, 72].forEach((m, i) => voice(v, m, ctx.currentTime + .02 + i * .09, .25));
  }
  function gSoundOpen(on) {
    if (on && (!G.on || G.over)) return;
    if (on) { dronesStopAll(); lzPadOff(now()); burnSound(0, null); bhDrone(0, false); G.paused = true; G.pauseAt = performance.now(); renderGSounds(); syncSus(); }
    else if (G.paused) { G.paused = false; const pd = (performance.now() - G.pauseAt) / 1000; G.t0 += pd; G.boostUntil += pd; G.sweetNext += pd; if (G.shieldUntil) G.shieldUntil += pd; if (G.shieldNext) G.shieldNext += pd; }
    $('gsound').hidden = !on;
  }
  // Sustain slider (in the same pop-up)
  const susWord = (v) => v < .08 ? 'dry: no ringing over' : v < .35 ? 'short' : v < .7 ? 'ringing' : 'long ring';
  function syncSus() { $('gSus').value = G.sus; $('gSusVal').textContent = susWord(G.sus); }
  $('gSus').oninput = (e) => { G.sus = +e.target.value; try { localStorage.setItem('bhd.toy.gsus', G.sus); } catch (err) {} syncSus(); };
  $('gSus').onchange = () => { if (!ctx || T.muted) return; const demo = { sound: G.sound }; [60, 64, 67, 71, 72, 71, 67, 64].forEach((m, i) => gPlay(demo, m, ctx.currentTime + .03 + i * .07)); };
  $('gSoundBtn').onclick = () => gSoundOpen(true);
  $('gSoundDone').onclick = () => gSoundOpen(false);
  $('gsound').onclick = (e) => { if (e.target.id === 'gsound') gSoundOpen(false); };
  $('goRetry').onclick = () => G.custom ? bPlay() : G.won ? campEndless() : gStart();
  if ($('goAgain')) $('goAgain').onclick = () => gStart();
  function campEndless() {   // after the win: the old endless cascade carries on (Phill)
    G.won = false; G.over = false; G.camp = false; $('gameover').hidden = true; setLevel(1, now()); G.sweetNext = now() + 10; G.spawnNext = 0; gHud(); }
  $('goToy').onclick = (e) => { e.preventDefault(); const c = G.custom; gExit(); if (c) bOpen(true); };
  $('presetBtn').onclick = () => { select(null); showPresets($('presets').hidden); };
  $('presetClose').onclick = () => showPresets(false);
  $('bpm').oninput = (e) => { T.bpm = +e.target.value; $('bpmVal').textContent = T.bpm; realign(); save(); };
  $('muteBtn').onclick = () => { T.muted = !T.muted; $('muteBtn').setAttribute('aria-pressed', T.muted); };
  let toastT = 0; function toast(m) { if (G.on) return; const el = $('toast');   // Phill: no pop-ups during the game
     el.textContent = m; el.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 2200); }

  // TEST ONLY (Phill, Dec 20: "I'll test both first"): a switch on the start card between a BIG audio buffer ('playback': fewer crackles
  // on phones, a little more delay) and the SNAPPY default ('interactive'). Picked before Start, remembered; comes out once Phill picks.
  const phone = matchMedia('(pointer: coarse)').matches;   // Dec 22: phones start on the BIG buffer (crackle fix); the test switch can still flip it
  const bufBig = () => { let v = null; try { v = localStorage.getItem('sf.bufTest'); } catch (e) {} return v ? v === 'big' : phone; };
  // On the app screens the switch floats over the Tap to start screen (#sTap, built by screens.js after this file) and hides with it.
  const bufMount = (f) => (document.readyState === 'loading' ? addEventListener('DOMContentLoaded', f, { once: true }) : setTimeout(f, 0));   // after screens.js has built #sTap
  bufMount(() => { const tap = $('sTap'), sb = tap || $('startBtn'); if (sb) { const bt = document.createElement('button'); bt.id = 'bufTest'; bt.className = 'pill'; bt.style.cssText = (tap ? 'position:fixed;left:50%;bottom:calc(24px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:60;' : 'display:block;margin:14px auto 0;') + 'min-height:44px;padding:8px 16px;border-radius:22px;border:1px solid rgba(255,255,255,.4);background:rgba(0,0,0,.35);color:#fff;font:600 14px system-ui,sans-serif';
      const lab = () => { bt.textContent = bufBig() ? 'Sound buffer: BIG (smoother) · tap to switch' : 'Sound buffer: SNAPPY · tap to switch'; };
      bt.onclick = (e) => { e.stopPropagation(); try { localStorage.setItem('sf.bufTest', bufBig() ? 'snappy' : 'big'); } catch (er) {} lab(); }; lab(); sb.after(bt);
      if (tap) { const sync = () => { bt.hidden = tap.hidden; }; sync(); new MutationObserver(sync).observe(tap, { attributes: true, attributeFilter: ['hidden'] }); } } });
  async function audioStart(prog) {   // the first tap: unlock sound and load the samples (prog(done, total) reports real progress)
    if (ctx) return; { const bt = $('bufTest'); if (bt) bt.remove(); }   // the test switch goes once sound starts
    const step = (k) => { try { prog && prog(k, 3); } catch (e) {} };
    // Dec 20 (Phill: static, clicks, sound lagging on his phone): a bigger output buffer so the phone's audio thread doesn't run dry
    // (dropouts are heard as crackle). Notes are started on the game's own clock, so the extra ~40 ms is the same for every sound.
    try { ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: (OPT.smoothAudio === true || bufBig()) ? 'playback' : 'interactive' }); } catch (e) { ctx = new (window.AudioContext || window.webkitAudioContext)(); }   // Dec 20: bigger buffer held for Phill's pick; set SF_OPTS.smoothAudio = true to try it (no Settings switch)
    master = ctx.createGain(); master.gain.value = .9 * (OPT.volume == null ? 1 : OPT.volume);
    // a gentle limiter on the way out: a clear's chord flourish could peak past full scale and crackle (clipping heard as a harsh stab)
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -8; lim.knee.value = 6; lim.ratio.value = 10; lim.attack.value = .003; lim.release.value = .2; lim.connect(ctx.destination); mixBuild(lim);   // Dec 20: the mix bus (EQ, air, glue) now sits before the limiter
    try { await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 1500))]); } catch (e) {}
    step(1); let k = 1; const one = (p) => p.then(() => step(++k));
    await Promise.race([Promise.all([one(loadPluck()), one(loadSamples())]), new Promise((r) => setTimeout(r, 4000))]);
  }
  $('startBtn').onclick = async () => {
    await audioStart();
    realign(); $('title').hidden = true;
    if (window.STACK_GAME_ONLY) { $('gExit').hidden = true; $('goToy').hidden = true; gStart(); gTut(true); return; }   // Stack Fall's own page: straight into the game, no toy
    $('bar').hidden = false; toast('Slide along the bottom to move. Slide a thumb sideways above it to aim, like a trackpad.');
  };

  // ======================================================================
  // GAME MODE (one level, designed by Claude): "Stack Fall"
  // Chord stacks are neon shapes with one opening at the bottom and a number: that many balls must get inside.
  // A full stack is satisfied, plays a flourish and disappears. Shapes keep cascading down; any that reach the bottom of the screen end the game,
  // the rest fall off the bottom, and new ones keep coming. Every satisfied stack makes them fall faster.
  // The cannon fires by itself, slowly at first and faster with every ball you land. You only move (right thumb) and aim (left thumb).
  // ======================================================================
  // LASER VERSION (Phill, Dec 7: test page blackhole/laser.html sets window.STACK_LASER). No cannon balls: the laser itself clears
  // shapes. Light that gets in (through the opening, or a hole it burned) bounces around inside and runs the shape's clear timer.
  // Hitting a wall burns a hole if the laser stays in one spot (BURN_SPAN px) for BURN_SEC. The rainbow orb doubles laser power.
  const HOLE_FEED = 1.5, LASER = !!window.STACK_LASER, BURN_SEC = 1.5, BURN_SPAN = 40, HOLE_W = 20, LIGHT_K = .25;   // LIGHT_K: seconds of light per ball the shape would need
  const G = { on: false, over: false, stacks: [], cleared: 0, landed: 0, t0: 0, best: 0, spawnNext: 0, score: 0, boostUntil: 0, boostRate: 0, sweet: null, sweetNext: 0, groupsDone: 0 };
  try { G.best = +(localStorage.getItem(LASER ? 'bhd.toy.bestL' : 'bhd.toy.best2') || 0); } catch (e) {}   // best SCORE (bhd.toy.best was best stacks, before scoring)
  // Sustain (Phill): how long each ball sound rings. At the bottom every new hit on a shape cuts the last one off, so fast hits never
  // pile up into resonance; turn it up and the notes ring on and overlap.
  G.sus = .3; try { const v = localStorage.getItem('bhd.toy.gsus'); if (v !== null) G.sus = clamp(+v, 0, 1); } catch (e) {}
  const susRel = () => .12 + 2.4 * G.sus, susHold = () => .02 + 1.6 * G.sus * G.sus, susLen = () => .04 + .4 * G.sus;
  // Phill: the player picks one sound for every ball in the game (🔊 in the game bar opens the picker; marimba by default)
  G.sound = 'milk'; try { G.sound = localStorage.getItem('bhd.toy.gsound2') || 'milk'; } catch (e) {}   // Phill (Dec 12): Milk is the main arp; new key so old saved picks don't override it
  const SHAPES = [['triangle', 3], ['square', 4], ['pentagon', 5], ['hexagon', 6], ['circle', 22]];
  const G_DOOR = 40, G_HOLD = 2.5, CANNON_R = 26;
  // DIFFICULTY (Phill: start easy and satisfying, get harder). 0 at the start, 1 after ~6 minutes (clears push it a little too).
  const gDiff = () => G.on ? (G.camp ? campDiff() : clamp((now() - G.t0) / 360 + G.cleared / 150, 0, 1)) : 0;
  const gFall = () => 17 * (1 + 1.2 * gDiff());                          // px per second
  // Fire rate (Phill): a steady default; every 5 cleared stacks (Phill, Dec 6) = 10 s boost; clearing a sweet spot = 10 s of an even faster boost
  const G_RATE = 1.5, G_BOOST = 6, G_SWEET_BOOST = 10, BOOST_SEC = 10;
  const gFireRate = () => G.on && now() < G.boostUntil ? G.boostRate : G_RATE;
  function gBoost(rate) { const t = now(); G.boostRate = Math.max(rate, t < G.boostUntil ? G.boostRate : 0); G.boostUntil = t + BOOST_SEC; gHud(); }
  const gMaxOnScreen = () => Math.min(5, 2 + Math.floor(G.cleared / 6));   // Phill: too many shapes too early made it unbeatable
  // a regular polygon with a flat bottom edge, and its walls with a gap (the opening) cut out of the bottom
  function makeShape(n, R, edge) {
    const v = []; for (let k = 0; k < n; k++) { const a = Math.PI / 2 + Math.PI / n + 2 * Math.PI * k / n; v.push([Math.cos(a) * R, Math.sin(a) * R]); }
    if (edge != null) {   // sweet-spot shapes: the opening sits in the middle of edge `edge`, whichever way it faces
      const segs = []; let doorSeg = null, doorN = null;
      for (let k = 0; k < n; k++) { const A = v[k], B = v[(k + 1) % n];
        if (k !== edge) { segs.push([A, B]); continue; }
        const mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2, L = Math.hypot(B[0] - A[0], B[1] - A[1]), ux = (B[0] - A[0]) / L, uy = (B[1] - A[1]) / L;
        const P1 = [mx - ux * G_DOOR / 2, my - uy * G_DOOR / 2], P2 = [mx + ux * G_DOOR / 2, my + uy * G_DOOR / 2], ml = Math.hypot(mx, my);
        segs.push([A, P1], [P2, B]); doorSeg = [P1, P2]; doorN = [mx / ml, my / ml]; }
      return { v, segs, doorSeg, doorN };
    }
    const segs = [];
    for (let k = 0; k < n; k++) { const A = v[k], B = v[(k + 1) % n];
      if (A[1] > R * .3 && B[1] > R * .3) {        // a bottom edge: cut the opening out of it (|x| < door/2)
        const cut = (P, Q) => { const lo = -G_DOOR / 2, hi = G_DOOR / 2, out = [];
          const pts = [P]; for (const xc of [lo, hi]) { const tt = (xc - P[0]) / (Q[0] - P[0]); if (tt > 0 && tt < 1) pts.push([xc, P[1] + (Q[1] - P[1]) * tt]); } pts.push(Q);
          pts.sort((a, b) => (a[0] - P[0]) * (Q[0] - P[0]) - (b[0] - P[0]) * (Q[0] - P[0]));
          for (let i = 0; i < pts.length - 1; i++) { const mx = (pts[i][0] + pts[i + 1][0]) / 2; if (mx <= lo || mx >= hi) out.push([pts[i], pts[i + 1]]); } return out; };
        segs.push(...cut(A, B)); }
      else segs.push([A, B]); }
    const by = Math.max(...v.map((q) => q[1]));
    return { v, segs, doorSeg: [[-G_DOOR / 2, by], [G_DOOR / 2, by]], doorN: [0, 1] };
  }
  // Harmony (Phill: every stack must work with the others). All shapes follow ONE shared progression, 2 bars per chord on the BPM clock,
  // so at any moment every shape is playing tones of the same chord. Each shape gets its own register (low / mid / high) so they
  // layer like a band instead of piling up in one octave. Progression: Cmaj7 - Am7 - Fmaj7 - G6 (all in C major).
  const GPROG_L1 = [{ name: 'Cmaj7', root: 0, iv: [0, 4, 7, 11] }, { name: 'Am7', root: 9, iv: [0, 3, 7, 10] }, { name: 'Fmaj7', root: 5, iv: [0, 4, 7, 11] }, { name: 'G6', root: 7, iv: [0, 4, 7, 9] }];
  // LEVEL 2 (Phill, Dec 8): a minor-key progression. A natural minor (Am7 Fmaj7 Dm7 Em7) shares C major's notes, so every melody,
  // harmony-a-third-below and diamond voicing stays in key.
  const GPROG_L2 = [{ name: 'Am7', root: 9, iv: [0, 3, 7, 10] }, { name: 'Fmaj7', root: 5, iv: [0, 4, 7, 11] }, { name: 'Dm7', root: 2, iv: [0, 3, 7, 10] }, { name: 'Em7', root: 4, iv: [0, 3, 7, 10] }];
  let GPROG = GPROG_L1;
  // ---------- THE 100-LEVEL GAME (Phill, Dec 10): 10 worlds x 10 levels ----------
  // Each world has its own scale (Phill picked the list) and its home note rises a whole step every world (C D E F# G# Bb, then round
  // again). Each world's 4-chord progression stays inside its scale. q = chord shape (semitones above the chord root), r = chord root
  // above the world's home note. These replace the old level 1 / level 2 progressions while the 100-level game is on.
  const Q = { maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], dom7: [0, 4, 7, 10], six: [0, 4, 7, 9], sus47: [0, 5, 7, 10], six2: [0, 2, 7, 9], aug7: [0, 4, 8, 10], mM7: [0, 3, 7, 11] };
  const QNAME = { maj7: 'maj7', m7: 'm7', dom7: '7', six: '6', sus47: '7sus4', six2: '6sus2', aug7: '7♯5', mM7: 'm(maj7)' };
  const PCN = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
  const WORLDS = [
    { name: 'Open doors', scaleName: 'Ionian', scale: [0, 2, 4, 5, 7, 9, 11], prog: [[0, 'maj7'], [9, 'm7'], [5, 'maj7'], [7, 'six']] },
    { name: 'Banks', scaleName: 'Mixolydian', scale: [0, 2, 4, 5, 7, 9, 10], prog: [[0, 'dom7'], [10, 'maj7'], [5, 'maj7'], [7, 'm7']] },
    { name: 'Clear diamonds', scaleName: 'Lydian', scale: [0, 2, 4, 6, 7, 9, 11], prog: [[0, 'maj7'], [2, 'dom7'], [7, 'maj7'], [11, 'm7']] },
    { name: 'Odd shapes', scaleName: 'Dorian', scale: [0, 2, 3, 5, 7, 9, 10], prog: [[0, 'm7'], [5, 'dom7'], [3, 'maj7'], [10, 'maj7']] },
    { name: 'Blue diamonds', scaleName: 'Major pentatonic', scale: [0, 2, 4, 7, 9], prog: [[0, 'six'], [9, 'm7'], [2, 'sus47'], [7, 'six2']] },
    { name: 'Burns', scaleName: 'Phrygian', scale: [0, 1, 3, 5, 7, 8, 10], prog: [[0, 'm7'], [1, 'maj7'], [8, 'maj7'], [10, 'm7']] },
    { name: 'Minor key', scaleName: 'Aeolian', scale: [0, 2, 3, 5, 7, 8, 10], prog: [[0, 'm7'], [8, 'maj7'], [5, 'm7'], [7, 'm7']] },
    { name: 'Lines and grid', scaleName: 'Harmonic minor', scale: [0, 2, 3, 5, 7, 8, 11], prog: [[0, 'mM7'], [5, 'm7'], [8, 'maj7'], [7, 'dom7']] },
    { name: 'Rainbow orb', scaleName: 'Whole tone', scale: [0, 2, 4, 6, 8, 10], prog: [[0, 'aug7'], [2, 'aug7'], [4, 'aug7'], [2, 'aug7']] },
    { name: 'Finale', scaleName: 'Phrygian dominant', scale: [0, 1, 4, 5, 7, 8, 10], prog: [[0, 'dom7'], [1, 'maj7'], [5, 'mM7'], [10, 'm7']] },
  ];
  const WORLD_TITLE = ["First Light", "Bank Shot Alley", "Prism Garden", "Odd Angles", "Blue Hour", "Welding Hall", "Minor Moon", "Mirror Grid", "Rainbow Drift", "Event Horizon"];   // shown as the world fades in (Phill chose Set A, Dec 11)
  const WORLD_HOME = (w) => (2 * (w - 1)) % 12;   // C D E F# G# Bb C D E F#
  let SCALE = [0, 2, 4, 5, 7, 9, 11];             // the scale in use, as pitch classes (C major until a world sets it)
  function worldProg(w) { const W0 = WORLDS[w - 1], home = WORLD_HOME(w);
    return W0.prog.map(([r, q]) => { const root = (home + r) % 12; return { name: PCN[root] + QNAME[q], root, iv: Q[q] }; }); }
  // the lead line for each chord: 8 quarter notes walking the chord's own tones, with a passing note from the scale. Same contours
  // as the hand-written level 1 lines, so the diamond melody keeps its feel in every key.
  function worldMelody(prog) {
    const shapes = [[1, 2, 3, 2, 2.5, 2, 1, 0], [0, 1, 2, 2.5, 2, 1, 0, 1], [1, 2, 3, 2.5, 2, 1, 0.5, 1], [0, 2, 3, 2, 1, 0, -0.5, 0]];
    const up = (m) => { for (let k = 1; k < 12; k++) if (SCALE.includes((m + k) % 12)) return m + k; return m + 1; };
    const dn = (m) => { for (let k = 1; k < 12; k++) if (SCALE.includes(((m - k) % 12 + 12) % 12)) return m - k; return m - 1; };
    return prog.map((ch, ci) => { let lo = 71 + ((ch.root - 71) % 12 + 12) % 12; if (lo > 76) lo -= 12; const ct = [...ch.iv, 12].map((iv) => lo + iv);
      return shapes[ci % 4].map((x) => x === Math.floor(x) ? ct[x] : x < 0 ? dn(ct[0]) : up(ct[Math.floor(x)])); });
  }
  const GROLES = [{ name: 'low', base: 48, pick: [0, 2] }, { name: 'mid', base: 60, pick: [0, 1, 2, 3] }, { name: 'high', base: 72, pick: [0, 1, 2, 3] }];
  const gChordDur = () => 8 * 60 / T.bpm;
  const holeUp = () => !!(G.sweet && G.sweet.hole && !G.sweet.hole.cleared && G.stacks.includes(G.sweet.hole));
  const gChordIdx = (t) => Math.floor(Math.max(0, t - G.ct0) / gChordDur()) % GPROG.length;   // Phill (9:26 PM): the progression keeps moving while a black hole is up, so it stays part of the same song
  function gVoice(ch, role) {   // the chord's tones (by role) placed upward from the role's base octave
    const r = GROLES[role], lo = r.base + ((ch.root - r.base % 12 + 12) % 12) - (ch.root >= 7 ? 12 : 0);
    return r.pick.map((k) => lo + ch.iv[k]).sort((a, b) => a - b);
  }
  function gHarmony(t) {
    const ci = gChordIdx(t); if (ci === G.chord) return; G.chord = ci; const ch = GPROG[ci]; $('gChord').textContent = ch.name;
    for (const s of G.stacks) gSetChord(s);
  }
  function gSetChord(s) { const ch = GPROG[Math.max(0, G.chord || 0)]; s.notes = gVoice(ch, s.role); s.chordName = ch.name; }
  const GDIRS = ['up', 'down', 'updown', 'updown2'];
  let gCount = 0;
  // early stacks are small (3-5) so you can clear them right away; they grow as you clear
  const gNeed = () => G.cleared < 4 ? 3 + Math.floor(Math.random() * 3) : Math.min(30, Math.round(4 + Math.random() * 4 + (G.cleared - 4) * 1.1));
  const gR = (need) => Math.min(84, 44 + need * 1.4);
  function gMake(x, y, n, shape, need, R, edge) {
    const geo = makeShape(n, R, edge), role = gCount % GROLES.length;
    const st = makeStack({ root: 0, qual: 'maj', dir: GDIRS[gCount % GDIRS.length], rate: 4, hold: G_HOLD, gate: .55, col: COLS[gCount % COLS.length], sound: G.sound });
    const ds = geo.doorSeg;
    Object.assign(st, { gx: true, x, y, R, shape, n, verts: geo.v, segs: geo.segs, doorSeg: ds, doorN: geo.doorN, dc: [(ds[0][0] + ds[1][0]) / 2, (ds[0][1] + ds[1][1]) / 2], need, got: 0, role }); gSetChord(st); gCount++; st.next = 0;
    return st;
  }
  const EDGE_GAP = 30;   // Phill: keep shapes a little way in from the screen edges
  // the blue diamond only comes while a clear one is up, and sits where the clear one's rainbow reaches it (Phill: close enough to angle)
  function placeBlue(pr) {
    for (let k = 0; k < 10; k++) { const side = Math.random() < .5 ? -1 : 1, bx = clamp(pr.x + side * (55 + Math.random() * 55), PRISM_R + EDGE_GAP, W - PRISM_R - EDGE_GAP), by = pr.y - 95 - Math.random() * 45;
      if (Math.abs(bx - pr.x) < 45) continue;
      if (G.stacks.every((o) => o === pr || Math.hypot(o.x - bx, o.y - by) > o.R + PRISM_R + 24)) { G.stacks.push(makePrism(bx, by, true)); return true; } }
    return false;
  }
  function gSpawn(y) {
    const need = gNeed(), R = gR(need);
    let x = 0, ok = false;
    for (let tries = 0; tries < 14 && !ok; tries++) { x = R + EDGE_GAP + Math.random() * Math.max(1, W - 2 * R - 2 * EDGE_GAP); ok = G.stacks.every((o) => Math.hypot(o.x - x, o.y - y) > o.R + R + 70); }
    if (!ok) return false;
    const [shape, n] = SHAPES[gCount % SHAPES.length], roll = Math.random(), count = (f) => G.stacks.filter(f).length;
    if (G.cleared >= 2 && roll < .13 && !count((o) => o.prism && !o.blue)) { G.stacks.push(makePrism(x, y)); return true; }                // a little rare, not super rare
    if (G.cleared >= 1 && roll >= .13 && roll < .3 && count((o) => o.bumper2) < 2) { G.stacks.push(makeBumper(x, y, n, R * .8)); return true; }
    const edge = Math.random() < .45 ? null : Math.floor(Math.random() * n);   // Phill: openings on any side (about half still at the bottom)
    G.stacks.push(gMake(x, y, n, shape, need, R, edge)); return true;
  }
  // BUMPERS (Phill): closed shapes with no opening; balls just bounce off (silent, like every outside wall). They fall like the rest.
  function makeBumper(x, y, n, R) {
    const v = []; for (let q = 0; q < n; q++) { const a = Math.PI / 2 + Math.PI / n + 2 * Math.PI * q / n; v.push([Math.cos(a) * R, Math.sin(a) * R]); }
    const st = makeStack({ col: '#8F7FB8', sound: G.sound, dir: 'up' });
    Object.assign(st, { gx: true, x, y, R, n, shape: 'bumper', verts: v, segs: v.map((P, q) => [P, v[(q + 1) % n]]), doorSeg: [[0, 0], [0, 0]], doorN: [0, 1], dc: [0, 0], need: 0, got: 0, role: 0, solid: true, bumper2: true });
    gSetChord(st); return st;
  }
  // BARRIERS (Phill, Dec 8; checker test version only): shapes missing a side. Not clearable, never kill; light bounces off both
  // faces. Their walls SQUARE the light: it always leaves at exactly 45 degrees, so with the side walls and ceiling the beams form a
  // grid of perfect squares (sitting on their corners). Kinds to try: open square, open triangle, open hexagon, corner (L).
  // Phill (Dec 8): a bunch of kinds to test: open triangle/square/pentagon/hexagon/octagon, corner, open arc, two parallel bars.
  const BARRIER_SHAPES = ['bHex', 'bSq', 'bTri', 'bL', 'bPent', 'bOct', 'bArc', 'bBars'];
  // Phill (Dec 8, later): try plain single LINES instead. Fixed angles from flat (mirrored at random), short to long.
  const LINE_KINDS = { lFlat: [0, 1], lTilt22: [22.5, 1], lDiag45: [45, 1], lTilt67: [67.5, 1], lUp: [90, 1], lLong: [0, 1.7] };
  LINE_KINDS.lLongUp = [90, 1.7];
  const BARRIER_KINDS = ['lLong', 'lLongUp'];   // Phill (Dec 8): long flat and upright lines only (easiest true 45: hit them at 45)
  function makeBarrier(x, y, kind, fa, R) {
    if (LINE_KINDS[kind]) { const [deg, len] = LINE_KINDS[kind], a = (Math.random() < .5 ? 1 : -1) * deg * Math.PI / 180, L = R * 1.15 * len, P = [-Math.cos(a) * L, -Math.sin(a) * L], Q = [Math.cos(a) * L, Math.sin(a) * L];
      const st = makeStack({ col: '#7CFFCB', sound: G.sound, dir: 'up' });
      Object.assign(st, { gx: true, x, y, R: L, n: 2, shape: 'barrier', kind, verts: [P, Q], segs: [[P, Q]], doorSeg: [[0, 0], [0, 0]], doorN: [0, 1], dc: [0, 0], need: 0, got: 0, role: 0, solid: true, bumper: true, barrier: true, snap: true });
      gSetChord(st); return st; }
    const n = { bTri: 3, bPent: 5, bHex: 6, bOct: 8, bArc: 12 }[kind] || 4, v = [];
    for (let q = 0; q < n; q++) { const a = fa + Math.PI / n + 2 * Math.PI * q / n; v.push([Math.cos(a) * R, Math.sin(a) * R]); }   // edge n-1 -> 0 faces fa: that's the open side
    const gone = kind === 'bL' ? [n - 1, n - 2] : kind === 'bArc' ? [n - 1, 0, n - 2] : kind === 'bBars' ? [n - 1, 1] : [n - 1], segs = v.map((P, q) => [P, v[(q + 1) % n]]).filter((_, q) => !gone.includes(q));
    const st = makeStack({ col: '#7CFFCB', sound: G.sound, dir: 'up' });
    Object.assign(st, { gx: true, x, y, R, n, shape: 'barrier', kind, verts: v, segs, doorSeg: [[0, 0], [0, 0]], doorN: [0, 1], dc: [0, 0], need: 0, got: 0, role: 0, solid: true, bumper: true, barrier: true, snap: true });
    gSetChord(st); return st;
  }
  function drawBarrier(s, t) {   // Phill (Dec 8): rainbow colours running along the barrier like chase lights
    g.save(); g.lineCap = 'round'; let along = 0;
    for (const [P, Q] of s.segs) { const L = Math.hypot(Q[0] - P[0], Q[1] - P[1]), n = Math.max(2, Math.round(L / 6));
      for (let i = 0; i < n; i++) { const u0 = i / n, u1 = (i + 1) / n, d = along + L * (u0 + u1) / 2, hue = ((d * 4 - t * 420) % 360 + 360) % 360;
        const x0 = s.x + P[0] + (Q[0] - P[0]) * u0, y0 = s.y + P[1] + (Q[1] - P[1]) * u0, x1 = s.x + P[0] + (Q[0] - P[0]) * u1, y1 = s.y + P[1] + (Q[1] - P[1]) * u1;
        const col = `hsl(${hue},100%,62%)`; g.strokeStyle = col; g.shadowColor = col; g.shadowBlur = 12; g.lineWidth = 4.5; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
      along += L; }
    g.shadowBlur = 0; g.lineWidth = 1.2; g.strokeStyle = rgba('#FFFFFF', .75); g.beginPath(); for (const [P, Q] of s.segs) { g.moveTo(s.x + P[0], s.y + P[1]); g.lineTo(s.x + Q[0], s.y + Q[1]); } g.stroke(); g.restore();
  }
  // PRISM (Phill): a crystal. Balls bounce off it, but laser light goes in, fans out like a rainbow and leaves in many directions.
  // A shape held in that rainbow light for PRISM_SEC seconds clears. While the light fans out, a big reverb saw chord plays.
  const BLUE_CLEAR_X = 2, PRISM_R = 30, PRISM_SEC = 1.5, PRISM_RAYS = 7, PRISM_FAN = 1.9;
  // BLUE DIAMOND (Phill, Dec 6): only light coming OUT of a clear prism makes it refract (the cannon's own beam just bounces off).
  // It splits that light into even more beams (BLUE_RAYS), and while it fans, a richer chord plays: extended voicings
  // (9ths, 13ths, #11 on F) with bright harmonics and a slow shimmer.
  const BLUE_RAYS = 11, BLUE_FAN = 2.6;
  function makePrism(x, y, blue) {
    const v = [[0, -PRISM_R * 1.15], [PRISM_R * .8, 0], [0, PRISM_R * 1.15], [-PRISM_R * .8, 0]];
    const st = makeStack({ col: blue ? '#3D9BFF' : '#BFF3FF', sound: G.sound, dir: 'up' }); if (blue) st.blue = true;
    st.life = st.lifeMax = Math.max(4, 10 - 6 * gDiff());   // Phill: each diamond has 10 s of light in it (down to 4 s as the game gets harder); it only counts while it's fanning
    Object.assign(st, { gx: true, x, y, R: PRISM_R * 1.15, n: 4, shape: 'prism', verts: v, segs: v.map((P, q) => [P, v[(q + 1) % 4]]), doorSeg: [[0, 0], [0, 0]], doorN: [0, 1], dc: [0, 0], need: 0, got: 0, role: 0, solid: true, prism: true });
    gSetChord(st); return st;
  }
  // ---------- SHAPE LIBRARY ----------
  // Regular shapes are built with their opening at the bottom, then turned so the opening faces any angle.
  // Odd shapes (L, T, U, chevron, slanted block) are drawn from outlines; their opening goes on the edge that best faces the asked direction.
  const ODD = {
    L: { v: [[-1, -1], [-.15, -1], [-.15, .1], [1, .1], [1, 1], [-1, 1]], lp: [-.55, .35] },
    T: { v: [[-1, -.25], [-.32, -.25], [-.32, -1], [.32, -1], [.32, -.25], [1, -.25], [1, .7], [-1, .7]], lp: [0, .3] },
    U: { v: [[-1, -1], [-.42, -1], [-.42, .3], [.42, .3], [.42, -1], [1, -1], [1, 1], [-1, 1]], lp: [0, .66] },
    chev: { v: [[0, -1], [1, .05], [1, 1], [0, .2], [-1, 1], [-1, .05]], lp: [0, -.2] },
    para: { v: [[-1, -.62], [.38, -.62], [1, .62], [-.38, .62]], lp: [0, .05] },
    // level 2 shapes (Phill, Dec 8: new shapes). Only edges long enough for the opening can carry it.
    house: { v: [[0, -1], [1, -.45], [1, 1], [-1, 1], [-1, -.45]], lp: [0, .3] },
    arrow: { v: [[0, -1.05], [1.05, .05], [.5, .05], [.5, 1], [-.5, 1], [-.5, .05], [-1.05, .05]], lp: [0, .4] },
    zed: { v: [[-1, -1], [.45, -1], [.45, -.15], [1, -.15], [1, 1], [-.45, 1], [-.45, .15], [-1, .15]], lp: [0, 0] },
    bow: { v: [[-1, -1], [0, -.35], [1, -1], [1, 1], [0, .35], [-1, 1]], lp: [0, 0] },
    kite: { v: [[0, -1], [.9, -.25], [0, 1.05], [-.9, -.25]], lp: [0, 0] },
    trap: { v: [[-.55, -.8], [.55, -.8], [1, .8], [-1, .8]], lp: [0, .1] },
  };
  const FACE = { down: Math.PI / 2, up: -Math.PI / 2, left: Math.PI, right: 0 };
  const faceAng = (f) => typeof f === 'number' ? f : FACE[f] != null ? FACE[f] : FACE.down;
  function rotGeo(geo, th) {   // turn a shape built with its door facing down (doorN 0,1) to face angle th
    const r = th - Math.PI / 2, c = Math.cos(r), s2 = Math.sin(r), R2 = ([x, y]) => [x * c - y * s2, x * s2 + y * c];
    return { v: geo.v.map(R2), segs: geo.segs.map(([P, Q]) => [R2(P), R2(Q)]), doorSeg: geo.doorSeg.map(R2), doorN: R2(geo.doorN) };
  }
  function oddGeo(kind, R, face) {
    const def = ODD[kind], v = def.v.map(([x, y]) => [x * R * .85, y * R * .85]); let area = 0;
    for (let i = 0; i < v.length; i++) { const [x1, y1] = v[i], [x2, y2] = v[(i + 1) % v.length]; area += x1 * y2 - x2 * y1; }
    const wind = Math.sign(area), fx = Math.cos(faceAng(face)), fy = Math.sin(faceAng(face)); let best = -9, bi = 0;
    v.forEach((P, i) => { const Q = v[(i + 1) % v.length], ex = Q[0] - P[0], ey = Q[1] - P[1], L = Math.hypot(ex, ey); if (L < G_DOOR + 14) return;
      const d = (wind * ey / L) * fx + (-wind * ex / L) * fy + L * .001; if (d > best) { best = d; bi = i; } });
    const segs = []; let doorSeg = null, doorN = null;
    v.forEach((P, i) => { const Q = v[(i + 1) % v.length]; if (i !== bi) { segs.push([P, Q]); return; }
      const ex = Q[0] - P[0], ey = Q[1] - P[1], L = Math.hypot(ex, ey), ux = ex / L, uy = ey / L, mx = (P[0] + Q[0]) / 2, my = (P[1] + Q[1]) / 2;
      const P1 = [mx - ux * G_DOOR / 2, my - uy * G_DOOR / 2], P2 = [mx + ux * G_DOOR / 2, my + uy * G_DOOR / 2]; segs.push([P, P1], [P2, Q]); doorSeg = [P1, P2]; doorN = [wind * uy, -wind * ux]; });
    return { v, segs, doorSeg, doorN, wind, lp: [def.lp[0] * R * .85, def.lp[1] * R * .85] };
  }
  const REG = { tri: ['triangle', 3], sq: ['square', 4], pent: ['pentagon', 5], hex: ['hexagon', 6], circ: ['circle', 22], oct: ['octagon', 8] };
  // Phill (Dec 11, twice): early shapes clear way too fast. World 1 shapes take extra seconds of light: 1.5 s at level 1, easing to 0.5 s by
  // level 10 (on top of the usual need x LIGHT_K). Later worlds unchanged.
  const W1_EXTRA_HI = 1.5, W1_EXTRA_LO = .5;
  const earlyExtra = () => { if (!G.camp || G.world !== 1) return 0; const lv = clamp(G.spawning || G.lvlNow || 1, 1, 10); return W1_EXTRA_HI + (W1_EXTRA_LO - W1_EXTRA_HI) * (lv - 1) / 9; };
  function gPiece(x, y, kind, face, need, R) {   // one shape of a formation
    if (kind === 'prism') return makePrism(x, y); if (kind === 'blue') return makePrism(x, y, true);
    if (kind.startsWith('bump')) { const n = +kind.slice(4) || 4; return makeBumper(x, y, n, R * .8); }
    const role = gCount % GROLES.length, st = makeStack({ root: 0, qual: 'maj', dir: GDIRS[gCount % GDIRS.length], rate: 4, hold: G_HOLD, gate: .55, col: COLS[gCount % COLS.length], sound: G.sound });
    let geo, shape, n;
    if (REG[kind]) { [shape, n] = REG[kind]; geo = rotGeo(makeShape(n, R, null), faceAng(face)); } else { shape = kind; geo = oddGeo(kind, R, face); n = geo.v.length; }
    const ds = geo.doorSeg, Rb = Math.max(...geo.v.map(([a, b]) => Math.hypot(a, b)));
    Object.assign(st, { gx: true, x, y, R: Rb, shape, n, verts: geo.v, segs: geo.segs, doorSeg: ds, doorN: geo.doorN, dc: [(ds[0][0] + ds[1][0]) / 2, (ds[0][1] + ds[1][1]) / 2], need, got: 0, role, wind: geo.wind, lp: geo.lp });
    st.lightT = st.lightLeft = Math.max(.75, need * LIGHT_K) + earlyExtra();   // Phill (Dec 10): half the light it used to take (LIGHT_K .5 -> .25, floor 1.5 -> .75 s); Dec 11: W1 L1 shapes take W1L1_EXTRA s longer
    st.holes = [];   // laser version: seconds of light to clear
    gSetChord(st); gCount++; st.next = 0; return st;
  }
  // ---------- FORMATIONS (the "levels": the cascade is built from these patterns) ----------
  // Each returns pieces {x (0-1 of the width), y (px above the formation's bottom row, so negative = higher), k (kind), f (face), need?}.
  // The director mirrors them left/right at random (inverted patterns) and picks by difficulty, so the first minutes are full of
  // easy, musical shots: openings that face the walls (one bank), prisms with shapes waiting in their rainbow, staircases, cups.
  const RND = (a) => a[Math.floor(Math.random() * a.length)];
  const FORM = {
    wallBanks: (d) => [{ x: .13, y: 0, k: RND(['sq', 'pent', 'hex']), f: 'left' }, { x: .87, y: -60, k: RND(['sq', 'pent', 'hex']), f: 'right' }, { x: .5, y: -170, k: RND(['tri', 'circ']), f: 'down' }],
    staircase: (d) => [{ x: .2, y: 0, k: 'sq', f: 'down' }, { x: .5, y: -95, k: 'pent', f: 'down' }, { x: .8, y: -190, k: 'hex', f: d < .3 ? 'down' : 'left' }],
    prismGarden: (d) => [{ x: .5, y: 0, k: 'prism' }, { x: .2, y: -150, k: RND(['sq', 'circ', 'L']), f: 'down', need: 2 + Math.round(d * 3) }, { x: .5, y: -220, k: RND(['hex', 'U']), f: 'down', need: 2 + Math.round(d * 3) }, { x: .8, y: -150, k: RND(['pent', 'chev']), f: 'down', need: 2 + Math.round(d * 3) }],
    cornerPockets: (d) => [{ x: .14, y: 0, k: 'L', f: 'left' }, { x: .86, y: 0, k: 'L', f: 'right' }, { x: .5, y: -120, k: 'chev', f: 'down' }],
    cupRow: (d) => [{ x: .2, y: 0, k: 'U', f: 'down' }, { x: .5, y: -40, k: 'T', f: 'down' }, { x: .8, y: 0, k: 'U', f: 'down' }],
    ceilingRow: (d) => [{ x: .2, y: 0, k: RND(['sq', 'hex']), f: 'up' }, { x: .5, y: -30, k: 'para', f: 'up' }, { x: .8, y: 0, k: RND(['pent', 'circ']), f: 'up' }],
    bumperFunnel: (d) => [{ x: .28, y: 0, k: 'bump4' }, { x: .72, y: 0, k: 'bump4' }, { x: .5, y: -150, k: RND(['hex', 'U', 'circ']), f: 'down' }, { x: .15, y: -230, k: 'sq', f: 'left' }],
    diagonals: (d) => [{ x: .18, y: 0, k: 'sq', f: Math.PI * .75 }, { x: .82, y: -70, k: 'sq', f: Math.PI * .25 }, { x: .5, y: -190, k: 'para', f: 'down' }],
    zigzag: (d) => [{ x: .25, y: 0, k: 'pent', f: 'right' }, { x: .75, y: -95, k: 'pent', f: 'left' }, { x: .25, y: -190, k: 'hex', f: 'right' }, { x: .75, y: -285, k: 'hex', f: 'left' }],
    fortress: (d) => [{ x: .38, y: 0, k: 'bump3' }, { x: .62, y: 0, k: 'bump3' }, { x: .5, y: -120, k: RND(['U', 'T', 'hex']), f: 'up' }, { x: .12, y: -200, k: 'chev', f: 'left' }, { x: .88, y: -200, k: 'chev', f: 'right' }],
    prismCross: (d) => [{ x: .25, y: 0, k: 'prism' }, { x: .7, y: -110, k: RND(['L', 'T']), f: 'left', need: 3 + Math.round(d * 3) }, { x: .55, y: -260, k: 'hex', f: 'down', need: 3 + Math.round(d * 3) }, { x: .9, y: -250, k: 'bump4' }, { x: .45, y: -120, k: 'blue' }],
  };
  // LEVEL 2 formations: the same ideas (wall banks, prism gardens, stairs, zigzags) built from the new shapes
  const FORM2 = {
    houseRow: (d) => [{ x: .2, y: 0, k: 'house', f: 'down' }, { x: .5, y: -40, k: 'oct', f: 'down' }, { x: .8, y: 0, k: 'house', f: 'down' }],
    arrowGarden: (d) => [{ x: .5, y: 0, k: 'prism' }, { x: .2, y: -150, k: RND(['arrow', 'kite']), f: 'down', need: 2 + Math.round(d * 3) }, { x: .5, y: -220, k: 'trap', f: 'down', need: 2 + Math.round(d * 3) }, { x: .8, y: -150, k: RND(['oct', 'house']), f: 'down', need: 2 + Math.round(d * 3) }],
    kitePair: (d) => [{ x: .15, y: 0, k: 'kite', f: 'left' }, { x: .85, y: -60, k: 'kite', f: 'right' }, { x: .5, y: -170, k: 'trap', f: 'down' }],
    zedStairs: (d) => [{ x: .2, y: 0, k: 'zed', f: 'down' }, { x: .5, y: -100, k: 'oct', f: 'down' }, { x: .8, y: -200, k: 'zed', f: d < .4 ? 'down' : 'up' }],
    bowWalls: (d) => [{ x: .14, y: 0, k: 'bow', f: 'left' }, { x: .86, y: -60, k: 'bow', f: 'right' }, { x: .5, y: -170, k: 'oct', f: 'down' }],
    trapCross: (d) => [{ x: .25, y: 0, k: 'prism' }, { x: .7, y: -110, k: 'trap', f: 'left', need: 3 + Math.round(d * 3) }, { x: .55, y: -260, k: 'oct', f: 'down', need: 3 + Math.round(d * 3) }, { x: .9, y: -250, k: 'bump4' }, { x: .45, y: -120, k: 'blue' }],
    octZig: (d) => [{ x: .25, y: 0, k: 'oct', f: 'right' }, { x: .75, y: -95, k: 'house', f: 'down' }, { x: .25, y: -190, k: 'kite', f: 'right' }, { x: .75, y: -285, k: 'oct', f: 'left' }],
    arrowFunnel: (d) => [{ x: .28, y: 0, k: 'bump4' }, { x: .72, y: 0, k: 'bump4' }, { x: .5, y: -150, k: RND(['arrow', 'oct']), f: 'down' }, { x: .15, y: -230, k: 'trap', f: 'left' }],
  };
  const FORM_TABLE2 = [['houseRow', 0, 1, 2], ['arrowGarden', 0, 1, 2.2], ['kitePair', 0, 1, 2], ['zedStairs', 0, 1, 1.6], ['bowWalls', 0, 1, 1.6], ['trapCross', .2, 1, 1.3], ['octZig', .3, 1, 1.4], ['arrowFunnel', .2, 1, 1.4]];
  // [name, from difficulty, to difficulty, weight]
  const FORM_TABLE = [['wallBanks', 0, .7, 3], ['staircase', 0, .6, 2], ['prismGarden', 0, 1, 2.2], ['cornerPockets', .05, .9, 2], ['cupRow', .12, 1, 1.6],
    ['ceilingRow', .25, 1, 1.5], ['bumperFunnel', .2, 1, 1.5], ['diagonals', .3, 1, 1.4], ['zigzag', .45, 1, 1.4], ['fortress', .55, 1, 1.3], ['prismCross', .35, 1, 1.2]];
  // REACHABLE OPENINGS (Phill, Dec 7): every opening must be hittable by the cannon, straight or by bank shot, all the way down.
  // canHit traces real ball paths (same tracer as the laser, falling frame, up to 3 bounces) from several rail spots at several
  // heights the shape will pass through. Other clearable shapes are ignored (they can be cleared); solid pieces count.
  function canHit(st, solids, hs) {
    const y0 = st.y, f = gFall(), fieldLow = H - stripH() - st.R - 16, heights = hs || [H * .2, H * .42, H * .62, Math.max(H * .62, fieldLow), H - st.R - 30];
    let ok = 0;
    for (const hy of heights) { const dy = hy - y0; st.y = hy; const sol = solids.map((o) => ({ ...o, y: o.y + dy })), world = traceWorld([st, ...sol], null); let hit = false;
      for (let ci = 0; ci < 5 && !hit; ci++) { const c = { x: RAIL_PAD + (W - 2 * RAIL_PAD) * ci / 4, y: H - 46 };
        for (let a = AIM_MIN; a <= AIM_MAX && !hit; a += .006) { const rec = { pts: [], touched: [], tk: [], goal: null, fan: [] }; traceShot(a, c, f, world, null, rec, 3); if (rec.goal && rec.goal.s === st) hit = true; } }
      if (hit) ok++; }
    st.y = y0; return ok / heights.length;
  }
  const NEED_X = 1;   // ball counts multiplier (Phill asked for +30% before the counting bug was found; set to 1.3 to bring it back)
  function gFormation(baseY) {
    if (CHECKER) return barrierRow(baseY);   // Phill (Dec 8): the checker test is ONLY barriers, coming down in rows, one kind after another
    const L2 = G.camp ? G.world >= 7 : G.level === 2, FS = L2 ? FORM2 : FORM, d = gDiff(), pool = (L2 ? FORM_TABLE2 : FORM_TABLE).filter(([n, a, b]) => d >= a && d <= b && n !== G.lastForm);
    let pick = null; if (G.formNo < 3) pick = (L2 ? ['houseRow', 'arrowGarden', 'kitePair'] : ['wallBanks', 'prismGarden', 'staircase'])[G.formNo];   // the opening run: one bank, a prism, a staircase
    if (G.forceForm) pick = G.forceForm;
    if (!pick) { let tot = pool.reduce((a, r) => a + r[3], 0), r = Math.random() * tot; for (const row of pool) { r -= row[3]; if (r <= 0) { pick = row[0]; break; } } pick = pick || pool[0][0]; }
    G.lastForm = pick; G.formNo++;
    const campOn = G.camp && G.spawning;   // the 100-level game builds each level from its world and stage instead
    const mirror = Math.random() < .5, flip = { left: 'right', right: 'left' }, Rf = Math.min(46, W * .115);
    const pcs = campOn ? campPieces(G.world, G.spawning) : FS[pick](d), top = Math.min(...pcs.map((q) => q.y)), base = baseY != null ? baseY : -Rf - 20;
    for (const q of pcs) {
      const x = clamp((mirror ? 1 - q.x : q.x) * W, Rf + EDGE_GAP, W - Rf - EDGE_GAP), f = mirror ? (typeof q.f === 'number' ? Math.PI - q.f : flip[q.f] || q.f) : q.f;
      // Phill: early shapes cleared before they were even fully in view, so the first minutes need a few more balls (+3, fading out by d = .4)
      // Phill (Dec 7): shapes were clearing too fast. The real cause was a bug (one ball counted many times); NEED_X is the extra on top
      const need = Math.round(((q.need || Math.max(2, Math.round(2 + d * 7 + (Math.random() - .5) * 2))) + Math.round(3 * Math.max(0, 1 - d / .4))) * NEED_X);
      const py = base + q.y; if (G.stacks.some((o) => Math.hypot(o.x - x, o.y - py) < o.R + Rf + 12)) continue;   // never on top of something already there
      if (q.k === 'line') { G.stacks.push(makeBarrier(x, py, BARRIER_KINDS[(G.barNo = (G.barNo || 0) + 1) % BARRIER_KINDS.length], Math.PI / 2 + (Math.random() - .5) * 1.2, Rf * .72)); continue; }   // Lines and grid world on
      if (q.k === 'orb') { if (!G.orb) G.orb = { x, y: py, t0: now() - 1 }; continue; }   // Rainbow orb world on: it cascades in with the level
      let st = gPiece(x, py, q.k, f || 'down', need, Rf);
      if (!st.solid && !st.prism && !st.bumper && st.doorSeg) {   // make sure the opening can be hit; otherwise turn it until it can
        const solids = G.stacks.filter((o) => o.solid || o.bumper || o.prism); let best = canHit(st, solids), bestSt = st; const orig = best;
        if (best < 1) for (const fa of [Math.PI / 2, Math.PI / 4, 3 * Math.PI / 4, 0, Math.PI, -Math.PI / 4, -3 * Math.PI / 4, -Math.PI / 2]) {
          gCount--; const alt = gPiece(x, py, q.k, fa, need, Rf), sc = canHit(alt, solids); if (sc > best) { best = sc; bestSt = alt; } if (best >= 1) break; }
        if (best < 1) for (const k2 of (L2 ? ['oct', 'trap', 'house'] : ['pent', 'sq', 'hex'])) for (const fa of [-Math.PI / 2, Math.PI, 0, -Math.PI / 4, -3 * Math.PI / 4]) {   // still not hittable everywhere: swap to a simpler shape
          if (best >= 1) break; gCount--; const alt = gPiece(x, py, k2, fa, need, Rf), sc = canHit(alt, solids); if (sc > best) { best = sc; bestSt = alt; } }
        st = bestSt; G.reach = (G.reach || []).concat([[q.k, orig, best]]).slice(-200);
      }
      if (q.wv) st.wv = q.wv;   // build / squeeze / surge (waves test)
      G.stacks.push(st); if (baseY != null && py > 0 && G.cleared > 0) burst(x, py, st.col || '#FDE8B9', now(), 10);   // shapes filling a gap pop in with a sparkle
    }
    if (LASER && !campOn && Math.random() < .55 && G.stacks.filter((o) => o.prism && !o.blue).length < 3) {   // Phill (laser version): more diamonds
      for (let tr = 0; tr < 8; tr++) { const x = W * (.15 + Math.random() * .7), y = base + top * Math.random() - 30; if (G.stacks.some((o) => Math.hypot(o.x - x, o.y - y) < o.R + 60)) continue; G.stacks.push(makePrism(x, y)); break; } }
    if (LASER && L2 && !campOn && G.stacks.filter((o) => o.barrier).length < 2 && Math.random() < .6) {   // Phill (Dec 8): level 2 brings the grid-making line barriers (up to 2), cycling flat / upright
      for (let tr = 0; tr < 10; tr++) { const x = W * (.18 + Math.random() * .64), y = base + top - 40 - tr * 30, R = Rf * .72; if (G.stacks.some((o) => Math.hypot(o.x - x, o.y - y) < o.R + R * 2 + 10)) continue;   // just above the formation
        G.stacks.push(makeBarrier(x, y, BARRIER_KINDS[(G.barNo = (G.barNo || 0) + 1) % BARRIER_KINDS.length], Math.PI / 2 + (Math.random() - .5) * 1.2, R)); break; } }
    // Phill (Dec 10): nothing pops in. A blue diamond only joins a clear one that is still above the screen, so they fall in together
    if (!campOn) { const prs = G.stacks.filter((o) => o.prism && !o.blue && o.y + o.R < 0), pr = prs[Math.floor(Math.random() * prs.length)], nb = G.stacks.filter((o) => o.blue).length;
      if (pr && nb < (LASER ? 2 : 1) && Math.random() < (LASER ? .85 : .45)) placeBlue(pr); }   // often a blue diamond joins a clear one (laser version: more often, up to 2)
    return base + top - Rf;   // the formation's top edge
  }
  // LEVELS (Phill, Dec 8): after L2_HOLES black holes, a quick break with no new shapes, then level 2: new shapes, minor key.
  const L2_HOLES = 3, L2_BREAK = 5;
  function setLevel(n, t) {
    G.level = n; SCALE = [0, 2, 4, 5, 7, 9, 11]; GPROG = n === 2 ? GPROG_L2 : GPROG_L1; MEL_Q = n === 2 ? MEL_Q2 : MEL_Q1; MEL_LEAD = melLead(MEL_Q);
    G.formNo = 0; G.lastForm = null; G.ct0 = t; G.chord = -1; G.melNext = null; G.arpNext = null;
  }
  function levelBreak(t) {
    G.lvlBreak = t + L2_BREAK; G.sweetNext = Math.max(G.sweetNext, G.lvlBreak + 20);
    G.stacks = G.stacks.filter((s) => s.group || s.y + s.R > 0);   // the queue still hidden above the screen goes, so a real gap shows
  }
  function levelStep(t) {
    if (G.lvlBreak && t >= G.lvlBreak) { G.lvlBreak = 0;
      if (!G.camp) setLevel(2, t);
      else if (G.worldDone) { G.worldDone = false; if (G.world >= 10) { campWin(t); return false; } setWorld(G.world + 1, t); } }
    return !G.lvlBreak;   // false during the break: the director waits
  }
  // ======================================================================
  // THE 100-LEVEL GAME (Phill, Dec 10; plan: https://claude.ai/artifact/XMjYwVUJi3YviBEnU9W2Z3)
  // 10 worlds x 10 levels. A level = one formation in the continuous cascade; its number ticks on once all of its shapes are cleared.
  // Inside every world: 1 intro (breather), 2-4 learn, 5 twist, 6 breather, 7-8 test, 9 the hard spike, 10 the black hole boss.
  // Each world brings in one piece the game already has. 3 lives per world; the 3rd death sends you back to level 1 of that world.
  // Beat world 10's boss = the win screen, then you can keep playing the old endless cascade. ?world=N starts at world N (testing).
  // ======================================================================
  const bossUp = () => G.camp && G.bossOn && G.stacks.some((o) => o.bh && o.y + o.R > 0);   // a boss black hole is on screen
  const CAMP_LIVES = 3, WORLD_BREAK = 4, DEATH_BREAK = 2;
  const RAMP = [.2, .8, 1.3, 1.8, 2.2, .9, 2.2, 2.6, 3.0, 3.4];   // the plan's difficulty curve inside every world (levels 1-10)
  const campDiff = () => clamp(((G.world - 1) * .6 + RAMP[(G.spawning || G.lvlNow || 1) - 1]) / 8.8, 0, 1);
  const W_KINDS = [['tri', 'sq', 'pent', 'hex', 'circ'], [], [], ['L', 'T', 'U', 'chev', 'para'], [], [], ['house', 'arrow', 'zed', 'bow', 'kite', 'trap', 'oct'], [], [], []];
  const LAYOUTS = {
    3: [[[.2, 0], [.5, -90], [.8, 0]], [[.2, 0], [.5, -95], [.8, -190]], [[.5, 0], [.22, -120], [.78, -120]]],
    4: [[[.25, 0], [.75, -95], [.25, -190], [.75, -285]], [[.5, 0], [.2, -110], [.8, -110], [.5, -220]], [[.2, 0], [.8, 0], [.35, -150], [.65, -150]]],
    5: [[[.2, 0], [.8, 0], [.5, -100], [.2, -200], [.8, -200]], [[.5, 0], [.18, -80], [.82, -80], [.33, -210], [.67, -210]]],
    6: [[[.2, 0], [.5, -50], [.8, 0], [.2, -170], [.5, -220], [.8, -170]], [[.2, 0], [.8, 0], [.5, -90], [.2, -190], [.8, -190], [.5, -280]]],
  };
  const campStage = (l) => l === 1 || l === 6 ? 'breather' : l === 10 ? 'boss' : l === 9 ? 'spike' : l === 5 ? 'twist' : l >= 7 ? 'test' : 'learn';
  // ---------- BUILD, SQUEEZE, SURGE (Phill, Dec 20; plan: https://claude.ai/artifact/UC4QDWzuprqB2Md8tuY9JC) ----------
  // Test page only (waves.html sets window.SF_WAVES), World 1 only for now. Every level is one wave that cascades in as one stream:
  //  BUILD   a hand-made set piece laid out on one smooth aim path (no random scatter), all openings facing down.
  //  SQUEEZE extra shapes timed to crowd in with the diamond: a "gate" right under it (clear it to reach the diamond) and flankers at
  //          the sides, outside the rainbow, that have to be cleared by hand before they sink into the pitch zone.
  //  SURGE   a diamond with shapes sitting on its ray angles above it, so one steady aim lights several at once (the payoff).
  // Mechanics are untouched: same shapes, light times, diamonds, fall speed, reach check (canHit), lives, band and boss.
  const WAVES = !!window.SF_WAVES;
  const WAVE_BUILD = {   // [x 0-1, y px above the piece's bottom row]; the aim sweeps through them in order
    sweep3: [[.2, 0], [.5, -60], [.8, -120]],
    sweepV: [[.5, 0], [.33, -110], [.67, -110], [.15, -220], [.85, -220]],
    stairs: [[.2, 0], [.5, -95], [.8, -190]],
    mirror: [[.2, 0], [.8, 0], [.35, -130], [.65, -130]],
    cups: [[.2, 0], [.5, -40], [.8, 0]],
    zigzag: [[.25, 0], [.75, -95], [.25, -190], [.75, -285]],
  };
  // the rainbow's ray slots above a diamond: [angle in degrees (-90 = straight up), distance px]; inner ring first, then the outer one
  // between them. 7 rays span ~109 degrees, 18 apart, so every other ray gets a shape on the inner ring.
  const SURGE_SLOTS = [[-90, 195], [-126, 195], [-54, 195], [-108, 350], [-72, 350]];
  // BIG SURGE (Phill, Dec 20: "surges don't feel big enough"): a clear diamond with a BLUE one in its middle slot. The clear one's side
  // rays light the inner pair; its middle ray feeds the blue one, whose 11 rays (15 deg apart) light a ring of three above it and, through
  // the gaps in that ring, two more further up: 7 shapes from one steady aim. [dx, dy] in px from the clear diamond; kept within
  // +-120 px sideways so it fits a narrow phone.
  const BIG_BLUE = [0, -195];
  const BIG_SLOTS = [[-115, -158], [115, -158], [0, -410], [-107, -381], [107, -381], [-104, -500], [104, -500]];
  // World 1 script (level 1-10): build piece, squeeze (0 none, 1 gate, 2 gate + flanker, 3 gate + both flankers), then its surges in
  // order ('S' = a 5-shape rainbow, 'D' = the 7-shape big surge). Phill: payoffs clear more shapes, more often, so every level has
  // at least one 5-shape surge and most have a big one.
  const WAVE_W1 = [
    { b: 'sweep3', sq: 0, su: ['S'] }, { b: 'stairs', sq: 1, su: ['S', 'D'] }, { b: 'mirror', sq: 1, su: ['D'] }, { b: 'sweep3', sq: 2, su: ['S', 'D'] },
    { b: 'cups', sq: 2, su: ['D', 'S'] }, { b: 'sweep3', sq: 0, su: ['D'] }, { b: 'zigzag', sq: 2, su: ['S', 'D'] }, { b: 'sweepV', sq: 3, su: ['D', 'D'] },
    { b: 'sweep3', sq: 3, su: ['S', 'D', 'D'] }, { b: null, sq: 0, su: ['D'] },
  ];
  function wavePieces(w, l) {
    const sc = WAVE_W1[l - 1], kinds = W_KINDS[0], out = [], stage = campStage(l), easyNeed = stage === 'breather' || stage === 'boss' ? 2 + Math.round(w * .3) : undefined;
    const kind = () => RND(kinds), top = () => out.length ? Math.min(...out.map((q) => q.y)) : 0;
    if (sc.b) for (const [x, y] of WAVE_BUILD[sc.b]) out.push({ x, y, k: kind(), f: 'down', need: easyNeed, wv: 'build' });
    const surge = (sq, big, first) => {   // one squeeze + surge clump above what's there (the gate only on a level's first clump)
      const gap = out.length ? 230 - 30 * sq : 0, dy = out.length ? top() - gap - 110 : 0, Rf = Math.min(46, W * .115), edge = (Rf + EDGE_GAP + 116) / W, cx = edge >= .5 ? .5 : clamp(RND([.42, .5, .58]), edge, 1 - edge);   // a harder squeeze crowds in sooner; narrow screens keep the rainbow centred so its side shapes aren't squashed against the edge
      const fx = (dx) => cx + dx / W, shape = (dx, ddy) => out.push({ x: fx(dx), y: dy + ddy, k: kind(), f: 'down', need: easyNeed, wv: 'surge' });
      if (sq >= 1 && first) out.push({ x: cx, y: dy + 110, k: kind(), f: 'down', wv: 'squeeze' });   // the gate, right under the diamond
      out.push({ x: cx, y: dy, k: 'prism', wv: 'surge' });
      if (big) { out.push({ x: fx(BIG_BLUE[0]), y: dy + BIG_BLUE[1], k: 'blue', wv: 'surge' }); for (const [dx, ddy] of BIG_SLOTS) shape(dx, ddy); }
      else for (const [a, r] of SURGE_SLOTS) { const ra = a * Math.PI / 180; shape(Math.cos(ra) * r, Math.sin(ra) * r); }
      const flank = sq >= 3 ? [.12, .88] : sq === 2 ? [RND([.12, .88])] : [];
      for (const x of flank) out.push({ x, y: dy + 40, k: kind(), f: 'down', wv: 'squeeze' });   // outside the rainbow: clear these by hand
    };
    sc.su.forEach((k, i) => surge(sc.sq, k === 'D', i === 0));
    return out;
  }
  const waveOn = () => WAVES && G.camp && G.world === 1;
  // the phase the player is in right now (Sound Designer hooks the surge payoff on G.wave): 'surge' while a diamond's rainbow is lighting
  // a shape, otherwise the phase of the lowest live shape on screen; '' when the test isn't on
  function waveStep() { const was = G.wave; waveCalc(); if (G.wave !== was) waveSound(was, G.wave, now()); }
  // SURGE SOUNDS (Sound Designer's hook, built Dec 20): entering a surge plays a rising glassy run up the chord (two octaves, in 16ths,
  // with the air shelf opening); leaving it after a clear lands a soft high resolve. Same chime voice as the run sparkle, so it melds.
  function waveSound(from, to, t) {
    sfEmit('wave', { from, to });
    if (!ctx || T.muted || !G.on) return;
    const ch = GPROG[Math.max(0, G.chord)] || GPROG[0], b = 72 + ch.root - (ch.root > 6 ? 12 : 0), step = 15 / (T.bpm || 120);
    if (to === 'surge' && t - (G.surgeAt || -9) > 1.5) { G.surgeAt = t;
      const tones = [0, ch.iv[1], ch.iv[2], ch.iv[3], 12, 12 + ch.iv[1], 12 + ch.iv[2], 12 + ch.iv[3], 24].map((iv) => b + iv);
      tones.forEach((m, i) => chime(m, t + .01 + i * step, .014 + .0015 * i));   // Dec 20 (Phill via PM): a little quieter
      if (airShelf) { const a = airShelf.gain; hold(a, t); a.setTargetAtTime(2, t, .15); a.setTargetAtTime(0, t + tones.length * step + .4, 1.2); }
    } else if (from === 'surge' && t - (G.runAt == null ? -9 : G.runAt) < 1.2 && t - (G.surgeEndAt || -9) > 1.5) { G.surgeEndAt = t;
      chime(b + 24, t + .02, .02); chime(b + 24 + ch.iv[2], t + .02 + step * 2, .016); }
  }
  function waveCalc() {
    if (!waveOn()) { G.wave = ''; return; }
    const live = G.stacks.filter((s) => s.wv && clearable(s) && s.y + s.R > 0);
    if (live.some((s) => s.litOn)) { G.wave = 'surge'; return; }
    let low = null; for (const s of live) if (!low || s.y > low.y) low = s;
    G.wave = low ? low.wv : 'build';
  }
  function campPieces(w, l) {   // one level's formation: pieces {x, y, k, f, need?} like the FORM patterns
    if (WAVES && w === 1) return wavePieces(w, l);
    const stage = campStage(l), easy = stage === 'breather' || stage === 'boss';
    const n = easy ? 3 : stage === 'learn' ? (l >= 3 ? 4 : 3) : stage === 'twist' ? 4 : stage === 'test' ? 5 : 6;
    let kinds = []; for (let k = 0; k < w; k++) kinds = kinds.concat(W_KINDS[k]);
    const fresh = W_KINDS[w - 1].length ? W_KINDS[w - 1] : null, prev = w > 1 && W_KINDS[w - 2].length ? W_KINDS[w - 2] : null;
    const faces = w === 1 ? ['down'] : w === 2 ? (l === 1 ? ['left', 'right'] : ['left', 'right', 'up', 'down'])
      : easy ? ['down', 'left', 'right'] : ['down', 'left', 'right', 'up', Math.PI * .75, Math.PI * .25];
    const pcs = RND(LAYOUTS[n]).map(([x, y]) => {
      const k = fresh && (l === 1 || Math.random() < .6) ? RND(fresh) : stage === 'twist' && prev && Math.random() < .5 ? RND(prev) : RND(kinds);
      let f = RND(faces); if (w === 6 && !easy && Math.random() < .5) f = 'up';   // Burns: openings facing away, so burning through a wall is the quick way in
      return { x, y, k, f, need: easy ? 2 + Math.round(w * .3) : undefined }; });
    const below = (pc, h) => { for (const q of pcs) q.y -= h; pcs.push(Object.assign({ y: 0 }, pc)); };   // a piece under the formation
    const odds = (from, intro, later) => w < from ? 0 : w === from ? (l === 1 ? 1 : intro) : later;
    if (Math.random() < odds(2, .45, .25) && !easy) below({ x: RND([.3, .7]), k: 'bump4' }, 130);
    let pr = null; if (Math.random() < odds(3, .7, .35) || (w >= 5 && l === 1 && w === 5)) { pr = { x: RND([.35, .5, .65]), k: 'prism' }; below(pr, 150); }
    if (pr && Math.random() < odds(5, .75, .3)) pcs.push({ x: pr.x + (pr.x < .5 ? .3 : -.3), y: -25, k: 'blue' });   // the blue diamond falls in WITH its clear one
    if (Math.random() < odds(8, .7, .4) && (!easy || (w === 8 && l === 1))) pcs.push({ x: .25 + Math.random() * .5, y: Math.min(...pcs.map((q) => q.y)) - 120, k: 'line' });
    if (w >= 9 && !easy && Math.random() < (w === 9 ? .5 : .3)) pcs.push({ x: .15 + Math.random() * .7, y: Math.min(...pcs.map((q) => q.y)) - 70, k: 'orb' });
    return pcs;
  }
  function setWorld(w, t) {
    G.world = w; G.lives = CAMP_LIVES; G.lvlNext = 1; G.lvlNow = 1; G.bossOn = false; G.bossWon = false; G.worldDone = false; G.band = null; G.fast = false;
    SCALE = WORLDS[w - 1].scale.map((i) => (i + WORLD_HOME(w)) % 12); GPROG = worldProg(w); MEL_Q = worldMelody(GPROG); MEL_LEAD = melLead(MEL_Q);
    G.formNo = 0; G.lastForm = null; G.ct0 = t; G.chord = -1; G.melNext = null; G.arpNext = null; G.melRoles = null; if ($('gChord')) $('gChord').textContent = GPROG[0].name;
    G.worldT0 = t; G.worldIntro = t; gHud(); sfEmit('world', { world: w });
  }
  function campDirector(t) {   // the next level's formation once the last one has come in; level 10 also brings the black hole boss
    if (G.lvlNext > 10) return;
    const live = G.stacks.filter((o) => !o.solid && !o.bh).length, cap = (G.sparse ? 10 : 7) + Math.round(campDiff() * 3), highest = Math.min(Infinity, ...G.stacks.map((o) => o.y - o.R));
    if (live >= cap || highest <= (G.sparse ? -420 : -40) || t <= G.spawnNext) return;
    const n = G.lvlNext, Rf = Math.min(46, W * .115); G.spawning = n;
    gFormation(Math.min(-Rf - 20, highest - 70 - Rf));
    G.spawning = 0; for (const s of G.stacks) if (s.lvl == null) s.lvl = n;
    if (n === 10) { G.bossOn = true; G.sweetNext = t; sfEmit('boss', { world: G.world }); }
    G.lvlNext++; G.spawnNext = t + .5;
  }
  function campStep(t) {   // which level you're on, level events, and the end of a world
    const alive = new Set(G.stacks.filter((s) => clearable(s)).map((s) => s.lvl));
    let cur = Math.min(10, G.lvlNext); for (let n = 1; n < G.lvlNext; n++) if (alive.has(n) || (n === 10 && !G.bossWon)) { cur = n; break; }
    if (cur !== G.lvlNow) { if (cur > G.lvlNow) lvlUpShow(t, cur); G.lvlNow = cur; if (!G.sweet) G.fast = false; gHud(); }
    if ((cur === 9 || cur === 10) && G.bandLvl !== G.world * 100 + cur && !G.lvlBreak) { if (bandShow(t, 'level')) G.bandLvl = G.world * 100 + cur; }   // Phill: the hard spike and the boss always get the colour blast band
    if (G.bossWon && !G.worldDone) {   // world cleared: everything left blasts away, a short break, then the next world
      G.worldDone = true; G.band = null;
      for (const s of [...G.stacks]) { if (s.y + s.R < 0) { G.stacks = G.stacks.filter((x) => x !== s); continue; } if (clearable(s)) gClear(s, t); else { burst(s.x, s.y, s.col || '#BFF3FF', t, 12); G.stacks = G.stacks.filter((x) => x !== s); } }
      G.lvlBreak = t + WORLD_BREAK; gHud(); sfEmit('worldDone', { world: G.world, score: Math.round(G.score), best: G.best });
    }
  }
  function campDeath(t) {   // a shape reached the bottom: lose a life and try the level again; the 3rd one restarts the world
    recPush(['x', r3(t), G.world, G.lvlNow]); G.lives--; G.deaths = (G.deaths || 0) + 1; const c = cannon(); burst(c.x, c.y, '#F525C4', t, 30);
    for (const s of G.stacks) if (s.y + s.R > 0) burst(s.x, s.y, s.col || '#BFF3FF', t, 10);
    G.stacks = []; T.balls = []; G.sweet = null; G.orb = null; G.fast = false; G.shieldIcon = null; G.band = null; G.bossOn = false; G.bossWon = false;
    burnSound(t, null); bhDrone(t, false); dronesStopAll(); lzPadOff(t);
    if (G.lives <= 0) { const reached = G.lvlNow, w = G.world; setWorld(G.world, t); sfEmit('outOfLives', { world: w, reached, score: Math.round(G.score), best: G.best }); } else G.lvlNext = G.lvlNow;
    G.lvlBreak = t + DEATH_BREAK; G.worldDone = false; gHud();
  }
  function campWin(t) {   // all 100 levels: the win screen (with the option to keep playing endless)
    G.camp = false; G.won = true; G.band = null; gOver(t, 'win'); sfEmit('win', { score: Math.round(G.score) });
  }
  // ---------- COLOUR BLAST BAND (Phill, Dec 10) ----------
  // A band of shifting colour rises from the bottom edge into the lower third, behind the shapes: always on level 9 and the boss, and
  // whenever a shape gets close to the bottom (the same danger check as the shield). Light that leaves a bounce at about 45 degrees
  // and passes through the band charges it (Phill's pick: a skill shot like the grid). Full = colour blast: only the shapes inside clear.
  const BAND_TOP = .62, BAND_RISE = 1.1, BAND_CHARGE = 1.5, BAND_GAP = 12, BAND_BEAMS = 1;   // Phill: only the main beam (the bright one from the cannon) counts and gets the readout
  const beamDeg = (A, B) => Math.atan2(Math.abs(B[1] - A[1]), Math.abs(B[0] - A[0])) * 180 / Math.PI;
  const bandBeamOk = (A, B, top) => Math.max(A[1], B[1]) > top + 4 && Math.abs(beamDeg(A, B) - 45) <= MIRROR_TOL * 180 / Math.PI;
  const bandTop = () => H * BAND_TOP;
  function dangerNow() { const live = G.stacks.filter((s) => !s.solid && !s.bh), low = Math.max(0, ...live.map((s) => s.y + s.R));
    return (live.length >= 5 && low > H * .66) || (live.length >= 3 && low > H - 130); }
  function bandShow(t, why) { if (G.band) { if (why === 'level') G.band.why = 'level'; return true; } G.band = { t0: t, why, charge: 0, gone: 0, calm: t }; return true; }
  function bandY(t) { const b = G.band; if (!b) return H; const up = Math.min(1, (t - b.t0) / BAND_RISE), e = 1 - Math.pow(1 - up, 3);
    let y = H - (H - bandTop()) * e; if (b.gone) y += (H - bandTop()) * Math.min(1, (t - b.gone) / .5); return y; }
  function bandStep(dt, t) {
    if (!G.band && G.camp && !G.lvlBreak && t > (G.bandNext || 0) && dangerNow()) bandShow(t, 'danger');
    const b = G.band; if (!b) return;
    if (b.gone) { if (t - b.gone > .5) G.band = null; return; }
    if (dangerNow()) b.calm = t;
    if ((b.why === 'danger' && t - b.calm > 4) || (b.why === 'level' && G.lvlNow < 9 && t - b.calm > 4)) { b.gone = t; return; }   // the trouble passed: it sinks away
    const top = bandY(t), sp = LASER && t - b.t0 > BAND_RISE * .6 ? sightPath() : null, P = (sp && sp.pts) || [];
    // Phill (Dec 10): a skill shot like the grid. Only the MAIN beam counts (Phill: readouts on the other beams flashed everywhere):
    // it has to run at about 45 degrees (within MIRROR_TOL) through the band.
    let lit = false; for (let i = 0; i < Math.min(P.length - 1, BAND_BEAMS) && !lit; i++) if (bandBeamOk(P[i], P[i + 1], top)) lit = true;
    b.lit = lit; b.charge = clamp(b.charge + (lit ? dt / BAND_CHARGE : -dt * .35), 0, 1);
    if (b.charge >= 1) bandBlast(t, top);
  }
  function bandBlast(t, top) {
    if (!T.muted && ctx) blastSound(t);
    for (const s of [...G.stacks]) { if (!clearable(s) || s.y + s.R * .4 < top) continue; for (let q = 0; q < 3; q++) burst(s.x, s.y, `hsl(${Math.random() * 360},95%,62%)`, t, 14); G.clrKind = 'blast'; gClear(s, t); G.clrKind = null; }
    G.band.gone = t; G.band.blastAt = t; G.bandNext = t + BAND_GAP; G.sightCache = null;
  }
  // LEVEL UP (test, Phill Dec 11): a light wave sweeps up from the cannon, a row of 10 level pips shows under the top bar with the new one popping, and the HUD counter pulses. No text.
  const LVLUP_SEC = 2.2;
  function lvlUpShow(t, n) {
    G.lvlUp = { t0: t, n }; sfEmit('level', { world: G.world, n }); recPush(['l', r3(t), G.world, n]); const el = $('gLvl');
    if (el) { el.classList.remove('lvlpop'); void el.offsetWidth; el.classList.add('lvlpop'); }
  }
  function drawLvlUp(t) {
    const L = G.lvlUp; if (!L) return; const e = t - L.t0; if (e > LVLUP_SEC) { G.lvlUp = null; return; }
    const hue = (G.world * 36 + 180) % 360, ease = (x) => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
    g.save(); g.globalCompositeOperation = 'lighter';
    const acc = WORLD_LOOK[lookWorld() - 1].accent;
    const p = ease(e / .9), y0 = H - stripH(), y = y0 - p * y0, wa = RM() ? 0 : (1 - clamp((e - .6) / .4, 0, 1));   // the wave
    if (wa > 0) {
      const grd = g.createLinearGradient(0, y - 6, 0, y + 70);
      grd.addColorStop(0, `hsla(${hue},100%,75%,${.55 * wa})`); grd.addColorStop(.12, `hsla(${hue + 30},100%,60%,${.25 * wa})`); grd.addColorStop(1, `hsla(${hue + 60},100%,50%,0)`);
      g.fillStyle = grd; g.fillRect(0, y - 6, W, 76);
      g.strokeStyle = `hsla(${hue},100%,85%,${.9 * wa})`; g.lineWidth = 2; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke();
    }
    { const ta = e < .08 ? e / .08 : Math.pow(1 - clamp((e - .25) / 1.95, 0, 1), 1.6), txt = `Level ${L.n}`;   // Phill: full-screen "Level N", flashes in fast, fades slowly
      let fs = Math.min(W * .26, H * .2); g.font = `900 ${fs}px system-ui, -apple-system, Segoe UI, sans-serif`; const tw = g.measureText(txt).width;
      if (tw > W * .9) { fs *= W * .9 / tw; g.font = `900 ${fs}px system-ui, -apple-system, Segoe UI, sans-serif`; }
      // Dot (P2): large faint text behind play, no glow; Space Grotesk, the world's accent
      const sc = RM() ? 1 : 1 + .06 * (1 - ease(e / .5)); g.save(); g.translate(W / 2, H * .42); g.scale(sc, sc); g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `700 ${fs}px "Space Grotesk", system-ui, sans-serif`;
      g.fillStyle = rgba(acc, .16 * ta); g.fillText(txt, 0, 0);
      g.lineWidth = 1.5; g.strokeStyle = rgba(acc, .45 * ta); g.strokeText(txt, 0, 0); g.restore(); }
    const pa = clamp(e / .25, 0, 1) * (1 - clamp((e - 1.2) / .4, 0, 1)), gap = Math.min(26, W / 14), px0 = W / 2 - gap * 4.5, py = 74;   // the pips
    for (let i = 1; i <= 10; i++) {
      const x = px0 + (i - 1) * gap, done = i < L.n, now_ = i === L.n;
      let r = i === 10 ? 6 : 4, a = pa * (done ? .85 : .3);
      if (now_) { const k = ease((e - .35) / .35); r = (i === 10 ? 6 : 4) * (1 + 1.4 * (1 - k)) ; a = pa * (e > .35 ? 1 : .3);
        if (e > .35 && e < 1.2) { const rk = (e - .35) / .85; g.strokeStyle = `hsla(${hue},100%,75%,${(1 - rk) * pa})`; g.lineWidth = 2; g.beginPath(); g.arc(x, py, 6 + rk * 26, 0, 7); g.stroke(); } }
      g.fillStyle = done || (now_ && e > .35) ? `hsla(${hue + i * 8},100%,70%,${a})` : `rgba(255,255,255,${a})`;
      g.beginPath(); g.arc(x, py, r, 0, 7); g.fill();
    }
    g.restore();
  }
  function drawWorldIntro(t) {   // Phill: the world's name slowly fades in when you enter it
    if (G.worldIntro == null) return; const e = t - G.worldIntro, D = 4.2; if (e > D || e < 0) { if (e > D) G.worldIntro = null; return; }
    const a = e < 1.6 ? Math.pow(e / 1.6, 1.4) : e < 3 ? 1 : 1 - (e - 3) / 1.2, title = WORLD_TITLE[G.world - 1], acc = WORLD_LOOK[G.world - 1].accent;
    g.save(); g.textAlign = 'center'; g.textBaseline = 'middle'; const cy = H * .4, drift = RM() ? 0 : (1 - Math.min(1, e / 1.6)) * 14;
    g.font = `700 ${Math.min(22, W * .055)}px system-ui, -apple-system, Segoe UI, sans-serif`; g.fillStyle = `rgba(255,244,234,${.75 * a})`;
    g.fillText(`World ${G.world}`.toUpperCase().split('').join(String.fromCharCode(8202)), W / 2, cy - Math.min(46, W * .11) + drift);
    let fs = Math.min(W * .12, 56); g.font = `700 ${fs}px "Space Grotesk", system-ui, sans-serif`; const tw = g.measureText(title).width;
    if (tw > W * .9) { fs *= W * .9 / tw; g.font = `700 ${fs}px "Space Grotesk", system-ui, sans-serif`; }
    g.fillStyle = rgba(acc, a); g.fillText(title, W / 2, cy + drift);
    const rw = Math.min(W * .5, tw * .6) * Math.min(1, e / .6); g.fillStyle = rgba(acc, .7 * a); g.fillRect(W / 2 - rw / 2, cy + fs * .55 + drift, rw, 1.5);   // Dot: one accent rule
    g.font = `600 ${Math.min(15, W * .04)}px system-ui, sans-serif`; g.fillStyle = rgba('#FDE8B9', .75 * a);
    g.fillText(`${PCN[WORLD_HOME(G.world)]} ${WORLDS[G.world - 1].scaleName}`, W / 2, cy + fs * .95 + drift);
    g.restore();
  }
  function drawBand(t) {
    const b = G.band; if (!b) return; const top = bandY(t), bot = H, a = b.gone ? Math.max(0, 1 - (t - b.gone) / .5) : 1, k = b.charge;
    g.save(); g.globalCompositeOperation = 'lighter';
    g.fillStyle = rgba('#AC4FFB', (.08 + .10 * k) * a); g.fillRect(0, top, W, bot - top);   // Dot (P2): violet, brighter as it charges
    const fade = g.createLinearGradient(0, top, 0, top + 60); fade.addColorStop(0, rgba('#BFF3FF', (.05 + .12 * k) * a)); fade.addColorStop(1, rgba('#BFF3FF', 0)); g.fillStyle = fade; g.fillRect(0, top, W, 60);
    g.lineWidth = 1.5; g.strokeStyle = rgba('#BFF3FF', .65 * a); g.beginPath(); g.moveTo(0, top); g.lineTo(W, top); g.stroke();   // ice leading line
    if (k > 0) { g.strokeStyle = rgba('#BFF3FF', .9 * a); g.lineWidth = 2; g.beginPath(); g.moveTo(0, top); g.lineTo(W * k, top); g.stroke(); }   // the charge runs along the line
    if (b.blastAt && t - b.blastAt < .18) { g.fillStyle = rgba('#FFF4EA', .26 * (1 - (t - b.blastAt) / .18)); g.fillRect(0, top, W, bot - top); }   // one band-only crest
    g.restore();
  }
  function barrierRow(baseY) {   // Phill (Dec 8): one at a time, scattered, with lots of room around each so nothing gets in the way
    const Rf = Math.min(46, W * .115), R = Rf * .72, y = (baseY != null ? baseY : -Rf - 20) - 230, side = (G.barSide = !G.barSide);
    const xf = side ? .2 + Math.random() * .3 : .5 + Math.random() * .3, k = BARRIER_KINDS[(G.barNo = (G.barNo || 0) + 1) % BARRIER_KINDS.length];
    G.stacks.push(makeBarrier(W * xf, y, k, Math.PI / 2 + (Math.random() - .5) * 1.4, R));
    return y - R;
  }
  function gDirector(t) {   // a new formation once the last one has come fully in (plus a breath), and there's room
    const live = G.stacks.filter((o) => !o.solid && !o.bh).length, cap = (G.sparse ? 10 : 7) + Math.round(gDiff() * 3);
    const highest = Math.min(Infinity, ...G.stacks.map((o) => o.y - o.R));
    // Phill (Dec 7): no waiting between patterns. The next one queues up right behind the last (still out of sight above the screen),
    // so the cascade is one continuous stream.
    if (live < cap && highest > (G.sparse ? -420 : -40) && t > G.spawnNext) { const Rf = Math.min(46, W * .115); gFormation(Math.min(-Rf - 20, highest - 70 - Rf)); G.spawnNext = t + .5; }
  }
  function gStart() {
    G.custom = false; $('gExit').textContent = '✕ Toy';
    G.on = true; G.over = false; fireAcc = 0; G.stacks = []; G.cleared = 0; G.landed = 0; G.score = 0; G.boostUntil = 0; G.sweet = null; G.orb = null; G.fast = false; G.shieldIcon = null; G.shieldUntil = 0; G.shieldNext = 0; G.sweetNext = now() + 22; G.groupsDone = 0; G.sweetsCleared = 0; G.clearLog = []; G.t0 = now(); G.spawnNext = 0; gCount = 0; G.ct0 = now(); G.chord = 0; G.zone = G.zoneShow = ZONE_MIN; G.melt = 0; G.catchK = 1; G.melRoles = null; G.melNext = null; G.lvlBreak = 0; setLevel(+(new URLSearchParams(location.search).get('level') || window.SF_START_LEVEL) === 2 ? 2 : 1, now()); dronesStopAll(); lzPadOff(now()); $('gChord').textContent = GPROG[0].name;   // ?level=2 jumps straight to level 2 for testing
    T.balls = []; T.sparks = []; select(null); showPresets(false); $('gameover').hidden = true; $('toast').classList.remove('show');
    G.formNo = 0; G.lastForm = null; G.t0 = now();
    // the 100-level game is the main game; ?level=2 (old endless level 2) and the checker test page keep the endless cascade
    { const qs = new URLSearchParams(location.search); G.camp = LASER && !CHECKER && !qs.get('level') && !window.SF_START_LEVEL; G.won = false; G.deaths = 0; G.band = null; G.bandNext = 0; G.bandLvl = 0; G.lvlBreak = 0;
      if (G.camp) { setWorld(clamp(Math.round(+qs.get('world') || window.SF_START_WORLD || 1), 1, 10), now()); G.lvlNext = G.lvlNow = clamp(Math.round(+qs.get('lv') || window.SF_START_LVL || 1), 1, 10); G.spawnNext = 0; } }   // test links (Phill): ?world=N&lv=L start at world N, level L
    if (!G.camp) gFormation();   // Phill (Dec 7): shapes only ever cascade in from the top, the first ones too (the 100-level game spawns level 1 itself)
    $('gRate').parentElement.hidden = LASER;   // laser version: no fire rate to show
    $('bar').hidden = true; $('gbar').hidden = false; gHud(); toast('Land balls in the shapes. +5 for each one you clear. Don’t let one reach the bottom!');
  }
  function gExit() { gSoundOpen(false); burnSound(0, null); bhDrone(0, false); dronesStopAll(); lzPadOff(now()); G.on = false; G.over = false; G.stacks = []; T.balls = []; $('gameover').hidden = true; $('gbar').hidden = true; $('bar').hidden = false; realign(); }
  function gOver(t, done) {
    burnSound(t, null); bhDrone(t, false);
    $('gameover').querySelector('h2').textContent = done === 'win' ? 'You beat Stack Fall!' : done ? 'Cascade cleared' : 'Game over';
    $('goRetry').textContent = done === 'win' ? 'Keep playing (endless)' : 'Play again'; if ($('goAgain')) $('goAgain').hidden = done !== 'win';
    dronesStopAll(); lzPadOff(now());
    G.over = true; G.sweet = null; const secs = Math.round(t - G.t0), sc = Math.round(G.score), best = sc > G.best; if (best) { G.best = sc; try { localStorage.setItem(LASER ? 'bhd.toy.bestL' : 'bhd.toy.best2', G.best); } catch (e) {} }
    if (done === 'win') { $('goBody').textContent = `All 100 levels in ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}. Score ${sc}.`; }
    else $('goBody').textContent = `Score ${sc}. You cleared ${G.cleared} stack${G.cleared === 1 ? '' : 's'}${G.sweetsCleared ? ` and ${G.sweetsCleared} sweet spot${G.sweetsCleared === 1 ? '' : 's'}` : ''} in ${secs}s.`;
    $('goSmall').textContent = best ? 'New best!' : `Best: ${G.best}`; $('gameover').hidden = false;
    const c = cannon(); burst(c.x, c.y, '#F525C4', t, 30);
  }
  function gHud() {
    const lv = $('gLvlWrap'); if (lv) { lv.hidden = !G.camp; if (G.camp) { $('gLvl').textContent = `W${G.world}-${G.lvlNow || 1}`; $('gLives').textContent = '●'.repeat(Math.max(0, G.lives)) + '○'.repeat(Math.max(0, CAMP_LIVES - G.lives)); } }   // Phill: small counter + 3 life dots
    const sc = Math.round(G.score); $('gScore').textContent = sc; $('gScore').classList.toggle('neg', sc < 0); $('gBest').textContent = G.best;
    const left = G.boostUntil - now(); $('gRate').textContent = gFireRate().toFixed(1); $('gBoost').textContent = left > 0 ? `⚡${Math.ceil(left)}` : ''; }
  // ball vs one wall segment (works from both sides; the segment ends act as round corners)
  function bounceSeg(b, ax, ay, bx, by) {
    const ex = bx - ax, ey = by - ay, L2 = ex * ex + ey * ey, tt = clamp(((b.x - ax) * ex + (b.y - ay) * ey) / L2, 0, 1), qx = ax + ex * tt, qy = ay + ey * tt;
    let nx = b.x - qx, ny = b.y - qy; const d = Math.hypot(nx, ny); if (d >= BALL_R || d === 0) return; nx /= d; ny /= d;
    const vn = b.vx * nx + b.vy * ny; b.x = qx + nx * BALL_R; b.y = qy + ny * BALL_R; if (vn < 0) { b.vx -= 2 * vn * nx; b.vy -= 2 * vn * ny; return true; } return false;
  }
  function inPoly(s, x, y) { let c = false; const v = s.verts; for (let i = 0, j = v.length - 1; i < v.length; j = i++) { const xi = v[i][0] + s.x, yi = v[i][1] + s.y, xj = v[j][0] + s.x, yj = v[j][1] + s.y;
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }
  // A ball gets in and is trapped for good. Every time a trapped ball hits a wall of its shape, it plays one sound:
  // the next note of the shape's chord, in the order its mode gives (Up, Down, Up-Down...). Chaotic bounces = chaotic melody.
  const HIT_GAP = .045, IN_LIFE = 7;   // at most one hit sound per shape every 45 ms, so 30 balls don't turn into a wall of noise
  function gHit(s, b, t) {
    if (t - (s.lastHit || 0) < HIT_GAP) return; s.lastHit = t;
    const seq = sequence(s, s.notes.map((_, i) => i)), n = s.dir === 'random' ? seq[Math.floor(Math.random() * seq.length)] : seq[s.i % seq.length]; s.i++;
    if (!T.muted) { if (b.banked) voiceDest = bankVerb(); gPlay(s, n.m - gBend(s), t + .005); voiceDest = null; }   // Phill: bank-shot balls ring with reverb
    b.note = n.i; b.hitAt = t; s.fx.push({ at: t, i: n.i, o: n.o, len: .12 });
  }
  // Phill (Dec 11): light from a BOUNCED beam plays a quiet pad note instead of the main arpeggio sound (the main beam keeps the arpeggio).
  // Same note order as the arpeggio, but a soft sine/triangle pad: slow attack (SOFT_ATK), short sustain, gentle release, a little reverb,
  // quieter the more bounces out it is.
  const SOFT_ATK = .14, SOFT_HOLD = .1, SOFT_REL = .4, SOFT_GAIN = .032;
  function gSoftHit(s, t, k) {
    if (t - (s.lastHit || 0) < HIT_GAP) return; s.lastHit = t;
    const seq = sequence(s, s.notes.map((_, i) => i)), n = s.dir === 'random' ? seq[Math.floor(Math.random() * seq.length)] : seq[s.i % seq.length]; s.i++;
    s.fx.push({ at: t, i: n.i, o: n.o, len: .12, soft: true });
    if (T.muted || !ctx) return; const when = t + .005, m = n.m - gBend(s), pk = SOFT_GAIN * (.45 + .55 * Math.pow(.6, Math.max(0, k - 1)));
    const out = ctx.createGain(), lp = ctx.createBiquadFilter(), wet = ctx.createGain(); lp.type = 'lowpass'; lp.frequency.value = 2600; lp.Q.value = .5;   // Dec 11 (Phill): a little more high end
    lp.connect(out); out.connect(master); wet.gain.value = .45; out.connect(wet); wet.connect(bhVerb());
    out.gain.setValueAtTime(0, when); out.gain.linearRampToValueAtTime(pk, when + SOFT_ATK); out.gain.setValueAtTime(pk, when + SOFT_ATK + SOFT_HOLD); out.gain.exponentialRampToValueAtTime(.0001, when + SOFT_ATK + SOFT_HOLD + SOFT_REL);
    const end = when + SOFT_ATK + SOFT_HOLD + SOFT_REL + .05;
    if (liveV + 2 > VOICE_CAP) return;
    for (const [type, det, g0] of [['sine', -6, .62], ['triangle', 6, .47]]) { const o = ctx.createOscillator(), og = ctx.createGain(); setWave(o, type); o.frequency.value = hz(m); o.detune.value = det; og.gain.value = g0; o.connect(og); og.connect(lp); o.start(when); o.stop(end); if (type === 'triangle') budget(2, o); }   // Dec 22: 2 voices (was 3), skipped when busy
  }
  let bankVerbIn = null;
  function bankVerb() {   // the player's own sound, sent into a 2.2 s reverb
    if (bankVerbIn && bankVerbIn.context === ctx) return bankVerbIn;
    return (bankVerbIn = verbSend('short', .6));
  }
  function gPlay(s, m, when) {
    duck(when, .22);   // Dec 20: pads lean back under the main arp
    relMul = susRel(); voice(s.sound, m, when, susLen()); relMul = 1;
    const prev = s.lastV; s.lastV = lastVoice;
    if (prev) { const gn = prev.gn.gain, cut = Math.max(when, prev.at + susHold());   // choke the shape's previous note once its sustain is used up
      if (gn.cancelAndHoldAtTime) gn.cancelAndHoldAtTime(cut); else gn.cancelScheduledValues(cut); gn.setTargetAtTime(0, cut, .012); }
  }
  // BLACK HOLE MELODY (Phill, Dec 6): each ball sucked in plays the next note of a little phrase. It leans on tensions over the
  // current chord (9ths, 11ths, 13ths, all in C major) so it stands apart from the shapes' chord tones. Bell-ish voice, long reverb.
  const BH_TENS = { Cmaj7: [2, 9, 14], Am7: [2, 5, 11], Fmaj7: [7, 11, 14], G6: [2, 5, 10], Dm7: [2, 5, 9], Em7: [3, 5, 10] };   // semitones above the chord root
  const BH_PHRASE = ['t0', 't1', 'c1', 't2', 't1', 't0', 'c0', 't1'];                          // tension / chord-tone steps
  function bhMelody(t) {
    if (T.muted) return; const ch = GPROG[Math.max(0, G.chord)], tens = BH_TENS[ch.name] || [2, 9, 14], step = BH_PHRASE[(G.melIdx = (G.melIdx || 0) + 1) % BH_PHRASE.length];
    // Phill (9:26 PM): in key and inside the progression, so the melody now walks the current chord's own tones (no tensions)
    const root = 72 + ch.root - (ch.root > 6 ? 12 : 0), ct = [ch.iv[1], ch.iv[2], 12, ch.iv[3]], m = root + (step[0] === 't' ? ct[+step[1] + 1] : ch.iv[+step[1] * 2]);
    if (LASER) return bhStreamNote(m, t, 30 / T.bpm);   // Phill (Dec 7): light streams in, so the melody plays 8th notes with noise and reverb
    const out = ctx.createGain(), wet = ctx.createGain(); out.connect(master); out.connect(wet); wet.gain.value = .55; wet.connect(bhVerb());
    out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(.16, t + .006); out.gain.exponentialRampToValueAtTime(.0005, t + 1.4);
    for (const [mul, type, g0] of [[1, 'triangle', 1], [2, 'sine', .35], [3.01, 'sine', .12]]) { const o = ctx.createOscillator(), og = ctx.createGain(); setWave(o, type); o.frequency.value = hz(m) * mul; og.gain.value = g0; o.connect(og); og.connect(out); o.start(t); o.stop(t + 1.5); }
  }
  // BLACK HOLE STREAM (Phill, Dec 7, laser game): each melody note SUSTAINS (slow swell, held until about the next note), with a
  // breath of white noise tuned around the note and a lot of reverb. Under it, one sustained ROOT note (the current chord's root)
  // whose vibrato gets faster as the hole fills up (bhDrone).
  function bhStreamNote(m, t, len0) {
    const len = len0 || (G.bhPer || HOLE_FEED) * 1.15, out = ctx.createGain(), wet = ctx.createGain();
    out.connect(master); out.connect(wet); wet.gain.value = 1.1; wet.connect(bhVerb());
    out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(.07, t + Math.min(.18, len * .3)); out.gain.setTargetAtTime(.05, t + len * .35, .2); out.gain.setTargetAtTime(0, t + len, .08);
    for (const [mul, type, g0] of [[1, 'triangle', 1], [2, 'sine', .3], [3.01, 'sine', .08]]) { const o = ctx.createOscillator(), og = ctx.createGain(); setWave(o, type); o.frequency.value = hz(m) * mul; og.gain.value = g0; o.connect(og); og.connect(out); o.start(t); o.stop(t + len + 1.2); }
    const nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const nz = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), ng = ctx.createGain(); nz.buffer = nb; nz.loop = true; bp.type = 'bandpass'; bp.frequency.value = Math.min(9000, hz(m) * 4); bp.Q.value = 1.6; ng.gain.value = .55;
    nz.connect(bp); bp.connect(ng); ng.connect(out); nz.start(t); nz.stop(t + len + 1.2);
  }
  function bhStream8(t) {   // the hole's melody on the 8th-note grid of the BPM clock, while light streams in
    const step = 30 / T.bpm, now8 = Math.floor(Math.max(0, t - G.ct0) / step);
    if (G.bh8 == null || G.bh8 <= now8 || G.bh8ct !== G.ct0) { G.bh8 = now8 + 1; G.bh8ct = G.ct0; }
    while (G.ct0 + G.bh8 * step < t + .1) { bhMelody(G.ct0 + G.bh8 * step); G.bh8++; }
  }
  let bhD = null;
  function bhDrone(t, h) {
    if (!ctx) return; if (h === false) G.bhFedAt = -9;   // false = stop now (pause, game over, exit)
    if (h && !T.muted && !G.over && !G.paused) { G.bhFedAt = t; G.bhDroneHole = h; }
    const live = G.bhDroneHole && G.stacks.includes(G.bhDroneHole) && t - (G.bhFedAt || -9) < .4 && !T.muted && !G.over && !G.paused;
    if (!live) { if (bhD) { const d = bhD; bhD = null; hold(d.out.gain, ctx.currentTime); d.out.gain.setTargetAtTime(0, ctx.currentTime, .15);   /* Dec 20: hold first (a bare cancel jumped and clicked) */ setTimeout(() => d.stop.forEach((n) => { try { n.stop(); } catch (e) {} }), 1200); } return; }
    const hh = G.bhDroneHole, ct = ctx.currentTime, ch = GPROG[Math.max(0, G.chord)] || GPROG[0], m = 48 + ch.root - (ch.root > 6 ? 12 : 0);
    if (!bhD) {
      const out = ctx.createGain(), lp = ctx.createBiquadFilter(), wet = ctx.createGain(); out.gain.value = 0; lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = .8;
      lp.connect(out); out.connect(padOut()); out.connect(wet); wet.gain.value = .6; wet.connect(bhVerb());
      const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 1.5; lg.gain.value = 0; lfo.connect(lg); lfo.start();
      const oscs = [['sawtooth', -6, .3], ['sawtooth', 6, .3], ['sine', 0, .8]].map(([type, det, g0]) => { const o = ctx.createOscillator(), og = ctx.createGain(); setWave(o, type); o.frequency.value = hz(m); o.detune.value = det; og.gain.value = g0; lg.connect(o.frequency); o.connect(og); og.connect(lp); o.start(); return o; });
      bhD = { out, oscs, lfo, lg, m, stop: [...oscs, lfo] }; out.gain.setTargetAtTime(.06, ct, .3);
    }
    if (bhD.m !== m) { bhD.m = m; for (const o of bhD.oscs) o.frequency.setTargetAtTime(hz(m), ct, .08); }
    const prog = clamp((hh.got + (hh.feed || 0) / (G.bhPer || HOLE_FEED)) / hh.need, 0, 1);   // how full the hole is
    bhD.lfo.frequency.setTargetAtTime(1.5 + 9.5 * prog * prog, ct, .2); bhD.lg.gain.setTargetAtTime(hz(m) * (.004 + .006 * prog), ct, .2);   // vibrato speeds up toward the end
    bhD.out.gain.setTargetAtTime(.06, ct, .3);
  }
  // RING CHORDS (Phill: not stabs; a slight, turned-down attack so it's a soft "frum frum"). Each crossing strums the current
  // chord plus one of the black hole melody's tensions, outer ring lower, inner ring higher. Mellow detuned saws + triangle through a
  // gentle low-pass, a little strum between notes, into the hole's reverb.
  function ringCross(b, t) {   // any black hole with rings (one at a time in the game; several in a built cascade)
    const m = b.rdm || (b.rdm = new Map());
    for (const h of G.stacks) { if (!h.rings || h.cleared) continue; const d = Math.hypot(b.x - h.x, b.y - h.y), d0 = m.get(h);
      if (d0 != null) for (const rg of h.rings) if ((d0 - rg.r) * (d - rg.r) < 0 && t - rg.flash > .09) { rg.flash = t; rg.hue = (rg.hue + 47) % 360; ringChord(rg.k, t); }
      m.set(h, d); }
  }
  function ringChord(k, t) {
    if (T.muted) return; const ch = GPROG[Math.max(0, G.chord)];
    // Phill: the rings were dissonant; they now play ONLY the current chord's own tones (same family as everything else),
    // each ring a higher inversion: outer = root position, middle = 1st inversion, inner = 2nd inversion
    const w = ctx.currentTime + .005, base = 48 + ch.root + (ch.root < 5 ? 12 : 0), notes = ch.iv.map((iv) => base + iv);
    for (let q = 0; q < k; q++) notes.push(notes.shift() + 12);
    const out = ctx.createGain(), lp = ctx.createBiquadFilter(), wet = ctx.createGain();
    lp.type = 'lowpass'; lp.Q.value = 1.2; lp.frequency.setValueAtTime(700, w); lp.frequency.linearRampToValueAtTime(1500 + k * 300, w + .09); lp.frequency.exponentialRampToValueAtTime(600, w + .8);
    lp.connect(out); out.connect(wideOut()); out.connect(wet); wet.gain.value = .5; wet.connect(bhVerb());
    out.gain.value = .055;
    notes.forEach((m, i) => { const s0 = w + i * .018, ng = ctx.createGain(); ng.connect(lp);   // the strum
      ng.gain.setValueAtTime(0, s0); ng.gain.linearRampToValueAtTime(1, s0 + .07); ng.gain.exponentialRampToValueAtTime(.001, s0 + .85);   // soft attack, then fades
      for (const [type, det, g0] of [['sawtooth', -7, .35], ['sawtooth', 7, .35], ['triangle', 0, .6]]) {
        const o = ctx.createOscillator(), og = ctx.createGain(); setWave(o, type); o.frequency.value = hz(m); o.detune.value = det; og.gain.value = g0; o.connect(og); og.connect(ng); o.start(s0); o.stop(s0 + .9); } });
  }
  function drawRings(s, t) {   // colourful neon rings, each a turning band of hues; a crossing flashes it bright and thick
    if (!s.rings) return; g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    for (const rg of s.rings) { const fl = Math.max(0, 1 - (t - rg.flash) / .3), n = 18, spin = t * (rg.k % 2 ? -.7 : .9) * (1 + rg.k * .3);
      g.lineWidth = 2.5 + 3 * fl;
      for (let q = 0; q < n; q++) { const a = spin + q * 2 * Math.PI / n, col = `hsl(${(rg.hue + q * 360 / n) % 360},100%,${62 + 18 * fl}%)`;
        g.strokeStyle = col; g.globalAlpha = .55 + .45 * fl;
        g.beginPath(); g.arc(s.x, s.y, rg.r + 3 * fl, a, a + 2 * Math.PI / n * .78); glow2(); } }
    g.restore();
  }
  function bhResolve(t) {   // the melody's ending: lands on the home chord's root with its 3rd, ringing out in the reverb
    const ch = GPROG[0], root = 72 + ch.root;
    [[root + ch.iv[1], 0], [root, .16], [root + 12, .32]].forEach(   // Phill (Dec 8): the home chord's own 3rd (minor in level 2), so it's in key
    ([m, d]) => {
      const out = ctx.createGain(), wet = ctx.createGain(); out.connect(master); out.connect(wet); wet.gain.value = .6; wet.connect(bhVerb());
      const w = t + d; out.gain.setValueAtTime(0, w); out.gain.linearRampToValueAtTime(.17, w + .006); out.gain.exponentialRampToValueAtTime(.0005, w + 2.2);
      for (const [mul, type, g0] of [[1, 'triangle', 1], [2, 'sine', .35], [3.01, 'sine', .12]]) { const o = ctx.createOscillator(), og = ctx.createGain(); setWave(o, type); o.frequency.value = hz(m) * mul; og.gain.value = g0; o.connect(og); og.connect(out); o.start(w); o.stop(w + 2.3); } });
  }
  let bhVerbNode = null;
  function bhVerb() {   // a longer, softer reverb than the beams': 3.4 s tail
    if (bhVerbNode && bhVerbNode.context === ctx) return bhVerbNode;
    return (bhVerbNode = verbSend('long', 1));
  }
  function gEnter(s, b, t) {
    if (s.bh && !LASER) bhMelody(t);   // laser game: the hole's melody runs in 8th notes while light streams in (bhStream8)
    s.got += b.fast ? 2 : 1; G.landed++;   // Phill: a rainbow ball counts as 2
    b.inside = s; b.tin = t; b.note = -1;   // trapped inside (this line had slipped into the comment above, so one ball counted every frame it was inside)
    s.flash = t; burst(b.x, b.y, s.col, t, 4); gHud();
    if (s.got >= s.need) gClear(s, t);
  }
  // ---------- LASER VERSION ----------
  const clearable = (o) => o && !o.solid && !o.bh && !o.prism && !o.bumper && o.lightT != null;
  const segDist = (px, py, ax, ay, bx, by) => { const ex = bx - ax, ey = by - ay, L2 = ex * ex + ey * ey || 1, u = clamp(((px - ax) * ex + (py - ay) * ey) / L2, 0, 1); return Math.hypot(px - ax - ex * u, py - ay - ey * u); };
  // Phill (Dec 11): bounced light counts less the further it is from the main beam: x BOUNCE_K per bounce (main 1, 1st bounce .6, 2nd .36, 3rd .22 ...),
  // so faint far-out beams can't clear a shape that's barely on screen.
  const BOUNCE_K = .6, bounceW = (k) => Math.pow(BOUNCE_K, Math.max(0, k || 0));
  function laserStep(dt, t) {
    if (G.over) return;
    const sp = sightPath(), P = G.fast ? 2 : 1, goal = sp.goal && sp.goal.s;
    diamondMelody(t, sp);
    // power-ups: the laser touching the rainbow orb or the shield icon (first 3 beams)
    const near = (x, y, r) => { for (let i = 0; i < Math.min(3, sp.pts.length - 1); i++) { const [a, b] = [sp.pts[i], sp.pts[i + 1]]; if (segDist(x, y, a[0], a[1], b[0], b[1]) < r) return true; } return false; };
    if (G.orb && near(G.orb.x, G.orb.y, ORB_R + 3)) { for (let q = 0; q < 6; q++) burst(G.orb.x, G.orb.y, RAINBOW[q], t, 6); G.orb = null; G.fast = true; }
    if (G.shieldIcon && near(G.shieldIcon.x, G.shieldIcon.y, SHIELD_R + 3)) { burst(G.shieldIcon.x, G.shieldIcon.y, '#C792FF', t, 30); G.shieldIcon = null; G.shieldUntil = t + SHIELD_SEC; G.shieldNext = t + SHIELD_SEC + 15; }
    // light inside a shape: its timer runs down and it plays its chord notes on the 8th notes
    if (clearable(goal) && sp.entry) {
      goal.lightAt = goal.beamAt = t; goal.entry = { x: sp.entry.x - goal.x, y: sp.entry.y - goal.y, dx: sp.entry.dx, dy: sp.entry.dy }; goal.lightLeft -= dt * P * bounceW(sp.goalK) * (sprawlOn() ? 1 - SPRAWL_SLOW * (goal.swE || 0) : 1);   // Sprawl: harder to clear while it's being engulfed
      if (t >= (goal.noteAt || 0)) { goal.noteAt = t + 30 / T.bpm; (sp.goalK > 0 ? gSoftHit(goal, t, sp.goalK) : gHit(goal, { banked: false }, t)); goal.flash = t; }
      if (goal.lightLeft <= 0) { goal.lightLeft = 0; gClear(goal, t); }
    }
    if (sprawlOn()) sprawlStep(dt * P, t);
    // the black hole drinks light: every HOLE_FEED s of light counts as one ball (its melody note plays).
    // Phill (Dec 7): much longer than shapes, since stray and background beams also feed it (was .35 s)
    G.suckP = (G.suckP || []).filter((q) => { const hh = q.h; if (!G.stacks.includes(hh)) return false; const ddx = (q.tx ?? hh.x) - q.x, ddy = (q.ty ?? hh.y) - q.y, d = Math.hypot(ddx, ddy); q.v += dt * 520; const m = Math.min(d, q.v * dt); q.x += ddx / (d || 1) * m; q.y += ddy / (d || 1) * m; return d > 3 && t - q.t0 < 2; });
    if (goal && !goal.bh && sp.bend && pullOn() && G.frameNo % 2 === 0) for (let j = 0; j < 2; j++) { const bp = sp.bend.pts, q = bp[Math.floor(Math.random() * bp.length * .7)], e = sp.entry;   // half the black hole's specks, one colour, into the opening
      G.suckP.push({ x: q[0] + (Math.random() - .5) * 14, y: q[1] + (Math.random() - .5) * 14, v: 50 + Math.random() * 60, t0: t, h: goal, tx: e ? e.x : goal.x, ty: e ? e.y : goal.y, soft: true, c: SOLID_COL }); }
    if (goal && goal.bh && sp.bend) for (let j = 0; j < 4; j++) { const bp = sp.bend.pts, q = bp[Math.floor(Math.random() * bp.length * .6)];   // tiny glowing specks stream into the hole
      G.suckP.push({ x: q[0] + (Math.random() - .5) * 18, y: q[1] + (Math.random() - .5) * 18, v: 60 + Math.random() * 80, t0: t, h: goal, c: ['#FDC626', '#FFF4EA', '#F525C4', '#C792FF'][j] }); }
    // Phill (Dec 7, latest): back near the 1.2 s it was before "much much longer", a tad longer: HOLE_FEED 1.5 s per count
    if (goal && goal.bh) { const per = HOLE_FEED; G.bhPer = per; goal.feed = (goal.feed || 0) + dt * P * bounceW(sp.goalK);   /* Dec 11: far bounces feed the hole far less (they were clearing bosses from anywhere) */ while (goal.feed >= per && G.stacks.includes(goal)) { goal.feed -= per; gEnter(goal, { x: goal.x, y: goal.y, fast: false }, t); } }
    // burning: the first strong beam that hits a shape's wall heats that spot; stay within BURN_SPAN for BURN_SEC and it burns through
    const h = sp.hits.find((q) => q.k < 2 && clearable(q.o) && q.o !== goal);
    if (h) { const o = h.o, lx = h.x - o.x, ly = h.y - o.y;
      if (!o.burn || Math.hypot(lx - o.burn.x, ly - o.burn.y) > BURN_SPAN) o.burn = { x: lx, y: ly, p: 0 };
      o.burn.at = t; o.burn.p += dt * P / BURN_SEC;
      if (o.burn.p >= 1) { o.holes.push([o.burn.x, o.burn.y]); const bx = o.x + o.burn.x, by = o.y + o.burn.y; burst(bx, by, '#FFFFFF', t, 26); burst(bx, by, '#FFE14D', t, 18); o.holeFlash = t; o.burn = null;
        if (!T.muted) gHit(o, { banked: true }, t); } }
    for (const o of G.stacks) if (o.burn && o.burn.at < t - .2) o.burn = null;   // the laser moved off: it cools straight away
    burnSound(t, G.stacks.find((o) => o.burn)); bhDrone(t, goal && goal.bh ? goal : null); if (goal && goal.bh && !T.muted) bhStream8(t); else G.bh8 = null;
  }
  // DIAMOND MELODY (Phill, Dec 7): shapes lit by a diamond's rainbow play music. The first lit shape plays the LEAD melody, the second
  // a HARMONY a diatonic third below it, the third an ARPEGGIO of the chord. All three are fixed parts written over the progression
  // (Cmaj7 Am7 Fmaj7 G6, 2 bars each, 8th-note grid on the BPM clock), so any part can drop out and the others carry on in time.
  // A role empties when its shape loses the light; the next newly lit shape takes the first empty role (ties: random).
  // Phill (Dec 7, later): lead in 1/4 notes, harmony the same rhythm (a third below), arp in 1/64 notes with a very short gate
  const MEL_Q1 = [[76, 79, 83, 79, 81, 79, 76, 74], [72, 76, 79, 81, 79, 76, 72, 76], [77, 81, 84, 83, 81, 77, 76, 77], [74, 79, 83, 79, 76, 74, 71, 74]];
  const MEL_Q2 = [[76, 72, 69, 72, 76, 79, 77, 76], [77, 76, 72, 69, 72, 76, 77, 81], [74, 77, 81, 77, 74, 72, 74, 77], [76, 79, 83, 79, 74, 71, 74, 76]];   // level 2, over Am7 Fmaj7 Dm7 Em7
  const melLead = (q) => q.map((row) => row.map((m, i) => [i * 2, m, 2]));
  let MEL_Q = MEL_Q1, MEL_LEAD = melLead(MEL_Q);   // per chord: [8th step 0-15, midi, length in 8ths]
  // the harmony: two steps down the scale in use (a diatonic third in 7-note scales; the 100-level game's worlds set SCALE)
  const thirdBelow = (m) => { const pc = ((m % 12) + 12) % 12, sc = [...SCALE].sort((a, b) => a - b), n = sc.length, i = sc.indexOf(pc), oct = Math.floor((m - pc) / 12);
    if (i < 0) return m - 4; const j = i - 2; return j >= 0 ? oct * 12 + sc[j] : (oct - 1) * 12 + sc[j + n]; };
  let melVerbNode = null;
  function melVerb() { if (melVerbNode && melVerbNode.context === ctx) return melVerbNode;
    return (melVerbNode = verbSend('short', .7)); }
  function melNote(kind, m, at, len) {   // lead: bright detuned saws + vibrato; harmony: softer saw/triangle; arp: short plucky square
    if (!ctx || T.muted) return;
    const out = ctx.createGain(), lp = ctx.createBiquadFilter(), wet = ctx.createGain(), f = hz(m), end = at + len;
    const lvl = kind === 'lead' ? .075 : kind === 'harm' ? .05 : .035, rel = kind === 'arp' ? .012 : .14;
    lp.type = 'lowpass'; lp.Q.value = kind === 'arp' ? 2 : .9;   // Dec 20: less resonant, softer
    lp.frequency.setValueAtTime(kind === 'arp' ? 3200 : 1400, at); lp.frequency.linearRampToValueAtTime(kind === 'lead' ? 2700 : kind === 'harm' ? 1800 : 900, at + Math.min(.12, len));
    out.gain.setValueAtTime(0, at); out.gain.linearRampToValueAtTime(lvl, at + (kind === 'arp' ? .004 : .02)); if (kind !== 'arp') out.gain.setTargetAtTime(lvl * .7, at + .03, .2);
    out.gain.setTargetAtTime(0, end, rel / 3);
    const oscs = kind === 'lead' ? [['sawtooth', -7], ['sawtooth', 7], ['triangle', 0]] : kind === 'harm' ? [['sawtooth', -4], ['triangle', 4]] : [['square', 0]];
    const vib = ctx.createOscillator(), vg = ctx.createGain(); vib.frequency.value = 5.2; vg.gain.setValueAtTime(0, at); vg.gain.linearRampToValueAtTime(kind === 'arp' ? 0 : f * .006, at + Math.min(.35, len)); vib.connect(vg);
    if (kind === 'arp' && liveV + 1 > VOICE_CAP) return;
    oscs.forEach(([type, det], i) => { const o = ctx.createOscillator(); setWave(o, type); o.frequency.value = f; o.detune.value = det; vg.connect(o.frequency); o.connect(lp); o.start(at); o.stop(end + rel * 2); if (i === oscs.length - 1) budget(oscs.length, o); });
    vib.start(at); vib.stop(end + rel * 2);
    lp.connect(out); out.connect(kind === 'arp' ? master : wideOut()); out.connect(wet); wet.gain.value = kind === 'arp' ? .25 : .4; wet.connect(melVerb()); if (kind === 'arp') sendTo(out, echo(), .18);
  }
  function diamondMelody(t, sp) {
    const lit = new Set(sp.fan.map((f) => f.hit).filter((o) => clearable(o) && G.stacks.includes(o))), R = G.melRoles || (G.melRoles = { lead: null, harm: null, arp: null });
    const blueLit = new Set(sp.fan.filter((f) => f.blue).map((f) => f.hit));
    for (const k of ['lead', 'harm', 'arp']) if (R[k] && !lit.has(R[k])) R[k] = null;
    const fresh = [...lit].filter((o) => o !== R.lead && o !== R.harm && o !== R.arp).sort(() => Math.random() - .5);
    for (const k of ['lead', 'harm', 'arp']) if (!R[k] && fresh.length) R[k] = fresh.shift();
    const stepDur = 30 / T.bpm, nowStep = Math.floor(Math.max(0, t - G.ct0) / stepDur);
    if (G.melNext == null || G.melNext <= nowStep || G.melCt0 !== G.ct0) { G.melNext = nowStep + 1; G.melCt0 = G.ct0; }   // never play a backlog
    while (G.ct0 + G.melNext * stepDur < t + .1) {
      const at = G.ct0 + G.melNext * stepDur, st = G.melNext % 64, ci = st >> 4, k = st & 15;
      // Phill (Dec 8): a shape lit by the BLUE diamond's rays plays its part twice as fast (8th notes through the same line)
      const fastM = MEL_Q[ci][k % 8];
      for (const [role, kind] of [[R.lead, 'lead'], [R.harm, 'harm']]) { if (!role) continue;
        const pitch = (m) => (kind === 'harm' ? thirdBelow(m) : m) - gBend(role);
        if (blueLit.has(role)) melNote(kind, pitch(fastM), at, stepDur * .9);
        else for (const [s0, m, l] of MEL_LEAD[ci]) if (s0 === k) melNote(kind, pitch(m), at, l * stepDur * .92); }
      G.melNext++;
    }
    // the arp: 1/64 notes (8 per 8th), up-down through the chord, each one a short blip
    const a64 = stepDur / 8, now64 = Math.floor(Math.max(0, t - G.ct0) / a64);
    if (!R.arp) G.arpNext = null; else {
      if (G.arpNext == null || G.arpNext <= now64 || G.arpCt0 !== G.ct0) { G.arpNext = now64 + 1; G.arpCt0 = G.ct0; }
      while (G.ct0 + G.arpNext * a64 < t + .1) { const at = G.ct0 + G.arpNext * a64, ci = Math.floor(G.arpNext / 128) % 4, ch = GPROG[ci], tones = [...ch.iv, 12].map((iv) => 60 + ch.root + iv), seq = [0, 1, 2, 3, 4, 3, 2, 1];
        melNote('arp', tones[seq[G.arpNext % 8]] - gBend(R.arp), at, a64 * .3); G.arpNext++; } }
  }
  // BURN SOUND (Phill, Dec 7): while the laser burns a hole, metal welding (crackling arc hiss) over a sustained grimy reese bass:
  // detuned saws on the current chord's root, low octave, driven and low-passed, no wobble. It gets louder through the 3 burn phases.
  let burnS = null;
  function burnSound(t, o) {
    if (!ctx) return;
    const want = o && !T.muted && !G.over;
    if (!want) { if (burnS) { const b = burnS; burnS = null; hold(b.out.gain, ctx.currentTime); b.out.gain.setTargetAtTime(0, ctx.currentTime, .06); setTimeout(() => b.stop.forEach((n) => { try { n.stop(); } catch (e) {} }), 600); } return; }
    const ct = ctx.currentTime, root = 36 + ((GPROG[Math.max(0, G.chord)] || GPROG[0]).root + 4) % 12 - 4;   // C2..G#2 neighbourhood
    if (!burnS) {
      const out = ctx.createGain(); out.gain.value = 0; out.connect(master);
      // the bass: 3 saws, detuned (the reese beating), into a soft clipper, then a fixed low-pass
      const bass = ctx.createGain(), shp = ctx.createWaveShaper(), lp = ctx.createBiquadFilter(), curve = new Float32Array(1024);
      for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; curve[i] = Math.tanh(x * 3.2); } shp.curve = curve;
      lp.type = 'lowpass'; lp.frequency.value = 620; lp.Q.value = 2.2; bass.gain.value = .32;
      const oscs = [-17, 0, 16].map((det) => { const os = ctx.createOscillator(); os.type = 'sawtooth'; os.frequency.value = hz(root); os.detune.value = det; os.connect(bass); os.start(); return os; });
      const sub = ctx.createOscillator(); sub.type = 'sine'; sub.frequency.value = hz(root - 12); const subG = ctx.createGain(); subG.gain.value = .5; sub.connect(subG); subG.connect(lp); sub.start();
      const bassOut = ctx.createGain(); bassOut.gain.value = .2; bass.connect(shp); shp.connect(lp); lp.connect(bassOut); bassOut.connect(out);   // sits under the music, not over it
      // the welding: looping noise through a band-pass, with a crackle gain that jumps around every frame
      const len = ctx.sampleRate, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const nz = ctx.createBufferSource(); nz.buffer = buf; nz.loop = true; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3800; bp.Q.value = .9;
      const hs = ctx.createBiquadFilter(); hs.type = 'highpass'; hs.frequency.value = 1500; const crack = ctx.createGain(); crack.gain.value = 0;
      const soft = biq('lowpass', 6500, .5); nz.connect(bp); bp.connect(hs); hs.connect(soft); soft.connect(crack); crack.connect(out); nz.start();   // Dec 20: harsh top rolled off
      burnS = { out, oscs, sub, crack, root, stop: [...oscs, sub, nz] };
      out.gain.setTargetAtTime(1, ct, .04);
    }
    if (burnS.root !== root) { burnS.root = root; for (const os of burnS.oscs) os.frequency.setTargetAtTime(hz(root), ct, .03); burnS.sub.frequency.setTargetAtTime(hz(root - 12), ct, .03); }
    const ph = o.burn.p < 1 / 3 ? 1 : o.burn.p < 2 / 3 ? 2 : 3, lvl = [0, .05, .075, .1][ph], hiss = [0, .05, .09, .14][ph];
    burnS.out.gain.setTargetAtTime(lvl / .1 * .9, ct, .08);
    burnS.crack.gain.setTargetAtTime(Math.random() < .25 ? hiss * (1.5 + Math.random()) : hiss * (.3 + Math.random() * .7), ct, .008);   // arc crackle
  }
  // REFRACTION INSIDE SHAPES (Phill, Dec 20): "make it so the beam refracts inside the shape at least 5 times and changes depending on the
  // angle of the laser". The shapes act like crystal (IN_N): the beam bends at the wall it came in through (Snell's law, using the laser's
  // real direction and the wall it crossed), then bounces round the inner walls IN_BOUNCES times (at least IN_MIN). Real crystal shrinks the
  // angle, which looked frozen, and a straight-on beam just went up and back down one line (checked in the browser), so the bent angle is
  // widened IN_GAIN x and each shape has its own small twist (IN_TWIST): a nudge of the laser swings the whole pattern, and every bounce after
  // that magnifies it. Two faint companion rays bend a little less and a little more (warm and cool), so the split shows the refraction.
  const SURGE_SPLIT = .25;   // the split rays' strength while a surge is lighting shapes (G.wave 'surge')
  const IN_N = 1.5, IN_DISP = .06, IN_BOUNCES = 8, IN_MIN = 5, IN_GAIN = 3, IN_TWIST = [.3, .5], IN_MAX = 1.35;
  function innerBeams(s, n = IN_BOUNCES, eta = IN_N) {   // the refracted beam's path inside a shape, from where the light got in
    const walls = s.segs.concat(s.doorSeg ? [s.doorSeg] : []).map(([P, Q]) => [s.x + P[0], s.y + P[1], s.x + Q[0], s.y + Q[1]]), out = [];
    let px = s.x + s.entry.x, py = s.y + s.entry.y, dx = s.entry.dx, dy = s.entry.dy; out.push([px, py]);
    // the wall it came in through: the one nearest the entry point; (ix, iy) = its normal pointing into the shape
    let bw = null, bd = Infinity; for (const w of walls) { const d = segDist(px, py, w[0], w[1], w[2], w[3]); if (d < bd) { bd = d; bw = w; } }
    if (bw) { const ex = bw[2] - bw[0], ey = bw[3] - bw[1], L = Math.hypot(ex, ey) || 1; let ix = -ey / L, iy = ex / L; if (dx * ix + dy * iy < 0) { ix = -ix; iy = -iy; }
      const ti = Math.atan2(ix * dy - iy * dx, ix * dx + iy * dy), tt = Math.asin(clamp(Math.sin(ti) / eta, -1, 1));   // Snell: sin(in) = n sin(out)
      const tw = (((s.seed || s.id || 0) * 1.37) % 1) - .5, twist = (tw >= 0 ? 1 : -1) * (IN_TWIST[0] + (IN_TWIST[1] - IN_TWIST[0]) * Math.abs(tw) * 2);
      const th = IN_MAX * Math.tanh((twist + IN_GAIN * tt) / IN_MAX), c = Math.cos(th), sn = Math.sin(th); dx = ix * c - iy * sn; dy = ix * sn + iy * c; }
    for (let k = 0; k < n; k++) { let best = null; for (const w of walls) { const h = raySeg(px, py, dx, dy, w); if (h && h.t > 1 && (!best || h.t < best.t)) best = h; }
      if (!best) break; px += dx * best.t; py += dy * best.t; out.push([px, py]); const L = Math.hypot(best.ex, best.ey), nx = -best.ey / L, ny = best.ex / L, dn = dx * nx + dy * ny; dx -= 2 * dn * nx; dy -= 2 * dn * ny; }
    return out;
  }
  function drawLaserFx(t) {
    for (const q of G.suckP || []) glowDot(q.x, q.y, q.soft ? 1.2 : 1.6, q.c, q.soft ? .5 : .95);
    for (const s of G.stacks) { if (!clearable(s)) continue;
      // burned holes: drawn by drawShape as a normal opening (Phill, Dec 11: no circle)
      // light inside: beams bouncing off the inner walls, and a soft glow
      if (s.entry && t - (s.lightAt || -9) < .12) {   // Phill (Dec 11): light inside should look beautiful, geometric, neon (it was one straight line)
        const v = s.verts, k = clamp(1 - s.lightLeft / s.lightT, 0, 1), on = CALM() ? .8 : .75 + .25 * Math.sin(t * 14), cq = CALM() ? .6 : 1;   // calm: steady, softer
        g.save(); g.beginPath(); v.forEach(([vx, vy], i) => i ? g.lineTo(s.x + vx, s.y + vy) : g.moveTo(s.x + vx, s.y + vy)); g.closePath(); g.clip();
        g.fillStyle = rgba(s.col, CALM() ? .07 : .1 + .05 * Math.sin(t * 20)); g.fillRect(s.x - s.R - 4, s.y - s.R - 4, 2 * s.R + 8, 2 * s.R + 8);
        g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.lineJoin = 'round';
        if (SKIN && SKIN.inner) SKIN.inner(g, s, t, innerBeams(s), k); else {
        // the refracted beam: bends where it came in, then bounces off the inner walls (IN_MIN+ times), following the laser's real angle
        const line = (pts, col, al, w, fade) => { for (let i = 0; i < pts.length - 1; i++) { g.strokeStyle = rgba(col, al * Math.pow(fade, i)); g.lineWidth = w; g.beginPath(); g.moveTo(pts[i][0], pts[i][1]); g.lineTo(pts[i + 1][0], pts[i + 1][1]); g.stroke(); } };
        const main = innerBeams(s), warm = innerBeams(s, Math.max(IN_MIN, IN_BOUNCES - 2), IN_N - IN_DISP), cool = innerBeams(s, Math.max(IN_MIN, IN_BOUNCES - 2), IN_N + IN_DISP);
        const sk = G.wave === 'surge' ? SURGE_SPLIT : 1;   // Level Designer (Dec 20): during a surge the split rays drop back so the rainbow's lines stay neat
        line(warm, '#FD80C3', .3 * on * cq * sk, 1, .84); line(cool, '#7FE3FF', .3 * on * cq * sk, 1, .84);   // the split: a little less bent, a little more bent
        // Dot (P1): fine ice lines with a faint shape-colour underlay; fades slowly so all the bounces stay visible
        line(main, s.col, .24 * cq, 2.6, .9); line(main, '#BFF3FF', .5 * on, CALM() ? 1 : 1.25, .9);
        for (let i = 1; i < main.length - 1; i++) glowDot(main[i][0], main[i][1], CALM() ? 1.1 : 1.7, '#BFF3FF', .6 * cq * Math.pow(.9, i));   // small ice flares where the light strikes the inner walls
        glowDot(main[0][0], main[0][1], (CALM() ? 1.6 : 2.4) + k, '#FFF4EA', .8 * cq);   // where it got in
        }
        g.restore(); }
      // burning a hole: 3 phases of sparks (embers, hot sparks, white-hot shower)
      if (s.burn) { const b = s.burn, x = s.x + b.x, y = s.y + b.y, ph = b.p < 1 / 3 ? 1 : b.p < 2 / 3 ? 2 : 3, fl = .75 + .25 * Math.sin(t * (ph === 3 ? 60 : 30));
        const sp = (n, sp0, cols) => { for (let j = 0; j < n; j++) { const a = Math.random() * 7, v = sp0 * (.4 + Math.random()); T.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - sp0 * .3, t0: t, c: cols[j % cols.length] }); } };
        if (ph === 1) { glowDot(x, y, 6 * fl, '#FF9F1C', .7); if (Math.random() < .35) sp(1, 40, ['#FF9F1C']); }
        else if (ph === 2) { glowDot(x, y, 10 * fl, '#FF5A1F', .85); glowDot(x, y, 4, '#FFE14D', .9); sp(Math.random() < .5 ? 2 : 1, 110, ['#FF5A1F', '#FFE14D']); }
        else { glowDot(x, y, 15 * fl, '#FFE14D', .9); glowDot(x, y, 6, '#FFFFFF', 1); sp(3, 190, ['#FFFFFF', '#FFE14D', '#FFB347']);
          g.strokeStyle = rgba('#FFFFFF', .8); g.lineWidth = 2; g.beginPath(); g.arc(x, y, 22 * (1 - (b.p - 2 / 3) * 3) + 6, 0, 7); g.stroke(); }   // a ring closes in as it's about to break through
      } }
  }
  function gClear(s, t) { if (sprawlOn() && (s.swE || 0) > .02) (G.swGhost || (G.swGhost = [])).push({ x: s.x, y: s.y, R: s.R, e: s.swE, seed: s.seed || 0, t0: performance.now() / 1000, hue: s.x < cannon().x ? 275 : 320 });   // Sprawl: its space closes with a ploop
    recPush(['c', r3(t), G.world || 0, s.lvl || 0]);
    G.cleared++; G.score += 5; G.clearLog.push(Math.max(0, G.chord)); G.zone = Math.max(ZONE_MIN, G.zone - ZONE_CLEAR);
    // flourish: the whole chord, quickly, upward
    runSparkle(t, G.clrKind); duck(t, .3);   // Dec 20: light highs that grow through a run of clears
    if (!T.muted && t - (G.flourishAt || -9) > .25) { G.flourishAt = t; relMul = susRel(); s.notes.forEach((m, i) => voice(s.sound, m + 12 - gBend(s), t + .02 + i * .05, susLen())); relMul = 1; }   // one flourish at a time (several clearing together made a loud stab)
    if (LASER) clearFx(s, t); else burst(s.x, s.y, s.col, t, 40); if (OPT.vibrate && navigator.vibrate) try { navigator.vibrate(12); } catch (e) {} for (const b of T.balls) if (b.inside === s) { b.inside = null; b.note = -1; b.t0 = t - BALL_LIFE + .4; }
    G.stacks = G.stacks.filter((x) => x !== s); s.cleared = true;
    if (s.bh) holeCleared(s, t);
    if (s.group) sweetCheck(s.group, t);
    if (G.cleared % 5 === 0) gBoost(G_BOOST);   // Phill: fast fire every 5 clears
    gHud();
  }

  // ======================================================================
  // SWEET SPOTS v2 (Phill's answers, Dec 6): a purple zone shows on the rail first. Once you're in it (or after ZONE_FORCE s
  // anyway) a group of 2-5 shapes slides in from the top. Their openings can face any way. While you hold the zone, circles show
  // every bank shot that works right now from where the cannon is: off a side wall, or off the outside of another group shape,
  // into an opening. Everything falls together, so the shots are re-solved live and the circles ride along with the cascade.
  // Some shots chain: clear the first shape and the same line runs on into another one. Clear the group = 10 s of turbo fire.
  // ======================================================================
  const SW_TOL = 16, SPOT_DELAY = 2.5, ZONE_LEAD = 4, ZONE_FORCE = 6;
  function absSegs(o, inflate) {   // a shape's walls in screen space, pushed outward by `inflate` (the ball's radius) so rays match real bounces
    return o.segs.map(([P, Q]) => { const ex = Q[0] - P[0], ey = Q[1] - P[1], L = Math.hypot(ex, ey); let nx = ey / L, ny = -ex / L;
      const mx = (P[0] + Q[0]) / 2, my = (P[1] + Q[1]) / 2;
      if (o.wind) { nx *= o.wind; ny *= o.wind; } else if (nx * mx + ny * my < 0) { nx = -nx; ny = -ny; }   // concave shapes (L, U...) use their winding
      const ux = ex / L * inflate * 2.5, uy = ey / L * inflate * 2.5;   // also stretched past the corners, so no ray slips through a corner gap
      return [o.x + P[0] + nx * inflate - ux, o.y + P[1] + ny * inflate - uy, o.x + Q[0] + nx * inflate + ux, o.y + Q[1] + ny * inflate + uy, nx, ny, o]; });
  }
  function rayHit(px, py, dx, dy, segs, maxT) { let best = null; for (const s of segs) { const h = raySeg(px, py, dx, dy, s); if (h && h.t < (best ? best.t : maxT)) { best = h; best.seg = s; } } return best; }
  // the shots that work right now. c = cannon, targets = shapes to land in, surf = shapes whose outsides can be banked off,
  // all = everything that can block. Works on any list of shape-like objects (real stacks or a layout being designed).
  function bankShots(c, targets, surf, all) {
    const shots = [], top = 24, floor = H - stripH() - 10;
    const block = all.flatMap((o) => absSegs(o, BALL_R + 1));
    const surfaces = [{ a: [4, top], b: [4, floor], n: [1, 0], o: null }, { a: [W - 4, top], b: [W - 4, floor], n: [-1, 0], o: null }, { a: [4, CEIL()], b: [W - 4, CEIL()], n: [0, 1], o: null }];
    for (const o of surf) for (const sg of absSegs(o, BALL_R)) { const L = Math.hypot(sg[2] - sg[0], sg[3] - sg[1]); if (L < 26) continue;
      const k = 8 / L; surfaces.push({ a: [sg[0] + (sg[2] - sg[0]) * k, sg[1] + (sg[3] - sg[1]) * k], b: [sg[2] - (sg[2] - sg[0]) * k, sg[3] - (sg[3] - sg[1]) * k], n: [sg[4], sg[5]], o }); }
    for (const T of targets) {
      const D = T.bh ? [T.x, T.y] : [T.x + T.dc[0], T.y + T.dc[1]], nOut = T.doorN; if (D[1] < top + 10) continue;
      for (const sf of surfaces) {
        if (sf.o === T) continue;
        const sideC = (c.x - sf.a[0]) * sf.n[0] + (c.y - sf.a[1]) * sf.n[1], sideD = (D[0] - sf.a[0]) * sf.n[0] + (D[1] - sf.a[1]) * sf.n[1];
        if (sideC <= 2 || sideD <= 2) continue;                                    // both must be on the bouncing side
        const Dm = [D[0] - 2 * sideD * sf.n[0], D[1] - 2 * sideD * sf.n[1]];      // the opening's mirror image
        let ux = Dm[0] - c.x, uy = Dm[1] - c.y; const ul = Math.hypot(ux, uy); ux /= ul; uy /= ul; if (uy > -.12) continue;
        const h = raySeg(c.x, c.y, ux, uy, [sf.a[0], sf.a[1], sf.b[0], sf.b[1]]); if (!h) continue;
        const S = [c.x + ux * h.t, c.y + uy * h.t]; let rx = D[0] - S[0], ry = D[1] - S[1]; const rl = Math.hypot(rx, ry); rx /= rl; ry /= rl;
        if (!T.bh && rx * nOut[0] + ry * nOut[1] > -.4) continue;                          // must come in through the opening, not along it
        const nearS = (sg) => sf.o && sg[6] === sf.o && Math.abs((sg[0] - sf.a[0]) * sf.n[0] + (sg[1] - sf.a[1]) * sf.n[1]) < 3;
        if (rayHit(c.x, c.y, ux, uy, block.filter((sg) => !(sf.o && sg[6] === sf.o)), h.t - 1)) continue;   // leg 1 clear
        if (sf.o && rayHit(c.x, c.y, ux, uy, absSegs(sf.o, BALL_R).filter((sg) => !nearS(sg)), h.t - 1)) continue;
        if (rayHit(S[0], S[1], rx, ry, block.filter((sg) => !nearS(sg)), T.bh ? rl - T.R * .8 : rl - 2)) continue;                 // leg 2 clear (through the opening)
        shots.push({ T, S, u: [ux, uy], r: [rx, ry], D, wall: !sf.o, surf: sf.o });
      }
      // two bounces off the screen edges (side wall then ceiling, or ceiling then side wall): the tricky ones
      const edges = surfaces.filter((sf) => !sf.o), mir = (P, sf) => { const d = (P[0] - sf.a[0]) * sf.n[0] + (P[1] - sf.a[1]) * sf.n[1]; return [P[0] - 2 * d * sf.n[0], P[1] - 2 * d * sf.n[1]]; };
      for (const A of edges) for (const B of edges) { if (A === B || (A.n[1] === 0 && B.n[1] === 0)) continue;
        const D1 = mir(D, B), D2 = mir(D1, A); let ux = D2[0] - c.x, uy = D2[1] - c.y; const ul = Math.hypot(ux, uy); ux /= ul; uy /= ul; if (uy > -.12) continue;
        const h1 = raySeg(c.x, c.y, ux, uy, [A.a[0], A.a[1], A.b[0], A.b[1]]); if (!h1) continue; const S = [c.x + ux * h1.t, c.y + uy * h1.t];
        let vx = D1[0] - S[0], vy = D1[1] - S[1]; const vl = Math.hypot(vx, vy); vx /= vl; vy /= vl;
        const h2 = raySeg(S[0], S[1], vx, vy, [B.a[0], B.a[1], B.b[0], B.b[1]]); if (!h2) continue; const S2 = [S[0] + vx * h2.t, S[1] + vy * h2.t];
        let rx = D[0] - S2[0], ry = D[1] - S2[1]; const rl = Math.hypot(rx, ry); rx /= rl; ry /= rl;
        if (!T.bh && rx * nOut[0] + ry * nOut[1] > -.4) continue;
        if (rayHit(c.x, c.y, ux, uy, block, h1.t - 1) || rayHit(S[0], S[1], vx, vy, block, h2.t - 1) || rayHit(S2[0], S2[1], rx, ry, block, T.bh ? rl - T.R * .8 : rl - 2)) continue;
        shots.push({ T, S, S2, u: [ux, uy], r: [rx, ry], D, wall: true, surf: null, two: true });
      }
    }
    // keep it readable: at most 2 per target, and no two circles on top of each other
    // how many shapes each shot can clear: after its shape goes, the same line runs on (banking off side walls) into the next opening?
    for (const s of shots) { let n = 1, px = s.D[0], py = s.D[1], dx = s.r[0], dy = s.r[1]; const gone = [s.T];
      for (let k = 0; k < 4; k++) {
        const segs = all.filter((o) => !gone.includes(o)).flatMap((o) => absSegs(o, BALL_R + 1)).concat([[4, 0, 4, H], [W - 4, 0, W - 4, H]]);
        const hs = rayHit(px, py, dx, dy, segs, 2000), doors = targets.filter((o) => !gone.includes(o)).map((o) => ({ o, h: raySeg(px, py, dx, dy, [o.x + o.doorSeg[0][0], o.y + o.doorSeg[0][1], o.x + o.doorSeg[1][0], o.y + o.doorSeg[1][1]]) })).filter((d) => d.h && (!hs || d.h.t < hs.t) && dx * d.o.doorN[0] + dy * d.o.doorN[1] < -.3).sort((a, b) => a.h.t - b.h.t);
        if (doors.length) { const d = doors[0]; n++; gone.push(d.o); px += dx * d.h.t; py += dy * d.h.t; continue; }
        if (hs && hs.seg.length === 4) { px += dx * hs.t; py += dy * hs.t; dx = -dx; continue; }   // a side wall: bank and carry on
        break; }
      s.clears = n; }
    const out = []; for (const s of shots.sort((a, b) => b.clears - a.clears || a.S[1] - b.S[1])) {
      if (out.length >= 4) break; if (out.filter((o) => o.T === s.T).length >= 2) continue; if (out.some((o) => Math.hypot(o.S[0] - s.S[0], o.S[1] - s.S[1]) < 26)) continue; out.push(s); }
    return out;
  }
  // real aim for a shot: seen from the falling shapes a ball moves at v·aim − (0, fall), so the barrel leads a little
  // HELPER TARGETS THAT GUARANTEE A HIT (Phill, Dec 6): trace the real flight. The shapes (and the hole) keep falling while the ball
  // flies, the screen edges don't, so work in the shapes' falling frame: side walls are unchanged, the ceiling and floor move, and
  // a bounce off anything flips the ball's real velocity. Returns the first bounce point (where it really happens) or null for a miss.
  const LASER_BOUNCES = 30;
  function prismFan(rec, world, blueIn) {   // the rainbow: PRISM_RAYS rays spread round the light's direction, leaving from the far side of the crystal
    const o = blueIn ? blueIn.o : rec.prism.o, [dx, dy] = blueIn ? blueIn.dir : rec.prism.dir, base = Math.atan2(dy, dx), entry = blueIn ? blueIn.entry : rec.pts[rec.pts.length - 1];
    const nR = blueIn ? BLUE_RAYS : rec.prism.rays, fan = blueIn ? BLUE_FAN : PRISM_FAN * (nR === PRISM_RAYS ? 1 : .55), mid = (nR - 1) / 2;
    let blueHit = null;
    for (let i = 0; i < nR; i++) {
      const a = base + (i / (nR - 1) - .5) * fan, ux = Math.cos(a), uy = Math.sin(a), sx = o.x + ux * o.R * .75, sy = o.y + uy * o.R * .75;
      let best = 2000, hit = null;
      for (const sg of world.segs) { if (sg[6] === o) continue; const h = raySeg(sx, sy, ux, uy, sg); if (h && h.t < best) { best = h.t; hit = sg[6]; } }
      if (ux < 0) { const tw = (0 - sx) / ux; if (tw < best) { best = tw; hit = null; } } else if (ux > 0) { const tw = (W - sx) / ux; if (tw < best) { best = tw; hit = null; } }
      if (uy < 0) { const tw = (0 - sy) / uy; if (tw < best) { best = tw; hit = null; } } else if (uy > 0) { const tw = (H - sy) / uy; if (tw < best) { best = tw; hit = null; } }
      rec.fan.push({ entry, x1: sx, y1: sy, x2: sx + ux * best, y2: sy + uy * best, col: RAINBOW[Math.round(i * (RAINBOW.length - 1) / Math.max(1, nR - 1))], hit, blue: !!blueIn });
      // a clear prism's ray landing on a blue diamond: remember the ray nearest the middle of the fan
      if (!blueIn && hit && hit.blue && (!blueHit || Math.abs(i - mid) < blueHit.d)) blueHit = { o: hit, dir: [ux, uy], entry: [sx + ux * best, sy + uy * best], d: Math.abs(i - mid) };
    }
    if (blueHit) { rec.blue = blueHit.o; prismFan(rec, world, blueHit); }
  }
  // CHECKERBOARD (Phill, Dec 8): in the main game it's part of LEVEL 2 (ckLive). checker.html (window.SF_CHECKER) is the barriers-only test page.
  // When the laser's bounces cross each other and make a grid of diamond/square cells, every cell fills with its own random colour,
  // faded and far away at first. Keep the grid up and the colours get brighter (G.ck 0 -> 1 over CK_RISE s); at full brightness a
  // COLOUR BLAST clears every shape on screen. Losing the grid lets the colours fade back down.
  const CHECKER = !!window.SF_CHECKER, ckLive = () => CHECKER || (LASER && (G.camp ? G.world >= 8 : G.level === 2)), CK_MIN = 1, CK_RISE = 3, MIRROR_TOL = 5 * Math.PI / 180;
  let REAL_MIRROR = true;   // Phill (Dec 8): accurate physics. Lines reflect like real mirrors; false = the old 45-degree snap
  let ckFrame = -9;
  // Phill (Dec 8): ONLY the barriers make the grid. Only the beam from its first barrier bounce onward counts (rec.snapAt).
  function ckSegs() { const sp = sightPath(), P = (sp && sp.pts) || [], out = [];
    if (!sp || sp.snapAt == null) return out;
    if (REAL_MIRROR && P[sp.snapAt + 1]) {   // real mirrors: the grid only lights when the light leaves the line within MIRROR_TOL of 45 degrees
      const [x1, y1] = P[sp.snapAt], [x2, y2] = P[sp.snapAt + 1], a = Math.atan2(Math.abs(y2 - y1), Math.abs(x2 - x1)); if (Math.abs(a - Math.PI / 4) > MIRROR_TOL) return out; }
    for (let i = sp.snapAt; i < P.length - 1; i++) { const [x1, y1] = P[i], [x2, y2] = P[i + 1]; if (Math.hypot(x2 - x1, y2 - y1) > 12) out.push([x1, y1, x2, y2]); }
    out.push(null); return out; }
  function ckCross(sg) { let n = 0;   // crossings between beams that aren't neighbours along the path
    for (let i = 0; i < sg.length; i++) for (let j = i + 2; j < sg.length; j++) { if (!sg[i] || !sg[j]) continue; const [a, b, c, d] = sg[i], [e, f, g2, h] = sg[j];
      const den = (c - a) * (h - f) - (d - b) * (g2 - e); if (Math.abs(den) < 1e-6) continue;
      const u = ((e - a) * (h - f) - (f - b) * (g2 - e)) / den, v = ((e - a) * (d - b) - (f - b) * (c - a)) / den; if (u > 0 && u < 1 && v > 0 && v < 1) n++; }
    return n; }
  function checkerStep(dt, t) {
    if (!ckLive() || !G.on || G.over) { G.ck = 0; G.ckOn = false; return; }
    const n = ckCross(ckSegs()); G.ckOn = n >= CK_MIN;
    G.ck = G.ckOn ? Math.min(1, (G.ck || 0) + dt / CK_RISE * (1 + Math.min(1, (n - CK_MIN) * .1))) : Math.max(0, (G.ck || 0) - dt / 2.5);
    if (G.ck >= 1) colorBlast(t);
  }
  // COLOUR BLAST SOUND (Phill, Dec 8: a cool sound in line with the game): a noise riser sweeps up into a big upward strum of the
  // current chord over three octaves (detuned saws + triangle, like the prism pads), a deep sub drop on the root, and a long reverb tail.
  function blastSound(t) {
    if (!ctx || T.muted) return; const ch = GPROG[Math.max(0, G.chord)] || GPROG[0], root = 48 + ch.root - (ch.root > 6 ? 12 : 0), hit = t + .32;
    { const len = Math.floor(ctx.sampleRate * .45), nb = ctx.createBuffer(1, len, ctx.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const nz = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), ng = ctx.createGain(); nz.buffer = nb; bp.type = 'bandpass'; bp.Q.value = 2.5;
      bp.frequency.setValueAtTime(300, t); bp.frequency.exponentialRampToValueAtTime(7000, hit); ng.gain.setValueAtTime(0, t); ng.gain.linearRampToValueAtTime(.12, hit - .02); ng.gain.linearRampToValueAtTime(0, hit + .05);
      nz.connect(bp); bp.connect(ng); ng.connect(master); const w = ctx.createGain(); w.gain.value = .5; ng.connect(w); w.connect(melVerb()); nz.start(t); nz.stop(hit + .1); }
    const notes = []; for (let o = 0; o < 3; o++) for (const iv of ch.iv) notes.push(root + 12 + o * 12 + iv); notes.push(root + 48);
    notes.forEach((m, i) => { const at = hit + i * .028, out = ctx.createGain(), lp = ctx.createBiquadFilter(), wet = ctx.createGain(), lvl = .045 * (1 - i / notes.length * .5);
      lp.type = 'lowpass'; lp.frequency.setValueAtTime(5200, at); lp.frequency.exponentialRampToValueAtTime(900, at + 2.4);
      out.gain.setValueAtTime(0, at); out.gain.linearRampToValueAtTime(lvl, at + .01); out.gain.exponentialRampToValueAtTime(.0005, at + 2.8);
      for (const [type, det] of [['sawtooth', -9], ['sawtooth', 9], ['triangle', 0]]) { const o = ctx.createOscillator(); setWave(o, type); o.frequency.value = hz(m); o.detune.value = det; o.connect(lp); o.start(at); o.stop(at + 3); }
      lp.connect(out); out.connect(wideOut()); out.connect(wet); wet.gain.value = .7; wet.connect(melVerb()); });
    { const o = ctx.createOscillator(), og = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(hz(root), hit); o.frequency.exponentialRampToValueAtTime(hz(root - 12), hit + .9);
      og.gain.setValueAtTime(0, hit); og.gain.linearRampToValueAtTime(.3, hit + .01); og.gain.exponentialRampToValueAtTime(.0005, hit + 1.4); o.connect(og); og.connect(master); o.start(hit); o.stop(hit + 1.5); }
  }
  function colorBlast(t) {
    blastSound(t);
    G.ck = 0; G.blastAt = t; G.blastCells = ckCells();
    for (const s of [...G.stacks]) { if (!clearable(s) || s.bh || s.y + s.R < 0) continue; burst(s.x, s.y, `hsl(${Math.random() * 360},95%,62%)`, t, 18); gClear(s, t); }
    for (const s of [...G.stacks]) { if (!s.barrier || s.y + s.R < 0) continue;   // Phill (Dec 8): the barriers on screen go too, in rainbow bursts along their length
      for (const [P, Q] of s.segs) for (let u = 0; u <= 1; u += .25) burst(s.x + P[0] + (Q[0] - P[0]) * u, s.y + P[1] + (Q[1] - P[1]) * u, `hsl(${(u * 300 + t * 200) % 360},100%,62%)`, t, 10);
      G.stacks = G.stacks.filter((x) => x !== s); s.cleared = true; }
    G.sightCache = null;
  }
  // Cells as real polygons (Phill, Dec 8: smooth edges, not pixels). Start with the play area and cut it along each beam;
  // a beam only cuts a cell it (mostly) crosses, so cut-off beam ends don't slice cells into stripes.
  function ckCells() {
    const all = ckSegs(), cut = all.indexOf(null);
    const sg = all.filter((q, i) => q && i !== cut - 1 && Math.hypot(q[2] - q[0], q[3] - q[1]) >= 40);
    const bot = H - stripH(); let cells = [{ v: [[0, 0], [W, 0], [W, bot], [0, bot]], key: 1 }];
    for (let si = 0; si < sg.length; si++) { const [x1, y1, x2, y2] = sg[si], ex = x2 - x1, ey = y2 - y1, L = Math.hypot(ex, ey), nx = -ey / L, ny = ex / L, next = [];
      for (const c of cells) { const d = c.v.map(([x, y]) => (x - x1) * nx + (y - y1) * ny); if (!d.some((q) => q > .5) || !d.some((q) => q < -.5)) { next.push(c); continue; }
        const A = [], B = [], chord = [];
        for (let i = 0; i < c.v.length; i++) { const j = (i + 1) % c.v.length, P = c.v[i], Q = c.v[j];
          (d[i] >= 0 ? A : B).push(P);
          if ((d[i] >= 0) !== (d[j] >= 0)) { const u = d[i] / (d[i] - d[j]), X = [P[0] + (Q[0] - P[0]) * u, P[1] + (Q[1] - P[1]) * u]; A.push(X); B.push(X); chord.push(X); } }
        if (chord.length !== 2) { next.push(c); continue; }
        const tp = chord.map(([x, y]) => ((x - x1) * ex + (y - y1) * ey) / (L * L)), lo = Math.max(0, Math.min(...tp)), hi = Math.min(1, Math.max(...tp)), span = Math.abs(tp[1] - tp[0]);
        if (span < 1e-6 || (hi - lo) / span < .6) { next.push(c); continue; }   // the beam covers too little of this cell to cut it
        next.push({ v: A, key: (c.key * 31 + si * 2 + 1) >>> 0 }, { v: B, key: (c.key * 31 + si * 2 + 2) >>> 0 }); }
      cells = next; }
    // only closed cells: a beam above and below the cell's middle
    return cells.filter((c) => { const cx = c.v.reduce((a, p) => a + p[0], 0) / c.v.length, cy = c.v.reduce((a, p) => a + p[1], 0) / c.v.length; let up = 0, dn = 0;
      for (const [x1, y1, x2, y2] of sg) { if ((cx < x1) === (cx < x2)) continue; const yy = y1 + (y2 - y1) * (cx - x1) / (x2 - x1); if (yy < cy) up++; else dn++; }
      return up && dn; }).map((c) => ({ v: c.v, col: `hsl(${(Math.imul(c.key, 2654435761) >>> 0) % 360},90%,58%)` }));
  }
  function ckFill(cells) { for (const c of cells) { g.fillStyle = c.col; g.beginPath(); c.v.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill(); } }
  function drawChecker(t) {
    if (!ckLive()) return;
    const bl = Math.max(0, 1 - (t - (G.blastAt || -9)) / .9);
    if (bl > 0 && G.blastCells) { g.save(); g.globalAlpha = bl; ckFill(G.blastCells); g.fillStyle = rgba('#FFFFFF', bl * .35); g.fillRect(0, 0, W, H); g.restore(); }
    if (!G.ckOn && !(G.ck > 0)) return;
    if (G.frameNo - ckFrame >= 2 || !G.ckCells) { ckFrame = G.frameNo; G.ckCells = ckCells(); }   // recut every other frame
    const k = G.ck || 0; g.save(); g.globalAlpha = (G.ckOn ? 1 : .6) * (.08 + .55 * Math.pow(k, 1.1));   // Phill (Dec 8): dimmer in the background; stays dim longer, brightens near the blast
    g.filter = k < .95 ? `blur(${(1 - k) * 2.5}px) saturate(${.35 + .85 * k}) brightness(${.6 + .4 * k})` : 'none';   // far away (soft, dull) -> close (sharp, vivid)
    ckFill(G.ckCells); g.restore();
  }
  function prismStep(dt, t) {   // shapes held in the rainbow light clear after PRISM_SEC seconds of sustained touching
    const sp = G.on && !G.over ? sightPath() : null, lit = new Set(sp ? sp.fan.map((f) => f.hit).filter((o) => o && !o.solid && !o.bh) : []);
    const blueLit = new Set(sp ? sp.fan.filter((f) => f.blue).map((f) => f.hit) : []);   // Phill (Dec 8): blue diamond light clears shapes faster
    for (const s of [...G.stacks]) { if (s.solid || s.bh) continue;
      s.litOn = lit.has(s); if (s.litOn) { s.lit = (s.lit || 0) + dt * (blueLit.has(s) ? BLUE_CLEAR_X : 1); if (s.lit >= PRISM_SEC) { s.lit = 0; G.clrKind = 'diamond'; gClear(s, t); G.clrKind = null; } } else s.lit = Math.max(0, (s.lit || 0) - dt * 3); }
    // diamond timers: count down only while activated; at zero the diamond shatters
    const act = []; if (sp && sp.prism && sp.fan.length) act.push(sp.prism.o); if (sp && sp.blue) act.push(sp.blue);
    for (const o of act) { if (o.life == null) continue; o.life -= dt; if (o.life <= 0) { burst(o.x, o.y, o.blue ? '#3D9BFF' : '#BFF3FF', t, 22); G.stacks = G.stacks.filter((x) => x !== o); o.cleared = true; G.sightCache = null; } }
    // a little hold so a beam flickering on an edge doesn't restart the chord (that was the harsh stab)
    if (sp && sp.fan.length > 0 && G.stacks.includes(sp.prism && sp.prism.o)) G.prOnAt = t; if (sp && sp.blue && G.stacks.includes(sp.blue)) G.blueOnAt = t;
    const prOn = t - (G.prOnAt || -9) < .35, blueOn = t - (G.blueOnAt || -9) < .35;
    rubPadStep(t);
    pullPadStep(pullOn() && sp && sp.pull ? sp.pull : 0, t); if (pullOn() && sp && sp.pullAim != null && G.on && !G.paused && !wfThumbBusy()) { const da = Math.atan2(Math.sin(sp.pullAim - aimAng), Math.cos(sp.pullAim - aimAng)); setAimAng(aimAng + da * Math.min(1, dt * PULL_AIM_RATE)); wfMagnetPost(); }   // Phill: the pull also nudges the barrel toward the opening
    prismPadStep(prOn, t); if (prPad) prPad.out.gain.setTargetAtTime(blueOn ? PR_GAIN * .4 : PR_GAIN, t, .3);   // the clear prism steps back while the blue one sings
    bluePadStep(blueOn, t);
  }
  // the prism's chord: big detuned saws, wide voicing of the current chord, lots of reverb; glides when the chord changes
  const hold = (prm, t) => { if (prm.cancelAndHoldAtTime) prm.cancelAndHoldAtTime(t); else { const v = prm.value; prm.cancelScheduledValues(t); prm.setValueAtTime(v, t); } };   // no jump when a chord lets go
  let prPad = null; const PR_GAIN = .018, BLUE_GAIN = .04;
  function prismNotes() { const ch = GPROG[Math.max(0, G.chord)], r = 48 + ch.root - (ch.root > 6 ? 12 : 0); return [r, r + 7, r + 12, r + 12 + ch.iv[1], r + 12 + ch.iv[3], r + 24 + ch.iv[2]]; }
  function prismPadStep(on, t) {
    if (!ctx || T.muted || G.paused) on = false;
    if (!on) { if (prPad) { const p = prPad; prPad = null; hold(p.out.gain, t); p.out.gain.setTargetAtTime(0, t, .35); for (const o of p.oscs) o.stop(t + 3); } return; }
    const notes = prismNotes();
    if (!prPad) {
      const out = ctx.createGain(), lp = ctx.createBiquadFilter(), wet = ctx.createGain(); lp.type = 'lowpass'; lp.frequency.value = 1900; lp.Q.value = .5; lp.connect(out); out.connect(padOut());   // Phill: it was a harsh loud stab (24 saws summed); now much quieter and softer
      wet.gain.value = .75; out.connect(wet); wet.connect(bhVerb());
      out.gain.setValueAtTime(0, t); out.gain.setTargetAtTime(PR_GAIN, t, .4);
      const oscs = notes.flatMap((m) => [-14, -5, 5, 14].map((dt) => { const o = ctx.createOscillator(); setWave(o, 'sawtooth'); o.detune.value = dt; o.frequency.value = hz(m); o.connect(lp); o.start(t); return o; }));
      const sub = ctx.createOscillator(), sg = ctx.createGain(); sub.frequency.value = hz(notes[0] - 12); sg.gain.value = 1.6; sub.connect(sg); sg.connect(lp); sub.start(t); oscs.push(sub);   // Dec 20: a warm sub under the chord
      prPad = { out, oscs, sub, key: notes.join() }; return; }
    if (prPad.key !== notes.join()) { prPad.key = notes.join(); notes.forEach((m, i) => { for (let k = 0; k < 4; k++) prPad.oscs[i * 4 + k].frequency.setTargetAtTime(hz(m), t, .25); }); prPad.sub.frequency.setTargetAtTime(hz(notes[0] - 12), t, .25); }   // slide into the new chord
  }
  // the blue diamond's chord: extended voicings that fit the progression, additive harmonics (saw + sine partials) for a more
  // pronounced, singing tone, a brighter filter with a slow shimmer, lots of reverb. Glides when the chord changes.
  const BLUE_EXT = { Cmaj7: [0, 7, 11, 14, 16, 21], Am7: [0, 7, 10, 14, 15, 17], Fmaj7: [0, 7, 11, 14, 16, 18], G6: [0, 7, 10, 14, 16, 21], Dm7: [0, 7, 10, 14, 15, 17], Em7: [0, 7, 10, 15, 17, 19] };
  let bluePad = null;
  // the same kind of voicing worked out from the scale in use (root, 5th, 7th, then 9th, 3rd and 13th an octave up), for any world's chords
  function scaleExt(ch) { const inS = (iv) => SCALE.includes((ch.root + iv) % 12), pick = (a) => a.find(inS);
    const nine = pick([2, 1, 3]), thirteen = pick([9, 8, 10]); return [0, ch.iv[2], ch.iv[3], nine != null ? 12 + nine : 12 + ch.iv[2], 12 + ch.iv[1], thirteen != null ? 12 + thirteen : 24]; }
  function blueNotes() { const ch = GPROG[Math.max(0, G.chord)], r = 48 + ch.root - (ch.root > 6 ? 12 : 0); return ((G.camp ? scaleExt(ch) : BLUE_EXT[ch.name]) || [0, 7, 11, 14, 16, 21]).map((iv, i) => r + iv + (i ? 12 : 0)); }
  function bluePadStep(on, t) {
    if (!ctx || T.muted || G.paused || !G.on) on = false;
    if (!on) { if (bluePad) { const p = bluePad; bluePad = null; hold(p.out.gain, t); p.out.gain.setTargetAtTime(0, t, .4); for (const o of p.oscs) o.o.stop(t + 3); p.lfo.stop(t + 3); if (p.lfo.vib) p.lfo.vib.stop(t + 3); } return; }
    const notes = blueNotes();
    if (!bluePad) {
      // Phill (9:37 PM): soothing but brighter than the clear prism, nuanced in-key chords, gentle vibrato, lots of reverb
      const out = ctx.createGain(), lp = ctx.createBiquadFilter(), wet = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain(), vib = ctx.createOscillator(), vg = ctx.createGain();
      lp.type = 'lowpass'; lp.frequency.value = 4200; lp.Q.value = .4; lfo.frequency.value = .25; lg.gain.value = 900; lfo.connect(lg); lg.connect(lp.frequency); lfo.start(t);
      vib.frequency.value = 5.2; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(20, t + .8); vib.connect(vg); vib.start(t);   // vibrato eases in, +-12 cents
      lp.connect(out); out.connect(padOut()); wet.gain.value = 1.4; out.connect(wet); wet.connect(bhVerb());
      out.gain.setValueAtTime(0, t); out.gain.setTargetAtTime(BLUE_GAIN, t, .35);   // swells in
      // Phill: tremolo you can hear: the level pulses at the vibrato's rate (about 35% deep)
      const trem = ctx.createGain(), tg = ctx.createGain(); trem.gain.value = .75; tg.gain.value = .25; vib.connect(tg); tg.connect(trem.gain); lp.disconnect(); lp.connect(trem); trem.connect(out);
      const oscs = []; notes.forEach((m, i) => { for (const [mul, type, det, g0] of [[1, 'sawtooth', -10, .45], [1, 'sawtooth', 10, .45], [1, 'triangle', 0, .6], [2, 'sine', 4, .25]]) {
        const o = ctx.createOscillator(), og = ctx.createGain(); setWave(o, type); o.detune.value = det; vg.connect(o.detune); o.frequency.value = hz(m) * mul; og.gain.value = g0 / (1 + i * .15); o.connect(og); og.connect(lp); o.start(t); oscs.push({ o, i, mul }); } });
      { const sub = ctx.createOscillator(), sg = ctx.createGain(); sub.frequency.value = hz(notes[0] - 12); sg.gain.value = .9; sub.connect(sg); sg.connect(lp); sub.start(t); oscs.push({ o: sub, i: 0, mul: .5 }); }   // Dec 20: a warm sub
      lfo.vib = vib;
      bluePad = { out, oscs, lfo, key: notes.join() }; return; }
    if (bluePad.key !== notes.join()) { bluePad.key = notes.join(); for (const p of bluePad.oscs) p.o.frequency.setTargetAtTime(hz(notes[p.i]) * p.mul, t, .25); }
  }
  // DUO 4 pull (Phill, Dec 11): the mouth of every opening catches light like the black hole's gap does (that mouth reaches a cluster-ring
  // thickness, CL_R, past the gap, so here it reaches PULL_EXTRA px past the opening's half-width, in front of it) and bends it into the middle.
  // Phill (Dec 11, global rule for new joysticks): the aim magnet is 40% stronger (PULL_AIM_RATE 4 -> 5.6).
  // Shape corners push passing light away at half the pull's strength (Phill): within REP_W = half the pull's reach, curving up to REP_A
  // away (about half the sideways shift the pull gives). Light only: the repel never moves the barrel (only the pull does). While the main beam is pulled, a warm pad in the
  // current chord swells: the closer the straight line would have passed to the opening's centre, the louder and brighter (still subtle).
  const PULL_AIM_RATE = 5.6, PULL_EXTRA = 30, REP_W = PULL_EXTRA / 2, REP_A = .16, PULL_GAIN = .055; let pullPad = null;
  // Phill (Dec 20): "remove the magnetic pull/blackhole suck effect to the falling shapes. Only the black hole boss has that." SHAPE_PULL off
  // turns off the opening pull, the corner repel, the barrel magnet, the pull pad and the specks streaming into openings. The black hole
  // still bends light into its mouth (that runs on its own, not on pullOn). solidLook keeps the beam's look the same as before.
  const SHAPE_PULL = false;
  const solidLook = () => (aimMode === 'blocksDuo4' || aimMode === 'sprawl' || aimMode === 'bankDuo' || WF_SET.has(aimMode)) && foldMode();
  // Phill (Dec 20, card "Off, keep assist as option"): the pull is off by default, but the Aim assist checkbox (off by default) brings back the
  // opening pull, corner repel, barrel magnet, pull pad and specks for every pull joystick, Glide included.
  const pullOn = () => solidLook() && aimAssist;   // SHAPE_PULL (false) is now just the default: aimAssist starts off
  function pullPadStep(lv, t) {
    if (!ctx || T.muted || G.paused || !G.on) lv = 0;
    if (!lv) { if (pullPad) { const p = pullPad; if (!p.off) { p.off = true; hold(p.out.gain, t); p.out.gain.setTargetAtTime(0, t, .5); p.stopAt = t + 3; } if (t > p.stopAt) { for (const o of p.oscs) o.o.stop(); pullPad = null; } } return; }
    const ch = GPROG[Math.max(0, G.chord)], r = 48 + ch.root - (ch.root > 6 ? 12 : 0), notes = [r, r + 12, r + 12 + ch.iv[1], r + 12 + ch.iv[2], r + 24 + ch.iv[3]];
    if (pullPad && pullPad.off) { hold(pullPad.out.gain, t); pullPad.out.gain.setTargetAtTime(0, t, .02); for (const o of pullPad.oscs) o.o.stop(t + .15); pullPad = null; }   // Dec 20: fade before stopping (it cut off mid-sound)
    if (!pullPad) { const out = ctx.createGain(), lp = ctx.createBiquadFilter(), wet = ctx.createGain(), vib = ctx.createOscillator(), vg = ctx.createGain();
      lp.type = 'lowpass'; lp.frequency.value = 500; lp.Q.value = .3; lp.connect(out); out.connect(padOut()); wet.gain.value = 1.1; out.connect(wet); wet.connect(bhVerb());
      vib.frequency.value = .3; vg.gain.value = 6; vib.connect(vg); vib.start(t); out.gain.setValueAtTime(0, t);
      const oscs = []; notes.forEach((m, i) => { for (const [type, det, g0] of [['sine', -5, .5], ['triangle', 5, .35]]) { const o = ctx.createOscillator(), og = ctx.createGain(); setWave(o, type); o.detune.value = det; vg.connect(o.detune);
        o.frequency.value = hz(m); og.gain.value = g0 / (1 + i * .3); o.connect(og); og.connect(lp); o.start(t); oscs.push({ o, i }); } });
      oscs.push({ o: vib, i: -1 }); pullPad = { out, lp, oscs, key: '' }; }
    if (pullPad.key !== notes.join()) { pullPad.key = notes.join(); for (const p of pullPad.oscs) if (p.i >= 0) p.o.frequency.setTargetAtTime(hz(notes[p.i]), t, .3); }
    pullPad.out.gain.setTargetAtTime(PULL_GAIN * Math.pow(lv, 1.4), t, .25); pullPad.lp.frequency.setTargetAtTime(450 + 1500 * lv, t, .25);
  }
  // BELLY RUB PAD (Phill, Dec 11): in the two-thumb slot-block joysticks a calm pad breathes under the game, and the thumbs feed it energy,
  // like two hands rubbing a little laser creature's belly. LEFT thumb motion wakes the low voices (root + fifth, panned a touch left),
  // RIGHT thumb motion wakes the high voices (chord tones above, panned a touch right). Both hands moving together lifts it more than one.
  // Energy = smoothed thumb speed; it opens the filter, swells the volume and speeds up a soft purr (tremolo). Resting thumbs = a quiet breath.
  const RUB_BASE = .016, RUB_GAIN = .07, RUB_V = 380, RUB_DECAY = .4; /* Dec 11 (Phill): more responsive + a little more apparent */ let rubPad = null; const rubE = { L: 0, R: 0, down: new Map(), last: 0 };
  for (const ty of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) window.addEventListener(ty, (e) => {
    if (ty === 'pointerup' || ty === 'pointercancel') { rubE.down.delete(e.pointerId); return; }
    if (ty === 'pointerdown') { rubE.down.set(e.pointerId, { x: e.clientX, y: e.clientY, t: now() }); return; }
    const q = rubE.down.get(e.pointerId); if (!q) return; const t = now(), dt = Math.max(.008, t - q.t), v = Math.hypot(e.clientX - q.x, e.clientY - q.y) / dt;
    const side = e.clientX < W / 2 ? 'L' : 'R'; rubE[side] = Math.max(rubE[side], rubE[side] * .45 + .55 * Math.min(1, v / RUB_V)); q.x = e.clientX; q.y = e.clientY; q.t = t; }, true);
  function rubPadStep(t) {
    const on = !!ctx && !T.muted && !G.paused && G.on && !G.over && blocksOn(), dt = Math.min(.1, Math.max(0, t - (rubE.last || t))); rubE.last = t;
    rubE.L *= Math.exp(-dt / RUB_DECAY); rubE.R *= Math.exp(-dt / RUB_DECAY);
    if (!on) { if (rubPad) { const p = rubPad; if (!p.off) { p.off = true; hold(p.out.gain, t); p.out.gain.setTargetAtTime(0, t, .6); p.stopAt = t + 4; } if (t > p.stopAt) { for (const o of p.oscs) o.stop(); rubPad = null; } } return; }
    const ch = GPROG[Math.max(0, G.chord)], r = 48 + ch.root - (ch.root > 6 ? 12 : 0);
    const lo = [r, r + 7], hi = [r + 12 + ch.iv[1], r + 12 + ch.iv[2], r + 24 + ch.iv[3]];
    if (rubPad && rubPad.off) { hold(rubPad.out.gain, t); rubPad.out.gain.setTargetAtTime(0, t, .02); for (const o of rubPad.oscs) o.stop(t + .15); rubPad = null; }
    if (!rubPad) { const out = ctx.createGain(), wet = ctx.createGain(), trem = ctx.createGain(), purr = ctx.createOscillator(), pd = ctx.createGain(), oscs = [], side = {};
      out.gain.setValueAtTime(0, t); trem.gain.value = 1; trem.connect(out); out.connect(padOut()); wet.gain.value = 1.2; out.connect(wet); wet.connect(bhVerb());
      purr.type = 'sine'; purr.frequency.value = 1.5; pd.gain.value = 0; purr.connect(pd); pd.connect(trem.gain); purr.start(t); oscs.push(purr);
      for (const [k, notes, pan] of [['L', lo, -.35], ['R', hi, .35]]) { const g0 = ctx.createGain(), lp = ctx.createBiquadFilter(), pn = ctx.createStereoPanner ? ctx.createStereoPanner() : null, vs = [];
        lp.type = 'lowpass'; lp.frequency.value = 500; lp.Q.value = .6; g0.gain.value = .4; g0.connect(lp); if (pn) { pn.pan.value = pan; lp.connect(pn); pn.connect(trem); } else lp.connect(trem);
        notes.forEach((m, i) => { for (const [type, det, gg] of [['sine', -4, .5], ['triangle', 4, .3], ['sawtooth', 9, .13]]) { const o = ctx.createOscillator(), og = ctx.createGain(); setWave(o, type); o.detune.value = det; o.frequency.value = hz(m);
          og.gain.value = gg / (1 + i * .35); o.connect(og); og.connect(g0); o.start(t); oscs.push(o); vs.push({ o, i }); } });
        side[k] = { g0, lp, vs }; }
      rubPad = { out, pd, purr, oscs, side, key: '' }; }
    const key = lo.join() + '|' + hi.join(); if (rubPad.key !== key) { rubPad.key = key; for (const [k, notes] of [['L', lo], ['R', hi]]) for (const v of rubPad.side[k].vs) v.o.frequency.setTargetAtTime(hz(notes[v.i]), t, .4); }
    const eL = rubE.L, eR = rubE.R, both = Math.min(eL, eR), lv = Math.min(1, .6 * Math.max(eL, eR) + .25 * (eL + eR) / 2 + .5 * both), touching = rubE.down.size > 0;
    rubPad.out.gain.setTargetAtTime((touching ? RUB_BASE : RUB_BASE * .5) + RUB_GAIN * Math.pow(lv, 1.2), t, lv > .05 ? .05 : .5);   // surges fast, settles slowly
    for (const [k, e] of [['L', eL], ['R', eR]]) { const sd = rubPad.side[k]; sd.g0.gain.setTargetAtTime(.25 + .75 * Math.min(1, e + both * .5), t, .05); sd.lp.frequency.setTargetAtTime(500 + 4200 * Math.min(1, e * .8 + lv * .4), t, .05); /* brighter top end */ }
    rubPad.purr.frequency.setTargetAtTime(1.2 + 6 * lv, t, .3); rubPad.pd.gain.setTargetAtTime(.08 + .3 * lv, t, .3);   // a soft purr that quickens with the rubbing
  }
  const beamAlpha = (i) => i === 0 ? 1 : i === 1 ? .62 : Math.max(.025, .2 * Math.pow(.86, i - 2));   // 1st strongest, 2nd strong, then faint and fading
  function traceWorld(stacks, hole) { const segs = [], doors = [];
    for (const o of stacks) { if (o === hole) continue; segs.push(...absSegs(o, LASER ? 1.5 : BALL_R));
      if (o.barrier) segs.push(...absSegs(o, -(LASER ? 1.5 : BALL_R)).map((q) => [q[0], q[1], q[2], q[3], -q[4], -q[5], q[6]]));   // open shapes: the inside faces bounce too
      if (!o.solid && !o.bh && !o.bumper && o.doorSeg) doors.push([o.x + o.doorSeg[0][0], o.y + o.doorSeg[0][1], o.x + o.doorSeg[1][0], o.y + o.doorSeg[1][1], o]); }
    return { segs, doors }; }
  function traceShot(a, c, f, { segs, doors }, hole, rec, maxB) {   // maxB: bounces allowed before it's gone (rainbow balls: 2)
    let px = c.x + Math.cos(a) * 40, py = c.y + Math.sin(a) * 40, wy = py, vx = Math.cos(a) * ballSpeed(), vy = Math.sin(a) * ballSpeed(), tt = 0, first = null;
    let repN = 0, repLast = null;
    const hr = hole ? (hole.gapA != null ? SUCK_IN : hole.R * .85) : 0;   // a hole in its cluster catches anything that gets inside the ring (suction)
    if (rec) rec.pts.push([px, py]);
    for (let k = 0; k < (rec ? (G.fast && !LASER ? 3 : LASER_BOUNCES + 1) : 9); k++) {   // Phill: up to 30 bounces, fading (rainbow balls: their 2)
      const rx = vx, ry = vy - f, rs = Math.hypot(rx, ry), dx = rx / rs, dy = ry / rs;
      let best = Infinity, kind = null, seg = null;
      for (const sg of segs) { const h = raySeg(px, py, dx, dy, sg); if (h && h.t / rs < best) { best = h.t / rs; kind = 'seg'; seg = sg; } }
      let door = null; for (const dr of doors) { const h = raySeg(px, py, dx, dy, dr); if (h && h.t / rs < best) { best = h.t / rs; kind = 'door'; door = dr[4]; } }
      if (vx < 0 && (4 - px) / vx < best) { best = (4 - px) / vx; kind = 'side'; } else if (vx > 0 && (W - 4 - px) / vx < best) { best = (W - 4 - px) / vx; kind = 'side'; }
      if (vy < 0 && (CEIL() - wy) / vy < best) { best = (CEIL() - wy) / vy; kind = 'top'; } else if (vy > 0 && (H - 4 - wy) / vy < best) { best = (H - 4 - wy) / vy; kind = 'top'; }
      if (hole) { const ox = px - hole.x, oy = py - hole.y, B = ox * rx + oy * ry, C = ox * ox + oy * oy - hr * hr, disc = B * B - rs * rs * C;
        if (disc >= 0) { const th = (-B - Math.sqrt(disc)) / (rs * rs); if (th > 0 && th < best) { best = th; kind = 'hole'; } } }
      if (rec && LASER && hole && hole.gapA != null) {   // Phill (Dec 7): any beam passing the mouth of the hole's gap gets pulled in
        const ox = px - hole.x, oy = py - hole.y, B = ox * dx + oy * dy, disc = B * B - (ox * ox + oy * oy - SUCK_MOUTH * SUCK_MOUTH);
        if (disc >= 0) { const tA = Math.max(.5, -B - Math.sqrt(disc)), tB = -B + Math.sqrt(disc);
          for (let q = 0; q <= 10 && tB > tA; q++) { const d2 = tA + (tB - tA) * q / 10, sx = px + dx * d2, sy = py + dy * d2, an = Math.atan2(sy - hole.y, sx - hole.x);
            if (Math.abs(Math.atan2(Math.sin(an - hole.gapA), Math.cos(an - hole.gapA))) < hole.ga / 2 + .08) { if (d2 / rs < best) { best = d2 / rs; kind = 'suck'; } break; } } } }
      if (rec && LASER && pullOn()) {   // DUO 4 (Phill, Dec 11): openings pull the light in like the black hole's mouth; shape corners push it away a little
        let pb = null; for (const dr of doors) { const o = dr[4]; if (!o.doorN) continue; const mx = (dr[0] + dr[2]) / 2, my = (dr[1] + dr[3]) / 2, nx = o.doorN[0], ny = o.doorN[1];
          if (dx * nx + dy * ny > .2) continue;   // only light heading into the opening
          const Rs = Math.hypot(dr[2] - dr[0], dr[3] - dr[1]) / 2 + PULL_EXTRA, ox = px - mx, oy = py - my, B = ox * dx + oy * dy, disc = B * B - (ox * ox + oy * oy - Rs * Rs); if (disc < 0) continue;
          const sIn = Math.max(.5, -B - Math.sqrt(disc)), sOut = -B + Math.sqrt(disc); if (sOut <= .5) continue;
          for (let q = 0; q <= 8; q++) { const s2 = sIn + (sOut - sIn) * q / 8, ex = px + dx * s2, ey = py + dy * s2; if ((ex - mx) * nx + (ey - my) * ny < -2) continue;   // in front of the opening
            if (s2 / rs < best && (!pb || s2 < pb.s)) pb = { s: s2, o, mx, my, nx, ny, close: clamp(1 - Math.abs(ox * dy - oy * dx) / Rs, 0, 1) }; break; } }
        let rp = null; if (repN < 6) for (const sg of segs) { const o = sg[6]; if (!o || o.barrier || o.bh || o.prism || o.solid) continue;   // diamonds never push light away
          for (const [ex, ey] of [[sg[0], sg[1]], [sg[2], sg[3]]]) { const s2 = (ex - px) * dx + (ey - py) * dy; if (s2 < 2 || s2 / rs >= best || (pb && s2 >= pb.s) || (rp && s2 >= rp.s)) continue;
            const perp = (ex - px) * dy - (ey - py) * dx; if (Math.abs(perp) < REP_W && !(repLast && repLast[0] === ex && repLast[1] === ey)) rp = { s: s2, ex, ey, perp }; } }
        if (rp) {   // Dec 11 bug fix: the curve used to step through walls (light leaked past black-hole blockers); only curve if every step is clear
          const s0 = Math.max(1, rp.s - REP_W * 1.5), ang0 = Math.sign(rp.perp) * REP_A * (1 - Math.abs(rp.perp) / REP_W); let cx = px + dx * s0, cy = py + dy * s0, ux = dx, uy = dy, ok = true;
          const clear = (x0, y0, ex, ey, L) => { for (const sg of segs) { const h = raySeg(x0, y0, ex, ey, sg); if (h && h.t < L + 1) return false; } if (hole && Math.hypot(x0 + ex * L - hole.x, y0 + ey * L - hole.y) < hr + 4) return false; return true; };
          if (!clear(px, py, dx, dy, s0)) ok = false;
          for (let q = 1; q <= 6 && ok; q++) { const a6 = ang0 / 6, c2 = Math.cos(a6), s3 = Math.sin(a6); [ux, uy] = [ux * c2 - uy * s3, ux * s3 + uy * c2]; if (!clear(cx, cy, ux, uy, REP_W * .5)) ok = false; cx += ux * REP_W * .5; cy += uy * REP_W * .5; }
          if (!ok) { repLast = [rp.ex, rp.ey]; rp = null; } }
        if (rp) { const s0 = Math.max(1, rp.s - REP_W * 1.5); px += dx * s0; py += dy * s0; rec.pts.push([px, py]); (rec.rp || (rec.rp = new Set())).add(rec.pts.length - 1); repN++; repLast = [rp.ex, rp.ey];   // a smooth curve away from the corner (light only, never the barrel)
          const ang = Math.sign(rp.perp) * REP_A * (1 - Math.abs(rp.perp) / REP_W); let ux = dx, uy = dy;
          for (let q = 1; q <= 6; q++) { const a6 = ang / 6, c2 = Math.cos(a6), s3 = Math.sin(a6); [ux, uy] = [ux * c2 - uy * s3, ux * s3 + uy * c2]; px += ux * REP_W * .5; py += uy * REP_W * .5; rec.pts.push([px, py]); rec.rp.add(rec.pts.length - 1); }
          wy = py; const sp = Math.hypot(vx, vy); vx = ux * sp; vy = uy * sp; k--; continue; }
        if (pb) { px += dx * pb.s; py += dy * pb.s; rec.pts.push([px, py]);
          const dist = Math.hypot(pb.mx - px, pb.my - py), cx = px + dx * dist * .6, cy = py + dy * dist * .6, bp = [];
          for (let q = 0; q <= 12; q++) { const u = q / 12, w = 1 - u; bp.push([w * w * px + 2 * w * u * cx + u * u * pb.mx, w * w * py + 2 * w * u * cy + u * u * pb.my]); }
          rec.bend = { k, pts: bp }; rec.goalK = k; rec.goal = { s: pb.o }; rec.entry = { x: pb.mx, y: pb.my, dx: -pb.nx, dy: -pb.ny }; if (k === 0) { rec.pull = pb.close; rec.pullAim = Math.atan2(pb.my - c.y, pb.mx - c.x); } return null; } }
      if (!kind || tt + best > BALL_LIFE - .3) { if (rec) { const tl = Math.max(0, BALL_LIFE - .3 - tt); rec.pts.push([px + rx * tl, py + ry * tl]); } return null; }
      px += rx * best; py += ry * best; wy += vy * best; tt += best;
      if (rec) { let qx = px, qy = py;   // draw the bounce ON the wall (the ball's centre turns BALL_R away from it)
        if (kind === 'seg') { qx -= seg[4] * BALL_R; qy -= seg[5] * BALL_R; } else if (kind === 'side') qx += vx < 0 ? -BALL_R : BALL_R; else if (kind === 'top') qy = vy < 0 ? CEIL() : qy + BALL_R;   // Phill (Dec 7): the ceiling bounce is drawn exactly on the screen's top edge
        rec.pts.push([qx, qy]); }
      if (rec && LASER && (kind === 'suck' || kind === 'hole')) {   // the light bends into the hole along a curve
        const dist = Math.hypot(hole.x - px, hole.y - py), cx = px + dx * dist * .6, cy = py + dy * dist * .6, bp = [];
        for (let q = 0; q <= 12; q++) { const u = q / 12, w = 1 - u; bp.push([w * w * px + 2 * w * u * cx + u * u * hole.x, w * w * py + 2 * w * u * cy + u * u * hole.y]); }
        rec.bend = { k, pts: bp }; rec.goalK = k; rec.goal = { s: hole }; return [px, wy]; }
      if (kind === 'hole') { if (rec) { rec.goal = { s: hole }; rec.goalK = k; } return first || [px, wy]; }
      if (kind === 'door') { if (rec) { rec.goalK = k; rec.goal = { s: door }; rec.entry = { x: px, y: py, dx: rx / rs, dy: ry / rs }; } return null; }
      if (rec && LASER && kind === 'seg' && seg[6] && seg[6].holes && seg[6].holes.length && seg[6].holes.some(([hx, hy]) => Math.hypot(seg[6].x + hx - px, seg[6].y + hy - py) < HOLE_W)) {
        rec.goalK = k; rec.goal = { s: seg[6], hole: true }; rec.entry = { x: px, y: py, dx: rx / rs, dy: ry / rs }; return null; }   // laser version: a burned hole lets the light in
      if (rec && rec.hits && kind === 'seg' && seg[6] && seg[6].notes && !seg[6].solid && !seg[6].bh) rec.hits.push({ o: seg[6], x: px, y: py, k });
      if (rec && kind === 'seg' && seg[6] && seg[6].prism && !seg[6].blue && k < 2) {   // Phill: only the main beam (7 rays) or the second beam (3 rays) refracts; later beams just bounce off
        rec.pts[rec.pts.length - 1] = [px - seg[4] * BALL_R, py - seg[5] * BALL_R]; rec.prism = { o: seg[6], dir: [rx / rs, ry / rs], rays: k === 0 ? PRISM_RAYS : 3 }; return null; }
      if (rec && kind === 'seg' && seg[6] && seg[6].notes && !seg[6].solid) { rec.touched.push(seg[6]); rec.tk.push(k); }
      if (!first) first = [px, wy];
      if (maxB != null && k + 1 > maxB) return null;
      if (kind === 'side') vx = -vx; else if (kind === 'top') vy = -vy;
      else { const nx = seg[4], ny = seg[5], vn = vx * nx + vy * ny; if (vn < 0) { vx -= 2 * vn * nx; vy -= 2 * vn * ny; }
        if (seg[6] && seg[6].snap && rec && rec.snapAt == null) { rec.snapAt = rec.pts.length - 1; rec.snapSeg = seg; }
        if (seg[6] && seg[6].snap && !REAL_MIRROR) { const sp = Math.hypot(vx, vy), r2 = Math.SQRT1_2; let bd = null;   // barrier: the light leaves at exactly 45 degrees
          for (const [ux, uy] of [[r2, r2], [r2, -r2], [-r2, r2], [-r2, -r2]]) { if (ux * nx + uy * ny < .05) continue; const dd = ux * vx + uy * vy; if (!bd || dd > bd[0]) bd = [dd, ux, uy]; }
          if (bd) { vx = bd[1] * sp; vy = bd[2] * sp; } }
        px += nx * .5; py += ny * .5; wy += ny * .5; }
    }
    return null;
  }
  // every aim that lands in the hole, grouped into runs; each run's middle is a target. The scan can run a slice per frame (phones).
  const SCAN_STEP = .0025;
  function scanStart(c, stacks, hole, f, maxB) { return { maxB, a: AIM_MIN, c: { x: c.x, y: c.y }, f, world: traceWorld(stacks, hole), hole: { x: hole.x, y: hole.y, R: hole.R }, runs: [], cur: null }; }
  function scanStep(sc, n) {   // true when the whole range is done
    for (let k = 0; k < n && sc.a <= AIM_MAX + 1e-9; k++, sc.a += SCAN_STEP) { const S = traceShot(sc.a, sc.c, sc.f, sc.world, sc.hole, null, sc.maxB);
      if (S) { if (!sc.cur) { sc.cur = { a0: sc.a, list: [] }; sc.runs.push(sc.cur); } sc.cur.a1 = sc.a; sc.cur.list.push({ a: sc.a, S }); } else sc.cur = null; }
    return sc.a > AIM_MAX + 1e-9;
  }
  function scanShots(sc, hole) {
    const out = [];
    const wide = sc.runs.filter((r) => r.a1 - r.a0 >= .004);   // skip hairline runs when there's anything sturdier
    for (const r of (wide.length ? wide : sc.runs).sort((x, y) => (y.a1 - y.a0) - (x.a1 - x.a0))) { if (out.length >= 4) break;
      const mid = r.list[Math.floor(r.list.length / 2)]; if (out.some((o) => Math.hypot(o.S[0] - mid.S[0], o.S[1] - mid.S[1]) < 26)) continue;
      out.push({ aim: mid.a, S: mid.S, width: r.a1 - r.a0, T: hole }); }
    return out;
  }
  function solveShots(c, stacks, hole, f, maxB) { const sc = scanStart(c, stacks, hole, f, maxB); scanStep(sc, 1e9); return scanShots(sc, hole); }
  // RAINBOW ORB (Phill, Dec 6): a small neon rainbow ball appears with the purple zone, a few seconds before the black hole.
  // Hit it with a cannon ball and every ball flies super fast (ORB_SPEED x) until the black hole is cleared (or lost).
  const ORB_R = 13, ORB_SPEED = 1.9, RAINBOW = ['#FF3B5C', '#FF9F1C', '#FFE14D', '#3DFF8F', '#3D9BFF', '#B65CFF'];
  // PURPLE SHIELD (Phill, Dec 6): only when there are a lot of shapes and the player is close to losing, a shield icon shows up.
  // Hit it with a ball and shapes can't hurt the cannon for SHIELD_SEC seconds.
  const SHIELD_R = 15, SHIELD_SEC = 20;
  function shieldStep(t, fall) {
    if (G.shieldIcon) { G.shieldIcon.y += fall; if (G.shieldIcon.y - SHIELD_R > H) G.shieldIcon = null; return; }
    if (t < (G.shieldUntil || 0) || t < (G.shieldNext || 0)) return;
    const live = G.stacks.filter((s) => !s.solid && !s.bh), low = Math.max(0, ...live.map((s) => s.y + s.R)), floor = H - stripH();
    const danger = (live.length >= 5 && low > H * .66) || (live.length >= 3 && low > H - 130);   // a lot of shapes, and one close to the bottom
    if (!danger) return;
    for (let k = 0; k < 12; k++) { const x = 30 + Math.random() * (W - 60), y = 90 + Math.random() * H * .3;
      if (G.stacks.every((o) => Math.hypot(o.x - x, o.y - y) > o.R + SHIELD_R + 12)) { G.shieldIcon = { x, y, t0: t }; return; } }
  }
  function shieldPath(x, y, r) { g.beginPath(); g.moveTo(x, y - r); g.quadraticCurveTo(x + r * .95, y - r * .85, x + r * .85, y - r * .2); g.quadraticCurveTo(x + r * .7, y + r * .6, x, y + r); g.quadraticCurveTo(x - r * .7, y + r * .6, x - r * .85, y - r * .2); g.quadraticCurveTo(x - r * .95, y - r * .85, x, y - r); g.closePath(); }
  function drawShieldIcon(t) {
    const o = G.shieldIcon; if (!o) return; const pop = Math.min(1, (t - o.t0) / .35), r = SHIELD_R * (.6 + .4 * pop) * (1 + .06 * Math.sin(t * 7));
    g.save(); g.fillStyle = rgba('#2A0F48', .85); g.strokeStyle = '#FDC626'; g.lineWidth = 1.5; shieldPath(o.x, o.y, r); g.fill(); g.stroke();   // Dot (P2): gold silhouette
    g.strokeStyle = rgba('#FFF4EA', .75); g.lineWidth = 1; shieldPath(o.x, o.y, r * .55); g.stroke(); g.restore();
  }
  function drawShield(t) {   // the bubble round the cannon while shielded; it flickers in the last 3 s
    if (!G.on || G.over || !(t < (G.shieldUntil || 0))) return; const left = G.shieldUntil - t, c = cannon();
    const a = left > 3 ? .8 : .8 * (.5 + .5 * Math.sin(t * 22)), r = 44 + 2 * Math.sin(t * 4);
    g.save(); g.strokeStyle = rgba('#FDC626', a); g.lineWidth = 1.5; g.beginPath(); g.arc(c.x, c.y, r, 0, 7); g.stroke();   // Dot (P2): gold, pale inner edge
    g.strokeStyle = rgba('#FFF4EA', a * .75 * .6); g.lineWidth = 1; g.beginPath(); g.arc(c.x, c.y, r - 3, 0, 7); g.stroke();
    g.fillStyle = rgba('#AC4FFB', a * .08); g.fill(); g.restore();
  }
  function fastBounce(b, t) {   // Phill: a rainbow ball gets two bounces off walls or shapes; the third one ends it
    if (!b.fast) return false; b.bounces = (b.bounces || 0) + 1; if (b.bounces <= 2) return false;
    burst(b.x, b.y, RAINBOW[b.bounces % 6], t, 5); b.dead = true; return true; }
  const ballSpeed = () => BALL_SPEED * (G.on && G.fast ? ORB_SPEED : 1);
  const ORB_LEAD = 1.2;   // Phill: the orb came too early; it now shows up just this long before the black hole
  function orbSpawn(d, o0) {   // beside the cluster's footprint, so the hole doesn't land on it
    const reach = BH_R + 2 * CL_R + 10 + ORB_R + 12, hx = d ? d.hole.x : W / 2, left = hx - reach > W - hx - reach;
    const lo = left ? 24 : Math.min(W - 24, hx + reach), hi = left ? Math.max(24, hx - reach) : W - 24;
    G.orb = { x: lo + Math.random() * Math.max(0, hi - lo), y: (d ? d.hole.y : 110) + (o0 || 0) + (Math.random() - .5) * 60, t0: now() - 1 }; }
  function drawOrb(t) {
    const o = G.orb; if (!o) return; const pop = Math.min(1, (t - o.t0) / .35), r = ORB_R * (.6 + .4 * pop) * (1 + .06 * Math.sin(t * 9));
    g.save(); g.globalCompositeOperation = 'lighter'; g.lineWidth = 3.5; g.lineCap = 'round';
    for (let k = 0; k < 12; k++) { const a = t * 3 + k * Math.PI / 6, col = `hsl(${(k * 30 + t * 240) % 360},100%,62%)`;
      g.strokeStyle = col; g.beginPath(); g.arc(o.x, o.y, r, a, a + Math.PI / 6 + .02); glow2(); }
    g.shadowBlur = 0; const cg = g.createRadialGradient(o.x, o.y, 0, o.x, o.y, r * .8); cg.addColorStop(0, 'rgba(255,255,255,.95)'); cg.addColorStop(1, `hsla(${(t * 240) % 360},100%,65%,.15)`);
    g.fillStyle = cg; g.beginPath(); g.arc(o.x, o.y, r * .8, 0, 7); g.fill(); g.restore();
  }
  function leadAng(u) { const f = gFall(), v = BALL_SPEED, lam = -f * u[1] + Math.sqrt(f * f * u[1] * u[1] - f * f + v * v); return Math.atan2(lam * u[1] + f, lam * u[0]); }
  // SWEET SPOTS v3 (Phill's answers, Dec 6): each group = one round BLACK HOLE (no walls; balls that touch it are sucked in;
  // needs about 2x a normal shape) plus ordinary shapes around it. In the purple rail zone a guide marker shows where to start
  // aiming; aim near it and circles reveal every bank shot (off a side wall or a group shape) that lands in the black hole.
  // Clear the black hole and every shape below it clears too, then turbo. The group falls at normal speed like everything else.
  const BH_R = 28, HOLE_Y = 96;   // Phill: lock in = targets show, so the group arrives with the hole already in view
  function makeHole(x, y, need) {
    const st = makeStack({ col: '#AC4FFB', sound: G.sound, dir: 'updown' }), v = [];
    for (let k = 0; k < 16; k++) { const a = 2 * Math.PI * k / 16; v.push([Math.cos(a) * BH_R, Math.sin(a) * BH_R]); }
    Object.assign(st, { gx: true, bh: true, x, y, R: BH_R, n: 16, verts: v, segs: [], doorSeg: [[0, 0], [0, 0]], doorN: [0, 1], dc: [0, 0], need, got: 0, role: 1 }); gSetChord(st);
    return st;
  }
  // THE CLUSTER (Phill, Dec 6): the black hole sits inside a ring of solid shapes with only ONE way through (the gap).
  // The gap faces up or up-sideways (Phill: harder), so the only way in is a tricky bank off the ceiling.
  const CL_R = 30, CL_GAP = 52, SUCK_IN = BH_R + CL_R + 8 - CL_R * .2, SUCK_MOUTH = BH_R + 2 * CL_R + 14;   // suction: anywhere inside the ring, or in the gap's mouth
  // Phill (Dec 8): vary it. Some holes (EASY_HOLE share) get a wider gap that faces almost sideways, so it's easier to reach.
  const EASY_HOLE = .4;
  function clusterRing(hx, hy, easy) {
    const d = gDiff(), rr = BH_R + CL_R + 8, ga = (CL_GAP + 22 * (1 - d) + (easy ? 26 : 0)) / rr + .55, side = Math.random() < .5;   // early holes: a wider gap
    const up = easy ? .12 + Math.random() * .3 : .45 + Math.random() * (Math.PI / 2 - .45) * (.35 + .65 * d), gapA = side ? -up : -Math.PI + up;   // gap on the top or upper sides; early ones lean sideways (easier)
    const m = Math.ceil((2 * Math.PI - ga) * rr / 36) + 1, step = (2 * Math.PI - ga) / (m - 1), pieces = [];
    for (let k = 0; k < m; k++) { const a = gapA + ga / 2 + k * step, nn = [4, 5, 6][Math.floor(Math.random() * 3)], rot = Math.random() * 2 * Math.PI, v = [];
      for (let q = 0; q < nn; q++) { const b = rot + 2 * Math.PI * q / nn; v.push([Math.cos(b) * CL_R, Math.sin(b) * CL_R]); }
      pieces.push({ x: hx + Math.cos(a) * rr, y: hy + Math.sin(a) * rr, R: CL_R, n: nn, verts: v, segs: v.map((P, q) => [P, v[(q + 1) % nn]]), doorSeg: [[0, 0], [0, 0]], doorN: [0, 1], dc: [0, 0], solid: true }); }
    return { pieces, gapA, ga };
  }
  // THE RINGS (Phill, Dec 6 8:59 PM): the cluster of shapes stays; a few layers of colourful neon rings sit AROUND it.
  // Balls aimed at the gap fly through the rings, and every crossing plays a soft chord ("frum frum") tuned to the black hole melody.
  const BH_RINGS = true, CL_OUT = BH_R + 2 * CL_R + 8, RING_R = [CL_OUT + 36, CL_OUT + 22, CL_OUT + 8];   // outer -> inner
  function sweetDesign() {
    const cy = H - 46, t0 = performance.now(), reach = BH_R + 2 * CL_R + 10;
    const easy = G.camp ? G.world === 1 || Math.random() < (G.world <= 4 ? .5 : .3) : Math.random() < EASY_HOLE;   // World 1's boss is always the easy kind
    for (let attempt = 0; attempt < 4000 && performance.now() - t0 < 120; attempt++) {
      const hole = { x: reach + 4 + Math.random() * (W - 2 * reach - 8), y: HOLE_Y + reach - BH_R + 40, R: BH_R, bh: true, segs: [], dc: [0, 0], doorN: [0, 1] };
      const ring = clusterRing(hole.x, hole.y, easy), shapes = ring.pieces;
      const cx = W * (.12 + Math.random() * .76), c = { x: cx, y: cy };
      // one way through: from the hole outward, only directions inside the gap get out
      const segs = shapes.flatMap((o) => absSegs(o, BALL_R + 1)); let out = 0, leak = false;
      for (let k = 0; k < 240; k++) { const a = 2 * Math.PI * k / 240; if (rayHit(hole.x, hole.y, Math.cos(a), Math.sin(a), segs, reach + 20)) continue;
        const da = Math.abs(Math.atan2(Math.sin(a - ring.gapA), Math.cos(a - ring.gapA))); if (da > ring.ga / 2 + .2) { leak = true; break; } out++; }
      if (leak || out < 3) continue;
      // it has to play: bank shots through the gap now and as the cluster falls
      // (the old analytic bank-shot check is gone: helper targets were removed, and the exact flight tracer below decides)
      // no straight shot from (almost) anywhere on the rail
      const open = (dy) => { const sg = shapes.flatMap((o) => absSegs(Object.assign({}, o, { y: o.y + dy }), BALL_R + 1)); let n0 = 0, n1 = 0;
        for (let x = RAIL_PAD; x <= W - RAIL_PAD; x += 12) { n0++; const dx = hole.x - x, dyy = hole.y + dy - cy, L = Math.hypot(dx, dyy); if (!rayHit(x, cy, dx / L, dyy / L, sg, L - BH_R * .5)) n1++; } return n1 / n0; };
      const lim = easy ? .3 : .12; if (open(0) > lim || open(130) > lim || open(260) > lim) continue;
      if (!solveShots(c, shapes, hole, gFall() / ORB_SPEED * 1.0, 2).length) continue;
      { const L = shapes.map((o) => Object.assign({}, o, { y: o.y + 130 })); if (!solveShots(c, L, Object.assign({}, hole, { y: hole.y + 130 }), gFall() / ORB_SPEED, 2).length) continue; }   // and still once it has fallen a bit   // a real line in with at most 2 bounces (rainbow balls get 2)
      return { cx, hole, shapes, gapA: ring.gapA, ga: ring.ga };
    }
    return null;
  }
  function sweetStart(t) {   // phase 1: the zone appears on the rail
    const d = sweetDesign(); if (!d) { G.sweetNext = t + 3; return; }
    G.sweet = { phase: 'zone', t0: t, rx: d.cx, design: d, members: [], hole: null, held: 0, shots: [], onRail: false, lock: false, reveal: false, guide: null };
  }
  // the group's spot at the top has to be empty first (ordinary spawns already wait during the zone)
  function sweetRoom(sw) { const d = sw.design, rr = BH_RINGS ? RING_R[0] : BH_R + 2 * CL_R + 8, bot = Math.max(d.hole.y + rr, ...d.shapes.map((o) => o.y + o.R));
    return !G.stacks.some((s) => s.y - s.R < 30 && Math.abs(s.x - d.hole.x) < rr + s.R + 10); }   // it slides in from above, so only the top of its own column has to be clear
  function sweetSpawn(sw, t) {   // phase 2: the group arrives at the top, hole in view, then falls at normal speed
    const d = sw.design; let o0 = -(d.hole.y + (BH_RINGS ? RING_R[0] : BH_R + 2 * CL_R + 8) + 10);   // Phill (9:28 PM): black holes cascade in from above like everything else
    // Phill (Dec 7): no empty stretch while a hole is coming. It lines up right behind the shapes already queued above the screen.
    const rr = BH_RINGS ? RING_R[0] : BH_R + 2 * CL_R + 8, lowRel = Math.max(d.hole.y + rr, ...d.shapes.map((o) => o.y + o.R)), hiTop = Math.min(0, ...G.stacks.map((s) => s.y - s.R));
    o0 = Math.min(o0, hiTop - 40 - lowRel);
    for (const o of d.shapes) { const st = makeStack({ col: '#6D3BF8', sound: G.sound, dir: 'up' }); Object.assign(st, o, { gx: true, y: o.y + o0, need: 0, got: 0, role: 0 }); gSetChord(st); st.group = sw; G.stacks.push(st); sw.members.push(st); }
    const h = makeHole(d.hole.x, d.hole.y + o0, G.camp ? 6 + Math.round(.7 * (G.world - 1)) : Math.round(5 + 9 * gDiff() + Math.random() * 2)); h.group = sw; h.gapA = d.gapA; h.ga = d.ga; if (BH_RINGS) h.rings = RING_R.map((r, k) => ({ r, k, flash: -9, hue: Math.random() * 360 })); G.stacks.push(h); sw.members.push(h); sw.hole = h;
    // Phill (Dec 10): 100-level boss holes need 6-12 (about 30-40 s with the way in). The orb cascades in beside the cluster, never pops in
    orbSpawn(d, o0);   // Phill (Dec 10): the orb cascades in beside the cluster instead of popping in
    sw.phase = 'group'; G.groupsDone++; G.melIdx = -1;   // each black hole starts its melody from the top
  }
  function sweetStep(fall, t) {
    const sw = G.sweet;
    if (!sw) { if (G.camp ? G.bossOn && !G.bossWon && !G.lvlBreak && t > G.sweetNext : t > G.sweetNext && G.cleared >= 2 && !CHECKER) sweetStart(t); return; }   // 100-level game: holes only as each world's boss   // checker test: no black holes
    sw.onRail = Math.abs(cannon().x - sw.rx) < SW_TOL;
    sw.held = sw.onRail ? sw.held + fall / Math.max(1e-6, gFall()) : 0;
    if (sw.phase === 'zone') {   // Phill: the hole must come soon after the rainbow orb, so the orb waits until the hole's spot is clear
      // the hole lands on a chord change (that chord becomes the progression's last); the orb pops in ORB_LEAD before it
      if (sw.holeAt == null) {   // Phill (Dec 7): no waiting for room any more; the group joins the back of the cascade queue (sweetSpawn)
        const dur = gChordDur(); let tc = G.ct0 + (Math.floor(Math.max(0, t - G.ct0) / dur) + 1) * dur; while (tc - t < ORB_LEAD) tc += dur; sw.holeAt = tc; }
      if (sw.holeAt != null && t >= sw.holeAt) sweetSpawn(sw, t);
      return; }
    if (!sw.hole.cleared && !G.stacks.includes(sw.hole)) return sweetEnd(false, t);   // the black hole fell off: the chance is gone
    if (sw.onRail && G.stacks.includes(sw.hole)) {
      sw.shots = [];   // Phill: helper targets removed (the layout is still checked to have a real way in)
      sw.reveal = sw.shots.length > 0; sw.guide = null;   // Phill: locked in = the targets show
    } else { sw.shots = []; sw.scan = null; sw.guide = null; sw.reveal = false; sw.lock = false; }
  }
  function sweetCheck(grp, t) { if (grp === G.sweet && grp.hole && grp.hole.cleared) sweetEnd(true, t); }
  function sweetEnd(won, t) {
    const sw = G.sweet; if (!sw) return; G.sweet = null; G.sweetNext = t + 9 + Math.random() * 6; G.fast = false; G.orb = null;   // super fast lasts until the black hole is done
    if (G.camp && G.bossOn) { if (won) G.bossWon = true; else G.sweetNext = t + 1; }   // the boss fell away unfilled: another one comes
    if (won) { G.sweetsCleared++; gBoost(G_SWEET_BOOST); if (!G.custom && !G.camp && G.level === 1 && G.sweetsCleared >= L2_HOLES) levelBreak(t); }
    for (const m of sw.members) m.group = null;   // leftovers carry on as ordinary shapes
  }
  // clearing the black hole clears every shape below it
  function holeCleared(h, t) {
    G.ct0 = t; G.chord = -1;   // the progression resolves: back to the first chord, right now
    if (!T.muted) bhResolve(t + .05);
    for (const s of G.stacks.filter((s) => s !== h && (s.y > h.y || (h.group && s.group === h.group)))) {
      if (s.solid) { burst(s.x, s.y, s.col, t, 14); G.stacks = G.stacks.filter((x) => x !== s); s.cleared = true; } else gClear(s, t); }
  }
  // the black hole's pad: detuned saws through a soft low-pass, slow swell, long release. Same voice for the sucked-in blips.
  function padChord(notes, when, dur, peak) {
    const out = ctx.createGain(), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(700, when); lp.frequency.linearRampToValueAtTime(1600, when + Math.min(dur, 1)); lp.Q.value = .6; lp.connect(out); out.connect(padOut());
    const att = Math.min(.35, dur * .4), rel = Math.min(1.2, .25 + dur * .5), pk = peak / Math.sqrt(notes.length);
    out.gain.setValueAtTime(0, when); out.gain.linearRampToValueAtTime(pk, when + att); out.gain.setValueAtTime(pk, when + dur); out.gain.linearRampToValueAtTime(0, when + dur + rel);
    for (const m of notes) for (const dt of [-9, 0, 9]) { const o = ctx.createOscillator(); setWave(o, dt ? 'sawtooth' : 'triangle'); o.frequency.value = hz(m); o.detune.value = dt; o.connect(lp); o.start(when); o.stop(when + dur + rel + .05); }
  }
  function sweetControls() {
    const sw = G.on && !G.over && G.sweet ? G.sweet : null; if (!sw) return;
    const sp = [...pads.values()].find((p) => p.y >= H - stripH());
    // Phill: the purple block is gone, so no rail magnet
    sw.lock = false;   // Phill: never lock the aim on a target, the player aims by hand
  }
  function drawSweetRail(t) {
    const sw = G.on && !G.over && G.sweet; if (!sw) return;
    const y = H - stripH(), on = sw.onRail, pulse = .5 + .5 * Math.sin(t * 5), w = 46;
    const gr = g.createLinearGradient(0, y, 0, H); gr.addColorStop(0, rgba('#AC4FFB', on ? .55 : .25 + .2 * pulse)); gr.addColorStop(1, rgba('#AC4FFB', .05));
    g.fillStyle = gr; g.fillRect(sw.rx - w / 2, y, w, H - y);
    g.strokeStyle = rgba(on ? '#FDC626' : '#AC4FFB', .9); g.lineWidth = 2; g.strokeRect(sw.rx - w / 2, y + 1, w, H - y - 2);
  }
  function drawSweetSpot(t) {
    const sw = G.on && !G.over && G.sweet; if (!sw || !sw.reveal || !sw.shots.length) return;
    sw.shots.forEach((s, i) => { const locked = Math.abs(s.aim - aimAng) < .006, col = locked ? '#FDC626' : '#AC4FFB', r = 13 + 3 * Math.sin(t * 8 + i), sy = Math.max(s.S[1], 52);   // ceiling hits sit under the score bar
      g.shadowColor = col; g.shadowBlur = 16; g.strokeStyle = col; g.lineWidth = 3; g.beginPath(); g.arc(s.S[0], sy, r, 0, 7); g.stroke();
      g.lineWidth = 1.5; g.beginPath(); g.arc(s.S[0], sy, r + 7, 0, 7); g.stroke(); g.shadowBlur = 0; });
  }
  function drawHole(s, t) {
    if (CALM()) { g.save(); g.globalAlpha = .55; drawRings(s, t); g.restore(); } else drawRings(s, t);   // calm: the boss's rings at half strength
    const fl = Math.max(0, 1 - (t - s.flash) / .25), left = s.need - s.got;
    g.fillStyle = '#05000c'; g.beginPath(); g.arc(s.x, s.y, s.R, 0, 7); g.fill();   // Dot (P2): a deep disc
    g.strokeStyle = rgba('#AC4FFB', .15 + .2 * fl); g.lineWidth = 5; g.beginPath(); g.arc(s.x, s.y, s.R + 2.5, 0, 7); g.stroke();   // 5 px halo
    g.strokeStyle = rgba('#AC4FFB', .9); g.lineWidth = 1.5; g.beginPath(); g.arc(s.x, s.y, s.R, 0, 7); g.stroke();   // 1.5 px violet ring
    if (!RM()) for (let k = 0; k < 6; k++) { const a0 = t * (.9 + k * .13) + k * 1.05, rr = s.R * (1.15 + .35 * ((t * .4 + k * .17) % 1)); g.fillStyle = rgba('#BFF3FF', .55); g.fillRect(s.x + Math.cos(a0) * rr - .5, s.y + Math.sin(a0) * rr - .5, 1, 1); }   // six ice specks drifting in
    g.fillStyle = '#FFF4EA'; g.font = '800 15px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(left, s.x, s.y); g.textAlign = 'left';
  }
  // floating "+5" etc.
  function pop(x, y, txt, col, t) { (T.pops = T.pops || []).push({ x, y, txt, col, t0: t }); }
  function drawPops(t) {
    if (!T.pops) return; T.pops = T.pops.filter((p) => t - p.t0 < 1);
    for (const p of T.pops) { const k = (t - p.t0); g.fillStyle = rgba(p.col, 1 - k); g.font = '900 18px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(p.txt, p.x, p.y - k * 40); }
    g.textAlign = 'left';
  }
  function drawPrismTimer(s, t) {   // the diamond's light left: a draining ring and the whole seconds in the middle
    if (s.life == null) return; const k = Math.max(0, s.life / s.lifeMax), r = s.R + 7, low = s.life < 3;
    g.save(); g.lineWidth = 3; g.lineCap = 'round'; g.strokeStyle = rgba(low ? '#FF5A7A' : s.blue ? '#9FD0FF' : '#E8FBFF', low ? .6 + .4 * Math.sin(t * 14) : .8);
    g.shadowColor = g.strokeStyle; g.shadowBlur = 10; g.beginPath(); g.arc(s.x, s.y, r, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * k); g.stroke(); g.shadowBlur = 0;
    g.fillStyle = '#FFF4EA'; g.font = '800 14px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(Math.ceil(s.life), s.x, s.y); g.textAlign = 'left'; g.restore();
  }
  function drawPrism(s, t) {
    const lit = G.sightCache && (s.blue ? G.sightCache.blue === s : G.sightCache.prism && G.sightCache.prism.o === s), v = s.verts;
    g.save(); g.beginPath(); v.forEach(([x, y], i) => (i ? g.lineTo : g.moveTo).call(g, s.x + x, s.y + y)); g.closePath();
    if (s.blue) {   // the blue diamond: deep blue glass, bright blue edge, white-hot when it fans
      const bg = g.createLinearGradient(s.x, s.y - s.R, s.x, s.y + s.R); bg.addColorStop(0, rgba('#9FD0FF', lit ? .5 : .22)); bg.addColorStop(1, rgba('#1C5BFF', lit ? .45 : .2));
      g.fillStyle = bg; g.fill(); g.shadowColor = lit ? '#BFE0FF' : '#3D9BFF'; g.shadowBlur = lit ? 30 : 16; g.strokeStyle = lit ? '#E8F4FF' : '#3D9BFF'; g.lineWidth = 3; g.stroke(); g.shadowBlur = 0;
      g.strokeStyle = rgba('#BFE0FF', .45); g.lineWidth = 1; g.beginPath(); g.moveTo(s.x + v[0][0], s.y + v[0][1]); g.lineTo(s.x + v[2][0], s.y + v[2][1]); g.moveTo(s.x + v[1][0], s.y + v[1][1]); g.lineTo(s.x + v[3][0], s.y + v[3][1]); g.stroke();
      g.restore(); return; }
    const gr = g.createLinearGradient(s.x - s.R, s.y - s.R, s.x + s.R, s.y + s.R); RAINBOW.forEach((c, i) => gr.addColorStop(i / 5, rgba(c, lit ? .32 : .14)));
    g.fillStyle = gr; g.fill(); g.shadowColor = lit ? '#FFFFFF' : '#BFF3FF'; g.shadowBlur = lit ? 26 : 14; g.strokeStyle = rgba('#E8FBFF', .9); g.lineWidth = 2.5; g.stroke(); g.shadowBlur = 0;
    g.strokeStyle = rgba('#E8FBFF', .35); g.lineWidth = 1; g.beginPath(); g.moveTo(s.x + v[0][0], s.y + v[0][1]); g.lineTo(s.x + v[2][0], s.y + v[2][1]); g.moveTo(s.x + v[1][0], s.y + v[1][1]); g.lineTo(s.x + v[3][0], s.y + v[3][1]); g.stroke();
    g.restore();
  }
  function drawLit(s, t) {   // a rainbow ring fills up while a shape is held in the prism's light
    if (!(s.lit > 0)) return; const k = Math.min(1, s.lit / PRISM_SEC), r = s.R + 9;
    // Phill (Dec 6): a shape hit by the prism's beams glows neon rainbow: its walls cycle through flowing hues
    const on = s.litOn ? 1 : Math.min(1, s.lit), a0 = meltAmt(s); g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.lineWidth = 3.5 + 2 * k;
    let q = 0; for (const [P, Q] of s.segs) for (let j = 0; j < 4; j++, q++) {
      const u0 = j / 4, u1 = (j + 1) / 4, col = `hsl(${(q * 30 - t * 260) % 360 + 360},100%,${60 + 12 * k}%)`;
      const A = [P[0] + (Q[0] - P[0]) * u0, P[1] + (Q[1] - P[1]) * u0], B = [P[0] + (Q[0] - P[0]) * u1, P[1] + (Q[1] - P[1]) * u1];
      g.strokeStyle = col; g.globalAlpha = on * (.75 + .25 * Math.sin(t * 10 + q));
      g.beginPath(); meltLine(s, A, B, t, a0, true); glow2(); }
    g.restore();
    g.save(); g.lineWidth = 4; g.lineCap = 'round';
    for (let i = 0; i < 24 * k; i++) { const a0 = -Math.PI / 2 + i * Math.PI / 12, col = RAINBOW[i % 6]; g.strokeStyle = col; g.beginPath(); g.arc(s.x, s.y, r, a0, a0 + Math.PI / 12 + .01); glow2(); }
    g.restore();
  }
  function drawBumper(s, t) {
    const a = meltAmt(s), fl = Math.max(0, 1 - (t - (s.lastHit || -9)) / .2);
    g.beginPath(); const v = s.verts; for (let i = 0; i < v.length; i++) meltLine(s, v[i], v[(i + 1) % v.length], t, a, i === 0); g.closePath();
    g.fillStyle = rgba('#FDE8B9', .08 + .2 * fl); g.fill();
    g.lineWidth = 3 + 2 * a; g.lineJoin = 'round'; g.strokeStyle = rgba('#FDE8B9', .75 + .25 * fl); g.shadowColor = '#FDE8B9'; g.shadowBlur = 12 + 20 * fl + 30 * a; g.stroke(); g.shadowBlur = 0; g.lineJoin = 'miter';
    g.fillStyle = rgba('#FDE8B9', .9); g.font = '800 14px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; const c = meltPt(s, 0, 0, t, a); g.fillText('◆', c[0], c[1]); g.textAlign = 'left';
  }
  // ---------- the pitch-fall zone (Phill) ----------
  // A band at the bottom of the screen. Its top edge creeps UP while you aren't clearing stacks and drops back down with every clear.
  // A shape inside the band bends every sound it makes downward: the deeper it falls, the lower (up to an octave at the very bottom).
  // A shape with no balls in it plays its chord as a sustained pad while it's in the band, bending down as it falls.
  const ZONE_MIN = .24, ZONE_MAX = .62, ZONE_CREEP = .011, ZONE_CLEAR = .09, FALL_ST = 12;   // fractions of screen height; semitones at the bottom
  const zoneTop = () => H * (1 - G.zone);
  function gDepth(s) { const zt = zoneTop(), bot = s.y + s.R * .8; return clamp((bot - zt) / Math.max(40, H - zt), 0, 1); }
  const gBend = (s) => FALL_ST * (s.d || 0);
  function droneStart(s, t) {
    const out = ctx.createGain(), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1200; lp.Q.value = .7; lp.connect(out); out.connect(padOut());
    out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(.1 / Math.sqrt(s.notes.length), t + .6);
    const ng = ctx.createGain(); ng.gain.value = 1.4; ng.connect(lp);   // Dec 22: one voice per note (was 2 detuned)
    s.drone = { out, lp, oscs: s.notes.map((m) => [0].map(() => { const o = ctx.createOscillator(); setWave(o, 'sawtooth'); o.frequency.value = hz(m - gBend(s)); o.connect(ng); o.start(t); return o; })) };
  }
  function droneStop(s, t) {
    const d = s.drone; if (!d) return; s.drone = null; t = t || now();
    d.out.gain.cancelScheduledValues(t); d.out.gain.setValueAtTime(d.out.gain.value, t); d.out.gain.linearRampToValueAtTime(0, t + .35);
    for (const pair of d.oscs) for (const o of pair) o.stop(t + .4);
  }
  // ---------- laser crossings (Phill, Dec 6) ----------
  // When the laser's bounces cross over each other: a quick, short pad chord. Notes come from the last shape the laser touched (the current
  // chord if none), one per beam in view, climbing; past the chord's top it starts again from the root an octave up. Always the pad synth.
  // While it crosses AND touches two shapes: a pad of both shapes' chord tones together, gated by a fast triangle tremolo + low-pass
  // (8th notes on the BPM clock) so it goes woof-woof. It's only on while the beams cross: a flick through gives a blip, holding gives the pulse.
  let lzCross = 0, lzBlipAt = 0, lzPad = null, lzAt = null, lzAim = 0, lzX = 0, lzT = 0, lzBow = 0;
  function laserCrossings(pts) { let n = 0; lzAt = null;
    for (let i = 0; i < pts.length - 1; i++) for (let j = i + 2; j < pts.length - 1; j++) { const [ax, ay] = pts[i], [bx, by] = pts[i + 1], [cx, cy] = pts[j], [dx, dy] = pts[j + 1];
      const d = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx); if (Math.abs(d) < 1e-9) continue;
      const u = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / d, v = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / d; if (u > 0 && u < 1 && v > 0 && v < 1) { n++; if (!lzAt) lzAt = [ax + (bx - ax) * u, ay + (by - ay) * u]; } }
    return n; }
  // The beam voice. Saws -> low-pass -> a dry path plus a resonant band-pass (the "bow") -> tremolo gate -> out, plus a little reverb.
  // lzPadMod moves the band-pass to where the beams cross and leans on it the faster the player moves (like bow speed on a string).
  function lzPadOn(notes, t, level) {
    const lv = (level == null ? 1 : level) * .12 / Math.sqrt(notes.length);
    if (lzPad && lzPad.n === notes.length) { hold(lzPad.out.gain, t); lzPad.out.gain.setTargetAtTime(lv, t, .08);
      if (lzPad.key !== notes.join()) { lzPad.key = notes.join(); notes.forEach((m, i) => lzPad.oscs[i].frequency.setTargetAtTime(hz(m), t, .03)); }
      return; }
    lzPadOff(t);
    const out = ctx.createGain(), trem = ctx.createGain(), lp = ctx.createBiquadFilter(), lfo = ctx.createOscillator(), lfoG = ctx.createGain(), lfoF = ctx.createGain();
    const dry = ctx.createGain(), bp = ctx.createBiquadFilter(), bpG = ctx.createGain();
    lp.type = 'lowpass'; lp.frequency.value = 3200; lp.Q.value = .8; trem.gain.value = .5;
    bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 5; dry.gain.value = .55; bpG.gain.value = .9;
    lp.connect(dry); lp.connect(bp); bp.connect(bpG); dry.connect(trem); bpG.connect(trem); trem.connect(out); out.connect(padOut());
    const verb = lzVerb(), wet = ctx.createGain(); wet.gain.value = .22; out.connect(wet); wet.connect(verb);   // Phill: saw synth with a little reverb
    lfo.type = 'triangle'; lfo.frequency.value = T.bpm / 30; lfoG.gain.value = .5; lfoF.gain.value = 1800;
    lfo.connect(lfoG); lfoG.connect(trem.gain); lfo.connect(lfoF); lfoF.connect(lp.frequency); lfo.start(t);
    out.gain.setValueAtTime(0, t); out.gain.setTargetAtTime(lv, t, .12);   // smooth swell in, no attack click
    const ng = ctx.createGain(); ng.gain.value = 1.6; ng.connect(lp);   // Dec 22: one voice per note (was 3 detuned), same level
    const oscs = notes.map((m) => { const o = ctx.createOscillator(); setWave(o, 'sawtooth'); o.frequency.value = hz(m); o.connect(ng); o.start(t); return o; });
    lzPad = { key: notes.join(), n: notes.length, out, oscs: [...oscs, lfo], bp, bpG, dry, trem, lfoG };
  }
  function lzPadMod(bow, freq, t) {   // bow 0..1 = how fast the beams are sliding over each other; freq = where they cross
    const p = lzPad; if (!p) return;
    p.bp.frequency.setTargetAtTime(freq, t, .04); p.bp.Q.setTargetAtTime(4 + 8 * bow, t, .05);
    p.bpG.gain.setTargetAtTime(.9 + 2.2 * bow, t, .04); p.dry.gain.setTargetAtTime(.55 - .4 * bow, t, .05);
    p.trem.gain.setTargetAtTime(.5 + .4 * bow, t, .06); p.lfoG.gain.setTargetAtTime(.5 - .42 * bow, t, .06);   // bowing smooths the gate into a legato swell
  }
  let lzVerbNode = null;
  function lzVerb() {   // one small shared reverb (1.6 s decaying noise impulse)
    if (lzVerbNode && lzVerbNode.context === ctx) return lzVerbNode;
    return (lzVerbNode = verbSend('short', .75));
  }
  const inView = (a, b) => !((a[0] < 0 && b[0] < 0) || (a[0] > W && b[0] > W) || (a[1] < 0 && b[1] < 0) || (a[1] > H && b[1] > H));
  // Phill (Dec 7): the crossing sound is no longer a stab: a subtle synth chord that swells in smoothly (slow attack),
  // soft detuned saws + triangle under a mellow low-pass, a little reverb, and a gentle fade
  let lzLast = null;
  function lzBlip(notes, t) {
    if (liveV + notes.length > VOICE_CAP) return;
    if (lzLast) { hold(lzLast.gain, t); lzLast.gain.setTargetAtTime(0, t, .06); }   // Dec 22: a new crossing chord takes over instead of stacking (was up to 72 voices)
    const out = ctx.createGain(), lp = ctx.createBiquadFilter(), wet = ctx.createGain(); lp.type = 'lowpass'; lp.Q.value = .5; lzLast = out;
    lp.frequency.setValueAtTime(900, t); lp.frequency.linearRampToValueAtTime(1700, t + .18); lp.frequency.exponentialRampToValueAtTime(800, t + 1.1);
    lp.connect(out); out.connect(wideOut()); wet.gain.value = .3; out.connect(wet); wet.connect(lzVerb());
    const pk = .075 / Math.sqrt(notes.length); out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(pk, t + .16); out.gain.setTargetAtTime(0, t + .3, .3);
    const ng = ctx.createGain(); ng.gain.value = 1.05; ng.connect(lp);   // Dec 22: one soft-saw voice per note (was 3; the ensemble bus gives the width)
    notes.forEach((m, i) => { const o = ctx.createOscillator(); setWave(o, 'sawtooth'); o.frequency.value = hz(m); o.connect(ng); o.start(t); o.stop(t + 1.6); if (i === notes.length - 1) budget(notes.length, o); });
  }
  function lzPadOff(t, tc) { const p = lzPad; if (!p) return; lzPad = null; tc = tc || .03; hold(p.out.gain, t); p.out.gain.setTargetAtTime(0, t, tc); for (const o of p.oscs) o.stop(t + tc * 8 + .05); }
  const LZ_BEAMS = 6;   // the beam sounds listen to the first 6 beams (the bright ones and a few faint)
  function laserMusic(t) {
    if (!ctx || T.muted || G.over || G.paused) { lzPadOff(t); lzCross = 0; return; }
    const sp0 = sightPath(), pts = sp0.pts.slice(0, LZ_BEAMS + 1), touched = sp0.tk ? sp0.touched.filter((_, i) => sp0.tk[i] < LZ_BEAMS) : sp0.touched, n = laserCrossings(pts);
    const shapes = []; for (let i = touched.length - 1; i >= 0 && shapes.length < 2; i--) if (!shapes.includes(touched[i])) shapes.push(touched[i]);
    // Phill: one note per beam in view, climbing the chord; past its top, start again from the root an octave up
    const beams = pts.filter((p, i) => i < pts.length - 1 && inView(p, pts[i + 1])).length || 1;
    // Phill's stab rules: nothing unless the laser bounces off a shape; a stab only with more than two beams
    if (!shapes.length) { lzCross = n; lzPadOff(t); return; }
    // Phill: an abrupt stab sometimes fired at the diamonds. When the beam flickers on a diamond's edge the laser jumps between
    // ending there and bouncing on, so the crossing count jumps and a stab fires. No beam stabs/pads near a lit diamond.
    if (t - (G.prOnAt || -9) < .8) { lzCross = n; lzPadOff(t); return; }
    const base = shapes.length >= 2 ? [...new Set([...shapes[0].notes, ...shapes[1].notes])].sort((a, b) => a - b) : [...shapes[0].notes].sort((a, b) => a - b);
    const notes = []; for (let i = 0; i < beams; i++) notes.push(base[i % base.length] + 12 * Math.floor(i / base.length));
    // Phill (Dec 7): a very fast sweep across a diamond made an abrupt stab. The laser's shape changes wildly between frames then
    // (ending on the diamond, then bouncing everywhere), so crossings jump and the beam pad restarts. While the aim whips fast:
    // no crossing stabs and no new beam pad (one already sounding carries on). The diamond's own chord is untouched.
    const aimV = Math.abs(aimAng - lzAim) / Math.max(1e-3, t - lzT), whip = aimV > 2.2;
    if (whip) G.whipAt = t; const calm = t - (G.whipAt || -9) > .15;
    if (n > lzCross && beams > 2 && t - lzBlipAt > .3 && calm) { lzBlipAt = t; lzBlip(notes, t); }   // a new crossing: quick short pad chord
    lzCross = n;
    // the bow: how fast the aim is moving while the beams cross, smoothed; the crossing point picks the band-pass (higher on screen = brighter)
    const cx = cannon().x, dt = Math.max(1e-3, t - lzT), speed = (Math.abs(aimAng - lzAim) + Math.abs(cx - lzX) / 300) / dt; lzAim = aimAng; lzX = cx; lzT = t;   // aiming or sliding the cannon both bow
    const multi = shapes.length >= 2; lzBow += (clamp(speed / 1.2, 0, 1) - lzBow) * Math.min(1, dt * 10); if (!n && !multi) lzBow = 0;
    // band-pass: where the beams cross (higher = brighter); with no crossing, the aim angle sweeps it
    const freq = lzAt ? 260 * Math.pow(2, 3.6 * clamp(1 - lzAt[1] / H, 0, 1)) : 260 * Math.pow(2, 3.6 * clamp((aimAng - AIM_MIN) / (AIM_MAX - AIM_MIN), 0, 1));
    if (!calm && (!lzPad || lzPad.n !== notes.length)) { /* whipping: don't start or rebuild the beam pad */ }
    else if (multi) { lzPadOn(notes, t, .7 + .5 * lzBow); lzPadMod(lzBow, freq, t); }      // Phill: shining on more than one shape = the chord sustains, moving the aim sweeps it
    else if (n > 0 && lzBow > .06) { lzPadOn(notes, t, 1.1 * lzBow); lzPadMod(lzBow, freq, t); }            // one shape: it only sings while you bow across
    else lzPadOff(t, n > 0 ? .12 : .05);   // the bow lifting lets the note ring off a touch
  }
  const droned = new Set();
  function dronesStopAllPrism() { prismPadStep(false, now()); bluePadStep(false, now()); }
  function dronesStopAll() { dronesStopAllPrism(); for (const s of droned) droneStop(s); droned.clear(); }
  function gZone(dt, t) {
    G.zone = clamp(G.zone + ZONE_CREEP * dt, ZONE_MIN, ZONE_MAX); G.zoneShow += (G.zone - G.zoneShow) * Math.min(1, dt * 4);
    let inZone = 0;
    for (const s of G.stacks) {
      s.d = s.bumper || s.solid ? 0 : gDepth(s); if (s.d > 0) inZone++;
      const want = s.d > 0 && s.got === 0 && !T.muted && !s.bh;
      if (want && !s.drone && droned.size < 3) { droneStart(s, t); droned.add(s); }   // Dec 22: at most 3 shapes drone at once
      if (!want && s.drone) { droneStop(s, t); droned.delete(s); }
      if (s.drone) s.drone.oscs.forEach((pair, i) => { const f = hz(s.notes[i % s.notes.length] - gBend(s)); for (const o of pair) o.frequency.setTargetAtTime(f, t, .06); });
    }
    for (const s of droned) if (!G.stacks.includes(s)) { droneStop(s, t); droned.delete(s); }
    if (inZone) { G.score -= inZone * dt; G.drainAt = t; }   // Phill: -1 point per second for every shape in the pitch-fall zone (can go negative)
    G.inZone = inZone;
  }
  function drawZone(t) {
    if (SKIN && SKIN.zone) return SKIN.zone(g, H * (1 - G.zoneShow), W, H, t);
    const zt = H * (1 - G.zoneShow), gr = g.createLinearGradient(0, zt, 0, H);
    gr.addColorStop(0, 'rgba(109,59,248,0)'); gr.addColorStop(1, CALM() ? 'rgba(109,59,248,.08)' : 'rgba(109,59,248,.22)'); g.fillStyle = gr; g.fillRect(0, zt, W, H - zt);
    if (CALM()) { g.lineWidth = 1; g.strokeStyle = 'rgba(172,79,251,.32)'; g.beginPath(); g.moveTo(0, zt); g.lineTo(W, zt); g.stroke(); return; }   // calm: one steady hairline
    g.setLineDash([6, 8]); g.lineWidth = 1.5; g.strokeStyle = rgba('#AC4FFB', .55 + .2 * Math.sin(t * 3)); g.beginPath(); g.moveTo(0, zt); g.lineTo(W, zt); g.stroke(); g.setLineDash([]);
  }
  function gUpdate(dt, t) {
    recSample(t);
    schedule(); if (G.over) { sparksStep(dt, t); return; }
    G.frameNo = (G.frameNo || 0) + 1;
    gHarmony(t); gZone(dt, t); gMelt(dt); laserMusic(t); prismStep(dt, t); checkerStep(dt, t); if (LASER) laserStep(dt, t);
    // Phill (Dec 7): no empty stretches, and shapes only ever cascade. While there's little to clear in view and nothing is near the
    // pitch-down zone, the whole cascade glides a little faster (eased, up to 2.2x) until the screen has enough again.
    if (!G.custom) {
      const fieldBot = H - stripH() - 90, clr = G.stacks.filter((o) => !o.solid && !o.bh), nView = clr.filter((o) => o.y > 60 && o.y < fieldBot).length;
      const low = Math.max(-1e9, ...clr.map((o) => o.y + o.R)); G.sparse = nView < 4 + Math.round(2 * gDiff()); const want = !bossUp() && G.sparse && (t - G.t0 > 20 || CHECKER) && low < Math.min(zoneTop() - 150, 70 + (fieldBot - 70) * .55) ? 2.2 : 1;   // never in the easy opening, never pushing shapes toward the zone   // sparse also lets a deeper queue build up out of sight
      G.catchK = (G.catchK || 1) + (want - (G.catchK || 1)) * Math.min(1, dt * (want > 1 ? 1.2 : 3));
    } else G.catchK = 1;
    // Phill (Dec 10): world 9's boss was impossible. A boss hole needs up to 18 s of light, but it fell at the world's top speed and the
    // sparse-field glide (2.2x) crossed the screen in ~10 s. While a boss hole is up: no glide, and everything falls at world 1's speed.
    const c = cannon(), fall = (bossUp() ? 17 : gFall()) * dt * G.catchK;
    // the cannon fires by itself
    if (!LASER) fireAcc += dt * gFireRate();   // laser version: no cannon balls
    while (fireAcc >= 1) { fireAcc--; const sp = G.fast ? 0 : (Math.random() - .5) * .03, ax = aim.x * Math.cos(sp) - aim.y * Math.sin(sp), ay = aim.x * Math.sin(sp) + aim.y * Math.cos(sp);
      if (T.balls.length < 600) T.balls.push({ x: c.x + ax * 40, y: c.y + ay * 40, vx: ax * ballSpeed(), vy: ay * ballSpeed(), t0: t, fast: !!G.fast }); }
    // shapes cascade down; off the bottom = gone; touching the cannon = game over
    for (const st of G.stacks) st.y += fall;
    // Phill (Dec 7): shapes only cascade in from the top, never pop in, but empty stretches are boring. So while there's little to
    // clear in view, the shapes still waiting ABOVE the screen (out of sight) catch up quickly; they enter at the normal speed.
    if (!G.custom) {
      const fieldBot = H - stripH() - 90, inView = G.stacks.filter((o) => !o.solid && !o.bh && o.y > 0 && o.y < fieldBot);
      const sparse = inView.length < 3 || !inView.some((o) => o.y < 70 + (fieldBot - 70) * .4);
      const hidden = G.stacks.filter((o) => !o.group && o.y + o.R < 0);
      const shown = G.stacks.filter((o) => !o.group ? o.y + o.R >= 0 : false), cluster = G.stacks.some((o) => o.group && o.y - o.R < 0);
      if (sparse && hidden.length && !cluster && !CHECKER) {   // the hidden queue moves as one block and stops 70 px behind whatever is entering
        const lo = Math.max(...hidden.map((o) => o.y + o.R)), roof = Math.min(0, ...shown.map((o) => o.y - o.R - 70)), add = Math.min(fall * 7, roof - lo);
        if (add > 0) for (const o of hidden) o.y += add;
      }
    }
    for (const b of T.balls) if (b.inside) b.y += fall;
    if (G.orb) { G.orb.y += fall; if (G.orb.y - ORB_R > H) G.orb = null; }
    shieldStep(t, fall);
    G.stacks = G.stacks.filter((st) => { if (st.y - st.R > H + 10) { for (const b of T.balls) if (b.inside === st) { b.inside = null; b.t0 = -1e9; } return false; } return true; });
    // Phill: losing = a shape (one you can clear) touching the bottom of the screen. Touching the cannon is fine now.
    // Bumpers, prisms, cluster pieces and the black hole never end the game; the purple shield stops the loss while it lasts.
    for (const st of G.stacks) { if (st.solid || st.bh) continue;
      if (st.y + Math.max(...st.verts.map((q) => q[1])) >= H - 1) { if (t < G.shieldUntil) continue; if (G.camp) return campDeath(t); return gOver(t); } }
    // sweet spots: one group at a time, endless (each one designed on the fly)
    sweetStep(fall, t);
    // keep new shapes coming from the top (held back while a sweet-spot group is still sliding in, so nothing lands in its paths)
    // Phill: black holes shouldn't arrive alone. Shapes keep coming while the hole is on its way; they only pause for the last
    // stretch before it lands (or if its spot stays busy too long), and start again right behind it.
    if (!G.custom && levelStep(t)) (G.camp ? campDirector : gDirector)(t);
    if (G.camp && !G.over) { campStep(t); bandStep(dt, t); waveStep(); }   // never paused now (except the quick break before level 2): black holes join the queue instead of waiting for room
    if (G.custom && !G.over && !G.stacks.some((s) => !s.solid || s.bh)) return gOver(t, true);   // the cascade is done
    if (Math.floor(t * 4) !== G.hudTick) { G.hudTick = Math.floor(t * 4); gHud(); }
    // balls: small sub-steps so they can't skip through thin walls (more when they're super fast)
    const suckHole = G.stacks.find((o) => o.bh && o.gapA != null) || null;
    for (let i = T.balls.length - 1; i >= 0; i--) {
      const b = T.balls[i], sub = b.fast ? 6 : 3;
      for (let k = 0; k < sub; k++) {
        if (b.dead) break;
        b.x += b.vx * dt / sub; b.y += b.vy * dt / sub;
        if (G.orb && !b.inside && Math.hypot(b.x - G.orb.x, b.y - G.orb.y) < ORB_R + BALL_R) {   // hit the rainbow orb: super fast balls
          for (let q = 0; q < 6; q++) burst(G.orb.x, G.orb.y, RAINBOW[q], t, 6); G.orb = null; G.fast = true; b.dead = true; break; }
        if (G.shieldIcon && !b.inside && Math.hypot(b.x - G.shieldIcon.x, b.y - G.shieldIcon.y) < SHIELD_R + BALL_R) {   // the shield power-up
          burst(G.shieldIcon.x, G.shieldIcon.y, '#C792FF', t, 30); G.shieldIcon = null; G.shieldUntil = t + SHIELD_SEC; G.shieldNext = t + SHIELD_SEC + 15; b.dead = true; break; }
        const ceil = CEIL(), wb = (b.x < 4 && b.vx < 0) || (b.x > W - 4 && b.vx > 0) || (b.y < ceil && b.vy < 0) || (b.y > H - 4 && b.vy > 0);
        if (b.x < 4) { b.x = 4; b.vx = Math.abs(b.vx); b.banked = true; } else if (b.x > W - 4) { b.x = W - 4; b.vx = -Math.abs(b.vx); b.banked = true; }
        if (b.y < ceil) { b.y = ceil; b.vy = Math.abs(b.vy); b.banked = true; } else if (b.y > H - 4) { b.y = H - 4; b.vy = -Math.abs(b.vy); b.banked = true; }
        if (wb && fastBounce(b, t)) break;
        if (b.inside) {   // inside a shape: every wall hit plays a note. It can fall back out through the opening (Phill: more chances)
          const st = b.inside; let hit = false; for (const [P, Q] of st.segs) hit = bounceSeg(b, st.x + P[0], st.y + P[1], st.x + Q[0], st.y + Q[1]) || hit;
          if (hit) gHit(st, b, t);
          if (!inPoly(st, b.x, b.y)) { b.inside = null; b.out = st; b.tout = t; b.t0 = t; b.note = -1; }   // escaped: it flies on and can land somewhere else
          continue; }
        ringCross(b, t);
        // Phill (Dec 7): a ball that gets into the cluster's gap is sucked into the black hole (it homes straight in)
        if (suckHole && !b.inside) { const dx = suckHole.x - b.x, dy = suckHole.y - b.y, dist = Math.hypot(dx, dy);
          if (!b.sucked && dist < SUCK_MOUTH) { const da = Math.abs(Math.atan2(Math.sin(Math.atan2(-dy, -dx) - suckHole.gapA), Math.cos(Math.atan2(-dy, -dx) - suckHole.gapA)));
            if (dist < SUCK_IN || da < suckHole.ga / 2 + .08) b.sucked = suckHole; }
          if (b.sucked === suckHole && dist > 1) { const sp = Math.max(Math.hypot(b.vx, b.vy), ballSpeed()); b.vx = dx / dist * sp; b.vy = dy / dist * sp; } }
        for (const st of G.stacks) { if (Math.abs(b.x - st.x) > st.R + 8 || Math.abs(b.y - st.y) > st.R + 8) continue;
          let hit = false; for (const [P, Q] of st.segs) hit = bounceSeg(b, st.x + P[0], st.y + P[1], st.x + Q[0], st.y + Q[1]) || hit;
          if (hit) { b.banked = true; if (fastBounce(b, t)) break; }
          if (st.bh) { if (Math.hypot(b.x - st.x, b.y - st.y) < st.R * .85) { st.flash = t; gEnter(st, b, t); b.dead = true; break; } continue; }
          if (st.bumper) { if (hit) gHit(st, b, t); continue; }
          if (st.solid) continue;   // cluster pieces: plain silent walls
          if (inPoly(st, b.x, b.y)) {                                                      // got in through the opening
            if (b.out === st && t - b.tout < .6) { b.inside = st; b.tin = t; } else gEnter(st, b, t);   // bobbing back in right away doesn't count twice
            break; } }
      }
      if (b.dead) { T.balls.splice(i, 1); continue; }
      if (b.inside && t - b.tin > IN_LIFE) { burst(b.x, b.y, b.inside.col, t, 3); T.balls.splice(i, 1); continue; }   // a ball that never gets out fizzles after a while
      if (!b.inside && t - b.t0 > BALL_LIFE) T.balls.splice(i, 1);
    }
    sparksStep(dt, t);
    for (const st of G.stacks) st.fx = st.fx.filter((f) => t - f.at < .6);
  }
  function sparksStep(dt, t) { for (let i = T.sparks.length - 1; i >= 0; i--) { const p = T.sparks[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= .92; p.vy *= .92; if (t - p.t0 > .5) T.sparks.splice(i, 1); } }
  // ---------- melt (Phill): once any shape is in the pitch-fall zone, EVERY shape starts to glow and melt ----------
  // G.melt grows with how deep the lowest shape is and how many shapes are in the zone. It's computed from the same depths
  // that bend the pitch, every frame, so the visuals decay in step with the sound. A shape in the zone melts a bit more on top.
  function gMelt(dt) {
    let maxD = 0, sum = 0, n = 0; for (const s of G.stacks) if (s.d > 0 && !s.bumper && !s.solid) { maxD = Math.max(maxD, s.d); sum += s.d; n++; }
    const target = n ? clamp(maxD * .7 + (sum - maxD) * .35 + (n - 1) * .08, 0, 1) : 0;
    G.melt += (target - G.melt) * Math.min(1, dt * 5);
  }
  const meltAmt = (s) => G.on ? clamp((G.melt || 0) + (s.d || 0) * .35, 0, 1) : 0;
  // a point of the shape (centre-relative) pushed by the melt: lower parts sag and wobble, the whole outline breathes
  function meltPt(s, x, y, t, a) {
    if (a <= 0) return [s.x + x, s.y + y];
    const k = clamp((y + s.R) / (2 * s.R), 0, 1), ph = s.id * 1.7;
    const dx = a * (5 + 4 * k) * Math.sin(y * .09 + t * 2.6 + ph);
    const dy = a * s.R * .32 * k * k * (.65 + .35 * Math.sin(x * .07 + t * 1.4 + ph)) + a * 3 * Math.sin(x * .05 + t * 3.1 + ph);
    return [s.x + x + dx, s.y + y + dy];
  }
  function meltLine(s, P, Q, t, a, first) {
    const N = a > 0 ? 8 : 1;
    for (let i = 0; i <= N; i++) { if (i === 0 && !first) continue; const u = i / N, p = meltPt(s, P[0] + (Q[0] - P[0]) * u, P[1] + (Q[1] - P[1]) * u, t, a); (i === 0 ? g.moveTo : g.lineTo).call(g, p[0], p[1]); }
  }
  // Phill (Dec 11): a burned hole looks exactly like a normal opening: a gap in the wall (HOLE_W each side, the same 40 px as G_DOOR)
  // with the same soft dotted line across it. holeCut splits the walls around each hole; holeDoors gives the gaps' end points.
  function holeCut(s) {
    if (!s.holes || !s.holes.length) return { segs: s.segs, doors: [] };
    if (s._hc && s._hc.n === s.holes.length) return s._hc;
    let segs = s.segs.map(([P, Q]) => [P, Q]); const doors = [];
    for (const [hx, hy] of s.holes) { let bi = -1, bu = 0, bd = 1e9;
      segs.forEach(([P, Q], i) => { const ex = Q[0] - P[0], ey = Q[1] - P[1], L2 = ex * ex + ey * ey || 1, u = clamp(((hx - P[0]) * ex + (hy - P[1]) * ey) / L2, 0, 1), d = Math.hypot(P[0] + ex * u - hx, P[1] + ey * u - hy); if (d < bd) { bd = d; bi = i; bu = u; } });
      if (bi < 0) continue; const [P, Q] = segs[bi], L = Math.hypot(Q[0] - P[0], Q[1] - P[1]) || 1, du = HOLE_W / L, u0 = Math.max(0, bu - du), u1 = Math.min(1, bu + du);
      const at = (u) => [P[0] + (Q[0] - P[0]) * u, P[1] + (Q[1] - P[1]) * u], A = at(u0), B = at(u1), rep = [];
      if (u0 > .001) rep.push([P, A]); if (u1 < .999) rep.push([B, Q]); segs.splice(bi, 1, ...rep); doors.push([A, B]); }
    return (s._hc = { n: s.holes.length, segs, doors });
  }
  function drawShape(s, t) {
    const fl = Math.max(0, 1 - (t - s.flash) / .25), left = LASER ? Math.ceil(s.lightLeft) : s.need - s.got, k = LASER ? 1 - s.lightLeft / s.lightT : s.got / s.need, a = meltAmt(s);
    if (SKIN && SKIN.shape) { const hc = holeCut(s), ab = (P) => [s.x + P[0], s.y + P[1]];
      return SKIN.shape(g, s, t, { left, k, fl, melt: a, lit: t - (s.lightAt || -9) < .12, solid: !!s.solid, walls: hc.segs.map(([P, Q]) => [ab(P), ab(Q)]),
        door: s.doorSeg ? [ab(s.doorSeg[0]), ab(s.doorSeg[1])] : null, holes: hc.doors.map(([P, Q]) => [ab(P), ab(Q)]), verts: s.verts.map(ab),
        label: s.solid ? '' : (s.group ? '✦ ' : '') + s.chordName + ' · ' + GROLES[s.role].name + ' ' + DIR_ICON[s.dir] }); }
    const outline = () => { g.beginPath(); const v = s.verts; for (let i = 0; i < v.length; i++) meltLine(s, v[i], v[(i + 1) % v.length], t, a, i === 0); g.closePath(); };
    outline(); g.fillStyle = rgba('#12022A', .82 - .25 * a); g.fill();
    // fill level rises from the bottom as balls land
    g.save(); outline(); g.clip(); g.fillStyle = rgba(s.col, (CALM() ? .1 : .18) + .1 * fl + .25 * a); g.fillRect(s.x - s.R - 20, s.y + s.R - 2 * s.R * k, 2 * s.R + 40, 2 * s.R * k + s.R); g.restore();
    // walls: glow harder and run hot (toward white) as they melt
    // VIOLET SIGNAL (Dot's report, P1): a 6 px soft halo + a 2 px crisp outline, butt ends exactly at the real gap so the glow never
    // bridges the opening; no shadowBlur. A filled flash (fl) crests the outline toward warm white for up to ~80 ms; melting runs hotter.
    const hc = holeCut(s), wall = () => { g.beginPath(); for (const [P, Q] of hc.segs) meltLine(s, P, Q, t, a, true); };
    g.lineCap = 'butt'; g.lineJoin = 'round';
    wall(); if (!CALM() || a > .05) { g.lineWidth = 6 + 4 * a; g.strokeStyle = rgba(s.col, (CALM() ? .06 : .12) + .2 * fl + .35 * a); g.stroke(); }   // calm: no halo, just the line
    g.lineWidth = (CALM() ? 1.5 : 2) + 1.5 * a; g.strokeStyle = fl > .68 ? rgba('#FFF4EA', .95) : rgba(s.col, CALM() ? .85 : .95); g.stroke();
    if (a > .05) { g.lineWidth = 1.5; g.strokeStyle = rgba('#FFF4EA', .55 * a); g.shadowColor = '#FFF4EA'; g.shadowBlur = 10 * a; g.beginPath(); for (const [P, Q] of hc.segs) meltLine(s, P, Q, t, a, true); g.stroke(); }
    g.shadowBlur = 0; g.lineCap = 'butt'; g.lineJoin = 'miter';
    if (s.solid) return;   // cluster pieces / bumpers: no count, no opening, no label
    drawLit(s, t);
    // drips run off the lower corners, longer as the melt deepens
    if (a > .08 && !CALM()) { const bots = s.verts.filter((p) => p[1] > s.R * .2);   // calm: no drips
      g.lineCap = 'round'; g.shadowColor = s.col; g.shadowBlur = 12;
      bots.forEach((p, i) => { const base = meltPt(s, p[0], p[1], t, a), cyc = ((t * .35 + i * .37 + s.id * .13) % 1), len = a * s.R * (.25 + .9 * cyc);
        g.strokeStyle = rgba(s.col, .85 * a * (1 - cyc * .6)); g.lineWidth = 3 + 3 * a * (1 - cyc); g.beginPath(); g.moveTo(base[0], base[1]); g.lineTo(base[0], base[1] + len); g.stroke();
        g.fillStyle = rgba(s.col, .9 * a); g.beginPath(); g.ellipse(base[0], base[1] + len + 3, 2.5 + 2 * a, 3.5 + 3 * a, 0, 0, 7); g.fill(); });
      g.shadowBlur = 0; g.lineCap = 'butt'; }
    // the opening: a soft dotted line
    const ds = s.doorSeg, o1 = meltPt(s, ds[0][0], ds[0][1] * (s.n > 12 ? .995 : 1), t, a), o2 = meltPt(s, ds[1][0], ds[1][1] * (s.n > 12 ? .995 : 1), t, a);
    // Dot (P1): the gap stays clear; 2 px pale ticks sit ON the painted contour at both edges of the opening, never inside it
    const tick = (pA, pB) => { const dx = pB[0] - pA[0], dy = pB[1] - pA[1], L = Math.hypot(dx, dy) || 1, k = Math.min(5, L * .3) / L;
      g.moveTo(pA[0] - dx * k, pA[1] - dy * k); g.lineTo(pA[0], pA[1]); g.moveTo(pB[0] + dx * k, pB[1] + dy * k); g.lineTo(pB[0], pB[1]); };
    g.lineWidth = 2; g.lineCap = 'butt'; g.strokeStyle = rgba('#FFF4EA', .85); g.beginPath(); tick(o1, o2);
    for (const [A, B] of hc.doors) tick(meltPt(s, A[0], A[1], t, a), meltPt(s, B[0], B[1], t, a));   // burned holes: the same opening look
    g.stroke();
    // text sags and stretches with the shape
    const tc = s.lp ? meltPt(s, s.lp[0], s.lp[1], t, a) : meltPt(s, 0, s.n === 3 ? s.R * .18 : 0, t, a);
    g.save(); g.translate(tc[0], tc[1]); g.scale(1 + .08 * a * Math.sin(t * 2 + s.id), 1 + .35 * a); g.rotate(.08 * a * Math.sin(t * 1.3 + s.id));
    g.font = CALM() ? `600 ${Math.max(13, Math.round(s.R * .42))}px system-ui, sans-serif` : `800 ${Math.max(13, Math.round(s.R * .46))}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; vsText(left, 0, 0, '#FFF4EA'); g.restore();
    const lc = s.lp ? meltPt(s, s.lp[0], s.lp[1] - s.R * .32, t, a) : meltPt(s, 0, -s.R * (s.n === 3 ? .1 : .5), t, a);
    g.font = CALM() ? '500 10px system-ui, sans-serif' : '600 11px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; vsText((s.group ? '✦ ' : '') + s.chordName + ' · ' + GROLES[s.role].name + ' ' + DIR_ICON[s.dir] + (s.d > 0 ? '  ↓' + Math.round(gBend(s)) : ''), lc[0], lc[1], CALM() ? 'rgba(186,170,199,.85)' : '#FDE8B9'); g.textAlign = 'left';
  }

  // ---------- update ----------
  let last = performance.now() / 1000;
  function update(dt, t) {
    schedule();
    const c = cannon();
    if (firing) { fireAcc += dt * FIRE_RATE; while (fireAcc >= 1) { fireAcc--; const sp = (Math.random() - .5) * .12, ax = aim.x * Math.cos(sp) - aim.y * Math.sin(sp), ay = aim.x * Math.sin(sp) + aim.y * Math.cos(sp);
      if (T.balls.length < 400) T.balls.push({ x: c.x + ax * 40, y: c.y + ay * 40, vx: ax * BALL_SPEED, vy: ay * BALL_SPEED, t0: t }); } }
    else fireAcc = 0;
    for (let i = T.balls.length - 1; i >= 0; i--) {
      const b = T.balls[i], x0 = b.x, y0 = b.y; b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.x < 4) { b.x = 4; b.vx = Math.abs(b.vx); } else if (b.x > W - 4) { b.x = W - 4; b.vx = -Math.abs(b.vx); }
      if (b.y < 4) { b.y = 4; b.vy = Math.abs(b.vy); } else if (b.y > H - 4) { b.y = H - 4; b.vy = -Math.abs(b.vy); }
      if (b.inside && !T.stacks.includes(b.inside)) leave(b);
      if (b.inside) collide(b, b.inside, x0, y0, t); else for (const st of T.stacks) { collide(b, st, x0, y0, t); if (b.inside) break; }
      if (b.inside && t - b.tin > b.inside.hold) { burst(b.x, b.y, b.inside.col, t, 8); leave(b); T.balls.splice(i, 1); continue; }   // its hold is up: pop
      if (!b.inside && t - b.t0 > BALL_LIFE) T.balls.splice(i, 1);
    }
    for (let i = T.sparks.length - 1; i >= 0; i--) { const p = T.sparks[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= .92; p.vy *= .92; if (t - p.t0 > .5) T.sparks.splice(i, 1); }
    for (const s of T.stacks) s.fx = s.fx.filter((f) => t - f.at < .6);
  }

  // ---------- draw ----------
  // PERFORMANCE (Phill: lag with lots of balls): glows are pre-drawn once per colour/size and stamped, instead of building a
  // radial gradient for every ball every frame; neon strokes use a cheap two-pass glow instead of shadowBlur.
  const glowCache = new Map();
  function glowSprite(col, r) {
    const key = col + r + DPR; let c = glowCache.get(key); if (c) return c;
    const R = Math.ceil(r * 3), sz = R * 2; c = document.createElement('canvas'); c.width = c.height = Math.ceil(sz * DPR); const q = c.getContext('2d'); q.scale(DPR, DPR);
    const gr = q.createRadialGradient(R, R, 0, R, R, r * 3); gr.addColorStop(0, rgba(col, 1)); gr.addColorStop(.35, rgba(col, .35)); gr.addColorStop(1, rgba(col, 0));
    q.fillStyle = gr; q.beginPath(); q.arc(R, R, r * 3, 0, 7); q.fill(); q.fillStyle = '#FFF4EA'; q.beginPath(); q.arc(R, R, r * .55, 0, 7); q.fill();
    c.R = R; if (glowCache.size > 300) glowCache.clear(); glowCache.set(key, c); return c;
  }
  function glowDot(x, y, r, col, a) {
    if (!(a > 0)) return; const c = glowSprite(col, Math.round(r * 2) / 2), ga = g.globalAlpha; g.globalAlpha = Math.min(1, a);
    g.drawImage(c, x - c.R, y - c.R, c.R * 2, c.R * 2); g.globalAlpha = ga;
  }
  function vsText(txt, x, y, col) { g.lineJoin = 'round'; g.lineWidth = 3; g.strokeStyle = 'rgba(11,1,24,.85)'; g.strokeText(txt, x, y); g.fillStyle = col; g.fillText(txt, x, y); g.lineJoin = 'miter'; }
  function glow2() { const lw = g.lineWidth, a = g.globalAlpha; g.lineWidth = lw * 3.2; g.globalAlpha = a * .22; g.stroke(); g.lineWidth = lw; g.globalAlpha = a; g.stroke(); }
  function rrect(x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function draw(t) {
    g.setTransform(DPR, 0, 0, DPR, 0, 0); g.globalCompositeOperation = 'source-over';
    drawWorldBg();
    if (G.menu) return;   // a menu is up: just the world's backdrop behind it
    if (B.on) { bDraw(t); return; }
    if (G.on) { sprawlUnder(() => { if (!G.over) drawZone(t); drawChecker(t); drawBand(t); }); for (const s of G.stacks) { (s.bh ? drawHole : s.prism ? drawPrism : s.barrier ? drawBarrier : s.bumper ? drawBumper : drawShape)(s, t); if (s.prism) drawPrismTimer(s, t); } drawSweetSpot(t); if (LASER) drawLaserFx(t); drawClearFx(t, Math.min(.05, t - (G.fxLast || t))); G.fxLast = t; drawOrb(t); drawShieldIcon(t); } else for (const s of T.stacks) drawStack(s, t);
    g.globalCompositeOperation = 'lighter';
    for (const b of T.balls) {
      if (b.inside) { const s = b.inside, act = G.on ? (t - (b.hitAt || -9) < .12 ? {} : null) : s.fx.find((f) => f.at <= t && t - f.at < Math.max(.08, f.len) && f.i === b.note), left = G.on ? 9 : s.hold - (t - b.tin);
        const ma = meltAmt(s), mp = ma > 0 ? meltPt(s, b.x - s.x, b.y - s.y, t, ma) : [b.x, b.y];
        glowDot(mp[0], mp[1], act ? 6.5 : 4.5, act ? '#FFF4EA' : s.col, Math.min(1, left / .6) * (act ? 1 : .85)); }
      else glowDot(b.x, b.y, 4, b.fast ? RAINBOW[Math.floor(t * 8 + b.t0 * 13) % 6] : '#FDE8B9', Math.min(1, (BALL_LIFE - (t - b.t0)) / 1)); }
    for (const p of T.sparks) glowDot(p.x, p.y, CALM() ? 1.4 : 2.5, p.c, (CALM() ? .6 : 1) * (1 - (t - p.t0) / .5));
    g.globalCompositeOperation = 'source-over';
    drawCannon(t);
  }
  const soundName = (s) => { const v = s.sound || 'pluck'; if (v.startsWith('sample:')) return '♪ ' + v.slice(7).replace(/\.[^.]+$/, '').slice(0, 10); const x = SOUNDS.find((q) => q[0] === v); return x ? x[1].toLowerCase() : v; };
  function drawStack(s, t) {
    const r = stackRect(s), sel = T.sel === s, fl = Math.max(0, 1 - (t - s.flash) / .25);
    g.fillStyle = rgba('#12022A', .82); g.fillRect(r.x, r.y, r.w, r.h);
    // walls, with a gap for the door. A full stack shows its door closed (dashed).
    const side = doorSide(s), [d0, d1] = doorSpan(s, r), shut = full(s);
    g.lineWidth = sel ? 3.5 : 2.5; g.strokeStyle = rgba(s.col, .65 + .35 * fl); g.shadowColor = s.col; g.shadowBlur = 14 + 16 * fl; g.lineCap = 'round';
    const wall = (x1, y1, x2, y2, w) => { g.beginPath();
      if (w === side) { if (y1 === y2) { g.moveTo(x1, y1); g.lineTo(d0, y1); g.moveTo(d1, y1); g.lineTo(x2, y2); } else { g.moveTo(x1, y1); g.lineTo(x1, d0); g.moveTo(x1, d1); g.lineTo(x2, y2); } }
      else { g.moveTo(x1, y1); g.lineTo(x2, y2); } g.stroke(); };
    wall(r.x, r.y, r.x + r.w, r.y, 'top'); wall(r.x + r.w, r.y, r.x + r.w, r.y + r.h, 'right'); wall(r.x, r.y + r.h, r.x + r.w, r.y + r.h, 'bottom'); wall(r.x, r.y, r.x, r.y + r.h, 'left');
    g.shadowBlur = 0;
    { const horiz = side === 'top' || side === 'bottom', p = side === 'top' ? r.y : side === 'bottom' ? r.y + r.h : side === 'left' ? r.x : r.x + r.w;
      g.lineWidth = 2; g.strokeStyle = shut ? rgba(s.col, .5) : rgba('#FDE8B9', .55 + .3 * Math.sin(t * 6)); g.setLineDash(shut ? [3, 4] : [1, 7]); g.beginPath();
      if (horiz) { g.moveTo(d0, p); g.lineTo(d1, p); } else { g.moveTo(p, d0); g.lineTo(p, d1); } g.stroke(); g.setLineDash([]); g.lineCap = 'butt'; }
    if (sel) { g.setLineDash([4, 5]); g.strokeStyle = rgba('#FDE8B9', .8); rrect(r.x - 6, r.y - 6, r.w + 12, r.h + 12, 16); g.stroke(); g.setLineDash([]); }
    // the arpeggiator's current note, from the scheduled steps that have already sounded
    let act = null; for (const f of s.fx) if (f.at <= t && t - f.at < Math.max(.08, f.len)) act = f;
    s.notes.forEach((m, i) => {
      const y = barY(s, r, i), h = s.held[i], on = h && h.exp > t, life = on ? clamp((h.exp - t) / .8, 0, 1) : 0, hit = act && act.i === i;
      g.fillStyle = hit ? rgba('#FFF4EA', .95) : on ? rgba(s.col, .25 + .45 * life) : 'rgba(255,255,255,.06)';
      rrect(r.x + 6, y + 3, r.w - 12, BAR_H - 6, 5); g.fill();
      g.fillStyle = hit ? '#210d32' : on ? '#FFF4EA' : 'rgba(255,244,234,.45)'; g.font = '700 10px system-ui, sans-serif'; g.textBaseline = 'middle'; g.fillText(nn(m), r.x + 11, y + BAR_H / 2);
    });
    g.fillStyle = rgba(s.col, .95); g.font = '800 11px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'bottom';
    const label = (s.qual === 'custom' ? 'custom' : NAMES[s.root] + ' ' + s.qual) + '  ' + DIR_ICON[s.dir] + ' ' + RATES.find((x) => x[0] === s.rate)[1] + (s.range > 1 ? ' ×' + s.range : '') + '  ' + soundName(s);
    g.fillText(label, r.x + r.w / 2, r.y - 6); g.textAlign = 'left';
  }
  // ---------- laser sight: where a ball would go, with its bounces ----------
  // Walls = screen edges, stack walls (toy boxes) or shape walls (game). Openings/doors are goals: the laser stops there and lights up.
  function sightSegments() {
    const walls = [[0, 4, W, 4], [4, 0, 4, H], [W - 4, 0, W - 4, H]], goals = [];   // where a ball's centre actually turns (radius 4)
    if (G.on) for (const st of G.stacks) {
      for (const [P, Q] of st.segs) walls.push([st.x + P[0], st.y + P[1], st.x + Q[0], st.y + Q[1], st]);
      if (st.bh) { const r = st.R * .8; goals.push({ seg: [st.x - r, st.y, st.x + r, st.y], s: st }, { seg: [st.x, st.y - r, st.x, st.y + r], s: st }); continue; }
      if (st.bumper || st.solid) continue; const ds = st.doorSeg; goals.push({ seg: [st.x + ds[0][0], st.y + ds[0][1], st.x + ds[1][0], st.y + ds[1][1]], s: st });
    } else for (const st of T.stacks) {
      const r = stackRect(st), side = doorSide(st), [d0, d1] = doorSpan(st, r), shut = full(st);
      const edges = { top: [r.x, r.y, r.x + r.w, r.y], bottom: [r.x, r.y + r.h, r.x + r.w, r.y + r.h], left: [r.x, r.y, r.x, r.y + r.h], right: [r.x + r.w, r.y, r.x + r.w, r.y + r.h] };
      for (const [w, e] of Object.entries(edges)) {
        if (w !== side || shut) { walls.push(e); continue; }
        if (e[1] === e[3]) { walls.push([e[0], e[1], d0, e[1]], [d1, e[1], e[2], e[3]]); goals.push({ seg: [d0, e[1], d1, e[1]], s: st }); }
        else { walls.push([e[0], e[1], e[0], d0], [e[0], d1, e[2], e[3]]); goals.push({ seg: [e[0], d0, e[0], d1], s: st }); }
      }
    }
    return { walls, goals };
  }
  function raySeg(px, py, dx, dy, [ax, ay, bx, by]) {
    const ex = bx - ax, ey = by - ay, den = dx * ey - dy * ex; if (Math.abs(den) < 1e-9) return null;
    const t = ((ax - px) * ey - (ay - py) * ex) / den, u = ((ax - px) * dy - (ay - py) * dx) / den;
    return t > .5 && u >= 0 && u <= 1 ? { t, ex, ey } : null;
  }
  function sightPath() {
    if (G.on) { if (G.sightCache && G.sightCache.at === G.frameNo) return G.sightCache;
      const c = cannon(), hole = G.stacks.find((s) => s.bh) || null, rec = { pts: [], touched: [], tk: [], goal: null, fan: [], hits: [] }, world = traceWorld(G.stacks, hole);
      traceShot(aimAng, c, LASER ? 0 : gFall(), world, hole, rec);   // light is instant: no falling-frame lead
      if (rec.prism) prismFan(rec, world);
      rec.at = G.frameNo; G.sightCache = rec; return rec; }
    const c = cannon(), { walls, goals } = sightSegments(); let px = c.x + aim.x * 40, py = c.y + aim.y * 40, dx = aim.x, dy = aim.y, left = Math.hypot(W, H) * 14;
    if (G.on) { dy -= gFall() / BALL_SPEED; const l = Math.hypot(dx, dy); dx /= l; dy /= l; }   // in the game the laser shows the path relative to the falling shapes, which is where balls really land
    const pts = [[px, py]], touched = []; let goal = null;
    for (let k = 0; k < LASER_BOUNCES + 1 && left > 0; k++) {
      let best = null, isGoal = null;
      for (const w of walls) { const h = raySeg(px, py, dx, dy, w); if (h && (!best || h.t < best.t)) { best = h; best.owner = w[4]; isGoal = null; } }
      for (const gl of goals) { const h = raySeg(px, py, dx, dy, gl.seg); if (h && (!best || h.t < best.t)) { best = h; isGoal = gl; } }
      if (!best || best.t > left) { pts.push([px + dx * left, py + dy * left]); break; }
      px += dx * best.t; py += dy * best.t; left -= best.t; pts.push([px, py]);
      if (isGoal) { goal = isGoal; break; }
      if (best.owner && best.owner.notes) touched.push(best.owner);
      const L = Math.hypot(best.ex, best.ey), nx = -best.ey / L, ny = best.ex / L, dn = dx * nx + dy * ny; dx -= 2 * dn * nx; dy -= 2 * dn * ny;   // bounce
    }
    return { pts, goal, touched };
  }
  // PULL LOOK (Phill, Dec 11): in the pull joysticks the laser is ONE solid colour (no white core, no gold bend). When an opening pulls it in,
  // light spews into the shape like the black hole's specks but half as many and subtler, and the beam's hidden core charges up: a hotter
  // line inside the same colour that pulses brighter the closer the aim is to the opening's centre, with charge pulses running into it.
  // Dec 11 (Phill: the laser broke apart at the bend): repel-curve points are not bounces, so beams are grouped by real bounce number and
  // each group is drawn as ONE polyline (round joins), with the bend into an opening/hole appended to its own group. One steady line.
  function beamGroups(sp) {
    const P = sp.pts, rp = sp.rp, out = []; let cur = null, gi = 0;
    for (let i = 0; i < P.length - 1; i++) { if (i > 0 && !(rp && rp.has(i))) gi++; if (!cur || cur.k !== gi) { cur = { k: gi, pts: [P[i]] }; out.push(cur); } cur.pts.push(P[i + 1]); }
    if (sp.bend && sp.bend.pts.length) { const last = out[out.length - 1]; if (last) last.pts.push(...sp.bend.pts.slice(1)); else out.push({ k: 0, pts: sp.bend.pts.slice() }); }
    return out;
  }
  const SOLID_COL = '#F525C4';
  // calm beam (Dec 20): a soft 4 px wash, a 1.5 px colour line and a 1 px cream core for the beam and its first bank; later bounces one
  // quiet violet-grey hairline; bounce points a single small dot. No wide halo.
  function calmBeam(gp, col, k, a, path) {
    if (k < 2) { g.strokeStyle = rgba(col, .07 * a); g.lineWidth = 4; path(gp); g.strokeStyle = rgba(col, .5 * a); g.lineWidth = 1.5; path(gp); g.strokeStyle = rgba('#FFF4EA', .8 * a); g.lineWidth = .9; path(gp);
      if (k === 1) { g.fillStyle = rgba('#FFF4EA', .7 * a); g.beginPath(); g.arc(gp[0][0], gp[0][1], 1.4, 0, 7); g.fill(); } }
    else { g.strokeStyle = rgba('#BAAAC7', Math.min(.2, a * 1.1)); g.lineWidth = .8; path(gp); }
  }
  function drawSolidSight(t, sp) {
    const pts = sp.pts, bend = sp.bend, pull = sp.pull || 0, pulled = !!bend && !!sp.goal && !sp.goal.s.bh;
    const path = (arr) => { g.beginPath(); arr.forEach(([x, y], q) => q ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); };
    g.lineJoin = 'round'; const grp = beamGroups(sp);
    for (let j = grp.length - 1; j >= 0; j--) { const { k, pts: gp } = grp[j], a = beamAlpha(k), main = k === 0;
      // Phill (Dec 20, "Calm, but with Dot's beam"): the calm look keeps Dot's three-layer magenta beam, so no calmBeam here
      if (k < 2) { g.strokeStyle = rgba(SOLID_COL, .13 * a); g.lineWidth = 7; path(gp); g.strokeStyle = rgba(SOLID_COL, .72 * a); g.lineWidth = 3; path(gp); g.strokeStyle = rgba('#FFF4EA', .95 * a); g.lineWidth = 1.25; path(gp); }   // Dot (P1) beam layers
      else { g.strokeStyle = rgba('#FD80C3', Math.min(.3, a * 1.5)); g.lineWidth = 1; path(gp); } }
    g.lineJoin = 'miter';
    if (pulled) {   // the invisible core charges up along the whole pulled path
      const full = (grp.find((q) => q.k === bend.k) || { pts: bend.pts }).pts, q = .35 + .65 * pull, pulse = .6 + .4 * Math.sin(t * 9);
      g.strokeStyle = 'hsla(318,100%,' + (70 + 15 * pull) + '%,' + (q * pulse * .55) + ')'; g.lineWidth = 1.2 + 1.2 * pull; path(full);
      let L = 0; const segL = []; for (let i = 1; i < full.length; i++) { const l = Math.hypot(full[i][0] - full[i - 1][0], full[i][1] - full[i - 1][1]); segL.push(l); L += l; }
      for (let k = 0; k < 3; k++) { let d = ((t * 260 + k * L / 3) % L), i = 0; while (i < segL.length - 1 && d > segL[i]) { d -= segL[i]; i++; }   // charge pulses running into the opening
        const f = segL[i] ? d / segL[i] : 0, x = full[i][0] + (full[i + 1][0] - full[i][0]) * f, y = full[i][1] + (full[i + 1][1] - full[i][1]) * f;
        glowDot(x, y, 1.6 + pull, SOLID_COL, .35 + .4 * q); } }
  }
  function drawFan() {   // the prism's rainbow (shared by both laser looks)
    for (const f of (G.on && sightPath().fan) || []) {   // the prism's rainbow: fans out inside the crystal, then leaves in many directions
      g.strokeStyle = rgba(f.col, .75); g.lineWidth = 1.5; g.beginPath(); g.moveTo(f.entry[0], f.entry[1]); g.lineTo(f.x1, f.y1); g.stroke();
      g.strokeStyle = rgba(f.col, .3); g.lineWidth = f.blue ? 8 : 6; g.beginPath(); g.moveTo(f.x1, f.y1); g.lineTo(f.x2, f.y2); g.stroke();
      if (f.blue) { g.strokeStyle = rgba('#FFFFFF', .5); g.lineWidth = .8; g.beginPath(); g.moveTo(f.x1, f.y1); g.lineTo(f.x2, f.y2); g.stroke(); }
      g.strokeStyle = rgba(f.col, .85); g.lineWidth = 1.6; g.beginPath(); g.moveTo(f.x1, f.y1); g.lineTo(f.x2, f.y2); g.stroke(); }
  }
  function drawSight(t) {
    if (G.over) return; const { pts, goal } = sightPath(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    const sp0 = G.on ? sightPath() : null, solid = !!sp0 && solidLook() && !(goal && goal.s.bh);
    if (SKIN && SKIN.beam && sp0) { g.globalCompositeOperation = 'source-over'; SKIN.beam(g, beamGroups(sp0), t, { cannon: cannon(), ang: aimAng, goal: goal && goal.s, hole: !!(goal && goal.s.bh) }); drawFan(); g.lineCap = 'butt'; return; }
    if (solid) { drawSolidSight(t, sp0); drawFan(); g.lineCap = 'butt'; g.globalCompositeOperation = 'source-over'; return; }
    const grp = beamGroups(sp0 || { pts }), gline = (gp) => { g.beginPath(); gp.forEach(([x, y], q) => q ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); }; g.lineJoin = 'round';
    for (let j = grp.length - 1; j >= 0; j--) {   // faint ones first so the main beam sits on top; one polyline per bounce (bend included)
      const { k, pts: gp } = grp[j], a = beamAlpha(k), main = k === 0;
      // Dot (P1): primary (the beam and its first bank) = 7 px magenta .13 + 3 px magenta .72 + 1.25 px near-white .95 core; faint later bounces = one 1 px pink line up to .30, no halo
      const bc = goal && goal.s.bh ? '#FDC626' : '#F525C4';
      // calm look keeps Dot's beam too (Phill, Dec 20)
      if (k < 2) { g.strokeStyle = rgba(bc, .13 * a); g.lineWidth = 7; gline(gp); g.strokeStyle = rgba(bc, .72 * a); g.lineWidth = 3; gline(gp); g.strokeStyle = rgba('#FFF4EA', .95 * a); g.lineWidth = 1.25; gline(gp); }
      else { g.strokeStyle = rgba('#FD80C3', Math.min(.3, a * 1.5)); g.lineWidth = 1; gline(gp); }
      if (k > 0 && k < 3) { glowDot(gp[0][0], gp[0][1], 2.3, bc, .7 * a); g.fillStyle = rgba('#FFF4EA', .9 * a); g.beginPath(); g.arc(gp[0][0], gp[0][1], 1, 0, 7); g.fill(); }   // bounce point: 2 px core + cached halo
    }
    g.lineJoin = 'miter';
    drawFan();
    const bend = G.on && sightPath().bend;
    // (the bend is drawn as part of its beam above)
    if (goal && !bend) { const [x, y] = pts[pts.length - 1], pr = 10 + 3 * Math.sin(t * 10); g.strokeStyle = rgba(goal.s.col, .95); g.lineWidth = 2.5; g.beginPath(); g.arc(x, y, pr, 0, 7); g.stroke(); }
    g.lineCap = 'butt'; g.globalCompositeOperation = 'source-over';
  }
  // FOLDABLE SLIDERS (Phill, Dec 7): unfolded, the screen is too wide to slide the cannon comfortably, so two see-through sliders
  // sit just above the rail strip: LEFT moves the cannon along the rail, RIGHT aims it. Each is no longer than half of a split
  // keyboard (Gboard style). Drag the handle (or touch the track) and it follows the thumb; the handles also follow the cannon
  // and aim when they change some other way. Shown only on a near-square, wide screen (an unfolded foldable).
  // Phill (Dec 8): the 🔊 menu can turn the foldable's sliders on for a slab phone too (testing; bhd.sf.sliders)
  let sliderPref = false; try { sliderPref = localStorage.getItem('bhd.sf.sliders') === '1'; } catch (e) {}
  // Phill (Dec 11, slab recording): the slot-block joysticks work on closed foldables and regular phones too: picking one in Aim control
  // turns it on for any screen (no separate "Slider controls" tick needed). Other modes keep the slab default (aim at the finger).
  const WF_SET = new Set(['wfGlide', 'wfStick', 'wfPoint']);   // the wireframe joysticks (see WIREFRAME JOYSTICKS below)
  const BLOCK_SET = new Set(['blocksFloat', 'blocksSlider', 'blocksDuo', 'blocksDuo2', 'blocksDuo3', 'blocksDuo4', 'sprawl', 'bankDuo']);
  const foldMode = () => sliderPref || BLOCK_SET.has(aimMode) || WF_SET.has(aimMode) || (W >= 600 && W / H > .72 && W / H < 1.45);
  // AIM MODE test toggle (Phill, Dec 11): 'scrub' = slider, finer when dragged below; 'joyFast' = round joystick pad, fast near its centre, fine at the edge;
  // 'joyFine' = the reverse. The joystick never jumps on touch: thumb travel turns the aim, scaled by how far the thumb is from the pad's centre.
  // Phill (Dec 11): Sprawl is MAIN JOYSTICK 1 and the default for every world. Everyone is moved onto it once (bhd.sf.aimV); the 🔊 picker
  // still offers the test joysticks after that.
  let aimMode = 'sprawl'; try { if (localStorage.getItem('bhd.sf.aimV') !== '1') { localStorage.setItem('bhd.sf.aimV', '1'); localStorage.setItem('bhd.sf.aimMode', 'sprawl'); } aimMode = localStorage.getItem('bhd.sf.aimMode') || 'sprawl';
    // Dec 20 (Phill picked Glide): the page remembered his last test joystick (Laser pointer), so anyone left on B or C moves to Glide once
    if (localStorage.getItem('bhd.sf.wfV') !== '1') { localStorage.setItem('bhd.sf.wfV', '1'); if (aimMode === 'wfStick' || aimMode === 'wfPoint') { aimMode = 'wfGlide'; localStorage.setItem('bhd.sf.aimMode', aimMode); } } } catch (e) {}
  { const se = $('gAimMode'); if (se) { se.value = aimMode; se.onchange = () => { aimMode = se.value; try { localStorage.setItem('bhd.sf.aimMode', aimMode); } catch (e) {} }; } }
  // AIM ASSIST (Phill, Dec 20; OFF by default since his "Off, keep assist as option" pick, new key bhd.sf.assist2 so old saved 'on' values reset): on = the opening pull (light bends into openings), corner repel and the barrel magnet; off = pure
  // aim, the light goes exactly where you point it. Black holes still bend light either way (that's the hole, not an assist).
  let aimAssist = false; try { aimAssist = localStorage.getItem('bhd.sf.assist2') === '1'; } catch (e) {}
  { const cb = $('gAssist'); if (cb) { cb.checked = aimAssist; cb.onchange = () => { aimAssist = cb.checked; G.sightCache = null; try { localStorage.setItem('bhd.sf.assist2', aimAssist ? '1' : '0'); } catch (e) {} }; } }
  const JOY_LO = .2, JOY_HI = 1.5;   // gain vs. the plain slider at the slow and fast ends
  const joyOn = () => aimMode === 'joyFast' || aimMode === 'joyFine' || aimMode === 'joyCal';
  // CALIBRATED (Dec 11, from Phill's recording: 6 min, worlds 1-3): his aim thumb rests right on the pad centre and stays within ~0.4 of the
  // pad radius (never reaches the slow edge), and most moves are slow micro-corrections (median 26 px/s). So 'joyCal' keeps the fast core
  // (JOY_HI) only within CAL_R0 of the radius and is fully fine (CAL_LO) by CAL_R1, inside his real reach; slow thumb moves (< CAL_V0 px/s)
  // are a further CAL_SLOW finer, easing to normal by CAL_V1 px/s.
  // FLOAT (Phill, Dec 11): no visible pads. Right half of the screen aims, left half moves the cannon; wherever a thumb lands is its centre,
  // and aim uses the calibrated curve around that spot. For recording where his thumbs go naturally.
  const floatOn = () => (aimMode === 'float' || aimMode === 'raw' || aimMode === 'custom' || aimMode === 'custom2' || isOrbs() || aimMode === 'floatFit' || aimMode === 'blocksFloat' || aimMode === 'blocksDuo' || aimMode === 'blocksDuo2' || aimMode === 'blocksDuo3' || aimMode === 'blocksDuo4' || aimMode === 'sprawl' || aimMode === 'bankDuo' || aimMode === 'reticle' || WF_SET.has(aimMode)) && foldMode(), floatC = new Map();
  const fitFloat = () => aimMode === 'floatFit' || aimMode === 'blocksFloat' || aimMode === 'blocksDuo' || aimMode === 'blocksDuo2' || aimMode === 'blocksDuo3' || aimMode === 'blocksDuo4' || aimMode === 'sprawl' || aimMode === 'bankDuo', fitScrub = () => aimMode === 'scrubFit' || aimMode === 'blocksSlider', blocksOn = () => foldMode() && (aimMode === 'blocksFloat' || aimMode === 'blocksSlider' || aimMode === 'blocksDuo' || aimMode === 'blocksDuo2' || aimMode === 'blocksDuo3' || aimMode === 'blocksDuo4' || aimMode === 'sprawl' || aimMode === 'bankDuo');
  function isOrbs() { return aimMode === 'orbs' || aimMode === 'orbsFit'; }
  // FLOATING BALLS (Phill, Dec 11): two balls the thumbs push around (no jump on touch; each ball moves with the thumb's motion).
  // Phill: the LEFT ball aims (slides on a horizontal track; calibrated no-pad speed curve). The RIGHT ball IS the cannon: the right thumb
  // pushes it anywhere on screen and the laser comes out of it. It has decorative pixel thrusters (they do nothing).
  const orbM = { x: null, y: null, vx: 0, vy: 0, t: 0, last: null }, orbP = [], ORB_RB = 15;
  const orbMBox = () => ({ x0: 30, x1: W - 30, y0: 90, y1: H - 30 });
  const orbMInit = () => { if (orbM.x != null) return; orbM.x = clamp(railX * W, RAIL_PAD, W - RAIL_PAD); orbM.y = H - 46; };
  const orbLTrack = () => { const sl = foldSliders().find((q) => q.id === 'aim'), L = sl.x1 - sl.x0, cx = clamp(CUST2_MOVE.fl, L / 2 + 30, W / 2 - L / 2 - 30); return { x0: cx - L / 2, x1: cx + L / 2, y: H - CUST2_MOVE.up }; };
  // CUSTOM PAD (Phill, Dec 11): fitted to his 4 recordings (749x696 foldable). The overlays sit where his thumbs naturally went with no pads:
  // the aim thumb sweeps a band sloping down to the right (a thumb arc), the cannon thumb a lower band on the left. Aim still works anywhere on
  // the right half, relative to where the thumb lands, with the calibrated speeds; on top, each 1/16-screen spot is scaled by how often a shape
  // was lit while his thumb was there (CUST_LIT, raw + no-pad runs averaged): slower where he missed, quicker where he hit.
  const CUST_LIT = { '8,11':0.73,'8,12':0.62,'9,10':0.53,'9,11':0.53,'9,12':0.48,'9,13':0.48,'10,9':0.66,'10,10':0.48,'10,11':0.61,'10,12':0.02,'10,13':0.48,'10,14':0.59,'11,8':0.35,'11,9':0.34,'11,10':0.45,'11,11':0.43,'11,12':0.44,'11,13':0.57,'11,14':0.97,'12,8':0.65,'12,9':0.74,'12,10':0.72,'12,11':0.6,'12,12':0.55,'12,13':0.6,'12,14':0.64,'12,15':0.52,'13,11':0.11,'13,12':0.36,'13,13':0.49,'13,14':0.67,'13,15':0.55,'14,14':0.64,'14,15':0.79 };
  const CUST_AIM = { cx: .77, cy: .76, a: .2, b: .065, rot: 25 }, CUST_MOVE = { cx: .29, cy: .86, a: .14, b: .05, rot: 20 };   // a, b = half-axes (of W, of H)
  // CUSTOM PAD v2 (Dec 11, from the 11.6-min custom run, worlds 1-4, full screen on and off): his hands stay put when the screen size changes,
  // so everything is anchored in px to the bottom corners. Aim thumb rests ~165 px from the right edge and ~168 px up; cannon thumb ~158 px from
  // the left and ~107 px up. In every run the aim was worse when the thumb rode higher, so the speed map (CUST_LIT2: 30 px cells, row = px up / 30,
  // col = px from the right / 30) slows those spots, and the aim oval sits a little lower to invite the better spot.
  const CUST_LIT2 = { '2,2':0.93,'3,0':0.4,'3,1':0.74,'3,2':0.74,'3,6':0.78,'4,0':0.36,'4,1':0.47,'4,2':0.69,'4,3':0.31,'4,4':0.35,'4,5':0.6,'4,6':0.61,'4,7':0.72,'4,8':0.14,'4,9':0.26,'4,10':0.87,'5,1':0.16,'5,2':0.52,'5,3':0.51,'5,4':0.46,'5,5':0.43,'5,6':0.34,'5,7':0.38,'5,8':0.31,'5,9':0.39,'5,10':0.36,'5,11':0.68,'5,12':0.13,'6,2':0.46,'6,3':0.54,'6,4':0.47,'6,5':0.29,'6,6':0.26,'6,7':0.22,'6,8':0.27,'6,9':0.19,'6,10':0.58,'6,11':0.41,'7,2':0.25,'7,4':0.21,'7,5':0.04,'8,4':0,'9,4':0,'9,5':0 };
  const CUST2_AIM = { fr: 165, up: 158, a: 100, b: 40, rot: 25 }, CUST2_MOVE = { fl: 155, up: 107, a: 100, b: 32, rot: 15 };   // px from the corners
  function custFactor2(x, y) {
    const r = Math.floor((H - y) / 30), c = Math.floor((W - x) / 30); let sum = 0, wt = 0;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const v = CUST_LIT2[(r + i) + ',' + (c + j)]; if (v == null) continue; const w = i || j ? .5 : 2; sum += v * w; wt += w; }
    return wt ? clamp(1 + 1.6 * (sum / wt - .4), .5, 1.35) : 1;
  }
  function custFactor(x, y) {   // 3x3-smoothed lit share around the thumb -> speed factor (0.5 slow .. 1.35 quick); 1 where there's no data
    const r = Math.floor(y / H * 16), c = Math.floor(x / W * 16); let sum = 0, wt = 0;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const v = CUST_LIT[(r + i) + ',' + (c + j)]; if (v == null) continue; const w = i || j ? .5 : 2; sum += v * w; wt += w; }
    return wt ? clamp(1 + 1.6 * (sum / wt - .55), .5, 1.35) : 1;
  }
  // RAW (Phill, Dec 11): no pads and no calibration. Thumb x across the right half maps straight onto the whole aim range (the laser
  // goes where the thumb is), so the recording shows where his thumb naturally sits for each aim and how well it worked there.
  const rawAim = (x) => setAimAng(AIM_MIN + clamp((x - W * .5) / (W * .5 - 12), 0, 1) * (AIM_MAX - AIM_MIN));
  const CAL_R0 = .12, CAL_R1 = .45, CAL_LO = .25, CAL_V0 = 40, CAL_V1 = 150, CAL_SLOW = .5, joyV = new Map();
  // Phill (Dec 11, drawing): the pad fills the whole bottom-right corner: a quarter-ellipse from the corner (JOY_RX of the width, JOY_RY of the height).
  const JOY_RX = .46, JOY_RY = .44;
  const joyPad = () => { const rx = W * JOY_RX, ry = H * JOY_RY; return { rx, ry, cx: W - rx * .42, cy: H - ry * .42, R: Math.min(rx, ry) * .62 }; };
  const inJoy = (x, y) => { const p = joyPad(); return x <= W && y <= H && ((W - x) / p.rx) ** 2 + ((H - y) / p.ry) ** 2 <= 1; };
  const joyGain = (sl, x, y, v, c) => { if (aimMode === 'joyCal' || c) { const p = joyPad(), d = Math.hypot(x - (c ? c.x : p.cx), y - (c ? c.y : p.cy)) / p.R, k = clamp((d - CAL_R0) / (CAL_R1 - CAL_R0), 0, 1), f = 1 - k * k * (3 - 2 * k), sv = clamp(((v || 0) - CAL_V0) / (CAL_V1 - CAL_V0), 0, 1); return (CAL_LO + (JOY_HI - CAL_LO) * f) * (CAL_SLOW + (1 - CAL_SLOW) * sv); }
    const p = joyPad(), d = clamp(Math.hypot(x - p.cx, y - p.cy) / p.R, 0, 1), f = aimMode === 'joyFast' ? 1 - d : d; return JOY_LO + (JOY_HI - JOY_LO) * f; };
  const foldJoy = new Map();   // pointer id -> thumb spot, for drawing
  // FIT (Dec 11, from all 6 of Phill's recordings): one speed rule shared by the "calibrated" modes. (1) Pointer ballistics: his thumb moves
  // slowly most of the time (median 26-40 px/s) when fine-tuning, and makes 30-80 deg swings in 0.2-0.6 s otherwise, so slow motion is extra
  // fine (FIT_LO) and fast motion is boosted (FIT_HI), like a laptop trackpad. (2) Overshoot catch: ~30-50% of his big swings overshot and
  // came back, so for FIT_REV_MS after a fast stroke, moving back the other way runs at FIT_REV.
  const FIT_LO = .45, FIT_V0 = 40, FIT_V1 = 150, FIT_V2 = 520, FIT_HI = 1.7, FIT_REV = .45, FIT_REV_MS = 320, fitS = new Map();
  function fitK(id, d, ts) {   // d = signed thumb motion (px) along the control's axis this event
    const st = fitS.get(id) || { t: ts, v: 0, dir: 0, peak: 0, peakT: -1e9 }, dt = Math.max(1, ts - st.t) / 1000, v = st.v * .6 + Math.abs(d) / dt * .4, dir = Math.sign(d);
    let k = v < FIT_V0 ? FIT_LO : v < FIT_V1 ? FIT_LO + (1 - FIT_LO) * (v - FIT_V0) / (FIT_V1 - FIT_V0) : 1 + (FIT_HI - 1) * clamp((v - FIT_V1) / (FIT_V2 - FIT_V1), 0, 1);
    if (dir && st.dir && dir !== st.dir && st.peak > FIT_V1 && ts - st.peakT < FIT_REV_MS) k *= FIT_REV;   // coming back from an overshoot
    if (dir) { if (dir !== st.dir) { st.peak = 0; } st.dir = dir; } if (v > st.peak) { st.peak = v; st.peakT = ts; }
    st.t = ts; st.v = v; fitS.set(id, st); return k;
  }
  // WIREFRAME JOYSTICKS (Phill, Dec 20): "two joysticks like now, but more intuitive: full control of the laser, never buggy; at least 3
  // options to play with, each with my thumb training data baked in, and an aim assist on/off toggle". Three options, drawn as thin
  // wireframes. Shared rules for all three, so they feel solid:
  //  - one thumb = one job: the right thumb only aims and the left thumb only moves the cannon (no cross-talk between them);
  //  - only motion along each thumb's natural line counts (his recordings), so wobble across it does nothing;
  //  - one smooth speed curve (wfK) and no overshoot brake (the brake changed speed mid-stroke, which can feel sticky);
  //  - with aim assist on, the magnet only pulls the barrel while the aim thumb is resting, so it never fights a stroke.
  // THUMB DATA (from all 19 recorded sessions in the laser test page, ~55 min of play, Dec 11): corner-anchored rest spots, in px
  // (median, best runs weighted): foldable open (749x696) aim thumb ~155 px in from the right, ~170 up; cannon thumb ~125 px from the left,
  // ~150 up. Closed phone (411x829): aim ~95 from the right, ~185 up; cannon ~105 from the left, ~130 up. The aim thumb sweeps a ~25 deg
  // down-right arc (down-right = aim right); the cannon thumb slides a ~15 deg line (open) or ~40 deg line (closed). Thumb travel from
  // touch-down: median ~50 px, p90 ~105 px. Speeds: median ~35 px/s (micro-corrections), p90 ~190 px/s, big 30-80 deg swings in 0.2-0.6 s.
  // About a third of all aim strokes are under 1 deg, so tiny wiggles must stay tiny. In every run the aim got worse when the thumb rode high.
  const wfOn = () => WF_SET.has(aimMode) && foldMode();
  const TD = { fold: { aim: { fr: 155, up: 170 }, move: { fl: 125, up: 150 } }, slab: { aim: { fr: 95, up: 185 }, move: { fl: 105, up: 130 } }, REACH: 50, REACH90: 105 };
  const tdNow = () => (W / H < .72 ? TD.slab : TD.fold), WF_AIM_ROT = 25 * Math.PI / 180;
  const wfGone = []; let wfDT = 0;   // released Glide controls, fading out (Silk Rail)
  const WF_LO = .45, WF_V0 = 40, WF_V1 = 150, WF_V2 = 520, WF_HI = 1.7, wfV = new Map(), wfP = new Map();   // speed curve from his median / p90 speeds
  function wfK(id, d, ts) {   // trackpad-style speed curve: slow thumb = fine, fast swing = boosted; nothing else
    const st = wfV.get(id) || { t: ts, v: 0 }, dt = clamp((ts - st.t) / 1000, .004, .1), v = st.v * .65 + Math.abs(d) / dt * .35; st.t = ts; st.v = v; wfV.set(id, st);
    return v < WF_V0 ? WF_LO : v < WF_V1 ? WF_LO + (1 - WF_LO) * (v - WF_V0) / (WF_V1 - WF_V0) : 1 + (WF_HI - 1) * clamp((v - WF_V1) / (WF_V2 - WF_V1), 0, 1);
  }
  const wfAimLen = () => Math.min(W * .27, 280), wfRange = AIM_MAX - AIM_MIN;
  const wfAxis = (id) => (id === 'aim' ? WF_AIM_ROT : moveRot());
  const wfAlong = (id, dx, dy) => { const r = wfAxis(id); return dx * Math.cos(r) + dy * Math.sin(r); };
  const wfHighK = (y) => 1 - .25 * clamp((H - y - tdNow().aim.up - 30) / 60, 0, 1);   // steadier when the aim thumb rides high (his weak spot)
  const wfSlide = (d) => { railTarget = clamp(railTarget + d / wfAimLen() * (W - 2 * RAIL_PAD) / W, 0, 1); };
  let wfAimMoveAt = -1e9; const wfThumbBusy = () => wfOn() && performance.now() - wfAimMoveAt < 140;
  // C: LASER POINTER target (the barrel always points at it, and it stays put while the cannon slides, so the light stays on your spot)
  const WF_PT_GAIN = 2.4, WF_PT_MIN = 110, wfT = { x: null, y: null };
  const wfTInit = () => { if (wfT.x != null) return; const c = cannon(); wfT.x = c.x + Math.cos(aimAng) * 300; wfT.y = c.y + Math.sin(aimAng) * 300; };
  function wfTClamp() { const c = cannon(); wfT.x = clamp(wfT.x, 8, W - 8); wfT.y = clamp(wfT.y, 8, c.y - 60);
    const dx = wfT.x - c.x, dy = wfT.y - c.y, d = Math.hypot(dx, dy); if (d < WF_PT_MIN) { wfT.x = c.x + dx / d * WF_PT_MIN; wfT.y = c.y + dy / d * WF_PT_MIN; } }
  function wfMagnetPost() { if (aimMode !== 'wfPoint' || wfT.x == null) return; const c = cannon(), d = Math.hypot(wfT.x - c.x, wfT.y - c.y); wfT.x = c.x + Math.cos(aimAng) * d; wfT.y = c.y + Math.sin(aimAng) * d; }
  // B: THUMBSTICK sizes: full tilt at WF_STK_R (a bit past his median reach), dead zone the size of his resting jitter
  const WF_STK_R = 64, WF_STK_DEAD = 5, WF_STK_EXP = 2, WF_STK_AIM = 2.8, WF_STK_RAIL = 1.15;   // 2.8 rad/s = 160 deg/s, his big-swing speed
  const wfTilt = (p, id) => { const a = wfAlong(id, p.x - p.ax, p.y - p.ay), m = Math.abs(a); return m <= WF_STK_DEAD ? 0 : Math.sign(a) * Math.pow(clamp((m - WF_STK_DEAD) / (WF_STK_R - WF_STK_DEAD), 0, 1), WF_STK_EXP); };
  function wfDown(e, sl) { wfP.set(e.pointerId, { id: sl.id, ax: e.clientX, ay: e.clientY, x: e.clientX, y: e.clientY, t0: performance.now(), mv: -1e9 }); if (aimMode === 'wfPoint') wfTInit(); }
  function wfMove(e, sl, dx, dy) {
    const p = wfP.get(e.pointerId); if (!p) return; p.x = e.clientX; p.y = e.clientY; p.mv = performance.now();
    if (aimMode === 'wfStick') {   // the ring follows the thumb if it goes past the edge, so it never runs out of room
      const ox = p.x - p.ax, oy = p.y - p.ay, d = Math.hypot(ox, oy); if (d > WF_STK_R) { p.ax = p.x - ox / d * WF_STK_R; p.ay = p.y - oy / d * WF_STK_R; }
      if (sl.id === 'aim') wfAimMoveAt = performance.now(); return; }
    if (sl.id === 'move') { const a = wfAlong('move', dx, dy); wfSlide(a * Math.max(.8, wfK(e.pointerId, a, e.timeStamp))); return; }
    wfAimMoveAt = performance.now();
    if (aimMode === 'wfGlide') { const a = wfAlong('aim', dx, dy); setAimAng(aimAng + a / wfAimLen() * wfK(e.pointerId, a, e.timeStamp) * wfHighK(e.clientY) * wfRange); return; }
    // pointer: his natural 25 deg arc moves the target straight sideways; pushing across the arc moves it up/down
    const ca = Math.cos(WF_AIM_ROT), sa = Math.sin(WF_AIM_ROT), u = dx * ca + dy * sa, v = -dx * sa + dy * ca, k = WF_PT_GAIN * wfK(e.pointerId, Math.hypot(u, v), e.timeStamp);
    wfTInit(); wfT.x += u * k; wfT.y += v * k; wfTClamp(); const c = cannon(); setAimAng(Math.atan2(wfT.y - c.y, wfT.x - c.x));
  }
  function wfStep() {   // every frame: thumbstick rates, and the pointer keeps the barrel on its target while the cannon slides
    const t = performance.now() / 1000, dt = Math.min(.05, t - (wfStep.t || t)); wfStep.t = t; if (G.paused) return;
    if (aimMode === 'wfStick') for (const p of wfP.values()) { const k = wfTilt(p, p.id); if (!k) continue;
      if (p.id === 'aim') wfAimMoveAt = performance.now();
      if (p.id === 'aim') setAimAng(aimAng + k * WF_STK_AIM * dt); else railTarget = clamp(railTarget + k * WF_STK_RAIL * dt * (W - 2 * RAIL_PAD) / W, 0, 1); }
    if (aimMode === 'wfPoint') { wfTInit(); wfTClamp(); const c = cannon(); setAimAng(Math.atan2(wfT.y - c.y, wfT.x - c.x)); } else wfT.x = null;
  }
  // GLIDE LOOK = SILK RAIL (Phill picked it, Dec 20; ChatGPT's design, StackFall-Joystick-Graphics-v1): a solid 1 px rail +/-105 px through
  // the touch-down point along the thumb's line (alpha .4), even 6 px ticks every 18 px (alpha .52) that slide with the aim / cannon, and a
  // 16 px thumb ring (1.3 px, alpha .8): cream when pressed, ice #BFF3FF while moving. Fades in over 90 ms (ease-out) and out over 130 ms
  // (ease-in) after release; drawing only, input is never delayed. No fill, blur or shadow.
  const SILK_L = 105, SILK_TICK = 18;
  function silkRail(p, r, k) {
    if (k <= 0) return; const ca = Math.cos(r), sa = Math.sin(r), val = p.id === 'aim' ? (aimAng - AIM_MIN) / wfRange : railX, ph = ((val * wfAimLen()) % SILK_TICK + SILK_TICK) % SILK_TICK;
    const cq = CALM() ? .7 : 1, ink = SKIN && SKIN.ui ? SKIN.ui.ink : '#FDE8B9'; g.save(); g.lineCap = 'round'; g.lineWidth = 1; g.strokeStyle = rgba(ink, .4 * k * cq);
    g.beginPath(); g.moveTo(p.ax - ca * SILK_L, p.ay - sa * SILK_L); g.lineTo(p.ax + ca * SILK_L, p.ay + sa * SILK_L); g.stroke();
    g.strokeStyle = rgba(ink, .52 * k * cq); g.beginPath();
    for (let d = -SILK_L + ph; d <= SILK_L; d += SILK_TICK) { const cx = p.ax + ca * d, cy = p.ay + sa * d; g.moveTo(cx + sa * 3, cy - ca * 3); g.lineTo(cx - sa * 3, cy + ca * 3); }
    g.stroke(); const moving = performance.now() - (p.mv || -1e9) < 120;
    if (SKIN && SKIN.touch) { SKIN.touch(g, p.x, p.y, now(), k); g.restore(); return; } g.lineWidth = 1.3; g.strokeStyle = rgba(moving ? '#BFF3FF' : ink, .8 * k); g.beginPath(); g.arc(p.x, p.y, 16, 0, 7); g.stroke(); g.restore();
  }
  // GLIDE LOOK v2 = CAPILLARY BLOOM (Phill picked it, Dec 20; Dot's design, StackFall-Joystick-Graphics-v2): liquid beads pulled through
  // invisible glass. A split meniscus (two facing arcs) rides the thumb's projected spot on its line; behind it, two thin meniscus threads and
  // a few beads trail the way you came, longer and with more beads the faster you drag (aim: cold ice #BFF3FF, cannon: warm amber #F2C46D).
  // Visual only: the head follows the thumb instantly; only the trail's intensity eases (EMA ~50 ms). Enter 90 ms ease-out cubic, release
  // 140 ms quadratic. Silk Rail (silkRail) is kept for reference but no longer drawn.
  const CAP_COL = { aim: '#BFF3FF', move: '#F2C46D' }, CAP_BEAD_V = [5, -7, 9, -5, 7, -9];
  function capArcs(x, y, r, R, lw, a, col) {   // two facing ~80 deg arcs (open left/right), in the rotated local frame
    g.strokeStyle = rgba(col, a); g.lineWidth = lw; g.beginPath(); g.arc(x, y, R, -Math.PI / 2 - .7, -Math.PI / 2 + .7); g.moveTo(x + Math.cos(Math.PI / 2 + .7) * R, y + Math.sin(Math.PI / 2 + .7) * R); g.arc(x, y, R, Math.PI / 2 + .7, Math.PI / 2 - .7, true); g.stroke(); }
  function capIdle(x, y, r, col) { g.save(); g.translate(x, y); g.rotate(r); g.lineCap = 'round'; capArcs(0, 0, r, 6, 1.2, .39, col);
    g.fillStyle = rgba(col, .32); g.beginPath(); g.arc(-12, 0, 1, 0, 7); g.arc(12, 0, 1, 0, 7); g.fill(); g.restore(); }
  function capBloom(p, r, k, dt) {
    if (k <= 0) return; const ca = Math.cos(r), sa = Math.sin(r), aim = p.id === 'aim', col = CAP_COL[aim ? 'aim' : 'move'];
    const s = (p.x - p.ax) * ca + (p.y - p.ay) * sa;   // signed travel along the thumb's line from touch-down
    if (dt > 0 && !p.up) { const v = (s - (p.cs ?? s)) / Math.max(dt, .001); p.cs = s; const e = 1 - Math.exp(-dt / .05); p.cv = (p.cv || 0) + (v - (p.cv || 0)) * e;
      if (Math.abs(p.cv) > 15) p.cd = Math.sign(p.cv); p.ct = (p.ct || 0) + ((Math.abs(p.cv) > 20 ? 1 : 0) - (p.ct || 0)) * (1 - Math.exp(-dt / .12)); }
    const sp = Math.abs(p.cv || 0), f = clamp((sp - 180) / 300, 0, 1), ti = (p.ct || 0) * k, dir = p.cd || 1;
    g.save(); g.translate(p.ax, p.ay); g.rotate(r); g.translate(s, 0); g.scale(dir, 1); g.lineCap = 'round'; g.lineJoin = 'round';
    const hr = aim ? 8 : 7, grow = .7 + .3 * k;
    capArcs(0, 0, 0, hr * grow, 1.35, (.65 + .07 * f) * k, col); capArcs(0, 0, 0, (hr + 3) * grow, .75, .2 * k, col);
    if (ti > .02) {
      const L = 31 + ((aim ? 48 : 40) - 31) * f;   // threads trail behind the head (local -x after the flip)
      g.strokeStyle = rgba(col, (.32 + .11 * f) * ti); g.lineWidth = 1.05; g.beginPath();
      g.moveTo(-2, -6); g.quadraticCurveTo(-L / 2, -13, -L, -4); g.moveTo(-2, 6); g.quadraticCurveTo(-L / 2, 12, -L, 4); g.stroke();
      const nb = Math.round(3 + ((aim ? 6 : 4) - 3) * f);
      for (let i = 0; i < nb; i++) { g.fillStyle = rgba(col, (.47 - .062 * i) * ti); g.beginPath(); g.arc(-10 - 7 * i, CAP_BEAD_V[i], i < 2 ? 1.55 : 1, 0, 7); g.fill(); } }
    g.restore();
  }
  function drawWF() {   // thin wireframes only; ghost outlines show where the thumbs naturally rest while no thumb is down
    const td = tdNow(), C = (a) => rgba(SKIN && SKIN.ui ? SKIN.ui.ink : '#FDE8B9', a), held = [...wfP.values()], t = performance.now() / 1000; wfDT = Math.min(.05, t - (drawWF.t || t)); drawWF.t = t;
    g.save(); g.lineWidth = 1.2; g.lineCap = 'round';
    const line = (x, y, r, L, a, dash) => { g.strokeStyle = C(a); g.setLineDash(dash || []); g.beginPath(); g.moveTo(x - Math.cos(r) * L, y - Math.sin(r) * L); g.lineTo(x + Math.cos(r) * L, y + Math.sin(r) * L); g.stroke(); g.setLineDash([]); };
    const ring = (x, y, R, a, dash) => { g.strokeStyle = C(a); g.setLineDash(dash || []); g.beginPath(); g.arc(x, y, R, 0, 7); g.stroke(); g.setLineDash([]); };
    for (const id of ['aim', 'move']) { if (held.some((p) => p.id === id)) continue;   // resting ghost: an oval on his natural line at his rest spot
      const x = id === 'aim' ? W - td.aim.fr : td.move.fl, y = H - (id === 'aim' ? td.aim.up : td.move.up), r = wfAxis(id);
      if (aimMode === 'wfGlide') { capIdle(x, y, r, CAP_COL[id]); continue; }   // Capillary Bloom resting meniscus
      g.strokeStyle = C(.16); g.setLineDash([4, 6]); g.beginPath(); g.ellipse(x, y, TD.REACH90 * (id === 'aim' ? 1 : .85), 26, r, 0, 7); g.stroke(); g.setLineDash([]); line(x, y, r, 18, .22); }
    for (const p of held) { const r = wfAxis(p.id);
      if (aimMode === 'wfGlide') { const u = Math.min(1, (performance.now() - p.t0) / 90); capBloom(p, r, 1 - (1 - u) ** 3, wfDT); }
      else if (aimMode === 'wfStick') {   // outer ring, dead zone, the line that counts, knob, and a bar for how hard it's tilted
        const ox = p.x - p.ax, oy = p.y - p.ay, k = wfTilt(p, p.id);
        ring(p.ax, p.ay, WF_STK_R, .4); ring(p.ax, p.ay, WF_STK_DEAD + 2, .3, [2, 3]); line(p.ax, p.ay, r, WF_STK_R, .3, [3, 5]);
        g.strokeStyle = C(.9); g.lineWidth = 3; g.beginPath(); g.moveTo(p.ax, p.ay); g.lineTo(p.ax + Math.cos(r) * k * WF_STK_R, p.ay + Math.sin(r) * k * WF_STK_R); g.stroke(); g.lineWidth = 1.2;
        ring(p.ax + ox, p.ay + oy, 15, .85); }
      else { ring(p.x, p.y, 16, p.id === 'aim' ? .5 : .8); if (p.id === 'move') line(p.ax, p.ay, r, TD.REACH90 * .85, .3); } }
    for (let i = wfGone.length - 1; i >= 0; i--) { const q = wfGone[i], u = (performance.now() - q.up) / 140; if (u >= 1 || aimMode !== 'wfGlide') { wfGone.splice(i, 1); continue; } capBloom(q, wfAxis(q.id), Math.min(1, (q.up - q.t0) / 90) * (1 - u) * (1 - u), 0); }
    if (aimMode === 'wfPoint') { wfTInit(); const on = held.some((p) => p.id === 'aim'), x = wfT.x, y = wfT.y;   // the target crosshair on the field
      ring(x, y, 12, on ? .9 : .5); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + (on ? 0 : t * .4); g.strokeStyle = C(on ? .9 : .5); g.beginPath(); g.moveTo(x + Math.cos(a) * 6, y + Math.sin(a) * 6); g.lineTo(x + Math.cos(a) * 18, y + Math.sin(a) * 18); g.stroke(); } }
    g.restore();
  }
  // CROSSHAIR (Claude's concept, Dec 11): you don't steer an angle, you put a crosshair where you want the light to go. The right thumb moves
  // it like a laptop cursor (XH_GAIN x the FIT ballistics), the barrel always points at it, and it stays put when the left thumb slides the
  // cannon, so the laser keeps hitting the spot you chose. Put it on a wall to bank.
  const XH_GAIN = 2.2, xh = { x: null, y: null };
  const xhInit = () => { if (xh.x != null) return; const c = cannon(); xh.x = c.x + Math.cos(aimAng) * 320; xh.y = c.y + Math.sin(aimAng) * 320; };
  const xhClamp = () => { const c = cannon(); xh.x = clamp(xh.x, 6, W - 6); xh.y = clamp(xh.y, 4, c.y - 30); };
  const xhAim = () => { xhInit(); xhClamp(); const c = cannon(); setAimAng(Math.atan2(xh.y - c.y, xh.x - c.x)); };
  // THUMB RECORDER (Phill, Dec 11): with "Record my thumbs" on, touches, aim and hits are saved in chunks to this test page's database
  // (collection "thumbs") so Claude can calibrate the "Fast center slow edges" joystick. Off by default; nothing else is kept.
  const REC = { on: false, buf: [], n: 0, sess: Date.now().toString(36), next: 0, db: null, nextS: 0 };
  { const cb = $('gRec'); if (cb) { cb.checked = false; cb.onchange = () => { REC.on = cb.checked; if (!REC.on) { recFlush(); setTimeout(thumbSumAll, 1500); } else recDb(); }; } }
  function recDb() { if (REC.db || !window.claude || !window.claude.use) return; window.claude.use('db').then((d) => { REC.db = d; }).catch(() => {}); }
  const r3 = (v) => Math.round(v * 1000) / 1000;
  function recPush(a) { if (REC.on) REC.buf.push(a); }
  function recFlush() {
    if (!REC.buf.length) return; const ev = REC.buf; REC.buf = [];
    const doc = { sess: REC.sess, n: REC.n++, W, H, mode: aimMode, fold: foldMode(), at: Date.now(), ev: JSON.stringify(ev) };
    if (REC.db) REC.db.collection('thumbs').doc(`${doc.sess}-${String(doc.n).padStart(4, '0')}`).set(doc).catch(() => {});
    else { recDb(); try { const k = 'bhd.sf.rec'; const old = JSON.parse(localStorage.getItem(k) || '[]'); old.push(doc); localStorage.setItem(k, JSON.stringify(old.slice(-40))); } catch (e) {} }
  }
  function recCtl(x, y) {   // which control a touch landed on
    if (!foldMode()) return 'slab'; if (aimMode === 'blocksSlider') return y > blockTop() ? (x > W / 2 ? 'aim' : 'move') : 'other';
    if (floatOn()) return y < 56 ? 'other' : (x > W / 2) !== isOrbs() ? 'aim' : 'move'; const [mv, am] = foldSliders();
    if (joyOn() ? inJoy(x, y) : x > am.x0 - 30 && x < am.x1 + 30 && Math.abs(y - am.y) < 34) return 'aim';
    if (x > mv.x0 - 30 && x < mv.x1 + 30 && Math.abs(y - mv.y) < 34) return 'move'; return 'other';
  }
  const recPtr = new Map();
  for (const ty of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) window.addEventListener(ty, (e) => {
    if (!REC.on || !G.on) return; const t = now(), x = e.clientX, y = e.clientY;
    if (ty === 'pointerdown') recPtr.set(e.pointerId, recCtl(x, y)); const ctl = recPtr.get(e.pointerId); if (!ctl) return;
    if (ty === 'pointermove' && !e.buttons && e.pointerType === 'mouse') return;
    const p = joyOn() ? joyPad() : null, d = p ? r3(Math.hypot(x - p.cx, y - p.cy) / p.R) : null;
    recPush(['p', r3(t), ty[7] || 'd', ctl, r3(x / W), r3(y / H), d, r3(aimAng)]);   // d = distance from the pad centre in pad radii
    if (ty === 'pointerup' || ty === 'pointercancel') recPtr.delete(e.pointerId);
  }, true);
  function recSample(t) {   // 30 times a second: aim, cannon, whether light is in a shape, the level and the danger
    if (!REC.on) return; if (t >= REC.nextS) { REC.nextS = t + 1 / 30;
      const lit = G.stacks.some((o) => o.lightAt && t - o.lightAt < .12), low = G.stacks.reduce((m, o) => Math.max(m, (o.y + (o.R || 0)) / H), 0);
      recPush(['s', r3(t), r3(aimAng), r3(railX), lit ? 1 : 0, G.world || 0, G.lvlNow || 0, G.stacks.length, r3(low)]); }
    if (t >= REC.next) { REC.next = t + 15; recFlush(); }
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden && REC.on) recFlush(); if (document.hidden && G.on && !G.over && !G.paused && window.SF) sfEmit('autopause', {}); });
  // THUMB SUMMARY (Dec 11): the raw recording is too big to read whole, so the page boils each session down to one small doc in
  // "thumbsum" (where the aim thumb sits on the pad, how far it reaches, stroke sizes and speeds, overshoots, time to light a shape, clears/deaths).
  function thumbSummarize(docs) {
    const ev = []; let W0 = 0, H0 = 0, mode = '', fold = false; docs.sort((a, b) => a.n - b.n);
    for (const d of docs) { W0 = d.W; H0 = d.H; mode = d.mode; fold = d.fold; try { for (const e of JSON.parse(d.ev)) { e.W = d.W; e.H = d.H; ev.push(e); } } catch (e) {} }
    if (!ev.length) return null; ev.sort((a, b) => a[1] - b[1]);
    const rx = W0 * JOY_RX, ry = H0 * JOY_RY, pcx = W0 - rx * .42, pcy = H0 - ry * .42, R = Math.min(rx, ry) * .62, D = 180 / Math.PI;
    const q = (a, f) => { if (!a.length) return null; const b = [...a].sort((x, y) => x - y); return +b[Math.min(b.length - 1, Math.floor(f * b.length))].toFixed(3); };
    const r2 = (v) => Math.round(v * 100) / 100;
    const aimP = ev.filter((e) => e[0] === 'p' && e[3] === 'aim'), moveP = ev.filter((e) => e[0] === 'p' && e[3] === 'move'), S = ev.filter((e) => e[0] === 's');
    const rel = (e) => [(e[4] * W0 - pcx) / R, (e[5] * H0 - pcy) / R];
    // heat map of the aim thumb, in pad radii around the pad centre (-1.5..1.5, 12 x 12 cells; row 0 = top)
    const G = 12, heat = Array.from({ length: G }, () => Array(G).fill(0)), downs = [];
    for (const e of aimP) { const [u, v] = rel(e), i = Math.floor((v + 1.5) / 3 * G), j = Math.floor((u + 1.5) / 3 * G); if (i >= 0 && i < G && j >= 0 && j < G) heat[i][j]++; if (e[2] === 'd' && downs.length < 80) downs.push([r2(u), r2(v)]); }
    const us = aimP.map((e) => rel(e)[0]), vs = aimP.map((e) => rel(e)[1]), ds = aimP.map((e) => Math.hypot(...rel(e)));
    const dHist = [0, 0, 0, 0, 0, 0, 0, 0]; for (const d of ds) dHist[Math.min(7, Math.floor(d / .2))]++;
    // per distance band: thumb speed and aim change per px
    const bands = Array.from({ length: 6 }, () => ({ n: 0, px: 0, deg: 0, sp: [] }));
    for (let k = 1; k < aimP.length; k++) { const a = aimP[k], b = aimP[k - 1]; if (a[2] !== 'm' || b[1] > a[1] || a[1] - b[1] > .1) continue;
      const dx = (a[4] - b[4]) * W0, dt = Math.max(.004, a[1] - b[1]), bd = bands[Math.min(5, Math.floor(Math.hypot(...rel(a)) / .25))]; bd.n++; bd.px += Math.abs(dx); bd.deg += Math.abs(a[7] - b[7]) * D; bd.sp.push(Math.abs(dx) / dt); }
    const bandOut = bands.map((b, i) => ({ d: `${i * .25}-${(i + 1) * .25}`, n: b.n, degPerPx: b.px ? r2(b.deg / b.px) : null, speedMed: q(b.sp, .5), speedP90: q(b.sp, .9) }));
    // aim strokes from the 30/s samples: runs of aim change in one direction, split by >150 ms still or a reversal
    const strokes = []; let cur = null;
    for (let k = 1; k < S.length; k++) { const da = (S[k][2] - S[k - 1][2]) * D, t = S[k][1];
      if (Math.abs(da) < .05) { if (cur && t - cur.t1 > .15) { strokes.push(cur); cur = null; } continue; }
      const sg = Math.sign(da); if (cur && (sg !== cur.sg || t - cur.t1 > .15)) { strokes.push(cur); cur = null; }
      if (!cur) cur = { t0: S[k - 1][1], t1: t, sg, deg: 0, peak: 0, lit0: S[k - 1][4] }; cur.deg += Math.abs(da); cur.t1 = t; cur.peak = Math.max(cur.peak, Math.abs(da) / Math.max(.01, t - S[k - 1][1])); }
    if (cur) strokes.push(cur);
    const litAt = (t) => { for (const s of S) if (s[1] >= t) return s[4]; return 0; };
    const timeToLit = (t) => { for (const s of S) { if (s[1] < t) continue; if (s[1] > t + 2) return null; if (s[4]) return s[1] - t; } return null; };
    const sizeH = { '<1': 0, '1-3': 0, '3-10': 0, '10-30': 0, '30+': 0 }; let over = 0, overRatio = [], ttl = [], litEnd = 0;
    strokes.forEach((st, i) => { const g = st.deg; sizeH[g < 1 ? '<1' : g < 3 ? '1-3' : g < 10 ? '3-10' : g < 30 ? '10-30' : '30+']++;
      const nx = strokes[i + 1]; if (nx && nx.sg !== st.sg && nx.t0 - st.t1 < .4) { over++; overRatio.push(nx.deg / Math.max(.1, g)); }
      const tl = timeToLit(st.t1); if (tl != null) ttl.push(tl); if (litAt(st.t1 + .05)) litEnd++; });
    const big = strokes.filter((s) => s.deg >= 10);
    const bigFollow = big.map((s) => { const after = strokes.filter((x) => x.t0 > s.t1 && x.t0 - s.t1 < 1.2); return { deg: r2(s.deg), ms: Math.round((s.t1 - s.t0) * 1000), fixes: after.length, fixDeg: r2(after.reduce((m, x) => m + x.deg, 0)), lit: litAt(s.t1 + .05) }; });
    // light: share of time a shape is lit, overall and while the aim thumb is down
    let litN = 0; for (const s of S) litN += s[4];
    const outcomes = ev.filter((e) => e[0] === 'c' || e[0] === 'x' || e[0] === 'l').map((e) => [e[0], r2(e[1]), e[2], e[3]]);
    const mx = moveP.map((e) => e[4]);
    // SCREEN-WIDE (Phill, Dec 11): where each thumb is on the whole screen, in screen fractions (16 x 16 grid, row 0 = top)
    const scr = {}; for (const ctl of ['aim', 'move', 'other', 'slab']) { const P = ev.filter((e) => e[0] === 'p' && e[3] === ctl); if (!P.length) continue;
      const GS = 16, hm = Array.from({ length: GS }, () => Array(GS).fill(0)); for (const e of P) hm[Math.min(GS - 1, Math.floor(e[5] * GS))][Math.min(GS - 1, Math.floor(e[4] * GS))]++;
      const X = P.map((e) => e[4]), Y = P.map((e) => e[5]), dn = P.filter((e) => e[2] === 'd').map((e) => [r2(e[4]), r2(e[5])]);
      let lit = null; if (ctl === 'aim') { lit = Array.from({ length: GS }, () => Array(GS).fill(0)); let si = 0;
        for (const e of P) { while (si < S.length - 1 && S[si + 1][1] <= e[1]) si++; if (S[si] && S[si][4]) lit[Math.min(GS - 1, Math.floor(e[5] * GS))][Math.min(GS - 1, Math.floor(e[4] * GS))]++; }
        lit = lit.map((row, i) => row.map((v, j) => hm[i][j] >= 15 ? r2(v / hm[i][j]) : null)); }
      scr[ctl] = { n: P.length, downs: dn.length, litShare: lit, x: [q(X, .1), q(X, .5), q(X, .9)], y: [q(Y, .1), q(Y, .5), q(Y, .9)], heat: hm, downPts: dn.slice(0, 60) }; }
    // CORNER-ANCHORED (Phill, Dec 11): the screen size can change mid-run (full screen on/off) while his hands stay put, so thumbs are
    // also measured in px from the bottom corners: aim from the bottom-RIGHT, move from the bottom-LEFT. 30 px cells, 14 across x 10 up.
    const corner = {}, CS = 30, CX = 14, CY = 10; let si2 = 0;
    for (const ctl of ['aim', 'move']) { const P = ev.filter((e) => e[0] === 'p' && e[3] === ctl); if (!P.length) continue;
      const hm = Array.from({ length: CY }, () => Array(CX).fill(0)), lt = Array.from({ length: CY }, () => Array(CX).fill(0)), dxs = [], dys = [], sizes = {}; si2 = 0;
      for (const e of P) { const fx = ctl === 'aim' ? e.W - e[4] * e.W : e[4] * e.W, fy = e.H - e[5] * e.H; dxs.push(fx); dys.push(fy); sizes[e.W + 'x' + e.H] = (sizes[e.W + 'x' + e.H] || 0) + 1;
        const r = Math.floor(fy / CS), c = Math.floor(fx / CS); if (r < 0 || r >= CY || c < 0 || c >= CX) continue; hm[r][c]++;
        while (si2 < S.length - 1 && S[si2 + 1][1] <= e[1]) si2++; if (S[si2] && S[si2][4]) lt[r][c]++; }
      corner[ctl] = { sizes, fromSide: [q(dxs, .1), q(dxs, .5), q(dxs, .9)], fromBottom: [q(dys, .1), q(dys, .5), q(dys, .9)], cell: CS, heat: hm,
        litShare: ctl === 'aim' ? lt.map((row, i) => row.map((v, j) => hm[i][j] >= 15 ? r2(v / hm[i][j]) : null)) : null }; }
    // per touch: how far the thumb travels from where it landed (screen px), for float mode
    const reach = []; { const st = {}; let id = 0; for (const e of aimP) { if (e[2] === 'd') st.c = [e[4] * W0, e[5] * H0]; else if (st.c) reach.push(Math.hypot(e[4] * W0 - st.c[0], e[5] * H0 - st.c[1])); } }
    return { sess: docs[0].sess, chunks: docs.length, W: W0, H: H0, mode, fold, secs: r2(ev[ev.length - 1][1] - ev[0][1]), pad: { cx: r2(pcx / W0), cy: r2(pcy / H0), R: Math.round(R) },
      aim: { events: aimP.length, downs: aimP.filter((e) => e[2] === 'd').length, uMed: q(us, .5), vMed: q(vs, .5), uP10: q(us, .1), uP90: q(us, .9), vP10: q(vs, .1), vP90: q(vs, .9), dMed: q(ds, .5), dP90: q(ds, .9), dMax: q(ds, 1), dHist, heat, downs, bands: bandOut },
      strokes: { n: strokes.length, sizeH, overshoots: over, overRatioMed: q(overRatio, .5), timeToLitMed: q(ttl, .5), timeToLitP90: q(ttl, .9), endLitShare: strokes.length ? r2(litEnd / strokes.length) : null, big: bigFollow.slice(0, 60) },
      lit: { share: S.length ? r2(litN / S.length) : null }, screen: scr, reachFromDown: { med: q(reach, .5), p90: q(reach, .9), max: q(reach, 1) }, corner, v: 4, move: { events: moveP.length, xMed: q(mx, .5), xP10: q(mx, .1), xP90: q(mx, .9) }, outcomes: outcomes.slice(0, 200) };
  }
  async function thumbSumAll() {   // summarise any recorded session that has no summary yet (runs when the page opens and when recording stops)
    if (!REC.db) return; try {
      const snap = await REC.db.collection('thumbs').get(), by = {}; for (const d of snap.docs) { const x = d.data(); (by[x.sess] = by[x.sess] || []).push(x); }
      const done = await REC.db.collection('thumbsum').get(), have = new Set(done.docs.map((d) => d.data().sess + ':' + d.data().chunks + ':' + (d.data().v || 1)));
      for (const sess in by) { if (sess === REC.sess && REC.on) continue; if (have.has(sess + ':' + by[sess].length + ':4')) continue; const sm = thumbSummarize(by[sess]); if (sm) await REC.db.collection('thumbsum').doc(sess).set({ sess, chunks: sm.chunks, v: 4, at: Date.now(), sum: JSON.stringify(sm) }); }
    } catch (e) {}
  }
  const thumbBoot = (k) => { if (window.claude && window.claude.use) window.claude.use('db').then((d) => { if (d) { REC.db = d; thumbSumAll(); } }).catch(() => {}); else if (k < 5) setTimeout(() => thumbBoot(k + 1), 1500); };
  thumbBoot(0);
  { const cb = $('gSliders'); if (cb) { cb.checked = sliderPref; cb.onchange = () => { sliderPref = cb.checked; try { localStorage.setItem('bhd.sf.sliders', sliderPref ? '1' : '0'); } catch (e) {} }; } }
  function foldSliders() {
    const len = Math.min(W * .27, 280), y = H - stripH() - 62;
    return [{ id: 'move', x0: W * .18 - len / 2, x1: W * .18 + len / 2, y }, { id: 'aim', x0: W * .8 - len / 2, x1: W * .8 + len / 2, y }];
  }
  const foldVal = (sl) => sl.id === 'move' ? clamp((railX * W - RAIL_PAD) / (W - 2 * RAIL_PAD), 0, 1) : clamp((aimAng - AIM_MIN) / (AIM_MAX - AIM_MIN), 0, 1);
  const foldHeld = new Map();   // pointer id -> slider
  function foldSet(sl, x) {
    const u = clamp((x - sl.x0) / (sl.x1 - sl.x0), 0, 1);
    if (sl.id === 'move') railTarget = (RAIL_PAD + u * (W - 2 * RAIL_PAD)) / W; else setAimAng(AIM_MIN + u * (AIM_MAX - AIM_MIN));
  }
  cv.addEventListener('pointerdown', (e) => {
    if (!ctx || !foldMode() || (typeof B !== 'undefined' && B.on)) return;
    if (floatOn()) { if (e.clientY < 56) return; const fs = foldSliders().find((q) => q.id === ((e.clientX > W / 2) !== isOrbs() ? 'aim' : 'move'));
      e.stopImmediatePropagation(); cv.setPointerCapture(e.pointerId); foldHeld.set(e.pointerId, fs); floatC.set(e.pointerId, { x: e.clientX, y: e.clientY }); foldLastX.set(e.pointerId, e.clientX); if (WF_SET.has(aimMode)) wfDown(e, fs); if (aimMode === 'raw' && fs.id === 'aim') rawAim(e.clientX); return; }
    const sl = aimMode === 'blocksSlider' ? (e.clientY > blockTop() ? foldSliders().find((q) => q.id === (e.clientX > W / 2 ? 'aim' : 'move')) : null)   // blocks: anywhere in a block works like its slider
      : foldSliders().find((q) => q.id === 'aim' && joyOn() ? inJoy(e.clientX, e.clientY) : e.clientX > q.x0 - 30 && e.clientX < q.x1 + 30 && Math.abs(e.clientY - q.y) < 34); if (!sl) return;
    e.stopImmediatePropagation(); cv.setPointerCapture(e.pointerId); foldHeld.set(e.pointerId, sl); if (sl.id === 'aim' && joyOn()) foldJoy.set(e.pointerId, { x: e.clientX, y: e.clientY }); else foldSet(sl, e.clientX);
    if (sl.id === 'aim' && !G.on) firing = { key: true };   // in the toy, holding the aim handle fires (like holding the aim thumb)
  }, true);
  // FINE AIM (Phill, Dec 11, v3): thumb scrub. After the first touch the aim slider moves by thumb travel, and the further the thumb is dragged
  // BELOW the slider, the finer each px is (full speed within FINE_NEAR px, down to 1/FINE_MAX near the bottom edge). The move slider is unchanged.
  const FINE_NEAR = 20, FINE_MAX = 5, foldLastX = new Map();
  const fineK = (sl, y) => { const far = Math.max(FINE_NEAR + 40, Math.min(150, H - sl.y - 12)), dn = clamp((y - sl.y - FINE_NEAR) / (far - FINE_NEAR), 0, 1); return 1 / (1 + (FINE_MAX - 1) * dn); };
  cv.addEventListener('pointermove', (e) => { const sl = foldHeld.get(e.pointerId); if (!sl) return; e.stopImmediatePropagation();
    if (sl.id !== 'aim' && !floatOn()) { foldSet(sl, e.clientX); return; }
    const lx = foldLastX.has(e.pointerId) ? foldLastX.get(e.pointerId) : e.clientX; foldLastX.set(e.pointerId, e.clientX);
    if (floatOn()) { const dx = e.clientX - lx;
      const fc = floatC.get(e.pointerId), ly = fc.ly ?? e.clientY, dy = e.clientY - ly; fc.ly = e.clientY;
      if (WF_SET.has(aimMode)) { wfMove(e, sl, dx, dy); return; }
      if (aimMode === 'reticle' && sl.id === 'aim') { xhInit(); const k = XH_GAIN * fitK(e.pointerId, Math.hypot(dx, dy) * (dx + dy >= 0 ? 1 : -1), e.timeStamp); xh.x += dx * k; xh.y += dy * k; xhAim(); return; }
      if ((aimMode === 'blocksDuo3' || aimMode === 'blocksDuo4' || aimMode === 'sprawl' || aimMode === 'bankDuo') && sl.id === 'move') { const bank = aimMode === 'bankDuo';   // DUO 3 (Phill, Dec 11): duo, plus the LEFT thumb can steer the aim. His cannon thumb slid
        // along a line tilted ~MOVE_ROT (his recordings), so motion along it slides exactly as before; a push across it (beyond DUO_DEAD x the
        // along part) turns the aim at DUO3_K of the right thumb's rate, FIT speeds: up = aim right, down = aim left.
        const mr = moveRot(), ca = Math.cos(mr), sa = Math.sin(mr), along = dx * ca + dy * sa, across = dx * sa - dy * ca, ac = Math.sign(across) * Math.max(0, Math.abs(across) - DUO_DEAD * Math.abs(along));
        railTarget = clamp(railTarget + along / (sl.x1 - sl.x0) * (W - 2 * RAIL_PAD) / W * Math.max(bank ? BANK_SLIDE_FLOOR : .8, fitK(e.pointerId, along, e.timeStamp)), 0, 1);
        if (ac) { const as = foldSliders().find((q) => q.id === 'aim'); setAimAng(AIM_MIN + clamp(foldVal(as) + ac * (bank ? BANK_LEFT_K * bankK() : DUO3_K) / (as.x1 - as.x0) * fitK('a' + e.pointerId, ac, e.timeStamp), 0, 1) * (AIM_MAX - AIM_MIN)); }
        return; }
      if (sl.id === 'move' && !isOrbs()) { railTarget = clamp(railTarget + dx / (sl.x1 - sl.x0) * (W - 2 * RAIL_PAD) / W * (fitFloat() || aimMode === 'reticle' ? Math.max(.8, fitK(e.pointerId, dx, e.timeStamp)) : 1), 0, 1); return; }
      if (aimMode === 'blocksDuo2' && sl.id === 'aim') {   // DUO 2 (Phill, Dec 11): the right thumb's sideways motion slides the cannon exactly like
        // the left thumb (same formula), and its up/down motion aims (FIT speeds): down = aim right, up = aim left, the way his thumb ran down
        // to the right while aiming right in his no-calibration run.
        const ms = foldSliders().find((q) => q.id === 'move');
        railTarget = clamp(railTarget + dx / (ms.x1 - ms.x0) * (W - 2 * RAIL_PAD) / W * Math.max(.8, fitK('s' + e.pointerId, dx, e.timeStamp)), 0, 1);
        if (dy) setAimAng(AIM_MIN + clamp(foldVal(sl) + dy * DUO2_K / (sl.x1 - sl.x0) * fitK(e.pointerId, dy, e.timeStamp), 0, 1) * (AIM_MAX - AIM_MIN)); return; }
      if ((aimMode === 'blocksDuo' || aimMode === 'blocksDuo3' || aimMode === 'blocksDuo4' || aimMode === 'sprawl' || aimMode === 'bankDuo') && sl.id === 'aim') {   // DUO (Phill, Dec 11): right thumb aims AND slides. In his no-calibration run the aim
        // thumb swept a line tilted DUO_ROT (down to the right), so motion along that line aims (FIT speeds) and only a deliberate push across
        // it (beyond DUO_DEAD x the along part, so normal aim strokes don't wobble the cannon) slides the cannon: up/right = right, down/left = left.
        const ca = Math.cos(DUO_ROT), sa = Math.sin(DUO_ROT), along = dx * ca + dy * sa, across = dx * sa - dy * ca, ac = Math.sign(across) * Math.max(0, Math.abs(across) - DUO_DEAD * Math.abs(along));
        setAimAng(AIM_MIN + clamp(foldVal(sl) + along / (sl.x1 - sl.x0) * fitK(e.pointerId, along, e.timeStamp) * (aimMode === 'bankDuo' ? bankK() : 1), 0, 1) * (AIM_MAX - AIM_MIN));
        if (ac) railTarget = clamp(railTarget + ac * DUO_SLIDE / (sl.x1 - sl.x0) * (W - 2 * RAIL_PAD) / W, 0, 1); return; }
      if ((aimMode === 'orbsFit' || fitFloat()) && sl.id === 'aim') { setAimAng(AIM_MIN + clamp(foldVal(sl) + dx / (sl.x1 - sl.x0) * fitK(e.pointerId, dx, e.timeStamp), 0, 1) * (AIM_MAX - AIM_MIN)); return; }
      if (aimMode === 'raw') { rawAim(e.clientX); return; }
      if (isOrbs() && sl.id === 'move') { orbMInit(); const bx = orbMBox(), mk = aimMode === 'orbsFit' ? Math.max(.8, fitK(e.pointerId, Math.hypot(dx, dy) * (dx + dy >= 0 ? 1 : -1), e.timeStamp)) : 1;
        orbM.x = clamp(orbM.x + dx * mk, bx.x0, bx.x1); orbM.y = clamp(orbM.y + dy * mk, bx.y0, bx.y1);
        railTarget = railX = clamp(orbM.x / W, 0, 1); return; }
      const jv = joyV.get(e.pointerId) || { t: e.timeStamp, v: 0 }, vdt = Math.max(1, e.timeStamp - jv.t) / 1000, vNow = jv.v * .6 + Math.abs(dx) / vdt * .4; joyV.set(e.pointerId, { t: e.timeStamp, v: vNow });
      setAimAng(AIM_MIN + clamp(foldVal(sl) + dx / (sl.x1 - sl.x0) * joyGain(sl, e.clientX, e.clientY, vNow, floatC.get(e.pointerId)) * (aimMode === 'custom' ? custFactor(e.clientX, e.clientY) : aimMode === 'custom2' ? custFactor2(e.clientX, e.clientY) : 1), 0, 1) * (AIM_MAX - AIM_MIN)); return; }
    if (joyOn()) foldJoy.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const jv = joyV.get(e.pointerId) || { t: e.timeStamp, v: 0 }, vdt = Math.max(1, e.timeStamp - jv.t) / 1000, vNow = jv.v * .6 + Math.abs(e.clientX - lx) / vdt * .4; joyV.set(e.pointerId, { t: e.timeStamp, v: vNow });
    const u = clamp(foldVal(sl) + (e.clientX - lx) / (sl.x1 - sl.x0) * (joyOn() ? joyGain(sl, e.clientX, e.clientY, vNow) : fitScrub() ? fitK(e.pointerId, e.clientX - lx, e.timeStamp) : fineK(sl, e.clientY)), 0, 1); setAimAng(AIM_MIN + u * (AIM_MAX - AIM_MIN)); }, true);
  const foldUp = (e) => { const sl = foldHeld.get(e.pointerId); if (!sl) return; e.stopImmediatePropagation(); foldHeld.delete(e.pointerId); foldLastX.delete(e.pointerId); foldJoy.delete(e.pointerId); joyV.delete(e.pointerId); floatC.delete(e.pointerId); fitS.delete(e.pointerId); fitS.delete('s' + e.pointerId); fitS.delete('a' + e.pointerId); { const q = wfP.get(e.pointerId); if (q) { q.up = performance.now(); wfGone.push(q); } } wfP.delete(e.pointerId); wfV.delete(e.pointerId);
    if (sl.id === 'aim' && firing && firing.key) firing = null; try { localStorage.setItem('bhd.toy.aim', aimAng); localStorage.setItem('bhd.toy.rail', railTarget); } catch (err) {} };
  cv.addEventListener('pointerup', foldUp, true); cv.addEventListener('pointercancel', foldUp, true);
  function drawJoy(sl, on) {   // round see-through pad; rings brighter where the aim is fast
    const p = joyPad(), th = [...foldJoy.values()][0], kx = on && th ? th.x : p.cx, ky = on && th ? th.y : p.cy;
    g.save(); g.beginPath(); g.ellipse(W, H, p.rx, p.ry, 0, Math.PI, Math.PI * 1.5); g.lineTo(W, H); g.closePath();
    g.fillStyle = rgba('#FDE8B9', on ? .05 : .03); g.fill(); g.strokeStyle = rgba('#FDE8B9', on ? .35 : .2); g.lineWidth = 1.5; g.stroke(); g.clip();   // the corner zone
    for (let i = 3; i >= 1; i--) { const d = i / 3, fast = aimMode !== 'joyFine' ? 1 - d + 1 / 3 : d;
      g.fillStyle = rgba('#FDE8B9', (on ? .05 : .03) + .06 * fast); g.beginPath(); g.arc(p.cx, p.cy, p.R * d, 0, 7); g.fill();
      g.strokeStyle = rgba('#FDE8B9', on ? .4 : .22); g.lineWidth = 1.2; g.stroke(); }
    g.fillStyle = rgba('#2a0f48', on ? .55 : .35); g.strokeStyle = rgba('#FDE8B9', on ? .95 : .6); g.lineWidth = 2;
    g.beginPath(); g.arc(kx, ky, on ? 21 : 18, 0, 7); g.fill(); g.stroke();
    const a = aimAng; g.strokeStyle = rgba('#FDE8B9', on ? .9 : .55); g.lineWidth = 2.5; g.beginPath(); g.moveTo(kx, ky + 4); g.lineTo(kx + Math.cos(a) * 11, ky + 4 + Math.sin(a) * 11); g.stroke();
    g.restore();
  }
  function drawOrbs() {   // left aim ball on its track, right free-floating cannon ball with decorative thrusters
    const held = [...foldHeld.values()], onA = held.some((q) => q.id === 'aim'), onM = held.some((q) => q.id === 'move'), t = performance.now() / 1000;
    const dt = Math.min(.05, orbM.t ? t - orbM.t : 0); orbM.t = t; orbMInit();
    const p = { x: orbM.x, y: orbM.y }, RB = 26;
    if (orbM.last && dt > 0) { orbM.vx = orbM.vx * .7 + (p.x - orbM.last.x) / dt * .3; orbM.vy = orbM.vy * .7 + (p.y - orbM.last.y) / dt * .3; } orbM.last = p;
    const spd = Math.hypot(orbM.vx, orbM.vy), bx = orbMBox(), jets = [];
    if (spd > 20) jets.push([Math.atan2(-orbM.vy, -orbM.vx), Math.min(1, spd / 400)]);   // main jet pushes out behind the motion
    if (spd > 60) { const sa = Math.atan2(orbM.vy, orbM.vx); jets.push([sa + Math.PI / 2, .3], [sa - Math.PI / 2, .3]); }   // side "stabilisers"
    if (p.x - bx.x0 < 12) jets.push([Math.PI, .5]); if (bx.x1 - p.x < 12) jets.push([0, .5]); if (p.y - bx.y0 < 12) jets.push([-Math.PI / 2, .5]); if (bx.y1 - p.y < 12) jets.push([Math.PI / 2, .5]);
    for (let k = 0; k < 4; k++) if (Math.random() < dt * 7) jets.push([k * Math.PI / 2 + Math.PI / 4 + (Math.random() - .5) * .5, .25]);   // idle hover puffs
    for (const [ang, pw] of jets) { const nb = Math.random() < pw * dt * 90 ? 1 + Math.floor(pw * 3) : 0;
      for (let i = 0; i < nb; i++) { const sp = ang + (Math.random() - .5) * .5, v = 60 + 160 * pw * Math.random();
        orbP.push({ x: p.x + Math.cos(sp) * (RB + 1), y: p.y + Math.sin(sp) * (RB + 1), vx: Math.cos(sp) * v + orbM.vx * .2, vy: Math.sin(sp) * v + orbM.vy * .2, life: .25 + .35 * Math.random(), age: 0, h: (t * 90 + Math.random() * 120) % 360 }); } }
    if (orbP.length > 400) orbP.splice(0, orbP.length - 400);
    g.save();
    for (let i = orbP.length - 1; i >= 0; i--) { const q = orbP[i]; q.age += dt; if (q.age > q.life) { orbP.splice(i, 1); continue; }
      q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= Math.pow(.05, dt); q.vy *= Math.pow(.05, dt);
      g.fillStyle = 'hsla(' + q.h + ',100%,65%,' + (1 - q.age / q.life) + ')'; const sz = q.age < .08 ? 2 : 1.5; g.fillRect(q.x - sz / 2, q.y - sz / 2, sz, sz); }
    for (let k = 0; k < 4; k++) { const ang = k * Math.PI / 2 + Math.PI / 4; g.fillStyle = rgba('#FDE8B9', onM ? .75 : .45); g.beginPath(); g.arc(p.x + Math.cos(ang) * (RB + 2), p.y + Math.sin(ang) * (RB + 2), 2.4, 0, 7); g.fill(); }   // nozzle studs on the cannon
    const tr = orbLTrack(), u = clamp((aimAng - AIM_MIN) / (AIM_MAX - AIM_MIN), 0, 1), lx = tr.x0 + u * (tr.x1 - tr.x0);   // left: aim track + ball
    g.lineCap = 'round'; g.strokeStyle = rgba('#FDE8B9', onA ? .2 : .1); g.lineWidth = 12; g.beginPath(); g.moveTo(tr.x0, tr.y); g.lineTo(tr.x1, tr.y); g.stroke();
    g.fillStyle = rgba('#FDE8B9', onA ? .55 : .3);
    for (const [x, d] of [[tr.x0 - 16, -1], [tr.x1 + 16, 1]]) { g.beginPath(); g.moveTo(x + d * 7, tr.y); g.lineTo(x - d * 4, tr.y - 7); g.lineTo(x - d * 4, tr.y + 7); g.closePath(); g.fill(); }
    const gl = g.createRadialGradient(lx - 4, tr.y - 5, 2, lx, tr.y, 14); gl.addColorStop(0, rgba('#FFFFFF', onA ? .9 : .7)); gl.addColorStop(1, rgba('#c56bff', onA ? .45 : .28));
    g.fillStyle = gl; g.beginPath(); g.arc(lx, tr.y, 14, 0, 7); g.fill(); g.strokeStyle = rgba('#FDE8B9', onA ? .85 : .45); g.lineWidth = 1.5; g.stroke();
    g.strokeStyle = rgba('#FDE8B9', onA ? .9 : .55); g.lineWidth = 2.5; g.beginPath(); g.moveTo(lx, tr.y); g.lineTo(lx + Math.cos(aimAng) * 10, tr.y + Math.sin(aimAng) * 10); g.stroke();   // little aim tick
    g.restore();
  }
  // SLOT BLOCKS (Phill, Dec 11, drawing): instead of sliders or pads, two see-through blocks fill the lower screen, one each side of the
  // cannon, and always leave a perfect slot for the laser. Their inner edges re-form in real time with the cannon and the laser's angle,
  // so it feels like your thumbs are shaping the blocks around the light. Input = "No pads (calibrated v2)" or "Slider (calibrated)".
  const BLOCK_SLOT = 20, BLOCK_POCKET = 36, blockTop = () => H * (W / H < .72 ? .62 : .5);   // tall phones: thumbs sit 100-230 px up (slab data), so the blocks can be shorter
  // Dec 11 (Phill): directional hints that aren't arrows, plus 3D slot edges that flow with the control. Left block (cannon) carries a
  // vertical grain that streams sideways with the slide (and drifts outward from the cannon at rest: "I move left/right"). Right block (aim)
  // carries contour arcs around the cannon that flow round as you aim: smooth flowing dashes for the no-pads type (plus a ripple where the
  // thumb lands, since it's relative to that spot), dial-like notches for the slider type. The slot's walls are bevelled faces whose depth
  // leans with the motion, and the wall the laser swings into bulges away from it like soft material, settling when you stop.
  const DUO_ROT = 25 * Math.PI / 180, DUO_DEAD = .35, DUO_SLIDE = 1.2, DUO2_K = 1.3, DUO3_K = .6, MOVE_ROT = 15 * Math.PI / 180, SLAB_MOVE_ROT = 40 * Math.PI / 180;
  // Slab data (Phill, Dec 11, 411x829 closed phone, bank joystick, W1 L1-10, best run yet: lit 71%, overshoot fix .57x, time-to-light p90 .49 s):
  // aim thumb ~110 px in from the right and ~200 px up, sweeping the same ~25 deg down-right arc; cannon thumb ~120 px from the left and
  // ~100 px up, but on a tall phone it slides along a steeper ~40 deg down-right line (thumb pivoting from the lower corner), so portrait
  // screens use SLAB_MOVE_ROT for the left thumb's slide/aim split. Speeds stay as they are (they scored best).
  const moveRot = () => (W / H < .72 ? SLAB_MOVE_ROT : MOVE_ROT);
  // BANK SHOT ALLEY joystick (W2, Claude's design for Phill, Dec 11): duo 3 controls + the opening pull, tuned for banking. A bank turns a
  // small aim change into a big miss at the far end, so aim gets finer the longer the first two legs are (bankK: 420 px / length, .45-1);
  // the left thumb's aim nudge is stronger (BANK_LEFT_K) for fine bank corrections, and its slide can go finer (BANK_SLIDE_FLOOR).
  // Look: teal cushion blocks with stripes that run the way the light leaves its first wall, slot walls that ripple (a swimming motion),
  // and a glowing cushion dent on the screen edge where the main beam banks, with a short ghost of the angle it leaves at.
  const BANK_LEFT_K = .8, BANK_SLIDE_FLOOR = .6;
  function bankInfo() { const sp = G.on ? sightPath() : null, P = sp && sp.pts; if (!P || P.length < 3) return null; const [x0, y0] = P[0], [x1, y1] = P[1], [x2, y2] = P[2];
    if (!(x1 < 10 || x1 > W - 10)) return null; return { x: x1, y: y1, l1: Math.hypot(x1 - x0, y1 - y0), l2: Math.hypot(x2 - x1, y2 - y1), ox: x2 - x1, oy: y2 - y1 }; }
  const bankK = () => { const b = bankInfo(); return b ? clamp(420 / (b.l1 + b.l2), .45, 1) : 1; };
  const blk = { t: 0, pa: null, px: null, w: 0, v: 0, rot: 0, slide: 0, bulge: [0, 0] };
  function drawBlocks() {
    if (CALM()) return drawBlocksCalm();
    const held = [...foldHeld.entries()], onA = held.some(([, q]) => q.id === 'aim'), onM = held.some(([, q]) => q.id === 'move'), sliderT = aimMode === 'blocksSlider', bankV = aimMode === 'bankDuo', bi = bankV ? bankInfo() : null;
    const c = cannon(), d = { x: Math.cos(aimAng), y: Math.sin(aimAng) }, T = blockTop(), Bt = H - 8, yK = c.y - BLOCK_POCKET, m = 8, r = 18;
    const t0 = performance.now() / 1000, dt = Math.min(.05, blk.t ? t0 - blk.t : 0); blk.t = t0;
    if (blk.pa == null) { blk.pa = aimAng; blk.px = c.x; }
    if (dt > 0) { blk.w = blk.w * .8 + (aimAng - blk.pa) / dt * .2; blk.v = blk.v * .8 + (c.x - blk.px) / dt * .2; }
    blk.rot += aimAng - blk.pa; blk.slide += c.x - blk.px; blk.pa = aimAng; blk.px = c.x;
    for (const i of [0, 1]) { const side = i ? 1 : -1, want = Math.max(0, side * blk.w) * 34; blk.bulge[i] += (Math.min(42, want) - blk.bulge[i]) * Math.min(1, dt * (want > blk.bulge[i] ? 14 : 5)); }
    const at = (side, Y) => { const nx = -d.y * side, ny = d.x * side, px = c.x + nx * BLOCK_SLOT, py = c.y + ny * BLOCK_SLOT, tt = (Y - py) / (d.y || -1e-6); return px + tt * d.x; };
    const frame = () => { g.beginPath(); g.roundRect ? g.roundRect(m, T, W - 2 * m, Bt - T, r) : g.rect(m, T, W - 2 * m, Bt - T); };
    for (const side of [-1, 1]) { const i = side < 0 ? 0 : 1, on = side < 0 ? onM : onA, hue = bankV ? (side < 0 ? 172 : 196) : side < 0 ? 275 : 320;
      const xT = at(side, T), xK = at(side, yK), far = side < 0 ? -60 : W + 60, xP = side < 0 ? Math.min(xK, c.x - BLOCK_POCKET) : Math.max(xK, c.x + BLOCK_POCKET);
      const out = { x: -d.y * side, y: d.x * side }, bu = blk.bulge[i], edge = [];   // slot wall, top -> knee, bulging away from the laser
      for (let k = 0; k <= 14; k++) { const f = k / 14, bx = xT + (xK - xT) * f, by = T + (yK - T) * f, s4 = Math.sin(Math.PI * Math.min(1, f * 1.15)) * bu + (bankV ? (1 + Math.sin(f * 14 - t0 * 5 + i * 1.7)) * (2 + Math.min(6, Math.abs(blk.w) * 5)) * Math.min(1, f * 4) : 0); edge.push([bx + out.x * s4, by + out.y * s4]); }
      edge.push([xP, yK + 10], [xP, H + 60]);
      (blk.edges || (blk.edges = []))[i] = edge.slice();   // Sprawl: the slot's true walls, so the bubble's lip never crosses the laser's slot
      g.save(); frame(); g.clip();
      g.beginPath(); g.moveTo(far, T - 1); for (const [x, y] of edge) g.lineTo(x, y); g.lineTo(far, H + 60); g.closePath();
      const gr = g.createLinearGradient(0, T, 0, Bt); gr.addColorStop(0, 'hsla(' + hue + ',90%,70%,' + (on ? .16 : .09) + ')'); gr.addColorStop(1, 'hsla(' + hue + ',90%,55%,' + (on ? .26 : .16) + ')');
      g.fillStyle = gr; g.fill(); g.lineWidth = on ? 2.2 : 1.4; g.strokeStyle = 'hsla(' + hue + ',100%,80%,' + (on ? .6 : .35) + ')'; g.stroke();
      g.save(); g.clip();   // ---- texture inside this block
      if (side < 0 && (aimMode === 'blocksDuo3' || aimMode === 'blocksDuo4' || aimMode === 'sprawl') && !bankV) { g.setLineDash([14, 10]); g.lineDashOffset = -blk.rot * 140 - t0 * 4;   // this thumb can turn the aim too: faint contour arcs
        for (let k = 1; k <= 7; k++) { g.strokeStyle = 'hsla(' + hue + ',100%,84%,' + ((on ? .2 : .1) * (1.1 - k / 8)) + ')'; g.lineWidth = 1.1; g.beginPath(); g.arc(c.x, c.y, 42 + k * 34, -Math.PI, 0); g.stroke(); } g.setLineDash([]); }
      if (bankV) {   // bank: stripes running the way the light leaves its first wall (or along the beam on a direct shot)
        let ux = bi ? bi.ox : d.x, uy = bi ? bi.oy : d.y; const ul = Math.hypot(ux, uy) || 1; ux /= ul; uy /= ul; const sp = 24, flow = (t0 * 22 + blk.rot * 300) % sp;
        for (let k = -40; k <= 40; k++) { const off = k * sp + flow, cx2 = W / 2 + -uy * off, cy2 = (T + Bt) / 2 + ux * off, a = (on ? .26 : .14) * (.65 + .35 * Math.sin(k * .9 + t0 * 1.5));
          g.strokeStyle = 'hsla(' + hue + ',100%,80%,' + a + ')'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(cx2 - ux * 900, cy2 - uy * 900); g.lineTo(cx2 + ux * 900, cy2 + uy * 900); g.stroke(); }
      } else if (side < 0) {   // cannon block: vertical grain streaming sideways
        const idle = (Math.abs(blk.v) < 15), sp = 22;
        for (let x = -sp; x < W + sp; x += sp) { const away = Math.sign(x - c.x) || 1, ph = idle ? away * t0 * 9 : 0, xx = x + ((blk.slide * 1.2 + ph) % sp + sp) % sp - sp / 2;
          const dist = Math.abs(xx - c.x), a = clamp(1 - dist / (W * .45), 0, 1) * (on ? .28 : .16) * (.6 + .4 * Math.sin(t0 * 2 + x * .05));
          const lean = clamp(blk.v * .02, -14, 14); g.strokeStyle = 'hsla(' + hue + ',100%,82%,' + a + ')'; g.lineWidth = 1.2;
          g.beginPath(); g.moveTo(xx - lean, T + 8); g.lineTo(xx + lean, Bt - 6); g.stroke(); }
      } else if (!bankV) {   // aim block: contour arcs around the cannon, flowing round as you aim
        for (let k = 1; k <= 9; k++) { const R = 42 + k * 34, a = (on ? .32 : .18) * clamp(1.1 - k / 10, 0, 1);
          g.strokeStyle = 'hsla(' + hue + ',100%,84%,' + a + ')'; g.lineWidth = 1.2;
          if (sliderT) {   // dial notches
            const step = .09, off = ((blk.rot + t0 * .02) % step + step) % step; g.beginPath();
            for (let ang = -Math.PI + off; ang < 0; ang += step) { const ca = Math.cos(ang), sa = Math.sin(ang); g.moveTo(c.x + ca * (R - 4), c.y + sa * (R - 4)); g.lineTo(c.x + ca * (R + 4), c.y + sa * (R + 4)); }
            g.stroke();
          } else { g.setLineDash([14, 10]); g.lineDashOffset = -(blk.rot * R) - t0 * 6 * (k % 2 ? 1 : -1); g.beginPath(); g.arc(c.x, c.y, R, -Math.PI, 0); g.stroke(); g.setLineDash([]); } }
        if (aimMode === 'blocksDuo' || aimMode === 'blocksDuo2' || aimMode === 'blocksDuo3' || aimMode === 'blocksDuo4' || aimMode === 'sprawl') { const sp = 26, ca = Math.cos(DUO_ROT), sa = Math.sin(DUO_ROT), ox = c.x + 170 * ca, oy = c.y - 120;   // grain across the aim arc: this thumb slides too
          for (let k = -12; k <= 12; k++) { const sh = ((blk.slide * 1.2 + k * sp) % (sp * 25) + sp * 25) % (sp * 25) - sp * 12.5, px = ox + sh * ca, py = oy + sh * sa, a = (on ? .22 : .12) * clamp(1 - Math.abs(sh) / 330, 0, 1);
            g.strokeStyle = 'hsla(' + hue + ',100%,85%,' + a + ')'; g.lineWidth = 1.1; g.beginPath(); g.moveTo(px - sa * 200, py + ca * 200); g.lineTo(px + sa * 200, py - ca * 200); g.stroke(); } }
        if (!sliderT) for (const [pid, q] of held) if (q.id === 'aim') { const fc = floatC.get(pid); if (!fc) continue; fc.t0 = fc.t0 || t0;   // ripple from where the thumb landed
          for (let k = 0; k < 2; k++) { const ph = ((t0 - fc.t0) * .9 + k * .5) % 1; g.strokeStyle = 'hsla(' + hue + ',100%,88%,' + (.35 * (1 - ph)) + ')'; g.lineWidth = 1.4; g.beginPath(); g.arc(fc.x, fc.y, 8 + ph * 70, 0, 7); g.stroke(); } }
      }
      g.restore();
      // ---- 3D bevel face along the slot wall: depth into the block, leaning with the motion
      const lean = clamp((side < 0 ? blk.v * .015 : 0) + blk.w * 6, -10, 10), dep = 9 + (on ? 3 : 0), D = { x: out.x * dep + lean * d.x, y: out.y * dep + lean * d.y + 3 };
      const wall = edge.slice(0, 15); wall.push([xP, yK + 10], [xP, H]);
      g.beginPath(); wall.forEach(([x, y], k) => k ? g.lineTo(x, y) : g.moveTo(x, y)); for (let k = wall.length - 1; k >= 0; k--) g.lineTo(wall[k][0] + D.x * (k >= 15 ? .6 : 1), wall[k][1] + D.y * (k >= 15 ? .4 : 1)); g.closePath();
      const fg = g.createLinearGradient(xK, yK, xK + D.x * 2, yK + D.y * 2); fg.addColorStop(0, 'hsla(' + hue + ',100%,88%,' + (on ? .5 : .32) + ')'); fg.addColorStop(1, 'hsla(' + hue + ',80%,30%,' + (on ? .35 : .22) + ')');
      g.fillStyle = fg; g.fill();
      g.strokeStyle = 'hsla(' + hue + ',100%,75%,.25)'; g.lineWidth = 1; for (let k = 2; k < 15; k += 3) { g.beginPath(); g.moveTo(wall[k][0], wall[k][1]); g.lineTo(wall[k][0] + D.x, wall[k][1] + D.y); g.stroke(); }   // facet lines across the face
      g.globalAlpha = .55 + .2 * Math.sin(t0 * 3); g.shadowColor = 'hsl(' + hue + ',100%,70%)'; g.shadowBlur = on ? 12 : 6;   // lit lip of the slot
      g.beginPath(); wall.forEach(([x, y], k) => k ? g.lineTo(x, y) : g.moveTo(x, y)); g.strokeStyle = 'hsla(' + hue + ',100%,88%,.95)'; g.lineWidth = 2; g.stroke();
      g.restore(); }
    g.save(); if (blk.edges && blk.edges[0] && blk.edges[1]) { const L = blk.edges[0], R = blk.edges[1]; g.beginPath(); g.rect(-99, -99, W + 198, H + 198);   // Phill: the frame line must not bridge the laser's slot
      g.moveTo(L[0][0], L[0][1] - 40); L.forEach(([x, y]) => g.lineTo(x, y)); for (let k = R.length - 1; k >= 0; k--) g.lineTo(R[k][0], R[k][1]); g.lineTo(R[0][0], R[0][1] - 40); g.closePath(); g.clip('evenodd'); }
    g.lineWidth = 1.2; g.strokeStyle = rgba('#FDE8B9', .16); frame(); g.stroke(); g.restore();
    if (bi) { const sx = bi.x < W / 2 ? 0 : W, inw = bi.x < W / 2 ? 1 : -1, pulse = .7 + .3 * Math.sin(t0 * 6), L = Math.hypot(bi.ox, bi.oy) || 1; g.save();   // cushion dent where the main beam banks
      const gr2 = g.createRadialGradient(sx, bi.y, 2, sx, bi.y, 46); gr2.addColorStop(0, 'hsla(185,100%,75%,' + (.55 * pulse) + ')'); gr2.addColorStop(1, 'hsla(185,100%,60%,0)');
      g.fillStyle = gr2; g.beginPath(); g.ellipse(sx, bi.y, 16, 46, 0, 0, 7); g.fill();
      g.strokeStyle = 'hsla(185,100%,82%,' + (.8 * pulse) + ')'; g.lineWidth = 2.5; g.beginPath(); g.ellipse(sx, bi.y, 9, 34, 0, -Math.PI / 2, Math.PI / 2, inw < 0); g.stroke();
      g.setLineDash([5, 6]); g.lineDashOffset = -t0 * 30; g.strokeStyle = 'hsla(185,100%,85%,.5)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(bi.x, bi.y); g.lineTo(bi.x + bi.ox / L * 60, bi.y + bi.oy / L * 60); g.stroke(); g.setLineDash([]);   // ghost of the leaving angle
      g.restore(); }
  }
  // CALM JOYSTICKS (Phill, Dec 20): the two thumb blocks as Dot's matte panels: flat surface violet, a 1 px quiet edge, straight slot walls
  // along the laser (no bulge, grain, arcs, bevel or glow). A held block lifts to the elevated violet with a faint ice edge, and a small ring
  // marks where the thumb landed. A tiny MOVE / AIM caption sits low in each block like the screens' eyebrow text.
  function drawBlocksCalm() {
    const held = [...foldHeld.entries()], onA = held.some(([, q]) => q.id === 'aim'), onM = held.some(([, q]) => q.id === 'move');
    const c = cannon(), d = { x: Math.cos(aimAng), y: Math.sin(aimAng) }, T = blockTop(), Bt = H - 8, yK = c.y - BLOCK_POCKET, m = 8, r = 16;
    const at = (side, Y) => { const nx = -d.y * side, ny = d.x * side, px = c.x + nx * BLOCK_SLOT, py = c.y + ny * BLOCK_SLOT, tt = (Y - py) / (d.y || -1e-6); return px + tt * d.x; };
    const frame = () => { g.beginPath(); g.roundRect ? g.roundRect(m, T, W - 2 * m, Bt - T, r) : g.rect(m, T, W - 2 * m, Bt - T); };
    for (const side of [-1, 1]) { const i = side < 0 ? 0 : 1, on = side < 0 ? onM : onA;
      const xT = at(side, T), xK = at(side, yK), far = side < 0 ? -60 : W + 60, xP = side < 0 ? Math.min(xK, c.x - BLOCK_POCKET) : Math.max(xK, c.x + BLOCK_POCKET), edge = [];
      for (let k = 0; k <= 14; k++) { const f = k / 14; edge.push([xT + (xK - xT) * f, T + (yK - T) * f]); }
      edge.push([xP, yK + 10], [xP, H + 60]);
      (blk.edges || (blk.edges = []))[i] = edge.slice();
      g.save(); frame(); g.clip();
      g.beginPath(); g.moveTo(far, T - 1); for (const [x, y] of edge) g.lineTo(x, y); g.lineTo(far, H + 60); g.closePath();
      if (SKIN && SKIN.block) { g.save(); g.clip(); SKIN.block(g, { side, on, T, Bt, W, H, c, edge, t: now() }); g.restore(); g.restore(); continue; }
      g.fillStyle = on ? 'rgba(42,15,72,.74)' : 'rgba(33,13,50,.6)'; g.fill();
      g.beginPath(); edge.slice(0, 16).forEach(([x, y], k) => k ? g.lineTo(x, y) : g.moveTo(x, y)); g.lineTo(xP, H);
      g.lineWidth = 1; g.strokeStyle = on ? 'rgba(191,243,255,.42)' : 'rgba(86,64,105,.95)'; g.stroke();   // the slot wall: one quiet line
      g.font = '700 10px system-ui, sans-serif'; g.textBaseline = 'bottom'; g.textAlign = side < 0 ? 'left' : 'right';
      g.fillStyle = on ? 'rgba(253,232,185,.55)' : 'rgba(186,170,199,.38)'; g.fillText(side < 0 ? 'M O V E' : 'A I M', side < 0 ? m + 14 : W - m - 14, Bt - 12);
      g.restore(); }
    g.save(); if (blk.edges && blk.edges[0] && blk.edges[1]) { const L = blk.edges[0], R = blk.edges[1]; g.beginPath(); g.rect(-99, -99, W + 198, H + 198);
      g.moveTo(L[0][0], L[0][1] - 40); L.forEach(([x, y]) => g.lineTo(x, y)); for (let k = R.length - 1; k >= 0; k--) g.lineTo(R[k][0], R[k][1]); g.lineTo(R[0][0], R[0][1] - 40); g.closePath(); g.clip('evenodd'); }
    g.lineWidth = 1; g.strokeStyle = SKIN && SKIN.ui ? SKIN.ui.edge : 'rgba(86,64,105,.95)'; frame(); g.stroke(); g.restore();
    for (const [pid] of held) { const fc = floatC.get(pid); if (!fc) continue; if (SKIN && SKIN.touch) { SKIN.touch(g, fc.x, fc.y, now()); continue; } g.lineWidth = 1; g.strokeStyle = 'rgba(191,243,255,.5)'; g.beginPath(); g.arc(fc.x, fc.y, 18, 0, 7); g.stroke(); }
  }
  // SPRAWL joystick (Phill, Dec 11): duo 4 controls and look, but falling shapes push the blocks out of the way too, the way the laser's slot
  // does. A shape sinking into the blocks gets engulfed in a bubble of empty space, and little thruster lasers on the bubble's rim spray
  // well-aimed sparks at its walls: support welders working on holes that never open, but every spark adds to the clear (SPRAWL_RATE of
  // the laser's power at full engulf). Claude's numbers: bubble = R + SPRAWL_PAD, 3-5 welders per shape, rate .3.
  const PLOOP_T = .55, SPRAWL_PAD = 16, SPRAWL_RATE = .3, SPRAWL_LIT = 1, SPRAWL_SLOW = .5, SPRAWL_FULL = .97, sprawlOn = () => aimMode === 'sprawl' && foldMode() && LASER;
  const sprawlEng = (s) => clearable(s) ? clamp((s.y + s.R - blockTop()) / (s.R * 2), 0, 1) : 0;
  function sprawlStep(dt, t) {
    for (const s of [...G.stacks]) { const e = sprawlEng(s); s.swE = (s.swE || 0) + (e - (s.swE || 0)) * Math.min(1, dt * 6); if (e <= 0 || !G.stacks.includes(s)) continue;
      // Phill (Dec 22, his card: "welders only help lit shapes"): with no input you could never die, because the welders burned off every
      // shape that sank into the blocks. Now they only add to a shape your laser (main beam or a diamond's rainbow) is lighting, or lit
      // within the last SPRAWL_LIT seconds.
      if (!(s.litOn || t - (s.beamAt == null ? -99 : s.beamAt) < SPRAWL_LIT)) continue;
      s.lightLeft -= dt * SPRAWL_RATE * e; s.lightAt = t; if (s.lightLeft <= 0) { s.lightLeft = 0; gClear(s, t); } }
  }
  const sprawlRb = (s, e) => s.R + 6 + (SPRAWL_PAD - 6) * e;   // always clear of the shape: the blocks form AROUND it, never over it
  function sprawlHoles(q, grow) {   // the empty space each engulfed shape pushes into the blocks: a bubble round the shape plus a soft neck up to where it came in
    const T = blockTop(); q.beginPath();
    const now0 = performance.now() / 1000, list = G.stacks.filter((s) => (s.swE || 0) >= .02 && clearable(s)).map((s) => ({ s, Rb: sprawlRb(s, s.swE) }));
    for (const gh of G.swGhost || []) { const f = clamp((now0 - gh.t0) / PLOOP_T, 0, 1), sh = 1 - f * f * (2.2 - 1.2 * f); if (sh > .02) list.push({ s: gh, Rb: Math.max(0, sprawlRb(gh, gh.e) * sh) }); }   // closing: slow then a quick snap shut
    for (const { s, Rb: Rb0 } of list) { const Rb = Rb0 + grow, top = T - 30, nk = Rb * .55 + grow, wob = Math.sin(performance.now() / 600 + (s.seed || 0)) * 4;
      q.moveTo(s.x + Rb, s.y); q.arc(s.x, s.y, Rb, 0, Math.PI * 2);
      if (s.y - Rb > top) { q.moveTo(s.x - Rb * .8, s.y - Rb * .5); q.bezierCurveTo(s.x - Rb * .5, s.y - Rb * 1.2, s.x - nk + wob, top + (s.y - top) * .3, s.x - nk + wob, top);
        q.lineTo(s.x + nk + wob, top); q.bezierCurveTo(s.x + nk + wob, top + (s.y - top) * .3, s.x + Rb * .5, s.y - Rb * 1.2, s.x + Rb * .8, s.y - Rb * .5); q.closePath(); } }
  }
  let swUnder = null;
  function sprawlUnder(fn) {   // Sprawl (Phill): an engulfed shape sits in EMPTY space, so the zone line / band / grid behind it are cut out of its bubble
    if (!sprawlOn() || !G.stacks.some((s) => (s.swE || 0) > .02)) return fn();
    if (!swUnder) swUnder = document.createElement('canvas'); if (swUnder.width !== cv.width || swUnder.height !== cv.height) { swUnder.width = cv.width; swUnder.height = cv.height; }
    const q = swUnder.getContext('2d'), g0 = g; q.setTransform(1, 0, 0, 1, 0, 0); q.clearRect(0, 0, swUnder.width, swUnder.height); q.setTransform(DPR, 0, 0, DPR, 0, 0);
    g = q; try { fn(); } finally { g = g0; }
    q.save(); q.globalCompositeOperation = 'destination-out'; q.fillStyle = '#000'; sprawlHoles(q, 0); q.fill('nonzero'); q.restore();
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(swUnder, 0, 0); g.restore();
  }
  let swCv = null;
  function drawBlocksSprawl() {   // blocks drawn off-screen, then the shapes' space is cut out with a glowing lip, so overlapping bubbles merge smoothly
    if (!swCv) swCv = document.createElement('canvas'); if (swCv.width !== cv.width || swCv.height !== cv.height) { swCv.width = cv.width; swCv.height = cv.height; }
    const q = swCv.getContext('2d'), g0 = g; q.setTransform(1, 0, 0, 1, 0, 0); q.clearRect(0, 0, swCv.width, swCv.height); q.setTransform(DPR, 0, 0, DPR, 0, 0);
    g = q; try { drawBlocks(); } finally { g = g0; }
    // (lip drawn below, after the cut)
    q.save(); q.globalCompositeOperation = 'destination-out'; q.fillStyle = '#000'; sprawlHoles(q, 0); q.fill('nonzero'); q.restore();
    if (!swCv.lip) swCv.lip = document.createElement('canvas'); const lc = swCv.lip; if (lc.width !== cv.width || lc.height !== cv.height) { lc.width = cv.width; lc.height = cv.height; }
    const l = lc.getContext('2d'); l.setTransform(1, 0, 0, 1, 0, 0); l.clearRect(0, 0, lc.width, lc.height); l.setTransform(DPR, 0, 0, DPR, 0, 0);   // lit lip = (space + 3 px) minus space, kept inside the block frame
    l.fillStyle = CALM() ? 'rgba(253,232,185,.32)' : 'rgba(255,190,245,.8)'; sprawlHoles(l, CALM() ? 1.5 : 3); l.fill('nonzero'); l.globalCompositeOperation = 'destination-out'; l.fillStyle = '#000'; sprawlHoles(l, 0); l.fill('nonzero'); l.globalCompositeOperation = 'source-over';
    q.save(); q.beginPath(); q.rect(9, blockTop() + 1, W - 18, H - blockTop() - 10); q.clip();
    if (blk.edges && blk.edges[0] && blk.edges[1]) { const L = blk.edges[0], R = blk.edges[1]; q.beginPath(); q.rect(-99, -99, W + 198, H + 198);   // and only on block material: not inside the laser slot
      q.moveTo(L[0][0], L[0][1] - 40); L.forEach(([x, y]) => q.lineTo(x, y)); for (let k = R.length - 1; k >= 0; k--) q.lineTo(R[k][0], R[k][1]); q.lineTo(R[0][0], R[0][1] - 40); q.closePath(); q.clip('evenodd'); } q.shadowColor = '#ff7ae8'; q.shadowBlur = CALM() ? 0 : 8; q.setTransform(1, 0, 0, 1, 0, 0); q.drawImage(lc, 0, 0); q.restore();
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(swCv, 0, 0); g.restore();
  }
  function wallHit(s, x0, y0, x1, y1) {   // first point on the shape's outline along x0,y0 -> x1,y1 (falls back to its edge circle)
    const dx = x1 - x0, dy = y1 - y0; let best = 1, hit = null;
    for (const [P, Q] of s.segs || []) { const ax = s.x + P[0], ay = s.y + P[1], ex = Q[0] - P[0], ey = Q[1] - P[1], den = dx * ey - dy * ex; if (Math.abs(den) < 1e-9) continue;
      const u = ((ax - x0) * ey - (ay - y0) * ex) / den, v = ((ax - x0) * dy - (ay - y0) * dx) / den; if (u > 0 && u < best && v >= 0 && v <= 1) { best = u; hit = [x0 + dx * u, y0 + dy * u]; } }
    if (hit) return hit; const L = Math.hypot(s.x - x0, s.y - y0) || 1; return [x0 + (s.x - x0) / L * (L - s.R), y0 + (s.y - y0) / L * (L - s.R)];
  }
  function drawField(s, e, t0) {   // the almost-invisible force field forming round the shape; it closes fully (and turns red: light now bends in) once engulfed
    const full = e >= SPRAWL_FULL, rr = s.R + 7, n = 48, hue = full ? 0 : 290; g.beginPath();
    for (let k = 0; k <= n; k++) { const a = k / n * Math.PI * 2, w = rr + Math.sin(a * 6 + t0 * 3) * 1.5 + Math.sin(a * 3 - t0 * 2) * 1.2; if (a > Math.PI * 2 * e + .001 && !full) break;   // grows around as it sinks in
      const x = s.x + Math.cos(a - Math.PI / 2) * w, y = s.y + Math.sin(a - Math.PI / 2) * w; k ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.strokeStyle = 'hsla(' + hue + ',100%,' + (full ? 62 : 80) + '%,' + (full ? .32 + .12 * Math.sin(t0 * 6) : .12 * e) + ')'; g.lineWidth = full ? 1.6 : 1; g.stroke();
  }
  const swP = [], swRing = [];   // welder sparks, ploop ripples
  function drawSprawl(t0, dt) {   // rims, nozzles and spark streams around engulfed shapes (drawn after the blocks)
    if (CALM()) {   // calm: no welders or spark streams; an engulfed hole closes with one soft ring
      if (G.swGhost) G.swGhost = G.swGhost.filter((gh) => { if (t0 - gh.t0 < PLOOP_T) return true; swRing.push({ x: gh.x, y: gh.y, t0, hue: 0 }); return false; });
      for (let i = swRing.length - 1; i >= 0; i--) { const r = swRing[i], f = (t0 - r.t0) / .5; if (f > 1) { swRing.splice(i, 1); continue; }
        g.strokeStyle = rgba('#FDE8B9', .35 * (1 - f)); g.lineWidth = 1; g.beginPath(); g.arc(r.x, r.y, 6 + 26 * f, 0, 7); g.stroke(); }
      swP.length = 0; return; }
    if (G.swGhost) G.swGhost = G.swGhost.filter((gh) => { if (t0 - gh.t0 < PLOOP_T) return true;   // the ploop: a puff of pixel sparkles where the hole snapped shut
      for (let k = 0; k < 26; k++) { const a = Math.random() * 7, v = 30 + Math.random() * 110, r0 = Math.random() * 6; swP.push({ x: gh.x + Math.cos(a) * r0, y: gh.y + Math.sin(a) * r0, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, life: 0, age: 0, spark: .25 + Math.random() * .35, h: gh.hue + (Math.random() - .5) * 40 }); }
      swRing.push({ x: gh.x, y: gh.y, t0, hue: gh.hue }); return false; });
    for (let i = swRing.length - 1; i >= 0; i--) { const r = swRing[i], f = (t0 - r.t0) / .3; if (f > 1) { swRing.splice(i, 1); continue; }   // a tiny ripple ring as it closes
      g.save(); g.strokeStyle = 'hsla(' + r.hue + ',100%,85%,' + (.7 * (1 - f)) + ')'; g.lineWidth = 1.5; g.beginPath(); g.arc(r.x, r.y, 4 + 22 * f, 0, 7); g.stroke(); g.restore(); }
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const s of G.stacks) { const e = s.swE || 0; if (e < .02 || !clearable(s)) continue; const Rb = sprawlRb(s, e), hue = s.x < cannon().x ? 275 : 320;
      if (s.d > 0) drawField(s, e, t0);   // Phill: the only overlay is in the red (pitch) zone, as usual
      const n = 3 + Math.round(2 * e), spin = t0 * .4 + (s.seed || 0);
      for (let k = 0; k < n; k++) { const a = spin + k * Math.PI * 2 / n, nx = s.x + Math.cos(a) * (Rb + 4), ny = s.y + Math.sin(a) * (Rb + 4); if (ny < blockTop() - 2) continue;   // only welders sitting in the block
        g.fillStyle = 'hsla(' + hue + ',100%,88%,' + (.8 * e) + ')'; g.beginPath(); g.arc(nx, ny, 2.6, 0, 7); g.fill();
        const [tx, ty] = wallHit(s, nx, ny, s.x + Math.cos(a + Math.PI + Math.sin(t0 * 4 + k) * .35) * s.R * .2 - (nx - s.x) * .0, s.y + Math.sin(a + Math.PI + Math.sin(t0 * 4 + k) * .35) * s.R * .2);   // the near wall only: nothing crosses the shape
        g.strokeStyle = 'hsla(' + (hue + 20) + ',100%,85%,' + (.3 * e) + ')'; g.lineWidth = 1; g.beginPath(); g.moveTo(nx, ny); g.lineTo(tx, ty); g.stroke();   // faint aiming thread
        if (Math.random() < dt * 40 * e) { const dx = tx - nx, dy = ty - ny, L = Math.hypot(dx, dy) || 1; swP.push({ x: nx, y: ny, vx: dx / L * 420, vy: dy / L * 420, tx, ty, life: L / 420, age: 0, h: hue + 30, s }); } } }
    for (let i = swP.length - 1; i >= 0; i--) { const q = swP[i]; q.age += dt;
      if (q.spark) { if (q.age > q.spark) { swP.splice(i, 1); continue; } q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 300 * dt;   // splash / ploop sparkles: pixel sized, falling, fading
        g.fillStyle = 'hsla(' + q.h + ',100%,' + (q.h === 45 ? 70 : 80) + '%,' + (1 - q.age / q.spark) + ')'; g.fillRect(q.x - .8, q.y - .8, 1.6, 1.6); continue; }
      if (q.age > q.life + .05) { swP.splice(i, 1); continue; }
      if (q.age <= q.life) { q.x += q.vx * dt; q.y += q.vy * dt + (q.s ? q.s.vy || 0 : 0) * dt; glowDot(q.x, q.y, 1.4, 'hsl(' + q.h + ',100%,75%)', .8); }
      else if (!q.hit) { q.hit = true; for (let k = 0; k < 3; k++) swP.push({ x: q.x, y: q.y, vx: (Math.random() - .5) * 160, vy: -Math.random() * 120, age: 0, spark: .2 + Math.random() * .2, h: 45 }); } }   // weld splash
    if (swP.length > 500) swP.splice(0, swP.length - 500);
    g.restore();
  }
  function drawFoldSliders() {
    if (blocksOn()) { if (sprawlOn()) drawBlocksSprawl(); else drawBlocks(); if (sprawlOn()) { const t0 = performance.now() / 1000, dt = Math.min(.05, t0 - (drawSprawl.t || t0)); drawSprawl.t = t0; drawSprawl(t0, dt); } return; }
    if (foldMode() && isOrbs()) { orbMInit(); orbC = { x: orbM.x, y: orbM.y }; drawOrbs(); return; }
    orbC = null;
    if (wfOn()) { xh.x = null; wfStep(); drawWF(); return; }
    if (foldMode() && aimMode === 'reticle') { xhAim(); const on = [...foldHeld.values()].some((q) => q.id === 'aim'); g.save();   // crosshair; barrel follows it as the cannon slides
      g.strokeStyle = rgba('#FDE8B9', on ? .9 : .55); g.lineWidth = 1.6; g.beginPath(); g.arc(xh.x, xh.y, 11, 0, 7); g.stroke();
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; g.beginPath(); g.moveTo(xh.x + Math.cos(a) * 6, xh.y + Math.sin(a) * 6); g.lineTo(xh.x + Math.cos(a) * 17, xh.y + Math.sin(a) * 17); g.stroke(); }
      g.fillStyle = rgba('#FDE8B9', on ? .95 : .7); g.beginPath(); g.arc(xh.x, xh.y, 1.8, 0, 7); g.fill(); g.restore(); }
    else xh.x = null;
    if (foldMode() && (aimMode === 'custom' || aimMode === 'custom2')) { const held = [...foldHeld.values()]; g.save();   // the two see-through blobs
      const v2 = aimMode === 'custom2', blobs = v2 ? [[{ x: W - CUST2_AIM.fr, y: H - CUST2_AIM.up, a: CUST2_AIM.a, b: CUST2_AIM.b, rot: CUST2_AIM.rot }, 'aim'], [{ x: CUST2_MOVE.fl, y: H - CUST2_MOVE.up, a: CUST2_MOVE.a, b: CUST2_MOVE.b, rot: CUST2_MOVE.rot }, 'move']]
        : [[{ x: CUST_AIM.cx * W, y: CUST_AIM.cy * H, a: CUST_AIM.a * W, b: CUST_AIM.b * H, rot: CUST_AIM.rot }, 'aim'], [{ x: CUST_MOVE.cx * W, y: CUST_MOVE.cy * H, a: CUST_MOVE.a * W, b: CUST_MOVE.b * H, rot: CUST_MOVE.rot }, 'move']];
      for (const [o, id] of blobs) { const on = held.some((q) => q.id === id);
        g.beginPath(); g.ellipse(o.x, o.y, o.a, o.b, o.rot * Math.PI / 180, 0, 7);
        g.fillStyle = rgba('#FDE8B9', on ? .1 : .05); g.fill(); g.strokeStyle = rgba('#FDE8B9', on ? .45 : .22); g.lineWidth = 1.5; g.stroke(); }
      g.restore(); }
    if (!foldMode() || floatOn()) return; const held = new Set(foldHeld.values());
    for (const sl of foldSliders()) { const on = [...held].some((q) => q.id === sl.id), u = foldVal(sl), hx = sl.x0 + u * (sl.x1 - sl.x0);
      if (sl.id === 'aim' && joyOn()) { drawJoy(sl, on); continue; }
      g.save(); g.lineCap = 'round';
      g.strokeStyle = rgba('#FDE8B9', on ? .22 : .12); g.lineWidth = 14; g.beginPath(); g.moveTo(sl.x0, sl.y); g.lineTo(sl.x1, sl.y); g.stroke();   // see-through track
      g.strokeStyle = rgba('#FDE8B9', on ? .45 : .25); g.lineWidth = 1.5; g.beginPath(); g.moveTo(sl.x0, sl.y); g.lineTo(sl.x1, sl.y); g.stroke();
      g.fillStyle = rgba('#2a0f48', on ? .55 : .35); g.strokeStyle = rgba('#FDE8B9', on ? .95 : .6); g.lineWidth = 2;                             // the handle
      g.beginPath(); g.arc(hx, sl.y, on ? 21 : 18, 0, 7); g.fill(); g.stroke();
      g.fillStyle = rgba('#FDE8B9', on ? .9 : .55);
      if (sl.id === 'move') { g.beginPath(); g.moveTo(hx - 9, sl.y); g.lineTo(hx - 4, sl.y - 5); g.lineTo(hx - 4, sl.y + 5); g.fill(); g.beginPath(); g.moveTo(hx + 9, sl.y); g.lineTo(hx + 4, sl.y - 5); g.lineTo(hx + 4, sl.y + 5); g.fill(); }
      else { const a = aimAng; g.strokeStyle = g.fillStyle; g.lineWidth = 2.5; g.beginPath(); g.moveTo(hx, sl.y + 4); g.lineTo(hx + Math.cos(a) * 11, sl.y + 4 + Math.sin(a) * 11); g.stroke(); }
      g.restore(); }
  }
  function drawStrip(t) {
    const y = H - stripH(), moving = [...pads.values()].some((p) => p.y >= y);
    const own = CALM() && (blocksOn() || WF_SET.has(aimMode));   // calm: the blocks / rail are the controls, so no extra strip band
    if (!own) { const gr = g.createLinearGradient(0, y, 0, H); gr.addColorStop(0, rgba('#AC4FFB', moving ? .16 : .07)); gr.addColorStop(1, rgba('#AC4FFB', 0)); g.fillStyle = gr; g.fillRect(0, y, W, H - y);
    g.strokeStyle = rgba('#AC4FFB', moving ? .55 : .25); g.lineWidth = 1; g.setLineDash([2, 8]); g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); g.setLineDash([]); }
    if (!own) { g.fillStyle = rgba('#FDE8B9', moving ? .5 : .28); g.font = '700 11px system-ui, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'top'; g.fillText('◀ slide to move ▶', 12, y + 8); }   // calm: the blocks carry their own caption
    if (firing && !firing.key) { g.strokeStyle = rgba('#FDE8B9', .45); g.lineWidth = 1.5; g.beginPath(); g.arc(firing.x, firing.y, 18, 0, 7); g.stroke(); }
    drawShield(t); drawSight(t); drawHitAngle(); drawBandAngle(); if (G.camp) { drawLvlUp(t); drawWorldIntro(t); } drawFoldSliders();
  }
  function drawCannon(t) {
    drawStrip(t);
    const c = cannon(), on = !!firing || (G.on && !G.over), ang = Math.atan2(aim.y, aim.x);
    if (SKIN && SKIN.cannon) return SKIN.cannon(g, c, ang, t, on);
    g.save(); g.translate(c.x, c.y); g.rotate(ang);
    // Dot (P1): matte violet body, 1 px gold edge (.8), 2 px gold barrel lip, 1 px cream firing glint; no shadowBlur
    g.fillStyle = '#2A0F48'; g.strokeStyle = 'rgba(253,198,38,.8)'; g.lineWidth = 1;
    rrect(4, -10, 40, 20, 6); g.fill(); g.stroke();
    g.beginPath(); g.arc(0, 0, 24, 0, 7); g.fill(); g.stroke();
    g.strokeStyle = '#FDC626'; g.lineWidth = 2; g.lineCap = 'round'; g.beginPath(); g.moveTo(43, -9); g.lineTo(43, 9); g.stroke();
    if (on) { g.strokeStyle = rgba('#FDE8B9', .55 * (.5 + .5 * Math.sin(t * 40))); g.lineWidth = 1; g.beginPath(); g.moveTo(46, -5); g.lineTo(46, 5); g.stroke(); }
    g.lineCap = 'butt'; g.fillStyle = '#FDC626'; g.beginPath(); g.arc(0, 0, 6, 0, 7); g.fill();
    g.restore();
  }
  // ANGLE READOUT (Phill, Dec 8; checker test): where the beam meets a barrier line, a small arc between the incoming beam and the
  // line, with the angle in degrees right next to that point. It turns bright when the bounce leaves at 45 deg (the grid lights).
  // Phill (Dec 10): while the colour blast band is up, the same kind of readout as the grid's: an arc and the degrees at the bounce
  // whose light runs into the band (angle from level), mint inside the 45 degree window that charges it.
  function drawBandAngle() {   // ONE readout, on the main beam only (Phill)
    const b = G.band; if (OPT.noAngles || !LASER || !G.on || G.over || !b || b.gone) return; const sp = sightPath(), P = (sp && sp.pts) || []; if (P.length < 2) return;
    const top = bandY(now()), tol = MIRROR_TOL * 180 / Math.PI; g.save(); g.lineCap = 'round'; g.font = '700 13px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i < Math.min(P.length - 1, BAND_BEAMS); i++) {
      const A = P[i], B = P[i + 1], dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy); if (L < 30) continue;
      const deg = beamDeg(A, B), good = Math.abs(deg - 45) <= tol, col = good ? '#7CFFCB' : '#FDE8B9', r = 22;
      // the arc sits a little way along the beam (the main beam's start is under the cannon), measured from level
      const o = i === 0 ? Math.min(90, L * .35) : 0, ox = A[0] + dx / L * o, oy = A[1] + dy / L * o;
      const a1 = dx >= 0 ? 0 : Math.PI, a2 = Math.atan2(dy, dx); let da = a2 - a1; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
      g.strokeStyle = rgba(col, .5); g.lineWidth = 1.5; g.beginPath(); g.moveTo(ox, oy); g.lineTo(ox + Math.cos(a1) * (r + 8), oy); g.stroke();
      g.strokeStyle = rgba(col, .85); g.lineWidth = 2; g.beginPath(); g.arc(ox, oy, r, a1, a1 + da, da < 0); g.stroke();
      const mid = a1 + da / 2, tx = clamp(ox + Math.cos(mid) * (r + 24), 28, W - 28), ty = clamp(oy + Math.sin(mid) * (r + 16), 66, H - 14);   // kept below the top bar
      g.fillStyle = rgba('#0B0118', .7); g.fillRect(tx - 24, ty - 10, 48, 20); g.fillStyle = col; g.fillText(deg.toFixed(1) + '°', tx, ty); }
    g.textAlign = 'left'; g.restore();
  }
  function drawHitAngle() {
    if (OPT.noAngles || !ckLive() || !G.on || G.over) return; const sp = sightPath(); if (!sp || sp.snapAt == null || !sp.snapSeg) return;
    const P = sp.pts, H0 = P[sp.snapAt], A0 = P[sp.snapAt - 1], B0 = P[sp.snapAt + 1]; if (!H0 || !A0) return;
    const sg = sp.snapSeg, lx = sg[2] - sg[0], ly = sg[3] - sg[1], lL = Math.hypot(lx, ly), bx = A0[0] - H0[0], by = A0[1] - H0[1], bL = Math.hypot(bx, by);
    if (lL < 1 || bL < 1) return;
    let ux = lx / lL, uy = ly / lL; const vx = bx / bL, vy = by / bL; if (ux * vx + uy * vy < 0) { ux = -ux; uy = -uy; }   // the half of the line on the beam's side
    const deg = Math.acos(Math.min(1, ux * vx + uy * vy)) * 180 / Math.PI;
    let good = false; if (B0) { const a = Math.atan2(Math.abs(B0[1] - H0[1]), Math.abs(B0[0] - H0[0])); good = Math.abs(a - Math.PI / 4) <= MIRROR_TOL; }
    const a1 = Math.atan2(uy, ux), a2 = Math.atan2(vy, vx); let da = a2 - a1; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
    const col = good ? '#7CFFCB' : '#FDE8B9', r = 24; g.save(); g.lineCap = 'round';
    g.strokeStyle = rgba(col, .85); g.lineWidth = 2; g.beginPath(); g.arc(H0[0], H0[1], r, a1, a1 + da, da < 0); g.stroke();
    const mid = a1 + da / 2, tx = H0[0] + Math.cos(mid) * (r + 22), ty = H0[1] + Math.sin(mid) * (r + 14);
    g.font = '700 13px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = rgba('#0B0118', .7); g.fillRect(tx - 24, ty - 10, 48, 20); g.fillStyle = col; g.fillText(deg.toFixed(1) + '°', tx, ty);
    g.textAlign = 'left'; g.restore();
  }
  function frame() {
    const tt = performance.now() / 1000, dt = Math.min(.05, tt - last); last = tt;
    if (ctx && !B.on && !G.menu) { controlsStep(dt); if (G.on) { if (!G.paused) gUpdate(dt, now()); } else update(dt, now()); }
    draw(now());
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  // ---------- CASCADE BUILDER (Phill, Dec 6) ----------
  // A blank project: place any game shape anywhere, set balls needed / diamond timers, scroll up to keep building,
  // then ▶ Play. What sits between the start line and the top at scroll 0 is on screen when the game starts; everything
  // higher cascades in, lowest first. Saved on the device (bhd.toy.build); ⧉ Copy puts it on the clipboard as text.
  const BKINDS = [['tri', '△', 'Triangle'], ['sq', '▢', 'Square'], ['pent', '⬠', 'Pentagon'], ['hex', '⬡', 'Hexagon'], ['circ', '◯', 'Circle'],
    ['L', 'L', 'L'], ['T', 'T', 'T'], ['U', 'U', 'U'], ['chev', '‹', 'Chevron'], ['para', '▱', 'Slant'],
    ['prism', '◇', 'Diamond'], ['blue', '◆', 'Blue'], ['bump', '⬣', 'Bumper'], ['hole', '●', 'Black hole']];
  const BFACES = ['down', 'right', 'up', 'left'];
  const B = { on: false, pieces: [], scroll: 0, sel: null, tool: null, cache: new Map(), drag: null, nextId: 1 };
  try { const d = JSON.parse(localStorage.getItem('bhd.toy.build') || 'null'); if (d && Array.isArray(d.pieces)) { B.pieces = d.pieces; B.nextId = 1 + Math.max(0, ...B.pieces.map((p) => p.id || 0)); } } catch (e) {}
  const bSave = () => { try { localStorage.setItem('bhd.toy.build', JSON.stringify({ v: 1, pieces: B.pieces })); } catch (e) {} };
  const bBase = () => H - stripH() - 50;                       // the start line on screen (scroll 0)
  const bR = () => Math.min(46, W * .115);
  const isDia = (k) => k === 'prism' || k === 'blue', hasNeed = (k) => !isDia(k) && k !== 'bump';
  function seeded(seed, fn) { const r0 = Math.random; let a = seed >>> 0 || 1; Math.random = () => { a ^= a << 13; a ^= a >>> 17; a ^= a << 5; return ((a >>> 0) % 1e6) / 1e6; }; try { return fn(); } finally { Math.random = r0; } }
  // real game pieces for one spec, at screen position x, y (shapes, diamonds, bumpers, or a black hole with its cluster and rings)
  function bMake(p, x, y) {
    const R = bR();
    if (p.k === 'prism' || p.k === 'blue') { const st = makePrism(x, y, p.k === 'blue'); st.life = st.lifeMax = p.timer || 10; return [st]; }
    if (p.k === 'bump') return [gPiece(x, y, 'bump' + (p.sides || 4), 'down', 0, R)];
    if (p.k === 'hole') {
      const grp = { custom: true }, h = makeHole(x, y, p.need || 8); h.group = grp; if (BH_RINGS) h.rings = RING_R.map((r, k) => ({ r, k, flash: -9, hue: (k * 120 + p.id * 37) % 360 }));
      const ring = seeded(p.seed || p.id * 7919, () => clusterRing(x, y));
      const pcs = ring.pieces.map((o) => { const st = makeStack({ col: '#6D3BF8', sound: G.sound, dir: 'up' }); Object.assign(st, o, { gx: true, need: 0, got: 0, role: 0 }); gSetChord(st); st.group = grp; return st; });
      return [...pcs, h]; }
    return [gPiece(x, y, p.k, p.f || 'down', p.need || 4, R)];
  }
  function bStacks(p) {   // cached for drawing in the builder (rebuilt when the spec changes)
    const key = [p.k, p.f, p.need, p.timer, p.sides, p.seed, W, H].join();
    let c = B.cache.get(p.id); if (!c || c.key !== key) { const sx = p.x * W, sy = bBase() - p.h; c = { key, list: bMake(p, sx, sy), ox: sx, oy: sy }; B.cache.set(p.id, c); }
    return c;
  }
  function bScreen(p) { return [p.x * W, bBase() - p.h + B.scroll]; }
  function bDraw(t) {
    const base = bBase() + B.scroll, sec = 100 / gFall();   // seconds per 100 px at the start speed
    g.save(); g.font = '700 11px system-ui, sans-serif'; g.textBaseline = 'bottom';
    for (let h = 100; ; h += 100) { const y = base - h; if (y < -20) break; if (y > H) continue;
      g.strokeStyle = rgba('#AC4FFB', .12); g.lineWidth = 1; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke();
      if (h > bBase()) { g.fillStyle = rgba('#FDE8B9', .35); g.fillText(`+${Math.round((h - bBase()) / 100 * sec)}s`, 8, y - 2); } }
    const topY = base - bBase();   // the top of the screen when Play starts
    g.strokeStyle = rgba('#FDC626', .45); g.setLineDash([6, 6]); g.beginPath(); g.moveTo(0, topY); g.lineTo(W, topY); g.stroke(); g.setLineDash([]);
    g.fillStyle = rgba('#FDC626', .7); g.fillText('top of the screen at Play · higher cascades in', 8, topY - 3);
    g.strokeStyle = rgba('#3DFF8F', .5); g.beginPath(); g.moveTo(0, base); g.lineTo(W, base); g.stroke();
    g.fillStyle = rgba('#3DFF8F', .8); g.fillText('start line', 8, base - 3);
    g.restore();
    for (const p of B.pieces) { const c = bStacks(p), [sx, sy] = bScreen(p), dx = sx - c.ox, dy = sy - c.oy;
      if (sy < -200 || sy > H + 200) continue;
      for (const s of c.list) { const x0 = s.x, y0 = s.y; s.x += dx; s.y += dy; (s.bh ? drawHole : s.prism ? drawPrism : s.barrier ? drawBarrier : s.bumper ? drawBumper : drawShape)(s, t); if (s.prism) drawPrismTimer(s, t); s.x = x0; s.y = y0; }
      if (B.sel === p) { g.save(); g.strokeStyle = '#FDC626'; g.lineWidth = 2; g.setLineDash([5, 5]); g.beginPath(); g.arc(sx, sy, bHitR(p) + 6, 0, 7); g.stroke(); g.restore(); } }
  }
  const bHitR = (p) => p.k === 'hole' ? BH_R + 2 * CL_R + 8 : isDia(p.k) ? PRISM_R * 1.2 : bR();
  function bPick(x, y) { let best = null, bd = 1e9; for (const p of B.pieces) { const [sx, sy] = bScreen(p), d = Math.hypot(sx - x, sy - y); if (d < (p.k === 'hole' ? BH_R + 10 : bHitR(p) + 4) && d < bd) { bd = d; best = p; } } return best; }
  function bAdd(k, x, y) {
    const p = { id: B.nextId++, k, x: clamp(x / W, .05, .95), h: Math.round(bBase() - (y - B.scroll)), f: 'down' };
    if (hasNeed(k)) p.need = k === 'hole' ? 8 : 4; if (isDia(k)) p.timer = 10; if (k === 'bump') p.sides = 4; if (k === 'hole') p.seed = Math.floor(Math.random() * 1e9);
    B.pieces.push(p); bSelect(p); bSave();
  }
  function bSelect(p) {
    B.sel = p; const el = $('bsel'); el.hidden = !p; if (!p) return;
    el.style.bottom = $('bpal').offsetHeight + 'px';
    $('bNeedRow').hidden = !hasNeed(p.k); $('bTimeRow').hidden = !isDia(p.k); $('bTurn').hidden = isDia(p.k);
    $('bTurn').textContent = p.k === 'hole' ? '↻ New gap' : p.k === 'bump' ? '↻ Sides' : '↻ Opening';
    $('bNeed').textContent = p.need; $('bTime').textContent = (p.timer || 10) + 's';
  }
  function bPalette() {
    const el = $('bpal'); el.innerHTML = '';
    for (const [k, ic, name] of BKINDS) { const b = document.createElement('button'); b.innerHTML = `${ic}<small>${name}</small>`; b.className = B.tool === k ? 'on' : '';
      b.onclick = () => { B.tool = B.tool === k ? null : k; bPalette(); }; el.appendChild(b); }
  }
  function bOpen(on) {
    B.on = on; $('bbar').hidden = !on; $('bpal').hidden = !on; $('bar').hidden = on; $('gbar').hidden = true;
    if (on) { select(null); showPresets(false); T.balls = []; bPalette(); bSelect(null); B.cache.clear(); } else { bSelect(null); $('bsel').hidden = true; }
  }
  // touch: tap empty space with a shape picked = place it there; tap a piece = select it, drag it to move; drag empty space = scroll
  cv.addEventListener('pointerdown', (e) => { if (!B.on) return; e.stopImmediatePropagation(); cv.setPointerCapture(e.pointerId);
    const p = bPick(e.clientX, e.clientY); B.drag = { id: e.pointerId, p, sx: e.clientX, sy: e.clientY, lx: e.clientX, ly: e.clientY, moved: false }; if (p) bSelect(p); }, true);
  cv.addEventListener('pointermove', (e) => { if (!B.on) return; e.stopImmediatePropagation(); const d = B.drag; if (!d || d.id !== e.pointerId) return;
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 8) d.moved = true;
    if (d.moved) { const dx = e.clientX - d.lx, dy = e.clientY - d.ly;
      if (d.p) { d.p.x = clamp(d.p.x + dx / W, .03, .97); d.p.h = Math.round(d.p.h - dy); } else B.scroll = Math.max(0, B.scroll + dy); }
    d.lx = e.clientX; d.ly = e.clientY; }, true);
  const bUp = (e) => { if (!B.on) return; e.stopImmediatePropagation(); const d = B.drag; B.drag = null; if (!d || d.id !== e.pointerId) return;
    if (d.p) { if (d.moved) bSave(); return; }
    if (!d.moved) { if (B.tool) bAdd(B.tool, e.clientX, e.clientY); else bSelect(null); } };
  cv.addEventListener('pointerup', bUp, true); cv.addEventListener('pointercancel', bUp, true);
  cv.addEventListener('wheel', (e) => { if (!B.on) return; B.scroll = Math.max(0, B.scroll - e.deltaY); e.preventDefault(); }, { passive: false });
  document.querySelectorAll('#bsel [data-k]').forEach((b) => b.onclick = () => { const p = B.sel; if (!p) return; const k = b.dataset.k, d = +b.dataset.d;
    if (k === 'need') p.need = clamp((p.need || 4) + d, 1, 60); else p.timer = clamp((p.timer || 10) + d, 1, 60); bSelect(p); bSave(); });
  $('bTurn').onclick = () => { const p = B.sel; if (!p) return;
    if (p.k === 'hole') p.seed = Math.floor(Math.random() * 1e9); else if (p.k === 'bump') p.sides = (p.sides || 4) % 6 + 1 < 3 ? 3 : (p.sides || 4) % 6 + 1; else p.f = BFACES[(BFACES.indexOf(p.f || 'down') + 1) % 4];
    bSave(); };
  $('bDup').onclick = () => { const p = B.sel; if (!p) return; const q = Object.assign({}, p, { id: B.nextId++, h: p.h + bHitR(p) * 2 + 20 }); if (q.k === 'hole') q.seed = Math.floor(Math.random() * 1e9); B.pieces.push(q); bSelect(q); bSave(); };
  $('bDel').onclick = () => { const p = B.sel; if (!p) return; B.pieces = B.pieces.filter((x) => x !== p); B.cache.delete(p.id); bSelect(null); bSave(); };
  $('buildBtn').onclick = () => bOpen(true);
  $('bBack').onclick = () => bOpen(false);
  $('bTop').onclick = () => { B.scroll = 0; };
  $('bClear').onclick = () => {   // a second tap within 6 s brings it back
    if (!B.pieces.length && B.undo && performance.now() - B.undoT < 6000) { B.pieces = B.undo; B.undo = null; B.cache.clear(); bSave(); return toast('Brought it back'); }
    if (!B.pieces.length) return; B.undo = B.pieces; B.undoT = performance.now(); B.pieces = []; B.cache.clear(); bSelect(null); bSave(); toast('Cleared. Tap Clear again to bring it back.'); };
  $('bCopy').onclick = () => { const txt = JSON.stringify({ cascade: 'stackfall-v1', screen: [W, H], startLine: bBase(), pieces: B.pieces });
    const done = () => toast('Copied. Paste it to Claude to use it in the game.');
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, () => bCopyFallback(txt, done)); else bCopyFallback(txt, done); };
  function bCopyFallback(txt, done) { const ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (e) { toast('Couldn’t copy here'); } ta.remove(); }
  // ▶ Play: the game with exactly this cascade (no random patterns, no surprise black holes)
  function bPlay() {
    if (!B.pieces.length) return toast('Add a few shapes first');
    bOpen(false); gStart(); G.custom = true; G.stacks = []; G.sweetNext = 1e9; G.sweet = null; G.orb = null; gCount = 0;
    for (const p of [...B.pieces].sort((a, b) => a.h - b.h)) G.stacks.push(...bMake(p, p.x * W, bBase() - p.h));
    $('gExit').textContent = '✕ Build';
  }
  $('bPlay').onclick = () => bPlay();
  // ======================================================================
  // VIOLET SIGNAL P3 (Dot's report, Dec 20): every world gets its own background tint, accent and a faint motif in two corners.
  // Decoration only: drawn once into a cached canvas per screen size and world, 10% alpha, at the screen edges, behind play.
  // ======================================================================
  const WORLD_LOOK = [
    ['#100122', '#BFF3FF', 'M8 52H56'], ['#140622', '#AC4FFB', 'M3 20L20 3M44 61L61 44'], ['#110B23', '#7CFFCB', 'M6 8l10 15l-10 15M55 24l-10 15l10 15'],
    ['#160623', '#FD80C3', 'M6 8l8 6l-8 6M58 38l-8 6l8 6'], ['#0A1027', '#3D9BFF', 'M4 9h56M4 14h56M4 53h56'], ['#1C0C19', '#FDC626', 'M5 5h3m4 0h3m4 0h3m20 54h3m4 0h3m4 0h3'],
    ['#0F0926', '#B4A5FF', 'M2 30A28 28 0 0 1 30 2M34 62A28 28 0 0 0 62 34'], ['#0C1025', '#BFF3FF', 'M5 3v20M12 3v13M3 5h20M3 12h13M59 61V41M52 61V48M61 59H41M61 52H48'],
    ['#110724', '#FEAC83', 'M2 4Q10 16 22 6M42 58q12-10 20 2M47 61q5-5 12 0'], ['#0B0118', '#AC4FFB', 'M0 24Q8 8 24 0M40 64Q56 56 64 40'],
  ].map(([bg, accent, motif]) => ({ bg, accent, motif }));
  const lookWorld = () => clamp((G.on && G.camp ? G.world : G.menuWorld) || 1, 1, 10);
  let bgCache = null;
  function drawWorldBg() {
    if (SKIN && SKIN.bg) return SKIN.bg(g, W, H, now(), lookWorld());
    const w = lookWorld(), key = `${w}|${W}|${H}|${DPR}|${CALM()}`;
    if (!bgCache || bgCache.key !== key) {
      const L = WORLD_LOOK[w - 1], c = bgCache && bgCache.c || document.createElement('canvas'); c.width = Math.round(W * DPR); c.height = Math.round(H * DPR);
      const q = c.getContext('2d'); q.setTransform(DPR, 0, 0, DPR, 0, 0); q.fillStyle = L.bg; q.fillRect(0, 0, W, H);
      const vg = q.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * .7); vg.addColorStop(0, rgba(L.accent, .07)); vg.addColorStop(.55, 'rgba(74,14,109,.16)'); vg.addColorStop(1, rgba(L.bg, 0));
      if (!CALM()) { q.fillStyle = vg; q.fillRect(0, 0, W, H); }   // calm: flat, like the screens
      const S = Math.min(W, H) * .62, path = new Path2D(L.motif);   // the 64x64 motif: its top-left half in the top-left corner, its bottom-right half in the bottom-right corner
      q.strokeStyle = rgba(L.accent, .1); q.lineCap = 'round'; q.lineJoin = 'round';
      for (const [ox, oy, tl] of [[0, 0, true], [W - S, H - S, false]]) {
        q.save(); q.translate(ox, oy); q.scale(S / 64, S / 64); q.beginPath(); if (tl) { q.moveTo(0, 0); q.lineTo(64, 0); q.lineTo(0, 64); } else { q.moveTo(64, 64); q.lineTo(64, 0); q.lineTo(0, 64); } q.closePath(); q.clip();
        q.lineWidth = 1.5 * 64 / S; q.stroke(path); q.restore(); }
      bgCache = { key, c };
    }
    g.drawImage(bgCache.c, 0, 0, W, H);
  }
  // clear sparks (Dot P3): up to eight 1-2 px sparks per clear, gone within 180 ms, 24 at most on screen; plus an 80 ms warm-white outline crest
  const CSPARKS = [];
  function clearFx(s, t) {
    if (SKIN && SKIN.clear) { SKIN.clear(s, t); return; }
    if (RM()) { CSPARKS.push({ crest: s, t0: t }); return; }
    for (let j = 0; j < 8; j++) { const a = j / 8 * 6.283 + Math.random() * .5, v = 110 + Math.random() * 90; CSPARKS.push({ x: s.x, y: s.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t0: t, c: s.col || '#BFF3FF', r: 1 + Math.random() }); }
    CSPARKS.push({ crest: s, t0: t });
    let n = 0; for (let i = CSPARKS.length - 1; i >= 0; i--) if (!CSPARKS[i].crest && ++n > 24) CSPARKS.splice(i, 1);
  }
  function drawClearFx(t, dt) {
    if (SKIN && SKIN.drawClear) SKIN.drawClear(g, t, dt);
    g.save(); g.globalCompositeOperation = 'lighter';
    for (let i = CSPARKS.length - 1; i >= 0; i--) { const p = CSPARKS[i], e = t - p.t0;
      if (p.crest) { if (e > .08) { CSPARKS.splice(i, 1); continue; } const s = p.crest; if (!s.verts) continue; g.strokeStyle = rgba('#FFF4EA', .9 * (1 - e / .08)); g.lineWidth = 2; g.beginPath(); s.verts.forEach(([x, y], k) => k ? g.lineTo(s.x + x, s.y + y) : g.moveTo(s.x + x, s.y + y)); g.closePath(); g.stroke(); continue; }
      if (e > .18) { CSPARKS.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; g.fillStyle = rgba(p.c, 1 - e / .18); g.fillRect(p.x - p.r / 2, p.y - p.r / 2, p.r, p.r); }
    g.restore();
  }
  // pause (same freeze as the sound picker), quit to the menu, start a world (Dec 20 release screens)
  function gPause(on) {
    if (on) { if (!G.on || G.over || G.paused) return; dronesStopAll(); lzPadOff(now()); burnSound(0, null); bhDrone(0, false); G.paused = true; G.pauseAt = performance.now(); return; }
    if (!G.paused) return; G.paused = false; const pd = (performance.now() - G.pauseAt) / 1000; G.t0 += pd; G.boostUntil += pd; G.sweetNext += pd; G.ct0 += pd; if (G.shieldUntil) G.shieldUntil += pd; if (G.shieldNext) G.shieldNext += pd;
  }
  function gQuit() { G.paused = false; gSoundOpen(false); burnSound(0, null); bhDrone(0, false); dronesStopAll(); lzPadOff(now()); G.on = false; G.over = false; G.stacks = []; T.balls = []; $('gameover').hidden = true; $('gbar').hidden = true; $('gtut').hidden = true; G.menu = true; }
  function gPlayWorld(w) { G.menu = false; G.paused = false; $('gsound').hidden = true; window.SF_START_WORLD = w || 1; window.SF_START_LVL = 1; realign(); $('title').hidden = true; $('gExit').hidden = true; $('goToy').hidden = true; gStart(); }
  window.SF = { on: (e, f) => (SFH[e] = SFH[e] || []).push(f), audioStart, play: gPlayWorld, pause: gPause, quit: gQuit, tut: (on) => gTut(on), G, T, WORLD_LOOK, WORLD_TITLE, WORLDS, PCN, WORLD_HOME,
    setMenu: (on, w) => { G.menu = !!on; if (w) G.menuWorld = w; }, setVolume: (v) => { OPT.volume = v; if (master) master.gain.value = .9 * v; }, setMuted: (m) => { T.muted = !!m; }, hasAudio: () => !!ctx,
    soundPanel: (on) => { if (on) { renderGSounds(); syncSus(); } else gSoundOpen(false); $('gsound').hidden = !on; } };
  window.__toy = { rub: () => ({ L: +rubE.L.toFixed(2), R: +rubE.R.toFixed(2), pad: !!rubPad, g: rubPad ? +rubPad.out.gain.value.toFixed(4) : null, ctx: ctx && ctx.state }), holeCleared, bankShots, leadAng, sweetStart, sweetDesign, setAimAng, setRail: (x) => { railTarget = railX = x; }, sightPath, G, gStart, gSpawn, T, PRESETS, applyPreset, aim: () => aim, aimAng: () => aimAng, rail: () => railX, sequence, heldIdx, doorSide, cannon, makePrism, placeBlue, B, bPlay, bOpen, gFormation, gDirector, canHit, gPiece, sweetEnd, setLevel, levelBreak, FORM2, clusterRing, colorBlast, makeBarrier, gClear, setWorld, campDeath, bandShow, campPieces, wavePieces, worldProg, worldMelody, clearable, thumbSummarize };
})();
