// Hudba na pozadí – každá mapa má vlastní původní znělku, syntetizovanou za běhu (žádné soubory).
// Plánovač plánuje noty kousek dopředu (lookahead), takže hudba nekolísá ani při poklesu FPS.
// Skladba má 32 taktů: A (melodie) → B (variace s arpeggiem) → A → C (zklidnění), pak znovu dokola.
import { getContext, getMusicInput } from './audio.js';

const LOOKAHEAD = 0.25; // s – jak daleko dopředu se plánuje
const FADE = 1.6;       // s – prolnutí při změně mapy
const SECTIONS = ['A', 'B', 'A', 'C'];

let M = null;
let volume = 0.4;
let tension = false;
let timer = null;
let wanted = null; // id skladby, která má hrát

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const triad = (r, q) => [r, r + (q === 'm' ? 3 : 4), r + 7];
// deterministická „náhoda“ (stejná při každém přehrání)
const hash = (n) => { let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; };

// ------------------------------------------------------------------ zvukový řetězec
function ensure() {
  const c = getContext();
  const input = getMusicInput();
  if (!c || !input) return null;
  if (M && M.ctx === c) return M;
  const bus = c.createGain();
  bus.gain.value = volume * 0.6;
  bus.connect(input);
  const dry = c.createGain();
  dry.connect(bus);
  // vlastní dozvuk (sál), aby hudba zněla měkce a nemíchala se s venkovním dozvukem střelby
  const rev = c.createConvolver();
  const sr = c.sampleRate, n = Math.floor(sr * 2.6);
  const ir = c.createBuffer(2, n, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      lp += 0.45 * ((Math.random() * 2 - 1) - lp);
      d[i] = lp * Math.exp(-i / sr / 0.75) * Math.min(1, i / (sr * 0.02));
    }
  }
  rev.buffer = ir;
  const revOut = c.createGain();
  revOut.gain.value = 0.55;
  rev.connect(revOut); revOut.connect(bus);
  const send = c.createGain();
  send.connect(rev);
  // šum pro bicí
  const nb = c.createBuffer(1, sr * 2, sr);
  const nd = nb.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  M = { ctx: c, bus, dry, send, noise: nb, songs: [] };
  return M;
}

// ------------------------------------------------------------------ nástroje
// každý nástroj: (o = výstup skladby, t = čas, f = frekvence, ...)
function envGain(c, t, a, d, peak, hold = 0) {
  const g = c.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + a);
  if (hold > 0) g.gain.setValueAtTime(peak, t + a + hold);
  g.gain.exponentialRampToValueAtTime(Math.max(1e-4, peak * 0.001), t + a + hold + d);
  return g;
}
function osc(o, t, type, f, a, d, peak, hold = 0, detune = 0, to = null) {
  const c = o.ctx;
  const s = c.createOscillator();
  s.type = type;
  s.frequency.setValueAtTime(f, t);
  if (detune) s.detune.value = detune;
  const g = envGain(c, t, a, d, peak, hold);
  s.connect(g); g.connect(to || o.out);
  s.start(t); s.stop(t + a + hold + d + 0.05);
  return s;
}
function noise(o, t, type, f, q, a, d, peak, rate = 1) {
  const c = o.ctx;
  const s = c.createBufferSource();
  s.buffer = M.noise; s.playbackRate.value = rate;
  const fl = c.createBiquadFilter();
  fl.type = type; fl.frequency.value = f; fl.Q.value = q;
  const g = envGain(c, t, a, d, peak);
  s.connect(fl); fl.connect(g); g.connect(o.out);
  s.start(t, Math.random() * 1.5); s.stop(t + a + d + 0.05);
}
function lowpass(o, t, f, f2, dur, q = 0.7) {
  const fl = o.ctx.createBiquadFilter();
  fl.type = 'lowpass'; fl.Q.value = q;
  fl.frequency.setValueAtTime(f, t);
  if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
  fl.connect(o.out);
  return fl;
}

