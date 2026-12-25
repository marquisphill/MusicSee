// A wheel of names standing on its edge: the chosen one is in front at the bottom, and the rest roll up and away over the top.
import { still } from './gloop.js?v=d05a275a';
import { click } from './haptics.js?v=d05a275a';

const ROW = 46, TURN = .3, R = ROW / TURN, ROUNDS = 5; // ROUNDS: how many times the names go around, so the wheel seems to have no end. ROW: how far to scroll for one name. TURN: how far the wheel turns for it.
/**
 * items: [{ name }]. start: the one in front. moved(i): another one came to the front. chosen(): the one in front was tapped.
 * The browser does the scrolling, with the last name of the last round at the top of the list. This only bends the list into a wheel.
 */
export function makeWheel(items, start, moved, chosen) {
  const wheel = document.createElement('ul'), n = items.length, last = n * ROUNDS - 1, first = start + n * (ROUNDS >> 1);
  wheel.className = 'wheel';
  let front = first, ready = false;
  const names = Array.from({ length: last + 1 }, (_, i) => {
    const slot = document.createElement('li'), b = document.createElement('button');
    b.textContent = items[i % n].name; b.className = 'group'; b.onclick = () => i === front ? chosen() : go(i);
    slot.append(b); wheel.prepend(slot); return b;
  });
  const at = () => last - wheel.scrollTop / ROW;
  function turn() {
    const now = at(), near = Math.min(last, Math.max(0, Math.round(now)));
    names.forEach((b, i) => {
      const d = i - now, a = d * TURN, shown = d > -1 && a < 1.45;
      b.style.visibility = shown ? '' : 'hidden'; b.tabIndex = i === near ? 0 : -1; b.classList.toggle('front', i === near);
      if (shown) { b.style.transform = d < 0 ? `translateY(${-d * 8}px) scale(${1 + d * .3})` : `translateY(${d * ROW - R * Math.sin(a)}px) scale(${.8 + .2 * Math.cos(a)},${Math.cos(a)})`; b.style.opacity = d < 0 ? 1 + d : .25 + .75 * Math.cos(a); b.style.zIndex = 99 - Math.abs(Math.round(d)); }
    });
    if (near !== front) { front = near; if (ready) { click(); moved(near % n); } }
  }
  function go(i) { wheel.scrollTo({ top: (last - Math.min(last, Math.max(0, i))) * ROW, behavior: still() ? 'auto' : 'smooth' }); }
  wheel.addEventListener('scroll', turn, { passive: true });
  return { node: wheel, next: d => go(front + d), /** Call once it is on the page. */ settle() { wheel.scrollTop = (last - first) * ROW; turn(); ready = true; } };
}
