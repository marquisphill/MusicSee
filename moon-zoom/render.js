// Draws the picture as SVG: the objects and names on the Moon, and every view of the zoom.
import { LAYOUT, MAX_MOON, MAX_ZOOM, NOTHING, planZoom, planMoon, planWrap, planBeside, samples, hasSide, longest } from './engine/plan.mjs?v=d05a275a';
import { placeOnMoon, wrapRing, onGlobe, turnRing, turnPoints, LIMB, DISC, MOON_R, bbox } from './engine/geometry.mjs?v=d05a275a';
import { apart, distanceText } from './engine/distance.mjs?v=d05a275a';
import { extent, moonShare, beside, LIMITS } from './engine/object-format.mjs?v=d05a275a';

const NS = 'http://www.w3.org/2000/svg';
const OR = '#ffd52e', WH = '#ffffff';
const FONT = 'Quicksand, "DejaVu Sans", Verdana, "Segoe UI", sans-serif';
/** The space, in pixels, that the buttons at the bottom of the screen need. */
export const DOCK = 124;
const barY = (W, H) => W < 640 ? H - DOCK + 14 : H - 14; // the ruler: in the corner, or above the buttons on a narrow screen
const TX = LAYOUT.lineX, P = LAYOUT.panel;

/* ---------- wording for the built-in objects ---------- */
const SHORT = { 'new-york-city': 'NYC' };
const THE = ['animals', 'household', 'silly', 'vehicles', 'landmarks', 'monsters', 'nature', 'space']; // categories whose names need "the" in a sentence, except these:
const BARE = ['bigfoot', 'big-ben', 'stonehenge', 'christ-the-redeemer', 'metlife-stadium', 'mount-everest', 'uluru', 'angel-falls', 'betelgeuse', 'ceres', 'earth', 'halleys-comet', 'jupiter', 'saturn', 'phobos', 'perseverance-rover'];
const PROPER = /^(African|T\.|Labrador|Goliath|US|TV|AA|Apollo|Hubble|Moon|Saturn|Boeing|Titanic|Kraken|Loch|Trojan|World|Colossus)/;
const INSIDE = { texas: [46, 15, 25] }; // size and nudge for a name written on its object
const short = o => SHORT[o.id] ?? o.name;
/** A name for the middle of a sentence, such as "the blue whale", "the Eiffel Tower" or "Texas". */
export const inWords = o => {
  const the = THE.includes(o.category) && !BARE.includes(o.id) && !o.id.startsWith('my-') && !/^the /i.test(o.name), low = the && o.category !== 'landmarks' && !PROPER.test(o.name);
  return the ? 'the ' + (low ? o.name[0].toLowerCase() + o.name.slice(1) : o.name) : o.name.replace(/^The /, 'the ');
};

/* ---------- small helpers ---------- */
export function el(tag, attrs = {}, ...kids) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) if (attrs[k] != null) e.setAttribute(k, attrs[k]);
  e.append(...kids.flat(Infinity).filter(k => k != null));
  return e;
}
const r2 = v => Math.round(v * 100) / 100;
const pathOf = (pts, close = true) => pts.length ? 'M' + pts.map(p => r2(p[0]) + ' ' + r2(p[1])).join('L') + (close ? 'Z' : '') : '';
const line = (pts, w = 2, col = WH, op) => el('path', { d: pathOf(pts, false), fill: 'none', stroke: col, 'stroke-width': w, 'stroke-opacity': op });
const rect = (x, y, w, h, a) => el('rect', { x: r2(x), y: r2(y), width: r2(w), height: r2(h), ...a });
const ring = (x, y, r, col = WH, w = 2) => el('circle', { cx: r2(x), cy: r2(y), r, fill: 'none', stroke: col, 'stroke-width': w });

let ctx;
export function textWidth(s, size) {
  ctx ??= document.createElement('canvas').getContext('2d');
  ctx.font = `bold 100px ${FONT}`;
  return ctx.measureText(s).width * size / 100;
}
function text(s, x, y, size = 24, fill = WH, anchor) {
  const t = el('text', { x: r2(x), y: r2(y), 'font-size': size, fill, 'text-anchor': anchor, 'font-family': FONT, 'font-weight': 'bold',
    stroke: '#000', 'stroke-opacity': .75, 'stroke-width': 5, 'paint-order': 'stroke', 'stroke-linejoin': 'round' });
  t.textContent = s;
  return t;
}
/** Shrink text until it fits, but not below `min`. */
const fitSize = (s, max, size, min = 11) => Math.max(min, Math.min(size, size * max / Math.max(1, textWidth(s, size))));
/** Lighten colours that would vanish on the dark page. */
function readable(hex) {
  let c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  for (let i = 0; i < 12 && c[0] * .3 + c[1] * .59 + c[2] * .11 < 130; i++) c = c.map(v => v + (255 - v) * .15);
  return '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
}
const two = v => +v.toPrecision(2);
const commas = v => v.toLocaleString('en-US', { maximumFractionDigits: 20 });
const millions = m => m >= 1e12 ? commas(+(m / 1e12).toPrecision(3)) + ' billion km' : commas(+(m / 1e9).toPrecision(3)) + ' million km';
export const width = m => m >= 1e9 ? millions(m) : m >= 1e4 ? commas(Math.round(m / 1e3)) + ' km' : m >= 999.5 ? r1(m / 1e3) + ' km' : m >= 10 ? Math.round(m) + ' m' : m >= 1 ? r1(m) + ' m' : m >= .1 ? Math.round(m * 100) + ' cm' : r1(m * 100) + ' cm';
/** A length to three digits, for real sizes: 1.75 m, 828 m, 2.74 km. */
export const dim = m => { if (m >= 1e9) return millions(m); const [v, u] = m >= 1e3 ? [m / 1e3, 'km'] : m >= 1 ? [m, 'm'] : m >= .01 ? [m * 100, 'cm'] : [m * 1000, 'mm']; return `${commas(v >= 100 ? Math.round(v) : +v.toPrecision(3))} ${u}`; };
export const capital = t => t[0].toUpperCase() + t.slice(1);
const r1 = v => Math.round(v * 10) / 10;

/* ---------- shapes ---------- */
function thin(pts, tol = .3) {
  const out = [];
  let q;
  for (const p of pts) if (!q || Math.abs(p[0] - q[0]) >= tol || Math.abs(p[1] - q[1]) >= tol) out.push(q = p);
  return out;
}
/** Clip a closed ring to a rectangle (Sutherland-Hodgman). Cuts are exact, so edges inside the rectangle don't move. */
function clip(pts, [x0, y0, x1, y1]) {
  for (const [ax, lim, s] of [[0, x0, 1], [0, x1, -1], [1, y0, 1], [1, y1, -1]]) {
    const out = [], inside = p => s * (p[ax] - lim) >= 0;
    pts.forEach((b, i) => {
      const a = pts[(i || pts.length) - 1];
      if (inside(a) !== inside(b)) { const t = (lim - a[ax]) / (b[ax] - a[ax]), o = a[1 - ax] + t * (b[1 - ax] - a[1 - ax]); out.push(ax ? [o, lim] : [lim, o]); }
      if (inside(b)) out.push(b);
    });
    pts = out;
    if (!pts.length) break;
  }
  return pts;
}
const starPts = s => Array.from({ length: 10 }, (_, j) => { const a = Math.PI / 2 + j * Math.PI / 5, r = s.radius * (j % 2 ? .382 : 1); return [s.cx + r * Math.cos(a), s.cy + r * Math.sin(a)]; });

