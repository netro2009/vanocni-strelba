// Všechny zvuky se syntetizují za běhu (WebAudio) – nepotřebujeme žádné zvukové soubory.
//
// Architektura:
//   hlas (voice) → [dolní propust podle vzdálenosti] → stereo panorama → master
//                └→ send → konvoluční dozvuk (krátký „venkovní" / dlouhý „údolí") → master
//   master (hlasitost) → kompresor/limiter → měkký ořez (nikdy nepřekročí ±0.98) → výstup
//
// Sdílené zdroje (šum, impulzní odezvy, křivky zkreslení) se vytváří jen jednou při initAudio.
// Každý hlas si pamatuje své uzly a po doznění je odpojí. Vzdálené zvuky mají rozpočet hlasů.

let A = null; // aktuální zvukový stav { ctx, master, rvS, rvL, buf, voices, live, ... }
let volume = 0.6;
let listener = { x: 0, y: 0, z: 0, yaw: 0 };

const MAX_VOICES = 56; // tvrdý strop (i pro vlastní zvuky)
const REMOTE_BUDGET = 34; // nad tímto počtem se vzdálené zvuky přeskakují
const DETAIL_BUDGET = 24; // nad tímto počtem se vynechávají detaily (nábojnice, mechanika)
const SPEED_OF_SOUND = 343;

const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ------------------------------------------------------------------ sdílené buffery

function makeBuffers(c) {
  const sr = c.sampleRate;
  // bílý šum (2 s)
  const white = c.createBuffer(1, Math.floor(sr * 2), sr);
  const w = white.getChannelData(0);
  for (let i = 0; i < w.length; i++) w[i] = Math.random() * 2 - 1;
  // hnědý šum (hluboké dunění)
  const brown = c.createBuffer(1, Math.floor(sr * 3), sr);
  const b = brown.getChannelData(0);
  let last = 0, peak = 0;
  for (let i = 0; i < b.length; i++) {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    b[i] = last;
    if (Math.abs(last) > peak) peak = Math.abs(last);
  }
  for (let i = 0; i < b.length; i++) b[i] /= peak || 1;
  // řídké impulzy – praskání, úlomky, křupání sněhu
  const crackle = c.createBuffer(1, Math.floor(sr * 2), sr);
  const cr = crackle.getChannelData(0);
  for (let i = 0; i < cr.length; i++) {
    if (Math.random() < 260 / sr) {
      const amp = Math.pow(Math.random(), 2) * (Math.random() < 0.5 ? -1 : 1);
      const len = 2 + Math.floor(Math.random() * 30);
      for (let k = 0; k < len && i + k < cr.length; k++) cr[i + k] += amp * Math.exp(-k / (len * 0.3)) * (k % 2 ? -1 : 1);
    }
  }
  // husté zrnité křupání (sníh)
  const crunch = c.createBuffer(1, Math.floor(sr * 2), sr);
  const cn = crunch.getChannelData(0);
  for (let i = 0; i < cn.length; i++) {
    if (Math.random() < 1400 / sr) {
      const amp = (0.3 + Math.random() * 0.7) * (Math.random() < 0.5 ? -1 : 1);
      const len = 1 + Math.floor(Math.random() * 6);
      for (let k = 0; k < len && i + k < cn.length; k++) cn[i + k] += amp * (1 - k / len);
    }
  }
  for (let i = 0; i < cn.length; i++) cn[i] = clamp(cn[i], -1, 1);
  return { white, brown, crackle, crunch };
}

// Impulzní odezva: časné odrazy (zem, stěny) + rozptýlený doznívající ocas, který postupně tmavne.
function makeIR(c, { len, decay, early, echoes = [], damp = 0.35 }) {
  const sr = c.sampleRate;
  const n = Math.floor(sr * len);
  const ir = c.createBuffer(2, n, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const fadeIn = Math.min(1, t / 0.012);
      const env = Math.exp(-t / decay) * fadeIn;
      // jednopólová dolní propust, která se s časem zavírá (vysoké frekvence doznívají dřív)
      const a = clamp(0.85 - (t / len) * (1 - damp), 0.04, 0.95);
      lp += a * ((Math.random() * 2 - 1) - lp);
      d[i] = lp * env * 0.6;
    }
    // časné odrazy
    for (const [time, gain] of early) {
      const i0 = Math.floor((time + rnd(-0.004, 0.004) + ch * 0.0017) * sr);
      if (i0 >= 0 && i0 < n) d[i0] += gain * (Math.random() < 0.5 ? -1 : 1);
    }
    // výrazná ozvěna (rozmazaný krátký zrnitý shluk)
    for (const [time, gain, width] of echoes) {
      const i0 = Math.floor((time + ch * 0.006) * sr);
      const wN = Math.floor(width * sr);
      let e = 0;
      for (let k = 0; k < wN && i0 + k < n; k++) {
        e += 0.25 * ((Math.random() * 2 - 1) - e);
        d[i0 + k] += e * gain * Math.sin((Math.PI * k) / wN) * 2.2;
      }
    }
  }
  return ir;
}

const curveCache = new Map();
function driveCurve(k) {
  const key = Math.round(k * 10);
  if (curveCache.has(key)) return curveCache.get(key);
  const N = 1024;
  const curve = new Float32Array(N);
  const norm = Math.tanh(k);
  for (let i = 0; i < N; i++) {
    const x = (i / (N - 1)) * 2 - 1;
    curve[i] = Math.tanh(k * x) / norm;
  }
  curveCache.set(key, curve);
  return curve;
}

// Bezpečnostní měkký ořez za limiterem: vstup ±2 → výstup max ±0.98, malé signály ~lineárně.
function clipCurve() {
  const N = 2048;
  const curve = new Float32Array(N);
  const norm = Math.tanh(2);
  for (let i = 0; i < N; i++) {
    const u = (i / (N - 1)) * 2 - 1;
    curve[i] = (0.98 * Math.tanh(2 * u)) / norm;
  }
  return curve;
}

// ------------------------------------------------------------------ graf

