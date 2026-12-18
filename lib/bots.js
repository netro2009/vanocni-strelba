// NPC boti – běží jen na serveru. Používají stejná pravidla jako hráči:
// pohyb přes sdílenou fyziku, střelba přes Game.onShoot, nákup přes Game.onBuy, bomba přes p.use.
import { PLAYER, WEAPONS, NADES, AIRSTRIKE, BOT_DIFFS, BOT_DIFF_IDS, BOT_MAX } from '../shared/constants.js';
import { SITES, SPAWNS, WORLD } from '../shared/map.js';
import { movePlayer, isFree, lineOfSight, onIce } from '../shared/physics.js';
import { SKINS, WRAPS, WRAPPABLE } from '../shared/cosmetics.js';
import { buildNav, buildGraph, fieldTo, astar, locate, CELL } from './nav.js';

// obtížnosti a limit jsou ve sdílených konstantách (prohlížeč z nich kreslí nabídku)
export { BOT_DIFFS, BOT_DIFF_IDS, BOT_MAX };

const NAMES = {
  E: ['Jiskra', 'Cinkálek', 'Perníček', 'Rolnička', 'Vločka', 'Šiška', 'Cukrátko', 'Hvězdička', 'Zvoneček', 'Mašlička', 'Purkrabí', 'Jmelí'],
  K: ['Uhlík', 'Rohatec', 'Chlupáč', 'Řetízek', 'Saze', 'Brumla', 'Pařát', 'Škvár', 'Kopyto', 'Mračoun', 'Čertík', 'Popel'],
};

const TAU = Math.PI * 2;
const wrapAng = (a) => { a %= TAU; if (a > Math.PI) a -= TAU; if (a < -Math.PI) a += TAU; return a; };
const rnd = (a, b) => a + Math.random() * (b - a);
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5; // přibližně normální, |x| ≤ 1
const yawTo = (dx, dz) => Math.atan2(-dx, -dz); // stejná konvence jako klient: dopředu = (-sin, -cos)

export function botName(team, taken) {
  const list = NAMES[team] || NAMES.E;
  const free = list.filter((n) => !taken.has('🤖 ' + n));
  const n = free.length ? free[Math.floor(Math.random() * free.length)] : list[Math.floor(Math.random() * list.length)] + ' ' + (2 + Math.floor(Math.random() * 98));
  return '🤖 ' + n;
}

export function botCosmetics() {
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const wraps = {};
  for (const w of WRAPPABLE) if (Math.random() < 0.35) wraps[w] = pick(WRAPS).id;
  return { skin: { E: pick(SKINS.E).id, K: pick(SKINS.K).id }, wraps };
}

// ------------------------------------------------------------------ mozek všech botů
export class BotBrain {
  constructor(game) {
    this.game = game;
    this.mapKey = null;
    this.nav = null;
    this.g = null;
    this.fields = {};
    this.pathBudget = 0;
    this.fieldBudget = 0;
    this.dyn = new Map(); // pole vzdáleností k proměnlivým cílům (bomba)
    this.plan = { round: -1, K: 'A' };
  }

  // navigační síť se staví až když jsou boti potřeba (a znovu po změně mapy)
  ensure() {
    if (this.mapKey === WORLD.id && this.nav) return;
    this.mapKey = WORLD.id;
    this.nav = buildNav();
    this.g = buildGraph(this.nav);
    this.fields = {};
    this.dyn = new Map();
    for (const [name, s] of Object.entries(SITES)) {
      // cíl = všechna místa uvnitř stanoviště, kde jde položit bombu (y < 2,5)
      const goals = [];
      for (let st = 0; st < this.g.total; st++) {
        if (this.g.y[st] < 2.4 && Math.hypot(this.g.x[st] - s.x, this.g.z[st] - s.z) < s.r - 1.6 && this.g.start[st + 1] > this.g.start[st]) goals.push(st);
      }
      this.fields['site:' + name] = fieldTo(this.g, goals);
    }
  }

  get cfg() { return BOT_DIFFS[this.game.botCfg.diff] || BOT_DIFFS.normal; }

  // ------------------------------------------------ události ze hry
  hear(shooter) {
    const now = this.game.now();
    for (const p of this.game.players.values()) {
      if (!p.bot || !p.alive || !p.ai || p.team === shooter.team) continue;
      const d = Math.hypot(p.x - shooter.x, p.z - shooter.z);
      if (d > this.cfg.hear) continue;
      p.ai.heard = { x: shooter.x, y: shooter.y, z: shooter.z, t: now, id: shooter.id };
    }
  }

  hurt(victim, attacker) {
    if (!victim.ai || !attacker || attacker === victim) return;
    victim.ai.heard = { x: attacker.x, y: attacker.y, z: attacker.z, t: this.game.now(), id: attacker.id, hurt: true };
  }

