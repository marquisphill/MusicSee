// The trash game: things float around with no gravity, and people flick or drag them into a bag on the Moon.
import { still, wobble } from './gloop.js?v=5bb89295';

const CRUISE = 26, THROWN = 110, FASTEST = 1700; // pixels a second: drifting, still counts as thrown, and the top speed
/**
 * box: the element the game is played in. picture(object): its drawing. spot(): where the bag stands, [x, y] of the middle of its bottom. caught(list): something went into the bag.
 * Returns start(list), which deals the objects a few at a time, tie(), which closes the bag and resolves with what is in it, and stop().
 */
export function makeGame(box, { picture, spot, caught }) {
  const field = box.querySelector('.space'), bag = box.querySelector('.bag');
  let waiting = [], floats = [], inside = [], raf = 0, last = 0, W = 0, H = 0, R = 0, half = 0, wall = {}, mouth = [0, 0], playing = false;

  function measure() {
    const r = box.getBoundingClientRect(), wide = r.width >= 640 && r.height >= 460;
    W = r.width; H = r.height; R = H < 460 ? 27 : wide ? 42 : 34; half = H < 460 ? 46 : wide ? 78 : 62;
    wall = { x0: R, x1: W - R, y0: 62 + R, y1: H - (H < 460 ? 58 : 100) - R };
    const [x, y] = spot(), bx = Math.min(W - half - 8, Math.max(half + 8, x)), by = Math.min(wall.y1 + R - 4, Math.max(wall.y0 + half * 2, y));
    bag.style.width = `${half * 2}px`; bag.style.left = `${bx - half}px`; bag.style.top = `${by - half * 2.16}px`;
    mouth = [bx, by - half];
    for (const f of floats) { f.node.style.width = f.node.style.height = `${R * 2}px`; f.x = Math.min(wall.x1, Math.max(wall.x0, f.x)); f.y = Math.min(wall.y1, Math.max(wall.y0, f.y)); place(f); }
  }
  const place = f => { f.node.style.transform = `translate(${(f.x - R).toFixed(1)}px,${(f.y - R).toFixed(1)}px) rotate(${f.turn.toFixed(1)}deg)`; };
  const away = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  /** One more object floats in: from a side, or already there at the start. */
  function enter(first) {
    const o = waiting.pop();
    if (!o) return;
    const node = document.createElement('button'), a = Math.random() * 2 * Math.PI, drift = still() ? 0 : CRUISE;
    let x, y;
    for (let i = 0; i < 40; i++) { // somewhere free
      x = wall.x0 + Math.random() * (wall.x1 - wall.x0); y = wall.y0 + Math.random() * (wall.y1 - wall.y0);
      if (away([x, y], mouth) > half + R * 1.6 && floats.every(f => away([f.x, f.y], [x, y]) > R * 2.1)) break;
    }
    const side = x < W / 2 ? -1 : 1, f = { o, node, x, y, vx: Math.cos(a) * drift, vy: Math.sin(a) * drift, turn: still() ? 0 : Math.random() * 40 - 20, spin: still() ? 0 : Math.random() * 24 - 12, thrown: false, held: null };
    if (!first && !still()) { x = side < 0 ? -R : W + R; f.x = x; f.vx = -side * 70; f.vy *= .5; }
    node.className = 'float'; node.setAttribute('aria-label', `Throw away ${o.name}`); node.append(picture(o).cloneNode(true));
    node.style.width = node.style.height = `${R * 2}px`;
    node.onpointerdown = e => { if (e.button || f.held || !playing) return; e.preventDefault(); node.setPointerCapture(e.pointerId); f.held = { dx: f.x - e.clientX, dy: f.y - e.clientY, trail: [[e.timeStamp, e.clientX, e.clientY]] }; f.vx = f.vy = 0; node.classList.add('held'); };
    node.onpointermove = e => {
      if (!f.held) return;
      f.x = e.clientX + f.held.dx; f.y = e.clientY + f.held.dy;
      f.held.trail.push([e.timeStamp, e.clientX, e.clientY]);
      while (f.held.trail.length > 2 && e.timeStamp - f.held.trail[0][0] > 90) f.held.trail.shift();
      place(f);
      if (away([f.x, f.y], mouth) < half * .62) swallow(f);
    };
    const drop = e => {
      if (!f.held) return;
      const [t, x, y] = f.held.trail[0], dt = Math.max(16, e.timeStamp - t) / 1000, v = Math.hypot(e.clientX - x, e.clientY - y) / dt, k = v > FASTEST ? FASTEST / v : 1;
      f.held = null; node.classList.remove('held');
      if (e.type === 'pointerup' && dt < .2) { f.vx = (e.clientX - x) / dt * k; f.vy = (e.clientY - y) / dt * k; f.thrown = v > THROWN; f.spin = still() ? 0 : Math.max(-260, Math.min(260, f.vx * .3)); }
      if (away([f.x, f.y], mouth) < half + R * .4) swallow(f);
    };
    node.onpointerup = drop; node.onpointercancel = node.onlostpointercapture = drop;
    node.onclick = e => { if (!e.detail && playing) { const next = floats[floats.indexOf(f) + 1] ?? floats[0]; swallow(f); if (next !== f) next.node.focus(); } }; // from the keyboard
    floats.push(f); field.append(node); place(f);
    if (first && !still()) node.animate({ opacity: [0, 1], scale: ['.2', '1'] }, { duration: 500, delay: floats.length * 40, fill: 'backwards', easing: 'cubic-bezier(.3,1.5,.5,1)' });
  }
  function swallow(f) {
    if (!floats.includes(f)) return;
    floats = floats.filter(x => x !== f); inside.push(f.o); f.held = null; f.node.inert = true;
    const top = [mouth[0], mouth[1] - half * .72], gone = () => f.node.remove();
    if (still()) gone();
    else f.node.animate([{ transform: f.node.style.transform }, { transform: `translate(${top[0] - R}px,${top[1] - R * 1.5}px) rotate(${f.turn + 60}deg) scale(.8)`, offset: .55 }, { transform: `translate(${top[0] - R}px,${top[1] + R * .2}px) rotate(${f.turn + 110}deg) scale(.1)` }], { duration: 300, easing: 'ease-in', fill: 'forwards' }).finished.then(gone, gone);
    bag.style.scale = 1 + Math.min(.22, inside.length * .012);
    jiggle(); caught(inside);
    setTimeout(() => { if (playing) enter(); }, 500);
  }
  /** The bag gives like jelly, and settles. */
  function jiggle() {
    if (still()) return;
    const b = bag.firstElementChild; b.getAnimations().forEach(a => a.cancel());
    b.animate([[1, 1, 0], [1.2, .8, -3], [.86, 1.16, 4], [1.12, .9, -3], [.95, 1.06, 2], [1.02, .98, -1], [1, 1, 0]].map(([x, y, r]) => ({ transform: `rotate(${r}deg) scale(${x},${y})` })), { duration: 760, delay: 190, easing: 'ease-out' });
  }
  function tick(now) {
    const dt = Math.min(.033, Math.max(0, (now - last) / 1000)); last = now;
    for (const f of [...floats]) {
      if (f.held) continue;
      const v = Math.hypot(f.vx, f.vy);
      if (f.thrown) { // a throw that is nearly on target bends towards the bag
        const to = Math.atan2(mouth[1] - f.y, mouth[0] - f.x), at = Math.atan2(f.vy, f.vx), off = Math.atan2(Math.sin(to - at), Math.cos(to - at));
        if (Math.abs(off) < .5) { const a = at + Math.sign(off) * Math.min(Math.abs(off), 2.4 * dt); f.vx = Math.cos(a) * v; f.vy = Math.sin(a) * v; }
        if (v < THROWN) f.thrown = false;
      }
      if (v > CRUISE) { const k = Math.max(CRUISE / v, Math.exp(-(f.thrown ? .3 : 1.1) * dt)); f.vx *= k; f.vy *= k; }
      f.spin *= Math.exp(-.25 * dt); f.x += f.vx * dt; f.y += f.vy * dt; f.turn += f.spin * dt;
      if (f.x < wall.x0 && f.vx < 0 || f.x > wall.x1 && f.vx > 0) f.vx *= -.86;
      if (f.y < wall.y0 && f.vy < 0 || f.y > wall.y1 && f.vy > 0) f.vy *= -.86;
      const dx = f.x - mouth[0], dy = f.y - mouth[1], d = Math.hypot(dx, dy) || 1;
      if (f.thrown && d < half + R * .3) { swallow(f); continue; }
      if (!f.thrown && d < half + R * .9) { const out = f.vx * dx / d + f.vy * dy / d; if (out < 0) { f.vx -= 2 * out * dx / d; f.vy -= 2 * out * dy / d; } f.x += dx / d * 30 * dt; f.y += dy / d * 30 * dt; } // nothing drifts in by itself
    }
    for (let i = 0; i < floats.length; i++) for (let j = 0; j < i; j++) bump(floats[i], floats[j]);
    floats.forEach(place);
    raf = requestAnimationFrame(tick);
  }
  /** Two things knock each other away. Something that was thrown is much harder to stop. */
  function bump(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, near = R * 1.8;
    if (d >= near) return;
    const heavy = f => f.held ? 1e6 : f.thrown ? 12 : 1, ma = heavy(a), mb = heavy(b), nx = dx / d, ny = dy / d, hit = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny, over = near - d;
    if (!a.held) { a.x -= nx * over * mb / (ma + mb); a.y -= ny * over * mb / (ma + mb); }
    if (!b.held) { b.x += nx * over * ma / (ma + mb); b.y += ny * over * ma / (ma + mb); }
    if (hit <= 0) return;
    const push = 1.85 * hit / (ma + mb);
    a.vx -= push * mb * nx; a.vy -= push * mb * ny; b.vx += push * ma * nx; b.vy += push * ma * ny;
    if (!still()) { a.spin += hit * .1; b.spin -= hit * .1; }
  }
  const resized = new ResizeObserver(() => { if (playing && box.clientWidth) measure(); });
  function stop() { playing = false; cancelAnimationFrame(raf); resized.disconnect(); for (const f of floats) f.held = null; floats = []; field.replaceChildren(); }
  return {
    start(list) {
      stop(); waiting = [...list]; inside = []; playing = true; bag.classList.remove('tied'); bag.style.scale = 1; caught(inside);
      measure(); resized.observe(box);
      for (let i = Math.round(Math.min(18, Math.max(8, W * (H - 160) / 21000))); i--;) enter(true);
      last = performance.now(); raf = requestAnimationFrame(tick);
    },
    async tie() {
      playing = false; bag.classList.add('tied'); wobble(bag.firstElementChild);
      if (!still()) await Promise.all([new Promise(r => setTimeout(r, 750)), ...floats.map(f => f.node.animate({ opacity: [1, 0] }, { duration: 300, fill: 'forwards' }).finished.catch(() => {}))]);
      return inside;
    },
    stop,
  };
}