function buildGraph(c, live) {
  const S = { ctx: c, live, voices: 0, buf: makeBuffers(c) };
  S.master = c.createGain();
  S.master.gain.value = volume;
  const comp = c.createDynamicsCompressor();
  // limiter: tiché zvuky projdou beze změny, hlasité špičky se stlačí
  const THR = -4, RATIO = 10;
  comp.threshold.value = THR;
  comp.knee.value = 4;
  comp.ratio.value = RATIO;
  comp.attack.value = 0.002;
  comp.release.value = 0.2;
  const pre = c.createGain();
  // Chrome přidává automatický make-up gain ≈ (1/plnýZisk)^0.6 – vyrovnáme ho, ať zůstanou poměry hlasitostí
  pre.gain.value = 0.5 * Math.pow(10, (0.6 * (THR - THR / RATIO)) / 20);
  const clip = c.createWaveShaper();
  clip.curve = clipCurve();
  clip.oversample = 'none';
  S.master.connect(comp);
  comp.connect(pre);
  pre.connect(clip);
  clip.connect(c.destination);
  S.comp = comp;
  S.out = clip;

  // krátký „venkovní" dozvuk: odraz od země, stěny domků, rychle doznívající ocas
  S.rvS = c.createConvolver();
  S.rvS.normalize = true;
  S.rvS.buffer = makeIR(c, {
    len: 1.4, decay: 0.28, damp: 0.3,
    early: [[0.008, 0.7], [0.019, 0.45], [0.047, 0.35], [0.083, 0.42], [0.121, 0.3], [0.167, 0.22]],
  });
  // dlouhý „údolní" dozvuk s výraznými ozvěnami (odstřelovačka, výbuchy, vzdálené rány)
  S.rvL = c.createConvolver();
  S.rvL.normalize = true;
  S.rvL.buffer = makeIR(c, {
    len: 3.4, decay: 0.75, damp: 0.12,
    early: [[0.012, 0.5], [0.06, 0.35], [0.14, 0.3]],
    echoes: [[0.32, 0.4, 0.05], [0.71, 0.26, 0.07], [1.25, 0.16, 0.1], [1.9, 0.09, 0.14]],
  });
  S.rvSIn = c.createGain();
  S.rvLIn = c.createGain();
  S.rvSIn.connect(S.rvS);
  S.rvLIn.connect(S.rvL);
  const rvSOut = c.createGain();
  rvSOut.gain.value = 2.6;
  const rvLOut = c.createGain();
  rvLOut.gain.value = 2.2;
  S.rvS.connect(rvSOut); rvSOut.connect(S.master);
  S.rvL.connect(rvLOut); rvLOut.connect(S.master);
  return S;
}

export function initAudio() {
  try {
    if (A && A.live) {
      if (A.ctx.state !== 'running' && A.ctx.state !== 'closed') A.ctx.resume().catch(() => {});
      return;
    }
    const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!AC) return;
    const c = new AC();
    A = buildGraph(c, true);
    if (c.state !== 'running') c.resume().catch(() => {});
  } catch (e) {
    A = null;
  }
}

export function setVolume(v) {
  volume = clamp(Number(v) || 0, 0, 1.5);
  if (A && A.master) A.master.gain.setTargetAtTime(volume, A.ctx.currentTime, 0.02);
}

export function setListener(x, y, z, yaw) {
  listener = { x: +x || 0, y: +y || 0, z: +z || 0, yaw: +yaw || 0 };
}

// Je kontext připraven hrát? (pozastavený kontext by zvuky nahromadil a pustil najednou)
function ready() {
  if (!A) return false;
  if (!A.live) return true; // offline render
  const st = A.ctx.state;
  if (st === 'running') return true;
  if (st === 'suspended' || st === 'interrupted') A.ctx.resume().catch(() => {});
  return false;
}

function toXYZ(pos) {
  if (!pos) return null;
  if (Array.isArray(pos) || ArrayBuffer.isView(pos)) return [+pos[0] || 0, +pos[1] || 0, +pos[2] || 0];
  if (typeof pos === 'object' && 'x' in pos) return [+pos.x || 0, +pos.y || 0, +pos.z || 0];
  return null;
}

// ------------------------------------------------------------------ hlas

/**
 * Vytvoří hlas. pos = null → u hráče (suché, uprostřed, bez zpoždění).
 * o.rolloff – útlum se vzdáleností, o.wetS / o.wetL – podíl krátkého/dlouhého dozvuku,
 * o.dur – přibližná délka (pro úklid), o.prio – true = vlastní zvuk (méně se přeskakuje).
 */
function voice(pos, gain, o = {}) {
  const c = A.ctx;
  const p = toXYZ(pos);
  const local = !p;
  if (A.voices >= MAX_VOICES) return null;
  if (!local && A.voices >= REMOTE_BUDGET) return null;
  let att = 1, pan = 0, delay = 0, dist = 0, cutoff = 20000, behind = 0;
  if (p) {
    const dx = p[0] - listener.x, dy = p[1] - listener.y, dz = p[2] - listener.z;
    dist = Math.hypot(dx, dy, dz);
    const rolloff = o.rolloff ?? 0.07;
    att = 1 / (1 + Math.max(0, dist - 1) * rolloff);
    if (dist > 0.4) {
      // pravý vektor kamery = (cos yaw, 0, -sin yaw), dopředný = (-sin yaw, 0, -cos yaw)
      const rx = Math.cos(listener.yaw), rz = -Math.sin(listener.yaw);
      const fx = -Math.sin(listener.yaw), fz = -Math.cos(listener.yaw);
      const hd = Math.hypot(dx, dz) || 1;
      pan = clamp((dx * rx + dz * rz) / hd, -1, 1) * 0.85 * clamp(hd / dist, 0, 1);
      behind = clamp(-(dx * fx + dz * fz) / hd, 0, 1);
    }
    // vzduch tlumí výšky: ~16 kHz zblízka, ~2 kHz na 60 m, min 700 Hz
    cutoff = clamp(17000 * Math.exp(-dist / 28), 700, 18000) * (1 - behind * 0.3);
    delay = dist > 8 ? Math.min(0.35, dist / SPEED_OF_SOUND) : 0;
  }
  const vol = gain * att;
  if (vol < 0.003) return null;

  const t = c.currentTime + 0.006 + delay;
  const nodes = [];
  const input = c.createGain();
  input.gain.value = 1;
  nodes.push(input);
  let tail = input;
  if (p && cutoff < 17000) {
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = cutoff;
    lp.Q.value = 0.5;
    input.connect(lp);
    tail = lp;
    nodes.push(lp);
  }
  // přímý (suchý) signál – se vzdáleností slábne rychleji než dozvuk
  const dry = c.createGain();
  dry.gain.value = vol * (p ? 1 / (1 + dist * 0.015) : 1);
  nodes.push(dry);
  tail.connect(dry);
  if (pan !== 0 && c.createStereoPanner) {
    const pn = c.createStereoPanner();
    pn.pan.value = pan;
    dry.connect(pn);
    pn.connect(A.master);
    nodes.push(pn);
  } else dry.connect(A.master);
  // dozvuk – vzdálené zvuky jsou hlavně ozvěna
  const far = p ? clamp(dist / 45, 0, 1) : 0;
  const wetAmp = Math.sqrt(att) * gain;
  const wS = (o.wetS ?? 0.25) * (1 + far * 0.6);
  const wL = (o.wetL ?? 0) + far * 0.25 * (o.wetS ?? 0.25);
  if (wS > 0.001) {
    const s = c.createGain();
    s.gain.value = wS * wetAmp;
    tail.connect(s); s.connect(A.rvSIn); nodes.push(s);
  }
  if (wL > 0.001) {
    const s = c.createGain();
    s.gain.value = wL * wetAmp;
    tail.connect(s); s.connect(A.rvLIn); nodes.push(s);
  }

  if (A.live) A.voices++; // offline render nemá úklid časovačem, proto nepočítá
  const v = { t, dest: input, nodes, dist, local, near: local || dist < 14 };
  const life = (o.dur ?? 1) + delay + 0.4;
  const S = A;
  if (S.live) {
    setTimeout(() => {
      S.voices = Math.max(0, S.voices - 1);
      for (const n of nodes) { try { n.disconnect(); } catch (e) { /* už odpojeno */ } }
    }, life * 1000);
  }
  return v;
}

