// Modely postav a zbraní, procedurální wrapy (potahy) zbraní a skiny postav.
// Vše je stylizované, ale s realističtějšími proporcemi a PBR materiály.
// Geometrie a materiály jsou sdílené v cache – instance jsou jen klony scény.
import * as THREE from 'three';
import { WRAPPABLE, skinOf } from '/shared/cosmetics.js';

const TAU = Math.PI * 2;
const _Y = new THREE.Vector3(0, 1, 0);

// ------------------------------------------------------------------ pomocné
function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

// Kreslení „přes okraj“ – kvůli bezešvé dlaždici.
function wrapDraw(size, fn) {
  for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) fn(dx, dy);
}

function noise(g, w, h, n, rnd, colorFn) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = colorFn(rnd);
    const s = 1 + rnd() * 2;
    g.fillRect(rnd() * w, rnd() * h, s, s);
  }
}

function toTex(canvas, repeat = 1) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 4;
  return t;
}

// ------------------------------------------------------------------ wrapy (canvas)
const WRAP_SIZE = 256;
const WRAP_REPEAT = 5; // UV jsou v metrech → 1 dlaždice = 0,2 m
const wrapCanvasCache = new Map();

function drawCandy(g, S) {
  const img = g.createImageData(S, S);
  const d = img.data;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const k = (x + y) % 128;
      const i = (y * S + x) * 4;
      let r = 250, gg = 248, b = 244;
      if (k < 46) { r = 208; gg = 16; b = 42; } else if (k >= 70 && k < 78) { r = 40; gg = 150; b = 70; }
      // jemný lesk
      const sh = 1 - 0.07 * Math.sin(((x - y) / S) * TAU * 2);
      d[i] = r * sh; d[i + 1] = gg * sh; d[i + 2] = b * sh; d[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
}

function drawGold(g, S) {
  const rnd = rng(11);
  g.fillStyle = '#d2a032'; g.fillRect(0, 0, S, S);
  noise(g, S, S, 3000, rnd, (r) => `rgba(${120 + r() * 120},${90 + r() * 90},${20 + r() * 30},0.25)`);
  // gravírované spirály
  g.lineCap = 'round';
  const cell = S / 2;
  for (let cy = 0; cy < 2; cy++) {
    for (let cx = 0; cx < 2; cx++) {
      const ox = cx * cell + cell / 2, oy = cy * cell + cell / 2;
      const flip = (cx + cy) % 2 ? -1 : 1;
      for (const [col, off, lw] of [['rgba(255,236,160,0.75)', 1.2, 2], ['rgba(110,70,10,0.85)', 0, 2.2]]) {
        g.strokeStyle = col; g.lineWidth = lw;
        for (const rot of [0, Math.PI]) {
          g.beginPath();
          for (let t = 0; t <= 1; t += 0.02) {
            const a = rot + flip * t * TAU * 1.4;
            const rr = 6 + t * 44;
            const x = ox + Math.cos(a) * rr + off, y = oy + Math.sin(a) * rr * 0.8 + off;
            if (t === 0) g.moveTo(x, y); else g.lineTo(x, y);
          }
          g.stroke();
        }
        // lístky
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU;
          g.beginPath();
          g.ellipse(ox + Math.cos(a) * 54 + off, oy + Math.sin(a) * 54 + off, 7, 3, a, 0, TAU);
          g.stroke();
        }
      }
    }
  }
  g.strokeStyle = 'rgba(110,70,10,0.7)'; g.lineWidth = 2;
  for (let i = 0; i <= 2; i++) {
    g.beginPath(); g.moveTo(0, i * cell); g.lineTo(S, i * cell); g.stroke();
    g.beginPath(); g.moveTo(i * cell, 0); g.lineTo(i * cell, S); g.stroke();
  }
}

function drawGinger(g, S) {
  const rnd = rng(23);
  g.fillStyle = '#9c5a22'; g.fillRect(0, 0, S, S);
  noise(g, S, S, 2600, rnd, (r) => (r() < 0.5 ? `rgba(70,32,8,${0.2 + r() * 0.3})` : `rgba(200,140,70,${0.15 + r() * 0.25})`));
  g.lineCap = 'round'; g.lineJoin = 'round';
  const squiggle = (y0, amp, per, color, lw, off) => {
    g.strokeStyle = color; g.lineWidth = lw;
    g.beginPath();
    for (let x = -4; x <= S + 4; x += 2) {
      const y = y0 + amp * Math.sin((x / per) * TAU) + off;
      if (x === -4) g.moveTo(x + off, y); else g.lineTo(x + off, y);
    }
    g.stroke();
  };
  for (const [y0, amp, per] of [[44, 12, 64], [172, 12, 64]]) {
    squiggle(y0, amp, per, 'rgba(60,25,5,0.45)', 7, 2);
    squiggle(y0, amp, per, '#fbf6ee', 6, 0);
  }
  // cikcak poleva
  for (const [col, lw, off] of [['rgba(60,25,5,0.45)', 6, 2], ['#fbf6ee', 5, 0]]) {
    g.strokeStyle = col; g.lineWidth = lw;
    g.beginPath();
    for (let i = 0; i <= 16; i++) g.lineTo(i * 16 + off, 108 + (i % 2 ? 12 : -12) + off);
    g.stroke();
  }
  // tečky polevy
  for (let i = 0; i < 8; i++) {
    const x = i * 32 + 16;
    for (const y of [236, 0, 256]) {
      g.fillStyle = 'rgba(60,25,5,0.45)'; g.beginPath(); g.arc(x + 1.5, y + 1.5, 5, 0, TAU); g.fill();
      g.fillStyle = '#fbf6ee'; g.beginPath(); g.arc(x, y, 5, 0, TAU); g.fill();
    }
  }
}

function voronoi(S, n, seed, shade) {
  const rnd = rng(seed);
  const pts = [];
  for (let i = 0; i < n; i++) pts.push({ x: rnd() * S, y: rnd() * S, c: rnd(), vx: rnd() * 2 - 1, vy: rnd() * 2 - 1 });
  const img = new ImageData(S, S);
  const d = img.data;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      let d1 = 1e9, d2 = 1e9, best = null, bdx = 0, bdy = 0;
      for (const p of pts) {
        let dx = x - p.x, dy = y - p.y;
        if (dx > S / 2) dx -= S; else if (dx < -S / 2) dx += S;
        if (dy > S / 2) dy -= S; else if (dy < -S / 2) dy += S;
        const dd = dx * dx + dy * dy;
        if (dd < d1) { d2 = d1; d1 = dd; best = p; bdx = dx; bdy = dy; } else if (dd < d2) d2 = dd;
      }
      const edge = Math.sqrt(d2) - Math.sqrt(d1);
      const col = shade(best, bdx, bdy, edge);
      const i = (y * S + x) * 4;
      d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255;
    }
  }
  return img;
}

function drawIce(g, S) {
  const img = voronoi(S, 26, 7, (p, dx, dy, edge) => {
    const f = 0.82 + 0.18 * p.c + 0.004 * (dx * p.vx + dy * p.vy);
    let r = 168 * f, gg = 214 * f, b = 245 * Math.min(1.08, f + 0.05);
    if (edge < 2.2) { const k = 1 - edge / 2.2; r += (255 - r) * k; gg += (255 - gg) * k; b += (255 - b) * k; }
    return [Math.min(255, r), Math.min(255, gg), Math.min(255, b)];
  });
  g.putImageData(img, 0, 0);
  const rnd = rng(8);
  g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 1;
  for (let i = 0; i < 18; i++) {
    const x = rnd() * S, y = rnd() * S, a = rnd() * TAU, l = 10 + rnd() * 30;
    wrapDraw(S, (ox, oy) => {
      g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); g.stroke();
    });
  }
}

function drawAurora(g, S) {
  g.fillStyle = '#050c20'; g.fillRect(0, 0, S, S);
  const rnd = rng(31);
  for (let i = 0; i < 70; i++) {
    g.fillStyle = `rgba(255,255,255,${0.3 + rnd() * 0.6})`;
    g.fillRect(rnd() * S, rnd() * S, 1, 1);
  }
  g.globalCompositeOperation = 'lighter';
  const bands = [
    ['61,255,154', 96, 26, 2, 22, 3, 0.2],
    ['42,212,212', 140, 22, 1, 18, 4, 1.7],
    ['154,92,255', 176, 18, 3, 14, 2, 3.1],
  ];
  for (const [rgb, y0, h, k1, a1, k2, ph] of bands) {
    for (let x = 0; x < S; x++) {
      const t = x / S;
      const yc = y0 + a1 * Math.sin(t * TAU * k1 + ph) + 8 * Math.sin(t * TAU * k2 + ph * 2);
      const hh = h * (0.7 + 0.3 * Math.sin(t * TAU * 5 + ph));
      const grd = g.createLinearGradient(0, yc - hh * 1.6, 0, yc + hh * 0.6);
      grd.addColorStop(0, `rgba(${rgb},0)`);
      grd.addColorStop(0.75, `rgba(${rgb},0.55)`);
      grd.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = grd;
      g.fillRect(x, yc - hh * 1.6, 1, hh * 2.2);
    }
  }
  g.globalCompositeOperation = 'source-over';
}

function star(g, x, y, r1, r2, n = 5, rot = -Math.PI / 2) {
  g.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? r2 : r1;
    const a = rot + (i / (n * 2)) * TAU;
    g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  g.closePath();
}

function drawGift(g, S) {
  g.fillStyle = '#b3122e'; g.fillRect(0, 0, S, S);
  g.strokeStyle = 'rgba(120,0,20,0.35)'; g.lineWidth = 3;
  for (let i = -S; i < S * 2; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + S, S); g.stroke(); }
  // stuha
  const band = (horiz) => {
    const grd = horiz ? g.createLinearGradient(0, 112, 0, 144) : g.createLinearGradient(112, 0, 144, 0);
    grd.addColorStop(0, '#8a6210'); grd.addColorStop(0.2, '#f5d36a'); grd.addColorStop(0.5, '#ffe9a0');
    grd.addColorStop(0.8, '#e0b040'); grd.addColorStop(1, '#8a6210');
    g.fillStyle = grd;
    if (horiz) g.fillRect(0, 112, S, 32); else g.fillRect(112, 0, 32, S);
  };
  band(false); band(true);
  // hvězdy
  const pos = [[56, 56], [200, 56], [56, 200], [200, 200], [0, 0]];
  for (const [x, y] of pos) {
    wrapDraw(S, (ox, oy) => {
      star(g, x + ox, y + oy, 18, 7.5);
      g.fillStyle = '#f2c94c'; g.fill();
      g.strokeStyle = '#8a6210'; g.lineWidth = 1.5; g.stroke();
    });
  }
  const rnd = rng(5);
  g.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 40; i++) {
    const x = rnd() * S, y = rnd() * S;
    if (Math.abs(x - 128) < 22 || Math.abs(y - 128) < 22) continue;
    g.beginPath(); g.arc(x, y, 1.6, 0, TAU); g.fill();
  }
}

let emberCracks = null;
function emberPaths(S) {
  if (emberCracks) return emberCracks;
  const rnd = rng(77);
  const paths = [];
  const walk = (x, y, a, steps, depth) => {
    const p = [[x, y]];
    for (let i = 0; i < steps; i++) {
      a += (rnd() - 0.5) * 1.1;
      x += Math.cos(a) * (7 + rnd() * 8);
      y += Math.sin(a) * (7 + rnd() * 8);
      p.push([x, y]);
      if (depth < 2 && rnd() < 0.12) walk(x, y, a + (rnd() < 0.5 ? 1 : -1) * (0.6 + rnd() * 0.6), 4 + (rnd() * 6) | 0, depth + 1);
    }
    paths.push({ p, w: depth === 0 ? 1 : 0.6 });
  };
  for (let i = 0; i < 11; i++) walk(rnd() * S, rnd() * S, rnd() * TAU, 10 + (rnd() * 10) | 0, 0);
  emberCracks = paths;
  return paths;
}

function strokePaths(g, S, paths, lw, color, blur = 0, blurColor = null) {
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = color;
  g.shadowBlur = blur; g.shadowColor = blurColor || color;
  for (const { p, w } of paths) {
    g.lineWidth = lw * w;
    wrapDraw(S, (ox, oy) => {
      g.beginPath();
      p.forEach(([x, y], i) => (i ? g.lineTo(x + ox, y + oy) : g.moveTo(x + ox, y + oy)));
      g.stroke();
    });
  }
  g.shadowBlur = 0;
}

function drawEmber(g, S) {
  const rnd = rng(41);
  g.fillStyle = '#141313'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 60; i++) {
    const x = rnd() * S, y = rnd() * S, r = 6 + rnd() * 20, v = 18 + rnd() * 26;
    wrapDraw(S, (ox, oy) => {
      g.fillStyle = `rgba(${v},${v},${v + 2},0.6)`;
      g.beginPath(); g.moveTo(x + ox, y + oy - r);
      for (let k = 1; k < 6; k++) { const a = (k / 6) * TAU - Math.PI / 2; g.lineTo(x + ox + Math.cos(a) * r * (0.6 + 0.4 * ((k * 7) % 3) / 2), y + oy + Math.sin(a) * r); }
      g.fill();
    });
  }
  noise(g, S, S, 1500, rnd, (r) => `rgba(${90 + r() * 60},${90 + r() * 60},${90 + r() * 60},0.2)`);
  const paths = emberPaths(S);
  strokePaths(g, S, paths, 6, '#2a0800');
  strokePaths(g, S, paths, 3, '#ff6a1a', 6, '#ff3a00');
  strokePaths(g, S, paths, 1.2, '#ffd27a');
}

function drawEmberEmissive(g, S) {
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
  const paths = emberPaths(S);
  strokePaths(g, S, paths, 4, '#c83200', 8, '#ff3a00');
  strokePaths(g, S, paths, 2, '#ff8a2a');
  strokePaths(g, S, paths, 0.9, '#ffe7a0');
}

const REINDEER = [
  'x..x........',
  '.xx.........',
  '.xxx........',
  'xxxx........',
  '..xxxxxxxxx.',
  '..xxxxxxxxxx',
  '...xxxxxxxx.',
  '...x.x..x.x.',
  '...x.x..x.x.',
  '...x.x..x.x.',
];
const SNOWFLAKE = ['x..x..x', '.x.x.x.', '..xxx..', 'xxxxxxx', '..xxx..', '.x.x.x.', 'x..x..x'];

function drawSweater(g, S) {
  const N = 32, C = S / N;
  const RED = '#b5162b', WHITE = '#f4efe6', GREEN = '#1d7a3e';
  const grid = [];
  for (let r = 0; r < N; r++) grid.push(new Array(N).fill(RED));
  const put = (r, c, col) => { grid[((r % N) + N) % N][((c % N) + N) % N] = col; };
  for (let c = 0; c < N; c++) {
    put(0, c, GREEN); put(1, c, GREEN); put(14, c, GREEN); put(15, c, GREEN);
    put(2, c, c % 2 ? WHITE : RED); put(13, c, c % 2 ? RED : WHITE);
    put(16, c, c % 4 === 0 ? WHITE : RED); put(31, c, c % 4 === 2 ? WHITE : RED);
  }
  for (const oc of [2, 18]) REINDEER.forEach((row, r) => [...row].forEach((ch, c) => { if (ch === 'x') put(3 + r, oc + c, WHITE); }));
  for (const [or, oc] of [[20, 4], [20, 20]]) SNOWFLAKE.forEach((row, r) => [...row].forEach((ch, c) => { if (ch === 'x') put(or + r, oc + c, WHITE); }));
  for (const [r, c] of [[23, 15], [23, 31], [28, 12], [28, 28], [19, 13], [19, 29]]) put(r, c, GREEN);
  g.fillStyle = '#7a0d1c'; g.fillRect(0, 0, S, S);
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const x = c * C, y = r * C, col = grid[r][c];
      g.fillStyle = col;
      for (const s of [-1, 1]) {
        g.beginPath();
        g.ellipse(x + C / 2 + s * C * 0.22, y + C / 2, C * 0.26, C * 0.52, s * -0.45, 0, TAU);
        g.fill();
      }
      g.strokeStyle = 'rgba(0,0,0,0.18)'; g.lineWidth = 0.8;
      g.beginPath(); g.moveTo(x + C / 2, y + 1); g.lineTo(x + C / 2, y + C - 1); g.stroke();
    }
  }
}

function drawSnowCamo(g, S) {
  const rnd = rng(59);
  g.fillStyle = '#eef2f7'; g.fillRect(0, 0, S, S);
  const layers = [['#c9d2de', 14], ['#93a3b8', 10], ['#5f7088', 7]];
  for (const [col, n] of layers) {
    g.fillStyle = col;
    for (let i = 0; i < n; i++) {
      const x = rnd() * S, y = rnd() * S;
      const blobs = [];
      for (let k = 0; k < 6; k++) blobs.push([x + (rnd() - 0.5) * 46, y + (rnd() - 0.5) * 30, 8 + rnd() * 16]);
      wrapDraw(S, (ox, oy) => {
        for (const [bx, by, br] of blobs) { g.beginPath(); g.ellipse(bx + ox, by + oy, br * 1.3, br, 0.4, 0, TAU); g.fill(); }
      });
    }
  }
  noise(g, S, S, 1200, rnd, (r) => `rgba(255,255,255,${r() * 0.35})`);
}

function drawStarsOnly(g, S, withBg) {
  const rnd = rng(97);
  if (withBg) {
    g.fillStyle = '#0b1638'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 8; i++) {
      const x = rnd() * S, y = rnd() * S, r = 30 + rnd() * 50;
      const col = rnd() < 0.5 ? '60,90,180' : '110,60,170';
      wrapDraw(S, (ox, oy) => {
        const grd = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
        grd.addColorStop(0, `rgba(${col},0.35)`); grd.addColorStop(1, `rgba(${col},0)`);
        g.fillStyle = grd; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
      });
    }
  } else {
    g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 8 * 5; i++) rnd();
  }
  for (let i = 0; i < 150; i++) {
    const x = rnd() * S, y = rnd() * S, s = rnd() < 0.85 ? 1 : 2, a = 0.5 + rnd() * 0.5;
    g.fillStyle = `rgba(255,${235 + rnd() * 20},${200 + rnd() * 55},${a})`;
    g.fillRect(x, y, s, s);
  }
  for (let i = 0; i < 9; i++) {
    const x = 10 + rnd() * (S - 20), y = 10 + rnd() * (S - 20), l = 5 + rnd() * 6;
    g.strokeStyle = 'rgba(255,250,220,0.95)'; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(x - l, y); g.lineTo(x + l, y); g.moveTo(x, y - l); g.lineTo(x, y + l); g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 1.8, 0, TAU); g.fill();
  }
}

const WRAP_DRAW = {
  candy: drawCandy,
  gold: drawGold,
  ginger: drawGinger,
  ice: drawIce,
  aurora: drawAurora,
  gift: drawGift,
  ember: drawEmber,
  sweater: drawSweater,
  snowcamo: drawSnowCamo,
  starry: (g, S) => drawStarsOnly(g, S, true),
};

function wrapCanvas(id, emissive = false) {
  const key = id + (emissive ? ':E' : '');
  let c = wrapCanvasCache.get(key);
  if (c) return c;
  c = makeCanvas(WRAP_SIZE, WRAP_SIZE);
  const g = c.getContext('2d');
  if (emissive) {
    if (id === 'ember') drawEmberEmissive(g, WRAP_SIZE);
    else if (id === 'starry') drawStarsOnly(g, WRAP_SIZE, false);
    else (WRAP_DRAW[id] || drawCandy)(g, WRAP_SIZE);
  } else (WRAP_DRAW[id] || drawCandy)(g, WRAP_SIZE);
  wrapCanvasCache.set(key, c);
  return c;
}

const wrapTexCache = new Map();
export function wrapTexture(wrapId) {
  if (!wrapId || wrapId === 'factory' || !WRAP_DRAW[wrapId]) return null;
  let t = wrapTexCache.get(wrapId);
  if (!t) {
    t = toTex(wrapCanvas(wrapId), WRAP_REPEAT);
    wrapTexCache.set(wrapId, t);
  }
  return t;
}

function wrapEmissiveTexture(wrapId) {
  const key = wrapId + ':E';
  let t = wrapTexCache.get(key);
  if (!t) {
    t = toTex(wrapCanvas(wrapId, true), WRAP_REPEAT);
    wrapTexCache.set(key, t);
  }
  return t;
}

