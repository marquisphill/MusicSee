import { Analyzer, F_MIN, F_MAX, detectTempo } from './audio.js?v=17';
import { GROUPS, PARAMS, PRESETS, defaults, isLookParam, addCopy, removeCopy, COPIES, COPYABLE, copyList, cloneId } from './params.js?v=17';
import { Stage } from './scene.js?v=17';
import { Timeline } from './timeline.js?v=17';
import * as Exp from './export.js?v=17';
import { parseMidi } from './midi.js?v=17';
import { notesFromStem, looksLikeDrums } from './notefind.js?v=17';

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
  src.onended = () => {
    if (state.source !== src || !state.playing) return;
    pause();
    if (state.loop) { state.offset = 0; play(); }
  };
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
  state.stems = [];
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
    setTimeout(askCategory, 400);
  } else {
    toast(`Loaded ${name} with the look you saved for it.`);
  }
  refreshAll();
  loadStoredStems(name);
  loadStoredMidi(name);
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
  // only stems that some object listens to need analysing
  const used = new Set(STEM_IDS.map((id) => eff[id]));
  for (const st of state.stems) if (used.has(st.name)) st.analyzer.update(Math.max(0, t), dt, eff);
  stage.update(t, dt, state.analyzer, eff, stemMap());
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
  if (ui.built) { drawHz(); drawScrub(); }
  drawTimeline(t);
  if (frameN % 5 === 0) { syncControls(); updateBigTimeline(); }
  if (frameN % 15 === 0) { updateEditing(); applyCategoryUi(); if (ui.built) updateChipDots(); }
}