// ------------------------------------------------------------------ vrstvy

// obálka: náběh att, exponenciální pokles na -60 dB za dec sekund
function env(param, t, peak, att, dec) {
  const pk = Math.max(peak, 0.0002);
  param.setValueAtTime(0, t);
  param.linearRampToValueAtTime(pk, t + att);
  param.exponentialRampToValueAtTime(pk * 0.001, t + att + dec);
  param.linearRampToValueAtTime(0, t + att + dec + 0.01);
}

/** Filtrovaný šum. o: buf, type, f, f2 (cílová frekvence), q, att, dec, peak, rate, sweep */
function nz(v, t, o) {
  const c = A.ctx;
  const src = c.createBufferSource();
  const buf = A.buf[o.buf || 'white'];
  src.buffer = buf;
  src.loop = true;
  src.playbackRate.value = o.rate || 1;
  const f = c.createBiquadFilter();
  f.type = o.type || 'lowpass';
  const top = c.sampleRate * 0.45;
  f.frequency.setValueAtTime(clamp(o.f || 1000, 10, top), t);
  if (o.f2) f.frequency.exponentialRampToValueAtTime(clamp(o.f2, 10, top), t + (o.sweep || (o.att || 0.002) + (o.dec || 0.1)));
  f.Q.value = o.q ?? 0.7;
  const g = c.createGain();
  const att = o.att ?? 0.001, dec = o.dec ?? 0.1;
  env(g.gain, t, o.peak ?? 0.5, att, dec);
  src.connect(f); f.connect(g); g.connect(o.to || v.dest);
  v.nodes.push(src, f, g);
  src.start(t, Math.random() * (buf.duration - 0.1));
  src.stop(t + att + dec + 0.05);
  return f;
}

/** Oscilátor s poklesem výšky, volitelně zkreslený (WaveShaper). */
function osc(v, t, o) {
  const c = A.ctx;
  const ob = c.createOscillator();
  ob.type = o.type || 'sine';
  const top = c.sampleRate * 0.45;
  ob.frequency.setValueAtTime(clamp(o.f0, 1, top), t);
  if (o.f1) ob.frequency.exponentialRampToValueAtTime(clamp(o.f1, 1, top), t + (o.sweep || o.dec || 0.1));
  const g = c.createGain();
  const att = o.att ?? 0.002, dec = o.dec ?? 0.1;
  env(g.gain, t, o.peak ?? 0.5, att, dec);
  let head = ob;
  v.nodes.push(ob, g);
  if (o.drive) {
    const ws = c.createWaveShaper();
    ws.curve = driveCurve(o.drive);
    ob.connect(ws);
    head = ws;
    v.nodes.push(ws);
  }
  head.connect(g);
  g.connect(o.to || v.dest);
  ob.start(t);
  ob.stop(t + att + dec + 0.05);
}

/** Kovové cvaknutí: krátký rezonanční šum + tlumený „klap". */
function click(v, t, f = 2500, peak = 0.3, body = 0.5) {
  nz(v, t, { type: 'bandpass', f, q: 4, att: 0.0005, dec: 0.018, peak });
  nz(v, t, { type: 'bandpass', f: f * 1.9, q: 6, att: 0.0005, dec: 0.01, peak: peak * 0.5 });
  if (body > 0) nz(v, t, { type: 'lowpass', f: f * 0.3, q: 1.5, att: 0.001, dec: 0.035, peak: peak * body });
}

/** Klouzavé škrábnutí kov o kov (zásobník, závěr). */
function scrape(v, t, dur, f0, f1, peak = 0.15) {
  nz(v, t, { type: 'bandpass', f: f0, f2: f1, q: 3, att: dur * 0.3, dec: dur * 0.7, peak, sweep: dur });
}

/** Zazvonění kovu (nábojnice, prázdný válec) – neharmonické parciály. */
function ping(v, t, f, peak = 0.05, dec = 0.25) {
  const parts = [[1, 1], [2.76, 0.55], [5.4, 0.3]];
  const top = A.ctx.sampleRate * 0.45;
  for (const [m, g] of parts) if (f * m < top) osc(v, t, { f0: f * m, att: 0.0008, dec: dec / Math.sqrt(m), peak: peak * g });
}

/** Nábojnice dopadající na zem: 2–3 odskoky se slábnoucí hlasitostí. */
function casing(v, t, base = 3600, peak = 0.045) {
  const f = base * rnd(0.92, 1.08);
  let tt = t, g = peak;
  const n = 2 + (Math.random() < 0.5 ? 1 : 0);
  for (let i = 0; i < n; i++) {
    ping(v, tt, f * rnd(0.98, 1.02), g, 0.16);
    tt += rnd(0.07, 0.13) * (1 - i * 0.25);
    g *= 0.5;
  }
}

