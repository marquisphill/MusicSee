// Arp visual: draws each arp note the moment it sounds, synced to the audio clock.
// Data comes from visuals_<ID>.js (note times found by analysing that sound file).
// First half of the loop: one arp. Second half: two arps rolling through each other.
(() => {
  const wrap = document.getElementById("viz");
  const cv = document.getElementById("vizCanvas");
  const g = cv.getContext("2d");
  const COLORS = ["#e8a24a", "#5b8def"];
  const RANGES = [[58, 86], [79, 110]]; // MIDI range each arp is drawn across (they overlap so they cross)
  let W = 0, H = 0;

  const size = () => {
    const r = cv.getBoundingClientRect();
    const d = window.devicePixelRatio || 1;
    W = r.width; H = r.height;
    cv.width = Math.round(W * d); cv.height = Math.round(H * d);
    g.setTransform(d, 0, 0, d, 0, 0);
  };
  const ro = new ResizeObserver(size);
  ro.observe(cv);

  const PAD = 18;
  const xOf = (t, len) => PAD + (t / len) * (W - 2 * PAD);
  const yOf = (m, k, t, now) => {
    const [lo, hi] = RANGES[k];
    const f = (Math.min(hi, Math.max(lo, m)) - lo) / (hi - lo);
    // a gentle roll so the lines keep moving
    const roll = Math.sin(t * 9 + now * 2.2 + k * Math.PI) * 6;
    return H - PAD - f * (H - 2 * PAD) + roll;
  };

  function frame() {
    requestAnimationFrame(frame);
    const pb = window.MS && window.MS.playback();
    const data = pb && window.VISUALS && window.VISUALS[pb.id];
    wrap.hidden = !data;
    if (!data || !W) return;
    const { pos, len } = pb;
    const now = performance.now() / 1000;
    const half = data.half;
    const second = pos >= half;

    g.clearRect(0, 0, W, H);
    // second-half zone and beat grid
    g.fillStyle = second ? "rgba(91,141,239,0.10)" : "rgba(91,141,239,0.04)";
    g.fillRect(xOf(half, len), 0, W - xOf(half, len), H);
    for (let b = 0; b <= 16; b++) {
      const x = xOf((b / 16) * len, len);
      g.strokeStyle = b % 4 === 0 ? "rgba(255,255,255,0.18)" : "rgba(255,255,255,0.06)";
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke();
    }

    data.arps.forEach((notes, k) => {
      const played = notes.filter((n) => n.t <= pos);
      if (!played.length) return;
      const col = COLORS[k];
      // the arp line, drawn as far as the music has got
      g.save();
      g.strokeStyle = col;
      g.lineWidth = 2.5;
      g.shadowColor = col;
      g.shadowBlur = 14;
      g.globalAlpha = 0.85;
      g.beginPath();
      played.forEach((n, i) => {
        const x = xOf(n.t, len), y = yOf(n.m, k, n.t, now);
        i ? g.lineTo(x, y) : g.moveTo(x, y);
      });
      g.stroke();
      g.restore();

      played.forEach((n) => {
        const age = pos - n.t;
        const x = xOf(n.t, len), y = yOf(n.m, k, n.t, now);
        const r = 3 + n.v * 5;
        g.fillStyle = col;
        g.globalAlpha = 0.9;
        g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
        if (age < 0.35) { // burst on the hit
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

    // playhead
    const px = xOf(pos, len);
    g.strokeStyle = "rgba(255,255,255,0.7)";
    g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(px, 0); g.lineTo(px, H); g.stroke();

    document.getElementById("vizLabel").textContent = second
      ? "Bars 3–4 · two arps rolling through each other"
      : "Bars 1–2 · one arp";
  }
  requestAnimationFrame(frame);
})();