// ---------------- controls panel ----------------
const ctlEls = {};
function fmtVal(p, v) {
  if (p.type !== 'range') return '';
  if (p.log) return v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 1 : 2)}k` : `${Math.round(v)}`;
  const dec = p.step >= 1 ? 0 : p.step >= 0.1 ? 1 : p.step >= 0.01 ? 2 : p.step >= 0.001 ? 3 : 4;
  return Number(v).toFixed(dec);
}
// spin-type sliders run 0 -> fast; the direction (sign) lives on its own button
const spinDir = {};
const dirOf = (p) => { const v = state.eff[p.id] ?? state.base[p.id] ?? p.def; if (v < 0) return -1; if (v > 0) return 1; return spinDir[p.id] || 1; };
const toSlider = (p, v) => (p.signed ? Math.abs(v) : p.log ? (Math.log(v / p.min) / Math.log(p.max / p.min)) * 1000 : v);
const fromSlider = (p, x) => {
  if (p.signed) return Number(x) * dirOf(p) || 0;
  if (!p.log) return Number(x);
  return Math.round(p.min * Math.pow(p.max / p.min, x / 1000));
};

function buildControls() {
  const root = $('#controls');
  root.innerHTML = '';
  for (const g of GROUPS) if (!g.hidden) root.appendChild(groupEl(g));
}
function groupEl(g) {
    const det = document.createElement('details');
    det.dataset.group = g.id;
    det.className = 'group';
    det.open = !!g.open;
    const sum = document.createElement('summary');
    sum.innerHTML = `<span>${g.title}</span><i class="on-dot"></i>`;
    det.appendChild(sum);
    const body = document.createElement('div');
    body.className = 'body';
    if (g.hint) body.innerHTML = `<p class="ghint">${g.hint}</p>`;
    if (COPYABLE.includes(g.copyOf || g.id)) {
      const r = document.createElement('div'); r.className = 'row copyrow';
      r.appendChild(btn('btn small', '⧉ Duplicate', () => duplicateObject(g), `Add another ${g.short} with its own settings`));
      if (g.copyOf) r.appendChild(btn('btn small ghost', '🗑 Delete copy', (e) => deleteCopy(g, e.currentTarget), `Remove ${g.short} for good`));
      body.appendChild(r);
    }
    // no Move sliders: objects are moved only by dragging (pinch = size); the values still save and record
    for (const p of g.params) if (!/M[XY]$/.test(p.id)) body.appendChild(buildControl(p));
    det.appendChild(body);
    g._dot = sum.querySelector('.on-dot');
    return det;
}
function buildControl(p) {
  const row = document.createElement('div');
  row.className = 'ctl t-' + p.type;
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
    if (p.log) { input.min = 0; input.max = 1000; input.step = 1; } else if (p.signed) { input.min = 0; input.max = p.max; input.step = p.step; } else { input.min = p.min; input.max = p.max; input.step = p.step; }
    if (p.signed) {
      const d = document.createElement('button');
      d.className = 'dir'; d.title = 'Flip the direction';
      d.addEventListener('click', () => {
        const cur = state.eff[p.id] ?? 0;
        spinDir[p.id] = -dirOf(p);
        if (cur !== 0) setParam(p.id, -cur);
        syncControls(true);
      });
      lab.appendChild(d);
    }
    input.addEventListener('input', () => { const v = fromSlider(p, input.value); out.textContent = fmtVal(p, p.signed ? Math.abs(v) : v); setParam(p.id, v); });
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
    input.addEventListener('change', () => { setParam(p.id, input.value); if (p.stem) renderStemList(); if (['tempoLock'].includes(p.id)) updateTempoInfo(); });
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
    if (p.type === 'range') {
      c.input.value = toSlider(p, v); c.out.textContent = fmtVal(p, p.signed ? Math.abs(v) : v);
      if (p.signed) { const d = c.row.querySelector('.dir'); if (d) d.textContent = dirOf(p) < 0 ? '◀ way' : 'way ▶'; }
    }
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
  // a preset starts framed: camera orbit and spins lined up again
  for (const g of ['camera', 'core', 'bars', 'tunnel', 'particles', 'scope', 'image', 'terrain', ...Object.keys(COPIES)]) stage.resetSpin(g);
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
  toast(`${m.name} added at ${fmt(t, true)}. It starts as a copy of what was on screen; every change you make now goes into ${m.name} only.`);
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
    // which objects this look puts on screen
    const look = m ? m.look : state.base;
    const on = GROUPS.filter((g) => g.move).filter((g) => { const o = g.params.find((p) => p.id.endsWith('On')); return o && look[o.id]; }).map((g) => g.short);
    const objs = document.createElement('small'); objs.className = 'objs';
    objs.textContent = on.length ? 'On screen: ' + on.join(', ') : 'Nothing on screen';
    const edit = document.createElement('button');
    edit.className = 'btn small'; edit.textContent = 'Edit';
    edit.title = 'Jump here so your changes edit this look';
    edit.addEventListener('click', (e) => { e.stopPropagation(); seek(t + 0.001); updateEditing(); toast(`Editing ${m ? m.name : 'Start look'}. Changes you make now go into it.`); });
    d.append(nameIn, tt, fade, x, objs, edit);
    d.addEventListener('click', (e) => { if (e.target === d || e.target === tt || e.target === objs) seek(t + 0.001); });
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
  const badge = document.getElementById('lookBadge');
  if (badge) {
    badge.hidden = !state.tl.markers.length || ui.hidden;
    badge.innerHTML = `✎ Editing: <b>${m ? escapeHtml(m.name) : 'Start look'}</b>`;
    const bar = $('#chips');
    if (bar) badge.style.top = bar.getBoundingClientRect().bottom + 6 + 'px';
  }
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
// the same timeline can be drawn on more than one canvas: the small one in the panel and the big ⤢ pop-up
const tl = $('#timeline');
const tlCanvases = [tl];
let dragMarker = null;
function tlX(t, W) { return duration() ? (t / duration()) * W : 0; }
function drawTimeline(tNow = now()) {
  for (const c of tlCanvases) if (c.isConnected && c.offsetParent !== null) drawTl(c, tNow);
}
function drawTl(cv, tNow) {
  const dpr = window.devicePixelRatio || 1;
  const big = cv.dataset.big === '1';
  const W = cv.clientWidth, H = cv.clientHeight || 76;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  if (!state.song) {
    g.fillStyle = '#8d87a8'; g.font = '12px Segoe UI, sans-serif';
    g.fillText('Timeline: load a song to see it here', 12, H / 2 + 4);
    return;
  }
  const flagH = big ? 34 : Math.min(18, H * 0.3);
  const top = flagH + 4, wh = H - top - 8, mid = top + wh / 2;
  // in/out
  if (state.inPt != null || state.outPt != null) {
    const a = tlX(state.inPt ?? 0, W), b = tlX(state.outPt ?? duration(), W);
    g.fillStyle = '#00e5ff14'; g.fillRect(a, 0, b - a, H);
    g.fillStyle = '#00e5ff'; g.fillRect(a, 0, 1.5, H); g.fillRect(b - 1.5, 0, 1.5, H);
  }
  // waveform
  const peaks = state.analyzer.overview(Math.max(100, Math.min(4000, Math.round(W))));
  const px = tlX(tNow, W);
  for (let x = 0; x < W; x++) {
    const v = peaks[Math.floor((x / W) * peaks.length)] || 0;
    const h = Math.max(1, v * wh * 0.95);
    g.fillStyle = x < px ? '#8a6cff' : '#4b4470';
    g.fillRect(x, mid - h / 2, 1, h);
  }
  // moves ticks
  g.fillStyle = '#ff9b2b';
  for (const id of state.tl.laneIds()) for (const pt of state.tl.lanes[id]) g.fillRect(tlX(pt.t, W), H - 6, 1, 5);
  // looks: a flag per look, the part of the song each look covers is tinted
  const act = activeMarker();
  const ms = state.tl.markers;
  g.font = (big ? '600 14px' : '11px') + ' Segoe UI, sans-serif';
  ms.forEach((m, i) => {
    const x = tlX(m.t, W), x2 = i + 1 < ms.length ? tlX(ms[i + 1].t, W) : W;
    const on = m === act, drag = dragMarker && dragMarker.m === m;
    if (on) { g.fillStyle = '#ff2bd614'; g.fillRect(x, top, x2 - x, H - top); }
    if (m.fade > 0) { g.fillStyle = '#ff2bd633'; g.fillRect(x, 0, tlX(m.t + m.fade, W) - x, H); }
    g.fillStyle = drag ? '#ffd34d' : on ? '#ff2bd6' : '#c58ad9';
    g.fillRect(x - (big ? 1 : 0.5), 0, big ? 3 : 1.5, H);
    const want = big ? Math.max(60, g.measureText('⇔ ' + m.name).width + 14) : 10;
    // near the end of the song (or the next look) the flag flips to the left of its line
    const left = big && x2 - x < want && x > x2 - x;
    const fw = big ? Math.min(want, Math.max(24, left ? x - 2 : x2 - x - 2)) : 10;
    const fx = left ? x - fw : x;
    g.beginPath(); g.roundRect ? g.roundRect(fx, 0, fw, flagH, big ? (left ? [8, 0, 0, 8] : [0, 8, 8, 0]) : 0) : g.rect(fx, 0, fw, flagH); g.fill();
    g.fillStyle = big ? '#000' : '#fff';
    if (big) { g.save(); g.beginPath(); g.rect(fx, 0, fw, flagH); g.clip(); g.fillText('⇔ ' + m.name, fx + 6, flagH / 2 + 5); g.restore(); }
    else g.fillText(m.name, x + 13, 11);
    if (drag) { g.fillStyle = '#ffd34d'; g.font = '600 13px Segoe UI, sans-serif'; g.fillText(fmt(m.t, true), Math.min(x + 6, W - 60), H - 10); g.font = (big ? '600 14px' : '11px') + ' Segoe UI, sans-serif'; }
  });
  // playhead
  g.fillStyle = '#fff'; g.fillRect(px - 1, 0, 2, H);
}
function tlTime(cv, e) {
  const r = cv.getBoundingClientRect();
  return Math.max(0, Math.min(duration(), ((e.clientX - r.left) / r.width) * duration()));
}
// flags are easy to grab: anywhere near the flag's line in the top part, the nearest one wins
function hitMarker(cv, e) {
  const r = cv.getBoundingClientRect();
  const big = cv.dataset.big === '1';
  const y = e.clientY - r.top, x = e.clientX - r.left;
  const flagZone = big ? r.height * 0.6 : Math.max(26, r.height * 0.45);
  if (y > flagZone) return null;
  const reach = e.pointerType === 'mouse' ? 10 : 24;
  let best = null, bd = Infinity;
  for (const m of state.tl.markers) {
    const mx = tlX(m.t, r.width);
    const d = (x >= mx && x <= mx + (big ? 60 : 12)) || (big && x <= mx && x >= mx - 60 && y < 40) ? 0 : Math.abs(x - mx);
    if (d < reach && d < bd) { bd = d; best = m; }
  }
  return best;
}
function attachTl(cv) {
  cv.style.touchAction = 'none'; // the browser must not scroll or zoom while a finger drags here
  cv.addEventListener('pointerdown', (e) => {
    if (!state.song) return;
    e.preventDefault();
    cv.setPointerCapture(e.pointerId);
    const m = hitMarker(cv, e);
    if (m) { dragMarker = { m, moved: false, cv, grab: tlTime(cv, e) - m.t }; drawTimeline(); return; }
    seek(tlTime(cv, e));
    dragMarker = { seeking: true, cv };
  });
  cv.addEventListener('pointermove', (e) => {
    if (!dragMarker || dragMarker.cv !== cv) return;
    e.preventDefault();
    const t = tlTime(cv, e);
    if (dragMarker.seeking) { seek(t); return; }
    const nt = Math.max(0, Math.min(duration(), t - dragMarker.grab));
    if (!dragMarker.moved && Math.abs(nt - dragMarker.m.t) < duration() * 0.002) return; // a tap is not a drag
    dragMarker.moved = true;
    dragMarker.m.t = nt;
    state.tl.sortMarkers();
    drawTimeline();
  });
  const end = () => {
    if (!dragMarker || dragMarker.cv !== cv) return;
    const d = dragMarker;
    dragMarker = null;
    if (d.m) {
      if (d.moved) { renderLooks(); updateEditing(); scheduleSave(); toast(`${d.m.name} now starts at ${fmt(d.m.t, true)}.`); }
      else seek(d.m.t + 0.001);
    }
    drawTimeline();
  };
  cv.addEventListener('pointerup', end);
  cv.addEventListener('pointercancel', end);
  cv.addEventListener('lostpointercapture', end);
}
attachTl(tl);
{
  const ex = document.createElement('button');
  ex.className = 'btn small tlexpand'; ex.textContent = '⤢ Big'; ex.title = 'Open a big timeline to drag look flags easily';
  ex.addEventListener('click', (e) => { e.stopPropagation(); openBigTimeline(); });
  $('#tlWrap').appendChild(ex);
}
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeBigTimeline(); });
// ⤢ big timeline pop-up: a large view so look flags are easy to grab and slide
function openBigTimeline() {
  let pop = document.getElementById('bigTl');
  if (!pop) {
    pop = document.createElement('div'); pop.id = 'bigTl';
    pop.innerHTML = `<div class="bigbox"><div class="bighead"><b>Looks on the timeline</b><span class="hint">Drag a flag to move where that look starts. Tap anywhere else to jump there.</span><button class="btn small ghost" data-x>✕</button></div>
      <canvas data-big="1"></canvas>
      <div class="bigrow"><button class="btn" data-play>▶ Play</button><button class="btn primary" data-look>＋ Look here</button><span class="bigtime"></span><span class="bigedit"></span></div></div>`;
    document.body.appendChild(pop);
    const cv = pop.querySelector('canvas');
    attachTl(cv); tlCanvases.push(cv);
    pop.addEventListener('click', (e) => { if (e.target === pop) closeBigTimeline(); });
    pop.querySelector('[data-x]').addEventListener('click', closeBigTimeline);
    pop.querySelector('[data-play]').addEventListener('click', () => (state.playing ? pause() : play()));
    pop.querySelector('[data-look]').addEventListener('click', () => { addLookHere(); drawTimeline(); });
  }
  pop.classList.add('open');
  updateBigTimeline();
  requestAnimationFrame(() => drawTimeline());
}
function closeBigTimeline() { const p = document.getElementById('bigTl'); if (p) p.classList.remove('open'); }
function updateBigTimeline() {
  const p = document.getElementById('bigTl');
  if (!p || !p.classList.contains('open')) return;
  const m = activeMarker();
  p.querySelector('[data-play]').textContent = state.playing ? '⏸ Pause' : '▶ Play';
  p.querySelector('.bigtime').textContent = `${fmt(now(), true)} / ${fmt(duration())}`;
  p.querySelector('.bigedit').innerHTML = `Editing <b>${m ? escapeHtml(m.name) : 'Start look'}</b>`;
}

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
    base: state.base, timeline: state.tl.toJSON(), aspect: state.aspect, paint: stage.getPaint(), copies: copyList(),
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
  syncCopies(o.copies || []);
  const d = defaults();
  state.base = { ...d, ...(o.base || {}) };
  for (const id in PARAMS) if (PARAMS[id].pad) state.base[id] = false;
  state.tl = new Timeline();
  state.tl.load(o.timeline);
  for (const m of state.tl.markers) for (const id in PARAMS) if (isLookParam(id) && m.look[id] === undefined) m.look[id] = state.base[id];
  state.inPt = o.inPt ?? null; state.outPt = o.outPt ?? null;
  stage.setPaint(o.paint || {});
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
  resetAnalyzers(); stage.reset();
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
    resetAnalyzers();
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

// ---------------- phone layout ----------------
// Three things on screen, in this order: 1) Add / Hide objects  2) a button per visible object  3) the selected object's controls.
// Shared controls (move, size, spin, reacts to, colours, glow, opacity) always sit in the same place on the left; the object's own controls go on the right.
const mobileMQ = window.matchMedia('(max-width: 900px), (pointer: coarse)');
const startedMobile = mobileMQ.matches;
const ui = { sel: null, open: false, obj: null, hidden: false, built: false, sheet: null, sig: '' };

const OBJECTS = GROUPS.filter((g) => g.move);
const refreshObjects = () => OBJECTS.splice(0, OBJECTS.length, ...GROUPS.filter((g) => g.move && inCategory(g)));
const onIdOf = (g) => (g.params.find((p) => p.id.endsWith('On')) || {}).id;
const isVisible = (g) => !!state.eff[onIdOf(g)];
const OBJ_INFO = {
  core: 'A 3D shape that warps with the sound',
  bars: 'Frequency bars in a line, ring or spiral',
  tunnel: 'A tunnel you fly through',
  particles: 'A cloud of glowing dots',
  terrain: 'A landscape that rolls with the music',
  scope: 'The waveform as a ring or line',
  image: 'Your picture, flat or as a 3D copy',
  map: 'A 2D level the song builds as it plays',
  player: 'Runs and jumps over the map',
  roll: 'The notes of a MIDI file, scrolling past',
  title: 'Song title and artist name',
};
const SLOT_NAMES = ['Size', 'Spin', 'Hears', 'Listens to', 'Beat on', 'Beat sensitivity', 'Colour', 'Colour 2', 'Glow', 'Opacity'];
const COMMON = {
  core: ['coreSize', 'coreSpin', 'HZ', 'coreSrc', 'coreGrid', 'coreBeatSens', 'coreColA', 'coreColB', 'coreGlow', null],
  bars: ['barsRadius', 'barsSpin', 'HZ', 'barsSrc', 'barsGrid', 'barsBeatSens', 'barsColA', 'barsColB', 'barsGlow', null],
  tunnel: ['tunRadius', 'tunSpin', 'HZ', 'tunSrc', 'tunGrid', 'tunBeatSens', 'tunColA', 'tunColB', 'tunGlow', null],
  particles: ['partSpread', 'partSwirl', 'HZ', 'partSrc', 'partGrid', 'partBeatSens', 'partColA', 'partColB', 'partGlow', null],
  terrain: ['terWidth', 'terSpin', 'HZ', 'terSrc', 'terGrid', 'terBeatSens', 'terColA', 'terColB', 'terGlow', null],
  scope: ['scopeRadius', 'scopeSpin', 'HZ', 'scopeSrc', 'scopeGrid', 'scopeBeatSens', 'scopeCol', null, 'scopeGlow', null],
  image: ['imgSize', 'imgSpin', 'HZ', 'imgSrc', 'imgGrid', 'imgBeatSens', null, null, 'objGlow', 'imgOpacity'],
  title: ['titleSize', null, null, null, null, null, 'titleCol', null, null, 'titleOpacity'],
  map: ['mapSize', null, 'HZ', 'mapSrc', 'mapGrid', 'mapBeatSens', 'mapColA', 'mapColB', 'mapGlow', null],
  player: ['plSize', null, 'HZ', 'plSrc', 'plGrid', 'plBeatSens', 'plCol', 'plCol2', 'plGlow', null],
  roll: ['rollSize', null, null, 'rollMidi', null, null, 'rollColA', 'rollColB', 'rollGlow', null],
};
// categories: each one has its own set of objects; Title works in every category
const CATEGORIES = [
  { id: 'default', name: 'Default', icon: '◆', info: '3D objects: core, bars, tunnel, particles, terrain, waveform, picture' },
  { id: 'side', name: 'Side scroller', icon: '🎮', info: 'A 2D game level built from the song, and a player that jumps the spikes' },
  { id: 'piano', name: 'Piano roll', icon: '🎹', info: 'Terrain plus a scrolling piano roll for each MIDI file you add' },
];
const catsOf = (g) => g.cats || (g.copyOf && GROUPS.find((x) => x.id === g.copyOf)?.cats) || [g.cat || (g.copyOf && GROUPS.find((x) => x.id === g.copyOf)?.cat) || 'default'];
const inCategory = (g) => g.id === 'title' || catsOf(g).includes(state.base.category || 'default');
const commonOf = (g) => (g.copyOf ? COMMON[g.copyOf].map((id) => (id && id !== 'HZ' ? cloneId(id, g.copyOf, g.n) : id)) : COMMON[g.id] || []);
const g$ = (id) => GROUPS.find((g) => g.id === id);
const TOOLS = [
  { id: 'sound', short: 'Master sound', icon: '〰', tip: 'Master frequency range, sensitivity, beat', group: g$('sound') },
  { id: 'master', short: 'All objects', icon: '◇', tip: 'Drag / pinch to move and size everything; spin, glow, tint', group: g$('master') },
  { id: 'camera', short: 'Camera', icon: '◎', tip: 'Distance, orbit, shake, roll', group: g$('camera') },
  { id: 'fx', short: 'Colour & FX', icon: '✺', tip: 'Background, bloom, trails, hue, flash', group: g$('fx') },
  { id: 'category', short: 'Category', icon: '🎮', tip: 'Default 3D objects or Side scroller' },
  { id: 'presets', short: 'Presets', icon: '★', tip: 'Start from a ready-made look' },
  { id: 'timeline', short: 'Timeline & moves', icon: '🎬', tip: 'Looks, REC MOVES, flash and strobe pads' },
  { id: 'export', short: 'Video shape & export', icon: '⤓', tip: '16:9, 9:16, 1:1 and video files' },
  { id: 'hudtext', short: 'HUD text colour', icon: 'Aa', tip: 'Colour of this text' },
  { id: 'help', short: 'Help', icon: '?', tip: 'How it all works' },
];
// piano roll lanes are named after the MIDI file they play
const objLabel = (g) => { const m = g.params.find((p) => p.midi); return (m && state.base[m.id]) || g.short; };
const isTool = (id) => TOOLS.some((t) => t.id === id);

const mk = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const btn = (cls, html, fn, title) => { const b = mk('button', cls, html); if (title) b.title = title; b.addEventListener('click', fn); return b; };

function buildMobile() {
  const park = mk('div'); park.id = 'parking'; park.hidden = true; document.body.appendChild(park);
  const [hearG, hitG, tlG] = $$('#pads .padgroup');
  ui.pieces = { hearG, hitG, tlG, tlWrap: $('#tlWrap'), editing: $('#editing') };
  park.append($('#top'), $('#transport'));

  // top bar
  const bar = $('#chips');
  bar.innerHTML = '';
  const add = btn('chip addchip', '<b>＋</b> Add / Hide', () => openSheet('add'), 'Choose which objects are on screen');
  add.id = 'addBtn';
  const objs = mk('div'); objs.id = 'objChips';
  objs.addEventListener('scroll', () => placePill());
  const tools = mk('div'); tools.id = 'topTools';
  const songB = btn('chip icon', '♪', () => openSheet('song'), 'Song: add, replace, play again');
  songB.id = 'songBtn';
  const play = $('#playBtn'); play.className = 'chip icon playchip';
  const toolB = btn('chip icon', '⚙', () => openSheet('tools'), 'Sound, camera, colours, timeline, export');
  toolB.id = 'toolsBtn';
  const master = btn('chip icon', '〰', () => select('sound'), 'Master frequency control for every object');
  master.id = 'masterBtn';
  const scrubB = btn('chip icon', '⏱', () => toggleScrub(), 'Song position: drag to jump anywhere');
  scrubB.id = 'scrubBtn';
  const saveB = btn('chip icon', '💾', () => openSheet('save'), 'Save');
  saveB.id = 'saveBtn';
  const allB = btn('chip icon', '◇', () => select('master'), 'All objects: master move, size, spin, glow, tint');
  allB.id = 'allBtn';
  const hide = $('#hudHideBtn'); hide.className = 'chip icon'; hide.innerHTML = '👁'; hide.title = 'Hide HUD: only the visual';
  tools.append(master, allB, songB, scrubB, saveB, play, toolB, hide);
  bar.append(add, tools, objs);

  // pop-up sheet
  const sheet = mk('div'); sheet.id = 'sheet';
  sheet.innerHTML = '<div id="sheetBox"><div id="sheetHead"><b id="sheetTitle"></b><button id="sheetClose" class="btn small ghost">✕</button></div><div id="sheetBody"></div></div>';
  document.body.appendChild(sheet);
  sheet.addEventListener('click', (e) => { if (e.target === sheet) closeSheet(); });
  $('#sheetClose').addEventListener('click', () => closeSheet());

  // song pop-up content, built once
  const song = mk('div', 'songsheet'); song.id = 'songSheet';
  const name = $('#songName');
  const fileLab = $('#fileIn').parentElement; fileLab.className = 'btn primary big1'; fileLab.lastChild.textContent = '＋ Add / replace song';
  const demo = $('#demoBtn'); demo.textContent = 'Demo song';
  const restart = $('#restartBtn'); restart.className = 'btn big1'; restart.innerHTML = '⏮ Play again from the start';
  const loop = btn('btn big1', '🔁 Repeat song: off', () => { state.loop = !state.loop; syncLoop(); toast(state.loop ? 'The song will loop.' : 'Repeat off.'); });
  loop.id = 'loopBtn';
  const timeRow = mk('div', 'row'); timeRow.append($('#time'), $('#meters'));
  const projRow = mk('div', 'row'); projRow.append($('#saveProj'), $('#openProj').parentElement);
  const r1 = mk('div', 'row'); r1.append(fileLab, demo);
  const stemLab = mk('label', 'btn big1', '<input id="stemIn" type="file" accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac,.aac" multiple class="vh">🎚 Add stems');
  const stemList = mk('div'); stemList.id = 'stemList';
  const midiLab = mk('label', 'btn big1', '<input id="midiIn" type="file" accept=".mid,.midi,audio/midi,audio/x-midi" multiple class="vh">🎹 Add MIDI files');
  const midiList = mk('div'); midiList.id = 'midiList';
  const nfBtn = btn('btn big1', '🎵 Notes from a stem', () => { closeSheet(); openNoteFind(); }, 'Write a piano roll from one of your stems');
  song.append(name, r1, restart, loop, timeRow, mk('div', 'colhint own', 'Stems'), stemLab, stemList, mk('div', 'colhint own', 'MIDI (Piano roll)'), midiLab, nfBtn, midiList,
    mk('p', 'hint', 'Projects keep every look and move for this song.'), projRow);
  park.appendChild(song);
  $('#stemIn').addEventListener('change', (e) => { const f = [...e.target.files]; e.target.value = ''; addStems(f); });
  $('#midiIn').addEventListener('change', (e) => { const f = [...e.target.files]; e.target.value = ''; addMidi(f); });
  renderMidiList();
  renderStemList();
  restart.addEventListener('click', () => closeSheet());

  const pill = btn('chip ctlpill', '', () => { ui.open = !ui.open; updateTopBar(true); renderHud(); }, 'Show or hide the controls');
  pill.id = 'ctlPill'; pill.hidden = true;
  document.body.appendChild(pill);
  // always shows which look your changes go into (once the song has more than one look)
  const badge = btn('chip lookbadge', '', () => select('timeline'), 'Which look you are editing. Tap for looks.');
  badge.id = 'lookBadge'; badge.hidden = true;
  document.body.appendChild(badge);
  ui.built = true;
  updateTopBar(true);
}
function syncLoop() {
  const b = $('#loopBtn');
  if (b) { b.innerHTML = `🔁 Repeat song: ${state.loop ? 'on' : 'off'}`; b.classList.toggle('on', !!state.loop); }
}

function openSheet(kind) {
  const body = $('#sheetBody');
  closeSheet(true);
  ui.sheet = kind;
  const title = $('#sheetTitle');
  if (kind === 'song') {
    title.textContent = 'Song';
    body.appendChild($('#songSheet'));
  } else if (kind === 'add') {
    title.textContent = 'Add or hide objects';
    const p = mk('p', 'hint', 'Tap to put an object on screen or take it off. Objects on screen get a button at the top; tap that button for its controls.');
    const grid = mk('div', 'tiles');
    for (const g of OBJECTS) {
      const t = mk('button', 'tile');
      const paint = () => {
        const on = isVisible(g);
        t.classList.toggle('on', on);
        const info = g.copyOf ? `Copy of ${g$(g.copyOf).short}, own settings` : OBJ_INFO[g.id] || '';
        t.innerHTML = `<b>${g.short}</b><small>${info}</small><span class="state">${on ? '● On screen' : '○ Hidden'}</span>`;
      };
      paint();
      t.addEventListener('click', () => {
        const on = !isVisible(g);
        setObjectVisible(g, on);
        if (on) { ui.sel = g.id; ui.obj = g.id; ui.open = false; }
        paint();
        renderHud();
      });
      if (COPYABLE.includes(g.copyOf || g.id)) {
        const w = mk('div', 'tilewrap');
        const acts = mk('div', 'tileacts');
        acts.appendChild(btn('btn small', '⧉ Duplicate', () => { duplicateObject(g); openSheet('add'); }, `Another ${g.short} with its own settings`));
        if (g.copyOf) acts.appendChild(btn('btn small ghost', '🗑 Delete', (e) => { if (deleteCopy(g, e.currentTarget)) openSheet('add'); }, `Delete ${g.short}`));
        w.append(t, acts);
        grid.appendChild(w);
      } else grid.appendChild(t);
    }
    const done = btn('btn primary big1', 'Done', () => closeSheet());
    const lk = activeMarker();
    const where = mk('p', 'hint', `Changes here go into <b>${lk ? escapeHtml(lk.name) : 'Start look'}</b>. ⧉ Duplicate makes another copy of an object that has its own size, colours, Hears range, stem, beat and paint.`);
    body.append(p, where, grid, done);
  } else if (kind === 'save') {
    title.textContent = 'Save';
    const song = state.song ? state.song.name : 'no song yet';
    saveNow();
    const info = mk('p', 'hint', `Everything you change is kept for <b>${escapeHtml(song)}</b> on this phone and comes back when you load this song again. Saved just now.`);
    const now1 = btn('btn primary big1', '💾 Save now', () => { saveNow(); toast('Saved.'); closeSheet(); });
    const nameRow = mk('div', 'row');
    const name = mk('input'); name.placeholder = 'Name this look…'; name.maxLength = 40; name.className = 'grow';
    const asPreset = btn('btn big1', '★ Save as preset', () => {
      if (!name.value.trim()) { toast('Type a name first.'); name.focus(); return; }
      $('#presetName').value = name.value.trim(); $('#presetSave').click(); toast(`Saved preset “${name.value.trim()}”. Find it under ⚙ › Presets.`); closeSheet();
    });
    nameRow.append(name, asPreset);
    const fileRow = mk('div', 'row');
    fileRow.append(btn('btn big1', '⤓ Download project file', () => $('#saveProj').click()), btn('btn big1', '⤒ Open project file', () => $('#openProj').click()));
    const box = mk('div', 'songsheet');
    box.append(info, now1, mk('p', 'hint', 'A preset keeps this look so you can use it on any song.'), nameRow,
      mk('p', 'hint', 'A project file holds this song\'s looks, moves and paint, to back it up or move it to another device.'), fileRow);
    body.append(box);
  } else if (kind === 'category') {
    title.textContent = 'Pick a category';
    const cur = state.base.category || 'default';
    const grid = mk('div', 'tiles cats');
    for (const c of CATEGORIES) {
      grid.appendChild(btn('tile' + (c.id === cur ? ' on' : ''), `<b>${c.icon} ${c.name}</b><small>${c.info}</small><span class="state">${c.id === cur ? '● This project' : ''}</span>`, () => { setCategory(c.id); closeSheet(); }));
    }
    body.append(mk('p', 'hint', 'Each category has its own set of objects. You can switch later under ⚙ › Category; your settings for the other category are kept.'), grid);
  } else if (kind === 'tools') {
    title.textContent = 'Scene and tools';
    const list = mk('div', 'tiles');
    for (const t of TOOLS) {
      const b = btn('tile' + (ui.sel === t.id ? ' on' : ''), `<b>${t.icon} ${t.short}</b><small>${t.tip}</small>`, () => (t.id === 'category' ? openSheet('category') : (select(t.id), closeSheet())));
      list.appendChild(b);
    }
    list.appendChild(btn('tile', '<b>⛶ Full screen</b><small>Hide the phone\'s own bars</small>', () => { closeSheet(); $('#fsBtn').click(); }));
    body.appendChild(list);
  }
  $('#sheet').classList.add('open');
}
function closeSheet(keepOpen) {
  const body = $('#sheetBody');
  if (!body) return;
  const ss = $('#songSheet');
  if (ss && ss.parentElement === body) $('#parking').appendChild(ss);
  body.replaceChildren();
  if (!keepOpen) { $('#sheet').classList.remove('open'); ui.sheet = null; }
}

function setObjectVisible(g, on) {
  setParam(onIdOf(g), on);
  computeEff(now());
  syncControls(true);
  if (!on && ui.sel === g.id) { ui.sel = null; ui.open = false; }
  if (!on && ui.obj === g.id) ui.obj = null;
  updateTopBar(true);
}

// objects: 1st tap picks it (drag / pinch, controls stay out of the way), 2nd tap opens its controls, 3rd tap hides them again
// tools (master sound, all objects, camera...): tap opens, tap again closes and goes back to the picked object
function select(id) {
  const isObj = OBJECTS.some((x) => x.id === id);
  if (isObj) {
    if (ui.sel === id) ui.open = !ui.open;
    else { ui.sel = id; ui.open = false; }
    ui.obj = id;
    const g = OBJECTS.find((x) => x.id === id);
    if (!ui.open) toast(`${g.short}: drag to move, pinch to resize. Tap Controls under it for its sliders.`);
  } else if (ui.sel === id) { ui.sel = ui.obj || null; ui.open = false; }
  else { ui.sel = id; ui.open = true; }
  updateTopBar(true);
  renderHud();
}
function closeControls() {
  if (OBJECTS.some((x) => x.id === ui.sel)) ui.open = false;
  else { ui.sel = ui.obj || null; ui.open = false; }
  updateTopBar(true);
  renderHud();
}

// the Controls toggle hangs right under the picked object's button
function placePill() {
  const pill = $('#ctlPill');
  if (!pill || pill.hidden) return;
  const chip = $('#objChips .chip.on');
  if (!chip) { pill.style.visibility = 'hidden'; return; }
  const r = chip.getBoundingClientRect(), w = pill.offsetWidth || 120;
  const left = Math.max(6, Math.min(window.innerWidth - w - 6, r.left + r.width / 2 - w / 2));
  pill.style.visibility = r.right < 0 || r.left > window.innerWidth ? 'hidden' : 'visible';
  pill.style.left = left + 'px';
  pill.style.top = r.bottom + 6 + 'px';
}
function updateTopBar(force) {
  if (!ui.built) return;
  const vis = OBJECTS.filter(isVisible);
  const sig = vis.map((g) => g.id + objLabel(g)).join(',') + '|' + ui.sel + '|' + ui.open;
  if (!force && sig === ui.sig) return;
  ui.sig = sig;
  const box = $('#objChips');
  box.replaceChildren();
  for (const g of vis) {
    const c = btn('chip obj' + (ui.obj === g.id ? ' on' : '') + (ui.sel === g.id && ui.open ? ' open' : ''), `<span>${escapeHtml(objLabel(g))}</span>`, () => select(g.id), `Pick ${g.short}; tap again for its controls`);
    box.appendChild(c);
  }
  if (!vis.length) box.appendChild(mk('span', 'nochips', 'Nothing on screen. Tap ＋ Add.'));
  requestAnimationFrame(placePill);
  $('#toolsBtn').classList.toggle('on', isTool(ui.sel) && ui.sel !== 'sound' && ui.sel !== 'master');
  $('#allBtn').classList.toggle('on', ui.sel === 'master');
  $('#masterBtn').classList.toggle('on', ui.sel === 'sound');
}

// "Hears" bar: slide a finger across the spectrum to pick the frequencies an object reacts to
const HZ_MIN = 20, HZ_MAX = 16000;
const hzU = (f) => Math.log(f / HZ_MIN) / Math.log(HZ_MAX / HZ_MIN);
const hzF = (u) => HZ_MIN * Math.pow(HZ_MAX / HZ_MIN, Math.max(0, Math.min(1, u)));
const fmtHz = (f) => (f >= 1000 ? (f / 1000).toFixed(f >= 10000 ? 0 : 1) + 'k' : Math.round(f)) + ' Hz';
const hzName = (lo, hi) => {
  if (hzU(lo) < 0.01 && hzU(hi) > 0.99) return 'everything';
  const c = Math.sqrt(lo * hi);
  return c < 60 ? 'sub' : c < 250 ? 'bass' : c < 500 ? 'low mids' : c < 2000 ? 'mids' : c < 6000 ? 'high mids' : 'air / hats';
};
const hzBars = {};
function rangeBar(g, master) {
  const pre = master ? 'master' : g.move;
  if (hzBars[pre]) return hzBars[pre].row;
  const loId = master ? 'focusLo' : pre + 'FLo', hiId = master ? 'focusHi' : pre + 'FHi';
  const row = mk('div', 'ctl hz slot' + (master ? ' master' : ''));
  row.innerHTML = `<label><span>${master ? 'Master: every object hears' : 'Hears'}</span><output></output><button class="rst" title="Hear everything again">↺</button></label>`;
  const cv = mk('canvas', 'hzbar');
  row.appendChild(cv);
  const out = row.querySelector('output');
  row.querySelector('.rst').addEventListener('click', () => { setParam(loId, HZ_MIN); setParam(hiId, HZ_MAX); syncControls(true); });
  let drag = null;
  cv.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    try { cv.setPointerCapture(e.pointerId); } catch {}
    const r = cv.getBoundingClientRect();
    const x = e.clientX - r.left;
    const lx = hzU(state.eff[loId]) * r.width, hx = hzU(state.eff[hiId]) * r.width;
    const edge = 22;
    let mode;
    if (x > lx + edge && x < hx - edge) mode = 'slide';
    else mode = Math.abs(x - lx) <= Math.abs(x - hx) ? 'lo' : 'hi';
    if (Math.abs(lx - hx) < 4) mode = x < lx ? 'lo' : 'hi';
    drag = { mode, x0: x, ulo: hzU(state.eff[loId]), uhi: hzU(state.eff[hiId]), w: r.width, left: r.left };
    state.touched.add(loId); state.touched.add(hiId);
    move(e);
  });
  const move = (e) => {
    if (!drag) return;
    const u = (e.clientX - drag.left) / drag.w;
    const gap = 0.02;
    let ulo = drag.ulo, uhi = drag.uhi;
    if (drag.mode === 'lo') ulo = Math.min(u, uhi - gap);
    else if (drag.mode === 'hi') uhi = Math.max(u, ulo + gap);
    else {
      const d = (e.clientX - drag.left - drag.x0) / drag.w, span = uhi - ulo;
      ulo = Math.max(0, Math.min(1 - span, drag.ulo + d)); uhi = ulo + span;
    }
    setParam(loId, hzF(Math.max(0, ulo))); setParam(hiId, hzF(Math.min(1, uhi)));
  };
  cv.addEventListener('pointermove', move);
  const end = () => { drag = null; state.touched.delete(loId); state.touched.delete(hiId); };
  cv.addEventListener('pointerup', end);
  cv.addEventListener('pointercancel', end);
  hzBars[pre] = { row, cv, out, loId, hiId, master };
  return row;
}
function drawHz() {
  const a = state.analyzer;
  for (const pre in hzBars) {
    const h = hzBars[pre];
    if (!h.row.isConnected) continue;
    const cv = h.cv, dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(cv.clientWidth * dpr), H = Math.round(cv.clientHeight * dpr);
    if (!W || !H) continue;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const c = cv.getContext('2d');
    const lo = state.eff[h.loId], hi = state.eff[h.hiId];
    const xl = hzU(lo) * W, xh = hzU(hi) * W;
    c.clearRect(0, 0, W, H);
    c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(0, 0, W, H);
    const n = 64, bw = W / n;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n, x = i * bw;
      let v = 0;
      if (a && h.master && a._tmp) v = a._tmp[Math.round(u * (a._tmp.length - 1))];
      else if (a) v = a.sample(u);
      const inside = x + bw / 2 >= xl && x + bw / 2 <= xh;
      c.fillStyle = inside ? `hsl(${300 - u * 120},100%,62%)` : 'rgba(255,255,255,.18)';
      const bh = Math.max(2 * dpr, v * (H - 6 * dpr));
      c.fillRect(x + 1, H - bh, bw - 2, bh);
    }
    c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(xl, 0, xh - xl, H);
    for (const x of [xl, xh]) {
      c.fillStyle = '#fff'; c.fillRect(x - 2 * dpr, 0, 4 * dpr, H);
      c.beginPath(); c.arc(x, H / 2, 9 * dpr, 0, Math.PI * 2); c.fill();
    }
    h.out.textContent = `${fmtHz(lo)}–${fmtHz(hi)} · ${hzName(lo, hi)}`;
  }
}

// ---------------- paint: colour an object's points with a finger ----------------
const PAINTABLE = ['core', 'particles', 'image'];
const PAINT_COLS = ['#ffffff', '#ff2bd6', '#00e5ff', '#b6ff5c', '#ffd34d', '#ff7a2b', '#ff3b4e', '#7b5bff', '#000000'];
let paintPrefs = { col: '#ff2bd6', size: 36 };
try { paintPrefs = { ...paintPrefs, ...JSON.parse(localStorage.getItem(LS + 'paint') || '{}') }; } catch {}
function buildPaintBar() {
  const bar = mk('div'); bar.id = 'paintBar';
  const sw = mk('div', 'pswatches');
  for (const c of PAINT_COLS) {
    const b = btn('psw', '', () => setPaintCol(c), c);
    b.style.setProperty('--c', c); b.dataset.c = c;
    sw.appendChild(b);
  }
  sw.appendChild(mk('label', 'psw custom', '<input type="color" id="paintColIn"><span>+</span>'));
  const row = mk('div', 'prow');
  const er = btn('btn small', '⌫ Eraser', () => { ui.paint.erase = !ui.paint.erase; paintUi(); });
  er.id = 'paintErase';
  const size = mk('label', 'psize', '<span>Brush</span><input type="range" id="paintSize" min="8" max="120" step="1">');
  const clear = btn('btn small ghost', 'Clear paint', () => { stage.clearPaint(ui.paint.id); scheduleSave(); toast('Paint cleared.'); });
  const done = btn('btn small primary', 'Done', () => stopPaint());
  row.append(size, er, clear, done);
  const hint = mk('div', 'phint'); hint.id = 'paintHint';
  bar.append(hint, sw, row);
  document.body.appendChild(bar);
  const ring = mk('div'); ring.id = 'brushRing'; document.body.appendChild(ring);
  $('#paintColIn').addEventListener('input', (e) => setPaintCol(e.target.value));
  $('#paintSize').addEventListener('input', (e) => { paintPrefs.size = +e.target.value; savePaintPrefs(); });
}
const savePaintPrefs = () => { try { localStorage.setItem(LS + 'paint', JSON.stringify(paintPrefs)); } catch {} };
function setPaintCol(c) { paintPrefs.col = c; if (ui.paint) ui.paint.erase = false; savePaintPrefs(); paintUi(); }
function paintUi() {
  if (!ui.paint) return;
  $$('#paintBar .psw[data-c]').forEach((b) => b.classList.toggle('on', !ui.paint.erase && b.dataset.c === paintPrefs.col));
  $('#paintColIn').value = paintPrefs.col;
  $('#paintSize').value = paintPrefs.size;
  $('#paintErase').classList.toggle('on', ui.paint.erase);
  const g = OBJECTS.find((x) => x.id === ui.paint.id);
  $('#paintHint').textContent = ui.paint.erase ? `Rub over ${g.short} to take paint off` : `Painting ${g.short}: drag your finger over it`;
}
function startPaint(g) {
  if (!document.getElementById('paintBar')) buildPaintBar();
  if (g.id === 'image' && state.eff.imgStyle === 'flat') { setParam('imgStyle', 'particles'); syncControls(true); toast('Picture switched to its 3D copy so it can be painted.'); }
  ui.paint = { id: g.id, erase: false };
  document.body.classList.add('painting');
  paintUi();
}
function stopPaint() {
  ui.paint = null;
  document.body.classList.remove('painting');
  $('#brushRing').style.display = 'none';
  scheduleSave();
}
function paintStroke(e) {
  const r = canvas.getBoundingClientRect();
  const x = e.clientX - r.left, y = e.clientY - r.top;
  const ring = $('#brushRing');
  const rad = paintPrefs.size / 2;
  ring.style.display = 'block';
  ring.style.width = ring.style.height = paintPrefs.size + 'px';
  ring.style.left = e.clientX - rad + 'px'; ring.style.top = e.clientY - rad + 'px';
  const hex = ui.paint.erase ? null : parseInt(paintPrefs.col.slice(1), 16);
  const hits = stage.paintAt(ui.paint.id, x, y, rad, r.width, r.height, hex);
  if (hits < 0 && !ui.paint.warned) { ui.paint.warned = true; toast('Turn this object on to paint it.'); }
}

// ---------------- song scrubber: small waveform pop-up, drag to jump, keeps playing ----------------
function buildScrub() {
  const box = mk('div'); box.id = 'scrub';
  box.innerHTML = `<div class="srow"><button id="scrubPlay" class="btn small">▶</button><span id="scrubTime" class="mono">0:00 / 0:00</span>
    <span class="grow"></span><button id="scrubPin" class="btn small ghost" title="Sticky: keep the waveform on screen, even with the HUD hidden">📌 Sticky</button><button id="scrubClose" class="btn small ghost">✕</button></div><canvas id="scrubWave"></canvas>`;
  document.body.appendChild(box);
  $('#scrubClose').addEventListener('click', () => { setScrubPin(false); toggleScrub(false); });
  $('#scrubPin').addEventListener('click', () => setScrubPin(!ui.scrubPin));
  $('#scrubPlay').addEventListener('click', () => $('#playBtn').click());
  const cv = $('#scrubWave');
  const tAt = (e) => { const r = cv.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * duration(); };
  cv.addEventListener('pointerdown', (e) => {
    if (!state.song) return;
    e.preventDefault();
    try { cv.setPointerCapture(e.pointerId); } catch {}
    ui.scrubT = tAt(e);
  });
  cv.addEventListener('pointermove', (e) => { if (ui.scrubT != null) ui.scrubT = tAt(e); });
  const end = (e) => {
    if (ui.scrubT == null) return;
    seek(tAt(e));
    ui.scrubT = null;
  };
  cv.addEventListener('pointerup', end);
  cv.addEventListener('pointercancel', () => { ui.scrubT = null; });
}
function setScrubPin(on) {
  ui.scrubPin = on;
  document.body.classList.toggle('scrubPinned', on);
  const b = $('#scrubPin'); if (b) b.classList.toggle('on', on);
  try { localStorage.setItem(LS + 'scrubPin', on ? '1' : ''); } catch {}
}
function toggleScrub(force) {
  if (!document.getElementById('scrub')) buildScrub();
  ui.scrub = force ?? !ui.scrub;
  if (!ui.scrub && ui.scrubPin) setScrubPin(false);
  document.body.classList.toggle('scrubOpen', ui.scrub);
  $('#scrubBtn').classList.toggle('on', ui.scrub);
}
function drawScrub() {
  if (!ui.scrub) return;
  const cv = $('#scrubWave'), dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = Math.round(cv.clientWidth * dpr), H = Math.round(cv.clientHeight * dpr);
  if (!W || !H) return;
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const g = cv.getContext('2d');
  g.clearRect(0, 0, W, H);
  const D = duration();
  const t = ui.scrubT ?? now();
  $('#scrubTime').textContent = `${fmt(t)} / ${fmt(D)}`;
  $('#scrubPlay').textContent = state.playing ? '❚❚' : '▶';
  if (!state.song) return;
  const bw = 3 * dpr, gap = 1 * dpr, n = Math.floor(W / (bw + gap));
  const peaks = state.analyzer.overview(n);
  const px = D ? (t / D) * W : 0, live = D ? (now() / D) * W : 0;
  let mx = 1e-6; for (let i = 0; i < n; i++) mx = Math.max(mx, peaks[i]);
  for (let i = 0; i < n; i++) {
    const x = i * (bw + gap);
    // loud masters peak near the top everywhere: a steep curve brings the song's shape back
    const h = Math.max(2 * dpr, (0.12 + 0.88 * Math.pow(peaks[i] / mx, 4)) * (H - 4 * dpr));
    g.fillStyle = x < px ? '#ff5a1f' : x < live ? 'rgba(255,90,31,.45)' : 'rgba(255,255,255,.55)';
    g.fillRect(x, (H - h) / 2, bw, h);
  }
  g.fillStyle = '#fff'; g.fillRect(px - dpr, 0, 2 * dpr, H);
}

// ---------------- stems: separate tracks (kick, bass, hats...) that objects can listen to ----------------
state.stems = [];
const stemMap = () => { const m = {}; for (const s of state.stems) m[s.name] = s.analyzer; return m; };
let STEM_IDS = Object.keys(PARAMS).filter((id) => PARAMS[id].stem);
const recalcStemIds = () => { STEM_IDS = Object.keys(PARAMS).filter((id) => PARAMS[id].stem); };
function resetAnalyzers() { state.analyzer.reset(); for (const s of state.stems) s.analyzer.reset(); }
function stemNameOf(file) { return file.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim().slice(0, 40) || 'stem'; }
function refreshStemOptions() {
  const opts = [['mix', 'Full mix'], ...state.stems.map((s) => [s.name, s.name])];
  for (const id of STEM_IDS) {
    PARAMS[id].options = opts;
    const c = ctlEls[id];
    if (!c) continue;
    const v = state.base[id] || 'mix';
    c.input.innerHTML = '';
    for (const [val, label] of opts) c.input.add(new Option(label, val));
    if (!opts.some(([val]) => val === v)) c.input.add(new Option(`${v} (not loaded)`, v));
    c.input.value = v;
  }
  renderStemList();
}
function renderStemList() {
  const box = document.getElementById('stemList');
  if (!box) return;
  box.replaceChildren();
  if (!state.stems.length) { box.appendChild(mk('p', 'hint', 'No stems yet. Export the parts of this song from FL Studio (kick, snare, hats, bass, lead, vocals) and add them here. Then pick one under each object\'s “Listens to”.')); return; }
  for (const s of state.stems) {
    const users = STEM_IDS.filter((id) => state.base[id] === s.name).map((id) => GROUPS.find((g) => g.id === PARAMS[id].group).short);
    const row = mk('div', 'stemrow', `<b>${escapeHtml(s.name)}</b><small>${users.length ? '→ ' + users.join(', ') : 'not used yet'}</small>`);
    row.appendChild(btn('btn small ghost', '✕', () => removeStem(s.name), 'Remove this stem'));
    box.appendChild(row);
  }
}
async function addStems(files, persist = true) {
  if (!state.song) { toast('Load the full song first, then add its stems.'); return; }
  ensureAudio();
  let added = 0;
  for (const f of files) {
    try {
      const bytes = f instanceof Blob ? await f.arrayBuffer() : f.bytes;
      const buffer = await ctx.decodeAudioData(bytes.slice(0));
      const name = f.stemName || stemNameOf(f.name);
      state.stems = state.stems.filter((s) => s.name !== name);
      state.stems.push({ name, buffer, analyzer: new Analyzer(buffer), bytes });
      added++;
    } catch (e) { console.warn('stem', e); toast(`Couldn't read ${f.name || f.stemName}.`); }
  }
  if (!added) return;
  autoAssignStems();
  refreshStemOptions();
  if (persist) saveStems();
  toast(`${added} stem${added > 1 ? 's' : ''} added.`);
}
function removeStem(name) {
  state.stems = state.stems.filter((s) => s.name !== name);
  for (const id of STEM_IDS) if (state.base[id] === name) state.base[id] = 'mix';
  refreshStemOptions(); saveStems(); scheduleSave();
}
// first guess from file names; anything the person already set is left alone
function autoAssignStems() {
  const rules = [['core', /kick|bd|808|sub/i], ['bars', /bass|808/i], ['part', /hat|hh|cymbal|ride|perc|shaker/i], ['scope', /vox|vocal|lead|synth|melod/i], ['img', /snare|clap|sd/i], ['ter', /bass|pad|chord/i], ['tun', /drum|kick/i]];
  for (const [pre, re] of rules) {
    const id = pre + 'Src';
    if (state.base[id] && state.base[id] !== 'mix') continue;
    const s = state.stems.find((x) => re.test(x.name));
    if (s) state.base[id] = s.name;
  }
  scheduleSave();
}
// stems are kept per song in this browser (IndexedDB), so they come back with the song
function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('musicsee-viz', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('stems');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    setTimeout(() => rej(new Error('timeout')), 3000);
  });
}
async function saveStems() {
  if (!state.song) return;
  try {
    const db = await idb();
    const tx = db.transaction('stems', 'readwrite');
    tx.objectStore('stems').put(state.stems.map((s) => ({ name: s.name, bytes: s.bytes })), state.song.name);
  } catch {}
}
async function loadStoredStems(songName) {
  state.stems = [];
  refreshStemOptions();
  try {
    const db = await idb();
    const list = await new Promise((res) => {
      const r = db.transaction('stems').objectStore('stems').get(songName);
      r.onsuccess = () => res(r.result || []); r.onerror = () => res([]);
      setTimeout(() => res([]), 3000);
    });
    if (list.length && state.song && state.song.name === songName) {
      await addStems(list.map((x) => ({ stemName: x.name, bytes: x.bytes })), false);
    }
  } catch {}
}