const I = {
  bell(o, t, f, v = 0.2, d = 1.3) {
    osc(o, t, 'sine', f, 0.002, d, v);
    osc(o, t, 'sine', f * 2.76, 0.002, d * 0.35, v * 0.3);
    osc(o, t, 'sine', f * 5.4, 0.001, d * 0.15, v * 0.1);
  },
  musicbox(o, t, f, v = 0.12) {
    osc(o, t, 'sine', f, 0.002, 0.8, v);
    osc(o, t, 'sine', f * 3, 0.001, 0.22, v * 0.25);
    osc(o, t, 'triangle', f * 2, 0.001, 0.12, v * 0.15);
  },
  celesta(o, t, f, v = 0.18) {
    osc(o, t, 'sine', f, 0.004, 1.8, v);
    osc(o, t, 'sine', f * 2, 0.003, 0.6, v * 0.3);
    osc(o, t, 'triangle', f, 0.002, 0.35, v * 0.25);
  },
  pluck(o, t, f, v = 0.12, dec = 0.35, bright = 2600) {
    const fl = lowpass(o, t, bright, 280, dec);
    osc(o, t, 'sawtooth', f, 0.003, dec, v, 0, 0, fl);
  },
  oud(o, t, f, v = 0.16, dec = 0.7) {
    const c = o.ctx;
    const fl = lowpass(o, t, 2400, 500, dec, 2);
    for (const [type, k, det] of [['sawtooth', 1, 0], ['square', 0.4, 6]]) {
      const s = c.createOscillator();
      s.type = type;
      s.frequency.setValueAtTime(f * 1.035, t);
      s.frequency.exponentialRampToValueAtTime(f, t + 0.035); // trsnutí – výška se usadí
      s.detune.value = det;
      const g = envGain(c, t, 0.002, dec, v * k);
      s.connect(g); g.connect(fl);
      s.start(t); s.stop(t + dec + 0.1);
    }
  },
  lead(o, t, f, dur, v = 0.07) {
    const fl = lowpass(o, t, 2400, 1400, dur);
    osc(o, t, 'square', f, 0.01, 0.12, v, Math.max(0, dur - 0.05), 0, fl);
    osc(o, t, 'sawtooth', f, 0.01, 0.12, v * 0.5, Math.max(0, dur - 0.05), 8, fl);
  },
  pad(o, t, freqs, dur, v = 0.035, cut = 900) {
    const fl = lowpass(o, t, cut, null, dur);
    for (const f of freqs) {
      for (const det of [-8, 8]) {
        const s = osc(o, t, 'sawtooth', f, 0.5, 0.9, v, Math.max(0, dur - 0.4), det, fl);
        void s;
      }
    }
  },
  bass(o, t, f, dur, v = 0.22) {
    const fl = lowpass(o, t, 700, 300, dur);
    osc(o, t, 'triangle', f, 0.006, 0.25, v, Math.max(0, dur - 0.2), 0, fl);
    osc(o, t, 'sine', f, 0.006, 0.25, v * 0.8, Math.max(0, dur - 0.2), 0, fl);
  },
  kick(o, t, v = 0.5) {
    const c = o.ctx;
    const s = c.createOscillator();
    s.frequency.setValueAtTime(130, t);
    s.frequency.exponentialRampToValueAtTime(42, t + 0.18);
    const g = envGain(c, t, 0.002, 0.28, v);
    s.connect(g); g.connect(o.out);
    s.start(t); s.stop(t + 0.35);
  },
  brush(o, t, v = 0.08) { noise(o, t, 'bandpass', 2400, 0.6, 0.004, 0.16, v); },
  hat(o, t, v = 0.04) { noise(o, t, 'highpass', 8000, 0.7, 0.001, 0.045, v); },
  sleigh(o, t, v = 0.05) {
    for (let i = 0; i < 3; i++) noise(o, t + i * 0.018, 'bandpass', 7200 + i * 900, 4, 0.001, 0.06, v * (1 - i * 0.25));
  },
  clap(o, t, v = 0.09) { for (let i = 0; i < 3; i++) noise(o, t + i * 0.011, 'bandpass', 1300, 1.2, 0.001, i === 2 ? 0.12 : 0.02, v); },
  tick(o, t, v = 0.06) {
    osc(o, t, 'sine', 1900, 0.001, 0.03, v);
    noise(o, t, 'bandpass', 3500, 3, 0.001, 0.02, v * 0.6);
  },
  anvil(o, t, v = 0.07) {
    for (const [f, k, d] of [[1250, 1, 0.5], [1830, 0.6, 0.35], [2710, 0.4, 0.25], [3920, 0.25, 0.15]]) osc(o, t, 'sine', f, 0.001, d, v * k);
  },
  doum(o, t, v = 0.32) {
    const c = o.ctx;
    const s = c.createOscillator();
    s.frequency.setValueAtTime(120, t);
    s.frequency.exponentialRampToValueAtTime(72, t + 0.12);
    const g = envGain(c, t, 0.002, 0.32, v);
    s.connect(g); g.connect(o.out);
    s.start(t); s.stop(t + 0.4);
    noise(o, t, 'lowpass', 600, 0.7, 0.001, 0.05, v * 0.25);
  },
  tek(o, t, v = 0.1) {
    noise(o, t, 'highpass', 3200, 0.8, 0.001, 0.06, v);
    osc(o, t, 'sine', 620, 0.001, 0.04, v * 0.4);
  },
  zil(o, t, v = 0.05) {
    for (const [f, k] of [[3150, 1], [4720, 0.6], [6380, 0.35]]) osc(o, t, 'sine', f, 0.001, 1.4, v * k);
  },
};

