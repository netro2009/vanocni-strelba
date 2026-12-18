// Test NPC botů: nastavení přes WebSocket, dorovnávání týmů, simulace zápasů na všech mapách
// (falešné hodiny – minuty hry proběhnou za pár sekund). Server běží v tomtéž procesu.
import { setTimeout as sleep } from 'node:timers/promises';
import WebSocket from 'ws';

process.env.PORT = '3996';
process.env.BOTS = '0';
process.env.BOTS_FILL = '1';
const { game, server } = await import('../server.js');
const { MAP_IDS } = await import('../shared/map.js');
const { BOT_MAX } = await import('../shared/constants.js');

let failures = 0;
function check(cond, label) {
  console.log(`${cond ? '✔' : '✘'} ${label}`);
  if (!cond) failures++;
}
const origError = console.error;
let serverErrors = 0;
console.error = (...a) => { serverErrors++; origError(...a); };

class Client {
  constructor() { this.msgs = []; this.snap = null; }
  open() {
    return new Promise((res, rej) => {
      this.ws = new WebSocket('ws://localhost:3996');
      this.ws.on('open', res);
      this.ws.on('error', rej);
      this.ws.on('message', (d) => {
        const m = JSON.parse(d.toString());
        if (m.t === 'welcome') this.id = m.id;
        if (m.t === 'snap') this.snap = m.s; else this.msgs.push(m);
      });
    });
  }
  send(o) { this.ws.send(JSON.stringify(o)); }
}
async function waitFor(fn, ms = 6000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (fn()) return true; await sleep(25); }
  return false;
}
const bots = (team) => [...game.players.values()].filter((p) => p.bot && (!team || p.team === team));

