// A quiet offer: a small button that shows up when nothing has been touched for a while, and leaves at the next touch.
/**
 * button: the element to show. allowed(): may it show right now? The first wait is `first` seconds, and each time the button has shown the next wait is a second longer.
 * Returns reset(), which starts the current wait again.
 */
export function makeNudge(button, allowed, first = 5) {
  let wait = first, timer;
  const start = () => { clearTimeout(timer); timer = setTimeout(() => { if (allowed()) button.hidden = false; else start(); }, wait * 1000); };
  const leave = () => { if (!button.hidden) { button.hidden = true; wait++; } start(); };
  const touched = e => { if (!button.contains(e.target)) leave(); };
  for (const t of ['pointerdown', 'wheel', 'keydown']) window.addEventListener(t, touched, { capture: true, passive: true });
  window.addEventListener('pointermove', () => { if (button.hidden) start(); }, { passive: true });
  button.addEventListener('click', leave);
  start();
  return () => { if (button.hidden) start(); };
}