  flash(pos) {
    const now = this.game.now();
    for (const p of this.game.players.values()) {
      if (!p.bot || !p.alive || !p.ai) continue;
      const eye = this.game.eye(p);
      const dx = pos[0] - eye[0], dy = pos[1] - eye[1], dz = pos[2] - eye[2];
      const d = Math.hypot(dx, dy, dz);
      if (d > 22 || !lineOfSight(eye, pos)) continue;
      const cp = Math.cos(p.pitch);
      const dot = (-Math.sin(p.yaw) * cp * dx + Math.sin(p.pitch) * dy - Math.cos(p.yaw) * cp * dz) / (d || 1);
      if (dot < 0.25) continue;
      const sec = (0.6 + 2.6 * (1 - d / 22)) * (0.4 + 0.6 * dot);
      p.ai.blindUntil = Math.max(p.ai.blindUntil || 0, now + sec * 1000);
    }
  }

  // ------------------------------------------------ hlavní smyčka
  update(dt, now) {
    let any = false;
    for (const p of this.game.players.values()) if (p.bot) { any = true; break; }
    if (!any) return;
    this.ensure();
    this.pathBudget = 3; // nejvýš 3 hledání cesty a 1 pole vzdáleností za tick
    this.fieldBudget = 1;
    const game = this.game;
    if (this.plan.round !== game.roundNum) {
      const names = Object.keys(SITES);
      this.plan = { round: game.roundNum, K: names[Math.floor(Math.random() * names.length)] || 'A' };
    }
    let idx = 0;
    for (const p of game.players.values()) {
      if (!p.bot) continue;
      if (!p.ai) p.ai = newAi();
      const ai = p.ai;
      ai.idx = idx++;
      if (!p.alive || !p.team) { p.use = false; continue; }
      if (ai.tp !== p.tp) resetLife(p, now);
      try {
        this.updateBot(p, dt, now);
      } catch (err) {
        console.error('Chyba bota:', err);
        p.use = false;
      }
    }
  }

  updateBot(p, dt, now) {
    const game = this.game;
    const ai = p.ai;
    const cfg = this.cfg;

    // nákup (na začátku života / kola u spawnu)
    if (ai.boughtTp !== p.tp && now >= ai.buyAt && game.canBuy(p)) { this.buy(p); ai.boughtTp = p.tp; }
    if (game.state === 'freeze') {
      p.use = false;
      ai.vx = ai.vz = 0;
      this.turnTo(p, ai.lookYaw ?? p.yaw, 0, dt, cfg.turn * 0.6);
      this.pickWeapon(p, null);
      return;
    }
    if (!game.canFight()) return;

    // vnímání a rozhodování 10× za sekundu (rozložené mezi boty)
    if (now >= ai.thinkAt) {
      ai.thinkAt = now + 90 + Math.random() * 30;
      this.perceive(p, now, cfg);
      this.decide(p, now, cfg);
      this.steer(p);
    }

    const tgt = ai.target ? game.players.get(ai.target) : null;
    const engaged = !!(tgt && tgt.alive && ai.visible);
    this.pickWeapon(p, engaged ? tgt : null);
    this.aim(p, tgt, engaged, dt, now, cfg);
    // zpětný ráz se vrací, jakmile bot chvíli nestřílí
    if (now - (ai.shotAt || 0) > 140) ai.recoil *= Math.exp(-dt * 9);
    if (engaged) this.shoot(p, tgt, dt, now, cfg);
    else ai.burstN = 0;
    this.reloadIfIdle(p, engaged);
    this.move(p, dt, now, engaged, cfg);
  }

  // ------------------------------------------------ vnímání
  perceive(p, now, cfg) {
    const game = this.game;
    const ai = p.ai;
    const eye = game.eye(p);
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    const blind = now < (ai.blindUntil || 0);
    let best = null, bestScore = Infinity;
    for (const q of game.players.values()) {
      if (!q.alive || !q.team || q.team === p.team) continue;
      const dx = q.x - p.x, dz = q.z - p.z, dy = q.y - p.y;
      const d = Math.hypot(dx, dz, dy);
      const current = q.id === ai.target;
      if (d > (blind ? 3 : cfg.view * (current ? 1.15 : 1))) continue;
      const hd = Math.hypot(dx, dz) || 1;
      const cos = (fx * dx + fz * dz) / hd;
      if (d > 3.5 && cos < (current ? -0.2 : cfg.fov)) continue;
      if (!this.canSee(eye, q)) continue;
      const score = d * (current ? 0.7 : 1);
      if (score < bestScore) { bestScore = score; best = q; }
    }
    if (best) {
      if (best.id !== ai.target) {
        // nový cíl: reakční doba (kratší, pokud ho bot před chvílí viděl)
        const recent = ai.lastSeen && ai.lastSeen.id === best.id && now - ai.lastSeen.t < 1500;
        ai.target = best.id;
        ai.seenAt = now;
        ai.reactAt = now + cfg.react * 1000 * (recent ? 0.4 : rnd(0.8, 1.3));
        ai.headAim = Math.random() < cfg.head;
        ai.errAt = 0;
      }
      ai.visible = true;
      ai.lastSeen = { x: best.x, y: best.y, z: best.z, t: now, id: best.id };
    } else {
      if (ai.visible) ai.lostAt = now;
      ai.visible = false;
      const t = ai.target ? game.players.get(ai.target) : null;
      if (!t || !t.alive || now - (ai.lastSeen ? ai.lastSeen.t : 0) > 2500) ai.target = null;
    }
  }

