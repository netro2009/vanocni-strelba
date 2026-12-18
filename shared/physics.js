// Kolize a paprsky – stejný kód na serveru i v prohlížeči.
import { BOXES, ICE } from './map.js';
import { PLAYER, THROW } from './constants.js';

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

// Nejbližší zásah zdi/země. Vrací { t, n, hit }.
// Kvádry s příznakem `nr` (průhledné zábradlí) kulky a výhled propouští; all = true je započítá také.
export function raycastWorld(o, d, maxT = 300, all = false) {
  let best = maxT;
  let normal = null;
  if (d[1] < -1e-9) {
    const t = -o[1] / d[1];
    if (t >= 0 && t < best) { best = t; normal = [0, 1, 0]; }
  }
  for (let i = 0; i < BOXES.length; i++) {
    const b = BOXES[i];
    if (b.nr && !all) continue;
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

// Je mezi body a a b volný výhled (bez zdí)?
export function lineOfSight(a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-6) return true;
  const hit = raycastWorld(a, [dx / len, dy / len, dz / len], len);
  return !hit.hit || hit.t >= len - 0.05;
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

// Pohyb hráče včetně vystoupání na nízký schod (do PLAYER.stepHeight).
export function movePlayer(p, h, mx, my, mz, wasOnGround) {
  const r = PLAYER.radius;
  const start = { x: p.x, y: p.y, z: p.z };
  const res = moveAABB(p, r, h, mx, my, mz);
  if (!(res.x || res.z) || !wasOnGround || (mx === 0 && mz === 0)) return res;
  // zkus vyšlápnout schod
  const up = PLAYER.stepHeight;
  const t = { x: start.x, y: start.y + up, z: start.z };
  if (!isFree(t, r, h)) return res;
  const r2 = moveAABB(t, r, h, mx, 0, mz);
  const r3 = moveAABB(t, r, h, 0, -up - 0.02, 0);
  const gainedStep = Math.hypot(t.x - start.x, t.z - start.z);
  const gainedFlat = Math.hypot(p.x - start.x, p.z - start.z);
  if (r3.onGround && gainedStep > gainedFlat + 0.001 && t.y > start.y + 0.01) {
    p.x = t.x; p.y = t.y; p.z = t.z;
    return { x: r2.x, y: true, z: r2.z, onGround: true, ceiling: false, stepped: true };
  }
  return res;
}

export function onIce(x, y, z) {
  if (y > 0.15) return false;
  for (const a of ICE) {
    if (x >= a.min[0] && x <= a.max[0] && z >= a.min[1] && z <= a.max[1]) return true;
  }
  return false;
}

// ------------------------------------------------------------------ granáty
export const NADE_R = 0.1;

// Počáteční poloha a rychlost granátu. o = oko, d = jednotkový směr, power = 'far' | 'near', vel = rychlost hráče.
export function throwStart(o, d, power, vel) {
  const wall = raycastWorld(o, d, 0.8, true);
  const s = Math.max(0, Math.min(0.6, wall.t - 0.3));
  const speed = power === 'near' ? THROW.near : THROW.far;
  let vx = 0, vy = 0, vz = 0;
  if (vel) {
    const len = Math.hypot(vel[0], vel[1], vel[2]);
    const k = len > THROW.maxInherit ? THROW.maxInherit / len : 1;
    vx = vel[0] * k * THROW.inherit; vy = vel[1] * k * THROW.inherit; vz = vel[2] * k * THROW.inherit;
  }
  return {
    x: o[0] + d[0] * s, y: Math.max(0.05, o[1] + d[1] * s - 0.15), z: o[2] + d[2] * s,
    vx: d[0] * speed + vx, vy: d[1] * speed + THROW.up + vy, vz: d[2] * speed + vz,
  };
}

// Jeden krok letu granátu. Vrací true, pokud se odrazil (pro zvuk).
export function stepGrenade(g, dt) {
  g.vy -= PLAYER.gravity * dt;
  const pos = { x: g.x, y: g.y, z: g.z };
  const vyBefore = g.vy;
  const res = moveAABB(pos, NADE_R, NADE_R * 2, g.vx * dt, g.vy * dt, g.vz * dt);
  g.x = pos.x; g.y = pos.y; g.z = pos.z;
  let bounced = false;
  if (res.x) { bounced = Math.abs(g.vx) > 1.5; g.vx = -g.vx * 0.45; g.vz *= 0.85; }
  if (res.z) { bounced = bounced || Math.abs(g.vz) > 1.5; g.vz = -g.vz * 0.45; g.vx *= 0.85; }
  if (res.y) {
    if (res.onGround) {
      if (Math.abs(vyBefore) > 2.2) { g.vy = -vyBefore * 0.38; bounced = true; } else g.vy = 0;
      const fr = onIce(g.x, g.y, g.z) ? 0.97 : 0.7;
      g.vx *= fr; g.vz *= fr;
      if (Math.hypot(g.vx, g.vz) < 0.15) { g.vx = 0; g.vz = 0; }
    } else {
      g.vy = -Math.abs(vyBefore) * 0.3;
      bounced = true;
    }
  }
  return bounced;
}

// Simulace celé dráhy (náhled v prohlížeči). Vrací body a místo dopadu.
export function simulateThrow(o, d, power, vel, time, dt = 1 / 60) {
  const g = throwStart(o, d, power, vel);
  const pts = [[g.x, g.y, g.z]];
  const n = Math.ceil(time / dt);
  for (let i = 0; i < n; i++) {
    stepGrenade(g, dt);
    if (i % 2 === 0) pts.push([g.x, g.y, g.z]);
  }
  pts.push([g.x, g.y, g.z]);
  return { pts, end: [g.x, g.y, g.z] };
}
