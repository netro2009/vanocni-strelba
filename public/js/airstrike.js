// Nálet sobího spřežení – jen vizuální a zvukové efekty v prohlížeči.
// O poškození rozhoduje server (zpráva 'air' a následné výbuchy 'boom' s k = 'air').
import * as THREE from 'three';
import { AIRSTRIKE } from '/shared/constants.js';
import { WORLD } from '/shared/map.js';
import { raycastWorld } from '/shared/physics.js';
import * as sfx from './audio.js';

const G = 30; // „gravitace“ padající bomby (m/s²) – jen pro vzhled

// výška povrchu pod bodem (stejně jako na serveru)
export function surfaceAt(x, z) {
  const lim = WORLD.half - 0.5;
  x = Math.max(-lim, Math.min(lim, x));
  z = Math.max(-lim, Math.min(lim, z));
  const top = AIRSTRIKE.height;
  const r = raycastWorld([x, top, z], [0, -1, 0], top + 1, true);
  return [x, r.hit ? Math.max(0, top - r.t) : 0, z];
}

// sdílené geometrie a materiály
let shared = null;
function getShared() {
  if (shared) return shared;
  const box = new THREE.BoxGeometry(1, 1, 1);
  shared = {
    box,
    sphere: new THREE.SphereGeometry(1, 12, 8),
    disc: new THREE.CircleGeometry(AIRSTRIKE.radius, 32),
    ring: new THREE.RingGeometry(AIRSTRIKE.radius * 0.88, AIRSTRIKE.radius, 40),
    red: new THREE.MeshStandardMaterial({ color: 0xb01020, roughness: 0.5, metalness: 0.1, emissive: 0x6a0610 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xd8a640, roughness: 0.35, metalness: 0.7, emissive: 0x5a3a08 }),
    brown: new THREE.MeshStandardMaterial({ color: 0x6b4426, roughness: 0.85, emissive: 0x24140a }),
    trail: new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.85, depthWrite: false }),
    dark: new THREE.MeshStandardMaterial({ color: 0x241812, roughness: 0.9 }),
    antler: new THREE.MeshStandardMaterial({ color: 0xd9c7a0, roughness: 0.8 }),
    nose: new THREE.MeshBasicMaterial({ color: 0xff2020 }),
    bomb: new THREE.MeshStandardMaterial({ color: 0x1b1b1f, roughness: 0.4, metalness: 0.5, emissive: 0x220500 }),
    ribbon: new THREE.MeshStandardMaterial({ color: 0x23a04a, roughness: 0.5 }),
    zone: new THREE.MeshBasicMaterial({ color: 0xff2a2a, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide }),
    edge: new THREE.MeshBasicMaterial({ color: 0xff5050, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide }),
  };
  return shared;
}

