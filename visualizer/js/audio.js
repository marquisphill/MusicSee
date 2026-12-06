// Sound analysis. Everything is computed straight from the decoded song,
// so live preview and the frame-perfect video render see exactly the same numbers.

export const SPEC_BINS = 128;
export const F_MIN = 20;
export const F_MAX = 16000;

export const BANDS = [
  ['sub', 20, 60],
  ['bass', 60, 250],
  ['lowmid', 250, 500],
  ['mid', 500, 2000],
  ['highmid', 2000, 6000],
  ['air', 6000, 16000],
];

const BEAT_RANGES = {
  kick: [30, 150],
  snare: [150, 4000],
  hats: [5000, 16000],
  any: [20, 16000],
};

class FFT {
  constructor(n) {
    this.n = n;
    const bits = Math.log2(n);
    this.rev = new Uint32Array(n);
    for (let i = 0; i < n; i++) {
      let r = 0;
      for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
      this.rev[i] = r;
    }
    this.cos = new Float32Array(n / 2);
    this.sin = new Float32Array(n / 2);
    for (let k = 0; k < n / 2; k++) {
      this.cos[k] = Math.cos((2 * Math.PI * k) / n);
      this.sin[k] = -Math.sin((2 * Math.PI * k) / n);
    }
  }
  transform(re, im) {
    const n = this.n, rev = this.rev;
    for (let i = 0; i < n; i++) {
      const j = rev[i];
      if (j > i) {
        let t = re[i]; re[i] = re[j]; re[j] = t;
        t = im[i]; im[i] = im[j]; im[j] = t;
      }
    }
    for (let size = 2; size <= n; size <<= 1) {
      const half = size >> 1, step = n / size;
      for (let i = 0; i < n; i += size) {
        for (let j = 0, k = 0; j < half; j++, k += step) {
          const a = i + j, b = a + half;
          const c = this.cos[k], s = this.sin[k];
          const tr = re[b] * c - im[b] * s;
          const ti = re[b] * s + im[b] * c;
          re[b] = re[a] - tr; im[b] = im[a] - ti;
          re[a] += tr; im[a] += ti;
        }
      }
    }
  }
}

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smoothstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export function binFreq(i) {
  return F_MIN * Math.pow(F_MAX / F_MIN, i / (SPEC_BINS - 1));
}

export class Analyzer {
  constructor(buffer) {
    this.sr = buffer.sampleRate;
    this.duration = buffer.duration;
    const len = buffer.length;
    const mono = new Float32Array(len);
    const ch = buffer.numberOfChannels;
    for (let c = 0; c < ch; c++) {
      const d = buffer.getChannelData(c);
      for (let i = 0; i < len; i++) mono[i] += d[i] / ch;
    }
    this.mono = mono;

    this.N = 4096;
    this.fft = new FFT(this.N);
    this.re = new Float32Array(this.N);
    this.im = new Float32Array(this.N);
    this.win = new Float32Array(this.N);
    let wsum = 0;
    for (let i = 0; i < this.N; i++) {
      this.win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (this.N - 1));
      wsum += this.win[i];
    }
    this.norm = 2 / wsum;
    this.binHz = this.sr / this.N;
    this.mag = new Float32Array(this.N / 2);

    // log-spaced output bins
    this.binLo = new Float32Array(SPEC_BINS);
    this.binHi = new Float32Array(SPEC_BINS);
    this.binF = new Float32Array(SPEC_BINS);
    const ratio = Math.pow(F_MAX / F_MIN, 1 / (SPEC_BINS - 1));
    for (let i = 0; i < SPEC_BINS; i++) {
      const f = binFreq(i);
      this.binF[i] = f;
      this.binLo[i] = f / Math.sqrt(ratio);
      this.binHi[i] = f * Math.sqrt(ratio);
    }