// ---------------- stem slots (desktop): Stem 1, Stem 2... one file each, then load them all at once ----------------
let stemSlots = [];
function openStemSlots() {
  if (!stemSlots.length) stemSlots = [{}, {}, {}, {}];
  let pop = document.getElementById('stemSlots');
  if (!pop) {
    pop = mk('div'); pop.id = 'stemSlots';
    pop.innerHTML = `<div class="slotbox"><div class="slothead"><b>Add stems</b><button class="btn small ghost" data-x title="Close">✕</button></div>
      <p class="hint">Put one file in each slot (click a slot or drop a file on it). Name each stem if you like; names like kick, bass or hats are matched to objects automatically. Then load them all into this song's project.</p>
      <div class="slotlist"></div>
      <div class="row"><button class="btn" data-more>＋ Add stem slot</button><span class="grow"></span><button class="btn ghost" data-clear>Clear slots</button><button class="btn primary" data-load>Load stems to project</button></div>
      <p class="hint slotnow"></p></div>`;
    document.body.appendChild(pop);
    pop.addEventListener('click', (e) => { if (e.target === pop) closeStemSlots(); });
    pop.querySelector('[data-x]').addEventListener('click', closeStemSlots);
    pop.querySelector('[data-more]').addEventListener('click', () => { stemSlots.push({}); renderStemSlots(); });
    pop.querySelector('[data-clear]').addEventListener('click', () => { stemSlots = [{}, {}, {}, {}]; renderStemSlots(); });
    pop.querySelector('[data-load]').addEventListener('click', loadStemSlots);
  }
  pop.classList.add('open');
  renderStemSlots();
}
function closeStemSlots() { const p = document.getElementById('stemSlots'); if (p) p.classList.remove('open'); }
function renderStemSlots() {
  const pop = document.getElementById('stemSlots');
  if (!pop) return;
  const list = pop.querySelector('.slotlist');
  list.replaceChildren();
  stemSlots.forEach((sl, i) => {
    const row = mk('div', 'slot' + (sl.file ? ' full' : ''));
    const num = mk('b', 'slotnum', `Stem ${i + 1}`);
    const input = mk('input'); input.type = 'file'; input.accept = 'audio/*,.mp3,.wav,.m4a,.ogg,.flac,.aac'; input.className = 'vh';
    const pick = btn('btn small slotpick', sl.file ? escapeHtml(sl.file.name) : 'Choose file…', () => input.click(), 'Pick the audio file for this slot');
    const name = mk('input'); name.className = 'slotname'; name.placeholder = 'Name (e.g. Kick)'; name.value = sl.name || ''; name.maxLength = 40;
    name.addEventListener('input', () => { sl.name = name.value; });
    const take = (f) => { if (!f) return; sl.file = f; if (!sl.name) sl.name = stemNameOf(f.name); renderStemSlots(); };
    input.addEventListener('change', () => take(input.files[0]));
    row.addEventListener('dragover', (e) => { e.preventDefault(); row.classList.add('drop'); });
    row.addEventListener('dragleave', () => row.classList.remove('drop'));
    row.addEventListener('drop', (e) => { e.preventDefault(); e.stopPropagation(); row.classList.remove('drop'); take(e.dataTransfer.files[0]); });
    const x = btn('btn small ghost', '✕', () => { if (stemSlots.length > 1 && !sl.file) stemSlots.splice(i, 1); else stemSlots[i] = {}; renderStemSlots(); }, sl.file ? 'Empty this slot' : 'Remove this slot');
    row.append(num, pick, name, x, input);
    list.appendChild(row);
  });
  const n = stemSlots.filter((s) => s.file).length;
  const load = pop.querySelector('[data-load]');
  load.textContent = n ? `Load ${n} stem${n > 1 ? 's' : ''} to project` : 'Load stems to project';
  load.disabled = !n;
  const have = state.stems.map((s) => s.name);
  pop.querySelector('.slotnow').innerHTML = !state.song ? 'Load the full song first; stems belong to a song.' : have.length ? `Already in <b>${escapeHtml(state.song.name)}</b>: ${have.map(escapeHtml).join(', ')}` : `No stems in <b>${escapeHtml(state.song.name)}</b> yet.`;
}
async function loadStemSlots() {
  if (!state.song) { toast('Load the full song first, then add its stems.'); return; }
  const files = stemSlots.filter((s) => s.file).map((s) => { const f = s.file; f.stemName = (s.name || '').trim() || stemNameOf(f.name); return f; });
  if (!files.length) return;
  const names = files.map((f) => f.stemName);
  if (new Set(names).size < names.length) { toast('Two slots have the same name. Give each stem its own name.'); return; }
  await addStems(files);
  stemSlots = [{}, {}, {}, {}];
  renderStemSlots();
  closeStemSlots();
}
// ---------------- MIDI (Piano roll category) ----------------
state.midi = [];
stage.midi = {};
const MIDI_IDS = () => Object.keys(PARAMS).filter((id) => PARAMS[id].midi);
const LANE_COLS = ['#3d9bff', '#ff2bd6', '#ffd34d', '#3dff9a', '#ff7a2b', '#b48cff', '#00e5ff', '#ff3b4e'];
function refreshMidiOptions() {
  const opts = [['', state.midi.length ? 'None' : 'No MIDI yet'], ...state.midi.map((m) => [m.name, m.name])];
  for (const id of MIDI_IDS()) {
    PARAMS[id].options = opts;
    const c = ctlEls[id];
    if (!c) continue;
    const v = state.base[id] || '';
    c.input.innerHTML = '';
    for (const [val, label] of opts) c.input.add(new Option(label, val));
    if (v && !opts.some(([val]) => val === v)) c.input.add(new Option(`${v} (not loaded)`, v));
    c.input.value = v;
  }
  stage.midi = Object.fromEntries(state.midi.map((m) => [m.name, m.data]));
  renderMidiList();
}
function renderMidiList() {
  const box = document.getElementById('midiList');
  if (!box) return;
  box.replaceChildren();
  if (!state.midi.length) { box.appendChild(mk('p', 'hint', 'In FL Studio, export each channel\'s notes as a MIDI file (piano roll › Export as MIDI), then add them here. Each file gets its own piano roll lane in the Piano roll category.')); return; }
  for (const m of state.midi) {
    const users = MIDI_IDS().filter((id) => state.base[id] === m.name).map((id) => GROUPS.find((g) => g.id === PARAMS[id].group)?.short).filter(Boolean);
    const row = mk('div', 'stemrow', `<b>${escapeHtml(m.name)}</b><small>${m.data.notes.length} notes${users.length ? ' → ' + users.join(', ') : ''}</small>`);
    row.appendChild(btn('btn small ghost', '✕', () => removeMidi(m.name), 'Remove this MIDI file'));
    box.appendChild(row);
  }
}
const midiKey = () => 'midi:' + (state.song ? state.song.name : '(no song)');
async function addMidi(files, persist = true) {
  let added = 0;
  const fresh = [];
  for (const f of files) {
    try {
      // notes found in an audio stem arrive ready-made (f.data); MIDI files are read from their bytes
      const bytes = f.data ? null : f instanceof Blob ? await f.arrayBuffer() : f.bytes;
      const name = f.midiName || (f.name || 'MIDI').replace(/\.(mid|midi)$/i, '').replace(/_+/g, ' ').trim().slice(0, 40);
      const data = f.data ? { ...f.data, name } : parseMidi(bytes.slice(0), name);
      state.midi = state.midi.filter((m) => m.name !== name);
      state.midi.push({ name, bytes, data });
      fresh.push(name); added++;
    } catch (e) { console.warn('midi', e); toast(`Couldn't read ${f.name || f.midiName}: ${e.message}`); }
  }
  if (!added) return;
  refreshMidiOptions();
  if (persist) { saveMidi(); assignLanes(fresh); }
  refreshMidiOptions();
  if (persist && files.every((f) => f.data)) toast(`Notes added as a piano roll lane${(state.base.category || 'default') === 'piano' ? '' : '. Switch to the Piano roll category (⚙ › Category) to see it'}.`);
  else if (persist) toast(`${added} MIDI file${added > 1 ? 's' : ''} added${(state.base.category || 'default') === 'piano' ? '' : '. Switch to the Piano roll category (⚙ › Category) to see them'}.`);
}
// every new MIDI file gets a lane: an empty lane first, otherwise a new copy of the piano roll
function assignLanes(names) {
  const lanes = () => GROUPS.filter((g) => (g.copyOf || g.id) === 'roll');
  for (const name of names) {
    if (MIDI_IDS().some((id) => state.base[id] === name)) continue;
    let g = lanes().find((x) => !state.base[x.params.find((p) => p.midi).id]);
    if (!g) g = duplicateObject(lanes()[lanes().length - 1]);
    if (!g) continue;
    const mid = g.params.find((p) => p.midi).id;
    state.base[mid] = name;
    const i = lanes().indexOf(g);
    const col = g.params.find((p) => p.id.endsWith('ColA')).id;
    const looks = [state.base, ...state.tl.markers.map((m) => m.look)];
    for (const L of looks) { L[col] = LANE_COLS[i % LANE_COLS.length]; L[g.params.find((p) => p.id.endsWith('On')).id] = true; }
  }
  computeEff(now()); syncControls(true);
  if (ui.built) { updateTopBar(true); renderHud(); }
  scheduleSave();
}
function removeMidi(name) {
  state.midi = state.midi.filter((m) => m.name !== name);
  for (const id of MIDI_IDS()) if (state.base[id] === name) state.base[id] = '';
  refreshMidiOptions(); saveMidi(); scheduleSave();
}
async function saveMidi() {
  try {
    const db = await idb();
    db.transaction('stems', 'readwrite').objectStore('stems').put(state.midi.map((m) => (m.bytes ? { name: m.name, bytes: m.bytes } : { name: m.name, data: m.data })), midiKey());
  } catch {}
}
async function loadStoredMidi() {
  state.midi = [];
  refreshMidiOptions();
  const key = midiKey();
  try {
    const db = await idb();
    const list = await new Promise((res) => {
      const r = db.transaction('stems').objectStore('stems').get(key);
      r.onsuccess = () => res(r.result || []); r.onerror = () => res([]);
      setTimeout(() => res([]), 3000);
    });
    if (list.length && midiKey() === key) await addMidi(list.map((x) => ({ midiName: x.name, bytes: x.bytes, data: x.data })), false);
  } catch {}
}

