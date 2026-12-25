// The page: what is on the Moon, the Library, adding your own objects, and which buttons show when.
import { readObject, scaleToPublishedArea, extent, moonShare, moonsAcross, beside } from './engine/object-format.mjs?v=be926c5c';
import { longest, MAX_MOON, MAX_ZOOM } from './engine/plan.mjs?v=be926c5c';
import { score, scoreAt, average, sizeOf, variety, MOON_WIDE, MIDDLE, LARGEST, RANGE } from './engine/score.mjs?v=be926c5c';
import { bbox } from './engine/geometry.mjs?v=be926c5c';
import { DEBT_ID, DEBT_START, DEBT_MAX, dollars, readDollars, makeDebt } from './engine/debt.mjs?v=be926c5c';
import { buildModel, drawShapes, zoomStrip, dim, el as svgEl } from './render.js?v=be926c5c';
import { playIntro } from './intro.js?v=be926c5c';
import { still, spill, pop, wobble, iris, centre, makeMenu } from './gloop.js?v=be926c5c';
import { makeDeck } from './deck.js?v=be926c5c';
import { makeQuick } from './quick.js?v=be926c5c';
import { makeNudge } from './idle.js?v=be926c5c';
import { makeGame } from './game.js?v=be926c5c';
import { setUpPlayer, forward, show as showPicture, pause, viewNow, sees, flyTo, zoomSpot, showFlick } from './player.js?v=be926c5c';

const KEY = 'moon-zoom', OLD_KEY = 'moon-scale-2', V = new URL(import.meta.url).search; // V: this build's version, so data files are never out of date. OLD_KEY: where scenes were saved before the app was called Moon Zoom
const $ = id => document.getElementById(id);
const full = new Map(), own = new Map(); // the Library, and the visitor's own objects, by id
const picked = new Set(); // ids of everything on the Moon. It starts empty on every visit.
let scenes = []; // saved ones, newest first: { name, ids, debt }
let debt = DEBT_START, debtBase = null, debtDraft = null; // dollars; the object as it came; what is typed while editing, or null
let model, categories = [], readyMade = []; // readyMade: the ready-made scenes on the Compare page
const HOME = { at: 'home' };
let asked = false, view = HOME, trail = [], deck = null; // the screen of the Library that shows, the ones behind it, and the cards on it
const mathOpen = new Set(); // objects whose Details are open

/** Build an HTML element. Strings become text, never markup. */
function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const k in props) k.startsWith('aria-') || k === 'for' ? e.setAttribute(k, props[k]) : e[k] = props[k];
  e.append(...kids.flat().filter(k => k != null && k !== ''));
  return e;
}
let toastTimer;
function say(msg) {
  clearTimeout(toastTimer);
  $('toast').textContent = '';
  requestAnimationFrame(() => { $('toast').textContent = msg; });
  toastTimer = setTimeout(() => { $('toast').textContent = ''; }, 6000);
}
const get = id => own.get(id) ?? full.get(id);
const sizeText = o => o.kind === 'area' ? `${dim(o.size_m.width)} x ${dim(o.size_m.depth)}` : `${dim(o.size_m.width)} x ${dim(o.size_m.depth)}, ${dim(o.size_m.height)} tall`;
const bySize = (a, b) => longest(b) - longest(a);

/* ---------- what is on the Moon ---------- */
const onMoon = () => [...picked].map(get);
const limit = o => o.zoomable ? MAX_ZOOM : MAX_MOON;
const roomFor = o => onMoon().filter(x => x.zoomable === o.zoomable).length < limit(o);
const misfit = o => model.overflow.includes(o);
/** Draw the Moon again. With `stay`, the zoom stays where it is. */
function refresh(stay) {
  const list = onMoon();
  model = buildModel({ moon: list.filter(o => !o.zoomable), zoom: list.filter(o => o.zoomable) });
  $('player').classList.toggle('varied', list.length > 0);
  showPicture(model, stay); showVariety();
}
/** Put an object on the Moon. Returns why not when it can't go there. */
function add(id, stay) {
  const o = get(id);
  if (!roomFor(o)) return `The Moon already has ${limit(o)} ${o.zoomable ? 'small' : 'big'} objects. Take one off first.`;
  picked.add(id); refresh(stay);
  if (!model.overflow.length) return '';
  picked.delete(id); refresh(stay);
  return `${o.name} doesn't fit beside the others at true scale. Take a big one off first.`;
}
function takeOff(id, stay) { picked.delete(id); refresh(stay); }
let storageWorks = true;
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ version: 4, scenes, debt, objects: [...own.values()] }));
    storageWorks = true;
  } catch { if (storageWorks) say("This browser can't save any more, so your latest changes won't be here next time."); storageWorks = false; }
  return storageWorks;
}
/** Bring back saved scenes and the visitor's own objects, but leave the Moon empty. Anything damaged is left out, so one bad entry never loses the rest. */
function load() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(KEY) ?? localStorage.getItem(OLD_KEY)); } catch { /* storage is blocked or damaged: start fresh */ }
  if (![2, 3, 4].includes(raw?.version)) return;
  const arr = x => Array.isArray(x) ? x : [], amount = n => Number.isInteger(n) && n >= 1 && n <= DEBT_MAX;
  for (const x of arr(raw.objects)) { try { const { object } = readObject(x); if (object?.id.startsWith('my-')) own.set(object.id, object); } catch { /* skip it */ } }
  scenes = arr(raw.scenes).filter(x => typeof x?.name === 'string' && arr(x.ids).length).map(x => ({ name: x.name.slice(0, NAME_MAX), ids: x.ids.filter(id => typeof id === 'string'), ...(amount(x.debt) && { debt: x.debt }) }));
  if (amount(raw.debt)) debt = raw.debt;
}

