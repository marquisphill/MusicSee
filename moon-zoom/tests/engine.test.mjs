// Run: node --test tests/
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs';
import * as G from '../engine/geometry.mjs'; import * as O from '../engine/object-format.mjs'; import * as Z from '../engine/plan.mjs'; import * as D from '../engine/debt.mjs';
import { score, scoreAt, average, sizeOf, SIZES, MOON_SLOT, slotOf, slotAt, bySlot, filled, MOON_WIDE, SMALLEST, LARGEST } from '../engine/score.mjs';
import { buildModel } from '../render.js'; import { apart, distanceText } from '../engine/distance.mjs';
const read = p => readFileSync(new URL(p, import.meta.url), 'utf8');
const DESCRIBE = { describe: true }, load = id => { const r = O.readObject(read(`../objects/${id}.json`), DESCRIBE); assert.deepEqual(r.errors, []); return r.object; };
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} got ${a}, want ${b}`);
const scene = JSON.parse(read('./original-scene.json'));
const [L, M, S] = [scene.zoom.large, scene.zoom.medium, scene.zoom.small].map(load);

test('projection matches the original Python', () => {
  for (const g of JSON.parse(read('./golden.json')).place) {
    const n = G.pixelToNormal(...g.anchor); n.forEach((v, i) => near(v, g.normal[i], 1e-9));
    G.placeOnMoon(g.km, n).px.forEach((p, i) => { near(p[0], g.px[i][0], 1e-6); near(p[1], g.px[i][1], 1e-6); });
  }
});
test('every bundled object reads cleanly', () => {
  for (const f of readdirSync(new URL('../objects/', import.meta.url))) {
    const r = O.readObject(read(`../objects/${f}`)); assert.deepEqual([f, r.errors, r.warnings], [f, [], []]);
  }
});
test('default objects land at the sizes printed in the image', () => {
  const want = { texas: [636, 696], portugal: [173, 336], sicily: [166, 107], 'hawaii-big-island': [74, 89], 'lake-okeechobee': [25, 34] };
  const r = Z.planMoon(scene.moon.map(load), L); assert.equal(r.reflowed, false);
  for (const p of r.placed) { near(p.box.width, want[p.object.id][0], 1.2, p.object.id); near(p.box.height, want[p.object.id][1], 1.2, p.object.id); }
});
test('files from a chat reply are read, and lon/lat keeps true area', () => {
  const f = { format: 'moon-zoom-object', version: 1, name: 'Colorado', kind: 'area', size_m: { width: 620000, depth: 450000, height: 0 }, published_area_km2: 269837,
    top: [{ type: 'geo_polygon', lonlat: [[-109.05, 41], [-106, 41], [-102.05, 41], [-102.05, 37], [-106, 37], [-109.05, 37]] }], sources: [{ title: 'USGS', url: 'https://usgs.gov' }] };
  const r = O.readObject('Here you go!\n```json\n' + JSON.stringify(f) + '\n```\nEnjoy'); assert.deepEqual(r.errors, []); near(r.object.area_km2 / 269837, 1, .01);
  near(O.scaleToPublishedArea(r.object).top.reduce((a, s) => a + G.ringArea(s.points), 0) / 1e6, 269837, 1);
});
test('bad files are refused without crashing', () => {
  const ok = { format: 'moon-zoom-object', version: 1, name: 'X', kind: 'area', size_m: { width: 10, depth: 10, height: 0 }, top: [{ type: 'rect', x: 0, y: 0, width: 10, height: 10 }] };
  for (const bad of ['', 'hello', '{', '{}', { ...ok, size_m: null }, { ...ok, top: [] }, { ...ok, top: [null] }, { ...ok, kind: 'structure' }, { ...ok, size_m: { width: 1e8, depth: 1, height: 0 } },
    { ...ok, top: [{ type: 'script' }] }, { ...ok, top: [{ type: 'geo_polygon', lonlat: 'x' }] }, { ...ok, name: 5 }]) assert.ok(O.readObject(bad).errors.length, JSON.stringify(bad));
  const r = O.readObject({ ...ok, color: 'red;}', sources: [{ title: '<b>x', url: 'javascript:alert(1)' }] }).object; assert.equal(r.color, '#8cd9ff'); assert.equal(r.sources[0].url, '');
});
test('an object that cannot fit is reported, not shrunk', () => {
  const big = { ...load('texas'), id: 'texas-2', name: 'Texas 2' }; const r = Z.planMoon([load('texas'), big, load('portugal'), load('sicily')], L);
  assert.ok(r.overflow.length >= 1); assert.ok(r.placed.length >= 2);
});
test('the prompt has exactly one blank to fill', () => {
  const p = read('../prompt/object-prompt.txt'); assert.equal(p.split('NEEDS INPUT').length - 1, 1); assert.match(p, /\[NEEDS INPUT:[^\]]+\]/);
  const ex = [...p.matchAll(/^\{\n[\s\S]*?^\}/gm)].map(m => O.readObject(m[0], DESCRIBE)); assert.ok(ex.length === 3); ex.forEach(r => assert.deepEqual([r.errors, r.warnings], [[], []]));
});
test('rectangles and ellipses count towards area and can be matched to it', () => {
  const r = O.readObject({ format: 'moon-zoom-object', version: 1, name: 'Crater', kind: 'area', size_m: { width: 2000, depth: 1000, height: 0 }, published_area_km2: 2, top: [{ type: 'ellipse', cx: 5, cy: 5, rx: 1000, ry: 500 }], sources: [{ title: 't' }] });
  near(r.object.area_km2, Math.PI / 2, 1e-9); assert.equal(r.warnings.length, 1);
  const o = O.scaleToPublishedArea(r.object); near(Math.PI * o.top[0].rx * o.top[0].ry / 1e6, 2, 1e-9); near(o.size_m.width, o.top[0].rx * 2, 1e-6);
});
test('zoomable objects are told apart from Moon-only ones', () => {
  const f = (m, extra) => O.readObject({ format: 'moon-zoom-object', version: 1, name: 'X', kind: 'area', size_m: { width: m, depth: m, height: 0 }, top: [{ type: 'rect', x: 0, y: 0, width: m, height: m }], sources: [{ title: 't' }], ...extra });
  assert.equal(f(500).object.zoomable, true); assert.equal(f(200e3).object.zoomable, false);
  assert.equal(f(200e3, { zoomable: true }).object.zoomable, true); assert.equal(f(50e3, { zoomable: false }).object.zoomable, false); assert.equal(f(500, { zoomable: 'no' }).object.zoomable, true);
  const big = f(900e3, { zoomable: true }); assert.equal(big.object.zoomable, false); assert.equal(big.warnings.length, 1);
  assert.equal(f(500, { zoomable: false }).warnings.length, 1);
  const p = read('../prompt/object-prompt.txt'), ex = [...p.matchAll(/^\{\n[\s\S]*?^\}/gm)].map(m => JSON.parse(m[0]).zoomable); assert.deepEqual(ex, [false, true, false]);
});
test('share of the Moon', () => {
  assert.equal(O.moonShare(load('texas')), '1.8%'); assert.equal(O.moonShare(load('kazakhstan')), '7.2%'); assert.match(O.moonShare(load('boeing-747')), /^1 in \d+ billion$/);
  near(O.footprint(load('basketball')) * 1e6, Math.PI * .119 ** 2, .0005);
  const plate = O.readObject({ format: 'moon-zoom-object', version: 1, name: 'P', kind: 'area', size_m: { width: 1000, depth: 1000, height: 0 }, top: [{ type: 'rect', x: 0, y: 0, width: 1000, height: 1000 }, { type: 'rect', x: 200, y: 200, width: 500, height: 500 }], sources: [{ title: 't' }] }).object;
  near(plate.area_km2, 1, .01); // a detail on top doesn't count twice
  const isles = O.readObject({ format: 'moon-zoom-object', version: 1, name: 'I', kind: 'area', size_m: { width: 4e6, depth: 2e6, height: 0 }, top: [0, 1, 2, 3, 4].map(i => ({ type: 'rect', x: i * 999000 - 2e6, y: i * 499000 - 1e6, width: 4000, height: 4000 })), sources: [{ title: 't' }] }).object;
  near(isles.area_km2, 80, .1); // tiny islands far apart all count
});
const full = readdirSync(new URL('../objects/', import.meta.url)).map(f => load(f.slice(0, -5)));
const box = (name, w, d, h, zoomable = true) => { const r = O.readObject({ format: 'moon-zoom-object', version: 1, name, kind: h ? 'structure' : 'area', zoomable, size_m: { width: w, depth: d, height: h },
  top: [{ type: 'rect', x: -w / 2, y: -d / 2, width: w, height: d }], side: h ? [{ type: 'rect', x: -w / 2, y: 0, width: w, height: h }] : [], sources: [{ title: 'test' }] }); assert.deepEqual(r.errors, []); return r.object; };
/** Every number is real, the zoom never backs out, and the target is on its spot. Returns the least any view is filled. */
function checkZoom(list, label) {
  const p = Z.planZoom(list); assert.equal(p.views.length, 40, label);
  let least = 1;
  [...p.views, p.finale].forEach((v, i, a) => {
    assert.ok(Object.values(v).every(x => typeof x !== 'number' || (Number.isFinite(x) && x > 0)), label);
    if (i) assert.ok(v.pxPerM >= a[i - 1].pxPerM * .9999, `${label}: view ${i + 1} zooms out`);
    const left = -.76 * v.widthM, high = v.widthM * 190 / 1170;
    least = Math.min(least, Math.max(0, ...list.filter(o => v.kind === 'top' || Z.hasSide(o)).map(o => { const c = p.spots.get(o.id), w = Math.min(left + v.widthM, c + o.size_m.width / 2) - Math.max(left, c - o.size_m.width / 2); return w <= 0 ? 0 : Math.max(w / v.widthM, Math.min(1, (v.kind === 'top' ? o.size_m.depth : o.size_m.height) / high)); })));
  });
  near(G.placeOnMoon([[p.targetX, p.anchorY]], p.normal).px[0][0], Z.LAYOUT.lineX, .01, label);
  p.list.slice(0, -1).forEach((o, i) => { const n = p.list[i + 1]; assert.ok(p.spots.get(o.id) + (i ? o.size_m.width / 2 : 0) <= p.spots.get(n.id) - n.size_m.width / 2 + 1e-6, `${label}: ${o.name} overlaps ${n.name}`); });
  return { p, least };
}
test('the default scene fits, and every view has something big in it', () => {
  const show = JSON.parse(read('example-scene.json')).show.map(load), zoom = show.filter(o => o.zoomable), moon = show.filter(o => !o.zoomable);
  assert.ok(zoom.length <= Z.MAX_ZOOM && moon.length <= Z.MAX_MOON);
  const { p, least } = checkZoom(zoom, 'default'); assert.ok(least >= .35, `least ${least}`);
  assert.deepEqual(Z.planMoon(moon, p.list[0], p.center).overflow, []);
});
test('any number of zoom objects works: each one alone, pairs, and 30 at once', () => {
  const zoom = full.filter(o => o.zoomable);
  for (const o of zoom) { const { p } = checkZoom([o], o.id); near(p.spots.get(o.id), o.size_m.width / 2, 1e-6, o.id); }
  zoom.forEach((o, i) => checkZoom([o, zoom[(i + 5) % zoom.length]], `${o.id} pair`));
  checkZoom(Array.from({ length: 30 }, (_, i) => ({ ...box(`Thing ${i}`, .02 * 1.6 ** i, .02 * 1.6 ** i, i % 4 ? .03 * 1.6 ** i : 0) })), '30');
});
test('the Moon can be drawn with no zoom objects at all', () => {
  const r = Z.planMoon(full.filter(o => ['texas', 'colorado', 'sicily'].includes(o.id)), null); assert.equal(r.placed.length, 3); assert.deepEqual(Z.planMoon([], null).placed, []);
});
test('every object is drawn at its real size, so any two are right next to each other', () => {
  for (const o of full) {
    const top = G.bbox(O.extent(o.top)), side = o.side.length ? G.bbox(O.extent(o.side)) : null, s = o.size_m;
    for (const [what, drawn, real] of [['width from above', top.width, s.width], ['depth', top.height, s.depth], ...(side ? [['width', side.width, s.width], ['height', side.height, s.height]] : [])]) assert.ok(Math.abs(drawn / real - 1) < .05, `${o.id}: ${what} is drawn ${drawn}, really ${real}`);
  }
});
test('a turned Moon keeps its outlines, and brings the far side round', () => {
  const n = G.pixelToNormal(G.DISC.cx, G.DISC.cy), ring = Array.from({ length: 72 }, (_, i) => [500 * Math.cos(i * Math.PI / 36), 500 * Math.sin(i * Math.PI / 36)]), g = G.onGlobe(ring, n);
  const none = [1, 0, 0, 0, 1, 0, 0, 0, 1], half = [-1, 0, 0, 0, 1, 0, 0, 0, -1]; // half: turned round, left to right
  G.turnRing(g, none).px.forEach((p, i) => { const q = G.wrapRing(ring, n).px[i]; near(p[0], q[0], 1e-6); near(p[1], q[1], 1e-6); });
  assert.ok(G.turnRing(g, none).seen && G.turnRing(g, half).seen === null); assert.equal(G.turnPoints(g, none).length, 72); assert.equal(G.turnPoints(g, half).length, 0);
});
test('library.json is up to date', () => {
  const lib = JSON.parse(read('../library.json')); assert.deepEqual(lib.map(o => o.id).sort(), full.map(o => o.id).sort());
  for (const raw of lib) assert.equal(JSON.stringify(O.readObject(raw).object), JSON.stringify(full.find(o => o.id === raw.id)));
});
test('Your Debt: any amount makes the right stack', () => {
  const base = load(D.DEBT_ID), zoom = full.filter(o => o.zoomable && o.id !== D.DEBT_ID);
  for (const [t, n] of [['$12,500', 12500], ['12500.75', 12501], [' 1 ', 1], ['0', null], ['-5', null], ['abc', null], ['1e6', null], ['', null], ['999999999', 999999999], ['1000000000', null]]) assert.equal(D.readDollars(t), n, t);
  for (const [n, height] of [[1, .00010922], [100, .010922], [105444, 11.51659368], [1e6, 109.22]]) { const o = D.makeDebt(base, n); near(o.size_m.height, height, 1e-7, n); assert.ok(o.subtitle.startsWith(`${n.toLocaleString('en-US')} x $1 `)); }
  near(base.size_m.height, D.makeDebt(base, D.DEBT_START).size_m.height, 1e-7);
  for (const n of [1, 5, 99, 5000, 105443, 1e6, 25e6, 999999999]) {
    const o = D.makeDebt(base, n);
    const e = G.bbox(O.extent(o.side)); near(e.y1, o.size_m.height, o.size_m.height * .02, dollarsText(n)); near(e.width, base.size_m.width, 1e-9); near(e.y0, 0, 1e-9);
    const f = o.flat, top = G.bbox(O.extent(o.top)); near(top.width, f.width, 1e-6); near(top.height, f.depth, 1e-6); // laid flat: every bill once, side by side, in a near square
    assert.equal((f.rows - 1) * f.cols + f.last, n); assert.ok(f.last > 0 && f.last <= f.cols); near(O.footprint(o) * 1e6 / (n * base.size_m.width * base.size_m.depth), 1, .02);
    if (n > 50) assert.ok(f.width / f.depth > .7 && f.width / f.depth < 1.45, `${n}: ${f.width} x ${f.depth}`);
    checkZoom([o], `debt ${n}`); checkZoom([o, ...zoom.slice(0, 20)], `debt ${n} with others`);
  }
});
const dollarsText = D.dollars;
test('the biggest object is seen whole from the ground when it can stand up', () => {
  const cat = load('cat'), debt = D.makeDebt(load(D.DEBT_ID), 999999999);
  // Your Debt waits until its bills laid flat have been seen, then its stack still fits on a wide, short screen.
  for (const big of [load('burj-khalifa'), load('golden-gate-bridge'), load('lifetime-poop'), debt]) {
    const p = Z.planZoom([cat, big]), v = p.views.find(v => v.kind === 'side');
    assert.ok(big.size_m.height < (big.flat ? .2 * v.widthM : .86 * v.heightM) && big.size_m.width / 2 - p.spots.get(big.id) < .76 * v.widthM, big.name);
  }
});
test('things bigger than the Moon stand beside it, in order, without touching', () => {
  const ball = (name, d) => box(name, d, d, d, false), earth = ball('Earth', 12742e3), sun = ball('Sun', 1391400e3);
  assert.equal(O.beside(earth), true); assert.equal(O.beside(load('phobos')), false); assert.equal(O.beside(box('Ocean', 15e6, 9e6, 0, false)), false);
  assert.equal(O.moonsAcross(earth), '3.7 Moons across'); assert.equal(O.moonsAcross(sun), '400 Moons across');
  const { row, x0, x1, height } = Z.planBeside([earth, sun]), R = G.MOON_R * 1000;
  assert.deepEqual(row.map(r => r.o.name), ['Sun', 'Earth']); near(x1, R, 1e-6); near(x0, row[0].x - sun.size_m.width / 2, 1); assert.equal(height, sun.size_m.height);
  assert.ok(row[0].x + sun.size_m.width / 2 < row[1].x - earth.size_m.width / 2 && row[1].x + earth.size_m.width / 2 < -R);
  const size = (kind, m) => O.readObject({ format: 'moon-zoom-object', version: 1, name: 'X', kind, size_m: { width: m, depth: m, height: kind === 'area' ? 0 : m }, top: [{ type: 'rect', x: 0, y: 0, width: m, height: m }], side: [{ type: 'rect', x: 0, y: 0, width: m, height: m }] }).errors.length;
  assert.deepEqual([size('structure', 2.9e12), size('structure', 4e12), size('area', 25e6), size('area', 30e6)], [0, 1, 0, 1]);
});
test('a shape past the edge of the Moon wraps the right way round', () => {
  const n = G.pixelToNormal(G.DISC.cx, G.DISC.cy), circle = r => Array.from({ length: 180 }, (_, i) => [r * Math.cos(i * Math.PI / 90), r * Math.sin(i * Math.PI / 90)]);
  const on = G.wrapRing(circle(500), n); assert.equal(on.fix, null);
  G.placeOnMoon(circle(500), n).px.forEach((p, i) => { near(p[0], on.px[i][0], 1e-6); near(p[1], on.px[i][1], 1e-6); });
  const past = G.wrapRing(circle(3000), n); assert.equal(past.fix, null); assert.ok(past.px.every(([x, y]) => Math.hypot(x - G.DISC.cx, y - G.DISC.cy) > 940)); // all of it is round the back, so it covers the disc
  const back = G.pixelToNormal(G.DISC.x0 + 60, G.DISC.cy); assert.ok(G.wrapRing(circle(3300), back).fix); // it covers the middle of the far side
});
test('big places share the Moon without touching, and the biggest always goes on', () => {
  const place = (name, w, d) => box(name, w, d, 0, false), ocean = place('Ocean', 15e6, 9e6);
  assert.deepEqual(Z.planWrap([ocean]).overflow, []);
  const r = Z.planWrap([place('A', 3.2e6, 2.6e6), place('B', 3e6, 2.4e6), place('C', 8e5, 8e5)]); assert.deepEqual(r.overflow, []);
  for (const p of r.placed) { assert.ok(p.hidden <= .6); assert.ok(p.box.x0 >= G.DISC.x0 - 1 && p.box.x1 <= G.DISC.x1 + 1 && p.box.y1 <= G.DISC.y1 + 1); }
  assert.ok(Z.planWrap([ocean, place('Other', 9e6, 9e6)]).overflow.length === 1);
});
test('every library object has a category and shows its math', () => {
  const cats = JSON.parse(read('../categories.json')).map(c => c.id); assert.equal(new Set(cats).size, cats.length);
  for (const o of full) { assert.ok(cats.includes(o.category), o.id); assert.ok(o.description.math.length >= 1 && o.description.guesses.length >= 1, o.id); assert.ok(o.sources.length, o.id); }
  const d = D.makeDebt(load(D.DEBT_ID), 2500).description; assert.equal(d.math.at(-1).text, '2,500 × 0.10922 mm = a stack 27.3 cm tall.'); assert.match(d.math[0].text, /You typed \$2,500/);
  assert.deepEqual(D.makeDebt(load(D.DEBT_ID), D.DEBT_START).description, load(D.DEBT_ID).description);
});
test('a new object needs a description, but an older saved one still opens', () => {
  const old = { ...JSON.parse(read('../objects/cat.json')), description: undefined };
  assert.deepEqual(O.readObject(old).errors, []); assert.equal(O.readObject(old).object.description, null); assert.equal(O.readObject(old, DESCRIBE).errors.length, 3);
  const odd = O.readObject({ ...old, description: { summary: 'x', math: [{ title: 'a', text: 'b'.repeat(999) }, null, { title: 5 }], guesses: 'no' } }, DESCRIBE); assert.equal(odd.errors.length, 1);
});

test('a file with the old format name still opens, and is renamed', () => {
  const old = { format: 'moon-scale-object', version: 1, name: 'X', kind: 'area', size_m: { width: 10, depth: 10, height: 0 }, top: [{ type: 'rect', x: 0, y: 0, width: 10, height: 10 }] };
  assert.equal(O.readObject(old).object?.format, 'moon-zoom-object');
  assert.equal(O.readObject({ ...old, format: 'other' }).object, null);
});

test('every ready-made scene has 8 objects or more, of very different sizes, and fits on the Moon', () => {
  const scenes = JSON.parse(read('../scenes.json')); assert.ok(scenes.length >= 10);
  for (const kind of ['human', 'natural']) assert.ok(scenes.filter(s => s.kind === kind).length >= 5, kind);
  for (const s of scenes) {
    const list = s.ids.map(load), zoom = list.filter(o => o.zoomable), sizes = zoom.map(Z.longest); assert.ok(list.length >= 8, s.id);
    assert.ok(Math.max(...sizes) / Math.min(...sizes) > 100, s.id); // at least a hundredfold
    const flat = list.filter(o => !o.zoomable && !O.beside(o)), plan = Z.planZoom(zoom), byShape = Z.planMoon(flat, plan.list[0], plan.center);
    assert.ok(!byShape.overflow.length || !Z.planWrap(flat).overflow.length, s.id);
  }
});
test('the compare score: 10 points for every 10 times, 0 in the middle of everything', () => {
  const thing = m => ({ size_m: { width: m, depth: m / 2, height: m / 3 } }), close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
  close(score(thing(50)) - score(thing(5)), 10);
  close(scoreAt(LARGEST), -scoreAt(SMALLEST));
  assert.equal(Math.round(scoreAt(MOON_WIDE)), 105);
  close(average([thing(1), thing(100)]), score(thing(10)));
  close(sizeOf(score(thing(7))), 7);
});
const FULL = ['honey-bee', 'hedgehog', 'cat', 'giraffe', 'eiffel-tower', 'golden-gate-bridge', 'mount-everest', 'new-york-city', 'earth', 'jupiter', 'sun', 'pollux', 'betelgeuse'];
test('tiny to giant: a size counts once, the Moon fills its own, and a real scene can fill them all', () => {
  const thing = m => ({ size_m: { width: m, depth: m / 2, height: m / 3 } });
  assert.equal(filled([]), 1); assert.equal(filled([thing(1)]), 2); assert.equal(filled([thing(1), thing(1.1)]), 2); assert.equal(filled([thing(1), thing(1000)]), 3);
  assert.equal(SIZES[MOON_SLOT], 'the Moon'); assert.equal(slotAt(-50), 0); assert.equal(slotAt(500), SIZES.length - 1);
  const list = FULL.map(load), slots = bySlot(list), big = list.filter(o => !o.zoomable);
  slots.forEach((has, i) => assert.equal(has.length, i === MOON_SLOT ? 0 : 1, SIZES[i]));
  assert.ok(big.length <= Z.MAX_MOON && list.length - big.length <= Z.MAX_ZOOM);
  assert.equal(buildModel({ moon: big, zoom: list.filter(o => o.zoomable) }).overflow.length, 0);
  assert.ok(SIZES.length - 1 - MOON_SLOT <= Z.MAX_MOON); // every size bigger than the Moon needs a big object
});
test('real distances: averages both ways round, and none for made-up things', () => {
  assert.equal(distanceText(apart('moon', 'earth')), '384,400 km');
  assert.equal(distanceText(apart('earth', 'sun')), '150 million km');
  assert.equal(distanceText(apart('moon', 'betelgeuse')), '550 light-years');
  for (const [a, b] of [['earth', 'jupiter'], ['jupiter', 'saturn'], ['sun', 'saturn'], ['sun', 'betelgeuse'], ['rigel', 'betelgeuse'], ['pollux', 'rigel']]) assert.ok(apart(a, b) > 0 && Math.abs(apart(a, b) / apart(b, a) - 1) < 1e-9);
  assert.ok(apart('earth', 'jupiter') > 588e6 && apart('earth', 'jupiter') < 968e6); // between NASA's nearest and furthest
  for (const id of ['lifetime-steps', 'world-serpent', 'my-planet']) { assert.equal(apart('moon', id), null); assert.equal(apart(id, 'betelgeuse'), null); }
});

test('an empty Moon can be zoomed, and is seen from the ground where the first trip ends', () => {
  const p = Z.planZoom([Z.NOTHING], 1500), at = p.views.filter(v => v.widthM <= 1000);
  assert.equal(p.views.length, 40); assert.ok(p.finale.widthM < .5); assert.ok(at.length && at.every(v => v.kind === 'side'));
});
