// Víceúrovňová navigace pro testy map: mřížka 0,5 m, v každé buňce všechny výšky, kde se dá stát
// (zem + horní hrany kvádrů). Přechody odpovídají fyzice hráče: chůze, vyšlápnutí schodu (0,55 m),
// seskok z libovolné výšky, volitelně výskok (1,2 m). Výška těla 1,8 m (stoj) nebo 1,2 m (dřep).
import { BOXES, WORLD } from '../shared/map.js';
import { PLAYER } from '../shared/constants.js';

export const CELL = 0.5;
const R = PLAYER.radius;
const STEP = PLAYER.stepHeight;
const JUMP = 1.2;

export function buildNav() {
  const half = WORLD.half;
  const n = Math.ceil((2 * half) / CELL);
  const lists = new Array(n * n);
  // kvádry podle buněk (rychlé hledání)
  const buckets = new Map();
  const bk = (i, j) => i * 100000 + j;
  for (const b of BOXES) {
    const i0 = Math.floor((b.min[0] - R + half) / CELL) - 1, i1 = Math.floor((b.max[0] + R + half) / CELL) + 1;
    const j0 = Math.floor((b.min[2] - R + half) / CELL) - 1, j1 = Math.floor((b.max[2] + R + half) / CELL) + 1;
    for (let i = Math.max(0, i0); i <= Math.min(n - 1, i1); i++) {
      for (let j = Math.max(0, j0); j <= Math.min(n - 1, j1); j++) {
        const x = -half + (i + 0.5) * CELL, z = -half + (j + 0.5) * CELL;
        if (x + R > b.min[0] && x - R < b.max[0] && z + R > b.min[2] && z - R < b.max[2]) {
          const k = bk(i, j);
          if (!buckets.has(k)) buckets.set(k, []);
          buckets.get(k).push(b);
        }
      }
    }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) lists[i * n + j] = buckets.get(bk(i, j)) || [];

  const free = (c, y, h) => {
    if (y < -0.001) return false;
    const L = lists[c];
    for (let k = 0; k < L.length; k++) { const b = L[k]; if (y + h > b.min[1] + 1e-6 && y < b.max[1] - 1e-6) return false; }
    return true;
  };
  const land = (c, y) => {
    let best = 0;
    const L = lists[c];
    for (let k = 0; k < L.length; k++) { const t = L[k].max[1]; if (t <= y + 1e-6 && t > best) best = t; }
    return best;
  };
  // úrovně v každé buňce
  const levels = new Array(n * n);
  const base = new Int32Array(n * n + 1);
  let total = 0;
  for (let c = 0; c < n * n; c++) {
    const ys = [0];
    for (const b of lists[c]) if (!ys.some((y) => Math.abs(y - b.max[1]) < 1e-6)) ys.push(b.max[1]);
    const ok = ys.filter((y) => free(c, y, PLAYER.crouchHeight) && Math.abs(land(c, y + 1e-4) - y) < 1e-6).sort((a, b) => a - b);
    levels[c] = ok;
    base[c] = total;
    total += ok.length;
  }
  base[n * n] = total;
  const stateOf = (c, y) => {
    const L = levels[c];
    for (let k = 0; k < L.length; k++) if (Math.abs(L[k] - y) < 1e-6) return base[c] + k;
    return -1;
  };
  const cellOf = (x, z) => {
    const i = Math.floor((x + half) / CELL), j = Math.floor((z + half) / CELL);
    if (i < 0 || j < 0 || i >= n || j >= n) return -1;
    return i * n + j;
  };
  const stateCell = new Int32Array(total), stateY = new Float64Array(total);
  for (let c = 0; c < n * n; c++) levels[c].forEach((y, k) => { stateCell[base[c] + k] = c; stateY[base[c] + k] = y; });
  return { n, half, lists, free, land, levels, base, total, stateOf, cellOf, stateCell, stateY };
}

const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]];