/* ---------- saved scenes ---------- */
const NAME_MAX = 40, inside = scene => scene.ids.map(get).filter(Boolean).sort(bySize); // an object of the visitor's own may have been deleted since
const now = () => ({ ids: [...picked], ...(picked.has(DEBT_ID) && { debt }) });
const same = (a, b) => a.debt === b.debt && a.ids.length === b.ids.length && a.ids.every(id => b.ids.includes(id));
const isSaved = () => scenes.some(x => same(x, now()));
function setDebt(n) { debt = n; full.set(DEBT_ID, makeDebt(debtBase, n)); }
/** Close the window and fly straight to the best view of these objects. */
async function instantZoom(ids) { $('toast').textContent = ''; await openWindow(null); if (!windowOpen) flyTo(ids); }
/** Put a saved scene on the Moon, in place of what is there. With `zoom`, fly straight to it. */
function openScene(scene, zoom) {
  picked.clear();
  if (scene.debt && debtBase) setDebt(scene.debt);
  for (const o of inside(scene)) if (roomFor(o)) picked.add(o.id); // the limits always hold, even if an object changed since then
  refresh(); save();
  if (zoom) instantZoom(scene.ids); else { openWindow(null); say(`${scene.name} is on the Moon.`); }
}
function renderScenes() {
  const list = scenes.map((scene, i) => {
    const items = inside(scene), key = 'scene-' + i, button = (text, look, act) => { const b = h('button', { className: 'pill ' + look, 'aria-label': `${text}: ${scene.name}` }, h('span', {}, text)); b.onclick = act; return b; };
    const again = key => armed === key, ask = (key, act) => () => { if (again(key)) { armed = null; act(); } else { armed = key; renderScenes(); } }; // tap twice, when something would be lost
    const go = () => openScene(scene), fly = () => openScene(scene, true), risky = picked.size && !isSaved();
    return h('li', {}, h('b', {}, scene.name), h('span', { className: 'pics' }, few(items).map(o => thumb(o).cloneNode(true)), h('span', { className: 'n' }, `${items.length} object${items.length === 1 ? '' : 's'}`)), chip(items, () => showScore(items, { title: scene.name })),
      h('div', { className: 'btns' }, button(again(key) ? 'Tap to replace' : 'Open', '', risky ? ask(key, go) : go), button(again('z' + key) ? 'Tap to replace' : 'Instant zoom', 'instant', risky ? ask('z' + key, fly) : fly), button(again('x' + key) ? 'Tap again' : 'Delete', 'dark', ask('x' + key, () => { scenes.splice(i, 1); save(); renderScenes(); say(`${scene.name} was deleted.`); }))));
  });
  $('save-form').hidden = !picked.size || isSaved();
  $('scene-list').replaceChildren(...list);
  $('no-scenes').hidden = scenes.length > 0 || picked.size > 0;
}
/** The saved scenes. When what is on the Moon isn't saved yet, it can be saved here, under a name made from its biggest object. */
function showScenes() {
  const names = onMoon().sort(bySize).map(o => o.name);
  $('scene-name').value = names.length ? (names[0] + (names.length > 1 ? ` and ${names.length - 1} more` : '')).slice(0, NAME_MAX) : '';
  renderScenes();
}

