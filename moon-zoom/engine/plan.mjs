// Works out where everything goes: the line-up on the Moon and the 41 zoom views.
// Positions on the photo are fixed; only the objects and the zoom widths change.
import { pixelToNormal, placeOnMoon, pxPerKm, bbox, wrapper, inRing, DISC, MOON_R } from './geometry.mjs?v=24eceba6';
import { extent } from './object-format.mjs?v=24eceba6';

export const LAYOUT = {
  slots: [[505, 800], [1010, 745], [1235, 770], [1412, 800], [1524, 832]], // centres in photo pixels, biggest object first
  largeSlot: [1602, 862],            // centre of the biggest zoom object
  lineX: 1611.48,                    // the zoom's target on the photo; planZoom shifts the biggest object to meet it
  panel: { width: 1170, height: 190, lineFrac: 0.76 }, // shape of a view, and where the target sits in it
  finale: { x: 24, y: 9963, width: 1872, height: 540, groundY: 10425 }, // shape of the last view
};
const P = LAYOUT.panel, ASPECT = P.height / P.width, N = 40; // 40 views + the last one = 41
const PHOTO_VIEW = 611; // km: how tall a view would be with the whole photo in it
export const longest = o => Math.max(o.size_m.width, o.size_m.depth, o.size_m.height);
/** The room an object takes on the ground as seen from above. Only a stack that is laid out flat there (Your Debt) needs more than its own size. */
const spread = o => o.flat ?? o.size_m, reach = o => Math.max(longest(o), spread(o).width, spread(o).depth);
const topPointsKm = o => extent(o.top).map(([x, y]) => [x / 1000, y / 1000]);

export const MAX_MOON = 5, MAX_ZOOM = 30; // how many can show at a time
/** Stands in for the smallest object while the Moon has none, so people can still zoom, all the way down to a coin. It is never drawn. */
export const NOTHING = { id: 'nothing', name: '', size_m: { width: .02, depth: .02, height: .02 }, ...Object.fromEntries(['top', 'side'].map(v => [v, [{ type: 'rect', x: -.01, y: v === 'top' ? -.01 : 0, width: .02, height: .02 }]])) };

/** Easternmost x (km) of the object's outline where it crosses height y (km). */
function eastEdgeAt(o, y) {
  let m = -Infinity;
  for (const s of o.top) {
    const r = s.type === 'polygon' ? s.points : rectRing(s);
    r.forEach(([x1, y1], i) => {
      const [x2, y2] = r[(i + 1) % r.length], Y = y * 1000;
      if ((y1 - Y) * (y2 - Y) < 0) m = Math.max(m, (x1 + (Y - y1) / (y2 - y1) * (x2 - x1)) / 1000);
    });
  }
  return m;
}
const rectRing = s => { const b = bbox(extent([s])); return [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]]; };

/** Where the zoom meets the large object: its easternmost point, and its edge around there. */
function anchor(large, depth) {
  const pts = topPointsKm(large);
  const y = large.zoom_anchor_y_m != null ? large.zoom_anchor_y_m / 1000 : pts.reduce((a, b) => b[0] > a[0] ? b : a)[1];
  let edge = -Infinity;
  for (let i = 0; i <= 30; i++) edge = Math.max(edge, eastEdgeAt(large, y + (i * .09 - 1.35) * depth / 1000));
  return { y, edge: edge === -Infinity ? bbox(pts).x1 : edge };
}

/**
 * Plan the zoom for one to 30 objects. They stand in a row, smallest at the target and each bigger one further left,
 * so something big is in view at every zoom level. `spots` gives each object's middle, in metres left (minus) of the target.
 * Other positions are km in the biggest object's frame.
 * An object that is laid out flat from above takes more room there, so `groundSpots` has its own middles for the views from the ground.
 * mode "turn": the first views look straight down, the rest look from the ground.
 * mode "top": everything looks straight down (used when the smallest object has no side view).
 * `groundFrom`: look from the ground once a view is this many metres tall, or earlier when the objects ask for it.
 */
