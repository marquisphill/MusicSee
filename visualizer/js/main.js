import { Analyzer, F_MIN, F_MAX } from './audio.js?v=8';
import { GROUPS, PARAMS, PRESETS, defaults, isLookParam } from './params.js?v=8';
import { Stage } from './scene.js?v=8';
import { Timeline } from './timeline.js?v=8';
import * as Exp from './export.js?v=8';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const LS = 'musicsee-viz:';
const FOCUS = { low: [20, 250], mid: [250, 4000], high: [4000, 16000], all: [20, 16000] };
const ASPECTS = { '16:9': [16, 9], '9:16': [9, 16], '1:1': [1, 1] };

const state = {
  base: defaults(),
  tl: new Timeline(),
  eff: defaults(),
  song: null,
  analyzer: null,
  aspect: '16:9',
  playing: false, offset: 0, startedAt: 0, source: null,
  recMoves: false, lastWrite: {}, touched: new Set(), override: {},
  inPt: null, outPt: null,
  exporting: null, rec: null, recEnd: 0, renderAbort: null,
};

// ---------------- audio ----------------
let ctx = null, gainNode = null, recDest = null;
function ensureAudio() {
  if (ctx) return ctx;
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  gainNode = ctx.createGain();
  gainNode.connect(ctx.destination);
  recDest = ctx.createMediaStreamDestination();
  gainNode.connect(recDest);
  return ctx;
}
const duration = () => (state.song ? state.song.buffer.duration : 0);
function now() {
  if (!state.playing) return state.offset;
  return Math.min(duration(), state.offset + (ctx.currentTime - state.startedAt));
}
function play() {
  if (!state.song || state.playing) return;
  ensureAudio();
  ctx.resume();
  if (state.offset >= duration() - 0.05) state.offset = 0;
  const src = ctx.createBufferSource();
  src.buffer = state.song.buffer;
  src.connect(gainNode);
  src.start(0, state.offset);
  src.onended = () => { if (state.source === src && state.playing) { pause(); } };
  state.source = src;
  state.startedAt = ctx.currentTime;
  state.playing = true;
  state.lastWrite = {};
  $('#playBtn').textContent = '❚❚';
}
function pause() {
  if (!state.playing) return;
  state.offset = now();
  state.playing = false;
  const s = state.source; state.source = null;
  try { s && s.stop(); } catch {}
  $('#playBtn').textContent = '▶';
  for (const id of Object.keys(PARAMS)) if (PARAMS[id].pad) state.base[id] = false;
}
function seek(t) {
  const was = state.playing;
  if (was) pause();
  state.offset = Math.max(0, Math.min(duration(), t));
  state.override = {};
  state.lastWrite = {};
  if (was) play();
}

// silent analyser so visuals still idle without a song
function silentAnalyzer() {
  const sr = 44100, len = sr;
  const d = new Float32Array(len);
  return new Analyzer({ sampleRate: sr, duration: 1, length: len, numberOfChannels: 1, getChannelData: () => d });
}

async function loadSong(name, arrayBuffer) {
  ensureAudio();
  toast(`Decoding ${name}…`);
  let buffer;
  try { buffer = await ctx.decodeAudioData(arrayBuffer); } catch (e) { toast(`Couldn't read that audio file (${e.message || e}).`); return; }
  pause();
  saveNow();
  state.song = { name, buffer };
  state.analyzer = new Analyzer(buffer);
  state.offset = 0;
  $('#songName').textContent = `${name} · ${fmt(buffer.duration)}`;
  $('#songName').classList.remove('muted');
  $('#dropHint').classList.add('hidden');
  if (!restore(name)) {
    state.tl = new Timeline();
    state.inPt = state.outPt = null;
    state.base.titleText = Exp.safeName(name).replace(/[-_]+/g, ' ');
    toast(`Loaded ${name}. Press Space to play.`);
  } else {
    toast(`Loaded ${name} with the look you saved for it.`);
  }
  refreshAll();
}

// ---------------- params ----------------
function activeMarker() { return state.tl.markerAt(now()); }
function editTarget(id) {
  const p = PARAMS[id];
  if (p.global) return state.base;
  const m = activeMarker();
  return m ? m.look : state.base;
}
function setParam(id, v) {
  const p = PARAMS[id];
  editTarget(id)[id] = v;
  const t = now();
  if (state.recMoves && state.playing && (!p.global || p.pad)) {
    state.tl.write(id, t, v, state.lastWrite[id]);
    state.lastWrite[id] = t;
    markAutomated(id);
  } else if (state.tl.has(id)) {
    state.override[id] = { v, until: state.tl.nextPointAfter(id, t) };
  }
  scheduleSave();
}
function computeEff(t) {
  const look = state.tl.lookAt(t, state.base);
  const eff = state.eff;
  for (const id in PARAMS) {
    const p = PARAMS[id];
    let v = p.global ? state.base[id] : look[id] ?? state.base[id];
    const ov = state.override[id];
    if (ov) {
      if (t >= ov.until || t < ov.from) delete state.override[id];
      else v = ov.v;
    }
    if (!state.override[id] && (!p.global || p.pad) && state.tl.has(id) && !state.touched.has(id)) {
      const lv = state.tl.value(id, t);
      v = p.pad ? (state.base[id] || lv) : lv;
    }
    eff[id] = v;
  }
  return eff;
}

// ---------------- stage ----------------
const canvas = $('#view');
const stage = new Stage(canvas);
state.analyzer = silentAnalyzer();

function layout() {
  const wrap = $('#stage');
  const W = wrap.clientWidth - 2, H = wrap.clientHeight - 2;
  const [aw, ah] = ASPECTS[state.aspect];
  let w = W, h = (W * ah) / aw;
  if (h > H) { h = H; w = (H * aw) / ah; }
  // on phones the preview fills the whole screen area; a dashed frame shows what the video will keep
  const guide = $('#frameGuide');
  const fill = false; // the real video shape is shown, centred, with black around it
  if (fill) {
    guide.style.width = `${Math.floor(w)}px`; guide.style.height = `${Math.floor(h)}px`;
    guide.style.left = `${Math.floor((W - w) / 2) + 1}px`; guide.style.top = `${Math.floor((wrap.clientHeight - h) / 2)}px`;
    guide.querySelector('span').textContent = `${state.aspect} video frame`;
    guide.classList.toggle('show', Math.abs(w - W) > 8 || Math.abs(h - H) > 8);
    w = W; h = H;
  } else guide.classList.toggle('show', false);
  canvas.style.width = `${Math.floor(w)}px`;
  canvas.style.height = `${Math.floor(h)}px`;
  if (!state.exporting) stage.setSize(Math.max(2, Math.floor(w)), Math.max(2, Math.floor(h)), Math.min(window.devicePixelRatio || 1, 2));
  drawTimeline();
}
new ResizeObserver(layout).observe($('#stage'));