// ------------------------------------------------------------------ skladby
// melodie: pro každý takt seznam [krok (šestnáctiny), půltóny od základu melodie, délka v krocích]
const SONGS = {
  // Zasněžená vesnice – veselá sváteční písnička: zvonkohra, rolničky, pizzicato akordy
  vesnice: {
    name: 'Rolničky nad náměstím', bpm: 112, root: 55, mel: 67, level: 1.0, rev: 0.35,
    chords: [[0, 'M'], [9, 'm'], [5, 'M'], [7, 'M'], [0, 'M'], [11, 'm'], [5, 'M'], [7, 'M']],
    melody: [
      [[0, 7, 4], [4, 4, 2], [6, 7, 2], [8, 12, 4], [12, 11, 2], [14, 9, 2]],
      [[0, 7, 6], [6, 4, 2], [8, 2, 4], [12, 4, 4]],
      [[0, 5, 2], [2, 4, 2], [4, 5, 2], [6, 9, 2], [8, 12, 6], [14, 9, 2]],
      [[0, 7, 4], [4, 9, 2], [6, 7, 2], [8, 2, 8]],
      [[0, 7, 4], [4, 4, 2], [6, 7, 2], [8, 12, 4], [12, 14, 2], [14, 12, 2]],
      [[0, 11, 6], [6, 7, 2], [8, 11, 2], [10, 9, 2], [12, 7, 4]],
      [[0, 5, 2], [2, 7, 2], [4, 9, 2], [6, 12, 2], [8, 9, 4], [12, 5, 4]],
      [[0, 7, 6], [6, 9, 2], [8, 7, 8]],
    ],
    step(o, t, s) {
      const ch = triad(...this.chords[s.bar8]).map((x) => x + this.root);
      if (s.k === 0) I.pad(o, t, ch.map((m) => mtof(m + 12)), s.bar, s.sec === 'C' ? 0.03 : 0.022);
      if (s.sec !== 'C') {
        if (s.k === 0 || s.k === 8) I.bass(o, t, mtof(this.root - 12 + this.chords[s.bar8][0] + (s.k === 8 ? 7 : 0)), s.st * 6);
        if (s.k % 4 === 2) for (const m of ch) I.pluck(o, t, mtof(m + 12), 0.045, 0.22, 2200);
        if (s.k % 2 === 0) I.sleigh(o, t, s.k % 4 === 0 ? 0.05 : 0.03);
        if (s.k === 0 || s.k === 8) I.kick(o, t, 0.35);
        if (s.k === 4 || s.k === 12) I.brush(o, t, 0.07);
      } else if (s.k === 0) I.sleigh(o, t, 0.04);
      if (s.sec === 'A' || s.sec === 'C') {
        for (const [k, n, len] of this.melody[s.bar8]) {
          if (k !== s.k || (s.sec === 'C' && k % 4)) continue;
          I.bell(o, t, mtof(this.mel + 12 + n), s.sec === 'C' ? 0.12 : 0.16, 0.6 + len * s.st);
          if (s.sec === 'A') I.pluck(o, t, mtof(this.mel + n), 0.05, 0.25, 3200);
        }
      } else if (s.k % 2 === 0) {
        const arp = [0, 1, 2, 1, 0, 1, 2, 3];
        const i = arp[(s.k / 2) % 8];
        I.bell(o, t, mtof(ch[i % 3] + 24 + (i === 3 ? 12 : 0)), 0.1, 0.5);
      }
    },
  },
  // Santova dílna – rušná mechanická polka: hrací skříňka, tikání hodin, kovadlinka, tleskání
  dilna: {
    name: 'Ozubená kolečka', bpm: 128, root: 50, mel: 62, level: 2.8, rev: 0.25,
    chords: [[0, 'm'], [5, 'M'], [0, 'm'], [-2, 'M'], [0, 'm'], [5, 'M'], [-4, 'M'], [-2, 'M']],
    melody: [
      [[0, 12, 2], [2, 10, 2], [4, 12, 2], [6, 14, 2], [8, 15, 4], [12, 14, 2], [14, 12, 2]],
      [[0, 14, 4], [4, 11, 2], [6, 14, 2], [8, 17, 4], [12, 14, 4]],
      [[0, 12, 2], [2, 10, 2], [4, 12, 2], [6, 14, 2], [8, 15, 2], [10, 17, 2], [12, 19, 4]],
      [[0, 19, 2], [2, 17, 2], [4, 16, 4], [8, 12, 8]],
      [[0, 12, 2], [2, 10, 2], [4, 12, 2], [6, 14, 2], [8, 15, 4], [12, 14, 2], [14, 12, 2]],
      [[0, 14, 4], [4, 17, 4], [8, 19, 2], [10, 17, 2], [12, 14, 4]],
      [[0, 15, 4], [4, 12, 2], [6, 15, 2], [8, 20, 4], [12, 19, 4]],
      [[0, 19, 2], [2, 17, 2], [4, 16, 2], [6, 14, 2], [8, 12, 8]],
    ],
    step(o, t, s) {
      const [r, q] = this.chords[s.bar8];
      const ch = triad(r, q).map((x) => x + this.root);
      // hrací skříňka: šestnáctinové ostinato z tónů akordu
      const pat = [0, 1, 2, 1, 0, 2, 1, 2, 0, 1, 2, 1, 3, 2, 1, 2];
      const pi = pat[s.k];
      if (s.sec !== 'A' || s.k % 2 === 0) I.musicbox(o, t, mtof(ch[pi % 3] + 24 + (pi === 3 ? 12 : 0)), s.sec === 'C' ? 0.09 : 0.06);
      if (s.k === 0) I.pad(o, t, ch.map((m) => mtof(m + 12)), s.bar, 0.016, 700);
      if (s.sec !== 'C') {
        if (s.k % 2 === 0) I.pluck(o, t, mtof(this.root - 12 + r + (s.k % 4 === 2 ? 12 : 0)), 0.16, 0.18, 900);
        if (s.k % 4 === 0) I.kick(o, t, 0.32);
        if (s.k === 4 || s.k === 12) I.clap(o, t, 0.08);
        if (s.k % 4 === 2) I.tick(o, t, 0.05);
        if (s.k === 14 && s.bar8 % 2 === 1) I.anvil(o, t, 0.06);
      } else if (s.k % 4 === 0) I.tick(o, t, 0.045);
      if (s.sec === 'A') {
        for (const [k, n, len] of this.melody[s.bar8]) if (k === s.k) I.lead(o, t, mtof(this.mel + n), len * s.st * 0.9, 0.05);
      } else if (s.sec === 'B') {
        for (const [k, n] of this.melody[s.bar8]) if (k === s.k) I.musicbox(o, t, mtof(this.mel + 12 + n), 0.11);
        if (s.k === 6 || s.k === 14) I.anvil(o, t, 0.04);
      }
    },
  },
  // Zamrzlé jezero – klidná, tajemná nálada: celesta, plochy, vítr a cinkání ledu
  jezero: {
    name: 'Led pod hvězdami', bpm: 76, root: 40, mel: 64, level: 0.8, rev: 0.6,
    chords: [[0, 'm'], [0, 'm'], [-4, 'M'], [-4, 'M'], [3, 'M'], [3, 'M'], [-2, 'M'], [7, 'm']],
    melody: [
      [[0, 7, 6], [8, 10, 4], [12, 12, 4]],
      [[0, 14, 8], [8, 12, 4], [12, 10, 4]],
      [[0, 7, 6], [8, 12, 4], [12, 15, 4]],
      [[0, 19, 8], [8, 17, 4], [12, 15, 4]],
      [[0, 14, 6], [8, 15, 4], [12, 19, 4]],
      [[0, 17, 8], [8, 15, 8]],
      [[0, 14, 4], [4, 12, 4], [8, 10, 8]],
      [[0, 7, 6], [8, 10, 4], [12, 14, 4]],
    ],
    start(o, t) {
      // vítr: šum s pomalu se pohybujícím filtrem (trvá po celou dobu skladby)
      const c = o.ctx;
      const src = c.createBufferSource();
      src.buffer = M.noise; src.loop = true;
      const fl = c.createBiquadFilter();
      fl.type = 'bandpass'; fl.frequency.value = 500; fl.Q.value = 1.4;
      const lfo = c.createOscillator(); lfo.frequency.value = 0.07;
      const lg = c.createGain(); lg.gain.value = 320;
      lfo.connect(lg); lg.connect(fl.frequency);
      const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.03, t + 3);
      src.connect(fl); fl.connect(g); g.connect(o.out);
      src.start(t); lfo.start(t);
      return [src, lfo];
    },
    step(o, t, s) {
      const [r, q] = this.chords[s.bar8];
      const ch = triad(r, q).map((x) => x + this.root);
      if (s.k === 0) {
        I.pad(o, t, [...ch, ch[0] + (q === 'm' ? 10 : 11)].map((m) => mtof(m + 12)), s.bar + 0.2, 0.02, 650);
        I.bass(o, t, mtof(this.root - 12 + r + 12), s.bar * 0.95, 0.16);
      }
      if (s.sec !== 'C' && (s.k === 0 || s.k === 3)) I.kick(o, t, s.k === 0 ? 0.18 : 0.1);
      if (s.sec !== 'B') {
        for (const [k, n, len] of this.melody[s.bar8]) {
          if (k !== s.k) continue;
          I.celesta(o, t, mtof(this.mel + n), s.sec === 'C' ? 0.09 : 0.14);
          if (s.sec === 'A') I.bell(o, t, mtof(this.mel + 12 + n), 0.03, 1.2 + len * s.st * 0.3);
        }
      } else if (s.k % 2 === 0) {
        const up = [0, 1, 2, 3, 2, 1, 0, 1];
        const i = up[(s.k / 2) % 8];
        I.celesta(o, t, mtof(ch[i % 3] + 24 + (i === 3 ? 12 : 0)), 0.08);
      }
      // cinkání ledu: občas vysoký tón (deterministicky)
      if (hash(s.n * 7 + 3) < 0.07) I.bell(o, t, mtof(this.mel + 24 + [0, 3, 7, 10, 12][Math.floor(hash(s.n) * 5)]), 0.035, 0.9);
    },
  },
  // Betlémské městečko – noční orientální městečko: loutna, buben darbuka, prstové činelky, bordun
  betlem: {
    name: 'Hvězda nad Betlémem', bpm: 96, root: 38, mel: 62, level: 2.4, rev: 0.45,
    chords: [[0, 'M'], [0, 'M'], [1, 'M'], [0, 'M'], [0, 'M'], [5, 'm'], [1, 'M'], [0, 'M']],
    melody: [
      [[0, 12, 3], [3, 13, 1], [4, 12, 2], [6, 10, 2], [8, 8, 2], [10, 7, 2], [12, 8, 2], [14, 7, 2]],
      [[0, 4, 2], [2, 5, 2], [4, 7, 4], [8, 5, 2], [10, 4, 2], [12, 1, 2], [14, 0, 2]],
      [[0, 7, 2], [2, 8, 2], [4, 10, 2], [6, 12, 2], [8, 13, 3], [11, 12, 1], [12, 10, 4]],
      [[0, 8, 2], [2, 7, 2], [4, 5, 2], [6, 4, 2], [8, 5, 2], [10, 4, 1], [11, 1, 1], [12, 0, 4]],
      [[0, 12, 3], [3, 13, 1], [4, 12, 2], [6, 10, 2], [8, 8, 2], [10, 7, 2], [12, 8, 2], [14, 7, 2]],
      [[0, 16, 4], [4, 17, 2], [6, 16, 2], [8, 13, 4], [12, 12, 4]],
      [[0, 7, 2], [2, 8, 2], [4, 10, 2], [6, 12, 2], [8, 13, 3], [11, 12, 1], [12, 10, 4]],
      [[0, 8, 2], [2, 7, 2], [4, 5, 2], [6, 4, 2], [8, 5, 2], [10, 4, 1], [11, 1, 1], [12, 0, 4]],
    ],
    start(o, t) {
      // bordun: základ a kvinta, tiše po celou dobu
      const c = o.ctx;
      const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 420; fl.connect(o.out);
      const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.03, t + 2.5); g.connect(fl);
      const out = [];
      for (const [m, det] of [[this.root, -5], [this.root, 5], [this.root + 7, 0]]) {
        const s = c.createOscillator(); s.type = 'sawtooth'; s.frequency.value = mtof(m); s.detune.value = det;
        s.connect(g); s.start(t); out.push(s);
      }
      return out;
    },
    step(o, t, s) {
      const [r, q] = this.chords[s.bar8];
      const ch = triad(r, q).map((x) => x + this.root);
      if (s.k === 0) I.pad(o, t, ch.map((m) => mtof(m + 24)), s.bar, 0.012, 1200);
      if (s.k === 0 && s.bar8 % 2 === 0) I.zil(o, t, 0.045);
      if (s.sec !== 'C') {
        if (s.k === 0 || s.k === 6 || s.k === 10) I.doum(o, t, s.k === 0 ? 0.32 : 0.22);
        if ([2, 4, 8, 12, 14].includes(s.k)) I.tek(o, t, s.k === 4 || s.k === 12 ? 0.1 : 0.06);
        if (s.k === 15) I.tek(o, t, 0.035);
      } else if (s.k === 0 || s.k === 10) I.doum(o, t, 0.18);
      if (s.sec === 'A') {
        for (const [k, n, len] of this.melody[s.bar8]) {
          if (k !== s.k) continue;
          I.oud(o, t, mtof(this.mel + n), 0.13, 0.35 + len * s.st * 0.5);
          if (len === 1) I.oud(o, t + s.st * 0.5, mtof(this.mel + n + 1), 0.06, 0.15); // ozdoba
        }
      } else if (s.sec === 'B') {
        // vánoční zvonky hrají melodii o oktávu výš, loutna doprovází rozloženým akordem
        for (const [k, n] of this.melody[s.bar8]) if (k === s.k) I.bell(o, t, mtof(this.mel + 12 + n), 0.09, 0.8);
        if (s.k % 4 === 0) I.oud(o, t, mtof(ch[(s.k / 4) % 3] + 12), 0.08, 0.4);
      } else if (s.k % 4 === 0) {
        for (const [k, n] of this.melody[s.bar8]) if (k === s.k) I.oud(o, t, mtof(this.mel + n - 12), 0.08, 0.9);
      }
    },
  },
};
export const MUSIC_NAMES = Object.fromEntries(Object.entries(SONGS).map(([k, v]) => [k, v.name]));