/* ---------- the Library ---------- */
function picture(o, view, w, hgt, pad = 6) {
  const shapes = view === 'side' ? o.side : o.top, b = bbox(extent(shapes)), k = Math.min((w - 2 * pad) / b.width, (hgt - 2 * pad) / Math.max(b.height, 1e-9));
  const s = svgEl('svg', { viewBox: `0 0 ${w} ${hgt}`, 'aria-hidden': 'true' });
  s.append(drawShapes(shapes, { ox: w / 2 - (b.x0 + b.x1) / 2 * k, oy: hgt / 2 + (b.y0 + b.y1) / 2 * k, k }));
  return s;
}
/** A picture for the lists, drawn once: some outlines have thousands of points. */
const pictures = (kind, w, hgt, pad, made = new WeakMap()) => o => {
  if (!made.has(o)) { const t = picture(o, o.kind === 'structure' ? 'side' : 'top', w, hgt, pad); t.setAttribute('class', kind); made.set(o, t); }
  return made.get(o);
};
const thumb = pictures('thumb', 48, 48, 9), photo = pictures('photo', 320, 220, 22), toy = pictures('toy', 64, 64, 4); // the small ones on the category cards, the large one on each object's card, and the ones that float in the trash game
/** The amount box on the Your Debt card. No other object can be changed. */
function debtForm() {
  const box = h('input', { id: 'debt-amount', type: 'text', inputMode: 'decimal', autocomplete: 'off', value: debtDraft, 'aria-describedby': 'debt-help' }), form = h('form', { className: 'edit' });
  const done = text => { debtDraft = null; deck.refill(); $('edit-' + DEBT_ID)?.focus(); if (text) say(text); };
  const cancel = h('button', { type: 'button', className: 'pill dark' }, h('span', {}, 'Cancel')), help = h('p', { className: 'hint', id: 'debt-help' }, 'The amount is only saved in this browser.');
  box.oninput = () => { debtDraft = box.value; };
  box.onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); done(); } };
  cancel.onclick = () => done();
  form.onsubmit = e => {
    e.preventDefault();
    const n = readDollars(box.value);
    if (!n) { box.setAttribute('aria-invalid', 'true'); help.textContent = `Type an amount from $1 to ${dollars(DEBT_MAX)}.`; help.className = 'msg'; return box.focus(); }
    setDebt(n); debtDraft = null; save();
    if (picked.has(DEBT_ID)) refresh();
    deck.refill();
    $('edit-' + DEBT_ID)?.focus();
    say(`${dollars(n)} is ${get(DEBT_ID).subtitle}: a stack ${dim(get(DEBT_ID).size_m.height)} tall.`);
  };
  form.append(h('label', { for: 'debt-amount' }, 'How much do you owe, in US dollars?'), box, h('div', { className: 'btns' }, h('button', { type: 'submit', className: 'pill' }, h('span', {}, 'Save')), cancel), help);
  return form;
}
const steps = list => list.map(s => h('li', {}, h('b', {}, s.title + ': '), s.text));
/** Everything behind an object: its size, the math, how it was made and the sources. */
function breakdown(o, size = true) {
  const d = o.description, links = o.sources.map(s => h('li', {}, s.url ? h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, s.title) : s.title));
  return [
    size && h('p', { className: 'size' }, `${o.id === DEBT_ID ? o.subtitle + ' \u00b7 ' : ''}${sizeText(o)}`), size && h('p', { className: 'size' }, beside(o) ? moonsAcross(o) : moonShare(o) + ' of the Moon'),
    ...(d?.math.length ? [h('h5', {}, 'The math'), h('ol', { className: 'list' }, steps(d.math))] : []),
    ...(d?.guesses.length ? [h('h5', {}, 'How it was made'), h('ul', { className: 'list' }, steps(d.guesses))] : []),
    !d && o.accuracy_note && h('p', {}, o.accuracy_note),
    h('h5', {}, 'Sources'), links.length ? h('ul', { className: 'list' }, links) : h('p', {}, 'None listed.'),
  ].filter(Boolean);
}
let armed = null; // what a "tap again" button is waiting for
/** Tap twice to do something that can't be undone. */
function twice(key, act) { if (armed === key) { armed = null; act(); } else { armed = key; deck.refill(); } }
/** Put an object on its card: picture, name and a short description, with its buttons under them. Details adds the rest. */
function fillCard(card, o) {
  o = get(o.id) ?? o; // Your Debt may have changed
  const id = o.id, on = picked.has(id), full = mathOpen.has(id), acts = [], keep = card.querySelector('.inside')?.scrollTop ?? 0;
  const button = (key, text, look, act, props = {}) => { const b = h('button', { className: 'pill ' + look, id: `${key}-${id}`, 'aria-label': `${text}: ${o.name}`, ...props }, h('span', {}, text)); b.onclick = () => act(b); acts.push(b); return b; };
  button('put', on ? 'Take off' : 'Add to Moon', on ? 'dark' : '', () => {
    if (on) takeOff(id); else { const no = add(id); if (no) return say(no); (view.added ??= new Set()).add(id); }
    deck.refill(); offerKinds(); wobble($('put-' + id));
    $('put-' + id).focus({ preventScroll: true });
  });
  button('details', 'Details', 'line', b => { full ? mathOpen.delete(id) : mathOpen.add(id); deck.refill(); $('details-' + id).focus({ preventScroll: true }); if (!full) $('math-' + id).scrollIntoView({ block: 'start', behavior: still() ? 'auto' : 'smooth' }); }, { 'aria-expanded': full, 'aria-controls': 'math-' + id });
  button('instant', 'Instant zoom', 'instant', () => { if (!on) { const no = add(id); if (no) return say(no); } instantZoom([id]); });
  if (id === TRASH) button('play', 'Make your own trash', 'dark', b => openWindow('game', centre(b)));
  if (id === DEBT_ID && debtDraft === null) button('edit', 'Edit amount', 'dark', () => { debtDraft = debt.toLocaleString('en-US'); deck.refill(); $('debt-amount').focus(); $('debt-amount').select(); });
  if (own.has(id)) button('delete', armed === id ? 'Tap again' : 'Delete', 'dark', () => twice(id, () => { own.delete(id); save(); if (picked.has(id)) takeOff(id); bySizeIn(view.id).length ? show(view) : back(); say(`${o.name} was deleted.`); }));
  const inside = h('div', { className: 'inside' }, photo(o), h('h3', {}, o.name), id === DEBT_ID && debtDraft !== null ? debtForm() : h('p', { className: 'says' }, o.description?.summary || 'This object was made before descriptions were added.'), chip([o], () => showScore([o])), full ? h('div', { className: 'math', id: 'math-' + id }, breakdown(o)) : '');
  card.setAttribute('aria-label', o.name); card.classList.toggle('on', on);
  card.replaceChildren(inside, id === DEBT_ID && debtDraft !== null ? '' : h('div', { className: 'acts' }, acts)); // the amount box has its own buttons
  inside.scrollTop = keep;
}
const bySizeIn = id => (id === 'own' ? [...own.values()] : [...full.values()].filter(o => o.category === id)).sort((a, b) => (b.id === leads(id)) - (a.id === leads(id)) || bySize(a, b));
const leads = id => categories.find(c => c.id === id)?.first; // the object a category opens with. The rest follow by size.
const COLOURS = ['#ff5a5f', '#ff9f1c', '#7bd88f', '#2ec4b6', '#4d9dff', '#8f7bff', '#ff6fb5', '#c6e265', '#5fd4ff', '#ff7a45']; // one small dot for each category
const few = items => items.length > 3 ? [items[0], items[items.length >> 1], items.at(-1)] : items; // the biggest, a middle one and the smallest
/** The Library: every category as a title, the most surprising first, or one kind of them as cards with a few of their objects. Or what a search finds. */
function renderShelf() {
  const find = $('find').value.trim().toLowerCase(), all = [...own.values(), ...full.values()];
  if (find) {
    const hits = all.filter(o => o.name.toLowerCase().includes(find)).sort(bySize).slice(0, 30);
    return $('list').replaceChildren(hits.length ? h('ul', { className: 'hits' }, hits.map(o => { const b = h('button', {}, thumb(o).cloneNode(true), h('b', {}, o.name)); b.onclick = () => openCategory(own.has(o.id) ? 'own' : o.category, o.id); return h('li', {}, b); })) : h('p', { className: 'empty' }, 'Nothing with that name.'));
  }
  const card = (id, name, blurb, colour) => {
    const items = bySizeIn(id), added = items.filter(o => picked.has(o.id)).length, dot = h('i', {});
    dot.style.background = colour;
    const b = h('button', { className: 'cat', id: 'cat-' + id, disabled: !items.length }, h('b', {}, name), h('span', { className: 'pics' }, few(items).map(o => thumb(o).cloneNode(true))),
      h('span', { className: 'blurb' }, blurb), h('span', { className: 'n' }, dot, items.length ? `${items.length} object${items.length > 1 ? 's' : ''}` : 'Coming soon', added ? h('em', {}, `${added} added`) : ''));
    b.onclick = () => openCategory(id);
    return h('li', {}, b);
  };
  const kind = view.at === 'kind' && KINDS.find(k => k.id === view.id), cards = kind && categories.map((c, i) => kind.has(c) && card(c.id, c.name, c.blurb, COLOURS[i % COLOURS.length])).filter(Boolean);
  if (!kind) { // the whole Library is a list of titles
    const title = (id, name) => { const n = bySizeIn(id).length, b = h('button', { id: 'cat-' + id, disabled: !n }, h('b', {}, name), h('span', {}, n ? count(n) : 'Soon')); b.setAttribute('aria-label', `${name}, ${n} object${n === 1 ? '' : 's'}`); b.onclick = () => openCategory(id); return h('li', {}, b); };
    return $('list').replaceChildren(h('ul', { className: 'titles-only' }, own.size ? title('own', 'My objects') : '', categories.map(c => title(c.id, c.name))));
  }
  $('list').replaceChildren(h('ul', { className: 'cats' }, cards));
}
// A concept object is an idea made into a thing, such as a lifetime of coffee. The rest are one thing each.
const KINDS = [{ id: 'concept', name: 'Concept objects', has: c => c.concept }, { id: 'single', name: 'Single objects', has: c => !c.concept }];
/** Two kinds of things, as two big rings: objects, or the ready-made scenes to compare. */
function renderKinds(compare) {
  $('kinds').replaceChildren(...(compare ? SCENE_KINDS : KINDS).map(k => {
    const pick = compare ? k.show.map(get) : categories.filter(k.has).map(c => bySizeIn(c.id)).filter(list => list.length).slice(0, 3).map(list => list[list.length >> 1]);
    const b = h('button', { className: 'kind', id: 'kind-' + k.id }, h('b', {}, k.name), h('span', { className: 'pics' }, pick.map(o => thumb(o).cloneNode(true))));
    b.onclick = () => visit({ at: compare ? 'compared' : 'kind', id: k.id });
    return b;
  }));
}
const SCENE_KINDS = [{ id: 'human', name: 'Human made', show: ['saturn-v', 'lunar-rover', 'golf-ball'] }, { id: 'natural', name: 'Natural', show: ['mount-everest', 'giraffe', 'acorn'] }];
const strips = new Map(); // the zoom of each ready-made scene as a picture, drawn once
const modelOf = list => buildModel({ moon: list.filter(o => !o.zoomable), zoom: list.filter(o => o.zoomable) });
/** Put a ready-made scene on its card: its zoom from the whole Moon to its smallest object, step by step, and a button that puts it on the Moon. */
function fillScene(card, scene) {
  const keep = card.querySelector('.inside')?.scrollTop ?? 0, here = same(scene, now()), key = 'ready-' + scene.id, items = inside(scene), risky = picked.size && !here && !isSaved() && !readyMade.some(x => same(x, now()));
  const button = (id, text, look, act) => {
    const b = h('button', { className: 'pill ' + look, id: `${id}-${scene.id}` }, h('span', {}, armed === id + key ? 'Tap to replace' : text));
    b.setAttribute('aria-label', `${b.textContent}: ${scene.name}`);
    b.onclick = risky ? () => { twice(id + key, act); $(b.id)?.focus({ preventScroll: true }); } : act;
    return b;
  };
  const box = h('div', { className: 'strip', tabIndex: 0 }, h('h3', {}, scene.name), h('p', {}, scene.blurb), h('p', { className: 'size' }, `${items.length} objects, biggest to smallest`), chip(items, () => showScore(items, { title: scene.name })), strips.get(scene.id) ?? h('p', { className: 'wait' }, 'Drawing the zoom\u2026'),
    h('ol', { className: 'names' }, items.map(o => h('li', {}, thumb(o).cloneNode(true), h('span', {}, h('b', {}, o.name), ` ${dim(longest(o))}`)))));
  box.classList.add('inside');
  card.setAttribute('aria-label', scene.name); card.classList.toggle('on', here);
  card.replaceChildren(box, h('div', { className: 'acts' }, button('put', here ? 'See it' : 'Put on Moon', '', () => here ? openWindow(null) : openScene(scene)), button('instant', 'Instant zoom', 'instant', () => here ? instantZoom(scene.ids) : openScene(scene, true))));
  box.scrollTop = keep;
}
/** Draw the zooms of the card in front and the ones beside it, one at a time so that swiping stays smooth. */
function drawStrips(list, front) {
  const mine = deck, next = [front, front + 1, front - 1].map(i => list[i]).find(s => s && !strips.has(s.id));
  if (next) setTimeout(() => { if (deck !== mine || !deck) return; if (!strips.has(next.id)) { strips.set(next.id, zoomStrip(modelOf(next.ids.map(id => full.get(id))))); deck.refill(); } drawStrips(list, deck.front); }, 30);
}
/** Go to scene fills the bar on its own. Once an object is added from these cards, More object categories swells out of its left side. */
function offerKinds() {
  const bar = $('objects').querySelector('.bar'), on = !!view.added && [...view.added].some(id => picked.has(id)), was = bar.classList.contains('two');
  if (on === was) return;
  bar.classList.toggle('two', on); $('open-kinds').inert = !on;
  if (!still()) { clearTimeout(bar.timer); bar.classList.add('goo'); bar.timer = setTimeout(() => bar.classList.remove('goo'), 520); }
}
/** Show a screen of the Library: { at: 'compare' }, { at: 'compared', id } with a kind of ready-made scene, { at: 'home' }, { at: 'choose' }, { at: 'kind', id }, or { at: 'cards', id, front, added }, where `added` is what was put on the Moon from there. 'own' is the visitor's own objects. */
function show(next) {
  const { at, id } = view = next, scenic = at === 'compared', cards = at === 'cards' || scenic, rings = at === 'choose' || at === 'compare';
  armed = null; debtDraft = null; deck = null; $('deck').replaceChildren();
  $('shelf').hidden = at !== 'home' && at !== 'kind'; $('kinds').hidden = !rings; $('deck').hidden = $('place').hidden = !cards;
  $('find').hidden = $('about').hidden = $('sub').hidden = at !== 'home'; $('cat-back').hidden = at === 'home';
  $('objects').classList.toggle('asks', rings); $('objects').querySelector('.to-compare').hidden = at === 'compare'; $('objects').classList.toggle('comparing', scenic);
  $('objects-title').textContent = at === 'home' ? 'Library' : at === 'compare' ? 'Compare' : scenic ? SCENE_KINDS.find(k => k.id === id).name : at === 'choose' ? 'What can go into perspective?' : at === 'kind' ? KINDS.find(k => k.id === id).name : id === 'own' ? 'My objects' : categories.find(c => c.id === id).name;
  if (rings) { renderKinds(at === 'compare'); const all = [...$('kinds').children]; spill($('kinds'), all, $('objects-title')); }
  else if (scenic) {
    const list = readyMade.filter(s => s.kind === id), place = i => { view.front = list[i].id; $('place').textContent = `${i + 1} of ${list.length}`; if (deck) drawStrips(list, i); }, start = Math.max(0, list.findIndex(s => s.id === next.front));
    deck = makeDeck(list, fillScene, start, place); $('deck').replaceChildren(deck.node); place(start);
  } else if (cards) {
    const items = bySizeIn(id), place = i => { view.front = items[i].id; $('place').textContent = `${i + 1} of ${items.length}`; showVariety(); }, start = Math.max(0, items.findIndex(o => o.id === next.front));
    deck = makeDeck(items, fillCard, start, place); place(start); $('deck').replaceChildren(deck.node);
  } else { if (at === 'kind') $('find').value = ''; renderShelf(); $('shelf').scrollTop = 0; }
  showVariety(); offerKinds(); $('objects-title').focus({ preventScroll: true });
}
function visit(next) { trail.push(view); show(next); }
const openCategory = (id, front) => visit({ at: 'cards', id, front });
/** Go back one screen, to the button that was tapped there. Cards that have all gone are skipped. */
function back() {
  const from = view;
  let to = trail.pop() ?? HOME;
  while (to.at === 'cards' && !bySizeIn(to.id).length) to = trail.pop() ?? HOME;
  show(to);
  const b = from.at === 'cards' ? $('cat-' + from.id) : from.at === 'kind' || from.at === 'compared' ? $('kind-' + from.id) : null;
  if (b?.checkVisibility()) { b.scrollIntoView({ block: 'center' }); b.focus({ preventScroll: true }); }
}
/** Open a window out of a point on the screen, or close them with null. */
const WINDOWS = ['objects', 'add', 'scenes', 'game'];
let windowOpen = null, cameFrom = [0, 0];
async function openWindow(id, at = [innerWidth / 2, innerHeight], first = HOME) {
  const was = windowOpen;
  if (was === 'game' && id !== 'game') endGame();
  hideTip(); windowOpen = id; pause(); quick.close(); showInfo(null); $('toast').textContent = ''; armed = null; debtDraft = null; $('player').inert = !!id;
  if (id) {
    cameFrom = at;
    for (const w of WINDOWS) $(w).hidden = w !== id;
    $(id).getAnimations().forEach(a => a.cancel());
    if (id === 'objects') { $('find').value = ''; trail = []; asked ||= picked.size > 0; show(first); } else if (id === 'add') showStep(1); else if (id === 'game') startGame(); else showScenes();
    $(id + '-title').focus({ preventScroll: true });
    pop($(id).querySelector('.close')); iris($(id), at);
  } else if (was) {
    dock(true); await iris($(was), cameFrom, true);
    if (windowOpen !== was) $(was).hidden = true;
    if (!windowOpen) { $('deck').replaceChildren(); deck = null; ['open-start', 'zoom-go', 'lever'].map($).find(b => b.checkVisibility())?.focus({ preventScroll: true }); }
  }
}