// ---------------- notes from an audio stem (when there is no MIDI) ----------------
function openNoteFind() {
  let pop = document.getElementById('noteFind');
  if (!pop) {
    pop = mk('div'); pop.id = 'noteFind'; pop.className = 'popwrap';
    pop.innerHTML = `<div class="popbox"><div class="pophead"><b>🎵 Notes from a stem</b><button class="btn small ghost" data-x>✕</button></div>
      <p class="hint">No MIDI for a part? Pick one of this song's stems and the app will listen to it and write its notes into a piano roll lane. Melody finds one note at a time (bass, lead, vocal, arp); Drums finds kick, snare and hat hits. Chords come out rough: use MIDI for those.</p>
      <label class="nfsens"><span>Sensitivity</span><input type="range" min="0" max="1" step="0.01" value="0.5"></label>
      <div class="nflist"></div><p class="hint nfstatus"></p></div>`;
    document.body.appendChild(pop);
    pop.addEventListener('click', (e) => { if (e.target === pop) pop.classList.remove('open'); });
    pop.querySelector('[data-x]').addEventListener('click', () => pop.classList.remove('open'));
  }
  const list = pop.querySelector('.nflist');
  list.replaceChildren();
  if (!state.stems.length) list.appendChild(mk('p', 'hint', 'This song has no stems yet. Add them first (♪ › Add stems, or Add stems on desktop).'));
  for (const st of state.stems) {
    const row = mk('div', 'nfrow');
    const mode = mk('select');
    for (const [v, l] of [['melody', 'Melody / bass'], ['drums', 'Drums']]) mode.add(new Option(l, v));
    mode.value = looksLikeDrums(st.name) ? 'drums' : 'melody';
    const go = btn('btn small primary', 'Make notes', async () => {
      const status = pop.querySelector('.nfstatus');
      go.disabled = true;
      try {
        const sens = +pop.querySelector('.nfsens input').value;
        const data = await notesFromStem(st.buffer, mode.value, (f) => { status.textContent = `Listening to ${st.name}… ${Math.round(f * 100)}%`; }, sens);
        if (!data.notes.length) { status.textContent = `No notes found in ${st.name}. Try more sensitivity, or the other mode.`; return; }
        await addMidi([{ midiName: `${st.name} notes`, data }]);
        status.textContent = `${data.notes.length} notes found in ${st.name}. They're in their own piano roll lane.`;
      } catch (e) { status.textContent = `Couldn't read ${st.name}: ${e.message}`; }
      finally { go.disabled = false; }
    }, 'Find the notes in this stem');
    row.append(mk('b', '', escapeHtml(st.name)), mode, go);
    list.appendChild(row);
  }
  pop.classList.add('open');
}

