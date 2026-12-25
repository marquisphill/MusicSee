// Quick add: a small reel of objects over the zoom, and a second reel of categories that slides out of it.
import { makeDeck } from './deck.js?v=454df1f8';
import { still, wobble } from './gloop.js?v=454df1f8';

const make = (tag, className, ...kids) => { const e = document.createElement(tag); e.className = className; e.append(...kids); return e; };
/**
 * box: the element that holds both reels. groups(): [{ id, name }], and the first one shows first. items(id): the objects in a group. picture(object): its small picture.
 * has(object): is it on the Moon? toggle(object): put it there or take it off. Returns false when it can't. changed(): the reel opened or closed.
 */
export function makeQuick(box, { groups, items, picture, has, toggle, changed }) {
  const reel = box.querySelector('.objects'), cats = box.querySelector('.groups'), name = box.querySelector('.group-name'), more = box.querySelector('.show-groups');
  let deck, wheel, group, open = false, timer;
  function fill(card, o) {
    const on = has(o), b = make('button', 'item', picture(o).cloneNode(true), make('b', '', o.name), make('i', '', on ? '\u2713' : '+'));
    b.setAttribute('aria-label', on ? `Take off ${o.name}` : `Add ${o.name}`);
    b.onclick = () => { if (!toggle(o)) return; deck.refill(); const now = card.querySelector('.item'); wobble(now); now.focus({ preventScroll: true }); };
    card.classList.toggle('on', on); card.replaceChildren(b);
  }
  function showGroup(g) {
    group = g; name.textContent = g.name;
    const list = items(g.id), from = g.id === groups()[0].id ? list.length >> 1 : 0; // what fits best is in the middle
    deck = makeDeck(list, fill, Math.max(0, list.findIndex((o, i) => i >= from && !has(o))), () => {});
    reel.replaceChildren(deck.node);
  }
  function showCats(on) {
    if (on !== cats.hidden) return;
    more.setAttribute('aria-expanded', on);
    if (!on) {
      clearTimeout(timer); wheel = null;
      const gone = () => { if (!wheel) { cats.hidden = true; cats.replaceChildren(); } };
      return still() ? gone() : cats.animate({ transform: ['none', 'translateY(70px)'], opacity: [1, 0] }, { duration: 180, easing: 'ease-in' }).finished.then(gone, gone);
    }
    const all = groups();
    wheel = makeDeck(all, (card, g) => { const b = make('button', 'group', g.name); b.onclick = () => showCats(false); card.replaceChildren(b); }, Math.max(0, all.findIndex(g => g.id === group.id)),
      i => { clearTimeout(timer); timer = setTimeout(() => { if (all[i].id !== group.id) showGroup(all[i]); }, 140); }); // once the reel comes to rest
    cats.hidden = false; cats.replaceChildren(wheel.node);
    if (!still()) cats.animate({ transform: ['translateY(70px)', 'none'], opacity: [0, 1] }, { duration: 420, easing: 'cubic-bezier(.3,1.4,.5,1)' });
  }
  function set(on) {
    if (on === open) return;
    open = on; showCats(false); box.hidden = !on; changed(on);
    if (!on) return reel.replaceChildren();
    showGroup(groups()[0]);
    if (!still()) box.animate({ transform: ['translateY(120px)', 'none'], opacity: [0, 1] }, { duration: 460, easing: 'cubic-bezier(.3,1.35,.5,1)' });
  }
  more.onclick = () => showCats(cats.hidden);
  box.querySelector('.done').onclick = () => set(false);
  box.addEventListener('keydown', e => { // the arrow keys turn the reel in use, not the zoom
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault(); e.stopPropagation(); (cats.contains(e.target) ? wheel : deck).next(e.key === 'ArrowRight' ? 1 : -1);
  });
  return { open: () => set(true), close: () => set(false), get isOpen() { return open; }, /** Fill the first group again, when what fits has changed. */ again() { if (open && group.id === groups()[0].id) showGroup(group); } };
}