export function planZoom(objects, groundFrom = 0) {
  const list = [...objects].sort((a, b) => reach(b) - reach(a)), large = list[0], small = list.at(-1), sw = small.size_m.width, laid = list.find(o => o.flat);
  // The smallest object starts at the target. One that is laid out flat ends where its stack ends, and lies to the left.
  const spots = new Map([[small.id, sw - spread(small).width / 2]]);
  let x = sw - spread(small).width, y = 0, edge = spread(large).width / 2000, gap = 0, targetX = -spots.get(small.id) / 1000; // one object: the target is its left edge
  if (list.length > 1) {
    for (const o of list.slice(1, -1).reverse()) { x -= .2 * reach(o); spots.set(o.id, x - spread(o).width / 2); x -= spread(o).width; }
    ({ y, edge } = anchor(large, Math.max(...list.slice(1).map(o => spread(o).depth))));
    gap = .06 * reach(list[1]) - x; targetX = edge + gap / 1000;
    spots.set(large.id, -targetX * 1000);
  }
  const standing = laid ? [small, ...list.slice(0, -1).sort((a, b) => longest(a) - longest(b))] : [...list].reverse(), groundSpots = laid ? new Map([[small.id, sw / 2]]) : spots;
  if (laid) standing.slice(1).reduce((x, o, i) => { x -= (i === list.length - 2 ? .06 : .2) * longest(o); groundSpots.set(o.id, x - o.size_m.width / 2); return x - o.size_m.width; }, 0);
  // Look from the ground as soon as the biggest object with a side view fits, but not before a flat one has had its turn.
  const mode = hasSide(small) ? 'turn' : 'top', tall = standing.findLast(hasSide), flat = list.slice(1).filter(o => !hasSide(o)).at(-1), roomLeft = P.lineFrac / ASPECT;
  const first = Math.min(130, Math.max(1.288 * spread(large).depth, 1.05 * (spread(large).width + gap) / roomLeft) / 1000);
  let turnTop = 0;
  if (mode === 'turn') turnTop = Math.max(1.11 * tall.size_m.depth, 1.25 * tall.size_m.height, 1.02 * (tall.size_m.width / 2 - groundSpots.get(tall.id)) / roomLeft, 8 * longest(small));
  if (flat) turnTop = Math.min(turnTop, .5 * Math.max(flat.size_m.depth, flat.size_m.width / 3));
  if (laid) turnTop = Math.min(turnTop, ASPECT * Math.max(1.45 * laid.flat.width, 5.4 * laid.size_m.height)); // until the bills fill most of the view, or their stack fits on the screen
  turnTop = Math.max(turnTop, groundFrom);
  const topPanels = (start, turn, last) => Math.min(N - 2, Math.max(2, 1 + Math.round((N - 1) * Math.log(start / turn) / Math.log(start / last))));
  return track({ mode, large, small, first, turnTop, y, edge, targetX, topPanels, laid, more: { spots, groundSpots, list } });
}
export const hasSide = o => o.side.length > 0 && o.size_m.height > 0;

/** The 41 views from a start, a turn and an end. */
function track({ mode, large, small, first, turnTop, y, edge, targetX, topPanels, laid, more }) {
  const s = small.size_m, sFoot = mode === 'turn' ? s.height : s.depth;
  // Finale: full width, small object as large as it fits right of the line.
  const f = LAYOUT.finale, pxPerM = Math.min(262 / s.width, (mode === 'turn' ? 420 : 460) / sFoot);
  const originY = mode === 'turn' ? f.groundY : f.y + f.height / 2;
  // View 40 must be big enough to hold the finale's window with a small margin.
  const upFrac = mode === 'turn' ? 0.86 : 0.5, fit = 0.97 * pxPerM;
  const least = Math.max(1.518 * sFoot,
    (LAYOUT.lineX - f.x) / fit / P.lineFrac * ASPECT, (f.x + f.width - LAYOUT.lineX) / fit / (1 - P.lineFrac) * ASPECT,
    (originY - f.y) / fit / upFrac, (f.y + f.height - originY) / pxPerM / 0.99 / (1 - upFrac));
  const last = laid ? Math.min(least, Math.max(turnTop, f.width / pxPerM * ASPECT)) : least; // keep looking straight down until the bills laid flat have had their turn
  // When the biggest object is tiny, start wider, so the trip down from the Moon keeps a steady pace.
  const pace = PHOTO_VIEW * 1000 * (last / PHOTO_VIEW / 1000) ** (12 / (N + 12));
  const turn = Math.max(turnTop, last), start = Math.max(first * 1000, turn, pace);
  const heights = [], tops = mode === 'turn' ? topPanels(start, turn, last) : N; // views that look straight down
  if (mode === 'turn') {
    for (let i = 0; i < tops; i++) heights.push(start * (turn / start) ** (i / (tops - 1)));
    for (let i = 0; i < N - tops; i++) heights.push(turn * (last / turn) ** (i / (N - tops - 1)));
  } else for (let i = 0; i < N; i++) heights.push(start * (last / start) ** (i / (N - 1)));

  const views = heights.map((h, i) => {
    const side = mode === 'turn' && i >= tops, w = h / ASPECT;
    return { number: i + 1, kind: side ? 'side' : 'top',
      widthM: w, heightM: h, pxPerM: P.width / w };
  });
  const finale = { number: N + 1, kind: mode === 'turn' ? 'side' : 'top', pxPerM, widthM: f.width / pxPerM, heightM: f.height / pxPerM };

  // Slide the biggest object sideways so the smallest one sits exactly on the target.
  const center = [...LAYOUT.largeSlot];
  for (let i = 0; i < 12; i++) center[0] += LAYOUT.lineX - placeOnMoon([[targetX, y]], pixelToNormal(...center)).px[0][0];
  const normal = pixelToNormal(...center);
  const photoPxPerKm = pxPerKm(normal, [targetX, y]);
  [...views, finale].forEach(v => { v.zoom = v.pxPerM * 1000 / photoPxPerKm; });
  return { mode, tops, anchorY: y, edge, ...more, targetX, views, finale, center, normal, photoPxPerKm };
}

