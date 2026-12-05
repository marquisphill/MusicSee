// Born in Town click-through prototype.
// Each step plays its sound file (sounds/<ID>.mp3), looped on a 4-bar grid at 175 BPM.
// When you pick a choice, the current loop plays to its end and the next sound starts
// exactly on the loop boundary, so the beat is never cut off.
(() => {
  const BPM = 175;
  const BAR = (60 / BPM) * 4; // seconds per bar
  const { start, nodes } = window.STORY;
  const $ = (id) => document.getElementById(id);

  let ctx = null, master = null, muted = false;
  let current = null;  // {src, id, t0, len}: the loop that is playing now
  let pending = null;  // a change waiting for the loop boundary
  let routePlayer = null;
  const buffers = {};
  let history = [start];
  const cur = () => history[history.length - 1];
  // Lets the visuals read where the current loop is, on the audio clock.
  let solo = null; // {id, src, t0, len}: a section module playing on its own
  const posOf = (p) => {
    const el = ctx.currentTime - p.t0;
    return el < 0 ? null : { id: p.id, pos: el % p.len, len: p.len };
  };
  window.MS = {
    playback() { return ctx && current && !routePlayer ? posOf(current) : null; },
    solo() { return ctx && solo ? posOf(solo) : null; },
    // Play/stop one section on its own (the modules under the main player).
    async soloToggle(id) {
      ensureAudio();
      ctx.resume();
      const was = solo && solo.id;
      soloStop();
      if (was === id) { resumeMain(); return; }
      stopRoute(); cancelPending(); stopCurrentNow();
      const buf = await load(id);
      if (!buf) return;
      const at = ctx.currentTime + 0.02;
      solo = { id, src: makeLoop(buf, at), t0: at, len: loopLen(buf) };
    },
  };
  function soloStop() {
    if (!solo) return;
    try { solo.src.stop(); } catch (_) {}
    solo = null;
  }
  function resumeMain() {
    if (!$("game").hidden) changeTo(history.slice(), { immediate: true });
  }

  // ---------- audio ----------
  function ensureAudio() {
    if (ctx) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.connect(ctx.destination);
  }
  function load(id) {
    if (!id) return Promise.resolve(null);
    if (!buffers[id]) {
      buffers[id] = fetch(`sounds/${id}.mp3`)
        .then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
        .then((b) => ctx.decodeAudioData(b))
        .catch((e) => { console.warn("sound failed", id, e); return null; });
    }
    return buffers[id];
  }
  // Loop length: files are 4 bars (some exported as 8). Snap to whole 4-bar blocks, ignoring tails.
  function loopLen(buf) {
    const blocks = Math.max(1, Math.floor(buf.duration / (BAR * 4) + 0.08));
    return Math.min(buf.duration, blocks * 4 * BAR);
  }
  function makeLoop(buf, at, offset = 0) {
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.loopStart = 0;
    src.loopEnd = loopLen(buf);
    src.connect(master);
    src.start(at, offset);
    return src;
  }
  // When the current loop next reaches its end (back to its downbeat).
  function nextBoundary() {
    const now = ctx.currentTime + 0.03; // small safety margin for scheduling
    const k = Math.ceil((now - current.t0) / current.len);
    return current.t0 + Math.max(1, k) * current.len;
  }
  function stopCurrentNow() {
    if (current) { try { current.src.stop(); } catch (_) {} current = null; }
  }

  // ---------- moving between steps ----------
  // All navigation (choices, Back, jumping back, Restart) goes through here.
  async function changeTo(newHistory, { immediate = false } = {}) {
    soloStop();
    stopRoute();
    cancelPending();
    const id = nodes[newHistory[newHistory.length - 1]].sound;
    const buf = await load(id);

    // Nothing playing (start, or a step with no sound yet): switch right away.
    if (immediate || !current) {
      stopCurrentNow();
      history = newHistory;
      render();
      if (buf) {
        const at = ctx.currentTime + 0.02;
        current = { src: makeLoop(buf, at), id, t0: at, len: loopLen(buf) };
      }
      return;
    }

    // Let the current loop finish, then start the next sound right on the boundary.
    const at = nextBoundary();
    const p = { at, from: ctx.currentTime, src: null, timer: null, raf: null };
    current.src.stop(at);
    if (buf) p.src = makeLoop(buf, at);
    pending = p;
    showPending(newHistory);
    const tick = () => {
      if (pending !== p) return;
      const f = Math.min(1, (ctx.currentTime - p.from) / (p.at - p.from));
      $("fill").style.width = (f * 100).toFixed(1) + "%";
      p.raf = requestAnimationFrame(tick);
    };
    tick();
    p.timer = setTimeout(() => {
      if (pending !== p) return;
      cancelAnimationFrame(p.raf);
      pending = null;
      current = p.src ? { src: p.src, id, t0: at, len: loopLen(buf) } : null;
      history = newHistory;
      render();
    }, Math.max(0, (at - ctx.currentTime) * 1000));
  }
  // Called when the player changes their mind before the boundary: keep the current loop going.
  function cancelPending() {
    if (!pending) return;
    clearTimeout(pending.timer);
    cancelAnimationFrame(pending.raf);
    if (pending.src) { try { pending.src.stop(); } catch (_) {} }
    if (current) {
      // The old loop was told to stop at the boundary; replace it at the same position.
      const old = current;
      const now = ctx.currentTime + 0.02;
      const offset = ((now - old.t0) % old.len + old.len) % old.len;
      try { old.src.stop(now); } catch (_) {}
      current = { src: makeLoop(old.src.buffer, now, offset), id: old.id, t0: now - offset, len: old.len };
    }
    pending = null;
    $("pending").hidden = true;
    document.querySelectorAll(".choice").forEach((b) => b.classList.remove("chosen"));
  }

  // ---------- play the whole route ----------
  function stopRoute() {
    if (!routePlayer) return;
    routePlayer.sources.forEach((s) => { try { s.stop(); } catch (_) {} });
    clearTimeout(routePlayer.timer);
    routePlayer = null;
    $("playRouteBtn").textContent = "▶ Play my song so far";
    document.querySelectorAll("#routeList li").forEach((li) => li.classList.remove("playing"));
  }
  async function playRoute() {
    soloStop();
    if (routePlayer) { stopRoute(); changeTo(history.slice(), { immediate: true }); return; }
    cancelPending();
    stopCurrentNow();
    const bufs = await Promise.all(history.map((h) => load(nodes[h].sound)));
    let t = ctx.currentTime + 0.1;
    const t0 = t, sources = [], marks = [];
    bufs.forEach((buf) => {
      const len = buf ? loopLen(buf) : 4 * BAR; // missing sound = 4 bars of silence
      if (buf) {
        const s = ctx.createBufferSource();
        s.buffer = buf;
        s.connect(master);
        s.start(t, 0, len);
        sources.push(s);
      }
      marks.push(t - t0);
      t += len;
    });
    const total = t - t0;
    routePlayer = { sources, timer: null };
    $("playRouteBtn").textContent = "■ Stop";
    const items = document.querySelectorAll("#routeList li");
    const tick = () => {
      if (!routePlayer) return;
      const el = ctx.currentTime - t0;
      if (el >= total) { stopRoute(); return; }
      let k = 0;
      marks.forEach((m, i) => { if (el >= m) k = i; });
      items.forEach((li, i) => li.classList.toggle("playing", i === k));
      routePlayer.timer = setTimeout(tick, 100);
    };
    tick();
  }

  // ---------- UI ----------
  function showPending(newHistory) {
    const target = newHistory[newHistory.length - 1];
    const back = newHistory.length <= history.length;
    $("pendingText").textContent = back
      ? `Going back to ${target} when this loop ends…`
      : `${target} comes in when this loop ends…`;
    $("fill").style.width = "0%";
    $("pending").hidden = false;
    document.querySelectorAll(".choice").forEach((b) => b.classList.toggle("chosen", b.dataset.to === target));
  }

  function render() {
    const n = nodes[cur()];
    $("pending").hidden = true;
    $("sceneName").textContent = n.scene;
    $("meta").textContent = `${n.id} · bars ${n.bars}`;
    $("picked").textContent = n.picked;
    $("prompt").textContent = n.prompt;
    $("backBtn").disabled = history.length < 2;

    const box = $("choices");
    box.innerHTML = "";
    n.choices.forEach((c) => {
      const b = document.createElement("button");
      b.className = "choice" + (n.kind !== "choice" ? " next" : "");
      b.dataset.to = c.to;
      b.textContent = c.label;
      if (n.kind === "choice") {
        const tag = document.createElement("span");
        tag.className = "id";
        tag.textContent = `♪ ${c.to}`;
        b.appendChild(tag);
      }
      b.onclick = () => go(c.to);
      box.appendChild(b);
    });

    const ns = $("nosound");
    ns.hidden = !!n.sound;
    ns.textContent = n.sound ? "" : `No sound file yet for ${n.id}. Add sounds/${n.id}.mp3 to hear it.`;

    const list = $("routeList");
    list.innerHTML = "";
    history.forEach((h, i) => {
      const li = document.createElement("li");
      const code = document.createElement("code");
      code.textContent = h;
      li.append(code, " ", nodes[h].picked);
      if (i === history.length - 1) li.classList.add("cur");
      li.onclick = () => { if (i < history.length - 1) changeTo(history.slice(0, i + 1)); };
      list.appendChild(li);
    });

    // Preload the next sounds so each one is ready on the boundary.
    n.choices.forEach((c) => load(nodes[c.to].sound));
  }
  function go(id) { changeTo([...history, id]); }

  $("startBtn").onclick = () => {
    ensureAudio();
    ctx.resume();
    $("intro").hidden = true;
    $("game").hidden = false;
    // Optional: open straight at a step with a link like #S05-C00
    const m = location.hash.match(/^#(S\d\d)-(C\d\d)$/i);
    const jump = m && `${m[1].toUpperCase()}_${m[2].toUpperCase()}`;
    changeTo([nodes[jump] ? jump : start], { immediate: true });
  };
  $("backBtn").onclick = () => { if (history.length > 1) changeTo(history.slice(0, -1)); };
  $("restartBtn").onclick = () => changeTo([start], { immediate: true });
  $("playRouteBtn").onclick = playRoute;
  $("muteBtn").onclick = () => {
    muted = !muted;
    master.gain.value = muted ? 0 : 1;
    $("muteBtn").textContent = muted ? "🔇" : "🔊";
  };
  document.addEventListener("keydown", (e) => {
    if ($("game").hidden) return;
    if (e.key === "Backspace" || e.key === "ArrowLeft") { e.preventDefault(); $("backBtn").click(); }
    const k = parseInt(e.key, 10);
    const c = nodes[cur()].choices[k - 1];
    if (c) go(c.to);
  });
})();
