// The page: which objects show in each scene, the two lists, and adding your own objects.
import { readObject, scaleToPublishedArea, extent, moonShare, moonsAcross, beside } from './engine/object-format.mjs?v=3781de53';
import { longest, MAX_MOON, MAX_ZOOM } from './engine/plan.mjs?v=3781de53';
import { bbox } from './engine/geometry.mjs?v=3781de53';
import { DEBT_ID, DEBT_START, DEBT_MAX, dollars, readDollars, makeDebt } from './engine/debt.mjs?v=3781de53';
import { buildModel, drawShapes, dim, el as svgEl } from './render.js?v=3781de53';
import { playIntro } from './intro.js?v=3781de53';
import { setUpPlayer, show as showPicture, pause } from './player.js?v=3781de53';

const KEY = 'moon-zoom', OLD_KEY = 'moon-scale-2', V = new URL(import.meta.url).search; // V: this build's version, so data files are never out of date. OLD_KEY: where scenes were saved before the app was called Moon Zoom
const $ = id => document.getElementById(id);
const full = new Map(), own = new Map(); // the two lists: objects by id
/**
 * default: every object in the Library. `changed` holds only what the visitor switched, so new objects and a new starting set still arrive.
 * mine: a few starting objects, plus the ones the visitor picked or made. Hidden ones stay in the scene but not in the picture.
 */
const state = { scene: 'default', changed: new Map(), mine: new Set(), hidden: new Set(), given: new Set() }; // given: starting objects My scene has already had, so taking one out is for good
let debt = DEBT_START, debtBase = null, debtDraft = null; // dollars; the object as it came; what is typed while editing, or null
let startSet = new Set(), startMine = [], model, tab = 'full';
let categories = [], open = null; // the Library's categories, and the id of the open one. 'showing' is everything on screen.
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

/* ---------- scenes ---------- */
const isMine = () => state.scene === 'mine';
const inScene = (id, scene = state.scene) => scene === 'mine' ? state.mine.has(id) : full.has(id);
const showing = (id, scene = state.scene) => inScene(id, scene) && (scene === 'mine' ? !state.hidden.has(id) : state.changed.get(id) ?? startSet.has(id));
const shown = (scene = state.scene) => [...(scene === 'mine' ? state.mine : full.keys())].filter(id => showing(id, scene)).map(get);
const limit = o => o.zoomable ? MAX_ZOOM : MAX_MOON;
const roomFor = (o, scene) => shown(scene).filter(x => x.zoomable === o.zoomable).length < limit(o);
const fullText = o => o.zoomable ? `The zoom already shows ${MAX_ZOOM} objects` : `The Moon already shows ${MAX_MOON} big objects`;
function setShowing(id, on, scene = state.scene) {
  if (scene === 'mine') on ? state.hidden.delete(id) : state.hidden.add(id);
  else on === startSet.has(id) ? state.changed.delete(id) : state.changed.set(id, on);
}
/** Draw the scene again. `keep` stays at the same zoom. */
function refresh(keep) {
  const list = shown();
  model = buildModel({ moon: list.filter(o => !o.zoomable), zoom: list.filter(o => o.zoomable) });
  showPicture(model, isMine() ? 'My scene' : 'Default scene', keep);
  renderList(); save();
}
const misfit = o => model.overflow.includes(o);
const misfitText = o => `${o.name} doesn't fit on the Moon with the others at true scale. Hide a big one to make room.`;
function toggle(id) {
  const o = get(id), on = !showing(id);
  if (on && !roomFor(o)) return say(`${fullText(o)}. Hide one first.`);
  setShowing(id, on); refresh(true);
  say(on && misfit(o) ? misfitText(o) : `${o.name} is ${on ? 'showing' : 'hidden'}.`);
}
/** Put an object in My scene. When the scene is full it arrives hidden. */
function addToMine(id) {
  const o = get(id), room = roomFor(o, 'mine');
  state.mine.add(id); room ? state.hidden.delete(id) : state.hidden.add(id);
  return room ? '' : ` ${fullText(o)} there, so it's hidden for now.`;
}
function switchScene(scene) {
  state.scene = scene; refresh(false);
}
let storageWorks = true;
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ version: 2, scene: state.scene, changed: [...state.changed], mine: [...state.mine], hidden: [...state.hidden], given: [...state.given], debt, objects: [...own.values()] }));
    storageWorks = true;
  } catch { if (storageWorks && (own.size || state.mine.size)) say("This browser can't save any more, so your latest changes won't be here next time."); storageWorks = false; }
}
/** Bring back the last visit. Anything damaged is left out, so one bad entry never loses the rest. */
function load() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(KEY) ?? localStorage.getItem(OLD_KEY)); } catch { /* storage is blocked or damaged: start fresh */ }
  if (raw?.version !== 2) return giveStart();
  const arr = x => Array.isArray(x) ? x : [];
  for (const x of arr(raw.objects)) { try { const { object } = readObject(x); if (object?.id.startsWith('my-')) own.set(object.id, object); } catch { /* skip it */ } }
  for (const e of arr(raw.changed)) if (Array.isArray(e) && full.has(e[0]) && typeof e[1] === 'boolean') setShowing(e[0], e[1], 'default');
  for (const id of arr(raw.mine)) if (get(id)) state.mine.add(id);
  for (const id of arr(raw.hidden)) if (state.mine.has(id)) state.hidden.add(id);
  for (const id of arr(raw.given)) state.given.add(id);
  if (raw.scene === 'mine') state.scene = 'mine';
  if (Number.isInteger(raw.debt) && raw.debt >= 1 && raw.debt <= DEBT_MAX) debt = raw.debt;
  // The limits always hold, even if the starting set or an object changed since then.
  for (const scene of ['default', 'mine']) for (const z of [true, false]) for (const o of shown(scene).filter(o => o.zoomable === z).slice(z ? MAX_ZOOM : MAX_MOON)) setShowing(o.id, false, scene);
  giveStart();
}
/** Put the starting objects in My scene, once each. A visitor who already made the same one keeps theirs. */
function giveStart() {
  for (const id of startMine) if (!state.given.has(id)) { state.given.add(id); if (!state.mine.has('my-' + id)) addToMine(id); }
}