/** Leave the Library. Someone who added their very first objects without looking at more categories is asked if they want to add more. Never again after that, in the same visit. */
function leaveLibrary() {
  if (asked || !picked.size) return openWindow(null);
  asked = true; $('toast').textContent = '';
  const box = $('ask'), row = box.querySelector('.btns');
  $('objects').inert = true; box.hidden = false; row.style.visibility = $('ask-no').style.visibility = 'hidden';
  $('ask-title').focus({ preventScroll: true });
  setTimeout(() => { row.style.visibility = $('ask-no').style.visibility = ''; spill(row, [...row.children], $('ask-title')); }, still() ? 0 : 420);
}
/** Close the question, and go where the answer leads: 'home', 'single' or the Moon. */
function answer(to) {
  const box = $('ask');
  $('objects').inert = false;
  if (to === 'home') { trail = []; show(HOME); } else if (to) visit({ at: 'kind', id: to });
  if (!to) $('objects').hidden = true;
  if (to) $('objects-title').focus({ preventScroll: true }); else openWindow(null);
  if (still()) box.hidden = true; else box.animate({ opacity: [1, 0] }, { duration: 220, easing: 'ease-in' }).finished.then(() => { box.hidden = true; });
}

/* ---------- the compare score ---------- */
const points = s => String(Math.round(s)).replace('-', '\u2212');
/** A big number in words, such as "2.4 million". */
function count(n) {
  for (const [v, word] of [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million']]) if (n >= v) return `${+(n / v).toPrecision(2)} ${word}`.replace(/^\d{4,}/, x => (+x).toLocaleString('en-US'));
  return n >= 10 ? Math.round(+n.toPrecision(2)).toLocaleString('en-US') : String(+n.toPrecision(2));
}
/** The score of an object, or the average of several, as a small button that explains it. */
function chip(items, act) {
  const b = h('button', { className: 'chip', type: 'button' }, items.length > 1 ? 'Average compare score' : 'Compare score', h('b', {}, items.length ? points(average(items)) : '0'));
  b.onclick = act; return b;
}
/** The bar of sizes: small things on the left, big ones on the right, a yellow patch for each object, the Moon in white, and an outline where the card in front would go. */
function showVariety() {
  const list = onMoon(), part = Math.round(variety(list) * 100), at = s => `${Math.min(97, Math.max(3, (s - RANGE[0]) / (RANGE[1] - RANGE[0]) * 100)).toFixed(2)}%`;
  for (const box of [$('variety'), $('variety-cards')]) {
    const cards = box.id === 'variety-cards', o = cards && view.at === 'cards' && get(view.front), old = new Map([...box.querySelectorAll('i')].map(i => [i.dataset.id, i]));
    box.hidden = !list.length || cards && view.at !== 'cards';
    if (box.hidden) { box.replaceChildren(); continue; }
    const mark = (id, s, look) => { const i = old.get(id) ?? h('i', { className: look }); i.dataset.id = id; i.style.left = at(s); return i; }; // the ones already there stay, so only a new one swells up
    const marks = [...list.map(x => mark(x.id, score(x), '')), mark('the-moon', scoreAt(MOON_WIDE), 'moon'), ...(o && !picked.has(o.id) ? [mark('the-next', score(o), 'next')] : [])];
    if (box.firstChild) { const line = box.querySelector('.line'); for (const i of old.values()) if (!marks.includes(i)) i.remove(); for (const m of marks) if (m.parentNode !== line) line.append(m); }
    else box.append(h('span', {}, 'Variety'), h('span', { className: 'line' }, marks), h('b', {}));
    const b = box.querySelector('b'); if (b.textContent && b.textContent !== part + '%') wobble(b);
    b.textContent = part + '%'; box.setAttribute('aria-label', `Size variety on your Moon: ${part} percent. What does it mean?`);
  }
}
let scoreFrom = null;
function hideScore() { $('score').hidden = true; if (scoreFrom?.checkVisibility?.()) scoreFrom.focus({ preventScroll: true }); }
/** Explain a score: of one object, of a scene, or, with `whole`, of what is on the Moon. `buttons` go under it. */
function showScore(items, { title, whole, buttons = [] } = {}) {
  const one = items.length === 1 && !title && items[0], s = average(items), size = one ? longest(one) : sizeOf(s), moon = MOON_WIDE / size, up = moon >= 1 ? moon : 1 / moon, name = one ? one.name : buttons.length ? 'your average trash' : 'the average here';
  const cap = t => t[0].toUpperCase() + t.slice(1), row = (n, text, sub, look = '') => h('li', { className: look }, h('b', {}, points(n)), h('i', {}), h('span', {}, text, sub ? h('small', {}, sub) : ''));
  const rungs = [[scoreAt(LARGEST), 'Everything we can see', 'The visible universe'], [scoreAt(MOON_WIDE), 'The Moon', dim(MOON_WIDE), 'moon'], [0, 'A human egg cell', 'The middle of everything'], ...items.map(o => [score(o), o.name, dim(longest(o)), 'you'])].sort((a, b) => b[0] - a[0]);
  const part = Math.round(variety(items) * 100);
  $('score-title').textContent = title ?? 'Compare score';
  $('score').querySelector('.body').replaceChildren(
    h('p', { className: 'big' }, h('b', {}, whole ? part + '%' : points(s)), h('span', {}, whole ? 'of the size bar is filled. A bigger mix means more to compare.' : one ? `${one.name}, ${dim(size)} at its longest.` : `Your average thing is about ${dim(size)}.`.replace('Your', title === undefined || buttons.length ? 'Your' : 'The'))),
    h('p', {}, up < 1.15 ? `That is about the size of the Moon, which scores ${points(scoreAt(MOON_WIDE))}.` : moon >= 1 ? `The Moon scores ${points(scoreAt(MOON_WIDE))}. It is ${count(up)} times as wide as ${name}.` : `${cap(name)} is ${count(up)} times as wide as the Moon, which scores ${points(scoreAt(MOON_WIDE))}.`),
    h('p', {}, `The middle of everything in the universe scores 0. ${cap(name)} is ${count(size / MIDDLE)} times bigger than that.`),
    buttons.length ? h('p', {}, 'You can find it again in Saved scenes.') : '',
    h('ol', { className: 'ladder' }, rungs.map(r => row(...r))),
    h('h3', {}, 'Why compare?'), h('p', {}, "It's a way to put things into perspective. One thing alone is wonderful. But in relation to another thing, that is beautiful."),
    h('h3', {}, 'How to read it'), h('p', {}, 'Close scores are close in size. 10 points apart means 10 times the size, 20 points means 100 times, 30 points means 1,000 times.'),
    ...(whole ? [h('p', {}, 'On the bar, small things are on the left and big things on the right. The white dot is the Moon. Two things of the same size share a spot, so add something much bigger or smaller to fill more of it.')] : []),
    h('div', { className: 'math' }, h('h5', {}, 'The math'), h('ol', { className: 'list' }, steps([
      { title: 'Score', text: `10 x log10(longest side / 0.119 mm).${one ? ` For ${one.name}: ${dim(size)} / 0.119 mm = ${count(size / MIDDLE)}, which gives ${points(s)}.` : ''}` },
      ...(one ? [] : [{ title: 'Average', text: 'the scores of the objects, added up and divided by how many there are. Averaging scores instead of lengths keeps one giant from hiding everything else.' }]),
      { title: 'Middle of everything', text: 'nobody can list everything in the universe, so this uses its two ends: the smallest length in physics (the Planck length, 1.616 x 10^-35 m) and the visible universe (93 billion light-years, 8.8 x 10^26 m). 0.119 mm is as many times bigger than one as it is smaller than the other. A human egg cell is about 0.12 mm.' },
      ...(whole ? [{ title: 'Variety', text: `the bar runs from ${RANGE[0]} to ${RANGE[1]} points. The Moon and each object fill the sizes up to 5 points either side of them.` }] : []),
    ])), h('h5', {}, 'Sources'), h('ul', { className: 'list' }, [['The universe: Astronomy magazine', 'https://www.astronomy.com/science/how-immense-is-the-universe/'], ['Egg cell: BioNumbers, Harvard', 'https://bionumbers.hms.harvard.edu/bionumber.aspx?id=102187'], ['Planck length: John Baez, UC Riverside', 'https://math.ucr.edu/home/baez/distances.html']].map(([t, u]) => h('li', {}, h('a', { href: u, target: '_blank', rel: 'noopener noreferrer' }, t))))));
  $('score').querySelector('.btns').replaceChildren(...buttons.map(([text, look, act]) => { const b = h('button', { className: 'pill ' + look }, h('span', {}, text)); b.onclick = () => { hideScore(); act(); }; return b; }));
  scoreFrom = document.activeElement; showInfo(null); $('toast').textContent = ''; $('score').hidden = false; $('score').querySelector('.body').scrollTop = 0; $('score-title').focus({ preventScroll: true });
  if (!still()) $('score').firstElementChild.animate({ transform: ['translateY(60px) scale(.9)', 'none'] }, { duration: 420, easing: 'cubic-bezier(.3,1.4,.5,1)' });
}

/* ---------- the trash game ---------- */
const TRASH = 'lifetime-trash';
const game = makeGame($('game'), { picture: toy, spot: () => zoomSpot(full.get('astronaut')), caught(list) {
  const n = list.length; $('game-done').disabled = !n;
  $('game-title').replaceChildren(n ? `${n} in the bag` : 'Throw things in the bag', ' ', h('small', {}, n ? list[n - 1].name : 'Flick them or drag them'));
  $('game-last').textContent = n ? `${list[n - 1].name} is in. ${n} in the bag.` : '';
} });
const shuffle = list => { for (let i = list.length; --i > 0;) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } return list; };
/** Deal as many things as fit on the Moon, in any order. Nobody throws away a country or a city, and what is on the Moon now is put back afterwards. */
function startGame() {
  const all = shuffle([...own.values(), ...full.values()].filter(o => o.id !== TRASH && !['countries', 'places'].includes(o.category)));
  model = buildModel({ moon: [], zoom: [] }); showPicture(model); $('player').classList.add('gaming');
  game.start(shuffle([...all.filter(o => !o.zoomable).slice(0, MAX_MOON), ...all.filter(o => o.zoomable).slice(0, MAX_ZOOM)]));
}
function endGame() { game.stop(); $('player').classList.remove('gaming'); refresh(); }
/** Tie the bag, save what is in it as a scene, and show its score. If something unsaved is on the Moon, it stays until people say so. */
async function finishGame() {
  $('game-done').disabled = true;
  const items = [...await game.tie()]; if (windowOpen !== 'game') return;
  let name = 'Your trash'; for (let n = 2; scenes.some(s => s.name === name); n++) name = `Your trash ${n}`;
  const scene = { name, ids: items.map(o => o.id) }, wait = picked.size && !isSaved();
  if (scene.ids.includes(DEBT_ID)) scene.debt = debt;
  scenes.unshift(scene);
  if (!wait) { picked.clear(); for (const id of scene.ids) picked.add(id); asked = true; }
  save(); await openWindow(null);
  if (!windowOpen) showScore(items, { title: name, buttons: [[wait ? 'Replace my Moon with it' : 'Zoom my trash', 'white', () => openScene(scene, true)], ['Play again', 'dark', () => openWindow('game')]] });
}

/* ---------- which buttons show ---------- */
let nudge, zoom = { canZoom: false, away: false, moving: false }, showing = null, startMenu, moreMenu;
/** Only the next step shows. An empty Moon asks for an object. Then it offers the zoom. The zoom control comes out once the zoom has started. */
function dock(again) {
  const next = zoom.away ? 'zoomer' : zoom.canZoom ? 'zoom-go' : 'start', old = showing;
  $('more').hidden = next === 'start' || zoom.moving || quick.isOpen;
  if (next === 'start') $('open-start').firstElementChild.textContent = startMenu.open ? 'Close' : picked.size ? 'Add something small' : 'Add an object';
  if (next === old && !again) return;
  showing = next;
  if (next !== 'zoomer') closeSpeeds();
  const at = $('zoom-go');
  for (const id of ['start', 'zoom-go', 'zoomer']) $(id).hidden = id !== next;
  if (next === 'zoomer') { if (old === 'zoom-go') { at.hidden = false; spill($('zoomer'), [$('p-up'), $('lever'), $('p-down')], at); at.hidden = true; if (document.activeElement === document.body) $('p-down').focus({ preventScroll: true }); } }
  else pop(next === 'start' ? $('open-start') : $(next));
  if (again && !$('more').hidden) pop($('open-more'));
}
const choices = () => [
  picked.size && ['Clear the Moon', () => { picked.clear(); refresh(); say('The Moon is empty.'); }, 'dark'],
  scenes.length && [`Saved scenes (${scenes.length})`, at => openWindow('scenes', at), 'dark'],
  picked.size && !isSaved() && ['Save this scene', at => openWindow('scenes', at), 'dark'],
  ['Make my own', at => openWindow('add', at), 'white'],
  ['Library', at => openWindow('objects', at), zoom.away ? 'dark' : ''],
  zoom.away && ['Quick add', () => quick.open()],
].filter(Boolean);

/* ---------- reading about an object in the zoom ---------- */
/** A small card about an object, growing out of the point that was tapped. null puts it away. */
function showInfo(o, x, y) {
  const box = $('info');
  if (!o) { box.hidden = true; return; }
  o = get(o.id) ?? o; closeSpeeds(); $('toast').textContent = '';
  box.querySelector('.what').replaceChildren(thumb(o).cloneNode(true), h('span', {}, h('h3', { id: 'info-title' }, o.name), h('small', {}, `Compare score ${points(score(o))}`)));
  const text = box.querySelector('.math');
  const more = h('button', { className: 'pill line', id: 'info-more' }, h('span', {}, 'Details'));
  more.onclick = () => { more.replaceWith(...breakdown(o)); text.focus({ preventScroll: true }); };
  text.replaceChildren(h('p', {}, o.description?.summary ?? ''), more); box.classList.toggle('left', x > innerWidth / 2); box.hidden = false; text.scrollTop = 0;
  text.focus({ preventScroll: true });
  const r = box.getBoundingClientRect(); box.style.transformOrigin = `${x - r.left}px ${y - r.top}px`;
  if (!still()) box.animate([{ transform: 'scale(.1)', opacity: 0 }, { opacity: 1, offset: .4 }, { transform: 'none', opacity: 1 }], { duration: 380, easing: 'cubic-bezier(.3,1.3,.5,1)' });
}

/* ---------- quick add ---------- */
const FITS = { id: 'fits', name: 'Fits this view' };
/** The objects closest in size to the view, so whatever is added can be seen right away. */
function fitting(n = 14) {
  const { width, ground } = viewNow(), off = o => Math.abs(Math.log(longest(o) / (.3 * width)));
  return [...own.values(), ...full.values()].filter(o => o.zoomable && !(ground && !o.side.length)).sort((a, b) => off(a) - off(b)).slice(0, n).sort(bySize);
}
const quick = makeQuick($('quick'), {
  groups: () => [FITS, ...(own.size ? [{ id: 'own', name: 'My objects' }] : []), ...categories.filter(c => bySizeIn(c.id).length)],
  items: id => id === FITS.id ? fitting() : bySizeIn(id), picture: o => thumb(o), has: o => picked.has(o.id),
  toggle({ id }) {
    const o = get(id), before = viewNow().width;
    $('toast').textContent = '';
    if (picked.has(id)) { takeOff(id, true); return true; }
    const no = add(id, true);
    if (no) { say(no); return false; }
    if (!sees(o)) say(`${o.name} added. Zoom ${longest(o) > .3 * before ? 'out' : 'in'} to see it.`);
    return true;
  },
  changed(on) { hideTip(); $('player').classList.toggle('reeling', on); $('toast').textContent = ''; closeSpeeds(); dock(true); if (!on && !windowOpen) $('open-more').focus({ preventScroll: true }); },
});

/* ---------- showing the flick ---------- */
const FLICKED = 'moon-zoom-flicked', TIPS = 2; // how many times in a visit it is shown, to someone who has never flicked the dot
let tips = 0, tipTimer, flicked = false;
try { flicked = !!localStorage.getItem(FLICKED); } catch { /* storage is blocked */ }
function learned() { flicked = true; try { localStorage.setItem(FLICKED, '1'); } catch { /* storage is blocked */ } }
function hideTip() { clearTimeout(tipTimer); $('tip').hidden = true; }
/** Once the zoom comes to rest, the dot flicks itself twice, and a drop with a few objects on a reel swells out of it. */
function offerTip() {
  hideTip();
  if (flicked || tips >= TIPS) return;
  tipTimer = setTimeout(() => {
    if (windowOpen || quick.isOpen || speedsOpen || !zoom.away || zoom.moving || !['info', 'score', 'shade'].every(id => $(id).hidden)) return;
    tips++;
    const tip = $('tip'), reel = tip.querySelector('.reel'), row = h('span', {}, fitting(7).map(o => thumb(o).cloneNode(true)));
    reel.replaceChildren(row); tip.hidden = false;
    if (!still()) {
      const turn = i => `translateX(${-i * 44}px)`, spring = 'cubic-bezier(.2,1.3,.4,1)';
      row.animate([{ transform: turn(0), offset: 0 }, { transform: turn(0), offset: .16, easing: spring }, { transform: turn(2), offset: .4 }, { transform: turn(2), offset: .5, easing: spring }, { transform: turn(4), offset: .74 }, { transform: turn(4), offset: 1 }], { duration: 3000, fill: 'forwards' });
      for (const at of [480, 1500]) setTimeout(() => { if (!tip.hidden) showFlick(); }, at);
    }
    tipTimer = setTimeout(async () => { if (!still()) await tip.animate({ transform: ['none', 'scale(0)'], opacity: [1, .6] }, { duration: 240, easing: 'ease-in' }).finished.catch(() => {}); hideTip(); }, 4600);
  }, 900);
}

let speed = 2, speedsOpen = false;
function closeSpeeds() { if (speedsOpen) toggleSpeeds(); }
/** The speeds spill out of the zoom dot. */
function toggleSpeeds(typed) {
  const box = $('speeds'), pool = $('zoomer');
  speedsOpen = !speedsOpen; pool.classList.toggle('open', speedsOpen);
  if (!speedsOpen) { if (box.contains(document.activeElement)) $('lever').focus({ preventScroll: true }); return spill(box, [...box.children], $('knob'), true).then(() => { if (!speedsOpen) box.hidden = true; }); }
  pause();
  box.replaceChildren(...SPEEDS.map(v => { const b = h('button', { className: 'round ' + (v === speed ? '' : 'dark'), 'aria-label': `${v} times speed`, 'aria-pressed': String(v === speed) }, h('span', {}, v + '\u00d7')); b.onclick = () => { setSpeed(v); toggleSpeeds(); }; return b; }));
  box.hidden = false; spill(box, [...box.children], $('knob')); if (typed) box.children[SPEEDS.indexOf(speed)].focus();
}
function setSpeed(v) { speed = v; $('speed-now').textContent = v + '\u00d7'; try { localStorage.setItem(SPEED_KEY, v); } catch { /* storage is blocked */ } }

/* ---------- adding an object ---------- */
async function copy(text, field) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch { if (field) { const d = field.closest('details'); if (d) d.open = true; field.focus(); field.select(); } return false; }
}
function check(input) {
  let r;
  try { r = readObject(input, { describe: true }); } catch (e) { console.error(e); r = { object: null, errors: ['That file could not be read.'], warnings: [] }; }
  r.object ? showPreview(r.object, r.warnings) : showErrors(r.errors);
  $('result').focus(); $('result').scrollIntoView({ block: 'nearest' });
}
/** One step at a time: get the prompt, bring back the file, then look at the object. */
function showStep(n) { $('step-1').hidden = n !== 1; $('step-2').hidden = n !== 2; $('result').replaceChildren(); }
function showErrors(errors) {
  const list = errors.slice(0, 12), note = h('textarea', { readOnly: true, rows: 6, hidden: true, 'aria-label': 'Message for your AI' });
  note.value = `The app could not use your moon-zoom-object file. Problems:\n${list.map(e => '- ' + e).join('\n')}\n\nPlease fix them, keep to the same file rules, and send the whole file again.`;
  const b = h('button', { className: 'pill' }, h('span', {}, 'Copy for your AI'));
  b.onclick = async () => { const ok = await copy(note.value); if (!ok) { note.hidden = false; note.focus(); note.select(); } say(ok ? 'Copied. Paste it to your AI.' : 'Copying is blocked here. The text is selected, so copy it yourself.'); };
  $('result').replaceChildren(h('h4', {}, "That file can't be used yet"), h('ul', { className: 'list' }, list.map(e => h('li', {}, e))), h('p', { className: 'hint' }, 'Nothing was added.'), h('div', { className: 'btns' }, b), note);
}
function showPreview(o, warnings) {
  const box = $('result'), off = o.area_km2 && o.published_area_km2 && Math.abs(o.area_km2 / o.published_area_km2 - 1) > .05;
  $('step-1').hidden = $('step-2').hidden = true;
  const kids = [h('h4', {}, o.name + (o.subtitle ? ` (${o.subtitle})` : '')), h('p', {}, sizeText(o)), picture(o, 'top', 360, 180, 12)];
  if (o.side.length) kids.push(picture(o, 'side', 360, 180, 12), h('p', { className: 'hint' }, 'Seen from above, then from the ground.'));
  if (warnings.length) kids.push(h('b', {}, 'Worth checking'), h('ul', { className: 'list' }, warnings.map(w => h('li', {}, w))));
  if (off) {
    const b = h('button', { className: 'pill dark' }, h('span', {}, 'Match published area'));
    b.onclick = () => { showPreview(scaleToPublishedArea(o), warnings.filter(w => !w.includes('published area'))); say('The outline now matches the published area.'); box.focus(); };
    kids.push(h('div', { className: 'btns' }, b));
  }
  kids.push(h('p', {}, o.description.summary), ...breakdown(o, false));
  const yes = h('button', { className: 'pill big' }, h('span', {}, 'Add to Moon')), no = h('button', { className: 'pill dark' }, h('span', {}, 'Cancel'));
  no.onclick = () => { showStep(2); $('paste').focus(); };
  yes.onclick = () => {
    const id = keep(o), problem = picked.has(id) ? '' : add(id);
    save(); $('paste').value = ''; openWindow(null);
    say(problem ? `${o.name} is saved in My objects. ${problem}` : `${o.name} is on the Moon.`);
  };
  box.replaceChildren(...kids, h('p', { className: 'msg' }, o.zoomable ? 'It goes on the Moon and in the zoom.' : beside(o) ? 'It is too big to lie on the Moon, so it stands beside it.' : 'It goes on the Moon only. It is big enough to see without zooming.'), h('div', { className: 'btns' }, yes, no));
}
const near = (a, b) => typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) <= 1e-3 + 1e-6 * Math.abs(a)
  : a && b && typeof a === 'object' && typeof b === 'object' ? Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(k => near(a[k], b[k])) : a === b;
