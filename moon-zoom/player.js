// The zoom: starts on the whole Moon and glides through every view in one frame that never changes size.
import { still } from './gloop.js?v=ab7f0bb2';
import { longest } from './engine/plan.mjs?v=ab7f0bb2';
import { makeCamera, moonShapes, moonLabels, frameOnMoon, drawFrame, drawBeside, caption, el, DOCK, aim, inRow, width } from './render.js?v=ab7f0bb2';

const $ = id => document.getElementById(id);
let push = 0; // views a second from the zoom dot, minus for out
let model, cam, shapes, names, box, svg, shot, pos = 0, dir = 0, raf = 0, last = 0, speed, changed, shownView, quiet = 0; // quiet: 0 to 1, how little there is to see right now

/** Fit the camera to the frame. Returns false when the frame has no size yet. */
function measure(force) {
  const r = $('frame').getBoundingClientRect(), W = Math.round(r.width), H = Math.round(r.height);
  if (!model || !W || !H || (!force && cam && cam.W === W && cam.H === H)) return;
  const old = cam;
  cam = makeCamera(model, W, H, H < 460 ? 64 : 96);
  if (old) pos = samePlace(old, cam, pos); // same view, new screen shape
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  names = moonLabels(model, cam, [{ x0: W / 2 - 160, x1: W / 2 + 160, y0: H - DOCK + 20, y1: H }, { x0: W - 74, x1: W, y0: 0, y1: 74 }]); // names stay clear of the buttons
  box?.remove(); box = null;
  if (model.plan) shapes.append(box = frameOnMoon(model, W, H));
  shownView = null; draw();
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
  const f = cam.at(still() && (dir || push) ? Math.round(pos) : pos), img = $('frame-moon'), disc = $('frame-disc');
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
  const views = f.scenes.map(s => drawFrame(model, s, cam.W, cam.H, cam.top));
  quiet = f.photo ? 0 : Math.min(...views.map(v => v.quiet));
  shot.replaceChildren(...(f.space ? [drawBeside(model, f.space, cam.W, cam.H, cam.top)] : []), ...(f.photo ? [shapes, ...(f.names ? [label] : [])] : []), ...views);
  if (f.view !== shownView) {
    shownView = f.view;
    const c = caption(model, f.view, cam);
    for (const k of ['width', 'see']) { $('cap-' + k).textContent = c[k]; $('cap-' + k).hidden = !c[k]; }
  }
}
const ICONS = { out: 'M5 12h14', in: 'M12 5v14M5 12h14', pause: 'M9 6v12M15 6v12', again: 'M18.5 9A7 7 0 1 0 19 13M19 5v4.5h-4.5' };
function buttons() {
  const end = cam.end && pos >= cam.end, face = (id, icon, label) => { $(id).querySelector('path').setAttribute('d', ICONS[icon]); $(id).setAttribute('aria-label', label); };
  face('p-down', dir > 0 ? 'pause' : end ? 'again' : 'in', dir > 0 ? 'Pause' : end ? 'Start over' : 'Zoom in');
  face('p-up', dir < 0 ? 'pause' : 'out', dir < 0 ? 'Pause' : 'Zoom out');
  $('p-up').setAttribute('aria-disabled', !dir && pos <= 0);
  $('caption').setAttribute('aria-live', dir || push ? 'off' : 'polite');
  if (!dir && !push && cam.deep && pos >= cam.start) $('cap-width').textContent = `${width(cam.W / aim(model, cam, pos).k)} wide`; // on the way it says the nearest step
  changed({ canZoom: cam.end > 0, away: pos > 0 || !!dir || held, moving: !!dir || held });
}
/** d: 1 zooms in, -1 zooms out, 0 stops. */
function run(d) {
  dir = d; push = 0; cancelAnimationFrame(raf); swing();
  if (d) go(); else settle();
  buttons();
}
function go() { cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(tick); }
/** At one point the camera turns from above to the ground. Never stop halfway: the two would show at once. */
function settle() {
  if (still() && pos !== Math.round(pos)) { pos = Math.round(pos); draw(); }
  offTheTurn();
}
function offTheTurn() {
  const turn = model.plan?.mode === 'turn' ? pos - cam.start - (model.plan.tops - 1) : 0;
  if (turn > 0 && turn < 1) { pos = cam.start + model.plan.tops - 1 + Math.round(turn); draw(); }
}
function tick(now) {
  const dt = Math.min(250, Math.max(0, now - last)); last = now;
  const before = pos;
  pos = Math.min(cam.end, Math.max(0, pos + (push || dir * speed() * (1 + 3 * quiet)) * dt / 1000));
  if (pos !== before) draw();
  if (dir && (dir > 0 ? pos >= cam.end : pos <= 0)) return run(0);
  if (push && (before <= 0) !== (pos <= 0)) buttons();
  if (dir || push) raf = requestAnimationFrame(tick);
}
export function forward() { if (!cam?.end) return; if (pos >= cam.end) { pos = 0; draw(); } run(1); }
/** Stop on the next whole view in that direction. */
function step(d) { run(0); pos = Math.min(cam.end, Math.max(0, d > 0 ? Math.floor(pos + 1.001) : Math.ceil(pos - 1.001))); draw(); buttons(); }
export const pause = () => { letGo(); if (dir) run(0); };

