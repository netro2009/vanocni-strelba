// Vánoční střílečka – herní server (HTTP + WebSocket).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import {
  TICK_RATE, PLAYER, TEAMS, OTHER_TEAM, WEAPONS, NADES, EQUIPMENT, SHOP, ROUND, ECON, BOMB, AIRSTRIKE, hitbox,
} from './shared/constants.js';
import { SPAWNS, SITES, BUY_ZONES, WORLD, MAPS, MAP_IDS, DEFAULT_MAP, loadMap } from './shared/map.js';
import {
  raycastWorld, rayAABB, raySphere, isFree, lineOfSight, throwStart, stepGrenade,
} from './shared/physics.js';
import { cleanCosmetics } from './shared/cosmetics.js';
import { BotBrain, BOT_DIFFS, BOT_DIFF_IDS, BOT_MAX, botName, botCosmetics } from './lib/bots.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const MAX_PLAYERS = 20;

// ---------------------------------------------------------------- statické soubory
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};
const ROUTES = [
  ['/shared/', path.join(__dirname, 'shared')],
  ['/vendor/', path.join(__dirname, 'node_modules', 'three', 'build')],
  ['/addons/', path.join(__dirname, 'node_modules', 'three', 'examples', 'jsm')],
  ['/', path.join(__dirname, 'public')],
];

function serveStatic(req, res) {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    res.writeHead(400); res.end('Bad request'); return;
  }
  if (pathname.includes('\0')) { res.writeHead(400); res.end('Bad request'); return; }
  if (pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, players: game.players.size }));
    return;
  }
  if (pathname === '/') pathname = '/index.html';
  for (const [prefix, dir] of ROUTES) {
    if (!pathname.startsWith(prefix)) continue;
    const file = path.normalize(path.join(dir, pathname.slice(prefix.length)));
    if (!file.startsWith(dir + path.sep)) { res.writeHead(403); res.end('Forbidden'); return; }
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404); res.end('Not found'); return; }
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
        'Cache-Control': 'no-cache',
      });
      res.end(data);
    });
    return;
  }
  res.writeHead(404); res.end('Not found');
}

// ---------------------------------------------------------------- pomocné funkce
const r2 = (v) => Math.round(v * 100) / 100;
const r3 = (v) => Math.round(v * 1000) / 1000;
const MAP_CHANGE_DELAY = 5; // s – odpočet změny mapy v rozcvičce
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
// NPC: výchozí nastavení lze změnit proměnnými prostředí (BOTS = počet, BOTS_FILL=0 vypne doplňování, BOT_DIFF)
const envBots = Math.round(Number(process.env.BOTS));
const BOT_DEFAULTS = {
  n: Number.isFinite(envBots) ? Math.max(0, Math.min(BOT_MAX, envBots)) : 0,
  fill: process.env.BOTS_FILL !== '0',
  diff: BOT_DIFF_IDS.includes(process.env.BOT_DIFF) ? process.env.BOT_DIFF : 'normal',
};
const BOT_WS = { readyState: 3, send() {} }; // boti nemají spojení – zprávy pro ně se zahodí
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist2D = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);

function cleanName(raw) {
  let n = typeof raw === 'string' ? raw : '';
  n = n.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16);
  return n || 'Hráč';
}

function normalize(d) {
  if (!Array.isArray(d) || d.length !== 3 || !d.every(isNum)) return null;
  const len = Math.hypot(d[0], d[1], d[2]);
  if (len < 1e-6) return null;
  return [d[0] / len, d[1] / len, d[2] / len];
}

// ---------------------------------------------------------------- hra
class Game {
  constructor() {
    this.players = new Map();
    this.nextId = 1;
    this.grenades = [];
    this.nextGrenadeId = 1;
    this.state = 'warmup';
    this.stateEnd = 0;
    this.liveStart = 0;
    this.pendingStart = 0;
    this.score = { E: 0, K: 0 };
    this.lossStreak = { E: 0, K: 0 };
    this.roundNum = 0;
    this.bomb = { state: 'none', x: 0, y: 0, z: 0, explodeAt: 0, site: null };
    this.lastTick = Date.now();
    this.roundWinner = null;
    this.smokes = [];
    this.strikes = [];
    this.mapChange = null; // { id, at } – schválená změna mapy
    this.mapId = DEFAULT_MAP;
    loadMap(this.mapId);
    this.botCfg = { ...BOT_DEFAULTS };
    this.bots = new BotBrain(this);
    this.botsAt = 0;
  }

  now() { return Date.now(); }

  // ------------------------------------------------ zprávy
  send(p, obj) {
    if (p.ws.readyState === 1) p.ws.send(JSON.stringify(obj));
  }
  broadcast(obj, except = null) {
    const s = JSON.stringify(obj);
    for (const p of this.players.values()) if (p !== except && p.ws.readyState === 1) p.ws.send(s);
  }
  notice(p, text) { this.send(p, { t: 'notice', text }); }
  announce(text, kind = 'info') { this.broadcast({ t: 'announce', text, kind }); }

  // ------------------------------------------------ hráči
  addPlayer(ws) {
    const p = {
      id: this.nextId++, ws, name: 'Hráč', team: null, joined: false,
      alive: false, hp: 0, armor: 0, money: ECON.warmupMoney,
      x: 0, y: 0, z: 0, yaw: 0, pitch: 0, crouch: false,
      primary: null, secondary: 'pistol', nades: { grenade: 0, smoke: 0, flash: 0 }, current: 'knife', ammo: {},
      cos: cleanCosmetics(null), vote: null,
      reloadUntil: 0, nextFire: 0, ackShot: 0, hasBomb: false, use: false,
      plantProgress: 0, defuseProgress: 0, kills: 0, deaths: 0, ping: 0,
      tp: 0, history: [], lastInput: 0, respawnAt: 0, lastChat: 0, freshLoadout: true,
      killedBy: null,
    };
    this.players.set(p.id, p);
    this.send(p, { t: 'welcome', id: p.id, map: this.mapId });
    return p;
  }

  removePlayer(p) {
    if (p.hasBomb) this.dropBomb(p);
    this.players.delete(p.id);
    if (p.bot) return;
    if (p.joined) this.broadcast({ t: 'chat', sys: true, m: `${p.name} odešel ze hry.` });
    if (p.joined) this.checkVotes();
  }

