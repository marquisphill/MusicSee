// Quick add: a small reel of objects over the zoom, and a wheel of categories that rolls up out of it.
import { makeDeck } from './deck.js?v=e94ba9cb';
import { makeWheel } from './wheel.js?v=e94ba9cb';
import { still, wobble, centre } from './gloop.js?v=e94ba9cb';

const make = (tag, className, ...kids) => { const e = document.createElement(tag); e.className = className; e.append(...kids); return e; };
/**
 * box: the element that holds the reel and the wheel. groups(): [{ id, name }], and the first one shows first. items(id): the objects in a group. picture(object): its small picture.
 * has(object): is it on the Moon? find(text): the categories, as { group, name, sample }, and the objects with that name. all(id, point): the last card of a group was tapped, to see it in the Library. toggle(object): put it there or take it off. Returns false when it can't. changed(): the reel opened or closed.
 */
const ALL = { name: 'See all' }; // the last card of every group
export function makeQuick(box, { groups, items, picture, has, find, toggle, all, changed }) {
  const reel = box.querySelector('.objects'), cats = box.querySelector('.groups'), name = box.querySelector('.group-name'), more = box.querySelector('.show-groups'), seek = box.querySelector('.seek'), lens = box.querySelector('.lens'), shut = box.querySelector('.done');
  let deck, wheel, group, open = false, finding = false, timer, peek;
  function fill(card, o) {
    if (o === ALL) {
      const b = make('button', 'item all', make('span', '', '\u2192'), make('b', '', ALL.name)), g = group;
      b.setAttribute('aria-label', 'See all in the Library'); b.onclick = () => all(g.id, centre(b));
      return card.replaceChildren(b);
    }
    if (o.group) { // a category that a search found: a tap shows what is in it
      const b = make('button', 'item kind-card', make('span', '', ...o.sample.map(x => picture(x).cloneNode(true))), make('b', '', o.name), make('small', '', 'Category'));
      b.setAttribute('aria-label', `Open the category ${o.name}`); b.onclick = () => { group = groups().find(g => g.id === o.group) ?? group; search(false); };
      return card.replaceChildren(b);
    }
    const on = has(o), b = make('button', 'item', picture(o).cloneNode(true), make('b', '', o.name), make('i', '', on ? '\u2713' : '+'));
    b.setAttribute('aria-label', on ? `Take off ${o.name}` : `Add ${o.name}`);
    b.onclick = () => { if (!toggle(o)) return; deck.refill(); const now = card.querySelector('.item'); wobble(now); now.focus({ preventScroll: true }); };
    card.classList.toggle('on', on); card.replaceChildren(b);
  }
  /** `pick(list)`: which object to start with. */
  function showGroup(g, pick) {
    group = g; name.textContent = g.name;
    const list = items(g.id), from = g.id === groups()[0].id ? list.length >> 1 : 0; // what fits best is in the middle
    show([...list, ALL], Math.max(0, pick ? pick(list) : list.findIndex((o, i) => i >= from && !has(o))));
  }
  function show(list, start) { deck = makeDeck(list, fill, start, () => {}); reel.replaceChildren(deck.node); }
  /** The search box takes the place of the names above the reel, and the reel shows what it finds. Without it, the group from before comes back. */
  function search(on) {
    if (on === finding) return;
    finding = on; box.classList.toggle('finding', on);
    for (const e of [name, more, lens]) e.hidden = on;
    seek.hidden = !on; seek.value = ''; shut.setAttribute('aria-label', on ? 'Close search' : 'Close quick add');
    if (on) { showCats(false); seek.focus({ preventScroll: true }); } else if (open) { showGroup(group); lens.focus({ preventScroll: true }); }
  }
  function look() {
    const text = seek.value.trim(), list = text && find(text);
    if (!text) showGroup(group); else if (list.length) show(list, 0); else { deck = null; reel.replaceChildren(make('p', 'none', 'Nothing with that name.')); }
  }
  function showCats(on) {
    clearTimeout(peek); if (on !== cats.hidden) return;
    more.setAttribute('aria-expanded', on);
    if (!on) {
      clearTimeout(timer); wheel = null;
      const gone = () => { if (!wheel) { cats.hidden = true; cats.replaceChildren(); } };
      return still() ? gone() : cats.animate({ transform: ['none', 'translateY(70px)'], opacity: [1, 0] }, { duration: 180, easing: 'ease-in' }).finished.then(gone, gone);
    }
    const list = groups();
    wheel = makeWheel(list, Math.max(0, list.findIndex(g => g.id === group.id)), i => { clearTimeout(timer); timer = setTimeout(() => { if (list[i].id !== group.id) showGroup(list[i]); }, 140); }, () => showCats(false)); // once the wheel comes to rest
    cats.hidden = false; cats.replaceChildren(wheel.node); wheel.settle();
    if (!still()) cats.animate({ transform: ['translateY(70px)', 'none'], opacity: [0, 1] }, { duration: 420, easing: 'cubic-bezier(.3,1.4,.5,1)' });
  }
  function set(on) {
    if (on === open) return;
    open = on; search(false); showCats(false); box.hidden = !on; changed(on);
    if (!on) return reel.replaceChildren();
    showGroup(groups()[0]);
    if (!still()) box.animate({ transform: ['translateY(120px)', 'none'], opacity: [0, 1] }, { duration: 460, easing: 'cubic-bezier(.3,1.35,.5,1)' });
  }
  cats.addEventListener('pointerdown', () => clearTimeout(peek)); cats.addEventListener('keydown', () => clearTimeout(peek));
  more.onclick = () => showCats(cats.hidden);
  shut.onclick = () => finding ? search(false) : set(false);
  lens.onclick = () => search(true);
  seek.oninput = look;
  seek.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); seek.blur(); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); search(false); } }; // Enter puts the keyboard away
  box.addEventListener('keydown', e => { // the arrow keys turn what is in use, not the zoom
    const onWheel = !cats.hidden && (cats.contains(e.target) || e.target === more), way = (onWheel ? { ArrowUp: 1, ArrowDown: -1 } : { ArrowRight: 1, ArrowLeft: -1 })[e.key];
    if (e.target === seek || (!way && !e.key.startsWith('Arrow'))) return;
    e.preventDefault(); e.stopPropagation(); if (way) (onWheel ? wheel : deck)?.next(way);
  });
  return { open: () => set(true), close: () => set(false),
    /** Open on one group, at the object that pick(list) chooses. */
    openAt(id, pick) { set(true); search(false); const g = groups().find(g => g.id === id); if (g) { showCats(false); showGroup(g, pick); } },
    /** Slide out the categories, to show that they are there. They go back when nobody touches them. */
    showGroups() { if (!open || finding || !cats.hidden) return; showCats(true); peek = setTimeout(() => showCats(false), 4000); },
    get isOpen() { return open; }, /** Fill the first group again, when what fits has changed. */ again() { if (open && !finding && group.id === groups()[0].id) showGroup(group); } };
}
