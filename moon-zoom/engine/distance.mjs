// How far apart things in space really are. The picture stands them side by side, which only shows their sizes.
const ORBIT = { sun: 0, moon: 149.598, earth: 149.598, jupiter: 778.479, saturn: 1432.041 }; // average distance from the Sun, in millions of km. The Moon goes along with Earth.
const STARS = { betelgeuse: [548, 88.79, 7.41], rigel: [863, 78.63, -8.2], pollux: [33.8, 116.33, 28.03] }; // light-years from here, and where it is in the sky: right ascension and declination in degrees
const MOON_TO_EARTH = 384_400, LIGHT_YEAR = 9.4607e12; // km

const place = ([far, ra, dec], r = Math.PI / 180) => [far * Math.cos(dec * r) * Math.cos(ra * r), far * Math.cos(dec * r) * Math.sin(ra * r), far * Math.sin(dec * r)];

/** The average distance between two things in km, or null when one of them isn't a real thing in space. Ids are the Library's, and "moon". */
export function apart(a, b) {
  if (a !== b && a in STARS && b in STARS) return Math.hypot(...place(STARS[a]).map((v, i) => v - place(STARS[b])[i])) * LIGHT_YEAR;
  for (const [x, y] of [[a, b], [b, a]]) if (x in STARS) return y in ORBIT ? STARS[x][0] * LIGHT_YEAR : null;
  if (!(a in ORBIT) || !(b in ORBIT) || a === b) return null;
  if ([a, b].includes('moon') && [a, b].includes('earth')) return MOON_TO_EARTH;
  const p = ORBIT[a], q = ORBIT[b], n = 720; // they go around at different speeds, so this is the average over every angle between them
  let sum = 0;
  for (let i = 0; i < n; i++) sum += Math.sqrt(p * p + q * q - 2 * p * q * Math.cos(2 * Math.PI * i / n));
  return sum / n * 1e6;
}
const two = n => +n.toPrecision(2);
export const distanceText = km => km >= LIGHT_YEAR ? `${two(km / LIGHT_YEAR)} light-years` : km >= 1e9 ? `${two(km / 1e9)} billion km` : km >= 1e6 ? `${two(km / 1e6)} million km` : `${Math.round(km).toLocaleString('en-US')} km`;
