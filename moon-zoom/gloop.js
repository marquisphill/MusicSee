// The gloopy motion: buttons stretch out of a dot like drops of the same liquid, and run back into it.
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const SPRING = 'cubic-bezier(.3,1.55,.5,1)', middle = e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width, r.height]; };

/** Move `items` out of the button `from`, or back into it when `back` is true. `pool` holds them all: the liquid look is applied there, and only while things move. Resolves when they are done. */
export function spill(pool, items, from, back) {
  for (const i of items) i.getAnimations({ subtree: true }).forEach(a => a.cancel());
  if (still() || !items.length) return Promise.resolve();
  const [fx, fy, , fh] = middle(from), run = pool.run = {};
  pool.classList.add('goo');
  const moves = items.map((b, i) => {
    const [x, y, w, h] = middle(b), k = Math.min(1, fh / h) * .8;
    const dot = { transform: `translate(${fx - x}px,${fy - y}px) scale(${Math.min(1, k * h / w)},${k})` }, out = { transform: 'none' };
    if (b.localName === 'button') for (const s of b.children) s.animate({ opacity: back ? [1, 0] : [0, 1] }, back ? { duration: 90, fill: 'both' } : { duration: 160, delay: 190 + i * 45, fill: 'backwards' });
    return b.animate(back ? [out, dot] : [dot, out], back ? { duration: 190, easing: 'cubic-bezier(.5,0,.8,.4)', fill: 'both' } : { duration: 460, delay: i * 45, easing: SPRING, fill: 'backwards' }).finished;
  });
  return Promise.all(moves).catch(() => {}).then(() => { if (pool.run === run) pool.classList.remove('goo'); });
}
/** One button swells up out of nothing. */
export function pop(b) { if (!still()) b.animate([{ transform: 'scale(0)' }, { transform: 'none' }], { duration: 420, easing: SPRING }); }
/** A quick squash, to say "got it". */
export function wobble(b) { if (!still()) b.animate([{ transform: 'none' }, { transform: 'scale(1.12,.84)' }, { transform: 'scale(.94,1.1)' }, { transform: 'scale(1.04,.97)' }, { transform: 'none' }], { duration: 420 }); }
/** A few drops of color fly out of a point and fall. */
export function burst([x, y], colors = ['#ffd52e', '#ff6b5e', '#5ec8ff', '#7be37b', '#c58bff', '#fff']) {
  if (still()) return;
  const box = document.createElement('div'); box.className = 'burst'; box.setAttribute('aria-hidden', 'true'); document.body.append(box);
  const drops = Array.from({ length: 30 }, (_, i) => {
    const d = document.createElement('i'), a = Math.PI * 2 * i / 30, far = 70 + Math.random() * 130, dx = Math.cos(a) * far, dy = Math.sin(a) * far * .7, size = 7 + Math.random() * 9;
    d.style.cssText = `left:${x}px;top:${y}px;width:${size}px;height:${size}px;background:${colors[i % colors.length]}`; box.append(d);
    return d.animate([{ transform: 'scale(0)' }, { transform: `translate(${dx}px,${dy}px)`, offset: .4, easing: 'ease-in' }, { transform: `translate(${dx * 1.25}px,${dy + 190}px) scale(0)` }], { duration: 1300 + Math.random() * 500, easing: 'cubic-bezier(.1,.8,.3,1)', fill: 'both' }).finished;
  });
  Promise.allSettled(drops).then(() => box.remove());
}
/** A screen opens as a circle growing out of a point, or closes back into it. */
export function iris(e, [x, y], back) {
  if (still()) return Promise.resolve();
  const shapes = [`circle(0 at ${x}px ${y}px)`, `circle(${Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))}px at ${x}px ${y}px)`];
  return e.animate({ clipPath: back ? shapes.reverse() : shapes }, { duration: back ? 260 : 420, easing: back ? 'ease-in' : 'cubic-bezier(.2,.7,.2,1)' }).finished.catch(() => {});
}
export const centre = e => middle(e).slice(0, 2);

/** A button that spills out other buttons, and takes them back. `choices()` lists them as [text, act, class]. */
export function makeMenu(pool, trigger, choices, changed) {
  const list = pool.querySelector('.choices');
  let open = false;
  async function set(on, focus) {
    if (on === open) return;
    open = on; trigger.setAttribute('aria-expanded', on); pool.classList.toggle('open', on); changed(on);
    if (on) {
      list.replaceChildren(...choices().map(([text, act, look]) => {
        const b = document.createElement('button'), s = document.createElement('span');
        b.className = 'pill ' + (look ?? ''); s.textContent = text; b.append(s);
        b.onclick = () => { const at = centre(b); set(false); act(at); };
        return b;
      }));
      list.hidden = false;
      const all = [...list.children];
      spill(pool, all, trigger); if (focus) all[0].focus({ preventScroll: true });
    } else {
      if (list.contains(document.activeElement)) trigger.focus({ preventScroll: true });
      await spill(pool, [...list.children], trigger, true);
      if (!open) list.hidden = true;
    }
  }
  trigger.onclick = e => set(!open, !e.detail); // detail 0: pressed from the keyboard
  return { close: () => set(false), get open() { return open; } };
}