  canSee(eye, q) {
    const h = q.crouch ? PLAYER.crouchHeight : PLAYER.height;
    const pts = [[q.x, q.y + h * 0.88, q.z], [q.x, q.y + h * 0.55, q.z]];
    for (const pt of pts) {
      if (this.smokeBlocks(eye, pt)) continue;
      if (lineOfSight(eye, pt)) return true;
    }
    return false;
  }

  smokeBlocks(a, b) {
    const sm = this.game.smokes;
    if (!sm.length) return false;
    const R = (WEAPONS.smoke.radius || 5) * 0.85;
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const L2 = dx * dx + dy * dy + dz * dz || 1;
    for (const s of sm) {
      const cy = s.y + 1.2;
      let t = ((s.x - a[0]) * dx + (cy - a[1]) * dy + (s.z - a[2]) * dz) / L2;
      t = Math.max(0, Math.min(1, t));
      const px = a[0] + dx * t - s.x, py = a[1] + dy * t - cy, pz = a[2] + dz * t - s.z;
      if (px * px + py * py + pz * pz < R * R) return true;
    }
    return false;
  }

  // ------------------------------------------------ rozhodování: kam jít
  decide(p, now, cfg) {
    const game = this.game;
    const ai = p.ai;
    const b = game.bomb;
    ai.wantUse = false;
    ai.goal = null;

    // nálet: na viděného soupeře v dostatečné vzdálenosti
    if (p.air && cfg.air && ai.visible && ai.lastSeen) {
      const d = Math.hypot(ai.lastSeen.x - p.x, ai.lastSeen.z - p.z);
      if (d >= 16 && d <= AIRSTRIKE.maxRange) game.onAir(p, { x: ai.lastSeen.x, z: ai.lastSeen.z });
    }

    const live = game.state === 'live';
    const warm = game.state === 'warmup';

    // --- bomba
    if (live && p.team === 'K' && p.hasBomb) {
      const site = this.bestSite(p);
      const inSite = game.siteAt(p);
      if (inSite && !ai.visible) { ai.wantUse = true; ai.goal = { hold: true }; return; }
      ai.goal = { field: 'site:' + site };
      return;
    }
    if (live && p.team === 'K' && b.state === 'dropped' && this.closestTo(p, b, 'K')) {
      ai.goal = { dyn: [b.x, b.y, b.z] };
      return;
    }
    if (live && p.team === 'E' && b.state === 'planted') {
      const d = Math.hypot(p.x - b.x, p.y - b.y, p.z - b.z);
      if (d < 1.6 && !ai.visible) { ai.wantUse = true; ai.goal = { hold: true }; return; }
      ai.goal = { dyn: [b.x, b.y, b.z] };
      return;
    }
    if (live && p.team === 'K' && b.state === 'planted') {
      if (Math.hypot(p.x - b.x, p.z - b.z) < 9) { ai.goal = { hold: true, look: [b.x, b.z] }; return; }
      ai.goal = { dyn: [b.x, b.y, b.z] };
      return;
    }

    // --- stopa po soupeři (zvuk, zásah, ztracený z dohledu)
    const clue = now < (ai.pointFailUntil || 0) ? null : this.clue(p, now);
    if (clue && (warm || p.team === 'E' || Math.hypot(clue.x - p.x, clue.z - p.z) < 30)) {
      ai.goal = { point: [clue.x, clue.y, clue.z], key: 'clue:' + Math.round(clue.x / 3) + ':' + Math.round(clue.z / 3) };
      return;
    }

    if (warm || game.state === 'end' || game.state === 'matchend') {
      // rozcvička: honička za nejbližším soupeřem
      const q = now < (ai.pointFailUntil || 0) ? null : this.nearestEnemy(p);
      if (q) { ai.goal = { point: [q.x, q.y, q.z], key: 'hunt:' + q.id, refresh: 3000 }; return; }
      ai.goal = { field: 'site:' + this.siteFor(p) };
      return;
    }

    // --- plán kola
    if (p.team === 'K') {
      const late = live && game.stateEnd - now < 45000;
      ai.goal = { field: 'site:' + (late ? this.plan.K : this.siteFor(p)) };
    } else {
      ai.goal = { field: 'site:' + this.siteFor(p) };
    }
  }