function step(t, dt, render = true) {
  const eff = computeEff(t);
  state.analyzer.update(Math.max(0, t), dt, eff);
  stage.update(t, dt, state.analyzer, eff);
  if (render) stage.render();
}

let last = performance.now(), frameN = 0;
function frame(ts) {
  requestAnimationFrame(frame);
  if (state.exporting === 'render') return;
  const dt = Math.min(0.1, Math.max(0.001, (ts - last) / 1000));
  last = ts;
  let t = now();
  if (state.exporting === 'record' && t >= state.recEnd) { stopQuickRecord(); t = now(); }
  const lat = state.playing && ctx ? (ctx.outputLatency || 0) + (ctx.baseLatency || 0) : 0;
  step(Math.max(0, t - lat), dt);
  frameN++;
  $('#time').textContent = `${fmt(t, true)} / ${fmt(duration())}`;
  drawMeters();
  drawTimeline(t);
  if (frameN % 5 === 0) syncControls();
  if (frameN % 15 === 0) { updateEditing(); if (SECTIONS.length) updateChipDots(); }
}

// ---------------- controls panel ----------------
const ctlEls = {};
function fmtVal(p, v) {
  if (p.type !== 'range') return '';
  if (p.log) return v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 1 : 2)}k` : `${Math.round(v)}`;
  const dec = p.step >= 1 ? 0 : p.step >= 0.1 ? 1 : p.step >= 0.01 ? 2 : p.step >= 0.001 ? 3 : 4;
  return Number(v).toFixed(dec);
}
const toSlider = (p, v) => (p.log ? (Math.log(v / p.min) / Math.log(p.max / p.min)) * 1000 : v);
const fromSlider = (p, x) => {
  if (!p.log) return Number(x);
  return Math.round(p.min * Math.pow(p.max / p.min, x / 1000));
};

function buildControls() {
  const root = $('#controls');
  root.innerHTML = '';
  for (const g of GROUPS) {
    if (g.hidden) continue;
    const det = document.createElement('details');
    det.className = 'group';
    det.open = !!g.open;
    const sum = document.createElement('summary');
    sum.innerHTML = `<span>${g.title}</span><i class="on-dot"></i>`;
    det.appendChild(sum);
    const body = document.createElement('div');
    body.className = 'body';
    if (g.hint) body.innerHTML = `<p class="ghint">${g.hint}</p>`;
    for (const p of g.params) body.appendChild(buildControl(p));
    det.appendChild(body);
    root.appendChild(det);
    g._dot = sum.querySelector('.on-dot');
  }
}
function buildControl(p) {
  const row = document.createElement('div');
  row.className = 'ctl';
  row.dataset.id = p.id;
  const lab = document.createElement('label');
  lab.innerHTML = `<span>${p.label}</span><i class="auto" title="Has recorded moves. Right-click to clear."></i>`;
  row.appendChild(lab);
  let input, out = null;
  const touchOn = () => state.touched.add(p.id);
  const touchOff = () => state.touched.delete(p.id);
  if (p.type === 'range') {
    out = document.createElement('output');
    row.appendChild(out);
    input = document.createElement('input');
    input.type = 'range';
    if (p.log) { input.min = 0; input.max = 1000; input.step = 1; } else { input.min = p.min; input.max = p.max; input.step = p.step; }
    input.addEventListener('input', () => { const v = fromSlider(p, input.value); out.textContent = fmtVal(p, v); setParam(p.id, v); });
    input.addEventListener('pointerdown', touchOn);
    input.addEventListener('pointerup', touchOff);
    input.addEventListener('pointercancel', touchOff);
    input.addEventListener('focus', touchOn);
    input.addEventListener('blur', touchOff);
    input.addEventListener('dblclick', () => { input.value = toSlider(p, p.def); setParam(p.id, p.def); out.textContent = fmtVal(p, p.def); });
    input.title = 'Double-click to reset';
  } else if (p.type === 'select') {
    input = document.createElement('select');
    for (const [v, l] of p.options) input.add(new Option(l, v));
    input.addEventListener('change', () => setParam(p.id, input.value));
  } else if (p.type === 'toggle') {
    const sw = document.createElement('label');
    sw.className = 'switch';
    input = document.createElement('input');
    input.type = 'checkbox';
    sw.append(input, document.createElement('span'));
    input.addEventListener('change', () => setParam(p.id, input.checked));
    row.appendChild(sw);
  } else if (p.type === 'color') {
    input = document.createElement('input');
    input.type = 'color';
    input.addEventListener('input', () => setParam(p.id, input.value));
    input.addEventListener('focus', touchOn);
    input.addEventListener('blur', touchOff);
  } else if (p.type === 'image') {
    input = document.createElement('div');
    input.className = 'imgctl';
    const thumb = document.createElement('img');
    thumb.alt = '';
    const file = document.createElement('input');
    file.type = 'file'; file.accept = 'image/*'; file.className = 'vh';
    const pick = document.createElement('button');
    pick.className = 'btn small'; pick.textContent = 'Choose picture';
    const clear = document.createElement('button');
    clear.className = 'btn ghost small'; clear.textContent = 'Remove';
    pick.addEventListener('click', () => file.click());
    clear.addEventListener('click', () => { setParam(p.id, ''); syncControls(true); });
    file.addEventListener('change', async () => {
      const f = file.files[0]; file.value = '';
      if (!f) return;
      try {
        const url = await shrinkImage(f, 768);
        setParam(p.id, url);
        if (!state.eff.imgOn) setParam('imgOn', true);
        syncControls(true);
        toast('Picture added.');
      } catch (e) { toast(`Couldn't read that picture (${e.message || e}).`); }
    });
    input.append(thumb, pick, clear, file);
    Object.defineProperty(input, 'value', {
      get: () => thumb.dataset.src || '',
      set: (v) => { thumb.dataset.src = v || ''; thumb.src = v || ''; thumb.style.display = v ? 'block' : 'none'; clear.style.display = v ? '' : 'none'; },
    });
  } else if (p.type === 'text') {
    input = document.createElement('input');
    input.type = 'text';
    input.maxLength = 60;
    input.addEventListener('input', () => setParam(p.id, input.value));
  }
  if (p.type !== 'toggle') row.appendChild(input);
  if (p.type !== 'image' && p.type !== 'text') {
    const rb = document.createElement('button');
    rb.className = 'rst'; rb.type = 'button'; rb.textContent = '↺'; rb.title = 'Back to default';
    rb.addEventListener('click', (e) => {
      e.preventDefault();
      setParam(p.id, p.def);
      if (p.id.endsWith('Spin')) stage.resetSpin(p.group);
      syncControls(true);
    });
    lab.appendChild(rb);
  }
  row.addEventListener('contextmenu', (e) => {
    if (!state.tl.has(p.id)) return;
    e.preventDefault();
    state.tl.clearLane(p.id);
    markAutomated(p.id);
    renderLanes();
    scheduleSave();
    toast(`Cleared recorded moves for “${p.label}”.`);
  });
  ctlEls[p.id] = { row, input, out, last: undefined };
  return row;
}
function markAutomated(id) {
  const c = ctlEls[id];
  if (c) c.row.classList.toggle('automated', state.tl.has(id));
}
function syncControls(force = false) {
  for (const id in ctlEls) {
    const c = ctlEls[id];
    const p = PARAMS[id];
    if (!force && (state.touched.has(id) || document.activeElement === c.input)) continue;
    const v = state.eff[id];
    if (!force && c.last === v) continue;
    c.last = v;
    if (p.type === 'range') { c.input.value = toSlider(p, v); c.out.textContent = fmtVal(p, v); }
    else if (p.type === 'toggle') c.input.checked = !!v;
    else c.input.value = v ?? '';
  }
  for (const g of GROUPS) {
    if (!g._dot) continue;
    const on = g.params.find((p) => p.id.endsWith('On'));
    g._dot.classList.toggle('lit', on ? !!state.eff[on.id] : false);
  }
  // pads
  const lo = state.eff.focusLo, hi = state.eff.focusHi;
  for (const b of $$('.pad.focus')) {
    const [a, z] = FOCUS[b.dataset.focus];
    b.classList.toggle('on', Math.abs(lo - a) < 2 && Math.abs(hi - z) < 2);
  }
  for (const b of $$('.pad.mom')) b.classList.toggle('on', !!state.eff[b.dataset.pad]);
}
function refreshAll() {
  computeEff(now());
  for (const id in ctlEls) markAutomated(id);
  syncControls(true);
  renderLooks();
  renderLanes();
  updateEditing();
  updateRange();
  layout();
}

