// The zoom: starts on the whole Moon and glides through all 41 views in one frame that never changes size.
import { makeCamera, moonShapes, moonLabels, frameOnMoon, drawFrame, drawBeside, caption, el } from './render.js?v=62b0b6d7';

const $ = id => document.getElementById(id);
let push = 0; // views a second from the zoom lever, minus for out
let model, cam, shapes, names, box, svg, shot, pos = 0, dir = 0, raf = 0, last = 0, speed, blocked, title = '', shownView;

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Fit the camera to the frame. Returns false when the frame has no size yet. */
function measure(force) {
  const r = $('frame').getBoundingClientRect(), W = Math.round(r.width), H = Math.round(r.height);
  if (!model || !W || !H || (!force && cam && cam.W === W && cam.H === H)) return;
  const old = cam, side = matchMedia('(max-height: 460px)').matches;
  cam = makeCamera(model, W, H, side ? 108 : W < 640 ? 152 : 132);
  if (old) pos = samePlace(old, cam, pos); // same view, new screen shape
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  $('lever').style.height = Math.min(330, Math.max(170, H - Math.min(.82 * H, .5 * H + .12 * W) + 6)) + 'px'; // it sits on the ground, below the objects
  names = moonLabels(model, cam, leverBoxes(r));
  box?.remove(); box = null;
  if (model.plan) shapes.append(box = frameOnMoon(model, W, H));
  shownView = null; draw();
}
/** The parts of the frame the zoom lever really covers: its curve in short pieces, its knob and its words. Names stay clear of these. */
function leverBoxes(r) {
  const track = $('lever').querySelector('.track'), m = track.getScreenCTM(), L = track.getTotalLength(), pieces = 10, pad = 14;
  const p = Array.from({ length: pieces + 1 }, (_, i) => { const q = track.getPointAtLength(L * i / pieces).matrixTransform(m); return [q.x - r.left, q.y - r.top]; });
  const curve = p.slice(1).map((q, i) => ({ x0: Math.min(q[0], p[i][0]) - pad, x1: Math.max(q[0], p[i][0]) + pad, y0: Math.min(q[1], p[i][1]) - pad, y1: Math.max(q[1], p[i][1]) + pad }));
  return [...curve, ...[$('knob'), ...$('lever').querySelectorAll('text')].map(e => { const b = e.getBoundingClientRect(); return { x0: b.left - r.left, x1: b.right - r.left, y0: b.top - r.top, y1: b.bottom - r.top }; })];
}
/** Where a position on one camera lands on another: beside the Moon, on the photo, or in the views. */
function samePlace(a, b, p) {
  if (p <= 0) return 0;
  if (p < a.pre) return p / a.pre * b.pre;
  if (!a.deep || !b.deep) return b.pre;
  return p >= a.start ? p - a.start + b.start : b.pre + (p - a.pre) / (a.start - a.pre) * (b.start - b.pre);
}
function draw() {
  // Reduced motion: whole steps, no gliding.
  const f = cam.at(still() ? Math.round(pos) : pos), img = $('frame-moon'), disc = $('frame-disc');
  img.style.visibility = f.photo && f.sky !== 0 ? '' : 'hidden'; img.style.opacity = f.sky ?? 1;
  disc.style.visibility = f.photo && model.round ? 'visible' : 'hidden';
  if (model.round && !disc.src) disc.src = 'assets/moon-round.webp';
  let label;
  if (f.photo) {
    const t = `matrix(${f.photo.map(v => +v.toFixed(5)).join(' ')})`;
    img.style.transform = t.replaceAll(' ', ',');
    disc.style.transform = `${img.style.transform} translate(20px,204px)`; // where moon-round.webp sits on the photo
    shapes.setAttribute('transform', t);
    label = names.findLast(n => n.from <= f.photo[0] * 1.001).node; label.setAttribute('transform', t); label.setAttribute('opacity', f.names);
  }
  shot.replaceChildren(...(f.space ? [drawBeside(model, f.space, cam.W, cam.H, cam.top)] : []), ...(f.photo ? [shapes, ...(f.names ? [label] : [])] : []), ...f.scenes.map(s => drawFrame(model, s, cam.W, cam.H, cam.top)));
  if (f.view !== shownView) {
    shownView = f.view;
    const c = caption(model, f.view, cam);
    c.count = [title, c.count].filter(Boolean).join(' \u00b7 ');
    for (const k of ['count', 'width', 'see', 'compare', 'zoom']) { $('cap-' + k).textContent = c[k] ?? ''; $('cap-' + k).hidden = !c[k]; }
  }
}
function buttons() {
  const end = cam.end && pos >= cam.end;
  $('p-down').textContent = end && !dir ? '\u21BA\uFE0E Start over' : '\u25BC\uFE0E Thrusters down';
  $('p-down').setAttribute('aria-pressed', dir > 0);
  $('p-up').setAttribute('aria-pressed', dir < 0);
  $('p-up').setAttribute('aria-disabled', !dir && pos <= 0);
  $('p-pause').setAttribute('aria-disabled', !dir);
  $('caption').setAttribute('aria-live', dir || push ? 'off' : 'polite');
}
/** d: 1 zooms in, -1 zooms out, 0 stops. */
function run(d) {
  dir = d; push = 0; cancelAnimationFrame(raf);
  if (d) go(); else settle();
  buttons();
}
function go() { cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(tick); }
/** At one point the camera turns from above to the ground. Never stop halfway: the two would show at once. */
function settle() {
  const turn = model.plan?.mode === 'turn' ? pos - cam.start - (model.plan.tops - 1) : 0;
  if (turn > 0 && turn < 1) { pos = cam.start + model.plan.tops - 1 + Math.round(turn); draw(); }
}
function tick(now) {
  const dt = Math.min(250, Math.max(0, now - last)); last = now;
  const before = pos;
  pos = Math.min(cam.end, Math.max(0, pos + (push || dir * speed()) * dt / 1000));
  if (pos !== before) draw();
  if (dir && (dir > 0 ? pos >= cam.end : pos <= 0)) return run(0);
  if (push && (before <= 0) !== (pos <= 0)) buttons();
  if (dir || push) raf = requestAnimationFrame(tick);
}
function forward() { if (!cam.end) return blocked(); if (pos >= cam.end) { pos = 0; draw(); } run(1); }
/** Stop on the next whole view in that direction. */
function step(d) { run(0); pos = Math.min(cam.end, Math.max(0, d > 0 ? Math.floor(pos + 1.001) : Math.ceil(pos - 1.001))); draw(); buttons(); }
export const pause = () => { letGo(); if (dir) run(0); };