// ---------------- tempo tools: detect, tap, nudge ----------------
const taps = [];
function setTempo(bpm, bar1) {
  if (bpm != null) state.base.bpm = Math.max(60, Math.min(200, Math.round(bpm * 100) / 100));
  if (bar1 != null) { const T = 60 / state.base.bpm; state.base.bar1 = Math.round((((bar1 % (T * 4)) + T * 4) % (T * 4)) * 1000) / 1000; }
  state.base.tempoLock = true;
  syncControls(true); scheduleSave(); updateTempoInfo();
}
function updateTempoInfo() {
  const el = document.getElementById('tempoInfo');
  if (el) el.textContent = `${state.base.bpm.toFixed(2)} BPM · bar 1 at ${state.base.bar1.toFixed(3)} s · lock ${state.base.tempoLock ? 'on' : 'off'}`;
}
function buildTempoTools() {
  const box = mk('div', 'tempotools'); box.id = 'tempoTools';
  box.appendChild(mk('div', 'colhint', 'Tempo'));
  const info = mk('div', 'tempoinfo'); info.id = 'tempoInfo'; box.appendChild(info);
  const r1 = mk('div', 'row');
  r1.append(
    btn('btn', '🔍 Detect BPM', () => {
      if (!state.song) { toast('Load a song first.'); return; }
      toast('Listening for the tempo…');
      setTimeout(() => {
        const r = detectTempo(state.analyzer);
        if (!r) { toast('Song too short to find a tempo.'); return; }
        setTempo(r.bpm, r.offset);
        toast(`Found ${r.bpm} BPM. If the pulses sit between beats, use ◀ ▶ to shift bar 1.`);
      }, 30);
    }, 'Find the BPM and the first beat from the song'),
    btn('btn', '👆 Tap', () => {
      const t = now();
      if (taps.length && t - taps[taps.length - 1] > 2) taps.length = 0;
      taps.push(t);
      if (taps.length >= 4) {
        const iv = []; for (let i = 1; i < taps.length; i++) iv.push(taps[i] - taps[i - 1]);
        const avg = iv.reduce((x, y) => x + y, 0) / iv.length;
        setTempo(60 / avg, t);
        toast(`Tapped ${state.base.bpm.toFixed(1)} BPM`);
      } else toast(`Tap on the beat while it plays… (${taps.length}/4)`);
    }, 'Tap along with the beat while the song plays (4+ taps)'),
  );
  const r2 = mk('div', 'row');
  const nudge = (label, fn, title) => btn('btn small', label, fn, title);
  r2.append(
    mk('span', 'lbl', 'BPM'),
    nudge('−0.1', () => setTempo(state.base.bpm - 0.1, state.base.bar1)),
    nudge('+0.1', () => setTempo(state.base.bpm + 0.1, state.base.bar1)),
    mk('span', 'lbl', 'Bar 1'),
    nudge('◀ beat', () => setTempo(null, state.base.bar1 - 60 / state.base.bpm), 'Move bar 1 one beat earlier'),
    nudge('−10ms', () => setTempo(null, state.base.bar1 - 0.01)),
    nudge('+10ms', () => setTempo(null, state.base.bar1 + 0.01)),
    nudge('beat ▶', () => setTempo(null, state.base.bar1 + 60 / state.base.bpm), 'Move bar 1 one beat later'),
  );
  box.append(r1, r2, mk('p', 'hint', 'With Tempo lock on, every object pulses on the grid (pick per object under “Beat on”), only while its sound is playing.'));
  const sound = GROUPS.find((g) => g.id === 'sound');
  const det = [...$$('#controls details')].find((d) => d.querySelector('.ctl[data-id="tempoLock"]'));
  if (det) det.querySelector('.body').appendChild(box);
  updateTempoInfo();
  void sound;
}

