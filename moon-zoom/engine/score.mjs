// The compare score: one number for how big something is, so any two things can be put side by side.
// 10 points apart means 10 times the size. 0 is the middle of everything: as many times bigger than the smallest length in physics as it is smaller than the universe we can see.
import { MOON_R } from './geometry.mjs?v=454df1f8';
import { longest } from './plan.mjs?v=454df1f8';

export const SMALLEST = 1.616e-35, LARGEST = 8.8e26; // metres: the Planck length, and 93 billion light-years
export const MIDDLE = Math.sqrt(SMALLEST * LARGEST); // 0.12 mm, about the size of a human egg cell
export const MOON_WIDE = 2 * MOON_R * 1000;
export const scoreAt = metres => 10 * Math.log10(metres / MIDDLE);
/** An object's score, from its longest side. */
export const score = o => scoreAt(longest(o));
/** The average score of a list of objects. */
export const average = list => list.reduce((a, o) => a + score(o), 0) / list.length;
/** The size, in metres, that has this score. */
export const sizeOf = points => MIDDLE * 10 ** (points / 10);

export const RANGE = [15, 165], NEAR = 5; // the sizes the bar covers, from a few millimetres to a giant star. An object fills the sizes up to 5 points either side of it.
/** How much of the bar is filled, 0 to 1, by these objects and the Moon. Things of the same size share a spot, so only a different size adds to it. */
export function variety(list) {
  if (!list.length) return 0;
  let end = RANGE[0], filled = 0;
  for (const s of [scoreAt(MOON_WIDE), ...list.map(score)].sort((a, b) => a - b)) {
    const a = Math.max(end, s - NEAR), b = Math.min(RANGE[1], s + NEAR);
    if (b > a) { filled += b - a; end = b; }
  }
  return filled / (RANGE[1] - RANGE[0]);
}
