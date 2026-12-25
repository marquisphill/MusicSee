// Cards floating in space, one behind the other on a wheel. Swipe, use the arrow keys, or tap the card beside the one in front.
import { click } from './haptics.js?v=e94ba9cb';
import { still } from './gloop.js?v=e94ba9cb';

/**
 * items: what the cards show. fill(card, item): puts one item on its card. start: the card in front. moved(i): the card in front changed.
 * The browser does the swiping (a row that scrolls and snaps), so it feels the same as everything else on the phone. This only turns the cards.
 */
export function makeDeck(items, fill, start, moved) {
  const deck = document.createElement('ul'), cards = [];
  deck.className = 'deck';
  let front = Math.min(start, items.length - 1), step = 0, arrived = false;
  for (const [i, item] of items.entries()) {
    const slot = document.createElement('li'), card = document.createElement('article');
    card.className = 'card'; fill(card, item); slot.append(card); deck.append(slot); cards.push(card);
    slot.onclick = () => { if (i !== front) go(i); };
  }
  function turn() {
    const at = deck.scrollLeft / step, near = Math.min(items.length - 1, Math.max(0, Math.round(at)));
    cards.forEach((c, i) => {
      const d = i - at, a = Math.abs(d);
      c.style.visibility = a > 2.6 ? 'hidden' : '';
      if (a <= 2.6) { c.style.transform = `perspective(1100px) translate3d(${-d * step * .12}px,${a * 8}px,${-a * 110}px) rotateY(${-d * 26}deg)`; c.style.opacity = Math.max(0, 1 - .4 * a); }
      c.inert = i !== near; c.classList.toggle('front', i === near);
    });
    if (near !== front) { front = near; if (arrived) click(); moved(front); }
  }
  function go(i) { deck.scrollTo({ left: Math.min(items.length - 1, Math.max(0, i)) * step, behavior: still() ? 'auto' : 'smooth' }); }
  const size = new ResizeObserver(() => { // also runs once the deck is on the page
    if (!deck.isConnected) return size.disconnect();
    if (!deck.clientWidth) return;
    step = deck.firstElementChild.getBoundingClientRect().width;
    const keep = front; deck.scrollLeft = keep * step; turn();
    if (!arrived && !still()) [...deck.children].slice(Math.max(0, keep - 2), keep + 3).forEach((s, i, all) => s.animate([{ transform: 'translateY(90px) scale(.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 520, delay: Math.abs(i - Math.min(2, keep)) * 70, easing: 'cubic-bezier(.25,1.35,.5,1)', fill: 'backwards' }));
    arrived = true;
  });
  size.observe(deck);
  deck.addEventListener('scroll', turn, { passive: true });
  // A mouse can drag the cards too. Touch already does.
  let from = null;
  deck.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && !e.button && !e.target.closest('button,a,input')) from = { x: e.clientX, left: deck.scrollLeft, id: e.pointerId, far: false }; });
  deck.addEventListener('pointermove', e => {
    if (!from) return;
    const dx = from.x - e.clientX;
    if (!from.far && Math.abs(dx) > 5) { from.far = true; deck.setPointerCapture(from.id); deck.classList.add('dragged'); }
    if (from.far) deck.scrollLeft = from.left + dx * 1.3;
  });
  const drop = () => {
    if (from?.far) { const pull = deck.scrollLeft - from.left, first = Math.round(from.left / step); go(Math.abs(pull) > step * .15 ? Math.sign(pull) * Math.max(1, Math.round(Math.abs(pull) / step)) + first : first); setTimeout(() => deck.classList.remove('dragged'), 450); }
    from = null;
  };
  deck.addEventListener('pointerup', drop); deck.addEventListener('pointercancel', drop);
  return { node: deck, go, next: d => go(front + d), refill: () => cards.forEach((c, i) => fill(c, items[i])), get front() { return front; } };
}