  // ------------------------------------------------ NPC boti
  addBot(team) {
    const taken = new Set([...this.players.values()].map((q) => q.name));
    const p = {
      id: this.nextId++, ws: BOT_WS, bot: true, name: botName(team, taken), team, joined: true,
      alive: false, hp: 0, armor: 0, money: this.state === 'warmup' ? ECON.warmupMoney : ECON.startMoney,
      x: 0, y: 0, z: 0, yaw: 0, pitch: 0, crouch: false,
      primary: null, secondary: 'pistol', nades: { grenade: 0, smoke: 0, flash: 0 }, current: 'knife', ammo: {},
      cos: cleanCosmetics(botCosmetics()), vote: null,
      reloadUntil: 0, nextFire: 0, ackShot: 0, hasBomb: false, use: false,
      plantProgress: 0, defuseProgress: 0, kills: 0, deaths: 0, ping: 0,
      tp: 0, history: [], lastInput: 0, respawnAt: 0, lastChat: 0, freshLoadout: true,
      killedBy: null, streak: 0, air: 0,
    };
    this.resetLoadout(p);
    this.players.set(p.id, p);
    if (this.state === 'warmup') this.spawnPlayer(p);
    return p;
  }

  botTotal() {
    let n = 0;
    for (const p of this.players.values()) if (p.bot) n++;
    return n;
  }

  humanCount(team) {
    let n = 0;
    for (const p of this.players.values()) if (p.joined && !p.bot && (team === undefined || p.team === team)) n++;
    return n;
  }

  // Kolik botů má být v každém týmu: nejdřív počet z nastavení (vždy do menšího týmu),
  // pak s doplňováním tolik, aby byly týmy stejně velké. Bez připojených lidí žádní boti.
  wantedBots() {
    const humans = this.humanCount();
    const want = { E: 0, K: 0 };
    if (!humans) return want;
    const cap = MAX_PLAYERS - humans;
    let e = this.humanCount('E'), k = this.humanCount('K');
    const add = (t) => { want[t]++; if (t === 'E') e++; else k++; };
    for (let i = 0; i < this.botCfg.n && want.E + want.K < cap; i++) {
      add(e < k ? 'E' : k < e ? 'K' : want.E <= want.K ? 'E' : 'K');
    }
    if (this.botCfg.fill) while (e !== k && want.E + want.K < cap) add(e < k ? 'E' : 'K');
    return want;
  }

  reconcileBots() {
    const want = this.wantedBots();
    const added = { E: 0, K: 0 }, removed = { E: 0, K: 0 };
    for (const t of ['E', 'K']) {
      const have = [...this.players.values()].filter((q) => q.bot && q.team === t);
      let extra = have.length - want[t];
      // přebyteční boti odcházejí: nejdřív mrtví a nejnovější; během kola (nákup i boj) jen mrtví,
      // živí až po jeho konci – tým tak nikdy nezůstane náhle prázdný
      have.sort((a, b) => (a.alive - b.alive) || (b.id - a.id));
      const midRound = this.state === 'live' || this.state === 'freeze';
      for (const q of have) {
        if (extra <= 0) break;
        if (q.alive && midRound && this.humanCount()) break;
        this.removePlayer(q);
        removed[t]++;
        extra--;
      }
      for (let i = have.length; i < want[t]; i++) { this.addBot(t); added[t]++; }
    }
    const parts = [];
    for (const t of ['E', 'K']) {
      if (added[t]) parts.push(`+${added[t]} ${TEAMS[t].name}`);
      if (removed[t]) parts.push(`−${removed[t]} ${TEAMS[t].name}`);
    }
    if (parts.length) this.broadcast({ t: 'chat', sys: true, m: `🤖 NPC: ${parts.join(', ')}` });
  }

  onBots(p, m) {
    const cfg = { ...this.botCfg };
    if (m.n !== undefined) {
      if (!isNum(m.n)) return;
      cfg.n = clamp(Math.round(m.n), 0, BOT_MAX);
    }
    if (m.fill !== undefined) cfg.fill = !!m.fill;
    if (m.d !== undefined) {
      if (typeof m.d !== 'string' || !BOT_DIFF_IDS.includes(m.d)) return;
      cfg.diff = m.d;
    }
    if (cfg.n === this.botCfg.n && cfg.fill === this.botCfg.fill && cfg.diff === this.botCfg.diff) return;
    const changes = [];
    if (cfg.n !== this.botCfg.n) changes.push(`počet ${cfg.n}`);
    if (cfg.fill !== this.botCfg.fill) changes.push(cfg.fill ? 'doplňování týmů zapnuto' : 'doplňování týmů vypnuto');
    if (cfg.diff !== this.botCfg.diff) changes.push(`obtížnost ${BOT_DIFFS[cfg.diff].name}`);
    this.botCfg = cfg;
    this.broadcast({ t: 'chat', sys: true, m: `🤖 ${p.name} nastavil NPC: ${changes.join(', ')}.` });
    this.botsAt = 0;
  }

  teamPlayers(team) {
    const out = [];
    for (const p of this.players.values()) if (p.team === team) out.push(p);
    return out;
  }
  aliveCount(team) {
    let n = 0;
    for (const p of this.players.values()) if (p.team === team && p.alive) n++;
    return n;
  }

  // automatický tým: rozhodují lidé (boti se pak dorovnají), při shodě celkový počet
  pickAutoTeam() {
    const he = this.humanCount('E'), hk = this.humanCount('K');
    if (he !== hk) return he < hk ? 'E' : 'K';
    const e = this.teamPlayers('E').length;
    const k = this.teamPlayers('K').length;
    if (e === k) return Math.random() < 0.5 ? 'E' : 'K';
    return e < k ? 'E' : 'K';
  }

  setTeam(p, team) {
    if (team === 'auto') team = this.pickAutoTeam();
    if (team !== 'E' && team !== 'K' && team !== 'S') return;
    if (team === 'S') team = null;
    if (p.team === team) return;
    if (p.alive) {
      if (p.hasBomb) this.dropBomb(p);
      p.alive = false;
    }
    p.team = team;
    p.freshLoadout = true;
    p.armor = 0;
    this.botsAt = 0; // přepočítat boty hned v dalším ticku
    if (team) {
      this.broadcast({ t: 'chat', sys: true, m: `${p.name} se přidal k týmu ${TEAMS[team].name}.` });
      if (this.state === 'warmup') this.spawnPlayer(p);
      else this.notice(p, 'Do hry se dostaneš na začátku dalšího kola.');
    } else {
      this.broadcast({ t: 'chat', sys: true, m: `${p.name} teď jen přihlíží.` });
    }
  }

  resetLoadout(p) {
    p.primary = null;
    p.secondary = 'pistol';
    p.nades = { grenade: 0, smoke: 0, flash: 0 };
    p.armor = 0;
    p.ammo = { pistol: { mag: WEAPONS.pistol.mag, res: WEAPONS.pistol.reserve } };
    p.current = 'pistol';
  }

  refillAmmo(p) {
    for (const key of Object.keys(p.ammo)) {
      const w = WEAPONS[key];
      p.ammo[key] = { mag: w.mag, res: w.reserve };
    }
  }