/**
 * Place the line-up (up to five objects, any order) left of the biggest zoom object, if there is one.
 * Pass plan.center from planZoom as `largeCenter`.
 * Uses the fixed slots when everything fits; otherwise spreads the objects evenly on the same curve.
 * Scale never changes. If they can't all fit, `overflow` lists what to hide or swap.
 */
export function planMoon(objects, large, largeCenter = LAYOUT.largeSlot) {
  const list = [...objects].sort((a, b) => longest(b) - longest(a)).slice(0, LAYOUT.slots.length);
  const at = (o, pos) => {
    const normal = pixelToNormal(...pos); if (!normal) return null;
    const r = placeOnMoon(topPointsKm(o), normal); if (!r.visible) return null;
    const box = bbox(r.px);
    return box.y1 > 1215 || box.x0 < 40 ? null : { object: o, center: pos, normal, box };
  };
  const right = (large && at(large, largeCenter)?.box.x0) ?? (large ? 1595 : 1800);
  const clear = (a, gap) => a.every(Boolean) && a.every((p, i) => p.box.x1 + gap <= (a[i + 1]?.box.x0 ?? right));
  let placed = list.map((o, i) => at(o, LAYOUT.slots[i]));
  if (clear(placed, 12)) return { placed, overflow: [], reflowed: false };
  // Spread: walk left to right with an equal gap, narrowing the gap until it fits.
  const curve = x => { const c = [...LAYOUT.slots, LAYOUT.largeSlot]; let i = 0; while (i < c.length - 2 && x > c[i + 1][0]) i++;
    const [[x0, y0], [x1, y1]] = [c[i], c[i + 1]]; return Math.min(870, Math.max(720, y0 + (y1 - y0) * (x - x0) / (x1 - x0))); };
  // First on the usual curve, then starting further left and lifting big objects clear of the bottom edge.
  for (const [from, lift] of [[200, 0], [46, 420]]) for (let gap = 60; gap >= 8; gap -= lift ? 13 : 4) {
    let x = from; placed = [];
    for (const o of list) {
      let p = null;
      const half = o.size_m.width / 1000 * .2; // it can't start closer than this, so skip ahead
      for (let c = lift ? x + half : x; c < right && !p; c += lift ? 10 : 4) for (let up = 0; up <= (longest(o) > 7e5 ? lift : 0) && !p; up += 30) { const q = at(o, [c, curve(c) - up]); if (q && q.box.x0 >= x && q.box.y0 > 60) p = q; }
      if (!p) { placed = null; break; }
      placed.push(p); x = p.box.x1 + gap;
    }
    if (placed && clear(placed, 8)) return { placed, overflow: [], reflowed: true };
  }
  const rest = list.slice(1), without = rest.length ? planMoon(rest, large, largeCenter) : { placed: [], overflow: [] };
  return { placed: without.placed, overflow: [list[0], ...without.overflow], reflowed: true };
}

/* ---------- big places that wrap around the Moon ---------- */
const MOST = .6; // how much of a place may be round the back when several share the Moon
const CELL = 25, cell = ([x, y]) => Math.floor(x / CELL) * 1000 + Math.floor(y / CELL);
/** Points inside an object's top view, in km, on a grid about n x n. */
export function samples(o, n) {
  const b = bbox(extent(o.top)), out = [];
  const few = r => { const step = Math.ceil(r.length / 240); return step > 1 ? r.filter((_, i) => i % step === 0) : r; }; // detailed coastlines aren't needed here
  const shapes = o.top.map(s => s.type === 'polygon' ? { ...s, points: few(s.points), holes: s.holes.map(few) } : s);
  const within = (s, x, y) => s.type === 'polygon' ? inRing(s.points, x, y) && !s.holes.some(r => inRing(r, x, y))
    : s.type === 'rect' ? x >= s.x && x <= s.x + s.width && y >= s.y && y <= s.y + s.height
    : s.type === 'ellipse' ? ((x - s.cx) / s.rx) ** 2 + ((y - s.cy) / s.ry) ** 2 <= 1 : s.type === 'star' && Math.hypot(x - s.cx, y - s.cy) <= .6 * s.radius;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = b.x0 + (i + .5) / n * b.width, y = b.y0 + (j + .5) / n * b.height;
    if (shapes.some(s => within(s, x, y))) out.push([x / 1000, y / 1000]);
  }
  return out.length ? out : topPointsKm(o);
}
/**
 * For places planMoon can't fit: use the whole round Moon and let them curve over its edge. Biggest first, each where most of it shows without touching another.
 * People can turn the Moon, so places keep clear of each other round the back too, when there is room.
 * Scale never changes. The biggest always goes on, even if part of it is round the back. `keepClear`: the box of the biggest zoom object, or null.
 */