const swatchCache = new Map();
export function wrapSwatch(wrapId) {
  const id = WRAP_DRAW[wrapId] ? wrapId : 'factory';
  if (swatchCache.has(id)) return swatchCache.get(id);
  const S = 64;
  const c = makeCanvas(S, S);
  const g = c.getContext('2d');
  if (id === 'factory') {
    const grd = g.createLinearGradient(0, 0, S, S);
    grd.addColorStop(0, '#5a6069'); grd.addColorStop(0.5, '#3a3f47'); grd.addColorStop(1, '#24272c');
    g.fillStyle = grd; g.fillRect(0, 0, S, S);
    const rnd = rng(3);
    for (let i = 0; i < 70; i++) {
      g.strokeStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '0,0,0'},${0.04 + rnd() * 0.08})`;
      const y = rnd() * S;
      g.beginPath(); g.moveTo(0, y); g.lineTo(S, y + 6); g.stroke();
    }
    g.fillStyle = 'rgba(0,0,0,0.35)';
    for (let i = 0; i < 4; i++) g.fillRect(8 + i * 13, 40, 6, 14);
    g.fillStyle = 'rgba(255,255,255,0.12)';
    g.fillRect(0, 0, S, 3);
  } else {
    g.drawImage(wrapCanvas(id), 0, 0, WRAP_SIZE, WRAP_SIZE, 0, 0, S, S);
    if (id === 'gold' || id === 'ice') {
      const grd = g.createLinearGradient(0, 0, S, S);
      grd.addColorStop(0, 'rgba(255,255,255,0.35)'); grd.addColorStop(0.45, 'rgba(255,255,255,0)');
      grd.addColorStop(1, 'rgba(0,0,0,0.25)');
      g.fillStyle = grd; g.fillRect(0, 0, S, S);
    }
  }
  const url = c.toDataURL('image/png');
  swatchCache.set(id, url);
  return url;
}

// ------------------------------------------------------------------ další textury
const namedTexCache = new Map();
function namedTex(name) {
  let t = namedTexCache.get(name);
  if (t) return t;
  if (name.startsWith('n:') || name.startsWith('r:')) {
    const kind = name.slice(2);
    t = new THREE.CanvasTexture(name[0] === 'n' ? normalCanvas(kind) : roughCanvas(kind));
    t.colorSpace = THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
  } else if (name.startsWith('wrapE:')) t = wrapEmissiveTexture(name.slice(6));
  else if (name.startsWith('wrap:')) t = wrapTexture(name.slice(5));
  else if (name === 'cane') {
    const S = 64, c = makeCanvas(S, S), g = c.getContext('2d');
    const img = g.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const k = (x + y) % 64, i = (y * S + x) * 4;
      let col = [252, 250, 246];
      if (k < 22) col = [212, 18, 40]; else if (k >= 36 && k < 40) col = [212, 18, 40];
      img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2]; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    t = toTex(c, 14);
  } else if (name === 'wood') {
    const S = 128, c = makeCanvas(S, S), g = c.getContext('2d');
    const rnd = rng(19);
    g.fillStyle = '#7a4622'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 46; i++) {
      const y0 = rnd() * S, amp = 2 + rnd() * 4, ph = rnd() * TAU;
      g.strokeStyle = rnd() < 0.5 ? `rgba(60,28,10,${0.25 + rnd() * 0.35})` : `rgba(170,110,60,${0.2 + rnd() * 0.25})`;
      g.lineWidth = 0.6 + rnd() * 1.6;
      g.beginPath();
      for (let x = 0; x <= S; x += 4) {
        const y = y0 + amp * Math.sin((x / S) * TAU + ph);
        if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
    }
    t = toTex(c, 6);
  } else if (name === 'crumb') {
    const S = 128, c = makeCanvas(S, S), g = c.getContext('2d');
    const rnd = rng(29);
    g.fillStyle = '#a5672c'; g.fillRect(0, 0, S, S);
    noise(g, S, S, 1400, rnd, (r) => (r() < 0.55 ? `rgba(80,38,10,${0.2 + r() * 0.35})` : `rgba(215,160,90,${0.2 + r() * 0.3})`));
    t = toTex(c, 6);
  } else if (name.startsWith('stripe:')) {
    const [, a, b] = name.split(':');
    const c = makeCanvas(8, 64), g = c.getContext('2d');
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? b : a; g.fillRect(0, i * 8, 8, 8); }
    t = toTex(c, 1);
    t.repeat.set(1, 1.2);
  } else if (name === 'env') {
    const W = 256, H = 128, c = makeCanvas(W, H), g = c.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#8fa9de'); grd.addColorStop(0.42, '#d9dcef'); grd.addColorStop(0.5, '#f3dcc0');
    grd.addColorStop(0.56, '#6a6f84'); grd.addColorStop(1, '#22263a');
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(255,248,230,0.95)';
    for (const [x, y, r] of [[40, 22, 10], [150, 30, 14], [210, 18, 7], [95, 40, 6]]) {
      g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    }
    t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.mapping = THREE.EquirectangularReflectionMapping;
  }
  namedTexCache.set(name, t);
  return t;
}

// ------------------------------------------------------------------ procedurální normálové mapy
const NM_SIZE = 128;
function tileNoise(S, cells, seed) {
  const rnd = rng(seed);
  const g = [];
  for (let i = 0; i < cells * cells; i++) g.push(rnd());
  const at = (i, j) => g[(((j % cells) + cells) % cells) * cells + (((i % cells) + cells) % cells)];
  return (x, y) => {
    const fx = (x / S) * cells, fy = (y / S) * cells;
    const i = Math.floor(fx), j = Math.floor(fy);
    const u = fx - i, v = fy - j;
    const su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
    return (at(i, j) * (1 - su) + at(i + 1, j) * su) * (1 - sv) + (at(i, j + 1) * (1 - su) + at(i + 1, j + 1) * su) * sv;
  };
}

const heightCache = new Map();
function heightField(kind) {
  if (heightCache.has(kind)) return heightCache.get(kind);
  const S = NM_SIZE;
  const h = new Float32Array(S * S);
  if (kind === 'fur') {
    // krátké chlupy – tahy na plátně, pak jas jako výška
    const c = makeCanvas(S, S), g = c.getContext('2d');
    g.fillStyle = '#808080'; g.fillRect(0, 0, S, S);
    const rnd = rng(404);
    g.lineCap = 'round';
    for (let i = 0; i < 1400; i++) {
      const x = rnd() * S, y = rnd() * S, l = 5 + rnd() * 9, a = Math.PI / 2 + (rnd() - 0.5) * 0.7;
      const v = (rnd() * 255) | 0;
      g.strokeStyle = `rgba(${v},${v},${v},0.55)`;
      g.lineWidth = 0.8 + rnd() * 1.2;
      wrapDraw(S, (ox, oy) => {
        g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); g.stroke();
      });
    }
    const d = g.getImageData(0, 0, S, S).data;
    for (let i = 0; i < S * S; i++) h[i] = d[i * 4] / 255;
  } else {
    const n1 = tileNoise(S, 8, 11), n2 = tileNoise(S, 32, 12), n3 = tileNoise(S, 64, 13);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let v = 0.5;
      if (kind === 'fabric') {
        // keprová vazba
        const cell = (Math.floor(x / 4) + Math.floor(y / 4)) % 2;
        v = cell ? Math.sin(Math.PI * ((y % 4) + 0.5) / 4) : Math.sin(Math.PI * ((x % 4) + 0.5) / 4);
        v = 0.25 + v * 0.5 + (n2(x, y) - 0.5) * 0.3 + (n1(x, y) - 0.5) * 0.25;
      } else if (kind === 'knit') {
        const cx = x % 8, cy = y % 8;
        const side = cx < 4 ? cx : 7 - cx;
        v = 0.3 + 0.5 * Math.sin(Math.PI * ((cy + side * 0.8) % 8) / 8) + (n3(x, y) - 0.5) * 0.2;
      } else if (kind === 'wrinkle') {
        const w = Math.sin(((y + 22 * n1(x, y) + 6 * n2(x, y)) / S) * TAU * 9);
        v = 0.5 + 0.3 * w * Math.max(0, n2(x, y) * 1.6 - 0.35) + (n3(x, y) - 0.5) * 0.45 + (n1(x, y) - 0.5) * 0.3;
      } else if (kind === 'leather') {
        v = n2(x, y) * 0.55 + n3(x, y) * 0.45;
      } else if (kind === 'skin') {
        v = 0.5 + (n3(x, y) - 0.5) * 0.6 + (n1(x, y) - 0.5) * 0.2;
      }
      h[y * S + x] = v;
    }
  }
  heightCache.set(kind, h);
  return h;
}

const NM_STRENGTH = { fabric: 3, knit: 3, fur: 4, wrinkle: 3.5, leather: 2.5, skin: 1.5 };
function normalCanvas(kind) {
  const S = NM_SIZE, h = heightField(kind);
  const c = makeCanvas(S, S), g = c.getContext('2d');
  const img = g.createImageData(S, S);
  const k = NM_STRENGTH[kind] || 2;
  const H = (x, y) => h[((y + S) % S) * S + ((x + S) % S)];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * k, dy = (H(x, y + 1) - H(x, y - 1)) * k;
    const l = Math.hypot(dx, dy, 1);
    const i = (y * S + x) * 4;
    img.data[i] = ((-dx / l) * 0.5 + 0.5) * 255;
    img.data[i + 1] = ((dy / l) * 0.5 + 0.5) * 255;
    img.data[i + 2] = ((1 / l) * 0.5 + 0.5) * 255;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

function roughCanvas(kind) {
  const S = NM_SIZE, h = heightField(kind);
  const c = makeCanvas(S, S), g = c.getContext('2d');
  const img = g.createImageData(S, S);
  for (let i = 0; i < S * S; i++) {
    const v = (0.72 + 0.28 * (1 - h[i])) * 255;
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

// Textura s vlastním opakováním (sdílí obrázek se základní texturou).
function texRep(name, rep) {
  const r = Array.isArray(rep) ? rep : [rep || 1, rep || 1];
  const key = name + '@' + r[0] + ',' + r[1];
  let t = namedTexCache.get(key);
  if (t) return t;
  const base = namedTex(name);
  t = base.clone();
  t.repeat.set(r[0], r[1]);
  t.needsUpdate = true;
  namedTexCache.set(key, t);
  return t;
}

// ------------------------------------------------------------------ materiály
// spec: { color, r (roughness), mt (metalness), tex, emissive, ei, emTex, flat, env, glow, side, op,
//         nrm (normálová mapa), ns (síla), rmap (mapa drsnosti), rep ([u,v] opakování), vc (barvy vrcholů),
//         sheen, sheenC, sheenR (samet/srst – MeshPhysicalMaterial) }
const matCache = new Map();
function getMat(spec, lite = false) {
  const key = (lite ? 'L' : 'S') + JSON.stringify(spec);
  let m = matCache.get(key);
  if (m) return m;
  if (spec.glow !== undefined) {
    m = new THREE.MeshBasicMaterial({ color: new THREE.Color(spec.color).multiplyScalar(spec.glow), toneMapped: false });
  } else {
    const p = { color: new THREE.Color(spec.color ?? 0xffffff) };
    if (spec.tex) p.map = namedTex(spec.tex);
    if (spec.emissive !== undefined) { p.emissive = new THREE.Color(spec.emissive); p.emissiveIntensity = spec.ei ?? 1; }
    if (spec.emTex) p.emissiveMap = namedTex(spec.emTex);
    if (spec.flat) p.flatShading = true;
    if (spec.side) p.side = THREE.DoubleSide;
    if (spec.op !== undefined) { p.transparent = true; p.opacity = spec.op; p.depthWrite = false; }
    if (spec.vc) p.vertexColors = true;
    if (!lite && spec.nrm) {
      p.normalMap = texRep('n:' + spec.nrm, spec.rep);
      const ns = spec.ns ?? 1;
      p.normalScale = new THREE.Vector2(ns, ns);
    }
    if (!lite && spec.rmap) p.roughnessMap = texRep('r:' + spec.rmap, spec.rep);
    if (lite) m = new THREE.MeshLambertMaterial(p);
    else if (spec.sheen) {
      m = new THREE.MeshPhysicalMaterial({
        ...p, roughness: spec.r ?? 0.75, metalness: spec.mt ?? 0,
        sheen: spec.sheen, sheenColor: new THREE.Color(spec.sheenC ?? spec.color ?? 0xffffff), sheenRoughness: spec.sheenR ?? 0.5,
      });
    } else {
      m = new THREE.MeshStandardMaterial({ ...p, roughness: spec.r ?? 0.75, metalness: spec.mt ?? 0 });
      if (spec.env) { m.envMap = namedTex('env'); m.envMapIntensity = spec.env; }
    }
  }
  matCache.set(key, m);
  return m;
}

// Pojmenované materiály zbraní.
const WM = {
  metal: { color: 0x3a3f47, r: 0.35, mt: 0.8, env: 0.9 },
  metalLight: { color: 0x8a919b, r: 0.3, mt: 0.85, env: 1 },
  steel: { color: 0x565c66, r: 0.3, mt: 0.85, env: 1 },
  polymer: { color: 0x1d1f23, r: 0.65, mt: 0.05 },
  gold: { color: 0xe3b24a, r: 0.28, mt: 0.85, env: 1.2 },
  brass: { color: 0xb8862b, r: 0.35, mt: 0.8, env: 1 },
  goldPaint: { color: 0xd9a63a, r: 0.32, mt: 0.6, env: 1 },
  wood: { color: 0xffffff, tex: 'wood', r: 0.6 },
  woodDark: { color: 0x5a3418, r: 0.6 },
  antler: { color: 0xe6d6b0, r: 0.6 },
  leather: { color: 0x7a1020, r: 0.55 },
  green: { color: 0x1f8a45, r: 0.45, mt: 0.15 },
  greenDark: { color: 0x135c2c, r: 0.55, mt: 0.1 },
  red: { color: 0xc8102e, r: 0.4, mt: 0.1 },
  holly: { color: 0x1b7a35, r: 0.4 },
  berry: { color: 0xd8102a, r: 0.25 },
  ginger: { color: 0xffffff, tex: 'crumb', r: 0.85 },
  icing: { color: 0xfbf7f0, r: 0.45 },
  candyRed: { color: 0xd8102a, r: 0.2 },
  candyGreen: { color: 0x1f9d55, r: 0.2 },
  ice: { color: 0xa6dcff, r: 0.12, mt: 0.1, emissive: 0x1a4466, ei: 0.6, env: 1 },
  iceClear: { color: 0xd8f2ff, r: 0.05, mt: 0.1, emissive: 0x2a6a90, ei: 0.5, env: 1.2 },
  iceDark: { color: 0x2c4566, r: 0.4, mt: 0.5, env: 0.8 },
  arctic: { color: 0xeef3f8, r: 0.55 },
  arcticGrey: { color: 0x8696a8, r: 0.6 },
  lens: { color: 0x2a5a90, r: 0.05, mt: 0.6, emissive: 0x1a4a7a, ei: 0.8, env: 1.5 },
  reticle: { color: 0x40ffd0, glow: 2 },
  redDot: { color: 0xff2030, glow: 2.5 },
  ornament: { color: 0xc8102e, r: 0.08, mt: 0.35, env: 1.4 },
  snow: { color: 0xf3f7ff, r: 0.95 },
  ribbonBlue: { color: 0x2f7dd2, r: 0.45 },
  sparkCoat: { color: 0x707070, r: 0.95, mt: 0.2 },
  wire: { color: 0x9aa0a8, r: 0.4, mt: 0.8, env: 1 },
  spark: { color: 0xffd36b, glow: 2.4 },
  sparkHot: { color: 0xfff2c0, glow: 3 },
  coal: { color: 0x1d1d20, r: 0.45, mt: 0.35, flat: true, env: 0.6 },
  wireRed: { color: 0xc81e1e, r: 0.5 },
  wireGreen: { color: 0x1e9a3c, r: 0.5 },
  wireYellow: { color: 0xe0c020, r: 0.5 },
  led: { color: 0xff1a1a, glow: 3 },
  display: { color: 0x22050a, r: 0.2, emissive: 0xff2020, ei: 0.3 },
  cane: { color: 0xffffff, tex: 'cane', r: 0.25 },
  ribbonGreen: { color: 0x1f7a3e, r: 0.6 },
};

// Vlastnosti materiálu podle wrapu.
const WRAP_MAT = {
  candy: { r: 0.25, mt: 0.05, env: 0.6 },
  gold: { r: 0.28, mt: 0.85, env: 1.3 },
  ginger: { r: 0.85 },
  ice: { r: 0.12, mt: 0.15, env: 1.2, emissive: 0x6aa8d0, ei: 0.25, emTex: 'wrap:ice' },
  aurora: { r: 0.35, mt: 0.1, env: 0.6, emissive: 0xffffff, ei: 0.55, emTex: 'wrap:aurora' },
  gift: { r: 0.5, mt: 0.05 },
  ember: { r: 0.75, mt: 0.1, emissive: 0xffffff, ei: 2.2, emTex: 'wrapE:ember' },
  sweater: { r: 0.98 },
  snowcamo: { r: 0.7 },
  starry: { r: 0.35, mt: 0.1, env: 0.5, emissive: 0xffffff, ei: 1.1, emTex: 'wrapE:starry' },
};

function wrapMat(wrapId, lite) {
  return getMat({ color: 0xffffff, tex: 'wrap:' + wrapId, ...WRAP_MAT[wrapId] }, lite);
}

function resolveMat(ud, wrapId, lite) {
  if (ud.w && wrapId && wrapId !== 'factory' && WRAP_MAT[wrapId]) return wrapMat(wrapId, lite);
  const spec = typeof ud.m === 'string' ? WM[ud.m] : ud.m;
  return getMat(spec || WM.metal, lite);
}

// ------------------------------------------------------------------ geometrie
function scaleUV(geo, su, sv) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  return geo;
}

// Kvádr s UV v metrech.
function boxG(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
    const i = f * 4 + k;
    uv.setXY(i, uv.getX(i) * dims[f][0], uv.getY(i) * dims[f][1]);
  }
  return g;
}

// Válec podél osy Z (zadní poloměr rB, přední rF), délka len, střed v počátku.
function cylZ(rB, rF, len, seg = 12) {
  const g = new THREE.CylinderGeometry(rB, rF, len, seg);
  g.rotateX(Math.PI / 2);
  return scaleUV(g, TAU * Math.max(rB, rF), len);
}

// Profil zbraně: body [vpřed, y] vytažené do šířky (osa X). Vpřed = -Z.
function extG(pts, width, bevel = 0.003, curve = 4) {
  const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const depth = Math.max(0.001, width - bevel * 2);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: curve,
  });
  g.rotateY(Math.PI / 2);
  g.translate(-depth / 2, 0, 0);
  g.computeVertexNormals();
  return g;
}

// Zužující se trubice po křivce (rohy, jazyk, parohy…).
function taperTube(points, r0, r1, tubular = 16, radial = 7, ridge = 0) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  const frames = curve.computeFrenetFrames(tubular, false);
  const pos = [], nor = [], uv = [], idx = [];
  const P = new THREE.Vector3(), N = new THREE.Vector3();
  const len = curve.getLength();
  for (let i = 0; i <= tubular; i++) {
    const t = i / tubular;
    curve.getPointAt(t, P);
    let r = r0 + (r1 - r0) * t;
    if (ridge) r *= 1 + ridge * Math.sin(t * 70);
    const n = frames.normals[i], b = frames.binormals[i];
    for (let j = 0; j <= radial; j++) {
      const v = (j / radial) * TAU;
      const s = Math.sin(v), c = -Math.cos(v);
      N.set(c * n.x + s * b.x, c * n.y + s * b.y, c * n.z + s * b.z).normalize();
      pos.push(P.x + r * N.x, P.y + r * N.y, P.z + r * N.z);
      nor.push(N.x, N.y, N.z);
      uv.push(t * len, (j / radial) * TAU * r0);
    }
  }
  for (let i = 0; i < tubular; i++) for (let j = 0; j < radial; j++) {
    const a = i * (radial + 1) + j, b = (i + 1) * (radial + 1) + j;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// Sloučení geometrií (position/normal/uv) do jedné – méně draw callů.
function mergeGeos(list, dispose = true) {
  const parts = list.map((g) => (g.index ? g.toNonIndexed() : g));
  const out = new THREE.BufferGeometry();
  const attrs = [['position', 3], ['normal', 3], ['uv', 2]];
  if (parts.every((g) => g.attributes.color)) attrs.push(['color', 3]);
  for (const [k, sz] of attrs) {
    let total = 0;
    for (const g of parts) total += g.attributes[k] ? g.attributes[k].count * sz : g.attributes.position.count * sz;
    const arr = new Float32Array(total);
    let o = 0;
    for (const g of parts) {
      const a = g.attributes[k];
      if (a) {
        if (a.itemSize === sz) arr.set(a.array, o);
        else for (let i = 0; i < a.count; i++) for (let c = 0; c < sz; c++) arr[o + i * sz + c] = c < a.itemSize ? a.array[i * a.itemSize + c] : 1;
      }
      o += g.attributes.position.count * sz;
    }
    out.setAttribute(k, new THREE.BufferAttribute(arr, sz));
  }
  for (const g of parts) if (!list.includes(g)) g.dispose();
  if (dispose) for (const g of list) g.dispose();
  return out;
}

// Sloučí sourozenecké meshe se stejným materiálem (méně draw callů).
// keyFn(mesh) → klíč materiálu nebo null (mesh se neslučuje).
function consolidate(root, keyFn) {
  const groups = [];
  root.traverse((o) => { if (!o.isMesh) groups.push(o); });
  for (const grp of groups) {
    const buckets = new Map();
    for (const c of grp.children) {
      if (!c.isMesh || c.name || c.children.length) continue;
      const k = keyFn(c);
      if (k == null) continue;
      if (!buckets.has(k)) buckets.set(k, []);
      buckets.get(k).push(c);
    }
    for (const list of buckets.values()) {
      if (list.length < 2) continue;
      const geos = list.map((m) => { m.updateMatrix(); return m.geometry.clone().applyMatrix4(m.matrix); });
      const merged = new THREE.Mesh(mergeGeos(geos), list[0].material);
      merged.userData = { ...list[0].userData };
      merged.castShadow = list[0].castShadow;
      for (const m of list) grp.remove(m);
      grp.add(merged);
    }
  }
}

function placed(geo, pos, quat = null, scale = null) {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(...pos), quat || new THREE.Quaternion(), scale ? new THREE.Vector3(...scale) : new THREE.Vector3(1, 1, 1),
  );
  return geo.applyMatrix4(m);
}

function lathe(points, seg = 16) {
  return new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), seg);
}

function bellGeo(s = 1) {
  return lathe([[0.0005, 0.03], [0.006, 0.03], [0.012, 0.026], [0.016, 0.014], [0.019, 0.0], [0.026, -0.012], [0.028, -0.016], [0.0005, -0.016]].map(([r, y]) => [r * s, y * s]), 12);
}

// Parohy (sob): hlavní větev + výsady, jedna geometrie.
function antlerGeo(s = 1, side = 1) {
  const P = (x, y, z) => [x * s * side, y * s, z * s];
  const parts = [
    taperTube([P(0, 0, 0), P(0.04, 0.1, 0.02), P(0.1, 0.2, 0.04), P(0.14, 0.3, 0.02)], 0.022 * s, 0.008 * s, 10, 6),
    taperTube([P(0.03, 0.08, 0.015), P(0.0, 0.15, -0.03), P(-0.01, 0.2, -0.06)], 0.013 * s, 0.005 * s, 6, 5),
    taperTube([P(0.09, 0.18, 0.035), P(0.08, 0.26, 0.0), P(0.07, 0.31, -0.02)], 0.012 * s, 0.005 * s, 6, 5),
    taperTube([P(0.12, 0.26, 0.03), P(0.2, 0.31, 0.05), P(0.24, 0.33, 0.06)], 0.01 * s, 0.004 * s, 6, 5),
  ];
  return mergeGeos(parts);
}

// ------------------------------------------------------------------ zbraně
function part(parent, geo, m, wrap = false, pos = null, rot = null, name = null) {
  const mesh = new THREE.Mesh(geo);
  mesh.userData.m = m;
  mesh.userData.w = wrap;
  if (pos) mesh.position.set(pos[0], pos[1], pos[2]);
  if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
  if (name) mesh.name = name;
  parent.add(mesh);
  return mesh;
}

// Souřadnice návrhu: x = vpřed (m), y = nahoru. Z = -vpřed.
const at = (fwd, y, x = 0) => [x, y, -fwd];

function triggerGuard(g, fwd, y, r = 0.02) {
  const geo = new THREE.TorusGeometry(r, 0.0035, 5, 12, Math.PI);
  geo.rotateZ(Math.PI);
  geo.rotateY(Math.PI / 2);
  part(g, geo, 'metal', false, at(fwd, y));
  part(g, boxG(0.005, 0.018, 0.006), 'metal', false, at(fwd - 0.004, y - 0.008), [0.3, 0, 0]);
}

function hollyDeco(g, fwd, y, side, scale = 1) {
  const leaf = new THREE.SphereGeometry(0.012 * scale, 6, 4);
  leaf.scale(0.25, 0.5, 1);
  for (const a of [-0.7, 0.7]) part(g, leaf, 'holly', false, [side, y + 0.006 * scale, -fwd - a * 0.012 * scale], [a, 0, 0]);
  const berry = new THREE.SphereGeometry(0.0045 * scale, 6, 4);
  for (const [dz, dy] of [[0, 0], [0.006, -0.004], [-0.006, -0.004]]) part(g, berry, 'berry', false, [side * 1.05, y + dy * scale, -fwd + dz * scale]);
}

function starGeo(r1, r2, depth) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i / 10) * TAU;
    const r = i % 2 ? r2 : r1;
    pts.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r));
  }
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth, bevelEnabled: false });
  g.translate(0, 0, -depth / 2);
  return g;
}

const WEAPON_BUILD = {
  knife(g) {
    // obří cukrová hůlka – rovná „čepel“ vpřed, háček vzadu
    const pts = [];
    for (let i = 0; i <= 6; i++) pts.push([0, 0, -0.38 + i * (0.42 / 6)]);
    const cz = 0.04, cy = 0.055, R = 0.055;
    for (let i = 1; i <= 8; i++) {
      const a = -Math.PI / 2 + (i / 8) * Math.PI * 1.05;
      pts.push([0, cy + Math.sin(a) * R, cz + Math.cos(a) * R]);
    }
    pts.push([0, cy + R * 0.95, cz - 0.03]);
    const geo = taperTube(pts, 0.02, 0.019, 40, 10);
    part(g, geo, 'cane', true);
    // zaostřený hrot
    const tip = new THREE.ConeGeometry(0.0195, 0.07, 10);
    tip.rotateX(-Math.PI / 2);
    scaleUV(tip, 0.12, 0.07);
    part(g, tip, 'cane', true, [0, 0, -0.415]);
    const cap = new THREE.SphereGeometry(0.019, 10, 6);
    part(g, cap, 'cane', true, [0, cy + R * 0.95, cz - 0.03]);
    // omotávka rukojeti + mašle
    part(g, cylZ(0.023, 0.023, 0.1, 12), 'ribbonGreen', false, [0, 0, 0.0]);
    for (const z of [-0.05, 0.05]) part(g, new THREE.TorusGeometry(0.023, 0.004, 5, 14), 'gold', false, [0, 0, z]);
    const bow = new THREE.SphereGeometry(0.02, 8, 5);
    bow.scale(1, 0.5, 0.35);
    for (const s of [-1, 1]) part(g, bow, 'red', false, [s * 0.02, 0.022, -0.055], [0, 0, s * 0.5]);
    part(g, new THREE.SphereGeometry(0.008, 6, 4), 'red', false, [0, 0.022, -0.055]);
    return { muzzle: [0, 0, -0.45], grip: [0, 0], left: null };
  },

  pistol(g) {
    // „Rolničková pistole“ – zlatý závěr, rudá rukojeť, rolnička
    part(g, extG([[-0.065, 0.024], [0.152, 0.024], [0.16, 0.03], [0.16, 0.056], [0.15, 0.066], [-0.055, 0.066], [-0.065, 0.058]], 0.03), 'gold', true);
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) part(g, boxG(0.002, 0.03, 0.003), 'brass', false, at(-0.045 + i * 0.007, 0.045, s * 0.0152));
    part(g, extG([[-0.06, 0.0], [0.148, 0.0], [0.15, 0.025], [-0.06, 0.025]], 0.026), 'metal');
    triggerGuard(g, 0.03, 0.0);
    part(g, extG([[-0.058, 0.002], [0.0, 0.002], [0.004, -0.02], [-0.01, -0.105], [-0.058, -0.112], [-0.07, -0.1], [-0.056, -0.02]], 0.032, 0.004), 'leather', true);
    // zlatá rolnička na boku rukojeti + cesmína
    for (const s of [-1, 1]) {
      part(g, new THREE.SphereGeometry(0.011, 10, 8), 'gold', false, at(-0.034, -0.045, s * 0.017));
      part(g, boxG(0.002, 0.002, 0.012), 'metal', false, at(-0.034, -0.045, s * 0.0275));
      hollyDeco(g, -0.035, -0.075, s * 0.018, 0.9);
    }
    // rolnička visící z rukojeti
    part(g, new THREE.TorusGeometry(0.006, 0.0015, 4, 10), 'gold', false, at(-0.06, -0.118), [0, Math.PI / 2, 0]);
    part(g, bellGeo(0.7), 'gold', false, at(-0.06, -0.135));
    // hlaveň, mířidla
    part(g, cylZ(0.0085, 0.0085, 0.014, 10), 'metal', false, at(0.162, 0.045));
    part(g, new THREE.SphereGeometry(0.005, 8, 6), 'gold', false, at(0.145, 0.07));
    part(g, boxG(0.016, 0.008, 0.006), 'metal', false, at(-0.05, 0.07));
    return { muzzle: [0.172, 0.045], grip: [-0.032, -0.05], left: 'pistol' };
  },

  magnum(g) {
    // „Sobí magnum“ – revolver s dřevěnou rukojetí a parůžky
    part(g, extG([[-0.05, 0.01], [0.075, 0.01], [0.088, 0.03], [0.088, 0.082], [-0.03, 0.088], [-0.052, 0.07]], 0.032), 'metal');
    const drum = cylZ(0.031, 0.031, 0.052, 12);
    part(g, drum, 'steel', false, at(0.04, 0.05));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      part(g, boxG(0.006, 0.006, 0.044), 'polymer', false, [Math.cos(a) * 0.029, 0.05 + Math.sin(a) * 0.029, -0.04], [0, 0, a]);
    }
    part(g, cylZ(0.016, 0.015, 0.19, 12), 'metal', false, at(0.183, 0.058));
    part(g, extG([[0.085, 0.068], [0.278, 0.068], [0.278, 0.082], [0.085, 0.086]], 0.016, 0.002), 'wood', true);
    part(g, extG([[0.085, 0.028], [0.2, 0.034], [0.2, 0.046], [0.085, 0.046]], 0.022, 0.002), 'metal');
    part(g, extG([[-0.048, 0.07], [-0.036, 0.09], [-0.03, 0.08]], 0.008, 0.001), 'metal');
    triggerGuard(g, 0.02, 0.008);
    part(g, extG([[-0.05, 0.014], [-0.004, 0.014], [0.0, -0.01], [-0.018, -0.1], [-0.045, -0.118], [-0.078, -0.108], [-0.072, -0.07], [-0.058, -0.02]], 0.038, 0.005), 'wood', true);
    // parohová intarzie na rukojeti
    for (const s of [-1, 1]) {
      const a = antlerGeo(0.16, 1);
      a.rotateX(-Math.PI / 2 - 0.25);
      a.rotateY(s * Math.PI / 2);
      part(g, a, 'antler', false, at(-0.03, -0.09, s * 0.02));
    }
    // malé parůžky jako zadní mířidlo
    for (const s of [-1, 1]) part(g, antlerGeo(0.13, s), 'antler', false, at(-0.025, 0.085, s * 0.006));
    part(g, boxG(0.004, 0.014, 0.01), 'gold', false, at(0.27, 0.09));
    part(g, cylZ(0.009, 0.009, 0.006, 10), 'polymer', false, at(0.279, 0.058));
    return { muzzle: [0.285, 0.058], grip: [-0.038, -0.05], left: 'pistol' };
  },

  smg(g) {
    // „Skřítkův samopal“ – zelené tělo, červený zásobník, hvězdička na mušce
    part(g, extG([[-0.13, 0.0], [0.2, 0.0], [0.22, 0.02], [0.22, 0.062], [0.2, 0.074], [-0.11, 0.074], [-0.13, 0.062]], 0.05, 0.004), 'green', true);
    for (const s of [-1, 1]) part(g, boxG(0.002, 0.008, 0.28), 'red', false, at(0.04, 0.04, s * 0.0255));
    for (const s of [-1, 1]) part(g, boxG(0.003, 0.012, 0.05), 'polymer', false, at(0.02, 0.055, s * 0.0255));
    part(g, cylZ(0.018, 0.018, 0.085, 12), 'metal', false, at(0.262, 0.04));
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) part(g, cylZ(0.004, 0.004, 0.012, 6), 'polymer', false, at(0.24 + i * 0.02, 0.04, s * 0.016));
    part(g, cylZ(0.013, 0.013, 0.02, 10), 'polymer', false, at(0.313, 0.04));
    part(g, extG([[0.068, 0.002], [0.112, 0.002], [0.13, -0.15], [0.086, -0.156]], 0.028, 0.003), 'red');
    for (let i = 0; i < 4; i++) part(g, boxG(0.03, 0.003, 0.046), 'goldPaint', false, at(0.093 + i * 0.0045, -0.03 - i * 0.03), [-0.12, 0, 0]);
    part(g, extG([[-0.032, 0.002], [0.018, 0.002], [0.014, -0.02], [-0.004, -0.102], [-0.04, -0.106], [-0.036, -0.02]], 0.03, 0.004), 'polymer');
    part(g, extG([[0.148, 0.002], [0.182, 0.002], [0.176, -0.07], [0.152, -0.07]], 0.026, 0.004), 'greenDark', true);
    triggerGuard(g, 0.036, 0.002, 0.018);
    // drátěná pažba
    for (const y of [0.012, 0.05]) {
      const rod = cylZ(0.004, 0.004, 0.21, 6);
      part(g, rod, 'metal', false, at(-0.235, y));
    }
    part(g, extG([[-0.35, -0.03], [-0.335, -0.03], [-0.335, 0.075], [-0.35, 0.075]], 0.04, 0.004), 'polymer');
    // kolimátor + hvězdička
    part(g, boxG(0.03, 0.006, 0.08), 'metal', false, at(0.0, 0.077));
    part(g, extG([[-0.03, 0.078], [0.03, 0.078], [0.03, 0.105], [0.02, 0.112], [-0.03, 0.112]], 0.032, 0.002), 'polymer');
    part(g, new THREE.CircleGeometry(0.011, 12), 'redDot', false, at(-0.031, 0.096), [0, Math.PI, 0]);
    part(g, starGeo(0.014, 0.006, 0.004), 'gold', false, at(0.205, 0.092));
    part(g, boxG(0.003, 0.012, 0.003), 'metal', false, at(0.205, 0.078));
    return { muzzle: [0.325, 0.04], grip: [-0.016, -0.05], left: [0.165, -0.035] };
  },

  shotgun(g) {
    // „Perníková brokovnice“ – perník s polevou a bonbóny
    part(g, extG([[-0.08, -0.005], [0.15, -0.005], [0.15, 0.07], [-0.06, 0.072], [-0.08, 0.06]], 0.046, 0.004), 'ginger', true);
    part(g, cylZ(0.0135, 0.0135, 0.47, 12), 'metal', false, at(0.385, 0.052));
    part(g, cylZ(0.012, 0.012, 0.41, 10), 'metal', false, at(0.355, 0.018));
    part(g, cylZ(0.013, 0.013, 0.012, 10), 'steel', false, at(0.566, 0.018));
    part(g, new THREE.SphereGeometry(0.004, 6, 4), 'gold', false, at(0.615, 0.068));
    part(g, cylZ(0.025, 0.025, 0.18, 14), 'ginger', true, at(0.33, 0.022));
    for (const f of [0.26, 0.33, 0.4]) {
      const ring = new THREE.TorusGeometry(0.026, 0.004, 5, 16);
      part(g, ring, 'icing', false, at(f, 0.022));
    }
    part(g, extG([[-0.04, -0.005], [-0.08, 0.062], [-0.2, 0.056], [-0.44, 0.076], [-0.45, 0.06], [-0.45, -0.09], [-0.43, -0.102], [-0.2, -0.045], [-0.1, -0.05], [-0.06, -0.04]], 0.042, 0.005), 'ginger', true);
    part(g, boxG(0.046, 0.175, 0.016), 'woodDark', false, at(-0.458, -0.012));
    triggerGuard(g, -0.02, -0.005);
    // poleva na pažbě a bonbóny
    for (const s of [-1, 1]) {
      const pts = [];
      for (let i = 0; i <= 14; i++) {
        const f = -0.12 - i * 0.022;
        pts.push([s * 0.0225, -0.005 + 0.016 * Math.sin(i * 1.4) + (f + 0.12) * -0.04, -f]);
      }
      part(g, taperTube(pts, 0.004, 0.004, 40, 5), 'icing');
      part(g, new THREE.SphereGeometry(0.008, 8, 6), 'candyRed', false, at(0.06, 0.035, s * 0.024));
      part(g, new THREE.SphereGeometry(0.008, 8, 6), 'candyGreen', false, at(0.11, 0.035, s * 0.024));
      part(g, new THREE.SphereGeometry(0.008, 8, 6), 'icing', false, at(0.01, 0.035, s * 0.024));
    }
    const icingTop = taperTube([[0, 0.075, 0.07], [0, 0.079, -0.02], [0, 0.075, -0.14]], 0.006, 0.006, 8, 6);
    part(g, icingTop, 'icing');
    return { muzzle: [0.625, 0.052], grip: [-0.08, -0.025], left: [0.33, -0.005] };
  },

  rifle(g) {
    // „Ledová puška“ – ledově modrá, rampouchy, holografický zaměřovač
    part(g, extG([[-0.14, 0.02], [0.15, 0.02], [0.15, 0.075], [-0.12, 0.076], [-0.14, 0.062]], 0.042, 0.004), 'ice', true);
    part(g, extG([[-0.12, -0.02], [0.1, -0.02], [0.11, 0.021], [-0.13, 0.021]], 0.038, 0.003), 'iceDark', true);
    const hg = cylZ(0.032, 0.03, 0.27, 8);
    part(g, hg, 'ice', true, at(0.285, 0.046), [0, 0, Math.PI / 8]);
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) part(g, boxG(0.004, 0.012, 0.03), 'iceDark', false, at(0.2 + i * 0.055, 0.046, s * 0.03));
    part(g, boxG(0.022, 0.01, 0.53), 'metal', false, at(0.135, 0.082));
    for (let i = 0; i < 16; i++) part(g, boxG(0.024, 0.004, 0.006), 'metal', false, at(-0.11 + i * 0.033, 0.088));
    part(g, cylZ(0.01, 0.01, 0.12, 10), 'metal', false, at(0.48, 0.046));
    part(g, cylZ(0.016, 0.016, 0.045, 10), 'steel', false, at(0.562, 0.046));
    for (const s of [-1, 1]) part(g, boxG(0.004, 0.006, 0.02), 'polymer', false, at(0.565, 0.046, s * 0.015));
    part(g, extG([[0.02, -0.018], [0.085, -0.018], [0.1, -0.1], [0.125, -0.19], [0.075, -0.2], [0.05, -0.11]], 0.028, 0.003), 'iceClear');
    part(g, extG([[-0.09, -0.018], [-0.05, -0.018], [-0.06, -0.05], [-0.07, -0.122], [-0.108, -0.122], [-0.1, -0.05]], 0.03, 0.004), 'polymer');
    triggerGuard(g, -0.025, -0.02, 0.019);
    part(g, cylZ(0.016, 0.016, 0.08, 10), 'metal', false, at(-0.18, 0.045));
    part(g, extG([[-0.15, 0.068], [-0.36, 0.058], [-0.385, 0.064], [-0.385, -0.075], [-0.36, -0.08], [-0.2, -0.02], [-0.15, 0.015]], 0.04, 0.005), 'ice', true);
    part(g, boxG(0.044, 0.15, 0.012), 'polymer', false, at(-0.392, -0.008));
    // holo zaměřovač
    part(g, extG([[-0.07, 0.087], [0.03, 0.087], [0.03, 0.098], [-0.07, 0.098]], 0.03, 0.002), 'metal');
    const hood = new THREE.TorusGeometry(0.019, 0.004, 5, 14);
    part(g, hood, 'polymer', false, at(-0.03, 0.118));
    part(g, new THREE.CircleGeometry(0.016, 14), 'lens', false, at(-0.03, 0.118), [0, Math.PI, 0]);
    part(g, new THREE.RingGeometry(0.003, 0.0045, 12), 'reticle', false, at(-0.031, 0.118), [0, Math.PI, 0]);
    part(g, boxG(0.005, 0.03, 0.01), 'iceDark', false, at(0.4, 0.1));
    // rampouchy
    for (const [f, l] of [[0.2, 0.05], [0.26, 0.035], [0.33, 0.06], [0.39, 0.03]]) {
      const c = new THREE.ConeGeometry(0.007, l, 6);
      c.rotateX(Math.PI);
      part(g, c, 'iceClear', false, at(f, 0.014 - l / 2));
    }
    return { muzzle: [0.59, 0.046], grip: [-0.082, -0.07], left: [0.3, 0.01] };
  },

  sniper(g) {
    // „Polární odstřelovačka“ – bílá arktická pažba, dlouhá hlaveň, puškohled
    part(g, extG([[0.44, 0.02], [0.44, 0.055], [0.12, 0.058], [0.1, 0.048], [-0.08, 0.048], [-0.14, 0.072], [-0.42, 0.062],
      [-0.445, 0.056], [-0.445, -0.1], [-0.42, -0.112], [-0.25, -0.05], [-0.13, -0.04], [-0.11, -0.092], [-0.055, -0.1],
      [-0.025, -0.02], [0.06, 0.0], [0.42, 0.006]], 0.052, 0.006), 'arctic', true);
    for (const s of [-1, 1]) part(g, boxG(0.002, 0.03, 0.2), 'arcticGrey', false, at(0.27, 0.03, s * 0.0265));
    part(g, boxG(0.054, 0.16, 0.014), 'polymer', false, at(-0.452, -0.02));
    part(g, cylZ(0.023, 0.023, 0.23, 12), 'steel', false, at(0.04, 0.072));
    part(g, cylZ(0.006, 0.006, 0.05, 6), 'steel', false, at(-0.03, 0.072, 0.045), [0, Math.PI / 2, 0]);
    part(g, new THREE.SphereGeometry(0.011, 10, 8), 'polymer', false, at(-0.03, 0.072, 0.072));
    part(g, cylZ(0.014, 0.011, 0.7, 12), 'metal', false, at(0.505, 0.072));
    part(g, cylZ(0.018, 0.018, 0.06, 12), 'steel', false, at(0.885, 0.072));
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) part(g, boxG(0.004, 0.008, 0.008), 'polymer', false, at(0.87 + i * 0.015, 0.072, s * 0.017));
    // puškohled
    part(g, cylZ(0.019, 0.019, 0.26, 14), 'polymer', false, at(0.07, 0.135));
    part(g, cylZ(0.019, 0.032, 0.06, 14), 'polymer', false, at(0.23, 0.135));
    part(g, cylZ(0.032, 0.032, 0.03, 14), 'polymer', false, at(0.275, 0.135));
    part(g, cylZ(0.026, 0.02, 0.06, 14), 'polymer', false, at(-0.09, 0.135));
    part(g, new THREE.CircleGeometry(0.028, 16), 'lens', false, at(0.291, 0.135), [0, Math.PI, 0]);
    part(g, new THREE.CircleGeometry(0.021, 16), 'lens', false, at(-0.121, 0.135));
    part(g, new THREE.CylinderGeometry(0.011, 0.011, 0.026, 10), 'arcticGrey', false, at(0.07, 0.16));
    part(g, new THREE.CylinderGeometry(0.011, 0.011, 0.026, 10), 'arcticGrey', false, at(0.07, 0.135, 0.022), [0, 0, Math.PI / 2]);
    for (const f of [-0.01, 0.15]) {
      part(g, new THREE.TorusGeometry(0.021, 0.005, 5, 14), 'metal', false, at(f, 0.135));
      part(g, boxG(0.018, 0.04, 0.016), 'metal', false, at(f, 0.1));
    }
    // dvojnožka + zásobník
    for (const s of [-1, 1]) part(g, cylZ(0.004, 0.004, 0.16, 6), 'metal', false, at(0.32, -0.002, s * 0.012));
    part(g, boxG(0.03, 0.02, 0.02), 'metal', false, at(0.4, 0.008));
    part(g, boxG(0.03, 0.05, 0.06), 'metal', false, at(0.05, -0.02));
    triggerGuard(g, 0.0, -0.005, 0.02);
    return { muzzle: [0.92, 0.072], grip: [-0.075, -0.055], left: [0.3, 0.005] };
  },

  grenade(g) {
    // červená skleněná ozdoba se zlatým uzávěrem
    part(g, new THREE.SphereGeometry(0.056, 20, 14), 'ornament');
    const band = new THREE.TorusGeometry(0.056, 0.004, 5, 28);
    band.rotateX(Math.PI / 2);
    part(g, band, 'gold');
    for (const y of [0.025, -0.025]) {
      const b = new THREE.TorusGeometry(Math.sqrt(0.056 ** 2 - y * y), 0.002, 4, 24);
      b.rotateX(Math.PI / 2);
      part(g, b, 'icing', false, [0, y, 0]);
    }
    part(g, lathe([[0.0005, 0.085], [0.012, 0.085], [0.016, 0.078], [0.016, 0.058], [0.02, 0.052], [0.0005, 0.052]], 12), 'gold');
    for (let i = 0; i < 3; i++) {
      const r = new THREE.TorusGeometry(0.0165, 0.0012, 4, 12);
      r.rotateX(Math.PI / 2);
      part(g, r, 'brass', false, [0, 0.062 + i * 0.007, 0]);
    }
    part(g, new THREE.TorusGeometry(0.012, 0.0022, 5, 12), 'gold', false, [0, 0.098, 0]);
    part(g, new THREE.TorusGeometry(0.014, 0.0018, 5, 12), 'wire', false, [0.022, 0.082, 0], [0, Math.PI / 2, 0]);
    return { muzzle: [0.08, 0], grip: [0, 0], left: null };
  },

  smoke(g) {
    // bílý sněhový kanystr s modrou stuhou
    const body = new THREE.CylinderGeometry(0.036, 0.036, 0.12, 14, 4);
    const pos = body.attributes.position;
    const rnd = rng(13);
    for (let i = 0; i < pos.count; i++) {
      const k = 1 + (rnd() - 0.5) * 0.12;
      pos.setX(i, pos.getX(i) * k); pos.setZ(i, pos.getZ(i) * k);
    }
    body.computeVertexNormals();
    part(g, body, { color: 0xf3f7ff, r: 0.95, flat: true });
    part(g, new THREE.SphereGeometry(0.036, 14, 6, 0, TAU, 0, Math.PI / 2), 'snow', false, [0, 0.06, 0], null).scale.set(1, 0.4, 1);
    const ribbon = new THREE.CylinderGeometry(0.0385, 0.0385, 0.018, 16, 1, true);
    part(g, ribbon, 'ribbonBlue');
    const rib2 = new THREE.CylinderGeometry(0.0385, 0.0385, 0.018, 16, 1, true);
    rib2.rotateZ(Math.PI / 2);
    rib2.scale(1, 1, 1);
    const loop = new THREE.TorusGeometry(0.012, 0.004, 5, 10);
    loop.scale(1, 0.6, 1);
    for (const s of [-1, 1]) part(g, loop, 'ribbonBlue', false, [s * 0.012, 0.082, 0], [0, 0, s * 0.4]);
    part(g, new THREE.SphereGeometry(0.006, 8, 6), 'ribbonBlue', false, [0, 0.08, 0]);
    part(g, cylZ(0.008, 0.008, 0.014, 8), 'steel', false, [0, 0.07, 0], [Math.PI / 2, 0, 0]);
    part(g, new THREE.TorusGeometry(0.012, 0.0018, 4, 12), 'wire', false, [0.02, 0.07, 0], [0, Math.PI / 2, 0]);
    for (const y of [-0.05, 0.05]) {
      const st = new THREE.TorusGeometry(0.036, 0.002, 4, 20);
      st.rotateX(Math.PI / 2);
      part(g, st, 'ribbonBlue', false, [0, y, 0]);
    }
    return { muzzle: [0.06, 0], grip: [0, 0], left: null };
  },

  flash(g) {
    // svazek prskavek
    const N = 6;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU;
      const x = Math.cos(a) * 0.008, z = Math.sin(a) * 0.008;
      const tilt = [z * 4, 0, -x * 4];
      const wire = new THREE.CylinderGeometry(0.0022, 0.0022, 0.24, 5);
      part(g, wire, 'wire', false, [x, 0.06, z], tilt);
      const coat = new THREE.CylinderGeometry(0.0055, 0.005, 0.13, 6);
      part(g, coat, 'sparkCoat', false, [x * 2.2, 0.12, z * 2.2], tilt);
      part(g, new THREE.IcosahedronGeometry(0.011, 0), i % 2 ? 'spark' : 'sparkHot', false, [x * 3.4, 0.19, z * 3.4]);
    }
    const band = new THREE.CylinderGeometry(0.014, 0.014, 0.03, 12, 1, true);
    part(g, band, 'gold');
    const bow = new THREE.SphereGeometry(0.013, 8, 5);
    bow.scale(1, 0.5, 0.35);
    for (const s of [-1, 1]) part(g, bow, 'red', false, [s * 0.014, 0.01, -0.014], [0, 0, s * 0.5]);
    // jiskry
    const rnd = rng(71);
    for (let i = 0; i < 16; i++) {
      const dir = new THREE.Vector3(rnd() - 0.5, rnd() * 0.8, rnd() - 0.5).normalize();
      const s = new THREE.CylinderGeometry(0.0016, 0.0006, 0.05, 3);
      const m = part(g, s, 'spark', false, [dir.x * 0.03, 0.2 + dir.y * 0.03, dir.z * 0.03]);
      m.quaternion.setFromUnitVectors(_Y, dir);
    }
    return { muzzle: [0, 0.21], grip: [0, 0], left: null };
  },

  bomb(g) {
    // uhelná bomba – hrouda uhlí s dráty a blikající LED
    const geo = new THREE.IcosahedronGeometry(0.11, 1);
    const pos = geo.attributes.position;
    const tmp = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      tmp.fromBufferAttribute(pos, i);
      const h = hashStr(`${tmp.x.toFixed(3)},${tmp.y.toFixed(3)},${tmp.z.toFixed(3)}`);
      const k = 0.85 + ((h % 1000) / 1000) * 0.3;
      pos.setXYZ(i, tmp.x * k, tmp.y * k * 0.72, tmp.z * k * 0.68);
    }
    geo.computeVertexNormals();
    part(g, geo, 'coal');
    for (const [m, ry, rz] of [['wireRed', 0.15, 0], ['wireGreen', -0.2, 0.1]]) {
      const w = new THREE.TorusGeometry(0.1, 0.0045, 5, 24);
      w.scale(1.05, 0.78, 0.8);
      part(g, w, m, false, [0, 0, 0], [Math.PI / 2 + rz, ry, 0]);
    }
    // časovač
    part(g, boxG(0.085, 0.035, 0.03), 'polymer', false, [0, 0.07, -0.03], [-0.35, 0, 0]);
    part(g, new THREE.PlaneGeometry(0.06, 0.018), 'display', false, [-0.005, 0.0715, -0.0455], [-0.35 + Math.PI, 0, Math.PI]);
    part(g, new THREE.SphereGeometry(0.008, 8, 6), 'led', false, [0.034, 0.078, -0.045], null, 'led');
    const wire = taperTube([[-0.04, 0.08, -0.01], [-0.07, 0.1, 0.02], [-0.08, 0.05, 0.05]], 0.003, 0.003, 10, 4);
    part(g, wire, 'wireYellow');
    const wire2 = taperTube([[0.04, 0.08, -0.01], [0.075, 0.09, 0.03], [0.085, 0.03, 0.04]], 0.003, 0.003, 10, 4);
    part(g, wire2, 'wireRed');
    return { muzzle: [0, 0.1], grip: [0, 0], left: null };
  },
};

const weaponTplCache = new Map();
function weaponTemplate(key) {
  const k = WEAPON_BUILD[key] ? key : 'pistol';
  let tpl = weaponTplCache.get(k);
  if (tpl) return tpl;
  tpl = new THREE.Group();
  tpl.name = 'weapon:' + k;
  const inner = new THREE.Group();
  tpl.add(inner);
  const info = WEAPON_BUILD[k](inner);
  // úchop (ruka) je v počátku
  inner.position.set(0, -info.grip[1], info.grip[0]);
  const muzzle = new THREE.Object3D();
  muzzle.name = 'muzzle';
  muzzle.position.set(0, info.muzzle[1], -info.muzzle[0]);
  inner.add(muzzle);
  let left = null;
  if (Array.isArray(info.left)) left = [0, info.left[1] - info.grip[1], -(info.left[0] - info.grip[0])];
  tpl.userData.hold = { left, type: info.left === 'pistol' ? 'pistol' : null };
  consolidate(tpl, (m) => JSON.stringify([m.userData.m, !!m.userData.w]));
  weaponTplCache.set(k, tpl);
  return tpl;
}

export function makeWeaponModel(key, wrapId = 'factory', opts = {}) {
  const tpl = weaponTemplate(key);
  const group = tpl.clone(true);
  const lite = !!opts.lite;
  const wrap = WRAPPABLE.includes(key) ? wrapId : 'factory';
  const shadow = !opts.view;
  group.traverse((o) => {
    if (o.isMesh) {
      o.material = resolveMat(o.userData, wrap, lite);
      o.castShadow = shadow && o.userData.m !== 'reticle' && o.userData.m !== 'redDot';
    }
  });
  const muzzle = group.getObjectByName('muzzle');
  return {
    group,
    muzzle,
    hold: tpl.userData.hold,
    dispose() {
      // geometrie i materiály jsou sdílené (cache) – stačí odpojit ze scény
      group.removeFromParent();
    },
  };
}

// ------------------------------------------------------------------ postavy
const PM = (color, r = 0.85, extra = {}) => ({ color, r, ...extra });
const hexLerp = (a, b, t) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();

function addMesh(parent, geo, spec, lite, pos = null, rot = null, scale = null, name = null) {
  const m = new THREE.Mesh(geo, getMat(spec, lite));
  if (pos) m.position.set(pos[0], pos[1], pos[2]);
  if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  if (scale) m.scale.set(scale[0], scale[1], scale[2]);
  if (name) m.name = name;
  m.castShadow = true;
  parent.add(m);
  return m;
}

// Geometrie postav – sdílené (klíč obsahuje kvalitu).
const geoCache = new Map();
function G(key, fn) {
  let g = geoCache.get(key);
  if (!g) { g = fn(); geoCache.set(key, g); }
  return g;
}

// Materiály postav.
function clothS(color, lite, rep = [10, 8], extra = {}) {
  return { color, r: 0.92, nrm: 'fabric', ns: 0.7, rmap: 'fabric', rep, sheen: 0.6, sheenC: hexLerp(color, '#ffffff', 0.45), sheenR: 0.55, ...extra };
}
function velvetS(color) {
  return { color, r: 0.85, nrm: 'fabric', ns: 0.35, rep: [8, 6], sheen: 1, sheenC: hexLerp(color, '#ffffff', 0.6), sheenR: 0.35 };
}
function furBaseS(color, rep = [8, 6], extra = {}) {
  return { color, r: 0.95, nrm: 'fur', ns: 1.1, rmap: 'fur', rep, sheen: 0.8, sheenC: hexLerp(color, '#ffffff', 0.5), sheenR: 0.6, ...extra };
}
function tuftS(color, extra = {}) {
  return { color, r: 0.95, vc: true, sheen: 0.7, sheenC: hexLerp(color, '#ffffff', 0.55), sheenR: 0.55, ...extra };
}
function skinS(color, rep = [5, 5]) { return { color, r: 0.55, nrm: 'skin', ns: 0.4, rep }; }
function leatherS(color) { return { color, r: 0.5, nrm: 'leather', ns: 0.6, rmap: 'leather', rep: [6, 6], mt: 0.05 }; }
function trimFurS(color) { return { color, r: 1, nrm: 'fur', ns: 0.9, rep: [10, 2], sheen: 1, sheenC: '#ffffff', sheenR: 0.7 }; }

// Rotační těleso končetiny; body [r, y] zdola nahoru.
function limbLathe(points, seg) { return lathe(points, seg); }

function capsuleAlongY(r, len, seg = 8) {
  const g = new THREE.CapsuleGeometry(r, Math.max(0.001, len - r), 3, seg);
  g.translate(0, len / 2, 0);
  return g;
}

// --- srst: zahnuté chomáče s barevnou variací (barvy vrcholů)
function tuftCloud(samples, seed, lite) {
  const rnd = rng(seed);
  const radial = lite ? 3 : 4, hs = lite ? 1 : 2;
  const base = new THREE.ConeGeometry(1, 1, radial, hs, true);
  base.translate(0, 0.5, 0);
  const list = [];
  const q = new THREE.Quaternion(), m = new THREE.Matrix4(), v = new THREE.Vector3();
  for (const sm of samples) {
    const g = base.clone();
    const pos = g.attributes.position;
    const ts = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) ts[i] = pos.getY(i);
    q.setFromUnitVectors(_Y, v.set(sm.dir[0], sm.dir[1], sm.dir[2]).normalize());
    m.compose(new THREE.Vector3(sm.pos[0], sm.pos[1], sm.pos[2]), q, new THREE.Vector3(sm.R, sm.L, sm.R));
    g.applyMatrix4(m);
    const col = new Float32Array(pos.count * 3);
    const jit = 0.72 + rnd() * 0.45;
    for (let i = 0; i < pos.count; i++) {
      const t = ts[i];
      pos.setY(i, pos.getY(i) - (sm.droop ?? 0.35) * sm.L * t * t);
      const c = jit * (0.75 + 0.4 * t);
      col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = c;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    list.push(g);
  }
  base.dispose();
  return mergeGeos(list);
}

// Chomáče kolem rotačního tělesa (profil [r,y]), ve směru normály s převahou dolů.
function tuftsOnProfile(prof, n, seed, o) {
  const rnd = rng(seed);
  const out = [];
  const zs = o.zs ?? 1;
  let guard = 0;
  while (out.length < n && guard++ < n * 6) {
    const y = o.y0 + rnd() * (o.y1 - o.y0);
    const a = rnd() * TAU;
    if (o.skip && o.skip(y, a)) continue;
    const r = profileR(prof, y) * (o.inset ?? 0.92);
    const px = Math.sin(a) * r, pz = Math.cos(a) * r * zs;
    const L = o.L[0] + rnd() * (o.L[1] - o.L[0]);
    const R = o.R[0] + rnd() * (o.R[1] - o.R[0]);
    const down = o.down ?? 0.6;
    out.push({ pos: [px, y, pz], dir: [Math.sin(a), -down + (rnd() - 0.5) * 0.3, Math.cos(a) * zs], L, R, droop: o.droop ?? 0.4 });
  }
  return out;
}

function profileR(prof, y) {
  for (let i = 1; i < prof.length; i++) {
    const [r0, y0] = prof[i - 1], [r1, y1] = prof[i];
    if (y >= y0 && y <= y1 && y1 > y0) return r0 + ((y - y0) / (y1 - y0)) * (r1 - r0);
  }
  return prof[Math.floor(prof.length / 2)][0];
}

function bentCone(r, h, bendZ, drop, seg = 16, hseg = 8) {
  const g = new THREE.ConeGeometry(r, h, seg, hseg, true);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = (y + h / 2) / h;
    pos.setZ(i, pos.getZ(i) + bendZ * t * t);
    pos.setY(i, y - drop * t * t);
  }
  g.computeVertexNormals();
  return g;
}

// --- rozměry
const ELF = { hip: 0.9, L1: 0.42, L2: 0.4, ankle: 0.08, hipX: 0.095, sh: 1.39, shX: 0.205, head: 1.6, drop: 0.5, lean0: 0 };
const KR = { L1: 0.36, L2: 0.33, meta: 0.19, hoof: 0.06, hipX: 0.12, sh: 1.39, shX: 0.25, head: 1.6, drop: 0.46, lean0: 0.07, th0: 0.42, sh0: -0.55 };
KR.hip = KR.L1 * Math.cos(KR.th0) + KR.L2 * Math.cos(KR.sh0) + KR.meta + KR.hoof;
KR.hockU = KR.L1 * Math.sin(KR.th0) + KR.L2 * Math.sin(KR.sh0);
const UPPER = 0.3, LOWER = 0.27;

// Tunika skřítka (relativně ke kyčli).
const ELF_TORSO = [[0.001, -0.17], [0.235, -0.17], [0.222, -0.09], [0.195, 0.0], [0.168, 0.1], [0.158, 0.15], [0.172, 0.27],
  [0.19, 0.37], [0.188, 0.44], [0.16, 0.5], [0.09, 0.535], [0.001, 0.54]];
const ELF_Z = 0.68;
const KR_TORSO = [[0.001, -0.12], [0.2, -0.12], [0.228, -0.04], [0.215, 0.08], [0.205, 0.14], [0.232, 0.28], [0.258, 0.4],
  [0.25, 0.48], [0.195, 0.55], [0.09, 0.6], [0.001, 0.61]];
const KR_Z = 0.72;

// --- ruka (rukavice s prsty / drápy)
function handGeo(kind, lite) {
  const k = kind === 'K';
  return G(`hand${kind}${lite ? 'L' : 'S'}`, () => {
    const parts = [];
    const palm = new THREE.SphereGeometry(1, lite ? 8 : 10, lite ? 6 : 7);
    palm.scale(k ? 0.048 : 0.043, k ? 0.055 : 0.05, k ? 0.024 : 0.021);
    palm.translate(0, k ? 0.05 : 0.045, 0);
    parts.push(palm);
    const fl = k ? 1.3 : 1;
    if (lite) {
      // palčák
      const mit = new THREE.SphereGeometry(1, 8, 6);
      mit.scale(0.04, 0.045, 0.026);
      mit.translate(0, 0.1 * fl, -0.022);
      parts.push(mit);
    } else {
      for (let i = 0; i < 4; i++) {
        const x = (-0.024 + i * 0.016) * (k ? 1.1 : 1);
        const len = (i === 0 || i === 3 ? 0.85 : 1) * fl;
        parts.push(taperTube([[x, 0.085, 0], [x, 0.085 + 0.03 * len, -0.012], [x * 1.05, 0.092 + 0.04 * len, -0.04 * len], [x * 1.05, 0.08 + 0.03 * len, -0.062 * len]], k ? 0.011 : 0.0105, k ? 0.007 : 0.0085, 5, 4));
      }
    }
    parts.push(taperTube([[0.03, 0.025, -0.005], [0.046, 0.05, -0.025], [0.044, 0.075, -0.048], [0.034, 0.088, -0.06]], k ? 0.014 : 0.012, k ? 0.009 : 0.009, lite ? 3 : 5, lite ? 4 : 5));
    return mergeGeos(parts);
  });
}
function clawGeo(lite) {
  return G(`claws${lite ? 'L' : 'S'}`, () => {
    const parts = [];
    for (let i = 0; i < 4; i++) {
      const x = (-0.024 + i * 0.016) * 1.1 * 1.05;
      const len = (i === 0 || i === 3 ? 0.85 : 1) * 1.3;
      parts.push(taperTube([[x, 0.08 + 0.03 * len, -0.062 * len], [x, 0.07 + 0.02 * len, -0.075 * len], [x, 0.05 + 0.02 * len, -0.082 * len]], 0.0075, 0.0008, 4, 4));
    }
    parts.push(taperTube([[0.034, 0.088, -0.06], [0.03, 0.1, -0.072], [0.024, 0.098, -0.085]], 0.008, 0.0008, 4, 4));
    return mergeGeos(parts);
  });
}

function addHand(parent, o, y) {
  const g = new THREE.Group();
  g.position.y = y;
  parent.add(g);
  addMesh(g, handGeo(o.krampus ? 'K' : 'E', o.lite), o.glove, o.lite);
  if (o.krampus) addMesh(g, clawGeo(o.lite), PM(0x15110e, 0.3, { mt: 0.1 }), o.lite);
  else addMesh(g, G('gloveCuff' + (o.lite ? 'L' : 'S'), () => { const t = new THREE.TorusGeometry(0.047, 0.014, o.lite ? 4 : 6, o.lite ? 10 : 16); t.rotateX(Math.PI / 2); return t; }), o.cuff, o.lite, [0, -0.005, 0]);
  return g;
}

// --- ruce + držák zbraně (IK při setWeapon / animaci)
function buildArms(parent, o) {
  const arms = new THREE.Group();
  arms.name = 'arms';
  parent.add(arms);
  const k = o.krampus;
  const q = o.lite ? 8 : 14;
  const up = G(`armUp${k ? 'K' : 'E'}${q}`, () => (k
    ? limbLathe([[0.001, -0.01], [0.06, 0.0], [0.068, 0.08], [0.08, 0.17], [0.085, 0.25], [0.07, 0.31], [0.001, 0.33]], q)
    : limbLathe([[0.001, -0.01], [0.05, 0.0], [0.056, 0.06], [0.064, 0.16], [0.068, 0.24], [0.06, 0.3], [0.001, 0.32]], q)));
  const lo = G(`armLo${k ? 'K' : 'E'}${q}`, () => (k
    ? limbLathe([[0.001, -0.02], [0.062, -0.01], [0.07, 0.07], [0.062, 0.17], [0.045, 0.255], [0.001, 0.265]], q)
    : limbLathe([[0.001, -0.02], [0.05, -0.01], [0.056, 0.07], [0.05, 0.16], [0.046, 0.235], [0.058, 0.25], [0.06, 0.262], [0.001, 0.268]], q)));
  for (const s of [-1, 1]) {
    const side = s < 0 ? 'L' : 'R';
    const ug = new THREE.Group(); ug.name = 'up' + side;
    const lg = new THREE.Group(); lg.name = 'lo' + side;
    ug.position.set(s * o.shX, 0, 0);
    arms.add(ug, lg);
    addMesh(ug, up, o.sleeve, o.lite);
    addMesh(ug, G(`shoulder${k ? 'K' : 'E'}${q}`, () => new THREE.SphereGeometry(k ? 0.076 : 0.06, q, Math.round(q * 0.6))), o.sleeve, o.lite);
    addMesh(lg, lo, o.sleeve, o.lite);
    if (o.tuft) {
      addMesh(ug, G(`armUpFur${o.lite}`, () => tuftCloud(tuftsOnProfile([[0.075, 0], [0.085, 0.3]], o.lite ? 7 : 18, 31, { y0: 0.02, y1: 0.3, L: [0.06, 0.1], R: [0.022, 0.032], down: -1.4, droop: 0.3 }), 31, o.lite)), o.tuft, o.lite);
      addMesh(lg, G(`armLoFur${o.lite}`, () => tuftCloud(tuftsOnProfile([[0.065, 0], [0.05, 0.24]], o.lite ? 5 : 13, 37, { y0: 0.0, y1: 0.2, L: [0.05, 0.085], R: [0.02, 0.028], down: -1.4, droop: 0.3 }), 37, o.lite)), o.tuft, o.lite);
    } else {
      addMesh(lg, G(`sleeveCuff${q}`, () => { const t = new THREE.TorusGeometry(0.058, 0.02, 6, q + 2); t.rotateX(Math.PI / 2); return t; }), o.cuffSleeve, o.lite, [0, 0.235, 0]);
    }
    addHand(lg, o, LOWER);
  }
  const holder = new THREE.Group();
  holder.name = 'holder';
  arms.add(holder);
  return arms;
}

// --- skřítek
const ELF_HAIR = { classic: '#6b3a1a', ginger: '#5a2e10', frost: '#eef6ff', reindeer: '#4a2a12', santa: '#f2f2f2', nutcracker: '#f4f1ea' };

function buildElf(skin, lite) {
  const L = lite ? 'L' : 'S';
  const q = lite ? 10 : 16;
  const root = new THREE.Group();
  const body = new THREE.Group(); body.name = 'body'; root.add(body);
  const hips = new THREE.Group(); hips.name = 'hips'; hips.position.y = ELF.hip; body.add(hips);
  const icing = !!skin.icing;
  const santa = skin.hat === 'santa';
  const nc = !!skin.nutcracker;
  const main = santa ? velvetS(skin.main) : clothS(skin.main, lite);
  const sec = clothS(skin.sec, lite);
  const trim = nc ? NC_GOLD : icing ? PM(0xfbf7f0, 0.4) : trimFurS(skin.trim);
  const sk = skinS(skin.skin);
  const boot = leatherS(skin.boots);
  const gold = { color: 0xe3b24a, r: 0.3, mt: 0.85, env: 1 };
  const dark = leatherS('#1a1410');
  const hairC = ELF_HAIR[skin.id] || '#6b3a1a';
  const hair = { color: hairC, r: 0.7, nrm: 'fur', ns: 0.8, rep: [6, 6], sheen: 0.6, sheenC: hexLerp(hairC, '#ffffff', 0.5) };
  const legS = nc ? velvetS(skin.pants) : santa ? main : (icing ? sk : { color: 0xffffff, r: 0.85, tex: `stripe:${skin.sec}:${skin.trim}`, nrm: 'knit', ns: 0.6, rep: [10, 10] });

  // nohy (kyčel → koleno → kotník)
  const thigh = G(`elfThigh${q}`, () => limbLathe([[0.001, -0.45], [0.056, -0.45], [0.062, -0.4], [0.07, -0.3], [0.081, -0.15], [0.088, -0.05], [0.083, 0.02], [0.05, 0.06], [0.001, 0.065]], q));
  const shin = G(`elfShin${q}`, () => limbLathe([[0.001, -0.4], [0.042, -0.4], [0.045, -0.34], [0.057, -0.2], [0.063, -0.12], [0.056, -0.03], [0.058, 0.02], [0.001, 0.04]], q));
  const shaft = G(`elfBoot${q}`, () => limbLathe([[0.0005, -0.415], [0.054, -0.415], [0.056, -0.32], [0.066, -0.22], [0.075, -0.18], [0.0005, -0.18]], q));
  const footG = G(`elfFoot${L}`, () => {
    const a = new THREE.SphereGeometry(1, lite ? 8 : 12, lite ? 5 : 8); a.scale(0.058, 0.048, 0.12); a.translate(0, -0.035, -0.07);
    const b = new THREE.SphereGeometry(1, lite ? 8 : 10, lite ? 5 : 6); b.scale(0.052, 0.05, 0.06); b.translate(0, -0.035, 0.01);
    const t = taperTube([[0, -0.045, -0.16], [0, -0.035, -0.22], [0, 0.0, -0.26], [0, 0.035, -0.245], [0, 0.04, -0.215]], 0.036, 0.009, lite ? 6 : 10, lite ? 5 : 7);
    return mergeGeos([a, b, t]);
  });
  const sole = G('elfSole', () => { const g = boxG(0.1, 0.014, 0.26); g.translate(0, -0.073, -0.055); return g; });
  for (const s of [-1, 1]) {
    const leg = new THREE.Group(); leg.name = s < 0 ? 'legL' : 'legR';
    leg.position.set(s * ELF.hipX, 0, 0);
    hips.add(leg);
    addMesh(leg, thigh, legS, lite);
    const knee = new THREE.Group(); knee.name = 'knee'; knee.position.y = -ELF.L1; leg.add(knee);
    addMesh(knee, shin, legS, lite);
    addMesh(knee, shaft, boot, lite);
    if (nc) addMesh(knee, G(`bootCuffNc${L}`, () => { const g = new THREE.TorusGeometry(0.074, 0.008, 4, q); g.rotateX(Math.PI / 2); return g; }), trim, lite, [0, -0.18, 0]);
    else addMesh(knee, G(`bootCuff${L}`, () => { const g = new THREE.TorusGeometry(0.076, 0.022, lite ? 5 : 8, q); g.rotateX(Math.PI / 2); return g; }), trim, lite, [0, -0.18, 0]);
    const ank = new THREE.Group(); ank.name = 'ankle'; ank.position.y = -ELF.L2; knee.add(ank);
    addMesh(ank, footG, boot, lite);
    addMesh(ank, sole, dark, lite);
    if (!nc) addMesh(ank, G(`toeBell${L}`, () => bellGeo(0.75)), gold, lite, [0, 0.03, -0.212], [0.3, 0, 0]);
  }

  // trup
  const spine = new THREE.Group(); spine.name = 'spine'; hips.add(spine);
  const chest = new THREE.Group(); chest.name = 'chest'; spine.add(chest);
  addMesh(chest, G(`elfTorso${q}`, () => lathe(ELF_TORSO, lite ? 12 : 26)), main, lite, null, null, [1, 1, ELF_Z]);
  addMesh(chest, G(`elfHem${L}`, () => { const g = new THREE.TorusGeometry(0.235, 0.028, lite ? 5 : 6, lite ? 14 : 22); g.rotateX(Math.PI / 2); g.scale(1, 1, ELF_Z); return g; }), trim, lite, [0, -0.165, 0]);
  // cípy tuniky
  const flap = G(`elfFlap${L}`, () => { const g = new THREE.ConeGeometry(0.055, 0.12, lite ? 4 : 6); g.rotateX(Math.PI); g.scale(1, 1, 0.3); return g; });
  for (let i = 0; i < (nc ? 0 : 9); i++) {
    const a = (i / 9) * TAU + 0.17;
    addMesh(chest, flap, sec, lite, [Math.sin(a) * 0.236, -0.225, Math.cos(a) * 0.236 * ELF_Z], [0, a, 0]);
  }
  // opasek + spona
  addMesh(chest, G(`elfBelt${q}`, () => new THREE.CylinderGeometry(0.165, 0.162, 0.06, q + 4, 1, true)), nc ? PM(0xf2efe6, 0.7) : dark, lite, [0, 0.14, 0], null, [1, 1, ELF_Z * 1.05]);
  if (nc) {
    // husarské šňůrování a epolety
    for (const y of [0.24, 0.29, 0.34, 0.39]) {
      const r = profileR(ELF_TORSO, y) * ELF_Z;
      addMesh(chest, G(`ncFrog${L}`, () => { const g = new THREE.CylinderGeometry(0.005, 0.005, 0.15, 4); g.rotateZ(Math.PI / 2); return g; }), NC_GOLD, lite, [0, y, -r - 0.004]);
    }
  }
  addMesh(chest, G('buckle', () => extG([[-0.035, -0.032], [0.035, -0.032], [0.035, 0.032], [-0.035, 0.032]], 0.012, 0.004)), gold, lite, [0, 0.14, -0.117], [0, Math.PI / 2, 0]);
  addMesh(chest, G('buckleIn', () => boxG(0.044, 0.036, 0.01)), dark, lite, [0, 0.14, -0.122]);
  for (const y of [0.22, 0.31, 0.4]) {
    const r = profileR(ELF_TORSO, y) * ELF_Z;
    addMesh(chest, G(`button${L}`, () => new THREE.SphereGeometry(0.014, 8, 6)), icing ? PM(0xfbf7f0, 0.4) : gold, lite, [0, y, -r - 0.002]);
  }
  if (icing) {
    addMesh(chest, G(`icingZig${L}`, () => {
      const pts = [];
      for (let i = 0; i <= 36; i++) {
        const a = (i / 36) * TAU;
        const y = -0.06 + (i % 2 ? 0.028 : -0.028);
        const r = profileR(ELF_TORSO, y) + 0.006;
        pts.push([Math.sin(a) * r, y, Math.cos(a) * r * ELF_Z]);
      }
      return taperTube(pts, 0.007, 0.007, lite ? 36 : 54, 3);
    }), PM(0xfbf7f0, 0.4), lite);
  }
  // límec
  const collarPt = G(`collarPt${L}`, () => { const g = new THREE.ConeGeometry(0.045, 0.11, lite ? 4 : 6); g.rotateX(Math.PI); g.scale(1, 1, 0.28); return g; });
  for (let i = 0; i < (nc ? 0 : 8); i++) {
    const a = (i / 8) * TAU;
    const m = addMesh(chest, collarPt, sec, lite, [Math.sin(a) * 0.12, 0.5, Math.cos(a) * 0.12 * 0.8]);
    m.rotation.set(Math.cos(a) * -0.7, a, Math.sin(a) * 0.7);
  }
  addMesh(spine, G(`elfNeck${q}`, () => new THREE.CylinderGeometry(0.052, 0.062, 0.14, q)), sk, lite, [0, 0.58, 0.005]);

  // hlava
  const head = new THREE.Group(); head.name = 'head'; head.position.y = ELF.head - ELF.hip; spine.add(head);
  buildElfHead(head, skin, lite, { sk, hair, trim, main, sec, icing, santa, q });

  // ruce
  const shoulders = new THREE.Group(); shoulders.name = 'shoulders'; shoulders.position.y = ELF.sh - ELF.hip; spine.add(shoulders);
  const gloveC = santa || nc ? '#f6f4ee' : (icing ? skin.skin : skin.sec);
  if (nc) {
    for (const s of [-1, 1]) {
      addMesh(shoulders, G(`ncEpau${L}`, () => new THREE.CylinderGeometry(0.06, 0.066, 0.018, q)), NC_GOLD, lite, [s * ELF.shX, 0.06, 0], [0, 0, -s * 0.25]);
      addMesh(shoulders, G(`ncFringe${L}`, () => new THREE.CylinderGeometry(0.068, 0.072, 0.045, q, 1, true)), NC_GOLD, lite, [s * ELF.shX, 0.035, 0], [0, 0, -s * 0.25]);
    }
  }
  buildArms(shoulders, {
    shX: ELF.shX, lite, krampus: false,
    sleeve: main, cuffSleeve: trim,
    glove: icing ? sk : leatherS(gloveC), cuff: trim,
  });
  return { root, kind: 'E' };
}

function buildElfHead(head, skin, lite, o) {
  const L = lite ? 'L' : 'S';
  const q = o.q;
  const sk = o.sk;
  // lebka + čelist
  addMesh(head, G(`elfSkull${L}`, () => {
    const a = new THREE.SphereGeometry(0.19, q + 4, q - 2);
    a.scale(0.93, 1.04, 1.0); a.translate(0, 0.012, 0);
    const b = new THREE.SphereGeometry(0.13, q - 2, Math.round(q * 0.55));
    b.scale(1.0, 0.95, 1.0); b.translate(0, -0.072, -0.045);
    return mergeGeos([a, b]);
  }), sk, lite);
  // oči: bělmo, duhovka, zornice, odlesk, víčko
  const irisC = skin.id === 'frost' ? '#3a8ad8' : (skin.id === 'reindeer' || skin.id === 'ginger' ? '#5a3214' : '#2f7a3a');
  for (const s of [-1, 1]) {
    const ex = s * 0.064, ey = 0.022, ez = -0.163;
    addMesh(head, G(`sclera${L}`, () => new THREE.SphereGeometry(0.027, lite ? 8 : 10, lite ? 6 : 8)), PM(0xf8f6f0, 0.25), lite, [ex, ey, ez], null, [1.1, 0.88, 0.7]);
    addMesh(head, G(`iris${L}`, () => new THREE.SphereGeometry(0.0145, lite ? 6 : 10, lite ? 4 : 6)), PM(irisC, 0.2), lite, [ex, ey - 0.001, ez - 0.0155], null, [1, 1, 0.45]);
    addMesh(head, G(`pupil${L}`, () => new THREE.SphereGeometry(0.0072, 8, 6)), PM(0x050505, 0.15), lite, [ex, ey - 0.001, ez - 0.0205], null, [1, 1, 0.45]);
    addMesh(head, G('eyeHi', () => new THREE.SphereGeometry(0.0032, 6, 4)), { color: 0xffffff, glow: 1.6 }, lite, [ex - 0.005, ey + 0.006, ez - 0.0225]);
    addMesh(head, G(`lid${L}`, () => new THREE.SphereGeometry(0.03, lite ? 8 : 12, lite ? 3 : 4, 0, TAU, 0, Math.PI * 0.36)), sk, lite, [ex, ey + 0.003, ez + 0.004], [0.15, 0, 0], [1.12, 0.95, 0.8]);
    addMesh(head, G(`brow${L}`, () => capsuleAlongY(0.0075, 0.055, 6)), o.icing ? PM(0xfbf7f0, 0.4) : o.hair, lite, [s * 0.09, 0.064, -0.16], [0.25, 0, s * (Math.PI / 2 + 0.22)]);
    if (!skin.nose) addMesh(head, G(`cheek${L}`, () => { const g = new THREE.SphereGeometry(0.032, 8, 6); g.scale(1, 0.7, 0.35); return g; }), skin.nutcracker ? PM(0xc8102e, 0.6) : PM(0xe07870, 0.75), lite, [s * 0.1, -0.035, -0.152]);
    // špičaté uši
    addMesh(head, G(`elfEar${L}`, () => {
      const g = new THREE.ConeGeometry(0.042, 0.19, lite ? 5 : 8, 2);
      g.translate(0, 0.095, 0);
      g.scale(1, 1, 0.38);
      return g;
    }), sk, lite, [s * 0.165, 0.0, 0.015], [-0.35, 0, -s * 1.05]);
  }
  // nos
  if (skin.nose) {
    addMesh(head, G(`rudolph${L}`, () => new THREE.SphereGeometry(0.042, q, Math.round(q * 0.7))), { color: skin.nose, r: 0.12, emissive: skin.nose, ei: 0.55, env: 1 }, lite, [0, -0.025, -0.205]);
  } else {
    addMesh(head, G(`elfNose${L}`, () => {
      const a = new THREE.SphereGeometry(0.022, lite ? 8 : 10, lite ? 6 : 8); a.scale(0.9, 1.1, 1.5); a.rotateX(0.35); a.translate(0, -0.022, -0.198);
      return a;
    }), sk, lite);
  }
  // ústa
  if (!skin.beard && !skin.nutcracker) {
    addMesh(head, G(`smile${L}`, () => { const g = new THREE.TorusGeometry(0.036, 0.0075, 6, 14, Math.PI); g.rotateZ(Math.PI); return g; }), o.icing ? PM(0xfbf7f0, 0.4) : PM(0x8a2a2a, 0.45), lite, [0, -0.085, -0.17], [-0.2, 0, 0], [1, 0.8, 1]);
  }
  // vlasy (zátylek + kotlety)
  if (!o.icing) {
    addMesh(head, G(`hairCap${L}`, () => new THREE.SphereGeometry(0.196, lite ? 8 : 12, lite ? 5 : 8, 0, Math.PI, 0, Math.PI * 0.6)), o.hair, lite, [0, 0.016, 0.006], [0, 0, 0], [0.95, 1.05, 1.03]);
    for (const s of [-1, 1]) addMesh(head, G(`sideburn${L}`, () => { const g = new THREE.SphereGeometry(0.03, 8, 6); g.scale(0.5, 1.4, 0.8); return g; }), o.hair, lite, [s * 0.165, -0.03, -0.03]);
  }
  // pokrývka hlavy
  if (skin.hat === 'pointy' || skin.hat === 'santa') {
    const hatS = o.santa ? velvetS('#c8102e') : o.sec;
    const cone = G(`hat${o.santa ? 'S' : 'E'}${L}`, () => (o.santa ? bentCone(0.19, 0.48, 0.3, 0.2, q, lite ? 4 : 10) : bentCone(0.185, 0.56, 0.27, 0.08, q, lite ? 4 : 10)));
    addMesh(head, cone, hatS, lite, [0, 0.1 + (o.santa ? 0.24 : 0.28), 0.015]);
    addMesh(head, G(`hatBrim${L}`, () => { const g = new THREE.TorusGeometry(0.18, 0.045, lite ? 6 : 8, lite ? 14 : 22); g.rotateX(Math.PI / 2); return g; }), o.trim, lite, [0, 0.1, 0.012]);
    const tip = o.santa ? [0, 0.1 + 0.24 + 0.24 - 0.2, 0.015 + 0.3] : [0, 0.1 + 0.28 + 0.28 - 0.08, 0.015 + 0.27];
    addMesh(head, G(`pompom${L}`, () => new THREE.IcosahedronGeometry(0.06, lite ? 1 : 2)), trimFurS('#ffffff'), lite, tip);
  }
  if (skin.hat === 'shako') {
    const blk = { color: '#111116', r: 0.4, sheen: 0.4, sheenC: '#55555e', sheenR: 0.4 };
    addMesh(head, G(`shako${q}`, () => new THREE.CylinderGeometry(0.205, 0.19, 0.34, q + 4)), blk, lite, [0, 0.27, 0.0], [0.08, 0, 0]);
    addMesh(head, G(`shakoBand${L}`, () => { const g = new THREE.TorusGeometry(0.192, 0.012, 4, q + 4); g.rotateX(Math.PI / 2); return g; }), NC_GOLD, lite, [0, 0.115, 0.0]);
    addMesh(head, G(`shakoVisor${L}`, () => { const g = new THREE.CylinderGeometry(0.19, 0.19, 0.01, q, 1, false, Math.PI / 2, Math.PI); g.scale(1, 1, 0.55); return g; }), blk, lite, [0, 0.11, -0.08], [-0.25, 0, 0]);
    addMesh(head, G(`shakoPlate${L}`, () => extG([[0, 0.08], [0.065, 0.05], [0.055, -0.05], [0, -0.08], [-0.055, -0.05], [-0.065, 0.05]], 0.01, 0.003)), NC_GOLD, lite, [0, 0.27, -0.208], [-0.08, Math.PI / 2, 0]);
    addMesh(head, G(`shakoPlume${L}`, () => { const g = new THREE.SphereGeometry(1, 10, 8); g.scale(0.04, 0.11, 0.04); return g; }), { color: '#f4f1ea', r: 0.9, sheen: 0.8, sheenC: '#ffffff', sheenR: 0.6 }, lite, [0, 0.52, -0.12], [0.15, 0, 0]);
    const must = G(`mustache${L}`, () => { const g = new THREE.SphereGeometry(0.04, 12, 8); g.scale(1.3, 0.5, 0.6); return g; });
    for (const s of [-1, 1]) addMesh(head, must, trimFurS('#ffffff'), lite, [s * 0.045, -0.06, -0.19], [0, 0, s * 0.4]);
  }
  if (skin.hat === 'antlers') {
    addMesh(head, G(`hood${L}`, () => new THREE.SphereGeometry(0.205, q, Math.round(q * 0.6), 0, TAU, 0, Math.PI * 0.5)), o.main, lite, [0, 0.025, 0.012], [-0.3, 0, 0], [0.97, 1.05, 1.05]);
    addMesh(head, G(`hoodTrim${L}`, () => { const g = new THREE.TorusGeometry(0.175, 0.022, 6, q); return g; }), o.trim, lite, [0, 0.02, -0.06], [-0.3 + Math.PI / 2 - 0.25, 0, 0]);
    for (const s of [-1, 1]) addMesh(head, G(`antler${s}`, () => antlerGeo(1.15, s)), PM(skin.trim, 0.65, { nrm: 'leather', ns: 0.5, rep: [4, 4] }), lite, [s * 0.1, 0.15, 0.02], [0, s * 0.3, 0]);
  }
  if (skin.beard) {
    addMesh(head, G(`beard${L}`, () => new THREE.SphereGeometry(0.17, q, Math.round(q * 0.7), 0, TAU, Math.PI * 0.38, Math.PI * 0.62)), trimFurS('#ffffff'), lite, [0, -0.04, -0.04], null, [1.02, 1.25, 0.92]);
    const must = G(`mustache${L}`, () => { const g = new THREE.SphereGeometry(0.04, 12, 8); g.scale(1.3, 0.5, 0.6); return g; });
    for (const s of [-1, 1]) addMesh(head, must, trimFurS('#ffffff'), lite, [s * 0.04, -0.06, -0.19], [0, 0, s * 0.35]);
  }
}

// --- Krampus
function buildKrampus(skin, lite) {
  const L = lite ? 'L' : 'S';
  const q = lite ? 10 : 16;
  const tf = lite ? 0.4 : 0.64; // hustota srsti
  const root = new THREE.Group();
  const body = new THREE.Group(); body.name = 'body'; root.add(body);
  const hips = new THREE.Group(); hips.name = 'hips'; hips.position.y = KR.hip; body.add(hips);
  const ember = skin.id === 'ember';
  const emberE = ember ? { emissive: 0xff3a00, ei: 0.4 } : {};
  const furB = furBaseS(skin.main, [8, 6]);
  const tuft = tuftS(skin.fur, emberE);
  const sk = { color: skin.skin, r: 0.6, nrm: 'wrinkle', ns: 1.0, rmap: 'wrinkle', rep: [4, 4] };
  const hornS = { color: skin.horn, r: 0.45, nrm: 'wrinkle', ns: 0.6, rep: [2, 8] };
  const hoofS = { color: 0x151212, r: 0.35, mt: 0.15, env: 0.6 };
  const ironS = { color: 0x55585e, r: 0.45, mt: 0.85, env: 1 };
  const goldS = { color: 0xe3b24a, r: 0.3, mt: 0.85, env: 1.2 };
  const n = (x) => Math.max(2, Math.round(x * tf));

  // kozí nohy: kyčel → koleno → hlezno → spěnka → kopyto
  const thigh = G(`krThigh${q}`, () => limbLathe([[0.001, -0.38], [0.068, -0.38], [0.078, -0.3], [0.098, -0.18], [0.108, -0.06], [0.09, 0.03], [0.001, 0.06]], q));
  const shin = G(`krShin${q}`, () => limbLathe([[0.001, -0.35], [0.045, -0.35], [0.05, -0.28], [0.066, -0.14], [0.07, -0.04], [0.06, 0.02], [0.001, 0.04]], q));
  const meta = G(`krMeta${q}`, () => limbLathe([[0.001, -0.2], [0.04, -0.2], [0.04, -0.1], [0.046, -0.01], [0.001, 0.02]], q));
  const thighFur = G(`krThighFur${L}`, () => tuftCloud(tuftsOnProfile([[0.09, -0.36], [0.1, -0.18], [0.1, 0.0]], n(30), 3, { y0: -0.34, y1: 0.0, L: [0.07, 0.12], R: [0.025, 0.038], down: 1.2 }), 3, lite));
  const shinFur = G(`krShinFur${L}`, () => tuftCloud(tuftsOnProfile([[0.05, -0.33], [0.066, -0.14], [0.062, 0.0]], n(18), 5, { y0: -0.3, y1: -0.02, L: [0.06, 0.1], R: [0.022, 0.03], down: 1.3 }), 5, lite));
  const fetlock = G(`krFetlock${L}`, () => tuftCloud(tuftsOnProfile([[0.042, -0.2], [0.042, -0.1]], n(9), 7, { y0: -0.17, y1: -0.12, L: [0.05, 0.07], R: [0.022, 0.028], down: 2.2 }), 7, lite));
  for (const s of [-1, 1]) {
    const leg = new THREE.Group(); leg.name = s < 0 ? 'legL' : 'legR';
    leg.position.set(s * KR.hipX, 0, 0);
    hips.add(leg);
    addMesh(leg, thigh, furB, lite);
    addMesh(leg, thighFur, tuft, lite);
    const knee = new THREE.Group(); knee.name = 'knee'; knee.position.y = -KR.L1; leg.add(knee);
    addMesh(knee, shin, furB, lite);
    addMesh(knee, shinFur, tuft, lite);
    const hock = new THREE.Group(); hock.name = 'ankle'; hock.position.y = -KR.L2; knee.add(hock);
    addMesh(hock, meta, sk, lite);
    addMesh(hock, fetlock, tuft, lite);
    addMesh(hock, G(`hoof${q}`, () => limbLathe([[0.0005, -0.25], [0.072, -0.25], [0.068, -0.22], [0.055, -0.195], [0.0005, -0.19]], q)), hoofS, lite, [0, 0, -0.012]);
    addMesh(hock, G('hoofSplit', () => boxG(0.01, 0.06, 0.15)), PM(0x050505, 0.9), lite, [0, -0.22, -0.02]);
  }

  // trup
  const spine = new THREE.Group(); spine.name = 'spine'; hips.add(spine);
  const chest = new THREE.Group(); chest.name = 'chest'; spine.add(chest);
  addMesh(chest, G(`krTorso${q}`, () => lathe(KR_TORSO, lite ? 12 : 22)), furB, lite, null, null, [1, 1, KR_Z]);
  // hrudník a břicho (vrásčitá kůže)
  addMesh(chest, G(`krChest${L}`, () => {
    const a = new THREE.SphereGeometry(0.17, q, Math.round(q * 0.7)); a.scale(1.15, 0.8, 0.42); a.translate(0, 0.34, -0.13);
    const b = new THREE.SphereGeometry(0.13, q, Math.round(q * 0.7)); b.scale(1.1, 1.0, 0.45); b.translate(0, 0.14, -0.105);
    return mergeGeos([a, b]);
  }), sk, lite);
  // srst trupu: sukně, záda, mohutná hříva na ramenou
  addMesh(chest, G(`krFurTorso${L}`, () => {
    const front = (y, a) => Math.cos(a) < -0.55 && y > 0.06 && y < 0.46;
    const smp = [
      ...tuftsOnProfile(KR_TORSO, n(46), 91, { y0: -0.12, y1: 0.02, L: [0.13, 0.2], R: [0.04, 0.055], down: 2.2, droop: 0.25, zs: KR_Z }),
      ...tuftsOnProfile(KR_TORSO, n(70), 92, { y0: 0.02, y1: 0.42, L: [0.08, 0.13], R: [0.03, 0.045], down: 0.9, zs: KR_Z, skip: front }),
      ...tuftsOnProfile(KR_TORSO, n(56), 93, { y0: 0.4, y1: 0.58, L: [0.12, 0.19], R: [0.04, 0.055], down: 0.5, droop: 0.6, zs: KR_Z, inset: 0.95, skip: (y, a) => Math.cos(a) < -0.75 && Math.abs(Math.sin(a)) < 0.4 }),
    ];
    return tuftCloud(smp, 94, lite);
  }), tuft, lite);
  // opasek, řetěz, rolnička
  addMesh(chest, G(`krBelt${q}`, () => new THREE.CylinderGeometry(0.218, 0.226, 0.06, q + 4, 1, true)), leatherS(skin.sec), lite, [0, 0.0, 0], null, [1, 1, KR_Z * 1.05]);
  addMesh(chest, G(`krBuckle${L}`, () => new THREE.TorusGeometry(0.028, 0.008, 6, 14)), ironS, lite, [0, 0.0, -0.168]);
  addMesh(chest, G(`krChain${L}`, () => chainGeo(lite)), ironS, lite);
  if (skin.bone) {
    const boneS = { color: '#e4dcc6', r: 0.45, nrm: 'wrinkle', ns: 0.4, rep: [4, 4] };
    addMesh(chest, G(`boneRibs${L}`, () => {
      const list = [taperTube([[0, 0.47, -0.19], [0, 0.34, -0.215], [0, 0.2, -0.19]], 0.02, 0.014, 8, 6)];
      for (let k = 0; k < 5; k++) {
        const y = 0.44 - k * 0.055;
        for (const s of [-1, 1]) {
          const pts = [];
          for (let j = 0; j <= 4; j++) { const t = j / 4; const a = t * 1.25; pts.push([s * Math.sin(a) * (0.19 + k * 0.01), y - 0.035 * t * t, -Math.cos(a) * 0.21]); }
          list.push(taperTube(pts, 0.011, 0.008, 8, 5));
        }
      }
      return mergeGeos(list);
    }), boneS, lite);
    addMesh(chest, G(`boneLantern${L}`, () => {
      const f = [];
      const cap = new THREE.CylinderGeometry(0.025, 0.05, 0.03, 8); cap.translate(0, 0.08, 0); f.push(cap);
      const base = new THREE.CylinderGeometry(0.046, 0.044, 0.02, 8); base.translate(0, -0.075, 0); f.push(base);
      for (let i = 0; i < 4; i++) { const b = new THREE.CylinderGeometry(0.004, 0.004, 0.15, 4); const a = (i / 4) * TAU + 0.4; b.translate(Math.cos(a) * 0.04, 0, Math.sin(a) * 0.04); f.push(b); }
      return mergeGeos(f);
    }), ironS, lite, [-0.16, -0.12, -0.2]);
    addMesh(chest, G(`boneLanternGlass${L}`, () => new THREE.CylinderGeometry(0.037, 0.037, 0.13, 10)), { color: '#4fbfee', r: 0.12, env: 1.0, emissive: '#1a9cff', ei: 0.9 }, lite, [-0.16, -0.12, -0.2]);
    addMesh(chest, G(`boneFlame${L}`, () => { const g = new THREE.SphereGeometry(0.02, 8, 6); g.scale(1, 1.7, 1); return g; }), { color: '#9cf0ff', glow: 2.6 }, lite, [-0.16, -0.125, -0.2]);
  } else {
    addMesh(chest, G(`krBell${L}`, () => bellGeo(2.1)), goldS, lite, [0.03, 0.13, -0.2]);
    addMesh(chest, G(`krBellRing${L}`, () => new THREE.TorusGeometry(0.012, 0.004, 4, 10)), ironS, lite, [0.03, 0.205, -0.19]);
  }
  // březová metla
  addMesh(chest, G(`birch${L}`, () => {
    const list = [];
    const rnd = rng(17);
    for (let i = 0; i < (lite ? 5 : 8); i++) {
      const a = rnd() * TAU, rr = rnd() * 0.02;
      const tip = [Math.cos(a) * (0.03 + rnd() * 0.05), 0.48 + rnd() * 0.1, Math.sin(a) * (0.03 + rnd() * 0.05)];
      list.push(taperTube([[Math.cos(a) * rr, 0, Math.sin(a) * rr], [tip[0] * 0.5, 0.26, tip[2] * 0.5], tip], 0.006, 0.0015, 4, 3));
    }
    return mergeGeos(list);
  }), PM(0x5a3a22, 0.9), lite, [-0.2, -0.08, 0.17], [0.35, 0, 0.3]);
  addMesh(chest, G(`birchTie${L}`, () => new THREE.CylinderGeometry(0.03, 0.03, 0.03, 10)), PM(0x8a1a1a, 0.7), lite, [-0.18, -0.04, 0.16], [0.35, 0, 0.3]);
  addMesh(spine, G(`krNeck${q}`, () => new THREE.CylinderGeometry(0.075, 0.1, 0.18, q)), sk, lite, [0, 0.62, 0.01]);

  // hlava
  const head = new THREE.Group(); head.name = 'head'; head.position.y = KR.head - KR.hip; spine.add(head);
  addMesh(head, G(`krSkull${L}`, () => {
    const a = new THREE.SphereGeometry(0.19, q + 2, q - 2); a.scale(0.95, 1.0, 1.05); a.translate(0, 0.02, 0.01);
    const b = new THREE.SphereGeometry(0.1, q - 2, Math.round(q * 0.6)); b.scale(0.85, 0.75, 1.4); b.translate(0, -0.06, -0.15);
    const c = new THREE.SphereGeometry(0.075, q - 4, Math.round(q * 0.5)); c.scale(0.95, 0.55, 1.25); c.translate(0, -0.125, -0.12);
    return mergeGeos([a, b, c]);
  }), sk, lite);
  addMesh(head, G(`krNosePad${L}`, () => { const g = new THREE.SphereGeometry(0.045, 12, 8); g.scale(1.15, 0.7, 0.6); return g; }), PM(new THREE.Color(skin.skin).multiplyScalar(0.45).getHex(), 0.35), lite, [0, -0.045, -0.282]);
  addMesh(head, G(`krMouth${L}`, () => { const g = new THREE.CapsuleGeometry(0.012, 0.13, 3, 8); g.rotateZ(Math.PI / 2); g.scale(1, 1, 0.6); return g; }), PM(0x1a0404, 0.6), lite, [0, -0.1, -0.24], [0.2, 0, 0]);
  for (const s of [-1, 1]) {
    // obočí / nadočnicový oblouk – zamračený
    addMesh(head, G(`krBrow${L}`, () => { const g = new THREE.CapsuleGeometry(0.03, 0.09, 3, 8); g.rotateZ(Math.PI / 2); return g; }), sk, lite, [s * 0.065, 0.06, -0.155], [0.2, s * 0.25, s * -0.35]);
    addMesh(head, G(`krEyeSock${L}`, () => new THREE.SphereGeometry(0.032, 8, 6)), PM(0x0a0505, 0.6), lite, [s * 0.066, 0.022, -0.158], null, [1.15, 0.75, 0.6]);
    addMesh(head, G(`krEye${L}`, () => new THREE.SphereGeometry(0.022, 8, 6)), { color: skin.eyes, glow: 2.4 }, lite, [s * 0.066, 0.022, -0.172], [0, 0, s * 0.3], [1.25, 0.7, 0.6]);
    addMesh(head, G('krPupil', () => new THREE.SphereGeometry(0.008, 6, 4)), PM(0x000000, 0.3), lite, [s * 0.066, 0.022, -0.184], null, [0.5, 1.4, 0.5]);
    addMesh(head, G(`nostril${L}`, () => new THREE.SphereGeometry(0.012, 6, 4)), PM(0x100505, 0.8), lite, [s * 0.022, -0.05, -0.305]);
    addMesh(head, G(`fang${L}`, () => { const g = new THREE.ConeGeometry(0.01, 0.045, 6); g.rotateX(Math.PI); return g; }), PM(0xf0e8d4, 0.3), lite, [s * 0.04, -0.125, -0.255]);
    addMesh(head, G(`tusk${L}`, () => new THREE.ConeGeometry(0.009, 0.035, 6)), PM(0xf0e8d4, 0.3), lite, [s * 0.055, -0.11, -0.225], [0, 0, s * -0.3]);
    addMesh(head, G(`krEar${L}`, () => { const g = new THREE.SphereGeometry(1, 12, 8); g.scale(0.03, 0.1, 0.05); return g; }), sk, lite, [s * 0.2, 0.03, 0.03], [0.2, 0, s * 1.25]);
    addMesh(head, G(`krHorn${s}${L}`, () => taperTube([
      [0, 0, 0], [s * 0.05, 0.13, 0.03], [s * 0.17, 0.25, 0.1], [s * 0.3, 0.29, 0.07], [s * 0.36, 0.41, -0.01], [s * 0.33, 0.52, -0.06],
    ], 0.052, 0.003, lite ? 12 : 22, lite ? 6 : 7, 0.07)), hornS, lite, [s * 0.09, 0.15, 0.0]);
  }
  if (skin.bone) {
    // ledové krystaly na rozích
    for (const s of [-1, 1]) {
      addMesh(head, G(`boneIce${s}${L}`, () => {
        const r = rng(80 + s), list = [];
        const hp = [[s * 0.17, 0.25, 0.1], [s * 0.3, 0.29, 0.07], [s * 0.36, 0.41, -0.01], [s * 0.33, 0.52, -0.06]];
        for (let i = 0; i < 6; i++) {
          const p = hp[Math.floor(r() * 4)];
          const c = new THREE.ConeGeometry(0.01, 0.05 + r() * 0.04, 5); c.translate(0, 0.025, 0);
          c.rotateX((r() - 0.5) * 1.6); c.rotateZ((r() - 0.5) * 1.6 + s * 0.4);
          c.translate(p[0], p[1], p[2]);
          list.push(c);
        }
        return mergeGeos(list);
      }), { color: '#4fbfee', r: 0.12, env: 1.0, emissive: '#1a9cff', ei: 0.9 }, lite, [s * 0.09, 0.15, 0.0]);
    }
  }
  // jazyk
  if (!skin.bone) addMesh(head, G(`tongue${L}`, () => taperTube([[0, -0.1, -0.25], [0.005, -0.15, -0.3], [0.015, -0.26, -0.31], [0.02, -0.37, -0.28], [0.025, -0.44, -0.25]], 0.03, 0.016, lite ? 8 : 12, lite ? 5 : 7)), PM(0xc81c36, 0.3), lite, null, null, [1, 1, 0.75]);
  if (!skin.bone) addMesh(head, G(`tongueTip${L}`, () => new THREE.SphereGeometry(0.017, 8, 6)), PM(0xc81c36, 0.3), lite, [0.025, -0.44, -0.25], null, [1, 1, 0.75]);
  // bradka + hříva
  addMesh(head, G(`krMane${L}`, () => {
    const rnd = rng(55);
    const smp = [];
    for (let i = 0; i < n(14); i++) {
      const x = (rnd() - 0.5) * 0.1;
      smp.push({ pos: [x, -0.15, -0.16 + (rnd() - 0.5) * 0.04], dir: [x * 1.5, -1, -0.2], L: 0.09 + rnd() * 0.08, R: 0.02, droop: 0.1 });
    }
    for (let i = 0; i < n(40); i++) {
      const a = (rnd() - 0.5) * 2.8, el = 0.35 + rnd() * 1.25;
      const d = [Math.sin(a) * Math.sin(el), Math.cos(el), Math.cos(a) * Math.sin(el) * 0.7 + 0.45];
      smp.push({ pos: [d[0] * 0.17, 0.02 + d[1] * 0.17, d[2] * 0.17], dir: [d[0], d[1] * 0.6 - 0.2, d[2] + 0.4], L: 0.1 + rnd() * 0.07, R: 0.03, droop: 0.6 });
    }
    return tuftCloud(smp, 56, lite);
  }), tuft, lite);

  const shoulders = new THREE.Group(); shoulders.name = 'shoulders'; shoulders.position.y = KR.sh - KR.hip; spine.add(shoulders);
  buildArms(shoulders, { shX: KR.shX, lite, krampus: true, sleeve: furB, tuft, glove: sk });
  return { root, kind: 'K' };
}

function chainGeo(lite) {
  const list = [];
  const A = new THREE.Vector3(-0.2, 0.5, 0), B = new THREE.Vector3(0.2, 0.04, 0);
  const n = lite ? 8 : 10;
  const dir = new THREE.Vector3().subVectors(B, A).normalize();
  const base = new THREE.TorusGeometry(0.024, 0.0065, 3, lite ? 5 : 6);
  base.scale(1.5, 1, 1);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = new THREE.Vector3().lerpVectors(A, B, t);
    p.y -= Math.sin(t * Math.PI) * 0.05;
    const r = profileR(KR_TORSO, p.y);
    const zz = -Math.sqrt(Math.max(0, r * r - p.x * p.x)) * KR_Z - 0.035;
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
    if (i % 2) q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2));
    list.push(placed(base.clone(), [p.x, p.y, zz], q));
  }
  base.dispose();
  return mergeGeos(list);
}

// Kde je držák zbraně (v prostoru „arms“ = ramena) podle typu.
const HOLD = {
  long: { pos: [0.12, -0.17, -0.25] },
  pistol: { pos: [0.16, -0.1, -0.48], left: [-0.24, -0.48, -0.05], free: true }, // jen pravá ruka
  knife: { pos: [0.21, -0.28, -0.3], left: [-0.24, -0.5, -0.02], free: true },
  nade: { pos: [0.22, -0.2, -0.3], left: [-0.24, -0.46, -0.1], free: true },
};
const WEAPON_SCALE_3P = 1.1;

function holdFor(key) {
  if (key === 'knife') return HOLD.knife;
  if (key === 'pistol' || key === 'magnum') return HOLD.pistol;
  if (key === 'grenade' || key === 'smoke' || key === 'flash' || key === 'bomb' || !key) return HOLD.nade;
  return HOLD.long;
}

const _S = new THREE.Vector3(), _T = new THREE.Vector3(), _E = new THREE.Vector3(), _D = new THREE.Vector3(), _P = new THREE.Vector3();
function poseArm(up, lo, target, side) {
  _S.copy(up.position);
  _T.copy(target);
  _D.subVectors(_T, _S);
  let Ld = _D.length();
  _D.normalize();
  const a = UPPER, b = LOWER;
  Ld = Math.min(Math.max(Ld, Math.abs(a - b) + 0.01), a + b - 0.005);
  const cosA = (a * a + Ld * Ld - b * b) / (2 * a * Ld);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  _P.set(side * 0.7, -1, 0.45);
  _P.addScaledVector(_D, -_P.dot(_D)).normalize();
  _E.copy(_S).addScaledVector(_D, a * cosA).addScaledVector(_P, a * sinA);
  up.quaternion.setFromUnitVectors(_Y, _P.subVectors(_E, _S).normalize());
  lo.position.copy(_E);
  lo.quaternion.setFromUnitVectors(_Y, _P.subVectors(_T, _E).normalize());
}

const clamp1 = (x) => Math.max(-1, Math.min(1, x));
// Dvoukloubová IK v rovině (u = vpřed, v = nahoru). Vrací úhly stehna a holeně od svislice (kladné = vpřed).
function solveLeg(L1, L2, tu, tv) {
  let D = Math.hypot(tu, tv);
  D = Math.min(Math.max(D, Math.abs(L1 - L2) + 1e-3), L1 + L2 - 1e-4);
  const phi = Math.atan2(tu, -tv);
  const a = Math.acos(clamp1((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D)));
  const b = Math.acos(clamp1((L2 * L2 + D * D - L1 * L1) / (2 * L2 * D)));
  return [phi + a, phi - b];
}

const playerTplCache = new Map();
function playerTemplate(team, skinId, lite) {
  const skin = skinOf(team, skinId);
  const t = team === 'K' ? 'K' : 'E';
  const key = `${t}:${skin.id}:${lite ? 1 : 0}`;
  let tpl = playerTplCache.get(key);
  if (!tpl) {
    tpl = (t === 'K' ? buildKrampus(skin, lite) : buildElf(skin, lite)).root;
    // uhelná bomba na zádech
    const bomb = makeWeaponModel('bomb', 'factory', { lite }).group;
    bomb.name = 'bombBack';
    bomb.position.set(0, 0.24, t === 'K' ? 0.25 : 0.19);
    bomb.scale.setScalar(1.3);
    bomb.visible = false;
    tpl.getObjectByName('spine').add(bomb);
    consolidate(tpl, (m) => (m.parent && m.parent.name === 'bombBack' ? null : m.material.uuid));
    playerTplCache.set(key, tpl);
  }
  return tpl;
}

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function makePlayerModelLegacy(team, skinId = 'classic', opts = {}) {
  const lite = !!opts.lite;
  const K = team === 'K';
  const D = K ? KR : ELF;
  const root = playerTemplate(team, skinId, lite).clone(true);
  const body = root.getObjectByName('body');
  const hips = root.getObjectByName('hips');
  const spine = root.getObjectByName('spine');
  const chest = root.getObjectByName('chest');
  const head = root.getObjectByName('head');
  const shoulders = root.getObjectByName('shoulders');
  const arms = root.getObjectByName('arms');
  const legL = root.getObjectByName('legL');
  const legR = root.getObjectByName('legR');
  const bomb = root.getObjectByName('bombBack');
  const holder = arms.getObjectByName('holder');
  const upL = arms.getObjectByName('upL'), loL = arms.getObjectByName('loL');
  const upR = arms.getObjectByName('upR'), loR = arms.getObjectByName('loR');
  const legs = [legL, legR].map((leg) => {
    const knee = leg.getObjectByName('knee');
    return { leg, knee, ankle: knee.getObjectByName('ankle') };
  });
  let curKey, curWrap, curWeapon = null;
  const st = { crouch: 0, phase: 0, walk: 0, time: 0, dead: 0 };
  let hold = holdFor(null), holdInfo = null;
  const baseR = new THREE.Vector3(), baseL = new THREE.Vector3(), tmp = new THREE.Vector3();
  const shY = D.sh - D.hip;

  function computeTargets() {
    const h = hold;
    const sc = WEAPON_SCALE_3P;
    baseR.set(h.pos[0], h.pos[1] - 0.01, h.pos[2] + 0.03);
    if (h.free && h.left) baseL.set(h.left[0], h.left[1], h.left[2]);
    else if (holdInfo && holdInfo.left) baseL.set(h.pos[0] + holdInfo.left[0] * sc, h.pos[1] + holdInfo.left[1] * sc - 0.02, h.pos[2] + holdInfo.left[2] * sc + 0.02);
    else if (holdInfo && holdInfo.type === 'pistol') baseL.set(h.pos[0] - 0.045, h.pos[1] - 0.03, h.pos[2] + 0.04);
    else if (h.left) baseL.set(h.left[0], h.left[1], h.left[2]);
    else baseL.set(-0.24, -0.46, -0.1);
  }

  // Složí výsledný postoj z podřepu, chůze, dýchání a pádu.
  function apply() {
    const dead = st.dead;
    const buckle = dead <= 0 ? 0 : (dead < 0.45 ? smooth(0, 0.45, dead) * 0.55 : 0.55 - smooth(0.45, 1, dead) * 0.35);
    const c = Math.max(st.crouch, buckle);
    const a = st.walk * (1 - dead);
    const ph = st.phase;
    const s = Math.sin(ph);
    const bob = a * 0.035 * (Math.abs(Math.cos(ph)) - 0.6);
    const hipY = D.hip - D.drop * c + bob;
    hips.position.y = hipY;
    const lean = D.lean0 + 0.18 * c + 0.05 * a;
    spine.rotation.x = -lean;
    spine.rotation.y = 0.05 * s * a;
    hips.rotation.y = -0.07 * s * a;
    // nohy
    for (let i = 0; i < 2; i++) {
      const sg = i === 0 ? 1 : -1;
      const ls = Math.sin(ph + (i ? Math.PI : 0));
      const lc = Math.cos(ph + (i ? Math.PI : 0));
      const swing = ls * 0.5 * a;
      const bend = (0.06 + 0.8 * Math.max(0, lc)) * a;
      const roll = 0.3 * ls * a;
      let th, sh;
      if (K) {
        [th, sh] = solveLeg(KR.L1, KR.L2, KR.hockU, -(hipY - KR.meta - KR.hoof));
      } else {
        [th, sh] = solveLeg(ELF.L1, ELF.L2, 0, -(hipY - ELF.ankle));
      }
      th += swing; sh += swing - bend;
      const L = legs[i];
      L.leg.rotation.x = th;
      L.knee.rotation.x = sh - th;
      L.ankle.rotation.x = -sh + roll + (K ? 0 : 0);
      L.leg.rotation.z = sg * (-0.03 - 0.25 * smooth(0.5, 1, dead));
    }
    // ramena: kompenzace náklonu trupu + mávání při pádu
    const breath = Math.sin(st.time * 1.7) * (1 - dead);
    chest.scale.set(1 + 0.01 * breath, 1 + 0.005 * breath, 1 + 0.018 * breath);
    shoulders.position.y = shY + 0.004 * breath;
    shoulders.rotation.x = lean + 1.3 * smooth(0.3, 1, dead);
    shoulders.rotation.z = 0;
    head.rotation.x = 0.025 * Math.sin(st.time * 0.55) * (1 - dead) + 0.5 * smooth(0.4, 1, dead) + lean * 0.6;
    head.rotation.z = 0.35 * smooth(0.5, 1, dead);
    // ruce: volná ruka se při chůzi pohupuje
    if (hold.free) {
      tmp.copy(baseL); tmp.z += s * 0.16 * a; tmp.y += Math.abs(s) * 0.03 * a;
      poseArm(upL, loL, tmp, -1);
      holder.position.set(hold.pos[0], hold.pos[1], hold.pos[2] - s * 0.08 * a);
      tmp.copy(baseR); tmp.z -= s * 0.08 * a;
      poseArm(upR, loR, tmp, 1);
    } else {
      holder.position.set(hold.pos[0], hold.pos[1], hold.pos[2]);
      poseArm(upR, loR, baseR, 1);
      poseArm(upL, loL, baseL, -1);
    }
    // pád na záda (otáčí se kolem chodidel)
    const tip = Math.pow(smooth(0.12, 1, dead), 1.4) * (Math.PI / 2 - 0.1);
    body.rotation.x = tip;
    body.rotation.z = 0.12 * smooth(0.3, 1, dead);
    body.position.y = 0.12 * (tip / (Math.PI / 2));
    body.position.z = 0.08 * (tip / (Math.PI / 2));
  }

  const model = {
    root, body, arms, legL, legR, bomb,
    muzzle: null,
    weaponKey: null,
    setWeapon(key, wrapId = 'factory') {
      const w = wrapId || 'factory';
      if (key === curKey && w === curWrap) return;
      curKey = key; curWrap = w;
      if (curWeapon) { curWeapon.dispose(); curWeapon = null; }
      hold = holdFor(key);
      holdInfo = null;
      if (key) {
        curWeapon = makeWeaponModel(key, w, { lite });
        curWeapon.group.scale.setScalar(WEAPON_SCALE_3P);
        holder.add(curWeapon.group);
        holdInfo = curWeapon.hold;
        model.muzzle = curWeapon.muzzle;
        model.weaponKey = key;
      } else {
        model.muzzle = null;
        model.weaponKey = null;
      }
      computeTargets();
      apply();
    },
    // phase = fáze kroku (rad), amount 0..1 = intenzita chůze
    setWalk(phase, amount = 1) {
      st.phase = phase || 0;
      st.walk = Math.max(0, Math.min(1, amount || 0));
      apply();
    },
    // f: 0 = stojí, 1 = v podřepu (pokrčená kolena, snížené boky)
    setCrouch(f) {
      st.crouch = Math.max(0, Math.min(1, f || 0));
      apply();
    },
    // time v sekundách – jemné dýchání a pohyb hlavy
    setIdle(time) {
      st.time = time || 0;
      apply();
    },
    // f: 0 = živý, 1 = leží na zádech
    setDead(f) {
      st.dead = Math.max(0, Math.min(1, f || 0));
      apply();
    },
    dispose() {
      if (curWeapon) { curWeapon.dispose(); curWeapon = null; }
      root.removeFromParent();
    },
  };
  computeTargets();
  apply();
  return model;
}

// ------------------------------------------------------------------ ruce v pohledu z první osoby
function makeViewHandsLegacy(team, skinId = 'classic', opts = {}) {
  const lite = !!opts.lite;
  const skin = skinOf(team, skinId);
  const k = team === 'K';
  const group = new THREE.Group();
  group.name = 'viewHands';
  const santa = skin.hat === 'santa';
  const sleeve = k ? furBaseS(skin.main, [6, 4]) : (santa ? velvetS(skin.main) : clothS(skin.main, lite, [6, 6]));
  const gloveC = santa || skin.nutcracker ? '#f6f4ee' : (skin.icing ? skin.skin : skin.sec);
  const glove = k ? { color: skin.skin, r: 0.6, nrm: 'wrinkle', ns: 0.8, rep: [3, 3] } : (skin.icing ? skinS(skin.skin) : leatherS(gloveC));
  const cuff = k ? null : (skin.nutcracker ? NC_GOLD : skin.icing ? PM(0xfbf7f0, 0.4) : trimFurS(skin.trim));
  const tuft = k ? tuftS(skin.fur, skin.id === 'ember' ? { emissive: 0xff3a00, ei: 0.4 } : {}) : null;
  const o = { krampus: k, glove, cuff, lite };
  const q = lite ? 10 : 18;
  const arm = (hand, dir) => {
    const d = new THREE.Vector3(...dir).normalize();
    const g = new THREE.Group();
    const len = 0.42;
    g.position.set(hand[0] + d.x * len, hand[1] + d.y * len, hand[2] + d.z * len);
    g.quaternion.setFromUnitVectors(_Y, d.clone().negate());
    addMesh(g, G(`vmSleeve${k ? 'K' : 'E'}${q}`, () => (k
      ? limbLathe([[0.001, -0.05], [0.075, -0.04], [0.072, 0.12], [0.058, 0.3], [0.048, 0.4], [0.001, 0.41]], q)
      : limbLathe([[0.001, -0.05], [0.064, -0.04], [0.06, 0.12], [0.052, 0.3], [0.05, 0.36], [0.058, 0.38], [0.001, 0.39]], q))), sleeve, lite);
    if (k) addMesh(g, G(`vmFur${lite ? 'L' : 'S'}`, () => tuftCloud(tuftsOnProfile([[0.07, 0], [0.05, 0.38]], lite ? 10 : 30, 61, { y0: 0.0, y1: 0.36, L: [0.05, 0.08], R: [0.018, 0.026], down: -1.6, droop: 0.25 }), 61, lite)), tuft, lite);
    else addMesh(g, G(`vmCuff${q}`, () => { const t = new THREE.TorusGeometry(0.058, 0.02, 8, q + 4); t.rotateX(Math.PI / 2); return t; }), cuff, lite, [0, 0.36, 0]);
    addHand(g, o, len - 0.01);
    g.traverse((m) => { if (m.isMesh) m.castShadow = false; });
    group.add(g);
    return g;
  };
  arm([0, -0.03, 0.02], [0.18, -0.45, 1]);
  arm([0, -0.04, -0.25], [-0.55, -0.5, 0.75]);
  return {
    group,
    dispose() { group.removeFromParent(); },
  };
}

// ------------------------------------------------------------------ jmenovka
export function makeNameTag(text, color) {
  const c = makeCanvas(256, 64);
  const g = c.getContext('2d');
  g.font = 'bold 30px sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 5; g.strokeStyle = 'rgba(0,0,0,0.85)';
  g.strokeText(text, 128, 32);
  g.fillStyle = color; g.fillText(text, 128, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sp.scale.set(1.6, 0.4, 1);
  sp.renderOrder = 10;
  return sp;
}

// ==================================================================================================
// SKINNED POSTAVY (v3)
// Základ: „Universal Base Characters – Superhero Male“ a „Universal Animation Library“ od Quaternius
// (CC0 1.0, viz public/assets/characters/LICENSE.txt). Jeden souvislý SkinnedMesh se skeletem,
// kostýmy jsou z části „ušité“ přímo z těla (přebarvení + odsazení podél normál, sdílí váhy kostí),
// doplňky (čepice, rohy, uši, kopyta, řetězy, srst…) jsou skinované k nejbližší kosti. Vše je sdílené
// mezi instancemi (geometrie, materiály, textury); instance = SkeletonUtils.clone šablony.
// ==================================================================================================
const CHAR_FILES = {
  base: new URL('../assets/characters/base_male.glb', import.meta.url).href,
  anims: new URL('../assets/characters/anims.glb', import.meta.url).href,
};
const CHAR_BONES = ['root', 'pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head', 'clavicle_l', 'clavicle_r',
  'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r',
  'foot_l', 'foot_r', 'ball_l', 'ball_r'];
const CHAR_CLIPS = { idle: 'Idle_Loop', walk: 'Walk_Loop', jog: 'Jog_Fwd_Loop', sprint: 'Sprint_Loop', cidle: 'Crouch_Idle_Loop', cwalk: 'Crouch_Fwd_Loop', death: 'Death01' };
const FINGERS = ['index', 'middle', 'ring', 'pinky'];

let CH = null; // připravená data (null = nenačteno / chyba → záložní postavy)
let charPromise = null;

// Načte modely a animace. Vždy se splní (nikdy nezamítne); vrací true, pokud jsou k dispozici nové postavy.
export function preloadCharacters() {
  if (!charPromise) {
    charPromise = (async () => {
      try {
        const [{ GLTFLoader }, SU] = await Promise.all([
          import('three/addons/loaders/GLTFLoader.js'),
          import('three/addons/utils/SkeletonUtils.js'),
        ]);
        const loader = new GLTFLoader();
        let timer = null;
        const timeout = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('timeout')), 25000); });
        const [base, anims] = await Promise.race([
          Promise.all([loader.loadAsync(CHAR_FILES.base), loader.loadAsync(CHAR_FILES.anims)]),
          timeout,
        ]).finally(() => clearTimeout(timer));
        CH = prepareCharacters(base, anims, SU.clone);
        // ověření: šablona i instance se musí dát postavit
        const test = makeSkinnedPlayer('E', 'classic', { lite: true });
        test.dispose();
        return true;
      } catch (err) {
        console.warn('[models] Nové postavy se nepodařilo načíst, používám záložní:', err);
        CH = null;
        return false;
      }
    })();
  }
  return charPromise;
}

const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3(), _v5 = new THREE.Vector3();
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
const _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function zoneOfBone(name) {
  if (name === 'Head') return 'head';
  if (name === 'neck_01') return 'neck';
  if (name === 'spine_02' || name === 'spine_03' || name.startsWith('clavicle')) return 'chest';
  if (name === 'spine_01') return 'waist';
  if (name === 'pelvis' || name === 'root') return 'pelvis';
  if (name.startsWith('upperarm')) return 'upperarm';
  if (name.startsWith('lowerarm')) return 'forearm';
  if (name.startsWith('thigh')) return 'thigh';
  if (name.startsWith('calf')) return 'calf';
  if (name.startsWith('foot') || name.startsWith('ball')) return 'foot';
  return 'hand';
}
const ZONES = ['head', 'neck', 'chest', 'waist', 'pelvis', 'upperarm', 'forearm', 'hand', 'thigh', 'calf', 'foot'];

function prepareCharacters(base, anims, cloneFn) {
  base.scene.updateMatrixWorld(true);
  const skinned = [];
  base.scene.traverse((o) => { if (o.isSkinnedMesh) skinned.push(o); });
  if (!skinned.length) throw new Error('model nemá SkinnedMesh');
  const body = skinned.reduce((a, b) => (b.geometry.attributes.position.count > a.geometry.attributes.position.count ? b : a));
  const eyes = skinned.find((m) => m !== body && /eye/i.test(m.name + ' ' + (m.material && m.material.name)) && !/brow/i.test(m.name));
  const brows = skinned.find((m) => m !== body && m !== eyes) || null;
  const skel = body.skeleton;
  const boneIndex = new Map(skel.bones.map((b, i) => [b.name, i]));
  for (const n of CHAR_BONES) if (!boneIndex.has(n)) throw new Error('chybí kost ' + n);
  for (const f of FINGERS) for (const s of ['l', 'r']) for (const k of ['01', '02', '03']) if (!boneIndex.has(`${f}_${k}_${s}`)) throw new Error('chybí prst ' + f);

  // šablona kostry (jen kosti) se stejnou transformací jako původní „Armature“
  let top = skel.bones[0];
  while (top.parent && top.parent.isBone) top = top.parent;
  const armature = top.parent;
  const rig = new THREE.Group();
  rig.name = 'rig';
  armature.updateMatrixWorld(true);
  armature.matrixWorld.decompose(rig.position, rig.quaternion, rig.scale);
  rig.add(top.clone(true));

  // vazebné (bind) polohy kostí ve světě modelu (osa Y nahoru, postava hledí na +Z, chodidla v y = 0)
  const bindWorld = skel.boneInverses.map((m) => m.clone().invert());
  const BP = (name) => new THREE.Vector3().setFromMatrixPosition(bindWorld[boneIndex.get(name)]);
  const BQ = (name) => { const q = new THREE.Quaternion(); bindWorld[boneIndex.get(name)].decompose(_v1, q, _v2); return q; };

  // tělo převedené do bind prostoru
  const src = body.geometry;
  const nV = src.attributes.position.count;
  const P = new Float32Array(nV * 3), N = new Float32Array(nV * 3);
  {
    const bm = body.bindMatrix, nm = new THREE.Matrix3().getNormalMatrix(bm);
    for (let i = 0; i < nV; i++) {
      _v1.fromBufferAttribute(src.attributes.position, i).applyMatrix4(bm); _v1.toArray(P, i * 3);
      _v1.fromBufferAttribute(src.attributes.normal, i).applyMatrix3(nm).normalize(); _v1.toArray(N, i * 3);
    }
  }
  const SI = new Uint16Array(nV * 4), SW = new Float32Array(nV * 4);
  for (let i = 0; i < nV; i++) for (let k = 0; k < 4; k++) {
    SI[i * 4 + k] = src.attributes.skinIndex.getComponent(i, k);
    SW[i * 4 + k] = src.attributes.skinWeight.getComponent(i, k);
  }
  const UV = new Float32Array(nV * 2);
  for (let i = 0; i < nV; i++) { UV[i * 2] = src.attributes.uv.getX(i); UV[i * 2 + 1] = src.attributes.uv.getY(i); }
  const index = src.index ? Array.from(src.index.array) : Array.from({ length: nV }, (_, i) => i);
  const boneZone = skel.bones.map((b) => ZONES.indexOf(zoneOfBone(b.name)));
  // zóna vrcholu = zóna s největší vahou
  const vZone = new Uint8Array(nV);
  const acc = new Float32Array(ZONES.length);
  for (let i = 0; i < nV; i++) {
    acc.fill(0);
    for (let k = 0; k < 4; k++) acc[boneZone[SI[i * 4 + k]]] += SW[i * 4 + k];
    let best = 0;
    for (let z = 1; z < ZONES.length; z++) if (acc[z] > acc[best]) best = z;
    vZone[i] = best;
  }
  // svaření vrcholů se shodnou polohou (UV švy) → stejné odsazení
  const weld = new Uint32Array(nV);
  {
    const map = new Map();
    for (let i = 0; i < nV; i++) {
      const key = Math.round(P[i * 3] * 2e4) + ',' + Math.round(P[i * 3 + 1] * 2e4) + ',' + Math.round(P[i * 3 + 2] * 2e4);
      let w = map.get(key);
      if (w === undefined) { w = i; map.set(key, i); }
      weld[i] = w;
    }
  }
  // hlava: rozměry
  const hb = new THREE.Box3();
  for (let i = 0; i < nV; i++) if (ZONES[vZone[i]] === 'head') hb.expandByPoint(_v1.fromArray(P, i * 3));
  const eyeBox = eyes ? new THREE.Box3().setFromBufferAttribute(eyes.geometry.attributes.position).applyMatrix4(eyes.bindMatrix) : null;
  const L = {
    pelvis: BP('pelvis'), spine1: BP('spine_01'), spine2: BP('spine_02'), spine3: BP('spine_03'), neck: BP('neck_01'), head: BP('Head'),
    shL: BP('upperarm_l'), elL: BP('lowerarm_l'), wrL: BP('hand_l'), shR: BP('upperarm_r'), elR: BP('lowerarm_r'), wrR: BP('hand_r'),
    hipL: BP('thigh_l'), kneeL: BP('calf_l'), ankL: BP('foot_l'), ballL: BP('ball_l'), hipR: BP('thigh_r'), kneeR: BP('calf_r'), ankR: BP('foot_r'), ballR: BP('ball_r'),
    headTop: hb.max.y, headFront: hb.max.z, headBack: hb.min.z, headHalfW: Math.max(-hb.min.x, hb.max.x), chinY: hb.min.y,
    eyeY: eyeBox ? (eyeBox.min.y + eyeBox.max.y) / 2 : hb.min.y + (hb.max.y - hb.min.y) * 0.55,
    eyeZ: eyeBox ? eyeBox.max.z : hb.max.z - 0.035,
    eyeX: eyeBox ? (eyeBox.max.x - eyeBox.min.x) / 4 + 0.0 : 0.032,
  };
  L.headC = new THREE.Vector3(0, (L.headTop + L.chinY) / 2 + 0.01, (L.headFront + L.headBack) / 2 - 0.01);
  L.armLen = L.wrL.x - L.shL.x;
  if (eyeBox) L.eyeX = (eyeBox.max.x + eyeBox.min.x) / 2 + (eyeBox.max.x - eyeBox.min.x) / 4;

  // textura kůže: průměrná barva (lineární) pro přebarvení na odstín skinu
  const skinMap = body.material.map || null;
  const skinNormal = body.material.normalMap || null;
  const skinRough = body.material.roughnessMap || body.material.metalnessMap || null;
  let skinAvg = new THREE.Color(0.55, 0.3, 0.2);
  try {
    const img = skinMap && skinMap.image;
    if (img && img.width) {
      const c = makeCanvas(64, 64), g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0, 64, 64);
      const d = g.getImageData(0, 0, 64, 64).data;
      let r = 0, gg = 0, b = 0, n = 0;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i] - d[i + 2] < 25) continue; // jen sytě pleťové pixely (bez šedých trenýrek)
        r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++;
      }
      if (n > 20) skinAvg = new THREE.Color().setRGB(r / n / 255, gg / n / 255, b / n / 255, THREE.SRGBColorSpace);
    }
  } catch { /* barva zůstane výchozí */ }

  // animace: jen kosti, které model má; posun pánve přeškálovaný na výšku modelu
  const animPelvis = anims.scene.getObjectByName('pelvis');
  const modelPelvis = top.getObjectByName('pelvis');
  const pScale = animPelvis && modelPelvis && animPelvis.position.length() > 1e-4 ? modelPelvis.position.length() / animPelvis.position.length() : 1;
  const clips = {};
  for (const [key, name] of Object.entries(CHAR_CLIPS)) {
    const c0 = anims.animations.find((c) => c.name === name);
    if (!c0) throw new Error('chybí animace ' + name);
    const c = c0.clone();
    c.tracks = c.tracks.filter((t) => {
      const node = t.name.slice(0, t.name.lastIndexOf('.'));
      if (!boneIndex.has(node) || node === 'root') return false;
      if (t.name.endsWith('.scale')) return false;
      if (t.name.endsWith('.position')) {
        if (node !== 'pelvis') return false;
        for (let i = 0; i < t.values.length; i++) t.values[i] *= pScale;
      }
      return true;
    });
    c.name = key;
    clips[key] = c;
  }

  const data = {
    rig, skel, boneIndex, bindWorld, BP, BQ, L, cloneFn,
    body: { P, N, SI, SW, UV, index, vZone, weld, nV },
    skinMap, skinNormal, skinRough, skinAvg,
    eyes: eyes ? { geo: plainGeo(eyes.geometry), bind: eyes.bindMatrix.clone(), map: eyes.material.map || null } : null,
    brows: brows ? { geo: plainGeo(brows.geometry), bind: brows.bindMatrix.clone(), map: brows.material.map || null } : null,
    clips, clipInfo: {}, handFrames: {},
  };
  // rámce rukou: osa prstů a normála dlaně v lokálním prostoru kosti ruky
  for (const s of ['l', 'r']) {
    const hq = BQ('hand_' + s).invert();
    const fing = BP('middle_01_' + s).sub(BP('hand_' + s)).normalize().applyQuaternion(hq);
    const palm = new THREE.Vector3(0, -1, 0).applyQuaternion(hq); // v T-póze dlaně dolů
    palm.addScaledVector(fing, -palm.dot(fing)).normalize();
    data.handFrames[s] = { fing, palm, side: new THREE.Vector3().crossVectors(fing, palm) };
  }
  analyzeClips(data);
  return data;
}

// Rychlost chodidla a fáze kroku pro každou smyčku (aby nohy neklouzaly a smyčky šly v rytmu).
function analyzeClips(D) {
  const rig = D.rig.clone(true);
  const mixer = new THREE.AnimationMixer(rig);
  const foot = rig.getObjectByName('foot_l');
  for (const key of ['walk', 'jog', 'sprint', 'cwalk', 'idle', 'cidle']) {
    const clip = D.clips[key];
    const act = mixer.clipAction(clip);
    act.play();
    const n = 48, dur = clip.duration;
    const ys = [], zs = [];
    for (let i = 0; i <= n; i++) {
      act.time = (i / n) * dur;
      mixer.update(0);
      rig.updateMatrixWorld(true);
      foot.getWorldPosition(_v1);
      ys.push(_v1.y); zs.push(_v1.z);
    }
    act.stop();
    const minY = Math.min(...ys);
    let vs = 0, cnt = 0, fwd = 0, best = -1e9;
    for (let i = 0; i < n; i++) {
      if (ys[i] < minY + 0.03 && ys[i + 1] < minY + 0.03) { vs += Math.abs(zs[i + 1] - zs[i]) / (dur / n); cnt++; }
      if (zs[i] > best) { best = zs[i]; fwd = i / n; }
    }
    const speed = cnt ? vs / cnt : 1;
    D.clipInfo[key] = { dur, speed, stride: speed * dur, offset: fwd };
  }
  mixer.uncacheRoot(rig);
}

// ------------------------------------------------------------------ stavebnice skinovaných geometrií
function rigidSkin(geo, bi) {
  const n = geo.attributes.position.count;
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { si[i * 4] = bi; sw[i * 4] = 1; }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  return geo;
}

// Atribut jako prostý (neprokládaný, nenormalizovaný) BufferAttribute.
function plainAttr(a, Type = Float32Array) {
  const n = a.count, sz = a.itemSize, out = new Type(n * sz);
  const get = [a.getX, a.getY, a.getZ, a.getW];
  for (let i = 0; i < n; i++) for (let k = 0; k < sz; k++) out[i * sz + k] = get[k].call(a, i);
  return new THREE.BufferAttribute(out, sz);
}
function plainGeo(src) {
  const g = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(src.attributes)) g.setAttribute(k, plainAttr(a, k === 'skinIndex' ? Uint16Array : Float32Array));
  if (src.index) g.setIndex(plainAttr(src.index, Uint32Array));
  return g;
}
function copyAttr(dst, attr, offset, sz) {
  if (!attr.isInterleavedBufferAttribute && !attr.normalized && attr.itemSize === sz) {
    dst.set(attr.array.subarray(0, attr.count * sz), offset * sz);
    return;
  }
  const get = [attr.getX, attr.getY, attr.getZ, attr.getW];
  for (let i = 0; i < attr.count; i++) for (let k = 0; k < sz; k++) dst[(offset + i) * sz + k] = k < attr.itemSize ? get[k].call(attr, i) : 0;
}

function mergeSkinned(list) {
  let nv = 0, ni = 0;
  const vc = list.some((g) => g.attributes.color);
  for (const g of list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
  const si = new Uint16Array(nv * 4), sw = new Float32Array(nv * 4);
  const col = vc ? new Float32Array(nv * 3).fill(1) : null;
  const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let vo = 0, io = 0;
  for (const g of list) {
    const n = g.attributes.position.count;
    if (!g.attributes.normal) g.computeVertexNormals();
    copyAttr(pos, g.attributes.position, vo, 3);
    copyAttr(nor, g.attributes.normal, vo, 3);
    if (g.attributes.uv) copyAttr(uv, g.attributes.uv, vo, 2);
    copyAttr(si, g.attributes.skinIndex, vo, 4);
    copyAttr(sw, g.attributes.skinWeight, vo, 4);
    if (col && g.attributes.color) {
      const c = g.attributes.color;
      for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) col[(vo + i) * 3 + k] = k < c.itemSize ? c.array[i * c.itemSize + k] : 1;
    }
    if (g.index) { const a = g.index.array; for (let i = 0; i < a.length; i++) idx[io + i] = a[i] + vo; io += a.length; }
    else { for (let i = 0; i < n; i++) idx[io + i] = vo + i; io += n; }
    vo += n;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  out.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  if (col) out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

class CharKit {
  constructor(D, lite) { this.D = D; this.lite = lite; this.parts = new Map(); }
  bi(name) { return this.D.boneIndex.get(name); }
  add(key, spec, geo) {
    let p = this.parts.get(key);
    if (!p) { p = { spec, list: [] }; this.parts.set(key, p); }
    p.list.push(geo);
    return geo;
  }
  // tuhý doplněk – geometrie v bind prostoru, přiřazená celá jedné kosti
  rigid(key, spec, geo, bone, pos = null, rot = null, scale = null) {
    if (geo.index === null && !geo.attributes.normal) geo.computeVertexNormals();
    const g = geo.clone();
    if (scale) g.scale(scale[0], scale[1], scale[2]);
    if (rot) g.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], rot[3] || 'XYZ')));
    if (pos) g.translate(pos[0], pos[1], pos[2]);
    if (g.attributes.color && !spec.vc) g.deleteAttribute('color');
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    return this.add(key, spec, rigidSkin(g, this.bi(bone)));
  }
}

// --- tělo rozdělené na „látky“ podle zón
// cost(zone, c /*těžiště trojúhelníku*/, L) → [klíč, odsazení] ; mats: klíč → spec
// deform(i, p, n, zone, L, out) → posun vrcholu (volitelné)
function sewBody(kit, cost, mats, deform = null) {
  const D = kit.D, B = D.body, L = D.L;
  const { P, N, SI, SW, UV, index, vZone, weld, nV } = B;
  const nT = index.length / 3;
  const triKey = new Array(nT), push = new Float32Array(nV);
  const c = new THREE.Vector3();
  const zacc = new Float32Array(ZONES.length);
  for (let t = 0; t < nT; t++) {
    const a = index[t * 3], b = index[t * 3 + 1], d = index[t * 3 + 2];
    c.set((P[a * 3] + P[b * 3] + P[d * 3]) / 3, (P[a * 3 + 1] + P[b * 3 + 1] + P[d * 3 + 1]) / 3, (P[a * 3 + 2] + P[b * 3 + 2] + P[d * 3 + 2]) / 3);
    zacc.fill(0);
    zacc[vZone[a]]++; zacc[vZone[b]]++; zacc[vZone[d]]++;
    let z = 0;
    for (let k = 1; k < ZONES.length; k++) if (zacc[k] > zacc[z]) z = k;
    const [key, off] = cost(ZONES[z], c, L);
    triKey[t] = key;
    for (const v of [a, b, d]) { const w = weld[v]; if (off > push[w]) push[w] = off; }
  }
  // výsledné polohy
  const out = new Float32Array(nV * 3);
  const moved = new Uint8Array(nV);
  const p = new THREE.Vector3(), n = new THREE.Vector3(), dv = new THREE.Vector3();
  for (let i = 0; i < nV; i++) {
    p.fromArray(P, i * 3); n.fromArray(N, i * 3);
    const w = weld[i];
    p.addScaledVector(n, push[w]);
    if (deform) {
      dv.set(0, 0, 0); deform(i, p, n, ZONES[vZone[i]], L, dv); p.add(dv);
      if (dv.lengthSq() > 1e-7) moved[w] = 1;
    }
    p.toArray(out, i * 3);
  }
  // normály přepočítat jen tam, kde se tvar změnil (čenich, uši, kopyta) – přes svařené vrcholy, bez švů
  let NN = N;
  if (moved.some((x) => x)) {
    const accN = new Float32Array(nV * 3);
    const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), pa = new THREE.Vector3();
    for (let t = 0; t < nT; t++) {
      const a = index[t * 3], b = index[t * 3 + 1], d = index[t * 3 + 2];
      if (!moved[weld[a]] && !moved[weld[b]] && !moved[weld[d]]) continue;
      pa.fromArray(out, a * 3);
      e1.fromArray(out, b * 3).sub(pa); e2.fromArray(out, d * 3).sub(pa);
      e1.cross(e2);
      for (const v of [a, b, d]) { const w = weld[v] * 3; accN[w] += e1.x; accN[w + 1] += e1.y; accN[w + 2] += e1.z; }
    }
    NN = N.slice();
    for (let i = 0; i < nV; i++) {
      const w = weld[i];
      if (!moved[w]) continue;
      n.fromArray(accN, w * 3);
      if (n.lengthSq() < 1e-14) continue;
      n.normalize().toArray(NN, i * 3);
    }
  }
  // rozdělení do geometrií podle klíče
  const buckets = new Map();
  for (let t = 0; t < nT; t++) {
    const key = triKey[t];
    if (key === null) continue;
    let bk = buckets.get(key);
    if (!bk) { bk = { map: new Map(), verts: [], idx: [] }; buckets.set(key, bk); }
    for (let k = 0; k < 3; k++) {
      const v = index[t * 3 + k];
      let li = bk.map.get(v);
      if (li === undefined) { li = bk.verts.length; bk.verts.push(v); bk.map.set(v, li); }
      bk.idx.push(li);
    }
  }
  for (const [key, bk] of buckets) {
    const spec = mats[key];
    if (!spec) continue;
    const n2 = bk.verts.length;
    const pos = new Float32Array(n2 * 3), nor = new Float32Array(n2 * 3), uv = new Float32Array(n2 * 2);
    const si = new Uint16Array(n2 * 4), sw = new Float32Array(n2 * 4);
    const ownUV = !!spec.skinTex || !!spec.origUV;
    for (let j = 0; j < n2; j++) {
      const v = bk.verts[j];
      for (let k = 0; k < 3; k++) { pos[j * 3 + k] = out[v * 3 + k]; nor[j * 3 + k] = NN[v * 3 + k]; }
      if (ownUV) { uv[j * 2] = UV[v * 2]; uv[j * 2 + 1] = UV[v * 2 + 1]; }
      else {
        // „metrové“ UV: u kolem těla, v podél výšky (svislé pruhy/vzory bez švů)
        const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
        const arm = Math.abs(x) > L.shL.x + 0.02 && y > L.spine3.y - 0.05;
        uv[j * 2] = arm ? (y + z) : (x + z);
        uv[j * 2 + 1] = arm ? Math.abs(x) : y;
      }
      for (let k = 0; k < 4; k++) { si[j * 4 + k] = SI[v * 4 + k]; sw[j * 4 + k] = SW[v * 4 + k]; }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    g.setIndex(n2 > 65535 ? new THREE.Uint32BufferAttribute(bk.idx, 1) : new THREE.Uint16BufferAttribute(bk.idx, 1));
    kit.add(key, spec, g);
  }
  return out;
}

// Chomáče srsti zakořeněné ve vrcholech těla (přebírají jejich váhy kostí → ohýbají se s tělem).
function skinTufts(kit, key, spec, count, seed, pick, o = {}) {
  const D = kit.D, B = D.body;
  const rnd = rng(seed);
  const radial = kit.lite ? 3 : 5, hs = kit.lite ? 1 : 2;
  const cands = [];
  for (let i = 0; i < B.nV; i++) if (B.weld[i] === i && pick(ZONES[B.vZone[i]], B.P[i * 3], B.P[i * 3 + 1], B.P[i * 3 + 2])) cands.push(i);
  if (!cands.length) return;
  const base = new THREE.ConeGeometry(1, 1, radial, hs, true);
  base.translate(0, 0.5, 0);
  const list = [];
  const q = new THREE.Quaternion(), m = new THREE.Matrix4(), dir = new THREE.Vector3(), nn = new THREE.Vector3(), pp = new THREE.Vector3();
  const pushOf = o.push || (() => 0);
  for (let s = 0; s < count; s++) {
    const v = cands[Math.floor(rnd() * cands.length)];
    nn.fromArray(B.N, v * 3);
    const zone = ZONES[B.vZone[v]];
    pp.fromArray(B.P, v * 3).addScaledVector(nn, pushOf(zone) * 0.8);
    const Lr = (o.L || [0.05, 0.09]), Rr = (o.R || [0.02, 0.03]);
    const len = Lr[0] + rnd() * (Lr[1] - Lr[0]), rad = Rr[0] + rnd() * (Rr[1] - Rr[0]);
    dir.copy(nn).multiplyScalar(o.out ?? 1).add(_v1.set((rnd() - 0.5) * 0.5, -(o.down ?? 1.2), (rnd() - 0.5) * 0.5)).normalize();
    const g = base.clone();
    const pos = g.attributes.position;
    const ts = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) ts[i] = pos.getY(i);
    q.setFromUnitVectors(_Y, dir);
    m.compose(pp, q, _v2.set(rad, len, rad));
    g.applyMatrix4(m);
    const col = new Float32Array(pos.count * 3);
    const jit = 0.75 + rnd() * 0.4;
    for (let i = 0; i < pos.count; i++) {
      const t = ts[i];
      pos.setY(i, pos.getY(i) - (o.droop ?? 0.35) * len * t * t);
      const cc = jit * (0.55 + 0.6 * t);
      col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = cc;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    const si = new Uint16Array(pos.count * 4), sw = new Float32Array(pos.count * 4);
    for (let i = 0; i < pos.count; i++) for (let k = 0; k < 4; k++) { si[i * 4 + k] = B.SI[v * 4 + k]; sw[i * 4 + k] = B.SW[v * 4 + k]; }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    list.push(g);
  }
  base.dispose();
  kit.add(key, spec, mergeSkinned(list));
  for (const g of list) g.dispose();
}

// Sukně / šos kabátu: rotační plocha od pasu dolů, váhy plynule z pánve na stehna.
function skirtGeo(D, o) {
  const L = D.L, B = D.body;
  const seg = o.seg, rows = o.rows;
  const y0 = o.top, y1 = o.hem;
  // poloměr těla v dané výšce a směru (z vrcholů trupu a stehen)
  const rad = (y, a) => {
    let best = 0.05;
    const sx = Math.sin(a), cz = Math.cos(a);
    for (let i = 0; i < B.nV; i++) {
      const vy = B.P[i * 3 + 1];
      if (Math.abs(vy - y) > 0.03) continue;
      const z = ZONES[B.vZone[i]];
      if (z !== 'pelvis' && z !== 'waist' && z !== 'thigh' && z !== 'chest') continue;
      const vx = B.P[i * 3], vz = B.P[i * 3 + 2] - o.cz;
      const d = vx * sx + vz * cz;
      const perp = Math.abs(vx * cz - vz * sx);
      if (perp < 0.05 && d > best) best = d;
    }
    return best;
  };
  const pos = [], uv = [], si = [], sw = [], idx = [];
  const bp = D.boneIndex.get('pelvis'), btl = D.boneIndex.get('thigh_l'), btr = D.boneIndex.get('thigh_r'), bs = D.boneIndex.get('spine_01');
  const radTop = [], radHem = [];
  for (let j = 0; j <= seg; j++) {
    const a = (j / seg) * TAU;
    radTop.push(rad(y0, a) + o.pad);
    radHem.push(Math.max(rad(Math.max(y1 + 0.02, L.kneeL.y + 0.05), a), rad(y0 - 0.12, a)) + o.pad + o.flare);
  }
  for (let r = 0; r <= rows; r++) {
    const t = r / rows;
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * TAU;
      const sx = Math.sin(a), cz = Math.cos(a);
      let R = radTop[j] + (radHem[j] - radTop[j]) * Math.pow(t, o.curve ?? 0.8);
      let y = y0 + (y1 - y0) * t;
      if (o.hemFn && r === rows) y += o.hemFn(j, a);
      if (o.rag && r === rows) y -= o.rag * ((j * 7919) % 5) / 5;
      pos.push(sx * R, y, cz * R + o.cz);
      uv.push((j / seg) * 2.2, y);
      // váhy: nahoře pánev (a pás), dole stehno podle strany
      const side = Math.max(0, Math.min(1, 0.5 + sx * 0.9)); // +x = levá strana postavy
      const wl = side, wr = 1 - side;
      const legW = sstep(0.05, 1, t) * 0.75;
      const top = t < 0.15 ? (0.15 - t) / 0.15 * 0.5 : 0;
      si.push(bp, btl, btr, bs);
      sw.push(Math.max(0, 1 - legW - top), legW * wl, legW * wr, top);
    }
  }
  for (let r = 0; r < rows; r++) for (let j = 0; j < seg; j++) {
    const a = r * (seg + 1) + j, b = a + seg + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  return { geo: g, hemR: radHem, seg };
}

// Prsten (manžeta, lem) kolem končetiny – v bind prostoru, osa = směr.
function ringAround(center, axis, r, tube, seg, rs = 6) {
  const g = new THREE.TorusGeometry(r, tube, rs, seg);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), axis.clone().normalize()));
  g.translate(center.x, center.y, center.z);
  return g;
}

// průměrný poloměr končetiny kolem osy v daném bodě (z vrcholů těla)
function limbRadius(D, center, axis, zoneSet, slab = 0.02) {
  const B = D.body;
  const ax = axis.clone().normalize();
  const sel = [];
  const c = new THREE.Vector3();
  for (let i = 0; i < B.nV; i++) {
    if (!zoneSet.includes(ZONES[B.vZone[i]])) continue;
    if (Math.abs(center.x) > 0.05 && B.P[i * 3] * center.x < 0) continue; // jen končetina na stejné straně
    _v1.fromArray(B.P, i * 3).sub(center);
    const along = _v1.dot(ax);
    if (Math.abs(along) > slab) continue;
    if (_v1.addScaledVector(ax, -along).length() > 0.13) continue;
    sel.push(i);
    c.add(_v1.fromArray(B.P, i * 3).addScaledVector(ax, -along));
  }
  if (!sel.length) return { avg: 0.05, max: 0.06, c: center.clone() };
  c.multiplyScalar(1 / sel.length);
  let sum = 0, mx = 0;
  for (const i of sel) {
    _v1.fromArray(B.P, i * 3).sub(c);
    const d = _v1.addScaledVector(ax, -_v1.dot(ax)).length();
    sum += d; if (d > mx) mx = d;
  }
  return { avg: sum / sel.length, max: mx, c };
}

// --- pomocné míry těla (bind prostor)
function torsoFront(D, y, sideX = 0, back = false) {
  const B = D.body;
  let best = back ? 1 : -1;
  for (let i = 0; i < B.nV; i++) {
    const z = ZONES[B.vZone[i]];
    if (z !== 'chest' && z !== 'waist' && z !== 'pelvis' && z !== 'neck') continue;
    if (Math.abs(B.P[i * 3 + 1] - y) > 0.02 || Math.abs(B.P[i * 3] - sideX) > 0.03) continue;
    const vz = B.P[i * 3 + 2];
    if (back ? vz < best : vz > best) best = vz;
  }
  return Math.abs(best) === 1 ? (back ? -0.12 : 0.12) : best;
}

function colorGeo(geo, hex) {
  const c = new THREE.Color(hex);
  const n = geo.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}

// Lem (kožešina, poleva) podél spodního okraje sukně – váhy převzaté z posledního řádku sukně.
function hemTube(skirt, radius, out, rs = 6) {
  const g = skirt.geo, seg = skirt.seg;
  const pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  const rows = pos.count / (seg + 1) - 1;
  const P2 = [], S2 = [], W2 = [], UV2 = [], IDX = [];
  const c = new THREE.Vector3(), rad = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (let j = 0; j <= seg; j++) {
    const vi = rows * (seg + 1) + j;
    c.fromBufferAttribute(pos, vi);
    rad.set(c.x, 0, c.z).normalize();
    for (let k = 0; k <= rs; k++) {
      const a = (k / rs) * TAU;
      const ox = Math.cos(a) * radius, oy = Math.sin(a) * radius;
      P2.push(c.x + rad.x * (ox + out), c.y + oy, c.z + rad.z * (ox + out));
      UV2.push(j / seg * 3, k / rs * 0.1);
      for (let q = 0; q < 4; q++) { S2.push(si.getComponent(vi, q)); W2.push(sw.getComponent(vi, q)); }
    }
  }
  for (let j = 0; j < seg; j++) for (let k = 0; k < rs; k++) {
    const a = j * (rs + 1) + k, b = a + rs + 1;
    IDX.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const t = new THREE.BufferGeometry();
  t.setAttribute('position', new THREE.Float32BufferAttribute(P2, 3));
  t.setAttribute('uv', new THREE.Float32BufferAttribute(UV2, 2));
  t.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(S2, 4));
  t.setAttribute('skinWeight', new THREE.Float32BufferAttribute(W2, 4));
  t.setIndex(IDX);
  t.computeVertexNormals();
  void up;
  return t;
}

const ELF_HAIR_C = { classic: '#6b3a1a', ginger: '#5a2e10', frost: '#eef6ff', reindeer: '#4a2a12', santa: '#f2f2f2', nutcracker: '#f4f1ea' };
const IRIS = { classic: '#2f7a3a', ginger: '#5a3214', frost: '#3a8ad8', reindeer: '#5a3214', santa: '#3a6a9a', nutcracker: '#24306e' };
const NC_GOLD = { color: 0xe3b24a, r: 0.28, mt: 0.9, env: 1.1 };

function dressElf(kit, skin) {
  const D = kit.D, L = D.L, lite = kit.lite;
  const santa = skin.hat === 'santa', icing = !!skin.icing, hood = skin.hat === 'antlers';
  const nc = !!skin.nutcracker; // Louskáček: gardová uniforma, šako, lakované dřevo
  const hairC = ELF_HAIR_C[skin.id] || '#6b3a1a';
  const icingC = '#fbf7f0';
  const beltY = (L.pelvis.y + L.spine1.y) / 2 + 0.035;
  const bootTop = nc ? L.kneeL.y - 0.04 : L.kneeL.y - 0.13;
  const cuffT = 0.84;
  const M = {
    skin: nc ? { skinTex: skin.skin, lacquer: true } : { skinTex: skin.skin },
    cloth: { ...clothS('#ffffff', lite, [10, 10]), vc: true, sheen: 0.45, sheenC: '#ffffff', sheenR: 0.6, side: true },
    leather: { ...leatherS('#ffffff'), vc: true },
    tights: nc ? { ...velvetS(skin.pants), side: false } : santa ? { ...velvetS(skin.main), side: false } : icing ? { skinTex: skin.skin } : { color: 0xffffff, r: 0.85, tex: `stripe:${skin.sec}:${skin.trim}`, nrm: 'knit', ns: 0.6, rep: [12, 12] },
    trim: nc ? NC_GOLD : icing ? { color: icingC, r: 0.4 } : trimFurS(skin.trim),
    hair: { color: hairC, r: 0.75, nrm: 'fur', ns: 0.7, rep: [14, 14], sheen: 0.5, sheenC: hexLerp(hairC, '#ffffff', 0.5) },
    beard: { ...trimFurS('#ffffff'), rep: [14, 14] },
    gold: { color: 0xe3b24a, r: 0.3, mt: 0.85, env: 1 },
    hard: { color: 0xffffff, r: 0.55, vc: true, nrm: 'leather', ns: 0.4, rep: [8, 8] },
  };
  const mainC = skin.main, secC = skin.sec;
  const gloveC = santa || nc ? '#f6f4ee' : skin.sec;
  const beltC = nc ? '#f2efe6' : santa ? '#111111' : '#2a1d14';
  const scalp = (c) => (c.y > L.eyeY + 0.042) || (c.z < L.headC.z - 0.025 && c.y > L.eyeY - 0.075);
  const beardZone = (c) => c.y < L.eyeY - 0.062 && c.z > L.headC.z + 0.005;
  const cost = (zone, c) => {
    const ax = Math.abs(c.x);
    switch (zone) {
      case 'head':
        if (hood && scalp(c)) return ['hood', 0.014];
        if (skin.beard && beardZone(c)) return ['beardS', 0.02];
        if (!icing && scalp(c)) return ['hairS', 0.005];
        return ['skin', 0];
      case 'neck':
        if (hood && c.z < L.neck.z - 0.02) return ['hood', 0.016];
        if (skin.beard && c.z > L.neck.z + 0.02 && c.y > L.neck.y + 0.02) return ['beardS', 0.02];
        return c.y < L.neck.y - 0.005 ? ['tunic', 0.012] : ['skin', 0];
      case 'chest': return ['tunic', 0.013];
      case 'waist': case 'pelvis':
        if (Math.abs(c.y - beltY) < 0.032) return ['belt', 0.024];
        if (c.y > beltY) return ['tunic', 0.015];
        return ['tights', 0.004];
      case 'upperarm': return ['tunic', 0.011];
      case 'forearm': return (ax - L.elL.x) / (L.wrL.x - L.elL.x) < cuffT ? ['tunic', 0.01] : ['glove', 0.006];
      case 'hand': return ['glove', 0.004];
      case 'thigh': return ['tights', 0.004];
      case 'calf': return c.y > bootTop ? ['tights', 0.004] : ['boot', 0.013];
      case 'foot': return ['boot', 0.013];
    }
    return ['skin', 0];
  };
  // zóny → materiály (barvy vrcholů se nastaví dodatečně)
  const parts = new Map();
  const sub = {
    add: (key, spec, geo) => { parts.set(key, { spec, geo }); return geo; },
    D, lite,
  };
  // uši: horní okraj boltce vytáhnout do špičky
  const deform = (i, p, n, zone, Lm, out) => {
    if (zone !== 'head') return;
    const ax = Math.abs(p.x);
    if (ax < 0.066 || p.z < Lm.headC.z - 0.045 || p.z > Lm.headC.z + 0.035) return;
    const k = sstep(Lm.eyeY - 0.045, Lm.eyeY + 0.02, p.y) * sstep(0.066, 0.082, ax) * (1 - sstep(Lm.eyeY + 0.025, Lm.eyeY + 0.05, p.y));
    if (k <= 0) return;
    out.set(Math.sign(p.x) * 0.028 * k, 0.05 * k * k, -0.04 * k * k);
  };
  sewBody(sub, cost, {
    skin: M.skin, hood: 1, beardS: 1, hairS: 1, tunic: 1, belt: 1, tights: icing ? M.skin : 1, glove: icing ? M.skin : 1, boot: 1,
  }, deform);
  for (const [key, { geo }] of parts) {
    switch (key) {
      case 'skin': kit.add('skin', M.skin, geo); break;
      case 'hood': kit.add('cloth', M.cloth, colorGeo(geo, mainC)); break;
      case 'beardS': kit.add('beard', M.beard, geo); break;
      case 'hairS': kit.add('hair', M.hair, geo); break;
      case 'tunic': kit.add('cloth', M.cloth, colorGeo(geo, mainC)); break;
      case 'belt': kit.add('leather', M.leather, colorGeo(geo, beltC)); break;
      case 'tights': kit.add(icing ? 'skin' : 'tights', M.tights, geo); break;
      case 'glove': if (icing) kit.add('skin', M.skin, geo); else kit.add('leather', M.leather, colorGeo(geo, gloveC)); break;
      case 'boot': kit.add('leather', M.leather, colorGeo(geo, skin.boots)); break;
    }
  }
  // šos tuniky s cípy
  const sk = skirtGeo(D, { top: beltY - 0.03, hem: L.hipL.y - 0.2, seg: lite ? 16 : 24, rows: lite ? 3 : 5, pad: 0.02, flare: 0.05, cz: L.pelvis.z + 0.01, curve: 0.9,
    hemFn: (j) => (nc ? 0 : j % 2 === 0 ? -0.055 : 0) });
  kit.add('cloth', M.cloth, colorGeo(sk.geo, mainC));
  kit.add('trim', M.trim, hemTube(sk, icing || nc ? 0.007 : 0.014, 0.006, lite ? 4 : 6));
  // manžety rukávů, lemy bot
  for (const s of [-1, 1]) {
    const sh = s > 0 ? L.shL : L.shR, el = s > 0 ? L.elL : L.elR, wr = s > 0 ? L.wrL : L.wrR;
    const cuffC = new THREE.Vector3().lerpVectors(el, wr, cuffT);
    const r = limbRadius(D, cuffC, new THREE.Vector3(1, 0, 0), ['forearm', 'hand']);
    kit.rigid('trim', M.trim, ringAround(r.c, new THREE.Vector3(1, 0, 0), (r.avg + r.max) / 2 + (nc ? 0.008 : 0.012), icing || nc ? 0.007 : 0.015, lite ? 12 : 18), s > 0 ? 'lowerarm_l' : 'lowerarm_r');
    void sh;
    const knee = s > 0 ? L.kneeL : L.kneeR, ank = s > 0 ? L.ankL : L.ankR;
    const bc = new THREE.Vector3().lerpVectors(knee, ank, (knee.y - bootTop) / (knee.y - ank.y));
    const br = limbRadius(D, bc, new THREE.Vector3(0, 1, 0), ['calf'], 0.015);
    kit.rigid('trim', M.trim, ringAround(br.c, new THREE.Vector3(0, 1, 0), (br.avg + br.max) / 2 + (nc ? 0.012 : 0.016), icing || nc ? 0.007 : 0.018, lite ? 12 : 18), s > 0 ? 'calf_l' : 'calf_r');
    if (nc) continue; // louskáček má rovné holínky bez rolniček
    // zatočená špička boty + rolnička
    const ball = s > 0 ? L.ballL : L.ballR;
    const toe = taperTube([[0, 0.012, -0.01], [0, 0.03, 0.05], [0, 0.07, 0.075], [0, 0.09, 0.055]], 0.03, 0.008, lite ? 6 : 10, lite ? 5 : 7);
    kit.rigid('leather', M.leather, colorGeo(toe, skin.boots), s > 0 ? 'ball_l' : 'ball_r', [ball.x, ball.y, ball.z + 0.06]);
    kit.rigid('gold', M.gold, bellGeo(0.75), s > 0 ? 'ball_l' : 'ball_r', [ball.x, ball.y + 0.085, ball.z + 0.115], [-0.3, 0, 0]);
  }
  // opasek: přezka, knoflíky, límec
  const bz = torsoFront(D, beltY) + 0.024;
  kit.rigid('gold', M.gold, extG([[-0.03, -0.028], [0.03, -0.028], [0.03, 0.028], [-0.03, 0.028]], 0.01, 0.003), 'pelvis', [0, beltY, bz + 0.004], [0, Math.PI / 2, 0]);
  kit.rigid('leather', M.leather, colorGeo(boxG(0.036, 0.03, 0.006), beltC), 'pelvis', [0, beltY, bz + 0.009]);
  for (const y of [L.spine2.y + 0.0, L.spine2.y + 0.09, L.spine3.y + 0.06]) {
    const z = torsoFront(D, y) + 0.013;
    kit.rigid(icing ? 'trim' : 'gold', icing ? M.trim : M.gold, new THREE.SphereGeometry(0.011, 8, 6), y > L.spine3.y ? 'spine_03' : 'spine_02', [0, y, z + 0.004]);
  }
  if (icing) {
    // cik-cak poleva na hrudi
    const pts = [];
    const y0 = L.spine3.y - 0.02;
    for (let i = 0; i <= 10; i++) {
      const x = -0.12 + i * 0.024, y = y0 + (i % 2 ? 0.02 : -0.02);
      pts.push([x, y, torsoFront(D, y, x) + 0.016]);
    }
    kit.rigid('trim', M.trim, taperTube(pts, 0.005, 0.005, lite ? 20 : 40, 3), 'spine_03');
  }
  // límec z cípů
  const nk = limbRadius(D, new THREE.Vector3(0, L.neck.y - 0.005, L.neck.z), new THREE.Vector3(0, 1, 0.15), ['neck', 'chest'], 0.012);
  if (nc) dressNutcracker(kit, skin, M, nk, beltY);
  const collarPt = new THREE.ConeGeometry(0.03, 0.08, lite ? 4 : 6);
  collarPt.rotateX(Math.PI); collarPt.scale(1, 1, 0.3);
  for (let i = 0; i < (nc ? 0 : 8); i++) {
    const a = ((i + 0.5) / 8) * TAU;
    const R = nk.avg + 0.026;
    const g = collarPt.clone();
    g.translate(0, -0.03, 0);
    g.rotateX(1.05);
    g.rotateY(a);
    kit.rigid('cloth', M.cloth, colorGeo(g, secC), 'spine_03', [nk.c.x + Math.sin(a) * R, L.neck.y - 0.012, nk.c.z + Math.cos(a) * R]);
  }
  // hlava: oči, obočí, nos, čepice
  addFace(kit, skin, { iris: IRIS[skin.id] || '#2f7a3a', brow: nc ? '#1c1c1c' : icing ? icingC : (skin.beard ? '#f2f2f2' : hairC) });
  const top = L.headTop, hz = L.headC.z - 0.008;
  if (skin.hat === 'pointy' || santa) {
    const hatC = santa ? '#c8102e' : secC;
    const cone = santa ? bentCone(0.104, 0.3, 0.17, 0.12, lite ? 10 : 16, lite ? 4 : 10) : bentCone(0.1, 0.36, 0.17, 0.05, lite ? 10 : 16, lite ? 4 : 10);
    cone.rotateY(Math.PI);
    const h = santa ? 0.3 : 0.36;
    const baseY = top - 0.045;
    kit.rigid('cloth', M.cloth, colorGeo(cone, hatC), 'Head', [0, baseY + h / 2, hz - 0.01], [-0.12, 0, 0]);
    kit.rigid('trim', icing ? M.trim : trimFurS('#ffffff'), new THREE.TorusGeometry(0.1, 0.022, lite ? 5 : 8, lite ? 14 : 22), 'Head', [0, baseY, hz - 0.004], [Math.PI / 2 - 0.12, 0, 0]);
    const tip = santa ? [0, baseY + h - 0.12 + 0.01, hz - 0.01 - 0.17 - 0.03] : [0, baseY + h - 0.05 + 0.01, hz - 0.01 - 0.17 - 0.02];
    kit.rigid('trim', trimFurS('#ffffff'), new THREE.IcosahedronGeometry(0.034, lite ? 1 : 2), 'Head', tip);
  }
  if (hood) {
    kit.rigid('trim', M.trim, new THREE.TorusGeometry(0.098, 0.016, 6, lite ? 14 : 22), 'Head', [0, L.eyeY + 0.0, L.headFront - 0.035], [0.25, 0, 0], [1, 1.2, 1]);
    for (const s of [-1, 1]) {
      const ag = antlerGeo(0.7, s);
      ag.rotateY(Math.PI);
      kit.rigid('hard', M.hard, colorGeo(ag, skin.trim), 'Head', [s * 0.055, top - 0.02, hz - 0.01], [0, -s * 0.3, 0]);
      const ear = new THREE.SphereGeometry(1, 10, 8); ear.scale(0.022, 0.05, 0.012);
      kit.rigid('cloth', M.cloth, colorGeo(ear, mainC), 'Head', [s * 0.085, top - 0.06, hz - 0.03], [0.2, 0, -s * 1.1]);
    }
  }
  if (skin.nose) {
    kit.rigid('nose', { color: skin.nose, r: 0.15, emissive: skin.nose, ei: 0.6, env: 1 }, new THREE.SphereGeometry(0.019, 14, 10), 'Head', [0, L.eyeY - 0.05, L.headFront + 0.004]);
  }
  if (skin.beard) {
    const must = new THREE.SphereGeometry(0.024, 12, 8); must.scale(1.35, 0.5, 0.6);
    for (const s of [-1, 1]) kit.rigid('beard', M.beard, must, 'Head', [s * 0.022, L.eyeY - 0.072, L.headFront - 0.012], [0, 0, -s * 0.3]);
  }
}

// Louskáček: šňůrování, šerpa, epolety, stojáček, šako s chocholem, knír, růžové tváře.
function dressNutcracker(kit, skin, M, nk, beltY) {
  const D = kit.D, L = D.L, lite = kit.lite;
  const gold = NC_GOLD;
  const boneAt = (y) => (y > L.spine3.y ? 'spine_03' : y > L.spine2.y - 0.02 ? 'spine_02' : 'spine_01');
  // zlaté šňůrování (husarské) přes hruď
  const rows = lite ? 4 : 5;
  for (let i = 0; i < rows; i++) {
    const y = L.spine2.y - 0.02 + i * ((L.spine3.y + 0.1 - (L.spine2.y - 0.02)) / (rows - 1));
    const w = 0.075 - i * 0.004;
    const pts = [];
    for (let k = 0; k <= 6; k++) {
      const x = -w + (2 * w * k) / 6;
      pts.push([x, y + (k % 3 === 0 ? 0 : 0.004), torsoFront(D, y, x) + 0.016]);
    }
    kit.rigid('gold', gold, taperTube(pts, 0.0045, 0.0045, lite ? 10 : 18, lite ? 3 : 4), boneAt(y));
    for (const s of [-1, 1]) kit.rigid('gold', gold, new THREE.TorusGeometry(0.011, 0.0035, 4, lite ? 8 : 12), boneAt(y), [s * (w + 0.008), y, torsoFront(D, y, s * w) + 0.017]);
  }
  // bílá šerpa přes rameno k boku (článkovaná, aby se ohýbala s trupem)
  {
    const A = [0.15, L.spine3.y + 0.12], B = [-0.15, beltY + 0.02];
    const n = lite ? 7 : 11;
    let prev = null;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = A[0] + (B[0] - A[0]) * t, y = A[1] + (B[1] - A[1]) * t;
      const p = [x, y, torsoFront(D, y, x) + 0.022];
      if (prev) {
        const g = taperTube([prev, p], 0.012, 0.012, 2, lite ? 4 : 6);
        g.scale(1, 1, 1);
        kit.rigid('sash', { color: '#f4f1e8', r: 0.75 }, g, boneAt((prev[1] + p[1]) / 2));
      }
      prev = p;
    }
  }
  // stojáček
  kit.rigid('gold', gold, ringAround(nk.c, new THREE.Vector3(0, 1, 0.15).normalize(), nk.avg + 0.014, 0.009, lite ? 12 : 20), 'spine_03');
  // epolety se třásněmi
  for (const s of [-1, 1]) {
    const sh = s > 0 ? L.shL : L.shR;
    const top = new THREE.CylinderGeometry(0.055, 0.06, 0.016, lite ? 10 : 16);
    const fr = new THREE.CylinderGeometry(0.062, 0.066, 0.04, lite ? 10 : 20, 1, true);
    fr.translate(0, -0.025, 0);
    const ep = mergeGeos([top, fr]);
    kit.rigid('gold', gold, ep, s > 0 ? 'clavicle_l' : 'clavicle_r', [sh.x - s * 0.01, sh.y + 0.085, sh.z + 0.0], [0, 0, -s * 0.28]);
  }
  // šako
  const top = L.headTop, hz = L.headC.z - 0.006;
  const baseY = top - 0.05, H = 0.2;
  const shakoS = { color: '#111116', r: 0.4, sheen: 0.4, sheenC: '#55555e', sheenR: 0.4 };
  kit.rigid('shako', shakoS, new THREE.CylinderGeometry(0.112, 0.1, H, lite ? 12 : 24), 'Head', [0, baseY + H / 2, hz], [-0.08, 0, 0]);
  kit.rigid('gold', gold, new THREE.TorusGeometry(0.101, 0.008, 4, lite ? 14 : 24), 'Head', [0, baseY + 0.012, hz + 0.001], [Math.PI / 2 - 0.08, 0, 0]);
  kit.rigid('gold', gold, new THREE.TorusGeometry(0.111, 0.006, 4, lite ? 14 : 24), 'Head', [0, baseY + H / 2 + (H / 2 - 0.008) * Math.cos(0.08), hz - (H / 2 - 0.008) * Math.sin(0.08)], [Math.PI / 2 - 0.08, 0, 0]);
  // štít (kšilt)
  const visor = new THREE.CylinderGeometry(0.1, 0.1, 0.006, lite ? 8 : 14, 1, false, -Math.PI / 2, Math.PI);
  visor.scale(1, 1, 0.55);
  kit.rigid('shako', shakoS, visor, 'Head', [0, baseY + 0.004, hz + 0.045], [0.25, 0, 0]);
  // zlatý štítek vpředu
  const plate = extG([[0, 0.05], [0.04, 0.03], [0.035, -0.03], [0, -0.05], [-0.035, -0.03], [-0.04, 0.03]], 0.006, 0.002);
  kit.rigid('gold', gold, plate, 'Head', [0, baseY + 0.1, hz + 0.106], [0.08, Math.PI / 2, 0]);
  // chochol (bílo-červený)
  const plume = new THREE.SphereGeometry(1, lite ? 8 : 12, lite ? 6 : 10); plume.scale(0.022, 0.06, 0.022);
  kit.rigid('plume', { color: '#f4f1ea', r: 0.9, sheen: 0.8, sheenC: '#ffffff', sheenR: 0.6 }, plume, 'Head', [0, baseY + H + 0.05, hz + 0.065], [-0.15, 0, 0]);
  const plume2 = new THREE.SphereGeometry(1, lite ? 8 : 10, lite ? 6 : 8); plume2.scale(0.016, 0.028, 0.016);
  kit.rigid('cheek', { color: '#c8102e', r: 0.7 }, plume2, 'Head', [0, baseY + H + 0.005, hz + 0.08]);
  // velký bílý knír + bradka, malované tváře
  const must = new THREE.SphereGeometry(0.03, lite ? 8 : 12, lite ? 6 : 8); must.scale(1.45, 0.55, 0.6);
  for (const s of [-1, 1]) kit.rigid('beard', M.beard, must, 'Head', [s * 0.026, L.eyeY - 0.07, L.headFront - 0.012], [0, s * 0.25, -s * 0.38]);
  const cheek = new THREE.SphereGeometry(0.017, lite ? 8 : 10, lite ? 6 : 8); cheek.scale(1, 0.75, 0.35);
  for (const s of [-1, 1]) kit.rigid('cheek', { color: '#c8102e', r: 0.7 }, cheek, 'Head', [s * 0.05, L.eyeY - 0.045, L.headFront - 0.04], [0, s * 0.5, 0]);
}

// Oči a obočí z původního modelu (skinované ke stejné kostře).
function addFace(kit, skin, o) {
  const D = kit.D;
  if (D.eyes) {
    const g = D.eyes.geo.clone().applyMatrix4(D.eyes.bind);
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'skinIndex', 'skinWeight'].includes(k)) g.deleteAttribute(k);
    kit.add('eyes', o.glow ? { color: o.glow, glow: 2.6 } : { eyeTex: true, color: '#ffffff' }, g);
  }
  if (D.brows && o.brow) {
    const g = D.brows.geo.clone().applyMatrix4(D.brows.bind);
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'skinIndex', 'skinWeight'].includes(k)) g.deleteAttribute(k);
    kit.add('brows', { browTex: true, color: o.brow }, g);
  }
}

function dressKrampus(kit, skin) {
  const D = kit.D, L = D.L, lite = kit.lite;
  const ember = skin.id === 'ember';
  const bn = !!skin.bone; // Kostěj: kostěný pancíř, ledové rohy, modrá lucerna
  const beltY = (L.pelvis.y + L.spine1.y) / 2 + 0.03;
  const M = {
    skin: { skinTex: skin.skin, wrinkle: true },
    fur: furBaseS(skin.main, [14, 14]),
    tuft: { color: skin.fur, r: 0.9, vc: true, sheen: 0.45, sheenC: hexLerp(skin.fur, '#ffffff', 0.3), sheenR: 0.6, ...(ember ? { emissive: 0xff3a00, ei: 0.45 } : {}) },
    leather: { ...leatherS('#ffffff'), vc: true },
    hard: { color: 0xffffff, r: 0.42, vc: true, nrm: 'wrinkle', ns: 0.5, rep: [10, 10] },
    metal: { color: 0xffffff, r: 0.4, mt: 0.85, env: 1, vc: true },
  };
  const scalp = (c) => (c.y > L.eyeY + 0.03) || (c.z < L.headC.z - 0.0) || (Math.abs(c.x) > 0.068 && c.y > L.eyeY - 0.09);
  const cost = (zone, c) => {
    const ax = Math.abs(c.x);
    switch (zone) {
      case 'head': return scalp(c) ? ['fur', 0.016] : ['skin', 0];
      case 'neck': return ['fur', 0.026];
      case 'chest': return ['fur', 0.03];
      case 'waist': case 'pelvis':
        if (Math.abs(c.y - beltY) < 0.035) return ['belt', 0.04];
        return ['fur', 0.032];
      case 'upperarm': return ['fur', 0.026];
      case 'forearm': return (ax - L.elL.x) / (L.wrL.x - L.elL.x) < 0.72 ? ['fur', 0.022] : ['skin', 0.003];
      case 'hand': return ['skin', 0.002];
      case 'thigh': return ['fur', 0.03];
      case 'calf': return ['fur', c.y < L.ankL.y + 0.07 ? 0.012 : 0.024];
      case 'foot': return ['hoof', 0.006];
    }
    return ['fur', 0.02];
  };
  // kozí čenich, nadočnicové oblouky, kopyta (zkrácená chodidla)
  const deform = (i, p, n, zone, Lm, out) => {
    if (zone === 'head' || zone === 'neck') {
      const front = sstep(Lm.headC.z + 0.01, Lm.headFront - 0.02, p.z);
      const sn = Math.exp(-((p.x / 0.042) ** 2) - (((p.y - (Lm.eyeY - 0.068)) / 0.045) ** 2)) * front;
      const brow = Math.exp(-(((p.y - (Lm.eyeY + 0.024)) / 0.016) ** 2)) * sstep(Lm.headC.z + 0.03, Lm.eyeZ, p.z) * (1 - sstep(0.04, 0.065, Math.abs(p.x)));
      out.set(0, -0.012 * sn, 0.07 * sn + 0.012 * brow);
    } else if (zone === 'foot') {
      const ank = p.x > 0 ? Lm.ankL : Lm.ankR;
      if (p.z > ank.z) out.z = -(p.z - ank.z) * 0.42;
      out.x = -(p.x - ank.x) * 0.15;
    }
  };
  const parts = new Map();
  const sub = { add: (key, spec, geo) => { parts.set(key, geo); return geo; }, D, lite };
  sewBody(sub, cost, { skin: M.skin, fur: 1, belt: 1, hoof: 1 }, deform);
  if (parts.has('skin')) kit.add('skin', M.skin, parts.get('skin'));
  if (parts.has('fur')) kit.add('fur', M.fur, parts.get('fur'));
  if (parts.has('belt')) kit.add('leather', M.leather, colorGeo(parts.get('belt'), skin.sec));
  if (parts.has('hoof')) kit.add('hard', M.hard, colorGeo(parts.get('hoof'), '#16110f'));
  // dlouhý chlupatý šos
  const sk = skirtGeo(D, { top: beltY - 0.03, hem: bn ? L.kneeL.y - 0.12 : L.kneeL.y + 0.06, seg: lite ? 14 : 22, rows: lite ? 3 : 5, pad: 0.035, flare: bn ? 0.08 : 0.05, cz: L.pelvis.z + 0.0, curve: 0.8, rag: bn ? 0.11 : 0.05 });
  kit.add('fur', { ...M.fur, side: true }, sk.geo);
  // srst: chomáče po celém těle (hustá hříva na ramenou)
  const pushOf = (z) => ({ head: 0.016, neck: 0.026, chest: 0.03, waist: 0.032, pelvis: 0.032, upperarm: 0.026, forearm: 0.022, thigh: 0.03, calf: 0.024 }[z] || 0.02);
  const f = (lite ? 0.32 : 1) * (bn ? 0.6 : 1);
  const T = (n) => Math.max(4, Math.round(n * f));
  const tf = { push: pushOf };
  skinTufts(kit, 'tuft', M.tuft, T(150), 11, (z, x, y) => (z === 'chest' || z === 'neck' || z === 'upperarm') && y > L.spine3.y + 0.02, { ...tf, L: [0.07, 0.12], R: [0.014, 0.022], down: 0.6, droop: 0.55 });
  skinTufts(kit, 'tuft', M.tuft, T(90), 12, (z) => z === 'chest' || z === 'waist', { ...tf, L: [0.05, 0.085], R: [0.012, 0.018], down: 1.3 });
  skinTufts(kit, 'tuft', M.tuft, T(80), 13, (z) => z === 'upperarm', { ...tf, L: [0.045, 0.08], R: [0.012, 0.018], down: 1.2 });
  skinTufts(kit, 'tuft', M.tuft, T(60), 14, (z, x) => z === 'forearm' && (Math.abs(x) - L.elL.x) / (L.wrL.x - L.elL.x) < 0.72, { ...tf, L: [0.04, 0.065], R: [0.011, 0.016], down: 1.2 });
  skinTufts(kit, 'tuft', M.tuft, T(110), 15, (z, x, y) => z === 'thigh' && y < L.hipL.y - 0.15, { ...tf, L: [0.05, 0.085], R: [0.013, 0.02], down: 1.4 });
  skinTufts(kit, 'tuft', M.tuft, T(100), 16, (z) => z === 'calf', { ...tf, L: [0.045, 0.08], R: [0.012, 0.019], down: 1.5 });
  skinTufts(kit, 'tuft', M.tuft, T(80), 17, (z, x, y, zz) => z === 'head' && (y > L.eyeY + 0.035 || zz < L.headC.z - 0.01), { ...tf, L: [0.04, 0.075], R: [0.012, 0.018], down: 0.5, droop: 0.6 });
  skinTufts(kit, 'tuft', M.tuft, T(30), 18, (z, x, y, zz) => z === 'head' && y < L.eyeY - 0.075 && zz > L.headC.z + 0.02 && Math.abs(x) < 0.04, { L: [0.06, 0.1], R: [0.008, 0.013], down: 2.5, out: 0.3, droop: 0.1 });
  // kopyta: rozštěp + chomáč nad kopytem
  for (const s of [-1, 1]) {
    const ank = s > 0 ? L.ankL : L.ankR;
    kit.rigid('hard', M.hard, colorGeo(boxG(0.008, 0.05, 0.08), '#050404'), s > 0 ? 'foot_l' : 'foot_r', [ank.x, 0.03, ank.z + 0.11]);
  }
  // pás: přezka, řetěz přes hruď, rolnička, metla na zádech
  const bz = torsoFront(D, beltY) + 0.04;
  kit.rigid('metal', M.metal, colorGeo(new THREE.TorusGeometry(0.022, 0.007, 6, 14), '#55585e'), 'pelvis', [0, beltY, bz + 0.004]);
  {
    const A = new THREE.Vector3(0.17, L.spine3.y + 0.12, 0), Bp = new THREE.Vector3(-0.16, beltY + 0.03, 0);
    const n = lite ? 9 : 13;
    const link = new THREE.TorusGeometry(0.019, 0.006, 4, lite ? 6 : 8);
    link.scale(1.5, 1, 1);
    const dir = new THREE.Vector3().subVectors(Bp, A).normalize();
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const p = new THREE.Vector3().lerpVectors(A, Bp, t);
      p.y -= Math.sin(t * Math.PI) * 0.03;
      p.z = torsoFront(D, p.y, p.x) + 0.04;
      const g = link.clone();
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir));
      if (i % 2) g.applyQuaternion(new THREE.Quaternion().setFromAxisAngle(dir, Math.PI / 2));
      kit.rigid('metal', M.metal, colorGeo(g, '#55585e'), p.y > L.spine2.y + 0.05 ? 'spine_03' : p.y > L.spine1.y + 0.03 ? 'spine_02' : 'spine_01', [p.x, p.y, p.z]);
    }
  }
  if (bn) dressBoneKrampus(kit, skin, M, beltY);
  else kit.rigid('metal', M.metal, colorGeo(bellGeo(1.6), '#e3b24a'), 'pelvis', [0.07, beltY - 0.05, torsoFront(D, beltY - 0.05, 0.07) + 0.05]);
  {
    const rnd = rng(17);
    const list = [];
    for (let i = 0; i < (lite ? 5 : 8); i++) {
      const a = rnd() * TAU, rr = rnd() * 0.015;
      const tip = [Math.cos(a) * (0.025 + rnd() * 0.04), 0.42 + rnd() * 0.08, Math.sin(a) * (0.025 + rnd() * 0.04)];
      list.push(taperTube([[Math.cos(a) * rr, 0, Math.sin(a) * rr], [tip[0] * 0.5, 0.22, tip[2] * 0.5], tip], 0.005, 0.0013, 4, 3));
    }
    const birch = mergeGeos(list);
    const bzB = torsoFront(D, L.spine2.y, 0.1, true) - 0.05;
    kit.rigid('hard', M.hard, colorGeo(birch, '#5a3a22'), 'spine_03', [0.12, L.spine1.y - 0.05, bzB], [-0.25, 0, -0.35]);
    kit.rigid('hard', M.hard, colorGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.025, 10), '#8a1a1a'), 'spine_03', [0.125, L.spine1.y - 0.01, bzB + 0.008], [-0.25, 0, -0.35]);
  }
  // hlava: rohy, kozí uši, nos, tesáky, jazyk, žhnoucí oči
  addFace(kit, skin, { glow: skin.eyes, brow: null });
  const hz = L.headC.z, top = L.headTop;
  for (const s of [-1, 1]) {
    const horn = taperTube([
      [0, 0, 0], [s * 0.035, 0.09, -0.02], [s * 0.12, 0.17, -0.07], [s * 0.21, 0.2, -0.05], [s * 0.25, 0.28, 0.005], [s * 0.23, 0.36, 0.04],
    ], 0.032, 0.002, lite ? 12 : 22, lite ? 6 : 8, 0.07);
    kit.rigid('hard', M.hard, colorGeo(horn, skin.horn), 'Head', [s * 0.05, top - 0.04, hz + 0.0]);
    const ear = new THREE.SphereGeometry(1, 10, 8); ear.scale(0.016, 0.062, 0.03);
    kit.rigid('hard', M.hard, colorGeo(ear, skin.skin), 'Head', [s * (L.headHalfW + 0.03), L.eyeY - 0.005, hz - 0.015], [0.2, 0, s * 1.15]);
    kit.rigid('hard', M.hard, colorGeo(new THREE.SphereGeometry(0.0075, 6, 4), '#100505'), 'Head', [s * 0.014, L.eyeY - 0.06, L.headFront + 0.066]);
    const fang = new THREE.ConeGeometry(0.0065, 0.03, 6); fang.rotateX(Math.PI);
    kit.rigid('hard', M.hard, colorGeo(fang, '#f0e8d4'), 'Head', [s * 0.022, L.eyeY - 0.11, L.headFront + 0.035]);
  }
  const pad = new THREE.SphereGeometry(0.028, 12, 8); pad.scale(1.15, 0.7, 0.6);
  kit.rigid('hard', M.hard, colorGeo(pad, '#' + new THREE.Color(skin.skin).multiplyScalar(0.4).getHexString()), 'Head', [0, L.eyeY - 0.055, L.headFront + 0.06]);
  const tongue = taperTube([[0, 0, 0], [0.004, -0.035, 0.03], [0.012, -0.11, 0.04], [0.016, -0.19, 0.02], [0.02, -0.24, 0.0]], 0.017, 0.009, lite ? 8 : 12, lite ? 5 : 7);
  tongue.scale(1, 1, 0.7);
  if (!bn) kit.rigid('hard', M.hard, colorGeo(tongue, '#c81c36'), 'Head', [0, L.eyeY - 0.1, L.headFront + 0.035]);
  // drápy na prstech
  for (const s of ['l', 'r']) {
    for (const fn of [...FINGERS, 'thumb']) {
      const b3 = fn === 'thumb' ? `thumb_03_${s}` : `${fn}_03_${s}`;
      const leaf = `${fn}_04_leaf_${s}`;
      if (!D.boneIndex.has(b3) || !D.boneIndex.has(leaf)) continue;
      const p0 = D.BP(b3), p1 = D.BP(leaf);
      const dir = p1.clone().sub(p0).normalize();
      const claw = new THREE.ConeGeometry(0.0065, 0.032, 6);
      claw.translate(0, 0.016, 0);
      // lehce zahnout dolů (k dlani)
      const pos = claw.attributes.position;
      for (let i = 0; i < pos.count; i++) { const t = pos.getY(i) / 0.032; pos.setZ(i, pos.getZ(i) - 0.008 * t * t); }
      claw.computeVertexNormals();
      claw.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(_Y, dir));
      kit.rigid('hard', M.hard, colorGeo(claw, '#15110e'), b3, [p1.x - dir.x * 0.006, p1.y - dir.y * 0.006, p1.z - dir.z * 0.006]);
    }
  }
}

// Kostěj: žebrový pancíř, kostěné nárameníky, obratle, ledové krystaly na rozpraskaných rozích, lucerna s modrým plamenem.
function dressBoneKrampus(kit, skin, M, beltY) {
  const D = kit.D, L = D.L, lite = kit.lite;
  const boneC = '#e4dcc6', crackC = '#6d6556';
  const iceS = { color: '#4fbfee', r: 0.12, mt: 0.1, env: 1.0, emissive: '#1a9cff', ei: 0.9 };
  const boneAt = (y) => (y > L.spine3.y ? 'spine_03' : y > L.spine2.y - 0.02 ? 'spine_02' : 'spine_01');
  // hrudní kost + žebra (přes srst, push hrudi 0.03)
  const zOf = (y, x) => torsoFront(D, y, x) + 0.042;
  const yTop = L.spine3.y + 0.12, yBot = L.spine2.y - 0.03;
  {
    const pts = [];
    for (let i = 0; i <= 5; i++) { const y = yTop + (yBot - yTop) * (i / 5); pts.push([0, y, zOf(y, 0) + 0.004]); }
    kit.rigid('hard', M.hard, colorGeo(taperTube(pts, 0.016, 0.011, lite ? 6 : 12, lite ? 5 : 7), boneC), 'spine_03');
  }
  const nR = lite ? 4 : 5;
  for (let k = 0; k < nR; k++) {
    const y0 = yTop - 0.03 - k * ((yTop - yBot) / nR);
    const w = 0.13 + k * 0.012;
    for (const s of [-1, 1]) {
      const pts = [];
      for (let j = 0; j <= 5; j++) {
        const t = j / 5;
        const x = s * (0.014 + w * t);
        const y = y0 - 0.03 * t * t - 0.01 * t;
        pts.push([x, y, zOf(y, x) - 0.012 * t * t]);
      }
      kit.rigid('hard', M.hard, colorGeo(taperTube(pts, 0.012, 0.008, lite ? 6 : 12, lite ? 4 : 6), boneC), boneAt(y0));
    }
  }
  // obratle na zádech
  for (let i = 0; i < (lite ? 5 : 8); i++) {
    const y = L.spine1.y + i * ((L.spine3.y + 0.14 - L.spine1.y) / ((lite ? 5 : 8) - 1));
    const v = new THREE.SphereGeometry(0.022, lite ? 6 : 8, lite ? 4 : 6); v.scale(1.3, 0.7, 0.9);
    kit.rigid('hard', M.hard, colorGeo(v, boneC), boneAt(y), [0, y, torsoFront(D, y, 0, true) - 0.038]);
  }
  // kostěné nárameníky s ostny
  for (const s of [-1, 1]) {
    const sh = s > 0 ? L.shL : L.shR;
    const plate = new THREE.SphereGeometry(1, lite ? 10 : 16, lite ? 6 : 10, 0, TAU, 0, Math.PI * 0.55);
    plate.scale(0.085, 0.06, 0.08);
    const parts = [colorGeo(plate, boneC)];
    for (let i = 0; i < 3; i++) {
      const sp = new THREE.ConeGeometry(0.011, 0.07 - i * 0.012, 6);
      sp.translate(0, 0.035, 0);
      sp.rotateZ(-s * (0.35 + i * 0.12));
      sp.translate(s * 0.02, 0.045, -0.035 + i * 0.035);
      parts.push(colorGeo(sp, boneC));
    }
    const crack = new THREE.TorusGeometry(0.07, 0.0025, 3, lite ? 10 : 16, Math.PI * 0.6);
    crack.rotateX(Math.PI / 2); crack.translate(0, 0.022, 0);
    parts.push(colorGeo(crack, crackC));
    kit.rigid('hard', M.hard, mergeGeos(parts), s > 0 ? 'clavicle_l' : 'clavicle_r', [sh.x - s * 0.015, sh.y + 0.06, sh.z], [0, 0, -s * 0.3]);
  }
  // lucerna s modrým plamenem na řetízku u boku
  {
    const y = beltY - 0.13, x = -0.13;
    const z = torsoFront(D, beltY - 0.05, x) + 0.09;
    const frame = [];
    const cap = new THREE.CylinderGeometry(0.018, 0.034, 0.022, 8); cap.translate(0, 0.055, 0); frame.push(cap);
    const base = new THREE.CylinderGeometry(0.032, 0.03, 0.014, 8); base.translate(0, -0.05, 0); frame.push(base);
    for (let i = 0; i < 4; i++) { const b = new THREE.CylinderGeometry(0.003, 0.003, 0.1, 4); const a = (i / 4) * TAU + 0.4; b.translate(Math.cos(a) * 0.027, 0, Math.sin(a) * 0.027); frame.push(b); }
    const ring = new THREE.TorusGeometry(0.012, 0.003, 4, 8); ring.translate(0, 0.075, 0); frame.push(ring);
    const hook = taperTube([[0, 0.085, 0], [0.005, 0.11, 0.0], [0.01, 0.125, -0.02]], 0.003, 0.003, 4, 3); frame.push(hook);
    kit.rigid('metal', M.metal, colorGeo(mergeGeos(frame), '#3c434c'), 'pelvis', [x, y, z]);
    const glass = new THREE.CylinderGeometry(0.025, 0.025, 0.085, lite ? 6 : 10);
    kit.rigid('ice', iceS, glass, 'pelvis', [x, y, z]);
    const flame = new THREE.SphereGeometry(0.014, 8, 6); flame.scale(1, 1.7, 1);
    kit.rigid('glowB', { color: '#9cf0ff', glow: 2.6 }, flame, 'pelvis', [x, y - 0.006, z]);
  }
  // ledové krystaly na rozích + praskliny
  const hornPts = (s) => [[0, 0, 0], [s * 0.035, 0.09, -0.02], [s * 0.12, 0.17, -0.07], [s * 0.21, 0.2, -0.05], [s * 0.25, 0.28, 0.005], [s * 0.23, 0.36, 0.04]];
  const hz = L.headC.z, top = L.headTop;
  const rnd = rng(77);
  for (const s of [-1, 1]) {
    const hp = hornPts(s);
    const o = [s * 0.05, top - 0.04, hz];
    const list = [];
    for (let i = 0; i < (lite ? 4 : 7); i++) {
      const seg = 2 + Math.floor(rnd() * 3);
      const t = rnd();
      const a = hp[seg], b = hp[seg + 1];
      const p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
      const c = new THREE.ConeGeometry(0.006 + rnd() * 0.004, 0.03 + rnd() * 0.03, 5);
      c.translate(0, 0.015, 0);
      c.rotateX((rnd() - 0.5) * 1.6); c.rotateZ((rnd() - 0.5) * 1.6 + s * 0.4);
      c.translate(p[0], p[1], p[2]);
      list.push(c);
    }
    kit.rigid('ice', iceS, mergeGeos(list), 'Head', o);
  }
  // řada ostrých zubů místo jazyka
  for (let i = -2; i <= 2; i++) {
    const fang = new THREE.ConeGeometry(0.005, 0.02, 5); fang.rotateX(Math.PI);
    kit.rigid('hard', M.hard, colorGeo(fang, '#f4eedc'), 'Head', [i * 0.009, L.eyeY - 0.105, L.headFront + 0.045 - Math.abs(i) * 0.004]);
  }
}

// ------------------------------------------------------------------ materiály postav
function charMat(spec, lite) {
  const D = CH;
  const key = 'ch' + (lite ? 'L' : 'S') + JSON.stringify(spec);
  let m = matCache.get(key);
  if (m) return m;
  if (spec.skinTex !== undefined) {
    // přebarvení pleťové textury na odstín skinu (poměr k průměrné barvě textury)
    const t = new THREE.Color(spec.skinTex), a = D.skinAvg;
    const c = new THREE.Color(Math.min(4, t.r / Math.max(0.02, a.r)), Math.min(4, t.g / Math.max(0.02, a.g)), Math.min(4, t.b / Math.max(0.02, a.b)));
    if (lite) m = new THREE.MeshLambertMaterial({ color: c, map: D.skinMap });
    else {
      m = new THREE.MeshStandardMaterial({ color: c, map: D.skinMap, roughness: spec.wrinkle ? 0.75 : spec.lacquer ? 0.3 : 0.62, metalness: 0 });
      if (D.skinNormal) { m.normalMap = D.skinNormal; m.normalScale = new THREE.Vector2(1, 1).multiplyScalar(spec.wrinkle ? 1.6 : 1); }
      if (spec.wrinkle) { m.roughnessMap = texRep('r:wrinkle', [6, 6]); }
    }
  } else if (spec.eyeTex) {
    const map = D.eyes && D.eyes.map;
    m = lite ? new THREE.MeshLambertMaterial({ map }) : new THREE.MeshStandardMaterial({ map, roughness: 0.25, metalness: 0 });
  } else if (spec.browTex) {
    const map = D.brows && D.brows.map;
    const p = { color: new THREE.Color(spec.color), map, alphaTest: 0.35, side: THREE.DoubleSide };
    m = lite ? new THREE.MeshLambertMaterial(p) : new THREE.MeshStandardMaterial({ ...p, roughness: 0.8, metalness: 0 });
  } else {
    m = getMat(spec, lite);
  }
  matCache.set(key, m);
  return m;
}

// ------------------------------------------------------------------ šablony a instance
const skTplCache = new Map();
function skinnedTemplate(team, skinId, lite) {
  const skin = skinOf(team, skinId);
  const t = team === 'K' ? 'K' : 'E';
  const key = `${t}:${skin.id}:${lite ? 1 : 0}`;
  let tpl = skTplCache.get(key);
  if (tpl) return tpl;
  const D = CH;
  const kit = new CharKit(D, lite);
  if (t === 'K') dressKrampus(kit, skin); else dressElf(kit, skin);

  const root = new THREE.Group();
  root.name = 'player';
  const flip = new THREE.Group();
  flip.name = 'body';
  flip.rotation.y = Math.PI; // model hledí na +Z, hra chce −Z
  root.add(flip);
  const rig = D.rig.clone(true);
  flip.add(rig);
  const bones = D.skel.bones.map((b) => rig.getObjectByName(b.name));
  const skeleton = new THREE.Skeleton(bones, D.skel.boneInverses);
  const ident = new THREE.Matrix4();
  const sphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2.4);
  let tris = 0;
  for (const [mk, p] of kit.parts) {
    const geo = mergeSkinned(p.list);
    for (const g of p.list) g.dispose();
    if (!p.spec.vc && geo.attributes.color) geo.deleteAttribute('color');
    const mesh = new THREE.SkinnedMesh(geo, charMat(p.spec, lite));
    mesh.name = 'skin:' + mk;
    mesh.bind(skeleton, ident);
    mesh.boundingSphere = sphere.clone();
    mesh.castShadow = true;
    flip.add(mesh);
    tris += geo.index.count / 3;
  }
  // uhelná bomba na zádech (dítě kosti hrudníku)
  const bomb = makeWeaponModel('bomb', 'factory', { lite }).group;
  bomb.name = 'bombBack';
  bomb.visible = false;
  const sp3 = rig.getObjectByName('spine_03');
  const bindSp3 = D.bindWorld[D.boneIndex.get('spine_03')];
  const want = new THREE.Matrix4().compose(
    new THREE.Vector3(0, D.L.spine2.y + 0.06, torsoFront(D, D.L.spine2.y + 0.06, 0, true) - (t === 'K' ? 0.11 : 0.085)),
    new THREE.Quaternion().setFromAxisAngle(_Y, Math.PI), new THREE.Vector3(1.3, 1.3, 1.3));
  new THREE.Matrix4().copy(bindSp3).invert().multiply(want).decompose(bomb.position, bomb.quaternion, bomb.scale);
  sp3.add(bomb);
  tpl = { root, tris };
  skTplCache.set(key, tpl);
  return tpl;
}

// Kde je zbraň vůči středu ramen (osy postavy: +x vpravo, +y nahoru, −z vpřed), podle typu.
const SK_HOLD = {
  long: { pos: [0.085, -0.1, -0.2], left: true },
  pistol: { pos: [0.17, -0.05, -0.45], free: true }, // pistole jen v pravé ruce
  knife: { pos: [0.2, -0.33, -0.3], free: true },
  nade: { pos: [0.22, -0.2, -0.3], free: true },
};
function skHoldFor(key) {
  if (key === 'knife') return SK_HOLD.knife;
  if (key === 'pistol' || key === 'magnum') return SK_HOLD.pistol;
  if (!key || key === 'grenade' || key === 'smoke' || key === 'flash' || key === 'bomb') return SK_HOLD.nade;
  return SK_HOLD.long;
}

// Jak daleko za úchop (osa +Z) sahá zbraň – pažba.
const rearCache = new Map();
function weaponRear(key) {
  if (rearCache.has(key)) return rearCache.get(key);
  const g = weaponTemplate(key);
  g.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(g);
  const r = Math.max(0, box.max.z);
  rearCache.set(key, r);
  return r;
}

// Rámec ruky z požadovaného směru prstů (F) a normály dlaně (N) ve světě.
function handQuat(side, F, N, out) {
  const hf = CH.handFrames[side];
  const f = _v4.copy(F).normalize();
  const n = _v5.copy(N).addScaledVector(f, -N.dot(f)).normalize();
  const s = new THREE.Vector3().crossVectors(f, n);
  _m1.makeBasis(f, n, s);
  _m2.makeBasis(hf.fing, hf.palm, hf.side).transpose();
  return out.setFromRotationMatrix(_m1.multiply(_m2));
}

// Póza ruky vůči rámci zbraně (+x vpravo, +y nahoru, −z vpřed): poloha zápěstí a natočení.
function gripPose(side, kind, leftAt, out) {
  const F = new THREE.Vector3(), N = new THREE.Vector3(), at = new THREE.Vector3();
  let a = 0.075, b = 0.042;
  if (side === 'r') {
    F.set(0, kind === 'long' ? -0.55 : -0.32, -1);
    N.set(-1, 0.05, 0);
  } else if (kind === 'pistol') {
    F.set(0.25, -0.45, -1);
    N.set(0.85, 0.45, 0.1);
    at.set(-0.012, -0.05, 0.0);
    a = 0.07; b = 0.035;
  } else {
    F.set(0.6, 0.05, -0.75);
    N.set(0.25, 1, 0.1);
    at.copy(leftAt);
    a = 0.075; b = 0.05;
  }
  handQuat(side, F, N, out.q);
  const f = F.normalize(), n = N.addScaledVector(f, -N.dot(f)).normalize();
  out.p.copy(at).addScaledVector(f, -a).addScaledVector(n, -b);
  return out;
}

// Pokrčení prstů kolem rukojeti (rotace k dlani kolem osy kolmé na prst a normálu dlaně).
function curlFingers(bones, side, curls) {
  const D = CH;
  const hq = D.BQ('hand_' + side);
  const palmW = D.handFrames[side].palm.clone().applyQuaternion(hq);
  for (const fn of [...FINGERS, 'thumb']) {
    const c = curls[fn] || curls.all || [0, 0, 0];
    for (let k = 0; k < 3; k++) {
      const name = `${fn}_0${k + 1}_${side}`;
      const bi = D.boneIndex.get(name);
      if (bi === undefined) continue;
      const bone = bones[bi];
      if (!bone.userData.rest) bone.userData.rest = bone.quaternion.clone();
      const bq = D.BQ(name);
      const child = D.boneIndex.get(`${fn}_0${k + 2}_${side}`) ?? D.boneIndex.get(`${fn}_04_leaf_${side}`);
      const dirW = child !== undefined ? new THREE.Vector3().setFromMatrixPosition(D.bindWorld[child]).sub(D.BP(name)).normalize() : new THREE.Vector3(0, 1, 0).applyQuaternion(bq);
      const pw = fn === 'thumb' ? palmW.clone().addScaledVector(D.BP('middle_01_' + side).sub(D.BP('hand_' + side)).normalize(), 0.6).normalize() : palmW;
      const axisW = new THREE.Vector3().crossVectors(dirW, pw).normalize();
      const axisL = axisW.applyQuaternion(bq.clone().invert());
      bone.quaternion.copy(bone.userData.rest).multiply(_q1.setFromAxisAngle(axisL, c[k]));
    }
  }
}
const CURL_GRIP = { all: [1.25, 1.35, 0.85], index: [0.35, 0.45, 0.3], thumb: [0.35, 0.35, 0.25] };
const CURL_SUPPORT = { all: [0.95, 0.95, 0.6], thumb: [0.25, 0.2, 0.1] };
const CURL_RELAX = { all: [0.45, 0.55, 0.35], thumb: [0.15, 0.15, 0.1] };

// natočení kosti tak, aby její vektor „from“ (svět) mířil na „to“
function aimBone(bone, from, to, w = 1) {
  if (from.lengthSq() < 1e-10 || to.lengthSq() < 1e-10) return;
  _q1.setFromUnitVectors(_v4.copy(from).normalize(), _v5.copy(to).normalize());
  bone.parent.getWorldQuaternion(_q2);
  bone.getWorldQuaternion(_q3);
  _q3.premultiply(_q1);
  const local = _q2.invert().multiply(_q3);
  if (w >= 1) bone.quaternion.copy(local); else bone.quaternion.slerp(local, w);
}
function setBoneWorldQuat(bone, q, w = 1) {
  bone.parent.getWorldQuaternion(_q2);
  const local = _q2.invert().multiply(_q3.copy(q));
  if (w >= 1) bone.quaternion.copy(local); else bone.quaternion.slerp(local, w);
}

const _A = new THREE.Vector3(), _B = new THREE.Vector3(), _C = new THREE.Vector3(), _E2 = new THREE.Vector3(), _T2 = new THREE.Vector3(), _PP = new THREE.Vector3();
// Dvoukloubová IK ve světových souřadnicích: rameno → loket → zápěstí na cíl, loket k pólu, ruka natočená na handQ.
function ikArm(up, lo, hand, target, pole, handQ, w = 1) {
  if (w <= 0.001) return;
  up.getWorldPosition(_A); lo.getWorldPosition(_B); hand.getWorldPosition(_C);
  const la = _A.distanceTo(_B), lb = _B.distanceTo(_C);
  _T2.subVectors(target, _A);
  let dist = _T2.length();
  if (dist < 1e-5) return;
  _T2.multiplyScalar(1 / dist);
  dist = Math.min(Math.max(dist, Math.abs(la - lb) + 0.01), (la + lb) * 0.999);
  const cosA = (la * la + dist * dist - lb * lb) / (2 * la * dist);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  _PP.copy(pole).addScaledVector(_T2, -pole.dot(_T2));
  if (_PP.lengthSq() < 1e-8) _PP.set(0, -1, 0);
  _PP.normalize();
  _E2.copy(_A).addScaledVector(_T2, la * cosA).addScaledVector(_PP, la * sinA);
  aimBone(up, _v1.subVectors(_B, _A), _v2.subVectors(_E2, _A), w);
  up.updateMatrixWorld(true);
  lo.getWorldPosition(_B); hand.getWorldPosition(_C);
  _v3.copy(_A).addScaledVector(_T2, dist);
  aimBone(lo, _v1.subVectors(_C, _B), _v2.subVectors(_v3, _B), w);
  lo.updateMatrixWorld(true);
  if (handQ) {
    setBoneWorldQuat(hand, handQ, w);
    // polovinu natočení zápěstí přenést do předloktí (méně zkroucená kůže)
    const ax = _v1.copy(hand.position).normalize();
    const hq = hand.quaternion;
    const d = hq.x * ax.x + hq.y * ax.y + hq.z * ax.z;
    _q1.set(ax.x * d, ax.y * d, ax.z * d, hq.w);
    if (_q1.lengthSq() > 1e-8) {
      _q1.normalize();
      _q2.identity().slerp(_q1, 0.5);
      lo.quaternion.multiply(_q2);
      hand.quaternion.premultiply(_q2.invert());
    }
    lo.updateMatrixWorld(true);
  }
}

const WORLD_X = new THREE.Vector3(1, 0, 0);
const CROUCH_BLEND = 0.78;
const SK_WEAPON_SCALE = 1.0; // realistické tělo → zbraně ve skutečné velikosti
const WORLD_Y = new THREE.Vector3(0, 1, 0);
function makeSkinnedPlayer(team, skinId, opts = {}) {
  const D = CH;
  const lite = !!opts.lite;
  const K = team === 'K';
  const tpl = skinnedTemplate(team, skinId, lite);
  const root = D.cloneFn(tpl.root);
  let skeleton = null;
  root.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    if (!skeleton) skeleton = o.skeleton;
    else o.bind(skeleton, o.bindMatrix);
  });
  const B = (n) => skeleton.bones[D.boneIndex.get(n)];
  const body = root.getObjectByName('body');
  const bomb = root.getObjectByName('bombBack');
  const bn = {
    pelvis: B('pelvis'), sp1: B('spine_01'), sp2: B('spine_02'), sp3: B('spine_03'), neck: B('neck_01'), head: B('Head'),
    upL: B('upperarm_l'), loL: B('lowerarm_l'), haL: B('hand_l'), upR: B('upperarm_r'), loR: B('lowerarm_r'), haR: B('hand_r'),
  };
  const mixer = new THREE.AnimationMixer(root);
  const acts = {};
  for (const k of Object.keys(CHAR_CLIPS)) {
    const a = mixer.clipAction(D.clips[k]);
    a.play();
    a.weight = 0;
    acts[k] = a;
  }
  const info = D.clipInfo;
  const seed = Math.random();
  const st = { phase: seed, idleOff: seed * 7.3, lastT: null, s: { speed: 0, crouch: 0, pitch: 0, dead: 0, swing: 0, time: 0 } };
  let curKey, curWrap, curWeapon = null, hold = skHoldFor(null), holdInfo = null;
  const holdPos = new THREE.Vector3();
  const gripR = { p: new THREE.Vector3(), q: new THREE.Quaternion() }, gripL = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
  const weaponLocal = new THREE.Matrix4();
  const tmpM = new THREE.Matrix4(), Wq = new THREE.Quaternion(), Wp = new THREE.Vector3(), rq = new THREE.Quaternion();
  const tgt = new THREE.Vector3(), hq = new THREE.Quaternion(), pole = new THREE.Vector3(), leftAt = new THREE.Vector3();
  const axisQ = [0, 1, 2, 3, 4].map(() => new THREE.Quaternion()), accQ = new THREE.Quaternion();

  function computeGrips() {
    const sc = SK_WEAPON_SCALE;
    holdPos.fromArray(hold.pos);
    if (curWeapon && hold === SK_HOLD.long) {
      // pažba opřená v rameni (nesmí projít trupem ani zády)
      const rear = weaponRear(curKey) * sc;
      holdPos.z = Math.min(holdPos.z, -0.03 - rear);
    }
    gripPose('r', hold === SK_HOLD.long ? 'long' : 'pistol', null, gripR);
    if (holdInfo && holdInfo.left) leftAt.set(holdInfo.left[0] * sc, holdInfo.left[1] * sc, Math.max(holdInfo.left[2] * sc, -0.26));
    else leftAt.set(0, -0.02, -0.24);
    gripPose('l', hold.left === 'pistol' || (holdInfo && holdInfo.type === 'pistol') ? 'pistol' : 'long', leftAt, gripL);
    // zbraň v ruce: weapon = hand⁻¹ · W (W = rámec zbraně)
    weaponLocal.compose(gripR.p, gripR.q, _v1.set(1, 1, 1)).invert();
    if (curWeapon) {
      const g = curWeapon.group;
      tmpM.copy(weaponLocal).multiply(_m1.makeScale(sc, sc, sc));
      tmpM.decompose(g.position, g.quaternion, g.scale);
    }
    curlFingers(skeleton.bones, 'r', CURL_GRIP);
    curlFingers(skeleton.bones, 'l', hold.free ? CURL_RELAX : CURL_SUPPORT);
  }

  function lerpW(v, anchors) {
    // vrací váhy pro kotvy (po částech lineárně)
    const w = new Array(anchors.length).fill(0);
    if (v <= anchors[0]) { w[0] = 1; return w; }
    for (let i = 1; i < anchors.length; i++) {
      if (v <= anchors[i]) { const t = (v - anchors[i - 1]) / (anchors[i] - anchors[i - 1]); w[i - 1] = 1 - t; w[i] = t; return w; }
    }
    w[anchors.length - 1] = 1;
    return w;
  }

  function animate(dt, s = {}) {
    dt = Math.max(0, Math.min(0.1, Number(dt) || 0));
    const speed = Math.max(0, Number(s.speed) || 0);
    const crouch = Math.max(0, Math.min(1, Number(s.crouch) || 0));
    const cw = crouch * CROUCH_BLEND; // animace dřepu je hlubší než herní dřep (1,2 m)
    const pitch = Math.max(-1.4, Math.min(1.4, Number(s.pitch) || 0));
    const dead = Math.max(0, Math.min(1, Number(s.dead) || 0));
    const swing = Math.max(0, Math.min(1, Number(s.swing) || 0));
    const time = Number(s.time) || 0;
    const alive = 1 - dead;
    // --- lokomoce
    const sv = speed * (dead > 0 ? 0 : 1);
    const ws = lerpW(sv, [0, 1.3, 3.6, 7.2]); // idle, walk, jog, sprint
    const wc = lerpW(sv, [0, 1.4]); // crouch idle, crouch walk
    const sumMove = ws[1] + ws[2] + ws[3];
    const strideS = sumMove > 0 ? (ws[1] * info.walk.stride + ws[2] * info.jog.stride + ws[3] * info.sprint.stride) / sumMove : info.walk.stride;
    const stride = strideS * (1 - cw) + info.cwalk.stride * cw;
    if (sv > 0.02) st.phase = (st.phase + dt * sv / Math.max(0.3, stride)) % 1;
    const loopT = (k) => (((st.phase + info[k].offset) % 1) + 1) % 1 * info[k].dur;
    const wd = sstep(0, 0.1, dead);
    const k1 = (1 - cw) * (1 - wd), k2 = cw * (1 - wd);
    acts.idle.weight = ws[0] * k1; acts.idle.time = (time + st.idleOff) % info.idle.dur;
    acts.walk.weight = ws[1] * k1; acts.walk.time = loopT('walk');
    acts.jog.weight = ws[2] * k1; acts.jog.time = loopT('jog');
    acts.sprint.weight = ws[3] * k1; acts.sprint.time = loopT('sprint');
    acts.cidle.weight = wc[0] * k2; acts.cidle.time = (time + st.idleOff) % info.cidle.dur;
    acts.cwalk.weight = wc[1] * k2; acts.cwalk.time = loopT('cwalk');
    acts.death.weight = wd; acts.death.time = Math.min(dead, 1) * (acts.death.getClip().duration - 0.001);
    mixer.update(0);
    root.updateMatrixWorld(true);

    // --- míření: trup a hlava se naklání s pohledem
    const aimW = 1 - sstep(0, 0.3, dead);
    const sw = Math.sin(swing * Math.PI);
    const pe = pitch * aimW;
    root.getWorldQuaternion(rq);
    const ax = _v3.copy(WORLD_X).applyQuaternion(rq);
    const chain = [bn.sp1, bn.sp2, bn.sp3, bn.neck, bn.head];
    const share = [0.22, 0.22, 0.26, 0.1, 0.2];
    // při běhu narovnat trup (zbraň v pohotovosti), hlavu nechat
    const upright = (ws[2] * 0.22 + ws[3] * 0.3) * (1 - cw) * aimW;
    const extra = [upright * 0.45, upright * 0.35, upright * 0.2, -upright * 0.3, -upright * 0.4];
    // dlouhá zbraň: trup natočený bokem (levé rameno vpřed), hlava hledí dopředu
    const tw = (hold === SK_HOLD.long ? -0.5 : hold === SK_HOLD.pistol ? -0.12 : 0) * aimW;
    const twist = [tw * 0.3, tw * 0.35, tw * 0.35, -tw * 0.4, -tw * 0.6];
    for (let i = 0; i < chain.length; i++) chain[i].parent.getWorldQuaternion(axisQ[i]);
    accQ.identity();
    for (let i = 0; i < chain.length; i++) {
      // přírůstek ve světě (kolem os postavy), převedený do lokálního prostoru kosti
      _q1.setFromAxisAngle(ax, pe * share[i] + extra[i]);
      _q2.setFromAxisAngle(WORLD_Y, twist[i]);
      const d = _q2.multiply(_q1);
      _q3.copy(accQ).invert().multiply(d).multiply(accQ);
      _q1.copy(axisQ[i]).invert().multiply(_q3).multiply(axisQ[i]);
      chain[i].quaternion.premultiply(_q1);
      accQ.premultiply(d);
    }
    bn.sp1.updateMatrixWorld(true);

    // --- rámec zbraně
    if (aimW > 0.001) {
      bn.upL.getWorldPosition(_v1); bn.upR.getWorldPosition(_v2);
      Wp.addVectors(_v1, _v2).multiplyScalar(0.5);
      Wq.copy(rq).multiply(_q1.setFromAxisAngle(WORLD_X, pe - 0.55 * sw * (hold.free ? 1 : 0.4)));
      _v1.set(holdPos.x, holdPos.y + 0.06 * sw, holdPos.z - 0.22 * sw).applyQuaternion(Wq);
      Wp.add(_v1);
      // pravá ruka
      tgt.copy(gripR.p).applyQuaternion(Wq).add(Wp);
      hq.copy(Wq).multiply(gripR.q);
      pole.set(0.5, -1, 0.25).applyQuaternion(Wq);
      ikArm(bn.upR, bn.loR, bn.haR, tgt, pole, hq, aimW);
      // levá ruka (dlouhé zbraně, pistole oběma rukama)
      if (!hold.free) {
        tgt.copy(gripL.p).applyQuaternion(Wq).add(Wp);
        // mimo dosah → posunout úchop po zbrani blíž k tělu
        bn.upL.getWorldPosition(_v1);
        const reach = 0.5;
        if (tgt.distanceTo(_v1) > reach) {
          _v2.set(0, 0, 1).applyQuaternion(Wq);
          for (let i = 0; i < 8 && tgt.distanceTo(_v1) > reach; i++) tgt.addScaledVector(_v2, 0.02);
        }
        hq.copy(Wq).multiply(gripL.q);
        pole.set(-0.6, -1, 0.1).applyQuaternion(Wq);
        ikArm(bn.upL, bn.loL, bn.haL, tgt, pole, hq, aimW);
      }
    }
    st.s = { speed, crouch, pitch, dead, swing, time };
  }

  const model = {
    root, body, bomb,
    arms: null, legL: null, legR: null,
    muzzle: null,
    weaponKey: null,
    skinned: true,
    tris: tpl.tris,
    setWeapon(key, wrapId = 'factory') {
      const w = wrapId || 'factory';
      if (key === curKey && w === curWrap) return;
      curKey = key; curWrap = w;
      if (curWeapon) { curWeapon.dispose(); curWeapon = null; }
      hold = skHoldFor(key);
      holdInfo = null;
      if (key) {
        curWeapon = makeWeaponModel(key, w, { lite });
        bn.haR.add(curWeapon.group);
        holdInfo = curWeapon.hold;
        model.muzzle = curWeapon.muzzle;
        model.weaponKey = key;
      } else {
        model.muzzle = null;
        model.weaponKey = null;
      }
      computeGrips();
      animate(0, st.s);
    },
    animate,
    // starší rozhraní (main.js je při existenci animate nevolá) – funkční náhrada
    setWalk(phase, amount = 1) { st.s = { ...st.s, speed: Math.max(0, Math.min(1, amount || 0)) * 5 }; },
    setCrouch(f) { st.s = { ...st.s, crouch: Math.max(0, Math.min(1, f || 0)) }; },
    setDead(f) { st.s = { ...st.s, dead: Math.max(0, Math.min(1, f || 0)) }; animate(0, st.s); },
    setIdle(time) {
      const now = performance.now() / 1000;
      const dt = st.lastT === null ? 0 : now - st.lastT;
      st.lastT = now;
      animate(dt, { ...st.s, time: time || 0 });
    },
    dispose() {
      if (curWeapon) { curWeapon.dispose(); curWeapon = null; }
      mixer.stopAllAction();
      mixer.uncacheRoot(root);
      root.removeFromParent();
      if (skeleton) skeleton.dispose(); // jen vlastní kostní textura instance; geometrie/materiály jsou sdílené
    },
  };
  computeGrips();
  // výchozí póza (náhled v šatně): klidný postoj s mířením
  animate(0, { speed: 0, crouch: 0, pitch: opts.preview ? -0.05 : 0, dead: 0, swing: 0, time: 0.6 });
  return model;
}

// ------------------------------------------------------------------ ruce v pohledu z první osoby (skinované)
const ARM_BONE = /^(upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)_/;
const vhTplCache = new Map();
function viewHandsTemplate(team, skinId, lite) {
  const skin = skinOf(team, skinId);
  const key = `${team === 'K' ? 'K' : 'E'}:${skin.id}:${lite ? 1 : 0}`;
  let tpl = vhTplCache.get(key);
  if (tpl) return tpl;
  const D = CH;
  const full = skinnedTemplate(team, skinId, lite).root;
  const isArm = D.skel.bones.map((b) => ARM_BONE.test(b.name));
  const parts = [];
  full.traverse((o) => {
    if (!o.isSkinnedMesh || o.name === 'skin:eyes' || o.name === 'skin:brows') return;
    const g = o.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, idx = g.index.array;
    const armV = new Uint8Array(si.count);
    for (let i = 0; i < si.count; i++) {
      let a = 0;
      for (let k = 0; k < 4; k++) if (isArm[si.getComponent(i, k)]) a += sw.getComponent(i, k);
      armV[i] = a > 0.6 ? 1 : 0;
    }
    const keep = [];
    for (let t = 0; t < idx.length; t += 3) if (armV[idx[t]] && armV[idx[t + 1]] && armV[idx[t + 2]]) keep.push(idx[t], idx[t + 1], idx[t + 2]);
    if (!keep.length) return;
    const ng = g.clone();
    ng.setIndex(keep);
    parts.push({ geo: ng, mat: o.material, name: o.name });
  });
  tpl = { parts };
  vhTplCache.set(key, tpl);
  return tpl;
}

function makeSkinnedViewHands(team, skinId, opts = {}) {
  const D = CH;
  const lite = !!opts.lite;
  const tpl = viewHandsTemplate(team, skinId, lite);
  const group = new THREE.Group();
  group.name = 'viewHands';
  const rig = D.rig.clone(true);
  group.add(rig);
  const bones = D.skel.bones.map((b) => rig.getObjectByName(b.name));
  const skeleton = new THREE.Skeleton(bones, D.skel.boneInverses);
  const ident = new THREE.Matrix4();
  for (const p of tpl.parts) {
    const m = new THREE.SkinnedMesh(p.geo, p.mat);
    m.name = p.name;
    m.bind(skeleton, ident);
    m.castShadow = false;
    m.receiveShadow = false;
    m.frustumCulled = false;
    group.add(m);
  }
  const B = (n) => bones[D.boneIndex.get(n)];
  const upR = B('upperarm_r'), loR = B('lowerarm_r'), haR = B('hand_r');
  const upL = B('upperarm_l'), loL = B('lowerarm_l'), haL = B('hand_l');
  // kostra natočená dopředu (−Z), ramena přesunutá tak, aby ruce pohodlně dosáhly na zbraň
  rig.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(_Y, Math.PI));
  rig.position.set(0, -1.5, 0.35);
  group.updateMatrixWorld(true);
  // Rámec zbraně = souřadnice této skupiny, když zbraň stojí v klidové poloze (úchop v počátku).
  const gripR = { p: new THREE.Vector3(), q: new THREE.Quaternion() }, gripL = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
  const handR = new THREE.Vector3(0, -0.03, 0.02), handL = new THREE.Vector3(0, -0.04, -0.25);
  gripPose('r', 'long', null, gripR);
  gripPose('l', 'long', handL, gripL);
  const tR = gripR.p.clone().add(handR);
  const tL = gripL.p.clone();
  const place = (up, wrist, offs) => {
    const want = wrist.clone().add(offs);
    up.parent.updateMatrixWorld(true);
    up.position.copy(up.parent.worldToLocal(want.applyMatrix4(group.matrixWorld)));
  };
  place(upR, tR, new THREE.Vector3(0.11, -0.2, 0.36));
  place(upL, tL, new THREE.Vector3(-0.2, -0.22, 0.34));
  group.updateMatrixWorld(true);
  // klidové hodnoty kostí: IK se každý snímek počítá od nich (žádné sčítání chyb)
  const chain = [upR, loR, haR, upL, loL, haL];
  const restQ = chain.map((b) => b.quaternion.clone());
  const shR = upR.position.clone(), shL = upL.position.clone();
  // délky paží (ve skupině) pro hlídání dosahu
  const reach = (up, lo, ha) => {
    const a = up.getWorldPosition(new THREE.Vector3()), b = lo.getWorldPosition(new THREE.Vector3()), c = ha.getWorldPosition(new THREE.Vector3());
    const s = group.getWorldScale(new THREE.Vector3()).x || 1;
    return (a.distanceTo(b) + b.distanceTo(c)) / s;
  };
  const reachR = reach(upR, loR, haR) * 0.97, reachL = reach(upL, loL, haL) * 0.97;
  // volná levá ruka: spuštěná dolů podél těla, mimo záběr
  const freeL = new THREE.Vector3(-0.3, -0.72, 0.16);
  const freeLq = new THREE.Quaternion();
  handQuat('l', new THREE.Vector3(0.1, -1, -0.15), new THREE.Vector3(1, 0, 0.1), freeLq);
  let leftOn = 1, curlL = null;

  const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
  const wT = new THREE.Vector3(), wQ = new THREE.Quaternion(), gQ = new THREE.Quaternion(), pole = new THREE.Vector3();
  const tgt = new THREE.Vector3(), sh = new THREE.Vector3(), lq = new THREE.Quaternion();
  // Posune rameno za rukou, když by cíl byl mimo dosah (trup se nakloní), aby ruka nikdy neodskočila od zbraně.
  function shoulderFor(up, rest, target, maxR) {
    up.position.copy(rest);
    up.parent.updateMatrixWorld(true);
    sh.copy(rest).applyMatrix4(up.parent.matrixWorld);
    group.worldToLocal(sh);
    const d = sh.distanceTo(target);
    if (d > maxR) {
      sh.lerp(target, (d - maxR) / d);
      group.localToWorld(sh);
      up.position.copy(up.parent.worldToLocal(sh));
    }
  }
  /**
   * Napozuje ruce na zbraň. frame = Matrix4 rámce zbraně v souřadnicích této skupiny,
   * hand = Matrix4 rámce, kde je pravá ruka (u triků s nožem se nůž hýbe sám a ruka zůstává),
   * twoHands = levá ruka drží zbraň, jinak je spuštěná dolů.
   */
  function update(frame, hand, twoHands, dt = 0) {
    leftOn += ((twoHands ? 1 : 0) - leftOn) * Math.min(1, dt > 0 ? dt * 9 : 1);
    if (leftOn < 0.002) leftOn = 0; else if (leftOn > 0.998) leftOn = 1;
    for (let i = 0; i < chain.length; i++) chain[i].quaternion.copy(restQ[i]);
    group.updateMatrixWorld(true);
    group.getWorldQuaternion(gQ);
    // pravá ruka
    (hand || frame).decompose(_p, _q, _s);
    tgt.copy(tR).applyMatrix4(hand || frame);
    shoulderFor(upR, shR, tgt, reachR);
    group.updateMatrixWorld(true);
    wT.copy(tgt).applyMatrix4(group.matrixWorld);
    wQ.copy(gQ).multiply(_q).multiply(gripR.q);
    pole.set(0.5, -1, 0.3).applyQuaternion(gQ);
    ikArm(upR, loR, haR, wT, pole, wQ, 1);
    // levá ruka: mezi úchopem na zbrani a spuštěnou polohou
    frame.decompose(_p, _q, _s);
    tgt.copy(tL).applyMatrix4(frame).lerp(freeL, 1 - leftOn);
    lq.copy(_q).multiply(gripL.q).slerp(freeLq, 1 - leftOn);
    shoulderFor(upL, shL, tgt, reachL);
    group.updateMatrixWorld(true);
    wT.copy(tgt).applyMatrix4(group.matrixWorld);
    wQ.copy(gQ).multiply(lq);
    pole.set(-0.7, -1, 0.2 + 0.4 * (1 - leftOn)).applyQuaternion(gQ);
    ikArm(upL, loL, haL, wT, pole, wQ, 1);
    const want = leftOn > 0.5 ? CURL_SUPPORT : CURL_RELAX;
    if (want !== curlL) { curlL = want; curlFingers(bones, 'l', want); }
    group.updateMatrixWorld(true);
  }
  curlFingers(bones, 'r', CURL_GRIP);
  update(_m.identity(), null, true);
  return {
    group,
    update,
    dispose() { group.removeFromParent(); skeleton.dispose(); },
  };
}

// ------------------------------------------------------------------ veřejné rozhraní
export function makePlayerModel(team, skinId = 'classic', opts = {}) {
  if (CH) {
    try { return makeSkinnedPlayer(team, skinId, opts); }
    catch (err) { console.warn('[models] skinovaná postava selhala, používám záložní:', err); }
  }
  return withLegacyAnimate(makePlayerModelLegacy(team, skinId, opts));
}

export function makeViewHands(team, skinId = 'classic', opts = {}) {
  if (CH) {
    try { return makeSkinnedViewHands(team, skinId, opts); }
    catch (err) { console.warn('[models] skinované ruce selhaly, používám záložní:', err); }
  }
  return makeViewHandsLegacy(team, skinId, opts);
}

// animate() i pro záložní postavy z tuhých dílů
function withLegacyAnimate(model) {
  let phase = 0;
  model.animate = (dt, s = {}) => {
    dt = Math.max(0, Math.min(0.1, Number(dt) || 0));
    const speed = Math.max(0, Number(s.speed) || 0);
    const dead = Math.max(0, Math.min(1, Number(s.dead) || 0));
    phase += speed * dt * 2.2;
    model.setCrouch(Math.max(0, Math.min(1, Number(s.crouch) || 0)));
    model.setIdle(Number(s.time) || 0);
    model.setWalk(phase, dead > 0 ? 0 : Math.min(1, speed / 5));
    model.setDead(dead);
    if (model.arms) {
      const sw = Math.max(0, Math.min(1, Number(s.swing) || 0));
      model.arms.rotation.x = (Number(s.pitch) || 0) - Math.sin(sw * Math.PI) * 0.8;
    }
  };
  return model;
}