// ---------------- presets ----------------
function userPresets() {
  try { return JSON.parse(localStorage.getItem(LS + 'presets') || '{}'); } catch { return {}; }
}
function buildPresetSelect() {
  const sel = $('#presetSel');
  sel.innerHTML = '';
  sel.add(new Option('Choose a look…', ''));
  const g1 = document.createElement('optgroup'); g1.label = 'Built in';
  PRESETS.forEach((p, i) => g1.appendChild(new Option(`${p.name}: ${p.vibe}`, `b:${i}`)));
  sel.appendChild(g1);
  const ups = userPresets();
  if (Object.keys(ups).length) {
    const g2 = document.createElement('optgroup'); g2.label = 'Yours';
    for (const n of Object.keys(ups)) g2.appendChild(new Option(n, `u:${n}`));
    sel.appendChild(g2);
  }
}
function applyLook(params) {
  const target = activeMarker() ? activeMarker().look : state.base;
  const d = defaults();
  for (const id in PARAMS) if (isLookParam(id)) target[id] = params[id] ?? d[id];
  state.override = {};
  refreshAll();
  scheduleSave();
}
$('#presetSel').addEventListener('change', (e) => {
  const v = e.target.value;
  if (!v) return;
  if (v.startsWith('b:')) { const p = PRESETS[+v.slice(2)]; applyLook(p.params); toast(`Look: ${p.name}`); }
  else { const n = v.slice(2); applyLook(userPresets()[n]); toast(`Look: ${n}`); }
  e.target.value = '';
});
$('#presetSave').addEventListener('click', () => {
  const name = $('#presetName').value.trim();
  if (!name) { toast('Type a name for this look first.'); $('#presetName').focus(); return; }
  const look = {};
  for (const id in PARAMS) if (isLookParam(id)) look[id] = state.eff[id];
  const ups = userPresets(); ups[name] = look;
  localStorage.setItem(LS + 'presets', JSON.stringify(ups));
  $('#presetName').value = '';
  buildPresetSelect();
  toast(`Saved preset “${name}”. It works on any song.`);
});

// ---------------- looks & moves (timeline tab) ----------------
function addLookHere() {
  const t = now();
  const existing = state.tl.markers.find((m) => Math.abs(m.t - t) < 0.05);
  if (existing) { toast('There is already a look here.'); return; }
  const look = {};
  const cur = state.tl.lookAt(t, state.base);
  for (const id in PARAMS) if (isLookParam(id)) look[id] = cur[id] ?? state.base[id];
  const m = state.tl.addMarker(t, look);
  renderLooks(); updateEditing(); scheduleSave();
  toast(`${m.name} starts at ${fmt(t, true)}. Changes you make now edit it.`);
}
function renderLooks() {
  const root = $('#lookList');
  root.innerHTML = '';
  const act = activeMarker();
  const mk = (name, t, m) => {
    const d = document.createElement('div');
    d.className = 'item' + ((m ? act === m : !act) ? ' active' : '');
    const nameIn = document.createElement('input');
    nameIn.value = name; nameIn.disabled = !m;
    nameIn.addEventListener('change', () => { m.name = nameIn.value || m.name; scheduleSave(); drawTimeline(); });
    const tt = document.createElement('span'); tt.className = 't'; tt.textContent = fmt(t, true);
    const fade = document.createElement('select');
    if (m) {
      for (const [v, l] of [[0, 'Cut'], [0.5, 'Fade 0.5s'], [1, 'Fade 1s'], [2, 'Fade 2s'], [4, 'Fade 4s'], [8, 'Fade 8s']]) fade.add(new Option(l, v));
      fade.value = m.fade;
      fade.addEventListener('change', () => { m.fade = +fade.value; scheduleSave(); });
    } else { fade.add(new Option('Start', '')); fade.disabled = true; }
    const x = document.createElement('button');
    x.className = 'btn ghost small'; x.textContent = m ? '✕' : '⟲';
    x.title = m ? 'Delete this look' : 'Jump to start';
    x.addEventListener('click', (e) => {
      e.stopPropagation();
      if (m) { state.tl.removeMarker(m.id); renderLooks(); updateEditing(); scheduleSave(); } else seek(0);
    });
    d.append(nameIn, tt, fade, x);
    d.addEventListener('click', (e) => { if (e.target === d || e.target === tt) seek(t + 0.001); });
    root.appendChild(d);
  };
  mk('Start look', 0, null);
  for (const m of state.tl.markers) mk(m.name, m.t, m);
}
function renderLanes() {
  const root = $('#laneList');
  const ids = state.tl.laneIds();
  root.innerHTML = ids.length ? '' : '<p class="muted small">No recorded moves yet.</p>';
  for (const id of ids) {
    const p = PARAMS[id];
    const g = GROUPS.find((x) => x.id === p.group);
    const d = document.createElement('div');
    d.className = 'lane';
    d.innerHTML = `<span>${g.hidden ? 'Pad' : g.title} · ${p.label} <span class="muted">(${state.tl.lanes[id].length} points)</span></span>`;
    const x = document.createElement('button');
    x.className = 'btn ghost small'; x.textContent = '✕';
    x.addEventListener('click', () => { state.tl.clearLane(id); markAutomated(id); renderLanes(); scheduleSave(); });
    d.appendChild(x);
    root.appendChild(d);
  }
}
function updateEditing() {
  const m = activeMarker();
  const el = $('#editing');
  const auto = state.tl.laneIds().length;
  el.innerHTML = `Editing <b>${m ? `${escapeHtml(m.name)} (from ${fmt(m.t, true)})` : 'Start look'}</b>` +
    (state.tl.markers.length ? ` · ${state.tl.markers.length + 1} looks` : '') +
    (auto ? ` · ${auto} controls with recorded moves` : '') +
    (state.recMoves ? ' · <b style="color:#ff3b4e">REC armed: moves record while playing</b>' : '');
  const act = $$('#lookList .item');
  if (act.length) {
    const idx = m ? state.tl.markers.indexOf(m) + 1 : 0;
    act.forEach((d, i) => d.classList.toggle('active', i === idx));
  }
}
function updateRange() {
  const has = state.inPt != null || state.outPt != null;
  const a = state.inPt ?? 0, b = state.outPt ?? duration();
  $('#rangeText').textContent = has ? `${fmt(a, true)} → ${fmt(b, true)} (${(b - a).toFixed(1)} s)` : 'whole song';
  $('#exRange').value = has ? 'inout' : 'all';
  updateExInfo();
}