export function planWrap(objects, keepClear) {
  const roomy = wrapAll(objects, keepClear, 3);
  if (!roomy.overflow.length) return roomy;
  const shared = wrapAll(objects, keepClear, -2); // push each one partly round the back, to leave room for the rest
  return shared.overflow.length < roomy.overflow.length ? shared : roomy;
}
/** `hide`: what it costs to have an object round the back. Below 0 it is a good thing, up to most of the object. */
function wrapAll(objects, keepClear, hide) {
  const taken = new Set(), behind = new Set(), patch = (q, by = [0, 0, 0]) => q.map((v, i) => Math.round(v * 14) + by[i]).join(), placed = [], overflow = [], spots = [], [tx, ty] = [LAYOUT.lineX, LAYOUT.largeSlot[1]];
  for (let y = DISC.y0 + 30; y < DISC.y1; y += 75) for (let x = DISC.x0 + 30; x < DISC.x1; x += 75) { const normal = pixelToNormal(x, y); if (normal) spots.push({ center: [x, y], normal }); }
  const target = keepClear ?? { x0: tx - 40, x1: tx + 40, y0: ty - 40, y1: ty + 40 };
  for (let x = target.x0 - CELL; x <= target.x1 + CELL; x += CELL) for (let y = target.y0 - CELL; y <= target.y1 + CELL; y += CELL) taken.add(cell([x, y]));
  for (const object of [...objects].sort((a, b) => longest(b) - longest(a)).slice(0, MAX_MOON)) {
    const pts = samples(object, 18), wrap = wrapper(pts);
    let best = null, apart = null; // apart: the best spot that also keeps clear round the back
    const crowded = b => b.touch > (hide < 0 ? .03 : .01) || b.hidden > (hide < 0 ? MOST : .5);
    for (const s of spots) {
      let hidden = 0, touch = 0, slant = 0, low = 0;
      const back = [];
      for (const p of wrap(s.normal, back)) {
        if (!p) { hidden++; continue; }
        if (taken.has(cell(p))) touch++;
        if (p[1] > 1215) low++;
        slant += ((p[0] - DISC.cx) ** 2 + (p[1] - DISC.cy) ** 2) / (DISC.width / 2) ** 2;
      }
      const n = pts.length, cost = (hide * hidden + 20 * touch + (hide > 0 ? .4 * slant + .3 * low : 0)) / n + (hide < 0 && hidden > MOST * n ? 5 : 0);
      const spot = { ...s, cost, hidden: hidden / n, touch: touch / n }, over = behind.size ? back.filter(q => behind.has(patch(q))).length / n : 0;
      if (!best || cost < best.cost) best = spot;
      if (!crowded(spot) && (!apart || cost + 12 * over < apart.cost)) apart = { ...spot, cost: cost + 12 * over };
    }
    if (apart) best = apart;
    if (placed.length && crowded(best)) { overflow.push(object); continue; }
    const back = [], seen = wrapper(samples(object, 60))(best.normal, back).filter(Boolean), box = bbox(seen);
    for (const q of back) for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) behind.add(patch(q, [x, y, z]));
    for (const [x, y] of seen) for (const dx of [-CELL, 0, CELL]) for (const dy of [-CELL, 0, CELL]) taken.add(cell([x + dx, y + dy]));
    placed.push({ object, seen, center: best.center, normal: best.normal, box, wrapped: true, hidden: best.hidden, mid: [0, 1].map(i => seen.reduce((a, p) => a + p[i], 0) / seen.length) });
  }
  return { placed, overflow, reflowed: true };
}

/** Objects bigger than the Moon, in a row to its left, biggest furthest away. All lengths are metres from the Moon's middle. */
export function planBeside(objects) {
  const R = MOON_R * 1000, row = [];
  let x = -R;
  for (const o of [...objects].sort((a, b) => longest(a) - longest(b))) {
    x -= Math.max(.12 * longest(o), .5 * R);
    row.unshift({ o, x: x - o.size_m.width / 2 }); x -= o.size_m.width;
  }
  return { row, x0: x, x1: R, height: Math.max(2 * R, ...objects.map(o => o.size_m.height)) };
}
