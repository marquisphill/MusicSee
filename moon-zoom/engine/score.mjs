// The compare score: one number for how big something is, so any two things can be put side by side.
// 10 points apart means 10 times the size. 0 is the middle of everything: as many times bigger than the smallest length in physics as it is smaller than the universe we can see.
import { MOON_R } from './geometry.mjs?v=ea758137';
import { longest } from './plan.mjs?v=ea758137';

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

/**
 * The sizes from tiny to giant, each 10 times the one before. The first one takes everything smaller too, and the last one everything bigger.
 * There are 14 so that all of them can be filled at once: the Moon fills one, and the five biggest need one big object each, which is as many as fit.
 */
export const SIZES = ['a fingertip', 'a hand', 'a person', 'a house', 'a skyscraper', 'a neighborhood', 'a city', 'a small country', 'the Moon', 'a planet', 'a giant planet', 'the Sun', 'a big star', 'a giant star'];
const FROM = 15; // points where the first size starts: about 4 mm
export const slotAt = points => Math.min(SIZES.length - 1, Math.max(0, Math.floor((points - FROM) / 10)));
/** Which of the sizes an object has, from 0. */
export const slotOf = o => slotAt(score(o));
/** Where a size starts, in metres. */
export const slotFrom = i => sizeOf(FROM + 10 * i);
export const MOON_SLOT = slotAt(scoreAt(MOON_WIDE));
/** For each size, the objects in this list that have it. */
export const bySlot = list => SIZES.map((_, i) => list.filter(o => slotOf(o) === i));
/** How many sizes these objects and the Moon fill. */
export const filled = list => new Set([MOON_SLOT, ...list.map(slotOf)]).size;