// ---------------- timeline canvas ----------------
const tl = $('#timeline');
let dragMarker = null;
function tlX(t, W) { return duration() ? (t / duration()) * W : 0; }
function drawTimeline(tNow = now()) {
  const dpr = window.devicePixelRatio || 1;
  const W = tl.clientWidth, H = 76;
  if (tl.width !== Math.round(W * dpr)) { tl.width = Math.round(W * dpr); tl.height = Math.round(H * dpr); }
  const g = tl.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  if (!state.song) {
    g.fillStyle = '#8d87a8'; g.font = '12px Segoe UI, sans-serif';
    g.fillText('Timeline: load a song to see it here', 12, 40);
    return;
  }
  const top = 18, wh = H - top - 12, mid = top + wh / 2;
  // in/out
  if (state.inPt != null || state.outPt != null) {
    const a = tlX(state.inPt ?? 0, W), b = tlX(state.outPt ?? duration(), W);
    g.fillStyle = '#00e5ff14'; g.fillRect(a, 0, b - a, H);
    g.fillStyle = '#00e5ff'; g.fillRect(a, 0, 1.5, H); g.fillRect(b - 1.5, 0, 1.5, H);
  }
  // waveform
  const peaks = state.analyzer.overview(Math.max(100, Math.min(4000, Math.round(W))));
  g.fillStyle = '#4b4470';
  for (let x = 0; x < W; x++) {
    const v = peaks[Math.floor((x / W) * peaks.length)] || 0;
    const h = v * wh * 0.95;
    g.fillRect(x, mid - h / 2, 1, h);
  }
  // played part
  const px = tlX(tNow, W);
  g.save(); g.beginPath(); g.rect(0, 0, px, H); g.clip();
  g.fillStyle = '#8a6cff';
  for (let x = 0; x < px; x++) {
    const v = peaks[Math.floor((x / W) * peaks.length)] || 0;
    const h = v * wh * 0.95;
    g.fillRect(x, mid - h / 2, 1, h);
  }
  g.restore();
  // moves ticks
  g.fillStyle = '#ff9b2b';
  for (const id of state.tl.laneIds()) for (const pt of state.tl.lanes[id]) g.fillRect(tlX(pt.t, W), H - 6, 1, 5);
  // looks
  g.font = '11px Segoe UI, sans-serif';
  const act = activeMarker();
  for (const m of state.tl.markers) {
    const x = tlX(m.t, W);
    const on = m === act;
    if (m.fade > 0) { g.fillStyle = '#ff2bd633'; g.fillRect(x, 0, tlX(m.t + m.fade, W) - x, H); }
    g.fillStyle = on ? '#ff2bd6' : '#c58ad9';
    g.fillRect(x, 0, 1.5, H);
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 10, 0); g.lineTo(x + 10, 14); g.lineTo(x, 14); g.fill();
    g.fillStyle = '#fff'; g.fillText(m.name, x + 13, 11);
  }
  // playhead
  g.fillStyle = '#fff'; g.fillRect(px - 1, 0, 2, H);
}
function tlTime(e) {
  const r = tl.getBoundingClientRect();
  return Math.max(0, Math.min(duration(), ((e.clientX - r.left) / r.width) * duration()));
}
tl.addEventListener('pointerdown', (e) => {
  if (!state.song) return;
  const r = tl.getBoundingClientRect();
  const y = e.clientY - r.top;
  const t = tlTime(e);
  if (y < 18) {
    const tol = (12 / r.width) * duration();
    const m = state.tl.markers.find((mm) => t >= mm.t - 2 * tol / 12 && t <= mm.t + tol);
    if (m) { dragMarker = { m, moved: false }; tl.setPointerCapture(e.pointerId); return; }
  }
  seek(t);
  dragMarker = { seeking: true };
  tl.setPointerCapture(e.pointerId);
});
tl.addEventListener('pointermove', (e) => {
  if (!dragMarker) return;
  const t = tlTime(e);
  if (dragMarker.seeking) { seek(t); return; }
  dragMarker.moved = true;
  dragMarker.m.t = t;
  state.tl.sortMarkers();
});
tl.addEventListener('pointerup', () => {
  if (dragMarker && dragMarker.m) {
    if (dragMarker.moved) { renderLooks(); scheduleSave(); } else seek(dragMarker.m.t + 0.001);
  }
  dragMarker = null;
});

// ---------------- meters ----------------
const mc = $('#meters');
function drawMeters() {
  const g = mc.getContext('2d');
  const W = mc.width, H = mc.height;
  g.clearRect(0, 0, W, H);
  const b = state.analyzer.bands;
  const names = ['sub', 'bass', 'lowmid', 'mid', 'highmid', 'air'];
  const cols = ['#ff3b4e', '#ff7a2b', '#ffd21f', '#4cff8a', '#00e5ff', '#9f7bff'];
  const bw = (W - 30) / names.length;
  names.forEach((n, i) => {
    const h = b[n] * (H - 6);
    g.fillStyle = cols[i];
    g.fillRect(4 + i * bw, H - 3 - h, bw - 3, h);
  });
  g.fillStyle = `rgba(255,43,214,${0.15 + b.beat * 0.85})`;
  g.beginPath(); g.arc(W - 13, H / 2, 8, 0, Math.PI * 2); g.fill();
}

