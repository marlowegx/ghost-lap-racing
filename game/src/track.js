// The night-city circuit: a closed Catmull-Rom spline through the control
// points, sampled into a dense centreline with arc-length lookup. It also
// owns the static city around the road — blocks, lit windows, streetlights
// and the checkered start line — all placed once from the seeded random so
// the city is identical for every run of the same seed.

import { ROAD_HALF, TRACK_POINTS, WORLD } from './config.js';

const SAMPLES_PER_SPAN = 48;

/** One Catmull-Rom point on the closed loop (p1..p2, tension 0.5). */
function splinePoint(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

/** Curvature estimate at a sample, from the angle between its neighbours. */
function curvatureAt(samples, i) {
  const n = samples.length;
  const a = samples[(i - 2 + n) % n];
  const b = samples[(i + 2) % n];
  const p = samples[i];
  const v1x = p.x - a.x;
  const v1y = p.y - a.y;
  const v2x = b.x - p.x;
  const v2y = b.y - p.y;
  const cross = Math.abs(v1x * v2y - v1y * v2x);
  const len = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y) || 1;
  return cross / len;
}

export function createTrack(random) {
  const points = TRACK_POINTS;
  const n = points.length;
  const samples = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let k = 0; k < SAMPLES_PER_SPAN; k += 1) {
      samples.push(splinePoint(p0, p1, p2, p3, k / SAMPLES_PER_SPAN));
    }
  }
  // Arc length per sample and total length.
  let total = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const a = samples[i];
    const b = samples[(i + 1) % samples.length];
    const seg = Math.hypot(b.x - a.x, b.y - a.y);
    a.s = total;
    a.seg = seg;
    total += seg;
  }
  // Rotate the loop so s = 0 sits mid-straight (the long bottom straight),
  // not in the corner the spline starts in: the grid and the checkered
  // line then sit on a straight, and a driver accelerating from the grid
  // has road ahead of them instead of a wall to turn into.
  let startIndex = 0;
  let startDist = Infinity;
  for (let i = 0; i < samples.length; i += 1) {
    const d = Math.hypot(samples[i].x - 900, samples[i].y - 1180);
    if (d < startDist) {
      startDist = d;
      startIndex = i;
    }
  }
  const rotated = samples.slice(startIndex).concat(samples.slice(0, startIndex));
  let run = 0;
  for (let i = 0; i < rotated.length; i += 1) {
    rotated[i].s = run;
    run += rotated[i].seg;
  }
  samples.length = 0;
  samples.push(...rotated);
  for (let i = 0; i < samples.length; i += 1) {
    samples[i].curve = curvatureAt(samples, i);
  }
  const count = samples.length;

  /** Nearest centreline sample to (x, y); returns { index, dist, s }. */
  function nearest(x, y, hint) {
    // Coarse scan from the hint (the car moves a little per step), then a
    // full scan only when the hint is stale (first call of a lap).
    let best = -1;
    let bestD = Infinity;
    const start = hint >= 0 ? hint : 0;
    const span = hint >= 0 ? 60 : count;
    for (let k = 0; k < span; k += 1) {
      const i = (start + k) % count;
      const p = samples[i];
      const dx = p.x - x;
      const dy = p.y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (hint >= 0 && bestD > 220 * 220) {
      // Hint went stale (teleport / reset): fall back to a full scan.
      for (let i = 0; i < count; i += 1) {
        const p = samples[i];
        const dx = p.x - x;
        const dy = p.y - y;
        const d = dx * dx + dy * dy;
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
    }
    return { index: best, dist: Math.sqrt(bestD), s: samples[best].s };
  }

  /** Point on the centreline at arc length s (wraps). */
  function pointAt(s) {
    const wrapped = ((s % total) + total) % total;
    let lo = 0;
    let hi = count - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (samples[mid].s <= wrapped) lo = mid;
      else hi = mid - 1;
    }
    const a = samples[lo];
    const b = samples[(lo + 1) % count];
    const t = a.seg > 0 ? (wrapped - a.s) / a.seg : 0;
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      angle,
      curve: a.curve,
      index: lo,
    };
  }

  /** True when (x, y) is on the asphalt (inside the road edge). */
  function onRoad(x, y, hint) {
    return nearest(x, y, hint).dist <= ROAD_HALF;
  }

  // ---- the static city: blocks, windows, streetlights -----------------
  // A block is a dark rectangle that does not touch the road; its windows
  // are a few lit dots. Streetlights stand on both road edges.
  const blocks = [];
  const lamps = [];
  const cell = 210;
  for (let gx = WORLD.minX; gx < WORLD.maxX; gx += cell) {
    for (let gy = WORLD.minY; gy < WORLD.maxY; gy += cell) {
      const cx = gx + cell / 2;
      const cy = gy + cell / 2;
      const near = nearest(cx, cy, -1);
      if (near.dist < ROAD_HALF + 95) continue; // keep the street clear
      if (random.next() < 0.22) continue; // some empty lots, for variety
      const w = random.range(90, 170);
      const h = random.range(70, 150);
      const windows = [];
      const rows = Math.max(1, Math.floor(h / 34));
      const cols = Math.max(1, Math.floor(w / 30));
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          if (random.next() < 0.42) {
            windows.push({
              x: cx - w / 2 + 16 + c * 30,
              y: cy - h / 2 + 16 + r * 34,
              amber: random.next() < 0.72,
            });
          }
        }
      }
      blocks.push({ x: cx - w / 2, y: cy - h / 2, w, h, windows });
    }
  }
  for (let s = 0; s < total; s += 190) {
    const p = pointAt(s);
    const nx = Math.cos(p.angle + Math.PI / 2);
    const ny = Math.sin(p.angle + Math.PI / 2);
    lamps.push({ x: p.x + nx * (ROAD_HALF + 14), y: p.y + ny * (ROAD_HALF + 14) });
    lamps.push({ x: p.x - nx * (ROAD_HALF + 14), y: p.y - ny * (ROAD_HALF + 14) });
  }

  // The duel corner: the hardest bend in the top-right stretch of the
  // circuit (between 30% and 60% of the lap), where a shot stages the
  // player overtaking the ghost. The global hardest bend sits right at
  // the start line, so it is not the duel corner.
  let duelIndex = 0;
  let duelCurve = -1;
  for (let i = 0; i < samples.length; i += 1) {
    if (samples[i].s < total * 0.3 || samples[i].s > total * 0.6) continue;
    if (samples[i].curve > duelCurve) {
      duelCurve = samples[i].curve;
      duelIndex = i;
    }
  }
  const start = pointAt(0);
  return {
    samples,
    total,
    count,
    nearest,
    pointAt,
    onRoad,
    blocks,
    lamps,
    start,
    duelS: samples[duelIndex].s,
  };
}
