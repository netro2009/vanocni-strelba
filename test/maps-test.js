// Ověření všech map: volné spawny, průchodnost ke stanovištím, schody, let granátu.
import { MAPS, loadMap, BOXES, DECOR, SPAWNS, SITES, BUY_ZONES, WORLD } from '../shared/map.js';
import { isFree, movePlayer, simulateThrow, onIce, raycastWorld, lineOfSight } from '../shared/physics.js';
import { PLAYER } from '../shared/constants.js';
import * as nav from './nav.js';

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
  // ---- víceúrovňová navigace (chůze, schody, krčení, výskok) ----
  const N = nav.buildNav();
  const st = (t) => nav.stateAt(N, SPAWNS[t][0].x, SPAWNS[t][0].z, 0);
  const dist = {};
  for (const t of ['E', 'K']) dist[t] = nav.distances(N, st(t), PLAYER.height, false);
  const distCrouch = nav.distances(N, st('K'), PLAYER.crouchHeight, false);
  const distJump = nav.distances(N, st('K'), PLAYER.height, true);
  const tr = nav.traps(N, st('K'));
  check(tr.bad.length === 0, `nikde nelze uvíznout (pasti: ${tr.bad.length})`);
  check(BOXES.length <= 450, `počet kvádrů v limitu (${BOXES.length} ≤ 450)`);
  const doors = DECOR.filter((d) => d.k === 'opening' && d.kind === 'door');
  const tight = doors.filter((d) => d.u1 - d.u0 < 1.2 - 1e-6 || d.y1 - d.y0 < 2.2 - 1e-6);
  check(tight.length === 0, `všechny dveře mají aspoň 1,2 × 2,2 m (${doors.length} dveří)${tight.length ? ' – úzké: ' + JSON.stringify(tight.map((d) => [d.ax, d.c, d.u0, d.y0])) : ''}`);
  // okna: kulky jimi proletí (žádný kolizní kvádr v otvoru), hráč se jimi neprotáhne ani v předklonu
  const wins = DECOR.filter((d) => d.k === 'opening' && d.kind === 'window');
  const blocked = [], crawl = [];
  for (const w of wins) {
    const u = (w.u0 + w.u1) / 2, ym = (w.y0 + w.y1) / 2, off = w.t / 2 + 0.3;
    const a = w.ax === 'x' ? [u, ym, w.c - off] : [w.c - off, ym, u];
    const b = w.ax === 'x' ? [u, ym, w.c + off] : [w.c + off, ym, u];
    const dir = w.ax === 'x' ? [0, 0, 1] : [1, 0, 0];
    const hit = raycastWorld(a, dir, 2 * off);
    // také šikmo přes rohy otvoru (10 cm od okraje)
    const corners = [[w.u0 + 0.1, w.y0 + 0.1], [w.u1 - 0.1, w.y1 - 0.1]].every(([cu, cy]) => {
      const p = w.ax === 'x' ? [[cu, cy, w.c - w.t / 2 - 0.01], [cu, cy, w.c + w.t / 2 + 0.01]] : [[w.c - w.t / 2 - 0.01, cy, cu], [w.c + w.t / 2 + 0.01, cy, cu]];
      return lineOfSight(p[0], p[1]);
    });
    if (hit.hit || !corners) blocked.push([w.ax, w.c, u, w.y0]);
    const pc = w.ax === 'x' ? { x: u, y: w.y0, z: w.c } : { x: w.c, y: w.y0, z: u };
    if (w.u1 - w.u0 > 2 * PLAYER.radius && isFree(pc, PLAYER.radius, PLAYER.crouchHeight)) crawl.push([w.ax, w.c, u, w.y0]);
  }
  check(wins.length > 0 && blocked.length === 0, `všemi okny se dá prostřelit (${wins.length} oken)${blocked.length ? ' – zablokovaná: ' + JSON.stringify(blocked) : ''}`);
  check(crawl.length === 0, `oknem se nedá prolézt${crawl.length ? ' – ' + JSON.stringify(crawl) : ''}`);
  const outside = BOXES.filter((b) => b.min[0] < -WORLD.half - 1.01 || b.max[0] > WORLD.half + 1.01 || b.min[2] < -WORLD.half - 1.01 || b.max[2] > WORLD.half + 1.01);
  check(outside.length === 0, 'všechny kvádry leží uvnitř mapy');
  for (const cp of MAPS[id].checkpoints || []) {
    const s = nav.stateAt(N, cp.x, cp.z, cp.y, 0.45);
    const d = s < 0 ? Infinity : cp.crouch ? distCrouch[s] : cp.jump ? distJump[s] : dist.K[s];
    const how = cp.crouch ? 'v předklonu' : cp.jump ? 's výskokem' : 'pěšky';
    check(d < Infinity, `dosažitelné ${how}: ${cp.name} (y=${cp.y}, ${d < Infinity ? d.toFixed(0) + ' m' : 'NE'})`);
  }
  // z žádného dosažitelného místa nejde přeskočit obvodovou zeď
  const perimTop = Math.min(...BOXES.slice(0, 4).map((b) => b.max[1]));
  let escape = null;
  for (let c = 0; c < N.n * N.n && !escape; c++) {
    const i = Math.floor(c / N.n), j = c % N.n;
    const x = -N.half + (i + 0.5) * nav.CELL, z = -N.half + (j + 0.5) * nav.CELL;
    if (Math.max(Math.abs(x), Math.abs(z)) < WORLD.half - 1 - 6) continue;
    N.levels[c].forEach((y, k) => {
      if (escape || distJump[N.base[c] + k] === Infinity || y + 1.3 <= perimTop) return;
      // cesta k nejbližší obvodové zdi: zablokuje ji jen překážka, přes kterou se nedá vyskočit
      const ax = Math.abs(x) >= Math.abs(z), sg = Math.sign(ax ? x : z) || 1;
      for (let u = (ax ? x : z); Math.abs(u) < WORLD.half - 1; u += sg * 0.2) {
        const px = ax ? u : x, pz = ax ? z : u;
        if (BOXES.some((b) => b.max[1] > y + 1.25 && b.min[1] < y + 1.8 && px > b.min[0] - 0.4 && px < b.max[0] + 0.4 && pz > b.min[2] - 0.4 && pz < b.max[2] + 0.4)) return;
      }
      escape = [x, y, z];
    });
  }
  check(!escape, `obvodovou zeď (${perimTop} m) nelze přeskočit${escape ? ' – z ' + JSON.stringify(escape) : ''}`);
  const dd = {};
  for (const t of ['E', 'K']) for (const nm of ['A', 'B']) dd[t + nm] = nav.distToSite(N, dist[t], SITES[nm]);
  console.log(`  vzdálenosti ke stanovištím: K→A ${dd.KA.toFixed(0)} m, K→B ${dd.KB.toFixed(0)} m, E→A ${dd.EA.toFixed(0)} m, E→B ${dd.EB.toFixed(0)} m`);
  check(Math.abs(dd.KA - dd.KB) / Math.min(dd.KA, dd.KB) < 0.2, 'útočníci to mají na A i B podobně daleko (do 20 %)');
  check(dd.EA < dd.KA && dd.EB < dd.KB, 'obránci jsou na stanovištích dřív než útočníci');

  // let granátu ze spawnu
  const s = SPAWNS.E[0];
  const r = simulateThrow([s.x, 1.62, s.z], [0, 0.3, 0.954], 'far', [0, 0, 0], 3);
  const ok = r.end.every(Number.isFinite) && Math.abs(r.end[0]) < WORLD.half && Math.abs(r.end[2]) < WORLD.half && r.end[1] >= 0;
  check(ok, `granát dopadne uvnitř mapy (${r.end.map((v) => v.toFixed(1)).join(', ')})`);
}

