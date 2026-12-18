// Registr map. Aktivní mapa se nahraje do sdílených polí BOXES, DECOR, ICE…
// (pole se mění na místě, takže importy v ostatních modulech zůstávají platné).
import vesnice from './maps/vesnice.js';
import dilna from './maps/dilna.js';
import jezero from './maps/jezero.js';
import betlem from './maps/betlem.js';

export const MAPS = { vesnice, dilna, jezero, betlem };
export const MAP_IDS = Object.keys(MAPS);
export const DEFAULT_MAP = 'vesnice';

export const WORLD = { half: 48, id: null, name: '', theme: null };
export const BOXES = [];
export const DECOR = [];
export const ICE = [];
export const SITES = {};
export const SPAWNS = {};
export const BUY_ZONES = {};

const DIRS = { N: [0, 1], S: [0, -1], E: [1, 0], W: [-1, 0] };

// Obdélník r minus díra h → až 4 obdélníky.
function subtractRect(r, h) {
  const [a, b, c, d] = r;
  const [ha, hb, hc, hd] = [Math.max(a, Math.min(h[0], h[2])), Math.max(b, Math.min(h[1], h[3])), Math.min(c, Math.max(h[0], h[2])), Math.min(d, Math.max(h[1], h[3]))];
  if (ha >= hc || hb >= hd) return [r];
  const out = [];
  if (hb > b) out.push([a, b, c, hb]);
  if (hd < d) out.push([a, hd, c, d]);
  if (ha > a) out.push([a, hb, ha, hd]);
  if (hc < c) out.push([hc, hb, c, hd]);
  return out;
}

// Zeď s otvory: rozdělí se na svislé pruhy podle hran otvorů a v každém pruhu na plné úseky.
function wallRun(axis, u1, u2, c, o) {
  const h = o.h ?? 3, y0 = o.y0 ?? 0, t = o.t ?? 0.4;
  const opens = (o.open || []).map((p) => ({ a: p.at - p.w / 2, b: p.at + p.w / 2, y0: y0 + (p.y0 ?? 0), y1: y0 + (p.y0 ?? 0) + p.h, kind: p.kind || (p.y0 ? 'window' : 'door'), plain: p.plain, arch: p.arch }));
  const cuts = new Set([u1, u2]);
  for (const p of opens) { if (p.a > u1 && p.a < u2) cuts.add(p.a); if (p.b > u1 && p.b < u2) cuts.add(p.b); }
  const us = [...cuts].sort((p, q) => p - q);
  const extra = { mat: o.mat || 'plaster', color: o.color, cap: o.cap !== false };
  const out = [];
  // a) svislé pruhy podle hran otvorů
  const colRects = [];
  for (let i = 0; i < us.length - 1; i++) {
    const a = us[i], b = us[i + 1];
    if (b - a < 0.01) continue;
    const m = (a + b) / 2;
    const hits = opens.filter((p) => p.a <= m && p.b >= m).sort((p, q) => p.y0 - q.y0);
    let y = y0;
    for (const p of hits) {
      if (p.y0 > y + 0.01) colRects.push([a, b, y, Math.min(p.y0, y0 + h)]);
      y = Math.max(y, p.y1);
    }
    if (y < y0 + h - 0.01) colRects.push([a, b, y, y0 + h]);
  }
  // b) vodorovné pásy (parapety a nadpraží přes víc oken jedním kvádrem), sousední stejné pásy se slučují
  const ysSet = new Set([y0, y0 + h]);
  for (const p of opens) { for (const v of [p.y0, p.y1]) if (v > y0 + 0.01 && v < y0 + h - 0.01) ysSet.add(v); }
  const ys = [...ysSet].sort((p, q) => p - q);
  const bandRects = [];
  let active = new Map();
  for (let k = 0; k < ys.length - 1; k++) {
    const ya = ys[k], yb = ys[k + 1];
    if (yb - ya < 0.01) continue;
    const ym = (ya + yb) / 2;
    let segs = [[u1, u2]];
    for (const p of opens) {
      if (!(p.y0 < ym && p.y1 > ym)) continue;
      const nx = [];
      for (const [sa, sb] of segs) {
        if (p.b <= sa || p.a >= sb) { nx.push([sa, sb]); continue; }
        if (p.a > sa) nx.push([sa, p.a]);
        if (p.b < sb) nx.push([p.b, sb]);
      }
      segs = nx;
    }
    const next = new Map();
    for (const [sa, sb] of segs) {
      if (sb - sa < 0.01) continue;
      const key = sa.toFixed(4) + ':' + sb.toFixed(4);
      const r = active.get(key);
      if (r && Math.abs(r[3] - ya) < 1e-6) { r[3] = yb; next.set(key, r); } else { const nr = [sa, sb, ya, yb]; bandRects.push(nr); next.set(key, nr); }
    }
    active = next;
  }
  const rects = bandRects.length < colRects.length ? bandRects : colRects;
  for (const [a, b, s0, s1] of rects) {
    if (s1 - s0 < 0.02) continue;
    const box = axis === 'x'
      ? { min: [a, s0, c - t / 2], max: [b, s1, c + t / 2] }
      : { min: [c - t / 2, s0, a], max: [c + t / 2, s1, b] };
    const bx = { ...box, k: o.k || 'bwall', v: true, ...extra };
    if (s1 < y0 + h - 0.01) bx.cap = false; // pod otvorem (parapet) – žádný sníh nahoře uvnitř
    BOXES.push(bx);
    out.push(bx);
  }
  for (const p of opens) {
    if (p.b <= u1 || p.a >= u2) continue;
    DECOR.push({ k: 'opening', ax: axis, c, u0: Math.max(p.a, u1), u1: Math.min(p.b, u2), y0: p.y0, y1: Math.min(p.y1, y0 + h), t, kind: p.kind, mat: extra.mat, wallTop: y0 + h, plain: !!(p.plain || o.plain), arch: !!p.arch });
  }
  return out;
}

