// The page: what is on the Moon, the Library, adding your own objects, and which buttons show when.
import { readObject, scaleToPublishedArea, extent, moonShare, moonsAcross, beside } from './engine/object-format.mjs?v=ea758137';
import { longest, MAX_MOON, MAX_ZOOM } from './engine/plan.mjs?v=ea758137';
import { score, scoreAt, average, sizeOf, MOON_WIDE, MIDDLE, LARGEST, SIZES, MOON_SLOT, slotOf, slotFrom, bySlot, filled } from './engine/score.mjs?v=ea758137';
import { bbox } from './engine/geometry.mjs?v=ea758137';
import { DEBT_ID, DEBT_START, DEBT_MAX, dollars, readDollars, makeDebt } from './engine/debt.mjs?v=ea758137';
import { buildModel, drawShapes, zoomStrip, dim, inWords, capital, el as svgEl } from './render.js?v=ea758137';
import { playIntro } from './intro.js?v=ea758137';
import { still, spill, pop, wobble, burst, iris, centre, makeMenu } from './gloop.js?v=ea758137';
import { click, setUpHaptics } from './haptics.js?v=ea758137';
import { makeDeck } from './deck.js?v=ea758137';
import { makeQuick } from './quick.js?v=ea758137';
import { makeNudge } from './idle.js?v=ea758137';
import { makeGame } from './game.js?v=ea758137';
import { setUpPlayer, forward, show as showPicture, pause, viewNow, sees, flyTo, zoomSpot, showFlick, heading, resume } from './player.js?v=ea758137';

