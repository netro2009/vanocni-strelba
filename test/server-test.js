// Automatický test herního serveru: spustí server a simuluje dva hráče.
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import WebSocket from 'ws';
import { ECON } from '../shared/constants.js';

const PORT = 3999;
const srv = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: String(PORT), BOTS: '0', BOTS_FILL: '0' }, stdio: ['ignore', 'pipe', 'pipe'] });
let srvErr = '';
srv.stderr.on('data', (d) => { srvErr += d; process.stderr.write(d); });

let failures = 0;
function check(cond, label) {
  console.log(`${cond ? '✔' : '✘'} ${label}`);
  if (!cond) failures++;
}

class Client {
  constructor(name) {
    this.name = name;
    this.msgs = [];
    this.snap = null;
    this.me = null;
  }
  open() {
    return new Promise((res, rej) => {
      this.ws = new WebSocket(`ws://localhost:${PORT}`);
      this.ws.on('open', res);
      this.ws.on('error', rej);
      this.ws.on('message', (d) => {
        const m = JSON.parse(d.toString());
        if (m.t === 'welcome') this.id = m.id;
        if (m.t === 'snap') { this.snap = m.s; this.me = m.me; } else this.msgs.push(m);
      });
    });
  }
  send(o) { this.ws.send(JSON.stringify(o)); }
  self() { return this.snap && this.snap.pl.find((p) => p.i === this.id); }
  has(t, pred = () => true) { return this.msgs.some((m) => m.t === t && pred(m)); }
}

async function waitFor(fn, ms = 15000, label = '') {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (fn()) return true;
    await sleep(30);
  }
  console.log('   (vypršel čas: ' + label + ')');
  return false;
}

