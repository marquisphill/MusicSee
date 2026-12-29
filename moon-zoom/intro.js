// The opening: the photo fades in, the camera drifts into the dark side, a yellow dot becomes the word MoonZoom,
// the camera flies through one of its o's, and a second dot opens into the two buttons, under what the app is about.
const YELLOW = '#ffd52e', LINE = .46; // LINE: how thick the letters are, when an o has a radius of 1
// When each part starts and ends, in seconds.
const T = { fade: [0, 1.8], drift: [1, 6.6], dot: [4, 4.7], ring: [4.7, 6], letters: [5, 6.2], grow: [6.7, 10.4], os: [6.7, 9.9], aim: [7.9, 9.8], buttons: 10.5 };
const DARK = [960, 985], MIDDLE = [960, 520]; // the dark side, and where the camera starts, in photo pixels

const clamp = v => Math.min(1, Math.max(0, v)), mix = (a, b, u) => a + (b - a) * u, part = ([a, b], t) => clamp((t - a) / (b - a));
const smooth = u => u * u * (3 - 2 * u), out = u => 1 - (1 - u) ** 3;

// The letters as pen strokes. An o is a ring round 0, so the camera can fly through it. Widths leave out the thickness of the line.
const LETTERS = {
  M: [2.3, 'M0 1V-2.1L1.15 -.2L2.3 -2.1V1'], Z: [1.9, 'M0 -2.1H1.9L0 1H1.9'],
  n: [1.6, 'M0 1V-1M0 -.2A.8 .8 0 0 1 1.6 -.2V1'], m: [2.8, 'M0 1V-1M0 -.3A.7 .7 0 0 1 1.4 -.3V1M1.4 -.3A.7 .7 0 0 1 2.8 -.3V1'],
};
const pens = Object.fromEntries(Object.entries(LETTERS).map(([k, [, d]]) => [k, new Path2D(d)]));
/** Where every letter goes when each half has `count` o's. A part of an o is one that is still growing. `eye` is the o the camera flies through. */
function word(count) {
  const items = [], gap = LINE + .34;
  let x = 0, eye;
  const os = () => { for (let i = 0; i < count; i++) { const size = smooth(clamp(count - i)); items.push({ x: x + size, size }); eye = i ? eye : x + size; x += (2 + gap) * size; } };
  const letter = k => { items.push({ x, pen: pens[k] }); x += LETTERS[k][0] + gap; };
  letter('M'); os(); letter('n'); letter('Z'); os(); letter('m');
  return { items, eye, width: x - gap };
}
const WIDTH = word(2).width + LINE;

function ring(g, x, r, line, hole = 1) {
  g.beginPath(); g.arc(x, 0, r + line / 2, 0, 7); g.closePath();
  const inner = Math.max(0, r - line / 2) * hole;
  if (inner) { g.moveTo(x + inner, 0); g.arc(x, 0, inner, 0, 7); }
  g.fill('evenodd');
}
/** The dot, then the word, with the camera on it. */
function drawWord(g, W, H, t) {
  if (t < T.dot[0] || t > T.grow[1]) return;
  const full = Math.min(W * .58, 600) / WIDTH, small = 5 / (1 + LINE / 2), open = part(T.ring, t);
  const grow = part(T.grow, t), through = Math.hypot(W, H) * .62 / (1 - LINE / 2); // the size at which the hole is wider than the screen
  const size = t < T.ring[0] ? small * out(part(T.dot, t)) * (1 + .12 * Math.sin(t * 9)) : small * (full / small) ** smooth(open) * (through / full) ** (grow ** 2.7);
  const { items, eye, width } = word(2 + 6 * part(T.os, t) ** .9), letters = out(part(T.letters, t));
  const look = mix(eye, width / 2, smooth(part(T.letters, t)) * (1 - smooth(part(T.aim, t))));
  g.save(); g.translate(W / 2, H / 2);
  const halo = (1 - open) * 34; // a soft glow round the dot
  if (halo > 1) { const c = g.createRadialGradient(0, 0, 0, 0, 0, halo); c.addColorStop(0, 'rgba(255,213,46,.55)'); c.addColorStop(1, 'rgba(255,213,46,0)'); g.globalAlpha = part(T.dot, t); g.fillStyle = c; g.fillRect(-halo, -halo, halo * 2, halo * 2); }
  g.scale(size, size); g.translate(eye - look, 0);
  g.fillStyle = g.strokeStyle = YELLOW; g.lineWidth = LINE; g.lineCap = g.lineJoin = 'round';
  g.globalAlpha = 1; ring(g, 0, 1, LINE, smooth(clamp((open - .3) / .5)));
  g.globalAlpha = smooth(part(T.letters, t));
  if (letters) for (const { x, pen, size: s } of items) { // the rest slide out from behind the first o
    if (x === eye) continue;
    const at = (x - eye) * letters;
    if (pen) { g.save(); g.translate(at, 0); g.scale(letters, letters); g.stroke(pen); g.restore(); } else ring(g, at, s * letters, LINE * s * letters);
  }
  g.restore();
}
function moveMoon(img, W, H, t) {
  const from = Math.max(W / 1920, H / 1280 * .55), u = smooth(part(T.drift, t)), rush = part(T.grow, t) ** 3;
  const s = from * Math.exp(1.1 * u + .035 * t + 1.6 * rush), x = mix(MIDDLE[0], DARK[0], u), y = mix(MIDDLE[1], DARK[1], u);
  img.style.transform = `translate(${W / 2 - x * s}px,${H / 2 - y * s}px) scale(${s})`;
  img.style.opacity = smooth(part(T.fade, t)) * (1 - .6 * rush);
}