// schody na ochoz výrobní haly v dílně (fyzika hráče, ne jen navigace)
loadMap('dilna');
const p = { x: -3.6, y: 0, z: 10.3 };
let ground = true;
for (let i = 0; i < 260; i++) {
  const res = movePlayer(p, PLAYER.height, -0.05, -20 * (1 / 60) * (1 / 60) * 60, 0, ground);
  ground = res.onGround;
}
check(p.y > 3.8 && p.x < -12.4, `po schodech až na ochoz (x=${p.x.toFixed(2)}, y=${p.y.toFixed(2)})`);
check(isFree({ x: -14.2, y: 0, z: -3 }, PLAYER.radius, PLAYER.height), 'pod ochozem se dá projít');
check(!isFree({ x: -52, y: 0, z: -11 }, PLAYER.radius, PLAYER.height) && isFree({ x: -52, y: 0, z: -11 }, PLAYER.radius, PLAYER.crouchHeight), 'průduch do balírny jen v předklonu');

// průchodnost dveří (vesnice): hráč projde otvorem bez kolize
loadMap('vesnice');
for (const [x, z, label] of [[-20, -16, 'tunel brány'], [46, -12, 'průjezd pivovaru'], [0, 2, 'led pod mostem']]) {
  check(isFree({ x, y: 0, z }, PLAYER.radius, PLAYER.height), `volný průchod: ${label}`);
}

loadMap('jezero');
check(onIce(0, 0, 0) && !onIce(0, 3, 0) && !onIce(40, 0, 40), 'led na jezeře je detekován');

loadMap('vesnice');
console.log(failures ? `\n${failures} test(ů) selhalo` : '\nVšechny testy map prošly ✔');
process.exit(failures ? 1 : 0);