  spawnPoint(p) {
    const list = SPAWNS[p.team];
    const mates = this.teamPlayers(p.team).filter((q) => q !== p && q.alive);
    for (let i = 0; i < list.length; i++) {
      const s = list[(i + p.id) % list.length];
      const taken = mates.some((q) => dist2D(q.x, q.z, s.x, s.z) < 1.2);
      if (!taken) return s;
    }
    // Všechna místa obsazená: náhodně kolem středu spawnu.
    const base = list[0];
    for (let i = 0; i < 20; i++) {
      const c = { x: base.x + (Math.random() * 12 - 6), y: 0, z: base.z + (Math.random() * 4 - 2) };
      if (isFree(c, PLAYER.radius, PLAYER.height)) return { ...c, yaw: base.yaw };
    }
    return base;
  }

  spawnPlayer(p) {
    if (!p.team) return;
    const s = this.spawnPoint(p);
    p.x = s.x; p.y = 0; p.z = s.z; p.yaw = s.yaw; p.spawnYaw = s.yaw; p.pitch = 0; p.crouch = false;
    p.alive = true;
    p.hp = PLAYER.maxHp;
    if (p.freshLoadout) this.resetLoadout(p);
    else this.refillAmmo(p);
    p.freshLoadout = false;
    if (!this.owns(p, p.current)) p.current = p.primary || p.secondary || 'knife';
    p.reloadUntil = 0;
    p.nextFire = 0;
    p.plantProgress = 0;
    p.defuseProgress = 0;
    p.hasBomb = false;
    p.use = false;
    p.history = [];
    p.lastInput = this.now();
    p.moveBudget = 1.2;
    p.killedBy = null;
    if (this.state === 'warmup') p.money = ECON.warmupMoney;
    p.tp++;
  }

  // ------------------------------------------------ stav kola
  inMatch() { return this.state !== 'warmup'; }

  startMatch() {
    this.score = { E: 0, K: 0 };
    this.lossStreak = { E: 0, K: 0 };
    this.roundNum = 0;
    for (const p of this.players.values()) {
      p.money = ECON.startMoney;
      p.kills = 0;
      p.deaths = 0;
      p.streak = 0;
      p.air = 0;
      p.freshLoadout = true;
      p.alive = false;
    }
    this.announce('Zápas začíná! Vyhrává tým, který první získá ' + ROUND.winsToMatch + ' kol.', 'big');
    this.startRound();
  }

  startRound() {
    this.roundNum++;
    this.state = 'freeze';
    this.stateEnd = this.now() + ROUND.freezeTime * 1000;
    this.grenades = [];
    this.smokes = [];
    this.strikes = [];
    this.bomb = { state: 'none', x: 0, y: 0, z: 0, explodeAt: 0, site: null };
    this.roundWinner = null;
    for (const p of this.players.values()) {
      if (!p.team) continue;
      if (!p.alive) p.freshLoadout = true;
      this.spawnPlayer(p);
    }
    const ks = this.teamPlayers('K');
    if (ks.length) {
      const carrier = ks[Math.floor(Math.random() * ks.length)];
      carrier.hasBomb = true;
      this.bomb.state = 'carried';
      this.notice(carrier, 'Neseš uhelnou bombu! Polož ji u stromu A nebo B (drž E).');
    }
    this.broadcast({ t: 'round', n: this.roundNum });
  }

  endRound(winner, reason) {
    if (this.state !== 'live') return;
    this.state = 'end';
    this.stateEnd = this.now() + ROUND.endTime * 1000;
    this.roundWinner = winner;
    this.score[winner]++;
    const loser = OTHER_TEAM[winner];

    let winMoney = ECON.winElim;
    if (reason === 'bomb') winMoney = ECON.winBomb;
    if (reason === 'defuse') winMoney = ECON.winDefuse;
    if (reason === 'time') winMoney = ECON.winTime;
    const lossMoney = Math.min(ECON.lossMax, ECON.lossBase + ECON.lossStep * this.lossStreak[loser]);
    this.lossStreak[loser]++;
    this.lossStreak[winner] = 0;
    for (const p of this.players.values()) {
      if (p.team === winner) this.addMoney(p, winMoney);
      else if (p.team === loser) {
        let m = lossMoney;
        if (loser === 'K' && this.bomb.state === 'defused') m += ECON.plantTeamBonus;
        this.addMoney(p, m);
      }
    }
    const texts = {
      elim: `${TEAMS[winner].name} vyřadili všechny soupeře!`,
      time: 'Čas vypršel – skřítci ubránili stromy!',
      bomb: 'Uhelná bomba vybuchla – Krampusové vyhráli kolo!',
      defuse: 'Bomba zneškodněna – skřítci vyhráli kolo!',
    };
    this.broadcast({ t: 'roundEnd', w: winner, text: texts[reason] || '', score: this.score });
  }

  addMoney(p, amount) {
    p.money = clamp(p.money + amount, 0, ECON.maxMoney);
  }

  goWarmup(msg) {
    this.state = 'warmup';
    // schválená změna mapy čekala na konec kola – v rozcvičce proběhne po odpočtu
    if (this.mapChange && !this.mapChange.at) this.mapChange.at = this.now() + MAP_CHANGE_DELAY * 1000;
    this.pendingStart = 0;
    this.score = { E: 0, K: 0 };
    this.grenades = [];
    this.smokes = [];
    this.strikes = [];
    this.bomb = { state: 'none', x: 0, y: 0, z: 0, explodeAt: 0, site: null };
    for (const p of this.players.values()) {
      p.hasBomb = false;
      p.money = ECON.warmupMoney;
      if (p.team && !p.alive) { p.freshLoadout = true; this.spawnPlayer(p); }
    }
    if (msg) this.announce(msg);
  }

  canBuy(p) {
    if (!p.alive || !p.team) return false;
    if (this.state === 'warmup') return true;
    const timeOk = this.state === 'freeze' ||
      (this.state === 'live' && this.now() - this.liveStart < ROUND.buyTime * 1000);
    if (!timeOk) return false;
    const zone = BUY_ZONES[p.team];
    return dist2D(p.x, p.z, zone.x, zone.z) <= zone.r;
  }