// ------------------------------------------------------------------ zbraně

// crack = ostrý nadzvukový třesk, body = výbuch prachových plynů, thump = tlaková vlna (zkreslený sinus)
const GUNS = {
  pistol: {
    gain: 0.85, wetS: 0.32, wetL: 0.04, dur: 0.9,
    crack: { f: 3200, dec: 0.03, peak: 0.85 },
    snap: { f: 6500, dec: 0.008, peak: 0.45 },
    body: { f: 1900, dec: 0.13, peak: 0.6 },
    thump: { f0: 170, f1: 48, dec: 0.08, peak: 0.75, drive: 3 },
    mech(v, t, r) { click(v, t + 0.032, 3000 * r, 0.16, 0.5); if (v.local) casing(v, t + rnd(0.33, 0.42), 4100 * r, 0.04); },
  },
  magnum: {
    gain: 1.0, wetS: 0.45, wetL: 0.22, dur: 1.6,
    crack: { f: 2400, dec: 0.05, peak: 1.0 },
    snap: { f: 5200, dec: 0.012, peak: 0.55 },
    body: { f: 1150, dec: 0.3, peak: 0.85 },
    thump: { f0: 135, f1: 36, dec: 0.2, peak: 1.0, drive: 5 },
    mech(v, t, r) {
      // zvonivý dozvuk ocelového rámu + natažení kohoutu a pootočení válce
      for (const f of [1180, 1730, 2930, 4120]) osc(v, t + 0.004, { f0: f * r, att: 0.001, dec: 0.55, peak: 0.022 });
      click(v, t + 0.27, 2100 * r, 0.12, 0.8);
      click(v, t + 0.31, 3300 * r, 0.07, 0.2);
    },
  },
  smg: {
    gain: 1.0, wetS: 0.22, wetL: 0, dur: 0.5,
    crack: { f: 4300, dec: 0.016, peak: 0.7 },
    snap: { f: 7500, dec: 0.006, peak: 0.35 },
    body: { f: 2600, dec: 0.055, peak: 0.45 },
    thump: { f0: 190, f1: 70, dec: 0.04, peak: 0.5, drive: 2.5 },
    mech(v, t, r) { click(v, t + 0.022, 2200 * r, 0.1, 0.7); if (v.local && Math.random() < 0.45) casing(v, t + rnd(0.28, 0.4), 4600 * r, 0.025); },
  },
  rifle: {
    gain: 0.88, wetS: 0.3, wetL: 0.07, dur: 0.7,
    crack: { f: 2900, dec: 0.022, peak: 0.95 },
    snap: { f: 6000, dec: 0.007, peak: 0.55 },
    body: { f: 1500, dec: 0.085, peak: 0.7 },
    thump: { f0: 155, f1: 46, dec: 0.065, peak: 0.85, drive: 4 },
    mech(v, t, r) { click(v, t + 0.02, 1700 * r, 0.12, 0.9); if (v.local && Math.random() < 0.4) casing(v, t + rnd(0.3, 0.42), 3600 * r, 0.03); },
  },
  shotgun: {
    gain: 1.0, wetS: 0.5, wetL: 0.25, dur: 1.4,
    crack: { f: 2000, dec: 0.04, peak: 0.75 },
    snap: { f: 4200, dec: 0.012, peak: 0.4 },
    body: { f: 850, dec: 0.32, peak: 1.0 },
    thump: { f0: 115, f1: 32, dec: 0.22, peak: 1.1, drive: 6 },
    mech(v, t, r) {
      // pumpa: zpět (škrábnutí + klap) → vyhozená nábojnice → vpřed (klap)
      const tp = t + rnd(0.43, 0.48);
      scrape(v, tp, 0.07, 1400 * r, 2600 * r, 0.1);
      click(v, tp + 0.06, 1500 * r, 0.22, 1.1);
      if (v.local) nz(v, tp + 0.2, { type: 'bandpass', f: 700, q: 2, att: 0.001, dec: 0.05, peak: 0.08 }); // plastová nábojnice
      scrape(v, tp + 0.1, 0.06, 2400 * r, 1300 * r, 0.08);
      click(v, tp + 0.16, 1250 * r, 0.26, 1.2);
    },
  },
  sniper: {
    gain: 1.1, wetS: 0.35, wetL: 0.45, dur: 2.0,
    crack: { f: 2600, dec: 0.06, peak: 1.1 },
    snap: { f: 7000, dec: 0.01, peak: 0.8 },
    body: { f: 1000, dec: 0.42, peak: 0.95 },
    thump: { f0: 105, f1: 28, dec: 0.33, peak: 1.2, drive: 6 },
    mech(v, t, r) {
      // závěr: nahoru – vzad – (nábojnice) – vpřed – dolů
      const tb = t + rnd(0.7, 0.8);
      click(v, tb, 1900 * r, 0.14, 0.6);
      scrape(v, tb + 0.04, 0.09, 1500 * r, 3000 * r, 0.09);
      click(v, tb + 0.13, 2500 * r, 0.18, 0.7);
      if (v.local) casing(v, tb + 0.3, 3000 * r, 0.04);
      scrape(v, tb + 0.24, 0.08, 2800 * r, 1400 * r, 0.08);
      click(v, tb + 0.32, 1600 * r, 0.22, 1.0);
      click(v, tb + 0.4, 2200 * r, 0.14, 0.6);
    },
  },
};

