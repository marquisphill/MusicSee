// Reads, checks and cleans an object file. Files come from strangers' AIs: treat them as data only.
import { bbox, ringArea, lonLatToMetres } from './geometry.mjs?v=be926c5c';

export const LIMITS = { bytes: 400_000, shapes: 600, points: 20_000, maxMetres: 3e12, maxArea: 26_000_000, moonMetres: 3_000_000, minMetres: 0.01, zoomMetres: 300_000 };
/** Too big to lie on the Moon, so it stands beside it. Places never do: they wrap around the Moon instead. */
export const beside = o => o.kind === 'structure' && Math.max(o.size_m.width, o.size_m.depth, o.size_m.height) > LIMITS.moonMetres;
const COLOR = /^#[0-9a-f]{6}$/i;
const num = v => typeof v === 'number' && Number.isFinite(v);
const pt = p => Array.isArray(p) && p.length === 2 && num(p[0]) && num(p[1]);
const text = (v, max) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '';

/** Pull JSON out of whatever the user pasted: raw JSON, or a reply with a code block around it. */
export function extractJson(input) {
  const a = input.indexOf('{'), b = input.lastIndexOf('}');
  if (a < 0 || b < a) throw new Error('No object file found in that text.');
  try { return JSON.parse(input.slice(a, b + 1)); }
  catch { throw new Error('That file is not valid JSON. Ask your AI to fix it and send the whole file again.'); }
}

/** The words and the math that go with an object, or null. Every step is { title, text }. */
function readDescription(raw) {
  const steps = list => (Array.isArray(list) ? list : []).slice(0, 10).map(s => ({ title: text(s?.title, 40), text: text(s?.text, 400) })).filter(s => s.title && s.text);
  const d = { summary: text(raw?.summary, 240), math: steps(raw?.math), guesses: steps(raw?.guesses) };
  return d.summary || d.math.length || d.guesses.length ? d : null;
}

const FORMATS = ['moon-zoom-object', 'moon-scale-object']; // the second is the old name, so files made with an earlier prompt still open
/**
 * Returns { object, errors, warnings }. `object` is null if there are errors. All lengths are metres.
 * `describe`: refuse a file with no description. Used for every new object; ones a visitor saved before descriptions existed still open.
 */
