/* Jurtu City: small sums that everything uses. No drawing here, so it also runs in a test without a browser. */
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const dist = (x0, z0, x1, z1) => Math.hypot(x1 - x0, z1 - z0);
// Chance that comes out the same every time for the same seed
export function rng(seed) {
  let s = (seed >>> 0) || 1;
  const f = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  f.int = (n) => Math.floor(f() * n); f.pick = (a) => a[Math.floor(f() * a.length)]; f.range = (a, b) => a + (b - a) * f(); f.state = (v) => { if (v !== undefined) s = v >>> 0; return s; };
  return f;
}
export const hash = (x, y = 0, s = 0) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 2246822519); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
export function noise(x, y, s = 0) {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * u * (u * (u * 6 - 15) + 10), b = v * v * v * (v * (v * 6 - 15) + 10);
  return lerp(lerp(hash(i, j, s), hash(i + 1, j, s), a), lerp(hash(i, j + 1, s), hash(i + 1, j + 1, s), a), b);
}
export const fbm = (x, y, s = 0, n = 4) => { let v = 0, k = .5, t = 0; for (let i = 0; i < n; i++) { v += noise(x, y, s + i) * k; t += k; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; k *= .5; } return v / t; };
// The place on the line a-b that is nearest to p: [how far along 0..1, distance]
export function near(px, pz, ax, az, bx, bz) { const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz, t = l ? clamp(((px - ax) * dx + (pz - az) * dz) / l, 0, 1) : 0; return [t, Math.hypot(px - ax - dx * t, pz - az - dz * t)]; }
// Where two pieces of line cross: [how far along the first, how far along the second], or null
export function cross(ax, az, bx, bz, cx, cz, dx, dz) { const rx = bx - ax, rz = bz - az, sx = dx - cx, sz = dz - cz, k = rx * sz - rz * sx; if (Math.abs(k) < 1e-9) return null; const t = ((cx - ax) * sz - (cz - az) * sx) / k, u = ((cx - ax) * rz - (cz - az) * rx) / k; return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [t, u] : null; }
// Where two endless lines meet: a point and a way for each
export function meet(px, pz, dx, dz, qx, qz, ex, ez) { const k = dx * ez - dz * ex; if (Math.abs(k) < 1e-6) return null; const t = ((qx - px) * ez - (qz - pz) * ex) / k; return [px + dx * t, pz + dz * t, t]; }
export const turn = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
