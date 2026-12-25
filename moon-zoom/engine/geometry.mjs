// Moon geometry for the Artemis II photo. Pure functions, no DOM.
// Distances are km. Pixels are layout units: pixels of the original 1920 x 1280 photo.
export const PHOTO = { width: 1920, height: 1280 };
export const MOON_R = 1737.4;                 // Moon radius, km
export const CAMERA_ALT = 6545;               // NASA closest approach, km above the surface
const D = MOON_R + CAMERA_ALT;
const F = 4310.76854109;                      // focal length in photo pixels, fitted to the Moon's edge
const CENTER = [961.23023634, 1129.00933664]; // photo pixel where the Moon's centre projects

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => scale(a, 1 / Math.hypot(...a));

const MOON = scale(unit([CENTER[0] - PHOTO.width / 2, CENTER[1] - PHOTO.height / 2, F]), D);

/** The camera in Moon radii, for drawing the Moon as a ball: where the Moon is, and what to take off a photo pixel. */
export const CAMERA = { moon: scale(MOON, 1 / MOON_R), focal: F, x: PHOTO.width / 2, y: PHOTO.height / 2 };

/** Photo pixel -> unit normal of the surface point under it, or null if the pixel is off the Moon. */
export function pixelToNormal(px, py) {
  const v = unit([px - PHOTO.width / 2, py - PHOTO.height / 2, F]);
  const t = dot(v, MOON), q = t * t - D * D + MOON_R * MOON_R;
  return q < 0 ? null : scale(sub(scale(v, t - Math.sqrt(q)), MOON), 1 / MOON_R);
}

/**
 * Wrap flat points (km east, km north of the object's centre) onto the Moon around `normal`,
 * keeping area true, then project to photo pixels. North is up in the photo.
 * Returns { px: [[x, y], ...], visible } where visible is false if any point is over the horizon.
 */
export function placeOnMoon(pointsKm, normal) {
  const { n, e } = compass(normal);
  let visible = true;
  const px = pointsKm.map(([x, y]) => {
    const rho = Math.hypot(x, y);
    if (rho > 2 * MOON_R) { visible = false; return [NaN, NaN]; }
    const z = 2 * Math.asin(rho / 2 / MOON_R), az = Math.atan2(x, y);
    const dir = add(scale(n, Math.cos(az)), scale(e, Math.sin(az)));
    const q = add(scale(normal, Math.cos(z)), scale(dir, Math.sin(z)));
    const p = add(MOON, scale(q, MOON_R));
    if (-dot(q, p) <= 0) visible = false;
    return toPixel(p);
  });
  return { px, visible };
}
const toPixel = p => [p[0] / p[2] * F + PHOTO.width / 2, p[1] / p[2] * F + PHOTO.height / 2];
/** North and east on the ground at `normal`. */
function compass(normal) {
  let n = [0, -1, 0];
  n = unit(sub(n, scale(normal, dot(n, normal))));
  let e = cross(n, normal);
  if (e[0] < 0) e = scale(e, -1);
  return { n, e };
}

/* ---------- the whole round Moon, and shapes that go past its edge ---------- */
const TO_CAMERA = scale(unit(MOON), -1), HORIZON = MOON_R / D; // a point q shows when dot(q, TO_CAMERA) > HORIZON
/** The Moon's edge in photo pixels at a direction `w` (unit, square to TO_CAMERA). */
const edgeAt = w => toPixel(add(MOON, scale(add(scale(TO_CAMERA, HORIZON), scale(w, Math.sqrt(1 - HORIZON * HORIZON))), MOON_R)));
/** The Moon's full outline in photo pixels. The photo cuts off the bottom, so this runs past it. */
export const LIMB = Array.from({ length: 180 }, (_, i) => {
  const a = unit(cross(TO_CAMERA, [0, 1, 0])), b = cross(TO_CAMERA, a), t = i * Math.PI / 90;
  return edgeAt(add(scale(a, Math.cos(t)), scale(b, Math.sin(t))));
});
export const DISC = (b => ({ ...b, cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2 }))(bbox(LIMB));

/** A fast version of placeOnMoon for many tries with the same points: gives each point's pixel, or null when it is round the back. Those go in `back`, if given, as places on a ball. */
export function wrapper(pointsKm) {
  const local = pointsKm.map(([x, y]) => { const rho = Math.min(2 * MOON_R, Math.hypot(x, y)), z = 2 * Math.asin(rho / 2 / MOON_R), az = Math.atan2(x, y); return [Math.sin(z) * Math.sin(az), Math.sin(z) * Math.cos(az), Math.cos(z)]; });
  return (normal, back) => {
    const { n, e } = compass(normal);
    const ce = dot(e, TO_CAMERA), cn = dot(n, TO_CAMERA), cu = dot(normal, TO_CAMERA), along = (i, a, b, c) => MOON[i] + MOON_R * (a * e[i] + b * n[i] + c * normal[i]);
    return local.map(([a, b, c]) => {
      if (a * ce + b * cn + c * cu <= HORIZON) { back?.push([0, 1, 2].map(i => a * e[i] + b * n[i] + c * normal[i])); return null; }
      const z = along(2, a, b, c);
      return [along(0, a, b, c) / z * F + PHOTO.width / 2, along(1, a, b, c) / z * F + PHOTO.height / 2];
    });
  };
}
/**
 * Wrap a closed ring (km) that may go past the Moon's edge. Points round the back land outside the disc, so the result must be clipped to LIMB.
 * A ring around the middle of the far side comes out inside out. `fix` is then a big outer ring that turns it the right way (nonzero fill), otherwise null.
 */