export function shot(weapon, pos = null) {
  if (!ready()) return;
  if (weapon === 'knife') { swing(pos); return; }
  const G = GUNS[weapon] || GUNS.pistol;
  const r = rnd(0.95, 1.05); // náhodná výška
  const gv = rnd(0.9, 1.05); // náhodná hlasitost
  const v = voice(pos, G.gain * gv, { rolloff: 0.045, wetS: G.wetS, wetL: G.wetL, dur: G.dur + 0.6 });
  if (!v) return;
  const t = v.t;
  // 1) ostrý třesk – velmi rychlý náběh
  nz(v, t, { type: 'highpass', f: G.snap.f * r, q: 0.7, att: 0.0003, dec: G.snap.dec, peak: G.snap.peak });
  nz(v, t, { type: 'bandpass', f: G.crack.f * r, q: 0.6, att: 0.0005, dec: G.crack.dec, peak: G.crack.peak, rate: r });
  // 2) tělo – výbuch plynů, filtr se rychle zavírá
  nz(v, t, { type: 'lowpass', f: G.body.f * 2.2 * r, f2: G.body.f * 0.35 * r, q: 0.9, att: 0.001, dec: G.body.dec, peak: G.body.peak, sweep: G.body.dec * 0.6 });
  // 3) tlaková vlna – klesající zkreslený sinus
  osc(v, t, { f0: G.thump.f0 * r, f1: G.thump.f1 * r, att: 0.001, dec: G.thump.dec, peak: G.thump.peak, drive: G.thump.drive, sweep: G.thump.dec * 0.7 });
  // 4) mechanika (jen zblízka a když je dost volných hlasů)
  if (v.near && A.voices < DETAIL_BUDGET + (v.local ? 10 : 0)) G.mech(v, t, r);
}

// ------------------------------------------------------------------ nabíjení

// časy odpovídají délkám nabíjení v shared/constants.js
const RELOADS = {
  pistol(v, t) {
    click(v, t + 0.05, 2600, 0.12, 0.4); // tlačítko zásobníku
    scrape(v, t + 0.08, 0.14, 1800, 900, 0.1); // zásobník ven
    scrape(v, t + 0.85, 0.12, 900, 1700, 0.09); // zásobník do šachty
    click(v, t + 1.0, 1700, 0.26, 1.0); // zacvaknutí
    scrape(v, t + 1.45, 0.06, 1500, 3000, 0.08);
    click(v, t + 1.55, 2200, 0.3, 0.9); // uvolnění závěru
  },
  magnum(v, t) {
    click(v, t + 0.08, 2300, 0.14, 0.5); // otevření válce
    scrape(v, t + 0.12, 0.1, 2500, 1500, 0.07);
    for (let i = 0; i < 6; i++) ping(v, t + 0.42 + i * rnd(0.025, 0.05), rnd(3300, 4300), 0.03, 0.18); // prázdné nábojnice
    click(v, t + 1.1, 1600, 0.18, 0.9); // rychlonabíječ
    for (let i = 0; i < 6; i++) click(v, t + 1.14 + i * 0.018, rnd(2600, 3400), 0.04, 0);
    click(v, t + 1.75, 1900, 0.3, 1.1); // zaklapnutí válce
    nz(v, t + 1.79, { type: 'bandpass', f: 4200, q: 8, att: 0.001, dec: 0.25, peak: 0.04 }); // ráčna válce
  },
  smg(v, t) {
    click(v, t + 0.12, 2300, 0.14, 0.5);
    scrape(v, t + 0.15, 0.13, 1600, 800, 0.1);
    scrape(v, t + 0.95, 0.12, 800, 1600, 0.09);
    click(v, t + 1.1, 1500, 0.28, 1.0);
    scrape(v, t + 1.62, 0.08, 1200, 2600, 0.1); // napínací páka vzad
    click(v, t + 1.7, 2000, 0.2, 0.7);
    click(v, t + 1.86, 1700, 0.3, 1.0); // páka vpřed
  },
  rifle(v, t) {
    click(v, t + 0.1, 2100, 0.15, 0.6);
    scrape(v, t + 0.14, 0.16, 1500, 700, 0.11);
    nz(v, t + 0.55, { type: 'lowpass', f: 500, att: 0.002, dec: 0.08, peak: 0.12 }); // zásobník na sníh
    scrape(v, t + 1.05, 0.14, 700, 1500, 0.1);
    click(v, t + 1.22, 1300, 0.3, 1.2);
    nz(v, t + 1.35, { type: 'lowpass', f: 700, att: 0.002, dec: 0.06, peak: 0.18 }); // plácnutí dlaní
    click(v, t + 2.0, 2400, 0.32, 1.0); // uvolnění závěru
    scrape(v, t + 2.0, 0.07, 3000, 1600, 0.08);
  },
  shotgun(v, t) {
    for (let i = 0; i < 4; i++) {
      const ts = t + 0.3 + i * 0.48;
      scrape(v, ts, 0.09, 900, 1500, 0.07); // náboj do trubice
      click(v, ts + 0.09, 1150, 0.16, 1.2);
    }
    const tp = t + 2.3;
    scrape(v, tp, 0.07, 1400, 2600, 0.1);
    click(v, tp + 0.06, 1500, 0.22, 1.1);
    scrape(v, tp + 0.1, 0.06, 2400, 1300, 0.08);
    click(v, tp + 0.16, 1250, 0.26, 1.2);
  },
  sniper(v, t) {
    click(v, t + 0.15, 1900, 0.14, 0.6); // závěr nahoru
    scrape(v, t + 0.19, 0.1, 1500, 3000, 0.09);
    click(v, t + 0.3, 2500, 0.18, 0.7); // vzad
    click(v, t + 0.75, 2300, 0.12, 0.5);
    scrape(v, t + 0.78, 0.14, 1500, 800, 0.1); // zásobník ven
    scrape(v, t + 1.6, 0.14, 800, 1500, 0.09);
    click(v, t + 1.78, 1400, 0.28, 1.1); // zásobník dovnitř
    scrape(v, t + 2.6, 0.1, 2800, 1400, 0.08);
    click(v, t + 2.72, 1600, 0.24, 1.0); // vpřed
    click(v, t + 2.84, 2200, 0.16, 0.6); // dolů
  },
};

/** Nabíjení konkrétní zbraně (pos = null → vlastní hráč). Neznámý klíč → obecný zvuk. */
export function reloadFor(weaponKey, pos = null) {
  if (!ready()) return;
  const fn = RELOADS[weaponKey];
  const v = voice(pos, 2.2, { rolloff: 0.18, wetS: 0.12, dur: 3.3 });
  if (!v) return;
  if (fn) fn(v, v.t);
  else genericReload(v, v.t);
}

function genericReload(v, t) {
  click(v, t + 0.05, 2400, 0.12, 0.5);
  scrape(v, t + 0.08, 0.12, 1700, 900, 0.09);
  scrape(v, t + 0.8, 0.12, 900, 1700, 0.09);
  click(v, t + 0.95, 1600, 0.26, 1.0);
  click(v, t + 1.4, 2200, 0.28, 0.9);
}