function recenter(g) {
  if (g.move) { setParam(g.move + 'MX', 0); setParam(g.move + 'MY', 0); }
  stage.resetSpin(g.id);
  syncControls(true);
  toast(`${g.short || g.title} recentred.`);
}
function resetGroup(g) {
  for (const p of g.params) if (p.type !== 'image' && p.type !== 'text' && !p.id.endsWith('On')) setParam(p.id, p.def);
  stage.resetSpin(g.id);
  syncControls(true);
  toast(`${g.short || g.title} reset.`);
}

// ---------------- categories ----------------
let shownCat = null;
function setCategory(id) {
  setParam('category', id);
  catPicked = true;
  // the first time a project goes 2D, tone down the 3D glow so the game stays crisp
  if ((id === 'side' || id === 'piano') && !state.base.sideInit) {
    state.base.sideInit = true;
    for (const [k, v] of Object.entries({ bloom: 0.3, bloomThresh: 0.6, bloomReact: 0.15, trails: 0, rgb: 0, rgbBeat: 0, hueDrift: 0, hueBeat: 0, beatFlash: 0, vignette: 0.3, bgCol: '#05030c' })) setParam(k, v);
  }
  try { localStorage.setItem(LS + 'catAsked', '1'); } catch {}
  applyCategoryUi(true);
  const c = CATEGORIES.find((x) => x.id === id);
  toast(`${c.name}: ${c.info}.`);
}
// show only the objects of the project's category (desktop panels and phone buttons)
function applyCategoryUi(force) {
  const cat = state.base.category || 'default';
  if (!force && cat === shownCat) return;
  shownCat = cat;
  for (const g of GROUPS) {
    const el = document.querySelector(`#controls details[data-group="${g.id}"]`);
    if (el && g.move) el.hidden = !inCategory(g);
  }
  refreshObjects();
  if (ui.sel && GROUPS.some((g) => g.id === ui.sel && g.move && !inCategory(g))) { ui.sel = null; ui.open = false; }
  if (ui.obj && !OBJECTS.some((g) => g.id === ui.obj)) ui.obj = null;
  if (ui.built) { updateTopBar(true); renderHud(); }
}
// a new project starts by choosing its category
let catPicked = false;
function askCategory() {
  if (catPicked) return; // already chosen in this visit
  if (ui.built) openSheet('category');
  else toast('New project: pick a category (Default or Side scroller) under Project category.');
}