/** Draw cleaned shapes. ox, oy = where the shape's 0,0 lands; k = units per metre; win = visible rectangle. */
export function drawShapes(shapes, { ox, oy, k, win, recolor }) {
  const M = 200, far = win && [win[0] - M, win[1] - M, win[2] + M, win[3] + M], g = el('g');
  const X = x => ox + x * k, Y = y => oy - y * k;
  const off = (a, b, c, d) => far && (Math.max(a, c) < far[0] || Math.min(a, c) > far[2] || Math.max(b, d) < far[1] || Math.min(b, d) > far[3]);
  for (const s of shapes) {
    if (s.min_px_per_m && k < s.min_px_per_m) continue;
    const a = { fill: recolor ? recolor(s.fill) : s.fill };
    if (s.stroke && s.stroke_width) Object.assign(a, { stroke: s.stroke, 'stroke-width': r2(Math.max(.8, s.stroke_width * k)), 'stroke-linejoin': 'round' });
    if (recolor) Object.assign(a, { stroke: WH, 'stroke-width': .8 });
    if (s.type === 'polygon' || s.type === 'star') {
      const rings = (s.type === 'star' ? [starPts(s)] : [s.points, ...s.holes]).map(r => {
        let q = r.map(([x, y]) => [X(x), Y(y)]);
        if (q.length > 40) q = thin(q);
        return far ? clip(q, far) : q;
      });
      if (rings[0].length > 2) g.append(el('path', { d: rings.filter(r => r.length > 2).map(r => pathOf(r)).join(''), 'fill-rule': 'evenodd', ...a }));
    } else if (s.type === 'rect') {
      let x = X(s.x), y = Y(s.y + s.height), w = s.width * k, h = s.height * k;
      if (off(x, y, x + w, y + h)) continue;
      // Hairlines such as a flagpole stay visible, as in the original.
      if (w < .8 && h > 1.5) { x -= (.8 - w) / 2; w = .8; } else if (h < .8 && w > 1.5) { y -= (.8 - h) / 2; h = .8; }
      if (far) { // huge numbers make some browsers wobble, so trim what can't be seen
        const nx = Math.max(x, far[0] - 1e4), ny = Math.max(y, far[1] - 1e4);
        w = Math.min(x + w, far[2] + 1e4) - nx; h = Math.min(y + h, far[3] + 1e4) - ny; x = nx; y = ny;
      }
      g.append(rect(x, y, w, h, { rx: s.radius ? r2(Math.min(s.radius * k, w / 2, h / 2)) : null, ...a }));
    } else if (s.type === 'ellipse') {
      if (off(X(s.cx - s.rx), Y(s.cy + s.ry), X(s.cx + s.rx), Y(s.cy - s.ry))) continue;
      g.append(el('ellipse', { cx: r2(X(s.cx)), cy: r2(Y(s.cy)), rx: r2(s.rx * k), ry: r2(s.ry * k), ...a }));
    } else if (s.type === 'line') {
      g.append(el('path', { d: pathOf(s.points.map(([x, y]) => [X(x), Y(y)]), false), fill: 'none', stroke: s.stroke, 'stroke-width': r2(Math.max(.8, s.stroke_width * k)), 'stroke-linejoin': 'round' }));
    }
  }
  return g;
}

const turnWay = (r, ccw) => (r.reduce((s, [x, y], i) => { const [u, v] = r[(i + 1) % r.length]; return s + x * v - u * y; }, 0) > 0) === ccw ? r : [...r].reverse();
/** The closed rings of a shape, in metres. The first is the outline, the rest are holes. */
const ringsOf = s => s.type === 'polygon' ? [s.points, ...s.holes] : s.type === 'star' ? [starPts(s)]
  : s.type === 'rect' ? [[[s.x, s.y], [s.x + s.width, s.y], [s.x + s.width, s.y + s.height], [s.x, s.y + s.height]]]
  : [Array.from({ length: 72 }, (_, i) => [s.cx + s.rx * Math.cos(i * Math.PI / 36), s.cy + s.ry * Math.sin(i * Math.PI / 36)])];
/** Metres to km, with extra points on long straight edges so they can follow the Moon's curve. */
const bend = (r, closed, at) => r.flatMap((p, i) => {
  const q = r[(i + 1) % r.length], n = closed || i < r.length - 1 ? Math.min(60, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 40000)) || 1 : 1;
  return Array.from({ length: n }, (_, j) => [(p[0] + (q[0] - p[0]) * j / n) / 1000 + at[0], (p[1] + (q[1] - p[1]) * j / n) / 1000 + at[1]]);
});
/** Outline of any object's top view, projected onto the photo. `at` is an offset in km from `normal`. */
function moonShape(o, normal, at, sw, alpha, wrapped) {
  let d = '', lines = '', visible = true;
  const proj = (r, closed) => {
    const pts = bend(r, closed, at);
    if (wrapped) { const w = wrapRing(pts, normal); if (w.fix) d += pathOf(w.fix); return thin(w.px, .25); }
    const out = placeOnMoon(pts, normal);
    visible &&= out.visible;
    return thin(out.px, .25);
  };
  for (const s of o.top) {
    if (s.type === 'line') { if (!wrapped) lines += pathOf(proj(s.points, false), false); continue; }
    ringsOf(s).forEach((r, i) => { const q = proj(turnWay(r, !i), true); if (q.length > 2) d += pathOf(q); });
  }
  const col = o.color, g = el('g', { 'clip-path': wrapped ? 'url(#moon-edge)' : null, stroke: col, 'stroke-width': sw, 'stroke-linejoin': 'round' });
  if (d) g.append(el('path', { d, fill: col, 'fill-opacity': alpha }));
  if (lines) g.append(el('path', { d: lines, fill: 'none' }));
  return { node: g, visible };
}

