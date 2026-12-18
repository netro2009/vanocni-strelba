// Test náletu: série zabití → nálet → bomby zasáhnou cíl. Server běží v tomtéž procesu.
import { setTimeout as sleep } from 'node:timers/promises';
import WebSocket from 'ws';

process.env.PORT = '3997';
const { game, server } = await import('../server.js');
game.botCfg = { n: 0, fill: false, diff: 'normal' }; // test bez NPC
const { AIRSTRIKE, PLAYER } = await import('../shared/constants.js');
const { isFree, lineOfSight } = await import('../shared/physics.js');

let failures = 0;
function check(cond, label) {
  console.log(`${cond ? '✔' : '✘'} ${label}`);
  if (!cond) failures++;
}
const origError = console.error;
let serverErrors = 0;
console.error = (...a) => { serverErrors++; origError(...a); };

class Client {
  constructor() { this.msgs = []; this.me = null; }
  open() {
    return new Promise((res, rej) => {
      this.ws = new WebSocket('ws://localhost:3997');
      this.ws.on('open', res);
      this.ws.on('error', rej);
      this.ws.on('message', (d) => {
        const m = JSON.parse(d.toString());
        if (m.t === 'welcome') this.id = m.id;
        if (m.t === 'snap') this.me = m.me; else this.msgs.push(m);
      });
    });
  }
  send(o) { this.ws.send(JSON.stringify(o)); }
  has(t, pred = () => true) { return this.msgs.some((m) => m.t === t && pred(m)); }
}
async function waitFor(fn, ms = 8000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (fn()) return true; await sleep(25); }
  return false;
}