// ---------------- copies (Duplicate) ----------------
// register a copy everywhere: its params, values in the base and every look, its controls and its 3D layer
function registerCopy(type, n) {
  const g = addCopy(type, n);
  if (!g) return null;
  for (const p of g.params) {
    if (state.base[p.id] === undefined) state.base[p.id] = p.def;
    if (state.eff[p.id] === undefined) state.eff[p.id] = p.def;
    if (isLookParam(p.id)) for (const m of state.tl.markers) if (m.look[p.id] === undefined) m.look[p.id] = p.def;
  }
  stage.addCopy(g.id, type);
  const root = $('#controls');
  if (root && !root.querySelector(`details[data-group="${g.id}"]`)) {
    const el = groupEl(g);
    el.open = true;
    const prev = GROUPS[GROUPS.indexOf(g) - 1];
    const after = prev && root.querySelector(`details[data-group="${prev.id}"]`);
    if (after) after.after(el); else root.appendChild(el);
    if (document.body.classList.contains('mobile')) for (const p of g.params) if (ctlEls[p.id]) $('#parking').appendChild(ctlEls[p.id].row);
  }
  refreshObjects(); recalcStemIds(); refreshStemOptions(); refreshMidiOptions();
  return g;
}
function unregisterCopy(gid) {
  const c = COPIES[gid];
  if (!c) return;
  for (const [, id] of c.map) {
    if (ctlEls[id]) { ctlEls[id].row.remove(); delete ctlEls[id]; }
    delete state.base[id]; delete state.eff[id]; delete state.override[id];
    for (const m of state.tl.markers) delete m.look[id];
    if (state.tl.lanes[id]) delete state.tl.lanes[id];
  }
  const el = document.querySelector(`#controls details[data-group="${gid}"]`);
  if (el) el.remove();
  delete hzBars[GROUPS.find((g) => g.id === gid)?.move];
  stage.removeCopy(gid);
  removeCopy(gid);
  refreshObjects(); recalcStemIds(); refreshStemOptions();
  if (ui.sel === gid) { ui.sel = null; ui.open = false; }
  if (ui.obj === gid) ui.obj = null;
}
// make the copies match a saved project
function syncCopies(list) {
  const want = new Set(list.map((c) => c.type + c.n));
  for (const gid of Object.keys(COPIES)) if (!want.has(gid)) unregisterCopy(gid);
  for (const c of list) if (COPYABLE.includes(c.type) && !COPIES[c.type + c.n]) registerCopy(c.type, c.n);
}
function duplicateObject(src) {
  const type = src.copyOf || src.id;
  if (!COPYABLE.includes(type)) return null;
  let n = 2;
  while (GROUPS.some((x) => x.id === type + n)) n++;
  const g = registerCopy(type, n);
  if (!g) return null;
  const from = (o) => (src.copyOf ? cloneId(o, type, src.n) : o);
  const here = editTarget(g.params[0].id);
  const looks = [state.base, ...state.tl.markers.map((m) => m.look)];
  for (const [o, id] of COPIES[g.id].map) {
    const sid = from(o);
    if (!isLookParam(id)) { state.base[id] = state.base[sid] ?? PARAMS[id].def; continue; }
    for (const L of looks) L[id] = L[sid] ?? state.base[sid] ?? PARAMS[id].def;
  }
  // the copy shows up only in the look being edited now, a little to the right of the original
  const onId = g.params.find((p) => p.id.endsWith('On')).id, mx = g.move + 'MX';
  for (const L of looks) { L[onId] = L === here; L[mx] = (L[from(o0(type) + 'MX')] || 0) + (g.screen ? 0 : 1.5); }
  // paint comes along too
  const P = stage.getPaint();
  const pre = (src.copyOf ? 'img' + src.n : 'img') + ':';
  for (const k in P) {
    if (type === 'image') { if (k.startsWith(pre)) P['img' + n + ':' + k.slice(pre.length)] = P[k]; }
    else if (k === src.id) P[g.id] = P[k];
  }
  stage.setPaint(P);
  state.override = {};
  computeEff(now()); syncControls(true);
  if (ui.built) { ui.sel = g.id; ui.obj = g.id; ui.open = false; renderHud(); }
  scheduleSave();
  toast(`${g.short} added${state.tl.markers.length ? ` to ${activeMarker() ? activeMarker().name : 'Start look'}` : ''}. It has its own settings; drag it where you want it.`);
  return g;
}
const o0 = (type) => ({ core: 'core', bars: 'bars', tunnel: 'tun', particles: 'part', terrain: 'ter', scope: 'scope', image: 'img', roll: 'roll' })[type];
// two taps to delete, so a stray tap can't throw a copy away
function deleteCopy(g, el) {
  if (el && el.dataset.armed !== '1') {
    el.dataset.armed = '1'; const was = el.innerHTML; el.innerHTML = 'Tap again to delete';
    setTimeout(() => { el.dataset.armed = ''; el.innerHTML = was; }, 3000);
    return false;
  }
  const name = g.short;
  unregisterCopy(g.id);
  computeEff(now()); syncControls(true);
  if (ui.built) { updateTopBar(true); renderHud(); }
  scheduleSave();
  toast(`${name} deleted.`);
  return true;
}