export function reload() {
  if (!ready()) return;
  const v = voice(null, 2.2, { wetS: 0.12, dur: 1.6 });
  if (v) genericReload(v, v.t);
}

export function dryFire() {
  if (!ready()) return;
  const v = voice(null, 2.2, { wetS: 0.08, dur: 0.2 });
  if (!v) return;
  click(v, v.t, 2900 * rnd(0.96, 1.04), 0.28, 0.4); // úder kohoutu naprázdno
  click(v, v.t + 0.012, 4500, 0.06, 0);
}

// ------------------------------------------------------------------ nůž

export function swing(pos = null) {
  if (!ready()) return;
  const v = voice(pos, 1.25, { rolloff: 0.2, wetS: 0.06, dur: 0.4 });
  if (!v) return;
  const t = v.t, r = rnd(0.9, 1.1);
  // svištění vzduchu: pásmová propust se rozjede nahoru a zase spadne, hlasitost se nadme
  nz(v, t, { type: 'bandpass', f: 350 * r, f2: 2600 * r, q: 1.6, att: 0.09, dec: 0.16, peak: 0.45, sweep: 0.1 });
  nz(v, t + 0.07, { type: 'bandpass', f: 3200 * r, f2: 900 * r, q: 2.2, att: 0.03, dec: 0.12, peak: 0.18, sweep: 0.12 });
}

export function stab() {
  if (!ready()) return;
  const v = voice(null, 0.85, { wetS: 0.08, dur: 0.5 });
  if (!v) return;
  const t = v.t;
  // tupý úder do těla + mlasknutí + křupnutí cukrové hole
  nz(v, t, { type: 'lowpass', f: 420, att: 0.001, dec: 0.12, peak: 0.85 });
  osc(v, t, { f0: 140, f1: 55, att: 0.001, dec: 0.1, peak: 0.6, drive: 2 });
  nz(v, t + 0.01, { type: 'bandpass', f: 900, f2: 350, q: 3, att: 0.005, dec: 0.13, peak: 0.25 });
  nz(v, t + 0.005, { buf: 'crunch', type: 'bandpass', f: 3200, q: 0.9, att: 0.001, dec: 0.06, peak: 0.6 });
}

// ------------------------------------------------------------------ zásahy a hráč

export function hit(head) {
  if (!ready()) return;
  const v = voice(null, head ? 0.75 : 1.0, { wetS: 0.05, dur: 0.6 });
  if (!v) return;
  const t = v.t;
  if (head) {
    // kovové cinknutí helmy + rolnička
    ping(v, t, 1760, 0.3, 0.45);
    osc(v, t, { f0: 2637, att: 0.001, dec: 0.35, peak: 0.12 });
    nz(v, t, { type: 'highpass', f: 5000, att: 0.0005, dec: 0.02, peak: 0.2 });
  } else {
    // dutý zásah
    nz(v, t, { type: 'bandpass', f: 1400, q: 2, att: 0.0008, dec: 0.04, peak: 0.45 });
    osc(v, t, { f0: 1200, type: 'triangle', att: 0.001, dec: 0.07, peak: 0.18 });
  }
}

export function killChime() {
  if (!ready()) return;
  const v = voice(null, 0.7, { wetS: 0.3, dur: 1.0 });
  if (!v) return;
  [1568, 2093, 2637].forEach((f, i) => ping(v, v.t + i * 0.07, f, 0.22, 0.6));
}

export function hurt() {
  if (!ready()) return;
  const v = voice(null, 0.75, { wetS: 0.05, dur: 0.4 });
  if (!v) return;
  const t = v.t;
  nz(v, t, { type: 'lowpass', f: 380, att: 0.001, dec: 0.16, peak: 0.9 });
  osc(v, t, { f0: 95, f1: 50, att: 0.002, dec: 0.12, peak: 0.6, drive: 2 });
  nz(v, t, { type: 'bandpass', f: 1200, q: 1.5, att: 0.001, dec: 0.03, peak: 0.2 });
}

// křupnutí sněhu pod botou: zrnitý šum ve dvou fázích (pata, špička) + tupý dopad
export function step(pos = null, vol = 0.25) {
  if (!ready()) return;
  const v = voice(pos, clamp(+vol || 0.25, 0, 1.2) * 3.6, { rolloff: 0.22, wetS: 0.04, dur: 0.35 });
  if (!v) return;
  const t = v.t, r = rnd(0.85, 1.15);
  nz(v, t, { buf: 'crunch', type: 'bandpass', f: 2400 * r, q: 0.8, att: 0.012, dec: 0.07, peak: 0.55, rate: r });
  nz(v, t + rnd(0.04, 0.06), { buf: 'crunch', type: 'bandpass', f: 3400 * r, q: 0.9, att: 0.01, dec: 0.08, peak: 0.4, rate: r * 1.1 });
  nz(v, t, { type: 'lowpass', f: 260 * r, att: 0.004, dec: 0.07, peak: 0.35 });
}

export function land() {
  if (!ready()) return;
  const v = voice(null, 0.8, { wetS: 0.05, dur: 0.4 });
  if (!v) return;
  const t = v.t;
  nz(v, t, { type: 'lowpass', f: 320, att: 0.003, dec: 0.16, peak: 0.8 });
  osc(v, t, { f0: 90, f1: 45, att: 0.002, dec: 0.1, peak: 0.4 });
  nz(v, t, { buf: 'crunch', type: 'bandpass', f: 2200, q: 0.7, att: 0.008, dec: 0.15, peak: 0.6 });
}

// ------------------------------------------------------------------ granáty a bomba

