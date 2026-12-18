// Stavba 3D světa: noční zasněžená mapa s vánoční výzdobou.
// Statické objekty se slučují podle materiálu (mergeGeometries), drobnosti jsou instancované.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { BOXES, DECOR, ICE, SITES, WORLD } from '/shared/map.js';

// ================================================================== pomocné funkce
function mulberry32(a) {
  return function rnd() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function hash2(ix, iz) {
  let h = Math.imul(ix | 0, 374761393) + Math.imul(iz | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise2(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  let fx = x - ix, fz = z - iz;
  fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}
function fbm2(x, z, oct = 3) {
  let s = 0, a = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) { s += vnoise2(x * f, z * f) * a; n += a; a *= 0.5; f *= 2.03; }
  return s / n;
}
const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

function mkCanvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

// ================================================================== DOT_TEX (vzniká hned při importu)
function makeDotTex() {
  const c = mkCanvas(64);
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.25, 'rgba(255,255,255,0.75)');
  grd.addColorStop(0.6, 'rgba(255,255,255,0.18)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export const DOT_TEX = { tex: makeDotTex() };

// ================================================================== nastavení kvality
const QUALITY = {
  low: { tex: 256, normal: false, std: false, shadows: false, shadowMap: 0, lights: 3, snow: 1300, stars: 900, forest: 120, env: false, icicles: 0.35, segs: 0.6 },
  medium: { tex: 512, normal: true, std: true, shadows: true, shadowMap: 1024, lights: 6, snow: 2800, stars: 1600, forest: 220, env: true, icicles: 0.7, segs: 0.85 },
  high: { tex: 512, normal: true, std: true, shadows: true, shadowMap: 2048, lights: 8, snow: 4500, stars: 2400, forest: 320, env: true, icicles: 1, segs: 1 },
};

// rozměr jednoho opakování textury v metrech
const TILE = {
  snow: 5, snowPacked: 2.2, brick: 2, stone: 3, plaster: 3, clapboard: 2.4, planks: 2, fence: 2.4, roof: 2,
  concrete: 8, rock: 2.5, corrugated: 2, ice: 7, bark: 1.6, metal: 2, rubber: 1.5, concreteW: 4,
  sand: 6, sandstone: 3, straw: 1.5,
};

// ================================================================== procedurální textury
function tileNoise(S, period, rnd) {
  const g = new Float32Array(period * period);
  for (let i = 0; i < g.length; i++) g[i] = rnd();
  const out = new Float32Array(S * S);
  const sc = period / S;
  for (let y = 0; y < S; y++) {
    const fy = y * sc, iy = Math.floor(fy);
    let ty = fy - iy; ty = ty * ty * (3 - 2 * ty);
    const y0 = (iy % period) * period, y1 = ((iy + 1) % period) * period;
    for (let x = 0; x < S; x++) {
      const fx = x * sc, ix = Math.floor(fx);
      let tx = fx - ix; tx = tx * tx * (3 - 2 * tx);
      const x0 = ix % period, x1 = (ix + 1) % period;
      const a = g[y0 + x0], b = g[y0 + x1], c = g[y1 + x0], d = g[y1 + x1];
      out[y * S + x] = a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
    }
  }
  return out;
}
function fbmField(S, base, oct, rnd) {
  const out = new Float32Array(S * S);
  let amp = 0.5, tot = 0;
  for (let o = 0; o < oct; o++) {
    const p = Math.min(S, base << o);
    const n = tileNoise(S, p, rnd);
    for (let i = 0; i < out.length; i++) out[i] += n[i] * amp;
    tot += amp; amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  // roztažení kontrastu do 0..1
  let mn = 1, mx = 0;
  for (let i = 0; i < out.length; i++) { if (out[i] < mn) mn = out[i]; if (out[i] > mx) mx = out[i]; }
  const k = 1 / Math.max(1e-4, mx - mn);
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - mn) * k;
  return out;
}

// vyplní canvas po pixelech; fn(i, x, y, out) zapíše rgb 0..1 do out
function pixelCanvas(S, fn, H = S) {
  const c = mkCanvas(S, H);
  const g = c.getContext('2d');
  const img = g.createImageData(S, H);
  const d = img.data, o = [0, 0, 0];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < S; x++) {
      const i = y * S + x;
      fn(i, x, y, o);
      const k = i * 4;
      d[k] = Math.max(0, Math.min(255, o[0] * 255));
      d[k + 1] = Math.max(0, Math.min(255, o[1] * 255));
      d[k + 2] = Math.max(0, Math.min(255, o[2] * 255));
      d[k + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}
// vynásobí barvy šumem
function noiseOverlay(c, field, amp, alphaKeep = false) {
  const S = c.width, g = c.getContext('2d');
  const img = g.getImageData(0, 0, S, c.height);
  const d = img.data;
  for (let i = 0; i < S * c.height; i++) {
    const m = 1 + (field[i % field.length] - 0.5) * amp;
    d[i * 4] *= m; d[i * 4 + 1] *= m; d[i * 4 + 2] *= m;
    if (!alphaKeep) d[i * 4 + 3] = d[i * 4 + 3];
  }
  g.putImageData(img, 0, 0);
}
function addHeightNoise(c, field, amp) {
  const S = c.width, g = c.getContext('2d');
  const img = g.getImageData(0, 0, S, c.height);
  const d = img.data;
  for (let i = 0; i < S * c.height; i++) {
    const v = d[i * 4] + (field[i % field.length] - 0.5) * amp * 255;
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v;
  }
  g.putImageData(img, 0, 0);
}
function grayCanvas(S, fn, H = S) {
  return pixelCanvas(S, (i, x, y, o) => { o[0] = o[1] = o[2] = fn(i, x, y); }, H);
}
// výšková mapa -> normálová mapa (tangentní prostor, OpenGL konvence)
function heightToNormal(hc, strength, blur = 0) {
  const W = hc.width, H = hc.height;
  const src = hc.getContext('2d').getImageData(0, 0, W, H).data;
  let h = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) h[i] = src[i * 4] / 255;
  for (let p = 0; p < blur; p++) {
    const t = new Float32Array(W * H);
    for (let y = 0; y < H; y++) {
      const ym = ((y - 1 + H) % H) * W, y0 = y * W, yp = ((y + 1) % H) * W;
      for (let x = 0; x < W; x++) {
        const xm = (x - 1 + W) % W, xp = (x + 1) % W;
        t[y0 + x] = (h[ym + xm] + h[ym + x] + h[ym + xp] + h[y0 + xm] + h[y0 + x] + h[y0 + xp] + h[yp + xm] + h[yp + x] + h[yp + xp]) / 9;
      }
    }
    h = t;
  }
  const c = mkCanvas(W, H);
  const g = c.getContext('2d');
  const img = g.createImageData(W, H);
  const d = img.data;
  const s = strength * (W / 256);
  for (let y = 0; y < H; y++) {
    const ym = ((y - 1 + H) % H) * W, yp = ((y + 1) % H) * W;
    for (let x = 0; x < W; x++) {
      const xm = (x - 1 + W) % W, xp = (x + 1) % W;
      const dx = (h[y * W + xm] - h[y * W + xp]) * s;
      const dy = (h[yp + x] - h[ym + x]) * s;
      const l = Math.hypot(dx, dy, 1);
      const k = (y * W + x) * 4;
      d[k] = (dx / l * 0.5 + 0.5) * 255;
      d[k + 1] = (dy / l * 0.5 + 0.5) * 255;
      d[k + 2] = (1 / l * 0.5 + 0.5) * 255;
      d[k + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}
function rotateCanvas(c) {
  const r = mkCanvas(c.height, c.width);
  const g = r.getContext('2d');
  g.translate(r.width / 2, r.height / 2);
  g.rotate(Math.PI / 2);
  g.drawImage(c, -c.width / 2, -c.height / 2);
  return r;
}
const hsl = (h, s, l) => `hsl(${h},${s}%,${l}%)`;

// generátory: vrací { c: barevný canvas, h: výškový canvas | null, ns: síla normály, blur }
const GEN = {
  snow(S, N, rnd) {
    const lo = N('lo'), mid = N('mid'), hi = N('hi');
    const c = pixelCanvas(S, (i, x, y, o) => {
      const n = lo[i] * 0.5 + mid[i] * 0.3 + hi[i] * 0.2;
      const v = 0.9 + (n - 0.5) * 0.14;
      o[0] = v * 0.94; o[1] = v * 0.97; o[2] = v;
    });
    const g = c.getContext('2d');
    for (let i = 0; i < S * S * 0.0015; i++) {
      g.fillStyle = `rgba(255,255,255,${0.5 + rnd() * 0.5})`;
      g.fillRect(Math.floor(rnd() * S), Math.floor(rnd() * S), 1, 1);
    }
    const h = grayCanvas(S, (i) => lo[i] * 0.45 + mid[i] * 0.35 + hi[i] * 0.2);
    return { c, h, ns: 2.2 };
  },
  snowPacked(S, N) {
    const lo = N('lo'), mid = N('mid'), hi = N('hi');
    const c = pixelCanvas(S, (i, x, y, o) => {
      const n = lo[i] * 0.4 + mid[i] * 0.35 + hi[i] * 0.25;
      const v = 0.84 + (n - 0.5) * 0.2 + Math.sin(y / S * Math.PI * 14 + lo[i] * 4) * 0.015;
      o[0] = v * 0.93; o[1] = v * 0.96; o[2] = v;
    });
    const h = grayCanvas(S, (i, x, y) => mid[i] * 0.5 + hi[i] * 0.35 + Math.sin(y / S * Math.PI * 14 + lo[i] * 4) * 0.08 + 0.1);
    return { c, h, ns: 3 };
  },
  plaster(S, N, rnd) {
    const lo = N('lo'), mid = N('mid'), hi = N('hi'), big = N('big');
    const c = pixelCanvas(S, (i, x, y, o) => {
      const v = 0.86 + (mid[i] - 0.5) * 0.08 + (hi[i] - 0.5) * 0.06 - smooth(0.55, 0.9, big[i]) * 0.1;
      o[0] = v; o[1] = v * 0.985; o[2] = v * 0.96;
    });
    const g = c.getContext('2d');
    g.strokeStyle = 'rgba(60,50,40,0.18)'; g.lineWidth = 1;
    for (let k = 0; k < 6; k++) {
      let x = rnd() * S, y = rnd() * S;
      g.beginPath(); g.moveTo(x, y);
      for (let j = 0; j < 8; j++) { x += (rnd() - 0.5) * S * 0.06; y += rnd() * S * 0.04; g.lineTo(x, y); }
      g.stroke();
    }
    const h = grayCanvas(S, (i) => hi[i] * 0.5 + mid[i] * 0.3 + lo[i] * 0.2);
    return { c, h, ns: 1.6 };
  },
  brick(S, N, rnd) {
    const c = mkCanvas(S), g = c.getContext('2d');
    const hc = mkCanvas(S), hg = hc.getContext('2d');
    g.fillStyle = '#8e877e'; g.fillRect(0, 0, S, S);
    hg.fillStyle = '#383838'; hg.fillRect(0, 0, S, S);
    const rows = 24, cols = 8, rh = S / rows, cw = S / cols, m = Math.max(1, S / 200);
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * cw / 2;
      for (let k = -1; k <= cols; k++) {
        const x = k * cw + off;
        const l = 26 + rnd() * 14, sat = 40 + rnd() * 20, hue = 4 + rnd() * 14;
        g.fillStyle = hsl(hue, sat, l);
        g.fillRect(x + m, r * rh + m, cw - 2 * m, rh - 2 * m);
        if (rnd() < 0.25) { g.fillStyle = `rgba(20,10,5,${rnd() * 0.25})`; g.fillRect(x + m, r * rh + m, cw - 2 * m, rh - 2 * m); }
        const hv = 190 + rnd() * 50;
        hg.fillStyle = `rgb(${hv},${hv},${hv})`;
        hg.fillRect(x + m * 1.5, r * rh + m * 1.5, cw - 3 * m, rh - 3 * m);
      }
    }
    noiseOverlay(c, N('hi'), 0.45);
    noiseOverlay(c, N('lo'), 0.25);
    addHeightNoise(hc, N('hi'), 0.25);
    return { c, h: hc, ns: 3.2, blur: 1 };
  },
  // písek (pouštní městečko): jemné zvlnění a zrnka
  sand(S, N, rnd) {
    const lo = N('lo'), mid = N('mid'), hi = N('hi');
    const c = pixelCanvas(S, (i, x, y, o) => {
      const rip = Math.sin((x * 0.9 + y * 0.35) / S * Math.PI * 18 + lo[i] * 6) * 0.025;
      const v = 0.86 + (lo[i] - 0.5) * 0.1 + (mid[i] - 0.5) * 0.06 + (hi[i] - 0.5) * 0.1 + rip;
      o[0] = v; o[1] = v * 0.9; o[2] = v * 0.72;
    });
    const g = c.getContext('2d');
    for (let i = 0; i < S * S * 0.004; i++) {
      const l = rnd() < 0.5 ? 0.25 : 0.95;
      g.fillStyle = `rgba(${Math.round(120 * l + 60)},${Math.round(100 * l + 50)},${Math.round(70 * l + 30)},${0.4 + rnd() * 0.4})`;
      g.fillRect(Math.floor(rnd() * S), Math.floor(rnd() * S), 1, 1);
    }
    const h = grayCanvas(S, (i, x, y) => lo[i] * 0.3 + mid[i] * 0.2 + hi[i] * 0.3 + Math.sin((x * 0.9 + y * 0.35) / S * Math.PI * 18 + lo[i] * 6) * 0.1 + 0.1);
    return { c, h, ns: 1.4 };
  },
  // pískovec: kvádříkové zdivo ve vodorovných řadách, teplé odstíny, ohlazené hrany
  sandstone(S, N, rnd) {
    const c = mkCanvas(S), g = c.getContext('2d');
    const hc = mkCanvas(S), hg = hc.getContext('2d');
    g.fillStyle = '#a8936e'; g.fillRect(0, 0, S, S);
    hg.fillStyle = '#303030'; hg.fillRect(0, 0, S, S);
    const rows = 6, rh = S / rows, m = Math.max(1, S / 220);
    for (let r = 0; r < rows; r++) {
      let x = -rnd() * S * 0.3;
      while (x < S) {
        const bw = S * (0.22 + rnd() * 0.2);
        const l = 74 + rnd() * 12, hue = 32 + rnd() * 10, sat = 28 + rnd() * 18;
        for (const ox of [0, -S, S]) {
          g.fillStyle = hsl(hue, sat, l);
          g.fillRect(x + m + ox, r * rh + m, bw - 2 * m, rh - 2 * m);
          const hv = 190 + rnd() * 40;
          hg.fillStyle = `rgb(${hv},${hv},${hv})`;
          hg.fillRect(x + m * 2.5 + ox, r * rh + m * 2.5, bw - 5 * m, rh - 5 * m);
        }
        x += bw;
      }
    }
    noiseOverlay(c, N('mid'), 0.3);
    noiseOverlay(c, N('hi'), 0.3);
    addHeightNoise(hc, N('hi'), 0.3);
    return { c, h: hc, ns: 2.6, blur: 2 };
  },
  // sláma (balíky sena, jesle)
  straw(S, N, rnd) {
    const c = mkCanvas(S), g = c.getContext('2d');
    g.fillStyle = '#c8a850'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < S * 3; i++) {
      const x = rnd() * S, y = rnd() * S, l = 4 + rnd() * S * 0.08, a = (rnd() - 0.5) * 0.5;
      g.strokeStyle = hsl(40 + rnd() * 12, 50 + rnd() * 25, 38 + rnd() * 34);
      g.lineWidth = 0.6 + rnd() * 1.2;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
    const h = grayCanvas(S, (i) => N('hi')[i] * 0.7 + 0.15);
    return { c, h, ns: 2.5 };
  },
  stone(S, N, rnd) {
    const c = mkCanvas(S), g = c.getContext('2d');
    const hc = mkCanvas(S), hg = hc.getContext('2d');
    g.fillStyle = '#3e3d3b'; g.fillRect(0, 0, S, S);
    hg.fillStyle = '#202020'; hg.fillRect(0, 0, S, S);
    const rows = 7, rh = S / rows, m = Math.max(1.5, S / 160);
    for (let r = 0; r < rows; r++) {
      let x = -rnd() * S * 0.2;
      while (x < S) {
        const bw = S * (0.12 + rnd() * 0.16);
        const l = 40 + rnd() * 20, hue = 30 + rnd() * 190, sat = 4 + rnd() * 8;
        for (const ox of [0, -S, S]) {
          g.fillStyle = hsl(hue, sat, l);
          g.fillRect(x + m + ox, r * rh + m, bw - 2 * m, rh - 2 * m);
          const hv = 170 + rnd() * 60;
          hg.fillStyle = `rgb(${hv},${hv},${hv})`;
          hg.fillRect(x + m * 2 + ox, r * rh + m * 2, bw - 4 * m, rh - 4 * m);
        }
        x += bw;
      }
    }
    noiseOverlay(c, N('mid'), 0.5);
    noiseOverlay(c, N('hi'), 0.35);
    addHeightNoise(hc, N('mid'), 0.35);
    return { c, h: hc, ns: 3.5, blur: 2 };
  },
  clapboard(S, N) {
    const mid = N('mid'), hi = N('hi');
    const rows = 12, rh = S / rows;
    const col = new Float32Array(S);
    for (let x = 0; x < S; x++) col[x] = hi[x];
    const c = pixelCanvas(S, (i, x, y, o) => {
      const t = (y % rh) / rh;
      let v = 0.9 - t * 0.12;
      if (t > 0.9) v = 0.5;
      v *= 1 + (mid[(y * S + ((x * 4) % S))] - 0.5) * 0.1 + (hi[i] - 0.5) * 0.08;
      o[0] = v; o[1] = v * 0.98; o[2] = v * 0.95;
    });
    const h = grayCanvas(S, (i, x, y) => {
      const t = (y % rh) / rh;
      return t > 0.9 ? 0.1 : 0.3 + t * 0.6;
    });
    return { c, h, ns: 3, blur: 1 };
  },
  planks(S, N, rnd) {
    const c = mkCanvas(S), g = c.getContext('2d');
    const hc = mkCanvas(S), hg = hc.getContext('2d');
    const rows = 8, rh = S / rows, gap = Math.max(1, S / 180);
    g.fillStyle = '#1e140c'; g.fillRect(0, 0, S, S);
    hg.fillStyle = '#101010'; hg.fillRect(0, 0, S, S);
    for (let r = 0; r < rows; r++) {
      const joints = [0, S * (0.3 + rnd() * 0.5)];
      if (rnd() < 0.5) joints.pop();
      const ends = [...joints, S];
      for (let j = 0; j < joints.length; j++) {
        const x0 = joints[j] + gap, x1 = ends[j + 1] - gap;
        const l = 30 + rnd() * 14, hue = 24 + rnd() * 10, sat = 30 + rnd() * 18;
        g.fillStyle = hsl(hue, sat, l);
        g.fillRect(x0, r * rh + gap, x1 - x0, rh - 2 * gap);
        // léta dřeva
        for (let k = 0; k < 10; k++) {
          g.strokeStyle = `rgba(${rnd() < 0.5 ? '40,22,10' : '220,180,130'},${0.05 + rnd() * 0.12})`;
          g.lineWidth = 0.5 + rnd() * 1.2;
          const yy = r * rh + gap + rnd() * (rh - 2 * gap);
          g.beginPath(); g.moveTo(x0, yy);
          g.bezierCurveTo(x0 + (x1 - x0) * 0.3, yy + (rnd() - 0.5) * rh * 0.3, x0 + (x1 - x0) * 0.7, yy + (rnd() - 0.5) * rh * 0.3, x1, yy);
          g.stroke();
        }
        g.fillStyle = 'rgba(30,30,30,0.7)';
        for (const nx of [x0 + rh * 0.25, x1 - rh * 0.25]) {
          g.fillRect(nx, r * rh + rh * 0.3, gap * 1.5, gap * 1.5);
          g.fillRect(nx, r * rh + rh * 0.65, gap * 1.5, gap * 1.5);
        }
        const hv = 180 + rnd() * 50;
        hg.fillStyle = `rgb(${hv},${hv},${hv})`;
        hg.fillRect(x0, r * rh + gap, x1 - x0, rh - 2 * gap);
      }
    }
    noiseOverlay(c, N('hi'), 0.3);
    addHeightNoise(hc, N('hi'), 0.2);
    return { c, h: hc, ns: 3, blur: 1 };
  },
  fence(S, N, rnd) {
    const p = GEN.planks(S, N, rnd);
    return { c: rotateCanvas(p.c), h: rotateCanvas(p.h), ns: p.ns, blur: p.blur };
  },
  crate(S, N, rnd) {
    const c = mkCanvas(S), g = c.getContext('2d');
    const hc = mkCanvas(S), hg = hc.getContext('2d');
    g.fillStyle = '#3a2814'; g.fillRect(0, 0, S, S);
    hg.fillStyle = '#101010'; hg.fillRect(0, 0, S, S);
    const gap = S / 128;
    for (let r = 0; r < 5; r++) {
      g.fillStyle = hsl(32 + rnd() * 6, 45, 50 + rnd() * 10);
      g.fillRect(0, r * S / 5 + gap, S, S / 5 - 2 * gap);
      hg.fillStyle = '#909090'; hg.fillRect(0, r * S / 5 + gap, S, S / 5 - 2 * gap);
    }
    const f = S * 0.11;
    g.fillStyle = '#9a6a38'; hg.fillStyle = '#e0e0e0';
    for (const [x, y, w, h] of [[0, 0, S, f], [0, S - f, S, f], [0, 0, f, S], [S - f, 0, f, S]]) {
      g.fillRect(x, y, w, h); hg.fillRect(x, y, w, h);
    }
    g.strokeStyle = 'rgba(20,10,0,0.6)'; g.lineWidth = gap * 1.5;
    g.strokeRect(f, f, S - 2 * f, S - 2 * f);
    g.fillStyle = 'rgba(30,30,30,0.8)';
    for (const x of [f / 2, S - f / 2]) for (const y of [f / 2, S - f / 2]) { g.beginPath(); g.arc(x, y, gap * 1.6, 0, 7); g.fill(); }
    g.save();
    g.font = `bold ${Math.round(S * 0.13)}px sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(150,25,20,0.75)';
    g.fillText('HRAČKY', S / 2, S * 0.47);
    g.font = `bold ${Math.round(S * 0.07)}px sans-serif`;
    g.fillText('❄ S.N.P. ❄', S / 2, S * 0.62);
    g.restore();
    noiseOverlay(c, N('hi'), 0.3);
    noiseOverlay(c, N('mid'), 0.2);
    return { c, h: hc, ns: 3, blur: 1 };
  },
  roof(S, N, rnd) {
    const c = mkCanvas(S), g = c.getContext('2d');
    const hc = mkCanvas(S), hg = hc.getContext('2d');
    g.fillStyle = '#303030'; g.fillRect(0, 0, S, S);
    hg.fillStyle = '#000'; hg.fillRect(0, 0, S, S);
    const rows = 10, rh = S / rows, cols = 8, cw = S / cols;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * cw / 2;
      for (let k = -1; k <= cols; k++) {
        const x = k * cw + off, y = r * rh;
        const v = 150 + rnd() * 60;
        const grd = g.createLinearGradient(0, y, 0, y + rh * 1.2);
        grd.addColorStop(0, `rgb(${v * 0.75},${v * 0.75},${v * 0.75})`);
        grd.addColorStop(1, `rgb(${v},${v},${v})`);
        g.fillStyle = grd;
        g.beginPath();
        g.moveTo(x + 1, y); g.lineTo(x + cw - 1, y); g.lineTo(x + cw - 1, y + rh * 0.8);
        g.quadraticCurveTo(x + cw / 2, y + rh * 1.25, x + 1, y + rh * 0.8); g.closePath(); g.fill();
        const hgrd = hg.createLinearGradient(0, y, 0, y + rh);
        hgrd.addColorStop(0, '#404040'); hgrd.addColorStop(1, '#e0e0e0');
        hg.fillStyle = hgrd;
        hg.beginPath();
        hg.moveTo(x + 1, y); hg.lineTo(x + cw - 1, y); hg.lineTo(x + cw - 1, y + rh * 0.8);
        hg.quadraticCurveTo(x + cw / 2, y + rh * 1.25, x + 1, y + rh * 0.8); hg.closePath(); hg.fill();
      }
    }
    noiseOverlay(c, N('hi'), 0.3);
    return { c, h: hc, ns: 3, blur: 1 };
  },
  concrete(S, N, rnd, snowy = 1) {
    const lo = N('lo'), mid = N('mid'), hi = N('hi'), big = N('big');
    const half = S / 2, jw = Math.max(1, S / 256);
    const snowAt = (i) => snowy * smooth(0.5, 0.62, big[i] * 0.7 + lo[i] * 0.3);
    const c = pixelCanvas(S, (i, x, y, o) => {
      let v = 0.42 + (mid[i] - 0.5) * 0.12 + (hi[i] - 0.5) * 0.1 - smooth(0.7, 0.95, lo[i]) * 0.12;
      const joint = (x % half) < jw || (y % half) < jw;
      if (joint) v *= 0.45;
      let r = v, gg = v * 1.0, b = v * 1.03;
      const s = Math.max(snowAt(i), joint ? snowy * 0.35 * smooth(0.3, 0.6, lo[i]) : 0);
      r = r + (0.86 - r) * s; gg = gg + (0.9 - gg) * s; b = b + (0.95 - b) * s;
      o[0] = r; o[1] = gg; o[2] = b;
    });
    const g = c.getContext('2d');
    g.strokeStyle = 'rgba(20,20,20,0.35)'; g.lineWidth = 1;
    for (let k = 0; k < 10; k++) {
      let x = rnd() * S, y = rnd() * S;
      g.beginPath(); g.moveTo(x, y);
      for (let j = 0; j < 10; j++) { x += (rnd() - 0.5) * S * 0.08; y += (rnd() - 0.5) * S * 0.08; g.lineTo(x, y); }
      g.stroke();
    }
    const h = grayCanvas(S, (i, x, y) => {
      const joint = (x % half) < jw * 2 || (y % half) < jw * 2;
      return 0.35 + hi[i] * 0.15 + snowAt(i) * 0.4 - (joint ? 0.25 : 0);
    });
    return { c, h, ns: 2.5, blur: 1 };
  },
  // čistý beton bez sněhu (interiéry, stropy, zdi)
  concreteIn(S, N, rnd) { return GEN.concrete(S, N, rnd, 0); },
  rock(S, N, rnd) {
    const lo = N('lo'), mid = N('mid'), hi = N('hi');
    const c = pixelCanvas(S, (i, x, y, o) => {
      const n = lo[i] * 0.45 + mid[i] * 0.35 + hi[i] * 0.2;
      const v = 0.26 + n * 0.32;
      const lich = smooth(0.72, 0.8, mid[i]) * 0.5;
      o[0] = v * 1.02; o[1] = v * (1 + lich * 0.15); o[2] = v * 0.98;
    });
    const g = c.getContext('2d');
    g.strokeStyle = 'rgba(10,10,10,0.45)';
    for (let k = 0; k < 14; k++) {
      g.lineWidth = 0.5 + rnd() * 1.5;
      let x = rnd() * S, y = rnd() * S;
      g.beginPath(); g.moveTo(x, y);
      for (let j = 0; j < 6; j++) { x += (rnd() - 0.5) * S * 0.12; y += (rnd() - 0.5) * S * 0.12; g.lineTo(x, y); }
      g.stroke();
    }
    const h = grayCanvas(S, (i) => lo[i] * 0.5 + mid[i] * 0.3 + hi[i] * 0.2);
    return { c, h, ns: 4 };
  },
  corrugated(S, N, rnd) {
    const mid = N('mid'), hi = N('hi');
    const ridges = 10;
    const c = pixelCanvas(S, (i, x, y, o) => {
      const s = Math.sin(x / S * Math.PI * 2 * ridges);
      const v = 0.78 + s * 0.08 + (hi[i] - 0.5) * 0.06;
      o[0] = v; o[1] = v; o[2] = v;
    });
    const g = c.getContext('2d');
    for (let k = 0; k < 18; k++) {
      const x = rnd() * S, w = 1 + rnd() * S / 60, len = S * (0.1 + rnd() * 0.5), y = rnd() * S;
      const grd = g.createLinearGradient(0, y, 0, y + len);
      grd.addColorStop(0, 'rgba(110,55,20,0.45)'); grd.addColorStop(1, 'rgba(110,55,20,0)');
      g.fillStyle = grd; g.fillRect(x, y, w, len);
    }
    noiseOverlay(c, mid, 0.15);
    const h = grayCanvas(S, (i, x) => 0.5 + 0.5 * Math.sin(x / S * Math.PI * 2 * ridges));
    return { c, h, ns: 4, blur: 1 };
  },
  grate(S) {
    const c = mkCanvas(S), g = c.getContext('2d');
    const hc = mkCanvas(S), hg = hc.getContext('2d');
    const n = 12, cell = S / n, bar = Math.max(2, cell * 0.22);
    g.clearRect(0, 0, S, S);
    hg.fillStyle = '#000'; hg.fillRect(0, 0, S, S);
    g.fillStyle = '#6b7178'; hg.fillStyle = '#fff';
    for (let k = 0; k < n; k++) {
      g.fillRect(k * cell, 0, bar, S); g.fillRect(0, k * cell, S, bar);
      hg.fillRect(k * cell, 0, bar, S); hg.fillRect(0, k * cell, S, bar);
    }
    return { c, h: hc, ns: 3 };
  },
  rubber(S, N) {
    const hi = N('hi');
    const c = pixelCanvas(S, (i, x, y, o) => {
      const r = (y % (S / 16)) < S / 64 ? 0.06 : 0.11;
      const v = r + (hi[i] - 0.5) * 0.03;
      o[0] = v; o[1] = v; o[2] = v * 1.05;
    });
    const h = grayCanvas(S, (i, x, y) => ((y % (S / 16)) < S / 64 ? 0.8 : 0.3));
    return { c, h, ns: 3, blur: 1 };
  },
  ice(S, N, rnd) {
    const big = N('big'), lo = N('lo'), hi = N('hi');
    const c = pixelCanvas(S, (i, x, y, o) => {
      const v = 0.62 + big[i] * 0.25 + (lo[i] - 0.5) * 0.12;
      o[0] = v * 0.82; o[1] = v * 0.93; o[2] = v;
    });
    const hc = grayCanvas(S, (i) => 0.6 + (hi[i] - 0.5) * 0.06);
    const g = c.getContext('2d'), hg = hc.getContext('2d');
    // škrábance od bruslí
    for (let k = 0; k < 260; k++) {
      const x = rnd() * S, y = rnd() * S, r = S * (0.1 + rnd() * 0.6), a0 = rnd() * 7, da = (0.1 + rnd() * 0.4) * (rnd() < 0.5 ? 1 : -1);
      g.strokeStyle = `rgba(255,255,255,${0.06 + rnd() * 0.18})`; g.lineWidth = 0.5 + rnd();
      g.beginPath(); g.arc(x, y, r, a0, a0 + da, da < 0); g.stroke();
      hg.strokeStyle = 'rgba(0,0,0,0.5)'; hg.lineWidth = 1;
      hg.beginPath(); hg.arc(x, y, r, a0, a0 + da, da < 0); hg.stroke();
    }
    // praskliny
    for (let k = 0; k < 7; k++) {
      let x = rnd() * S, y = rnd() * S, ang = rnd() * 7;
      g.strokeStyle = 'rgba(235,250,255,0.55)'; g.lineWidth = 1.2;
      hg.strokeStyle = 'rgba(0,0,0,0.8)'; hg.lineWidth = 1.5;
      g.beginPath(); g.moveTo(x, y); hg.beginPath(); hg.moveTo(x, y);
      for (let j = 0; j < 12; j++) {
        ang += (rnd() - 0.5) * 1.2;
        x += Math.cos(ang) * S * 0.03; y += Math.sin(ang) * S * 0.03;
        g.lineTo(x, y); hg.lineTo(x, y);
      }
      g.stroke(); hg.stroke();
    }
    // bublinky
    for (let k = 0; k < 120; k++) {
      g.fillStyle = `rgba(255,255,255,${0.2 + rnd() * 0.4})`;
      g.beginPath(); g.arc(rnd() * S, rnd() * S, 0.5 + rnd() * 1.6, 0, 7); g.fill();
    }
    return { c, h: hc, ns: 1.5 };
  },
  needles(S, N, rnd) {
    const c = mkCanvas(S), g = c.getContext('2d');
    const hc = mkCanvas(S), hg = hc.getContext('2d');
    g.fillStyle = '#0b2414'; g.fillRect(0, 0, S, S);
    hg.fillStyle = '#202020'; hg.fillRect(0, 0, S, S);
    const n = Math.round(S * S / 40), len = S / 26;
    for (let k = 0; k < n; k++) {
      const x = rnd() * S, y = rnd() * S;
      const a = Math.PI / 2 + (rnd() - 0.5) * 1.4;
      const l = len * (0.6 + rnd() * 0.8);
      const light = 12 + rnd() * 26;
      g.strokeStyle = hsl(118 + rnd() * 34, 32 + rnd() * 25, light);
      g.lineWidth = 0.8 + rnd() * 1.2;
      const x2 = x + Math.cos(a) * l, y2 = y + Math.sin(a) * l;
      for (const ox of [0, -S, S]) for (const oy of [0, -S, S]) {
        if (x + ox < -len || x + ox > S + len || y + oy < -len || y + oy > S + len) continue;
        g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x2 + ox, y2 + oy); g.stroke();
        hg.strokeStyle = `rgb(${120 + light * 4},${120 + light * 4},${120 + light * 4})`;
        hg.lineWidth = 1.2;
        hg.beginPath(); hg.moveTo(x + ox, y + oy); hg.lineTo(x2 + ox, y2 + oy); hg.stroke();
      }
    }
    // poprašek sněhu
    for (let k = 0; k < S * 0.6; k++) {
      g.fillStyle = `rgba(235,242,255,${0.3 + rnd() * 0.5})`;
      g.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 2, 1);
    }
    return { c, h: hc, ns: 3 };
  },
  giftPaper(S, N, rnd) {
    const c = mkCanvas(S), g = c.getContext('2d');
    g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, S, S);
    g.strokeStyle = 'rgba(0,0,0,0.07)'; g.lineWidth = S / 40;
    for (let k = -S; k < 2 * S; k += S / 6) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + S, S); g.stroke(); }
    const star = (x, y, r) => {
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r;
        g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      g.closePath(); g.fill();
    };
    g.fillStyle = 'rgba(255,255,255,0.9)';
    for (let k = 0; k < 16; k++) star(rnd() * S, rnd() * S, S * (0.025 + rnd() * 0.03));
    g.fillStyle = 'rgba(0,0,0,0.12)';
    for (let k = 0; k < 30; k++) { g.beginPath(); g.arc(rnd() * S, rnd() * S, S * 0.01, 0, 7); g.fill(); }
    noiseOverlay(c, N('hi'), 0.08);
    return { c, h: null };
  },
  candy(S) {
    const c = pixelCanvas(S, (i, x, y, o) => {
      const t = (((x + y) / S) * 3) % 1;
      const red = t < 0.38 || (t > 0.6 && t < 0.66);
      if (red) { o[0] = 0.8; o[1] = 0.04; o[2] = 0.08; } else { o[0] = 0.96; o[1] = 0.95; o[2] = 0.93; }
    });
    return { c, h: null };
  },
  bark(S, N, rnd) {
    const mid = N('mid'), hi = N('hi');
    const colN = new Float32Array(S);
    let v = 0;
    for (let x = 0; x < S; x++) { v = v * 0.8 + rnd() * 0.2; colN[x] = v; }
    for (let x = 0; x < 20; x++) colN[x] = colN[x] * (x / 20) + colN[S - 20 + x] * (1 - x / 20);
    const c = pixelCanvas(S, (i, x, y, o) => {
      const groove = Math.pow(Math.abs(Math.sin(x / S * Math.PI * 22 + mid[i] * 3)), 3);
      const vv = 0.55 + colN[x] * 0.35 - groove * 0.25 + (hi[i] - 0.5) * 0.12;
      o[0] = vv * 0.92; o[1] = vv * 0.82; o[2] = vv * 0.7;
    });
    const h = grayCanvas(S, (i, x) => 0.7 - Math.pow(Math.abs(Math.sin(x / S * Math.PI * 22 + mid[i] * 3)), 3) * 0.5 + hi[i] * 0.15);
    return { c, h, ns: 3 };
  },
  logEnd(S, N) {
    const lo = N('lo');
    const c = pixelCanvas(S, (i, x, y, o) => {
      const dx = x / S - 0.5, dy = y / S - 0.5;
      const r = Math.hypot(dx, dy) * 2;
      if (r > 0.86) { o[0] = 0.25; o[1] = 0.16; o[2] = 0.09; return; }
      const ring = 0.5 + 0.5 * Math.sin(r * 55 + lo[i] * 4);
      const v = 0.72 - ring * 0.12 - r * 0.08;
      o[0] = v * 1.05; o[1] = v * 0.82; o[2] = v * 0.55;
    });
    return { c, h: null };
  },
  metal(S, N) {
    const hi = N('hi'), mid = N('mid');
    const c = pixelCanvas(S, (i, x, y, o) => {
      const v = 0.82 + (hi[i] - 0.5) * 0.1 + (mid[i] - 0.5) * 0.1;
      o[0] = v; o[1] = v; o[2] = v;
    });
    const h = grayCanvas(S, (i) => hi[i] * 0.5 + 0.25);
    return { c, h, ns: 0.8 };
  },
};

// textury s motivem (nejsou dlaždicové)
const DGEN = {
  windowLit(S, rnd) {
    const W = S / 2, H = S / 2;
    const c = mkCanvas(W, H), g = c.getContext('2d');
    g.fillStyle = '#2a1a0e'; g.fillRect(0, 0, W, H);
    const f = W * 0.07;
    const grd = g.createRadialGradient(W / 2, H * 0.55, 4, W / 2, H * 0.55, W * 0.7);
    grd.addColorStop(0, '#fff1c4'); grd.addColorStop(0.5, '#ffc66a'); grd.addColorStop(1, '#e07a28');
    g.fillStyle = grd; g.fillRect(f, f, W - 2 * f, H - 2 * f);
    // záclony
    g.fillStyle = 'rgba(150,30,20,0.55)';
    g.beginPath(); g.moveTo(f, f); g.lineTo(f + W * 0.2, f); g.quadraticCurveTo(f + W * 0.08, H * 0.5, f + W * 0.12, H - f); g.lineTo(f, H - f); g.fill();
    g.beginPath(); g.moveTo(W - f, f); g.lineTo(W - f - W * 0.2, f); g.quadraticCurveTo(W - f - W * 0.08, H * 0.5, W - f - W * 0.12, H - f); g.lineTo(W - f, H - f); g.fill();
    // vánoční svícen (oblouk) na parapetu
    g.fillStyle = '#3a220f';
    g.beginPath(); g.ellipse(W / 2, H - f, W * 0.26, H * 0.2, 0, Math.PI, 0); g.lineTo(W / 2 + W * 0.26, H - f); g.fill();
    g.fillStyle = '#fff6d0';
    for (let i = 0; i < 7; i++) {
      const a = Math.PI + (i + 0.5) / 7 * Math.PI;
      g.beginPath(); g.arc(W / 2 + Math.cos(a) * W * 0.26, H - f + Math.sin(a) * H * 0.2 - 3, 2.5, 0, 7); g.fill();
    }
    // příčle
    g.fillStyle = '#2a1a0e';
    g.fillRect(W / 2 - f * 0.4, 0, f * 0.8, H); g.fillRect(0, H * 0.42 - f * 0.4, W, f * 0.8);
    return c;
  },
  windowDark(S, rnd) {
    const W = S / 2, H = S / 2;
    const c = mkCanvas(W, H), g = c.getContext('2d');
    g.fillStyle = '#d8d4cc'; g.fillRect(0, 0, W, H);
    const f = W * 0.07;
    const grd = g.createLinearGradient(0, 0, W, H);
    grd.addColorStop(0, '#2c3c5c'); grd.addColorStop(0.45, '#0c1426'); grd.addColorStop(0.55, '#24324e'); grd.addColorStop(1, '#070b16');
    g.fillStyle = grd; g.fillRect(f, f, W - 2 * f, H - 2 * f);
    g.fillStyle = '#d8d4cc';
    g.fillRect(W / 2 - f * 0.4, 0, f * 0.8, H); g.fillRect(0, H * 0.42 - f * 0.4, W, f * 0.8);
    return c;
  },
  door(S) {
    const W = S / 2, H = S;
    const c = mkCanvas(W, H), g = c.getContext('2d');
    g.fillStyle = '#4a2a14'; g.fillRect(0, 0, W, H);
    for (let x = 0; x < W; x += W / 6) { g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x, 0, 2, H); }
    g.strokeStyle = '#2a160a'; g.lineWidth = W * 0.04;
    g.strokeRect(W * 0.14, H * 0.1, W * 0.72, H * 0.35);
    g.strokeRect(W * 0.14, H * 0.55, W * 0.72, H * 0.35);
    g.strokeStyle = '#6a4024'; g.lineWidth = W * 0.015;
    g.strokeRect(W * 0.17, H * 0.115, W * 0.66, H * 0.32);
    g.strokeRect(W * 0.17, H * 0.565, W * 0.66, H * 0.32);
    g.fillStyle = '#d4a52a'; g.beginPath(); g.arc(W * 0.82, H * 0.52, W * 0.035, 0, 7); g.fill();
    g.fillStyle = '#1a0e06'; g.fillRect(0, 0, W, H * 0.015); g.fillRect(0, 0, W * 0.02, H); g.fillRect(W * 0.98, 0, W * 0.02, H);
    return c;
  },
  clock(S) {
    const W = S / 2;
    const c = mkCanvas(W), g = c.getContext('2d');
    const r = W / 2;
    g.fillStyle = '#f4ead0'; g.beginPath(); g.arc(r, r, r, 0, 7); g.fill();
    g.strokeStyle = '#1a1a1a'; g.lineWidth = W * 0.03; g.beginPath(); g.arc(r, r, r * 0.95, 0, 7); g.stroke();
    g.fillStyle = '#1a1a1a';
    g.font = `bold ${Math.round(W * 0.1)}px serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const num = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2 - Math.PI / 2;
      g.fillText(num[i], r + Math.cos(a) * r * 0.76, r + Math.sin(a) * r * 0.76);
    }
    g.lineCap = 'round';
    g.lineWidth = W * 0.035; g.beginPath(); g.moveTo(r, r); g.lineTo(r + r * 0.42 * Math.cos(-2.2), r + r * 0.42 * Math.sin(-2.2)); g.stroke();
    g.lineWidth = W * 0.022; g.beginPath(); g.moveTo(r, r); g.lineTo(r, r - r * 0.62); g.stroke();
    g.beginPath(); g.arc(r, r, W * 0.03, 0, 7); g.fill();
    return c;
  },
  stained(S, rnd) {
    const W = S / 2, H = S;
    const c = mkCanvas(W, H), g = c.getContext('2d');
    g.fillStyle = '#56544f'; g.fillRect(0, 0, W, H);
    const arch = () => {
      g.beginPath();
      g.moveTo(W * 0.1, H);
      g.lineTo(W * 0.1, H * 0.3);
      g.quadraticCurveTo(W * 0.1, H * 0.06, W * 0.5, 0);
      g.quadraticCurveTo(W * 0.9, H * 0.06, W * 0.9, H * 0.3);
      g.lineTo(W * 0.9, H); g.closePath();
    };
    g.save(); arch(); g.clip();
    const cols = ['#c8102e', '#1f5fbf', '#e6b422', '#2f9a4a', '#8d3fbf', '#e07a28', '#3cb4d2'];
    const cell = W / 5;
    for (let y = 0; y < H; y += cell * 0.8) {
      for (let x = 0; x < W; x += cell) {
        g.fillStyle = cols[Math.floor(rnd() * cols.length)];
        g.beginPath();
        g.moveTo(x + rnd() * 6, y + rnd() * 6); g.lineTo(x + cell + rnd() * 6, y + rnd() * 6);
        g.lineTo(x + cell + rnd() * 6, y + cell * 0.8 + rnd() * 6); g.lineTo(x + rnd() * 6, y + cell * 0.8 + rnd() * 6);
        g.fill();
      }
    }
    // olověné příčky
    g.strokeStyle = '#141414'; g.lineWidth = 3;
    for (let y = 0; y < H; y += cell * 0.8) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y + 8); g.stroke(); }
    for (let x = 0; x < W; x += cell) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 4, H); g.stroke(); }
    g.restore();
    g.strokeStyle = '#2a2a2a'; g.lineWidth = W * 0.05; arch(); g.stroke();
    return c;
  },
  rose(S, rnd) {
    const W = S / 2, r = W / 2;
    const c = mkCanvas(W), g = c.getContext('2d');
    const cols = ['#c8102e', '#1f5fbf', '#e6b422', '#2f9a4a', '#8d3fbf'];
    for (let ring = 3; ring >= 0; ring--) {
      const n = 6 + ring * 6;
      for (let i = 0; i < n; i++) {
        g.fillStyle = cols[(i + ring) % cols.length];
        g.beginPath(); g.moveTo(r, r);
        g.arc(r, r, r * (0.25 + ring * 0.22), i / n * Math.PI * 2, (i + 1) / n * Math.PI * 2);
        g.fill();
      }
    }
    g.strokeStyle = '#141414'; g.lineWidth = 3;
    for (let ring = 0; ring < 4; ring++) { g.beginPath(); g.arc(r, r, r * (0.25 + ring * 0.22), 0, 7); g.stroke(); }
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.beginPath(); g.moveTo(r, r); g.lineTo(r + Math.cos(a) * r, r + Math.sin(a) * r); g.stroke(); }
    return c;
  },
  signs(S) {
    const c = mkCanvas(S, S / 2), g = c.getContext('2d');
    const labels = ['SVAŘÁK', 'PERNÍKY', 'TRDELNÍK', 'DÁRKY'];
    const W = S / 2, H = S / 4;
    labels.forEach((t, k) => {
      const x = (k % 2) * W, y = Math.floor(k / 2) * H;
      g.fillStyle = '#3a2412'; g.fillRect(x, y, W, H);
      g.fillStyle = '#5a3a1e'; g.fillRect(x + 4, y + 4, W - 8, H - 8);
      g.font = `bold ${Math.round(H * 0.45)}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#ffe9a8'; g.fillText(t, x + W / 2, y + H / 2 + 2);
    });
    return c;
  },
  moon(S) {
    const W = 256, r = W / 2;
    const c = mkCanvas(W), g = c.getContext('2d');
    const grd = g.createRadialGradient(r * 0.8, r * 0.8, r * 0.1, r, r, r * 0.98);
    grd.addColorStop(0, '#fffdf2'); grd.addColorStop(0.8, '#efe8d4'); grd.addColorStop(1, '#d8d0bc');
    g.fillStyle = grd; g.beginPath(); g.arc(r, r, r * 0.98, 0, 7); g.fill();
    const rnd = mulberry32(7);
    g.save(); g.beginPath(); g.arc(r, r, r * 0.98, 0, 7); g.clip();
    for (let i = 0; i < 9; i++) {
      g.fillStyle = `rgba(150,145,130,${0.25 + rnd() * 0.25})`;
      g.beginPath(); g.ellipse(r * 0.5 + rnd() * r, r * 0.4 + rnd() * r * 1.1, r * (0.1 + rnd() * 0.25), r * (0.08 + rnd() * 0.2), rnd() * 3, 0, 7); g.fill();
    }
    for (let i = 0; i < 30; i++) {
      const x = rnd() * W, y = rnd() * W, rr = 2 + rnd() * 7;
      g.strokeStyle = 'rgba(120,115,100,0.35)'; g.lineWidth = 1.5;
      g.beginPath(); g.arc(x, y, rr, 0, 7); g.stroke();
    }
    g.restore();
    return c;
  },
  letter(letter) {
    const W = 256;
    const c = mkCanvas(W), g = c.getContext('2d');
    const grd = g.createRadialGradient(W / 2, W / 2, 10, W / 2, W / 2, W / 2);
    grd.addColorStop(0, 'rgba(255,60,40,0.55)'); grd.addColorStop(1, 'rgba(255,60,40,0)');
    g.fillStyle = grd; g.fillRect(0, 0, W, W);
    g.font = 'bold 190px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 14; g.strokeStyle = 'rgba(60,0,0,0.9)';
    g.strokeText(letter, W / 2, W / 2 + 10);
    g.fillStyle = '#ffe08a'; g.fillText(letter, W / 2, W / 2 + 10);
    return c;
  },
};

class TexKit {
  constructor(q, renderer, seed) {
    this.S = q.tex;
    this.normal = q.normal;
    this.aniso = renderer ? Math.min(q.std ? 8 : 4, renderer.capabilities.getMaxAnisotropy()) : 4;
    this.seed = seed;
    this.cache = new Map();
    this.fields = new Map();
    this.all = [];
  }
  N(name) {
    if (!this.fields.has(name)) {
      const rnd = mulberry32(hashStr(name) ^ 0x5bd1e995);
      const S = this.S;
      const f = {
        lo: () => fbmField(S, 4, 4, rnd), mid: () => fbmField(S, 16, 3, rnd),
        hi: () => fbmField(S, 64, 2, rnd), big: () => fbmField(S, 2, 3, rnd),
      }[name]();
      this.fields.set(name, f);
    }
    return this.fields.get(name);
  }
  wrapTex(canvas, srgb) {
    const t = new THREE.CanvasTexture(canvas);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = this.aniso;
    this.all.push(t);
    return t;
  }
  get(name) {
    if (this.cache.has(name)) return this.cache.get(name);
    const rnd = mulberry32(hashStr(name) + this.seed);
    let res;
    if (GEN[name]) {
      const r = GEN[name](this.S, (n) => this.N(n), rnd);
      res = { map: this.wrapTex(r.c, true), normalMap: null };
      if (this.normal && r.h) res.normalMap = this.wrapTex(heightToNormal(r.h, r.ns || 2, r.blur || 0), false);
    } else {
      const c = DGEN[name](this.S, rnd);
      const t = this.wrapTex(c, true);
      t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      res = { map: t, normalMap: null };
    }
    this.cache.set(name, res);
    return res;
  }
  letter(ch) {
    const t = new THREE.CanvasTexture(DGEN.letter(ch));
    t.colorSpace = THREE.SRGBColorSpace;
    this.all.push(t);
    return t;
  }
  dispose() {
    for (const t of this.all) t.dispose();
    this.all.length = 0;
    this.cache.clear();
    this.fields.clear();
  }
}

// ================================================================== materiály
// t: textura, c: barva, r: roughness, m: metalness, vc: vertex colors, ns: síla normály
const MDEF = {
  snowGround: { t: 'snow', c: 0xf2f6ff, r: 0.88, ns: 0.9, vc: true, cast: false },
  snow: { t: 'snow', c: 0xf4f8ff, r: 0.8, ns: 0.7 },
  snowPacked: { t: 'snowPacked', c: 0xe9eff9, r: 0.85, ns: 1 },
  brick: { t: 'brick', c: 0xffffff, r: 0.9, ns: 1 },
  stone: { t: 'stone', c: 0xffffff, r: 0.92, ns: 1, vc: true },
  plaster: { t: 'plaster', c: 0xffffff, r: 0.93, ns: 0.6, vc: true },
  clapboard: { t: 'clapboard', c: 0xffffff, r: 0.8, ns: 1, vc: true },
  planks: { t: 'planks', c: 0xffffff, r: 0.85, ns: 1, vc: true },
  fence: { t: 'fence', c: 0xffffff, r: 0.88, ns: 1 },
  crate: { t: 'crate', c: 0xffffff, r: 0.8, ns: 1 },
  roof: { t: 'roof', c: 0xffffff, r: 0.75, ns: 1, vc: true },
  bark: { t: 'bark', c: 0xffffff, r: 0.92, ns: 1, vc: true },
  logEnd: { t: 'logEnd', c: 0xffffff, r: 0.9 },
  concrete: { t: 'concrete', c: 0xffffff, r: 0.9, ns: 0.8, cast: false },
  concreteWall: { t: 'concreteIn', c: 0xffffff, r: 0.9, ns: 0.8, vc: true },
  rock: { t: 'rock', c: 0xffffff, r: 0.9, ns: 1.2, vc: true },
  corrugated: { t: 'corrugated', c: 0xffffff, r: 0.5, m: 0.45, ns: 1, vc: true },
  grate: { t: 'grate', c: 0xffffff, r: 0.45, m: 0.7, ns: 1, alphaTest: 0.5, side: THREE.DoubleSide },
  rubber: { t: 'rubber', c: 0xffffff, r: 0.95, ns: 1 },
  sand: { t: 'sand', c: 0xffffff, r: 0.95, ns: 0.8, vc: true },
  sandGround: { t: 'sand', c: 0xffffff, r: 0.95, ns: 0.9, vc: true, cast: false },
  sandstone: { t: 'sandstone', c: 0xffffff, r: 0.9, ns: 1, vc: true },
  straw: { t: 'straw', c: 0xffffff, r: 0.95, ns: 1, vc: true },
  ice: { t: 'ice', c: 0xb4daf2, r: 0.06, ns: 0.35, cast: false, env: 2.2, poly: true },
  needles: { t: 'needles', c: 0xffffff, r: 0.95, ns: 1, vc: true },
  giftPaper: { t: 'giftPaper', c: 0xffffff, r: 0.55, vc: true },
  candy: { t: 'candy', c: 0xffffff, r: 0.25 },
  metal: { t: 'metal', c: 0xffffff, r: 0.42, m: 0.75, ns: 0.5, vc: true },
  paint: { c: 0xffffff, r: 0.5, m: 0.1, vc: true },
  trim: { c: 0xffffff, r: 0.7, vc: true },
  fabric: { c: 0xffffff, r: 0.95, vc: true },
  ribbon: { c: 0xffffff, r: 0.32, m: 0.35, vc: true },
  gold: { c: 0xd8a83a, r: 0.28, m: 1, emissive: 0x2a1a04 },
  dark: { c: 0x1d2127, r: 0.5, m: 0.6 },
  coal: { c: 0x101010, r: 0.6 },
  icicle: { c: 0xdcf0ff, r: 0.08, emissive: 0x0c1a2a, env: 2, cast: false },
  ornament: { c: 0xffffff, r: 0.22, m: 0.55, cast: false },
  windowLit: { d: 'windowLit', c: 0x403020, emissiveMapSelf: true, ei: 2.2, cast: false },
  windowDark: { d: 'windowDark', c: 0xffffff, r: 0.15, m: 0.2, cast: false, env: 1.5 },
  door: { d: 'door', c: 0xffffff, r: 0.75 },
  clock: { d: 'clock', c: 0xffffff, emissiveMapSelf: true, ei: 0.9, cast: false },
  stained: { d: 'stained', c: 0x777777, emissiveMapSelf: true, ei: 1.6, cast: false },
  rose: { d: 'rose', c: 0x777777, emissiveMapSelf: true, ei: 1.6, cast: false, side: THREE.DoubleSide },
  signs: { d: 'signs', c: 0xffffff, emissiveMapSelf: true, ei: 0.6, cast: false },
};
const BASIC = {
  glow: { vc: true },
};

class MatKit {
  constructor(q, tex) { this.q = q; this.tex = tex; this.mats = new Map(); }
  get(key) {
    if (this.mats.has(key)) return this.mats.get(key);
    let m;
    if (BASIC[key]) {
      m = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    } else {
      const d = MDEF[key];
      if (!d) throw new Error('Neznámý materiál ' + key);
      const p = { color: d.c, vertexColors: !!d.vc };
      if (d.side) p.side = d.side;
      if (d.alphaTest) { p.alphaTest = d.alphaTest; p.transparent = false; }
      if (d.t) {
        const t = this.tex.get(d.t);
        p.map = t.map;
        if (this.q.std && t.normalMap) { p.normalMap = t.normalMap; p.normalScale = new THREE.Vector2(d.ns || 1, d.ns || 1); }
      }
      if (d.d) {
        const t = this.tex.get(d.d);
        p.map = t.map;
        if (d.emissiveMapSelf) { p.emissiveMap = t.map; p.emissive = 0xffffff; p.emissiveIntensity = this.q.std ? d.ei : d.ei * 0.8; }
      }
      if (d.emissive) p.emissive = d.emissive;
      if (this.q.std) {
        p.roughness = d.r ?? 0.8;
        p.metalness = d.m ?? 0;
        if (d.env) p.envMapIntensity = d.env;
        m = new THREE.MeshStandardMaterial(p);
      } else {
        m = new THREE.MeshLambertMaterial(p);
      }
      if (d.poly) { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2; }
    }
    m.name = key;
    this.mats.set(key, m);
    return m;
  }
  dispose() { for (const m of this.mats.values()) m.dispose(); this.mats.clear(); }
}

// ================================================================== geometrie
const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
function TRS(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  _e.set(rx, ry, rz, 'YXZ');
  _q.setFromEuler(_e);
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
}
function at(F, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  return new THREE.Matrix4().multiplyMatrices(F, TRS(x, y, z, rx, ry, rz, sx, sy, sz));
}
const ID = new THREE.Matrix4();

// box s UV v metrech (tile = metrů na opakování textury); swapTop otočí UV na horní/dolní stěně
function boxGeo(w, h, d, tile = 0, swapTop = false) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (tile) {
    const uv = g.attributes.uv;
    const spans = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) {
      for (let k = 0; k < 4; k++) {
        const i = f * 4 + k;
        const u0 = uv.getX(i), v0 = uv.getY(i);
        if (swapTop && (f === 2 || f === 3)) uv.setXY(i, v0 * spans[f][1] / tile, u0 * spans[f][0] / tile);
        else uv.setXY(i, u0 * spans[f][0] / tile, v0 * spans[f][1] / tile);
      }
    }
  }
  return g;
}
function scaleUV(g, su, sv) {
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  return g;
}
// válec podél osy Y
function cylGeo(rt, rb, h, seg = 10, open = false, tile = 0) {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg, 1, open);
  if (tile) scaleUV(g, Math.max(1, Math.round(Math.PI * (rt + rb) / tile)), h / tile);
  return g;
}

const KEEP_ATTR = new Set(['position', 'normal', 'uv', 'color']);
const WHITE = new THREE.Color(1, 1, 1);

// Sběrač geometrií – na konci se vše sloučí podle materiálu.
class Batch {
  // skip = klíče materiálů, které se nevykreslí (např. sníh v pouštní mapě)
  constructor(skip = null) { this.groups = new Map(); this.skip = skip; }
  add(key, geo, m = null, color = null) {
    if (this.skip && this.skip.has(key)) { geo.dispose(); return geo; }
    if (m) geo.applyMatrix4(m);
    for (const name of Object.keys(geo.attributes)) if (!KEEP_ATTR.has(name)) geo.deleteAttribute(name);
    const n = geo.attributes.position.count;
    if (!geo.attributes.normal) geo.computeVertexNormals();
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    if (!geo.attributes.color || color) {
      const c = color || WHITE;
      const arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
      geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    }
    geo.morphAttributes = {};
    geo.clearGroups();
    if (!this.groups.has(key)) this.groups.set(key, []);
    this.groups.get(key).push(geo);
    return geo;
  }
  build(root, mats) {
    const meshes = [];
    for (const [key, geos] of this.groups) {
      const anyIdx = geos.some((g) => g.index), anyNon = geos.some((g) => !g.index);
      let list = geos;
      if (anyIdx && anyNon) list = geos.map((g) => (g.index ? g.toNonIndexed() : g));
      const merged = mergeGeometries(list, false);
      for (const g of geos) g.dispose();
      if (list !== geos) for (const g of list) g.dispose();
      if (!merged) continue;
      merged.computeBoundingSphere();
      merged.computeBoundingBox();
      const mesh = new THREE.Mesh(merged, mats.get(key));
      const d = MDEF[key];
      mesh.castShadow = !BASIC[key] && !(d && d.cast === false);
      mesh.receiveShadow = !BASIC[key];
      mesh.name = 'batch-' + key;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      root.add(mesh);
      meshes.push(mesh);
    }
    this.groups.clear();
    return meshes;
  }
}

// ================================================================== vánoční světýlka
const BULB_PAL = [
  [1, 0.07, 0.05], [0.1, 1, 0.18], [0.12, 0.3, 1], [1, 0.62, 0.08], [1, 0.12, 0.65], [1, 0.78, 0.45],
];
class BulbSet {
  constructor() { this.p = []; this.c = []; this.mode = []; this.wires = []; }
  // mode 0 = barevná vlna, 1 = teplé třpytivé, 2 = rychlé blikání
  add(v, ci, mode = 0) {
    this.p.push(v.x, v.y, v.z);
    this.c.push(ci);
    this.mode.push(mode);
  }
  wire(a, b) { this.wires.push(a.x, a.y, a.z, b.x, b.y, b.z); }
  // girlanda mezi dvěma body s průvěsem, žárovky po `step` metrech
  string(a, b, sag, step, mode = 0, colorFn = null, hookEvery = 1.6) {
    const len = a.distanceTo(b);
    const n = Math.max(1, Math.round(len / step));
    const hooks = Math.max(1, Math.round(len / hookEvery));
    let prev = null;
    const v = new THREE.Vector3();
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      v.lerpVectors(a, b, t);
      const ht = (t * hooks) % 1;
      v.y -= sag * 4 * ht * (1 - ht);
      const p = v.clone();
      const ci = colorFn ? colorFn(i) : (mode === 1 ? 5 : i % 5);
      this.add(p, ci, mode);
      if (prev) this.wire(prev, p);
      prev = p;
    }
  }
  get count() { return this.c.length; }
}

// ================================================================== objekty mapy
function boxInfo(b) {
  const w = b.max[0] - b.min[0], h = b.max[1] - b.min[1], d = b.max[2] - b.min[2];
  return { w, h, d, cx: (b.min[0] + b.max[0]) / 2, cy: (b.min[1] + b.max[1]) / 2, cz: (b.min[2] + b.max[2]) / 2, y0: b.min[1], y1: b.max[1] };
}
const col = (c) => new THREE.Color(c);
const darker = (c, k) => c.clone().multiplyScalar(k);

// sněhová závěj podél spodní hrany (napůl zapuštěný zploštělý válec)
function drift(ctx, x, z, len, alongX, r = 0.45) {
  const g = cylGeo(r, r, len, 8, true, TILE.snow);
  ctx.B.add('snow', g, TRS(x, -r * 0.25, z, alongX ? 0 : Math.PI / 2, 0, Math.PI / 2, 1, 1, 0.55));
}
function snowCap(ctx, cx, y, cz, w, d, t = 0.14, round = true) {
  ctx.B.add('snow', boxGeo(w, t, d, TILE.snow), TRS(cx, y + t / 2, cz));
  if (round) {
    const along = w >= d;
    const r = Math.min(Math.min(w, d) / 2, 0.25);
    const g = cylGeo(r, r, Math.max(w, d), 8, true, TILE.snow);
    ctx.B.add('snow', g, TRS(cx, y + t, cz, along ? 0 : Math.PI / 2, 0, along ? Math.PI / 2 : 0, 1, 0.45, 1));
  }
}
// rampouchy podél hrany z bodu a do b (y = spodní hrana)
function icicles(ctx, a, b) {
  const len = a.distanceTo(b);
  const n = Math.floor(len / 0.22);
  const v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    if (ctx.rnd() > 0.55 * ctx.q.icicles) continue;
    const t = (i + 0.5) / n;
    v.lerpVectors(a, b, t);
    const l = 0.08 + Math.pow(ctx.rnd(), 2) * 0.5;
    const g = new THREE.ConeGeometry(0.03 + l * 0.04, l, 5, 1, true);
    ctx.B.add('icicle', g, TRS(v.x, v.y - l / 2, v.z, Math.PI, 0, 0));
  }
}
// Zamrzlý vodopád: svislé ledové sloupy a krápníky na jižní stěně skalního prahu, ledová kaskáda u paty.
function buildIcefall(ctx, d) {
  const B = ctx.B;
  const len = d.x2 - d.x1, z = d.z;
  const n = Math.max(6, Math.round(len * (ctx.q.std ? 2.6 : 1.4)));
  for (let i = 0; i < n; i++) {
    const x = d.x1 + (i + 0.5) / n * len + (ctx.rnd() - 0.5) * 0.25;
    const mid = 1 - Math.abs((i + 0.5) / n * 2 - 1); // uprostřed delší a silnější
    const r = 0.14 + mid * 0.16 + ctx.rnd() * 0.08;
    const full = ctx.rnd() < 0.35 + mid * 0.5; // sloup až na zem, jinak visí krápník
    const hgt = full ? d.top : d.top * (0.35 + ctx.rnd() * 0.4);
    const g = full
      ? new THREE.CylinderGeometry(r * 0.75, r * 1.35, hgt, 7, 3, false)
      : new THREE.ConeGeometry(r, hgt, 7, 2, true);
    if (full) {
      const pos = g.attributes.position, v = new THREE.Vector3();
      for (let k = 0; k < pos.count; k++) { // vlnité zamrzlé proudy
        v.fromBufferAttribute(pos, k);
        const w = 1 + 0.22 * Math.sin(v.y * 3.1 + i * 1.7);
        pos.setXYZ(k, v.x * w, v.y, v.z * w);
      }
      g.computeVertexNormals();
    }
    const y = full ? hgt / 2 : d.top - hgt / 2;
    B.add('icicle', g, TRS(x, y, z - r * 0.6, full ? 0 : Math.PI, 0, 0));
  }
  // ledová kaskáda u paty a lem nahoře
  B.add('ice', boxGeo(len + 1.2, 0.18, 1.6), TRS((d.x1 + d.x2) / 2, 0.09, z - 0.8));
  for (let i = 0; i < 4; i++) {
    const g = new THREE.SphereGeometry(0.5 + ctx.rnd() * 0.3, 9, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    B.add('icicle', g, TRS(d.x1 + (i + 0.5) / 4 * len, 0.1, z - 0.35, 0, 0, 0, 1.4, 0.55, 0.8));
  }
  icicles(ctx, new THREE.Vector3(d.x1 - 0.5, d.top, z - 0.05), new THREE.Vector3(d.x2 + 0.5, d.top, z - 0.05));
  // studený odlesk
  haloAt(ctx, new THREE.Vector3((d.x1 + d.x2) / 2, d.top * 0.6, z - 0.6), 0x8fd0ff, 0.8);
  ctx.lightCands.push({ p: new THREE.Vector3((d.x1 + d.x2) / 2, 2.6, z - 3.5), color: 0x9ad4ff, intensity: 5, dist: 9, prio: 2 });
}
function lightPool(ctx, x, z, r, color, strength) {
  ctx.pools.push({ x, z, r, color: col(color), s: strength });
}
function haloAt(ctx, v, color, size) {
  ctx.halos.push({ v: v.clone(), c: col(color), s: size });
}
function glowBox(ctx, M, w, h, d, color, k = 2.5) {
  ctx.B.add('glow', boxGeo(w, h, d), M, col(color).multiplyScalar(k));
}
function wreath(ctx, F, x, y, z, r, ry = 0) {
  const g = new THREE.TorusGeometry(r, r * 0.32, 8, 18);
  ctx.B.add('needles', scaleUV(g, 4, 1), at(F, x, y, z, 0, ry, 0), col('#3d7a46'));
  const bow = new THREE.SphereGeometry(r * 0.22, 8, 6);
  ctx.B.add('ribbon', bow, at(F, x, y - r * 0.95, z + 0.06, 0, ry, 0, 1.6, 0.8, 0.6), col('#c8102e'));
  for (const s of [-1, 1]) {
    const tail = boxGeo(r * 0.12, r * 0.55, 0.03);
    ctx.B.add('ribbon', tail, at(F, x + s * r * 0.15, y - r * 1.3, z + 0.06, 0, ry, s * 0.25), col('#c8102e'));
  }
  // bobule a malé světýlka ve věnci
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2 + 0.3;
    const p = new THREE.Vector3(x + Math.cos(a) * r, y + Math.sin(a) * r, z + r * 0.3).applyMatrix4(F);
    ctx.bulbs.add(p, i % 2 ? 0 : 3, 1);
  }
}

// ----------------------------------------------------------------- sedlová střecha
// F: rám domu (osa X = hřeben, y = 0 na zemi), len podél hřebene, span napříč
function gableRoof(ctx, F, len, span, baseY, o) {
  const { B } = ctx;
  const over = o.overhang ?? 0.45;
  const t = 0.18, s = span / 2;
  const roofH = o.roofH ?? Math.min(3.2, span * 0.42);
  const a = Math.atan2(roofH, s), ca = Math.cos(a), sa = Math.sin(a);
  const Ls = (s + over) / ca;
  const L = len + 2 * over * 0.7;
  const ry0 = baseY + roofH;
  const roofCol = o.roofColor || col('#7a2420');
  for (const side of [1, -1]) {
    const dy = -sa, dz = side * ca, ny = ca, nz = side * sa;
    const rot = side * a;
    B.add(o.roofKey || 'roof', boxGeo(L, t, Ls, TILE.roof, true),
      at(F, 0, ry0 + dy * Ls / 2 + ny * t / 2, dz * Ls / 2 + nz * t / 2, rot), roofCol);
    // čelní prkno
    B.add('trim', boxGeo(L + 0.04, 0.26, 0.06), at(F, 0, ry0 + dy * Ls + ny * 0.02, dz * Ls + nz * 0.02, rot), darker(roofCol, 0.6));
    if (o.snow !== false) {
      const ts = 0.24, Lsn = Ls - 0.08;
      B.add('snow', boxGeo(L - 0.06, ts, Lsn, TILE.snow, true), at(F, 0, ry0 + dy * Lsn / 2 + ny * (t + ts / 2 - 0.03), dz * Lsn / 2 + nz * (t + ts / 2 - 0.03), rot));
      // zaoblený okraj sněhu
      const lip = cylGeo(ts * 0.55, ts * 0.55, L - 0.06, 8, true, TILE.snow);
      B.add('snow', lip, at(F, 0, ry0 + dy * Lsn + ny * (t + ts / 2 - 0.03), dz * Lsn + nz * (t + ts / 2 - 0.03), 0, 0, Math.PI / 2));
    }
    // okap: rampouchy + světýlka
    const ey = ry0 + dy * Ls - 0.02, ez = dz * Ls;
    const pa = new THREE.Vector3(-L / 2 + 0.1, ey, ez).applyMatrix4(F);
    const pb = new THREE.Vector3(L / 2 - 0.1, ey, ez).applyMatrix4(F);
    icicles(ctx, pa, pb);
    if (o.bulbs !== false) {
      const ba = new THREE.Vector3(-L / 2 + 0.15, ey - 0.08, ez + side * 0.06).applyMatrix4(F);
      const bb = new THREE.Vector3(L / 2 - 0.15, ey - 0.08, ez + side * 0.06).applyMatrix4(F);
      ctx.bulbs.string(ba, bb, 0.16, 0.3, o.bulbMode ?? 0);
    }
  }
  // hřebenový sníh
  if (o.snow !== false) {
    const rg = cylGeo(0.2, 0.2, L - 0.06, 8, true, TILE.snow);
    B.add('snow', rg, at(F, 0, ry0 + t + 0.05, 0, 0, 0, Math.PI / 2, 1, 1, 0.8));
  }
  // štíty
  const shape = new THREE.Shape();
  shape.moveTo(-s, 0); shape.lineTo(s, 0); shape.lineTo(0, roofH); shape.closePath();
  const gt = 0.2;
  for (const sx of [1, -1]) {
    const g = new THREE.ExtrudeGeometry(shape, { depth: gt, bevelEnabled: false });
    const tile = TILE[o.gableKey] || 3;
    scaleUV(g, 1 / tile, 1 / tile);
    const x = sx > 0 ? len / 2 - gt : -len / 2;
    B.add(o.gableKey || 'plaster', g, at(F, x, baseY - 0.001, 0, 0, Math.PI / 2, 0), o.gableColor || null);
  }
  return { roofH, a, eaveY: ry0 - sa * Ls, ridgeY: ry0, s };
}

// ----------------------------------------------------------------- okna a dveře
// F: rám stěny – lokální +z = ven, x podél stěny, stěna leží v z = 0
function windowAt(ctx, F, u, y, ww, wh, opt = {}) {
  const lit = opt.lit ?? (ctx.rnd() < 0.72);
  ctx.B.add(lit ? 'windowLit' : 'windowDark', new THREE.PlaneGeometry(ww, wh), at(F, u, y, opt.z ?? 0.04));
  const tc = opt.trim || col('#efe9de');
  const z = (opt.z ?? 0.04) + 0.02;
  const fr = 0.09;
  ctx.B.add('trim', boxGeo(ww + fr * 2, fr, 0.1), at(F, u, y + wh / 2 + fr / 2, z), tc);
  ctx.B.add('trim', boxGeo(fr, wh, 0.1), at(F, u - ww / 2 - fr / 2, y, z), tc);
  ctx.B.add('trim', boxGeo(fr, wh, 0.1), at(F, u + ww / 2 + fr / 2, y, z), tc);
  ctx.B.add('trim', boxGeo(ww + 0.3, 0.07, 0.22), at(F, u, y - wh / 2 - 0.035, z + 0.05), tc);
  ctx.B.add('snow', boxGeo(ww + 0.26, 0.07, 0.2), at(F, u, y - wh / 2 + 0.03, z + 0.06));
  if (opt.shutters) {
    for (const s of [-1, 1]) ctx.B.add('trim', boxGeo(ww * 0.46, wh + 0.1, 0.05), at(F, u + s * (ww / 2 + fr + ww * 0.25), y, z - 0.01), opt.shutters);
  }
  if (lit && y < 2.6 && !opt.noPool) {
    const p = new THREE.Vector3(u, 0, 1.6).applyMatrix4(F);
    lightPool(ctx, p.x, p.z, 1.9, 0xffb050, 0.32);
  }
}
function doorAt(ctx, F, u, dw = 1.1, dh = 2.15, opt = {}) {
  ctx.B.add('door', new THREE.PlaneGeometry(dw, dh), at(F, u, dh / 2 + 0.02, 0.05));
  const tc = opt.trim || col('#e8e2d6');
  ctx.B.add('trim', boxGeo(dw + 0.3, 0.14, 0.14), at(F, u, dh + 0.09, 0.06), tc);
  ctx.B.add('trim', boxGeo(0.12, dh, 0.12), at(F, u - dw / 2 - 0.06, dh / 2, 0.06), tc);
  ctx.B.add('trim', boxGeo(0.12, dh, 0.12), at(F, u + dw / 2 + 0.06, dh / 2, 0.06), tc);
  ctx.B.add('stone', boxGeo(dw + 0.6, 0.16, 0.7), at(F, u, 0.08, 0.35), col('#9a9a9a'));
  ctx.B.add('snow', boxGeo(dw + 0.5, 0.05, 0.5), at(F, u, 0.18, 0.4));
  wreath(ctx, F, u, dh * 0.72, 0.13, Math.min(0.32, dw * 0.28));
  // lampička nad dveřmi
  glowBox(ctx, at(F, u + dw / 2 + 0.35, dh + 0.1, 0.18), 0.16, 0.24, 0.16, 0xffc070, 3);
  ctx.B.add('dark', boxGeo(0.22, 0.05, 0.22), at(F, u + dw / 2 + 0.35, dh + 0.25, 0.18));
  const hp = new THREE.Vector3(u + dw / 2 + 0.35, dh + 0.1, 0.25).applyMatrix4(F);
  haloAt(ctx, hp, 0xffb860, 1.1);
  const lp = new THREE.Vector3(u, 0, 1.4).applyMatrix4(F);
  lightPool(ctx, lp.x, lp.z, 2.2, 0xffb050, 0.4);
}

// 4 stěny boxu: vrací rámy stěn
function faces(cx, cz, w, d) {
  return [
    { n: [1, 0], L: d, F: TRS(cx + w / 2, 0, cz, 0, Math.PI / 2, 0) },
    { n: [-1, 0], L: d, F: TRS(cx - w / 2, 0, cz, 0, -Math.PI / 2, 0) },
    { n: [0, 1], L: w, F: TRS(cx, 0, cz + d / 2, 0, 0, 0) },
    { n: [0, -1], L: w, F: TRS(cx, 0, cz - d / 2, 0, Math.PI, 0) },
  ];
}
function frontFace(fs, cx, cz) {
  let best = fs[0], bd = -Infinity;
  for (const f of fs) {
    const dd = -cx * f.n[0] - cz * f.n[1] + f.L * 0.01;
    if (dd > bd) { bd = dd; best = f; }
  }
  return best;
}

// ----------------------------------------------------------------- roubená stěna
function logWalls(ctx, cx, cz, w, d, h, color) {
  const r = 0.17, step = 2 * r * 0.9;
  const n = Math.floor((h - r) / step) + 1;
  const ext = 0.28;
  const endCol = col('#c89a64');
  for (let i = 0; i < n; i++) {
    const y = r + i * step;
    for (const s of [-1, 1]) {
      // stěny podél X
      const yx = y + (i % 2 ? 0 : 0);
      const lenX = w + ext * 2;
      ctx.B.add('bark', cylGeo(r, r, lenX, 9, true, TILE.bark), TRS(cx, yx, cz + s * (d / 2 - r), 0, 0, Math.PI / 2), color);
      // stěny podél Z (posunuté o půl kmene – zámky na rozích)
      const yz = Math.min(y + step / 2, h - r);
      ctx.B.add('bark', cylGeo(r, r, d + ext * 2, 9, true, TILE.bark), TRS(cx + s * (w / 2 - r), yz, cz, Math.PI / 2, 0, 0), color);
      for (const e of [-1, 1]) {
        ctx.B.add('logEnd', new THREE.CircleGeometry(r, 9), TRS(cx + e * (w / 2 + ext), yx, cz + s * (d / 2 - r), 0, e * Math.PI / 2, 0), endCol);
        ctx.B.add('logEnd', new THREE.CircleGeometry(r, 9), TRS(cx + s * (w / 2 - r), yz, cz + e * (d / 2 + ext), 0, e > 0 ? 0 : Math.PI, 0), endCol);
      }
    }
  }
  // vnitřní výplň, aby mezi kmeny nebylo vidět skrz
  ctx.B.add('trim', boxGeo(w - 2 * r, h, d - 2 * r), TRS(cx, h / 2, cz), darker(color, 0.5));
  ctx.B.add('stone', boxGeo(w + 0.1, 0.25, d + 0.1, TILE.stone), TRS(cx, 0.06, cz), col('#8c8c8c'));
}

// ----------------------------------------------------------------- dům
function buildHouse(ctx, b) {
  const { w, h, d, cx, cz } = boxInfo(b);
  const style = b.style || 'plaster';
  const color = col(b.color || '#b8473d');
  const roofCol = col(b.roofColor || '#7a2420');
  const B = ctx.B;
  let gableKey = 'plaster', gableColor = color;
  if (style === 'log') {
    logWalls(ctx, cx, cz, w, d, h, color);
    gableKey = 'clapboard'; gableColor = darker(color, 0.9);
  } else {
    const key = style === 'wood' ? 'clapboard' : style === 'brick' ? 'brick' : 'plaster';
    B.add(key, boxGeo(w, h, d, TILE[key]), TRS(cx, h / 2, cz), style === 'brick' ? null : color);
    B.add('stone', boxGeo(w + 0.08, 0.55, d + 0.08, TILE.stone), TRS(cx, 0.275, cz), col('#a8a49c'));
    gableKey = key; gableColor = style === 'brick' ? null : color;
    // rohové lišty
    if (style !== 'brick') {
      const tc = style === 'wood' ? col('#efe9de') : darker(color, 0.8);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        B.add('trim', boxGeo(0.16, h - 0.55, 0.16), TRS(cx + sx * (w / 2 - 0.05), 0.55 + (h - 0.55) / 2, cz + sz * (d / 2 - 0.05)), tc);
      }
    }
  }
  // závěje kolem
  drift(ctx, cx, cz + d / 2 + 0.05, w, true);
  drift(ctx, cx, cz - d / 2 - 0.05, w, true);
  drift(ctx, cx + w / 2 + 0.05, cz, d, false);
  drift(ctx, cx - w / 2 - 0.05, cz, d, false);

  // okna, dveře
  const fs = faces(cx, cz, w, d);
  const front = frontFace(fs, cx, cz);
  const small = h < 3.2;
  const trimC = style === 'log' || style === 'wood' ? col('#3a2414') : col('#efe9de');
  const shutters = style === 'wood' ? darker(color, 0.55) : style === 'log' ? col('#2f5a34') : null;
  const rows = small ? [1.45] : h >= 5.6 ? [1.6, h - 1.75] : [1.6];
  const ww = small ? 0.7 : 1.0, wh = small ? 0.6 : 1.3;
  for (const f of fs) {
    const n = Math.max(1, Math.floor((f.L + 0.4) / 2.9));
    const hasDoor = f === front;
    for (let k = 0; k < n; k++) {
      const u = (k - (n - 1) / 2) * (f.L / n);
      for (const y of rows) {
        if (hasDoor && Math.abs(u) < 1.4 && y < 2.6) continue;
        if (Math.abs(u) + ww / 2 + 0.3 > f.L / 2) continue;
        windowAt(ctx, f.F, u, y, ww, wh, { trim: trimC, shutters: small ? null : shutters, z: style === 'log' ? 0.06 : 0.04 });
      }
    }
    if (hasDoor) {
      if (small) doorAt(ctx, f.F, 0, 0.8, 1.9, { trim: trimC });
      else doorAt(ctx, f.F, 0, 1.1, 2.2, { trim: trimC });
    }
  }

  // střecha
  const alongX = b.roofAlongX ?? (w > d);
  const len = alongX ? w : d, span = alongX ? d : w;
  const R = TRS(cx, 0, cz, 0, alongX ? 0 : Math.PI / 2, 0);
  if (b.roof !== false) {
    const info = gableRoof(ctx, R, len, span, h, { roofColor: roofCol, gableKey, gableColor, overhang: small ? 0.3 : 0.45 });
    // okénko ve štítu
    if (!small && info.roofH > 1.6) {
      for (const f of fs) {
        const isGable = alongX ? f.n[0] !== 0 : f.n[1] !== 0;
        if (isGable) windowAt(ctx, f.F, 0, h + info.roofH * 0.38, 0.7, 0.8, { trim: trimC, noPool: true });
      }
    }
    // komín
    const chx = len * 0.22, chz = info.s * 0.42;
    const yRoof = h + info.roofH - chz * Math.tan(info.a);
    const top = h + info.roofH + 0.7;
    const chH = top - (yRoof - 0.6);
    B.add(style === 'log' ? 'stone' : 'brick', boxGeo(0.75, chH, 0.75, style === 'log' ? TILE.stone : TILE.brick), at(R, chx, top - chH / 2, chz), style === 'log' ? col('#9a9690') : null);
    B.add('stone', boxGeo(0.92, 0.12, 0.92), at(R, chx, top + 0.06, chz), col('#8a8a8a'));
    B.add('coal', boxGeo(0.5, 0.02, 0.5), at(R, chx, top + 0.125, chz));
    B.add('snow', boxGeo(0.9, 0.1, 0.24), at(R, chx, top + 0.17, chz + 0.32));
    B.add('snow', boxGeo(0.9, 0.1, 0.24), at(R, chx, top + 0.17, chz - 0.32));
    ctx.chimneys.push(new THREE.Vector3(chx, top + 0.2, chz).applyMatrix4(R));
  } else {
    snowCap(ctx, cx, h, cz, w + 0.12, d + 0.12, 0.22, false);
    for (const f of fs) {
      const a = new THREE.Vector3(-f.L / 2, h - 0.12, 0.08).applyMatrix4(f.F);
      const bb = new THREE.Vector3(f.L / 2, h - 0.12, 0.08).applyMatrix4(f.F);
      ctx.bulbs.string(a, bb, 0.15, 0.3, 0);
      icicles(ctx, a, bb);
    }
  }
}

// ----------------------------------------------------------------- radnice
function buildHall(ctx, b) {
  const { w, h, d, cx, cz } = boxInfo(b);
  const B = ctx.B;
  const cream = col('#e6d8b8'), stoneC = col('#b8b2a6');
  B.add('plaster', boxGeo(w, h, d, TILE.plaster), TRS(cx, h / 2, cz), cream);
  B.add('stone', boxGeo(w + 0.12, 1.0, d + 0.12, TILE.stone), TRS(cx, 0.5, cz), stoneC);
  B.add('stone', boxGeo(w + 0.36, 0.32, d + 0.36, TILE.stone), TRS(cx, h - 0.16, cz), stoneC);
  B.add('stone', boxGeo(w + 0.16, 0.2, d + 0.16, TILE.stone), TRS(cx, h * 0.5, cz), stoneC);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.add('stone', boxGeo(0.5, h, 0.5, TILE.stone), TRS(cx + sx * (w / 2 - 0.2), h / 2, cz + sz * (d / 2 - 0.2)), stoneC);
  drift(ctx, cx, cz + d / 2 + 0.1, w, true, 0.5);
  drift(ctx, cx, cz - d / 2 - 0.1, w, true, 0.5);
  drift(ctx, cx + w / 2 + 0.1, cz, d, false, 0.5);
  drift(ctx, cx - w / 2 - 0.1, cz, d, false, 0.5);
  const alongX = w >= d;
  const fs = faces(cx, cz, w, d);
  for (const f of fs) {
    const main = alongX ? f.n[1] !== 0 : f.n[0] !== 0;
    const n = Math.max(1, Math.floor(f.L / 2.6));
    for (let k = 0; k < n; k++) {
      const u = (k - (n - 1) / 2) * (f.L / n);
      if (Math.abs(u) + 0.9 > f.L / 2 - 0.4) continue;
      for (const y of [h * 0.27, h * 0.72]) {
        if (main && Math.abs(u) < 1.8 && y < h * 0.5) continue;
        windowAt(ctx, f.F, u, y, 1.1, 1.7, { trim: col('#f4efe4') });
      }
    }
    if (main) {
      doorAt(ctx, f.F, 0, 2.0, 2.9, { trim: stoneC });
      wreath(ctx, f.F, 0, h * 0.62, 0.12, 0.75);
      // girlanda pod římsou
      const a = new THREE.Vector3(-f.L / 2 + 0.3, h - 0.45, 0.22).applyMatrix4(f.F);
      const bb = new THREE.Vector3(f.L / 2 - 0.3, h - 0.45, 0.22).applyMatrix4(f.F);
      ctx.bulbs.string(a, bb, 0.35, 0.28, 1, null, 2.2);
    }
  }
  const R = TRS(cx, 0, cz, 0, alongX ? 0 : Math.PI / 2, 0);
  const len = alongX ? w : d, span = alongX ? d : w;
  gableRoof(ctx, R, len, span, h, { roofColor: col('#3e3432'), gableKey: 'plaster', gableColor: cream, roofH: Math.min(3.4, span * 0.32), bulbMode: 1 });
  // věž s hodinami
  const T = 4, tb = h - 0.5, tt = h + 6;
  B.add('plaster', boxGeo(T, tt - tb, T, TILE.plaster), TRS(cx, (tb + tt) / 2, cz), cream);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.add('stone', boxGeo(0.4, tt - tb, 0.4, TILE.stone), TRS(cx + sx * (T / 2 - 0.12), (tb + tt) / 2, cz + sz * (T / 2 - 0.12)), stoneC);
  B.add('stone', boxGeo(T + 0.4, 0.3, T + 0.4, TILE.stone), TRS(cx, tt, cz), stoneC);
  B.add('snow', boxGeo(T + 0.36, 0.12, T + 0.36, TILE.snow), TRS(cx, tt + 0.2, cz));
  const tf = faces(cx, cz, T, T);
  for (const f of tf) {
    const cy = h + 3.8;
    ctx.B.add('clock', new THREE.CircleGeometry(1.05, 28), at(f.F, 0, cy, 0.04));
    ctx.B.add('gold', new THREE.TorusGeometry(1.1, 0.07, 6, 28), at(f.F, 0, cy, 0.05));
    wreath(ctx, f.F, 0, h + 1.5, 0.1, 0.45);
    const p = new THREE.Vector3(0, cy, 0.8).applyMatrix4(f.F);
    haloAt(ctx, p, 0xfff0c8, 2.6);
  }
  const pyr = new THREE.ConeGeometry(T * 0.78, 4.6, 4, 1);
  B.add('roof', scaleUV(pyr, 3, 2.3), TRS(cx, tt + 0.15 + 2.3, cz, 0, Math.PI / 4, 0), col('#3f7f6a'));
  B.add('gold', new THREE.SphereGeometry(0.28, 12, 8), TRS(cx, tt + 4.95, cz));
  B.add('gold', cylGeo(0.04, 0.06, 1.2, 6), TRS(cx, tt + 5.6, cz));
  // světýlka po hranách jehlanu
  const apex = new THREE.Vector3(cx, tt + 4.6, cz);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const base = new THREE.Vector3(cx + sx * T * 0.55, tt + 0.25, cz + sz * T * 0.55);
    ctx.bulbs.string(base, apex, 0.0, 0.32, 1);
  }
}

// ----------------------------------------------------------------- kaple
function buildChurch(ctx, b) {
  const { w, h, d, cx, cz } = boxInfo(b);
  const B = ctx.B;
  const alongZ = d >= w;
  let ry = alongZ ? 0 : Math.PI / 2;
  const fz = [Math.sin(ry), Math.cos(ry)];
  if (fz[0] * -cx + fz[1] * -cz < 0) ry += Math.PI;
  const F = TRS(cx, 0, cz, 0, ry, 0);
  const W = alongZ ? w : d, Lz = alongZ ? d : w;
  const stoneC = col('#c4beb2');
  B.add('stone', boxGeo(W, h, Lz, TILE.stone), at(F, 0, h / 2, 0), stoneC);
  B.add('stone', boxGeo(W + 0.12, 0.7, Lz + 0.12, TILE.stone), at(F, 0, 0.35, 0), darker(stoneC, 0.8));
  drift(ctx, 0, 0, 0, true, 0.01);
  for (const s of [-1, 1]) {
    const p = new THREE.Vector3(s * (W / 2 + 0.1), 0, 0).applyMatrix4(F);
    drift(ctx, p.x, p.z, Lz, !alongZ, 0.5);
  }
  // boční okna (vitráže) a opěráky
  const n = 4;
  const sp = (Lz - 4) / n;
  for (const s of [-1, 1]) {
    const SF = new THREE.Matrix4().multiplyMatrices(F, TRS(s * W / 2, 0, 0, 0, s * Math.PI / 2, 0));
    for (let k = 0; k < n; k++) {
      const u = -Lz / 2 + 1.2 + sp * (k + 0.5);
      const uu = s > 0 ? -u : u;
      B.add('stained', new THREE.PlaneGeometry(1.0, 3.0), at(SF, uu, h * 0.52, 0.04));
      B.add('stone', boxGeo(1.25, 0.12, 0.25), at(SF, uu, h * 0.52 - 1.55, 0.1), darker(stoneC, 0.85));
      B.add('snow', boxGeo(1.2, 0.06, 0.22), at(SF, uu, h * 0.52 - 1.47, 0.11));
      const pp = new THREE.Vector3(uu, 0, 1.8).applyMatrix4(SF);
      lightPool(ctx, pp.x, pp.z, 1.8, 0xff9a60, 0.22);
      const bu = uu + sp / 2 * (s > 0 ? -1 : 1);
      if (k < n - 1) B.add('stone', boxGeo(0.5, h * 0.7, 0.28, TILE.stone), at(SF, bu, h * 0.35, 0.14), darker(stoneC, 0.9));
    }
  }
  // zadní štít: rozeta
  const BF = new THREE.Matrix4().multiplyMatrices(F, TRS(0, 0, -Lz / 2, 0, Math.PI, 0));
  B.add('rose', new THREE.CircleGeometry(1.25, 32), at(BF, 0, h * 0.62, 0.04));
  B.add('stone', new THREE.TorusGeometry(1.3, 0.12, 6, 32), at(BF, 0, h * 0.62, 0.05), darker(stoneC, 0.85));
  // střecha (hřeben podél lokální Z)
  const R = new THREE.Matrix4().multiplyMatrices(F, TRS(0, 0, 0, 0, Math.PI / 2, 0));
  gableRoof(ctx, R, Lz, W, h, { roofColor: col('#3b4048'), gableKey: 'stone', gableColor: stoneC, roofH: W * 0.62, bulbMode: 1, overhang: 0.35 });
  // věž v čele
  const T = 3.2, tz = Lz / 2 - T / 2, th = h + 5.2;
  B.add('stone', boxGeo(T, th, T, TILE.stone), at(F, 0, th / 2, tz + 0.001), stoneC);
  B.add('stone', boxGeo(T + 0.25, 0.25, T + 0.25), at(F, 0, th, tz), darker(stoneC, 0.85));
  B.add('snow', boxGeo(T + 0.2, 0.1, T + 0.2, TILE.snow), at(F, 0, th + 0.17, tz));
  // zvonice – 4 pilíře a zvon
  const bh = 2.6;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.add('stone', boxGeo(0.55, bh, 0.55, TILE.stone), at(F, sx * (T / 2 - 0.28), th + bh / 2, tz + sz * (T / 2 - 0.28)), stoneC);
  B.add('stone', boxGeo(T + 0.35, 0.3, T + 0.35), at(F, 0, th + bh + 0.15, tz), darker(stoneC, 0.85));
  const bellPts = [[0.02, 1.0], [0.16, 0.98], [0.3, 0.86], [0.36, 0.55], [0.44, 0.2], [0.58, 0.04], [0.6, 0]].map(([x, y]) => new THREE.Vector2(x, y));
  B.add('gold', new THREE.LatheGeometry(bellPts, 16), at(F, 0, th + 0.55, tz, 0, 0, 0, 1.15));
  B.add('dark', cylGeo(0.05, 0.05, T - 0.3, 6), at(F, 0, th + bh - 0.35, tz, 0, 0, Math.PI / 2));
  const bellGlow = new THREE.Vector3(0, th + 1.2, tz).applyMatrix4(F);
  haloAt(ctx, bellGlow, 0xffd890, 2.0);
  // vysoká špice
  const sh = 9;
  const spire = new THREE.ConeGeometry(T * 0.74, sh, 4, 1);
  B.add('roof', scaleUV(spire, 3, 4), at(F, 0, th + bh + 0.3 + sh / 2, tz, 0, Math.PI / 4, 0), col('#3b4048'));
  B.add('gold', new THREE.SphereGeometry(0.3, 12, 8), at(F, 0, th + bh + 0.3 + sh + 0.1, tz));
  B.add('gold', cylGeo(0.03, 0.05, 1.0, 6), at(F, 0, th + bh + 0.3 + sh + 0.6, tz));
  const apex = new THREE.Vector3(0, th + bh + 0.3 + sh - 0.2, tz).applyMatrix4(F);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const base = new THREE.Vector3(sx * T * 0.52, th + bh + 0.35, tz + sz * T * 0.52).applyMatrix4(F);
    ctx.bulbs.string(base, apex, 0, 0.34, 1);
  }
  // dveře v čele věže
  const DF = new THREE.Matrix4().multiplyMatrices(F, TRS(0, 0, Lz / 2, 0, 0, 0));
  doorAt(ctx, DF, 0, 1.5, 2.8, { trim: darker(stoneC, 0.8) });
  B.add('stained', new THREE.PlaneGeometry(0.8, 2.2), at(DF, 0, 5.0, 0.04));
  // přední štít vedle věže – malá okna
  for (const s of [-1, 1]) B.add('stained', new THREE.PlaneGeometry(0.7, 2.0), at(DF, s * (T / 2 + (W / 2 - T / 2) / 2), h * 0.5, 0.04));
}

// ----------------------------------------------------------------- jednoduché boxy
function buildFence(ctx, b) {
  const { w, h, d, cx, cz } = boxInfo(b);
  const B = ctx.B;
  const alongX = w >= d;
  const L = alongX ? w : d, T = alongX ? d : w;
  B.add('fence', boxGeo(w, h, d, TILE.fence), TRS(cx, h / 2, cz));
  // sloupky a vodorovná břevna na obou stranách
  const F = TRS(cx, 0, cz, 0, alongX ? 0 : Math.PI / 2, 0);
  const posts = Math.max(2, Math.round(L / 3.2));
  const pc = col('#6a4a30');
  for (const s of [-1, 1]) {
    for (const y of [1.0, h - 1.2]) B.add('planks', boxGeo(L, 0.22, 0.12, TILE.planks), at(F, 0, y, s * (T / 2 + 0.06)), col('#b08860'));
    for (let i = 0; i <= posts; i++) {
      const x = -L / 2 + L * i / posts;
      B.add('planks', boxGeo(0.26, h + 0.25, 0.14, TILE.planks), at(F, x, (h + 0.25) / 2, s * (T / 2 + 0.07)), pc);
      B.add('snow', boxGeo(0.3, 0.08, 0.2), at(F, x, h + 0.28, s * (T / 2 + 0.07)));
    }
    drift(ctx, ...(() => { const p = new THREE.Vector3(0, 0, s * (T / 2 + 0.12)).applyMatrix4(F); return [p.x, p.z]; })(), L, alongX, 0.55);
  }
  snowCap(ctx, cx, h, cz, w + 0.06, d + 0.06, 0.12);
  // světýlka na vnitřní straně
  const inward = alongX ? -Math.sign(cz) || 1 : -Math.sign(cx) || 1;
  const side = alongX ? inward : -inward;
  const off = T / 2 + 0.16;
  for (let i = 0; i < posts; i++) {
    const x0 = -L / 2 + L * i / posts, x1 = -L / 2 + L * (i + 1) / posts;
    const a = new THREE.Vector3(x0, h - 0.35, side * off).applyMatrix4(F);
    const c = new THREE.Vector3(x1, h - 0.35, side * off).applyMatrix4(F);
    ctx.bulbs.string(a, c, 0.4, 0.45, 0, null, 10);
  }
}
function buildBrickWall(ctx, b) {
  const { w, h, d, cx, cz } = boxInfo(b);
  const B = ctx.B;
  const alongX = w >= d;
  const L = alongX ? w : d, T = alongX ? d : w;
  B.add('brick', boxGeo(w, h, d, TILE.brick), TRS(cx, h / 2, cz));
  B.add('stone', boxGeo(w + 0.16, 0.16, d + 0.16, TILE.stone), TRS(cx, h + 0.08, cz), col('#a09c94'));
  snowCap(ctx, cx, h + 0.16, cz, w + 0.1, d + 0.1, 0.1);
  const F = TRS(cx, 0, cz, 0, alongX ? 0 : Math.PI / 2, 0);
  if (L > 7) {
    const n = Math.round(L / 6);
    for (let i = 0; i <= n; i++) {
      const x = -L / 2 + L * i / n + (i === 0 ? 0.35 : i === n ? -0.35 : 0);
      B.add('brick', boxGeo(0.7, h + 0.4, T + 0.3, TILE.brick), at(F, x, (h + 0.4) / 2, 0));
      B.add('stone', boxGeo(0.85, 0.14, T + 0.45), at(F, x, h + 0.47, 0), col('#a09c94'));
      B.add('snow', boxGeo(0.8, 0.12, T + 0.4), at(F, x, h + 0.6, 0));
    }
  }
  for (const s of [-1, 1]) {
    const p = new THREE.Vector3(0, 0, s * (T / 2 + 0.1)).applyMatrix4(F);
    drift(ctx, p.x, p.z, L, alongX, 0.45);
  }
  // reflektory na obvodové zdi
  const perim = Math.abs(Math.abs(alongX ? cz : cx) - WORLD.half) < 1.5;
  if (perim && L > 20) {
    const inward = alongX ? (-Math.sign(cz) || 1) : (-Math.sign(cx) || 1);
    const side = alongX ? inward : -inward;
    for (let x = -L / 2 + 10; x < L / 2 - 5; x += 18) {
      B.add('dark', boxGeo(0.4, 0.3, 0.5), at(F, x, h - 1.2, side * (T / 2 + 0.25)));
      glowBox(ctx, at(F, x, h - 1.32, side * (T / 2 + 0.3)), 0.32, 0.06, 0.4, 0xfff0d0, 3);
      const p = new THREE.Vector3(x, h - 1.4, side * (T / 2 + 0.5)).applyMatrix4(F);
      haloAt(ctx, p, 0xffe8c0, 1.6);
      const gp = new THREE.Vector3(x, 0, side * (T / 2 + 3.5)).applyMatrix4(F);
      lightPool(ctx, gp.x, gp.z, 4, 0xffe0b0, 0.3);
    }
  }
}
function buildSnowWall(ctx, b) {
  const { w, h, d, cx, cz, y0 } = boxInfo(b);
  const alongX = w >= d;
  const r = Math.min(Math.min(w, d) / 2, 0.45);
  ctx.B.add('snowPacked', boxGeo(w, h - r, d, TILE.snowPacked), TRS(cx, y0 + (h - r) / 2, cz));
  const g = cylGeo(r, r, Math.max(w, d), 12, false, TILE.snowPacked);
  ctx.B.add('snowPacked', g, TRS(cx, y0 + h - r, cz, alongX ? 0 : Math.PI / 2, 0, Math.PI / 2, 1, 1, Math.min(w, d) / 2 / r));
  // zaoblené konce
  const L = Math.max(w, d);
  for (const s of [-1, 1]) {
    const sg = new THREE.SphereGeometry(r, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    const ex = alongX ? cx + s * (L / 2 - r * 0.6) : cx, ez = alongX ? cz : cz + s * (L / 2 - r * 0.6);
    ctx.B.add('snowPacked', sg, TRS(ex, y0 + h - r, ez, 0, 0, 0, Math.min(w, d) / 2 / r, 1, Math.min(w, d) / 2 / r));
  }
  drift(ctx, alongX ? cx : cx + d * 0, alongX ? cz + d / 2 : cz, 0.01, alongX, 0.01);
}
const RIBBON_FOR = { '#d2302f': '#f0c040', '#2fae5a': '#c8102e', '#2f7dd2': '#e8eef8', '#e6b422': '#c8102e', '#9b3fd2': '#f0c040' };
function giftAt(ctx, M, w, h, d, color, snow = true) {
  const B = ctx.B;
  const c = col(color);
  const rc = col(RIBBON_FOR[color] || '#f0c040');
  B.add('giftPaper', boxGeo(w, h, d), new THREE.Matrix4().multiplyMatrices(M, TRS(0, h / 2, 0)), c);
  const rw = Math.min(w, d) * 0.16;
  B.add('ribbon', boxGeo(w + 0.02, h + 0.02, rw), new THREE.Matrix4().multiplyMatrices(M, TRS(0, h / 2, 0)), rc);
  B.add('ribbon', boxGeo(rw, h + 0.02, d + 0.02), new THREE.Matrix4().multiplyMatrices(M, TRS(0, h / 2, 0)), rc);
  if (snow) B.add('snow', boxGeo(w * 0.8, 0.03, d * 0.8), new THREE.Matrix4().multiplyMatrices(M, TRS(0, h + 0.015, 0)));
  const s = Math.min(w, d);
  for (const k of [-1, 1]) {
    const loop = new THREE.TorusGeometry(s * 0.13, s * 0.035, 6, 14);
    B.add('ribbon', loop, new THREE.Matrix4().multiplyMatrices(M, TRS(k * s * 0.11, h + s * 0.1, 0, 0, Math.PI / 4, k * 0.6, 1, 1, 1)), rc);
  }
  B.add('ribbon', new THREE.SphereGeometry(s * 0.06, 8, 6), new THREE.Matrix4().multiplyMatrices(M, TRS(0, h + s * 0.03, 0)), rc);
}
function buildGift(ctx, b) {
  const { w, h, d, cx, cz, y0, y1 } = boxInfo(b);
  giftAt(ctx, TRS(cx, y0, cz), w, h, d, b.color || '#d2302f', ctx.sky(cx, cz, y1, b));
}
function buildCrate(ctx, b) {
  const { w, h, d, cx, cy, cz, y1 } = boxInfo(b);
  ctx.B.add('crate', boxGeo(w, h, d), TRS(cx, cy, cz));
  if (ctx.sky(cx, cz, y1, b)) ctx.B.add('snow', boxGeo(w - 0.06, 0.04, d - 0.06), TRS(cx, y1 + 0.02, cz));
}
function buildRock(ctx, b) {
  const { w, h, d, cx, cz, y0 } = boxInfo(b);
  const seed = hashStr(`${cx},${cz}`);
  let g = new THREE.IcosahedronGeometry(1, ctx.q.std ? 3 : 2);
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g);
  const pos = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    const n = fbm2(v.x * 2.2 + seed % 97, v.z * 2.2 + v.y * 1.7, 3);
    const n2 = vnoise2(v.x * 6 + v.y * 3, v.z * 6 - v.y * 2);
    const r = 0.82 + n * 0.32 + n2 * 0.1;
    let x = v.x * r * w / 2, z = v.z * r * d / 2;
    let y = v.y >= 0 ? v.y * r * h : v.y * 0.25;
    x = Math.max(-w / 2 * 1.04, Math.min(w / 2 * 1.04, x));
    z = Math.max(-d / 2 * 1.04, Math.min(d / 2 * 1.04, z));
    y = Math.min(h * 1.02, y);
    pos.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) { uv[i * 2] = (pos.getX(i) + pos.getZ(i)) / TILE.rock; uv[i * 2 + 1] = pos.getY(i) / TILE.rock; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  // sněhová čepice z trojúhelníků směřujících nahoru
  const idx = g.index.array, nrm = g.attributes.normal;
  const sp = [], sn = [], su = [];
  const a = new THREE.Vector3(), bb = new THREE.Vector3(), c = new THREE.Vector3(), fn = new THREE.Vector3();
  for (let t = 0; t < idx.length; t += 3) {
    a.fromBufferAttribute(pos, idx[t]); bb.fromBufferAttribute(pos, idx[t + 1]); c.fromBufferAttribute(pos, idx[t + 2]);
    fn.subVectors(c, bb).cross(new THREE.Vector3().subVectors(a, bb)).normalize();
    if (fn.y < 0.55) continue;
    for (const k of [idx[t], idx[t + 1], idx[t + 2]]) {
      const ny = nrm.getY(k);
      sp.push(pos.getX(k) + nrm.getX(k) * 0.05, pos.getY(k) + 0.03 + nrm.getY(k) * 0.05, pos.getZ(k) + nrm.getZ(k) * 0.05);
      sn.push(nrm.getX(k) * 0.5, ny * 0.5 + 0.5, nrm.getZ(k) * 0.5);
      su.push(pos.getX(k) / TILE.snow, pos.getZ(k) / TILE.snow);
    }
  }
  const rc = col('#a49c92').lerp(col('#8a8c92'), (seed % 100) / 100);
  ctx.B.add('rock', g, TRS(cx, y0, cz), rc);
  if (sp.length) {
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    sg.setAttribute('normal', new THREE.Float32BufferAttribute(sn, 3));
    sg.attributes.normal.array.forEach((_, i, arr) => { if (i % 3 === 2) { const l = Math.hypot(arr[i - 2], arr[i - 1], arr[i]) || 1; arr[i - 2] /= l; arr[i - 1] /= l; arr[i] /= l; } });
    sg.setAttribute('uv', new THREE.Float32BufferAttribute(su, 2));
    ctx.B.add('snow', sg, TRS(cx, y0, cz));
  }
}
function buildContainer(ctx, b) {
  const { w, h, d, cx, cz, y0 } = boxInfo(b);
  const B = ctx.B;
  const c = col(b.color || '#2f7dd2');
  B.add('corrugated', boxGeo(w - 0.1, h - 0.16, d - 0.1, TILE.corrugated), TRS(cx, y0 + h / 2, cz), c);
  const alongX = w >= d;
  const F = TRS(cx, y0, cz, 0, alongX ? 0 : Math.PI / 2, 0);
  const L = Math.max(w, d), T = Math.min(w, d);
  const dc = darker(c, 0.6);
  for (const y of [0.08, h - 0.08]) for (const s of [-1, 1]) B.add('paint', boxGeo(L, 0.16, 0.12), at(F, 0, y, s * (T / 2 - 0.06)), dc);
  for (const y of [0.08, h - 0.08]) for (const s of [-1, 1]) B.add('paint', boxGeo(0.12, 0.16, T), at(F, s * (L / 2 - 0.06), y, 0), dc);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    B.add('paint', boxGeo(0.14, h, 0.14), at(F, sx * (L / 2 - 0.07), h / 2, sz * (T / 2 - 0.07)), dc);
    for (const y of [0.1, h - 0.1]) B.add('dark', boxGeo(0.2, 0.18, 0.2), at(F, sx * (L / 2 - 0.08), y, sz * (T / 2 - 0.08)));
  }
  // dveře na čele: tyče a zámky
  for (let i = 0; i < 4; i++) {
    const z = -T / 2 + T * (i + 0.5) / 4;
    B.add('metal', cylGeo(0.03, 0.03, h - 0.3, 6), at(F, L / 2 + 0.01, h / 2, z), col('#888c90'));
    B.add('metal', boxGeo(0.06, 0.12, 0.08), at(F, L / 2 + 0.03, h * 0.45, z), col('#606468'));
  }
  B.add('paint', boxGeo(0.02, h - 0.3, 0.04), at(F, L / 2 - 0.02, h / 2, 0), darker(c, 0.4));
  if (ctx.sky(cx, cz, y0 + h, b)) B.add('snow', boxGeo(L - 0.2, 0.12, T - 0.2, TILE.snow), at(F, 0, h + 0.06, 0));
  if (y0 < 0.01) {
    drift(ctx, ...(() => { const p = new THREE.Vector3(0, 0, T / 2 + 0.05).applyMatrix4(F); return [p.x, p.z]; })(), L, alongX, 0.35);
    drift(ctx, ...(() => { const p = new THREE.Vector3(0, 0, -T / 2 - 0.05).applyMatrix4(F); return [p.x, p.z]; })(), L, alongX, 0.35);
  }
}
function buildStep(ctx, b) {
  const { w, h, d, cx, cz, cy, y1 } = boxInfo(b);
  ctx.B.add('planks', boxGeo(w, h, d, TILE.planks), TRS(cx, cy, cz), col('#d8c0a0'));
  ctx.B.add('metal', boxGeo(w + 0.02, 0.05, d + 0.02), TRS(cx, y1 - 0.025, cz), col('#8a9098'));
}
function buildPlatform(ctx, b, o = {}) {
  const { w, h, d, cx, cz, y0, y1 } = boxInfo(b);
  const B = ctx.B;
  // rošt nahoře i dole
  const top = new THREE.PlaneGeometry(w, d);
  scaleUV(top, w / TILE.metal, d / TILE.metal);
  B.add('grate', top, TRS(cx, y1, cz, -Math.PI / 2, 0, 0));
  const bot = new THREE.PlaneGeometry(w, d);
  scaleUV(bot, w / TILE.metal, d / TILE.metal);
  B.add('grate', bot, TRS(cx, y0 + 0.02, cz, Math.PI / 2, 0, 0));
  const steel = col('#5a6068'), yel = col('#e0b020');
  // obvodové nosníky
  B.add('metal', boxGeo(w, h, 0.1), TRS(cx, (y0 + y1) / 2, cz - d / 2 + 0.05), steel);
  B.add('metal', boxGeo(w, h, 0.1), TRS(cx, (y0 + y1) / 2, cz + d / 2 - 0.05), steel);
  B.add('metal', boxGeo(0.1, h, d), TRS(cx - w / 2 + 0.05, (y0 + y1) / 2, cz), steel);
  B.add('metal', boxGeo(0.1, h, d), TRS(cx + w / 2 - 0.05, (y0 + y1) / 2, cz), steel);
  B.add('metal', boxGeo(w - 0.2, h * 0.6, 0.06), TRS(cx, (y0 + y1) / 2, cz), steel);
  // podpěry (jen vizuální, tenké)
  const nx = Math.max(1, Math.round(w / 3)), nz = Math.max(1, Math.round(d / 3));
  if (o.posts !== false) for (let i = 0; i <= nx; i++) for (let k = 0; k <= nz; k++) {
    if (i !== 0 && i !== nx && k !== 0 && k !== nz) continue;
    const x = cx - w / 2 + 0.1 + (w - 0.2) * i / nx, z = cz - d / 2 + 0.1 + (d - 0.2) * k / nz;
    B.add('metal', boxGeo(0.1, y0, 0.1), TRS(x, y0 / 2, z), steel);
    B.add('metal', boxGeo(0.24, 0.02, 0.24), TRS(x, 0.01, z), steel);
  }
  // diagonální ztužení po obvodu
  if (o.posts !== false) for (const s of [-1, 1]) {
    const len = Math.hypot(w / nx, y0 * 0.8);
    for (let i = 0; i < nx; i++) {
      const x = cx - w / 2 + (w * (i + 0.5)) / nx;
      B.add('metal', boxGeo(len, 0.05, 0.03), TRS(x, y0 * 0.5, cz + s * (d / 2 - 0.1), 0, 0, Math.atan2(y0 * 0.8, w / nx) * (i % 2 ? 1 : -1)), steel);
    }
  }
  // zábradlí – vynechá strany, kam vedou schody
  const steps = BOXES.filter((o) => o.k === 'step');
  const nearStep = (x, z) => steps.some((s) => x > s.min[0] - 0.7 && x < s.max[0] + 0.7 && z > s.min[2] - 0.7 && z < s.max[2] + 0.7);
  const edges = [
    [[cx - w / 2 + 0.05, cz - d / 2 + 0.05], [cx + w / 2 - 0.05, cz - d / 2 + 0.05]],
    [[cx - w / 2 + 0.05, cz + d / 2 - 0.05], [cx + w / 2 - 0.05, cz + d / 2 - 0.05]],
    [[cx - w / 2 + 0.05, cz - d / 2 + 0.05], [cx - w / 2 + 0.05, cz + d / 2 - 0.05]],
    [[cx + w / 2 - 0.05, cz - d / 2 + 0.05], [cx + w / 2 - 0.05, cz + d / 2 - 0.05]],
  ];
  if (o.rail !== false) for (const [p0, p1] of edges) {
    const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    const n = Math.max(1, Math.round(len / 0.5));
    let run = null;
    const flush = (endT) => {
      if (!run) return;
      const t0 = run, t1 = endT;
      if (t1 - t0 > 0.05) {
        const ax = p0[0] + (p1[0] - p0[0]) * t0, az = p0[1] + (p1[1] - p0[1]) * t0;
        const bx = p0[0] + (p1[0] - p0[0]) * t1, bz = p0[1] + (p1[1] - p0[1]) * t1;
        const rl = Math.hypot(bx - ax, bz - az), ang = Math.atan2(-(bz - az), bx - ax);
        for (const y of [0.55, 1.05]) B.add('paint', boxGeo(rl, 0.05, 0.05), TRS((ax + bx) / 2, y1 + y, (az + bz) / 2, 0, ang, 0), yel);
        const np = Math.max(1, Math.round(rl / 1.5));
        for (let i = 0; i <= np; i++) {
          const x = ax + (bx - ax) * i / np, z = az + (bz - az) * i / np;
          B.add('paint', boxGeo(0.05, 1.05, 0.05), TRS(x, y1 + 0.525, z), yel);
        }
      }
      run = null;
    };
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = p0[0] + (p1[0] - p0[0]) * t, z = p0[1] + (p1[1] - p0[1]) * t;
      if (nearStep(x, z)) flush(Math.max(0, t - 1 / n));
      else if (run === null) run = t;
    }
    flush(1);
  }
}
function buildConveyor(ctx, b) {
  const { w, h, d, cx, cz, y0 } = boxInfo(b);
  const B = ctx.B;
  const alongX = w >= d;
  const L = Math.max(w, d), D = Math.min(w, d);
  const F = TRS(cx, y0, cz, 0, alongX ? 0 : Math.PI / 2, 0);
  const frame = col('#3e5a74'), steel = col('#8a9098');
  B.add('paint', boxGeo(L - 0.1, h * 0.7, D - 0.14), at(F, 0, h * 0.4, 0), darker(frame, 0.8));
  for (const s of [-1, 1]) {
    B.add('paint', boxGeo(L, 0.24, 0.08), at(F, 0, h - 0.12, s * (D / 2 - 0.04)), frame);
    B.add('paint', boxGeo(L, 0.04, 0.04), at(F, 0, h * 0.55, s * (D / 2 - 0.02)), col('#e0b020'));
  }
  const belt = boxGeo(L - 0.3, 0.06, D - 0.16);
  scaleUV(belt, 1, 1);
  const bu = belt.attributes.uv;
  for (let i = 0; i < bu.count; i++) bu.setXY(i, bu.getX(i) * (L - 0.3) / TILE.rubber, bu.getY(i) * (D - 0.16) / TILE.rubber);
  B.add('rubber', belt, at(F, 0, h - 0.06, 0));
  for (const s of [-1, 1]) B.add('metal', cylGeo(0.14, 0.14, D - 0.1, 12), at(F, s * (L / 2 - 0.15), h - 0.14, 0, Math.PI / 2, 0, 0), steel);
  for (let x = -L / 2 + 1.2; x < L / 2 - 1; x += 2.6) {
    for (const s of [-1, 1]) B.add('paint', boxGeo(0.12, 0.12, 0.12), at(F, x, 0.06, s * (D / 2 - 0.1)), darker(frame, 0.6));
  }
  // dárky na pásu
  const cols = ['#d2302f', '#2fae5a', '#2f7dd2', '#e6b422', '#9b3fd2'];
  const n = Math.max(2, Math.floor(L / 3));
  for (let i = 0; i < n; i++) {
    const x = -L / 2 + 1 + (L - 2) * (i + ctx.rnd() * 0.6) / n;
    const s = 0.3 + ctx.rnd() * 0.25;
    giftAt(ctx, at(F, x, h, (ctx.rnd() - 0.5) * (D - 0.4 - s), 0, ctx.rnd() * 1.5, 0), s, s * (0.7 + ctx.rnd() * 0.5), s, cols[i % cols.length], false);
  }
  // výstražné světlo na konci pásu
  const lp = new THREE.Vector3(L / 2 - 0.2, h + 0.35, D / 2 - 0.1).applyMatrix4(F);
  B.add('dark', cylGeo(0.05, 0.05, 0.3, 6), at(F, L / 2 - 0.2, h + 0.15, D / 2 - 0.1));
  ctx.bulbs.add(lp, 3, 2);
}
function buildMachine(ctx, b) {
  const { w, h, d, cx, cz, y0 } = boxInfo(b);
  const B = ctx.B;
  const F = TRS(cx, y0, cz, 0, 0, 0);
  const red = col('#b3242a'), green = col('#1f6a3a');
  const bodyH = h * 0.72;
  B.add('paint', boxGeo(w, bodyH, d), at(F, 0, bodyH / 2, 0), red);
  B.add('paint', boxGeo(w + 0.06, 0.15, d + 0.06), at(F, 0, 0.075, 0), darker(red, 0.5));
  B.add('gold', boxGeo(w + 0.04, 0.08, d + 0.04), at(F, 0, bodyH - 0.1, 0));
  B.add('gold', boxGeo(w + 0.04, 0.06, d + 0.04), at(F, 0, bodyH * 0.45, 0));
  // násypka
  const hopper = new THREE.CylinderGeometry(w * 0.36, w * 0.18, h - bodyH - 0.05, 16, 1, true);
  B.add('metal', hopper, at(F, -w * 0.12, bodyH + (h - bodyH) / 2, -d * 0.1), col('#b0b6bc'));
  B.add('metal', new THREE.TorusGeometry(w * 0.36, 0.04, 6, 20), at(F, -w * 0.12, h - 0.05, -d * 0.1, Math.PI / 2, 0, 0), col('#d0d4d8'));
  B.add('snow', new THREE.CircleGeometry(w * 0.34, 16), at(F, -w * 0.12, h - 0.25, -d * 0.1, -Math.PI / 2, 0, 0));
  // komínek s cukrovým pruhem
  B.add('candy', scaleUV(cylGeo(0.13, 0.13, h - bodyH + 0.3, 10), 1, 2), at(F, w * 0.3, bodyH + (h - bodyH + 0.3) / 2, d * 0.28));
  // ovládací panel se světly
  const fs = faces(cx, cz, w, d);
  for (const [fi, f] of fs.entries()) {
    const PF = new THREE.Matrix4().multiplyMatrices(TRS(0, y0, 0), f.F);
    B.add('paint', boxGeo(w * 0.6, bodyH * 0.35, 0.08), at(PF, 0, bodyH * 0.68, 0.04), col('#22262c'));
    for (let i = 0; i < 5; i++) {
      const p = new THREE.Vector3(-w * 0.24 + i * w * 0.12, bodyH * 0.74, 0.1).applyMatrix4(PF);
      ctx.bulbs.add(p, (i + fi) % 5, 2);
    }
    B.add('clock', new THREE.CircleGeometry(0.16, 16), at(PF, w * 0.22, bodyH * 0.6, 0.09));
    B.add('paint', boxGeo(0.5, 0.5, 0.06), at(PF, -w * 0.25, bodyH * 0.25, 0.03), green);
  }
  // trubky
  for (const s of [-1, 1]) B.add('candy', scaleUV(new THREE.TorusGeometry(0.5, 0.08, 8, 16, Math.PI), 6, 1), at(F, s * (w / 2 + 0.02), bodyH * 0.55, 0, 0, Math.PI / 2, 0));
  ctx.bulbs.add(new THREE.Vector3(cx + w * 0.3, y0 + h + 0.4, cz + d * 0.28), 0, 2);
}
function buildBoard(ctx, b) {
  const { w, h, d, cx, cz, y0 } = boxInfo(b);
  const B = ctx.B;
  B.add('paint', boxGeo(w, h - 0.08, d), TRS(cx, y0 + (h - 0.08) / 2, cz), col('#eef2f6'));
  B.add('paint', boxGeo(w + 0.02, 0.18, d + 0.02), TRS(cx, y0 + 0.09, cz), col('#e0b020'));
  B.add('paint', boxGeo(w + 0.08, 0.08, d + 0.08), TRS(cx, y0 + h - 0.04, cz), col('#c8102e'));
  B.add('snow', boxGeo(w * 0.6, 0.03, d * 0.9), TRS(cx, y0 + h + 0.015, cz));
}
function buildPier(ctx, b) {
  const { w, h, d, cx, cz, y0, y1 } = boxInfo(b);
  const B = ctx.B;
  const alongX = w >= d;
  const deck = boxGeo(w, 0.14, d, TILE.planks, alongX);
  const open = !ctx.sky || ctx.sky(cx, cz, y1, b);
  B.add('planks', deck, TRS(cx, y1 - 0.07, cz), col('#c8b8a0'));
  const L = Math.max(w, d), T = Math.min(w, d);
  const F = TRS(cx, 0, cz, 0, alongX ? 0 : Math.PI / 2, 0);
  for (const s of [-1, 1]) B.add('planks', boxGeo(L, 0.22, 0.14, TILE.planks), at(F, 0, y1 - 0.25, s * (T / 2 - 0.1)), col('#8a7058'));
  const n = Math.max(1, Math.round(L / 2));
  for (let i = 0; i <= n; i++) for (const s of [-1, 1]) {
    const x = -L / 2 + 0.15 + (L - 0.3) * i / n;
    B.add('bark', cylGeo(0.11, 0.12, y1 - y0 + 0.5, 8, false, TILE.bark), at(F, x, y0 + (y1 - y0) / 2 - 0.1, s * (T / 2 - 0.12)), col('#7a6450'));
    if (i === 0 || i === n) {
      B.add('bark', cylGeo(0.12, 0.12, 0.5, 8, false, TILE.bark), at(F, x, y1 + 0.25, s * (T / 2 - 0.12)), col('#7a6450'));
      if (open) B.add('snow', new THREE.SphereGeometry(0.13, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), at(F, x, y1 + 0.5, s * (T / 2 - 0.12), 0, 0, 0, 1, 0.5, 1));
    }
  }
  // sníh na krajích prken
  if (open) for (const s of [-1, 1]) B.add('snow', boxGeo(L, 0.05, 0.3), at(F, 0, y1 + 0.02, s * (T / 2 - 0.15)));
}
function buildLogPile(ctx, b) {
  const { w, h, d, cx, cz, y0 } = boxInfo(b);
  const alongX = w >= d;
  const L = Math.max(w, d), T = Math.min(w, d);
  const F = TRS(cx, y0, cz, 0, alongX ? 0 : Math.PI / 2, 0);
  const r = T / 6;
  const rows = [];
  for (let k = 0; k < 3; k++) {
    const cnt = 3 - k;
    const y = r + k * Math.sqrt(3) * r;
    if (y + r > h + 0.15) break;
    rows.push([cnt, y]);
  }
  const bc = col('#9a7a5a');
  let topY = 0;
  for (const [cnt, y] of rows) {
    for (let i = 0; i < cnt; i++) {
      const z = (i - (cnt - 1) / 2) * 2 * r;
      const len = L - 0.05 - ctx.rnd() * 0.25;
      const off = (ctx.rnd() - 0.5) * 0.15;
      const rr = r * (0.92 + ctx.rnd() * 0.08);
      ctx.B.add('bark', cylGeo(rr, rr, len, 10, true, TILE.bark), at(F, off, y, z, 0, 0, Math.PI / 2), bc);
      for (const e of [-1, 1]) ctx.B.add('logEnd', new THREE.CircleGeometry(rr, 10), at(F, off + e * len / 2, y, z, 0, e * Math.PI / 2, 0));
      topY = y;
    }
  }
  ctx.B.add('snow', cylGeo(r * 0.75, r * 0.75, L - 0.3, 8, true, TILE.snow), at(F, 0, topY + r * 0.6, 0, 0, 0, Math.PI / 2, 1, 0.5, 1));
}

// ----------------------------------------------------------------- víceúrovňové stavby (zdi s otvory, podlahy, schody…)
// box s UV ve světových souřadnicích – textura plynule navazuje mezi sousedními kusy zdi
function worldBoxGeo(x0, y0, z0, x1, y1, z1, tile) {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const nx = n.getX(i), ny = n.getY(i);
    if (Math.abs(ny) > 0.5) uv.setXY(i, x / tile, z / tile);
    else if (Math.abs(nx) > 0.5) uv.setXY(i, z / tile, y / tile);
    else uv.setXY(i, x / tile, y / tile);
  }
  return g;
}
const WALL_MAT = {
  plaster: ['plaster', '#e6dcc4'], brick: ['brick', null], stone: ['stone', '#cfc7b6'], clapboard: ['clapboard', '#7a5a3a'],
  planks: ['planks', '#9a7452'], concrete: ['concreteWall', '#b8b4ac'], corrugated: ['corrugated', '#8a9098'], metal: ['metal', '#7a8088'],
  rock: ['rock', '#9a948c'], sandstone: ['sandstone', '#f0e0c0'],
};
function wallMat(b) {
  const [key, def] = WALL_MAT[b.mat] || WALL_MAT.plaster;
  return { key, color: key === 'brick' ? null : col(b.color || def || '#cccccc'), tile: TILE[key === 'concreteWall' ? 'concreteW' : key] || 2.5 };
}
// Je nad bodem (x, z) od výšky y volné nebe? (pro sníh a rampouchy)
function makeSkyTest() {
  const tops = BOXES.filter((b) => b.k !== 'col' || b.max[1] - b.min[1] < 3);
  return (x, z, y, self = null) => {
    for (const b of tops) {
      if (b === self || b.min[1] < y - 0.02) continue;
      if (x > b.min[0] && x < b.max[0] && z > b.min[2] && z < b.max[2]) return false;
    }
    for (const r of ROOF_RECTS) if (r.y >= y - 0.02 && x > r.x1 && x < r.x2 && z > r.z1 && z < r.z2) return false;
    return true;
  };
}
const ROOF_RECTS = [];

function buildBWall(ctx, b) {
  const { w, h, d, cx, cz, y0, y1 } = boxInfo(b);
  const B = ctx.B;
  const m = wallMat(b);
  B.add(m.key, worldBoxGeo(b.min[0], y0, b.min[2], b.max[0], y1, b.max[2], m.tile), null, m.color);
  const alongX = w >= d;
  const T = Math.min(w, d);
  // kamenný sokl u omítnutých a dřevěných zdí na zemi
  if (y0 < 0.01 && (b.mat === 'plaster' || b.mat === 'clapboard') && h > 0.6) {
    const sw = alongX ? w : w + 0.06, sd = alongX ? d + 0.06 : d;
    B.add('stone', worldBoxGeo(cx - sw / 2, 0, cz - sd / 2, cx + sw / 2, 0.5, cz + sd / 2, TILE.stone), null, col('#a8a49c'));
  }
  const open = ctx.sky(cx, cz, y1, b);
  if (b.cap && open) {
    if (T <= 0.7 && h < 3) {
      // zídka / atika: krycí deska a sníh
      const cw = alongX ? w + 0.02 : w + 0.14, cd = alongX ? d + 0.14 : d + 0.02;
      B.add('stone', worldBoxGeo(cx - cw / 2, y1, cz - cd / 2, cx + cw / 2, y1 + 0.08, cz + cd / 2, TILE.stone), null, col('#a29c92'));
      snowCap(ctx, cx, y1 + 0.08, cz, cw - 0.04, cd - 0.04, 0.08);
    } else {
      snowCap(ctx, cx, y1, cz, w + 0.04, d + 0.04, 0.1);
    }
  }
  if (y0 < 0.01 && open && h > 0.85) {
    for (const s of [-1, 1]) {
      if (alongX) drift(ctx, cx, cz + s * (d / 2 + 0.06), w, true, 0.35);
      else drift(ctx, cx + s * (w / 2 + 0.06), cz, d, false, 0.35);
    }
  }
}

function buildFloor(ctx, b) {
  const { w, h, d, cx, cz, y0, y1 } = boxInfo(b);
  const B = ctx.B;
  const mat = b.mat || 'planks';
  const key = mat === 'concrete' ? 'concreteWall' : mat === 'metal' ? 'metal' : mat === 'stone' ? 'stone' : mat === 'sandstone' ? 'sandstone' : 'planks';
  const c = col(b.color || (mat === 'sandstone' ? '#e6d2ac' : mat === 'stone' ? '#b0aa9e' : mat === 'concrete' ? '#a8a49c' : mat === 'metal' ? '#6a7078' : '#a07850'));
  const tile = TILE[key === 'concreteWall' ? 'concreteW' : key] || 2;
  if (mat === 'grate') {
    // ocelový rošt (jako ochoz) – zábradlí a sloupy jsou samostatné kvádry
    buildPlatform(ctx, b, { rail: false, posts: false });
    return;
  }
  B.add(key, worldBoxGeo(b.min[0], y0, b.min[2], b.max[0], y1, b.max[2], tile), null, c);
  // trámy pod dřevěnou podlahou
  if (key === 'planks' && h < 0.6 && y0 > 1.5) {
    const alongX = w < d;
    const n = Math.max(1, Math.floor((alongX ? w : d) / 1.6));
    for (let i = 0; i < n; i++) {
      const u = -((alongX ? w : d) / 2) + (i + 0.5) * ((alongX ? w : d) / n);
      if (alongX) B.add('planks', boxGeo(0.18, 0.22, d - 0.1, TILE.planks), TRS(cx + u, y0 - 0.11, cz), darker(c, 0.6));
      else B.add('planks', boxGeo(w - 0.1, 0.22, 0.18, TILE.planks), TRS(cx, y0 - 0.11, cz + u), darker(c, 0.6));
    }
  }
  const open = ctx.sky(cx, cz, y1, b);
  if ((b.snow || b.k === 'bridge') && open) {
    B.add('snow', worldBoxGeo(b.min[0] + 0.04, y1, b.min[2] + 0.04, b.max[0] - 0.04, y1 + 0.05, b.max[2] - 0.04, TILE.snow));
  }
  if (b.k === 'bridge' && open) {
    // rampouchy pod okraji mostu
    for (const s of [-1, 1]) {
      const alongX = w >= d;
      const a = alongX ? new THREE.Vector3(b.min[0], y0, cz + s * d / 2) : new THREE.Vector3(cx + s * w / 2, y0, b.min[2]);
      const e = alongX ? new THREE.Vector3(b.max[0], y0, cz + s * d / 2) : new THREE.Vector3(cx + s * w / 2, y0, b.max[2]);
      icicles(ctx, a, e);
    }
  }
}

function buildStepBox(ctx, b) {
  const { cx, cz, y0, y1 } = boxInfo(b);
  const B = ctx.B;
  const mat = b.mat || 'planks';
  if (mat === 'metal') {
    B.add('metal', worldBoxGeo(b.min[0], y0, b.min[2], b.max[0], y1, b.max[2], TILE.metal), null, col(b.color || '#6a7078'));
    B.add('paint', boxGeo(b.max[0] - b.min[0] + 0.02, 0.05, b.max[2] - b.min[2] + 0.02), TRS(cx, y1 - 0.02, cz), col('#e0b020'));
    return;
  }
  const key = mat === 'stone' ? 'stone' : mat === 'concrete' ? 'concreteWall' : 'planks';
  const tile = key === 'stone' ? TILE.stone : key === 'planks' ? TILE.planks : TILE.concreteW;
  B.add(key, worldBoxGeo(b.min[0], y0, b.min[2], b.max[0], y1, b.max[2], tile), null, col(b.color || (key === 'stone' ? '#a8a296' : '#9a7452')));
  if (ctx.sky(cx, cz, y1, b)) B.add('snow', worldBoxGeo(b.min[0] + 0.03, y1, b.min[2] + 0.03, b.max[0] - 0.03, y1 + 0.04, b.max[2] - 0.03, TILE.snow));
}

function buildRailing(ctx, b) {
  const { w, h, d, cx, cz, y0, y1 } = boxInfo(b);
  const B = ctx.B;
  const alongX = w >= d;
  const L = Math.max(w, d);
  const F = TRS(cx, y0, cz, 0, alongX ? 0 : Math.PI / 2, 0);
  const open = ctx.sky(cx, cz, y1, b);
  if (b.mat === 'stone') {
    const c = col(b.color || '#b4ad9f');
    B.add('stone', worldBoxGeo(b.min[0], y0, b.min[2], b.max[0], y1 - 0.1, b.max[2], TILE.stone), null, c);
    B.add('stone', boxGeo(L + 0.04, 0.1, Math.min(w, d) + 0.12), at(F, 0, h - 0.05, 0), darker(c, 0.9));
    if (open) snowCap(ctx, cx, y1, cz, alongX ? L : Math.min(w, d) + 0.08, alongX ? Math.min(w, d) + 0.08 : L, 0.06);
    return;
  }
  const metal = b.mat === 'metal';
  const rc = metal ? col('#e0b020') : col(b.color || '#7a5a3a');
  const key = metal ? 'paint' : 'planks';
  const n = Math.max(1, Math.round(L / 1.3));
  for (let i = 0; i <= n; i++) B.add(key, boxGeo(0.09, h, 0.09, metal ? 0 : TILE.planks), at(F, -L / 2 + 0.05 + (L - 0.1) * i / n, h / 2, 0), rc);
  B.add(key, boxGeo(L, 0.08, 0.12, metal ? 0 : TILE.planks), at(F, 0, h - 0.04, 0), rc);
  B.add(key, boxGeo(L, 0.06, 0.06, metal ? 0 : TILE.planks), at(F, 0, h * 0.5, 0), rc);
  if (open && !metal) B.add('snow', boxGeo(L - 0.05, 0.05, 0.12), at(F, 0, h + 0.025, 0));
  if (!metal && open) ctx.bulbs.string(new THREE.Vector3(-L / 2 + 0.1, h - 0.1, 0.08).applyMatrix4(F), new THREE.Vector3(L / 2 - 0.1, h - 0.1, 0.08).applyMatrix4(F), 0.12, 0.4, 1, null, 1.3);
}

function buildTerrain(ctx, b) {
  const { w, d, cx, cz, y0, y1 } = boxInfo(b);
  const B = ctx.B;
  const style = b.style || 'snow';
  const seed = hashStr(`${cx},${cz},${y1}`);
  if (style === 'stone') B.add('stone', worldBoxGeo(b.min[0], y0, b.min[2], b.max[0], y1, b.max[2], TILE.stone), null, col('#a49e92'));
  else if (style === 'sand') B.add('sand', worldBoxGeo(b.min[0], y0, b.min[2], b.max[0], y1, b.max[2], TILE.sand), null, col('#e8d0a4'));
  else if (style === 'drift') B.add('snowPacked', worldBoxGeo(b.min[0], y0, b.min[2], b.max[0], y1, b.max[2], TILE.snowPacked), null, col('#dfe7f2'));
  else B.add('rock', worldBoxGeo(b.min[0], y0, b.min[2], b.max[0], y1, b.max[2], TILE.rock), null, col('#9a948c').lerp(col('#7e848c'), (seed % 100) / 100));
  const open = ctx.sky(cx, cz, y1, b);
  if (!open) return;
  // sněhová čepice se zaobleným okrajem (jen tam, kde okraj není přikrytý vyšším blokem)
  const t = style === 'cliff' ? 0.08 : 0.12;
  B.add(style === 'cliff' ? 'snow' : 'snowPacked', worldBoxGeo(b.min[0] - 0.03, y1, b.min[2] - 0.03, b.max[0] + 0.03, y1 + t, b.max[2] + 0.03, TILE.snowPacked));
  const r = 0.16;
  const edges = [
    [cx, b.min[2], w, true], [cx, b.max[2], w, true], [b.min[0], cz, d, false], [b.max[0], cz, d, false],
  ];
  for (const [ex, ez, len, ax] of edges) {
    // okraj zakrytý sousedem stejné nebo vyšší výšky → bez valu
    const ox = ax ? 0 : (ex < cx ? -0.3 : 0.3), oz = ax ? (ez < cz ? -0.3 : 0.3) : 0;
    if (!ctx.sky(ex + ox, ez + oz, y1 - 0.05)) continue;
    const g = cylGeo(r, r, len + 0.06, 8, true, TILE.snow);
    B.add('snow', g, TRS(ex, y1 + t - 0.04, ez, ax ? 0 : Math.PI / 2, 0, Math.PI / 2, 1, 0.7, 1));
  }
  if (y0 < 0.01) {
    for (const [ex, ez, len, ax] of edges) drift(ctx, ex + (ax ? 0 : (ex < cx ? -0.08 : 0.08)), ez + (ax ? (ez < cz ? -0.08 : 0.08) : 0), len, ax, 0.4);
  }
}

function buildShelf(ctx, b) {
  const { w, h, d, cx, cz } = boxInfo(b);
  const B = ctx.B;
  const alongX = w >= d;
  const L = Math.max(w, d), T = Math.min(w, d);
  const F = TRS(cx, 0, cz, 0, alongX ? 0 : Math.PI / 2, 0);
  const blue = col('#2f5f9a'), orange = col('#e07a20');
  const n = Math.max(1, Math.round(L / 2.7));
  for (let i = 0; i <= n; i++) for (const s of [-1, 1]) B.add('paint', boxGeo(0.1, h, 0.1), at(F, -L / 2 + 0.05 + (L - 0.1) * i / n, h / 2, s * (T / 2 - 0.05)), blue);
  const levels = [0.12, h * 0.36, h * 0.68, h - 0.06];
  for (const y of levels) {
    for (const s of [-1, 1]) B.add('paint', boxGeo(L, 0.1, 0.08), at(F, 0, y, s * (T / 2 - 0.05)), orange);
    B.add('planks', boxGeo(L - 0.1, 0.04, T - 0.1, TILE.planks), at(F, 0, y + 0.05, 0), col('#b89868'));
  }
  // zadní síť (zakryje průhled)
  B.add('paint', boxGeo(L - 0.1, h - 0.2, 0.03), at(F, 0, h / 2, 0), col('#2a2e34'));
  // zboží v regálu
  const cols = ['#d2302f', '#2fae5a', '#2f7dd2', '#e6b422', '#9b3fd2'];
  for (let k = 0; k < 3; k++) {
    const yb = levels[k] + 0.07, room = levels[k + 1] - levels[k] - 0.15;
    for (const s of [-1, 1]) {
      let u = -L / 2 + 0.2;
      while (u < L / 2 - 0.5) {
        const bw = 0.5 + ctx.rnd() * 0.6, bh = Math.min(room, 0.35 + ctx.rnd() * 0.5), bd = T / 2 - 0.14;
        if (u + bw > L / 2 - 0.15) break;
        if (ctx.rnd() < 0.82) {
          const M = at(F, u + bw / 2, yb, s * (bd / 2 + 0.03));
          if (ctx.rnd() < 0.45) giftAt(ctx, M, bw * 0.9, bh, bd * 0.9, cols[Math.floor(ctx.rnd() * cols.length)], false);
          else B.add('crate', boxGeo(bw * 0.95, bh, bd), new THREE.Matrix4().multiplyMatrices(M, TRS(0, bh / 2, 0)));
        }
        u += bw + 0.08;
      }
    }
  }
  if (ctx.sky(cx, cz, h, b)) B.add('snow', boxGeo(L - 0.1, 0.04, T - 0.1), at(F, 0, h + 0.02, 0));
}

function buildWagon(ctx, b) {
  const { w, h, d, cx, cz } = boxInfo(b);
  const B = ctx.B;
  const alongX = w >= d;
  const L = Math.max(w, d), T = Math.min(w, d);
  const F = TRS(cx, 0, cz, 0, alongX ? 0 : Math.PI / 2, 0);
  const c = col(b.color || '#8a2a22');
  const steel = col('#2a2e34');
  const base = 0.95;
  // podvozek a kola
  B.add('dark', boxGeo(L - 0.4, 0.35, T - 0.6), at(F, 0, 0.6, 0));
  for (const e of [-1, 1]) {
    B.add('dark', boxGeo(2.2, 0.3, T - 0.5), at(F, e * (L / 2 - 1.6), 0.45, 0));
    for (const a of [-0.7, 0.7]) for (const s of [-1, 1]) {
      B.add('metal', cylGeo(0.42, 0.42, 0.12, 14), at(F, e * (L / 2 - 1.6) + a, 0.42, s * (T / 2 - 0.45), Math.PI / 2, 0, 0), col('#4a4e54'));
    }
    B.add('dark', cylGeo(0.12, 0.12, 0.5, 8), at(F, e * (L / 2 + 0.1), 0.85, 0, 0, 0, Math.PI / 2));
  }
  if (b.open) {
    B.add('planks', boxGeo(L, h - base, T, TILE.planks), at(F, 0, base + (h - base) / 2, 0), c);
    for (let i = 0; i <= Math.round(L / 1.8); i++) for (const s of [-1, 1]) B.add('paint', boxGeo(0.12, h - base, 0.06), at(F, -L / 2 + 0.06 + (L - 0.12) * i / Math.round(L / 1.8), base + (h - base) / 2, s * (T / 2 + 0.03)), darker(c, 0.6));
    // náklad: uhlí a dárky
    B.add('coal', boxGeo(L - 0.3, 0.1, T - 0.3), at(F, 0, h + 0.02, 0));
    const cols = ['#d2302f', '#2fae5a', '#2f7dd2', '#e6b422'];
    for (let i = 0; i < Math.floor(L / 1.6); i++) {
      const s = 0.5 + ctx.rnd() * 0.3;
      giftAt(ctx, at(F, -L / 2 + 0.8 + i * 1.6, h, (ctx.rnd() - 0.5) * (T - 1), 0, ctx.rnd(), 0), s, s * 0.8, s, cols[i % 4]);
    }
  } else {
    B.add('corrugated', boxGeo(L - 0.1, h - base - 0.25, T - 0.1, TILE.corrugated), at(F, 0, base + (h - base - 0.25) / 2, 0), c);
    // zaoblená střecha
    const roof = new THREE.CylinderGeometry(T / 2 + 0.08, T / 2 + 0.08, L + 0.1, 16, 1, false, -Math.PI / 2, Math.PI);
    B.add('paint', roof, at(F, 0, h - 0.25, 0, 0, 0, Math.PI / 2, 1, 1, 0.5), col('#5a5e64'));
    B.add('snow', new THREE.CylinderGeometry(T / 2 + 0.1, T / 2 + 0.1, L - 0.2, 12, 1, true, -Math.PI / 3, Math.PI * 2 / 3), at(F, 0, h - 0.22, 0, 0, 0, Math.PI / 2, 1, 1, 0.5));
    // posuvné dveře
    for (const s of [-1, 1]) {
      B.add('paint', boxGeo(2.0, h - base - 0.5, 0.06), at(F, 0, base + (h - base - 0.25) / 2, s * (T / 2 - 0.02)), darker(c, 0.75));
      B.add('dark', boxGeo(2.4, 0.08, 0.1), at(F, 0, h - 0.45, s * (T / 2)), steel);
    }
    // nápis / věnec
    wreath(ctx, TRS(cx, 0, cz, 0, alongX ? 0 : Math.PI / 2, 0).multiply(TRS(0, 0, T / 2 + 0.04)), 0, base + 1.3, 0.04, 0.35);
  }
  ctx.bulbs.string(new THREE.Vector3(-L / 2 + 0.2, h - 0.1, T / 2 + 0.06).applyMatrix4(F), new THREE.Vector3(L / 2 - 0.2, h - 0.1, T / 2 + 0.06).applyMatrix4(F), 0.18, 0.4, 0);
}

function buildDuct(ctx, b) {
  const { w, h, d, cx, cy, cz, y1 } = boxInfo(b);
  const B = ctx.B;
  B.add('metal', worldBoxGeo(b.min[0], b.min[1], b.min[2], b.max[0], b.max[1], b.max[2], TILE.metal), null, col('#9aa2aa'));
  // spoje po 1,5 m
  const alongX = w >= d;
  const L = Math.max(w, d);
  for (let u = -L / 2 + 0.75; u < L / 2; u += 1.5) {
    if (alongX) B.add('metal', boxGeo(0.06, h + 0.04, d + 0.04), TRS(cx + u, cy, cz), col('#7a828a'));
    else B.add('metal', boxGeo(w + 0.04, h + 0.04, 0.06), TRS(cx, cy, cz + u), col('#7a828a'));
  }
  if (ctx.sky(cx, cz, y1, b)) B.add('snow', boxGeo(w - 0.06, 0.04, d - 0.06), TRS(cx, y1 + 0.02, cz));
}

// ----------------------------------------------------------------- dekorace staveb
// Oblouk nad otvorem: věnec klenáků a vyplněný tympanon (obojí na líci zdi – zeď nad otvorem je plná).
function archTop(ctx, o, F, len, T) {
  const r = Math.min(len / 2 + 0.05, (o.wallTop ?? o.y1 + 9) - o.y1 - 0.38);
  if (r < 0.35) return;
  const B = ctx.B;
  const desert = o.mat === 'sandstone' || ctx.dry;
  const key = desert ? 'sandstone' : 'stone';
  const ring = col(desert ? '#f2e4c4' : '#b4aea2');
  const n = Math.max(7, Math.round(r * 7)) | 1;
  for (const s of [-1, 1]) {
    const z = s * (T / 2 + 0.04);
    for (let i = 0; i < n; i++) {
      const a = Math.PI * (i + 0.5) / n;
      const segL = Math.PI * (r + 0.15) / n + 0.02;
      B.add(key, boxGeo(segL, 0.3, 0.1, TILE[key]), at(F, Math.cos(a) * (r + 0.15), o.y1 + Math.sin(a) * (r + 0.15), z, 0, 0, a - Math.PI / 2), i % 2 ? ring : darker(ring, 0.9));
    }
    // tympanon: tmavší výplň s mřížkou (mašrabíja) – plná plocha
    const tg = new THREE.CircleGeometry(r, 18, 0, Math.PI);
    B.add(key, tg, at(F, 0, o.y1, z + s * 0.005, 0, s > 0 ? 0 : Math.PI, 0), col(desert ? '#b0946c' : '#8a8478'));
    for (let k = -2; k <= 2; k++) {
      const hgt = Math.sqrt(Math.max(0, r * r - (k * r / 3) ** 2));
      if (hgt > 0.1) B.add('trim', boxGeo(0.05, hgt, 0.03), at(F, k * r / 3, o.y1 + hgt / 2, z + s * 0.02), col(desert ? '#5a3a22' : '#d8d2c4'));
    }
    B.add('trim', boxGeo(len, 0.06, 0.05), at(F, 0, o.y1 + 0.03, z + s * 0.02), col(desert ? '#e8d6a8' : '#d8d2c4'));
  }
}
function buildOpening(ctx, o) {
  const B = ctx.B;
  const alongX = o.ax === 'x';
  const u = (o.u0 + o.u1) / 2, len = o.u1 - o.u0, T = o.t;
  const F = alongX ? TRS(u, 0, o.c, 0, 0, 0) : TRS(o.c, 0, u, 0, Math.PI / 2, 0);
  const hgt = o.y1 - o.y0;
  if (o.arch) archTop(ctx, o, F, len, T);
  if (o.kind === 'gap') {
    // sloupky po stranách průchodu v nízké zdi
    if (o.wallTop - o.y0 < 3) {
      for (const s of [-1, 1]) {
        const p = new THREE.Vector3(s * (len / 2 + 0.25), 0, 0).applyMatrix4(F);
        const ph = o.wallTop - o.y0 + 0.25;
        B.add('stone', boxGeo(0.55, ph, T + 0.12, TILE.stone), at(F, s * (len / 2 + 0.25), o.y0 + ph / 2, 0), col('#a49e92'));
        if (ctx.sky(p.x, p.z, o.y0 + ph)) {
          B.add('snow', boxGeo(0.5, 0.1, T + 0.08), at(F, s * (len / 2 + 0.25), o.y0 + ph + 0.05, 0));
          B.add('snow', new THREE.SphereGeometry(0.2, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), at(F, s * (len / 2 + 0.25), o.y0 + ph + 0.1, 0, 0, 0, 0, 1.1, 0.6, 1));
        }
      }
    } else if (o.arch) {
      // klenutý průchod: jen ostění (oblouk kreslí archTop)
      const tc = col(o.mat === 'sandstone' ? '#efe0bf' : '#a8a296');
      const key = o.mat === 'sandstone' ? 'sandstone' : 'stone';
      for (const s of [-1, 1]) B.add(key, boxGeo(0.3, hgt, T + 0.1, TILE[key]), at(F, s * (len / 2 + 0.1), o.y0 + hgt / 2, 0), tc);
    } else {
      // průjezd: kamenné ostění a klenák
      const tc = col('#a8a296');
      for (const s of [-1, 1]) B.add('stone', boxGeo(0.25, hgt, T + 0.08, TILE.stone), at(F, s * (len / 2 - 0.12), o.y0 + hgt / 2, 0), tc);
      B.add('stone', boxGeo(len + 0.3, 0.35, T + 0.1, TILE.stone), at(F, 0, o.y1 - 0.17, 0), tc);
    }
    return;
  }
  if (o.plain) {
    // holý otvor (zřícenina, hliněné zdi): jen kamenný parapet a nadpraží, bez rámů, okenic a světla
    if (o.kind === 'window') B.add('stone', boxGeo(len + 0.16, 0.08, T + 0.1, TILE.stone), at(F, 0, o.y0 + 0.04, 0), col('#b8b0a2'));
    B.add('stone', boxGeo(len + 0.3, 0.14, T + 0.06, TILE.stone), at(F, 0, o.y1 + 0.07, 0), col('#a8a092'));
    return;
  }
  // venkovní strana = ta, kde je nad otvorem nebe
  const side = [1, -1].map((s) => {
    const p = new THREE.Vector3(0, 0, s * (T / 2 + 1.2)).applyMatrix4(F);
    return ctx.sky(p.x, p.z, o.y1 + 0.05) ? 1 : 0;
  });
  const desert = o.mat === 'sandstone' || ctx.dry;
  const tc = desert ? col('#5a3a22') : o.mat === 'brick' || o.mat === 'stone' ? col('#d8d2c4') : o.mat === 'clapboard' || o.mat === 'planks' ? col('#3a2414') : col('#f2ece0');
  const fr = 0.1;
  for (const s of [-1, 1]) {
    const z = s * (T / 2 + 0.03);
    B.add('trim', boxGeo(len + fr * 2, fr, 0.08), at(F, 0, o.y1 + fr / 2, z), tc);
    for (const e of [-1, 1]) B.add('trim', boxGeo(fr, hgt, 0.08), at(F, e * (len / 2 + fr / 2), o.y0 + hgt / 2, z), tc);
  }
  // ostění (vnitřní plochy otvoru) – tmavší lišty
  B.add('planks', boxGeo(len, 0.05, T + 0.02), at(F, 0, o.y1 - 0.025, 0), col('#6a4a30'));
  if (o.kind === 'window') {
    B.add('planks', boxGeo(len + 0.1, 0.06, T + 0.16), at(F, 0, o.y0 + 0.03, 0), col('#8a6a4a'));
    for (const s of [-1, 1]) {
      if (!side[s > 0 ? 0 : 1]) continue;
      const z = s * (T / 2);
      B.add('snow', boxGeo(len, 0.06, 0.2), at(F, 0, o.y0 + 0.09, s * (T / 2 - 0.05)));
      // otevřené okenice
      const shc = desert ? col('#2c5f86') : o.mat === 'clapboard' ? col('#2f5a34') : col('#7a2a22');
      for (const e of [-1, 1]) B.add('trim', boxGeo(len * 0.5, hgt, 0.05), at(F, e * (len * 0.75 + fr + 0.02), o.y0 + hgt / 2, z + s * 0.06), shc);
      icicles(ctx, new THREE.Vector3(-len / 2, o.y1 + fr, z + s * 0.1).applyMatrix4(F), new THREE.Vector3(len / 2, o.y1 + fr, z + s * 0.1).applyMatrix4(F));
    }
    // teplé světlo zevnitř
    const ip = new THREE.Vector3(0, (o.y0 + o.y1) / 2, 0).applyMatrix4(F);
    haloAt(ctx, ip, 0xffb050, 0.9);
  } else {
    // dveře: práh, otevřené křídlo uvnitř, věnec a lucernička venku
    B.add('stone', boxGeo(len, 0.04, T + 0.1), at(F, 0, o.y0 + 0.02, 0), col('#8a8680'));
    for (const s of [-1, 1]) {
      if (!side[s > 0 ? 0 : 1]) continue;
      const z = s * (T / 2 + 0.05);
      if (!desert && !o.arch) wreath(ctx, F, 0, o.y1 + 0.42, z + s * 0.04, 0.26, s > 0 ? 0 : Math.PI);
      glowBox(ctx, at(F, len / 2 + 0.35, o.y1 - 0.2, z + s * 0.1), 0.16, 0.24, 0.16, 0xffc070, 3);
      const hp = new THREE.Vector3(len / 2 + 0.35, o.y1 - 0.2, z + s * 0.2).applyMatrix4(F);
      haloAt(ctx, hp, 0xffb860, 1.1);
      if (o.y0 < 0.1) { const lp = new THREE.Vector3(0, 0, s * (T / 2 + 1.3)).applyMatrix4(F); lightPool(ctx, lp.x, lp.z, 2.0, 0xffb050, 0.35); }
    }
  }
}

function buildRoofDecor(ctx, r) {
  const cx = (r.x1 + r.x2) / 2, cz = (r.z1 + r.z2) / 2;
  const w = r.x2 - r.x1, d = r.z2 - r.z1;
  const len = r.alongX ? w : d, span = r.alongX ? d : w;
  const R = TRS(cx, 0, cz, 0, r.alongX ? 0 : Math.PI / 2, 0);
  const gkey = WALL_MAT[r.gable] ? WALL_MAT[r.gable][0] : 'plaster';
  const info = gableRoof(ctx, R, len, span, r.y, { roofColor: col(r.color), gableKey: gkey, gableColor: gkey === 'brick' ? null : col(r.gableColor), roofH: r.roofH, overhang: 0.4 });
  // podhled a římsa
  ctx.B.add('trim', boxGeo(len + 0.1, 0.18, span + 0.1), at(R, 0, r.y + 0.09, 0), col('#5a4030'));
  if (r.chimney) {
    const chx = len * 0.25, chz = info.s * 0.4;
    const top = r.y + info.roofH + 0.7;
    const yRoof = r.y + info.roofH - chz * Math.tan(info.a);
    const chH = top - (yRoof - 0.6);
    ctx.B.add('brick', boxGeo(0.75, chH, 0.75, TILE.brick), at(R, chx, top - chH / 2, chz));
    ctx.B.add('stone', boxGeo(0.92, 0.12, 0.92), at(R, chx, top + 0.06, chz), col('#8a8a8a'));
    ctx.B.add('coal', boxGeo(0.5, 0.02, 0.5), at(R, chx, top + 0.125, chz));
    ctx.chimneys.push(new THREE.Vector3(chx, top + 0.2, chz).applyMatrix4(R));
  }
}

function buildHangLamp(ctx, dd) {
  const { x, y, z } = dd;
  const B = ctx.B;
  // šňůra ke stropu (najdi strop nad lampou)
  let ceil = y + 0.8;
  for (const b of BOXES) if (x > b.min[0] && x < b.max[0] && z > b.min[2] && z < b.max[2] && b.min[1] > y && b.min[1] < ceil + 2) ceil = Math.min(ceil + 2, b.min[1]);
  const cl = Math.max(0.1, ceil - y - 0.15);
  B.add('dark', cylGeo(0.012, 0.012, cl, 4), TRS(x, y + 0.15 + cl / 2, z));
  const shade = new THREE.ConeGeometry(0.3, 0.22, 12, 1, true);
  B.add('paint', shade, TRS(x, y + 0.08, z), col('#2f5a34'));
  B.add('gold', cylGeo(0.05, 0.05, 0.08, 8), TRS(x, y + 0.2, z));
  glowBox(ctx, TRS(x, y - 0.05, z), 0.12, 0.12, 0.12, 0xffd8a0, 3.2);
  haloAt(ctx, new THREE.Vector3(x, y - 0.1, z), dd.color ?? 0xffc27a, 1.8);
  if (y < 3.2) lightPool(ctx, x, z, 2.6, 0xffb050, 0.3);
  ctx.lightCands.push({ p: new THREE.Vector3(x, y - 0.2, z), color: dd.color ?? 0xffc27a, intensity: dd.intensity ?? 16, dist: dd.dist ?? 11, prio: 2 });
}

function buildGroundFloor(ctx, f) {
  const key = f.mat === 'stone' ? 'stone' : f.mat === 'sandstone' ? 'sandstone' : f.mat === 'concrete' ? 'concreteWall' : 'planks';
  const c = col(f.mat === 'stone' ? '#9a948a' : f.mat === 'sandstone' ? '#c8b08a' : f.mat === 'concrete' ? '#8a8884' : '#8a6440');
  const tile = key === 'stone' ? TILE.stone * 0.6 : key === 'sandstone' ? TILE.sandstone * 0.5 : key === 'planks' ? TILE.planks : TILE.concreteW;
  ctx.B.add(key, worldBoxGeo(f.x1, -0.05, f.z1, f.x2, 0.02, f.z2, tile), null, c);
}
function buildRails(ctx, r) {
  const B = ctx.B;
  const alongX = Math.abs(r.x2 - r.x1) >= Math.abs(r.z2 - r.z1);
  const L = alongX ? Math.abs(r.x2 - r.x1) : Math.abs(r.z2 - r.z1);
  const F = TRS((r.x1 + r.x2) / 2, 0, (r.z1 + r.z2) / 2, 0, alongX ? 0 : Math.PI / 2, 0);
  for (const s of [-1, 1]) {
    B.add('metal', boxGeo(L, 0.1, 0.08), at(F, 0, 0.09, s * 0.72), col('#8a8e94'));
  }
  const n = Math.floor(L / 0.7);
  for (let i = 0; i <= n; i++) B.add('planks', boxGeo(0.24, 0.07, 2.2, TILE.planks), at(F, -L / 2 + i * (L / n), 0.035, 0), col('#5a4636'));
  B.add('snow', boxGeo(L, 0.03, 1.2), at(F, 0, 0.05, 0));
}

// ----------------------------------------------------------------- dekorace
const TREE_LAYERS = [[1.75, 0.45, 2.2], [1.42, 1.4, 2.1], [1.08, 2.35, 1.95], [0.74, 3.3, 1.8], [0.42, 4.2, 1.55]];
const PINE_LAYERS = [[1.45, 1.1, 2.4], [1.25, 2.3, 2.3], [1.02, 3.5, 2.2], [0.8, 4.6, 2.1], [0.58, 5.7, 1.9], [0.36, 6.7, 1.8]];
function coneLayer(ctx, key, x, y, z, r, h, s, color, rot, jag = true) {
  const seg = Math.max(10, Math.round(18 * ctx.q.segs));
  const g = new THREE.ConeGeometry(r * s, h * s, seg, 2, false);
  const pos = g.attributes.position;
  const hh = (h * s) / 2;
  for (let i = 0; i < pos.count; i++) {
    const py = pos.getY(i);
    if (Math.abs(py + hh) < 1e-4) {
      const px = pos.getX(i), pz = pos.getZ(i);
      const ang = Math.atan2(pz, px);
      const k = 1 + (jag ? 0.13 * Math.sin(ang * seg * 0.5) + 0.06 * Math.sin(ang * 3 + x) : 0);
      pos.setXYZ(i, px * k, py - (k - 1) * 0.5 * s, pz * k);
    } else if (py < hh - 1e-4 && py > -hh) {
      const px = pos.getX(i), pz = pos.getZ(i);
      pos.setXYZ(i, px * 1.06, py - 0.06 * s, pz * 1.06);
    }
  }
  g.computeVertexNormals();
  scaleUV(g, Math.max(2, Math.round(r * s * 2)), h * s / 1.2);
  ctx.B.add(key, g, TRS(x, y + (h * s) / 2, z, 0, rot, 0), color);
}
function snowLayer(ctx, x, y, z, r, h, s, rot, frac = 0.42) {
  // menší kužel se stejným sklonem na vršku vrstvy
  const seg = Math.max(10, Math.round(18 * ctx.q.segs));
  const rr = r * frac * 1.06, hh = h * frac;
  const g = new THREE.ConeGeometry(rr * s, hh * s, seg, 1, true);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) < 0) {
      const ang = Math.atan2(pos.getZ(i), pos.getX(i));
      const k = 1 + 0.12 * Math.sin(ang * 5 + x * 3) + 0.08 * Math.sin(ang * 11);
      pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) - (k - 1) * 0.6 * s, pos.getZ(i) * k);
    }
  }
  g.computeVertexNormals();
  ctx.B.add('snow', scaleUV(g, 3, 1), TRS(x, y + (h - hh) * s + (hh * s) / 2 + 0.03 * s, z, 0, rot, 0));
}
function envelope(layers, y) {
  let r = 0;
  for (const [lr, ly, lh] of layers) if (y >= ly && y <= ly + lh) r = Math.max(r, lr * (1 - (y - ly) / lh));
  return r;
}
function buildTree(ctx, dd) {
  const { x, z } = dd, s = dd.s || 1;
  const rot = hash2(x * 7, z * 13) * 6.28;
  ctx.B.add('bark', cylGeo(0.2 * s, 0.28 * s, 0.9 * s, 8, false, TILE.bark), TRS(x, 0.45 * s, z), col('#7a5a40'));
  const green = col('#2f7a42');
  for (const [r, y, h] of TREE_LAYERS) {
    coneLayer(ctx, 'needles', x, y * s, z, r, h, s, green, rot + y);
    snowLayer(ctx, x, y * s, z, r, h, s, rot + y, 0.38);
  }
  // ozdoby
  const R = ctx.rnd;
  for (const [r, y, h] of TREE_LAYERS) {
    const n = Math.round(r * 7);
    for (let i = 0; i < n; i++) {
      const a = (i + R() * 0.6) / n * Math.PI * 2;
      const t = 0.15 + R() * 0.55;
      const rr = r * (1 - t) * s * 1.02 + 0.05;
      ctx.ornaments.push({ p: new THREE.Vector3(x + Math.cos(a) * rr, (y + h * t) * s - 0.12 * s, z + Math.sin(a) * rr), s: (0.11 + R() * 0.06) * s, c: Math.floor(R() * 6) });
    }
  }
  // spirála světýlek
  const y0 = 0.6, y1 = 5.6, turns = 5;
  const steps = Math.round(110 * s);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const yy = y0 + (y1 - y0) * t;
    const a = t * turns * Math.PI * 2 + rot;
    const rr = envelope(TREE_LAYERS, yy) * s * 1.03 + 0.04;
    if (rr < 0.1) continue;
    ctx.bulbs.add(new THREE.Vector3(x + Math.cos(a) * rr, yy * s - 0.05, z + Math.sin(a) * rr), i % 5, 0);
  }
  ctx.treeStars.push({ x, y: 6.0 * s, z, s });
  haloAt(ctx, new THREE.Vector3(x, 6.0 * s, z), 0xffd860, 2.4 * s);
  // dárky pod stromkem
  const cols = ['#d2302f', '#2fae5a', '#2f7dd2', '#e6b422', '#9b3fd2'];
  for (let i = 0; i < 4; i++) {
    const a = rot + i * 1.7;
    const rr = (1.15 + R() * 0.4) * s;
    const gs = (0.35 + R() * 0.25) * s;
    giftAt(ctx, TRS(x + Math.cos(a) * rr, 0, z + Math.sin(a) * rr, 0, R() * 3, 0), gs, gs * (0.7 + R() * 0.5), gs, cols[i % 5]);
  }
  lightPool(ctx, x, z, 3.2 * s, 0xffc080, 0.35);
}
function buildPine(ctx, dd) {
  const { x, z } = dd, s = dd.s || 1;
  const rot = hash2(x * 3, z * 5) * 6.28;
  ctx.B.add('bark', cylGeo(0.16 * s, 0.3 * s, 2.0 * s, 8, false, TILE.bark), TRS(x, 1.0 * s, z), col('#6a5240'));
  const green = col('#3c6a58');
  for (const [r, y, h] of PINE_LAYERS) {
    coneLayer(ctx, 'needles', x, y * s, z, r, h, s, green, rot + y);
    snowLayer(ctx, x, y * s, z, r, h, s, rot + y, 0.5);
  }
}
function buildLamp(ctx, dd) {
  const { x, z } = dd;
  const B = ctx.B;
  B.add('dark', cylGeo(0.2, 0.26, 0.45, 10), TRS(x, 0.225, z));
  B.add('dark', cylGeo(0.06, 0.1, 3.5, 8), TRS(x, 0.45 + 1.75, z));
  B.add('dark', new THREE.TorusGeometry(0.11, 0.035, 6, 12), TRS(x, 1.4, z, Math.PI / 2, 0, 0));
  B.add('dark', cylGeo(0.16, 0.07, 0.2, 8), TRS(x, 3.95, z));
  // lucerna
  const ly = 4.3;
  glowBox(ctx, TRS(x, ly, z), 0.32, 0.46, 0.32, dd.light ? 0xffc878 : 0xffd8a0, dd.light ? 3.2 : 2.2);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.add('dark', boxGeo(0.04, 0.5, 0.04), TRS(x + sx * 0.18, ly, z + sz * 0.18));
  B.add('dark', boxGeo(0.42, 0.05, 0.42), TRS(x, ly - 0.25, z));
  const cap = new THREE.ConeGeometry(0.36, 0.3, 4, 1);
  B.add('dark', cap, TRS(x, ly + 0.4, z, 0, Math.PI / 4, 0));
  B.add('snow', new THREE.ConeGeometry(0.3, 0.16, 4, 1), TRS(x, ly + 0.5, z, 0, Math.PI / 4, 0));
  B.add('dark', new THREE.SphereGeometry(0.05, 6, 4), TRS(x, ly + 0.6, z));
  // věneček s mašlí na sloupu
  const F = TRS(x, 0, z, 0, hash2(x, z) * 6.28, 0);
  B.add('needles', scaleUV(new THREE.TorusGeometry(0.2, 0.08, 6, 14), 3, 1), at(F, 0, 2.6, 0, Math.PI / 2, 0, 0), col('#3d7a46'));
  B.add('ribbon', new THREE.SphereGeometry(0.07, 6, 4), at(F, 0, 2.6, 0.28, 0, 0, 0, 1.8, 0.9, 0.6), col('#c8102e'));
  B.add('snow', cylGeo(0.3, 0.35, 0.12, 10), TRS(x, 0.06, z));
  haloAt(ctx, new THREE.Vector3(x, ly, z), dd.light ? 0xffb860 : 0xffd0a0, dd.light ? 3.4 : 2.4);
  lightPool(ctx, x, z, dd.light ? 5.5 : 3.6, 0xffb860, dd.light ? 0.35 : 0.22);
  if (dd.light) ctx.lightCands.push({ p: new THREE.Vector3(x, ly - 0.35, z), color: 0xffb468, intensity: 34, dist: 22, prio: 1 });
}
function buildSnowman(ctx, dd) {
  const { x, z } = dd;
  const rot = dd.rot || 0;
  const F = TRS(x, 0, z, 0, rot, 0);
  const B = ctx.B;
  const lumpy = (r) => {
    const g = new THREE.SphereGeometry(r, 16, 12);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const k = 1 + (vnoise2(p.getX(i) * 6 + x, p.getZ(i) * 6 + p.getY(i) * 4) - 0.5) * 0.08;
      p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
    }
    g.computeVertexNormals();
    return scaleUV(g, 2, 1);
  };
  B.add('snow', lumpy(0.56), at(F, 0, 0.5, 0, 0, 0, 0, 1, 0.92, 1));
  B.add('snow', lumpy(0.42), at(F, 0, 1.18, 0));
  B.add('snow', lumpy(0.3), at(F, 0, 1.7, 0));
  const nose = new THREE.ConeGeometry(0.055, 0.32, 8);
  B.add('paint', nose, at(F, 0, 1.7, -0.42, -Math.PI / 2, 0, 0), col('#ff7a1a'));
  for (const sx of [-0.1, 0.1]) B.add('coal', new THREE.SphereGeometry(0.035, 6, 4), at(F, sx, 1.79, -0.26));
  for (let i = 0; i < 5; i++) {
    const a = -0.5 + i * 0.25;
    B.add('coal', new THREE.SphereGeometry(0.022, 5, 3), at(F, Math.sin(a) * 0.17, 1.6 + Math.cos(a * 2) * 0.02 - Math.abs(a) * 0.1 - 0.03, -0.27 + Math.abs(a) * 0.05));
  }
  for (const y of [1.25, 1.05, 0.6]) B.add('coal', new THREE.SphereGeometry(0.04, 6, 4), at(F, 0, y, y > 1 ? -0.41 : -0.55));
  B.add('coal', cylGeo(0.2, 0.2, 0.34, 14), at(F, 0, 2.04, 0, 0.08, 0, 0));
  B.add('coal', cylGeo(0.31, 0.31, 0.04, 14), at(F, 0, 1.88, 0, 0.08, 0, 0));
  B.add('fabric', cylGeo(0.205, 0.205, 0.07, 14, true), at(F, 0, 1.93, 0, 0.08, 0, 0), col('#c8102e'));
  B.add('fabric', new THREE.TorusGeometry(0.3, 0.075, 6, 16), at(F, 0, 1.44, 0, Math.PI / 2, 0, 0), col('#c8102e'));
  B.add('fabric', boxGeo(0.13, 0.42, 0.05), at(F, 0.16, 1.24, -0.33, 0.2, 0, 0.12), col('#c8102e'));
  for (const s of [-1, 1]) {
    B.add('bark', cylGeo(0.02, 0.03, 0.85, 5), at(F, s * 0.62, 1.36, 0, 0, 0, s * -1.0), col('#5a3e26'));
    B.add('bark', cylGeo(0.012, 0.015, 0.2, 4), at(F, s * 0.92, 1.6, 0, 0, 0, s * -0.3), col('#5a3e26'));
  }
  // koště
  B.add('bark', cylGeo(0.025, 0.025, 1.7, 5), at(F, 0.75, 0.85, 0.15, 0, 0, -0.25), col('#7a5a30'));
  B.add('fabric', new THREE.ConeGeometry(0.16, 0.38, 8), at(F, 0.97, 0.08, 0.15, 0, 0, -0.25), col('#c4a060'));
}
// ================================================================== pouštní městečko (Betlém)
// je bod uvnitř některého kvádru? (fasáda přiléhající k jinému bloku nemá okna)
function insideAnyBox(x, y, z) {
  for (const b of BOXES) if (x > b.min[0] && x < b.max[0] && y > b.min[1] && y < b.max[1] && z > b.min[2] && z < b.max[2]) return true;
  return false;
}
// Plný dům s plochou střechou: kvádříkové nebo omítnuté zdi, atika, malovaná okna s okenicemi,
// klenuté dveře, na střeše kopule, nádrž nebo prádlo.
function buildDHouse(ctx, b) {
  const { w, h, d, cx, cz } = boxInfo(b);
  const B = ctx.B;
  const rr = mulberry32(hashStr(`dh${cx},${cz}`));
  const tint = col(b.color || '#ead6b2');
  const key = b.style === 'plaster' ? 'plaster' : 'sandstone';
  const tile = TILE[key];
  const rim = 0.35, rt = 0.3;
  // tělo do výšky atiky, střecha zapuštěná o 0,3 m pod korunu atiky
  B.add(key, worldBoxGeo(b.min[0], 0, b.min[2], b.max[0], h - rim, b.max[2], tile), null, tint);
  for (const [x0, z0, x1, z1] of [[b.min[0], b.min[2], b.max[0], b.min[2] + rt], [b.min[0], b.max[2] - rt, b.max[0], b.max[2]], [b.min[0], b.min[2] + rt, b.min[0] + rt, b.max[2] - rt], [b.max[0] - rt, b.min[2] + rt, b.max[0], b.max[2] - rt]]) {
    B.add(key, worldBoxGeo(x0, h - rim, z0, x1, h - 0.06, z1, tile), null, tint);
    B.add('stone', worldBoxGeo(x0 - 0.04, h - 0.06, z0 - 0.04, x1 + 0.04, h, z1 + 0.04, TILE.stone), null, col('#d8c8a4'));
  }
  // sokl
  B.add('stone', worldBoxGeo(b.min[0] - 0.04, 0, b.min[2] - 0.04, b.max[0] + 0.04, 0.45, b.max[2] + 0.04, TILE.stone), null, col('#b8a482'));
  const floors = h > 5.6 ? 2 : 1;
  const faces = [
    { n: [0, -1], len: w, c: [cx, b.min[2]] }, { n: [0, 1], len: w, c: [cx, b.max[2]] },
    { n: [-1, 0], len: d, c: [b.min[0], cz] }, { n: [1, 0], len: d, c: [b.max[0], cz] },
  ];
  let doorDone = false;
  const shutter = [col('#2c5f86'), col('#3a7a7a'), col('#7a4a2a'), col('#2f6f9a')][Math.floor(rr() * 4)];
  for (const f of faces) {
    const ry = Math.atan2(f.n[0], f.n[1]);
    const F = TRS(f.c[0], 0, f.c[1], 0, ry, 0);
    const ux = Math.cos(ry), uz = -Math.sin(ry); // lokální osa x ve světě
    const outside = (u, y) => !insideAnyBox(f.c[0] + ux * u + f.n[0] * 0.6, y, f.c[1] + uz * u + f.n[1] * 0.6);
    const nw = Math.floor((f.len - 1.2) / 3.2);
    if (nw < 1) continue;
    for (let fl = 0; fl < floors; fl++) {
      const y = fl === 0 ? 1.6 : 4.4;
      for (let i = 0; i < nw; i++) {
        const u = -f.len / 2 + (f.len - nw * 3.2) / 2 + 1.6 + i * 3.2;
        if (!outside(u, y)) continue;
        if (fl === 0 && !doorDone && i === Math.floor(nw / 2) && f.len > 5) {
          // klenuté dveře (malované)
          doorDone = true;
          B.add('paint', boxGeo(1.2, 2.1, 0.06), at(F, u, 1.05, 0.03), shutter);
          B.add('paint', new THREE.CircleGeometry(0.6, 12, 0, Math.PI), at(F, u, 2.1, 0.061), shutter);
          for (let k = 0; k < 9; k++) {
            const a = Math.PI * (k + 0.5) / 9;
            B.add('sandstone', boxGeo(0.24, 0.22, 0.12, TILE.sandstone), at(F, u + Math.cos(a) * 0.72, 2.1 + Math.sin(a) * 0.72, 0.05, 0, 0, a - Math.PI / 2), col('#f4e6c8'));
          }
          for (const sx of [-1, 1]) B.add('sandstone', boxGeo(0.2, 2.1, 0.12, TILE.sandstone), at(F, u + sx * 0.72, 1.05, 0.05), col('#f4e6c8'));
          B.add('gold', new THREE.SphereGeometry(0.05, 6, 4), at(F, u + 0.35, 1.1, 0.1));
          glowBox(ctx, at(F, u + 0.95, 2.35, 0.2), 0.14, 0.22, 0.14, 0xffb050, 3);
          haloAt(ctx, new THREE.Vector3(u + 0.95, 2.35, 0.25).applyMatrix4(F), 0xffb050, 1.1);
          continue;
        }
        const lit = rr() < 0.4;
        const ww = 0.9, wh = 1.25;
        // výklenek okna: tmavé nebo teplé světlo
        if (lit) glowBox(ctx, at(F, u, y, 0.02), ww, wh, 0.04, 0xffb060, 1.6);
        else B.add('dark', boxGeo(ww, wh, 0.04), at(F, u, y, 0.02));
        // rám a parapet
        B.add('trim', boxGeo(ww + 0.16, 0.08, 0.12), at(F, u, y - wh / 2 - 0.04, 0.06), col('#f0e2c2'));
        B.add('trim', boxGeo(ww + 0.16, 0.08, 0.08), at(F, u, y + wh / 2 + 0.04, 0.04), col('#f0e2c2'));
        // mřížka (mašrabíja) nebo okenice
        if (rr() < 0.5) {
          for (let k = -1; k <= 1; k++) B.add('trim', boxGeo(0.04, wh, 0.03), at(F, u + k * ww / 4, y, 0.06), col('#5a3a22'));
          for (let k = -1; k <= 1; k++) B.add('trim', boxGeo(ww, 0.04, 0.03), at(F, u, y + k * wh / 4, 0.06), col('#5a3a22'));
        } else {
          for (const sx of [-1, 1]) B.add('paint', boxGeo(ww * 0.5, wh, 0.04), at(F, u + sx * (ww * 0.75 + 0.06), y, 0.05), shutter);
        }
        if (lit) haloAt(ctx, new THREE.Vector3(u, y, 0.3).applyMatrix4(F), 0xffa850, 0.8);
      }
    }
    // dešťový chrlič a vyčnívající trámy pod atikou
    for (let k = 0; k < Math.floor(f.len / 2.2); k++) {
      const u = -f.len / 2 + 1.1 + k * 2.2;
      B.add('planks', boxGeo(0.14, 0.14, 0.4, TILE.planks), at(F, u, h - rim - 0.25, 0.2), col('#6a4a2a'));
    }
  }
  // střecha: povrch, kopule / nádrž / šňůra s prádlem
  B.add('stone', worldBoxGeo(b.min[0] + rt, h - rim - 0.02, b.min[2] + rt, b.max[0] - rt, h - rim + 0.02, b.max[2] - rt, TILE.stone), null, col('#cdbb98'));
  const roll = rr();
  if (b.dome || roll < 0.3) {
    const r = Math.min(w, d) * 0.28;
    const g = new THREE.SphereGeometry(r, ctx.q.std ? 20 : 12, ctx.q.std ? 10 : 6, 0, Math.PI * 2, 0, Math.PI / 2);
    B.add('plaster', g, TRS(cx, h - rim, cz), col(rr() < 0.5 ? '#f4f0e6' : '#5a8ab0'));
    B.add('gold', cylGeo(0.04, 0.04, 0.5, 5), TRS(cx, h - rim + r + 0.2, cz));
  } else if (roll < 0.6) {
    B.add('metal', cylGeo(0.5, 0.5, 1.0, 10, false, TILE.metal), TRS(cx + w * 0.2, h - rim + 0.75, cz - d * 0.15), col('#8a9098'));
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.add('dark', boxGeo(0.06, 0.3, 0.06), TRS(cx + w * 0.2 + sx * 0.35, h - rim + 0.15, cz - d * 0.15 + sz * 0.35));
  } else if (roll < 0.85) {
    const a = new THREE.Vector3(b.min[0] + 0.6, h - rim + 1.3, cz - d * 0.2), e = new THREE.Vector3(b.max[0] - 0.6, h - rim + 1.3, cz - d * 0.2);
    for (const p of [a, e]) B.add('planks', cylGeo(0.04, 0.04, 1.3, 5), TRS(p.x, h - rim + 0.65, p.z), col('#6a4a2a'));
    ctx.bulbs.wire(a, e);
    const n = Math.floor((w - 1.2) / 0.7);
    const cl = ['#c8322a', '#f0ece0', '#2c5f86', '#e0a030'];
    for (let k = 0; k < n; k++) B.add('fabric', boxGeo(0.5, 0.6, 0.02), TRS(a.x + 0.4 + k * 0.7, h - rim + 0.95, a.z), col(cl[k % 4]));
  }
}

// Datlová palma: článkovaný kmen s mírným náklonem, vějíř listů, datle a světýlka po kmeni.
function buildPalm(ctx, dd) {
  const { x, z } = dd;
  const s = dd.s ?? 1;
  const B = ctx.B;
  const rr = mulberry32(hashStr(`palm${x},${z}`));
  const H = 6.2 * s;
  const lean = 0.05 + rr() * 0.07, la = rr() * Math.PI * 2;
  const segs = ctx.q.std ? 10 : 6;
  const pt = (t) => new THREE.Vector3(x + Math.cos(la) * lean * t * t * H * 0.25, t * H, z + Math.sin(la) * lean * t * t * H * 0.25);
  const bark = col('#d0b48c');
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs, t1 = (i + 1) / segs;
    const a = pt(t0), e = pt(t1);
    const len = a.distanceTo(e);
    const r0 = 0.27 - 0.08 * t0, r1 = 0.27 - 0.08 * t1;
    const g = new THREE.CylinderGeometry(r1 * 0.92, r0 * 1.08, len, 8, 1, false);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), e.clone().sub(a).normalize());
    m.compose(a.clone().add(e).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1));
    B.add('bark', g, m, i % 2 ? bark : darker(bark, 0.85));
  }
  const top = pt(1);
  // listy
  const nf = ctx.q.std ? 11 : 8;
  const green = [col('#3f6a2a'), col('#4f7a30'), col('#5a8a3a')];
  for (let f = 0; f < nf; f++) {
    const yaw = f / nf * Math.PI * 2 + rr() * 0.4;
    const L = (2.6 + rr() * 0.9) * s;
    const n = 6;
    let p = top.clone().add(new THREE.Vector3(0, 0.1, 0));
    let pitch = 0.55 - rr() * 0.3;
    for (let k = 0; k < n; k++) {
      const segL = L / n;
      const dir = new THREE.Vector3(Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch));
      const c = p.clone().addScaledVector(dir, segL / 2);
      const wdt = 0.9 * Math.sin(Math.PI * (k + 0.6) / (n + 0.4)) * s + 0.08;
      for (const side of [-1, 1]) {
        const M = new THREE.Matrix4().compose(c, new THREE.Quaternion().setFromEuler(new THREE.Euler(side * 0.35, -yaw, pitch, 'YZX')), new THREE.Vector3(1, 1, 1));
        const g = boxGeo(segL * 1.05, 0.02, wdt / 2);
        g.translate(0, 0, side * wdt / 4);
        B.add('paint', g, M, green[(f + k) % 3]);
      }
      p = p.addScaledVector(dir, segL);
      pitch -= 0.28 + rr() * 0.08;
    }
  }
  // datle
  for (let k = 0; k < 3; k++) {
    const a = rr() * Math.PI * 2;
    B.add('paint', new THREE.SphereGeometry(0.22 * s, 7, 5), TRS(top.x + Math.cos(a) * 0.3, top.y - 0.35, top.z + Math.sin(a) * 0.3, 0, 0, 0, 1, 1.3, 1), col('#b86a28'));
  }
  // světýlka ve spirále po kmeni
  if (dd.lights !== false) {
    let prev = null;
    const n = Math.round(H / 0.22);
    for (let i = 4; i <= n; i++) {
      const t = i / n * 0.92, c = pt(t), a = i * 0.9;
      const r = 0.28 - 0.08 * t + 0.03;
      const v = new THREE.Vector3(c.x + Math.cos(a) * r, c.y, c.z + Math.sin(a) * r);
      ctx.bulbs.add(v, dd.warm ? 5 : i % 5, dd.warm ? 1 : 0);
      if (prev) ctx.bulbs.wire(prev, v);
      prev = v;
    }
  }
}

// Mosazná lucerna s barevným sklem (visí na háku nebo stojí na zemi).
function buildLantern(ctx, dd) {
  const { x, y, z } = dd;
  const B = ctx.B;
  const c = col(dd.glass || '#ffb050');
  B.add('gold', new THREE.ConeGeometry(0.2, 0.22, 8), TRS(x, y + 0.3, z));
  B.add('gold', cylGeo(0.015, 0.015, 0.5, 4), TRS(x, y + 0.6, z));
  B.add('gold', new THREE.CylinderGeometry(0.12, 0.16, 0.08, 8), TRS(x, y - 0.24, z));
  const g = new THREE.CylinderGeometry(0.16, 0.13, 0.42, 8, 1, false);
  B.add('glow', g, TRS(x, y, z), c.clone().multiplyScalar(2.2));
  for (let k = 0; k < 4; k++) B.add('dark', boxGeo(0.02, 0.44, 0.02), TRS(x + Math.cos(k * Math.PI / 2 + 0.4) * 0.16, y, z + Math.sin(k * Math.PI / 2 + 0.4) * 0.16));
  haloAt(ctx, new THREE.Vector3(x, y, z), dd.glass ? c.getHex() : 0xffa040, 1.4);
  if (y < 3.2) lightPool(ctx, x, z, 2.2, 0xffa040, 0.3);
  ctx.lightCands.push({ p: new THREE.Vector3(x, y - 0.1, z), color: dd.color ?? 0xffa850, intensity: dd.intensity ?? 14, dist: dd.dist ?? 10, prio: 2 });
}

// Pruhovaná plátěná markýza od zdi (side = strana u zdi, ta je výš); jen vzhled, nad hlavou.
function buildAwning(ctx, dd) {
  const B = ctx.B;
  const alongX = dd.side === 'N' || dd.side === 'S';
  const L = alongX ? dd.x2 - dd.x1 : dd.z2 - dd.z1;
  const D = alongX ? dd.z2 - dd.z1 : dd.x2 - dd.x1;
  const cx = (dd.x1 + dd.x2) / 2, cz = (dd.z1 + dd.z2) / 2;
  const ry = { N: 0, S: Math.PI, E: Math.PI / 2, W: -Math.PI / 2 }[dd.side];
  // lokální: +z = ke zdi
  const F = TRS(cx, 0, cz, 0, ry, 0);
  const yb = dd.y, yf = dd.y - 0.55;
  const slope = Math.atan2(yb - yf, D);
  const rl = Math.hypot(yb - yf, D);
  const c = col(dd.color || '#b8322a');
  const n = Math.max(2, Math.round(L / 0.6));
  const sw = L / n;
  for (let i = 0; i < n; i++) {
    const cc = i % 2 ? c : col('#f2ead8');
    B.add('fabric', boxGeo(sw, 0.04, rl), at(F, -L / 2 + sw * (i + 0.5), (yb + yf) / 2, 0, slope, 0, 0), cc);
    const val = new THREE.CylinderGeometry(sw / 2, sw / 2, 0.03, 10, 1, false, Math.PI / 2, Math.PI);
    B.add('fabric', val, at(F, -L / 2 + sw * (i + 0.5), yf - 0.02, -D / 2, Math.PI / 2, 0, 0, 1, 1, 0.5), cc);
  }
  // trámek u zdi a lanka
  B.add('planks', boxGeo(L + 0.2, 0.12, 0.12, TILE.planks), at(F, 0, yb + 0.04, D / 2), col('#6a4a2a'));
  for (const sx of [-1, 1]) B.add('dark', boxGeo(0.015, 0.015, rl + 0.3), at(F, sx * L / 2, (yb + yf) / 2 + 0.25, 0, slope - 0.25, 0, 0));
  if (dd.lights) ctx.bulbs.string(new THREE.Vector3(-L / 2, yf - 0.05, -D / 2).applyMatrix4(F), new THREE.Vector3(L / 2, yf - 0.05, -D / 2).applyMatrix4(F), 0.12, 0.4, 1, null, 2);
}

// Studna: kamenný věnec, rumpál se stříškou, vědro.
function buildWell(ctx, dd) {
  const { x, z } = dd;
  const B = ctx.B;
  const seg = ctx.q.std ? 20 : 12;
  B.add('sandstone', cylGeo(0.95, 1.0, 0.95, seg, true, TILE.sandstone), TRS(x, 0.475, z), col('#e8d4ae'));
  B.add('sandstone', cylGeo(0.75, 0.75, 0.95, seg, true, TILE.sandstone), TRS(x, 0.475, z), col('#a89070'));
  B.add('stone', new THREE.RingGeometry(0.74, 1.02, seg).rotateX(-Math.PI / 2), TRS(x, 0.96, z), col('#d8c8a4'));
  B.add('dark', new THREE.CircleGeometry(0.75, seg).rotateX(-Math.PI / 2), TRS(x, 0.4, z));
  for (const sx of [-1, 1]) B.add('planks', boxGeo(0.16, 2.3, 0.16, TILE.planks), TRS(x + sx * 0.88, 1.9, z), col('#6a4a2a'));
  B.add('planks', cylGeo(0.07, 0.07, 1.9, 6), TRS(x, 2.0, z, 0, 0, Math.PI / 2), col('#7a5a3a'));
  for (const sz of [-1, 1]) B.add('roof', boxGeo(2.3, 0.06, 0.85, TILE.roof), TRS(x, 3.2, z + sz * 0.38, sz * 0.5, 0, 0), col('#9a5a3a'));
  B.add('dark', cylGeo(0.012, 0.012, 1.0, 4), TRS(x, 1.5, z));
  B.add('metal', cylGeo(0.14, 0.11, 0.24, 8, false), TRS(x, 0.95, z + 0.0), col('#6a5a48'));
  // vánoční girlanda na rumpálu
  ctx.bulbs.string(new THREE.Vector3(x - 0.88, 3.05, z), new THREE.Vector3(x + 0.88, 3.05, z), 0.15, 0.25, 0);
}

// Jesle v betlémské stáji: dřevěný žlab se slámou a zavinuté děťátko v teplé záři.
function buildManger(ctx, dd) {
  const { x, z } = dd;
  const B = ctx.B;
  const F = TRS(x, 0, z, 0, dd.rot || 0, 0);
  const wood = col('#7a5232');
  for (const [px, pz] of [[-0.8, -0.35], [0.8, -0.35], [-0.8, 0.35], [0.8, 0.35]]) B.add('planks', boxGeo(0.1, 0.8, 0.1, TILE.planks), at(F, px, 0.4, pz, 0, 0, px * 0.15), wood);
  for (const sz of [-1, 1]) B.add('planks', boxGeo(1.8, 0.35, 0.06, TILE.planks), at(F, 0, 0.62, sz * 0.38, sz * 0.25, 0, 0), wood);
  for (const sx of [-1, 1]) B.add('planks', boxGeo(0.06, 0.4, 0.8, TILE.planks), at(F, sx * 0.88, 0.6, 0), wood);
  B.add('straw', boxGeo(1.7, 0.18, 0.7, TILE.straw), at(F, 0, 0.72, 0), col('#e8c870'));
  for (let k = 0; k < 8; k++) B.add('straw', boxGeo(0.4, 0.02, 0.04), at(F, -0.8 + k * 0.23, 0.82, 0.3 - (k % 3) * 0.3, 0, k, 0.3), col('#e8c870'));
  // děťátko
  B.add('fabric', new THREE.CapsuleGeometry(0.13, 0.35, 4, 10), at(F, 0, 0.9, 0, 0, 0, Math.PI / 2), col('#f6f0e4'));
  B.add('fabric', new THREE.SphereGeometry(0.1, 10, 8), at(F, -0.32, 0.93, 0), col('#e8c0a0'));
  glowBox(ctx, at(F, 0, 0.88, 0), 0.6, 0.06, 0.3, 0xffe0a0, 1.2);
  haloAt(ctx, new THREE.Vector3(0, 1.05, 0).applyMatrix4(F), 0xffe6a8, 2.6);
  ctx.lightCands.push({ p: new THREE.Vector3(0, 1.6, 0).applyMatrix4(F), color: 0xffe0a0, intensity: 9, dist: 7, prio: 2 });
}

// Balík sena / slámy.
function buildHay(ctx, b) {
  const { w, h, d, cx, cz, y0 } = boxInfo(b);
  const B = ctx.B;
  B.add('straw', boxGeo(w, h, d, TILE.straw), TRS(cx, y0 + h / 2, cz), col('#e0c070'));
  const alongX = w >= d;
  for (const k of [-0.25, 0.25]) {
    if (alongX) B.add('dark', boxGeo(0.03, h + 0.02, d + 0.02), TRS(cx + k * w, y0 + h / 2, cz));
    else B.add('dark', boxGeo(w + 0.02, h + 0.02, 0.03), TRS(cx, y0 + h / 2, cz + k * d));
  }
}

function buildStall(ctx, dd) {
  const { x, z } = dd;
  const rot = dd.rot || 0;
  const F = TRS(x, 0, z, 0, rot, 0);
  const B = ctx.B;
  const c = col(dd.color || '#c8102e');
  const wood = col('#a07850');
  // pult
  B.add('planks', boxGeo(3.2, 1.1, 1.4, TILE.planks), at(F, 0, 0.55, 0), wood);
  B.add('paint', boxGeo(3.1, 0.75, 0.04), at(F, 0, 0.5, -0.71), c);
  B.add('planks', boxGeo(3.4, 0.08, 1.55, TILE.planks), at(F, 0, 1.14, -0.05), col('#c8a070'));
  // sloupky vzadu + zadní stěna
  for (const s of [-1, 1]) B.add('planks', boxGeo(0.18, 2.85, 0.18, TILE.planks), at(F, s * 1.5, 1.425, 0.9), wood);
  B.add('planks', boxGeo(2.85, 1.6, 0.06, TILE.planks), at(F, 0, 1.95, 0.83), darker(wood, 0.8));
  // pruhovaná střecha (z pruhů) se sklonem dopředu
  const yb = 2.95, yf = 2.45, zb = 1.05, zf = -1.15;
  const slope = Math.atan2(yb - yf, zb - zf);
  const rl = Math.hypot(yb - yf, zb - zf);
  const n = 8, sw = 3.7 / n;
  for (let i = 0; i < n; i++) {
    const sx = -3.7 / 2 + sw * (i + 0.5);
    const cc = i % 2 ? c : col('#f4f0e8');
    B.add('fabric', boxGeo(sw, 0.06, rl), at(F, sx, (yb + yf) / 2, (zb + zf) / 2, slope, 0, 0), cc);
    // lambrekýn
    const val = new THREE.CylinderGeometry(sw / 2, sw / 2, 0.04, 10, 1, false, Math.PI / 2, Math.PI);
    B.add('fabric', val, at(F, sx, yf - 0.02, zf, Math.PI / 2, 0, 0, 1, 1, 0.6), cc);
  }
  B.add('snow', boxGeo(3.6, 0.16, rl - 0.1, TILE.snow), at(F, 0, (yb + yf) / 2 + 0.11, (zb + zf) / 2 + 0.03, slope, 0, 0));
  // cedule
  const sign = new THREE.PlaneGeometry(1.6, 0.4);
  const k = Math.floor(hash2(x * 11, z * 17) * 4);
  const uv = sign.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, ((k % 2) + uv.getX(i)) / 2, (1 - Math.floor(k / 2) - 1 + uv.getY(i)) / 2 + (1 - Math.floor(k / 2)) * 0.0);
  // řádek 0 je nahoře canvasu = v 0.5..1
  for (let i = 0; i < uv.count; i++) {
    const v = uv.getY(i);
    uv.setY(i, Math.floor(k / 2) === 0 ? 0.5 + (v - (1 - 1 - 0) / 2) : v);
  }
  B.add('signs', sign, at(F, 0, yf + 0.38, zf + 0.1, -slope * 0.2, Math.PI, 0));
  B.add('signs', sign.clone(), at(F, 0, yf + 0.38, zf + 0.08, -slope * 0.2, 0, 0));
  // zboží na pultu (perníčky, hrnky)
  for (let i = 0; i < 6; i++) {
    const gx = -1.3 + i * 0.52;
    if (i % 2) B.add('paint', cylGeo(0.06, 0.05, 0.12, 8), at(F, gx, 1.24, -0.35), col(i % 4 === 1 ? '#c8102e' : '#f4f0e8'));
    else B.add('paint', cylGeo(0.13, 0.13, 0.03, 10), at(F, gx, 1.2, -0.3, 1.2, 0, 0), col('#8a4a1e'));
  }
  // světýlka pod okrajem střechy
  const a = new THREE.Vector3(-1.85, yf - 0.12, zf + 0.05).applyMatrix4(F);
  const bb = new THREE.Vector3(1.85, yf - 0.12, zf + 0.05).applyMatrix4(F);
  ctx.bulbs.string(a, bb, 0.12, 0.22, 1, null, 0.6);
  const inner = new THREE.Vector3(0, 2.2, 0.2).applyMatrix4(F);
  haloAt(ctx, inner, 0xffc070, 2.2);
  const pp = new THREE.Vector3(0, 0, -1.5).applyMatrix4(F);
  lightPool(ctx, pp.x, pp.z, 2.6, 0xffb050, 0.32);
  glowBox(ctx, at(F, 0, 2.45, 0.5), 0.2, 0.2, 0.2, 0xffd090, 3);
}
function buildSleigh(ctx, dd) {
  const { x, z } = dd;
  const rot = dd.rot || 0;
  const F = TRS(x, 0, z, 0, rot, 0);
  const B = ctx.B;
  const red = col('#b0141e');
  // boční profil saní (z = délka, předek v -z)
  const sh = new THREE.Shape();
  sh.moveTo(2.05, 0.45);
  sh.lineTo(2.05, 1.5);
  sh.quadraticCurveTo(2.05, 1.62, 1.85, 1.6);
  sh.lineTo(1.35, 1.35);
  sh.lineTo(1.1, 1.0);
  sh.lineTo(-1.2, 1.0);
  sh.quadraticCurveTo(-1.9, 1.0, -2.1, 1.45);
  sh.quadraticCurveTo(-2.3, 1.62, -2.45, 1.35);
  sh.quadraticCurveTo(-2.4, 0.8, -1.8, 0.45);
  sh.closePath();
  const body = new THREE.ExtrudeGeometry(sh, { depth: 1.8, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2, curveSegments: 8 });
  B.add('paint', body, at(F, 0.9, 0, 0, 0, -Math.PI / 2, 0), red);
  B.add('gold', boxGeo(1.92, 0.07, 3.3), at(F, 0, 1.0, -0.05));
  B.add('fabric', boxGeo(1.6, 0.25, 0.9), at(F, 0, 1.1, 1.25), col('#5a0a12'));
  B.add('fabric', boxGeo(1.6, 0.6, 0.2), at(F, 0, 1.4, 1.78, -0.25, 0, 0), col('#5a0a12'));
  // ližiny
  const pts = [[2.3, 0.06], [0.5, 0.06], [-1.6, 0.06], [-2.4, 0.18], [-2.65, 0.55], [-2.5, 0.85], [-2.25, 0.7]].map(([zz, y]) => new THREE.Vector3(0, y, zz));
  const curve = new THREE.CatmullRomCurve3(pts);
  for (const s of [-1, 1]) {
    const tg = new THREE.TubeGeometry(curve, 40, 0.05, 6, false);
    B.add('gold', tg, at(F, s * 0.8, 0, 0));
    for (const zz of [-1.2, 0, 1.3]) B.add('gold', cylGeo(0.03, 0.03, 0.45, 6), at(F, s * 0.8, 0.28, zz));
  }
  // pytel s dárky
  B.add('fabric', new THREE.SphereGeometry(0.7, 14, 10), at(F, 0, 1.55, -0.3, 0, 0, 0, 1, 0.9, 1.2), col('#7a5a3a'));
  B.add('fabric', cylGeo(0.12, 0.25, 0.3, 10), at(F, 0, 2.25, -0.3), col('#7a5a3a'));
  const cols = ['#d2302f', '#2fae5a', '#2f7dd2', '#e6b422'];
  for (let i = 0; i < 4; i++) giftAt(ctx, at(F, -0.5 + (i % 2) * 1.0, 1.0, -1.0 + Math.floor(i / 2) * 1.5, 0, i, 0), 0.35, 0.3, 0.35, cols[i], false);
  // světýlka po okraji
  const a = new THREE.Vector3(0.95, 1.05, -1.2).applyMatrix4(F), bb = new THREE.Vector3(0.95, 1.05, 1.1).applyMatrix4(F);
  ctx.bulbs.string(a, bb, 0.05, 0.25, 1);
  const a2 = new THREE.Vector3(-0.95, 1.05, -1.2).applyMatrix4(F), b2 = new THREE.Vector3(-0.95, 1.05, 1.1).applyMatrix4(F);
  ctx.bulbs.string(a2, b2, 0.05, 0.25, 1);
}
function buildTank(ctx, dd) {
  const { x, z, r, h } = dd;
  const B = ctx.B;
  const R = r * 0.92;
  const c = col('#9aa6b0');
  B.add('stone', cylGeo(R + 0.25, R + 0.3, 0.3, 24, false, TILE.stone), TRS(x, 0.15, z), col('#a0a0a0'));
  B.add('metal', cylGeo(R, R, h - 0.6, 28, true, TILE.metal), TRS(x, 0.3 + (h - 0.6) / 2, z), c);
  for (let y = 1.2; y < h - 0.6; y += 1.4) B.add('metal', new THREE.TorusGeometry(R + 0.01, 0.04, 6, 32), TRS(x, y, z, Math.PI / 2, 0, 0), darker(c, 0.8));
  const dome = new THREE.SphereGeometry(R, 28, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  B.add('metal', dome, TRS(x, h - 0.3, z, 0, 0, 0, 1, 0.3, 1), c);
  const sd = new THREE.SphereGeometry(R * 0.9, 24, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  B.add('snow', sd, TRS(x, h - 0.27, z, 0, 0, 0, 1, 0.3, 1));
  // žebřík
  const ang = Math.atan2(-z, -x);
  const F = TRS(x + Math.cos(ang) * (R + 0.22), 0, z + Math.sin(ang) * (R + 0.22), 0, -ang + Math.PI / 2, 0);
  for (const s of [-1, 1]) B.add('metal', boxGeo(0.05, h - 0.2, 0.05), at(F, s * 0.25, (h - 0.2) / 2, 0), col('#d0b030'));
  for (let y = 0.3; y < h - 0.3; y += 0.35) B.add('metal', cylGeo(0.02, 0.02, 0.5, 5), at(F, 0, y, 0, 0, 0, Math.PI / 2), col('#d0b030'));
  // nápis/pruh
  B.add('metal', cylGeo(R + 0.005, R + 0.005, 0.5, 28, true), TRS(x, h * 0.62, z), col('#c8102e'));
  drift(ctx, x, z + R, R * 1.2, true, 0.4);
}
function buildPylon(ctx, dd, axisAlongZ) {
  const { x, z } = dd;
  const B = ctx.B;
  const F = TRS(x, 0, z, 0, axisAlongZ ? 0 : Math.PI / 2, 0);
  const steel = col('#6a7480');
  B.add('stone', boxGeo(1.3, 0.6, 1.3), at(F, 0, 0.3, 0), col('#9a9a9a'));
  B.add('snow', boxGeo(1.25, 0.08, 1.25), at(F, 0, 0.64, 0));
  B.add('metal', cylGeo(0.22, 0.38, 8.4, 12), at(F, 0, 0.6 + 4.2, 0), steel);
  B.add('metal', boxGeo(3.8, 0.3, 0.3), at(F, 0, 8.9, 0), steel);
  for (const s of [-1, 1]) {
    B.add('metal', boxGeo(0.12, 0.5, 2.4), at(F, s * 1.7, 8.75, 0), steel);
    for (const e of [-1, 1]) B.add('dark', cylGeo(0.3, 0.3, 0.08, 14), at(F, s * 1.7, 8.55, e * 0.9, 0, 0, Math.PI / 2));
  }
  B.add('snow', boxGeo(3.7, 0.08, 0.28), at(F, 0, 9.08, 0));
  // výstražné světlo nahoře
  ctx.bulbs.add(new THREE.Vector3(0, 9.3, 0).applyMatrix4(F), 0, 2);
  B.add('dark', cylGeo(0.04, 0.04, 0.25, 5), at(F, 0, 9.15, 0));
  // žebřík na sloupu
  for (let y = 1; y < 8.5; y += 0.4) B.add('metal', cylGeo(0.015, 0.015, 0.3, 4), at(F, 0, y, 0.33, 0, 0, Math.PI / 2), steel);
}
function buildCandyCane(ctx, dd) {
  const { x, z } = dd;
  const s = dd.s || 1;
  const ang = hash2(x * 5, z * 9) * Math.PI * 2;
  const pts = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1.6 * s, 0), new THREE.Vector3(0, 3.1 * s, 0)];
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI - (i / 8) * Math.PI;
    pts.push(new THREE.Vector3(0.6 * s + Math.cos(a) * 0.6 * s, 3.2 * s + Math.sin(a) * 0.6 * s, 0));
  }
  pts.push(new THREE.Vector3(1.2 * s, 2.7 * s, 0));
  const curve = new THREE.CatmullRomCurve3(pts);
  const len = curve.getLength();
  const g = new THREE.TubeGeometry(curve, 64, 0.2 * s, 12, false);
  scaleUV(g, Math.round(len / (0.9 * s)), 1);
  ctx.B.add('candy', g, TRS(x, 0, z, 0, ang, 0));
  ctx.B.add('candy', new THREE.SphereGeometry(0.2 * s, 10, 6), TRS(x, 0, z, 0, ang, 0).multiply(TRS(1.2 * s, 2.7 * s, 0)));
  ctx.B.add('snow', cylGeo(0.35 * s, 0.4 * s, 0.1, 10), TRS(x, 0.05, z));
  ctx.B.add('ribbon', new THREE.TorusGeometry(0.22 * s, 0.05 * s, 6, 14), TRS(x, 2.2 * s, z, Math.PI / 2, 0, 0), col('#1f8a3a'));
  ctx.B.add('ribbon', new THREE.SphereGeometry(0.09 * s, 8, 6), TRS(x, 2.2 * s, z, 0, ang + 1.2, 0).multiply(TRS(0, 0, 0.24 * s, 0, 0, 0, 1.8, 1, 0.6)), col('#1f8a3a'));
}

// ================================================================== obloha
function skyMaterial(theme, moonDir) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTop: { value: col(theme.sky[0]) },
      uMid: { value: col(theme.sky[1]) },
      uHorizon: { value: col(theme.fog) },
      uMoonDir: { value: moonDir.clone() },
      uMoonCol: { value: new THREE.Color(0.55, 0.6, 0.75) },
    },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uTop, uMid, uHorizon, uMoonDir, uMoonCol;
      varying vec3 vDir;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 c = mix(uHorizon, uMid, smoothstep(-0.02, 0.22, h));
        c = mix(c, uTop, smoothstep(0.2, 0.9, h));
        float m = max(dot(d, uMoonDir), 0.0);
        c += uMoonCol * (pow(m, 40.0) * 0.35 + pow(m, 6.0) * 0.07);
        c += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
}
function auroraMaterial(strength) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uStrength: { value: strength } },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform float uTime, uStrength;
      varying vec2 vUv;
      float hash(float n) { return fract(sin(n) * 43758.5453); }
      float noise(vec2 x) {
        vec2 p = floor(x), f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        float n = p.x + p.y * 57.0;
        return mix(mix(hash(n), hash(n + 1.0), f.x), mix(hash(n + 57.0), hash(n + 58.0), f.x), f.y);
      }
      void main() {
        float x = vUv.x, y = vUv.y, t = uTime;
        float bands = noise(vec2(x * 9.0 + t * 0.05, t * 0.03)) * 0.65 + noise(vec2(x * 31.0 - t * 0.09, 3.0 + t * 0.05)) * 0.35;
        float rays = 0.45 + 0.55 * pow(noise(vec2(x * 160.0 + t * 0.4, t * 0.1)), 1.5);
        float bottom = smoothstep(0.0, 0.1, y + (noise(vec2(x * 20.0, t * 0.1)) - 0.5) * 0.06);
        float top = 1.0 - smoothstep(0.2, 1.0, y);
        float edge = smoothstep(0.0, 0.12, x) * smoothstep(1.0, 0.88, x);
        float a = smoothstep(0.25, 0.85, bands) * rays * bottom * top * edge * uStrength;
        vec3 green = vec3(0.15, 1.0, 0.45), teal = vec3(0.05, 0.75, 0.85), violet = vec3(0.55, 0.2, 0.95);
        vec3 col = mix(green, teal, smoothstep(0.15, 0.55, y));
        col = mix(col, violet, smoothstep(0.5, 0.95, y));
        gl_FragColor = vec4(col * a * 0.75, 1.0);
      }`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
}
function auroraGeo(a0, a1, R, h0, h1, wave, seed) {
  const N = 90;
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const a = a0 + (a1 - a0) * t;
    const r = R + Math.sin(t * 7 + seed) * wave + Math.sin(t * 17 + seed * 2) * wave * 0.3;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const lift = Math.sin(t * 5 + seed) * 12;
    pos.push(x, h0 + lift, z, x * 1.04, h1 + lift * 1.5, z * 1.04);
    uv.push(t, 0, t, 1);
    if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
function mountainGeo(R, hMin, hMax, seed, base, peak, foot) {
  const N = 220;
  const pos = [], colr = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    const x = Math.cos(a), z = Math.sin(a);
    // periodický šum po obvodu
    const n = fbm2(Math.cos(a) * 3 + seed, Math.sin(a) * 3 + seed * 2, 4);
    const ridge = 1 - Math.abs(vnoise2(Math.cos(a) * 9 + seed, Math.sin(a) * 9) - 0.5) * 2;
    const h = hMin + (hMax - hMin) * (n * 0.75 + ridge * 0.25);
    pos.push(x * R, -40, z * R, x * R, h, z * R);
    colr.push(foot.r, foot.g, foot.b);
    const k = Math.min(1, Math.max(0, (h - hMin) / (hMax - hMin)));
    const pc = base.clone().lerp(peak, 0.3 + k * 0.7);
    colr.push(pc.r, pc.g, pc.b);
    if (i < N) { const j = i * 2; idx.push(j, j + 2, j + 1, j + 1, j + 2, j + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
  g.setIndex(idx);
  return g;
}

// ================================================================== terén
function terrainH(x, z, half) {
  const d = Math.max(Math.abs(x), Math.abs(z)) - (half + 3);
  if (d <= 0) return 0;
  const k = smooth(0, 22, d);
  return k * (1.5 + d * 0.1 + 7 * fbm2(x * 0.025 + 3.7, z * 0.025 - 1.3, 3)) - 0.04;
}

// ================================================================== hlavní funkce
export function buildWorld(scene, renderer, quality = 'medium') {
  const q = QUALITY[quality] || QUALITY.medium;
  const theme = Object.assign({
    sky: ['#03081a', '#1d3566'], fog: '#13244a', fogDensity: 0.011, ground: 'snow', moon: 1.2, hemi: 1.1, aurora: 0, snow: 1, warm: false,
  }, WORLD.theme || {});
  const half = WORLD.half || 48;
  const dry = theme.ground === 'sand'; // pouštní mapa: bez sněhu, rampouchů a sněžení
  const seed = hashStr(WORLD.id || 'mapa');
  const rnd = mulberry32(seed);

  const root = new THREE.Group();
  root.name = 'world';
  scene.add(root);

  const tex = new TexKit(q, renderer, seed);
  const mats = new MatKit(q, tex);
  const extraGeos = [], extraMats = [], extraTex = [];
  const G = (g) => { extraGeos.push(g); return g; };
  const Mt = (m) => { extraMats.push(m); return m; };

  // ---------------------------------------------------------------- renderer a scéna
  if (renderer) {
    renderer.shadowMap.enabled = q.shadows;
    renderer.shadowMap.type = THREE.PCFShadowMap; // PCFSoftShadowMap je v r187 odstraněný
    renderer.shadowMap.needsUpdate = true;
  }
  const fogCol = col(theme.fog);
  scene.background = col(theme.sky[0]);
  scene.fog = new THREE.FogExp2(fogCol.getHex(), theme.fogDensity * 0.9);

  let envRT = null;
  const moonDir = new THREE.Vector3(-0.42, 0.55, -0.72).normalize();
  if (renderer && q.env) {
    // noční prostředí pro odlesky (obloha, měsíc, teplá světla na obzoru)
    const envScene = new THREE.Scene();
    const sg = new THREE.SphereGeometry(50, 32, 16);
    const cArr = [];
    const p = sg.attributes.position;
    const top = col(theme.sky[0]).multiplyScalar(1.6), mid = col(theme.sky[1]).multiplyScalar(1.4), gr = new THREE.Color(0.16, 0.18, 0.26);
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) / 50;
      const c = y > 0 ? mid.clone().lerp(top, Math.min(1, y * 1.4)) : mid.clone().lerp(gr, Math.min(1, -y * 3));
      cArr.push(c.r, c.g, c.b);
    }
    sg.setAttribute('color', new THREE.Float32BufferAttribute(cArr, 3));
    const sm = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide });
    envScene.add(new THREE.Mesh(sg, sm));
    const mg = new THREE.SphereGeometry(4, 12, 8);
    const mm = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 6, 5.4) });
    const moonM = new THREE.Mesh(mg, mm);
    moonM.position.copy(moonDir).multiplyScalar(40);
    envScene.add(moonM);
    const wg = new THREE.SphereGeometry(2, 8, 6);
    const wm = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.2, 0.5) });
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * Math.PI * 2 + 0.4;
      const m = new THREE.Mesh(wg, wm);
      m.position.set(Math.cos(a) * 40, 2 + (i % 3), Math.sin(a) * 40);
      envScene.add(m);
    }
    const pmrem = new THREE.PMREMGenerator(renderer);
    envRT = pmrem.fromScene(envScene, 0.02);
    pmrem.dispose();
    sg.dispose(); sm.dispose(); mg.dispose(); mm.dispose(); wg.dispose(); wm.dispose();
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.55;
  } else {
    scene.environment = null;
  }

  // ---------------------------------------------------------------- světla
  const warm = !!theme.warm;
  const hemi = new THREE.HemisphereLight(warm ? 0x8a84c8 : 0x7f9ad8, warm ? 0x3a3048 : 0x2e3650, theme.hemi * (q.std ? 1.05 : 1.25));
  root.add(hemi);
  const moon = new THREE.DirectionalLight(0xbcd0ff, theme.moon * (q.std ? 1.35 : 1.2));
  moon.castShadow = q.shadows;
  const SH = 45;
  if (q.shadows) {
    moon.shadow.mapSize.set(q.shadowMap, q.shadowMap);
    const sc = moon.shadow.camera;
    sc.left = -SH; sc.right = SH; sc.top = SH; sc.bottom = -SH; sc.near = 1; sc.far = 260;
    sc.updateProjectionMatrix();
    moon.shadow.bias = -0.0005;
    moon.shadow.normalBias = 0.035;
    moon.shadow.radius = 2;
  }
  moon.position.copy(moonDir).multiplyScalar(120);
  root.add(moon);
  root.add(moon.target);

  // ---------------------------------------------------------------- stavba mapy
  const ctx = {
    q, rnd, B: new Batch(dry ? new Set(['snow', 'snowPacked', 'icicle']) : null), bulbs: new BulbSet(), ornaments: [], treeStars: [], halos: [], pools: [],
    lightCands: [], chimneys: [], dry,
  };
  ROOF_RECTS.length = 0;
  for (const d of DECOR) if (d.k === 'roof') ROOF_RECTS.push({ x1: d.x1, z1: d.z1, x2: d.x2, z2: d.z2, y: d.y });
  ctx.sky = makeSkyTest();
  for (const b of BOXES) {
    if (!b.v || b.k === 'col') continue;
    switch (b.k) {
      case 'house': buildHouse(ctx, b); break;
      case 'hall': buildHall(ctx, b); break;
      case 'church': buildChurch(ctx, b); break;
      case 'fence': buildFence(ctx, b); break;
      case 'brickwall': buildBrickWall(ctx, b); break;
      case 'snowwall': buildSnowWall(ctx, b); break;
      case 'gift': buildGift(ctx, b); break;
      case 'crate': buildCrate(ctx, b); break;
      case 'rock': buildRock(ctx, b); break;
      case 'container': buildContainer(ctx, b); break;
      case 'step': if (b.mat) buildStepBox(ctx, b); else buildStep(ctx, b); break;
      case 'bwall': buildBWall(ctx, b); break;
      case 'floor': case 'bridge': buildFloor(ctx, b); break;
      case 'railing': buildRailing(ctx, b); break;
      case 'terrain': buildTerrain(ctx, b); break;
      case 'shelf': buildShelf(ctx, b); break;
      case 'wagon': buildWagon(ctx, b); break;
      case 'duct': buildDuct(ctx, b); break;
      case 'platform': buildPlatform(ctx, b); break;
      case 'conveyor': buildConveyor(ctx, b); break;
      case 'machine': buildMachine(ctx, b); break;
      case 'board': buildBoard(ctx, b); break;
      case 'pier': buildPier(ctx, b); break;
      case 'log': buildLogPile(ctx, b); break;
      case 'dhouse': buildDHouse(ctx, b); break;
      case 'hay': buildHay(ctx, b); break;
      default: {
        const { w, h, d, cx, cy, cz } = boxInfo(b);
        ctx.B.add('snowPacked', boxGeo(w, h, d, TILE.snowPacked), TRS(cx, cy, cz));
      }
    }
  }
  const pylons = DECOR.filter((d) => d.k === 'pylon');
  let pylonAlongZ = true;
  if (pylons.length > 1) {
    const xs = pylons.map((p) => p.x), zs = pylons.map((p) => p.z);
    pylonAlongZ = (Math.max(...zs) - Math.min(...zs)) >= (Math.max(...xs) - Math.min(...xs));
  }
  for (const d of DECOR) {
    switch (d.k) {
      case 'tree': buildTree(ctx, d); break;
      case 'pine': buildPine(ctx, d); break;
      case 'lamp': buildLamp(ctx, d); break;
      case 'snowman': buildSnowman(ctx, d); break;
      case 'stall': buildStall(ctx, d); break;
      case 'sleigh': buildSleigh(ctx, d); break;
      case 'tank': buildTank(ctx, d); break;
      case 'pylon': buildPylon(ctx, d, pylonAlongZ); break;
      case 'candycane': buildCandyCane(ctx, d); break;
      case 'opening': buildOpening(ctx, d); break;
      case 'roof': buildRoofDecor(ctx, d); break;
      case 'hanglamp': buildHangLamp(ctx, d); break;
      case 'rails': buildRails(ctx, d); break;
      case 'groundfloor': buildGroundFloor(ctx, d); break;
      case 'icefall': buildIcefall(ctx, d); break;
      case 'palm': buildPalm(ctx, d); break;
      case 'lantern': buildLantern(ctx, d); break;
      case 'awning': buildAwning(ctx, d); break;
      case 'well': buildWell(ctx, d); break;
      case 'manger': buildManger(ctx, d); break;
      case 'garland': {
        const a = new THREE.Vector3(...d.a), e = new THREE.Vector3(...d.b);
        ctx.bulbs.string(a, e, d.sag ?? 0.5, 0.35, 0, null, 100);
        ctx.bulbs.wire(a, e);
        break;
      }
      case 'light':
        ctx.lightCands.push({ p: new THREE.Vector3(d.x, d.y, d.z), color: d.color ?? 0xffc070, intensity: d.intensity ?? 30, dist: d.dist ?? 20, prio: 2 });
        haloAt(ctx, new THREE.Vector3(d.x, d.y, d.z), d.color ?? 0xffc070, 1.6);
        break;
      default: break;
    }
  }

  // lanovka – lana mezi sloupy
  if (pylons.length) {
    const sorted = [...pylons].sort((a, b) => (pylonAlongZ ? a.z - b.z : a.x - b.x));
    const ext = half + 2;
    for (const s of [-1, 1]) {
      const pts = [];
      const off = (p) => (pylonAlongZ ? new THREE.Vector3(p.x + s * 1.7, 8.25, p.z) : new THREE.Vector3(p.x, 8.25, p.z + s * 1.7));
      const first = off(sorted[0]), last = off(sorted[sorted.length - 1]);
      if (pylonAlongZ) { pts.push(new THREE.Vector3(first.x, 8.25, -ext)); } else pts.push(new THREE.Vector3(-ext, 8.25, first.z));
      for (const p of sorted) pts.push(off(p));
      if (pylonAlongZ) pts.push(new THREE.Vector3(last.x, 8.25, ext)); else pts.push(new THREE.Vector3(ext, 8.25, last.z));
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        const n = 12;
        let prev = a;
        for (let k = 1; k <= n; k++) {
          const t = k / n;
          const v = new THREE.Vector3().lerpVectors(a, b, t);
          v.y -= Math.sin(t * Math.PI) * a.distanceTo(b) * 0.025;
          ctx.bulbs.wire(prev, v);
          prev = v;
        }
        // sedačka uprostřed úseku
        if (i > 0 && i < pts.length - 2 && s > 0) {
          const m = new THREE.Vector3().lerpVectors(a, b, 0.5);
          m.y -= a.distanceTo(b) * 0.025;
          const F = TRS(m.x, m.y, m.z, 0, pylonAlongZ ? Math.PI / 2 : 0, 0);
          ctx.B.add('metal', cylGeo(0.025, 0.025, 2.2, 5), at(F, 0, -1.1, 0), col('#4a5058'));
          ctx.B.add('paint', boxGeo(1.4, 0.08, 0.5), at(F, 0, -2.2, 0), col('#c8102e'));
          ctx.B.add('paint', boxGeo(1.4, 0.55, 0.06), at(F, 0, -1.95, 0.24), col('#c8102e'));
          ctx.B.add('snow', boxGeo(1.35, 0.05, 0.45), at(F, 0, -2.14, 0));
        }
      }
    }
  }

  // led
  for (const r of ICE) {
    const w = r.max[0] - r.min[0], d = r.max[1] - r.min[1];
    const cx = (r.min[0] + r.max[0]) / 2, cz = (r.min[1] + r.max[1]) / 2;
    const g = new THREE.PlaneGeometry(w, d);
    scaleUV(g, w / TILE.ice, d / TILE.ice);
    ctx.B.add('ice', g, TRS(cx, 0.012, cz, -Math.PI / 2, 0, 0));
    // sněhový lem
    for (const [x, z, len, ax] of [[cx, r.min[1], w + 0.8, true], [cx, r.max[1], w + 0.8, true], [r.min[0], cz, d, false], [r.max[0], cz, d, false]]) {
      const lg = cylGeo(0.4, 0.4, len, 8, true, TILE.snow);
      ctx.B.add('snow', lg, TRS(x, -0.12, z, ax ? 0 : Math.PI / 2, 0, Math.PI / 2, 1, 1, 0.45));
    }
  }

  // ---------------------------------------------------------------- terén
  const yard = theme.ground === 'yard';
  const GS = 2 * (half + 160);
  const segs = Math.round(120 * (q.std ? 1 : 0.7));
  const ground = new THREE.PlaneGeometry(GS, GS, segs, segs);
  ground.rotateX(-Math.PI / 2);
  {
    const p = ground.attributes.position, uv = ground.attributes.uv;
    const cArr = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      let y = terrainH(x, z, half);
      if (yard && Math.max(Math.abs(x), Math.abs(z)) < half + 2.5) y = -0.12;
      p.setY(i, y);
      const gt = dry ? TILE.sand : TILE.snow;
      uv.setXY(i, x / gt, -z / gt);
      const v = 0.9 + fbm2(x * 0.04, z * 0.04, 2) * 0.12;
      if (dry) { cArr[i * 3] = v; cArr[i * 3 + 1] = v * 0.97; cArr[i * 3 + 2] = v * 0.93; } else { cArr[i * 3] = v * 0.98; cArr[i * 3 + 1] = v * 0.99; cArr[i * 3 + 2] = v; }
    }
    ground.setAttribute('color', new THREE.BufferAttribute(cArr, 3));
    ground.computeVertexNormals();
  }
  ctx.B.add(dry ? 'sandGround' : 'snowGround', ground, null, null);
  if (yard) {
    const yg = new THREE.PlaneGeometry(2 * half + 3, 2 * half + 3);
    scaleUV(yg, (2 * half + 3) / TILE.concrete, (2 * half + 3) / TILE.concrete);
    ctx.B.add('concrete', yg, TRS(0, 0, 0, -Math.PI / 2, 0, 0));
  }

  // ---------------------------------------------------------------- sloučení statické geometrie
  const batches = ctx.B.build(root, mats);

  // ---------------------------------------------------------------- světélka (instancovaná)
  const bulbN = ctx.bulbs.count;
  let bulbMesh = null, bulbHalo = null;
  const bulbBase = new Float32Array(bulbN * 3);
  if (bulbN) {
    const bg = G(new THREE.IcosahedronGeometry(0.055, q.std ? 1 : 0));
    bg.scale(1, 1.3, 1);
    const bm = Mt(new THREE.MeshBasicMaterial({ toneMapped: false }));
    bulbMesh = new THREE.InstancedMesh(bg, bm, bulbN);
    bulbMesh.name = 'bulbs';
    const m4 = new THREE.Matrix4(), c = new THREE.Color();
    const bp = ctx.bulbs.p;
    for (let i = 0; i < bulbN; i++) {
      m4.makeTranslation(bp[i * 3], bp[i * 3 + 1], bp[i * 3 + 2]);
      bulbMesh.setMatrixAt(i, m4);
      const pal = BULB_PAL[ctx.bulbs.c[i]];
      bulbBase[i * 3] = pal[0]; bulbBase[i * 3 + 1] = pal[1]; bulbBase[i * 3 + 2] = pal[2];
      c.setRGB(pal[0] * 3, pal[1] * 3, pal[2] * 3);
      bulbMesh.setColorAt(i, c);
    }
    bulbMesh.instanceMatrix.needsUpdate = true;
    bulbMesh.instanceColor.needsUpdate = true;
    bulbMesh.computeBoundingSphere();
    root.add(bulbMesh);
    // záře kolem žárovek
    const hg = G(new THREE.BufferGeometry());
    hg.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3));
    hg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(bulbN * 3), 3));
    const hm = Mt(new THREE.PointsMaterial({
      size: q.std ? 0.5 : 0.6, map: DOT_TEX.tex, vertexColors: true, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, sizeAttenuation: true, toneMapped: false,
    }));
    bulbHalo = new THREE.Points(hg, hm);
    bulbHalo.name = 'bulb-halos';
    root.add(bulbHalo);
  }
  // dráty
  if (ctx.bulbs.wires.length) {
    const wg = G(new THREE.BufferGeometry());
    wg.setAttribute('position', new THREE.Float32BufferAttribute(ctx.bulbs.wires, 3));
    const wm = Mt(new THREE.LineBasicMaterial({ color: 0x0c140e }));
    const wires = new THREE.LineSegments(wg, wm);
    wires.name = 'wires';
    root.add(wires);
  }

  // ozdoby na stromech
  if (ctx.ornaments.length) {
    const og = G(new THREE.SphereGeometry(1, q.std ? 12 : 8, q.std ? 8 : 6));
    const om = mats.get('ornament');
    const orn = new THREE.InstancedMesh(og, om, ctx.ornaments.length);
    const ocols = ['#d0102a', '#e8b830', '#c0c8d4', '#2050c8', '#8a2ab8', '#d85010'].map(col);
    const m4 = new THREE.Matrix4();
    ctx.ornaments.forEach((o, i) => {
      m4.compose(o.p, _q.identity(), _s.set(o.s, o.s, o.s));
      orn.setMatrixAt(i, m4);
      orn.setColorAt(i, ocols[o.c]);
    });
    orn.instanceMatrix.needsUpdate = true;
    orn.instanceColor.needsUpdate = true;
    orn.computeBoundingSphere();
    orn.name = 'ornaments';
    root.add(orn);
  }

  // hvězdy na špičkách stromků
  let starMesh = null;
  const starData = ctx.treeStars;
  if (starData.length) {
    const sh = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.17 : 0.4;
      if (i === 0) sh.moveTo(Math.cos(a) * r, Math.sin(a) * r); else sh.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    sh.closePath();
    const sg = G(new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 }));
    sg.center();
    const sm = Mt(new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.4, 0.6), toneMapped: false }));
    starMesh = new THREE.InstancedMesh(sg, sm, starData.length);
    starMesh.name = 'tree-stars';
    starMesh.frustumCulled = false;
    root.add(starMesh);
  }

  // svatozáře (lampy, okna, hvězdy)
  if (ctx.halos.length) {
    // dvě velikosti
    for (const big of [true, false]) {
      const list = ctx.halos.filter((h) => (h.s >= 2) === big);
      if (!list.length) continue;
      const pos = [], cc = [];
      for (const h of list) { pos.push(h.v.x, h.v.y, h.v.z); cc.push(h.c.r * 0.55, h.c.g * 0.55, h.c.b * 0.55); }
      const hg = G(new THREE.BufferGeometry());
      hg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      hg.setAttribute('color', new THREE.Float32BufferAttribute(cc, 3));
      const avg = list.reduce((a, h) => a + h.s, 0) / list.length;
      const hm = Mt(new THREE.PointsMaterial({
        size: avg, map: DOT_TEX.tex, vertexColors: true, transparent: true, depthWrite: false,
        blending: THREE.AdditiveBlending, sizeAttenuation: true, toneMapped: false,
      }));
      const pts = new THREE.Points(hg, hm);
      pts.name = 'halos';
      root.add(pts);
    }
  }

  // světelné kruhy na zemi (falešné osvětlení – funguje i na slabých zařízeních)
  if (ctx.pools.length) {
    const geos = [];
    for (const p of ctx.pools) {
      const g = new THREE.PlaneGeometry(p.r * 2, p.r * 2);
      g.rotateX(-Math.PI / 2);
      g.translate(p.x, 0.03 + (geos.length % 7) * 0.002, p.z);
      const n = g.attributes.position.count;
      const ca = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { ca[i * 3] = p.color.r * p.s; ca[i * 3 + 1] = p.color.g * p.s; ca[i * 3 + 2] = p.color.b * p.s; }
      g.setAttribute('color', new THREE.BufferAttribute(ca, 3));
      g.deleteAttribute('normal');
      geos.push(g);
    }
    const pg = G(mergeGeometries(geos, false));
    for (const g of geos) g.dispose();
    const pm = Mt(new THREE.MeshBasicMaterial({
      map: DOT_TEX.tex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, toneMapped: false,
    }));
    const pools = new THREE.Mesh(pg, pm);
    pools.name = 'light-pools';
    pools.renderOrder = 1;
    root.add(pools);
  }

  // ---------------------------------------------------------------- stanoviště A/B
  const siteSprites = [];
  for (const [name, s] of Object.entries(SITES)) {
    const ring = new THREE.Mesh(G(new THREE.RingGeometry(s.r - 0.3, s.r, 64)), Mt(new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.2, 0.25, 0.2), transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false,
      blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, side: THREE.DoubleSide,
    })));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(s.x, 0.05, s.z);
    ring.renderOrder = 2;
    root.add(ring);
    const fill = new THREE.Mesh(G(new THREE.CircleGeometry(s.r - 0.3, 48)), Mt(new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.9, 0.08, 0.06), transparent: true, opacity: 0.12, depthWrite: false, toneMapped: false,
      blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6,
    })));
    fill.rotation.x = -Math.PI / 2;
    fill.position.set(s.x, 0.05, s.z);
    fill.renderOrder = 2;
    root.add(fill);
    const sp = new THREE.Sprite(Mt(new THREE.SpriteMaterial({ map: tex.letter(name), transparent: true, depthWrite: false, toneMapped: false, color: new THREE.Color(1.6, 1.5, 1.4) })));
    sp.scale.set(3.4, 3.4, 1);
    sp.position.set(s.x, 9, s.z);
    sp.renderOrder = 3;
    root.add(sp);
    siteSprites.push(sp);
  }

  // ---------------------------------------------------------------- les a hory (v poušti domky a palmy za hradbami)
  if (!dry) {
    const parts = [];
    const add = (g, y, c) => {
      g.translate(0, y, 0);
      const n = g.attributes.position.count;
      const ca = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { ca[i * 3] = c.r; ca[i * 3 + 1] = c.g; ca[i * 3 + 2] = c.b; }
      g.setAttribute('color', new THREE.BufferAttribute(ca, 3));
      g.deleteAttribute('uv');
      parts.push(g.index ? g.toNonIndexed() : g);
      if (g.index) g.dispose();
    };
    const green = col('#1c3a2c'), snowC = col('#c8d4e8'), trunk = col('#3a2a1e');
    add(new THREE.CylinderGeometry(0.2, 0.3, 1.6, 6, 1, true), 0.8, trunk);
    const L = [[2.2, 1.2, 3.2], [1.8, 2.9, 3.0], [1.35, 4.5, 2.8], [0.9, 6.0, 2.5], [0.5, 7.4, 2.0]];
    for (const [r, y, h] of L) {
      add(new THREE.ConeGeometry(r, h, 8, 1, true), y + h / 2, green);
      add(new THREE.ConeGeometry(r * 0.5, h * 0.48, 8, 1, true), y + h - h * 0.24 + 0.05, snowC);
    }
    const fg = G(mergeGeometries(parts, false));
    for (const g of parts) g.dispose();
    fg.computeVertexNormals();
    const fm = q.std ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }) : new THREE.MeshLambertMaterial({ vertexColors: true });
    Mt(fm);
    const count = q.forest;
    const forest = new THREE.InstancedMesh(fg, fm, count);
    const m4 = new THREE.Matrix4();
    const frnd = mulberry32(seed ^ 0x9e3779b9);
    let placed = 0, guard = 0;
    while (placed < count && guard++ < count * 20) {
      const x = (frnd() * 2 - 1) * (half + 80), z = (frnd() * 2 - 1) * (half + 80);
      const dd = Math.max(Math.abs(x), Math.abs(z));
      if (dd < half + 7) continue;
      // u lanovky nech průsek
      const s = 0.75 + frnd() * 0.9 + Math.min(0.6, (dd - half) / 80);
      const y = terrainH(x, z, half) - 0.2;
      m4.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(0, frnd() * 6.28, 0)), _s.set(s, s * (0.9 + frnd() * 0.3), s));
      forest.setMatrixAt(placed++, m4);
    }
    forest.count = placed;
    forest.instanceMatrix.needsUpdate = true;
    forest.computeBoundingSphere();
    forest.receiveShadow = q.shadows;
    forest.name = 'forest';
    root.add(forest);
  } else {
    const frnd = mulberry32(seed ^ 0x9e3779b9);
    const m4 = new THREE.Matrix4();
    // domky: kvádr s plochou střechou (+ občas kopule), teplá okna jako emisivní body
    const hg = G(new THREE.BoxGeometry(1, 1, 1));
    hg.translate(0, 0.5, 0);
    const hm = Mt(q.std ? new THREE.MeshStandardMaterial({ color: 0xc8b088, roughness: 1 }) : new THREE.MeshLambertMaterial({ color: 0xc8b088 }));
    const nH = Math.round(q.forest * 0.7);
    const houses = new THREE.InstancedMesh(hg, hm, nH);
    const winPos = [];
    let placed = 0, guard = 0;
    while (placed < nH && guard++ < nH * 30) {
      const x = (frnd() * 2 - 1) * (half + 70), z = (frnd() * 2 - 1) * (half + 70);
      const dd = Math.max(Math.abs(x), Math.abs(z));
      if (dd < half + 9) continue;
      const w = 4 + frnd() * 6, d = 4 + frnd() * 6, h = 3 + frnd() * 5 * Math.max(0.4, 1 - (dd - half) / 90);
      const y = terrainH(x, z, half) - 0.3;
      m4.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(0, Math.round(frnd() * 4) * Math.PI / 2 + (frnd() - 0.5) * 0.2, 0)), _s.set(w, h, d));
      houses.setMatrixAt(placed++, m4);
      if (frnd() < 0.7) winPos.push(x + (frnd() - 0.5) * w * 0.6, y + h * (0.3 + frnd() * 0.4), z + (frnd() - 0.5) * d * 0.6);
    }
    houses.count = placed;
    houses.instanceMatrix.needsUpdate = true;
    houses.computeBoundingSphere();
    houses.receiveShadow = q.shadows;
    houses.name = 'desert-town';
    root.add(houses);
    if (winPos.length) {
      const wg = G(new THREE.BufferGeometry());
      wg.setAttribute('position', new THREE.Float32BufferAttribute(winPos, 3));
      const wpts = new THREE.Points(wg, Mt(new THREE.PointsMaterial({ color: new THREE.Color(1.6, 0.95, 0.45), size: 1.1, map: DOT_TEX.tex, transparent: true, depthWrite: false, toneMapped: false })));
      wpts.name = 'desert-windows';
      root.add(wpts);
    }
    // palmy (siluety)
    const parts = [];
    const add = (g, c) => {
      const n = g.attributes.position.count;
      const ca = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { ca[i * 3] = c.r; ca[i * 3 + 1] = c.g; ca[i * 3 + 2] = c.b; }
      g.setAttribute('color', new THREE.BufferAttribute(ca, 3));
      g.deleteAttribute('uv');
      parts.push(g.index ? g.toNonIndexed() : g);
      if (g.index) g.dispose();
    };
    const tg = new THREE.CylinderGeometry(0.18, 0.28, 6, 6, 1, true); tg.translate(0, 3, 0); add(tg, col('#5a4430'));
    for (let k = 0; k < 7; k++) {
      const fg = new THREE.BoxGeometry(3, 0.04, 0.7);
      fg.translate(1.5, 0, 0); fg.rotateZ(-0.35); fg.rotateY(k / 7 * Math.PI * 2); fg.translate(0, 6, 0);
      add(fg, col('#2f4a24'));
    }
    const pg = G(mergeGeometries(parts, false));
    for (const g of parts) g.dispose();
    pg.computeVertexNormals();
    const pm = Mt(q.std ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }) : new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    const nP = Math.round(q.forest * 0.35);
    const palms = new THREE.InstancedMesh(pg, pm, nP);
    placed = 0; guard = 0;
    while (placed < nP && guard++ < nP * 30) {
      const x = (frnd() * 2 - 1) * (half + 60), z = (frnd() * 2 - 1) * (half + 60);
      if (Math.max(Math.abs(x), Math.abs(z)) < half + 6) continue;
      const sc = 0.8 + frnd() * 0.5;
      m4.compose(_p.set(x, terrainH(x, z, half) - 0.2, z), _q.setFromEuler(_e.set((frnd() - 0.5) * 0.15, frnd() * 6.28, (frnd() - 0.5) * 0.15)), _s.set(sc, sc, sc));
      palms.setMatrixAt(placed++, m4);
    }
    palms.count = placed;
    palms.instanceMatrix.needsUpdate = true;
    palms.computeBoundingSphere();
    palms.name = 'desert-palms';
    root.add(palms);
  }

  // obloha – skupina následuje kameru
  const sky = new THREE.Group();
  sky.name = 'sky';
  root.add(sky);
  const skyMat = Mt(skyMaterial(theme, moonDir));
  const skyMesh = new THREE.Mesh(G(new THREE.SphereGeometry(620, 32, 16)), skyMat);
  skyMesh.renderOrder = -10;
  skyMesh.frustumCulled = false;
  sky.add(skyMesh);
  // hory na obzoru (dvě vrstvy)
  {
    const fogLin = fogCol.clone();
    const peakFar = fogLin.clone().lerp(new THREE.Color(0.32, 0.38, 0.55), 0.55);
    const peakNear = fogLin.clone().multiplyScalar(0.75).lerp(new THREE.Color(0.18, 0.22, 0.32), 0.4);
    const far = new THREE.Mesh(G(mountainGeo(520, 30, 120, 1.3 + (seed % 7), fogLin, peakFar, fogLin)), Mt(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false })));
    far.renderOrder = -9;
    far.frustumCulled = false;
    sky.add(far);
    const near = new THREE.Mesh(G(mountainGeo(440, 12, 55, 4.1 + (seed % 5), fogLin.clone().multiplyScalar(0.9), peakNear, fogLin)), Mt(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false })));
    near.renderOrder = -8;
    near.frustumCulled = false;
    sky.add(near);
  }
  // hvězdy
  {
    const n = q.stars;
    const pos = new Float32Array(n * 3), cc = new Float32Array(n * 3);
    const srnd = mulberry32(seed + 99);
    for (let i = 0; i < n; i++) {
      const th = srnd() * Math.PI * 2;
      const y = 0.06 + Math.pow(srnd(), 0.8) * 0.94;
      const r = Math.sqrt(1 - y * y);
      pos[i * 3] = Math.cos(th) * r * 560; pos[i * 3 + 1] = y * 560; pos[i * 3 + 2] = Math.sin(th) * r * 560;
      const b = 0.35 + Math.pow(srnd(), 3) * 1.4;
      const tint = srnd();
      cc[i * 3] = b * (tint < 0.2 ? 1 : 0.85); cc[i * 3 + 1] = b * 0.9; cc[i * 3 + 2] = b * (tint > 0.75 ? 1.1 : 0.95);
    }
    const sg = G(new THREE.BufferGeometry());
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    sg.setAttribute('color', new THREE.BufferAttribute(cc, 3));
    const stars = new THREE.Points(sg, Mt(new THREE.PointsMaterial({
      size: q.std ? 2.2 : 2.6, sizeAttenuation: false, map: DOT_TEX.tex, vertexColors: true, transparent: true,
      depthWrite: false, fog: false, toneMapped: false, blending: THREE.AdditiveBlending,
    })));
    stars.frustumCulled = false;
    stars.renderOrder = -7;
    sky.add(stars);
  }
  // měsíc
  {
    const mt = new THREE.CanvasTexture(DGEN.moon());
    mt.colorSpace = THREE.SRGBColorSpace;
    extraTex.push(mt);
    const mp = moonDir.clone().multiplyScalar(500);
    const halo = new THREE.Sprite(Mt(new THREE.SpriteMaterial({ map: DOT_TEX.tex, color: new THREE.Color(0.35, 0.42, 0.6), transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, toneMapped: false })));
    halo.scale.set(150, 150, 1);
    halo.position.copy(mp).multiplyScalar(1.01);
    halo.renderOrder = -6;
    sky.add(halo);
    const disc = new THREE.Sprite(Mt(new THREE.SpriteMaterial({ map: mt, color: new THREE.Color(1.6, 1.55, 1.4), transparent: true, depthWrite: false, fog: false, toneMapped: false })));
    disc.scale.set(30, 30, 1);
    disc.position.copy(mp);
    disc.renderOrder = -5;
    sky.add(disc);
  }
  // betlémská hvězda: velká zářící hvězda s paprsky a dlouhým ohonem
  if (theme.star) {
    const sc = mkCanvas(256), g = sc.getContext('2d');
    const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.08, 'rgba(255,245,210,0.95)'); gr.addColorStop(0.3, 'rgba(255,210,140,0.25)'); gr.addColorStop(1, 'rgba(255,200,120,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    g.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4, L = k % 2 ? 70 : 126, wdt = k % 2 ? 5 : 9;
      g.save(); g.translate(128, 128); g.rotate(a);
      const lg = g.createLinearGradient(0, 0, L, 0);
      lg.addColorStop(0, 'rgba(255,250,230,0.95)'); lg.addColorStop(1, 'rgba(255,220,160,0)');
      g.fillStyle = lg;
      g.beginPath(); g.moveTo(0, -wdt); g.lineTo(L, 0); g.lineTo(0, wdt); g.closePath(); g.fill();
      g.restore();
    }
    const st = new THREE.CanvasTexture(sc);
    st.colorSpace = THREE.SRGBColorSpace;
    extraTex.push(st);
    const sd = new THREE.Vector3(...(theme.starDir || [-0.3, 0.45, -0.85])).normalize();
    const star = new THREE.Sprite(Mt(new THREE.SpriteMaterial({ map: st, color: new THREE.Color(2.4, 2.1, 1.6), transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, toneMapped: false })));
    star.scale.set(90, 90, 1);
    star.position.copy(sd).multiplyScalar(480);
    star.renderOrder = -5;
    sky.add(star);
    // ohon (světelný pruh dolů k městečku)
    const tc = mkCanvas(64, 256), tg2 = tc.getContext('2d');
    const tl = tg2.createLinearGradient(0, 0, 0, 256);
    tl.addColorStop(0, 'rgba(255,240,200,0.9)'); tl.addColorStop(1, 'rgba(255,220,160,0)');
    tg2.fillStyle = tl;
    tg2.beginPath(); tg2.moveTo(26, 0); tg2.lineTo(38, 0); tg2.lineTo(33, 256); tg2.lineTo(31, 256); tg2.closePath(); tg2.fill();
    const ttx = new THREE.CanvasTexture(tc);
    ttx.colorSpace = THREE.SRGBColorSpace;
    extraTex.push(ttx);
    const tail = new THREE.Sprite(Mt(new THREE.SpriteMaterial({ map: ttx, color: new THREE.Color(1.6, 1.4, 1.1), transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, toneMapped: false })));
    tail.center.set(0.5, 1);
    tail.scale.set(26, 210, 1);
    tail.position.copy(sd).multiplyScalar(479);
    tail.renderOrder = -5;
    sky.add(tail);
  }
  // polární záře
  const auroraMats = [];
  if (theme.aurora > 0) {
    const am = Mt(auroraMaterial(Math.min(1, theme.aurora) * 1.0));
    auroraMats.push(am);
    const bands = [[-2.4, -0.9, 520, 95, 260, 30, 1.0], [-1.2, 0.2, 540, 120, 300, 25, 2.7], [1.6, 2.8, 530, 100, 240, 35, 4.2]];
    const nb = theme.aurora >= 0.6 ? 3 : 2;
    for (let i = 0; i < nb; i++) {
      const [a0, a1, R, h0, h1, wv, sd] = bands[i];
      const m = new THREE.Mesh(G(auroraGeo(a0, a1, R, h0, h1, wv, sd)), am);
      m.frustumCulled = false;
      m.renderOrder = -6;
      sky.add(m);
    }
  }

  // ---------------------------------------------------------------- padající sníh
  const SNOW_N = dry ? 1 : Math.max(200, Math.round(q.snow * (theme.snow ?? 1)));
  const SR = 36, SHT = 26;
  const snowPos = new Float32Array(SNOW_N * 3);
  const snowSpd = new Float32Array(SNOW_N);
  const snowPh = new Float32Array(SNOW_N);
  {
    const r2 = mulberry32(seed + 5);
    for (let i = 0; i < SNOW_N; i++) {
      snowPos[i * 3] = (r2() - 0.5) * SR * 2;
      snowPos[i * 3 + 1] = r2() * SHT;
      snowPos[i * 3 + 2] = (r2() - 0.5) * SR * 2;
      snowSpd[i] = 0.7 + r2() * 1.1;
      snowPh[i] = r2() * 6.28;
    }
  }
  // zastřešená místa (interiéry, mosty): vločky pod stropem se přesunou nahoru
  const CG = 1, cgN = Math.ceil((2 * half + 8) / CG), cgOff = half + 4;
  const cover = new Float32Array(cgN * cgN).fill(-1);
  for (const b of BOXES) {
    const roofLike = b.k === 'floor' || b.k === 'bridge' || b.k === 'house' || b.k === 'hall' || b.k === 'church' || b.k === 'wagon' || b.k === 'shelf' || (b.k === 'col' && b.min[1] > 2);
    if (!roofLike || b.max[1] < 1.2) continue;
    const i0 = Math.max(0, Math.ceil((b.min[0] + cgOff) / CG - 0.5)), i1 = Math.min(cgN - 1, Math.floor((b.max[0] + cgOff) / CG - 0.5));
    const j0 = Math.max(0, Math.ceil((b.min[2] + cgOff) / CG - 0.5)), j1 = Math.min(cgN - 1, Math.floor((b.max[2] + cgOff) / CG - 0.5));
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = i * cgN + j; cover[k] = Math.max(cover[k], b.max[1]); }
  }
  for (const r of ROOF_RECTS) {
    for (let i = Math.max(0, Math.ceil((r.x1 + cgOff) / CG - 0.5)); i <= Math.min(cgN - 1, Math.floor((r.x2 + cgOff) / CG - 0.5)); i++) {
      for (let j = Math.max(0, Math.ceil((r.z1 + cgOff) / CG - 0.5)); j <= Math.min(cgN - 1, Math.floor((r.z2 + cgOff) / CG - 0.5)); j++) cover[i * cgN + j] = Math.max(cover[i * cgN + j], r.y + 1);
    }
  }
  const snowGeo = G(new THREE.BufferGeometry());
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snowPts = new THREE.Points(snowGeo, Mt(new THREE.PointsMaterial({
    color: 0xeef4ff, size: q.std ? 0.09 : 0.12, map: DOT_TEX.tex, transparent: true, depthWrite: false, opacity: 0.95,
  })));
  snowPts.frustumCulled = false;
  snowPts.name = 'snowfall';
  snowPts.visible = !dry;
  root.add(snowPts);

  // ---------------------------------------------------------------- bodová světla (pool – přiřazují se nejbližším lampám)
  const maxL = Math.min(q.lights, ctx.lightCands.length);
  const plights = [];
  const lampCol = new THREE.Color(warm ? 0xffa850 : 0xffb468);
  for (let i = 0; i < maxL; i++) {
    const l = new THREE.PointLight(lampCol, 0, 20, 1.7);
    l.castShadow = false;
    l.position.set(0, -100, 0);
    root.add(l);
    plights.push(l);
  }
  const assignLights = (cam) => {
    if (!plights.length) return;
    const list = ctx.lightCands.map((c) => ({ c, d: c.p.distanceToSquared(cam) / c.prio }));
    list.sort((a, b) => a.d - b.d);
    for (let i = 0; i < plights.length; i++) {
      const l = plights[i], c = list[i].c;
      l.position.copy(c.p);
      l.color.set(c.color);
      if (warm && c.prio === 1) l.color.lerp(new THREE.Color(0xff9a40), 0.3);
      l.intensity = c.intensity * (q.std ? 1.15 : 0.9);
      l.distance = c.dist;
    }
  };
  assignLights(new THREE.Vector3(0, 0, 0));

  // ---------------------------------------------------------------- update
  const lightDir = moonDir.clone().negate();
  const lRight = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), lightDir).normalize();
  const lUp = new THREE.Vector3().crossVectors(lightDir, lRight).normalize();
  const texel = q.shadows ? (2 * SH) / q.shadowMap : 0.1;
  const center = new THREE.Vector3();
  const lastCam = new THREE.Vector3(1e9, 0, 0);
  let lightTimer = 0, frame = 0;
  const tmpC = new THREE.Color();
  const m4 = new THREE.Matrix4();
  const starQ = new THREE.Quaternion(), starS = new THREE.Vector3();
  const upY = new THREE.Vector3(0, 1, 0);

  function update(dt, time, camPos) {
    frame++;
    const cam = camPos || center;
    sky.position.copy(cam);
    // měsíční světlo a stínová kamera (zarovnáno na texely)
    {
      const a = Math.round(cam.dot(lRight) / texel) * texel;
      const b = Math.round(cam.dot(lUp) / texel) * texel;
      const c = cam.dot(lightDir);
      center.copy(lRight).multiplyScalar(a).addScaledVector(lUp, b).addScaledVector(lightDir, c);
      moon.target.position.copy(center);
      moon.position.copy(center).addScaledVector(lightDir, -120);
      moon.target.updateMatrixWorld();
    }
    // světýlka
    if (bulbMesh && (q.std || frame % 2 === 0)) {
      const ic = bulbMesh.instanceColor.array;
      const hc = bulbHalo.geometry.attributes.color.array;
      const modes = ctx.bulbs.mode;
      for (let i = 0; i < bulbN; i++) {
        const md = modes[i];
        let k;
        if (md === 0) {
          const s = Math.sin(time * 1.7 - (i % 4) * 1.5708);
          k = 0.18 + 0.82 * Math.max(0, s) ** 0.6;
        } else if (md === 1) {
          k = 0.7 + 0.3 * Math.sin(time * 2.6 + i * 1.73);
        } else {
          k = Math.sin(time * 4.5 + i * 2.1) > 0 ? 1 : 0.12;
        }
        const j = i * 3;
        ic[j] = bulbBase[j] * k * 3; ic[j + 1] = bulbBase[j + 1] * k * 3; ic[j + 2] = bulbBase[j + 2] * k * 3;
        hc[j] = bulbBase[j] * k * 0.6; hc[j + 1] = bulbBase[j + 1] * k * 0.6; hc[j + 2] = bulbBase[j + 2] * k * 0.6;
      }
      bulbMesh.instanceColor.needsUpdate = true;
      bulbHalo.geometry.attributes.color.needsUpdate = true;
    }
    // hvězdy na stromech
    if (starMesh) {
      for (let i = 0; i < starData.length; i++) {
        const st = starData[i];
        starQ.setFromAxisAngle(upY, time * 1.1 + i);
        starS.setScalar(st.s);
        m4.compose(_p.set(st.x, st.y, st.z), starQ, starS);
        starMesh.setMatrixAt(i, m4);
      }
      starMesh.instanceMatrix.needsUpdate = true;
    }
    // písmena stanovišť
    for (let i = 0; i < siteSprites.length; i++) siteSprites[i].position.y = 9 + Math.sin(time * 1.3 + i * 2) * 0.25;
    // polární záře
    for (const am of auroraMats) am.uniforms.uTime.value = time;
    // sníh kolem kamery
    {
      const a = snowPos;
      const d = Math.min(dt, 0.1);
      for (let i = 0; i < SNOW_N; i++) {
        const k = i * 3;
        a[k + 1] -= snowSpd[i] * d;
        a[k] += Math.sin(time * 0.8 + snowPh[i]) * 0.35 * d + 0.15 * d;
        a[k + 2] += Math.cos(time * 0.6 + snowPh[i]) * 0.25 * d;
        let dy = a[k + 1] - cam.y;
        if (dy < -6) a[k + 1] += SHT; else if (dy > SHT - 6) a[k + 1] -= SHT;
        const dx = a[k] - cam.x;
        if (dx > SR) a[k] -= SR * 2; else if (dx < -SR) a[k] += SR * 2;
        const dz = a[k + 2] - cam.z;
        if (dz > SR) a[k + 2] -= SR * 2; else if (dz < -SR) a[k + 2] += SR * 2;
        const ci = Math.floor((a[k] + cgOff) / CG), cj = Math.floor((a[k + 2] + cgOff) / CG);
        if (ci >= 0 && cj >= 0 && ci < cgN && cj < cgN) {
          const cv = cover[ci * cgN + cj];
          if (cv > 0 && a[k + 1] < cv) a[k + 1] = cam.y + SHT - 6 - (i % 7) * 0.3;
        }
      }
      snowGeo.attributes.position.needsUpdate = true;
    }
    // bodová světla – nejbližší lampy
    lightTimer -= dt;
    if (lightTimer <= 0 && lastCam.distanceToSquared(cam) > 4) {
      lightTimer = 0.3;
      lastCam.copy(cam);
      assignLights(cam);
    }
  }

  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    root.removeFromParent();
    const geos = new Set(extraGeos), mset = new Set(extraMats);
    root.traverse((o) => {
      if (o.isSprite) { if (o.material) mset.add(o.material); return; }
      if (o.geometry) geos.add(o.geometry);
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => mset.add(m));
      if (o.isInstancedMesh) o.dispose();
      if (o.isLight && o.dispose) o.dispose();
    });
    for (const g of geos) g.dispose();
    for (const m of mset) m.dispose();
    mats.dispose();
    tex.dispose();
    for (const t of extraTex) t.dispose();
    if (envRT) envRT.dispose();
    scene.background = null;
    scene.fog = null;
    scene.environment = null;
    for (const b of batches) b.geometry = null;
  }

  return { root, moon, update, dispose };
}
