// The zoom: starts on the whole Moon and glides through every view in one frame that never changes size.
import { click, notches } from './haptics.js?v=d05a275a';
import { still } from './gloop.js?v=d05a275a';
import { longest } from './engine/plan.mjs?v=d05a275a';
import { buildModel, makeCamera, moonShapes, moonLabels, frameOnMoon, drawFrame, drawBeside, caption, realGaps, el, DOCK, aim, inRow, width, globeShapes, globeNames } from './render.js?v=d05a275a';
import { DISC } from './engine/geometry.mjs?v=d05a275a';
import { makeBall, NO_TURN, after, follow, angle, part, matrix } from './spin.js?v=d05a275a';

const $ = id => document.getElementById(id);
let push = 0; // views a second from the zoom dot, minus for out
let model, cam, shapes, names, box, svg, shot, pos = 0, dir = 0, raf = 0, last = 0, speed, changed, shownView, quiet = 0, flight = null; // flight: a trip to one place, { from, to, at, length }. quiet: 0 to 1, how little there is to see right now

/** Fit the camera to the frame. Returns false when the frame has no size yet. */
function measure(force) {
  const r = $('frame').getBoundingClientRect(), W = Math.round(r.width), H = Math.round(r.height);
  if (!model || !W || !H || (!force && cam && cam.W === W && cam.H === H)) return;
  const old = cam;
  cam = makeCamera(model, W, H, H < 460 ? 64 : W < 640 && (model.all.length || model.round || model.placed.length) ? 116 : 96); // on a phone the variety bar is above the caption
  if (old) pos = samePlace(old, cam, pos); // same view, new screen shape
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  names = moonLabels(model, cam, [{ x0: W / 2 - 160, x1: W / 2 + 160, y0: H - DOCK + 20, y1: H }, { x0: W - 74, x1: W, y0: 0, y1: 74 }, { x0: 0, x1: W < 640 ? W : 270, y0: 0, y1: 50 }, ...(W < 640 ? [{ x0: W - 56, x1: W, y0: H - 142, y1: H - 84 }, { x0: W / 2 - 50, x1: W / 2 + 84, y0: H - 138, y1: H - 94 }] : [{ x0: W - 56, x1: W, y0: H - 56, y1: H }, { x0: W / 2 - 274, x1: W / 2 - 160, y0: H - 82, y1: H - 20 }])]); // names stay clear of the buttons
  box?.remove(); box = null;
  shapes.append(box = frameOnMoon(model, W, H));
  shownView = null; draw();
}
/** Where a position on one camera lands on another: beside the Moon, on the photo, or in the views. */
function samePlace(a, b, p) {
  if (p <= 0) return 0;
  if (p < a.pre) return p / a.pre * b.pre;
  return p >= a.start ? p - a.start + b.start : b.pre + (p - a.pre) / (a.start - a.pre) * (b.start - b.pre);
}
function draw() {
  // Reduced motion: whole steps, no gliding.
  const f = look(still() && (dir || push) ? Math.round(pos) : pos), img = $('frame-moon'), disc = $('frame-disc');
  img.style.visibility = f.photo && f.sky !== 0 ? '' : 'hidden'; img.style.opacity = f.sky ?? 1;
  disc.style.visibility = f.photo && model.round ? 'visible' : 'hidden';
  if (model.round && !disc.src) disc.src = 'assets/moon-round.webp';
  if ((turned || lift) && !turns(f) && !(lift && f.photo)) stopSpin(); // the Moon is too close to turn
  let label;
  if (f.photo) {
    const t = `matrix(${f.photo.map(v => +v.toFixed(5)).join(' ')})`;
    img.style.transform = t.replaceAll(' ', ',');
    disc.style.transform = `${img.style.transform} translate(20px,204px)`; // where moon-round.webp sits on the photo
    shapes.setAttribute('transform', t);
    label = names.findLast(n => n.from <= f.photo[0] * 1.001).node; label.setAttribute('transform', t); label.setAttribute('opacity', f.names);
  }
  const ball = turned && showBall(f), views = f.scenes.map(s => drawFrame(model, s, cam.W, cam.H, cam.top));
  quiet = f.photo ? 0 : Math.min(...views.map(v => v.quiet));
  shot.replaceChildren(...(f.space ? [drawBeside(model, f.space, cam.W, cam.H, cam.top)] : []), ...(ball ?? (f.photo ? [shapes, ...(f.names ? [label] : [])] : [])), ...views);
  $('frame').classList.toggle('spins', !!moonAt(f));
  showGaps(f.space && f.space.op > .5 ? realGaps(model, f.space, cam.W) : null);
  if (f.view !== shownView) {
    shownView = f.view;
    const c = caption(model, f.view, cam);
    for (const k of ['width', 'see']) { $('cap-' + k).textContent = c[k]; $('cap-' + k).hidden = !c[k]; }
  }
}
/* ---------- turning the whole Moon ---------- */
let turned = null, whirl = null, spinRaf = 0, ball, globe = null, onBall = []; // turned: how far the Moon is turned, or null. whirl: its speed, or its way back. globe: what lies on it. onBall: what shows of that
// On the photo only the top of the Moon shows. As soon as someone turns it there, it moves until all of it fits. lift: how far along that is, 0 to 1.
let lift = 0, goal = 0, liftRaf = 0; // goal: where it is going
/** What the camera sees at a position, with the Moon lifted as far as it is now. */
function look(p = pos) {
  const f = cam.at(p);
  return lift && f.photo && !f.space ? { ...f, photo: f.photo.map((v, i) => v + (cam.fit[i] - v) * lift) } : f;
}
function raise(to) {
  cancelAnimationFrame(liftRaf); goal = to;
  if (still()) { lift = to; return; }
  const from = lift, start = performance.now(), next = now => {
    const u = Math.min(1, Math.max(0, (now - start) / 480)); lift = from + (to - from) * u * u * (3 - 2 * u); draw();
    if (u < 1) liftRaf = requestAnimationFrame(next);
  };
  liftRaf = requestAnimationFrame(next);
}
/** Is this a view where the Moon can be turned: all of it, or the photo? */
const turns = f => !!f.space || (!!f.photo && pos <= cam.pre + .01);
/** The Moon on the screen when it can be turned and nothing is moving the zoom: { x, y, r }. Otherwise null. */
function moonAt(f = cam && look()) {
  if (!f || !turns(f) || dir || held || flight) return null;
  const [k, , , , x, y] = f.photo, r = DISC.width * k / 2, m = { x: DISC.cx * k + x, y: DISC.cy * k + y, r }, slack = .06 * r;
  return r > 20 && !f.space || r > 20 && m.x - r > -slack && m.x + r < cam.W + slack && m.y - r > -slack && m.y + r < cam.H + slack ? m : null;
}
/** Draw the turned Moon. Near where it started, it blends with the photo. Returns what goes over it. */
function showBall(f) {
  const canvas = $('frame-ball'), op = Math.min(1, angle(turned) / .2), rotation = matrix(turned), t = f.photo;
  const ready = ball?.draw(rotation);
  canvas.style.visibility = ready ? 'visible' : 'hidden'; canvas.style.opacity = op;
  canvas.style.transform = `matrix(${t.join(',')}) translate(${DISC.x0}px,${DISC.y0}px)`;
  const { node, seen } = (globe ??= globeShapes(model))(rotation), names = globeNames(seen, t, cam.W);
  node.setAttribute('transform', `matrix(${t.join(' ')})`);
  names.setAttribute('opacity', f.space?.named === undefined ? op : op * Math.max(f.names, .001));
  onBall = seen.map(({ o, box: b }) => ({ object: o, box: b }));
  return [node, names];
}
/** Get the ball ready as soon as there is a whole Moon to turn, so the first turn doesn't wait for its map. */
function readyBall() {
  if (ball !== undefined && !ball?.lost()) return;
  const canvas = $('frame-ball'), fresh = canvas.cloneNode(); canvas.replaceWith(fresh); // a canvas that lost its picture can't be used again
  fresh.style.width = `${DISC.width}px`; fresh.style.height = `${DISC.height}px`;
  ball = makeBall(fresh, 'assets/moon-map.webp', () => { if (turned) draw(); });
}
const spinClicks = notches(.2, 6); let spun = 0;
function turnBy(dx, dy) { spinClicks(spun += Math.hypot(dx, dy)); turned = after(follow(dx, dy), turned ?? NO_TURN); $('recenter').hidden = false; if (!goal && !cam.at(pos).space) raise(1); draw(); }
function stopSpin() { cancelAnimationFrame(spinRaf); cancelAnimationFrame(liftRaf); lift = goal = 0; turned = whirl = null; $('frame-ball').style.visibility = 'hidden'; $('recenter').hidden = true; }
/** Turn the Moon back to where it started. */
export function recenter() {
  $('recenter').hidden = true;
  if (!turned) return;
  if (still()) { stopSpin(); return draw(); }
  whirl = { from: turned, at: 0 }; if (goal) raise(0); whirling();
}
function whirling() {
  cancelAnimationFrame(spinRaf);
  let was = performance.now();
  const next = now => {
    const dt = Math.min(.05, Math.max(0, (now - was) / 1000)); was = now;
    if (!whirl || !turned) return;
    if (whirl.from) { // back, a little too far, and settle
      whirl.at = Math.min(1, whirl.at + dt / .75);
      const u = whirl.at - 1;
      if (u >= 0) { stopSpin(); return draw(); }
      turned = part(whirl.from, -(2.1 * u * u * u + 1.1 * u * u)); draw();
    } else {
      const slow = Math.exp(-dt / .55); whirl.x *= slow; whirl.y *= slow;
      if (Math.hypot(whirl.x, whirl.y) < .03) { whirl = null; return; }
      turnBy(whirl.x * dt, whirl.y * dt);
    }
    spinRaf = requestAnimationFrame(next);
  };
  spinRaf = requestAnimationFrame(next);
}
let dragged = false; // the finger that just left was turning the Moon, so it was not a tap
function setUpSpin(onTouch) {
  const frame = $('frame');
  let from = null;
  frame.addEventListener('pointerdown', e => {
    dragged = false;
    const m = !e.button && !from && moonAt();
    if (!m || Math.hypot(e.clientX - m.x, e.clientY - m.y) > m.r) return;
    if (whirl) { whirl = null; if (turned) $('recenter').hidden = false; dragged = true; } // a touch stops it
    from = { id: e.pointerId, x: e.clientX, y: e.clientY, r: m.r, time: e.timeStamp, vx: 0, vy: 0 };
  });
  frame.addEventListener('pointermove', e => {
    if (e.pointerId !== from?.id) return;
    const dx = (e.clientX - from.x) / from.r, dy = (e.clientY - from.y) / from.r;
    if (!from.on) {
      if (Math.hypot(dx, dy) * from.r < 6) return;
      from.on = dragged = true; frame.setPointerCapture(e.pointerId); frame.classList.add('spinning'); onTouch(null);
      ball?.size(Math.min(1024, Math.ceil(from.r * 2 * Math.min(3, devicePixelRatio))));
    }
    const dt = Math.max(.004, (e.timeStamp - from.time) / 1000), k = Math.min(1, dt / .05);
    Object.assign(from, { x: e.clientX, y: e.clientY, time: e.timeStamp, vx: from.vx + (dx / dt - from.vx) * k, vy: from.vy + (dy / dt - from.vy) * k });
    if (moonAt()) turnBy(dx, dy);
  });
  const end = e => {
    if (e.pointerId !== from?.id) return;
    const { on, vx, vy, time } = from; from = null; frame.classList.remove('spinning');
    if (!on || still() || e.type === 'pointercancel' || e.timeStamp - time > 80 || Math.hypot(vx, vy) < .3) return;
    const most = Math.min(1, 9 / Math.hypot(vx, vy)); whirl = { x: vx * most, y: vy * most }; whirling();
  };
  frame.addEventListener('pointerup', end); frame.addEventListener('pointercancel', end);
  $('recenter').onclick = recenter;
}
/** The note next to things bigger than the Moon: they stand close together here, and this is how far apart they really are. */
function showGaps(gaps) {
  const box = $('far'), key = JSON.stringify(gaps);
  if (box.dataset.now === key) return;
  box.dataset.now = key; box.hidden = !gaps;
  const line = (tag, ...text) => { const e = document.createElement(tag); e.append(...text); return e; };
  box.replaceChildren(...(gaps ? [line('p', gaps.length ? 'Distance not to scale. Really about:' : 'Distance not to scale'), ...gaps.map(([a, b, d]) => line('p', `${a} to ${b}: `, line('b', d)))] : []));
}
const ICONS = { out: 'M5 12h14', in: 'M12 5v14M5 12h14', pause: 'M9 6v12M15 6v12', again: 'M18.5 9A7 7 0 1 0 19 13M19 5v4.5h-4.5' };
function buttons() {
  const end = pos >= cam.end, face = (id, icon, label) => { $(id).querySelector('path').setAttribute('d', ICONS[icon]); $(id).setAttribute('aria-label', label); };
  face('p-down', dir > 0 ? 'pause' : end ? 'again' : 'in', dir > 0 ? 'Pause' : end ? 'Start over' : 'Zoom in');
  face('p-up', dir < 0 ? 'pause' : 'out', dir < 0 ? 'Pause' : 'Zoom out');
  $('p-up').setAttribute('aria-disabled', !dir && pos <= 0);
  $('caption').setAttribute('aria-live', dir || push ? 'off' : 'polite');
  if (!dir && !push && pos >= cam.start) $('cap-width').textContent = `${width(cam.W / aim(model, cam, pos).k)} wide`; // on the way it says the nearest step
  changed({ away: pos > 0 || !!dir || held, moving: !!dir || held, end });
}
/** d: 1 zooms in, -1 zooms out, 0 stops. */
function run(d) {
  dir = d; push = 0; flight = null; cancelAnimationFrame(raf); swing(); if (d) recenter();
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
  const turn = model.plan.mode === 'turn' ? pos - cam.start - (model.plan.tops - 1) : 0;
  if (turn > 0 && turn < 1) { pos = cam.start + model.plan.tops - 1 + Math.round(turn); draw(); }
}
function tick(now) {
  const dt = Math.min(250, Math.max(0, now - last)); last = now;
  const before = pos;
  if (flight) { // off slowly, fast in the middle, and a soft landing
    flight.at = Math.min(1, flight.at + dt / 1000 / flight.length);
    const u = flight.at; pos = flight.from + (flight.to - flight.from) * u * u * u * (u * (6 * u - 15) + 10); draw();
    if (u < 1) raf = requestAnimationFrame(tick); else run(0);
    return;
  }
  pos = Math.min(cam.end, Math.max(0, pos + (push || dir * speed(quiet)) * dt / 1000));
  if (pos !== before) draw();
  if (dir && (dir > 0 ? pos >= cam.end : pos <= 0)) return run(0);
  if (push && (before <= 0) !== (pos <= 0)) buttons();
  if (dir || push) raf = requestAnimationFrame(tick);
}
const FIRST_STOP = 1000; // metres: how wide the view is where the first trip to an empty Moon ends. Landmarks and monsters fit there.
export function forward() {
  if (!cam) return;
  const stop = model.all.length ? 0 : whereWide(cam.W / FIRST_STOP);
  if (pos < stop - .5) return fly(stop, 3.6);
  if (pos >= cam.end) { pos = 0; draw(); }
  run(1);
}
/** Stop on the next whole view in that direction. */
function step(d) { run(0); recenter(); pos = Math.min(cam.end, Math.max(0, d > 0 ? Math.floor(pos + 1.001) : Math.ceil(pos - 1.001))); draw(); buttons(); }
export const pause = () => { letGo(); if (dir) run(0); };
/** Which way the buttons are zooming: 1 in, -1 out, 0 not at all. resume(d) goes that way again. */
export const heading = () => flight ? 0 : dir;
export const resume = d => { if (d > 0 ? pos < cam.end : pos > 0) run(d); };