    this.raw = new Float32Array(SPEC_BINS); // focus-weighted, unsmoothed
    this.spec = new Float32Array(SPEC_BINS); // focus-weighted, smoothed (what visuals use)
    this.weight = new Float32Array(SPEC_BINS);
    this.wave = new Float32Array(512);
    this.peaks = null;
    this.reset();
  }

  reset() {
    this._views = {};
    this.spec.fill(0);
    this.raw.fill(0);
    this.bands = { sub: 0, bass: 0, lowmid: 0, mid: 0, highmid: 0, air: 0, all: 0, beat: 0 };
    this.beat = 0;
    this.beatCount = 0;
    this.lastBeatT = -10;
    this.onsetAvg = 0.02;
    this.energyAvg = 0;
    this.hit = false;
  }

  // magnitude spectrum (dB-normalised 0..1) of the window centred on time t, into out[]
  _spectrum(t, out, gainDb, tilt) {
    const N = this.N, half = N >> 1;
    const center = Math.round(t * this.sr);
    const start = center - half;
    const mono = this.mono, len = mono.length;
    for (let i = 0; i < N; i++) {
      const k = start + i;
      this.re[i] = k >= 0 && k < len ? mono[k] * this.win[i] : 0;
      this.im[i] = 0;
    }
    this.fft.transform(this.re, this.im);
    for (let k = 0; k < half; k++) {
      this.mag[k] = Math.hypot(this.re[k], this.im[k]) * this.norm;
    }
    const binHz = this.binHz;
    for (let i = 0; i < SPEC_BINS; i++) {
      const ka = this.binLo[i] / binHz, kb = this.binHi[i] / binHz;
      let m;
      if (kb - ka < 1) {
        const kc = this.binF[i] / binHz;
        const k0 = Math.floor(kc), fr = kc - k0;
        m = this.mag[k0] * (1 - fr) + this.mag[Math.min(k0 + 1, half - 1)] * fr;
      } else {
        m = 0;
        const a = Math.floor(ka), b = Math.min(Math.ceil(kb), half - 1);
        for (let k = a; k <= b; k++) if (this.mag[k] > m) m = this.mag[k];
      }
      let db = 20 * Math.log10(m + 1e-9) + gainDb + tilt * Math.log2(this.binF[i] / 1000);
      out[i] = Math.pow(clamp01((db + 72) / 62), 1.6);
    }
  }

  // energy in the beat range (0..1)
  _beatEnergy(arr, lo, hi) {
    let s = 0, n = 0;
    for (let i = 0; i < SPEC_BINS; i++) {
      const f = this.binF[i];
      if (f >= lo && f <= hi) { s += arr[i]; n++; }
    }
    return n ? s / n : 0;
  }

  /**
   * Advance analysis to time t (seconds). dt is the frame step.
   * o: { gain, tilt, smooth, focusLo, focusHi, beatSrc, beatSens, beatDecay }
   */
  update(t, dt, o) {
    const lo = Math.min(o.focusLo, o.focusHi), hi = Math.max(o.focusLo, o.focusHi);
    for (let i = 0; i < SPEC_BINS; i++) {
      const f = this.binF[i];
      this.weight[i] = smoothstep(lo / 1.2, lo, f) * (1 - smoothstep(hi, hi * 1.2, f));
    }
    if (!this._tmp) { this._tmp = new Float32Array(SPEC_BINS); this._prev = new Float32Array(SPEC_BINS); }
    this._spectrum(t, this._tmp, o.gain, o.tilt);
    const attack = 1 - Math.exp(-dt * 40);
    const release = 1 - Math.exp(-dt * (2 + (1 - o.smooth) * 30));
    for (let i = 0; i < SPEC_BINS; i++) {
      const v = this._tmp[i] * this.weight[i];
      this.raw[i] = v;
      const s = this.spec[i];
      this.spec[i] = s + (v - s) * (v > s ? attack : release);
    }

    // named bands
    const b = this.bands;
    let allS = 0, allN = 0;
    for (const [name, fa, fb] of BANDS) {
      let s = 0, n = 0;
      for (let i = 0; i < SPEC_BINS; i++) {
        const f = this.binF[i];
        if (f >= fa && f < fb) { s += this.spec[i]; n++; }
      }
      b[name] = n ? Math.min(1, (s / n) * 1.1) : 0;
    }
    for (let i = 0; i < SPEC_BINS; i++) {
      if (this.weight[i] > 0.5) { allS += this.spec[i]; allN++; }
    }
    b.all = allN ? Math.min(1, (allS / allN) * 1.1) : 0;

    // beat / onset detection: energy now vs 30 ms ago, in the chosen range, inside the focus window
    let [blo, bhi] = BEAT_RANGES[o.beatSrc] || BEAT_RANGES.kick;
    const flo = Math.max(blo, lo), fhi = Math.min(bhi, hi);
    let eNow = 0, onset = 0;
    // spectrum 30 ms ago: the global beat and every object's own beat compare against it
    this._spectrum(Math.max(0, t - 0.03), this._prev, o.gain, o.tilt);
    this._t = t; this._dt = dt; this._o = o; this._flo = lo; this._fhi = hi;
    if (fhi > flo) {
      eNow = this._beatEnergy(this._tmp, flo, fhi);
      const ePrev = this._beatEnergy(this._prev, flo, fhi);
      onset = Math.max(0, eNow - ePrev);
    }
    const k = 1 - Math.exp(-dt / 1.2);
    this.energyAvg += (eNow - this.energyAvg) * k;
    const thrMul = 3.2 - o.beatSens * 2.2; // sens 0 -> 3.2x, sens 1 -> 1.0x
    const thr = Math.max(0.025, this.onsetAvg * thrMul);
    this.hit = false;
    if (onset > thr && eNow > this.energyAvg * 0.85 && eNow > 0.08 && t - this.lastBeatT > 0.14) {
      this.hit = true;
      this.lastBeatT = t;
      this.beatCount++;
      this.beat = 1;
    } else {
      this.beat *= Math.exp(-dt * o.beatDecay);
    }
    this.onsetAvg += (onset - this.onsetAvg) * (1 - Math.exp(-dt / 0.8));
    b.beat = this.beat;

    // waveform around t
    const c = Math.round(t * this.sr), W = this.wave.length;
    const step = Math.max(1, Math.round(this.sr / 44100 * 2));
    this._waveC = c; this._waveStep = step; this._waveGen = (this._waveGen || 0) + 1;
    for (let i = 0; i < W; i++) {
      const kk = c + (i - W / 2) * step;
      this.wave[i] = kk >= 0 && kk < this.mono.length ? this.mono[kk] : 0;
    }
  }

  drive(name) {
    return this.bands[name] ?? this.bands.all;
  }

  // what one object hears: the song squeezed into its own frequency range [lo, hi] Hz
  // sens: the object's own beat sensitivity, 0.5 = same as the master
  view(key, lo, hi, sens = 0.5) {
    const l = Math.max(F_MIN, Math.min(lo, hi)), h = Math.min(F_MAX, Math.max(lo, hi));
    const full = l <= F_MIN * 1.01 && h >= F_MAX * 0.99;
    if (full && Math.abs(sens - 0.5) < 0.005) return this;
    if (!this._views) this._views = {};
    const v = this._views[key] || (this._views[key] = new AnalyzerView(this));
    v.sens = sens; v.full = full;
    v.set(l, Math.max(h, l * 1.02));
    return v;
  }

  // sample the smoothed spectrum at u in 0..1 across [lo, hi] Hz (log)
  sample(u, lo = F_MIN, hi = F_MAX) {
    const f = lo * Math.pow(hi / lo, u);
    const x = (Math.log(f / F_MIN) / Math.log(F_MAX / F_MIN)) * (SPEC_BINS - 1);
    if (x <= 0) return this.spec[0];
    if (x >= SPEC_BINS - 1) return this.spec[SPEC_BINS - 1];
    const i = Math.floor(x), fr = x - i;
    return this.spec[i] * (1 - fr) + this.spec[i + 1] * fr;
  }

  overview(buckets) {
    if (this.peaks && this.peaks.length === buckets) return this.peaks;
    const p = new Float32Array(buckets);
    const per = this.mono.length / buckets;
    for (let b = 0; b < buckets; b++) {
      let m = 0;
      const a = Math.floor(b * per), e = Math.floor((b + 1) * per);
      for (let i = a; i < e; i += 8) {
        const v = Math.abs(this.mono[i]);
        if (v > m) m = v;
      }
      p[b] = m;
    }
    this.peaks = p;
    return p;
  }
}