  siteFor(p) {
    const names = Object.keys(SITES);
    if (!names.length) return 'A';
    if (p.team === 'K') return p.ai.idx % 4 === 3 ? names.find((n) => n !== this.plan.K) || this.plan.K : this.plan.K;
    return names[p.ai.idx % names.length];
  }

  bestSite(p) {
    // nosič bomby jde na plánované stanoviště, pokud je dosažitelné; jinak na bližší
    const s = this.locateBot(p);
    const plan = this.fields['site:' + this.plan.K];
    if (s >= 0 && plan && Number.isFinite(plan[s])) return this.plan.K;
    let best = this.plan.K, bd = Infinity;
    for (const name of Object.keys(SITES)) {
      const f = this.fields['site:' + name];
      if (s >= 0 && f && f[s] < bd) { bd = f[s]; best = name; }
    }
    return best;
  }

  clue(p, now) {
    const ai = p.ai;
    if (ai.heard && now - ai.heard.t < 3500) return ai.heard;
    if (!ai.visible && ai.lastSeen && now - ai.lastSeen.t < 4000) return ai.lastSeen;
    return null;
  }

  closestTo(p, pt, team) {
    const d0 = Math.hypot(p.x - pt.x, p.z - pt.z);
    for (const q of this.game.players.values()) {
      if (q === p || !q.alive || q.team !== team) continue;
      if (Math.hypot(q.x - pt.x, q.z - pt.z) < d0 - 0.01) return false;
    }
    return true;
  }