/** Show a picture, from the whole Moon. With `stay`, the view keeps the width it had. */
export function show(m, stay) {
  if (cam) { letGo(); if (dir || push || !stay) run(0); }
  const k = stay && cam && pos > 0 ? aim(model, cam, pos).k : 0;
  pos = 0; if (k) cam = null;
  stopSpin(); globe = null;
  model = m; shapes = moonShapes(m); box = null; if (m.round) readyBall(); else setTimeout(readyBall, 1500); // the photo can wait, so it doesn't slow down the start
  measure(true);
  if (k && cam) { pos = whereWide(k); draw(); offTheTurn(); } // the same width is at another position now
  if (cam) buttons();
}
/** The position where a metre is k pixels. */
function whereWide(k) {
  let a = 0, b = cam.end;
  for (let i = 0; i < 40; i++) { const c = (a + b) / 2; if (aim(model, cam, c).k < k) a = c; else b = c; }
  return b;
}

/** The object at a point on the screen, or null. A finger is big, so near is good enough, and a tap on a name counts too. When objects overlap, the smallest one wins. */
function objectAt(px, py) {
  const f = look(), s = f.scenes.at(-1), spots = [], put = (o, x0, y0, x1, y1) => { if (Math.max(x1 - x0, y1 - y0) > 5) spots.push({ o, x0, y0, x1, y1, area: (x1 - x0) * (y1 - y0) }); };
  if (s) for (const { o, seen: b } of inRow(model, s.v, [0, 0, cam.W, cam.H])) put(o, b.x0, b.y0, b.x1, b.y1);
  if (f.photo) {
    const [k, , , d, x, y] = f.photo;
    for (const { object, box: b } of turned ? onBall : model.placed) put(object, b.x0 * k + x, b.y0 * d + y, b.x1 * k + x, b.y1 * d + y);
    if (f.space) for (const g of model.giants.row) { const w = g.o.size_m.width * f.space.k / 2, h = g.o.size_m.height * f.space.k / 2, cx = f.space.x + g.x * f.space.k; put(g.o, cx - w, f.space.y - h, cx + w, f.space.y + h); }
  }
  for (const t of shot.querySelectorAll('text[data-id]')) { const r = t.getBoundingClientRect(); if (px > r.left - 6 && px < r.right + 6 && py > r.top - 4 && py < r.bottom + 4) return [...model.all, ...onBall.map(b => b.object)].find(o => o.id === t.dataset.id); }
  for (const b of spots) b.off = Math.hypot(Math.max(b.x0 - px, 0, px - b.x1), Math.max(b.y0 - py, 0, py - b.y1)); // 0 inside the box
  return spots.filter(b => b.off < 24).sort((a, b) => a.off - b.off || a.area - b.area)[0]?.o ?? null;
}
/** The best place to look at these objects: one fills about half the view, and for several it is where the most of them can be seen well. */
function bestFor(ids) {
  const mine = o => ids.includes(o.id), win = [0, 0, cam.W, cam.H], turn = model.plan.mode === 'turn' ? cam.start + model.plan.tops - 1 : NaN;
  if (!model.all.some(mine)) return 0; // the big ones are seen from all the way out
  const alone = model.all.filter(mine).length === 1;
  let best = cam.end, top = -Infinity;
  for (let p = cam.start; p <= cam.end + 1e-6; p += .1) {
    if (p > turn && p < turn + 1) continue;
    const rows = inRow(model, cam.at(p).scenes.at(-1).v, win).filter(r => mine(r.o)), good = rows.filter(r => r.whole && r.box.y0 >= cam.top + 16 && r.box.y1 <= cam.H - DOCK + 4 && (alone || r.big >= .06 * cam.W));
    const score = alone ? good.length ? -Math.abs(good[0].w - .55) - Math.max(0, .3 - Math.max(good[0].w, good[0].h)) : -9 - Math.abs((rows[0]?.w ?? 0) - .9) : good.length + good.reduce((a, r) => a + r.big, 0) / cam.W * .2;
    if (score > top) { top = score; best = p; }
  }
  return still() ? Math.min(cam.end, Math.round(best)) : best;
}
/** Fly straight to the best view of these objects. */
export function flyTo(ids) {
  if (cam) fly(bestFor(ids));
}
function fly(to, seconds = Math.min(3.6, 1.4 + Math.abs(to - pos) * .05)) {
  letGo(); run(0); recenter();
  if (still()) { pos = to; draw(); offTheTurn(); return buttons(); }
  if (Math.abs(to - pos) < .05) return;
  flight = { from: pos, to, at: 0, length: seconds }; dir = Math.sign(to - pos);
  swing(); go(); buttons();
}
/** How wide the view is right now, in metres, and whether it looks from the ground. */
export const viewNow = () => ({ width: cam.W / aim(model, cam, pos).k, ground: cam.at(pos).scenes.at(-1)?.kind === 'side' });
/** Where the zoom goes on the Moon, as [x, y] on the screen: the middle of the bottom of the yellow outline. `small` is any object that zooms. */
export function zoomSpot(small) {
  const r = $('frame').getBoundingClientRect(), m = buildModel({ moon: [], zoom: [small] }), c = makeCamera(m, r.width, r.height, 96), { s, x, y } = c.nameViews.at(-1);
  const pts = frameOnMoon(m, r.width, r.height).getAttribute('d').match(/-?[\d.]+/g).map(Number), xs = pts.filter((_, i) => i % 2 === 0), ys = pts.filter((_, i) => i % 2);
  return [(Math.min(...xs) + Math.max(...xs)) / 2 * s + x, Math.max(...ys) * s + y];
}
/** Can an object be seen in the view right now? */
export function sees(o) {
  const s = cam.at(pos).scenes.at(-1), size = o.zoomable ? longest(o) / viewNow().width : 0, r = s && inRow(model, s.v, [0, 0, cam.W, cam.H]).find(r => r.o.id === o.id);
  if (!s) return (pos <= 0 && !o.zoomable) || (size > .03 && size < 1);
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
/** The dot flicks itself to the side and springs back, to show that it can. It doesn't zoom. */
export function showFlick() {
  if (still() || held || dir) return;
  cancelAnimationFrame(spring);
  const from = performance.now(), out = now => {
    if (held || dir) return;
    const u = Math.min(1, Math.max(0, (now - from) / 130));
    moveKnob(.95 * u * (2 - u));
    if (u < 1) spring = requestAnimationFrame(out); else { knobV = 0; swing(); }
  };
  spring = requestAnimationFrame(out);
}
const pushClicks = notches(.2);
function pushTo(x) {
  pushClicks(x);
  if (!held) { held = true; click(); run(0); recenter(); $('lever').classList.add('held'); buttons(); }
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
const FLICK = 160, FLICK_FAR = 24, FLICK_REST = 50; // a flick is a drag that lets go within this many milliseconds, after at least this many pixels, while the finger is still moving out. Anything slower is a short zoom.
function setUpLever(onTap, onFlick) {
  const lever = $('lever'), hit = lever.querySelector('.hit'), keys = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 };
  let from = null; // where the finger went down. Lifting it without moving is a tap.
  hit.onpointerdown = e => { if (e.button || from) return; e.preventDefault(); hit.setPointerCapture(e.pointerId); from = { x: e.clientX, knob: knobAt, pos, time: e.timeStamp, most: 0, moved: e.timeStamp }; };
  hit.onpointermove = e => {
    if (!from) return;
    const off = Math.abs(e.clientX - from.x); if (off > from.most) { from.most = off; from.moved = e.timeStamp; }
    if (!held && off < 6) return;
    from.far = true; pushTo(Math.min(1, Math.max(-1, from.knob + (e.clientX - from.x) / (REACH * lever.getBoundingClientRect().width / 180))));
  };
  hit.onpointerup = e => {
    if (!from) return;
    if (!from.far) { click(12); return onTap(); }
    const off = Math.abs(e.clientX - from.x);
    if (e.timeStamp - from.time > FLICK || e.timeStamp - from.moved > FLICK_REST || off < FLICK_FAR || off < from.most - 6) return;
    letGo(); pos = from.pos; draw(); buttons(); click(16); onFlick(); // the zoom stays where it was
  };
  hit.onlostpointercapture = () => { from = null; letGo(); };
  hit.oncontextmenu = e => e.preventDefault();
  lever.onkeydown = e => { if (keys[e.key]) { e.preventDefault(); pushTo(keys[e.key] * (e.shiftKey ? 1 : .55)); } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); onTap(true); } };
  lever.onkeyup = e => { if (keys[e.key]) letGo(); };
  lever.onblur = letGo;
  moveKnob(0);
}
/** getSpeed(quiet): views a second for the buttons, where quiet is 0 to 1, how little there is to see right now. onChange: what the zoom is doing. onTap: the zoom dot was tapped. onFlick: it was flicked to a side. onTouch(object, x, y): the picture was tapped while the zoom stood still, and object is what is there, or null. */
export function setUpPlayer(getSpeed, onChange, onTap, onFlick, onTouch) {
  speed = getSpeed; changed = onChange;
  svg = el('svg', { 'aria-hidden': 'true' }); shot = el('g'); svg.append(shot); $('frame-svg').replaceChildren(svg);
  $('p-down').onclick = () => dir > 0 ? run(0) : forward();
  $('p-up').onclick = () => { if (dir < 0) run(0); else if (pos > 0) run(-1); };
  $('frame').addEventListener('click', e => { if (dragged) { dragged = false; return; } if (dir) run(0); else if (cam) onTouch(objectAt(e.clientX, e.clientY), e.clientX, e.clientY); });
  setUpLever(onTap, onFlick); setUpSpin(onTouch);
  new ResizeObserver(() => { if (cam) { measure(); buttons(); } }).observe($('frame'));
  document.addEventListener('visibilitychange', () => { if (document.hidden && cam) { letGo(); run(0); } });
  document.addEventListener('keydown', e => {
    if (!cam || e.ctrlKey || e.metaKey || e.altKey || $('player').inert || e.target.closest?.('.window, input, textarea')) return;
    if (e.key === ' ' && !e.target.closest('button')) { e.preventDefault(); return dir ? run(0) : forward(); }
    if (e.shiftKey && e.key.startsWith('Arrow') && moonAt()) { e.preventDefault(); whirl = null; ball?.size(1024); return turnBy(...{ ArrowLeft: [-.25, 0], ArrowRight: [.25, 0], ArrowUp: [0, -.25], ArrowDown: [0, .25] }[e.key]); }
    if (e.target.id !== 'lever' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); step(e.key === 'ArrowRight' ? 1 : -1); }
  });
}