try {
  await sleep(200);
  // ---------------------------------------------------------------- dorovnání a nastavení
  const a = new Client();
  await a.open();
  a.send({ t: 'join', name: 'Elf', team: 'E' });
  check(await waitFor(() => bots('K').length === 1), 'jeden hráč ve Skřítcích → NPC doplní Krampusy (1 : 1)');
  check(await waitFor(() => a.snap && a.snap.pl.some((p) => p.bt === 1) && a.snap.bc && a.snap.bc.f === 1), 'snapshot označí bota a pošle nastavení NPC');
  check(game.joinedCount() === 1, 'boti se nepočítají mezi hráče (hlasování, limit)');

  a.send({ t: 'bots', n: 4, d: 'hard' });
  check(await waitFor(() => game.botCfg.n === 4 && game.botCfg.diff === 'hard'), 'nastavení počtu a obtížnosti přes zprávu');
  check(await waitFor(() => bots('E').length === 2 && bots('K').length === 3), '4 NPC + dorovnání → Skřítci 1+2, Krampusové 0+3');
  check(a.msgs.some((m) => m.t === 'chat' && m.sys && m.m.includes('nastavil NPC')), 'změna nastavení se oznámí v chatu');

  await sleep(350);
  a.send({ t: 'bots', fill: false });
  check(await waitFor(() => !game.botCfg.fill && bots().length === 4), 'bez dorovnávání zůstane přesně 4 NPC');
  await sleep(350);
  a.send({ t: 'bots', n: 99 });
  check(await waitFor(() => game.botCfg.n === BOT_MAX), `počet NPC je omezen na ${BOT_MAX}`);
  await sleep(350);
  const before = JSON.stringify(game.botCfg);
  a.send({ t: 'bots', d: 'neexistuje' });
  a.send({ t: 'bots', n: 'x' });
  await sleep(400);
  check(JSON.stringify(game.botCfg) === before, 'neplatné nastavení se ignoruje');

  // druhý člověk nahradí bota v týmu
  await sleep(350);
  a.send({ t: 'bots', n: 0, fill: true });
  check(await waitFor(() => bots().length === 1), 'zpět na 0 NPC s dorovnáním → 1 bot');
  const b = new Client();
  await b.open();
  b.send({ t: 'join', name: 'Kramp', team: 'auto' });
  check(await waitFor(() => game.players.get(b.id) && game.players.get(b.id).team === 'K'), 'automatický tým pošle člověka do týmu s méně lidmi');
  check(await waitFor(() => bots().length === 0), 'když se týmy vyrovnají lidmi, bot odejde');
  b.ws.close();
  check(await waitFor(() => bots('K').length === 1), 'po odchodu hráče bot znovu doplní tým');
  a.ws.close();
  check(await waitFor(() => bots().length === 0), 'bez lidí na serveru nejsou žádní boti');

  // ---------------------------------------------------------------- simulace zápasů
  let T = Date.now();
  const realNow = game.now;
  game.now = () => T;
  game.lastTick = T;
  for (const map of MAP_IDS) {
    if (game.mapId !== map) game.changeMap(map);
    const msgs = [];
    const spec = game.addPlayer({ readyState: 1, send: (d) => { if (!d.startsWith('{"t":"snap"')) msgs.push(JSON.parse(d)); } });
    game.handle(spec, { t: 'join', name: 'Divák', team: 'S' });
    game.botCfg = { n: 10, fill: true, diff: 'normal' };
    let shots = 0;
    const os = game.onShoot;
    game.onShoot = function (p, m) { if (p.bot) shots++; return os.call(this, p, m); };
    let maxTick = 0, total = 0, ticks = 0;
    const t0 = T;
    const travelled = new Map(), last = new Map();
    while (T - t0 < 240000) {
      T += 1000 / 30;
      const s = performance.now();
      game.tick();
      const d = performance.now() - s;
      if (T - t0 > 3000) maxTick = Math.max(maxTick, d);
      total += d; ticks++;
      for (const p of game.players.values()) {
        if (!p.bot) continue;
        const l = last.get(p.id);
        if (p.alive && l && l[2] === p.tp) travelled.set(p.id, (travelled.get(p.id) || 0) + Math.hypot(p.x - l[0], p.z - l[1]));
        last.set(p.id, [p.x, p.z, p.tp]);
      }
    }
    game.onShoot = os;
    const kills = msgs.filter((m) => m.t === 'kill').length;
    const rounds = msgs.filter((m) => m.t === 'roundEnd').length;
    const plants = msgs.filter((m) => m.t === 'planted').length;
    const minMove = Math.min(...bots().map((p) => travelled.get(p.id) || 0));
    console.log(`  ${map}: kola ${rounds}, zabití ${kills}, výstřely ${shots}, položení ${plants}, tick ⌀ ${(total / ticks).toFixed(2)} ms, max ${maxTick.toFixed(1)} ms`);
    check(bots().length === 10, `${map}: 10 NPC (5 : 5)`);
    check(rounds >= 2 && kills >= 8, `${map}: boti dohrají kola a bojují`);
    check(minMove > 60, `${map}: každý bot se pohybuje po mapě (nejméně ${Math.round(minMove)} m)`);
    check(maxTick < 60, `${map}: tick serveru zůstává rychlý`);
    // každý bot musí stát na volném místě (ne ve zdi)
    const { isFree } = await import('../shared/physics.js');
    check(bots().every((p) => !p.alive || isFree({ x: p.x, y: p.y + 0.03, z: p.z }, 0.35, 1.7)), `${map}: žádný bot není ve zdi`);
    game.removePlayer(spec);
    game.botsAt = 0;
    game.tick();
  }
  game.now = realNow;
  check(bots().length === 0, 'po odchodu diváka boti zmizí');
  check(serverErrors === 0, 'server nehlásil žádné chyby');
} catch (err) {
  console.error(err);
  failures++;
} finally {
  server.close();
  console.log(failures ? `\n${failures} testů selhalo` : '\nVšechny testy prošly ✔');
  process.exit(failures ? 1 : 0);
}