export const wrapRing = (ring, normal) => turnRing(onGlobe(ring, normal));
/** A ring (km) around `normal` as points on a ball, ready for turnRing. */
export function onGlobe(ring, normal) {
  const { n, e } = compass(normal);
  return { ring, normal, n, e, points: ring.map(([x, y]) => {
    const z = 2 * Math.asin(Math.min(1, Math.hypot(x, y) / 2 / MOON_R)), az = Math.atan2(x, y);
    return add(scale(normal, Math.cos(z)), scale(add(scale(n, Math.cos(az)), scale(e, Math.sin(az))), Math.sin(z)));
  }) };
}
const spun = (m, [x, y, z]) => [m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z];
/** wrapRing for points from onGlobe, after the Moon has been turned. `turn` is a rotation, row by row. `seen` is the box around the points that show, or null. */
export function turnRing({ ring, normal, n, e, points }, turn) {
  const mid = [DISC.cx, DISC.cy], away = Math.acos(HORIZON), shown = [];
  const px = points.map(p => {
    const q = turn ? spun(turn, p) : p, c = dot(q, TO_CAMERA);
    if (c >= HORIZON) { const at = toPixel(add(MOON, scale(q, MOON_R))); shown.push(at); return at; }
    const w = sub(q, scale(TO_CAMERA, c)), l = edgeAt(Math.hypot(...w) < 1e-9 ? unit(cross(TO_CAMERA, [0, 1, 0])) : unit(w)), out = 1 + 2 * (Math.acos(Math.max(-1, c)) - away);
    return [mid[0] + (l[0] - mid[0]) * out, mid[1] + (l[1] - mid[1]) * out];
  });
  const seen = shown.length ? bbox(shown) : null, back = scale(TO_CAMERA, -1), far = turn ? spun([0, 3, 6, 1, 4, 7, 2, 5, 8].map(i => turn[i]), back) : back, z = Math.acos(Math.max(-1, Math.min(1, dot(far, normal)))), az = Math.atan2(dot(far, e), dot(far, n)), rho = 2 * MOON_R * Math.sin(z / 2);
  if (!inRing(ring, rho * Math.sin(az), rho * Math.cos(az))) return { px, seen, fix: null };
  const way = ring.reduce((s, [x, y], i) => { const [u, v] = ring[(i + 1) % ring.length]; return s + x * v - u * y; }, 0) > 0 ? -1 : 1, B = 1e5;
  return { px, seen, fix: [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([a, b]) => [mid[0] + a * B, mid[1] + way * b * B]) };
}
/** Points from onGlobe that show after a turn, as [x, y, how much each faces us]. */
export const turnPoints = ({ points }, turn) => points.flatMap(p => { const q = spun(turn, p), c = dot(q, TO_CAMERA); return c > HORIZON ? [[...toPixel(add(MOON, scale(q, MOON_R))), c - HORIZON]] : []; });
export function inRing(ring, x, y) {
  let hit = false;
  ring.forEach(([x1, y1], i) => { const [x2, y2] = ring[(i + 1) % ring.length]; if ((y1 > y) !== (y2 > y) && x < x1 + (y - y1) / (y2 - y1) * (x2 - x1)) hit = !hit; });
  return hit;
}

/** Photo pixels per km, measured eastward at an offset (km) from `normal`. */
export function pxPerKm(normal, at = [0, 0]) {
  const { px: [a, b] } = placeOnMoon([at, [at[0] + 1, at[1]]], normal);
  return Math.hypot(b[0] - a[0], b[1] - a[1]);
}

export function bbox(points) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of points) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return { x0, y0, x1, y1, width: x1 - x0, height: y1 - y0 };
}

export const ringArea = r => Math.abs(r.reduce((s, [x, y], i) => {
  const [u, v] = r[(i + 1) % r.length]; return s + x * v - u * y;
}, 0)) / 2;

/** Lon/lat degrees -> flat metres around `center`, keeping area true (Earth radius 6371 km). */
export function lonLatToMetres(ring, [lon0, lat0]) {
  const k = Math.PI / 180, p0 = lat0 * k;
  return ring.map(([lon, lat]) => {
    const p = lat * k, dl = (lon - lon0) * k;
    const c = Math.sqrt(2 / (1 + Math.sin(p0) * Math.sin(p) + Math.cos(p0) * Math.cos(p) * Math.cos(dl)));
    return [6371000 * c * Math.cos(p) * Math.sin(dl),
            6371000 * c * (Math.cos(p0) * Math.sin(p) - Math.sin(p0) * Math.cos(p) * Math.cos(dl))];
  });
}
