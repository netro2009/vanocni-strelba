// Všechny zvuky se syntetizují za běhu – nepotřebujeme žádné zvukové soubory.

let ctx = null;
let master = null;
let noiseBuf = null;
let volume = 0.6;
let listener = { x: 0, y: 0, z: 0, yaw: 0 };

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = volume;
  const comp = ctx.createDynamicsCompressor();
  master.connect(comp);
  comp.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

export function setVolume(v) {
  volume = v;
  if (master) master.gain.value = v;
}

export function setListener(x, y, z, yaw) {
  listener = { x, y, z, yaw };
}

// Výstupní uzel s hlasitostí a stereo podle polohy (pos = null → u hráče).
function out(pos, gain = 1) {
  const g = ctx.createGain();
  let vol = gain;
  let panVal = 0;
  if (pos) {
    const dx = pos[0] - listener.x, dy = pos[1] - listener.y, dz = pos[2] - listener.z;
    const dist = Math.hypot(dx, dy, dz);
    vol *= 1 / (1 + dist * 0.09);
    if (dist > 0.5) {
      // pravý vektor kamery = (cos yaw, 0, -sin yaw)
      const rx = Math.cos(listener.yaw), rz = -Math.sin(listener.yaw);
      panVal = Math.max(-1, Math.min(1, (dx * rx + dz * rz) / dist)) * 0.8;
    }
  }
  g.gain.value = vol;
  if (ctx.createStereoPanner) {
    const p = ctx.createStereoPanner();
    p.pan.value = panVal;
    g.connect(p);
    p.connect(master);
  } else g.connect(master);
  return g;
}

function noise(dest, t0, dur, freq, q = 1, type = 'lowpass', peak = 1, attack = 0.002) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f); f.connect(g); g.connect(dest);
  src.start(t0, Math.random() * 0.5);
  src.stop(t0 + dur + 0.05);
  return f;
}

function tone(dest, t0, dur, freq, type = 'sine', peak = 0.3, endFreq = null) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t0 + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(dest);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}

const SHOT = {
  pistol: { f: 2400, dur: 0.18, g: 0.8, low: 140 },
  magnum: { f: 1500, dur: 0.35, g: 1.0, low: 90 },
  smg: { f: 3000, dur: 0.12, g: 0.6, low: 160 },
  shotgun: { f: 1100, dur: 0.45, g: 1.1, low: 70 },
  rifle: { f: 2000, dur: 0.22, g: 0.85, low: 110 },
  sniper: { f: 1300, dur: 0.7, g: 1.2, low: 60 },
};

export function shot(weapon, pos = null) {
  if (!ctx) return;
  const s = SHOT[weapon] || SHOT.pistol;
  const t = ctx.currentTime;
  const dest = out(pos, s.g);
  noise(dest, t, s.dur, s.f, 0.7, 'lowpass', 1);
  tone(dest, t, s.dur * 0.8, s.low * 2, 'triangle', 0.5, s.low);
  // malá rolnička na konci výstřelu – vánoční podpis
  if (!pos) tone(dest, t + 0.02, 0.12, 2637 + Math.random() * 200, 'sine', 0.04);
}

export function swing(pos = null) {
  if (!ctx) return;
  const t = ctx.currentTime;
  noise(out(pos, 0.5), t, 0.15, 900, 2, 'bandpass', 0.8, 0.03);
}

export function dryFire() {
  if (!ctx) return;
  tone(out(null, 0.4), ctx.currentTime, 0.05, 900, 'square', 0.2);
}

export function reload() {
  if (!ctx) return;
  const t = ctx.currentTime;
  const d = out(null, 0.5);
  noise(d, t, 0.06, 3000, 4, 'bandpass', 0.6);
  noise(d, t + 0.35, 0.08, 2000, 4, 'bandpass', 0.7);
}

export function hit(head) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const d = out(null, 0.5);
  if (head) {
    tone(d, t, 0.35, 1760, 'sine', 0.35);
    tone(d, t, 0.35, 2637, 'sine', 0.2);
  } else tone(d, t, 0.08, 1200, 'triangle', 0.3);
}

export function killChime() {
  if (!ctx) return;
  const t = ctx.currentTime;
  const d = out(null, 0.45);
  [1568, 2093, 2637].forEach((f, i) => tone(d, t + i * 0.07, 0.4, f, 'sine', 0.25));
}