try {
  await sleep(300);
  const a = new Client(); const b = new Client();
  await a.open(); await b.open();
  a.send({ t: 'join', name: 'Elf', team: 'E' });
  b.send({ t: 'join', name: 'Kramp', team: 'K' });
  await waitFor(() => a.id && b.id && game.players.get(a.id)?.alive && game.players.get(b.id)?.alive);
  game.pendingStart = Date.now() + 120000; // zůstaň v rozcvičce
  const pa = game.players.get(a.id), pb = game.players.get(b.id);

  // nálet bez série nejde
  a.send({ t: 'air', x: pb.x, z: pb.z });
  await sleep(200);
  check(!a.has('air') && game.strikes.length === 0, 'bez série nálet nejde přivolat');

  // série 4 zabití
  for (let i = 0; i < AIRSTRIKE.streak; i++) {
    game.kill(pb, pa, 'pistol', false);
    game.spawnPlayer(pb);
  }
  check(await waitFor(() => a.has('airReady')), 'po sérii zabití přišlo „nálet připraven“');
  check(await waitFor(() => a.me && a.me.air === 1), 'snapshot hlásí připravený nálet');

  // smrt sérii vynuluje (u druhého hráče)
  game.kill(pa, pb, 'pistol', false); game.spawnPlayer(pa);
  game.kill(pb, pa, 'pistol', false); game.spawnPlayer(pb);
  check(pb.streak === 0 && pa.air === 1, 'smrt nuluje sérii, připravený nálet zůstává');

  // krampa postav na volné místo 35–60 m od elfa, s volnou oblohou nad sebou
  let placed = false;
  for (let r = 35; r <= 60 && !placed; r += 5) {
    for (let k = 0; k < 24 && !placed; k++) {
      const ang = k / 24 * Math.PI * 2;
      const x = pa.x + Math.sin(ang) * r, z = pa.z + Math.cos(ang) * r;
      if (Math.abs(x) > 50 || Math.abs(z) > 50) continue;
      if (isFree({ x, y: 0, z }, PLAYER.radius + 0.3, PLAYER.height) && lineOfSight([x, 1, z], [x, 40, z])) {
        pb.x = x; pb.y = 0; pb.z = z; placed = true;
      }
    }
  }
  check(placed, 'krampus postaven na volné místo');
  const hpBefore = pb.hp;
  a.send({ t: 'air', x: pb.x, z: pb.z });
  check(await waitFor(() => b.has('air') && a.has('air')), 'všichni dostali oznámení o náletu');
  const airMsg = b.msgs.find((m) => m.t === 'air');
  check(airMsg && airMsg.n === AIRSTRIKE.bombs && Math.abs(airMsg.x - pb.x) < 0.05, 'zpráva o náletu má cíl a počet bomb');
  check(pa.air === 0, 'nálet se spotřeboval');
  a.send({ t: 'air', x: pb.x, z: pb.z });
  await sleep(200);
  check(game.strikes.length === 1, 'druhý nálet hned znovu nejde');
  await sleep(AIRSTRIKE.delay * 1000 - 600);
  check(pb.alive && pb.hp === hpBefore, 'před dopadem bez poškození (čas na útěk)');
  check(await waitFor(() => b.has('boom', (m) => m.k === 'air'), 4000), 'bomby vybuchují');
  check(await waitFor(() => b.has('kill', (m) => m.w === 'air' && m.v === b.id && m.k === a.id), 4000), 'krampus zabit náletem, zabití patří elfovi');
  await waitFor(() => game.strikes.length === 0, 3000);
  const booms = b.msgs.filter((m) => m.t === 'boom' && m.k === 'air').length;
  check(booms === AIRSTRIKE.bombs, `dopadlo všech ${AIRSTRIKE.bombs} bomb (${booms})`);
  check(pa.alive, 'elf (daleko) přežil');

  // volající je proti vlastnímu náletu imunní
  pa.air = 1;
  a.send({ t: 'air', x: pa.x, z: pa.z });
  await waitFor(() => game.strikes.length === 1, 2000);
  await waitFor(() => game.strikes.length === 0, 6000);
  check(pa.alive && pa.hp === 100, 'nálet na vlastní pozici volajícího nezraní');
  // spoluhráč není zasažen, bomby jsou v mapě
  const ok = b.msgs.filter((m) => m.t === 'boom' && m.k === 'air').every((m) => Math.abs(m.x) < 200 && Math.abs(m.z) < 200 && m.y >= 0);
  check(ok, 'výbuchy jsou na mapě a nad zemí');

  // nálet mimo mapu se ořízne
  pa.air = 1;
  game.spawnPlayer(pb);
  a.send({ t: 'air', x: 99999, z: -99999 });
  await waitFor(() => game.strikes.length === 1, 2000);
  const s = game.strikes[0];
  check(s && Math.hypot(s.x - pa.x, s.z - pa.z) <= AIRSTRIKE.maxRange + 0.01, 'vzdálený cíl je omezený dosahem');
  // neplatná data
  pa.air = 1;
  a.send({ t: 'air', x: 'x', z: null });
  a.send({ t: 'air' });
  await sleep(200);
  check(pa.air === 1, 'neplatná zpráva nálet nespotřebuje');
  // bezpečnost: neplatný nákup, rychlost střelby, rychlost pohybu, HTTP
  const money0 = pa.money;
  for (const item of ['constructor', '__proto__', 'toString', 'knife']) a.send({ t: 'buy', item });
  await sleep(200);
  check(Number.isFinite(pa.money) && pa.money === money0 && pa.primary !== 'constructor', 'nákup neexistující věci peníze nerozbije');
  {
    const res = await fetch('http://localhost:3997/%00');
    check(res.status === 400, 'požadavek /%00 vrátí 400 a server nespadne');
    const ok = await fetch('http://localhost:3997/health');
    check(ok.status === 200, 'server po něm dál běží');
  }
  {
    // 60 zpráv po 1,2 m během ~0,3 s nesmí hráče posunout o desítky metrů
    game.spawnPlayer(pa);
    await sleep(100);
    const x0 = pa.x, z0 = pa.z;
    for (let i = 1; i <= 60; i++) {
      a.send({ t: 'in', x: x0 + i * 0.15, y: 0, z: z0, yw: 0, pt: 0 });
      await sleep(5);
    }
    await sleep(150);
    const moved = Math.hypot(pa.x - x0, pa.z - z0);
    check(moved < 8, `častější zprávy nezrychlí pohyb (posun ${moved.toFixed(1)} m)`);
  }
  {
    // pistole: zprávy o výstřelu rychleji, než zbraň střílí, se zahodí
    game.spawnPlayer(pa);
    pa.current = 'pistol';
    const mag0 = pa.ammo.pistol.mag;
    for (let i = 0; i < 6; i++) { a.send({ t: 'shoot', seq: 1000 + i, dirs: [[0, -1, 0]] }); await sleep(20); }
    await sleep(150);
    check(mag0 - pa.ammo.pistol.mag <= 1, `rychlá palba nad limit zbraně neprojde (vystřeleno ${mag0 - pa.ammo.pistol.mag})`);
  }
  // hlasování během zápasu: změna až po skončení kola
  game.startMatch();
  await sleep(100);
  a.send({ t: 'vote', map: 'jezero' });
  await sleep(150);
  check(!game.mapChange, 'jeden hlas ze dvou není většina');
  b.send({ t: 'vote', map: 'jezero' });
  check(await waitFor(() => game.mapChange && game.mapChange.id === 'jezero', 2000), 'většina během zápasu → změna naplánovaná');
  check(game.mapChange && game.mapChange.at === 0 && game.mapId === 'vesnice', 'během kola se mapa nemění');
  check(await waitFor(() => a.has('announce', (m) => /po tomto kole/.test(m.text)), 2000), 'hráči dostali oznámení „po tomto kole“');
  game.state = 'live';
  game.endRound('E', 'elim');
  game.stateEnd = Date.now() - 1;
  check(await waitFor(() => game.mapId === 'jezero', 3000), 'po konci kola se mapa změnila');
  check(await waitFor(() => a.has('map', (m) => m.id === 'jezero'), 2000), 'klienti dostali zprávu o nové mapě');
  check(game.state === 'warmup' && !game.mapChange, 'nová mapa začíná rozcvičkou');
  check(serverErrors === 0, 'server nevypsal žádnou chybu');
  a.ws.close(); b.ws.close();
} catch (err) {
  console.log('✘ výjimka', err);
  failures++;
}
server.close();
console.log(failures ? `\n${failures} test(ů) selhalo ✘` : '\nVšechny testy prošly ✔');
process.exit(failures ? 1 : 0);