/** Put an object in My objects. Its id starts with "my-", so it can never clash with the Library. Returns the id. */
function keep(o) {
  const base = 'my-' + o.id.replace(/^(my-)+/, '');
  let id = base;
  for (let n = 2; own.has(id); n++) { if (near({ ...o, id: 0 }, { ...own.get(id), id: 0 })) return id; id = `${base}-${n}`; }
  own.set(id, { ...o, id });
  return id;
}
async function readFile(file, limit, use) {
  if (!file) return;
  if (file.size > limit) return use(null, `The file is too big (limit ${limit >= 1e6 ? limit / 1e6 + ' MB' : limit / 1e3 + ' KB'}).`);
  try { use(await file.text()); } catch { use(null, 'That file could not be opened.'); }
}
const takeObject = file => readFile(file, 400_000, (t, err) => { if (err) { showErrors([err]); $('result').focus(); } else check(t); });

/* ---------- start ---------- */
const SPEED_KEY = 'moon-zoom-speed', SPEEDS = [1, 2, 5, 10];
function wire() {
  for (const w of WINDOWS) $(w).querySelector('.close').onclick = w === 'objects' ? leaveLibrary : () => openWindow(null);
  $('game-done').onclick = finishGame; $('game').querySelector('.leave').onclick = () => openWindow('objects', centre($('game').querySelector('.leave')), { at: 'cards', id: get(TRASH).category, front: TRASH });
  $('score').querySelector('.done').onclick = hideScore; $('score').onclick = e => { if (e.target === $('score')) hideScore(); };
  $('variety').onclick = $('variety-cards').onclick = () => showScore(onMoon(), { title: 'Your Moon', whole: true });
  $('ask-all').onclick = () => answer('home'); $('ask-single').onclick = () => answer('single'); $('ask-no').onclick = () => answer();
  const dim = on => { $('shade').hidden = !on; dock(); };
  startMenu = makeMenu($('start'), $('open-start'), choices, dim); moreMenu = makeMenu($('more'), $('open-more'), () => choices().reverse(), dim);
  const closeMenus = () => { startMenu.close(); moreMenu.close(); };
  $('shade').onclick = closeMenus;
  $('zoom-go').onclick = forward;
  $('tip').onclick = () => { showInfo(null); quick.open(); };
  window.addEventListener('pointerdown', e => { if (!$('tip').contains(e.target)) hideTip(); }, { capture: true, passive: true });
  $('info').querySelector('.done').onclick = () => { showInfo(null); $('lever').focus({ preventScroll: true }); };
  for (const b of document.querySelectorAll('.to-compare')) b.onclick = () => windowOpen === 'objects' ? visit({ at: 'compare' }) : openWindow('objects', centre(b.lastElementChild), { at: 'compare' }); // always in reach
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (!$('score').hidden) hideScore(); else if (!$('ask').hidden) answer(); else if (windowOpen === 'objects' && view.at !== 'home') back(); else if (windowOpen) openWindow(null); else { closeMenus(); closeSpeeds(); quick.close(); showInfo(null); } }
    if (deck && windowOpen && $('score').hidden && !e.target.closest('input,textarea') && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); deck.next(e.key === 'ArrowRight' ? 1 : -1); }
  });
  $('save-form').onsubmit = e => {
    e.preventDefault();
    scenes.unshift({ name: $('scene-name').value.trim() || 'My scene', ...now() });
    if (save()) say('Scene saved.');
    document.activeElement.blur(); renderScenes(); $('scenes-title').focus({ preventScroll: true });
  };
  $('cat-back').onclick = back;
  $('open-kinds').onclick = () => { asked = true; visit({ at: 'choose' }); };
  $('find').oninput = renderShelf;
  $('copy-prompt').onclick = async () => { const ok = await copy($('prompt-text').value, $('prompt-text')); say(ok ? 'Copied. Replace the NEEDS INPUT part with your object.' : 'Copying is blocked here. The prompt is selected, so copy it yourself.'); if (ok) showStep(2); };
  $('have-file').onclick = () => { showStep(2); $('paste').focus(); };
  $('step-back').onclick = () => showStep(1);
  $('read-paste').onclick = () => check($('paste').value);
  $('choose-file').onclick = () => $('file').click();
  $('file').onchange = e => { takeObject(e.target.files[0]); e.target.value = ''; };
  const drop = $('drop');
  for (const t of ['dragover', 'drop']) window.addEventListener(t, e => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
  drop.ondragover = () => drop.classList.add('over'); drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = e => { drop.classList.remove('over'); if (e.dataTransfer.files[0]) { e.preventDefault(); takeObject(e.dataTransfer.files[0]); } };
  let saved; try { saved = +localStorage.getItem(SPEED_KEY); } catch { /* storage is blocked */ }
  setSpeed(SPEEDS.includes(saved) ? saved : 2);
  setUpPlayer(() => speed, now => { const stopped = zoom.moving && !now.moving, landed = now.away && !now.moving && (stopped || !zoom.away); zoom = now; if (now.moving) { closeSpeeds(); showInfo(null); hideTip(); } if (!now.away && !now.canZoom) quick.close(); if (stopped) quick.again(); if (landed) offerTip(); dock(); nudge?.(); }, toggleSpeeds, () => { learned(); showInfo(null); quick.open(); }, (o, x, y) => { quick.close(); showInfo(o, x, y); });
}
async function main() {
  const text = async p => { const r = await fetch(p + V); if (!r.ok) throw new Error(`${p}: ${r.status}`); return r.text(); };
  const [library, cats, ready, prompt] = await Promise.all([text('library.json'), text('categories.json'), text('scenes.json'), text('prompt/object-prompt.txt'), document.fonts.load('bold 20px Quicksand').catch(() => {})]);
  for (const raw of JSON.parse(library)) { // one bad file never stops the others
    let r; try { r = readObject(raw); } catch (e) { r = { errors: [e.message] }; }
    if (r.object) full.set(r.object.id, r.object); else console.error('Skipped an object:', raw?.name, r.errors);
  }
  categories = JSON.parse(cats); readyMade = JSON.parse(ready);
  $('prompt-text').value = prompt;
  debtBase = full.get(DEBT_ID); wire(); load();
  if (debtBase) full.set(DEBT_ID, makeDebt(debtBase, debt));
  refresh();
}
const ready = main().catch(e => { console.error(e); $('cap-see').textContent = "The Moon couldn't load. Check your connection and refresh the page."; });
let loaded = false;
ready.then(() => { loaded = !!model; });
playIntro({ ready, still: still() }).then(go => {
  if (!loaded) return;
  if (go === 'library') openWindow('objects'); else dock(true);
  nudge = makeNudge($('compare'), () => !windowOpen && !zoom.moving && !speedsOpen && !quick.isOpen && $('info').hidden && $('shade').hidden && $('score').hidden); // it only comes up over the Moon, while nothing else is going on
});
