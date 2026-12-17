// Registr map. Aktivní mapa se nahraje do sdílených polí BOXES, DECOR, ICE…
// (pole se mění na místě, takže importy v ostatních modulech zůstávají platné).
import vesnice from './maps/vesnice.js';
import dilna from './maps/dilna.js';
import jezero from './maps/jezero.js';

export const MAPS = { vesnice, dilna, jezero };
export const MAP_IDS = Object.keys(MAPS);
export const DEFAULT_MAP = 'vesnice';

export const WORLD = { half: 48, id: null, name: '', theme: null };
export const BOXES = [];
export const DECOR = [];
export const ICE = [];
export const SITES = {};
export const SPAWNS = {};
export const BUY_ZONES = {};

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
    sleigh(x, z, rot = 0) {
      DECOR.push({ k: 'sleigh', x, z, rot });
      const along = Math.abs(Math.sin(rot)) > 0.5;
      api.collider(x, z, along ? 5 : 2.4, along ? 2.4 : 5, 1.6);
    },
    tank(x, z, r, h) {
      DECOR.push({ k: 'tank', x, z, r, h });
      api.collider(x, z, r * 1.8, r * 1.8, h);
    },
    container(cx, cz, w, d, color = '#2f7dd2') { return api.box(cx, cz, w, d, 2.6, 'container', 0, { color }); },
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