// band-pass biquad (RBJ), run over a short window
function biquad(x, type, f, sr) {
  const w = (2 * Math.PI * Math.min(f, sr * 0.45)) / sr, cs = Math.cos(w), al = Math.sin(w) / (2 * 0.707);
  let b0, b1, b2;
  if (type === 'lp') { b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = b0; } else { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = b0; }
  const a0 = 1 + al, a1 = -2 * cs, a2 = 1 - al;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const x0 = x[i];
    const y0 = (b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x0; y2 = y1; y1 = y0; x[i] = y0;
  }
}

export class AnalyzerView {
  constructor(a) {
    this.a = a;
    this.spec = new Float32Array(SPEC_BINS);
    this.bands = { sub: 0, bass: 0, lowmid: 0, mid: 0, highmid: 0, air: 0, all: 0, beat: 0 };
    this.beat = 0; this.hit = false; this.beatCount = 0; this.lastBeatT = -10; this.onsetAvg = 0.02; this.energyAvg = 0; this._bt = -1;
    this._wave = new Float32Array(a.wave.length);
    this._gen = -1;
  }
  // each object finds its own beats, only inside the range it hears (and inside the master range)
  set(lo, hi) {
    this.lo = lo; this.hi = hi;
    const a = this.a;
    for (let i = 0; i < SPEC_BINS; i++) this.spec[i] = a.sample(i / (SPEC_BINS - 1), lo, hi);
    let s = 0, n = 0;
    for (let i = 0; i < SPEC_BINS; i++) { const f = a.binF[i]; if (f >= lo && f <= hi) { s += a.spec[i]; n++; } }
    const level = Math.min(1, (n ? s / n : a.sample(0.5, lo, hi)) * 1.1);
    if (this.full) Object.assign(this.bands, a.bands); else for (const k in this.bands) this.bands[k] = level;
    this.level = level;
    this._beat();
    this.bands.beat = this.beat;
  }
  _beat() {
    const a = this.a, t = a._t, dt = a._dt, o = a._o;
    if (o == null || t === this._bt) return;
    if (t < this._bt) { this.beat = 0; this.lastBeatT = -10; this.onsetAvg = 0.02; this.energyAvg = 0; }
    this._bt = t;
    // full range: same beat source as the master (kick / snare / hats), only the sensitivity differs
    const [blo, bhi] = this.full ? (BEAT_RANGES[o.beatSrc] || BEAT_RANGES.kick) : [this.lo, this.hi];
    const flo = Math.max(blo, a._flo), fhi = Math.min(bhi, a._fhi);
    let eNow = 0, onset = 0;
    if (fhi > flo) {
      // narrow ranges may sit between bins: widen to at least one bin either side
      const lo = Math.min(flo, fhi / 1.06), hi = Math.max(fhi, flo * 1.06);
      eNow = a._beatEnergy(a._tmp, lo, hi);
      onset = Math.max(0, eNow - a._beatEnergy(a._prev, lo, hi));
    }
    this.energyAvg += (eNow - this.energyAvg) * (1 - Math.exp(-dt / 1.2));
    // the object's own sensitivity rides on top of the master one
    const sens = Math.max(0, Math.min(1, o.beatSens + ((this.sens ?? 0.5) - 0.5) * 2));
    const thr = Math.max(0.025, this.onsetAvg * (3.2 - sens * 2.2));
    this.hit = false;
    if (onset > thr && eNow > this.energyAvg * 0.85 && eNow > 0.08 && t - this.lastBeatT > 0.14) {
      this.hit = true; this.lastBeatT = t; this.beatCount++; this.beat = 1;
    } else this.beat *= Math.exp(-dt * o.beatDecay);
    this.onsetAvg += (onset - this.onsetAvg) * (1 - Math.exp(-dt / 0.8));
  }
  drive(name) { return name === 'beat' ? this.beat : this.full ? this.a.drive(name) : this.level; }
  sample(u, lo = F_MIN, hi = F_MAX) {
    let L = Math.max(lo, this.lo), H = Math.min(hi, this.hi);
    if (H <= L * 1.01) { L = this.lo; H = this.hi; }
    return this.a.sample(u, L, H);
  }
  // the waveform with only this range left in it
  get wave() {
    const a = this.a;
    if (this._gen === a._waveGen) return this._wave;
    this._gen = a._waveGen;
    const W = this._wave.length, warm = 384, step = a._waveStep || 1, c = a._waveC || 0, sr = a.sr / step;
    const buf = new Float32Array(W + warm);
    for (let i = 0; i < buf.length; i++) {
      const k = c + (i - warm - W / 2) * step;
      buf[i] = k >= 0 && k < a.mono.length ? a.mono[k] : 0;
    }
    if (this.lo > F_MIN * 1.01) { biquad(buf, 'hp', this.lo, sr); biquad(buf, 'hp', this.lo, sr); }
    if (this.hi < F_MAX * 0.99) { biquad(buf, 'lp', this.hi, sr); biquad(buf, 'lp', this.hi, sr); }
    // narrow bands are quiet: lift them back to a similar size as the full wave
    const g = Math.min(4, Math.max(1, Math.sqrt(Math.log(F_MAX / F_MIN) / Math.log(this.hi / this.lo))));
    for (let i = 0; i < W; i++) this._wave[i] = buf[i + warm] * g;
    return this._wave;
  }
}