const KEY = 'moon-zoom', OLD_KEY = 'moon-scale-2', V = new URL(import.meta.url).search; // V: this build's version, so data files are never out of date. OLD_KEY: where scenes were saved before the app was called Moon Zoom
const $ = id => document.getElementById(id);
const full = new Map(), own = new Map(); // the Library, and the visitor's own objects, by id
const picked = new Set(); // ids of everything on the Moon. It starts empty on every visit.
let scenes = []; // saved ones, newest first: { name, ids, debt }
let debt = DEBT_START, debtBase = null, debtDraft = null; // dollars; the object as it came; what is typed while editing, or null
let model, categories = [], readyMade = []; // readyMade: the scenes that come with the app
const HOME = { at: 'home' }, SAVED = { at: 'scenes', id: 'yours' }, SCENES = { at: 'scenes', id: 'human' };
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
  toastTimer = setTimeout(() => { $('toast').textContent = ''; }, Math.max(6000, msg.length * 75));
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
  const had = filled(onMoon());
  picked.add(id); refresh(stay);
  if (!model.overflow.length) { if (had < SIZES.length && filled(onMoon()) === SIZES.length) celebrate(); return ''; }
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
/** Close the window, fly straight to the best view of these objects, and say something about them. */
async function instantZoom(ids, text) { $('toast').textContent = ''; await openWindow(null); if (windowOpen) return; flyTo(ids); if (text) say(text); }
/** Put a scene on the Moon, in place of what is there. With `zoom`, fly straight to it. */
function openScene(scene, zoom) {
  picked.clear();
  if (scene.debt && debtBase) setDebt(scene.debt);
  for (const o of inside(scene)) if (roomFor(o)) picked.add(o.id); // the limits always hold, even if an object changed since then
  setSpeed(SPEED); refresh(); save(); remember(SCENE_SEEN);
  if (zoom) instantZoom(scene.ids, scene.name); else { openWindow(null); say(`${scene.name} is on the Moon.`); }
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
function showSaved() {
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
    if (on) takeOff(id); else { const other = newest(), no = add(id); if (no) return say(no); (view.added ??= new Set()).add(id); if (other) say(comparison(o, other)); }
    deck.refill(); offerKinds(); wobble($('put-' + id));
    $('put-' + id).focus({ preventScroll: true });
  });
  button('details', 'Details', 'line', b => { full ? mathOpen.delete(id) : mathOpen.add(id); deck.refill(); $('details-' + id).focus({ preventScroll: true }); if (!full) $('math-' + id).scrollIntoView({ block: 'start', behavior: still() ? 'auto' : 'smooth' }); }, { 'aria-expanded': full, 'aria-controls': 'math-' + id });
  button('instant', 'Instant zoom', 'instant', () => { const other = !on && newest(); if (!on) { const no = add(id); if (no) return say(no); } instantZoom([id], other && comparison(o, other)); });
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
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f'\u2019.]/g, '').toLowerCase(); // so "sao tome" finds S\u00e3o Tom\u00e9
/** The objects whose name has every word that was typed. Names that start with it come first, then the biggest. */
function search(text) {
  const all = plain(text).split(/\s+/).filter(Boolean), starts = o => plain(o.name).startsWith(all.join(' '));
  return all.length ? [...own.values(), ...full.values()].filter(o => { const n = plain(o.name); return all.every(w => n.includes(w)); }).sort((a, b) => starts(b) - starts(a) || bySize(a, b)) : [];
}
const LITTLE = new Set(['the', 'and', 'you', 'all', 'one', 'things']), root = w => w.replace(/(ie)?s$|y$/, m => m === 's' ? '' : 'i'); // so "country" finds Countries
/** The categories that fit what was typed. The start of a word in the name is enough, but a word from the description has to be whole. */
function searchCategories(text) {
  const words = t => plain(t).split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 1).map(root), typed = words(text), found = c => typed.every(w => words(c.name).some(n => n.startsWith(w))) ? 2 : typed.every(w => !LITTLE.has(w) && words(c.blurb).includes(w)) ? 1 : 0;
  return typed.length ? [...(own.size ? [{ id: 'own', name: 'My objects', blurb: '' }] : []), ...categories].filter(c => found(c) && bySizeIn(c.id).length).sort((a, b) => found(b) - found(a)) : [];
}
/** Categories in a list of search results: larger than the objects, with how many are inside. */
const groupList = found => found.length ? h('ul', { className: 'hits kinds' }, found.map(c => { const items = bySizeIn(c.id), b = h('button', {}, h('span', { className: 'pics' }, few(items).map(o => thumb(o).cloneNode(true))), h('span', {}, h('b', {}, c.name), h('small', {}, `Category, ${items.length} object${items.length === 1 ? '' : 's'}`)), h('i', { 'aria-hidden': 'true' }, '\u2192')); b.onclick = () => openCategory(c.id); return h('li', {}, b); })) : '';
const homeOf = o => own.has(o.id) ? 'own' : o.category, HITS = 30; // HITS: how many a search shows
const hitList = (hits, act) => h('ul', { className: 'hits' }, hits.slice(0, HITS).map(o => { const b = h('button', {}, thumb(o).cloneNode(true), h('b', {}, o.name)); b.onclick = () => act(o); return h('li', {}, b); }));
/** Search inside a category: the cards make way for a list, and a tap turns the cards to that object. When something is only in other categories, those are offered. */
function searchHere() {
  const text = $('find-here').value.trim(), hits = search(text), here = hits.filter(o => homeOf(o) === view.id), rest = hits.filter(o => homeOf(o) !== view.id), groups = searchCategories(text).filter(c => c.id !== view.id);
  $('deck').hidden = $('place').hidden = !!text; $('found').hidden = !text;
  if (!text) return $('found').replaceChildren();
  $('found').replaceChildren(groupList(groups), here.length ? hitList(here, o => show({ ...view, front: o.id }))  : groups.length && !rest.length ? '' : h('p', { className: 'empty' }, rest.length ? 'Not in this category, but here:' : 'Nothing with that name.'), here.length ? '' : hitList(rest, o => openCategory(homeOf(o), o.id)));
  $('found').scrollTop = 0;
}
/** The Library: every category as a title, the most surprising first, or one kind of them as cards with a few of their objects. Or what a search finds. */
function renderShelf() {
  const find = $('find').value.trim();
  if (find) {
    const hits = search(find), groups = searchCategories(find);
    return $('list').replaceChildren(groupList(groups), hits.length ? hitList(hits, o => openCategory(homeOf(o), o.id)) : groups.length ? '' : h('p', { className: 'empty' }, 'Nothing with that name.'));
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
/** The two kinds of objects, as two big rings. */
function renderKinds() {
  $('kinds').replaceChildren(...KINDS.map(k => {
    const pick = categories.filter(k.has).map(c => bySizeIn(c.id)).filter(list => list.length).slice(0, 3).map(list => list[list.length >> 1]);
    const b = h('button', { className: 'kind', id: 'kind-' + k.id }, h('b', {}, k.name), h('span', { className: 'pics' }, pick.map(o => thumb(o).cloneNode(true))));
    b.onclick = () => visit({ at: 'kind', id: k.id });
    return b;
  }));
}
const TABS = [{ id: 'human', name: 'Human made' }, { id: 'natural', name: 'Natural' }, { id: 'yours', name: 'Yours' }]; // the first two come with the app, the last holds saved scenes
function renderTabs(now) {
  $('tabs').replaceChildren(...TABS.map(({ id, name }) => { const b = h('button', { id: 'tab-' + id, tabIndex: id === now ? 0 : -1, 'aria-selected': id === now, 'aria-controls': id === 'yours' ? 'yours' : 'deck' }, name); b.setAttribute('role', 'tab'); b.onclick = () => { show({ at: 'scenes', id }); $('tab-' + id).focus({ preventScroll: true }); }; return b; }));
}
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
/** Show a screen of the Library: { at: 'scenes', id } with one of TABS, { at: 'home' }, { at: 'choose' }, { at: 'kind', id }, or { at: 'cards', id, front, added }, where `added` is what was put on the Moon from there. 'own' is the visitor's own objects. */
function show(next) {
  const { at, id } = view = next, scenic = at === 'scenes', yours = scenic && id === 'yours', cards = at === 'cards' || scenic && !yours, rings = at === 'choose';
  armed = null; debtDraft = null; deck = null; $('deck').replaceChildren();
  $('shelf').hidden = at !== 'home' && at !== 'kind'; $('kinds').hidden = !rings; $('tabs').hidden = !scenic; $('yours').hidden = !yours; $('deck').hidden = $('place').hidden = !cards; $('found').hidden = true; $('find-here').hidden = at !== 'cards' || bySizeIn(id).length < 5; $('find-here').value = '';
  $('find').hidden = $('about').hidden = $('sub').hidden = at !== 'home'; $('cat-back').hidden = at === 'home';
  $('objects').classList.toggle('asks', rings); $('objects').querySelector('.to-compare').hidden = scenic; $('objects').classList.toggle('scenic', scenic);
  $('objects-title').textContent = at === 'home' ? 'Library' : scenic ? 'Scenes' : at === 'choose' ? 'What can go into perspective?' : at === 'kind' ? KINDS.find(k => k.id === id).name : id === 'own' ? 'My objects' : categories.find(c => c.id === id).name;
  if (at === 'cards') { $('find-here').placeholder = `Search these ${bySizeIn(id).length}`; $('find-here').setAttribute('aria-label', `Search ${$('objects-title').textContent}`); }
  if (scenic) renderTabs(id);
  if (rings) { renderKinds(); const all = [...$('kinds').children]; spill($('kinds'), all, $('objects-title')); }
  else if (yours) showSaved();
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
  const b = from.at === 'cards' ? $('cat-' + from.id) : from.at === 'kind' ? $('kind-' + from.id) : null;
  if (b?.checkVisibility()) { b.scrollIntoView({ block: 'center' }); b.focus({ preventScroll: true }); }
}
/** Open a window out of a point on the screen, or close them with null. */
const WINDOWS = ['objects', 'add', 'game'];
let windowOpen = null, cameFrom = [0, 0];
async function openWindow(id, at = [innerWidth / 2, innerHeight], first = HOME) {
  const was = windowOpen;
  if (was === 'game' && id !== 'game') endGame();
  hideTip(); windowOpen = id; pause(); quick.close(); showInfo(null); $('toast').textContent = ''; armed = null; debtDraft = null; $('player').inert = !!id;
  if (id) {
    cameFrom = at;
    for (const w of WINDOWS) $(w).hidden = w !== id;
    $(id).getAnimations().forEach(a => a.cancel());
    if (id === 'objects') { $('find').value = ''; trail = []; asked ||= picked.size > 0; show(first); } else if (id === 'add') showStep(1); else startGame();
    $(id + '-title').focus({ preventScroll: true });
    pop($(id).querySelector('.close')); iris($(id), at);
  } else if (was) {
    dock(true); await iris($(was), cameFrom, true);
    if (windowOpen !== was) $(was).hidden = true;
    if (!windowOpen) { $('deck').replaceChildren(); deck = null; ['zoom-go', 'lever'].map($).find(b => b.checkVisibility())?.focus({ preventScroll: true }); if (!picked.size) offerTip(); }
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
/** Tiny to giant: one spot for each size, yellow when something on the Moon has it, and white for the Moon itself. A + marks one empty spot: the closest one to what was added last, or where the card in front would go. */
function showVariety() {
  const list = onMoon(), slots = bySlot(list), n = filled(list), open = i => i !== MOON_SLOT && !slots[i].length;
  for (const box of [$('variety'), $('variety-cards')]) {
    const cards = box.id === 'variety-cards', o = cards && view.at === 'cards' && get(view.front);
    box.hidden = !list.length || cards && view.at !== 'cards';
    if (box.hidden) { box.replaceChildren(); continue; }
    if (!box.firstChild) box.append(h('span', { className: 'says' }, 'Tiny to giant: ', h('b', {})), h('span', { className: 'line' }, SIZES.map(() => h('i', {}))));
    const next = cards ? (o && !picked.has(o.id) && open(slotOf(o)) ? slotOf(o) : -1) : nextSize(slots), b = box.querySelector('b'), text = `${n} of ${SIZES.length} sizes`;
    box.querySelectorAll('i').forEach((e, i) => { e.className = i === MOON_SLOT ? 'moon' : slots[i].length ? 'on' : i === next ? 'next' : ''; });
    if (b.textContent && b.textContent !== text) wobble(b);
    b.textContent = text; box.setAttribute('aria-label', `Tiny to giant: your Moon has ${text}. See which ones are missing`);
  }
}
/** The empty size closest to what was added last, out of those that still have room for something from the Library. -1 when there is none. */
function nextSize(slots) {
  const at = slotOf(newest()), can = new Set([...full.values()].filter(roomFor).map(slotOf));
  return SIZES.map((_, i) => i).filter(i => i !== MOON_SLOT && !slots[i].length && can.has(i)).sort((a, b) => Math.abs(a - at) - Math.abs(b - at) || b - a)[0] ?? -1;
}
const newest = () => get([...picked].at(-1)); // what was put on the Moon last
let ruleSaid = false; // what points mean is said once a visit
/** One line about how two objects compare. The first one also says what points mean. */
function comparison(a, b) {
  const [big, small] = [a, b].sort(bySize), times = longest(big) / longest(small), apart = Math.round(Math.abs(score(a) - score(b))), are = /^(All the|Lifetime|Biggest) .*[^s]s$|people$/.test(big.name);
  const rule = ruleSaid || !apart ? '' : ' Every 10 points is 10 times the size.'; ruleSaid ||= !!rule;
  return `${times < 1.15 ? `${capital(inWords(a))} and ${inWords(b)} are about the same size.` : `${capital(inWords(big))} ${are ? 'are' : 'is'} about ${count(times)} times as big as ${inWords(small)}.`}${apart ? ` ${apart} point${apart === 1 ? '' : 's'} apart.` : ''}${rule}`;
}
/** The closest thing to `gap` points bigger than an object that isn't on the Moon yet, or undefined. Something of another kind is more fun. */
function partner(o, gap) {
  const { ground } = viewNow(), off = x => Math.abs(score(x) - score(o) - gap) + (x.category === o.category ? .7 : 0);
  return [...own.values(), ...full.values()].filter(x => x.id !== o.id && !picked.has(x.id) && !(ground && x.zoomable && !x.side.length) && Math.abs(score(x) - score(o) - gap) <= 1).sort((a, b) => off(a) - off(b))[0];
}
/** Objects of one size that aren't on the Moon yet. The small ones come first, because more of those fit, and then a different category each time. */
function ofSize(i, most) {
  const all = [...full.values()].filter(o => slotOf(o) === i && !picked.has(o.id)), rank = new Map(), seen = {};
  for (const o of all) { const k = `${o.category}${o.zoomable}`; seen[k] = (seen[k] ?? -1) + 1; rank.set(o, seen[k] + (o.zoomable || !all.some(x => x.zoomable) ? 0 : 1000)); }
  return all.sort((a, b) => rank.get(a) - rank.get(b)).slice(0, most);
}
/** Sizes the Moon doesn't have yet: two objects of each. */
const missing = () => bySlot(onMoon()).flatMap((has, i) => i === MOON_SLOT || has.length ? [] : ofSize(i, 2)).sort(bySize);
const closest = s => list => list.reduce((a, o, i) => Math.abs(score(o) - s) < Math.abs(score(list[a]) - s) ? i : a, 0);
/** Open the reel with objects of one size. */
async function openSize(i) {
  if (windowOpen) await openWindow(null);
  if (windowOpen) return;
  showInfo(null); $('toast').textContent = ''; oneSize = { id: 'size', name: `Size of ${SIZES[i]}`, slot: i }; quick.openAt('size');
}
/** A tap on an empty spot of the bar opens the reel at that size. The spots are small, so a tap right beside one counts too. Anywhere else, the sheet shows every size. */
function tapVariety(e) {
  const spots = [...$('variety').querySelectorAll('i')], i = spots.findIndex(s => { const r = s.getBoundingClientRect(); return !['on', 'moon'].includes(s.className) && e.clientX > r.left - 4 && e.clientX < r.right + 4 && e.clientY > r.top - 10; });
  if (!e.detail || i < 0) showSizes(); else openSize(i);
}
/** Every size from giant to tiny, with what fills it. An empty one is a button that finds something for it. */
function sizeList() {
  return h('ol', { className: 'sizes' }, bySlot(onMoon()).map((has, i) => {
    const names = has.length || i !== MOON_SLOT ? has.map(o => o.name) : ['Already there'], from = dim(+slotFrom(i).toPrecision(2)), to = dim(+slotFrom(i + 1).toPrecision(2)), range = i === SIZES.length - 1 ? `Over ${from}` : i ? `${from} to ${to}` : `Up to ${to}`;
    const line = [h('i', {}), h('span', {}, h('b', {}, capital(SIZES[i])), h('small', {}, names.length ? names.slice(0, 2).join(', ') + (names.length > 2 ? ` and ${names.length - 2} more` : '') : range))];
    if (names.length || i === MOON_SLOT) return h('li', { className: i === MOON_SLOT ? 'moon' : 'on' }, line);
    const b = h('button', { 'aria-label': `Find something the size of ${SIZES[i]}` }, line, h('em', {}, 'Find one')); b.onclick = () => { hideScore(); openSize(i); };
    return h('li', {}, b);
  }).reverse());
}
/** The sheet behind the bar. */
function showSizes() {
  const list = onMoon(), n = filled(list), all = n === SIZES.length;
  openSheet('Tiny to giant', [
    h('p', { className: 'big' }, h('b', {}, String(n)), h('span', {}, all ? `of ${SIZES.length} sizes. Your Moon has something at every one.` : `of ${SIZES.length} sizes. Can you put something at every one, from a fingertip to a giant star?`)),
    sizeList(),
    h('h3', {}, 'How it works'), h('p', {}, 'Each size is 10 times the one before. The Moon counts as one. Only 5 big objects fit at once, which is just enough: one for each size bigger than the Moon.'),
    h('h3', {}, 'Why compare?'), h('p', {}, WHY),
    h('p', {}, `The average compare score here is ${points(average(list))}. The Moon's is ${points(scoreAt(MOON_WIDE))}.`),
  ], all ? fullButtons() : []);
}
let cheered = false; // the sheet comes by itself once a visit
/** Every size is filled: the bar does a wave, a few colors fly, and a sheet offers what to do with the scene. */
function celebrate() {
  setTimeout(() => {
    quick.close(); // a search covers the bar
    const bar = [$('variety-cards'), $('variety')].find(e => e.checkVisibility()), line = bar?.querySelector('.line');
    if (line && !still()) { [...line.children].forEach((e, i) => e.animate([{ transform: 'none' }, { transform: 'translateY(-7px) scale(1.25,1.4)' }, { transform: 'none' }], { duration: 420, delay: 250 + i * 55, easing: 'ease-out' })); setTimeout(() => burst(centre(line)), 750); }
  }, 150);
  for (const i of [0, 1, 2]) setTimeout(() => click(20), 900 + i * 110);
  if (cheered) return;
  cheered = true;
  setTimeout(() => {
    const list = onMoon().sort(bySize), top = list[0], end = list.at(-1);
    if (filled(list) < SIZES.length) return; // something was taken off again
    openSheet('You did it!', [
      h('p', { className: 'big' }, h('b', {}, String(SIZES.length)), h('span', {}, `of ${SIZES.length} sizes. One scene, with something at every size from tiny to giant.`)),
      h('p', {}, `Your biggest is ${inWords(top)}, and your smallest is ${inWords(end)}. One is ${count(longest(top) / longest(end))} times as big as the other, and the Moon is in between.`),
      sizeList(),
    ], fullButtons());
  }, still() ? 0 : 1900);
}
const fullButtons = () => [
  ...(isSaved() ? [] : [['Save this scene', '', () => { scenes.unshift({ name: 'Tiny to giant', ...now() }); if (save()) say('Saved. Find it under Scenes, in Yours.'); }]]),
  ['Zoom through it', 'white', async () => { await openWindow(null); if (windowOpen) return; refresh(); forward(); }],
];
const WHY = "It's a way to put things into perspective. One thing alone is wonderful. But in relation to another thing, that is beautiful.";
let scoreFrom = null;
function hideScore() { $('score').hidden = true; if (scoreFrom?.checkVisibility?.()) scoreFrom.focus({ preventScroll: true }); }
/** Fill the sheet and open it. `buttons`: [text, class, act], under it. */
function openSheet(title, kids, buttons = []) {
  $('score-title').textContent = title; $('score').querySelector('.body').replaceChildren(...kids);
  $('score').querySelector('.btns').replaceChildren(...buttons.map(([text, look, act]) => { const b = h('button', { className: 'pill ' + look }, h('span', {}, text)); b.onclick = () => { hideScore(); act(); }; return b; }));
  scoreFrom = document.activeElement; showInfo(null); $('toast').textContent = ''; $('score').hidden = false; $('score').querySelector('.body').scrollTop = 0; $('score-title').focus({ preventScroll: true });
}
/** Explain a score, of one object or of a scene. `buttons` go under it. */
function showScore(items, { title, buttons = [] } = {}) {
  const one = items.length === 1 && !title && items[0], s = average(items), size = one ? longest(one) : sizeOf(s), moon = MOON_WIDE / size, up = moon >= 1 ? moon : 1 / moon, name = one ? one.name : buttons.length ? 'your average trash' : 'the average here';
  const cap = capital, row = (n, text, sub, look = '') => h('li', { className: look }, h('b', {}, points(n)), h('i', {}), h('span', {}, text, sub ? h('small', {}, sub) : ''));
  const rungs = [[scoreAt(LARGEST), 'Everything we can see', 'The visible universe'], [scoreAt(MOON_WIDE), 'The Moon', dim(MOON_WIDE), 'moon'], [0, 'A human egg cell', 'The middle of everything'], ...items.map(o => [score(o), o.name, dim(longest(o)), 'you'])].sort((a, b) => b[0] - a[0]);
  openSheet(title ?? 'Compare score', [
    h('p', { className: 'big' }, h('b', {}, points(s)), h('span', {}, one ? `${one.name}, ${dim(size)} at its longest.` : `Your average thing is about ${dim(size)}.`.replace('Your', title === undefined || buttons.length ? 'Your' : 'The'))),
    h('p', {}, up < 1.15 ? `That is about the size of the Moon, which scores ${points(scoreAt(MOON_WIDE))}.` : moon >= 1 ? `The Moon scores ${points(scoreAt(MOON_WIDE))}. It is ${count(up)} times as wide as ${name}.` : `${cap(name)} is ${count(up)} times as wide as the Moon, which scores ${points(scoreAt(MOON_WIDE))}.`),
    h('p', {}, `The middle of everything in the universe scores 0. ${cap(name)} is ${count(size / MIDDLE)} times bigger than that.`),
    buttons.length ? h('p', {}, 'You can find it again under Scenes, in Yours.') : '',
    h('ol', { className: 'ladder' }, rungs.map(r => row(...r))),
    h('h3', {}, 'Why compare?'), h('p', {}, WHY),
    h('h3', {}, 'How to read it'), h('p', {}, 'Close scores are close in size. 10 points apart means 10 times the size, 20 points means 100 times, 30 points means 1,000 times.'),
    h('div', { className: 'math' }, h('h5', {}, 'The math'), h('ol', { className: 'list' }, steps([
      { title: 'Score', text: `10 x log10(longest side / 0.119 mm).${one ? ` For ${one.name}: ${dim(size)} / 0.119 mm = ${count(size / MIDDLE)}, which gives ${points(s)}.` : ''}` },
      ...(one ? [] : [{ title: 'Average', text: 'the scores of the objects, added up and divided by how many there are. Averaging scores instead of lengths keeps one giant from hiding everything else.' }]),
      { title: 'Middle of everything', text: 'nobody can list everything in the universe, so this uses its two ends: the smallest length in physics (the Planck length, 1.616 x 10^-35 m) and the visible universe (93 billion light-years, 8.8 x 10^26 m). 0.119 mm is as many times bigger than one as it is smaller than the other. A human egg cell is about 0.12 mm.' },
    ])), h('h5', {}, 'Sources'), h('ul', { className: 'list' }, [['The universe: Astronomy magazine', 'https://www.astronomy.com/science/how-immense-is-the-universe/'], ['Egg cell: BioNumbers, Harvard', 'https://bionumbers.hms.harvard.edu/bionumber.aspx?id=102187'], ['Planck length: John Baez, UC Riverside', 'https://math.ucr.edu/home/baez/distances.html']].map(([t, u]) => h('li', {}, h('a', { href: u, target: '_blank', rel: 'noopener noreferrer' }, t))))),
  ], buttons);
}

/* ---------- the trash game ---------- */
const TRASH = 'lifetime-trash';
const game = makeGame($('game'), { picture: toy, spot: () => zoomSpot(full.get('astronaut')), caught(list) {
  const n = list.length; $('game-done').disabled = !n; if (n) click(20);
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
let nudge, zoom = { away: false, moving: false, end: false }, zoomed = false, showing = null, moreMenu;
/** Only the next step shows: first the zoom, and the zoom control once people have zoomed. After that the control stays, also when the whole Moon shows. */
function dock(again) {
  const next = (zoomed ||= zoom.away) ? 'zoomer' : 'zoom-go', old = showing;
  $('more').hidden = zoom.moving || quick.isOpen; showEnding();
  if (next === old && !again) return;
  showing = next;
  if (next !== 'zoomer') closeSpeeds();
  const at = $('zoom-go');
  for (const id of ['zoom-go', 'zoomer']) $(id).hidden = id !== next;
  $('speed').hidden = next !== 'zoomer';
  if (next === 'zoomer') { if (old === 'zoom-go') { at.hidden = false; spill($('zoomer'), [$('p-up'), $('lever'), $('p-down')], at); at.hidden = true; if (document.activeElement === document.body) $('p-down').focus({ preventScroll: true }); } }
  else pop(at);
  if (again && !$('more').hidden) pop($('open-more'));
}
/** The scene on the Moon, if it is one, as it was opened. */
const sceneNow = () => [...readyMade, ...scenes].find(s => same(s, now()));
/** At the smallest object of a scene, two buttons lead on: the next scene, or adding something to this one. */
function showEnding() { $('ending').hidden = !(zoom.away && zoom.end && !zoom.moving && !windowOpen && !quick.isOpen && !speedsOpen && $('info').hidden && picked.size && sceneNow()); }
function nextScene() {
  const now = sceneNow(), mine = scenes.includes(now), list = mine ? scenes : readyMade, next = list[list.indexOf(now) + 1] ?? readyMade[0];
  openScene(next, true);
}
const choices = () => [
  picked.size && ['Clear the Moon', () => { picked.clear(); refresh(); say('The Moon is empty.'); }, 'dark'],
  scenes.length && [`Saved scenes (${scenes.length})`, at => openWindow('objects', at, SAVED), 'dark'],
  picked.size && !isSaved() && ['Save this scene', at => openWindow('objects', at, SAVED), 'dark'],
  ['Make my own', at => openWindow('add', at), 'white'],
  ['Library', at => openWindow('objects', at), zoomed ? 'dark' : ''],
  zoomed && ['Quick add', () => quick.open()],
].filter(Boolean);

/* ---------- reading about an object in the zoom ---------- */
/** A small card about an object, growing out of the point that was tapped. null puts it away. */
function showInfo(o, x, y) {
  const box = $('info');
  if (!o) { box.hidden = true; return showEnding(); }
  o = get(o.id) ?? o; closeSpeeds(); $('toast').textContent = '';
  box.querySelector('.what').replaceChildren(thumb(o).cloneNode(true), h('span', {}, h('h3', { id: 'info-title' }, o.name), h('small', {}, `Compare score ${points(score(o))}`)));
  const text = box.querySelector('.math');
  const more = h('button', { className: 'pill line', id: 'info-more' }, h('span', {}, 'Details'));
  more.onclick = () => { more.replaceWith(...breakdown(o)); text.focus({ preventScroll: true }); };
  const same = partner(o, 0), bigger = partner(o, 10), smaller = !bigger && partner(o, -10);
  text.replaceChildren(h('p', {}, o.description?.summary ?? ''), ...[[same, 'About the same size'], [bigger, 'About 10 times bigger'], [smaller, 'About 10 times smaller']].filter(([p]) => p).map(([p, how]) => partnerButton(p, how, o)), more); box.classList.toggle('left', x > innerWidth / 2); box.hidden = false; showEnding(); text.scrollTop = 0;
  text.focus({ preventScroll: true });
  const r = box.getBoundingClientRect(); box.style.transformOrigin = `${x - r.left}px ${y - r.top}px`;
  if (!still()) box.animate([{ transform: 'scale(.1)', opacity: 0 }, { opacity: 1, offset: .4 }, { transform: 'none', opacity: 1 }], { duration: 380, easing: 'cubic-bezier(.3,1.3,.5,1)' });
}

/** Something to put next to an object: what it is, how it compares, and a tap adds it. */
function partnerButton(p, how, o) {
  const b = h('button', { className: 'partner', 'aria-label': `Add ${p.name}. ${how}.` }, thumb(p).cloneNode(true), h('span', {}, h('small', {}, how), h('b', {}, p.name)), h('i', {}, '+'));
  b.onclick = () => {
    const wide = viewNow().width, no = add(p.id, true);
    if (no) return say(no);
    b.disabled = true; b.lastChild.textContent = '\u2713'; wobble(b); say(comparison(p, o) + whereTo(p, wide));
    $('info').querySelector('.math').focus({ preventScroll: true });
  };
  return b;
}
/** What to do to see an object that was just added, when the view, which was `wide` metres, doesn't show it. */
const whereTo = (o, wide) => sees(o) ? '' : ` Zoom ${longest(o) > .3 * wide ? 'out' : 'in'} to see it.`;

/* ---------- quick add ---------- */
const FITS = { id: 'fits', name: 'Fits this view' }, MISSING = { id: 'missing', name: 'Sizes you don\u2019t have yet', start: list => closest(scoreAt(.3 * viewNow().width))(list) };
let oneSize = null; // the size that was tapped on the bar, as a group of its own while the reel is open
let groupsShown = false; // the categories slide out by themselves once a visit, after the first object
/** The objects closest in size to the view, so whatever is added can be seen right away. */
function fitting(n = 14) {
  const { width, ground } = viewNow(), off = o => Math.abs(Math.log(longest(o) / (.3 * width)));
  return [...own.values(), ...full.values()].filter(o => (o.zoomable || !zoom.away) && !(ground && o.zoomable && !o.side.length)).sort((a, b) => off(a) - off(b)).slice(0, n).sort(bySize);
}
const quick = makeQuick($('quick'), {
  groups: () => [FITS, ...(oneSize ? [oneSize] : []), ...(picked.size ? [MISSING] : []), ...(own.size ? [{ id: 'own', name: 'My objects' }] : []), ...categories.filter(c => bySizeIn(c.id).length)],
  items: id => id === FITS.id ? fitting() : id === MISSING.id ? missing() : id === 'size' ? ofSize(oneSize.slot, 16) : bySizeIn(id), picture: o => thumb(o), has: o => picked.has(o.id),
  find: text => [...searchCategories(text).map(c => ({ group: c.id, name: c.name, sample: few(bySizeIn(c.id)).slice(0, 2) })), ...search(text).slice(0, HITS)],
  all: (id, at) => openWindow('objects', at, [FITS.id, MISSING.id, 'size'].includes(id) ? HOME : { at: 'cards', id }),
  toggle({ id }) {
    const o = get(id), wide = viewNow().width, other = newest();
    $('toast').textContent = '';
    if (picked.has(id)) { takeOff(id, true); return true; }
    const no = add(id, true);
    if (no) { say(no); return false; }
    const where = whereTo(o, wide);
    if (other) say(comparison(o, other) + where); else if (where) say(`${o.name} added.${where}`);
    if (!other && !groupsShown) { groupsShown = true; setTimeout(() => { if (!windowOpen) quick.showGroups(); }, 1500); }
    return true;
  },
  changed(on) { if (!on) oneSize = null; hideTip(); $('player').classList.toggle('reeling', on); $('toast').textContent = ''; closeSpeeds(); dock(true); if (!on && !windowOpen) { $('open-more').focus({ preventScroll: true }); if (!picked.size) offerTip(); } },
});

/* ---------- showing the flick ---------- */
const FLICKED = 'moon-zoom-flicked', SCENE_SEEN = 'moon-zoom-scene-seen', TIPS = 2; // how many times in a visit it is shown, to someone who has never flicked the dot
let tips = 0, tipTimer, flickTimer, tipStays = false;
const learned = new Set(); // what this person has done before, in any visit
try { for (const k of [FLICKED, SCENE_SEEN]) if (localStorage.getItem(k)) learned.add(k); } catch { /* storage is blocked */ }
function remember(k) { learned.add(k); try { localStorage.setItem(k, '1'); } catch { /* storage is blocked */ } nudge?.(); }
function hideTip() { clearTimeout(tipTimer); clearInterval(flickTimer); $('tip').hidden = true; }
/** Once the zoom comes to rest, the dot flicks itself twice, and a drop with a few objects on a reel swells out of it. On an empty Moon it stays, and keeps flicking, until people do something about it. */
function offerTip() {
  hideTip();
  const stays = !picked.size;
  if (!stays && (learned.has(FLICKED) || tips >= TIPS)) return;
  tipTimer = setTimeout(() => {
    if (windowOpen || quick.isOpen || speedsOpen || !zoom.away || zoom.moving || !['info', 'score', 'shade', 'ending'].every(id => $(id).hidden)) return;
    tipStays = stays; if (!stays) tips++;
    const tip = $('tip'), reel = tip.querySelector('.reel'), row = h('span', {}, fitting(7).map(o => thumb(o).cloneNode(true)));
    reel.replaceChildren(row); tip.hidden = false;
    if (!still()) {
      const turn = i => `translateX(${-i * 44}px)`, spring = 'cubic-bezier(.2,1.3,.4,1)';
      row.animate([{ transform: turn(0), offset: 0 }, { transform: turn(0), offset: .16, easing: spring }, { transform: turn(2), offset: .4 }, { transform: turn(2), offset: .5, easing: spring }, { transform: turn(4), offset: .74 }, { transform: turn(4), offset: 1 }], { duration: stays ? 4600 : 3000, fill: 'forwards', iterations: stays ? Infinity : 1, direction: stays ? 'alternate' : 'normal' });
      const flick = () => { for (const at of [480, 1500]) setTimeout(() => { if (!tip.hidden) showFlick(); }, at); };
      flick(); if (stays) flickTimer = setInterval(flick, 4600);
    }
    if (stays) return;
    tipTimer = setTimeout(async () => { if (!still()) await tip.animate({ transform: ['none', 'scale(0)'], opacity: [1, .6] }, { duration: 240, easing: 'ease-in' }).finished.catch(() => {}); hideTip(); }, 4600);
  }, 900);
}

const SPEED = 2, SPEEDS = [1, 2, 5, 10]; // SPEED: what every visit and every scene starts with
let speed = SPEED, speedsOpen = false, going = 0; // going: which way it was zooming when the speeds came out
function closeSpeeds() { if (speedsOpen) toggleSpeeds(); }
/** The speeds spill out of the zoom dot. */
function toggleSpeeds(typed) {
  const box = $('speeds'), pool = $('zoomer');
  speedsOpen = !speedsOpen; pool.classList.toggle('open', speedsOpen); $('speed').setAttribute('aria-expanded', speedsOpen);
  if (speedsOpen) hideTip(); else if (!picked.size) offerTip();
  showEnding();
  if (!speedsOpen) { if (box.contains(document.activeElement)) $('lever').focus({ preventScroll: true }); return spill(box, [...box.children], $('knob'), true).then(() => { if (!speedsOpen) box.hidden = true; }); }
  going = heading(); pause();
  box.replaceChildren(...SPEEDS.map(v => { const b = h('button', { className: 'round ' + (v === speed ? '' : 'dark'), 'aria-label': `${v} times speed`, 'aria-pressed': String(v === speed) }, h('span', {}, v + '\u00d7')); b.onclick = () => { setSpeed(v); toggleSpeeds(); if (going) resume(going); }; return b; }));
  box.hidden = false; spill(box, [...box.children], $('knob')); if (typed) box.children[SPEEDS.indexOf(speed)].focus();
}
function setSpeed(v) { speed = v; $('speed-now').textContent = $('speed').querySelector('b').textContent = v + '\u00d7'; $('speed').setAttribute('aria-label', `Zoom speed: ${v} times. Change it`); }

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
let promptText = ''; // as it came, with the place for the object still open
const wish = () => $('wish').value.trim().replace(/\s+/g, ' ');
/** Put what was typed into the prompt. */
function fillPrompt() { $('prompt-text').value = wish() ? promptText.replace(/\[NEEDS INPUT:[^\]]+\]/, () => wish()) : promptText; }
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
    save(); $('paste').value = $('wish').value = ''; fillPrompt(); openWindow(null);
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
function wire() {
  setUpHaptics();
  for (const w of WINDOWS) $(w).querySelector('.close').onclick = w === 'objects' ? leaveLibrary : () => openWindow(null);
  $('game-done').onclick = finishGame; $('game').querySelector('.leave').onclick = () => openWindow('objects', centre($('game').querySelector('.leave')), { at: 'cards', id: get(TRASH).category, front: TRASH });
  $('score').querySelector('.done').onclick = hideScore; $('score').onclick = e => { if (e.target === $('score')) hideScore(); };
  $('variety').onclick = tapVariety; $('variety-cards').onclick = showSizes;
  $('ask-all').onclick = () => answer('home'); $('ask-single').onclick = () => answer('single'); $('ask-no').onclick = () => answer();
  const dim = on => { $('shade').hidden = !on; dock(); };
  moreMenu = makeMenu($('more'), $('open-more'), () => choices().reverse(), dim);
  $('shade').onclick = moreMenu.close;
  $('next-scene').onclick = nextScene; $('add-own').onclick = () => quick.open();
  $('zoom-go').onclick = forward;
  $('tip').onclick = () => { showInfo(null); quick.open(); };
  window.addEventListener('pointerdown', e => { if (!tipStays && !$('tip').contains(e.target)) hideTip(); }, { capture: true, passive: true });
  $('info').querySelector('.done').onclick = () => { showInfo(null); $('lever').focus({ preventScroll: true }); };
  for (const b of document.querySelectorAll('.to-compare')) b.onclick = () => windowOpen === 'objects' ? visit(SCENES) : openWindow('objects', centre(b.lastElementChild), SCENES); // always in reach
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (!$('score').hidden) hideScore(); else if (!$('ask').hidden) answer(); else if (windowOpen === 'objects' && view.at !== 'home') back(); else if (windowOpen) openWindow(null); else { moreMenu.close(); closeSpeeds(); quick.close(); showInfo(null); } }
    if (e.target.role === 'tab' && ['ArrowLeft', 'ArrowRight'].includes(e.key)) { e.preventDefault(); return $('tabs').children[(TABS.findIndex(t => t.id === view.id) + (e.key === 'ArrowRight' ? 1 : 2)) % 3].click(); }
    if (deck && windowOpen && $('score').hidden && !e.target.closest('input,textarea') && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); deck.next(e.key === 'ArrowRight' ? 1 : -1); }
  });
  $('save-form').onsubmit = e => {
    e.preventDefault();
    scenes.unshift({ name: $('scene-name').value.trim() || 'My scene', ...now() });
    if (save()) say('Scene saved.');
    document.activeElement.blur(); renderScenes(); $('objects-title').focus({ preventScroll: true });
  };
  $('cat-back').onclick = back;
  $('open-kinds').onclick = () => { asked = true; visit({ at: 'choose' }); };
  $('find').oninput = renderShelf; $('find-here').oninput = searchHere;
  for (const id of ['find', 'find-here']) $(id).onkeydown = e => { if (e.key === 'Enter') e.target.blur(); else if (e.key === 'Escape' && e.target.value) { e.preventDefault(); e.stopPropagation(); e.target.value = ''; e.target.oninput(); } };
  $('wish').oninput = fillPrompt;
  $('wish-form').onsubmit = async e => {
    e.preventDefault();
    const ok = await copy($('prompt-text').value, $('prompt-text'));
    say(!ok ? 'Copying is blocked here. The prompt is selected, so copy it yourself.' : wish() ? 'Copied, with your object in it. Paste it to your AI.' : 'Copied. Replace the NEEDS INPUT part with your object.');
    if (ok) { document.activeElement.blur(); showStep(2); }
  };
  $('have-file').onclick = () => { showStep(2); $('paste').focus(); };
  $('step-back').onclick = () => showStep(1);
  $('read-paste').onclick = () => check($('paste').value);
  $('choose-file').onclick = () => $('file').click();
  $('file').onchange = e => { takeObject(e.target.files[0]); e.target.value = ''; };
  const drop = $('drop');
  for (const t of ['dragover', 'drop']) window.addEventListener(t, e => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
  drop.ondragover = () => drop.classList.add('over'); drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = e => { drop.classList.remove('over'); if (e.dataTransfer.files[0]) { e.preventDefault(); takeObject(e.dataTransfer.files[0]); } };
  setSpeed(SPEED); $('speed').onclick = e => toggleSpeeds(!e.detail);
  setUpPlayer(quiet => speed * (sceneNow() ? 1 : 1 + 3 * quiet), // it hurries past empty stretches, but a scene keeps one pace
     now => { const stopped = zoom.moving && !now.moving, landed = now.away && !now.moving && (stopped || !zoom.away); zoom = now; if (now.moving) { closeSpeeds(); showInfo(null); hideTip(); } if (stopped) quick.again(); if (landed) offerTip(); dock(); nudge?.(); }, toggleSpeeds, () => { remember(FLICKED); showInfo(null); quick.open(); }, (o, x, y) => { quick.close(); showInfo(o, x, y); });
}
async function main() {
  const text = async p => { const r = await fetch(p + V); if (!r.ok) throw new Error(`${p}: ${r.status}`); return r.text(); };
  const [library, cats, ready, prompt] = await Promise.all([text('library.json'), text('categories.json'), text('scenes.json'), text('prompt/object-prompt.txt'), document.fonts.load('bold 20px Quicksand').catch(() => {})]);
  for (const raw of JSON.parse(library)) { // one bad file never stops the others
    let r; try { r = readObject(raw); } catch (e) { r = { errors: [e.message] }; }
    if (r.object) full.set(r.object.id, r.object); else console.error('Skipped an object:', raw?.name, r.errors);
  }
  categories = JSON.parse(cats); readyMade = JSON.parse(ready);
  promptText = prompt; fillPrompt();
  debtBase = full.get(DEBT_ID); wire(); load();
  if (debtBase) full.set(DEBT_ID, makeDebt(debtBase, debt));
  refresh();
}
const ready = main().catch(e => { console.error(e); $('cap-see').textContent = "The Moon couldn't load. Check your connection and refresh the page."; });
let loaded = false;
ready.then(() => { loaded = !!model; });
playIntro({ ready, still: still() }).then(go => {
  if (!loaded) return;
  if (go === 'scenes') openWindow('objects', [innerWidth / 2, innerHeight / 2], SCENES); else forward();
  nudge = makeNudge($('compare'), () => !windowOpen && !zoom.moving && !speedsOpen && !quick.isOpen && $('info').hidden && $('shade').hidden && $('score').hidden, () => !learned.has(SCENE_SEEN)); // it only comes up over the Moon, while nothing else is going on
});