export function boom(pos, big = false) {
  if (!ready()) return;
  const k = big ? 1.6 : 1;
  const v = voice(pos, big ? 1.5 : 1.15, { rolloff: big ? 0.02 : 0.035, wetS: 0.4, wetL: big ? 0.6 : 0.45, dur: big ? 4.5 : 3 });
  if (!v) return;
  const t = v.t, r = rnd(0.94, 1.06);
  // ostrý počáteční třesk
  nz(v, t, { type: 'highpass', f: 2500, att: 0.0005, dec: 0.03, peak: 0.9 });
  nz(v, t, { type: 'bandpass', f: 1600 * r, q: 0.5, att: 0.001, dec: 0.12, peak: 0.8 });
  // sub-basová tlaková vlna
  osc(v, t, { f0: 95 * r / Math.sqrt(k), f1: 26, att: 0.003, dec: 0.7 * k, peak: 1.2, drive: 4, sweep: 0.5 * k });
  osc(v, t, { f0: 55 * r, f1: 30, att: 0.01, dec: 1.0 * k, peak: 0.7 });
  // valící se dunění (hnědý šum, filtr se zavírá)
  nz(v, t, { buf: 'brown', type: 'lowpass', f: 1800, f2: 160, q: 0.7, att: 0.004, dec: 1.6 * k, peak: 1.0, sweep: 0.9 * k });
  nz(v, t, { type: 'lowpass', f: 4000, f2: 400, att: 0.002, dec: 0.5 * k, peak: 0.6, sweep: 0.4 });
  // praskání hořící směsi
  nz(v, t + 0.02, { buf: 'crackle', type: 'highpass', f: 1500, att: 0.03, dec: 0.9 * k, peak: 0.9, rate: rnd(0.9, 1.2) });
  // padající úlomky – kamínky, sníh, kousky dřeva
  if (v.near || big) {
    const n = big ? 14 : 8;
    for (let i = 0; i < n; i++) {
      const td = t + rnd(0.35, 1.6 * k);
      nz(v, td, { type: 'bandpass', f: rnd(900, 4500), q: rnd(2, 6), att: 0.0008, dec: rnd(0.02, 0.06), peak: rnd(0.05, 0.16) });
    }
    nz(v, t + 0.5, { buf: 'crunch', type: 'bandpass', f: 2600, q: 0.7, att: 0.25, dec: 1.0 * k, peak: 0.18 }); // sesypávající se sníh
  }
}

// výbuch uhelné bomby: dlouhé hluboké dunění, které se valí krajinou a pomalu doznívá
export function nukeRumble(pos) {
  if (!ready()) return;
  const v = voice(pos, 1.5, { rolloff: 0.006, wetS: 0.25, wetL: 0.75, dur: 9.5 });
  if (!v) return;
  const t = v.t;
  osc(v, t + 0.02, { f0: 44, f1: 20, att: 0.25, dec: 6.5, peak: 1.0, drive: 3, sweep: 6 });
  osc(v, t + 0.05, { f0: 70, f1: 32, att: 0.1, dec: 3.5, peak: 0.5, sweep: 3 });
  nz(v, t + 0.05, { buf: 'brown', type: 'lowpass', f: 700, f2: 80, q: 0.6, att: 0.6, dec: 7.5, peak: 1.0, sweep: 7 });
  nz(v, t + 0.4, { buf: 'brown', type: 'bandpass', f: 220, q: 0.8, att: 1.2, dec: 5.5, peak: 0.5 });
  nz(v, t + 0.3, { buf: 'crackle', type: 'bandpass', f: 900, q: 0.5, att: 0.8, dec: 4.5, peak: 0.3, rate: 0.6 });
}

export function beep(pos = null) {
  if (!ready()) return;
  const v = voice(pos, 1.1, { rolloff: 0.08, wetS: 0.12, dur: 0.3 });
  if (!v) return;
  osc(v, v.t, { f0: 2400, type: 'square', att: 0.002, dec: 0.11, peak: 0.12 });
  osc(v, v.t, { f0: 4800, att: 0.002, dec: 0.08, peak: 0.05 });
}

export function buy() {
  if (!ready()) return;
  const v = voice(null, 0.65, { wetS: 0.15, dur: 0.6 });
  if (!v) return;
  click(v, v.t, 1800, 0.15, 0.6);
  ping(v, v.t + 0.02, 1318, 0.18, 0.25);
  ping(v, v.t + 0.1, 1760, 0.2, 0.4);
}

// granát cinkne a ťukne o zem
export function bounce(pos) {
  if (!ready()) return;
  const v = voice(pos, 0.9, { rolloff: 0.12, wetS: 0.15, dur: 0.4 });
  if (!v) return;
  const t = v.t, f = rnd(2300, 3100);
  nz(v, t, { type: 'lowpass', f: 600, att: 0.001, dec: 0.05, peak: 0.35 });
  ping(v, t, f, 0.12, 0.22);
}

// Jingle Bells (lidová melodie) – zahraje se na začátku kola.
export function jingle() {
  if (!ready()) return;
  const v = voice(null, 0.65, { wetS: 0.35, dur: 3.2 });
  if (!v) return;
  const t0 = v.t + 0.05;
  const E = 659.3, G = 784, C = 523.3, D = 587.3;
  const notes = [[E, 1], [E, 1], [E, 2], [E, 1], [E, 1], [E, 2], [E, 1], [G, 1], [C, 1.5], [D, 0.5], [E, 4]];
  const beat = 0.17;
  let t = t0;
  for (const [f, len] of notes) {
    osc(v, t, { f0: f, type: 'triangle', att: 0.008, dec: len * beat * 1.4, peak: 0.35 });
    osc(v, t, { f0: f * 2, att: 0.004, dec: len * beat, peak: 0.08 });
    t += len * beat;
  }
  // rolničky
  for (let i = 0; i < 8; i++) {
    const tb = t0 + i * beat * 2;
    nz(v, tb, { type: 'bandpass', f: 7000, q: 3, att: 0.002, dec: 0.08, peak: 0.12 });
    ping(v, tb + 0.01, rnd(4200, 4800), 0.03, 0.12);
  }
}

export function fanfare(win) {
  if (!ready()) return;
  const v = voice(null, 0.7, { wetS: 0.35, dur: 1.2 });
  if (!v) return;
  const seq = win ? [784, 988, 1175, 1568] : [784, 698, 622, 523];
  seq.forEach((f, i) => {
    osc(v, v.t + i * 0.12, { f0: f, type: 'triangle', att: 0.01, dec: 0.4, peak: 0.3 });
    osc(v, v.t + i * 0.12, { f0: f * 2, att: 0.01, dec: 0.25, peak: 0.06 });
  });
}