function part(geo, mat, sx, sy, sz, x, y, z, parent) {
  const m = new THREE.Mesh(geo, mat);
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

// saně se čtyřmi soby; skupina míří po ose -Z (dopředu letí sobi)
function makeSleigh() {
  const s = getShared();
  const g = new THREE.Group();
  // saně
  part(s.box, s.red, 2.2, 1.0, 3.2, 0, 0.9, 1.6, g);
  part(s.box, s.red, 2.2, 1.6, 0.5, 0, 1.4, 3.1, g);      // opěradlo
  part(s.box, s.gold, 2.3, 0.15, 3.4, 0, 1.45, 1.6, g);   // zlatý lem
  part(s.box, s.gold, 0.18, 0.18, 4.0, -0.9, 0.15, 1.4, g); // ližiny
  part(s.box, s.gold, 0.18, 0.18, 4.0, 0.9, 0.15, 1.4, g);
  part(s.box, s.gold, 0.18, 0.8, 0.18, -0.9, 0.5, -0.4, g);
  part(s.box, s.gold, 0.18, 0.8, 0.18, 0.9, 0.5, -0.4, g);
  // pytel s dárky (bombami)
  part(s.sphere, s.dark, 0.8, 0.7, 0.8, 0, 1.8, 2.1, g);
  // sobi ve dvojicích
  for (let i = 0; i < 2; i++) {
    for (const side of [-0.75, 0.75]) {
      const z = -2.6 - i * 2.6;
      const r = new THREE.Group();
      r.position.set(side, 1.2, z);
      part(s.box, s.brown, 0.55, 0.6, 1.5, 0, 0, 0, r);           // tělo
      part(s.box, s.brown, 0.3, 0.6, 0.3, 0, 0.45, -0.75, r);     // krk
      part(s.box, s.brown, 0.32, 0.32, 0.55, 0, 0.75, -1.0, r);   // hlava
      part(s.box, s.antler, 0.06, 0.5, 0.06, -0.12, 1.1, -0.9, r);
      part(s.box, s.antler, 0.06, 0.5, 0.06, 0.12, 1.1, -0.9, r);
      part(s.box, s.antler, 0.3, 0.06, 0.06, -0.2, 1.3, -0.9, r);
      part(s.box, s.antler, 0.3, 0.06, 0.06, 0.2, 1.3, -0.9, r);
      for (const lx of [-0.18, 0.18]) for (const lz of [-0.55, 0.55]) part(s.box, s.dark, 0.12, 0.7, 0.12, lx, -0.6, lz, r);
      if (i === 1 && side < 0) part(s.sphere, s.nose, 0.09, 0.09, 0.09, 0, 0.75, -1.3, r);
      r.userData.legPhase = Math.random() * 6;
      g.add(r);
    }
  }
  // kouzelná zářící stopa za saněmi
  for (let i = 0; i < 16; i++) {
    const sz = 0.35 - i * 0.017;
    const m = part(s.sphere, s.trail, sz, sz, sz, (Math.random() - 0.5) * 1.2, 0.8 + (Math.random() - 0.5) * 0.8, 3.6 + i * 1.1, g);
    m.userData.twinkle = Math.random() * 6;
  }
  // postroj
  part(s.box, s.gold, 0.05, 0.05, 6.5, -0.4, 1.2, -2.6, g);
  part(s.box, s.gold, 0.05, 0.05, 6.5, 0.4, 1.2, -2.6, g);
  g.scale.setScalar(1.3);
  return g;
}

function makeBomb() {
  const s = getShared();
  const g = new THREE.Group();
  part(s.box, s.bomb, 0.55, 0.55, 0.55, 0, 0, 0, g);
  part(s.box, s.ribbon, 0.58, 0.58, 0.12, 0, 0, 0, g);
  part(s.box, s.ribbon, 0.12, 0.58, 0.58, 0, 0, 0, g);
  return g;
}

export function createAirstrikeFx(scene) {
  const strikes = [];
  let clock = 0;

  function start(m, myTeam) {
    const n = m.n | 0, sp = +m.sp, iv = +m.iv, d = +m.d;
    if (!(n > 0) || !(sp > 0) || !(iv > 0) || !(d >= 0)) return;
    const fx = +m.fx, fz = +m.fz;
    const len = Math.hypot(fx, fz) || 1;
    const dir = [fx / len, fz / len];
    const t0 = clock + d; // první bomba dopadne
    const fall = Math.sqrt(2 * AIRSTRIKE.height / G);
    const speed = sp / iv; // saně letí tak, aby bomby padaly přímo pod nimi
    // časy dopadu a místa dopadu
    const bombs = [];
    for (let i = 0; i < n; i++) {
      const off = (i - (n - 1) / 2) * sp;
      const at = surfaceAt(+m.x + dir[0] * off, +m.z + dir[1] * off);
      bombs.push({ at, tHit: t0 + i * iv, obj: null, whistled: false });
    }
    // saně jsou nad i-tou bombou v okamžiku jejího vypuštění
    const tMid = t0 + ((n - 1) / 2) * iv - fall;
    const group = new THREE.Group();
    scene.add(group);
    // varování: plný kruh a okraj na povrchu (zem / střecha) pod každou bombou
    const s = getShared();
    const rings = [];
    for (const b of bombs) {
      const disc = new THREE.Mesh(s.disc, s.zone);
      disc.rotation.x = -Math.PI / 2;
      disc.position.set(b.at[0], b.at[1] + 0.06, b.at[2]);
      disc.renderOrder = 2;
      const ring = new THREE.Mesh(s.ring, s.edge);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(b.at[0], b.at[1] + 0.08, b.at[2]);
      ring.renderOrder = 3;
      group.add(disc, ring);
      rings.push([disc, ring]);
    }
    const sleigh = makeSleigh();
    sleigh.rotation.y = Math.atan2(-dir[0], -dir[1]);
    sleigh.visible = false;
    group.add(sleigh);
    const st = { group, rings, sleigh, bombs, dir, speed, tMid, fall, t0, n, iv, cx: +m.x, cz: +m.z, end: t0 + n * iv + 0.6, flew: false };
    strikes.push(st);
    if (myTeam && m.tm !== myTeam) sfx.airWarn();
  }

  function sleighPos(st, t) {
    const off = (t - st.tMid) * st.speed;
    return [st.cx + st.dir[0] * off, AIRSTRIKE.height, st.cz + st.dir[1] * off];
  }

  function update(dt) {
    clock += dt;
    for (let k = strikes.length - 1; k >= 0; k--) {
      const st = strikes[k];
      const t = clock;
      // blikající varování
      const blink = 0.18 + 0.14 * (0.5 + 0.5 * Math.sin(t * 12));
      getShared().zone.opacity = blink; // sdílený materiál: všechna aktivní pole blikají spolu
      // saně: viditelné ±5 s kolem průletu
      const vis = t > st.tMid - 5 && t < st.tMid + 5;
      st.sleigh.visible = vis;
      if (vis) {
        const p = sleighPos(st, t);
        st.sleigh.position.set(p[0], p[1] + Math.sin(t * 2) * 0.4, p[2]);
        for (const r of st.sleigh.children) {
          if (r.userData.legPhase !== undefined) r.position.y = 1.2 + Math.sin(t * 9 + r.userData.legPhase) * 0.12;
          else if (r.userData.twinkle !== undefined) r.visible = Math.sin(t * 14 + r.userData.twinkle) > -0.4;
        }
        if (!st.flew && t > st.tMid - 1.6) {
          st.flew = true;
          sfx.sleighFly(p);
        }
      }
      // bomby
      for (let i = 0; i < st.bombs.length; i++) {
        const b = st.bombs[i];
        const tRel = b.tHit - st.fall; // vypuštění
        if (t >= tRel && t < b.tHit) {
          if (!b.obj) {
            b.obj = makeBomb();
            st.group.add(b.obj);
          }
          const u = t - tRel;
          const y = AIRSTRIKE.height - 0.5 * G * u * u;
          b.obj.position.set(b.at[0], Math.max(b.at[1], y), b.at[2]);
          b.obj.rotation.x += dt * 4;
          b.obj.rotation.z += dt * 3;
          if (!b.whistled && b.tHit - t < 1.0) { b.whistled = true; sfx.bombWhistle([b.at[0], b.at[1] + 8, b.at[2]]); }
        } else if (b.obj && t >= b.tHit) {
          st.group.remove(b.obj);
          b.obj = null;
          if (st.rings[i]) for (const m of st.rings[i]) m.visible = false;
        }
      }
      if (t > st.end && t > st.tMid + 5) dispose(k);
      else if (t > st.end) { for (const r of st.rings) for (const m of r) m.visible = false; }
    }
  }

  function dispose(k) {
    const st = strikes[k];
    scene.remove(st.group); // geometrie a materiály jsou sdílené
    strikes.splice(k, 1);
  }

  function clear() {
    for (let k = strikes.length - 1; k >= 0; k--) dispose(k);
  }

  return { start, update, clear };
}