  // ------------------------------------------------ zpracování zpráv
  handle(p, msg) {
    if (!msg || typeof msg.t !== 'string') return;
    if (msg.t === 'join') {
      if (p.joined) return;
      if (this.humanCount() >= MAX_PLAYERS) { this.send(p, { t: 'full' }); return; }
      p.joined = true;
      p.name = cleanName(msg.name);
      p.cos = cleanCosmetics(msg.cos);
      this.broadcast({ t: 'chat', sys: true, m: `${p.name} se připojil.` });
      this.setTeam(p, ['E', 'K', 'S', 'auto'].includes(msg.team) ? msg.team : 'auto');
      return;
    }
    if (!p.joined) return;
    switch (msg.t) {
      case 'in': return this.onInput(p, msg);
      case 'shoot': return this.onShoot(p, msg);
      case 'reload': return this.startReload(p);
      case 'switch': return this.onSwitch(p, msg.w);
      case 'buy': return this.onBuy(p, msg.item);
      case 'throw': return this.onThrow(p, msg);
      case 'team': { // omezení frekvence (každá změna rozesílá zprávu všem)
        const n = Date.now();
        if (n - (p.lastTeam || 0) < 1000) return;
        p.lastTeam = n;
        return this.setTeam(p, msg.team);
      }
      case 'cos': p.cos = cleanCosmetics(msg.cos); return;
      case 'vote': {
        const n = Date.now();
        if (n - (p.lastVote || 0) < 400) return;
        p.lastVote = n;
        return this.onVote(p, msg.map);
      }
      case 'air': return this.onAir(p, msg);
      case 'bots': {
        const n = Date.now();
        if (n - (p.lastBots || 0) < 300) return;
        p.lastBots = n;
        return this.onBots(p, msg);
      }
      case 'chat': return this.onChat(p, msg);
      case 'ping':
        if (isNum(msg.r)) p.ping = clamp(Math.round(msg.r), 0, 9999);
        this.send(p, { t: 'pong', c: msg.c });
        return;
      default:
    }
  }

  onInput(p, m) {
    if (isNum(m.yw)) p.yaw = m.yw;
    if (isNum(m.pt)) p.pitch = clamp(m.pt, -1.55, 1.55);
    p.use = !!m.u;
    if (!p.alive) return;
    if (this.state === 'freeze') { p.lastInput = this.now(); return; }
    if (!isNum(m.x) || !isNum(m.y) || !isNum(m.z)) return;
    const now = this.now();
    const dt = (now - p.lastInput) / 1000;
    p.lastInput = now;
    // pohybový rozpočet: přibývá 11,5 m/s (sprint 8,4 m/s × nůž 1,05 + rezerva), max. 4 m do zásoby,
    // takže častější zprávy nedovolí rychlejší pohyb
    p.moveBudget = Math.min(4, (p.moveBudget ?? 1.2) + 11.5 * Math.min(dt, 1));
    const maxMove = p.moveBudget;
    const moved = Math.hypot(m.x - p.x, m.z - p.z);
    const nx = clamp(m.x, -WORLD.half + 1, WORLD.half - 1);
    const nz = clamp(m.z, -WORLD.half + 1, WORLD.half - 1);
    const ny = clamp(m.y, 0, 12);
    if (moved > maxMove || Math.abs(ny - p.y) > 25 * Math.min(dt, 1) + 1.5) {
      p.tp++; // podezřelý skok – vrátit hráče na poslední známou pozici
      return;
    }
    const crouch = !!m.c;
    const h = crouch ? PLAYER.crouchHeight : PLAYER.height;
    // Pozice nesmí být uvnitř zdi (malá tolerance kvůli zaokrouhlení).
    if (!isFree({ x: nx, y: ny + 0.02, z: nz }, PLAYER.radius - 0.05, h - 0.04)) {
      p.tp++;
      return;
    }
    p.moveBudget -= moved;
    p.x = nx; p.y = ny; p.z = nz; p.crouch = crouch;
  }

  onSwitch(p, w) {
    if (!p.alive) return;
    const owned = this.owns(p, w);
    if (!owned || p.current === w) return;
    p.current = w;
    p.reloadUntil = 0;
    p.nextFire = Math.max(p.nextFire, this.now() + 200);
  }

  owns(p, w) {
    if (w === 'knife') return true;
    if (NADES.includes(w)) return p.nades[w] > 0;
    return !!w && Object.hasOwn(WEAPONS, w) && (w === p.primary || w === p.secondary);
  }

  startReload(p) {
    if (!p.alive) return;
    const w = WEAPONS[p.current];
    const a = p.ammo[p.current];
    if (!w || w.type !== 'gun' || !a) return;
    if (p.reloadUntil || a.mag >= w.mag || a.res <= 0) return;
    p.reloadUntil = this.now() + w.reload * 1000;
  }

  onBuy(p, item) {
    if (typeof item !== 'string' || !SHOP.includes(item)) return;
    if (!this.canBuy(p)) { this.notice(p, 'Teď nemůžeš nakupovat (jen na začátku kola u svého spawnu).'); return; }
    if (item === 'armor') {
      if (p.armor >= 100) { this.notice(p, 'Už máš plnou vestu.'); return; }
      if (p.money < EQUIPMENT.armor.price) { this.notice(p, 'Nemáš dost peněz.'); return; }
      p.money -= EQUIPMENT.armor.price;
      p.armor = 100;
      this.send(p, { t: 'bought', item });
      return;
    }
    const w = WEAPONS[item];
    if (!w || w.price <= 0) return;
    if (p.money < w.price) { this.notice(p, 'Nemáš dost peněz.'); return; }
    if (NADES.includes(item)) {
      if (p.nades[item] >= w.max) { this.notice(p, `Víc kusů (${w.name}) neuneseš.`); return; }
      const total = NADES.reduce((a, k) => a + p.nades[k], 0);
      if (total >= 4) { this.notice(p, 'Uneseš nejvýš 4 granáty.'); return; }
      p.money -= w.price;
      p.nades[item]++;
      this.send(p, { t: 'bought', item });
      return;
    }
    if (p.primary === item || p.secondary === item) { this.notice(p, 'Tuhle zbraň už máš.'); return; }
    p.money -= w.price;
    if (w.slot === 1) {
      if (p.primary) delete p.ammo[p.primary];
      p.primary = item;
    } else {
      if (p.secondary) delete p.ammo[p.secondary];
      p.secondary = item;
    }
    p.ammo[item] = { mag: w.mag, res: w.reserve };
    p.current = item;
    p.reloadUntil = 0;
    p.nextFire = Math.max(p.nextFire, this.now() + 300);
    this.send(p, { t: 'bought', item });
  }