/** Everything on the round Moon, ready to be turned. Returns turn(rotation), which gives { node, seen: [{ o, box, mid }] } in photo pixels, where mid is a point well inside the part that shows. */
export function globeShapes(m) {
  const list = [...m.placed.map(p => ({ o: p.object, normal: p.normal })), ...(m.largeFits ? [{ o: m.large, normal: m.plan.normal }] : [])];
  const items = list.map(({ o, normal }) => ({ o, inner: onGlobe(samples(o, 16), normal), rings: o.top.filter(s => s.type !== 'line').flatMap(s => ringsOf(s).map((r, i) => onGlobe(thin(bend(turnWay(r, !i), true, [0, 0]), r.length > 60 ? 3 : 0), normal)).filter(g => g.points.length > 2)) }));
  const start = m.plan && onGlobe(frameRing(m.plan, 1, 1.4), m.plan.normal); // where the zoom goes
  return rotation => {
    const node = el('g', {}, el('clipPath', { id: 'ball-edge' }, el('path', { d: pathOf(LIMB) }))), seen = [];
    for (const { o, rings, inner } of items) {
      let d = '', box = null;
      for (const g of rings) {
        const w = turnRing(g, rotation);
        if (w.fix) d += pathOf(w.fix);
        if (w.seen) box = box ? { x0: Math.min(box.x0, w.seen.x0), x1: Math.max(box.x1, w.seen.x1), y0: Math.min(box.y0, w.seen.y0), y1: Math.max(box.y1, w.seen.y1) } : w.seen;
        d += pathOf(thin(w.px, .5));
      }
      if (!box) continue;
      const pts = turnPoints(inner, rotation), all = pts.reduce((a, p) => a + p[2], 0), at = [0, 1].map(i => pts.reduce((a, p) => a + p[i] * p[2], 0) / all), off = p => Math.hypot(p[0] - at[0], p[1] - at[1]);
      seen.push({ o, box, mid: pts.length ? pts.reduce((a, p) => off(p) < off(a) ? p : a) : [(box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2] });
      node.append(el('g', { 'clip-path': 'url(#ball-edge)' }, el('path', { d, fill: o.color, 'fill-opacity': .6, stroke: o.color, 'stroke-width': 1.2, 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke' })));
    }
    const s = start && turnRing(start, rotation);
    if (s?.seen && !s.px.some(p => Math.hypot(p[0] - DISC.cx, p[1] - DISC.cy) > DISC.width * .52)) node.append(el('path', { d: pathOf(s.px), fill: 'none', stroke: OR, 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke' }));
    return { node, seen };
  };
}
/** The names while the Moon turns, on the screen: each in the middle of the part that shows, and higher when it would touch another. `space` is where the Moon is. */
export function globeNames(seen, [a, , , d, x, y], W) {
  const taken = [], g = el('g'), fs = clamp(W * .019, 15, 26);
  for (const { o, box, mid: at } of [...seen].sort((p, q) => q.box.y1 - p.box.y1)) {
    const s = short(o), z = fitSize(s, W * .4, fs, 9), w = textWidth(s, z), mid = [at[0] * a + x, at[1] * d + y], big = Math.max(box.x1 - box.x0, box.y1 - box.y0) * a, cx = clamp(mid[0], w / 2 + 12, W - w / 2 - 12);
    let ty = big > 40 ? mid[1] + z * .3 : mid[1] - big / 2 - 14;
    for (const t of taken) if (cx + w / 2 + 6 > t.x0 && cx - w / 2 - 6 < t.x1 && Math.abs(ty - t.y) < z * 1.2) ty = t.y - z * 1.2;
    taken.push({ x0: cx - w / 2, x1: cx + w / 2, y: ty });
    if (big <= 40 || mid[1] - ty > z) g.append(line([mid, [cx, ty + 4]], 1.2, WH, .9));
    const t = text(s, cx, ty, r2(z), readable(o.color), 'middle'); t.dataset.id = o.id; g.append(t);
  }
  return g;
}

/* ---------- the plan for a picture ---------- */
/** moon: up to five big objects. Those bigger than the Moon stand beside it, the rest lie on it. zoom: up to 30 that also show in the zoom. Any order, and either can be empty: people can zoom into an empty Moon too. */
export function buildModel({ moon, zoom }) {
  if (moon.length > MAX_MOON || zoom.length > MAX_ZOOM) throw new Error('Too many objects at once.');
  const plan = zoom.length ? planZoom(zoom) : planZoom([NOTHING], 1500), all = zoom.length ? plan.list : [], large = all[0] ?? null, small = all.at(-1) ?? null;
  let largeFits = false, largeBox = null;
  if (large) {
    const on = placeOnMoon(extent(large.top).map(([x, y]) => [x / 1000, y / 1000]), plan.normal);
    largeBox = bbox(on.px); largeFits = on.visible && largeBox.y1 <= 1215 && largeBox.x0 >= 40;
  }
  const giants = moon.filter(beside), flat = moon.filter(o => !beside(o));
  // The usual spots on the photo first. When something is too big for them, use the whole round Moon.
  let fit = flat.some(o => longest(o) > LIMITS.moonMetres) || flat.reduce((a, o) => a + o.size_m.width, 0) > 1.5 * LIMITS.moonMetres ? null : planMoon(flat, large, large ? plan.center : undefined);
  if (!fit || fit.overflow.length) { const w = planWrap(flat, largeFits ? largeBox : null); if (!fit || w.overflow.length < fit.overflow.length) fit = w; }
  const { placed, overflow } = fit;
  return { all, large, small, plan, placed, giants: planBeside(giants), round: giants.length > 0 || placed.some(p => p.wrapped), largeFits, largeBox, overflow: [...overflow, ...(large && !largeFits ? [large] : [])] };
}

/* ---------- label placement ---------- */
const hit = (a, b, m = 3) => a.x0 - m < b.x1 && a.x1 + m > b.x0 && a.y0 - m < b.y1 && a.y1 + m > b.y0;
function segHitsBox([p, q], b, m = 4) {
  let t0 = 0, t1 = 1;
  for (const [d, a, lo, hi] of [[q[0] - p[0], p[0], b.x0 - m, b.x1 + m], [q[1] - p[1], p[1], b.y0 - m, b.y1 + m]]) {
    if (Math.abs(d) < 1e-9) { if (a < lo || a > hi) return false; continue; }
    const u = (lo - a) / d, v = (hi - a) / d;
    t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
  }
  return t0 <= t1;
}
const side = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
const cross = ([a, b], [c, d]) => side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;

/* ---------- names on the photo ---------- */
/**
 * Names, in photo pixels. `f` makes them bigger on small screens. `area` is the part of the photo that names can use, and `area.blocked` the boxes in it that other things need.
 * On small screens `spreadNames` puts the names that don't fit on their object all over the Moon. `prev` is where they were at the last scale.
 */
function moonNames(m, f, area, base, prev) {
  const { roof, floor, left, right, blocked } = area, small = f > 1;
  const { plan } = m, out = [], labels = [...blocked], leads = [], later = [], boxes = m.placed.map(p => ({ id: p.object.id, ...p.box }));
  const big = 24 * f, sub = (small ? 21 : 18) * f, stroke = 1.8 * f;
  const write = (s, x, y, size, fill = WH) => { const t = text(s, x, y, r2(size), fill, 'middle'); t.setAttribute('stroke-width', r2(5 * f)); return t; };
  if (m.largeFits) boxes.push({ id: m.large.id, ...m.largeBox });
  const others = m.all.slice(1);
  if (others.length) {
    const s = others.length > 2 ? `${others.length} MORE OBJECTS` : others.map(o => short(o).toUpperCase()).join(' + '), note = others.length > 1 ? 'in a row here' : 'here';
    const start = [TX + 4, placeOnMoon([[plan.targetX, plan.anchorY]], plan.normal).px[0][1] - 3];
    if (small) later.push({ id: 'more', s, notes: [note, ''], col: OR, box: { x0: start[0], x1: start[0], y0: start[1], y1: start[1] + 6 } });
    else {
      const size = fitSize(s, 420, big, 8), w = Math.max(textWidth(s, size), textWidth(note, sub)), x = Math.min(1745, right - w / 2), y = 690, lead = [[x - 10, y + 34], start];
      out.push(line(lead, stroke, WH, .9), write(s, x, y, size, OR), write(note, x, y + 26, sub, '#f2f2f2'));
      labels.push({ x0: x - w / 2, x1: x + w / 2, y0: y - 20, y1: y + 31 }); leads.push(lead);
    }
  }
  const named = (o, box) => { const n = box.width < 1.5 && box.height < 1.5 ? 'too small to see' : `${moonShare(o)} of the Moon`; return { id: o.id, o, box, s: (o.name.length > 14 ? short(o) : o.name).toUpperCase(), notes: small ? [n, moonShare(o), ''] : [n], col: readable(o.color) }; };
  for (const p of m.placed) {
    const o = p.object, s = o.name.toUpperCase(), bw = p.box.width, unit = textWidth(s, 1), [cx, cy] = p.mid ?? [(p.box.x0 + p.box.x1) / 2, (p.box.y0 + p.box.y1) / 2];
    const [size, dx, dy] = f === 1 && INSIDE[o.id] || [Math.max(Math.min(46, bw * .98 / unit, p.box.height * .3, 14 + bw * .09), Math.min(big, bw * .9 / unit, p.box.height * .3)), 0, 0];
    if (size < Math.max(25, big * .85) || bw < 60) { later.push(named(o, p.box)); continue; }
    const w = unit * size, zs = Math.max(15, size * .5, sub * .9), share = [`${moonShare(o)} of the Moon`, moonShare(o)].find(t => textWidth(t, zs) < Math.max(bw * .8, w)); // how much of the Moon it covers
    const at = (x, y) => ({ x, y, x0: x - w / 2, x1: x + w / 2, y0: y - size * .8, y1: y + (share ? zs * 1.6 : 5) });
    let spot = at(cx + dx, cy + (dy || size * .3));
    const busy = plan ? [...labels, { x0: TX - 90, x1: TX + 40, y0: 815, y1: 910 }] : labels; // names, and the start of the zoom
    if (p.seen && busy.some(t => hit(spot, t, 8))) { // slide to the nearest free place on a wrapped country
      let near = Infinity;
      for (const [x, y] of p.seen) { const q = at(x, y), d = Math.hypot(x - cx, y - cy); if (d < near && q.x0 > left && q.x1 < right && !busy.some(t => hit(q, t, 8))) { near = d; spot = q; } }
    }
    out.push(write(s, spot.x, spot.y, size));
    if (share) out.push(write(share, spot.x, spot.y + zs * 1.35, zs));
    const half = Math.max(w, share ? textWidth(share, zs) : 0) / 2;
    labels.push({ ...spot, x0: spot.x - half, x1: spot.x + half });
  }
  if (m.largeFits) later.push(named(m.large, m.largeBox));
  const add = ({ s, col }, { x, y, l, note }) => out.push(line(l, stroke, WH, .9), write(s, x, y, big, col), ...(note ? [write(note, x, y + 26 * f, sub, '#f2f2f2')] : []));
  if (small) {
    const spots = spreadNames(later, { f, big, sub, area, labels, objects: boxes, floor: m.round ? Infinity : PHOTO_END, prev });
    for (const n of later) if (spots.has(n.id)) add(n, spots.get(n.id));
    return { node: el('g', {}, out), spots };
  }
  const tries = [later, [...later].reverse()].map(order => {
    const L = [...labels], D = [...leads], made = [];
    let total = 0;
    for (const n of order) {
      const { o, s, notes: [note], box } = n, cx = (box.x0 + box.x1) / 2, w = Math.max(textWidth(s, big), textWidth(note, sub));
      let best = null;
      search: for (let y = Math.min(box.y0 - 80, base); y > roof + big; y -= 30) for (const dx of [-15, -45, 15, -80, 45, -120, 90, -170, 140, -230, -330, 230]) {
        const x = Math.max(left + w / 2, Math.min(right - w / 2, cx + dx)), b = { x0: x - w / 2, x1: x + w / 2, y0: y - 20, y1: y + 31 }, l = [[x, y + 34], [cx, box.y0 - 5]];
        const cost = L.filter(t => hit(b, t, 8)).length * 10 + D.filter(t => segHitsBox(t, b, 6)).length * 6 + L.filter(t => segHitsBox(l, t)).length * 6
          + D.filter(t => cross(l, t)).length * 4 + boxes.filter(t => t.id !== o.id && hit(b, t)).length * 3 + boxes.filter(t => t.id !== o.id && segHitsBox(l, t, 1)).length * 2;
        if (!best || cost < best.cost) best = { cost, x, y, b, l, note };
        if (!cost) break search;
      }
      if (!best) continue;
      total += best.cost; L.push(best.b); D.push(best.l); made.push([n, best]);
    }
    return { total, made };
  });
  for (const [n, spot] of (tries[1].total < tries[0].total ? tries[1] : tries[0]).made) add(n, spot);
  return { node: el('g', {}, out) };
}

const PHOTO_END = 1215; // below this the photo is black, not Moon
/**
 * Small screens: a place for each name, spread over the whole Moon and away from the things it names, with a line back to its own thing.
 * Every name tries a grid of places. Then each one moves again, now that it knows where the others are. Returns a Map of id to place.
 * When there is no room, a name loses the line under it first. One that would still cover another name is left out.
 */
function spreadNames(names, { f, big, sub, area, labels, objects, floor, prev }) {
  const { left, right, blocked } = area, roof = Math.max(area.roof, DISC.cy - DISC.height / 2), end = Math.min(area.floor, floor, DISC.cy + DISC.height / 2);
  const px = v => v / f * 12.5 / 24, unit = 24 * f / 12.5, OVER = 1000, spots = new Map(); // px: photo pixels to screen pixels. OVER: the cost of covering a name
  const mid = b => [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2], far = (a, b) => px(Math.hypot(a[0] - b[0], a[1] - b[1]));
  const leave = (b, to, pad) => { // where a line from the middle of a box to a point comes out of the box
    const c = mid(b), dx = to[0] - c[0], dy = to[1] - c[1], u = Math.min(1, ((b.x1 - b.x0) / 2 + pad) / Math.abs(dx || 1e-9), ((b.y1 - b.y0) / 2 + pad) / Math.abs(dy || 1e-9));
    return [c[0] + dx * u, c[1] + dy * u];
  };
  const targets = names.map(n => mid(n.box)), free = labels.filter(b => !blocked.includes(b));
  const place = n => {
    const target = n.mid ?? mid(n.box), tiny = px(Math.max(n.box.x1 - n.box.x0, n.box.y1 - n.box.y0)) < 24, was = prev?.get(n.id);
    const others = [...spots].filter(([id]) => id !== n.id).map(([, p]) => p), L = [...labels, ...others.map(p => p.b)], D = others.map(p => p.l), near = [...free, ...others.map(p => p.b)].map(mid), rest = objects.filter(b => b.id !== n.id);
    let best = null;
    for (const note of n.notes) {
      const w = Math.max(textWidth(n.s, big), note ? textWidth(note, sub) : 0), up = 20 * f, down = (note ? 31 : 6) * f, x0 = left + w / 2, x1 = right - w / 2;
      const cols = Math.max(1, Math.ceil(px(x1 - x0) / 20));
      for (let y = roof + up; y <= end - down; y += 16 * unit) for (let c = 0; c <= cols; c++) {
        const x = x0 + (x1 - x0) * c / cols, b = { x0: x - w / 2, x1: x + w / 2, y0: y - up, y1: y + down }, m = mid(b);
        const l = [leave(b, target, 3 * f), tiny ? leave(n.box, m, 3 * f) : target];
        const off = [[b.x0, b.y0], [b.x1, b.y0], [b.x0, b.y1], [b.x1, b.y1]].filter(([x, y]) => Math.hypot(x - DISC.cx, y - DISC.cy) > DISC.width / 2).length;
        let cost = off * 5 + far(m, target) / 90 + (was ? Math.min(4, far(m, [was.x, was.y]) / 40) : 0);
        for (const t of L) if (hit(b, t, 10 * f)) cost += OVER;
        if (best && cost >= best.cost) continue; // already worse, so skip the slower checks
        for (const t of L) if (segHitsBox(l, t)) cost += 30;
        for (const t of D) cost += (segHitsBox(t, b, 6) ? 30 : 0) + (cross(l, t) ? 12 : 0);
        for (const t of rest) cost += (hit(b, t) ? 12 : 0) + (segHitsBox(l, t, 1) ? 16 : 0);
        if (hit(b, n.box, 12 * f)) cost += 20;
        for (const t of near) cost += 9 * Math.exp(-far(m, t) / 70);
        for (const t of targets) cost += 5 * Math.exp(-far(m, t) / 60);
        if (!best || cost < best.cost) best = { cost, x, y, b, l, note };
      }
      if (best && best.cost < OVER) break;
    }
    if (best && best.cost < OVER) spots.set(n.id, best); else spots.delete(n.id);
  };
  for (let round = 0; round < 3; round++) names.forEach(place);
  return spots;
}

/* ---------- one view of the zoom ---------- */
function scaleBar(x, y, k) { // k = units per metre
  let L = 10 ** Math.floor(Math.log10(120 / k));
  L *= L * 5 * k < 120 ? 5 : L * 2 * k < 120 ? 2 : 1;
  const l = L * k, d = pathOf([[x, y - 5], [x, y], [x + l, y], [x + l, y - 5]], false);
  const s = L >= 1000 ? commas(+(L / 1000).toPrecision(1)) + ' km' : L >= 1 ? +L.toPrecision(1) + ' m' : L >= .01 ? +(L * 100).toPrecision(1) + ' cm' : +(L * 1000).toPrecision(1) + ' mm';
  return { node: el('g', { fill: 'none' }, el('path', { d, stroke: '#000', 'stroke-width': 6 }), el('path', { d, stroke: WH, 'stroke-width': 2.6 }), text(s, x, y - 11, 17)), box: { x0: x, x1: x + l, y0: y - 28, y1: y } };
}

/** The ground and the objects in a view, without names. v: { kind, pxPerM, x: the target, originY }. */
let billFaces = 0;
/** Bills laid side by side, seen from above, with the middle of them all at ox, oy. Up close each has its face. Further out, lines mark every bill, then every 10, 100 and so on, each both ways. */
function drawBills(o, ox, oy, k, win) {
  const { cols, rows, last, width: fw, depth: fd, bill } = o.flat, w = bill.width * k, d = bill.depth * k, x0 = ox - fw / 2 * k, y0 = oy - fd / 2 * k, g = drawShapes(o.top, { ox, oy, k, win });
  const near = clamp((w - 12) / 14);
  if (near) {
    const id = `bill-${billFaces = (billFaces + 1) % 1000}`, all = drawShapes(o.top, { ox, oy, k, win });
    for (const n of all.children) n.setAttribute('fill', `url(#${id})`);
    all.setAttribute('opacity', r2(near));
    g.append(el('pattern', { id, patternUnits: 'userSpaceOnUse', x: x0, y: y0, width: w, height: d }, drawShapes(bill.face, { ox: w / 2, oy: d / 2, k })), all);
  }
  for (let step = 1; step < rows; step *= 10) {
    const seen = clamp((step * d - 3) / 9);
    if (!seen) continue;
    const X = step * w, Y = step * d, lines = [], right = Math.min(win[2], x0 + cols * w), left = Math.max(win[0], x0), roof = Math.max(win[1], y0), end = y0 + (last < cols ? rows - 1 : rows) * d;
    for (let i = Math.max(1, Math.ceil((left - x0) / X)); x0 + i * X < right && i * step < cols; i++) { const x = r2(x0 + i * X), floor = Math.min(win[3], i * step <= last ? y0 + rows * d : end); if (floor > roof) lines.push(`M${x} ${r2(roof)}V${r2(floor)}`); }
    for (let i = Math.max(1, Math.ceil((roof - y0) / Y)); y0 + i * Y < win[3] && i * step < rows; i++) if (right > left) lines.push(`M${r2(left)} ${r2(y0 + i * Y)}H${r2(right)}`);
    g.append(el('path', { d: lines.join(''), fill: 'none', stroke: '#5f7657', 'stroke-width': step > 1 || w < 60 ? 1 : 1.5, opacity: r2(seen * (step * d > 60 ? .75 : .5)) }));
  }
  return g;
}
function drawScene(m, v, win, row) {
  const sideView = v.kind === 'side', g = [rect(win[0], win[1], win[2] - win[0], win[3] - win[1], { fill: sideView ? '#050506' : '#121214' })];
  if (sideView) g.push(rect(win[0], v.originY, win[2] - win[0], win[3] - v.originY, { fill: '#111113' }), rect(win[0], v.originY, win[2] - win[0], 1.5, { fill: '#fff', 'fill-opacity': .35 }));
  for (const { o, x, y } of row) g.push(!sideView && o.flat ? drawBills(o, x, y, v.pxPerM, win) : drawShapes(sideView ? o.side : o.top, { ox: x, oy: y, k: v.pxPerM, win, recolor: o === m.large && o.kind === 'area' ? f => f === o.color ? '#adbfdb' : f : null }));
  return g;
}
/** The objects that show in a view, biggest first. x, y = where the object's 0,0 lands. box = the whole object, seen = the part in the window. */
export function inRow(m, v, win) {
  const k = v.pxPerM, tx = v.x, ground = v.originY, sideView = v.kind === 'side', out = [];
  for (const o of m.all) {
    if (sideView && !hasSide(o)) continue;
    const x = tx + (sideView ? m.plan.groundSpots : m.plan.spots).get(o.id) * k, y = o === m.large && !sideView ? ground + m.plan.anchorY * 1000 * k : ground;
    const e = sizeBox(o, sideView), box = { x0: x + e.x0 * k, x1: x + e.x1 * k, y0: y - e.y1 * k, y1: y - e.y0 * k };
    const seen = (!sideView && o === m.large && largeInView(m, v, win)) || { x0: Math.max(box.x0, win[0]), x1: Math.min(box.x1, win[2]), y0: Math.max(box.y0, win[1]), y1: Math.min(box.y1, win[3]) };
    if (seen.x1 <= seen.x0 || seen.y1 <= seen.y0) continue;
    const w = (seen.x1 - seen.x0) / (win[2] - win[0]), h = (seen.y1 - seen.y0) / (win[3] - win[1]);
    out.push({ o, x, y, box, seen, w, h, shows: (seen.x1 - seen.x0) / (box.x1 - box.x0), big: Math.max(seen.x1 - seen.x0, seen.y1 - seen.y0), whole: box.x0 >= win[0] - .5 && box.x1 <= win[2] + .5 && box.y0 >= win[1] - .5 && box.y1 <= win[3] + .5 });
  }
  return out;
}
const sizeBoxes = new WeakMap();
function sizeBox(o, sideView) {
  if (!sizeBoxes.has(o)) sizeBoxes.set(o, {});
  return sizeBoxes.get(o)[sideView] ??= bbox(extent(sideView ? o.side : o.top));
}
/** The part of the large object that shows in a top view, as a box, or null. */
function largeInView(m, v, win) {
  const k = v.pxPerM, ox = v.x - m.plan.targetX * 1000 * k, oy = v.originY + m.plan.anchorY * 1000 * k;
  let b = null;
  for (const s of m.large.top) {
    const e = extent([s]), eb = bbox(e), r = s.type === 'polygon' ? s.points : [[eb.x0, eb.y0], [eb.x1, eb.y0], [eb.x1, eb.y1], [eb.x0, eb.y1]];
    const q = clip(r.map(([x, y]) => [ox + x * k, oy - y * k]), win);
    if (q.length > 2) { const c = bbox(q); b = b ? { x0: Math.min(b.x0, c.x0), x1: Math.max(b.x1, c.x1), y0: Math.min(b.y0, c.y0), y1: Math.max(b.y1, c.y1) } : c; }
  }
  return b;
}
/** The words for a stop in the zoom on a screen W x H: how wide the view is, and what it shows. -1 is the whole Moon, 0 and up are the views. */
export function caption(m, i, cam) {
  const { plan } = m;
  if (i < -1) return spaceCaption(m, cam, cam.pre + i + 1);
  const n = m.all.length + m.placed.length + m.giants.row.length;
  if (i < 0) return { width: '', see: !n ? 'What would you put on the Moon?' : `${n === 1 ? 'One object' : n + ' objects'}, true to scale` };
  const v = cam.view(i), row = inRow(m, v, [0, 0, cam.W, cam.H]), across = width(cam.W / v.pxPerM) + ' wide', top = v.kind === 'top';
  if (!m.all.length) return { width: across, see: 'What would you put here?' };
  const most = list => list.reduce((a, r) => !a || Math.max(r.w, r.h) > Math.max(a.w, a.h) ? r : a, null);
  if (i === cam.last) return { width: across, see: capital(inWords(m.small)) };
  const whole = most(row.filter(r => r.whole)), part = most(row.filter(r => !r.whole && r.shows > .25)), all = whole && (Math.max(whole.w, whole.h) >= .3 || !part) ? whole : null, hero = all ?? part;
  if (top && hero?.o.flat && Math.max(hero.w, hero.h) >= .08) return { width: across, see: `${hero.o.flat.count > 1 ? `${all ? 'All' : 'Some of'} ${hero.o.flat.count.toLocaleString('en-US')} bills laid flat` : 'One bill'}: ${hero.o.flat.covers.replace(' ', '\u00a0')}${all ? '' : ' in all'}` };
  const see = !top && plan.views[i - 1]?.kind === 'top' ? 'Now seen from the ground' : !hero || Math.max(hero.w, hero.h) < .08 ? top ? 'Looking straight down' : 'Looking from the ground' : all ? `All of ${inWords(all.o)}` : `Right beside ${inWords(part.o)}`;
  return { width: across, see };
}

/* ---------- the full-screen player: one steady camera from the whole photo to the smallest object ---------- */
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, u) => a + (b - a) * u;
/** The objects on the Moon, in photo pixels. The photo itself is a separate image, so it stays smooth. */
export function moonShapes(m) {
  const { plan } = m, g = el('g', { 'pointer-events': 'none' });
  if (m.placed.some(p => p.wrapped)) g.append(el('clipPath', { id: 'moon-edge' }, el('path', { d: pathOf(LIMB) })));
  for (const p of m.placed) { const big = m.placed.indexOf(p) < 2; g.append(moonShape(p.object, p.normal, [0, 0], big ? 2 : 1.2, big ? .45 : .7, p.wrapped).node); }
  if (m.largeFits) g.append(moonShape(m.large, plan.normal, [0, 0], 1, .7).node);
  for (const o of m.all.slice(1)) if (o.size_m.width / 1000 * plan.photoPxPerKm >= .5) g.append(moonShape(o, plan.normal, [plan.targetX + plan.spots.get(o.id) / 1000, plan.anchorY], 1, .7).node);
  for (const n of g.querySelectorAll('path')) n.setAttribute('vector-effect', 'non-scaling-stroke');
  return g;
}
/**
 * Names on the photo for a camera, as a list of { from, node }: use the last one whose `from` is not above the photo's scale. Names are drawn for one scale, so a round Moon
 * that starts small has several sets. `busy` is a list of boxes on the screen, in pixels, that names must stay clear of. The ruler in the corner is one more.
 */
export function moonLabels(m, cam, busy = []) {
  const base = m.placed.some(p => p.wrapped) ? 1900 : 690;
  let prev;
  return cam.nameViews.map((view, i) => {
    const { s } = view, f = Math.max(1, 12.5 / (24 * s)), pad = f > 1 ? 10 : 12, views = [view, ...cam.nameViews.slice(i + 1, i + 2)]; // these names stay up until the next set, so they must fit both
    const X = v => views.map(({ s, x }) => (v - x) / s), Y = v => views.map(({ s, y }) => (v - y) / s);
    const area = { roof: Math.max(...Y(cam.top), f > 1 ? -Infinity : 20), floor: Math.min(...Y(cam.H - 8)), left: Math.max(...X(pad)), right: Math.min(...X(cam.W - pad)),
      blocked: f > 1 ? [...busy, ...(m.round ? [{ x0: 0, x1: 150, y0: barY(cam.W, cam.H) - 46, y1: barY(cam.W, cam.H) + 14 }] : [])].map(b => ({ x0: Math.min(...X(b.x0)), x1: Math.max(...X(b.x1)), y0: Math.min(...Y(b.y0)), y1: Math.max(...Y(b.y1)) })) : [] };
    const { node, spots } = moonNames(m, f, area, base, prev);
    prev = spots;
    return { from: i ? s * .98 : 0, node };
  });
}
const SPACE_STEP = .45; // how much closer each view gets on the way in to the Moon, as a power of e
/**
 * The camera for a screen W x H, as photoCamera below. When something is bigger than the Moon or wraps around it, it starts further out:
 * position 0 shows the whole round Moon with the bigger objects beside it, and `pre` is the photo.
 */
export function makeCamera(m, W, H, top = 0, low = DOCK) {
  const inner = photoCamera(m, W, H, top, low), { s0, p0 } = inner;
  const whole = { s: s0, x: p0[0], y: p0[1] };
  const { x0, x1, height, row } = m.giants, D = 2 * MOON_R * 1000, small = W < 640, fs = clamp(W * .019, 15, 26);
  const l = small ? 14 : 24, r = W - l, t = top + fs + 14, b = Math.max(t + 60, small ? H - low - (row.length ? 38 + 18 * Math.max(1, row.filter(r => apart('moon', r.o.id)).length) : 0) : H - low + 24); // clear of the caption, the note about distances and the buttons
  const near = Math.min(s0, (r - l) / DISC.width, (b - t) / DISC.height); // the whole round Moon fills the space
  const fit = [near, 0, 0, near, (l + r) / 2 - DISC.cx * near, (t + b) / 2 - DISC.cy * near]; // the photo, moved so that the whole Moon would show. For turning it.
  if (!m.round) return { ...inner, pre: 0, nameViews: [whole], fit };
  const k0 = Math.min((r - l) / (x1 - x0), (b - t) / height), sA = Math.min(k0 * D / DISC.width, s0 * .97);
  const pre = clamp(Math.round(Math.log(s0 / sA) / SPACE_STEP), 2, 60);
  const from = [(l + r) / 2 - (x0 + x1) / 2 * k0, (t + b) / 2], to = [p0[0] + DISC.cx * s0, p0[1] + DISC.cy * s0];
  const space = pos => {
    const s = sA * (s0 / sA) ** (pos / pre), f = (s - sA) / (s0 - sA);
    return { s, k: s * DISC.width / D, x: mix(from[0], to[0], f), y: mix(from[1], to[1], f), op: clamp((pre - pos) / .6) };
  };
  const sets = Math.ceil(Math.log(s0 / near) / Math.log(1.25)); // the Moon grows on the way in, so the names are laid out again each time it is a quarter bigger
  const nameViews = Array.from({ length: sets }, (_, i) => space(pre * Math.log(near * (s0 / near) ** (i / sets) / sA) / Math.log(s0 / sA))).map(v => ({ s: v.s, x: v.x - DISC.cx * v.s, y: v.y - DISC.cy * v.s }));
  return { ...inner, pre, fit, nameViews: [...nameViews, whole], start: inner.start + pre, end: inner.end + pre, space, at(pos) {
    if (pos >= pre) return { ...inner.at(pos - pre), sky: 1 };
    const v = space(pos), names = row.length ? clamp((v.s / near - .9) / .1) : 1;
    v.named = names;
    return { photo: [v.s, 0, 0, v.s, v.x - DISC.cx * v.s, v.y - DISC.cy * v.s], sky: clamp(pos - pre + 1), names, scenes: [], space: v, view: Math.min(-1, Math.round(pos) - pre - 1) };
  } };
}
/** The objects beside the Moon with their names, in screen pixels. The Moon itself is an image under this. */
export function drawBeside(m, v, W, H, top, ruler = true) {
  const g = el('g', { opacity: v.op < 1 ? r2(v.op) : null }), win = [0, 0, W, H], fs = clamp(W * .019, 15, 26), low = [], names = [], R = MOON_R * 1000 * v.k;
  for (const { o, x } of m.giants.row) {
    const w = o.size_m.width * v.k, h = o.size_m.height * v.k, cx = v.x + x * v.k;
    if (cx + w / 2 < 0 || v.y + h / 2 < 0 || v.y - h / 2 > H) continue;
    g.append(drawShapes(o.side, { ox: cx, oy: v.y + h / 2, k: v.k, win }));
    names.push({ s: short(o), a: Math.max(0, cx - w / 2), b: cx + w / 2, y: v.y - h / 2, big: Math.max(w, h) });
  }
  if (names.length) names.push({ s: 'The Moon', a: v.x - R, b: v.x + R, y: v.y - R, big: 2 * R, moon: true });
  for (const n of names.reverse()) { // smallest first: they sit lowest, and a bigger one's name moves up when they would touch
    const z = fitSize(n.s, W * .5, fs, 9), w = textWidth(n.s, z), x = clamp((n.a + n.b) / 2, w / 2 + 12, W - w / 2 - 12), tiny = n.big < 10, o = (n.moon ? 1 : clamp((n.big - .035 * W) / (.03 * W))) * clamp(1 - 2 * (v.named ?? 0)); // the names on the Moon take over
    if (!o || (n.b - n.a < w * .35 && n.a === 0)) continue; // too small to name yet, or nearly off the left side
    let y = n.y - (tiny ? 18 : 12);
    for (const q of names) if (q.big < .3 * H && x + w / 2 > q.a && x - w / 2 < q.b) y = Math.min(y, q.y - 8); // clear of small neighbours
    y = Math.max(top + fs, y);
    for (const t of low) if (x + w / 2 + 10 > t.x0 && x - w / 2 - 10 < t.x1 && Math.abs(y - t.y) < z * 1.25) y = t.y - z * 1.25;
    if (n.moon && tiny) g.append(ring(v.x, v.y, 12, OR, 2.5));
    if (y < fs + 6) continue;
    low.push({ x0: x - w / 2, x1: x + w / 2, y });
    const t = text(n.s, x, y, r2(z), n.moon && tiny ? OR : WH, 'middle');
    if (o < 1) t.setAttribute('opacity', r2(o));
    g.append(t);
  }
  if (ruler) g.append(scaleBar(16, barY(W, H), v.k).node);
  return g;
}
/**
 * How far apart the things beside the Moon really are, for a camera's `space`: a list of [from, to, distance], from the Moon outwards, of what is on the screen right now.
 * Made-up things have no distance. null when nothing beside the Moon is on the screen.
 */
export function realGaps(m, v, W) {
  const seen = m.giants.row.filter(({ o, x }) => v.x + (x + o.size_m.width / 2) * v.k > .04 * W).map(r => r.o);
  if (!seen.length) return null;
  const real = [{ id: 'moon', name: 'Moon' }, ...seen.reverse().filter(o => apart('moon', o.id))];
  return real.slice(1).map((o, i) => [real[i].name.replace(/^The /, ''), o.name.replace(/^The /, ''), distanceText(apart(real[i].id, o.id))]);
}
function spaceCaption(m, cam, pos) {
  const v = cam.space(pos), seen = m.giants.row.filter(({ o, x }) => v.x + (x + o.size_m.width / 2) * v.k > .04 * cam.W), says = o => inWords(o).replace(/^The /, 'the ');
  return { width: width(cam.W / v.k) + ' wide', see: seen.length ? `The Moon beside ${seen.length > 2 ? `${says(seen[0].o)} and ${seen.length - 1} more` : seen.map(r => says(r.o)).join(' and ')}` : 'The whole Moon' };
}
/**
 * The camera for a screen W x H, with `top` pixels taken by the caption and `low` by the buttons. Position 0 is the whole photo, `start` is view 1 and `end` is the last view.
 * The frame never changes size: every view is exactly as wide as the screen.
 */
function photoCamera(m, W, H, top, low) {
  const { plan } = m;
  const s0 = Math.min(W / 1920, H / 1280), p0 = [(W - 1920 * s0) / 2, Math.max(0, Math.min((H - 1280 * s0) / 2, H - 1280 * s0 - low))]; // in the middle, but above the buttons when there is room
  const floor = Math.min(.82 * H, .5 * H + .16 * W, H - low - 10);
  // The planned views, then as many more as it takes to end on the smallest object, large and in the middle.
  const { width: sw, height: sh, depth: sd } = plan.list.at(-1).size_m, isSide = plan.mode === 'turn', end = plan.views.at(-1), room = Math.max(Math.min(80, .45 * H), isSide ? floor - top - 40 : H - top - low);
  const close = Math.min(end.widthM, Math.max(sw / .55, (isSide ? sh : sd) * W / room)), more = Math.max(1, Math.ceil(Math.log(end.widthM / close) / .3)), middle = .5 - sw / 2 / close;
  const views = [...plan.views, ...Array.from({ length: more }, (_, i) => ({ kind: end.kind, widthM: end.widthM * (close / end.widthM) ** ((i + 1) / more) }))], L = views.length - 1, kOf = v => W / v.widthM;
  const at = placeOnMoon([[plan.targetX, plan.anchorY], [plan.targetX + 1, plan.anchorY], [plan.targetX, plan.anchorY + 1]], plan.normal).px;
  const T = at[0], e = [at[1][0] - T[0], at[1][1] - T[1]], n = [at[2][0] - T[0], at[2][1] - T[1]];
  // Near its edge the Moon is seen at a slant. N straightens the photo at the target, so it ends as the flat view 1.
  const det = e[0] * n[1] - n[0] * e[1], km = plan.photoPxPerKm, N = [n[1] / det * km, e[1] / det * km, -n[0] / det * km, -e[0] / det * km];
  const s1 = kOf(views[0]) * 1000 / km, ratio = Math.log(views[1].zoom / views[0].zoom) || .4;
  const start = clamp(Math.round(Math.log(s1 / s0) / ratio), 4, 12);
  const line = i => mix(P.lineFrac, middle, clamp((i - L + more) / more));
  const flat = (i, u) => { // between view i and i + 1 (0-based)
    const a = views[i], b = views[Math.min(L, i + 1)], k = kOf(a) * (kOf(b) / kOf(a)) ** u;
    const one = (kind, op) => ({ kind, op, v: { kind, pxPerM: k, x: mix(line(i), line(Math.min(L, i + 1)), u) * W, originY: kind === 'side' ? floor : H / 2 } });
    return a.kind === b.kind ? [one(a.kind, 1)] : [one(a.kind, 1), one(b.kind, clamp((u - .35) / .3))].filter(x => x.op);
  };
  return { W, H, s0, p0, top, target: T, start, end: start + L, last: L, view: i => flat(i, 0)[0].v, at(pos) {
    if (pos >= start) { const i = Math.min(L, Math.floor(pos - start + 1e-9)); return { scenes: flat(i, clamp(pos - start - i)), view: clamp(Math.round(pos - start), 0, L) }; }
    const u = pos / start, s = s0 * (s1 / s0) ** u, f = (s - s0) / (s1 - s0), w = u * u * (3 - 2 * u);
    const M = [mix(1, N[0], w), mix(0, N[1], w), mix(0, N[2], w), mix(1, N[3], w)].map(v => v * s);
    const px = mix(p0[0] + T[0] * s0, line(0) * W, f), py = mix(p0[1] + T[1] * s0, H / 2, f);
    const fade = clamp((pos - (start - 1.6)) / 1.5);
    return { photo: [...M, px - M[0] * T[0] - M[2] * T[1], py - M[1] * T[0] - M[3] * T[1]], names: clamp(1 - u / .22), // View 1 fades in on the same spot and at the same size as the photo under it.
      scenes: fade ? [{ kind: 'top', op: fade, v: { kind: 'top', pxPerM: s * km / 1000, x: px, originY: py } }] : [], view: -1 };
  } };
}
/** View 1's frame, drawn on the photo at the start so people can see where the zoom is headed. */
export function frameOnMoon(m, W, H) {
  const { plan } = m;
  return el('path', { d: pathOf(placeOnMoon(frameRing(plan, W, H), plan.normal).px), fill: 'none', stroke: OR, 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke' });
}
function frameRing(plan, W, H) {
  const w = plan.views[0].widthM / 1000, h = Math.min(w * H / W, 1200), x = plan.targetX - P.lineFrac * w, t = plan.anchorY + h / 2, y = t - h, r = [];
  for (const [a, b] of [[[x, t], [x + w, t]], [[x + w, t], [x + w, y]], [[x + w, y], [x, y]], [[x, y], [x, t]]]) for (let i = 0; i < 8; i++) r.push([mix(a[0], b[0], i / 8), mix(a[1], b[1], i / 8)]);
  return r;
}
/** One flat scene with its names, in screen pixels. Names keep one size and glide with their objects. `top` is the room the caption and buttons need. */
export function drawFrame(m, { v, kind, op }, W, H, top, ruler = true) {
  const win = [0, 0, W, H], k = v.pxPerM, row = inRow(m, v, win), g = el('g', { opacity: op < 1 ? r2(op) : null }, drawScene(m, v, win, row));
  const isTop = kind === 'top', fs = clamp(W * .019, 15, 26);
  const say = (s, x, y, o = 1, max = W - 24, col = WH, id) => { const z = fitSize(s, max, fs, 9), w = textWidth(s, z), t = text(s, clamp(x, w / 2 + 12, Math.max(w / 2 + 12, W - w / 2 - 12)), y, r2(z), col, 'middle'); if (o < 1) t.setAttribute('opacity', r2(o)); if (id) t.dataset.id = id; g.append(t); };
  // Small names first: they sit lowest. A bigger object's name slides up when it would touch one.
  const low = [], roof = top + fs;
  for (const { o, box, seen, big, shows } of [...row].reverse()) {
    const s = short(o), z = fitSize(s, W * .5, fs, 9), w = textWidth(s, z), vis = seen.x1 - seen.x0, cut = box.x0 < 0 ? clamp((vis - w * .7) / (w * .5)) : 1;
    const o1 = clamp((big - .035 * W) / (.03 * W)) * cut * clamp((shows - .2) / .12);
    if (!o1 || (!ruler && (o1 < .9 || big < .1 * W))) continue; // small pictures only name what is easy to see
    const x = clamp((seen.x0 + seen.x1) / 2, w / 2 + 12, W - w / 2 - 12);
    let y = Math.max(roof, box.y0 - 12);
    if (isTop && box.y0 < roof) y = Math.max(roof, mix(seen.y0, seen.y1, .3));
    for (const t of low) { const touch = Math.min(x + w / 2, t.x1) - Math.max(x - w / 2, t.x0) + 14; if (touch > 0 && y > t.y - z * 1.25) y = mix(y, t.y - z * 1.25, clamp(touch / 28)); }
    if (y < (ruler ? fs + 6 : roof - 4)) continue;
    low.push({ x0: x - w / 2, x1: x + w / 2, y });
    say(s, x, y, o1, W * .5, WH, o.id);
  }
  // Nothing big enough to name yet: circle the spot where the zoom is headed.
  const lead = row.reduce((a, r) => !a || r.big > a.big ? r : a, null), faint = lead ? clamp((.05 * W - lead.big) / (.02 * W)) : 0;
  if (faint) { const x = clamp((lead.box.x0 + lead.box.x1) / 2, 14, W - 14), c = ring(x, (lead.box.y0 + lead.box.y1) / 2, Math.max(12, lead.big / 2 + 8), OR, 2.5); c.setAttribute('opacity', r2(faint)); g.append(c); say(`${short(lead.o)} is here`, x, (lead.box.y0 + lead.box.y1) / 2 - Math.max(12, lead.big / 2 + 8) - 10, faint, W - 24, OR); }
  if (ruler) g.append(scaleBar(16, barY(W, H), k).node);
  g.quiet = m.all.length ? faint : 1; // nothing to look at yet, so the player hurries on
  return g;
}

/* ---------- the whole zoom in one tall picture ---------- */
/** Where the zoom is headed at a position: the target's spot on the screen, and pixels per metre there. */
export function aim(m, cam, pos) {
  const { photo, scenes } = cam.at(pos);
  if (!photo) { const { v } = scenes.at(-1); return { k: v.pxPerM, x: v.x, y: v.originY }; }
  const [a, b, c, d, e, f] = photo, [x, y] = cam.target;
  return { k: Math.sqrt(Math.abs(a * d - b * c)) * m.plan.photoPxPerKm / 1000, x: a * x + c * y + e, y: b * x + d * y + f };
}
const STEP_IN = 9, STEP_MIN = 1.3, FEWEST = 8; // how many times closer one step can get, the least that is worth a step, and the fewest steps
/** The positions worth showing: the whole Moon, each object when it fills its view, the last view, and enough in between that no step is too big a jump. */
function stops(m, cam) {
  const whole = p => { // never between the view from above and the view from the ground
    const i = p - cam.start, turn = m.plan.tops - 1;
    return m.plan.mode === 'turn' && i > turn && i < turn + 1 ? cam.start + turn + Math.round(i - turn) : p;
  }, wide = p => cam.W / aim(m, cam, p).k, best = new Map(), win = [0, 0, cam.W, cam.H];
  for (let p = cam.start; p <= cam.end; p += .1) {
    const { scenes } = cam.at(p);
    if (scenes.length === 1) for (const r of inRow(m, scenes[0].v, win)) if (r.whole && r.w <= .6 && r.box.y0 >= cam.top + 16) best.set(r.o, p);
  }
  let list = [0];
  for (const p of [...best.values()].sort((a, b) => a - b)) if (wide(list.at(-1)) / wide(p) >= STEP_MIN) list.push(p);
  while (list.length > 1 && wide(list.at(-1)) / wide(cam.end) < STEP_MIN) list.pop();
  list.push(cam.end);
  const jump = i => wide(list[i]) / wide(list[i + 1]);
  for (;;) {
    const i = list.slice(1).reduce((a, _, j) => jump(j) > jump(a) ? j : a, 0);
    if (jump(i) <= STEP_IN && list.length >= FEWEST) return list;
    const n = Math.max(2, Math.ceil(Math.log(jump(i)) / Math.log(STEP_IN))), more = [];
    for (let j = 1; j < n; j++) {
      const goal = wide(list[i]) * jump(i) ** (-j / n);
      let a = list[i], b = list[i + 1];
      for (let q = 0; q < 24; q++) { const c = (a + b) / 2; if (wide(c) > goal) a = c; else b = c; }
      more.push(whole(b));
    }
    list.splice(i + 1, 0, ...more);
  }
}
/** Every step of the zoom, one under the other. The yellow box in each step is what the next one shows. It is drawn by the same camera as the zoom, so it is what people will see. */
export function zoomStrip(m) {
  const W = 300, H = 150, GAP = 30, cam = makeCamera(m, W, H, 22, 12), list = stops(m, cam), aims = list.map(p => aim(m, cam, p)), yOf = i => i * (H + GAP);
  const svg = el('svg', { viewBox: `0 0 ${W} ${yOf(list.length) - GAP}`, role: 'img', 'aria-label': `The zoom in ${list.length} steps, from the whole Moon to ${inWords(m.small)}` }), over = el('g');
  const shapes = moonShapes(m);
  list.forEach((p, i) => {
    const f = cam.at(p), y = yOf(i), box = el('svg', { x: 0, y, width: W, height: H, viewBox: `0 0 ${W} ${H}` }, rect(0, 0, W, H, { fill: '#000' }));
    if (f.photo) {
      const t = `matrix(${f.photo.map(v => +v.toFixed(5)).join(' ')})`, s = f.photo[0];
      if (m.round) box.append(el('image', { href: 'assets/moon-round.webp', x: 20, y: 204, width: 1884, height: 1896, transform: t }));
      if (f.sky !== 0) box.append(el('image', { href: 'assets/moon.jpg', width: 1920, height: 1280, transform: t, opacity: f.sky ?? 1 }));
      const g = shapes.cloneNode(true), used = []; g.setAttribute('transform', t); box.append(g);
      if (f.space) box.append(drawBeside(m, f.space, W, H, cam.top, false));
      if (!f.space || f.names) for (const { object: o, box: b } of m.placed) {
        const z = fitSize(short(o), 110, 13, 9), half = textWidth(short(o), z) / 2, cx = (b.x0 + b.x1) / 2 * s + f.photo[4], cy = (b.y0 + b.y1) / 2 * s + f.photo[5] + 4, x = clamp(cx, half + 6, W - half - 6);
        const at = { x0: x - half, x1: x + half, y0: cy - z, y1: cy };
        if ((b.x1 - b.x0) * s < 8 || cx < 0 || cx > W || cy < 38 || cy > H - 6 || used.some(u => hit(u, at))) continue;
        used.push(at); box.append(text(short(o), x, cy, z, WH, 'middle'));
      }
    }
    box.append(...f.scenes.map(v => drawFrame(m, v, W, H, cam.top, false)));
    svg.append(box, rect(.75, y + .75, W - 1.5, H - 1.5, { fill: 'none', stroke: '#fff', 'stroke-opacity': .28, 'stroke-width': 1.5, rx: 3 }));
    if (i < list.length - 1) {
      const a = aims[i], b = aims[i + 1], q = a.k / b.k, x0 = clamp(a.x - b.x * q, 1, W - 3), x1 = clamp(a.x + (W - b.x) * q, x0 + 2, W - 1), y0 = clamp(a.y - b.y * q, 1, H - 3), y1 = clamp(a.y + (H - b.y) * q, y0 + 2, H - 1), next = yOf(i + 1);
      over.append(el('path', { d: pathOf([[x0, y + y1], [x1, y + y1], [W, next], [0, next]]), fill: OR, 'fill-opacity': .2 }), line([[x0, y + y1], [0, next]], 1, OR, .6), line([[x1, y + y1], [W, next]], 1, OR, .6),
        rect(x0, y + y0, x1 - x0, y1 - y0, { fill: OR, 'fill-opacity': x1 - x0 < 5 ? 1 : .08, stroke: OR, 'stroke-width': 1.6 }));
      if (x1 - x0 < 9) over.append(ring((x0 + x1) / 2, y + (y0 + y1) / 2, 7, OR, 1.6)); // too small to see: circle it
    }
    over.append(text(String(i + 1), 8, y + 17, 13, OR), text(`${width(W / aims[i].k)} wide`, 12 + textWidth(String(i + 1), 13), y + 17, 13));
  });
  svg.append(over);
  return svg;
}