/** Show a picture, from the whole Moon. With `stay`, the view keeps the width it had. */
export function show(m, stay) {
  if (cam) { letGo(); if (dir || push || !stay) run(0); }
  const k = stay && cam?.deep && pos > 0 ? aim(model, cam, pos).k : 0;
  pos = 0; if (k) cam = null;
  model = m; shapes = moonShapes(m); box = null;
  measure(true);
  if (k && cam?.deep) { // the same width is at another position now
    let a = 0, b = cam.end;
    for (let i = 0; i < 40; i++) { const c = (a + b) / 2; if (aim(m, cam, c).k < k) a = c; else b = c; }
    pos = b; draw(); offTheTurn();
  }
  if (cam) buttons();
}

/** How wide the view is right now, in metres, and whether it looks from the ground. */
export const viewNow = () => ({ width: cam.W / aim(model, cam, pos).k, ground: cam.at(pos).scenes.at(-1)?.kind === 'side' });
/** Can an object be seen in the view right now? */
export function sees(o) {
  const s = cam.at(pos).scenes.at(-1), size = o.zoomable ? longest(o) / viewNow().width : 0, r = s && inRow(model, s.v, [0, 0, cam.W, cam.H]).find(r => r.o.id === o.id);
  if (!s) return size > .03 && size < 1;
  return !!r && r.big > .05 * cam.W && r.shows > .3;
}