// Sousední stavy (s cenou). h = výška těla (1,8 stoj / 1,2 dřep), jump = povolit výskok.
export function neighbors(nav, s, h, jump, out) {
  out.length = 0;
  const { n, free, land, stateOf, stateCell, stateY } = nav;
  const c = stateCell[s], y = stateY[s];
  if (!free(c, y, h)) return out;
  const i = Math.floor(c / n), j = c % n;
  for (const [di, dj, cost] of NB) {
    const a = i + di, b = j + dj;
    if (a < 0 || b < 0 || a >= n || b >= n) continue;
    const nc = a * n + b;
    const diag = di !== 0 && dj !== 0;
    const tryAt = (yy) => free(nc, yy, h) && (!diag || (free(i * n + b, yy, h) && free(a * n + j, yy, h)));
    let t = -1;
    if (tryAt(y + 0.01)) {
      t = stateOf(nc, land(nc, y + 0.01));
    } else if (free(c, y + STEP, h) && tryAt(y + STEP)) {
      const yl = land(nc, y + STEP);
      if (yl > y + 0.01) t = stateOf(nc, yl);
    }
    if (t >= 0 && free(nc, stateY[t], h)) out.push(t, cost);
    if (jump && free(c, y, PLAYER.height) && free(c, y + JUMP, PLAYER.crouchHeight) && free(nc, y + JUMP, PLAYER.crouchHeight) && !diag) {
      const yl = land(nc, y + JUMP);
      if (yl > y + STEP) { const tj = stateOf(nc, yl); if (tj >= 0) out.push(tj, cost + 1); }
    }
  }
  return out;
}

// Dijkstra ze stavu; vrací vzdálenosti v metrech (Infinity = nedosažitelné).
export function distances(nav, start, h = PLAYER.height, jump = false) {
  const dist = new Float64Array(nav.total).fill(Infinity);
  const heap = [];
  const push = (d, s) => {
    heap.push([d, s]);
    let k = heap.length - 1;
    while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let k = 0;
      for (;;) {
        const l = 2 * k + 1, r = l + 1;
        let m = k;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === k) break;
        [heap[m], heap[k]] = [heap[k], heap[m]]; k = m;
      }
    }
    return top;
  };
  dist[start] = 0;
  push(0, start);
  const nb = [];
  while (heap.length) {
    const [d, s] = pop();
    if (d > dist[s]) continue;
    neighbors(nav, s, h, jump, nb);
    for (let k = 0; k < nb.length; k += 2) {
      const t = nb[k], nd = d + nb[k + 1] * CELL;
      if (nd < dist[t]) { dist[t] = nd; push(nd, t); }
    }
  }
  return dist;
}

// Stavy, odkud se nejde vrátit do `target` (pasti). Reverzní BFS přes uložené hrany.
export function traps(nav, start, h = PLAYER.crouchHeight) {
  const fwd = new Uint8Array(nav.total);
  const edgesFrom = [], edgesTo = [];
  const q = [start];
  fwd[start] = 1;
  const nb = [];
  while (q.length) {
    const s = q.pop();
    neighbors(nav, s, h, true, nb);
    for (let k = 0; k < nb.length; k += 2) {
      const t = nb[k];
      edgesFrom.push(s); edgesTo.push(t);
      if (!fwd[t]) { fwd[t] = 1; q.push(t); }
    }
  }
  // reverzní graf
  const cnt = new Int32Array(nav.total + 1);
  for (const t of edgesTo) cnt[t + 1]++;
  for (let i = 0; i < nav.total; i++) cnt[i + 1] += cnt[i];
  const rev = new Int32Array(edgesTo.length);
  const fill = cnt.slice();
  for (let e = 0; e < edgesTo.length; e++) rev[fill[edgesTo[e]]++] = edgesFrom[e];
  const back = new Uint8Array(nav.total);
  back[start] = 1;
  const q2 = [start];
  while (q2.length) {
    const t = q2.pop();
    for (let e = cnt[t]; e < cnt[t + 1]; e++) { const s = rev[e]; if (!back[s]) { back[s] = 1; q2.push(s); } }
  }
  const bad = [];
  for (let s = 0; s < nav.total; s++) if (fwd[s] && !back[s]) bad.push(s);
  return { reach: fwd, bad };
}

// Nejbližší stav v buňce (x, z) s výškou ~y.
export function stateAt(nav, x, z, y = 0, tol = 0.35) {
  const c = nav.cellOf(x, z);
  if (c < 0) return -1;
  let best = -1, bd = tol;
  nav.levels[c].forEach((yy, k) => { const d = Math.abs(yy - y); if (d <= bd) { bd = d; best = nav.base[c] + k; } });
  return best;
}

// Nejmenší vzdálenost do kruhu stanoviště (jen stavy pod 2,5 m – tam jde položit bombu).
export function distToSite(nav, dist, s) {
  let best = Infinity;
  for (let c = 0; c < nav.n * nav.n; c++) {
    const i = Math.floor(c / nav.n), j = c % nav.n;
    const x = -nav.half + (i + 0.5) * CELL, z = -nav.half + (j + 0.5) * CELL;
    if (Math.hypot(x - s.x, z - s.z) > s.r - 1) continue;
    nav.levels[c].forEach((y, k) => { if (y < 2.5) best = Math.min(best, dist[nav.base[c] + k]); });
  }
  return best;
}
