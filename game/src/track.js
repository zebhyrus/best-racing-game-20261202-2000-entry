// The harbour loop: a closed Catmull-Rom spline through TRACK_POINTS,
// sampled into a dense centreline the cars, the AI and the renderer share.
// Every query is local: a car keeps its last sample index and only searches
// a window around it, so the lookup stays cheap at 60 steps a second.
import { ROAD_HALF_WIDTH, TRACK_POINTS } from './config.js';

const SAMPLES_PER_SEGMENT = 48;

/** One Catmull-Rom point between p1 and p2, eased by p0 and p3. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildCentreline() {
  const points = TRACK_POINTS;
  const n = points.length;
  const samples = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s += 1) {
      samples.push(catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT));
    }
  }
  // Heading of each sample, from the next one along the loop.
  const total = samples.length;
  const headings = samples.map((_, i) => {
    const a = samples[i];
    const b = samples[(i + 1) % total];
    return Math.atan2(b[1] - a[1], b[0] - a[0]);
  });
  // Length of the loop, for lap-time and progress maths.
  let length = 0;
  for (let i = 0; i < total; i += 1) {
    const a = samples[i];
    const b = samples[(i + 1) % total];
    length += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return { samples, headings, total, length };
}

export const TRACK = buildCentreline();

/** Wrap a sample index onto the loop. */
export function wrapIndex(index) {
  const total = TRACK.total;
  return ((index % total) + total) % total;
}

/** Point and heading `ahead` samples past `index`. */
export function pointAhead(index, ahead) {
  const i = wrapIndex(index + ahead);
  return { x: TRACK.samples[i][0], y: TRACK.samples[i][1], heading: TRACK.headings[i] };
}

/**
 * Closest centreline sample to (x, y), searching a window around `hint`
 * (the caller's last index). Returns { index, dist, signed } where signed
 * is the lateral offset: positive is left of the driving direction.
 */
export function nearestOnTrack(x, y, hint) {
  const total = TRACK.total;
  const window = 64;
  let best = hint;
  let bestDist = Infinity;
  for (let k = -window; k <= window; k += 1) {
    const i = wrapIndex(hint + k);
    const p = TRACK.samples[i];
    const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  const p = TRACK.samples[best];
  const h = TRACK.headings[best];
  const dx = x - p[0];
  const dy = y - p[1];
  // Left normal of the heading: (-sin, cos).
  const signed = dx * -Math.sin(h) + dy * Math.cos(h);
  return { index: best, dist: Math.sqrt(bestDist), signed };
}

/** True when (x, y) is on the asphalt (inside the road edge). */
export function isOnRoad(x, y, hint) {
  return nearestOnTrack(x, y, hint).dist <= ROAD_HALF_WIDTH;
}

/**
 * How sharp the road ahead is: the heading change over `span` samples
 * starting at `index`, in radians. A hairpin reads near 1, a straight near 0.
 */
export function curvatureAhead(index, span) {
  const a = TRACK.headings[wrapIndex(index)];
  let b = TRACK.headings[wrapIndex(index + span)];
  let diff = b - a;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  return Math.abs(diff);
}

/** Bounding box of the whole loop, for the minimap and the backdrop. */
export function trackBounds() {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of TRACK.samples) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY };
}

/** The start/finish line sits across the road at sample 0. */
export function startLine() {
  const p = TRACK.samples[0];
  return { x: p[0], y: p[1], heading: TRACK.headings[0] };
}
