// Guess piano-roll notes from an audio stem (used when there is no MIDI).
// Melody / bass: pitch tracking (YIN) on a downsampled copy. Drums: hits in three bands become kick / snare / hat rows.
const SR = 11025;

function mono(buf) {
  const n = buf.length, out = new Float32Array(n);
  for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < n; i++) out[i] += d[i] / buf.numberOfChannels; }
  return out;
}
function downsample(x, from, to) {
  const r = from / to, n = Math.floor(x.length / r), out = new Float32Array(n);
  // simple box filter then pick: good enough for pitch up to ~1.5 kHz
  const w = Math.max(1, Math.round(r));
  for (let i = 0; i < n; i++) { let s = 0; const k = Math.floor(i * r); for (let j = 0; j < w; j++) s += x[k + j] || 0; out[i] = s / w; }
  return out;
}
const tick = () => new Promise((r) => setTimeout(r, 0));

// progress(fraction) is called now and then; the work yields so the page stays responsive
export async function notesFromStem(buf, mode = 'melody', progress = () => {}, sens = 0.5) {
  if (mode === 'drums') return drumsFromStem(buf, progress, sens);
  const x = downsample(mono(buf), buf.sampleRate, SR);
  const hop = 128, minLag = Math.floor(SR / 1100), maxLag = Math.ceil(SR / 38), win = maxLag * 2;
  const frames = Math.max(0, Math.floor((x.length - win - maxLag) / hop));
  const f0 = new Float32Array(frames), rms = new Float32Array(frames);
  const dif = new Float32Array(maxLag + 1);
  let peak = 1e-6;
  for (let f = 0; f < frames; f++) {
    const o = f * hop;
    let e = 0;
    for (let i = 0; i < win; i++) e += x[o + i] * x[o + i];
    rms[f] = Math.sqrt(e / win); peak = Math.max(peak, rms[f]);
    if (f % 400 === 0) { progress((f / frames) * 0.9); await tick(); }
  }
  const gate = peak * (0.18 - sens * 0.14);
  for (let f = 0; f < frames; f++) {
    if (rms[f] < gate) continue;
    const o = f * hop;
    // YIN difference + cumulative mean normalised difference
    for (let lag = 1; lag <= maxLag; lag++) {
      let s = 0;
      for (let i = 0; i < win - maxLag; i += 2) { const d = x[o + i] - x[o + i + lag]; s += d * d; }
      dif[lag] = s;
    }
    let run = 0, best = -1;
    for (let lag = 1; lag <= maxLag; lag++) {
      run += dif[lag];
      let c = run > 0 ? (dif[lag] * lag) / run : 1;
      if (lag >= minLag && c < 0.18) {
        // walk down to the local minimum
        let l = lag;
        while (l + 1 <= maxLag) { const nr = run + dif[l + 1]; const cn = (dif[l + 1] * (l + 1)) / nr; if (cn < c) { l++; run = nr; c = cn; } else break; }
        best = l; break;
      }
    }
    if (best > 0) {
      // parabolic refinement
      const a = dif[best - 1] || dif[best], b = dif[best], cc = dif[best + 1] || dif[best];
      const sh = (a - cc) / (2 * (a - 2 * b + cc) || 1);
      f0[f] = SR / (best + (Math.abs(sh) < 1 ? sh : 0));
    }
    if (f % 200 === 0) { progress(0.1 + (f / frames) * 0.85); await tick(); }
  }
  // frames -> midi numbers, median filtered, then joined into notes
  const midi = new Int16Array(frames).fill(-1);
  for (let f = 0; f < frames; f++) if (f0[f] > 0) midi[f] = Math.round(69 + 12 * Math.log2(f0[f] / 440));
  const med = new Int16Array(frames).fill(-1);
  for (let f = 0; f < frames; f++) {
    const w = [];
    for (let k = -2; k <= 2; k++) { const v = midi[f + k]; if (v >= 0) w.push(v); }
    if (midi[f] >= 0 && w.length >= 3) { w.sort((p, q) => p - q); med[f] = w[w.length >> 1]; }
  }
  const dt = hop / SR, notes = [];
  let st = -1, cur = -1, vs = 0;
  const close = (f) => { if (cur >= 0 && f - st >= 3) notes.push({ t: st * dt, d: (f - st) * dt, n: cur, v: Math.min(1, vs / (f - st) / peak * 1.6), ch: 0 }); };
  for (let f = 0; f <= frames; f++) {
    const m = f < frames ? med[f] : -1;
    // a new note on pitch change, silence, or a fresh attack
    const attack = f > 2 && f < frames && rms[f] > rms[f - 2] * 1.8 && rms[f] > gate * 2;
    if (m !== cur || attack) { close(f); st = f; cur = m; vs = 0; }
    if (f < frames) vs += rms[f];
  }
  progress(1);
  return finish(notes);
}

async function drumsFromStem(buf, progress, sens) {
  const bands = [[20, 150, 36], [180, 2500, 38], [6000, 16000, 42]]; // kick, snare, hat rows
  const notes = [];
  for (let b = 0; b < bands.length; b++) {
    const [lo, hi, row] = bands[b];
    const oc = new OfflineAudioContext(1, buf.length, buf.sampleRate);
    const src = oc.createBufferSource(); src.buffer = buf;
    let node = src;
    const hp = oc.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = lo; node.connect(hp); node = hp;
    const lp = oc.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.min(hi, buf.sampleRate / 2 - 100); node.connect(lp); node = lp;
    node.connect(oc.destination); src.start();
    const out = (await oc.startRendering()).getChannelData(0);
    const hop = Math.round(buf.sampleRate * 0.01), n = Math.floor(out.length / hop);
    const env = new Float32Array(n);
    let peak = 1e-6;
    for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < hop; j++) { const v = out[i * hop + j]; s += v * v; } env[i] = Math.sqrt(s / hop); peak = Math.max(peak, env[i]); }
    let avg = 0, last = -1e9;
    const k = 1.7 - sens * 0.8, floor = peak * (0.12 - sens * 0.08);
    for (let i = 1; i < n; i++) {
      avg = avg * 0.97 + env[i] * 0.03;
      if (env[i] > floor && env[i] > avg * k && env[i] > env[i - 1] * 1.25 && i - last > 6) {
        notes.push({ t: i * 0.01, d: 0.09, n: row, v: Math.min(1, env[i] / peak * 1.3), ch: 9 });
        last = i;
      }
    }
    progress((b + 1) / bands.length);
    await tick();
  }
  notes.sort((a, b) => a.t - b.t);
  return finish(notes);
}

function finish(notes) {
  let lo = 127, hi = 0, maxDur = 0;
  for (const x of notes) { lo = Math.min(lo, x.n); hi = Math.max(hi, x.n); maxDur = Math.max(maxDur, x.d); }
  if (!notes.length) { lo = 48; hi = 72; }
  return { notes, lo, hi, maxDur, trackName: '' };
}

export const looksLikeDrums = (name) => /drum|kick|snare|hat|hh|perc|clap|cymbal|ride|shaker|top|loop/i.test(name);