// ---------------- persistence ----------------
let saveTimer = null;
function projectData() {
  return {
    app: 'musicsee-visualizer', v: 1, song: state.song ? state.song.name : null,
    base: state.base, timeline: state.tl.toJSON(), aspect: state.aspect,
    inPt: state.inPt, outPt: state.outPt, export: exportSettings(),
  };
}
function scheduleSave() { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 700); }
function saveNow() {
  clearTimeout(saveTimer);
  const key = LS + 'project:' + (state.song ? state.song.name : '(no song)');
  try { localStorage.setItem(key, JSON.stringify(projectData())); localStorage.setItem(LS + 'last', key); } catch {}
}
function applyProject(o) {
  const d = defaults();
  state.base = { ...d, ...(o.base || {}) };
  for (const id in PARAMS) if (PARAMS[id].pad) state.base[id] = false;
  state.tl = new Timeline();
  state.tl.load(o.timeline);
  for (const m of state.tl.markers) for (const id in PARAMS) if (isLookParam(id) && m.look[id] === undefined) m.look[id] = state.base[id];
  state.inPt = o.inPt ?? null; state.outPt = o.outPt ?? null;
  if (o.aspect) setAspect(o.aspect, false);
  if (o.export) loadExportSettings(o.export);
  state.override = {};
}
function restore(name) {
  try {
    const raw = localStorage.getItem(LS + 'project:' + name);
    if (!raw) return false;
    applyProject(JSON.parse(raw));
    return true;
  } catch { return false; }
}
$('#saveProj').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(projectData(), null, 1)], { type: 'application/json' });
  Exp.downloadBlob(blob, `${Exp.safeName(state.song ? state.song.name : 'visualizer')}.musicsee.json`);
});
$('#openProj').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const o = JSON.parse(await f.text());
    if (o.app !== 'musicsee-visualizer') throw new Error('not a MusicSee project');
    applyProject(o);
    refreshAll(); saveNow();
    toast(o.song && (!state.song || state.song.name !== o.song) ? `Opened. This project was made for “${o.song}”.` : 'Project opened.');
  } catch (err) { toast(`Couldn't open that file: ${err.message}`); }
});

// ---------------- aspect ----------------
function setAspect(a, save = true) {
  state.aspect = a;
  $$('#aspectSeg button').forEach((b) => b.classList.toggle('on', b.dataset.a === a));
  $('#exAspect').value = a;
  layout();
  updateExInfo();
  if (save) scheduleSave();
}
$$('#aspectSeg button').forEach((b) => b.addEventListener('click', () => setAspect(b.dataset.a)));
$('#exAspect').addEventListener('change', (e) => setAspect(e.target.value));

// ---------------- export ----------------
function exportSettings() {
  return { res: $('#exRes').value, fps: +$('#exFps').value, q: +$('#exQ').value };
}
function loadExportSettings(o) {
  if (o.res) $('#exRes').value = o.res;
  if (o.fps) $('#exFps').value = String(o.fps);
  if (o.q) $('#exQ').value = String(o.q);
}
function exportDims() {
  const s = exportSettings();
  const [w, h] = Exp.RESOLUTIONS[state.aspect][s.res];
  const bitrate = Math.round(Math.min(120e6, Math.max(4e6, w * h * s.fps * s.q)));
  return { w, h, fps: s.fps, bitrate };
}
function exportRange() {
  if ($('#exRange').value === 'inout') {
    const a = state.inPt ?? 0, b = state.outPt ?? duration();
    return { start: Math.min(a, b), end: Math.max(a, b) };
  }
  return { start: 0, end: duration() };
}
function updateExInfo() {
  const { w, h, fps, bitrate } = exportDims();
  const { start, end } = state.song ? exportRange() : { start: 0, end: 0 };
  const len = end - start;
  const mb = ((bitrate + 256000) * len) / 8 / 1e6;
  $('#exInfo').textContent = `${w}×${h} at ${fps} fps, about ${(bitrate / 1e6).toFixed(0)} Mbps.` +
    (state.song ? ` ${fmt(len)} long, roughly ${mb.toFixed(0)} MB.` : '') +
    (Exp.webCodecsAvailable() ? '' : ' Final render needs Chrome or Edge.');
}
['#exRes', '#exFps', '#exQ', '#exRange'].forEach((s) => $(s).addEventListener('change', () => { updateExInfo(); scheduleSave(); }));

function setBusy(title, text, frac) {
  $('#busy').classList.toggle('hidden', title == null);
  if (title == null) return;
  $('#busyTitle').textContent = title;
  $('#busyText').textContent = text || '';
  $('#busyBar').style.width = `${Math.round((frac || 0) * 100)}%`;
}

function quickRecord() {
  if (!state.song) return toast('Load a song first.');
  if (state.exporting === 'record') return stopQuickRecord();
  if (state.exporting) return;
  ensureAudio();
  const { w, h, fps, bitrate } = exportDims();
  const { start, end } = exportRange();
  pause();
  seek(start);
  state.exporting = 'record';
  stage.setSize(w, h, 1);
  try {
    state.rec = Exp.startQuickRecord(canvas, recDest.stream, fps, bitrate);
  } catch (e) {
    state.exporting = null; layout();
    return toast(e.message);
  }
  state.recEnd = end;
  $('#recBadge').classList.remove('hidden');
  $('#quickBtn').firstChild.textContent = '■ Stop recording';
  play();
}
async function stopQuickRecord() {
  if (state.exporting !== 'record' || !state.rec) return;
  const rec = state.rec; state.rec = null;
  pause();
  rec.stop();
  const { blob, ext } = await rec.done;
  state.exporting = null;
  $('#recBadge').classList.add('hidden');
  $('#quickBtn').firstChild.textContent = '● Quick record';
  layout();
  Exp.downloadBlob(blob, `${Exp.safeName(state.song.name)}-${state.aspect.replace(':', 'x')}-live.${ext}`);
  toast(`Saved ${ext.toUpperCase()} (${(blob.size / 1e6).toFixed(1)} MB) to your downloads.`);
}