// ---- tempo: find BPM and the first beat from the song itself ----
// onset envelope at 100 frames/s from low-passed energy, then a comb search over BPM and phase
export function detectTempo(a, lo = 70, hi = 200) {
  const sr = a.sr, x = a.mono, fps = 100, hop = Math.round(sr / fps);
  const n = Math.floor(x.length / hop);
  if (n < fps * 4) return null;
  const env = new Float32Array(n);
  // two one-pole low-passes (~200 Hz) keep kicks and bass, then frame energy in dB
  const k = 1 - Math.exp((-2 * Math.PI * 200) / sr);
  let y1 = 0, y2 = 0;
  for (let f = 0; f < n; f++) {
    let e = 0;
    for (let i = f * hop, end = i + hop; i < end; i++) { y1 += (x[i] - y1) * k; y2 += (y1 - y2) * k; e += y2 * y2; }
    env[f] = 10 * Math.log10(e / hop + 1e-9);
  }
  const on = new Float32Array(n);
  for (let f = 1; f < n; f++) on[f] = Math.max(0, env[f] - env[f - 1]);
  // also the full band: snares and hats help when the low end is sparse
  let p = 0;
  for (let f = 0; f < n; f++) {
    let e = 0;
    for (let i = f * hop, end = i + hop; i < end; i++) e += x[i] * x[i];
    const d = 10 * Math.log10(e / hop + 1e-9);
    if (f) on[f] += 0.5 * Math.max(0, d - p);
    p = d;
  }
  const at = (t) => { const i = t * fps, j = Math.floor(i), fr = i - j; return j + 1 < n ? on[j] * (1 - fr) + on[j + 1] * fr : 0; };
  const score = (bpm) => {
    const T = 60 / bpm, beats = Math.floor((n / fps - 1) / T);
    let best = 0, bestPh = 0;
    for (let ph = 0; ph < T; ph += 0.01) {
      let s = 0;
      for (let b = 0; b < beats; b++) s += at(ph + b * T);
      if (s > best) { best = s; bestPh = ph; }
    }
    return { s: best / Math.max(1, beats), ph: bestPh };
  };
  let best = null;
  for (let bpm = lo; bpm <= hi; bpm += 0.5) { const r = score(bpm); if (!best || r.s > best.s) best = { bpm, ...r }; }
  for (let bpm = best.bpm - 0.6; bpm <= best.bpm + 0.6; bpm += 0.02) { const r = score(bpm); if (r.s > best.s) best = { bpm, ...r }; }
  // octave check: prefer the faster tempo when it explains the hits almost as well
  if (best.bpm * 2 <= hi) { const r = score(best.bpm * 2); if (r.s > best.s * 0.8) best = { bpm: best.bpm * 2, ...r }; }
  // refine the phase to 1 ms
  const T = 60 / best.bpm, beats = Math.floor((n / fps - 1) / T);
  let ph = best.ph, top = -1;
  for (let q = best.ph - 0.015; q <= best.ph + 0.015; q += 0.001) {
    let s = 0;
    for (let b = 0; b < beats; b++) s += at(q + b * T);
    if (s > top) { top = s; ph = q; }
  }
  ph = ((ph % T) + T) % T;
  return { bpm: Math.round(best.bpm * 100) / 100, offset: Math.round(ph * 1000) / 1000 };
}

// pulse on a beat grid: 1 right on the grid line, fading with the beat fade speed
export function gridPulse(t, bpm, offset, mult, decay) {
  const T = (60 / bpm) * mult;
  const ph = (t - offset) / T;
  if (ph < 0) return { beat: 0, index: -1 };
  const idx = Math.floor(ph);
  return { beat: Math.exp(-(ph - idx) * T * decay), index: idx };
}