  nearestEnemy(p) {
    let best = null, bd = Infinity;
    for (const q of this.game.players.values()) {
      if (!q.alive || !q.team || q.team === p.team) continue;
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d < bd) { bd = d; best = q; }
    }
    return best;
  }

  locateBot(p) {
    const s = locate(this.nav, this.g, p.x, p.y, p.z);
    if (s >= 0) p.ai.lastState = s;
    return s >= 0 ? s : (p.ai.lastState ?? -1);
  }

  // ------------------------------------------------ řízení: bod, ke kterému jít
  steer(p) {
    const ai = p.ai;
    const g = this.g;
    ai.steer = null;
    ai.jumpAt = null;
    const goal = ai.goal;
    if (!goal || goal.hold) { ai.path = null; return; }
    const s = this.locateBot(p);
    if (s < 0) return;
    let chain = null;

    if (goal.field || goal.dyn) {
      const f = goal.field ? this.fields[goal.field] : this.dynField(goal.dyn);
      if (!f) return; // pole se spočítá v dalším ticku
      if (!Number.isFinite(f[s])) {
        // odsud se k cíli nedojde (např. po pádu) – zkus aspoň A*
        if (goal.dyn) { ai.goal = { point: goal.dyn, key: 'dyn' }; return this.steer(p); }
        ai.arrived = true; return;
      }
      if (f[s] < 0.01) {
        ai.arrived = true;
        if (goal.field) this.wanderInSite(p);
        else ai.steer = [goal.dyn[0], goal.dyn[1], goal.dyn[2]];
        return;
      }
      ai.arrived = false;
      chain = [s];
      let cur = s;
      for (let k = 0; k < 6; k++) {
        let nx = -1, nd = f[cur];
        for (let e = g.start[cur]; e < g.start[cur + 1]; e++) {
          const t = g.to[e], v = f[t] + g.cost[e] * 0.001;
          if (v < nd) { nd = v; nx = t; }
        }
        if (nx < 0) break;
        chain.push(nx);
        cur = nx;
        if (f[cur] < 0.01) break;
      }
      ai.path = null;
    } else if (goal.point) {
      const now = this.game.now();
      const need = !ai.path || ai.pathKey !== goal.key || (goal.refresh && now - ai.pathAt > goal.refresh) || ai.pathFail;
      if (need && this.pathBudget > 0 && now >= (ai.pathRetryAt || 0)) {
        this.pathBudget--;
        const gs = locate(this.nav, g, goal.point[0], goal.point[1], goal.point[2], 4);
        const path = gs >= 0 ? astar(g, s, gs, 30000) : null;
        ai.pathKey = goal.key;
        ai.pathAt = now;
        ai.pathFail = false;
        if (path) { ai.path = path; ai.pathI = 0; } else {
          // cesta nenalezena: na chvíli se vzdá honičky a vrátí se k plánu
          ai.path = null; ai.pathRetryAt = now + 1500; ai.pointFailUntil = now + 3000;
          ai.heard = null; ai.lastSeen = null; ai.thinkAt = 0;
        }
      }
      if (!ai.path) return;
      // posun po cestě: přeskoč body, které už bot minul
      let i = ai.pathI;
      const P = ai.path;
      let bestI = i, bd = Infinity;
      for (let k = i; k < Math.min(P.length, i + 8); k++) {
        const d = Math.hypot(g.x[P[k]] - p.x, g.z[P[k]] - p.z) + Math.abs(g.y[P[k]] - p.y);
        if (d < bd) { bd = d; bestI = k; }
      }
      i = bd < 1.2 ? bestI : i;
      // bod, na kterém bot už stojí, přeskoč – cílem je vždy až další
      if (i < P.length - 1 && Math.hypot(g.x[P[i]] - p.x, g.z[P[i]] - p.z) < 0.45 && Math.abs(g.y[P[i]] - p.y) < 0.3) i++;
      ai.pathI = i;
      if (i >= P.length - 1 && Math.hypot(g.x[P[P.length - 1]] - p.x, g.z[P[P.length - 1]] - p.z) < 0.6) { ai.arrived = true; return; }
      ai.arrived = false;
      chain = [s, ...P.slice(i, i + 6)];
    }
    if (!chain || chain.length < 2) return;

    // nejvzdálenější bod řetězu, ke kterému vede rovná volná cesta (bez řezání rohů)
    let pick = 1;
    for (let k = chain.length - 1; k >= 2; k--) {
      if (this.straight(p, chain, k)) { pick = k; break; }
    }
    const t = chain[pick];
    ai.steer = [g.x[t], g.y[t], g.z[t]];
    // výskok: další stav je výš než schod
    for (let k = 1; k < Math.min(chain.length, 3); k++) {
      if (g.y[chain[k]] > g.y[chain[k - 1]] + PLAYER.stepHeight + 0.02) {
        ai.jumpAt = [g.x[chain[k - 1]], g.z[chain[k - 1]], g.x[chain[k]], g.z[chain[k]]];
        ai.steer = [g.x[chain[k]], g.y[chain[k]], g.z[chain[k]]];
        break;
      }
    }
  }

  dynField(pt) {
    const key = Math.round(pt[0] * 2) + ':' + Math.round(pt[1] * 2) + ':' + Math.round(pt[2] * 2);
    const hit = this.dyn.get(key);
    if (hit) return hit;
    if (this.fieldBudget <= 0) return null;
    this.fieldBudget--;
    const gs = locate(this.nav, this.g, pt[0], pt[1], pt[2], 5);
    const f = gs >= 0 ? fieldTo(this.g, [gs]) : new Float64Array(this.g.total).fill(Infinity);
    if (this.dyn.size >= 6) this.dyn.delete(this.dyn.keys().next().value);
    this.dyn.set(key, f);
    return f;
  }

  straight(p, chain, k) {
    const g = this.g;
    const y0 = g.y[chain[0]];
    for (let i = 1; i <= k; i++) if (Math.abs(g.y[chain[i]] - y0) > 0.05) return false;
    const tx = g.x[chain[k]], tz = g.z[chain[k]];
    const d = Math.hypot(tx - p.x, tz - p.z);
    const n = Math.ceil(d / 0.3);
    const pt = { x: 0, y: y0 + 0.05, z: 0 };
    for (let i = 1; i <= n; i++) {
      pt.x = p.x + (tx - p.x) * i / n;
      pt.z = p.z + (tz - p.z) * i / n;
      if (!isFree(pt, PLAYER.radius + 0.02, PLAYER.height - 0.1)) return false;
    }
    return true;
  }

  // na stanovišti se bot občas přesune na jiné místo v kruhu
  wanderInSite(p) {
    const ai = p.ai;
    const now = this.game.now();
    if (ai.holdUntil && now < ai.holdUntil) {
      if (ai.holdPt) ai.steer = ai.holdPt;
      return;
    }
    ai.holdUntil = now + rnd(3000, 7000);
    ai.holdPt = null;
    const name = (ai.goal && ai.goal.field || '').split(':')[1];
    const s = SITES[name];
    if (!s) return;
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * TAU, r = Math.random() * (s.r - 1.8);
      const x = s.x + Math.cos(a) * r, z = s.z + Math.sin(a) * r;
      const pt = { x, y: p.y + 0.05, z };
      if (!isFree(pt, PLAYER.radius, PLAYER.height - 0.1)) continue;
      const fake = { x: p.x, z: p.z };
      if (this.straightFree(fake, x, z, p.y)) { ai.holdPt = [x, p.y, z]; break; }
    }
    ai.steer = ai.holdPt;
  }

  straightFree(a, tx, tz, y) {
    const d = Math.hypot(tx - a.x, tz - a.z);
    const n = Math.ceil(d / 0.3);
    const pt = { x: 0, y: y + 0.05, z: 0 };
    for (let i = 1; i <= n; i++) {
      pt.x = a.x + (tx - a.x) * i / n;
      pt.z = a.z + (tz - a.z) * i / n;
      if (!isFree(pt, PLAYER.radius + 0.02, PLAYER.height - 0.1)) return false;
    }
    return true;
  }

  // ------------------------------------------------ míření
  aim(p, tgt, engaged, dt, now, cfg) {
    const ai = p.ai;
    const blind = now < (ai.blindUntil || 0);
    let yaw, pitch, rate = cfg.turn;
    if (engaged) {
      const eye = this.game.eye(p);
      const h = tgt.crouch ? PLAYER.crouchHeight : PLAYER.height;
      const ty = tgt.y + h * (ai.headAim ? 0.889 : 0.6);
      const dx = tgt.x - eye[0], dy = ty - eye[1], dz = tgt.z - eye[2];
      const hd = Math.hypot(dx, dz);
      // chyba míření: náhodná odchylka, s časem sledování cíle klesá
      if (now >= ai.errAt) {
        ai.errAt = now + rnd(250, 450);
        const settle = Math.max(cfg.settleMin, 1 - (now - ai.seenAt) / (cfg.settle * 1000));
        const moving = Math.min(1, Math.hypot(tgt.x - (ai.tPrev ? ai.tPrev[0] : tgt.x), tgt.z - (ai.tPrev ? ai.tPrev[1] : tgt.z)) / 0.4);
        const mag = cfg.aimErr * settle * (1 + moving * 0.6) * (blind ? 8 : 1);
        ai.errY = gauss() * mag;
        ai.errP = gauss() * mag * 0.6;
        ai.tPrev = [tgt.x, tgt.z];
      }
      yaw = yawTo(dx, dz) + ai.errY;
      pitch = Math.atan2(dy, hd) + ai.errP;
      ai.aimTol = Math.max(0.018, Math.atan2(0.45, Math.max(1, hd)));
    } else {
      // bez cíle: dívá se, odkud něco slyšel, jinak po směru chůze nebo zvoleným směrem
      const clue = ai.heard && now - ai.heard.t < 2500 ? ai.heard : null;
      if (clue) { yaw = yawTo(clue.x - p.x, clue.z - p.z); rate = cfg.turn * (clue.hurt ? 1 : 0.7); }
      else if (ai.goal && ai.goal.look) yaw = yawTo(ai.goal.look[0] - p.x, ai.goal.look[1] - p.z);
      else if (Math.hypot(ai.vx, ai.vz) > 1.5) yaw = Math.atan2(-ai.vx, -ai.vz);
      else {
        if (now >= (ai.lookAt || 0)) {
          ai.lookAt = now + rnd(1800, 4200);
          ai.lookYaw = this.idleLook(p);
        }
        yaw = ai.lookYaw ?? p.yaw;
        rate = cfg.turn * 0.5;
      }
      pitch = 0;
    }
    this.turnTo(p, yaw, pitch, dt, rate);
  }

  // na místě se dívá směrem k soupeřovu spawnu (s rozptylem)
  idleLook(p) {
    const other = p.team === 'E' ? 'K' : 'E';
    const sp = SPAWNS[other] && SPAWNS[other][0];
    const base = sp ? yawTo(sp.x - p.x, sp.z - p.z) : p.yaw;
    return base + gauss() * 1.4;
  }

  turnTo(p, yaw, pitch, dt, rate) {
    const dy = wrapAng(yaw - p.yaw);
    const step = rate * dt;
    p.yaw = wrapAng(p.yaw + Math.max(-step, Math.min(step, dy)));
    const dp = pitch - p.pitch;
    p.pitch = Math.max(-1.5, Math.min(1.5, p.pitch + Math.max(-step, Math.min(step, dp))));
    p.ai.aimDiff = Math.hypot(wrapAng(yaw - p.yaw), pitch - p.pitch);
  }

  // ------------------------------------------------ zbraně
  bestGun(p) {
    for (const w of [p.primary, p.secondary]) {
      const a = w && p.ammo[w];
      if (a && a.mag + a.res > 0) return w;
    }
    return 'knife';
  }

  pickWeapon(p, tgt) {
    let want = this.bestGun(p);
    const sec = p.secondary && p.ammo[p.secondary];
    // prázdná hlavní zbraň v boji zblízka → pistole (přebíjení až po boji)
    if (tgt && want === p.primary && sec && sec.mag > 0 && p.ammo[p.primary].mag === 0 &&
        Math.hypot(tgt.x - p.x, tgt.z - p.z) < 14) want = p.secondary;
    if (p.current === want) return;
    if (tgt && p.current === p.secondary && sec && sec.mag > 0) return; // v boji zůstane u pistole
    this.game.onSwitch(p, want);
  }

  reloadIfIdle(p, engaged) {
    const w = WEAPONS[p.current];
    const a = p.ammo[p.current];
    if (!w || w.type !== 'gun' || !a || p.reloadUntil || a.res <= 0) return;
    if (a.mag === 0 || (!engaged && a.mag < w.mag * 0.5)) this.game.startReload(p);
  }

  shoot(p, tgt, dt, now, cfg) {
    const game = this.game;
    const ai = p.ai;
    if (now < ai.reactAt || now < (ai.pauseUntil || 0) || p.reloadUntil) return;
    if (now < p.nextFire - 40) return;
    const key = p.current;
    const w = WEAPONS[key];
    if (!w || (w.type !== 'gun' && w.type !== 'melee')) return;
    const dist = Math.hypot(tgt.x - p.x, tgt.z - p.z, tgt.y - p.y);
    if (w.type === 'melee' && dist > 2.2) return;
    if (ai.aimDiff > (ai.aimTol || 0.03) * (now < (ai.blindUntil || 0) ? 6 : 1.6)) return;
    if (w.type === 'gun') {
      const a = p.ammo[key];
      if (!a || a.mag <= 0) return;
      if (!w.auto && now < (ai.semiAt || 0)) return;
      if (w.scope && Math.hypot(ai.vx, ai.vz) > 1) return; // odstřelovačka jen na místě
    }
    // směr: pohled + zpětný ráz + rozptyl zbraně (při pohybu větší)
    const yaw = p.yaw + gauss() * ai.recoil * 0.35;
    const pitch = p.pitch + ai.recoil;
    const speed = Math.hypot(ai.vx, ai.vz);
    let spread = w.type === 'gun' ? (w.scope ? w.scopedSpread : w.spread) : 0;
    if (w.type === 'gun' && speed > 1.2) spread += (w.moveSpread || 0) * Math.min(1, speed / PLAYER.runSpeed);
    const dirs = [];
    const n = w.type === 'gun' ? (w.pellets || 1) : 1;
    for (let i = 0; i < n; i++) dirs.push(dirWithSpread(yaw, pitch, spread));
    game.onShoot(p, { dirs, time: now, seq: 0, alt: false });
    ai.shotAt = now;
    if (w.type !== 'gun') return;
    ai.recoil = Math.min(0.12, ai.recoil + w.recoil * (1 - cfg.spray));
    if (!w.auto) ai.semiAt = now + (w.rate + cfg.semi * rnd(0.7, 1.4)) * 1000;
    else {
      ai.burstN = (ai.burstN || 0) + 1;
      const burst = dist > 28 ? Math.max(2, Math.ceil(cfg.burst / 2)) : cfg.burst;
      if (ai.burstN >= burst) { ai.burstN = 0; ai.pauseUntil = now + rnd(220, 420); }
    }
  }

  // ------------------------------------------------ nákup
  buy(p) {
    const game = this.game;
    const has = (w) => p.primary === w || p.secondary === w;
    const price = (w) => WEAPONS[w].price;
    const pistolRound = game.state !== 'warmup' && p.money <= 1000;
    if (!p.primary) {
      if (p.money >= price('rifle') + 650 || (p.money >= price('rifle') && Math.random() < 0.6)) game.onBuy(p, 'rifle');
      else if (p.money >= price('smg') + 650 || (p.money >= price('smg') && game.state === 'warmup')) game.onBuy(p, 'smg');
      else if (!pistolRound && p.money >= price('shotgun') && Math.random() < 0.15) game.onBuy(p, 'shotgun');
    }
    if (p.armor < 100 && p.money >= 650 && (p.primary || pistolRound || p.money >= 1400)) game.onBuy(p, 'armor');
    if (!has('magnum') && p.primary && p.money >= 1700 && Math.random() < 0.35) game.onBuy(p, 'magnum');
    if (p.primary) p.current = p.primary;
  }

  // ------------------------------------------------ pohyb (stejná fyzika jako klient)
  move(p, dt, now, engaged, cfg) {
    const ai = p.ai;
    const w = WEAPONS[p.current] || WEAPONS.knife;
    let speed = PLAYER.runSpeed * (w.speedMul || 1);
    let tx = 0, tz = 0;
    const tgt = engaged ? this.game.players.get(ai.target) : null;
    const melee = w.type === 'melee';
    if (ai.wantUse) {
      p.use = true;
    } else {
      p.use = false;
      if (engaged && !melee && cfg.stop && now >= ai.reactAt - 150) {
        // stojí a střílí; občas krok stranou (u těžších obtížností)
        if (cfg.react < 0.35 && now < (ai.strafeUntil || 0)) {
          tx = Math.cos(p.yaw) * ai.strafeDir; tz = -Math.sin(p.yaw) * ai.strafeDir; speed = PLAYER.walkSpeed;
        } else if (cfg.react < 0.35 && Math.random() < dt * 0.6) {
          ai.strafeUntil = now + rnd(250, 500); ai.strafeDir = Math.random() < 0.5 ? -1 : 1;
        }
      } else if (engaged && melee && tgt) {
        tx = tgt.x - p.x; tz = tgt.z - p.z;
      } else if (ai.steer) {
        tx = ai.steer[0] - p.x; tz = ai.steer[2] - p.z;
        if (engaged) speed *= 0.6;
      }
    }
    const len = Math.hypot(tx, tz);
    let wx = 0, wz = 0;
    if (len > 0.12) { wx = tx / len * speed; wz = tz / len * speed; }
    const ice = ai.onGround && onIce(p.x, p.y, p.z);
    const accel = ai.onGround ? (ice ? 1.6 : 14) : 2.5;
    const k = Math.min(1, accel * dt);
    ai.vx += (wx - ai.vx) * k;
    ai.vz += (wz - ai.vz) * k;

    // výskok na vyšší místo nebo pokus o vyproštění
    if (ai.onGround && ai.vy <= 0.5) {
      let jump = false;
      if (ai.jumpAt) {
        const [ax, az, bx, bz] = ai.jumpAt;
        const dA = Math.hypot(p.x - ax, p.z - az), dB = Math.hypot(p.x - bx, p.z - bz);
        if (dA < 0.75 || dB < 0.9) jump = true;
      }
      if (ai.unstick === 1) { jump = true; ai.unstick = 0; }
      if (jump) { ai.vy = PLAYER.jumpVel; ai.onGround = false; }
    }
    ai.vy -= PLAYER.gravity * dt;
    const pos = { x: p.x, y: p.y, z: p.z };
    const res = movePlayer(pos, PLAYER.height, ai.vx * dt, ai.vy * dt, ai.vz * dt, ai.onGround);
    if (res.x) ai.vx = 0;
    if (res.z) ai.vz = 0;
    if (res.y) ai.vy = 0;
    ai.onGround = res.onGround;
    const lim = WORLD.half - 1;
    p.x = Math.max(-lim, Math.min(lim, pos.x));
    p.z = Math.max(-lim, Math.min(lim, pos.z));
    p.y = Math.max(0, Math.min(12, pos.y));
    p.crouch = false;

    // detekce zaseknutí: chce jít, ale za 1,2 s se skoro nehnul
    const wants = len > 0.5 && !ai.wantUse && !(engaged && cfg.stop);
    if (now >= ai.stuckAt) {
      const moved = Math.hypot(p.x - ai.stuckX, p.z - ai.stuckZ);
      if (wants && moved < 0.35) {
        ai.stuckN = (ai.stuckN || 0) + 1;
        if (ai.stuckN === 1) ai.unstick = 1;
        else { ai.path = null; ai.pathFail = true; ai.holdUntil = 0; ai.thinkAt = 0; if (ai.stuckN > 3) { ai.vx = rnd(-4, 4); ai.vz = rnd(-4, 4); ai.stuckN = 0; } }
      } else ai.stuckN = 0;
      ai.stuckAt = now + 1200;
      ai.stuckX = p.x; ai.stuckZ = p.z;
    }
  }
}