async function finalRender() {
  if (!state.song) return toast('Load a song first.');
  if (state.exporting) return;
  if (!Exp.webCodecsAvailable()) return toast('Final render needs Chrome or Edge. Quick record works here.');
  const { w, h, fps, bitrate } = exportDims();
  const { start, end } = exportRange();
  const base = `${Exp.safeName(state.song.name)}-${state.aspect.replace(':', 'x')}-${$('#exRes').value}`;
  let fileHandle = null;
  if (window.showSaveFilePicker && window.top === window) {
    try {
      fileHandle = await window.showSaveFilePicker({ suggestedName: `${base}.mp4`, types: [{ description: 'MP4 video', accept: { 'video/mp4': ['.mp4'] } }] });
    } catch (e) {
      if (e.name === 'AbortError') return;
      fileHandle = null;
    }
  }
  pause();
  state.exporting = 'render';
  stage.setSize(w, h, 1);
  const abort = new AbortController();
  state.renderAbort = abort;
  state.override = {}; state.touched.clear();
  state.analyzer.reset(); stage.reset();
  const dt = 1 / fps;
  for (let t = Math.max(0, start - 1); t < start - 1e-6; t += dt) step(t, dt, false); // warm up smoothing
  setBusy('Rendering final video…', 'Starting…', 0);
  try {
    const res = await Exp.renderVideo({
      width: w, height: h, fps, bitrate, start, end, buffer: state.song.buffer, canvas, fileHandle,
      renderFrame: (t, d) => step(t, d, true),
      signal: abort.signal,
      onProgress: (f, info) => setBusy('Rendering final video…', `Frame ${info.frame} of ${info.frames} · about ${fmt(info.eta)} left`, f),
    });
    if (res.aborted) toast('Render cancelled.');
    else if (res.savedToDisk) toast('Done. Your video is saved where you chose.');
    else {
      Exp.downloadBlob(res.blob, `${base}.${res.ext}`);
      toast(`Done. Saved ${res.ext.toUpperCase()} (${(res.blob.size / 1e6).toFixed(1)} MB) to your downloads.`);
    }
  } catch (e) {
    console.error(e);
    toast(`Render failed: ${e.message || e}`);
  } finally {
    state.exporting = null;
    state.renderAbort = null;
    setBusy(null);
    state.analyzer.reset();
    layout();
  }
}
$('#quickBtn').addEventListener('click', quickRecord);
$('#renderBtn').addEventListener('click', finalRender);
$('#busyCancel').addEventListener('click', () => state.renderAbort && state.renderAbort.abort());

// ---------------- transport, pads, keys ----------------
$('#restartBtn').addEventListener('click', () => {
  if (!state.song) return toast('Load a song first.');
  if (state.exporting) return;
  seek(0);
  play();
});
$('#playBtn').addEventListener('click', () => {
  if (!state.song) return toast('Load a song first.');
  if (state.exporting === 'record') return stopQuickRecord();
  state.playing ? pause() : play();
});
function setFocus(name) {
  const [a, b] = FOCUS[name];
  setParam('focusLo', a);
  setParam('focusHi', b);
  syncControls(true);
}
$$('.pad.focus').forEach((b) => b.addEventListener('click', () => setFocus(b.dataset.focus)));
function padDown(id) { if (state.base[id]) return; state.touched.add(id); setParam(id, true); }
function padUp(id) { if (!state.base[id]) return; setParam(id, false); state.touched.delete(id); }
$$('.pad.mom').forEach((b) => {
  const id = b.dataset.pad;
  b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); padDown(id); });
  b.addEventListener('pointerup', () => padUp(id));
  b.addEventListener('pointercancel', () => padUp(id));
});
function toggleRec() {
  state.recMoves = !state.recMoves;
  $('#recBtn').classList.toggle('on', state.recMoves);
  state.lastWrite = {};
  updateEditing();
  toast(state.recMoves ? 'REC armed. Play the song and move things: your moves are saved.' : 'REC off.');
}
$('#recBtn').addEventListener('click', toggleRec);
$('#lookBtn').addEventListener('click', addLookHere);
$('#lookBtn2').addEventListener('click', addLookHere);
function setIn() { state.inPt = now(); if (state.outPt != null && state.outPt <= state.inPt) state.outPt = null; updateRange(); scheduleSave(); toast(`In point ${fmt(state.inPt, true)}`); }
function setOut() { state.outPt = now(); if (state.inPt != null && state.inPt >= state.outPt) state.inPt = null; updateRange(); scheduleSave(); toast(`Out point ${fmt(state.outPt, true)}`); }
$('#inBtn').addEventListener('click', setIn);
$('#outBtn').addEventListener('click', setOut);
$('#clearRange').addEventListener('click', () => { state.inPt = state.outPt = null; updateRange(); scheduleSave(); });
$('#clearLanes').addEventListener('click', () => { state.tl.clearLanes(); refreshAll(); scheduleSave(); toast('All recorded moves cleared.'); });
$('#performBtn').addEventListener('click', () => { document.body.classList.toggle('perform'); setTimeout(layout, 50); });
$('#fsBtn').addEventListener('click', () => {
  if (document.fullscreenElement) { document.exitFullscreen(); return; }
  const el = document.body.classList.contains('mobile') ? document.documentElement : $('#stage');
  const fs = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!fs) { toast('Full screen is not available here. Perform view hides the controls instead.'); return; }
  const r = fs.call(el);
  if (r && r.catch) r.catch(() => toast('Full screen is blocked here. Perform view hides the controls instead.'));
});
$$('.tabs button').forEach((b) => b.addEventListener('click', () => {
  $$('.tabs button').forEach((x) => x.classList.toggle('on', x === b));
  $$('.tab').forEach((x) => x.classList.toggle('on', x.id === `tab-${b.dataset.tab}`));
  if (b.dataset.tab === 'timeline') { renderLooks(); renderLanes(); }
}));

const typing = () => {
  const el = document.activeElement;
  return el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && ['text', 'search', ''].includes(el.type)) || el.isContentEditable);
};
window.addEventListener('keydown', (e) => {
  if (typing() || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (e.repeat && (k === 'f' || k === 's')) { e.preventDefault(); return; }
  switch (k) {
    case ' ': e.preventDefault(); $('#playBtn').click(); break;
    case '1': setFocus('low'); break;
    case '2': setFocus('mid'); break;
    case '3': setFocus('high'); break;
    case '4': case '0': setFocus('all'); break;
    case 'f': padDown('flashPad'); break;
    case 's': padDown('strobePad'); break;
    case 'r': toggleRec(); break;
    case 'l': addLookHere(); break;
    case 'i': setIn(); break;
    case 'o': setOut(); break;
    case 'p': $('#performBtn').click(); break;
    case 'arrowleft': e.preventDefault(); seek(now() - 5); break;
    case 'arrowright': e.preventDefault(); seek(now() + 5); break;
    case 'home': seek(0); break;
    default: return;
  }
});
window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'f') padUp('flashPad');
  if (k === 's') padUp('strobePad');
});

