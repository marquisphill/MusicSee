// Side scroller category: a 2D game map made from the song, and a player that runs over it.
// Everything is drawn on a 2D canvas that sits right in front of the camera, so glow, trails and colour FX still apply.
import * as THREE from 'three';
import { firstNoteAt } from './midi.js?v=17';

const COL = 4; // map column width, in 720p pixels
const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

export class SideLayer {
  constructor(camera) {
    this.cv = document.createElement('canvas');
    this.cv.width = 1280; this.cv.height = 720;
    this.g = this.cv.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.cv);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.mat = new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthWrite: false, depthTest: false, fog: false, toneMapped: false });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.mat);
    this.mesh.renderOrder = 999;
    this.mesh.frustumCulled = false;
    this.mesh.position.z = -1;
    camera.add(this.mesh);
    this.img = null; this.imgSrc = '';
    this.reset();
  }
  reset() {
    this.cols = []; this.dist = 0; this.h = 0; this.peak = 0; this.lastT = -1; this.prevBeat = 0; this.lastSpikeD = -1e9; this.nextId = 1;
    this.pl = { y: null, vy: 0, air: false, dead: 0, deadT: 0, spin: 0, flash: 0, blink: 0, trail: [], plans: {}, deaths: 0, squash: 0 };
  }
  setVisible(v) { this.mesh.visible = v; }
  loadPicture(src) {
    if (src === this.imgSrc) return;
    this.imgSrc = src; this.img = null;
    if (!src) return;
    const im = new Image();
    im.onload = () => { if (this.imgSrc === src) this.img = im; };
    im.src = src;
  }
  // ground top (y, canvas px) under screen x, or null if no ground there yet
  groundAt(x, L) {
    const n = this.cols.length;
    if (!n || x > L.nowX) return null;
    const i = Math.floor((L.nowX - x - (this.dist - this.cols[n - 1].d)) / L.colPx);
    const c = this.cols[n - 1 - Math.max(0, i)];
    return c ? L.groundY - c.h * L.hillPx : null;
  }
  update(t, dt, aMap, aPl, p, beatMap, beatPl, cam, pxH, lanes = [], midi = {}) {
    const show = p.mapOn || p.plOn || lanes.length;
    this.mesh.visible = show;
    if (!show) return;
    // fit the plane to the camera view and the canvas to the drawing size
    const h = 2 * Math.tan((cam.fov * Math.PI) / 360), w = h * cam.aspect;
    this.mesh.scale.set(w, h, 1);
    const H = Math.min(1440, Math.max(360, Math.round(pxH || 720))), W = Math.round(H * cam.aspect);
    if (this.cv.width !== W || this.cv.height !== H) { this.cv.width = W; this.cv.height = H; this.tex.dispose(); }
    // a jump in time (seek, loop) starts the level again
    if (this.lastT < 0 || t < this.lastT - 0.05 || t > this.lastT + 0.5) this.reset();
    this.lastT = t;

    const s = H / 720, all = p.allSize ?? 1;
    const ms = (p.mapSize ?? 1) * all;
    const L = {
      s, W, H, colPx: COL * s * ms,
      nowX: W * p.mapNow + (p.mapMX || 0) * H / 2,
      groundY: H * 0.82 - (p.mapMY || 0) * H / 2,
      hillPx: H * 0.55 * p.mapHeight * ms,
    };
    // ---- build the map: one new column each time the level scrolls a column further ----
    const speed = p.mapSpeed * s * ms;
    const raw = Math.max(0, aMap.level ?? aMap.bands.all);
    // hills use the full height: loudness is measured against the recent loudest moment
    this.peak = Math.max(raw, (this.peak || 0.05) * Math.exp(-dt * 0.25), 0.05);
    const lvl = Math.pow(raw / this.peak, 1.6);
    const k = 1 - Math.pow(p.mapSmooth, dt * 60);
    this.h += (lvl - this.h) * k;
    const rising = beatMap > 0.65 && this.prevBeat < 0.45;
    this.prevBeat = beatMap;
    let spikeNow = false;
    if (rising) {
      // not every beat: Spikes sets how many, and they stay far enough apart to be jumpable
      const gap = 150 * s * ms;
      if (hash(this.nextId * 3.7 + Math.floor(t * 8)) < p.mapSpikes && this.dist - this.lastSpikeD > gap) spikeNow = true;
    }
    this.dist += speed * dt;
    const need = Math.ceil(L.nowX / L.colPx) + 8;
    // a fresh level starts with flat ground under the player instead of an empty screen
    if (!this.cols.length) for (let i = need - 1; i >= 1; i--) this.cols.push({ d: this.dist - i * L.colPx, h: 0, spike: 0, id: 0 });
    while (this.cols.length === 0 || this.dist - this.cols[this.cols.length - 1].d >= L.colPx) {
      const d = this.cols.length ? this.cols[this.cols.length - 1].d + L.colPx : this.dist;
      const c = { d, h: this.h, spike: 0, id: 0 };
      if (spikeNow) { c.spike = p.mapSpikeH * (0.7 + 0.3 * Math.min(1, beatMap)); c.id = this.nextId++; this.lastSpikeD = d; spikeNow = false; }
      this.cols.push(c);
      if (this.cols.length > need) this.cols.splice(0, this.cols.length - need);
      if (this.cols.length > 4000) break;
    }
    this.L = L;

    const g = this.g;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, H);
    if (p.mapOn) this.drawMap(g, L, p, aMap);
    if (lanes.length) this.drawRolls(g, L, p, t, speed, lanes, midi);
    if (p.plOn) this.updatePlayer(g, L, p, dt, beatPl, speed, t);
    this.tex.needsUpdate = true;
  }

  drawMap(g, L, p, a) {
    const { W, H, colPx, nowX, groundY, hillPx, s } = L;
    const cols = this.cols, n = cols.length;
    const xOf = (i) => nowX - (this.dist - cols[i].d); // columns slide left smoothly as the level scrolls
    const glow = p.mapGlow;
    g.save();
    g.lineJoin = 'round';
    // ground
    if (p.mapStyle === 'blocks') {
      const b = Math.max(3, p.mapBlock * s);
      g.fillStyle = p.mapColA;
      for (let x = Math.floor((nowX % b) - b); x < nowX; x += b) {
        const top = this.groundAt(x + b / 2, L);
        if (top == null) continue;
        const ty = Math.round(top / b) * b;
        g.fillRect(x, ty, b - 1, H - ty);
        g.fillStyle = p.mapColB; g.fillRect(x, ty, b - 1, Math.max(2, b * 0.25)); g.fillStyle = p.mapColA;
      }
    } else {
      g.beginPath();
      g.moveTo(xOf(0), H + 2);
      for (let i = 0; i < n; i++) g.lineTo(xOf(i), groundY - cols[i].h * hillPx);
      if (n) g.lineTo(nowX, groundY - cols[n - 1].h * hillPx);
      g.lineTo(nowX, H + 2);
      g.closePath();
      if (p.mapStyle === 'solid') {
        const gr = g.createLinearGradient(0, groundY - hillPx, 0, H);
        gr.addColorStop(0, p.mapColA); gr.addColorStop(1, '#000000');
        g.fillStyle = gr; g.fill();
      }
      g.beginPath();
      for (let i = 0; i < n; i++) { const x = xOf(i), y = groundY - cols[i].h * hillPx; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
      if (n) g.lineTo(nowX, groundY - cols[n - 1].h * hillPx);
      g.strokeStyle = p.mapColB; g.lineWidth = Math.max(1.5, 3 * s);
      g.shadowColor = p.mapColB; g.shadowBlur = 14 * s * glow;
      g.stroke();
    }
    // spikes
    g.shadowColor = p.mapSpikeCol; g.shadowBlur = 16 * s * glow;
    g.fillStyle = p.mapSpikeCol;
    for (let i = 0; i < n; i++) {
      const c = cols[i];
      if (!c.spike) continue;
      const x = xOf(i), base = groundY - c.h * hillPx, sh = c.spike * 80 * s * (p.mapSize ?? 1), sw = 30 * s * (p.mapSize ?? 1);
      g.beginPath(); g.moveTo(x - sw / 2, base + 2); g.lineTo(x, base - sh); g.lineTo(x + sw / 2, base + 2); g.closePath(); g.fill();
    }
    // the line where sound turns solid
    g.shadowBlur = 10 * s * glow; g.shadowColor = p.mapWaveCol;
    g.strokeStyle = p.mapWaveCol; g.globalAlpha = 0.55; g.lineWidth = Math.max(1, 2 * s);
    if (p.mapSplit !== false) { g.setLineDash([6 * s, 6 * s]); g.beginPath(); g.moveTo(nowX, 0); g.lineTo(nowX, H); g.stroke(); g.setLineDash([]); }
    g.globalAlpha = 1;
    // live waveform on the right, squeezing down into the ground height at the line
    const wave = a.wave, top = n ? groundY - cols[n - 1].h * hillPx : groundY;
    const span = W - nowX;
    if (wave && span > 4) {
      const amp = hillPx * 0.9 * p.mapWaveAmp + 30 * s * p.mapWaveAmp;
      const pts = [];
      const steps = Math.max(24, Math.round(span / (3 * s)));
      for (let j = 0; j <= steps; j++) {
        const u = j / steps, x = nowX + u * span;
        const v = wave[Math.floor(u * (wave.length - 1))] || 0;
        pts.push([x, top - v * amp * Math.min(1, u * 3)]);
      }
      g.beginPath(); g.moveTo(nowX, H + 2);
      for (const [x, y] of pts) g.lineTo(x, y);
      g.lineTo(W, H + 2); g.closePath();
      g.globalAlpha = 0.06; g.fillStyle = p.mapWaveCol; g.fill(); g.globalAlpha = 1;
      g.beginPath(); pts.forEach(([x, y], j) => (j ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.strokeStyle = p.mapWaveCol; g.lineWidth = Math.max(1.5, 2.5 * s); g.shadowBlur = 18 * s * glow; g.stroke();
    }
    g.restore();
  }

  // ---- piano roll lanes: MIDI notes scroll in from the right and light up as they cross the line ----
  drawRolls(g, L, p, t, speed, lanes, midi) {
    const { W, H, s, nowX } = L;
    const top = H * 0.07;
    const bottom = p.mapOn ? Math.max(top + H * 0.2, L.groundY - L.hillPx - H * 0.05) : H * 0.93;
    const slot = (bottom - top) / lanes.length;
    const off = p.midiOffset || 0;
    const spb = p.tempoLock && p.bpm > 0 ? 60 / p.bpm : 0;
    lanes.forEach((q, i) => {
      const m = midi[q.rollMidi];
      const lh = slot * q.rollSize * 0.86;
      const cy = top + slot * (i + 0.5) - (q.rollMY || 0) * H / 2;
      const y0 = cy - lh / 2, x0 = (q.rollMX || 0) * H / 2;
      const lo = m && q.rollFit ? m.lo : Math.min(q.rollLo, q.rollHi), hi = m && q.rollFit ? m.hi : Math.max(q.rollLo, q.rollHi);
      const rows = Math.max(1, hi - lo + 1), rh = lh / rows;
      const keyW = q.rollKeys ? Math.min(40 * s, W * 0.06) : 0;
      g.save();
      g.beginPath(); g.rect(keyW, y0 - 4 * s, W, lh + 8 * s); g.clip();
      // lane floor + beat lines
      g.globalAlpha = 0.035; g.fillStyle = q.rollColA; g.fillRect(0, y0, W, lh); g.globalAlpha = 1;
      if (q.rollGridOn && spb) {
        g.strokeStyle = q.rollColA; g.lineWidth = 1;
        const t0 = t - nowX / speed, t1 = t + (W - nowX) / speed;
        for (let k = Math.ceil((t0 - (p.bar1 || 0)) / spb); (p.bar1 || 0) + k * spb < t1; k++) {
          const bt = (p.bar1 || 0) + k * spb, x = nowX + x0 + (bt - t) * speed;
          g.globalAlpha = k % 4 === 0 ? 0.3 : 0.1;
          g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y0 + lh); g.stroke();
        }
        g.globalAlpha = 1;
      }
      if (!m) {
        g.fillStyle = q.rollColA; g.globalAlpha = 0.7; g.font = `${Math.round(14 * s)}px Segoe UI, sans-serif`;
        g.fillText('Add a MIDI file (♪ › Add MIDI) and pick it under “Plays MIDI”', keyW + 12 * s, cy + 5 * s);
        g.restore(); return;
      }
      const notes = m.notes;
      const tL = t - off - (nowX + x0) / speed, tR = t - off + (W - nowX - x0) / speed;
      const glow = q.rollGlow;
      for (let k = firstNoteAt(notes, tL - m.maxDur); k < notes.length; k++) {
        const n = notes[k];
        if (n.t > tR) break;
        if (n.n < lo || n.n > hi) continue;
        const x = nowX + x0 + (n.t + off - t) * speed, w = Math.max(3 * s, n.d * speed);
        if (x + w < keyW) continue;
        const tt = t - off;
        const playing = tt >= n.t && tt <= n.t + n.d, past = tt > n.t + n.d;
        const pop = playing ? q.rollPop * Math.exp(-(tt - n.t) * 7) : 0;
        const yy = y0 + (hi - n.n) * rh;
        const hh = Math.max(2, rh * 0.82) * (1 + pop * 0.9), yc = yy + rh / 2;
        g.globalAlpha = (past ? q.rollPast : 1) * (q.rollVel ? 0.45 + 0.55 * n.v : 1);
        g.fillStyle = playing ? q.rollColB : q.rollColA;
        g.strokeStyle = g.fillStyle;
        g.shadowColor = playing ? q.rollColB : q.rollColA;
        g.shadowBlur = (playing ? 22 + pop * 30 : 6) * s * glow;
        const st = q.rollStyle;
        if (st === 'dots') { g.beginPath(); g.arc(x + Math.min(w, hh) / 2, yc, hh / 2, 0, 7); g.fill(); if (w > hh * 1.5) { g.globalAlpha *= 0.4; g.fillRect(x + hh / 2, yc - hh * 0.15, w - hh / 2, hh * 0.3); } }
        else if (st === 'line') { g.lineWidth = Math.max(1, 1.5 * s); g.strokeRect(x, yc - hh / 2, w, hh); }
        else if (st === 'round' && g.roundRect) { g.beginPath(); g.roundRect(x, yc - hh / 2, w, hh, Math.min(hh / 2, 6 * s)); g.fill(); }
        else g.fillRect(x, yc - hh / 2, w, hh);
      }
      g.restore();
      g.save();
      // piano keys
      if (keyW) {
        for (let n = lo; n <= hi; n++) {
          const black = [1, 3, 6, 8, 10].includes(n % 12);
          g.fillStyle = black ? '#111' : '#e8e8f0'; g.globalAlpha = 0.85;
          g.fillRect(0, y0 + (hi - n) * rh, keyW * (black ? 0.62 : 1), Math.max(1, rh - 0.5));
        }
      }
      if (q.rollLabel) {
        g.globalAlpha = 0.8; g.fillStyle = q.rollColA; g.shadowColor = '#000'; g.shadowBlur = 4;
        g.font = `600 ${Math.round(Math.max(10, Math.min(16 * s, lh * 0.22)))}px Segoe UI, sans-serif`;
        g.fillText(m.trackName || m.name, keyW + 8 * s, y0 + Math.max(12 * s, Math.min(18 * s, lh * 0.25)));
      }
      g.restore();
    });
  }

  updatePlayer(g, L, p, dt, beat, speed, t) {
    const { s, H, W } = L;
    const P = this.pl;
    const size = 46 * s * p.plSize * (p.allSize ?? 1);
    const x = W * 0.3 + (p.plMX || 0) * H / 2;
    const yOff = (p.plMY || 0) * H / 2;
    const ground = (p.mapOn ? this.groundAt(x, L) : null) ?? L.groundY;
    const floor = ground - yOff;
    const G = 2600 * s;
    const vj = Math.sqrt(2 * G * Math.max(70 * s, 80 * s * p.plJump * (p.mapSpikeH + 0.4)));
    const T = (2 * vj) / G;
    P.squash += (beat * p.plBounce - P.squash) * Math.min(1, dt * 18);
    P.flash *= Math.exp(-dt * 4);

    if (P.dead) {
      // lit up, tumbling off the bottom of the screen
      P.vy += G * dt; P.y += P.vy * dt; P.spin += dt * 9; P.deadT += dt;
      if (P.deadT > p.plRespawn) { P.dead = 0; P.y = floor; P.vy = 0; P.air = false; P.blink = 1.2; P.spin = 0; P.trail = []; }
    } else {
      if (P.y == null) P.y = floor;
      P.blink = Math.max(0, P.blink - dt);
      // look ahead for spikes and plan a jump: skill sets how well it is timed
      const skill = p.plSkill;
      if (p.mapOn) {
        const n = this.cols.length;
        for (let i = n - 1; i >= 0; i--) {
          const c = this.cols[i];
          if (!c.spike) continue;
          const cx = L.nowX - (this.dist - c.d);
          const ahead = cx - x;
          if (ahead < -size) break;
          if (P.plans[c.id] === undefined) {
            const r1 = hash(c.id * 1.31), r2 = hash(c.id * 7.77);
            const miss = skill >= 0.995 ? false : r1 < Math.pow(1 - skill, 1.4) * 0.75;
            const err = skill >= 0.995 ? 0 : (r2 * 2 - 1) * (1 - skill) * T * 0.55;
            P.plans[c.id] = miss ? -1 : (speed * T) / 2 + err * speed; // jump when the spike is this far ahead
          }
          const plan = P.plans[c.id];
          if (plan >= 0 && !P.air && ahead <= plan && ahead > -size) { P.vy = -vj; P.air = true; P.plans[c.id] = -2; }
          // hit?
          const sh = c.spike * 80 * s * (p.mapSize ?? 1), sw = 30 * s * (p.mapSize ?? 1);
          const top = L.groundY - c.h * L.hillPx - yOff;
          if (Math.abs(ahead) < sw / 2 + size * 0.3 && P.y > top - sh * 0.55 && !P.blink && skill < 0.995) {
            P.dead = 1; P.deadT = 0; P.vy = -vj * 0.7; P.flash = 1; P.deaths++; P.air = true;
            break;
          }
        }
        if (Object.keys(P.plans).length > 64) P.plans = {};
      }
      if (!P.dead) {
        if (P.air) {
          P.vy += G * dt; P.y += P.vy * dt;
          if (P.vy > 0 && P.y >= floor) { P.y = floor; P.vy = 0; P.air = false; P.squash = Math.max(P.squash, 0.35); }
        } else if (floor < P.y - 0.5) P.y = floor; // step up onto a hill
        else if (floor > P.y + 6 * s) { P.air = true; P.vy = 0; } // ground dropped away: fall
        else P.y = floor;
      }
    }
    // draw
    if (P.dead && P.y > H + size * 2) { this.drawDeaths(g, L, p); return; }
    if (p.plTrail && !P.dead) {
      P.trail.push(P.y);
      if (P.trail.length > 10) P.trail.shift();
      g.save(); g.fillStyle = p.plCol2;
      P.trail.forEach((ty, i) => { g.globalAlpha = (i / P.trail.length) * 0.25; const r = size * 0.18 * (i / P.trail.length); g.beginPath(); g.arc(x - (P.trail.length - i) * 7 * s, ty - size / 2, r, 0, 7); g.fill(); });
      g.restore();
    }
    if (P.blink && Math.floor(P.blink * 12) % 2) { this.drawDeaths(g, L, p); return; }
    const sq = P.squash * 0.35;
    const sw = size * (1 + sq), sh2 = size * (1 - sq * 0.8);
    g.save();
    g.translate(x, P.y - sh2 / 2);
    g.rotate(P.dead ? P.spin : P.air ? Math.max(-0.5, Math.min(0.5, P.vy / (vj * 2))) : 0);
    const lit = P.flash;
    g.shadowColor = lit > 0.05 ? '#ffffff' : p.plCol; g.shadowBlur = (5 + lit * 30) * s * p.plGlow;
    const col = lit > 0.05 ? mix(p.plCol, '#ffffff', Math.min(1, lit * 1.3)) : p.plCol;
    if (p.plStyle === 'picture' && this.img) {
      const ar = this.img.width / this.img.height;
      g.drawImage(this.img, -sw * ar / 2, -sh2 / 2, sw * ar, sh2);
      if (lit > 0.05) { g.globalAlpha = lit; g.fillStyle = '#ffffff'; g.fillRect(-sw * ar / 2, -sh2 / 2, sw * ar, sh2); g.globalAlpha = 1; }
    } else {
      g.fillStyle = col;
      g.beginPath();
      if (p.plStyle === 'ball') g.ellipse(0, 0, sw / 2, sh2 / 2, 0, 0, 7);
      else if (g.roundRect) g.roundRect(-sw / 2, -sh2 / 2, sw, sh2, size * 0.18); else g.rect(-sw / 2, -sh2 / 2, sw, sh2);
      g.fill();
      // eyes (x when it dies)
      g.shadowBlur = 0; g.fillStyle = P.dead ? '#000' : p.plCol2; g.strokeStyle = '#000'; g.lineWidth = Math.max(1, size * 0.07);
      for (const ex of [0.12, 0.32]) {
        if (P.dead) { const cx = ex * sw, r = size * 0.08; g.beginPath(); g.moveTo(cx - r, -sh2 * 0.12 - r); g.lineTo(cx + r, -sh2 * 0.12 + r); g.moveTo(cx + r, -sh2 * 0.12 - r); g.lineTo(cx - r, -sh2 * 0.12 + r); g.stroke(); }
        else { g.beginPath(); g.arc(ex * sw, -sh2 * 0.12, size * 0.09, 0, 7); g.fill(); g.fillStyle = '#000'; g.beginPath(); g.arc(ex * sw + size * 0.03, -sh2 * 0.12, size * 0.045, 0, 7); g.fill(); g.fillStyle = p.plCol2; }
      }
    }
    g.restore();
    this.drawDeaths(g, L, p);
  }
  drawDeaths(g, L, p) {
    if (!p.plDeaths) return;
    g.save();
    g.font = `600 ${Math.round(22 * L.s)}px Segoe UI, sans-serif`;
    g.fillStyle = p.plCol; g.shadowColor = '#000'; g.shadowBlur = 6;
    g.fillText(`✖ ${this.pl.deaths}`, 20 * L.s, 40 * L.s);
    g.restore();
  }
}

function mix(a, b, k) {
  const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16);
  const c = [16, 8, 0].map((sh) => Math.round(((A >> sh) & 255) * (1 - k) + ((B >> sh) & 255) * k));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}
