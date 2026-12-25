// A quiet offer: a button that says its name when nothing has been touched for a while, and goes quiet at the next touch.
/**
 * button: has a label that shows and hides. allowed(): may it show right now? The first wait is `first` seconds, and each time the label has shown the next wait is a second longer.
 * Returns reset(), which starts the current wait again.
 */
export function makeNudge(button, allowed, first = 5) {
  const label = button.querySelector('span');
  let wait = first, timer;
  const start = () => { clearTimeout(timer); timer = setTimeout(() => { if (allowed()) label.hidden = false; else start(); }, wait * 1000); };
  const leave = () => { if (!label.hidden) { label.hidden = true; wait++; } start(); };
  const touched = e => { if (!button.contains(e.target)) leave(); };
  for (const t of ['pointerdown', 'wheel', 'keydown']) window.addEventListener(t, touched, { capture: true, passive: true });
  window.addEventListener('pointermove', () => { if (label.hidden) start(); }, { passive: true });
  button.addEventListener('click', leave);
  start();
  return () => { if (label.hidden) start(); };
}