/* ---------- the zoom dot ---------- */
// It rests in the middle and shows the speed. Drag it right to zoom in, left to zoom out, further for faster. Let go and it springs back and stops.
const MAX_PUSH = 10, REACH = 62; // REACH: how far the dot can go, in the units of the drawing
let held = false, knobAt = 0, knobV = 0, spring = 0;
function moveKnob(x) { // -1 (out) to 1 (in). The dot stays stuck to the middle by a string that gets thinner as it is pulled.
  knobAt = x;
  const at = x * REACH, a = Math.min(1, Math.abs(x)), root = 17 - 9 * a, neck = 15 - 12 * a, end = 21 - 3 * a, n = v => v.toFixed(1);
  $('knob').setAttribute('cx', n(at)); $('speed-now').setAttribute('x', n(at));
  $('stretch').setAttribute('d', a < .03 ? '' : `M0 ${n(-root)}Q${n(at * .45)} ${n(-neck)} ${n(at)} ${n(-end)}V${n(end)}Q${n(at * .45)} ${n(neck)} 0 ${n(root)}A${n(root)} ${n(root)} 0 0 ${x > 0 ? 1 : 0} 0 ${n(-root)}Z`);
}
/** Let the dot swing to where it belongs: the middle, or leaning the way a button is zooming. */
function swing() {
  cancelAnimationFrame(spring);
  if (held) return;
  const to = dir * .5, next = () => {
    knobV = (knobV + (to - knobAt) * .22) * .74;
    if (still() || Math.abs(knobV) + Math.abs(to - knobAt) < .004) { knobV = 0; return moveKnob(to); }
    moveKnob(knobAt + knobV); spring = requestAnimationFrame(next);
  };
  next();
}
function pushTo(x) {
  if (!held) { held = true; run(0); $('lever').classList.add('held'); buttons(); }
  cancelAnimationFrame(spring); moveKnob(x);
  const force = Math.max(0, Math.abs(x) - .08) / .92, was = push;
  push = Math.sign(x) * force ** 1.7 * MAX_PUSH;
  if (push && !was) go();
  const lever = $('lever');
  lever.setAttribute('aria-valuenow', Math.round(x * 100));
  lever.setAttribute('aria-valuetext', push > 0 ? 'Zooming in' : push < 0 ? 'Zooming out' : 'Stopped');
}
function letGo() {
  if (!held) return;
  held = false; $('lever').classList.remove('held');
  $('lever').setAttribute('aria-valuenow', 0); $('lever').setAttribute('aria-valuetext', 'Stopped');
  run(0);
}
const FLICK = 320, FLICK_FAR = 24; // a flick is a drag that lets go within this many milliseconds, after at least this many pixels
function setUpLever(onTap, onFlick) {
  const lever = $('lever'), hit = lever.querySelector('.hit'), keys = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 };
  let from = null; // where the finger went down. Lifting it without moving is a tap.
  hit.onpointerdown = e => { if (e.button || from) return; e.preventDefault(); hit.setPointerCapture(e.pointerId); from = { x: e.clientX, knob: knobAt, pos, time: e.timeStamp }; };
  hit.onpointermove = e => {
    if (!from || (!held && Math.abs(e.clientX - from.x) < 6)) return;
    from.far = true; pushTo(Math.min(1, Math.max(-1, from.knob + (e.clientX - from.x) / (REACH * lever.getBoundingClientRect().width / 180))));
  };
  hit.onpointerup = e => {
    if (!from) return;
    if (!from.far) return onTap();
    if (e.timeStamp - from.time > FLICK || Math.abs(e.clientX - from.x) < FLICK_FAR) return;
    letGo(); pos = from.pos; draw(); buttons(); onFlick(); // the zoom stays where it was
  };
  hit.onlostpointercapture = () => { from = null; letGo(); };
  hit.oncontextmenu = e => e.preventDefault();
  lever.onkeydown = e => { if (keys[e.key]) { e.preventDefault(); pushTo(keys[e.key] * (e.shiftKey ? 1 : .55)); } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); onTap(true); } };
  lever.onkeyup = e => { if (keys[e.key]) letGo(); };
  lever.onblur = letGo;
  moveKnob(0);
}
/** getSpeed(): views a second for the buttons. onChange: what the zoom is doing. onTap: the zoom dot was tapped. onFlick: it was flicked to a side. */
export function setUpPlayer(getSpeed, onChange, onTap, onFlick) {
  speed = getSpeed; changed = onChange;
  svg = el('svg', { 'aria-hidden': 'true' }); shot = el('g'); svg.append(shot); $('frame-svg').replaceChildren(svg);
  $('p-down').onclick = () => dir > 0 ? run(0) : forward();
  $('p-up').onclick = () => { if (dir < 0) run(0); else if (pos > 0) run(-1); };
  $('frame').addEventListener('click', () => { if (dir) run(0); });
  setUpLever(onTap, onFlick);
  new ResizeObserver(() => { if (cam) { measure(); buttons(); } }).observe($('frame'));
  document.addEventListener('visibilitychange', () => { if (document.hidden && cam) { letGo(); run(0); } });
  document.addEventListener('keydown', e => {
    if (!cam || e.ctrlKey || e.metaKey || e.altKey || $('player').inert || e.target.closest?.('.window, input, textarea')) return;
    if (e.key === ' ' && !e.target.closest('button')) { e.preventDefault(); return dir ? run(0) : forward(); }
    if (e.target.id !== 'lever' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); step(e.key === 'ArrowRight' ? 1 : -1); }
  });
}