function dirWithSpread(yaw, pitch, spread) {
  const cp = Math.cos(pitch);
  let fx = -Math.sin(yaw) * cp, fy = Math.sin(pitch), fz = -Math.cos(yaw) * cp;
  if (spread > 0) {
    const rx = Math.cos(yaw), rz = -Math.sin(yaw); // vpravo
    // nahoru = right × forward
    const ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy;
    const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * spread;
    fx += rx * Math.cos(a) * r + ux * Math.sin(a) * r;
    fy += uy * Math.sin(a) * r;
    fz += rz * Math.cos(a) * r + uz * Math.sin(a) * r;
  }
  const l = Math.hypot(fx, fy, fz) || 1;
  return [fx / l, fy / l, fz / l];
}

function newAi() {
  return {
    tp: -1, vx: 0, vy: 0, vz: 0, onGround: true, thinkAt: 0, target: null, visible: false,
    reactAt: 0, seenAt: 0, errAt: 0, errY: 0, errP: 0, recoil: 0, aimDiff: 1,
    boughtTp: -1, buyAt: 0, stuckAt: 0, stuckX: 0, stuckZ: 0, idx: 0,
  };
}

function resetLife(p, now) {
  const ai = p.ai;
  ai.tp = p.tp;
  ai.vx = ai.vy = ai.vz = 0;
  ai.onGround = true;
  ai.target = null; ai.visible = false; ai.lastSeen = null; ai.heard = null;
  ai.path = null; ai.pathKey = null; ai.steer = null; ai.goal = null; ai.arrived = false;
  ai.recoil = 0; ai.burstN = 0; ai.blindUntil = 0; ai.holdUntil = 0; ai.holdPt = null;
  ai.buyAt = now + rnd(300, 1500);
  ai.thinkAt = now + rnd(0, 120);
  ai.stuckAt = now + 1500; ai.stuckX = p.x; ai.stuckZ = p.z; ai.stuckN = 0;
  ai.lookYaw = p.yaw; ai.lookAt = now + rnd(1500, 3000);
  ai.lastState = undefined;
}

export { CELL };