try {
  await sleep(600);
  // statické soubory
  for (const url of ['/', '/style.css', '/js/main.js', '/js/world.js', '/js/hud.js', '/js/audio.js', '/shared/map.js', '/vendor/three.module.js', '/vendor/three.core.js', '/health']) {
    const r = await fetch(`http://localhost:${PORT}${url}`);
    check(r.status === 200, `HTTP ${url} → ${r.status}`);
  }
  const trav = await fetch(`http://localhost:${PORT}/shared/..%2Fserver.js`);
  check(trav.status !== 200, `ochrana proti ../ v cestě (${trav.status})`);

  const a = new Client('Alfa');
  const b = new Client('Beta');
  await a.open();
  await b.open();
  a.send({ t: 'join', name: 'Alfa<script>', team: 'E', cos: { skin: { E: 'santa', K: 'neexistuje' }, wraps: { pistol: 'gold', rifle: 'hack' } } });
  await waitFor(() => a.self() && a.self().a, 3000, 'spawn A');
  check(a.self() && a.self().a === 1 && a.self().tm === 'E', 'hráč A je ve hře za skřítky (rozcvička)');
  check(a.self() && a.self().n === 'Alfascript', 'jméno je očištěné od < >');
  check(a.snap.st === 'warmup', 'stav = rozcvička');
  check(a.self().sk === 'santa' && a.self().wr === 'gold', `skin a wrap ve snapshotu (${a.self().sk}, ${a.self().wr})`);
  check(a.snap.map === 'vesnice', 'výchozí mapa vesnice');
  // hlasování o mapě během rozcvičky (1 hráč = většina)
  a.send({ t: 'vote', map: 'dilna' });
  check(await waitFor(() => a.snap.mc && a.snap.mc.id === 'dilna' && a.snap.mc.tl > 0, 2000), 'většina → odpočet změny mapy');
  check(a.snap.map === 'vesnice', 'během odpočtu se hraje dál stará mapa');
  // zrušení hlasu odpočet zastaví (hlasovat jde nejvýš jednou za 0,4 s)
  await sleep(450);
  a.send({ t: 'vote', map: 'dilna' });
  check(await waitFor(() => a.snap.mc === null, 2000), 'opětovný klik hlas zruší a změna se zastaví');
  await sleep(450);
  a.send({ t: 'vote', map: 'dilna' });
  check(await waitFor(() => a.snap.map === 'dilna', 8000), 'po odpočtu se přepnulo na Santovu dílnu');
  check(a.snap.mc === null && a.me.vote === null, 'po změně jsou hlasy vynulované');
  check(await waitFor(() => a.self() && a.self().a === 1, 2000), 'po změně mapy hráč znovu ožil');
  await sleep(450);
  a.send({ t: 'vote', map: 'vesnice' });
  check(await waitFor(() => a.snap.map === 'vesnice', 8000), 'a zpět na vesnici');
  await waitFor(() => a.self() && a.self().a === 1, 2000);
  await sleep(450);
  a.send({ t: 'vote', map: 'neexistuje' });
  await sleep(450);
  a.send({ t: 'vote', map: { x: 1 } });
  await sleep(450);
  a.send({ t: 'vote', map: 'constructor' });
  await new Promise((r) => setTimeout(r, 200));
  check(a.snap.mc === null && a.me.vote === null, 'neplatný hlas se ignoruje');
  a.msgs.length = 0;

  b.send({ t: 'join', name: 'Beta', team: 'K' });
  check(await waitFor(() => a.has('announce', (m) => /začíná/.test(m.text)), 3000, 'oznámení'), 'oznámení o startu zápasu');
  check(await waitFor(() => a.snap && a.snap.st === 'freeze', 9000, 'freeze'), 'zápas začal → nákupní čas (freeze)');
  check(a.me.$ === 800 && b.me.$ === 800, `startovní peníze 800 (A=${a.me.$}, B=${b.me.$})`);
  check(b.has('notice', (m) => m.text.includes('bombu')), 'Krampus dostal bombu');
  check(b.self().b === 1, 'bomba je u hráče B');

  // nákup
  a.send({ t: 'buy', item: 'magnum' });
  await waitFor(() => a.me.sec === 'magnum', 2000, 'nákup');
  check(a.me.sec === 'magnum' && a.me.$ === 100, `nákup magnum (peníze ${a.me.$})`);
  a.send({ t: 'buy', item: 'rifle' });
  await waitFor(() => a.has('notice', (m) => m.text.includes('peněz')), 2000);
  check(a.has('notice', (m) => m.text.includes('peněz')), 'nedostatek peněz odmítnut');

  check(await waitFor(() => a.snap.st === 'live', 9000, 'live'), 'kolo běží (live)');

  // Postavíme hráče proti sobě na volném místě a A střelí B do hlavy.
  // Volné místo na náměstí před kamenným mostem (vesnice) – A na z=-20, B na z=-13
  const place = async (c, x, z) => {
    for (let step = 0; step < 500; step++) {
      const s = c.self();
      const dx = x - s.x, dz = z - s.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.05) break;
      const k = Math.min(1, 0.25 / d);
      c.send({ t: 'in', x: s.x + dx * k, y: 0, z: s.z + dz * k, yw: 0, pt: 0, c: 0, u: 0 });
      await sleep(40);
    }
  };
  const route = async (c, pts) => { for (const [x, z] of pts) await place(c, x, z); };
  await Promise.all([
    route(a, [[11.5, -44], [11.5, -24], [0, -20]]),
    route(b, [[20, 49], [47, 49], [47, -5], [6, -5], [0, -13]]),
  ]);
  await sleep(300);
  check(Math.abs(a.self().z + 20) < 0.2 && Math.abs(b.self().z + 13) < 0.2, `pozice nastaveny (A z=${a.self().z}, B z=${b.self().z})`);

  // anti-teleport
  const before = a.me.tp;
  a.send({ t: 'in', x: 30, y: 0, z: 30, yw: 0, pt: 0, c: 0, u: 0 });
  await waitFor(() => a.me.tp !== before, 1500);
  check(a.me.tp !== before && Math.abs(a.self().x) < 0.5, 'teleport odmítnut, hráč vrácen');

  // Hlava B: oko A na y=1.62, hlava B na y=1.6, vzdálenost 7 m ve směru +z
  const head = (dy) => { const d = [0, dy, 7]; const l = Math.hypot(...d); return d.map((v) => v / l); };
  a.send({ t: 'switch', w: 'magnum' });
  await sleep(350);
  a.send({ t: 'shoot', seq: 1, time: Date.now(), dirs: [head(1.6 - 1.62)] });
  check(await waitFor(() => a.has('hit'), 2000, 'hit'), 'zásah zaregistrován');
  const hit = a.msgs.find((m) => m.t === 'hit');
  check(hit && hit.h === 1 && hit.k === 1, `zásah do hlavy zabil (poškození ${hit && hit.d})`);
  check(await waitFor(() => a.has('kill'), 2000), 'zpráva o zabití rozeslána');
  await waitFor(() => a.me.ammo.magnum && a.me.ammo.magnum.mag === 6, 1000);
  check(a.me.ammo.magnum.mag === 6, `ubyl náboj (${a.me.ammo.magnum.mag}/7)`);
  check(await waitFor(() => a.has('roundEnd'), 3000, 'roundEnd'), 'konec kola po vyřazení');
  const re = a.msgs.find((m) => m.t === 'roundEnd');
  check(re && re.w === 'E' && re.score.E === 1, 'skřítci vedou 1:0');
  check(await waitFor(() => a.me.$ === 100 + 300 + ECON.winElim, 2000), `odměny: zabití + výhra (A má $${a.me.$})`);
  check(b.me.$ === 800 + 1400, `prohra: $1400 (B má $${b.me.$})`);
  check(b.has('kill') && b.self().a === 0, 'B je mrtvý');

  // nové kolo – B znovu ožije, A si nechá magnum
  check(await waitFor(() => a.has('round', (m) => m.n === 2), 9000, 'kolo 2'), 'začalo 2. kolo');
  await sleep(200);
  check(b.self().a === 1 && a.me.sec === 'magnum' && b.me.sec === 'pistol', 'přeživší si nechal zbraň, mrtvý začíná s pistolí');

  // granát: B v nákupní době koupí granát
  b.send({ t: 'buy', item: 'grenade' });
  await waitFor(() => b.me.nd.grenade === 1, 2000);
  check(b.me.nd.grenade === 1, 'nákup granátu');
  b.send({ t: 'switch', w: 'grenade' });
  await waitFor(() => b.me.cur === 'grenade', 1000);
  check(b.me.cur === 'grenade', 'přepnutí na granát');
  await waitFor(() => a.snap.st === 'live', 9000);
  b.send({ t: 'throw', dir: [0, 0.3, -1] });
  check(await waitFor(() => a.snap.g.length > 0, 1500), 'granát letí');
  check(await waitFor(() => a.has('boom'), 3000), 'granát vybuchl');
  check(b.me.nd.grenade === 0 && b.me.cur !== 'grenade', 'granát spotřebován, zbraň přepnuta');

  // sněhová clona a prskavka (B má po nákupu granátu ještě peníze?)
  b.send({ t: 'buy', item: 'smoke' });
  b.send({ t: 'buy', item: 'flash' });
  await waitFor(() => b.me.nd.smoke === 1 && b.me.nd.flash === 1, 2000);
  check(b.me.nd.smoke === 1 && b.me.nd.flash === 1, `nákup kouře a prskavky (peníze ${b.me.$})`);
  b.send({ t: 'switch', w: 'smoke' });
  await waitFor(() => b.me.cur === 'smoke', 1000);
  await sleep(700);
  b.send({ t: 'throw', dir: [0, 0.2, -1], power: 'near', vel: [0, 0, 0] });
  check(await waitFor(() => a.has('smoke'), 3000), 'sněhová clona se rozvinula');
  check(await waitFor(() => a.snap.sm.length === 1 && a.snap.sm[0].tl > 10, 1000), 'kouř je ve snapshotu a trvá');
  check(b.me.cur === 'flash', 'po hodu se vybral další granát (prskavka)');
  await sleep(700);
  b.send({ t: 'throw', dir: [0, 0.2, -1], power: 'far', vel: [0, 0, 0] });
  check(await waitFor(() => a.has('flash'), 3000), 'prskavka vybuchla');

  // chat
  a.send({ t: 'chat', m: 'Veselé Vánoce!' });
  check(await waitFor(() => b.has('chat', (m) => m.m === 'Veselé Vánoce!'), 1500), 'chat funguje');

  // přebíjení
  a.send({ t: 'switch', w: 'pistol' });
  await sleep(100);
  a.send({ t: 'switch', w: 'magnum' });
  await sleep(300);
  a.send({ t: 'shoot', seq: 5, time: Date.now(), dirs: [[0, -1, 0]] });
  await waitFor(() => a.me.ammo.magnum.mag === 6, 1000);
  check(a.me.ammo.magnum.mag === 6, 'výstřel do země');
  a.send({ t: 'reload' });
  await waitFor(() => a.me.rl > 0, 1000);
  check(a.me.rl > 0, 'přebíjení začalo');
  await waitFor(() => a.me.rl === 0, 4000);
  check(a.me.ammo.magnum.mag === 7, `přebito (${a.me.ammo.magnum.mag}/7, rezerva ${a.me.ammo.magnum.res})`);

  // odchod hráče → rozcvička
  b.ws.close();
  check(await waitFor(() => a.snap.st === 'warmup', 3000), 'po odchodu soupeře zpět do rozcvičky');
  a.ws.close();
} catch (e) {
  console.error(e);
  failures++;
}
srv.kill();
check(!/Chyba/.test(srvErr), 'server nevypsal žádnou chybu');
console.log(failures ? `\n${failures} test(ů) selhalo` : '\nVšechny testy prošly ✔');
process.exit(failures ? 1 : 0);
