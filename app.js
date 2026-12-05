// Born in Town click-through prototype.
// Each step plays its sound file (sounds/<ID>.mp3), looped on a 4-bar grid at 175 BPM.
(() => {
  const BPM = 175;
  const BAR = (60 / BPM) * 4; // seconds per bar
  const { start, nodes } = window.STORY;
  const $ = (id) => document.getElementById(id);

  let ctx = null, master = null, current = null, muted = false;
  let routePlayer = null; // {sources, timer}
  const buffers = {};
  let history = [start]; // node ids visited, last = current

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
  function stopCurrent(fade = 0.08) {
    if (!current) return;
    const { src, gain } = current;
    const t = ctx.currentTime;
    gain.gain.setValueAtTime(gain.gain.value, t);
    gain.gain.linearRampToValueAtTime(0, t + fade);
    src.stop(t + fade + 0.02);
    current = null;
  }
  async function playLoop(id) {
    stopRoute();
    stopCurrent();
    if (!id) return;
    const buf = await load(id);
    if (!buf || nodes[cur()].sound !== id) return; // user moved on while loading
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    src.buffer = buf;
    src.loop = true;
    src.loopStart = 0;
    src.loopEnd = loopLen(buf);
    src.connect(gain).connect(master);
    src.start();
    current = { src, gain, id };
  }
  function stopRoute() {
    if (!routePlayer) return;
    routePlayer.sources.forEach((s) => { try { s.stop(); } catch (_) {} });
    clearTimeout(routePlayer.timer);
    routePlayer = null;
    $("playRouteBtn").textContent = "▶ Play my song so far";
    document.querySelectorAll("#routeList li").forEach((li) => li.classList.remove("playing"));
  }
  async function playRoute() {
    if (routePlayer) { stopRoute(); playLoop(nodes[cur()].sound); return; }
    stopCurrent();
    const ids = history.map((h) => nodes[h].sound);
    const bufs = await Promise.all(ids.map(load));
    let t = ctx.currentTime + 0.1;
    const t0 = t;
    const sources = [], marks = [];
    bufs.forEach((buf, i) => {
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
  const cur = () => history[history.length - 1];

  function render() {
    const n = nodes[cur()];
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
      li.innerHTML = `<code>${h}</code> ${nodes[h].picked}`;
      if (i === history.length - 1) li.classList.add("cur");
      li.onclick = () => { history = history.slice(0, i + 1); show(); };
      list.appendChild(li);
    });

    // Preload the next sounds so clicks feel instant.
    n.choices.forEach((c) => load(nodes[c.to].sound));
  }
  function show() { render(); playLoop(nodes[cur()].sound); }
  function go(id) { history.push(id); show(); }

  $("startBtn").onclick = () => {
    ensureAudio();
    ctx.resume();
    $("intro").hidden = true;
    $("game").hidden = false;
    show();
  };
  $("backBtn").onclick = () => { if (history.length > 1) { history.pop(); show(); } };
  $("restartBtn").onclick = () => { history = [start]; show(); };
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
