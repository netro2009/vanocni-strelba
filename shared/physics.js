// Kolize a paprsky – stejný kód na serveru i v prohlížeči.
import { BOXES } from './map.js';

const EPS = 0.001;

// Paprsek o + d*t proti kvádru. Vrací t (vzdálenost při jednotkovém d) nebo Infinity.
export function rayAABB(o, d, b, maxT = Infinity) {
  let tmin = 0;
  let tmax = maxT;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) {
      if (o[i] < b.min[i] || o[i] > b.max[i]) return Infinity;
      continue;
    }
    const inv = 1 / d[i];
    let t1 = (b.min[i] - o[i]) * inv;
    let t2 = (b.max[i] - o[i]) * inv;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return Infinity;
  }
  return tmin;
}

export function raySphere(o, d, c, r, maxT = Infinity) {
  const ox = o[0] - c[0], oy = o[1] - c[1], oz = o[2] - c[2];
  const b = ox * d[0] + oy * d[1] + oz * d[2];
  const cc = ox * ox + oy * oy + oz * oz - r * r;
  const disc = b * b - cc;
  if (disc < 0) return Infinity;
  const s = Math.sqrt(disc);
  let t = -b - s;
  if (t < 0) t = -b + s;
  if (t < 0 || t > maxT) return Infinity;
  return t;
}

// Nejbližší zásah zdi/země. Vrací { t, n } (n = normála zasažené plochy).
export function raycastWorld(o, d, maxT = 300) {
  let best = maxT;
  let normal = null;
  if (d[1] < -1e-9) {
    const t = -o[1] / d[1];
    if (t >= 0 && t < best) { best = t; normal = [0, 1, 0]; }
  }
  for (let i = 0; i < BOXES.length; i++) {
    const b = BOXES[i];
    const t = rayAABB(o, d, b, best);
    if (t < best) {
      best = t;
      normal = boxNormal(o, d, t, b);
    }
  }
  return { t: best, n: normal, hit: normal !== null };
}

function boxNormal(o, d, t, b) {
  const p = [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
  let bestAxis = 0, bestDist = Infinity, sign = 1;
  for (let i = 0; i < 3; i++) {
    const dMin = Math.abs(p[i] - b.min[i]);
    const dMax = Math.abs(p[i] - b.max[i]);
    if (dMin < bestDist) { bestDist = dMin; bestAxis = i; sign = -1; }
    if (dMax < bestDist) { bestDist = dMax; bestAxis = i; sign = 1; }
  }
  const n = [0, 0, 0];
  n[bestAxis] = sign;
  return n;
}

function overlaps(p, r, h, b) {
  return p.x + r > b.min[0] && p.x - r < b.max[0] &&
    p.y + h > b.min[1] && p.y < b.max[1] &&
    p.z + r > b.min[2] && p.z - r < b.max[2];
}

// Je místo pro tělo (r = poloměr, h = výška) volné?
export function isFree(p, r, h) {
  if (p.y < -EPS) return false;
  for (let i = 0; i < BOXES.length; i++) if (overlaps(p, r, h, BOXES[i])) return false;
  return true;
}

// Posune tělo (nohy v p) o (mx, my, mz) s kolizemi. Mění p.
export function moveAABB(p, r, h, mx, my, mz) {
  const res = { x: false, y: false, z: false, onGround: false, ceiling: false };
  const maxD = Math.max(Math.abs(mx), Math.abs(my), Math.abs(mz));
  const steps = Math.max(1, Math.ceil(maxD / 0.2));
  const sx = mx / steps, sy = my / steps, sz = mz / steps;
  for (let s = 0; s < steps; s++) {
    if (sx !== 0) {
      p.x += sx;
      for (let i = 0; i < BOXES.length; i++) {
        const b = BOXES[i];
        if (overlaps(p, r, h, b)) {
          p.x = sx > 0 ? b.min[0] - r - EPS : b.max[0] + r + EPS;
          res.x = true;
        }
      }
    }
    if (sz !== 0) {
      p.z += sz;
      for (let i = 0; i < BOXES.length; i++) {
        const b = BOXES[i];
        if (overlaps(p, r, h, b)) {
          p.z = sz > 0 ? b.min[2] - r - EPS : b.max[2] + r + EPS;
          res.z = true;
        }
      }
    }
    if (sy !== 0) {
      p.y += sy;
      for (let i = 0; i < BOXES.length; i++) {
        const b = BOXES[i];
        if (overlaps(p, r, h, b)) {
          if (sy < 0) { p.y = b.max[1]; res.onGround = true; }
          else { p.y = b.min[1] - h - EPS; res.ceiling = true; }
          res.y = true;
        }
      }
      if (p.y <= 0) { p.y = 0; res.onGround = true; res.y = true; }
    }
  }
  return res;
}
