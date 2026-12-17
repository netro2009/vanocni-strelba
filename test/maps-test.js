// Ověření všech map: volné spawny, průchodnost ke stanovištím, schody, let granátu.
import { MAPS, loadMap, BOXES, SPAWNS, SITES, BUY_ZONES, WORLD } from '../shared/map.js';
import { isFree, movePlayer, simulateThrow, onIce } from '../shared/physics.js';
import { PLAYER } from '../shared/constants.js';

let failures = 0;
function check(cond, label) {
  console.log(`${cond ? '✔' : '✘'} ${label}`);
  if (!cond) failures++;
}

const CELL = 0.5;
function grid() {
  const half = WORLD.half;
  const n = Math.ceil((2 * half) / CELL);
  const free = new Uint8Array(n * n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const x = -half + (i + 0.5) * CELL, z = -half + (j + 0.5) * CELL;
      free[i * n + j] = isFree({ x, y: 0, z }, PLAYER.radius, PLAYER.height) ? 1 : 0;
    }
  }
  return { n, free, half };
}
function cellOf(g, x, z) {
  return [Math.floor((x + g.half) / CELL), Math.floor((z + g.half) / CELL)];
}
function reach(g, sx, sz) {
  const seen = new Uint8Array(g.n * g.n);
  const [i0, j0] = cellOf(g, sx, sz);
  const q = [[i0, j0]];
  seen[i0 * g.n + j0] = 1;
  while (q.length) {
    const [i, j] = q.pop();
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= g.n || b >= g.n) continue;
      const k = a * g.n + b;
      if (seen[k] || !g.free[k]) continue;
      seen[k] = 1;
      q.push([a, b]);
    }
  }
  return seen;
}
function reachesSite(g, seen, s) {
  let cnt = 0, tot = 0;
  for (let i = 0; i < g.n; i++) {
    for (let j = 0; j < g.n; j++) {
      const x = -g.half + (i + 0.5) * CELL, z = -g.half + (j + 0.5) * CELL;
      if (Math.hypot(x - s.x, z - s.z) > s.r - 0.5) continue;
      tot++;
      if (seen[i * g.n + j]) cnt++;
    }
  }
  return cnt / tot;
}

for (const id of Object.keys(MAPS)) {
  loadMap(id);
  console.log(`\n=== ${WORLD.name} (${id}), ${BOXES.length} kvádrů, ${WORLD.half * 2} m ===`);
  check(SITES.A && SITES.B && SPAWNS.E && SPAWNS.K, 'mapa má stanoviště A, B a spawny');
  for (const t of ['E', 'K']) {
    const bad = SPAWNS[t].filter((s) => !isFree({ x: s.x, y: 0, z: s.z }, PLAYER.radius, PLAYER.height));
    check(bad.length === 0, `spawny týmu ${t} jsou volné${bad.length ? ' – kolize: ' + JSON.stringify(bad) : ''}`);
    const out = SPAWNS[t].filter((s) => Math.hypot(s.x - BUY_ZONES[t].x, s.z - BUY_ZONES[t].z) > BUY_ZONES[t].r);
    check(out.length === 0, `spawny ${t} leží v nákupní zóně`);
  }
  // kvádry uvnitř mapy, žádné nulové rozměry
  const broken = BOXES.filter((b) => b.max.some((v, i) => v <= b.min[i]));
  check(broken.length === 0, 'žádný kvádr nemá nulový rozměr');
  const g = grid();
  for (const t of ['E', 'K']) {
    const s = SPAWNS[t][0];
    const seen = reach(g, s.x, s.z);
    for (const name of ['A', 'B']) {
      const f = reachesSite(g, seen, SITES[name]);
      check(f > 0.5, `${t} dojde na stanoviště ${name} (${Math.round(f * 100)} % plochy přístupné)`);
    }
    const other = SPAWNS[t === 'E' ? 'K' : 'E'][0];
    const [oi, oj] = cellOf(g, other.x, other.z);
    check(!!seen[oi * g.n + oj], `${t} dojde k nepřátelskému spawnu`);
    // všechny spawny jednoho týmu spojené
    const allOk = SPAWNS[t].every((p) => { const [a, b] = cellOf(g, p.x, p.z); return seen[a * g.n + b]; });
    check(allOk, `všech 10 spawnů ${t} je propojených`);
  }
  // let granátu ze spawnu
  const s = SPAWNS.E[0];
  const r = simulateThrow([s.x, 1.62, s.z], [0, 0.3, 0.954], 'far', [0, 0, 0], 3);
  const ok = r.end.every(Number.isFinite) && Math.abs(r.end[0]) < WORLD.half && Math.abs(r.end[2]) < WORLD.half && r.end[1] >= 0;
  check(ok, `granát dopadne uvnitř mapy (${r.end.map((v) => v.toFixed(1)).join(', ')})`);
}

// schody na ochoz v dílně
loadMap('dilna');
const p = { x: -3.5, y: 0, z: -1 };
let ground = true;
for (let i = 0; i < 200; i++) {
  const res = movePlayer(p, PLAYER.height, -0.05, -20 * (1 / 60) * (1 / 60) * 60, 0, ground);
  ground = res.onGround;
}
check(p.y > 2.7 && p.x < -10, `po schodech až na ochoz (x=${p.x.toFixed(2)}, y=${p.y.toFixed(2)})`);
// z ochozu dál ke zdi a pod ochozem lze projít
check(isFree({ x: -13, y: 0, z: -3 }, PLAYER.radius, PLAYER.height), 'pod ochozem se dá projít');

loadMap('jezero');
check(onIce(0, 0, 0) && !onIce(0, 3, 0) && !onIce(40, 0, 40), 'led na jezeře je detekován');

loadMap('vesnice');
console.log(failures ? `\n${failures} test(ů) selhalo` : '\nVšechny testy map prošly ✔');
process.exit(failures ? 1 : 0);