export function flashBang(pos) {
  if (!ready()) return;
  const v = voice(pos, 1.2, { rolloff: 0.04, wetS: 0.45, wetL: 0.5, dur: 1.6 });
  if (!v) return;
  const t = v.t;
  // ostrá, vysoká rána bez velkého basu
  nz(v, t, { type: 'highpass', f: 3500, att: 0.0003, dec: 0.08, peak: 1.0 });
  nz(v, t, { type: 'bandpass', f: 2200, q: 0.6, att: 0.0005, dec: 0.2, peak: 0.7 });
  osc(v, t, { f0: 160, f1: 60, att: 0.001, dec: 0.15, peak: 0.6, drive: 3 });
  nz(v, t + 0.01, { buf: 'crackle', type: 'highpass', f: 3000, att: 0.01, dec: 0.4, peak: 0.5 });
}

// pískání v uších po oslnění (dva blízké tóny → mírné zázněje)
export function earRing(sec) {
  if (!ready()) return;
  const s = +sec || 0;
  if (s <= 0.2) return;
  const d = Math.min(s, 6);
  const v = voice(null, 0.18, { wetS: 0, dur: d + 0.2 });
  if (!v) return;
  osc(v, v.t, { f0: 3800, att: 0.02, dec: d, peak: 0.22 });
  osc(v, v.t, { f0: 3827, att: 0.02, dec: d * 0.8, peak: 0.08 });
}

export function smokePop(pos) {
  if (!ready()) return;
  const v = voice(pos, 0.9, { rolloff: 0.07, wetS: 0.3, dur: 3 });
  if (!v) return;
  const t = v.t;
  nz(v, t, { type: 'lowpass', f: 900, att: 0.001, dec: 0.08, peak: 0.6 }); // lupnutí roznětky
  click(v, t, 2000, 0.2, 0.6);
  nz(v, t + 0.05, { type: 'bandpass', f: 1800, f2: 1100, q: 0.5, att: 0.15, dec: 2.4, peak: 0.45, sweep: 2.4 }); // syčení dýmu
}

export function sizzle(pos) {
  if (!ready()) return;
  const v = voice(pos, 0.3, { rolloff: 0.1, wetS: 0.1, dur: 0.6 });
  if (!v) return;
  nz(v, v.t, { type: 'highpass', f: 5500, att: 0.04, dec: 0.4, peak: 0.4 });
  nz(v, v.t, { buf: 'crackle', type: 'highpass', f: 3000, att: 0.02, dec: 0.3, peak: 0.4 });
}

export function uiClick() {
  if (!ready()) return;
  const v = voice(null, 0.6, { wetS: 0, dur: 0.15 });
  if (!v) return;
  osc(v, v.t, { f0: 1800, att: 0.001, dec: 0.045, peak: 0.2 });
}

// Nálet: varovná siréna (stoupá a klesá) – hraje se u hráče
export function airWarn() {
  if (!ready()) return;
  const v = voice(null, 0.55, { wetS: 0.3, wetL: 0.15, dur: 2.6 });
  if (!v) return;
  for (let i = 0; i < 2; i++) {
    const t = v.t + i * 1.0;
    osc(v, t, { f0: 520, f1: 980, sweep: 0.5, type: 'sawtooth', att: 0.05, dec: 0.9, peak: 0.1 });
    osc(v, t + 0.5, { f0: 980, f1: 520, sweep: 0.45, type: 'triangle', att: 0.02, dec: 0.5, peak: 0.12 });
  }
}

// Nálet: přelet sobího spřežení – hukot větru a rolničky (pos = místo nad zemí)
export function sleighFly(pos) {
  if (!ready()) return;
  const v = voice(pos, 1.3, { rolloff: 0.03, wetS: 0.3, wetL: 0.35, dur: 2.4 });
  if (!v) return;
  const t = v.t;
  nz(v, t, { buf: 'brown', type: 'bandpass', f: 220, f2: 90, q: 0.8, att: 0.6, dec: 1.5, peak: 0.6, sweep: 2 });
  nz(v, t, { type: 'bandpass', f: 1400, f2: 500, q: 1.2, att: 0.5, dec: 1.2, peak: 0.12, sweep: 1.7 });
  for (let i = 0; i < 12; i++) {
    const tb = t + 0.15 + i * 0.13;
    nz(v, tb, { type: 'bandpass', f: 7000, q: 3, att: 0.002, dec: 0.07, peak: 0.1 });
    ping(v, tb + 0.01, rnd(4100, 4900), 0.035, 0.12);
  }
}

// Nálet: hvizd padající bomby
export function bombWhistle(pos) {
  if (!ready()) return;
  const v = voice(pos, 0.7, { rolloff: 0.05, wetS: 0.2, dur: 1.0 });
  if (!v) return;
  osc(v, v.t, { f0: 2200, f1: 700, sweep: 0.8, att: 0.05, dec: 0.75, peak: 0.07 });
}

export function getContext() { return A && A.live ? A.ctx : null; }
/** Vstup pro hudbu: za hlavní hlasitostí, sdílí kompresor se zvuky (střelba hudbu přirozeně ztiší). */
export function getMusicInput() { return A && A.live ? A.master : null; }

// ------------------------------------------------------------------ ladění / testy

/** Výstupní uzel (za limiterem) – pro AnalyserNode při ladění. */
export function getOutputNode() { return A && A.live ? A.out : null; }

/** Počet právě znějících hlasů (ladění výkonu). */
export function activeVoices() { return A ? A.voices : 0; }

/**
 * Vyrenderuje zvuky do OfflineAudioContextu (pro testy). fn se zavolá se stejným API,
 * časy začínají od 0. Vrací Promise<AudioBuffer>. Živý kontext zůstane nedotčen.
 */
export async function renderOffline(seconds, fn, sampleRate = 44100) {
  const OAC = typeof window !== 'undefined' && (window.OfflineAudioContext || window.webkitOfflineAudioContext);
  if (!OAC) return null;
  // DynamicsCompressor potřebuje chvíli na ustálení → zvuky spustíme až v čase LEAD
  const LEAD = 0.25;
  const c = new OAC(2, Math.ceil((seconds + LEAD) * sampleRate), sampleRate);
  const S = buildGraph(c, false);
  c.suspend(LEAD).then(() => {
    const saved = A;
    A = S;
    try { fn(); } finally { A = saved; }
    c.resume();
  });
  return c.startRendering();
}