  onChat(p, m) {
    if (typeof m.m !== 'string') return;
    const now = this.now();
    if (now - p.lastChat < 500) return;
    p.lastChat = now;
    const text = m.m.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 120);
    if (!text) return;
    this.broadcast({ t: 'chat', n: p.name, tm: p.team, m: text });
  }

  // Pozice hráče v čase t (kompenzace zpoždění).
  posAt(p, t) {
    const h = p.history;
    if (!h.length || t >= h[h.length - 1].t) return { x: p.x, y: p.y, z: p.z, c: p.crouch };
    if (t <= h[0].t) return h[0];
    for (let i = h.length - 1; i > 0; i--) {
      const a = h[i - 1], b = h[i];
      if (t >= a.t && t <= b.t) {
        const f = (t - a.t) / Math.max(1, b.t - a.t);
        return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f, c: f < 0.5 ? a.c : b.c };
      }
    }
    return { x: p.x, y: p.y, z: p.z, c: p.crouch };
  }

  eye(p) {
    return [p.x, p.y + (p.crouch ? PLAYER.crouchEye : PLAYER.eye), p.z];
  }

  canFight() {
    return this.state === 'warmup' || this.state === 'live' || this.state === 'end' || this.state === 'matchend';
  }

  // Najde nejbližšího zasaženého nepřítele podél paprsku.
  traceTargets(shooter, o, d, maxT, t) {
    let best = null;
    for (const q of this.players.values()) {
      if (q === shooter || !q.alive || !q.team || q.team === shooter.team) continue;
      const pos = this.posAt(q, t);
      const hb = hitbox(pos.x, pos.y, pos.z, pos.c);
      const th = raySphere(o, d, hb.head.c, hb.head.r, maxT);
      const tb = rayAABB(o, d, hb.body, maxT);
      const tt = Math.min(th, tb);
      if (tt < maxT && (!best || tt < best.t)) best = { p: q, t: tt, head: th <= tb + 0.05 && th < Infinity };
    }
    return best;
  }

  onShoot(p, m) {
    const now = this.now();
    if (isNum(m.seq)) p.ackShot = Math.max(p.ackShot, m.seq);
    if (!p.alive || !this.canFight()) return;
    const key = p.current;
    const w = WEAPONS[key];
    if (!w || (w.type !== 'gun' && w.type !== 'melee')) return;
    if (now < p.nextFire - 40) return;
    if (p.reloadUntil) return;
    const dirs = Array.isArray(m.dirs) ? m.dirs.slice(0, w.pellets || 1).map(normalize).filter(Boolean) : [];
    if (!dirs.length) return;
    const t = isNum(m.time) ? clamp(m.time, now - 400, now) : now;
    const o = this.eye(p);

    if (w.type === 'melee') {
      const heavy = !!m.alt;
      p.nextFire = Math.max(now, p.nextFire) + (heavy ? w.heavyRate : w.rate) * 1000;
      const d = dirs[0];
      const range = heavy ? w.heavyRange : w.range;
      const wall = raycastWorld(o, d, range);
      const hit = this.traceTargets(p, o, d, wall.t, t);
      if (hit) {
        let dmg = (heavy ? w.heavyDamage : w.damage) * (hit.head ? w.headMult : 1);
        // bodnutí do zad: oběť se dívá stejným směrem, jakým útočíme
        const vx = -Math.sin(hit.p.yaw), vz = -Math.cos(hit.p.yaw);
        const ax = hit.p.x - p.x, az = hit.p.z - p.z;
        const al = Math.hypot(ax, az) || 1;
        const back = (vx * ax + vz * az) / al > 0.5;
        if (back) dmg *= w.backstabMult;
        this.damage(hit.p, p, dmg, key, hit.head, back);
      }
      this.broadcast({ t: 'swing', i: p.id }, p);
      return;
    }

    const a = p.ammo[key];
    if (!a || a.mag <= 0) return;
    a.mag--;
    p.nextFire = Math.max(now, p.nextFire) + w.rate * 1000;

    const ends = [];
    const dmgMap = new Map();
    for (const d of dirs) {
      const wall = raycastWorld(o, d, 250);
      const hit = this.traceTargets(p, o, d, wall.t, t);
      const tEnd = hit ? hit.t : wall.t;
      ends.push([r2(o[0] + d[0] * tEnd), r2(o[1] + d[1] * tEnd), r2(o[2] + d[2] * tEnd), hit ? 1 : 0]);
      if (hit) {
        let dmg = w.damage * (hit.head ? w.headMult : 1);
        if (w.falloffStart && hit.t > w.falloffStart) {
          const f = clamp((hit.t - w.falloffStart) / (w.falloffEnd - w.falloffStart), 0, 1);
          dmg *= 1 - (1 - w.minMul) * f;
        }
        const cur = dmgMap.get(hit.p) || { dmg: 0, head: false };
        cur.dmg += dmg;
        cur.head = cur.head || hit.head;
        dmgMap.set(hit.p, cur);
      }
    }
    for (const [q, info] of dmgMap) this.damage(q, p, info.dmg, key, info.head);
    this.broadcast({ t: 'shot', i: p.id, w: key, o: o.map(r2), e: ends }, p);
    this.bots.hear(p);
  }

  damage(victim, attacker, amount, weapon, head, backstab = false) {
    if (!victim.alive) return;
    let dmg = amount;
    if (victim.armor > 0) {
      const absorbed = Math.min(victim.armor, dmg * 0.5);
      victim.armor = Math.max(0, Math.round(victim.armor - absorbed));
      dmg -= absorbed;
    }
    dmg = Math.max(1, Math.round(dmg));
    victim.hp -= dmg;
    const killed = victim.hp <= 0;
    if (attacker && attacker !== victim) {
      this.send(attacker, { t: 'hit', d: dmg, h: head ? 1 : 0, k: killed ? 1 : 0, bs: backstab ? 1 : 0 });
    }
    this.send(victim, { t: 'hurt', d: dmg, from: attacker ? [r2(attacker.x), r2(attacker.z)] : null });
    if (victim.bot) this.bots.hurt(victim, attacker);
    if (killed) this.kill(victim, attacker, weapon, head);
  }

  kill(victim, killer, weapon, head) {
    victim.hp = 0;
    victim.alive = false;
    victim.deaths++;
    victim.freshLoadout = true;
    victim.reloadUntil = 0;
    victim.plantProgress = 0;
    victim.defuseProgress = 0;
    victim.respawnAt = this.now() + ROUND.warmupRespawn * 1000;
    victim.killedBy = killer && killer !== victim ? killer.id : null;
    if (victim.hasBomb) this.dropBomb(victim);
    victim.streak = 0;
    if (killer && killer !== victim && killer.team !== victim.team) {
      killer.kills++;
      if (this.state !== 'warmup') this.addMoney(killer, WEAPONS[weapon] ? WEAPONS[weapon].reward : 300);
      // série zabití → nálet (zabití náletem se do další série nepočítají)
      if (weapon !== 'air' && !killer.air) {
        killer.streak = (killer.streak || 0) + 1;
        if (killer.streak >= AIRSTRIKE.streak) {
          killer.streak = 0;
          killer.air = 1;
          this.send(killer, { t: 'airReady' });
        }
      }
    }
    this.broadcast({ t: 'kill', k: killer ? killer.id : null, v: victim.id, w: weapon, h: head ? 1 : 0 });
  }

  // ------------------------------------------------ granáty
  onThrow(p, m) {
    const kind = p.current;
    if (!p.alive || !this.canFight() || !NADES.includes(kind) || p.nades[kind] <= 0) return;
    const d = normalize(m.dir);
    if (!d) return;
    const now = this.now();
    if (now < p.nextFire - 40) return;
    let vel = null;
    if (Array.isArray(m.vel) && m.vel.length === 3 && m.vel.every(isNum)) vel = m.vel.map((v) => clamp(v, -12, 12));
    p.nades[kind]--;
    p.nextFire = Math.max(now, p.nextFire) + 600;
    const g = throwStart(this.eye(p), d, m.power === 'near' ? 'near' : 'far', vel);
    this.grenades.push({
      id: this.nextGrenadeId++, owner: p.id, team: p.team, kind, b: 0, ...g,
      explodeAt: now + WEAPONS[kind].fuse * 1000,
    });
    if (p.nades[kind] <= 0) {
      const next = NADES.find((k) => p.nades[k] > 0);
      p.current = next || p.primary || p.secondary || 'knife';
    }
    this.broadcast({ t: 'throw', i: p.id });
  }

  updateGrenades(dt, now) {
    const keep = [];
    for (const g of this.grenades) {
      const sub = 4;
      for (let s = 0; s < sub; s++) if (stepGrenade(g, dt / sub)) g.b++;
      if (now >= g.explodeAt) this.detonate(g, now);
      else keep.push(g);
    }
    this.grenades = keep;
    this.smokes = this.smokes.filter((s) => s.until > now);
  }

  detonate(g, now) {
    if (g.kind === 'smoke') {
      this.smokes.push({ id: g.id, x: g.x, y: g.y, z: g.z, until: now + WEAPONS.smoke.duration * 1000 });
      this.broadcast({ t: 'smoke', x: r2(g.x), y: r2(g.y), z: r2(g.z) });
      return;
    }
    if (g.kind === 'flash') {
      this.broadcast({ t: 'flash', x: r2(g.x), y: r2(g.y + 0.3), z: r2(g.z) });
      this.bots.flash([g.x, g.y + 0.3, g.z]);
      return;
    }
    const W = WEAPONS.grenade;
    this.explodeAt([g.x, g.y, g.z], g.owner, g.team, W.radius, W.damage, 'grenade');
  }

  // ------------------------------------------------ nálet
  onAir(p, m) {
    if (!p.alive || !p.team || !p.air || !this.canFight() || this.state === 'matchend') return;
    if (!isNum(m.x) || !isNum(m.z)) return;
    const lim = WORLD.half - 2;
    let tx = clamp(m.x, -lim, lim), tz = clamp(m.z, -lim, lim);
    // cíl nejdál maxRange od hráče
    let dx = tx - p.x, dz = tz - p.z;
    const d = Math.hypot(dx, dz);
    if (d > AIRSTRIKE.maxRange) { tx = p.x + dx / d * AIRSTRIKE.maxRange; tz = p.z + dz / d * AIRSTRIKE.maxRange; }
    // směr přeletu = směr pohledu hráče (řada bomb leží podél něj)
    let fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    if (!isNum(fx) || !isNum(fz) || Math.hypot(fx, fz) < 0.5) { fx = 0; fz = -1; }
    p.air = 0;
    const now = this.now();
    const strike = {
      owner: p.id, team: p.team, x: tx, z: tz, fx, fz, n: 0,
      t0: now + AIRSTRIKE.delay * 1000,
    };
    this.strikes.push(strike);
    this.broadcast({
      t: 'air', i: p.id, tm: p.team, x: r2(tx), z: r2(tz), fx: r3(fx), fz: r3(fz),
      d: AIRSTRIKE.delay, n: AIRSTRIKE.bombs, sp: AIRSTRIKE.spacing, iv: AIRSTRIKE.interval,
    });
    for (const q of this.players.values()) {
      if (!q.team) continue;
      this.notice(q, q.team === p.team ? `✈️ ${p.name} přivolal nálet sobího spřežení!` : '⚠️ Nálet! Uteč z označeného místa!');
    }
  }

  // místo dopadu bomby: nejvyšší povrch (střecha, zem) pod bodem
  strikeImpact(x, z) {
    const lim = WORLD.half - 0.5;
    x = clamp(x, -lim, lim); z = clamp(z, -lim, lim);
    const top = AIRSTRIKE.height;
    const r = raycastWorld([x, top, z], [0, -1, 0], top + 1, true);
    const y = r.hit ? Math.max(0, top - r.t) : 0;
    return [x, y, z];
  }

  updateStrikes(now) {
    if (!this.strikes.length) return;
    const keep = [];
    for (const s of this.strikes) {
      while (s.n < AIRSTRIKE.bombs && now >= s.t0 + s.n * AIRSTRIKE.interval * 1000) {
        const off = (s.n - (AIRSTRIKE.bombs - 1) / 2) * AIRSTRIKE.spacing;
        const c = this.strikeImpact(s.x + s.fx * off, s.z + s.fz * off);
        this.explodeAt(c, s.owner, s.team, AIRSTRIKE.radius, AIRSTRIKE.damage, 'air', false); // nálet nezraní svůj tým ani volajícího
        s.n++;
      }
      if (s.n < AIRSTRIKE.bombs) keep.push(s);
    }
    this.strikes = keep;
  }

  // společný výbuch (granát, nálet): poškození s útlumem, jen při volném výhledu
  explodeAt(c0, ownerId, team, radius, damage, weapon, hurtOwner = true) {
    const c = [c0[0], c0[1] + 0.3, c0[2]];
    const owner = this.players.get(ownerId) || null;
    for (const q of this.players.values()) {
      if (!q.alive || !q.team) continue;
      if (q.team === team && (q !== owner || !hurtOwner)) continue; // bez zásahu spoluhráčů
      let best = Infinity;
      for (const hy of [0.3, q.crouch ? 0.6 : 0.9, q.crouch ? 1.05 : 1.6]) {
        const tc = [q.x, q.y + hy, q.z];
        const dist = Math.hypot(tc[0] - c[0], tc[1] - c[1], tc[2] - c[2]);
        if (dist < best && lineOfSight(c, tc)) best = dist;
      }
      if (best >= radius) continue;
      const dmg = damage * Math.pow(1 - best / radius, 1.3);
      if (dmg >= 1) this.damage(q, owner && owner.team ? owner : null, dmg, weapon, false);
    }
    this.broadcast({ t: 'boom', x: r2(c[0]), y: r2(c[1]), z: r2(c[2]), k: weapon === 'air' ? 'air' : 'nade' });
  }

  // ------------------------------------------------ mapy a hlasování
  voteTally() {
    const v = {};
    for (const id of MAP_IDS) v[id] = 0;
    for (const p of this.players.values()) if (p.joined && p.vote && Object.hasOwn(v, p.vote)) v[p.vote]++;
    return v;
  }

  // Hlasování: hlas pro jinou mapu, opětovný klik na stejnou mapu hlas zruší.
  // Jakmile má mapa většinu (víc než polovinu připojených), změní se:
  // v rozcvičce za MAP_CHANGE_DELAY s, během zápasu po skončení aktuálního kola.
  onVote(p, id) {
    if (id === null || id === '' || (id && p.vote === id)) {
      if (!p.vote) return;
      p.vote = null;
      this.broadcast({ t: 'chat', sys: true, m: `${p.name} zrušil svůj hlas o mapě.` });
      this.checkVotes();
      return;
    }
    if (typeof id !== 'string' || !Object.hasOwn(MAPS, id)) return;
    p.vote = id;
    const v = this.voteTally();
    const joined = this.joinedCount();
    this.broadcast({ t: 'chat', sys: true, m: `${p.name} hlasuje pro mapu ${MAPS[id].name} (${v[id]}/${joined}, potřeba ${Math.floor(joined / 2) + 1}).` });
    this.checkVotes();
  }

  // připojení lidé (boti nehlasují a nepočítají se do limitu hráčů)
  joinedCount() { return this.humanCount(); }

  checkVotes() {
    const v = this.voteTally();
    const joined = this.joinedCount();
    let winner = null;
    for (const id of MAP_IDS) if (id !== this.mapId && joined > 0 && v[id] * 2 > joined) winner = id;
    if (winner) {
      if (this.mapChange && this.mapChange.id === winner) return;
      const warm = this.state === 'warmup';
      this.mapChange = { id: winner, at: warm ? this.now() + MAP_CHANGE_DELAY * 1000 : 0 };
      this.announce(warm
        ? `🗺 Většina hlasovala pro mapu ${MAPS[winner].name} – změní se za ${MAP_CHANGE_DELAY} s.`
        : `🗺 Většina hlasovala pro mapu ${MAPS[winner].name} – změní se po tomto kole.`);
    } else if (this.mapChange) {
      this.mapChange = null;
      this.announce('🗺 Změna mapy zrušena – mapa už nemá většinu hlasů.');
    }
  }

  changeMap(id) {
    if (!Object.hasOwn(MAPS, id)) return;
    this.mapChange = null;
    this.mapId = id;
    loadMap(id);
    this.strikes = [];
    for (const p of this.players.values()) { p.vote = null; p.alive = false; p.hasBomb = false; p.freshLoadout = true; p.history = []; p.streak = 0; p.air = 0; }
    this.broadcast({ t: 'map', id });
    this.goWarmup(`Nová mapa: ${MAPS[id].name}`);
  }

  nextMapFromVotes() {
    const v = this.voteTally();
    let best = null, bestN = 0;
    for (const id of MAP_IDS) if (v[id] > bestN) { best = id; bestN = v[id]; }
    return best;
  }

  // ------------------------------------------------ bomba
  dropBomb(p) {
    p.hasBomb = false;
    if (this.state === 'warmup' || this.bomb.state === 'planted') return;
    this.bomb.state = 'dropped';
    this.bomb.x = p.x; this.bomb.y = p.y; this.bomb.z = p.z;
    this.broadcast({ t: 'chat', sys: true, m: 'Uhelná bomba leží na zemi!', team: 'K' });
  }

  siteAt(p) {
    for (const [name, s] of Object.entries(SITES)) {
      if (dist2D(p.x, p.z, s.x, s.z) <= s.r && p.y < 2.5) return name;
    }
    return null;
  }

  updateBomb(dt, now) {
    const b = this.bomb;
    if (b.state === 'dropped') {
      for (const p of this.players.values()) {
        if (p.alive && p.team === 'K' && dist2D(p.x, p.z, b.x, b.z) < 1.4 && Math.abs(p.y - b.y) < 2) {
          p.hasBomb = true;
          b.state = 'carried';
          this.notice(p, 'Sebral jsi uhelnou bombu!');
          break;
        }
      }
    }
    for (const p of this.players.values()) {
      // Pokládání
      if (p.hasBomb && p.alive && p.use && this.state === 'live' && b.state === 'carried') {
        const site = this.siteAt(p);
        if (site) {
          p.plantProgress += dt;
          if (p.plantProgress >= ROUND.plantTime) {
            p.plantProgress = 0;
            p.hasBomb = false;
            b.state = 'planted';
            b.x = p.x; b.y = p.y; b.z = p.z;
            b.site = site;
            b.explodeAt = now + ROUND.bombTime * 1000;
            this.addMoney(p, ECON.plantReward);
            this.broadcast({ t: 'planted', site, n: p.name });
          }
        } else p.plantProgress = 0;
      } else p.plantProgress = 0;

      // Zneškodňování
      if (p.alive && p.team === 'E' && p.use && b.state === 'planted' && this.state === 'live' &&
          Math.hypot(p.x - b.x, p.y - b.y, p.z - b.z) < 2) {
        p.defuseProgress += dt;
        if (p.defuseProgress >= ROUND.defuseTime) {
          p.defuseProgress = 0;
          b.state = 'defused';
          this.addMoney(p, ECON.defuseReward);
          this.broadcast({ t: 'defused', n: p.name });
          this.endRound('E', 'defuse');
        }
      } else p.defuseProgress = 0;
    }
    if (b.state === 'planted' && now >= b.explodeAt && this.state === 'live') {
      b.state = 'exploded';
      const c = [b.x, b.y + 0.5, b.z];
      for (const q of this.players.values()) {
        if (!q.alive || !q.team) continue;
        const d = Math.hypot(q.x - c[0], q.y + 0.9 - c[1], q.z - c[2]);
        if (d < BOMB.radius) {
          const dmg = BOMB.damage * Math.pow(1 - d / BOMB.radius, 1.5);
          if (dmg >= 1) this.damage(q, null, dmg, 'bomb', false);
        }
      }
      this.broadcast({ t: 'boom', x: r2(c[0]), y: r2(c[1]), z: r2(c[2]), k: 'bomb' });
      this.endRound('K', 'bomb');
    }
  }

  // ------------------------------------------------ hlavní smyčka
  tick() {
    const now = this.now();
    const dt = Math.min(0.1, (now - this.lastTick) / 1000);
    this.lastTick = now;

    for (const p of this.players.values()) {
      if (p.reloadUntil && now >= p.reloadUntil) {
        p.reloadUntil = 0;
        const w = WEAPONS[p.current];
        const a = p.ammo[p.current];
        if (w && a) {
          const need = w.mag - a.mag;
          const take = Math.min(need, a.res);
          a.mag += take;
          a.res -= take;
        }
      }
      if (!p.alive) p.use = false;
    }

    if (now >= this.botsAt) { this.botsAt = now + 500; this.reconcileBots(); }
    this.bots.update(dt, now);

    this.updateGrenades(dt, now);
    this.updateStrikes(now);
    if (this.state !== 'warmup') this.updateBomb(dt, now);

    const e = this.teamPlayers('E').length;
    const k = this.teamPlayers('K').length;

    switch (this.state) {
      case 'warmup':
        for (const p of this.players.values()) {
          if (p.team && !p.alive && now >= p.respawnAt) { p.freshLoadout = true; this.spawnPlayer(p); }
        }
        if (this.mapChange && this.mapChange.at && now >= this.mapChange.at) {
          this.changeMap(this.mapChange.id);
          break;
        }
        if (e > 0 && k > 0 && !this.mapChange) {
          if (!this.pendingStart) {
            this.pendingStart = now + ROUND.warmupStartDelay * 1000;
            this.announce(`Oba týmy jsou obsazené – zápas začíná za ${ROUND.warmupStartDelay} s!`);
          } else if (now >= this.pendingStart) {
            this.pendingStart = 0;
            this.startMatch();
          }
        } else this.pendingStart = 0;
        break;
      case 'freeze':
        if (now >= this.stateEnd) {
          this.state = 'live';
          this.liveStart = now;
          this.stateEnd = now + ROUND.roundTime * 1000;
          this.broadcast({ t: 'go' });
        }
        break;
      case 'live': {
        const ae = this.aliveCount('E');
        const ak = this.aliveCount('K');
        if (this.bomb.state === 'planted') {
          if (ae === 0) this.endRound('K', 'elim');
        } else if (ak === 0) this.endRound('E', 'elim');
        else if (ae === 0) this.endRound('K', 'elim');
        else if (now >= this.stateEnd) this.endRound('E', 'time');
        break;
      }
      case 'end':
        if (now >= this.stateEnd) {
          const w = this.roundWinner;
          if (w && this.score[w] >= ROUND.winsToMatch) {
            this.state = 'matchend';
            this.stateEnd = now + ROUND.matchEndTime * 1000;
            this.broadcast({ t: 'matchEnd', w, score: this.score });
          } else if (this.mapChange) this.changeMap(this.mapChange.id);
          else this.startRound();
        }
        break;
      case 'matchend':
        if (now >= this.stateEnd) {
          const next = this.mapChange ? this.mapChange.id : this.nextMapFromVotes();
          if (next && next !== this.mapId) this.changeMap(next);
          else this.startMatch();
        }
        break;
      default:
    }

    if (this.state !== 'warmup' && this.state !== 'matchend' && (e === 0 || k === 0)) {
      this.goWarmup('V jednom týmu nikdo není – rozcvička, dokud se týmy nedoplní.');
    }

    for (const p of this.players.values()) {
      if (!p.alive) { p.history.length = 0; continue; }
      p.history.push({ t: now, x: p.x, y: p.y, z: p.z, c: p.crouch });
      while (p.history.length && p.history[0].t < now - 1000) p.history.shift();
    }

    this.sendSnapshots(now);
  }

  sendSnapshots(now) {
    const players = [];
    for (const p of this.players.values()) {
      if (!p.joined) continue;
      players.push({
        i: p.id, n: p.name, tm: p.team, a: p.alive ? 1 : 0,
        x: r2(p.x), y: r2(p.y), z: r2(p.z), yw: r3(p.yaw), pt: r3(p.pitch),
        c: p.crouch ? 1 : 0, w: p.current, b: p.hasBomb ? 1 : 0,
        k: p.kills, d: p.deaths, pg: p.ping,
        pl: p.plantProgress > 0 ? 1 : 0, df: p.defuseProgress > 0 ? 1 : 0,
        sk: p.team ? p.cos.skin[p.team] : 'classic', wr: p.cos.wraps[p.current] || 'factory',
        ...(p.bot ? { bt: 1 } : {}),
      });
    }
    const b = this.bomb;
    let timeLeft = 0;
    if (this.state === 'freeze' || this.state === 'live' || this.state === 'end' || this.state === 'matchend') {
      timeLeft = Math.max(0, (this.stateEnd - now) / 1000);
    }
    if (this.state === 'warmup' && this.pendingStart) timeLeft = Math.max(0, (this.pendingStart - now) / 1000);
    const shared = JSON.stringify({
      time: now,
      st: this.state,
      tl: r2(timeLeft),
      rn: this.roundNum,
      sc: this.score,
      bt: Math.max(0, ROUND.buyTime - (now - this.liveStart) / 1000),
      bomb: {
        s: b.state, x: r2(b.x), y: r2(b.y), z: r2(b.z), site: b.site,
        tl: b.state === 'planted' ? r2(Math.max(0, (b.explodeAt - now) / 1000)) : 0,
      },
      pl: players,
      g: this.grenades.map((g) => ({ i: g.id, k: g.kind, b: g.b, x: r2(g.x), y: r2(g.y), z: r2(g.z) })),
      sm: this.smokes.map((s) => ({ i: s.id, x: r2(s.x), y: r2(s.y), z: r2(s.z), tl: r2((s.until - now) / 1000) })),
      map: this.mapId,
      vt: this.voteTally(),
      bc: { n: this.botCfg.n, f: this.botCfg.fill ? 1 : 0, d: this.botCfg.diff },
      mc: this.mapChange ? { id: this.mapChange.id, tl: this.mapChange.at ? r2(Math.max(0, (this.mapChange.at - now) / 1000)) : -1 } : null,
    });
    for (const p of this.players.values()) {
      if (p.ws.readyState !== 1) continue;
      const me = {
        hp: Math.max(0, p.hp), ar: p.armor, $: p.money, cur: p.current,
        pri: p.primary, sec: p.secondary, nd: p.nades, ammo: p.ammo, vote: p.vote,
        rl: p.reloadUntil ? r2(Math.max(0, (p.reloadUntil - now) / 1000)) : 0,
        ack: p.ackShot, tp: p.tp, buy: this.canBuy(p) ? 1 : 0,
        plant: r2(p.plantProgress), defuse: r2(p.defuseProgress),
        site: p.alive && p.hasBomb ? this.siteAt(p) : null, kb: p.killedBy,
        air: p.air ? 1 : 0, ks: p.streak || 0, syw: r3(p.spawnYaw || 0),
      };
      p.ws.send('{"t":"snap","s":' + shared + ',"me":' + JSON.stringify(me) + '}');
    }
  }
}

// ---------------------------------------------------------------- spuštění
const game = new Game();
const server = http.createServer(serveStatic);
const wss = new WebSocketServer({ server, maxPayload: 16 * 1024 });

wss.on('connection', (ws) => {
  // limit platí pro připojené hráče (viz join); tady jen tvrdý strop otevřených spojení
  if (game.players.size - game.botTotal() >= MAX_PLAYERS * 3) {
    ws.send(JSON.stringify({ t: 'full' }));
    ws.close();
    return;
  }
  const p = game.addPlayer(ws);
  ws.on('message', (data) => {
    let msg;
    try { msg = JSON.parse(data.toString()); } catch { return; }
    try { game.handle(p, msg); } catch (err) { console.error('Chyba při zpracování zprávy:', err); }
  });
  ws.on('close', () => game.removePlayer(p));
  ws.on('error', () => {});
});

setInterval(() => {
  try { game.tick(); } catch (err) { console.error('Chyba v herní smyčce:', err); }
}, 1000 / TICK_RATE);

server.listen(PORT, () => {
  console.log(`🎄 Vánoční střílečka běží na http://localhost:${PORT}`);
  console.log('   Kamarádi ve stejné síti se připojí přes IP adresu tohoto počítače.');
});

export { game, server };
