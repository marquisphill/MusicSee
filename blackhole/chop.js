// Black Hole Dots · track chopper. Load the full song, line up the bar grid, cut it into chops,
// and choose which chops loop in each level and which two are the drops.
(function () {
  const { CHOICES, DEFAULT, clone, loadLocalConfig, saveLocalConfig, saveSong, loadSong, clearSong, chopSec, secTime, barLabel } = window.BHD;
  const $ = (id) => document.getElementById(id);
  let ctx = null, buffer = null, file = null, fileName = '', cfg = Object.assign(clone(DEFAULT), loadLocalConfig() || {});
  let energy = [], dropGuess = [], selected = -1, playing = null;

  function audio() { if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)(); return ctx; }
  const nChops = () => buffer ? Math.max(1, Math.floor((buffer.duration - cfg.offset) / chopSec(cfg))) : 0;

  // ---------- load ----------
  $('file').onchange = async (e) => { const f = e.target.files[0]; if (f) await useFile(f, f.name, true); };
  async function useFile(blob, name, fresh) {
    file = blob; fileName = name; $('fileName').textContent = 'Reading ' + name + '…';
    try { buffer = await audio().decodeAudioData(await blob.arrayBuffer()); } catch (err) { $('fileName').textContent = "Couldn't read that file. Try a WAV or MP3."; return; }
    $('fileName').textContent = `${name} · ${fmt(buffer.duration)}`;
    if (fresh) { cfg.offset = +firstSound().toFixed(3); }
    ['gridBox', 'setBox', 'saveBox'].forEach((id) => $(id).hidden = false);
    $('bpm').value = cfg.bpm; $('offset').value = cfg.offset; $('chopBars').value = cfg.chopBars;
    analyse(); if (fresh) applyDropGuess(); renderAll();
  }
  const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  function firstSound() { const d = buffer.getChannelData(0); let mx = 0; for (let i = 0; i < d.length; i += 64) mx = Math.max(mx, Math.abs(d[i]));
    for (let i = 0; i < d.length; i++) if (Math.abs(d[i]) > mx * .05) return i / buffer.sampleRate; return 0; }

  // ---------- analysis: loudness per chop, and the two biggest jumps (likely drops) ----------
  function analyse() {
    const sr = buffer.sampleRate, cs = chopSec(cfg), n = nChops(), chans = [...Array(buffer.numberOfChannels).keys()].map((c) => buffer.getChannelData(c));
    energy = [];
    for (let k = 0; k < n; k++) { const a = Math.floor((cfg.offset + k * cs) * sr), b = Math.min(chans[0].length, Math.floor((cfg.offset + (k + 1) * cs) * sr)); let sum = 0, cnt = 0;
      for (let i = a; i < b; i += 16) { for (const ch of chans) sum += ch[i] * ch[i]; cnt += chans.length; } energy.push(Math.sqrt(sum / Math.max(1, cnt))); }
    const mx = Math.max(...energy, 1e-9); energy = energy.map((e) => e / mx);
    const jumps = energy.map((e, k) => { if (k < 2) return -1; const before = (energy[k - 1] + energy[k - 2]) / 2, after = (e + (energy[k + 1] ?? e)) / 2; return after - before; });
    const order = jumps.map((j, k) => [j, k]).sort((a, b) => b[0] - a[0]); dropGuess = [];
    for (const [j, k] of order) { if (j <= 0 || dropGuess.length === 2) break; if (dropGuess.every((d) => Math.abs(d - k) >= Math.max(3, Math.round(16 / cfg.chopBars)))) dropGuess.push(k); }
    dropGuess.sort((a, b) => a - b);
  }
  // First load: put the drops on the guesses, and pick sensible loops around them.
  function applyDropGuess() {
    const n = nChops(), d0 = dropGuess[0] ?? Math.floor(n * .3), d1 = dropGuess[1] ?? Math.min(n - 1, Math.floor(n * .65));
    cfg.drops = [{ chop: d0, len: 1 }, { chop: d1, len: 1 }];
    const clamp = (k) => Math.max(0, Math.min(n - 1, k));
    const quietBefore = (d) => { let best = clamp(d - 1); for (let k = clamp(d - 1); k >= Math.max(0, d - 6); k--) if (energy[k] < energy[best]) best = k; return best; };
    const L = cfg.levels;
    L[0].build = { chop: quietBefore(d0), len: 1 }; L[0].drop = 0; L[0].clean = { chop: clamp(d0 + 1), len: Math.min(2, n - clamp(d0 + 1)) };
    L[1].build = { chop: quietBefore(d1), len: 1 }; L[1].drop = 1; L[1].clean = { chop: clamp(d1 + 1), len: Math.min(2, n - clamp(d1 + 1)) };
    L[2].build = { chop: clamp(Math.max(0, d0 - 3)), len: 1 }; L[2].drop = 1; L[2].clean = { chop: clamp(d1 + 1), len: Math.min(2, n - clamp(d1 + 1)) };
  }

  // ---------- playback ----------
  function stop() { if (playing) { try { playing.src.stop(); } catch (e) {} playing.clicks.forEach((c) => { try { c.stop(); } catch (e) {} }); playing = null; } renderTiles(); }
  function loopSection(s, tag) {
    if (playing && playing.tag === tag) return stop(); stop(); const c = audio(); c.resume();
    const { off, dur } = secTime(cfg, s), src = c.createBufferSource(); src.buffer = buffer; src.loop = true; src.loopStart = off; src.loopEnd = off + dur; src.connect(c.destination);
    const t0 = c.currentTime + .05; src.start(t0, off); const clicks = [];
    if ($('click').checked) { const b = 60 / cfg.bpm, beats = Math.round(dur / b) * 8; for (let i = 0; i < beats; i++) { const o = c.createOscillator(), gn = c.createGain();
      o.frequency.value = i % 4 ? 1400 : 2200; o.connect(gn); gn.connect(c.destination); const t = t0 + i * b; gn.gain.setValueAtTime(.18, t); gn.gain.exponentialRampToValueAtTime(.001, t + .04); o.start(t); o.stop(t + .05); clicks.push(o); } }
    playing = { src, clicks, tag, s, t0, dur }; renderTiles();
  }

  // ---------- grid controls ----------
  function regrid() { cfg.bpm = +$('bpm').value || 175; cfg.offset = Math.max(0, +$('offset').value || 0); cfg.chopBars = +$('chopBars').value; stop(); analyse(); renderAll(); }
  $('bpm').onchange = regrid; $('offset').onchange = regrid; $('chopBars').onchange = regrid;
  $('nudgeL').onclick = () => { $('offset').value = Math.max(0, cfg.offset - .01).toFixed(3); regrid(); };
  $('nudgeR').onclick = () => { $('offset').value = (cfg.offset + .01).toFixed(3); regrid(); };
  $('wave').onclick = (e) => { const r = e.target.getBoundingClientRect(), t = (e.clientX - r.left) / r.width * buffer.duration;
    const k = Math.floor((t - cfg.offset) / chopSec(cfg)); if (k >= 0 && k < nChops()) { selected = k; loopSection({ chop: k, len: 1 }, 'tile' + k); } };

  // ---------- rendering ----------
  function renderAll() { drawWave(); renderTiles(); renderSlots(); }
  function drawWave() {
    const cv = $('wave'), dpr = devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight; cv.width = w * dpr; cv.height = h * dpr; const g = cv.getContext('2d'); g.scale(dpr, dpr);
    const d = buffer.getChannelData(0), step = Math.max(1, Math.floor(d.length / w)), cs = chopSec(cfg);
    const mark = (s, col) => { const { off, dur } = secTime(cfg, s); g.fillStyle = col; g.fillRect(off / buffer.duration * w, 0, dur / buffer.duration * w, h); };
    cfg.drops.forEach((s) => mark(s, '#fdc62633')); cfg.levels.forEach((L) => { mark(L.build, '#47acfe26'); mark(L.clean, '#fd80c326'); });
    g.fillStyle = '#ac4ffb';
    for (let x = 0; x < w; x++) { let mn = 1, mx = -1; for (let i = x * step; i < (x + 1) * step && i < d.length; i += 4) { mn = Math.min(mn, d[i]); mx = Math.max(mx, d[i]); } g.fillRect(x, h / 2 + mn * h / 2, 1, Math.max(1, (mx - mn) * h / 2)); }
    for (let k = 0; k <= nChops(); k++) { const x = (cfg.offset + k * cs) / buffer.duration * w; g.fillStyle = k % 4 ? '#ffffff22' : '#ffffff55'; g.fillRect(x, 0, 1, h); }
  }
  function tagsFor(k) { const t = []; cfg.drops.forEach((s, i) => { if (k >= s.chop && k < s.chop + s.len) t.push('Storm ' + (i + 1)); });
    cfg.levels.forEach((L, i) => { if (k >= L.build.chop && k < L.build.chop + L.build.len) t.push(`L${i + 1} loop`); if (k >= L.clean.chop && k < L.clean.chop + L.clean.len) t.push(`L${i + 1} clean`); }); return t; }
  function renderTiles() {
    if (!buffer) return; const box = $('tiles'); box.innerHTML = ''; const cs = chopSec(cfg);
    for (let k = 0; k < nChops(); k++) {
      const b = document.createElement('button'); b.className = 'tile' + (k === selected ? ' sel' : '') + (dropGuess.includes(k) ? ' drop' : '') + (playing && playing.tag === 'tile' + k ? ' play' : '');
      b.style.setProperty('--e', Math.round(energy[k] * 100) + '%');
      b.innerHTML = `<b>${k}</b><span>${barLabel(cfg, { chop: k, len: 1 }).replace('bars ', 'b')} · ${fmt(cfg.offset + k * cs)}</span><i></i><div class="tags">${tagsFor(k).map((t) => `<em>${t}</em>`).join('')}</div>`;
      b.onclick = () => { selected = k; loopSection({ chop: k, len: 1 }, 'tile' + k); };
      box.appendChild(b);
    }
  }
  function slotRow(label, s, tag) {
    const row = document.createElement('div'); row.className = 'slot';
    row.innerHTML = `<span class="name">${label}</span><label>chop <input type="number" min="0" class="c"></label><label>length <select class="l">${[1, 2, 3, 4, 6, 8].map((n) => `<option value="${n}">${n} chop${n > 1 ? 's' : ''}</option>`).join('')}</select></label>
      <span class="where"></span><button class="quiet use">Use selected</button><button class="quiet play">▶</button>`;
    const c = row.querySelector('.c'), l = row.querySelector('.l'), where = row.querySelector('.where');
    const sync = () => { c.value = s.chop; l.value = s.len; where.textContent = `${barLabel(cfg, s)} · ${fmt(secTime(cfg, s).off)}`; };
    c.onchange = () => { s.chop = Math.max(0, Math.min(nChops() - 1, +c.value | 0)); changed(); }; l.onchange = () => { s.len = +l.value; changed(); };
    row.querySelector('.use').onclick = () => { if (selected >= 0) { s.chop = selected; changed(); } };
    row.querySelector('.play').onclick = () => loopSection(s, tag);
    sync(); return row;
  }
  function changed() { saveLocalConfig(cfg); drawWave(); renderTiles(); renderSlots(); }
  function renderSlots() {
    const drops = $('drops'); drops.innerHTML = ''; cfg.drops.forEach((s, i) => drops.appendChild(slotRow(`Storm ${i + 1}`, s, 'drop' + i)));
    const lv = $('levels'); lv.innerHTML = '';
    cfg.levels.forEach((L, i) => {
      const box = document.createElement('div'); box.className = 'level';
      box.innerHTML = `<h3>${L.name} <span class="muted">${L.element === 'crystal' ? '(new neon black hole, crystals instead of dots)' : i === 0 ? '(starts with one dot)' : '(zoomed out, smaller dots)'}</span></h3>`;
      box.appendChild(slotRow('Loop while catching waves', L.build, 'b' + i));
      const dr = document.createElement('div'); dr.className = 'slot';
      dr.innerHTML = `<span class="name">Storm</span><label><select class="d"><option value="0">Storm 1</option><option value="1">Storm 2</option></select></label>
        <label>after wave <input type="number" min="2" max="12" class="w"></label><label>dots <input type="number" min="10" max="3000" class="n"></label><label>+ per right answer <input type="number" min="0" max="200" class="bn"></label>
        <label>timer (s) <input type="number" min="20" max="600" class="t"></label>`;
      const q = (s) => dr.querySelector(s); q('.d').value = L.drop; q('.w').value = L.wavesToDrop; q('.n').value = L.burst; q('.bn').value = L.bonus; q('.t').value = L.timer;
      q('.d').onchange = () => { L.drop = +q('.d').value; changed(); }; q('.w').onchange = () => { L.wavesToDrop = +q('.w').value; saveLocalConfig(cfg); };
      q('.n').onchange = () => { L.burst = +q('.n').value; saveLocalConfig(cfg); }; q('.bn').onchange = () => { L.bonus = +q('.bn').value; saveLocalConfig(cfg); };
      q('.t').onchange = () => { L.timer = +q('.t').value; saveLocalConfig(cfg); };
      box.appendChild(dr);
      box.appendChild(slotRow('Loop while cleaning up', L.clean, 'c' + i));
      L.decisions.forEach((d, j) => {
        const row = document.createElement('div'); row.className = 'dec';
        row.innerHTML = `<span class="name" style="width:150px;font-weight:700">Decision ${j + 1}</span><label><select class="k">${Object.entries(CHOICES).map(([k, c]) => `<option value="${k}">${c.a} / ${c.b}</option>`).join('')}</select></label>
          <label>right answer <select class="r"></select></label><label>shows after wave <input type="number" min="1" max="12" class="a"></label>`;
        const k = row.querySelector('.k'), r = row.querySelector('.r'), a = row.querySelector('.a');
        const fillR = () => { const c = CHOICES[d.kind]; r.innerHTML = `<option value="a">${c.a}</option><option value="b">${c.b}</option>`; r.value = d.correct; };
        k.value = d.kind; fillR(); a.value = d.afterWave;
        k.onchange = () => { d.kind = k.value; fillR(); saveLocalConfig(cfg); }; r.onchange = () => { d.correct = r.value; saveLocalConfig(cfg); }; a.onchange = () => { d.afterWave = +a.value; saveLocalConfig(cfg); };
        box.appendChild(row);
      });
      lv.appendChild(box);
    });
  }

  // ---------- save ----------
  $('playGame').onclick = async () => { stop(); saveLocalConfig(cfg); await saveSong(file, fileName); location.href = 'index.html'; };
  $('download').onclick = () => { const base = fileName.replace(/\.[^.]+$/, ''); const out = Object.assign({}, cfg, { title: base, audio: base + '.mp3' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' })); a.download = 'track.json'; a.click(); };
  $('reset').onclick = async () => { stop(); await clearSong(); location.reload(); };
  addEventListener('resize', () => buffer && drawWave());

  // Reopen the last song if the game already has one saved.
  // Otherwise open the game's built-in song and setup (track.json), so the current picks show up ready to change.
  loadSong().then(async (s) => {
    if (s && s.blob) return useFile(s.blob, s.name, false);
    try { const r = await fetch('track.json', { cache: 'no-store' }); if (!r.ok) return; const j = await r.json(); if (!j.audio) return;
      const a = await fetch(j.audio); if (!a.ok) return; cfg = Object.assign(clone(DEFAULT), j); delete cfg.audio; delete cfg.notes;
      await useFile(await a.blob(), j.audio, false); $('fileName').textContent += ' (built-in song)'; } catch (e) {}
  });
})();