// ------------------------------------------------------------------ plánovač
function startSong(id) {
  const def = SONGS[id];
  if (!def) return;
  const c = M.ctx;
  const t = c.currentTime + 0.1;
  const g = c.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(def.level, t + FADE);
  g.connect(M.dry);
  const send = c.createGain();
  send.gain.value = def.rev;
  g.connect(send); send.connect(M.send);
  const o = { ctx: c, out: g };
  const song = { id, def, o, g, send, st: 60 / def.bpm / 4, next: t, n: 0, endAt: 0, cont: [] };
  if (def.start) song.cont = def.start.call(def, o, t) || [];
  M.songs.push(song);
}

function endSong(song) {
  if (song.endAt) return;
  const c = M.ctx;
  const t = c.currentTime;
  song.endAt = t + FADE;
  song.g.gain.cancelScheduledValues(t);
  song.g.gain.setValueAtTime(song.g.gain.value, t);
  song.g.gain.linearRampToValueAtTime(0, t + FADE);
  for (const n of song.cont) { try { n.stop(t + FADE + 0.1); } catch { /* už zastaveno */ } }
}

function tick() {
  if (!M) return;
  const c = M.ctx;
  if (c.state !== 'running') return;
  const now = c.currentTime;
  for (const song of M.songs) {
    if (song.endAt) continue;
    // záložka byla na pozadí → nedohánět zmeškané noty najednou
    if (song.next < now - 0.2) song.next = now + 0.05;
    while (song.next < now + LOOKAHEAD) {
      const n = song.n;
      const bar = Math.floor(n / 16);
      const s = {
        n, k: n % 16, bar8: bar % 8, sec: SECTIONS[Math.floor(bar / 8) % 4],
        st: song.st, bar: song.st * 16,
      };
      try {
        song.def.step(song.o, song.next, s);
        // napětí: když leží bomba, přidá se rychlý puls hi-hatu a tikání
        if (tension) {
          I.hat(song.o, song.next, s.k % 4 === 2 ? 0.05 : 0.025);
          if (s.k % 4 === 0) I.tick(song.o, song.next, 0.035);
        }
      } catch (err) { console.error('hudba:', err); }
      song.n++;
      song.next += song.st;
    }
  }
  // dohrané skladby uklidit
  M.songs = M.songs.filter((song) => {
    if (song.endAt && now > song.endAt + 0.5) { song.g.disconnect(); song.send.disconnect(); return false; }
    return true;
  });
}

