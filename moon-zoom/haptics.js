// Tiny vibration clicks under the finger. Phones that can't do it, such as iPhones, just stay still.
const can = typeof navigator.vibrate === 'function' && matchMedia('(any-pointer: coarse)').matches;
let last = 0;
/** One click. `strength` is its length in milliseconds. Clicks that come too fast would run into one buzz, so those are left out. */
export function click(strength = 8) {
  const now = performance.now();
  if (!can || now - last < 28 || navigator.userActivation?.hasBeenActive === false) return; // browsers refuse it before the first tap
  last = now; navigator.vibrate(strength);
}
/** Clicks along a way: one each time `at` passes another `step`. */
export function notches(step, strength) {
  let was;
  return at => { const n = Math.round(at / step); if (was !== undefined && n !== was) click(strength); was = n; };
}
const TAP = 12, ROW = 56; // ROW: how many pixels of a scrolling page make one click
/** Every button clicks, and so does every page that scrolls. Reels, the zoom dot and the Moon click by themselves, once for each step. */
export function setUpHaptics() {
  addEventListener('click', e => { if (e.target.closest?.('button:not([aria-disabled=true]), summary, a')) click(TAP); }, { capture: true });
  const pages = new WeakMap();
  addEventListener('scroll', e => {
    const page = e.target;
    if (!page.matches?.('#shelf, .page, .inside, .math, .body, dialog')) return;
    if (!pages.has(page)) pages.set(page, notches(ROW, 6));
    pages.get(page)(page.scrollTop);
  }, { capture: true, passive: true });
}
