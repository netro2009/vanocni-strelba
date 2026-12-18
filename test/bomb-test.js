// Automatický test herního serveru: spustí server a simuluje dva hráče.
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import WebSocket from 'ws';

const PORT = 3998;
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
  const a = new Client('Elf'); const b = new Client('Kramp');
  await a.open(); await b.open();
  a.send({ t: 'join', name: 'Elf', team: 'E' });
  b.send({ t: 'join', name: 'Kramp', team: 'K' });
  check(await waitFor(() => a.snap && a.snap.st === 'live', 20000, 'live'), 'kolo běží');
  const place = async (c, x, z) => {
    for (let step = 0; step < 500; step++) {
      const s = c.self();
      const dx = x - s.x, dz = z - s.z; const d = Math.hypot(dx, dz);
      if (d < 0.05) break;
      const k = Math.min(1, 0.25 / d);
      c.send({ t: 'in', x: s.x + dx * k, y: 0, z: s.z + dz * k, yw: 0, pt: 0, c: 0, u: 0 });
      await sleep(40);
    }
  };
  const route = async (c, pts) => { for (const [x, z] of pts) await place(c, x, z); };
  const tpB = b.me.tp;
  await route(b, [[-20, 49], [-47, 49], [-47, 12], [-40, 8], [-40, -6], [-42, -6], [-42, -14], [-42.5, -24], [-40, -27]]);
  check(b.me.tp === tpB, 'cesta Krampuse bez nárazu do zdi');
  check(Math.hypot(b.self().x + 40, b.self().z + 27) < 0.3, 'Krampus na stanovišti A');
  const hold = setInterval(() => { const s = b.self(); b.send({ t: 'in', x: s.x, y: s.y, z: s.z, yw: 0, pt: 0, c: 0, u: 1 }); }, 33);
  check(await waitFor(() => a.has('planted'), 5000, 'plant'), 'bomba položena');
  clearInterval(hold);
  check(a.has('planted', (m) => m.site === 'A'), 'na stanovišti A');
  check(a.snap.bomb.s === 'planted' && a.snap.bomb.tl > 30, `odpočet běží (${a.snap.bomb.tl} s)`);
  const tpA = a.me.tp;
  await route(a, [[-8, -46], [-38, -46], [-38, -40], [-39.5, -28.5]]);
  check(a.me.tp === tpA, 'cesta skřítka bez nárazu do zdi');
  const holdA = setInterval(() => { const s = a.self(); a.send({ t: 'in', x: s.x, y: s.y, z: s.z, yw: 0, pt: 0, c: 0, u: 1 }); }, 33);
  check(await waitFor(() => a.me.defuse > 0, 2000), 'zneškodňování začalo');
  check(await waitFor(() => a.has('defused'), 9000, 'defuse'), 'bomba zneškodněna');
  clearInterval(holdA);
  check(await waitFor(() => a.has('roundEnd', (m) => m.w === 'E'), 2000), 'skřítci vyhráli kolo');
  a.ws.close(); b.ws.close();
} catch (e) { console.error(e); failures++; }
srv.kill();
check(!/Chyba/.test(srvErr), 'server nevypsal žádnou chybu');
console.log(failures ? `\n${failures} test(ů) selhalo` : '\nVšechny testy prošly ✔');
process.exit(failures ? 1 : 0);