/* ---------- the lists ---------- */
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
const thumb = pictures('thumb', 44, 44, 3), photo = pictures('photo', 320, 180, 14); // the small ones on the category cards, and the large one above each object
/** The amount box in the Your Debt row. No other object can be changed. */
function debtForm() {
  const box = h('input', { id: 'debt-amount', type: 'text', inputMode: 'decimal', autocomplete: 'off', value: debtDraft, 'aria-describedby': 'debt-help' }), form = h('form', { className: 'edit' });
  const done = text => { debtDraft = null; renderList(); $('edit-' + DEBT_ID)?.focus(); if (text) say(text); };
  const cancel = h('button', { type: 'button', className: 'wbtn' }, 'Cancel'), help = h('p', { className: 'hint', id: 'debt-help' }, 'The amount is only saved in this browser.');
  box.oninput = () => { debtDraft = box.value; };
  box.onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); done(); } };
  cancel.onclick = () => done();
  form.onsubmit = e => {
    e.preventDefault();
    const n = readDollars(box.value);
    if (!n) { box.setAttribute('aria-invalid', 'true'); help.textContent = `Type an amount from $1 to ${dollars(DEBT_MAX)}.`; help.className = 'msg'; return box.focus(); }
    debt = n; full.set(DEBT_ID, makeDebt(debtBase, n)); debtDraft = null;
    showing(DEBT_ID) ? refresh(true) : (renderList(), save());
    $('edit-' + DEBT_ID)?.focus();
    say(`${dollars(n)} is ${get(DEBT_ID).subtitle}: a stack ${dim(get(DEBT_ID).size_m.height)} tall.`);
  };
  form.append(h('label', { for: 'debt-amount' }, 'How much do you owe, in US dollars?'), box, h('div', { className: 'btns' }, h('button', { type: 'submit', className: 'wbtn default' }, 'Save'), cancel), help);
  return form;
}
const steps = list => list.map(s => h('li', {}, h('b', {}, s.title + ': '), s.text));
/** The math, the guesses and the sources behind an object. */
function breakdown(o) {
  const d = o.description, links = o.sources.map(s => h('li', {}, s.url ? h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, s.title) : s.title));
  return [
    ...(d?.math.length ? [h('h5', {}, 'The math'), h('ol', { className: 'list' }, steps(d.math))] : []),
    ...(d?.guesses.length ? [h('h5', {}, "Where it's a guess"), h('ul', { className: 'list' }, steps(d.guesses))] : []),
    !d && o.accuracy_note && h('p', {}, o.accuracy_note),
    h('h5', {}, 'Sources'), links.length ? h('ul', { className: 'list' }, links) : h('p', {}, 'None listed.'),
  ].filter(Boolean);
}
/** The Details button at the bottom of a card, and what it opens: the math, the guesses and the sources. */
function details(o) {
  const box = h('div', { className: 'math', id: 'math-' + o.id }), b = h('button', { className: 'more', id: 'details-' + o.id, 'aria-controls': box.id, 'aria-label': `Details: ${o.name}` }, 'Details');
  const set = open => { b.setAttribute('aria-expanded', open); box.hidden = !open; if (open && !box.children.length) box.append(...breakdown(o)); };
  set(mathOpen.has(o.id));
  b.onclick = () => { const open = box.hidden; open ? mathOpen.add(o.id) : mathOpen.delete(o.id); set(open); };
  return [b, box];
}
let armed = null; // the object whose Delete button was tapped once
function row(o) {
  const id = o.id, member = inScene(id), on = showing(id), acts = [];
  const button = (key, text, label, act, main) => { const b = h('button', { className: main ? 'wbtn default' : 'wbtn', id: `${key}-${id}`, 'aria-label': `${label}: ${o.name}` }, text); b.onclick = act; acts.push(b); };
  if (member) button('show', on ? 'Hide' : 'Show', on ? 'Hide' : 'Show', () => toggle(id));
  if (state.mine.has(id)) button('mine', isMine() ? 'Take out' : 'Take out of My scene', 'Take out of My scene', () => { state.mine.delete(id); state.hidden.delete(id); isMine() ? refresh(false) : (renderList(), save()); say(`${o.name} is out of My scene.`); });
  else button('mine', 'Add to My scene', 'Add to My scene', () => { const note = addToMine(id); isMine() ? refresh(false) : (renderList(), save()); say(isMine() && !note && misfit(o) ? misfitText(o) : `${o.name} is in My scene.${note}`); }, true);
  if (id === DEBT_ID && debtDraft === null) button('edit', 'Edit amount', 'Edit amount', () => { debtDraft = debt.toLocaleString('en-US'); renderList(); $('debt-amount').focus(); $('debt-amount').select(); });
  if (own.has(id)) button('delete', armed === id ? 'Tap again to delete' : 'Delete', armed === id ? 'Tap again to delete' : 'Delete', () => {
    if (armed !== id) { armed = id; return renderList(); }
    armed = null; const was = showing(id); own.delete(id); state.mine.delete(id); state.hidden.delete(id);
    was ? refresh(false) : (renderList(), save()); say(`${o.name} was deleted.`);
  });
  const note = !member ? '' : !on ? 'Hidden' : misfit(o) ? "Doesn't fit" : 'Showing';
  return h('li', { className: on ? '' : 'off' }, photo(o), h('div', { className: 'name' }, h('b', {}, o.name), h('span', { className: 'hint' }, `${id === DEBT_ID ? o.subtitle + ' \u00b7 ' : ''}${sizeText(o)} \u00b7 ${beside(o) ? moonsAcross(o) : moonShare(o) + ' of the Moon'}`, note && h('span', { className: 'state' }, ` \u00b7 ${note}`))), h('p', {}, o.description?.summary || 'This object was made before descriptions were added.'), h('div', { className: 'acts' }, acts), id === DEBT_ID && debtDraft !== null ? debtForm() : '', details(o));
}
function renderList() {
  const focus = document.activeElement?.id, scroller = $('objects').querySelector('.win-inner'), top = scroller.scrollTop;
  const list = shown(), zoom = list.filter(o => o.zoomable).length;
  $('counts').textContent = `Showing ${list.length - zoom} of ${MAX_MOON} big objects on the Moon, and ${zoom} of ${MAX_ZOOM} in the zoom.`;
  const no = model.overflow; $('misfit').hidden = !no.length;
  $('misfit').textContent = no.length ? `Doesn't fit at true scale: ${no.map(o => o.name).join(', ')}. Nothing gets shrunk, so hide a big one to make room.` : '';
  $('mine-label').textContent = `My scene (${state.mine.size})`;
  for (const r of document.querySelectorAll('[name=scene]')) r.checked = r.value === state.scene;
  $('reset').hidden = isMine() || !state.changed.size;
  $('tab-full').textContent = `Library (${full.size})`; $('tab-own').textContent = `My objects (${own.size})`;
  for (const t of ['full', 'own']) { $('tab-' + t).setAttribute('aria-selected', t === tab); $('tab-' + t).tabIndex = t === tab ? 0 : -1; }
  $('list').setAttribute('aria-labelledby', 'tab-' + tab);
  const objects = [...(tab === 'full' ? full : own).values()], find = $('find').value.trim().toLowerCase(), hits = objects.filter(o => o.name.toLowerCase().includes(find)).sort(bySize);
  $('find').hidden = objects.length < 9; $('find').placeholder = tab === 'full' ? 'Search the whole Library' : 'Find an object';
  const group = (title, items) => items.length ? [h('h3', {}, title), h('ul', { className: 'rows' }, items.map(row))] : [];
  $('list').replaceChildren(...(tab === 'full' && !find ? open ? categoryPage() : [categoryGrid()] : !objects.length ? [emptyList()] : hits.length || !find ? [...group('Big: on the Moon, or beside it', hits.filter(o => !o.zoomable)), ...group('Small: on the Moon and in the zoom', hits.filter(o => o.zoomable))] : [h('p', { className: 'empty' }, 'Nothing with that name.')]));
  if (focus && document.activeElement?.id !== focus) $(focus)?.focus({ preventScroll: true });
  scroller.scrollTop = top;
}
const inCategory = id => id === 'showing' ? shown() : [...full.values()].filter(o => o.category === id);
/** Every category as a button with a few of its objects. Empty ones are shown, so people know what is coming. */
function categoryGrid() {
  const card = (id, name, blurb) => {
    const items = inCategory(id).sort(bySize), pick = items.length > 3 ? [items[0], items[items.length >> 1], items.at(-1)] : items;
    const b = h('button', { className: 'cat', id: 'cat-' + id, disabled: !items.length }, h('b', {}, name), h('span', { className: 'pics' }, pick.map(o => thumb(o).cloneNode(true))),
      h('span', { className: 'hint' }, blurb), h('span', { className: 'n' }, items.length ? `${items.length} object${items.length > 1 ? 's' : ''}` : 'Coming soon'));
    b.onclick = () => openCategory(id);
    return h('li', { className: id === 'showing' ? 'wide' : '' }, b);
  };
  return h('ul', { className: 'cats' }, card('showing', 'On screen now', 'Everything in the scene you are looking at.'), categories.map(c => card(c.id, c.name, c.blurb)));
}
function categoryPage() {
  const c = open === 'showing' ? { name: 'On screen now', blurb: 'Hide one to make room for another.' } : categories.find(c => c.id === open), items = inCategory(open).sort(bySize);
  const back = h('button', { className: 'wbtn', id: 'cat-back' }, '\u2039 All categories');
  back.onclick = () => openCategory(null);
  return [back, h('h3', { id: 'cat-title', tabIndex: -1 }, `${c.name} (${items.length})`), h('p', { className: 'hint' }, c.blurb), items.length ? h('ul', { className: 'rows' }, items.map(row)) : h('p', { className: 'empty' }, 'Nothing is showing.')];
}
/** Open a category, or go back to all of them with null. */
function openCategory(id) {
  const from = open;
  open = id; armed = null; debtDraft = null; renderList();
  (id ? $('cat-title') : $('cat-' + from))?.focus({ preventScroll: true });
  (id ? $('list') : $('cat-' + from))?.scrollIntoView({ block: id ? 'start' : 'center' });
}
function emptyList() {
  const b = h('button', { className: 'wbtn default' }, 'Add object');
  b.onclick = () => openWindow('add');
  return h('div', { className: 'empty' }, h('p', {}, "You haven't made any objects yet."), h('div', { className: 'btns' }, b));
}
/** Open one window, or close them with null. */
function openWindow(id) {
  const was = ['objects', 'add'].find(w => !$(w).hidden);
  pause(); armed = null; debtDraft = null;
  for (const w of ['objects', 'add']) { $(w).hidden = w !== id; $('open-' + w).setAttribute('aria-expanded', w === id); }
  document.documentElement.classList.toggle('docked', !!id);
  if (id === 'objects') renderList();
  if (id) $(id + '-title').focus({ preventScroll: true }); else if (was) $('open-' + was).focus({ preventScroll: true });
}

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
function showErrors(errors) {
  const list = errors.slice(0, 12), note = h('textarea', { readOnly: true, rows: 6, hidden: true, 'aria-label': 'Message for your AI' });
  note.value = `The app could not use your moon-zoom-object file. Problems:\n${list.map(e => '- ' + e).join('\n')}\n\nPlease fix them, keep to the same file rules, and send the whole file again.`;
  const b = h('button', { className: 'wbtn default' }, 'Copy for your AI');
  b.onclick = async () => { const ok = await copy(note.value); if (!ok) { note.hidden = false; note.focus(); note.select(); } say(ok ? 'Copied. Paste it to your AI.' : 'Copying is blocked here. The text is selected, so copy it yourself.'); };
  $('result').replaceChildren(h('h4', {}, "That file can't be used yet"), h('ul', { className: 'list' }, list.map(e => h('li', {}, e))), h('p', { className: 'hint' }, 'Nothing was added.'), h('div', { className: 'btns' }, b), note);
}
function showPreview(o, warnings) {
  const box = $('result'), off = o.area_km2 && o.published_area_km2 && Math.abs(o.area_km2 / o.published_area_km2 - 1) > .05;
  const kids = [h('h4', {}, o.name + (o.subtitle ? ` (${o.subtitle})` : '')), h('p', {}, sizeText(o)), picture(o, 'top', 360, 180, 12)];
  if (o.side.length) kids.push(picture(o, 'side', 360, 180, 12), h('p', { className: 'hint' }, 'Seen from above, then from the ground.'));
  if (warnings.length) kids.push(h('b', {}, 'Worth checking'), h('ul', { className: 'list' }, warnings.map(w => h('li', {}, w))));
  if (off) {
    const b = h('button', { className: 'wbtn' }, 'Match published area');
    b.onclick = () => { showPreview(scaleToPublishedArea(o), warnings.filter(w => !w.includes('published area'))); say('The outline now matches the published area.'); box.focus(); };
    kids.push(h('div', { className: 'btns' }, b));
  }
  kids.push(h('p', {}, o.description.summary), ...breakdown(o));
  const add = h('button', { className: 'wbtn default' }, 'Add it'), no = h('button', { className: 'wbtn' }, 'Cancel');
  no.onclick = () => { box.replaceChildren(); $('paste').focus(); };
  add.onclick = () => {
    const id = keep(o), note = addToMine(id);
    box.replaceChildren(); $('paste').value = '';
    tab = 'own'; $('find').value = ''; state.scene = 'mine';
    openWindow('objects'); refresh(false);
    say(!note && misfit(get(id)) ? misfitText(get(id)) : `${o.name} is in My objects and My scene.${note}`);
  };
  box.replaceChildren(...kids, h('p', { className: 'msg' }, o.zoomable ? 'It goes on the Moon and in the zoom.' : beside(o) ? 'It is too big to lie on the Moon, so it stands beside it.' : 'It goes on the Moon only. It is big enough to see without zooming.'), h('div', { className: 'btns' }, add, no));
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
const SPEED_KEY = 'moon-zoom-speed';
function wire() {
  for (const w of ['objects', 'add']) { $('open-' + w).onclick = () => openWindow($(w).hidden ? w : null); $(w).querySelector('.close').onclick = () => openWindow(null); }
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.querySelector('.window:not([hidden])')) openWindow(null); });
  for (const r of document.querySelectorAll('[name=scene]')) r.onchange = () => { switchScene(r.value); say(isMine() && !state.mine.size ? 'My scene is empty. Tap Add to My scene on any object.' : ''); };
  $('reset').onclick = () => { state.changed.clear(); refresh(true); say('The default scene is back to how it started.'); $('objects-title').focus({ preventScroll: true }); };
  const tabs = ['full', 'own'], pickTab = t => { tab = t; open = null; armed = null; $('find').value = ''; renderList(); };
  for (const t of tabs) {
    $('tab-' + t).onclick = () => pickTab(t);
    $('tab-' + t).onkeydown = e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { const other = tabs.find(x => x !== t); pickTab(other); $('tab-' + other).focus(); } };
  }
  $('find').oninput = renderList;
  $('copy-prompt').onclick = async () => say(await copy($('prompt-text').value, $('prompt-text')) ? 'Copied. Replace the NEEDS INPUT part with your object.' : 'Copying is blocked here. The prompt is selected, so copy it yourself.');
  $('read-paste').onclick = () => check($('paste').value);
  $('choose-file').onclick = () => $('file').click();
  $('file').onchange = e => { takeObject(e.target.files[0]); e.target.value = ''; };
  const drop = $('drop');
  for (const t of ['dragover', 'drop']) window.addEventListener(t, e => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
  drop.ondragover = () => drop.classList.add('over'); drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = e => { drop.classList.remove('over'); if (e.dataTransfer.files[0]) { e.preventDefault(); takeObject(e.dataTransfer.files[0]); } };
  const speeds = [...document.querySelectorAll('[name=speed]')];
  try { const saved = localStorage.getItem(SPEED_KEY), r = speeds.find(r => r.value === saved); if (r) r.checked = true; } catch { /* storage is blocked */ }
  for (const r of speeds) r.onchange = () => { try { localStorage.setItem(SPEED_KEY, r.value); } catch { /* storage is blocked */ } };
  setUpPlayer(() => +speeds.find(r => r.checked).value, () => say(model.placed.length ? 'Nothing small to zoom in on. Tap Objects and add something from the Small list.' : 'This scene is empty. Tap Objects to add something.'));
}
async function main() {
  const text = async p => { const r = await fetch(p + V); if (!r.ok) throw new Error(`${p}: ${r.status}`); return r.text(); };
  const [library, start, cats, prompt] = await Promise.all([text('library.json'), text('scene-default.json'), text('categories.json'), text('prompt/object-prompt.txt'), document.fonts.load('bold 20px MoonSans').catch(() => {})]);
  for (const raw of JSON.parse(library)) { // one bad file never stops the others
    let r; try { r = readObject(raw); } catch (e) { r = { errors: [e.message] }; }
    if (r.object) full.set(r.object.id, r.object); else console.error('Skipped an object:', raw?.name, r.errors);
  }
  categories = JSON.parse(cats);
  const first = JSON.parse(start);
  startSet = new Set(first.show.filter(id => full.has(id))); startMine = first.my_scene.filter(id => full.has(id));
  $('prompt-text').value = prompt;
  debtBase = full.get(DEBT_ID); wire(); load();
  if (debtBase) full.set(DEBT_ID, makeDebt(debtBase, debt));
  refresh(false);
  $('open-objects').disabled = $('open-add').disabled = false;
}
const ready = main().catch(e => { console.error(e); $('cap-count').textContent = "The Moon couldn't load. Check your connection and refresh the page."; });
playIntro({ ready, still: matchMedia('(prefers-reduced-motion: reduce)').matches }).then(go => {
  if (go !== 'library' || $('open-objects').disabled) return;
  openWindow('objects'); $('tab-full').scrollIntoView({ block: 'start' });
});