function makeApi() {
  const api = {
    box(cx, cz, w, d, h, k, y0 = 0, extra = {}) {
      const b = { min: [cx - w / 2, y0, cz - d / 2], max: [cx + w / 2, y0 + h, cz + d / 2], k, v: true, ...extra };
      BOXES.push(b);
      return b;
    },
    collider(cx, cz, w, d, h, y0 = 0) {
      BOXES.push({ min: [cx - w / 2, y0, cz - d / 2], max: [cx + w / 2, y0 + h, cz + d / 2], k: 'col', v: false });
    },
    // Zeď mezi dvěma body (jen vodorovně nebo svisle).
    wall(x1, z1, x2, z2, h, thick = 1, k = 'brickwall', y0 = 0) {
      const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
      const w = Math.abs(x2 - x1) || thick, d = Math.abs(z2 - z1) || thick;
      return api.box(cx, cz, w, d, h, k, y0);
    },
    perimeter(half, h, k = 'fence') {
      api.box(0, -half, 2 * half + 2, 2, h, k);
      api.box(0, half, 2 * half + 2, 2, h, k);
      api.box(-half, 0, 2, 2 * half, h, k);
      api.box(half, 0, 2, 2 * half, h, k);
    },
    house(cx, cz, w, d, h, opts = {}) {
      return api.box(cx, cz, w, d, h, 'house', 0, {
        color: opts.color || '#b8473d', style: opts.style || 'plaster', roofAlongX: w > d, roof: opts.roof !== false,
        roofColor: opts.roofColor || '#7a2420',
      });
    },
    hall(cx, cz, w, d, h) { return api.box(cx, cz, w, d, h, 'hall'); },
    church(cx, cz, w, d, h) { return api.box(cx, cz, w, d, h, 'church'); },
    tree(x, z, s = 1) {
      DECOR.push({ k: 'tree', x, z, s });
      api.collider(x, z, 3.4 * s, 3.4 * s, 1.6 * s, 0);
      api.collider(x, z, 2.4 * s, 2.4 * s, 1.6 * s, 1.6 * s);
      api.collider(x, z, 1.3 * s, 1.3 * s, 2.2 * s, 3.2 * s);
    },
    pine(x, z, s = 1) { // les bez ozdob
      DECOR.push({ k: 'pine', x, z, s });
      api.collider(x, z, 0.7 * s, 0.7 * s, 6 * s, 0);
      api.collider(x, z, 2.6 * s, 2.6 * s, 1.4 * s, 1.2 * s);
    },
    lamp(x, z, light = false) {
      DECOR.push({ k: 'lamp', x, z, light });
      api.collider(x, z, 0.3, 0.3, 4.2);
    },
    snowman(x, z, rot = 0) {
      DECOR.push({ k: 'snowman', x, z, rot });
      api.collider(x, z, 1.1, 1.1, 1.9);
    },
    gift(x, z, size = 1.1, y0 = 0, color = '#d2302f') {
      return api.box(x, z, size, size, size, 'gift', y0, { color });
    },
    crate(x, z, size = 1.4, y0 = 0) { return api.box(x, z, size, size, size, 'crate', y0); },
    // Schody: (x, z) = střed prvního (nejnižšího) schodu, (dx, dz) = směr stoupání (jednotkový v ose).
    stairs(x, z, dx, dz, width, steps, stepH = 0.5, stepD = 1, k = 'step') {
      for (let i = 0; i < steps; i++) {
        const cx = x + dx * stepD * i, cz = z + dz * stepD * i;
        const w = dx !== 0 ? stepD : width, d = dz !== 0 ? stepD : width;
        api.box(cx, cz, w, d, stepH * (i + 1), k);
      }
    },
    platform(cx, cz, w, d, y, thick = 0.3) { return api.box(cx, cz, w, d, thick, 'platform', y); },
    stall(x, z, rot = 0, color = '#c8102e') {
      DECOR.push({ k: 'stall', x, z, rot, color });
      const along = Math.abs(Math.sin(rot)) < 0.5;
      api.collider(x, z, along ? 3.2 : 1.4, along ? 1.4 : 3.2, 1.1);
      // sloupky
      for (const s of [-1, 1]) {
        if (along) api.collider(x + s * 1.5, z + 0.9 * Math.cos(rot), 0.2, 0.2, 2.6);
        else api.collider(x + 0.9 * Math.sin(rot), z + s * 1.5, 0.2, 0.2, 2.6);
      }
    },
    rock(cx, cz, w, d, h) { return api.box(cx, cz, w, d, h, 'rock'); },
    // ---------------------------------------------------------- pouštní městečko (Betlém)
    // Plný dům s plochou střechou (jeden kvádr; okna, dveře a kopule jsou jen malované).
    dhouse(cx, cz, w, d, h, o = {}) { return api.box(cx, cz, w, d, h, 'dhouse', 0, { color: o.color, style: o.style, dome: !!o.dome }); },
    // Palma: kmen je kolizní sloupek, listy nahoře jen vzhled (kulky projdou).
    palm(x, z, s = 1, lights = true) {
      DECOR.push({ k: 'palm', x, z, s, lights });
      api.collider(x, z, 0.6, 0.6, 5.8 * s);
    },
    lantern(x, y, z, o = {}) { DECOR.push({ k: 'lantern', x, y, z, glass: o.glass, color: o.color, intensity: o.intensity, dist: o.dist }); },
    // Markýza nad hlavou (jen vzhled); side = strana obdélníku u zdi (výš).
    awning(x1, z1, x2, z2, y, side, color = '#b8322a', lights = false) { DECOR.push({ k: 'awning', x1: Math.min(x1, x2), z1: Math.min(z1, z2), x2: Math.max(x1, x2), z2: Math.max(z1, z2), y, side, color, lights }); },
    // Studna: kamenný věnec (kryt do pasu) a dva sloupky rumpálu (stříška je až nad hlavou stojícího na okraji).
    well(x, z) {
      DECOR.push({ k: 'well', x, z });
      api.collider(x, z, 2.0, 2.0, 0.95);
      for (const s of [-1, 1]) api.collider(x + s * 0.88, z, 0.2, 0.2, 3.05);
    },
    // Jesle (dřevěný žlab se slámou).
    manger(x, z, rot = 0) {
      DECOR.push({ k: 'manger', x, z, rot });
      const along = Math.abs(Math.sin(rot)) < 0.5;
      api.collider(x, z, along ? 1.9 : 0.9, along ? 0.9 : 1.9, 0.85);
    },
    hay(cx, cz, w, d, h, y0 = 0) { return api.box(cx, cz, w, d, h, 'hay', y0); },
    // Zamrzlý vodopád: ledová záclona na jižní stěně skalního prahu (jen vzhled).
    icefall(x1, x2, z, top) { DECOR.push({ k: 'icefall', x1, x2, z, top }); },
    sleigh(x, z, rot = 0) {
      DECOR.push({ k: 'sleigh', x, z, rot });
      const along = Math.abs(Math.sin(rot)) > 0.5;
      api.collider(x, z, along ? 5 : 2.4, along ? 2.4 : 5, 1.6);
    },
    tank(x, z, r, h) {
      DECOR.push({ k: 'tank', x, z, r, h });
      api.collider(x, z, r * 1.8, r * 1.8, h);
    },
    container(cx, cz, w, d, color = '#2f7dd2', y0 = 0) { return api.box(cx, cz, w, d, 2.6, 'container', y0, { color }); },
    pylon(x, z) {
      DECOR.push({ k: 'pylon', x, z });
      api.collider(x, z, 0.8, 0.8, 9);
    },
    candycane(x, z, s = 1) {
      DECOR.push({ k: 'candycane', x, z, s });
      api.collider(x, z, 0.5 * s, 0.5 * s, 4 * s);
    },
    ice(x1, z1, x2, z2) {
      ICE.push({ min: [Math.min(x1, x2), Math.min(z1, z2)], max: [Math.max(x1, x2), Math.max(z1, z2)] });
    },
    light(x, y, z, color = 0xffc070, intensity = 30, dist = 20) { DECOR.push({ k: 'light', x, y, z, color, intensity, dist }); },
    site(name, x, z, r = 7) { SITES[name] = { x, z, r }; },

    // ------------------------------------------------------------ stavební prvky (víceúrovňové mapy)
    // Zeď podél osy X (z = střed tloušťky) nebo Z s otvory (dveře, okna, průchody).
    // o: { h, y0 = 0, t = 0.4, mat, color, cap, open: [{ at, w, y0 = 0 (relativně k y0 zdi), h, kind }] }
    // Otvor `at` je absolutní souřadnice středu otvoru podél zdi.
    wallX(x1, x2, z, o = {}) { return wallRun('x', Math.min(x1, x2), Math.max(x1, x2), z, o); },
    wallZ(z1, z2, x, o = {}) { return wallRun('z', Math.min(z1, z2), Math.max(z1, z2), x, o); },
    // Obdélníková místnost (vnější rozměry), zdi uvnitř obdélníku. open: { N, S, E, W } = pole otvorů.
    // N = strana s větším z, E = strana s větším x.
    rooms(x1, z1, x2, z2, o = {}) {
      const t = o.t ?? 0.4, op = o.open || {};
      const base = { ...o };
      delete base.open;
      wallRun('x', x1, x2, z2 - t / 2, { ...base, open: op.N || [] });
      wallRun('x', x1, x2, z1 + t / 2, { ...base, open: op.S || [] });
      wallRun('z', z1 + t, z2 - t, x2 - t / 2, { ...base, open: op.E || [] });
      wallRun('z', z1 + t, z2 - t, x1 + t / 2, { ...base, open: op.W || [] });
      if ((o.y0 ?? 0) === 0 && o.floor !== false) api.groundFloor(x1 + t, z1 + t, x2 - t, z2 - t, o.floor || 'planks');
    },
    // Podlaha v přízemí (jen vizuál – zakryje sníh v interiéru).
    groundFloor(x1, z1, x2, z2, mat = 'planks') { DECOR.push({ k: 'groundfloor', x1: Math.min(x1, x2), z1: Math.min(z1, z2), x2: Math.max(x1, x2), z2: Math.max(z1, z2), mat }); },
    // Podlaha / strop / most: deska s horní hranou v y; holes = obdélníky [x1, z1, x2, z2] vynechané (schodiště).
    slab(x1, z1, x2, z2, y, o = {}) {
      const t = o.t ?? 0.3;
      let rects = [[Math.min(x1, x2), Math.min(z1, z2), Math.max(x1, x2), Math.max(z1, z2)]];
      for (const hl of o.holes || []) {
        const out = [];
        for (const r of rects) out.push(...subtractRect(r, hl));
        rects = out;
      }
      const res = [];
      for (const [a, b, c, d] of rects) {
        if (c - a < 0.05 || d - b < 0.05) continue;
        res.push(api.box((a + c) / 2, (b + d) / 2, c - a, d - b, t, o.k || 'floor', y - t, { mat: o.mat || 'planks', color: o.color, snow: !!o.snow }));
      }
      return res;
    },
    // Schodiště: (x, z) = střed spodní hrany prvního schodu, dir = 'N' | 'S' | 'E' | 'W' (směr stoupání).
    // Schody jsou plné kvádry od `base` (výchozí y0) – nic pod nimi neuvízne. Vrací výšku horního schodu.
    flight(x, z, dir, width, n, rise = 0.4, run = 0.8, y0 = 0, o = {}) {
      const [dx, dz] = DIRS[dir];
      const base = o.base ?? y0;
      for (let i = 0; i < n; i++) {
        const c = (i + 0.5) * run;
        const cx = x + dx * c, cz = z + dz * c;
        const w = dx !== 0 ? run : width, d = dz !== 0 ? run : width;
        const top = y0 + rise * (i + 1);
        api.box(cx, cz, w, d, top - base, o.k || 'step', base, { mat: o.mat || 'planks', color: o.color });
      }
      return y0 + rise * n;
    },
    // Zábradlí (nízká bariéra) mezi dvěma body na úrovni y0.
    railing(x1, z1, x2, z2, y0 = 0, o = {}) {
      const t = o.t ?? 0.16, h = o.h ?? 1.0;
      const w = Math.abs(x2 - x1) || t, d = Math.abs(z2 - z1) || t;
      const mat = o.mat || 'wood';
      return api.box((x1 + x2) / 2, (z1 + z2) / 2, w, d, h, 'railing', y0, { mat, color: o.color, nr: mat !== 'stone' });
    },
    // Terénní blok (kopec, terasa, útes) – plný od y0 do top.
    terrain(x1, z1, x2, z2, top, y0 = 0, style = 'snow') {
      const a = Math.min(x1, x2), b = Math.min(z1, z2), c = Math.max(x1, x2), d = Math.max(z1, z2);
      return api.box((a + c) / 2, (b + d) / 2, c - a, d - b, top - y0, 'terrain', y0, { style });
    },
    // Regál ve skladu (plný kvádr, vykreslí se jako regál s krabicemi).
    shelf(cx, cz, w, d, h = 3.2) { return api.box(cx, cz, w, d, h, 'shelf'); },
    // Vagon na kolejích.
    wagon(cx, cz, len, alongX = true, color = '#8a2a22', open = false) {
      return api.box(cx, cz, alongX ? len : 2.8, alongX ? 2.8 : len, open ? 2.0 : 3.3, 'wagon', 0, { color, alongX, open });
    },
    rails(x1, z1, x2, z2) { DECOR.push({ k: 'rails', x1, z1, x2, z2 }); },
    // Sedlová střecha jen jako vizuál nad stropem budovy (kolize = strop + nízký blok pod hřebenem).
    roof(x1, z1, x2, z2, y, o = {}) {
      const a = Math.min(x1, x2), b = Math.min(z1, z2), c = Math.max(x1, x2), d = Math.max(z1, z2);
      const alongX = o.alongX ?? (c - a >= d - b);
      const span = alongX ? d - b : c - a;
      const roofH = o.roofH ?? Math.min(3.2, span * 0.42);
      DECOR.push({ k: 'roof', x1: a, z1: b, x2: c, z2: d, y, alongX, roofH, color: o.color || '#7a2420', gable: o.gable || 'plaster', gableColor: o.gableColor || o.color2 || '#d8c8a8', chimney: o.chimney !== false });
      // kolize: střední pruh střechy (polovina výšky) – kulky nad hřebenem projdou jen tam, kde je vidět nebe
      if (alongX) api.collider((a + c) / 2, (b + d) / 2, c - a, span * 0.5, roofH * 0.5, y);
      else api.collider((a + c) / 2, (b + d) / 2, span * 0.5, d - b, roofH * 0.5, y);
    },
    // Závěsná lampa v interiéru (+ bodové světlo z poolu).
    hanglamp(x, y, z, color = 0xffc27a, intensity = 16, dist = 11) { DECOR.push({ k: 'hanglamp', x, y, z, color, intensity, dist }); },
    garland(x1, y1, z1, x2, y2, z2, sag = 0.5) { DECOR.push({ k: 'garland', a: [x1, y1, z1], b: [x2, y2, z2], sag }); },

    // 10 míst v mřížce 5×2; řady jdou od středu mapy pryč.
    spawn(team, cx, cz, yaw) {
      const dir = cz < 0 ? -1 : 1;
      const out = [];
      for (let row = 0; row < 2; row++) {
        for (let i = 0; i < 5; i++) out.push({ x: cx - 6 + i * 3, z: cz + row * 3 * dir, yaw });
      }
      SPAWNS[team] = out;
      BUY_ZONES[team] = { x: cx, z: cz + 1.5 * dir, r: 14 };
    },
  };
  return api;
}

export function loadMap(id) {
  const m = MAPS[id] || MAPS[DEFAULT_MAP];
  BOXES.length = 0;
  DECOR.length = 0;
  ICE.length = 0;
  for (const o of [SITES, SPAWNS, BUY_ZONES]) for (const k of Object.keys(o)) delete o[k];
  m.build(makeApi());
  WORLD.half = m.half;
  WORLD.id = m.id;
  WORLD.name = m.name;
  WORLD.theme = m.theme;
  return m;
}

loadMap(DEFAULT_MAP);