/** Show a picture. `keep` stays at the same zoom, for small changes such as hiding one object. */
export function show(m, name, keep) {
  let wide = null;
  if (cam) { letGo(); run(0); if (keep && model.plan && pos >= cam.start) wide = widthAt(model.plan, pos - cam.start); else if (!keep) pos = 0; }
  model = m; title = name; shapes = moonShapes(m); box = null;
  measure(true);
  if (wide && m.plan) { // the views moved, so find the one that is just as wide
    let i = 0; while (i < 40 && widthAt(m.plan, i) > wide * 1.001) i++;
    pos = cam.start + i; draw();
  }
  if (cam) buttons();
}
const widthAt = (plan, i) => [...plan.views, plan.finale][Math.round(i)].widthM;

/* ---------- the zoom lever ---------- */
// It rests in the middle. Push it right to zoom in, left to zoom out, further for faster. Let go and it springs back and stops.
const MAX_PUSH = 10, CURVE = [[0, 262], [102, 58], [209, 0]]; // same curve as the paths in index.html
const onCurve = t => [0, 1].map(i => (1 - t) ** 2 * CURVE[0][i] + 2 * t * (1 - t) * CURVE[1][i] + t * t * CURVE[2][i]);
let held = false, knobAt = 0, spring = 0;
function moveKnob(x) { // -1 (out) to 1 (in)
  knobAt = x;
  const t = (x + 1) / 2, [a, b] = [onCurve(Math.max(0, t - .01)), onCurve(Math.min(1, t + .01))], [px, py] = onCurve(t);
  $('knob').setAttribute('transform', `translate(${px.toFixed(1)} ${py.toFixed(1)}) rotate(${(Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI).toFixed(1)})`);
}
function pushTo(x) {
  cancelAnimationFrame(spring);
  if (!held) { held = true; run(0); $('lever').classList.add('held'); }
  moveKnob(x);
  const force = Math.max(0, Math.abs(x) - .08) / .92, was = push;
  push = Math.sign(x) * force ** 1.7 * MAX_PUSH;
  if (push && !was) { if (cam.end) go(); else blocked(); }
  const lever = $('lever');
  lever.setAttribute('aria-valuenow', Math.round(x * 100));
  lever.setAttribute('aria-valuetext', push > 0 ? 'Zooming in' : push < 0 ? 'Zooming out' : 'Stopped');
}
function letGo() {
  if (!held) return;
  held = false; $('lever').classList.remove('held');
  $('lever').setAttribute('aria-valuenow', 0); $('lever').setAttribute('aria-valuetext', 'Stopped');
  run(0);
  const back = () => { moveKnob(Math.abs(knobAt) < .02 || still() ? 0 : knobAt * .72); if (knobAt) spring = requestAnimationFrame(back); };
  back();
}
function setUpLever() {
  const lever = $('lever'), keys = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 };
  const at = e => { // nearest point on the curve to the finger
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(lever.getScreenCTM().inverse());
    let best = 0, d = Infinity;
    for (let i = 0; i <= 60; i++) { const [x, y] = onCurve(i / 60), q = Math.hypot(x - p.x, y - p.y); if (q < d) { d = q; best = i / 60; } }
    return best * 2 - 1;
  };
  const hit = lever.querySelector('.hit');
  hit.onpointerdown = e => { if (e.button || held) return; e.preventDefault(); hit.setPointerCapture(e.pointerId); pushTo(at(e)); };
  hit.onpointermove = e => { if (hit.hasPointerCapture(e.pointerId)) pushTo(at(e)); };
  hit.onlostpointercapture = letGo;
  hit.oncontextmenu = e => e.preventDefault();
  lever.onkeydown = e => { if (keys[e.key]) { e.preventDefault(); pushTo(keys[e.key] * (e.shiftKey ? 1 : .55)); } };
  lever.onkeyup = e => { if (keys[e.key]) letGo(); };
  lever.onblur = letGo;
  moveKnob(0);
}
export function setUpPlayer(getSpeed, onBlocked) {
  speed = getSpeed; blocked = onBlocked;
  svg = el('svg', { 'aria-hidden': 'true' }); shot = el('g'); svg.append(shot); $('frame-svg').replaceChildren(svg);
  $('p-down').onclick = forward;
  $('p-up').onclick = () => { if (pos > 0) run(-1); };
  $('p-pause').onclick = () => { if (dir) run(0); };
  setUpLever();
  new ResizeObserver(() => { if (cam) { measure(); buttons(); } }).observe($('frame'));
  document.addEventListener('visibilitychange', () => { if (document.hidden && cam) { letGo(); run(0); } });
  document.addEventListener('keydown', e => {
    if (!cam || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('.window, input, textarea')) return;
    if (e.key === ' ' && !e.target.closest('button')) { e.preventDefault(); return dir ? run(0) : forward(); }
    if (e.target.id !== 'lever' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); step(e.key === 'ArrowRight' ? 1 : -1); }
  });
}