/**
 * Play the opening over the page. `ready` settles when the app has loaded. `still` skips straight to the buttons, for people who ask for less motion.
 * Resolves to 'zoom' or 'scenes' once the opening is out of the way.
 */
export function playIntro({ ready, still }) {
  const box = document.getElementById('intro'), $ = s => box.querySelector(s), pitch = box.querySelector('.pitch'), link = box.querySelector('.about-link'), about = box.querySelector('dialog'), canvas = $('canvas'), g = canvas.getContext('2d'), skip = $('.skip'), buttons = [...box.querySelectorAll('.choose button')];
  const player = document.getElementById('player');
  let t = still ? T.buttons : 0, last = 0, chosen = false;
  player.inert = true;
  function choose(quick) {
    if (chosen) return;
    chosen = true;
    const typed = document.activeElement === skip, choices = $('.choose');
    choices.hidden = pitch.hidden = link.hidden = false; skip.hidden = true;
    const c = choices.getBoundingClientRect();
    for (const b of buttons) { const r = b.getBoundingClientRect(); b.style.setProperty('--away', `${c.left + c.width / 2 - r.left - r.width / 2}px`); b.style.setProperty('--cut', `${(r.width - r.height) / 2}px`); }
    for (const e of [choices, pitch, link]) e.classList.add(quick ? 'quick' : 'open');
    if (typed) buttons[0].focus();
  }
  function frame(now) {
    if (box.hidden) return;
    t += Math.min(.05, last ? (now - last) / 1000 : 0); last = now;
    const W = box.clientWidth, H = box.clientHeight, d = Math.min(2, devicePixelRatio || 1);
    if (canvas.width !== Math.round(W * d) || canvas.height !== Math.round(H * d)) { canvas.width = Math.round(W * d); canvas.height = Math.round(H * d); }
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H);
    moveMoon($('img'), W, H, t);
    if (!chosen) drawWord(g, W, H, t);
    if (t >= T.buttons) { choose(still); return; }
    requestAnimationFrame(frame);
  }
  const resize = () => { if (t >= T.buttons) requestAnimationFrame(frame); }; // the film is over, so redraw the last picture
  const jump = () => { if (!chosen) { t = T.buttons; choose(true); } };
  const key = e => { if (e.key === 'Escape') jump(); };
  addEventListener('resize', resize); addEventListener('keydown', key); box.onclick = jump;
  $('img').decode().catch(() => {}).then(() => requestAnimationFrame(frame)); // don't spend the fade on a photo that isn't here yet
  link.onclick = () => { about.showModal(); about.scrollTop = 0; };
  about.onclick = e => { e.stopPropagation(); if (e.target === about || e.target.closest('.done')) about.close(); }; // the dark part around it counts as the pop-up itself
  about.querySelector('.start').onclick = () => { about.close(); buttons[0].click(); };
  return new Promise(done => {
    for (const b of buttons) b.onclick = async e => {
      e.stopPropagation(); b.setAttribute('aria-busy', 'true');
      await ready;
      removeEventListener('resize', resize); removeEventListener('keydown', key);
      player.inert = false; box.classList.add('leave');
      setTimeout(() => { box.hidden = true; }, still ? 0 : 500);
      done(b.dataset.go);
    };
  });
}