function head(title, sub, buttons) {
  const h = mk('div', 'sechead');
  h.appendChild(mk('b', '', title + (sub ? ` <small>${sub}</small>` : '')));
  for (const b of buttons) h.appendChild(b);
  return h;
}
const closeBtn = () => btn('btn small ghost close', '✕', () => closeControls(), 'Hide these controls');
const rowOf = (id) => (ctlEls[id] ? ctlEls[id].row : null);

function renderHud() {
  if (!document.body.classList.contains('mobile') || !ui.built) return;
  const split = window.innerWidth >= 680;
  document.body.classList.toggle('split', split);
  const L = $('#hudL'), R = $('#hudR');
  const park = $('#parking');
  // park everything first, so hidden pieces can still be found by the rest of the app
  for (const id in ctlEls) park.appendChild(ctlEls[id].row);
  for (const k in ui.pieces) park.appendChild(ui.pieces[k]);
  for (const s of ['#tempoTools', '.presetbox', '#tab-timeline', '#tab-export', '#tab-help', '#hudColors', '#aspectSeg']) { const e = $(s); if (e) park.appendChild(e); }
  park.querySelectorAll('.ghostslot').forEach((e) => e.remove());
  L.replaceChildren(); R.replaceChildren();
  const sel = ui.sel;
  document.body.classList.toggle('hasSel', !!sel && !!ui.open);
  const pill = $('#ctlPill');
  const selObj = OBJECTS.find((x) => x.id === sel);
  pill.hidden = !selObj;
  if (selObj) { pill.innerHTML = ui.open ? '▴ Hide controls' : '▾ Controls'; pill.classList.toggle('on', !!ui.open); }
  placePill();
  document.body.classList.remove('soloL');
  if (!sel || !ui.open) { updateTopBar(true); return; }

  const g = OBJECTS.find((x) => x.id === sel);
  if (g) {
    const common = commonOf(g);
    const cg = mk('div', 'secgrid common');
    common.forEach((id, i) => {
      const r = id === 'HZ' ? rangeBar(g) : id && rowOf(id);
      if (r) { r.classList.add('slot'); cg.appendChild(r); }
      else {
        const gh = mk('div', 'ctl ghostslot' + (i >= 6 && i <= 7 ? ' t-color' : ''), `<label><span>${SLOT_NAMES[i]}</span></label><span class="na">not for ${g.short}</span>`);
        cg.appendChild(gh);
      }
    });
    const own = g.params.filter((p) => ctlEls[p.id] && !common.includes(p.id) && !p.id.endsWith('On') && !/F(Lo|Hi)$/.test(p.id)).map((p) => ctlEls[p.id].row);
    if ((g.copyOf || g.id) === 'roll' && rowOf('midiOffset')) own.push(rowOf('midiOffset'));
    const og = mk('div', 'secgrid own' + (split ? '' : ' two'));
    og.append(...own);
    const hdr = head(escapeHtml(objLabel(g)), '✥ drag', [
      btn('btn small', '⌖', () => recenter(g), 'Recenter: back to the middle, spin lined up'),
      btn('btn small ghost', '↺', () => resetGroup(g), `Reset every ${g.short} control`),
      ...(PAINTABLE.includes(g.copyOf || g.id) ? [btn('btn small paintbtn', '🖌', () => startPaint(g), `Paint ${g.short} with your finger`)] : []),
      ...(COPYABLE.includes(g.copyOf || g.id) ? [btn('btn small', '⧉', () => duplicateObject(g), `Duplicate: another ${g.short} with its own settings`)] : []),
      ...(g.copyOf ? [btn('btn small ghost', '🗑', (e) => deleteCopy(g, e.currentTarget), `Delete ${g.short}`)] : []),
      btn('btn small ghost', 'Hide', () => setObjectVisible(g, false) || renderHud(), `Take ${g.short} off the screen`),
      closeBtn(),
    ]);
    L.append(hdr, mk('div', 'colhint', 'Shared controls · same place for every object'), cg);
    const ownHead = mk('div', 'colhint own', `${g.short} only`);
    if (split) R.append(ownHead, og);
    else L.append(ownHead, og);
  } else {
    const t = TOOLS.find((x) => x.id === sel);
    const hdr = head(`${t.icon} ${t.short}`, '', [closeBtn()]);
    const P = ui.pieces;
    const halves = (rows) => {
      const a = mk('div', 'secgrid' + (split ? '' : ' two')), b = mk('div', 'secgrid');
      if (split) { const h = Math.ceil(rows.length / 2); a.append(...rows.slice(0, h)); b.append(...rows.slice(h)); }
      else a.append(...rows);
      return [a, b];
    };
    const rows = t.group ? t.group.params.filter((p) => ctlEls[p.id]).map((p) => ctlEls[p.id].row) : [];
    if (t.id === 'sound') {
      const TEMPO = ['tempoLock', 'bpm', 'bar1', 'gridMaster'];
      const rest = rows.filter((r) => !['focusLo', 'focusHi', 'gain', ...TEMPO].includes(r.dataset.id));
      const tg = mk('div', 'secgrid');
      tg.append(...TEMPO.map((id) => rowOf(id)).filter(Boolean));
      const top = mk('div', 'secgrid');
      top.append(rangeBar(null, true), rowOf('gain'));
      const [a, b] = halves(rest);
      L.append(hdr, mk('div', 'colhint', 'Sits on top of every object\'s own Hears range'), top, $('#tempoTools'), tg, P.hearG);
      updateTempoInfo();
      (split ? R : L).append(a, b);
    } else if (t.id === 'master') {
      const [a, b] = halves(rows);
      L.append(hdr, mk('div', 'colhint', 'Sits on top of every object\'s own controls. While this is open, drag the visual to move everything and pinch to size everything.'), a);
      (split ? R : L).append(b);
    } else if (t.group) {
      const [a, b] = halves(rows);
      if (t.id === 'fx') L.append(hdr, P.hitG, a); else L.append(hdr, a);
      (split ? R : L).append(b);
    } else if (t.id === 'timeline') {
      L.append(hdr, P.tlG, P.hitG, P.tlWrap, P.editing);
      (split ? R : L).append($('#tab-timeline'));
      $('#tab-timeline').classList.add('on');
      renderLooks(); renderLanes();
    } else if (t.id === 'export') {
      L.append(hdr, mk('div', 'colhint', 'Shape on screen'), $('#aspectSeg'), P.tlWrap, mk('p', 'hint', 'Drag on the timeline to jump. Set IN / OUT under Timeline & moves for a Shorts clip.'));
      (split ? R : L).append($('#tab-export'));
      $('#tab-export').classList.add('on');
    } else if (t.id === 'presets') {
      L.append(hdr, $('.presetbox')); document.body.classList.add('soloL');
    } else if (t.id === 'hudtext') {
      L.append(hdr, $('#hudColors')); document.body.classList.add('soloL');
    } else if (t.id === 'help') {
      L.append(hdr, $('#tab-help')); $('#tab-help').classList.add('on'); document.body.classList.add('soloL');
    }
  }
  L.scrollTop = 0; R.scrollTop = 0;
  updateTopBar(true);
  drawTimeline();
}
// kept for the frame loop: refresh the object buttons when looks turn objects on or off
function updateChipDots() { updateTopBar(false); }

function setHudHidden(h) {
  ui.hidden = h;
  if (h) closeSheet();
  document.body.classList.toggle('hudHidden', h);
  setTimeout(layout, 30);
}

function applyMobile() {
  const m = mobileMQ.matches;
  if (m !== startedMobile) { saveNow(); location.reload(); return; }
  document.body.classList.toggle('mobile', m);
  if (m) {
    buildMobile();
    let pin = false; try { pin = !!localStorage.getItem(LS + 'scrubPin'); } catch {}
    if (pin) { toggleScrub(true); setScrubPin(true); }
    renderHud();
    window.addEventListener('resize', () => { renderHud(); placePill(); });
  }
  layout();
}
if (mobileMQ.addEventListener) mobileMQ.addEventListener('change', applyMobile);
$('#hudHideBtn').addEventListener('click', () => setHudHidden(true));
$('#unhideBtn').addEventListener('click', () => setHudHidden(false));

// drag objects with a finger, pinch to resize
const pointers = new Map();
let gesture = null;
const MASTER_DRAG = { id: 'master', short: 'All objects', move: 'all', size: 'allSize' };
function dragGroup() {
  // with the All objects panel open, a drag moves everything and a pinch sizes everything
  if (ui.sel === 'master') return MASTER_DRAG;
  const g = GROUPS.find((x) => x.id === (OBJECTS.some((o) => o.id === ui.sel) ? ui.sel : ui.obj) && x.move);
  if (g) return g;
  if (state.base.category === 'side') return GROUPS.find((x) => x.id === (state.eff.plOn ? 'player' : 'map'));
  if (state.eff.imgOn) return GROUPS.find((x) => x.id === 'image');
  return GROUPS.find((x) => x.id === 'core');
}
canvas.addEventListener('pointerdown', (e) => {
  if (state.exporting) return;
  try { canvas.setPointerCapture(e.pointerId); } catch {}
  if (ui.paint) { ui.paint.down = true; paintStroke(e); return; }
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
  if (ui.paint) { if (ui.paint.down) paintStroke(e); return; }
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
  if (g.screen) k = 2 / r.height; // 2D objects move in screen units
  const P = PARAMS[g.move + 'MX'];
  const clamp = (v) => Math.max(P.min, Math.min(P.max, v));
  setParam(g.move + 'MX', clamp(gesture.mx + dx * k));
  setParam(g.move + 'MY', clamp(gesture.my - dy * k));
});
const endPointer = (e) => {
  pointers.delete(e.pointerId);
  if (ui.paint) { ui.paint.down = false; $('#brushRing').style.display = 'none'; scheduleSave(); return; }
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
buildTempoTools();
$('#stemSlotsBtn').addEventListener('click', () => openStemSlots());
$('#noteFindBtn').addEventListener('click', () => openNoteFind());
$('#midiInDesk').addEventListener('change', (e) => { const f = [...e.target.files]; e.target.value = ''; addMidi(f); });
applyMobile();
buildPresetSelect();
const hadProject = restore('(no song)');
applyCategoryUi(true);
refreshAll();
loadStoredMidi();
{ let asked = false; try { asked = !!localStorage.getItem(LS + 'catAsked'); } catch {} if (!hadProject && !asked) setTimeout(askCategory, 600); }
requestAnimationFrame(frame);
window.__viz = { openStemSlots, addMidi, openNoteFind, state, stage, step, computeEff, loadSong, seek, play, pause, finalRender, setAspect, duplicateObject, deleteCopy, GROUPS, COPIES, saveNow };
void F_MIN; void F_MAX;