export function readObject(input, { describe = false } = {}) {
  const errors = [], warnings = [];
  const fail = () => ({ object: null, errors, warnings });
  let raw = input;
  if (typeof input === 'string') {
    if (input.length > LIMITS.bytes) { errors.push('The file is too big (limit 400 KB).'); return fail(); }
    try { raw = extractJson(input); } catch (e) { errors.push(e.message); return fail(); }
  }
  if (!raw || typeof raw !== 'object' || !FORMATS.includes(raw.format) || raw.version !== 1) {
    errors.push('This is not a moon-zoom-object version 1 file.'); return fail();
  }
  const name = text(raw.name, 40);
  if (!name) errors.push('The object needs a name.');
  const kind = raw.kind === 'area' || raw.kind === 'structure' ? raw.kind : null;
  if (!kind) errors.push('"kind" must be "area" or "structure".');
  const s = raw.size_m || {};
  const size = { width: s.width, depth: s.depth, height: s.height ?? 0 };
  if (!num(size.width) || !num(size.depth) || !num(size.height) || size.width <= 0 || size.depth <= 0 || size.height < 0) {
    errors.push('"size_m" needs width, depth and height in metres.'); return fail();
  }
  const longest = Math.max(size.width, size.depth, size.height);
  if (kind === 'area' && longest > LIMITS.maxArea) errors.push('Too big: a place can be up to 26,000 km across.');
  else if (longest > LIMITS.maxMetres) errors.push('Too big (limit 3 billion km, about the size of the largest stars).');
  if (longest < LIMITS.minMetres) errors.push('Too small (limit 1 cm).');

  const color = COLOR.test(raw.color) ? raw.color.toLowerCase() : '#8cd9ff';
  const geo = collectGeo(raw.top);
  const budget = { shapes: 0, points: 0 };
  const top = cleanShapes(raw.top, 'top', color, geo, budget, errors);
  const side = cleanShapes(raw.side, 'side', color, null, budget, errors);
  if (!top.length) errors.push('The object needs at least one "top" shape.');
  if (kind === 'structure' && (!side.length || size.height <= 0)) errors.push('A structure needs "side" shapes and a height.');
  const description = readDescription(raw.description);
  if (describe) {
    if (!description?.summary) errors.push('"description" needs a "summary": one or two sentences about the object.');
    if (!description?.math.length) errors.push('"description" needs "math": the steps from the real numbers to the size drawn, each with a "title" and "text".');
    if (!description?.guesses.length) errors.push('"description" needs "guesses": what is estimated or simplified, each with a "title" and "text".');
  }
  if (errors.length) return fail();

  centre(top, true);
  if (side.length) centre(side, false);
  const tb = bbox(extent(top));
  compare('width', tb.width, size.width); compare('depth', tb.height, size.depth);
  if (side.length) {
    const sb = bbox(extent(side));
    compare('side view width', sb.width, size.width); compare('height', sb.y1, size.height);
    if (sb.y0 < -0.02 * size.height) warnings.push('Part of the side view is below ground.');
  }
  let area_km2 = null;
  if (kind === 'area') { // details drawn on top of the outline must not count twice
    const sum = top.reduce((a, o) => a + shapeArea(o), 0) / 1e6, once = covered(top) / 1e6;
    area_km2 = once > 0 && once < .985 * sum ? once : sum;
  }
  const published = num(raw.published_area_km2) && raw.published_area_km2 > 0 ? raw.published_area_km2 : null;
  const areaRatio = area_km2 && published ? area_km2 / published : null;
  if (areaRatio && Math.abs(areaRatio - 1) > 0.05)
    warnings.push(`The outline's area is ${Math.round(Math.abs(areaRatio - 1) * 100)}% ${areaRatio < 1 ? 'smaller' : 'larger'} than the published area.`);

  // Zoomable objects go on the Moon and in the zoom. The rest only go on the Moon.
  let zoomable = typeof raw.zoomable === 'boolean' ? raw.zoomable : longest <= 100_000;
  if (zoomable && longest > LIMITS.zoomMetres) { zoomable = false; warnings.push('It is too big for the zoom (limit 300 km), so it only shows with the big objects.'); }
  if (!zoomable && longest < 3000) warnings.push('The file says this is a Moon-only object, but it is too small to see there without the zoom.');

  const sources = (Array.isArray(raw.sources) ? raw.sources : []).slice(0, 8)
    .map(x => ({ title: text(x?.title, 120), url: /^https:\/\//.test(x?.url) ? String(x.url).slice(0, 300) : '' })).filter(x => x.title);
  if (!sources.length) warnings.push('No sources are listed for the size.');
  const id = (text(raw.id, 60) || name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'object';
  return { errors, warnings, object: {
    format: 'moon-zoom-object', version: 1, id, name, subtitle: text(raw.subtitle, 40), color, kind, zoomable, size_m: size,
    published_area_km2: published, area_km2, top, side, sources, description, accuracy_note: text(raw.accuracy_note, 300),
    ...(/^[a-z-]{1,40}$/.test(raw.category) ? { category: raw.category } : {}),
    ...(num(raw.zoom_anchor_y_m) ? { zoom_anchor_y_m: raw.zoom_anchor_y_m } : {}) } };

  function compare(label, got, want) {
    if (want > 0 && Math.abs(got / want - 1) > 0.05)
      warnings.push(`The drawing's ${label} is ${fmt(got)}, but the file says ${fmt(want)}. The drawing is what gets shown.`);
  }
}

const shapeArea = o => o.type === 'polygon' ? ringArea(o.points) - o.holes.reduce((h, r) => h + ringArea(r), 0)
  : o.type === 'rect' ? o.width * o.height : o.type === 'ellipse' ? Math.PI * o.rx * o.ry : 0;

/** Make an area outline match its published area exactly. Only do this when the user asks for it. */
export function scaleToPublishedArea(object) {
  if (!object.area_km2 || !object.published_area_km2) return object;
  const k = Math.sqrt(object.published_area_km2 / object.area_km2), o = structuredClone(object);
  for (const s of o.top) {
    if (s.points) s.points = s.points.map(([x, y]) => [x * k, y * k]);
    if (s.holes) s.holes = s.holes.map(r => r.map(([x, y]) => [x * k, y * k]));
    for (const f of ['x', 'y', 'width', 'height', 'cx', 'cy', 'rx', 'ry', 'radius', 'stroke_width']) if (s[f]) s[f] *= k;
  }
  o.size_m.width *= k; o.size_m.depth *= k; o.area_km2 = o.published_area_km2;
  if (o.zoom_anchor_y_m != null) o.zoom_anchor_y_m *= k;
  return o;
}

/* ---------- share of the Moon ---------- */
export const MOON_KM2 = 37_930_000; // 4 pi r^2 with r = 1,737.4 km
/** Area inside a list of shapes in square metres, overlaps counted once. Shapes that are nowhere near each other, such as small islands, are measured on their own, so none slips between the lines below. */
function covered(shapes) {
  const groups = [];
  for (const s of shapes) {
    let mine = { list: [s], box: bbox(extent([s])) };
    for (let i = 0; i < groups.length; i++) { // joining one group can make it touch another, so start again
      const { box: b, list } = groups[i], a = mine.box;
      if (a.x0 > b.x1 || a.x1 < b.x0 || a.y0 > b.y1 || a.y1 < b.y0) continue;
      mine = { list: [...list, ...mine.list], box: bbox([[a.x0, a.y0], [a.x1, a.y1], [b.x0, b.y0], [b.x1, b.y1]]) };
      groups.splice(i, 1); i = -1;
    }
    groups.push(mine);
  }
  return groups.reduce((sum, { list }) => sum + (list.length > 1 ? together(list) : shapeArea(list[0])), 0);
}
function together(shapes) {
  const b = bbox(extent(shapes)), n = 240, step = b.height / n;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const y = b.y0 + (i + .5) * step, spans = [];
    for (const s of shapes) {
      if (s.type === 'rect') { if (y >= s.y && y <= s.y + s.height) spans.push([s.x, s.x + s.width]); continue; }
      if (s.type === 'ellipse' || s.type === 'star') { const [rx, ry] = s.type === 'star' ? [s.radius * .6, s.radius * .6] : [s.rx, s.ry], u = 1 - ((y - s.cy) / ry) ** 2; if (u > 0) spans.push([s.cx - rx * Math.sqrt(u), s.cx + rx * Math.sqrt(u)]); continue; }
      if (s.type !== 'polygon') continue;
      const xs = [];
      for (const r of [s.points, ...s.holes]) r.forEach(([x1, y1], j) => { const [x2, y2] = r[(j + 1) % r.length]; if ((y1 > y) !== (y2 > y)) xs.push(x1 + (y - y1) / (y2 - y1) * (x2 - x1)); });
      xs.sort((p, q) => p - q);
      for (let j = 0; j + 1 < xs.length; j += 2) spans.push([xs[j], xs[j + 1]]);
    }
    spans.sort((p, q) => p[0] - q[0]);
    let end = -Infinity;
    for (const [p, q] of spans) { if (q > end) { sum += q - Math.max(p, end); end = q; } }
  }
  return sum * step;
}
const footprints = new WeakMap();
/** Ground the object covers, in square km. Outlines have an exact area. Drawn objects are measured from their top view, overlaps counted once. */
export function footprint(o) {
  if (o.area_km2) return o.area_km2;
  if (footprints.has(o)) return footprints.get(o);
  const km2 = covered(o.top) / 1e6 || o.size_m.width * o.size_m.depth / 1e6;
  footprints.set(o, km2);
  return km2;
}
/** "1.8%", or "1 in 90 billion" when a percentage would be all zeros. */
export function moonShare(o) {
  const f = footprint(o) / MOON_KM2;
  if (f >= 1e-5) return `${+(f * 100).toPrecision(2)}%`;
  const n = 1 / f, e = Math.min(5, Math.floor(Math.log10(n) / 3)), v = +(n / 1000 ** e).toPrecision(2);
  return `1 in ${v.toLocaleString('en-US')} ${['', 'thousand', 'million', 'billion', 'trillion', 'quadrillion'][e]}`;
}

/** "41 Moons across": how an object beside the Moon compares with it. */
export function moonsAcross(o) {
  const n = Math.max(o.size_m.width, o.size_m.depth, o.size_m.height) / 3_474_800;
  return `${n >= 1e6 ? +(n / 1e6).toPrecision(2) + ' million' : (n >= 10 ? Math.round(+n.toPrecision(3)) : +n.toPrecision(2)).toLocaleString('en-US')} Moons ${o.size_m.height > 2 * o.size_m.width ? 'tall' : 'across'}`;
}

/** Points that bound a list of cleaned shapes. */
export function extent(shapes) {
  return shapes.flatMap(s =>
    s.type === 'polygon' || s.type === 'line' ? s.points
    : s.type === 'rect' ? [[s.x, s.y], [s.x + s.width, s.y + s.height]]
    : s.type === 'ellipse' ? [[s.cx - s.rx, s.cy - s.ry], [s.cx + s.rx, s.cy + s.ry]]
    : [[s.cx - s.radius, s.cy - s.radius], [s.cx + s.radius, s.cy + s.radius]]);
}

export function fmt(m) {
  const f = (v, u) => `${v >= 100 ? Math.round(v).toLocaleString('en-US') : +v.toPrecision(2)} ${u}`;
  return m >= 1e12 ? f(m / 1e12, 'billion km') : m >= 1e9 ? f(m / 1e9, 'million km') : m >= 1000 ? f(m / 1000, 'km') : m >= 1 ? f(m, 'm') : f(m * 100, 'cm');
}

function collectGeo(list) {
  const pts = (Array.isArray(list) ? list : []).filter(s => s?.type === 'geo_polygon' && Array.isArray(s.lonlat)).flatMap(s => s.lonlat.filter(pt));
  if (!pts.length) return null;
  const b = bbox(pts); return [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
}

function cleanShapes(list, view, color, geo, budget, errors) {
  if (list == null) return [];
  if (!Array.isArray(list)) { errors.push(`"${view}" must be a list of shapes.`); return []; }
  const out = [];
  for (const s of list) {
    if (++budget.shapes > LIMITS.shapes) { errors.push('Too many shapes (limit 600).'); return out; }
    const bad = why => errors.push(`${view} shape ${out.length + 1}: ${why}`);
    const ring = (r, min) => {
      if (!Array.isArray(r) || r.length < min || !r.every(pt)) return null;
      budget.points += r.length; return r.map(p => [p[0], p[1]]);
    };
    const c = {};
    if (s?.type === 'polygon') {
      c.type = 'polygon'; c.points = ring(s.points, 3); c.holes = (Array.isArray(s.holes) ? s.holes : []).map(r => ring(r, 3));
      if (!c.points || c.holes.includes(null)) { bad('polygon points must be [x, y] pairs.'); continue; }
    } else if (s?.type === 'geo_polygon' && view === 'top') {
      const okLL = r => r && r.every(([lo, la]) => Math.abs(lo) <= 360 && Math.abs(la) <= 90);
      const outer = ring(s.lonlat, 3), holes = (Array.isArray(s.holes) ? s.holes : []).map(r => ring(r, 3));
      if (!okLL(outer) || !holes.every(okLL)) { bad('lonlat must be [longitude, latitude] pairs.'); continue; }
      c.type = 'polygon'; c.points = lonLatToMetres(outer, geo); c.holes = holes.map(r => lonLatToMetres(r, geo));
    } else if (s?.type === 'rect') {
      Object.assign(c, { type: 'rect', x: s.x, y: s.y, width: s.width, height: s.height, radius: num(s.radius) ? Math.max(0, s.radius) : 0 });
      if (![c.x, c.y, c.width, c.height].every(num) || c.width <= 0 || c.height <= 0) { bad('rect needs x, y, width and height.'); continue; }
    } else if (s?.type === 'ellipse') {
      Object.assign(c, { type: 'ellipse', cx: s.cx, cy: s.cy, rx: s.rx, ry: s.ry });
      if (![c.cx, c.cy, c.rx, c.ry].every(num) || c.rx <= 0 || c.ry <= 0) { bad('ellipse needs cx, cy, rx and ry.'); continue; }
    } else if (s?.type === 'star') {
      Object.assign(c, { type: 'star', cx: s.cx, cy: s.cy, radius: s.radius });
      if (![c.cx, c.cy, c.radius].every(num) || c.radius <= 0) { bad('star needs cx, cy and radius.'); continue; }
    } else if (s?.type === 'line') {
      c.type = 'line'; c.points = ring(s.points, 2);
      if (!c.points) { bad('line points must be [x, y] pairs.'); continue; }
    } else { bad(`unknown shape type "${text(String(s?.type), 20)}".`); continue; }
    c.fill = c.type === 'line' ? null : COLOR.test(s.fill) ? s.fill : color;
    c.stroke = COLOR.test(s.stroke) ? s.stroke : c.type === 'line' ? color : null;
    c.stroke_width = num(s.stroke_width) && s.stroke_width > 0 ? s.stroke_width : 0;
    c.min_px_per_m = num(s.min_px_per_m) && s.min_px_per_m > 0 ? s.min_px_per_m : 0;
    if (budget.points > LIMITS.points) { errors.push('Too many points (limit 20,000).'); return out; }
    out.push(c);
  }
  return out;
}

// Top view: centre both ways. Side view: centre left-right only; y = 0 stays the ground.
function centre(shapes, both) {
  const b = bbox(extent(shapes)), dx = -(b.x0 + b.x1) / 2, dy = both ? -(b.y0 + b.y1) / 2 : 0;
  const mv = r => r.map(([x, y]) => [x + dx, y + dy]);
  for (const s of shapes) {
    if (s.points) { s.points = mv(s.points); if (s.holes) s.holes = s.holes.map(mv); }
    else if (s.type === 'rect') { s.x += dx; s.y += dy; } else { s.cx += dx; s.cy += dy; }
  }
}