// ---------------- loading songs ----------------
$('#fileIn').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (f) loadSong(f.name, await f.arrayBuffer());
});
const stageEl = $('#stage');
['dragenter', 'dragover'].forEach((ev) => stageEl.addEventListener(ev, (e) => { e.preventDefault(); stageEl.classList.add('drag'); }));
['dragleave', 'drop'].forEach((ev) => stageEl.addEventListener(ev, () => stageEl.classList.remove('drag')));
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', async (e) => {
  e.preventDefault();
  const f = [...(e.dataTransfer?.files || [])].find((x) => x.type.startsWith('audio') || /\.(mp3|wav|m4a|ogg|flac|aac)$/i.test(x.name));
  if (f) loadSong(f.name, await f.arrayBuffer());
});
$('#dropHint').addEventListener('click', (e) => { if (e.target.id !== 'hintDemo') $('#fileIn').click(); });
$('#hintPick').addEventListener('click', (e) => { e.stopPropagation(); $('#fileIn').click(); });
$('#hintDemo').addEventListener('click', (e) => { e.stopPropagation(); $('#demoBtn').click(); });
$('#demoBtn').addEventListener('click', async () => {
  ensureAudio();
  for (const [url, name] of [['../blackhole/buzz-town-2.mp3', 'Buzz Town 2.mp3'], ['demo.mp3', 'Demo.mp3'], ['../sounds/S05_C00.mp3', 'S05_C00 loop.mp3']]) {
    try {
      const r = await fetch(url);
      if (!r.ok) continue;
      await loadSong(name, await r.arrayBuffer());
      return;
    } catch {}
  }
  toast('No demo song found. Load one of your own.');
});

// ---------------- helpers ----------------
function shrinkImage(file, max) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      const png = /png|gif|webp/.test(file.type);
      resolve(c.toDataURL(png ? 'image/png' : 'image/jpeg', 0.9));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('not an image')); };
    img.src = url;
  });
}
function fmt(s, tenths = false) {
  s = Math.max(0, s || 0);
  const m = Math.floor(s / 60), r = s - m * 60;
  return tenths ? `${m}:${r.toFixed(1).padStart(4, '0')}` : `${m}:${String(Math.floor(r)).padStart(2, '0')}`;
}
function escapeHtml(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
let toastTimer = null;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 3200);
}
window.addEventListener('beforeunload', saveNow);

// ---------------- phone layout: full-screen visual, floating object buttons, thumb HUD ----------------
const mobileMQ = window.matchMedia('(max-width: 900px), (pointer: coarse)');
const startedMobile = mobileMQ.matches;
const ui = { active: [], hidden: false, drag: null };
try { const u = JSON.parse(localStorage.getItem(LS + 'ui') || '{}'); ui.active = u.active || ['image']; ui.drag = u.drag || null; } catch { ui.active = ['image']; }
const saveUi = () => { try { localStorage.setItem(LS + 'ui', JSON.stringify({ active: ui.active, drag: ui.drag })); } catch {} };

let SECTIONS = [];
function buildSections() {
  const songBox = document.createElement('div');
  songBox.className = 'songbox';
  songBox.append($('#top'), $('#hudColors'), $('#editing'));
  const park = document.createElement('div');
  park.id = 'parking'; park.hidden = true;
  document.body.appendChild(park);
  park.appendChild(songBox);
  SECTIONS = [
    ...GROUPS.filter((g) => !g.hidden).map((g) => ({ id: g.id, short: g.short || g.title, group: g })),
    { id: 'presets', short: 'Presets', el: $('.presetbox') },
    { id: 'timeline', short: 'Timeline', el: $('#tab-timeline') },
    { id: 'export', short: 'Export', el: $('#tab-export') },
    { id: 'song', short: 'Song & colours', el: songBox },
    { id: 'help', short: 'Help', el: $('#tab-help') },
  ];
}
function buildChips() {
  const bar = $('#chips');
  bar.innerHTML = '';
  for (const sec of SECTIONS) {
    const b = document.createElement('button');
    b.className = 'chip';
    b.dataset.id = sec.id;
    b.innerHTML = `<i class="dot"></i><span>${sec.short}</span>`;
    b.addEventListener('click', () => toggleSection(sec.id));
    bar.appendChild(b);
    sec.chip = b;
  }
}
function toggleSection(id, force) {
  const on = force ?? !ui.active.includes(id);
  ui.active = ui.active.filter((x) => x !== id);
  if (on) ui.active.push(id);
  const g = GROUPS.find((x) => x.id === id);
  if (on && g && g.move) { ui.drag = id; toast(`Drag on the visual to move ${g.short}. Pinch to resize.`); }
  saveUi();
  renderHud();
}
function sectionHead(sec, cont) {
  const h = document.createElement('div');
  h.className = 'sechead';
  const t = document.createElement('b');
  t.textContent = cont ? `${sec.short} ›` : sec.short;
  h.appendChild(t);
  if (!cont && sec.group) {
    const g = sec.group;
    if (g.move || ['camera', 'fx', 'particles'].includes(g.id)) {
      const rc = document.createElement('button');
      rc.className = 'btn small'; rc.textContent = '⌖ Recenter';
      rc.title = 'Put it back in the middle and line its spin up again';
      rc.addEventListener('click', () => recenter(g));
      h.appendChild(rc);
    }
    const rs = document.createElement('button');
    rs.className = 'btn small ghost'; rs.textContent = '↺ Reset all';
    rs.title = 'Every control in this section back to its default';
    rs.addEventListener('click', () => resetGroup(g));
    h.appendChild(rs);
  }
  if (!cont) {
    const x = document.createElement('button');
    x.className = 'btn small ghost close'; x.textContent = '✕';
    x.title = 'Hide these controls';
    x.addEventListener('click', () => toggleSection(sec.id, false));
    h.appendChild(x);
  }
  return h;
}
function recenter(g) {
  if (g.move) { setParam(g.move + 'MX', 0); setParam(g.move + 'MY', 0); }
  stage.resetSpin(g.id);
  syncControls(true);
  toast(`${g.short || g.title} recentred.`);
}
function resetGroup(g) {
  for (const p of g.params) if (p.type !== 'image' && p.type !== 'text') setParam(p.id, p.def);
  stage.resetSpin(g.id);
  syncControls(true);
  toast(`${g.short || g.title} reset.`);
}

