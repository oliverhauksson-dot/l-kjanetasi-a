/* Jurtu City: the land. A plain with a river, hills in the south, mountains far behind and the sea. Heights in metres, the water stands at 0.
   x to the east, z to the south. The town can use a square of 2048 x 2048 m. Roads press the land flat around them. */
import { clamp, lerp, smooth, fbm, noise, hash } from './math.js?1';
export const HALF = 1024, CELL = 8, N = 289, EDGE = (N - 1) / 2 * CELL, WATER = 0;
// The river: its middle as x for every z
const RV = [[-6000, 1500], [-3000, 1100], [-1600, 800], [-880, 470], [-500, 300], [-100, 390], [350, 160], [700, -170], [1100, -150], [1700, -420], [2600, -700], [6000, -900]];
export function river(z) { // a smooth line through the points, and how much it leans
  let i = 1; while (i < RV.length - 2 && RV[i + 1][0] < z) i++;
  const [z0, x0] = RV[i - 1], [z1, x1] = RV[i], [z2, x2] = RV[i + 1], [z3, x3] = RV[Math.min(RV.length - 1, i + 2)], h = z2 - z1, t = clamp((z - z1) / h, 0, 1), m1 = (x2 - x0) / (z2 - z0), m2 = (x3 - x1) / (z3 - z1), a = t * t, b = a * t;
  return [(2 * b - 3 * a + 1) * x1 + (b - 2 * a + t) * h * m1 + (3 * a - 2 * b) * x2 + (b - a) * h * m2, ((6 * a - 6 * t) * x1 + (3 * a - 4 * t + 1) * h * m1 + (6 * t - 6 * a) * x2 + (3 * a - 2 * t) * h * m2) / h];
}
export const riverWide = (z) => 50 + 16 * noise(z / 330, 3.3, 5) + smooth(1500, 3000, z) * 220;
export const toRiver = (x, z) => { const [rx, k] = river(z); return Math.abs(x - rx) / Math.sqrt(1 + k * k) - riverWide(z); };   // metres to the water's edge, less than 0 in the river
const hill = (x, z, cx, cz, r, h, s) => { const d = Math.hypot(x - cx, (z - cz) * 1.15) / r; return d >= 1.25 ? 0 : h * Math.pow(1 - smooth(0, 1.25, d), 1.25) * (.72 + .56 * fbm(x / 130, z / 130, s, 4)); };
export function ground(x, z) { // the land as nature made it
  const out = Math.max(Math.abs(x), Math.abs(z)), far = smooth(1150, 2600, out); let y = 6.2 + (fbm(x / 520, z / 520, 1, 3) - .5) * 5.2 + (noise(x / 90, z / 90, 2) - .5) * .5;
  y += hill(x, z, -640, 590, 350, 78, 3) + hill(x, z, 770, 430, 300, 54, 4) + hill(x, z, 900, -330, 200, 22, 8);
  const north = smooth(-1500, -4200, z), west = smooth(-1700, -4600, x) * smooth(2400, 200, z), east = smooth(2000, 4800, x) * smooth(2000, 0, z), m = Math.max(north, west * .8, east * .7);
  if (m > 0) { const r = 1 - Math.abs(fbm(x / 1500, z / 1500, 6, 5) * 2 - 1); y += m * (60 + 620 * r * r * (.5 + fbm(x / 520, z / 520, 7, 3))); }
  y += far * 14 * (fbm(x / 300, z / 300, 9, 3) - .3);
  const d = toRiver(x, z), bank = smooth(-16, 26 + 20 * m, d); if (bank < 1) y = lerp(-3.4 - 2.6 * smooth(-10, -44, d), y, bank);
  return lerp(y, -14, smooth(2500, 3500, z + (fbm(x / 700, 1.5, 11, 3) - .5) * 900 - Math.abs(x) * .12));
}
export class Land {
  constructor() {
    this.base = new Float32Array(N * N); this.h = new Float32Array(N * N); this.soft = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) this.base[j * N + i] = ground(i * CELL - EDGE, j * CELL - EDGE);
    this.h.set(this.base); const t = new Float32Array(N * N), B = this.base;   // soft: without small bumps, roads follow this
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let s = 0, k = 0; for (let a = -3; a <= 3; a++) { const q = clamp(i + a, 0, N - 1); s += B[j * N + q]; k++; } t[j * N + i] = s / k; }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let s = 0, k = 0; for (let a = -3; a <= 3; a++) { const q = clamp(j + a, 0, N - 1); s += t[q * N + i]; k++; } this.soft[j * N + i] = s / k; }
    this.seen = 0;
  }
  static at(a, x, z) { const u = clamp((x + EDGE) / CELL, 0, N - 1.001), v = clamp((z + EDGE) / CELL, 0, N - 1.001), i = u | 0, j = v | 0, f = u - i, g = v - j, o = j * N + i, p = a[o], q = a[o + 1], r = a[o + N], s = a[o + N + 1]; return f + g < 1 ? p + (q - p) * f + (r - p) * g : s + (r - s) * (1 - f) + (q - s) * (1 - g); }  // the same two triangles as in the picture
  y(x, z) { return Math.abs(x) < EDGE && Math.abs(z) < EDGE ? Land.at(this.h, x, z) : ground(x, z); }
  y0(x, z) { return Math.abs(x) < EDGE && Math.abs(z) < EDGE ? Land.at(this.base, x, z) : ground(x, z); }
  ysoft(x, z) { return Math.abs(x) < EDGE && Math.abs(z) < EDGE ? Land.at(this.soft, x, z) : ground(x, z); }
  slope(x, z) { const e = 6; return Math.hypot(this.y(x + e, z) - this.y(x - e, z), this.y(x, z + e) - this.y(x, z - e)) / (2 * e); }
  // Press the land to the roads in a box. roads(x, z) gives [distance to the edge of the nearest road, height of that road] or null.
  adapt(x0, z0, x1, z1, roads) {
    const i0 = clamp(Math.floor((x0 + EDGE) / CELL), 0, N - 1), i1 = clamp(Math.ceil((x1 + EDGE) / CELL), 0, N - 1), j0 = clamp(Math.floor((z0 + EDGE) / CELL), 0, N - 1), j1 = clamp(Math.ceil((z1 + EDGE) / CELL), 0, N - 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const o = j * N + i, b = this.base[o], r = roads(i * CELL - EDGE, j * CELL - EDGE); this.h[o] = r ? lerp(r[1] - .14, b, smooth(11.4, 34, r[0])) : b; }
    this.seen++; return [i0, j0, i1, j1];
  }
}
// Woods: the same trees every time. kind 0 plane, 1 locust, 2 oak, 3 spruce, 4 bush
export function forest(step = 15) {
  const T = [], n = Math.floor(2 * EDGE / step);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = -EDGE + (i + .1 + .8 * hash(i, j, 21)) * step, z = -EDGE + (j + .1 + .8 * hash(i, j, 22)) * step, y = ground(x, z); if (y < 1.4) continue;
    const hl = smooth(12, 34, y), w = fbm(x / 210, z / 210, 31, 3), edge = smooth(46, 6, toRiver(x, z)); let p = smooth(.56, .68, w) * .85 + hl * .9 + edge * .25 + .028; if (Math.abs(x + 60) < 330 && z > -830 && z < -420) p *= .25;
    if (hash(i, j, 23) > p) continue; const k = hash(i, j, 24), con = smooth(20, 60, y) * .8 + (fbm(x / 340, z / 340, 41, 2) > .56 ? .5 : 0);
    T.push([x, y, z, .62 + .5 * hash(i, j, 25), k < con ? 3 : k < con + (1 - con) * .42 ? 2 : k < con + (1 - con) * .72 ? 0 : k < con + (1 - con) * .9 ? 1 : 4, hash(i, j, 26)]);
  }
  return T;
}