export function hurt() {
  if (!ctx) return;
  const t = ctx.currentTime;
  noise(out(null, 0.6), t, 0.2, 400, 1, 'lowpass', 0.8);
}

export function step(pos = null, vol = 0.25) {
  if (!ctx) return;
  // křupnutí sněhu
  const t = ctx.currentTime;
  noise(out(pos, vol), t, 0.12, 1800 + Math.random() * 800, 1.5, 'bandpass', 0.6, 0.01);
}

export function land() {
  if (!ctx) return;
  noise(out(null, 0.4), ctx.currentTime, 0.18, 900, 1, 'lowpass', 0.8, 0.005);
}

export function boom(pos, big = false) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const d = out(pos, big ? 2.2 : 1.4);
  noise(d, t, big ? 2.2 : 1.2, big ? 400 : 700, 0.5, 'lowpass', 1);
  tone(d, t, big ? 1.8 : 0.8, 80, 'sine', 0.9, 30);
}

export function beep(pos) {
  if (!ctx) return;
  tone(out(pos, 0.6), ctx.currentTime, 0.12, 2400, 'square', 0.15);
}

export function buy() {
  if (!ctx) return;
  const t = ctx.currentTime;
  const d = out(null, 0.4);
  tone(d, t, 0.12, 1318, 'sine', 0.3);
  tone(d, t + 0.08, 0.2, 1760, 'sine', 0.3);
}

export function bounce(pos) {
  if (!ctx) return;
  tone(out(pos, 0.4), ctx.currentTime, 0.1, 2800, 'sine', 0.15);
}

// Jingle Bells (lidová melodie) – zahraje se na začátku kola.
export function jingle() {
  if (!ctx) return;
  const t0 = ctx.currentTime + 0.05;
  const E = 659.3, G = 784, C = 523.3, D = 587.3;
  const notes = [[E, 1], [E, 1], [E, 2], [E, 1], [E, 1], [E, 2], [E, 1], [G, 1], [C, 1.5], [D, 0.5], [E, 4]];
  const beat = 0.17;
  const d = out(null, 0.35);
  let t = t0;
  for (const [f, len] of notes) {
    tone(d, t, len * beat * 1.2, f, 'triangle', 0.35);
    tone(d, t, len * beat * 1.2, f * 2, 'sine', 0.08);
    t += len * beat;
  }
  // rolničky
  for (let i = 0; i < 8; i++) noise(d, t0 + i * beat * 2, 0.08, 7000, 3, 'bandpass', 0.15);
}

export function fanfare(win) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const d = out(null, 0.4);
  const seq = win ? [784, 988, 1175, 1568] : [784, 698, 622, 523];
  seq.forEach((f, i) => tone(d, t + i * 0.12, 0.35, f, 'triangle', 0.3));
}

export function flashBang(pos) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const d = out(pos, 1.3);
  noise(d, t, 0.25, 5000, 0.7, 'highpass', 1);
  tone(d, t, 0.6, 3200, 'sine', 0.2, 1800);
}

// pískání v uších po oslnění
export function earRing(sec) {
  if (!ctx || sec <= 0.2) return;
  const t = ctx.currentTime;
  tone(out(null, 0.12), t, sec, 3800, 'sine', 0.25);
}

export function smokePop(pos) {
  if (!ctx) return;
  const t = ctx.currentTime;
  noise(out(pos, 0.9), t, 2.2, 1400, 0.4, 'bandpass', 0.6, 0.15);
}

export function sizzle(pos) {
  if (!ctx) return;
  noise(out(pos, 0.25), ctx.currentTime, 0.4, 6000, 1, 'highpass', 0.4, 0.05);
}

export function stab() {
  if (!ctx) return;
  const t = ctx.currentTime;
  const d = out(null, 0.6);
  noise(d, t, 0.12, 700, 1, 'lowpass', 0.9);
  tone(d, t, 0.4, 1175, 'sine', 0.25);
}

export function uiClick() {
  if (!ctx) return;
  tone(out(null, 0.25), ctx.currentTime, 0.05, 1800, 'sine', 0.2);
}

export function getContext() { return ctx; }