function renderHud() {
  if (!document.body.classList.contains('mobile')) return;
  const split = window.innerWidth >= 680;
  document.body.classList.toggle('split', split);
  const L = $('#hudL'), R = $('#hudR');
  const scrollL = L.scrollTop, scrollR = R.scrollTop;
  // everything not on show waits in a hidden box, so the rest of the app can still find it
  const park = $('#parking');
  for (const sec of SECTIONS) {
    if (sec.group) { for (const p of sec.group.params) if (ctlEls[p.id]) park.appendChild(ctlEls[p.id].row); }
    else park.appendChild(sec.el);
  }
  L.replaceChildren(); R.replaceChildren();
  const { barL, barR, hearG, hitG, tlG, tlWrap } = ui.pieces;
  if (split) {
    L.append(barL, hearG);
    R.append(barR, hitG, tlG);
    $('#tlDock').append(tlWrap);
  } else {
    L.append(barL, barR, hearG, hitG, tlG, tlWrap);
  }
  const count = { L: 0, R: 0 };
  for (const id of ui.active) {
    const sec = SECTIONS.find((x) => x.id === id);
    if (!sec) continue;
    if (sec.group) {
      const rows = sec.group.params.filter((p) => ctlEls[p.id]).map((p) => ctlEls[p.id].row);
      if (split) {
        const half = Math.ceil(rows.length / 2);
        const a = document.createElement('div'); a.className = 'secgrid';
        a.append(...rows.slice(0, half));
        const b = document.createElement('div'); b.className = 'secgrid';
        b.append(...rows.slice(half));
        L.append(sectionHead(sec, false), a);
        R.append(sectionHead(sec, true), b);
        count.L += half; count.R += rows.length - half;
      } else {
        const a = document.createElement('div'); a.className = 'secgrid two';
        a.append(...rows);
        L.append(sectionHead(sec, false), a);
      }
    } else {
      const side = split && count.R < count.L ? R : L;
      side.append(sectionHead(sec, false), sec.el);
      sec.el.classList.add('on');
      if (side === R) count.R += 6; else count.L += 6;
    }
  }
  if (!ui.active.length) {
    const hint = document.createElement('p');
    hint.className = 'hint';
    hint.textContent = 'Tap an object at the top of the screen to see its controls.';
    L.append(hint);
  }
  for (const sec of SECTIONS) {
    sec.chip.classList.toggle('on', ui.active.includes(sec.id));
    sec.chip.classList.toggle('drag', ui.drag === sec.id);
  }
  L.scrollTop = scrollL; R.scrollTop = scrollR;
  if (sectionShown('timeline')) { renderLooks(); renderLanes(); }
  drawTimeline();
}
const sectionShown = (id) => ui.active.includes(id);
function updateChipDots() {
  for (const sec of SECTIONS) {
    if (!sec.group) continue;
    const on = sec.group.params.find((p) => p.id.endsWith('On'));
    sec.chip.classList.toggle('lit', on ? !!state.eff[on.id] : false);
  }
}

function setHudHidden(h) {
  ui.hidden = h;
  document.body.classList.toggle('hudHidden', h);
  setTimeout(layout, 30);
}

function applyMobile() {
  const m = mobileMQ.matches;
  if (m !== startedMobile) { saveNow(); location.reload(); return; }
  document.body.classList.toggle('mobile', m);
  if (m) {
    // pieces of the transport for the two thumb bars
    const barL = document.createElement('div'); barL.id = 'barL'; barL.className = 'hbar';
    barL.append($('#restartBtn'), $('#playBtn'), $('#time'), $('#meters'));
    const barR = document.createElement('div'); barR.id = 'barR'; barR.className = 'hbar';
    barR.append($('#hudHideBtn'), $('#aspectSeg'), $('#fsBtn'));
    const [hearG, hitG, tlG] = $$('#pads .padgroup');
    ui.pieces = { barL, barR, hearG, hitG, tlG, tlWrap: $('#tlWrap') };
    buildSections();
    buildChips();
    renderHud();
    window.addEventListener('resize', () => { renderHud(); });
  }
  layout();
}
if (mobileMQ.addEventListener) mobileMQ.addEventListener('change', applyMobile);
$('#hudHideBtn').addEventListener('click', () => setHudHidden(true));
$('#unhideBtn').addEventListener('click', () => setHudHidden(false));

// drag objects with a finger, pinch to resize
const pointers = new Map();
let gesture = null;
function dragGroup() {
  const g = GROUPS.find((x) => x.id === ui.drag && x.move);
  if (g) return g;
  if (state.eff.imgOn) return GROUPS.find((x) => x.id === 'image');
  return GROUPS.find((x) => x.id === 'core');
}
canvas.addEventListener('pointerdown', (e) => {
  if (state.exporting) return;
  try { canvas.setPointerCapture(e.pointerId); } catch {}
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const g = dragGroup();
  if (!g) return;
  const pts = [...pointers.values()];
  gesture = {
    g, mx: state.eff[g.move + 'MX'], my: state.eff[g.move + 'MY'], size: state.eff[g.size],
    start: pts.map((p) => ({ ...p })), dist: pts.length > 1 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : 0,
  };
  state.touched.add(g.move + 'MX'); state.touched.add(g.move + 'MY');
});
canvas.addEventListener('pointermove', (e) => {
  if (!pointers.has(e.pointerId) || !gesture) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const pts = [...pointers.values()];
  const g = gesture.g;
  const r = canvas.getBoundingClientRect();
  if (pts.length >= 2 && gesture.dist > 0) {
    const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    const P = PARAMS[g.size];
    setParam(g.size, Math.max(P.min, Math.min(P.max, gesture.size * (d / gesture.dist))));
    return;
  }
  const s0 = gesture.start[0];
  const dx = e.clientX - s0.x, dy = e.clientY - s0.y;
  // world units per screen pixel at the object's distance
  const cam = stage.camera;
  const dist = g.overlay ? 5 : cam.position.length();
  let k = (2 * Math.tan((cam.fov * Math.PI) / 360) * dist) / r.height;
  if (g.id === 'image' && state.eff.imgStyle === 'flat' && state.eff.imgPlace !== 'scene') k = (2 * Math.tan((cam.fov * Math.PI) / 360) * 5) / r.height / 0.55;
  const P = PARAMS[g.move + 'MX'];
  const clamp = (v) => Math.max(P.min, Math.min(P.max, v));
  setParam(g.move + 'MX', clamp(gesture.mx + dx * k));
  setParam(g.move + 'MY', clamp(gesture.my - dy * k));
});
const endPointer = (e) => {
  pointers.delete(e.pointerId);
  if (gesture) {
    state.touched.delete(gesture.g.move + 'MX'); state.touched.delete(gesture.g.move + 'MY');
    const pts = [...pointers.values()];
    if (pts.length) gesture = { ...gesture, mx: state.eff[gesture.g.move + 'MX'], my: state.eff[gesture.g.move + 'MY'], size: state.eff[gesture.g.size], start: pts.map((p) => ({ ...p })), dist: 0 };
    else gesture = null;
  }
};
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);

// HUD text colour
function setHudColor(c, save = true) {
  document.documentElement.style.setProperty('--text', c);
  $$('#hudColors button').forEach((b) => b.classList.toggle('on', b.dataset.c.toLowerCase() === c.toLowerCase()));
  $('#hudColorIn').value = c;
  if (save) { try { localStorage.setItem(LS + 'hudColor', c); } catch {} }
}
$$('#hudColors button').forEach((b) => b.addEventListener('click', () => setHudColor(b.dataset.c)));
$('#hudColorIn').addEventListener('input', (e) => setHudColor(e.target.value));
let savedHud = '#ffffff';
try { savedHud = localStorage.getItem(LS + 'hudColor') || '#ffffff'; } catch {}
setHudColor(savedHud, false);

// ---------------- boot ----------------
buildControls();
applyMobile();
buildPresetSelect();
restore('(no song)');
refreshAll();
requestAnimationFrame(frame);
window.__viz = { state, stage, step, computeEff, loadSong, seek, play, pause, finalRender, setAspect };
void F_MIN; void F_MAX;