// ------------------------------------------------------------------ veřejné rozhraní
export function playMusic(id) {
  wanted = SONGS[id] ? id : null;
  if (!ensure()) return;
  const cur = M.songs.find((s) => !s.endAt);
  if (cur && cur.id === wanted) return;
  if (cur) endSong(cur);
  if (wanted && volume > 0) startSong(wanted);
  if (!timer) timer = setInterval(tick, 40);
  tick();
}

export function stopMusic() {
  wanted = null;
  if (M) for (const s of M.songs) endSong(s);
}

export function setMusicVolume(v) {
  const was = volume;
  volume = Math.max(0, Math.min(1, Number(v) || 0));
  if (M) M.bus.gain.setTargetAtTime(volume * 0.6, M.ctx.currentTime, 0.05);
  // ztlumeno úplně → nic nehraje (šetří výkon); po zesílení se skladba znovu spustí
  if (volume === 0 && M) for (const s of M.songs) endSong(s);
  if (was === 0 && volume > 0 && wanted) playMusic(wanted);
}

export function setMusicTension(on) { tension = !!on; }

// krátké ztišení (fanfára konce kola, výbuch bomby)
export function duckMusic(sec = 2.5, depth = 0.25) {
  if (!M) return;
  const g = M.bus.gain, t = M.ctx.currentTime, full = volume * 0.6;
  g.cancelScheduledValues(t);
  g.setValueAtTime(g.value, t);
  g.linearRampToValueAtTime(full * depth, t + 0.15);
  g.setValueAtTime(full * depth, t + sec);
  g.linearRampToValueAtTime(full, t + sec + 1.2);
}

export function currentMusic() { return M ? (M.songs.find((s) => !s.endAt) || {}).id || null : null; }
