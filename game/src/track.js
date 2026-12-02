// Velocity Apex — the circuit: a closed Catmull-Rom spline through the
// control points, sampled into a centreline with distance, tangent and
// curvature at every sample. Also owns checkpoints, nitro pads, decor
// placement and the nearest-point lookup the cars steer and lap by.

import { TRACK_POINTS, TRACK_SAMPLES, GATES, NITRO_PADS } from './config.js';
import { clamp, mulberry32, pickRange } from './random.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  const x =
    0.5 *
    (2 * p1[0] +
      (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
  const y =
    0.5 *
    (2 * p1[1] +
      (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
  return [x, y];
}

export class Track {
  constructor() {
    const pts = TRACK_POINTS;
    const n = pts.length;
    const raw = [];
    const perSeg = Math.max(4, Math.floor(TRACK_SAMPLES / n));
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n];
      const p1 = pts[i];
      const p2 = pts[(i + 1) % n];
      const p3 = pts[(i + 2) % n];
      for (let k = 0; k < perSeg; k++) raw.push(catmullRom(p0, p1, p2, p3, k / perSeg));
    }
    // Resample to even spacing so "s" is true arc length.
    this.points = [];
    this.cum = [0];
    let total = 0;
    for (let i = 0; i < raw.length; i++) {
      const a = raw[i];
      const b = raw[(i + 1) % raw.length];
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      total += d;
    }
    const step = total / TRACK_SAMPLES;
    let acc = 0;
    let seg = 0;
    let segStart = 0;
    for (let i = 0; i < TRACK_SAMPLES; i++) {
      const target = i * step;
      while (acc + Math.hypot(raw[(seg + 1) % raw.length][0] - raw[seg][0], raw[(seg + 1) % raw.length][1] - raw[seg][1]) < target && seg < raw.length - 1) {
        const a = raw[seg];
        const b = raw[(seg + 1) % raw.length];
        acc += Math.hypot(b[0] - a[0], b[1] - a[1]);
        seg++;
        segStart = acc;
      }
      const a = raw[seg];
      const b = raw[(seg + 1) % raw.length];
      const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const t = clamp((target - segStart) / segLen, 0, 1);
      this.points.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      this.cum.push((i + 1) * step);
    }
    this.count = this.points.length;
    this.length = TRACK_SAMPLES * step;

    // Tangent angle and curvature at every sample.
    this.angle = new Array(this.count);
    this.curv = new Array(this.count);
    for (let i = 0; i < this.count; i++) {
      const a = this.points[(i - 1 + this.count) % this.count];
      const b = this.points[(i + 1) % this.count];
      this.angle[i] = Math.atan2(b[1] - a[1], b[0] - a[0]);
    }
    for (let i = 0; i < this.count; i++) {
      const d = this.angle[(i + 4) % this.count] - this.angle[(i - 4 + this.count) % this.count];
      let wrapped = d;
      while (wrapped > Math.PI) wrapped -= Math.PI * 2;
      while (wrapped < -Math.PI) wrapped += Math.PI * 2;
      this.curv[i] = Math.abs(wrapped);
    }

    this.gates = GATES.map((f) => f * this.length);
    this.pads = NITRO_PADS.map((f) => f * this.length);

    // World bounds (for the camera clamp and the minimap).
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [x, y] of this.points) {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
    this.bounds = { minX: minX - 260, minY: minY - 260, maxX: maxX + 260, maxY: maxY + 260 };

    this.decor = this.buildDecor();
  }

  // World position + tangent at arc distance s (wraps around the lap).
  pointAt(s) {
    const wrapped = ((s % this.length) + this.length) % this.length;
    const i = Math.floor((wrapped / this.length) * this.count) % this.count;
    const j = (i + 1) % this.count;
    const frac = (wrapped / this.length) * this.count - i;
    const a = this.points[i];
    const b = this.points[j];
    return {
      x: a[0] + (b[0] - a[0]) * frac,
      y: a[1] + (b[1] - a[1]) * frac,
      angle: this.angle[i],
      index: i,
    };
  }

  curvatureAt(s) {
    const wrapped = ((s % this.length) + this.length) % this.length;
    const i = Math.floor((wrapped / this.length) * this.count) % this.count;
    let ahead = 0;
    for (let k = 0; k < 12; k++) ahead = Math.max(ahead, this.curv[(i + k * 3) % this.count]);
    return ahead;
  }

  // Nearest centreline sample to (x, y), searched around a previous index
  // so a car can never teleport its lap progress by cutting a corner.
  nearest(x, y, hintIndex) {
    const span = 48;
    let best = hintIndex;
    let bestD = Infinity;
    for (let k = -span; k <= span; k++) {
      const i = (((hintIndex + k) % this.count) + this.count) % this.count;
      const p = this.points[i];
      const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return { index: best, dist: Math.sqrt(bestD) };
  }

  // Grass, grandstands, billboards and tyre stacks placed around the loop.
  buildDecor() {
    const rand = mulberry32(20261203);
    const stands = [];
    const boards = [];
    const tyres = [];
    const trees = [];
    const words = ['APEX', 'VELOCITY', 'NITRO', 'TURBO', 'PISTON', 'OCTANE'];
    for (let i = 0; i < this.count; i += 26) {
      const p = this.points[i];
      const a = this.angle[i];
      const nx = -Math.sin(a);
      const ny = Math.cos(a);
      const side = rand() > 0.5 ? 1 : -1;
      const roll = rand();
      if (roll < 0.16) {
        stands.push({ x: p[0] + nx * 210 * side, y: p[1] + ny * 210 * side, angle: a, w: 190, h: 64 });
      } else if (roll < 0.34) {
        boards.push({
          x: p[0] + nx * 130 * side,
          y: p[1] + ny * 130 * side,
          angle: a,
          word: words[Math.floor(rand() * words.length)],
          color: ['#ff5a3c', '#37b6ff', '#ffd23d', '#7dff6a'][Math.floor(rand() * 4)],
        });
      } else if (roll < 0.52) {
        tyres.push({ x: p[0] + nx * 92 * side, y: p[1] + ny * 92 * side });
      }
    }
    for (let i = 0; i < 90; i++) {
      const x = pickRange(rand, this.bounds.minX + 40, this.bounds.maxX - 40);
      const y = pickRange(rand, this.bounds.minY + 40, this.bounds.maxY - 40);
      const near = this.nearest(x, y, Math.floor(rand() * this.count));
      if (near.dist > 260) trees.push({ x, y, r: pickRange(rand, 14, 26) });
    }
    return { stands, boards, tyres, trees };
  }
}
