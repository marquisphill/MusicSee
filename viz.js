// Arp visual: draws each arp note the moment it sounds, synced to the audio clock.
// Data comes from visuals_<ID>.js (note times found by analysing that sound file).
// First half of the loop: one arp. Second half: two arps rolling through each other.
// Used in two places: the main player (when that sound is playing) and the Sections modules below it.
(() => {
  const COLORS = ["#e8a24a", "#5b8def"];
  const RANGES = [[58, 86], [79, 110]]; // MIDI range each arp is drawn across (they overlap so they cross)
  const PAD = 18;

  // A canvas that keeps its pixel size in step with its box.
  function surface(cv) {
    const s = { cv, g: cv.getContext("2d"), W: 0, H: 0 };
    const size = () => {
      const r = cv.getBoundingClientRect();
      const d = window.devicePixelRatio || 1;
      s.W = r.width; s.H = r.height;
      cv.width = Math.round(s.W * d); cv.height = Math.round(s.H * d);
      s.g.setTransform(d, 0, 0, d, 0, 0);
    };
    s.ro = new ResizeObserver(size);
    s.ro.observe(cv);
    return s;
  }

  // pos = seconds into the loop, or null when not playing (draws the whole pattern faintly).
  function draw(s, data, pos) {
    const { g, W, H } = s;
    if (!W) return;
    const len = data.loop, half = data.half;
    const idle = pos == null;
    const at = idle ? len : pos;
    const now = performance.now() / 1000;
    const xOf = (t) => PAD + (t / len) * (W - 2 * PAD);
    const yOf = (m, k, t) => {
      const [lo, hi] = RANGES[k];
      const f = (Math.min(hi, Math.max(lo, m)) - lo) / (hi - lo);
      const roll = idle ? 0 : Math.sin(t * 9 + now * 2.2 + k * Math.PI) * 6; // gentle roll while playing
      return H - PAD - f * (H - 2 * PAD) + roll;
    };
    const second = !idle && pos >= half;

    g.clearRect(0, 0, W, H);
    g.fillStyle = second ? "rgba(91,141,239,0.10)" : "rgba(91,141,239,0.04)";
    g.fillRect(xOf(half), 0, W - xOf(half), H);
    for (let b = 0; b <= 16; b++) {
      const x = xOf((b / 16) * len);
      g.strokeStyle = b % 4 === 0 ? "rgba(255,255,255,0.18)" : "rgba(255,255,255,0.06)";
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke();
    }

    data.arps.forEach((notes, k) => {
      const played = notes.filter((n) => n.t <= at);
      if (!played.length) return;
      const col = COLORS[k];
      g.save();
      g.strokeStyle = col;
      g.lineWidth = 2.5;
      g.shadowColor = col;
      g.shadowBlur = idle ? 0 : 14;
      g.globalAlpha = idle ? 0.35 : 0.85;
      g.beginPath();
      played.forEach((n, i) => {
        const x = xOf(n.t), y = yOf(n.m, k, n.t);
        i ? g.lineTo(x, y) : g.moveTo(x, y);
      });
      g.stroke();
      g.restore();

      played.forEach((n) => {
        const age = at - n.t;
        const x = xOf(n.t), y = yOf(n.m, k, n.t);
        const r = 3 + n.v * 5;
        g.fillStyle = col;
        g.globalAlpha = idle ? 0.4 : 0.9;
        g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
        if (!idle && age < 0.35) { // burst on the hit
          const p = age / 0.35;
          g.globalAlpha = 1 - p;
          g.strokeStyle = col;
          g.lineWidth = 3;
          g.beginPath(); g.arc(x, y, r + 6 + p * 34, 0, Math.PI * 2); g.stroke();
          g.globalAlpha = (1 - p) * 0.5;
          g.beginPath(); g.arc(x, y, r * (2.4 - p), 0, Math.PI * 2); g.fill();
        }
      });
      g.globalAlpha = 1;
    });

    if (!idle) {
      const px = xOf(pos);
      g.strokeStyle = "rgba(255,255,255,0.7)";
      g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(px, 0); g.lineTo(px, H); g.stroke();
    }
  }
  const label = (data, pos) =>
    pos == null ? "Press play to watch it in time"
      : pos >= data.half ? "Bars 3–4 · two arps rolling through each other"
      : "Bars 1–2 · one arp";

  // ---------- main player ----------
  const mainWrap = document.getElementById("viz");
  const main = surface(document.getElementById("vizCanvas"));
  const mainLabel = document.getElementById("vizLabel");

  // ---------- Sections modules ----------
  const nodes = window.STORY.nodes;
  const list = document.getElementById("sectionList");
  const modules = Object.keys(window.VISUALS || {}).sort().map((id) => {
    const n = nodes[id];
    const el = document.createElement("article");
    el.className = "module";
    el.innerHTML = `
      <div class="modhead">
        <div class="where"><div class="scene"></div><div class="meta"></div></div>
        <button class="ghost playbtn">▶ Play</button>
      </div>
      <div class="viz"><canvas></canvas><div class="vizlabel"></div></div>`;
    el.querySelector(".scene").textContent = n ? n.scene : id;
    el.querySelector(".meta").textContent = n ? `${id} · bars ${n.bars}` : id;
    el.querySelector(".playbtn").onclick = () => window.MS.soloToggle(id);
    list.appendChild(el);
    return { id, el, s: surface(el.querySelector("canvas")), btn: el.querySelector(".playbtn"), lab: el.querySelector(".vizlabel") };
  });

  function frame() {
    requestAnimationFrame(frame);
    const pb = window.MS && window.MS.playback();
    const data = pb && window.VISUALS && window.VISUALS[pb.id];
    mainWrap.hidden = !data;
    if (data) { draw(main, data, pb.pos); mainLabel.textContent = label(data, pb.pos); }

    const so = window.MS && window.MS.solo();
    modules.forEach((m) => {
      const on = !!so && so.id === m.id;
      const pos = on ? so.pos : null;
      const d = window.VISUALS[m.id];
      draw(m.s, d, pos);
      m.lab.textContent = label(d, pos);
      m.btn.textContent = on ? "■ Stop" : "▶ Play";
      m.el.classList.toggle("on", on);
    });
  }
  requestAnimationFrame(frame);
})();
