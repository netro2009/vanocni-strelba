// Hlavní herní klient.
import * as THREE from 'three';
import { PLAYER, WEAPONS, TEAMS, SHOP, ROUND } from '/shared/constants.js';
import { SITES } from '/shared/map.js';
import { moveAABB, isFree, raycastWorld } from '/shared/physics.js';
import { buildWorld, makePlayerModel, makeWeaponModel, makeNameTag, DOT_TEX } from './world.js';
import * as hud from './hud.js';
import * as sfx from './audio.js';

const $ = (id) => document.getElementById(id);
const INTERP_DELAY = 100; // ms
const SEND_RATE = 30;

// ---------------------------------------------------------------- renderer a scéna
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
renderer.setSize(window.innerWidth, window.innerHeight);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.05, 900);
camera.rotation.order = 'YXZ';
scene.add(camera);
const world = buildWorld(scene);

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
});

// ---------------------------------------------------------------- nastavení
const settings = {
  sens: parseFloat(localStorage.getItem('vs_sens')) || 1.0,
  vol: localStorage.getItem('vs_vol') != null ? parseFloat(localStorage.getItem('vs_vol')) : 0.6,
  name: localStorage.getItem('vs_name') || '',
};
sfx.setVolume(settings.vol);

// ---------------------------------------------------------------- stav
const S = {
  ws: null, id: null, joined: false,
  snaps: [], last: null, me: null, timeOffset: null,
  pos: { x: 0, y: 0, z: -40 }, vel: { x: 0, y: 0, z: 0 },
  yaw: Math.PI, pitch: 0, punch: 0, punchYaw: 0,
  onGround: true, crouch: false, crouchAmt: 0,
  alive: false, wasAlive: false, team: null,
  current: 'pistol', lastWeapon: 'knife', switchAt: 0,
  mouseDown: false, rightDown: false, triggerReady: true,
  nextFire: 0, seq: 0, pending: [], spray: 0,
  scoped: false, keys: {}, tp: -1,
  lastSend: 0, stepAcc: 0, lastPing: 0, rtt: 0,
  spectate: null, deathTime: 0,
  reloading: 0, lastAmmoKey: '',
  remotes: new Map(),
  grenadeMeshes: new Map(),
  roundState: 'warmup',
  bombMesh: null, lastBeep: 0,
  overlay: null, // 'buy' | 'pause' | 'team' | 'chat' | null
};

// ---------------------------------------------------------------- pohledová zbraň
const viewModel = new THREE.Group();
camera.add(viewModel);
const VM_BASE = new THREE.Vector3(0.2, -0.2, -0.42);
viewModel.position.copy(VM_BASE);
viewModel.scale.setScalar(0.7);
const vmCache = {};
let vmMuzzle = null;
let vmKick = 0;
let vmSwing = 0;
const hands = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.22), new THREE.MeshLambertMaterial({ color: 0x1f9d55 }));
hands.position.set(0, -0.07, 0.12);
viewModel.add(hands);
function setViewWeapon(key) {
  for (const k in vmCache) vmCache[k].group.visible = false;
  if (!vmCache[key]) {
    vmCache[key] = makeWeaponModel(key);
    viewModel.add(vmCache[key].group);
  }
  vmCache[key].group.visible = true;
  vmMuzzle = vmCache[key].muzzle;
}
setViewWeapon('pistol');
const muzzleLight = new THREE.PointLight(0xffd080, 0, 8, 2);
camera.add(muzzleLight);
muzzleLight.position.set(0.2, -0.1, -1);
const flashSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: DOT_TEX.tex, color: 0xffd36b, transparent: true, depthTest: false, opacity: 0 }));
flashSprite.scale.set(0.25, 0.25, 1);
flashSprite.renderOrder = 20;
camera.add(flashSprite);

// ---------------------------------------------------------------- efekty
const effects = [];
const tracerMat = new THREE.LineBasicMaterial({ color: 0xfff2c0, transparent: true, opacity: 0.9 });
function addTracer(from, to) {
  const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...from), new THREE.Vector3(...to)]);
  const mat = tracerMat.clone();
  const line = new THREE.Line(geo, mat);
  scene.add(line);
  effects.push({ obj: line, life: 0.08, max: 0.08, kind: 'fade' });
}
const puffMat = new THREE.SpriteMaterial({ map: DOT_TEX.tex, color: 0xffffff, transparent: true, depthWrite: false });
function addPuff(p, color = 0xffffff, size = 0.35, life = 0.4) {
  const m = puffMat.clone();
  m.color.set(color);
  const s = new THREE.Sprite(m);
  s.position.set(p[0], p[1], p[2]);
  s.scale.set(size, size, 1);
  scene.add(s);
  effects.push({ obj: s, life, max: life, kind: 'puff', grow: size * 2 });
}
function addSparkles(p, n = 8) {
  const colors = [0xff3040, 0xffd36b, 0xffffff, 0x30ff60];
  for (let i = 0; i < n; i++) {
    const m = puffMat.clone();
    m.color.set(colors[i % colors.length]);
    const s = new THREE.Sprite(m);
    s.position.set(p[0], p[1], p[2]);
    s.scale.set(0.12, 0.12, 1);
    scene.add(s);
    effects.push({ obj: s, life: 0.5, max: 0.5, kind: 'spark', v: [(Math.random() - 0.5) * 4, Math.random() * 4, (Math.random() - 0.5) * 4] });
  }
}
function addExplosion(p, big) {
  const r = big ? 9 : 4;
  const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshBasicMaterial({ color: 0xffb040, transparent: true, opacity: 0.9 }));
  ball.position.set(p[0], p[1], p[2]);
  scene.add(ball);
  effects.push({ obj: ball, life: 0.6, max: 0.6, kind: 'boom', r });
  const light = new THREE.PointLight(0xffa040, big ? 400 : 150, big ? 40 : 20, 1.5);
  light.position.set(p[0], p[1] + 1, p[2]);
  scene.add(light);
  effects.push({ obj: light, life: 0.5, max: 0.5, kind: 'light', base: light.intensity });
  for (let i = 0; i < (big ? 40 : 18); i++) {
    const m = puffMat.clone();
    m.color.set(i % 3 ? 0xffffff : 0xffd36b);
    const s = new THREE.Sprite(m);
    s.position.set(p[0], p[1], p[2]);
    s.scale.set(0.5, 0.5, 1);
    scene.add(s);
    const sp = big ? 14 : 8;
    effects.push({ obj: s, life: 1.2, max: 1.2, kind: 'spark', v: [(Math.random() - 0.5) * sp, Math.random() * sp * 0.8, (Math.random() - 0.5) * sp] });
  }
}
function updateEffects(dt) {
  for (let i = effects.length - 1; i >= 0; i--) {
    const e = effects[i];
    e.life -= dt;
    const f = Math.max(0, e.life / e.max);
    if (e.kind === 'fade') e.obj.material.opacity = f * 0.9;
    else if (e.kind === 'puff') { e.obj.material.opacity = f; const s = e.grow * (1 - f) + 0.1; e.obj.scale.set(s, s, 1); }
    else if (e.kind === 'spark') {
      e.v[1] -= 9 * dt;
      e.obj.position.x += e.v[0] * dt; e.obj.position.y += e.v[1] * dt; e.obj.position.z += e.v[2] * dt;
      e.obj.material.opacity = f;
    } else if (e.kind === 'boom') { const s = e.r * (1 - f * f) + 0.3; e.obj.scale.set(s, s, s); e.obj.material.opacity = f * 0.8; }
    else if (e.kind === 'light') e.obj.intensity = e.base * f;
    if (e.life <= 0) {
      scene.remove(e.obj);
      if (e.obj.geometry && e.kind !== 'puff' && e.kind !== 'spark') e.obj.geometry.dispose();
      if (e.obj.material) e.obj.material.dispose();
      effects.splice(i, 1);
    }
  }
}

// ---------------------------------------------------------------- síť
function connect() {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const ws = new WebSocket(`${proto}//${location.host}`);
  S.ws = ws;
  $('menu-status').textContent = 'Připojuji se k serveru…';
  ws.onopen = () => { $('menu-status').textContent = 'Připojeno ✔ Vyber si tým.'; };
  ws.onmessage = (ev) => {
    let msg;
    try { msg = JSON.parse(ev.data); } catch { return; }
    onMessage(msg);
  };
  ws.onclose = () => {
    S.ws = null;
    $('menu-status').textContent = 'Spojení se serverem se přerušilo. Obnov stránku (F5).';
    if (S.joined) {
      hud.centerMsg('Odpojeno od serveru – obnov stránku (F5)', '', 600000);
      document.exitPointerLock?.();
    }
  };
}
function send(obj) {
  if (S.ws && S.ws.readyState === 1) S.ws.send(JSON.stringify(obj));
}

function serverNow() {
  return performance.now() + (S.timeOffset || 0);
}

function playerById(id) {
  if (!S.last) return null;
  return S.last.pl.find((p) => p.i === id) || null;
}

function onMessage(m) {
  switch (m.t) {
    case 'welcome': S.id = m.id; break;
    case 'full': $('menu-status').textContent = 'Server je plný (max. 20 hráčů).'; break;
    case 'snap': onSnap(m.s, m.me); break;
    case 'pong': S.rtt = performance.now() - m.c; break;
    case 'shot': onRemoteShot(m); break;
    case 'swing': {
      const r = S.remotes.get(m.i);
      if (r) { r.swing = 0.3; sfx.swing(r.pos); }
      break;
    }
    case 'throw': {
      const r = S.remotes.get(m.i);
      if (r) sfx.swing(r.pos);
      break;
    }
    case 'hit':
      hud.hitmarker(m.h);
      sfx.hit(m.h);
      if (m.k) sfx.killChime();
      break;
    case 'hurt': {
      sfx.hurt();
      let ang = null;
      if (m.from) {
        const dx = m.from[0] - S.pos.x, dz = m.from[1] - S.pos.z;
        // úhel útočníka vůči směru pohledu (0 = před námi)
        const att = Math.atan2(-dx, -dz);
        ang = -(att - S.yaw);
      }
      hud.damageFlash(ang);
      S.punch += 0.02;
      break;
    }
    case 'kill': {
      const k = m.k != null ? playerById(m.k) : null;
      const v = playerById(m.v);
      if (v) hud.killfeed(k, v, m.w, m.h, m.k === S.id || m.v === S.id);
      if (m.v === S.id) {
        S.deathTime = performance.now();
        hud.centerMsg(k ? `Vyřadil tě ${k.n}` : 'Padl jsi', 'k', 2500);
      } else if (m.k === S.id && v) {
        hud.notice(`Vyřadil jsi hráče ${v.n}${m.h ? ' – střelou do hlavy! 🎯' : ''}`);
      }
      const r = S.remotes.get(m.v);
      if (r) addSparkles([r.pos[0], r.pos[1] + 1, r.pos[2]], 16);
      break;
    }
    case 'boom':
      addExplosion([m.x, m.y, m.z], m.k === 'bomb');
      sfx.boom([m.x, m.y, m.z], m.k === 'bomb');
      if (Math.hypot(m.x - S.pos.x, m.z - S.pos.z) < (m.k === 'bomb' ? 30 : 12)) S.punch += 0.05;
      break;
    case 'round':
      sfx.jingle();
      hud.centerMsg(`Kolo ${m.n} – nakupuj (B)!`, '', 2500);
      S.pending = [];
      break;
    case 'go': {
      const t = S.team ? TEAMS[S.team] : null;
      hud.centerMsg('Do boje! 🎄', '', 1500);
      if (t) hud.notice(t.goal, 4500);
      break;
    }
    case 'roundEnd':
      hud.centerMsg(m.text, m.w.toLowerCase(), 4500);
      if (S.team) sfx.fanfare(m.w === S.team);
      break;
    case 'matchEnd':
      hud.centerMsg(`🏆 ${TEAMS[m.w].name} vyhráli zápas ${m.score[m.w]}:${m.score[m.w === 'E' ? 'K' : 'E']}! Nový zápas za chvíli…`, m.w.toLowerCase(), 9000);
      if (S.team) sfx.fanfare(m.w === S.team);
      break;
    case 'planted':
      hud.centerMsg(`💣 Uhelná bomba položena u stromu ${m.site}!`, 'k', 3000);
      sfx.beep(null);
      break;
    case 'defused':
      hud.notice(`${m.n} zneškodnil bombu!`);
      break;
    case 'announce':
      hud.centerMsg(m.text, '', m.kind === 'big' ? 4000 : 3500);
      break;
    case 'notice': hud.notice(m.text, 3500); break;
    case 'bought': sfx.buy(); break;
    case 'chat':
      if (m.team && S.team !== m.team) break;
      hud.chatLine(m.n, m.tm, m.m, !!m.sys);
      break;
    default:
  }
}

function onSnap(s, me) {
  const now = performance.now();
  const est = s.time - now;
  if (S.timeOffset === null || est > S.timeOffset) S.timeOffset = est; // nejmenší zpoždění
  else S.timeOffset += (est - S.timeOffset) * 0.02; // pomalé dorovnání při změně
  S.snaps.push({ time: s.time, map: new Map(s.pl.map((p) => [p.i, p])), g: s.g });
  while (S.snaps.length > 40) S.snaps.shift();
  S.last = s;
  S.me = me;
  S.roundState = s.st;

  const mine = s.pl.find((p) => p.i === S.id);
  const prevTeam = S.team;
  S.team = mine ? mine.tm : null;
  S.alive = !!(mine && mine.a);
  if (prevTeam !== S.team) hands.material.color.set(S.team === 'K' ? 0x2a1c16 : 0x1f9d55);

  // teleport / spawn ze serveru
  if (me.tp !== S.tp && mine) {
    S.tp = me.tp;
    S.pos.x = mine.x; S.pos.y = mine.y; S.pos.z = mine.z;
    S.vel.x = S.vel.y = S.vel.z = 0;
    if (S.alive && !S.wasAlive) { S.yaw = mine.yw; S.pitch = 0; }
    S.crouch = false;
  }
  if (S.alive && !S.wasAlive) {
    S.current = me.cur;
    setViewWeapon(S.current);
    S.spectate = null;
    S.pending = [];
    S.scoped = false;
  }
  S.wasAlive = S.alive;

  // ack výstřelů
  S.pending = S.pending.filter((p) => p.seq > me.ack);

  // server má poslední slovo o aktuální zbrani (po krátké prodlevě)
  if (S.alive && me.cur !== S.current && now - S.switchAt > 400) {
    S.current = me.cur;
    setViewWeapon(S.current);
    S.scoped = false;
  }
  if (me.rl > 0 && !S.reloading) sfx.reload();
  S.reloading = me.rl;
}

function onRemoteShot(m) {
  const r = S.remotes.get(m.i);
  let from = m.o;
  if (r && r.model.muzzle) {
    const v = new THREE.Vector3();
    r.model.muzzle.getWorldPosition(v);
    from = [v.x, v.y, v.z];
    r.flash = 0.06;
  }
  for (const e of m.e) {
    addTracer(from, e);
    if (e[3]) addSparkles(e, 6);
    else addPuff(e, 0xffffff, 0.3);
  }
  sfx.shot(m.w, m.o);
}

// ---------------------------------------------------------------- vstup
const isOverlay = () => S.overlay !== null;

canvas.addEventListener('click', () => {
  if (S.joined && !isOverlay()) lockPointer();
});
function lockPointer() {
  if (document.pointerLockElement === canvas) return;
  try {
    const p = canvas.requestPointerLock();
    if (p && p.catch) p.catch(() => {});
  } catch { /* některé prohlížeče */ }
}
document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === canvas;
  $('click-to-play').classList.toggle('hidden', locked || !S.joined || isOverlay());
  if (!locked && S.joined && S.overlay === null) openOverlay('pause');
});

document.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== canvas) return;
  const zoom = S.scoped ? 0.3 : 1;
  const k = 0.0022 * settings.sens * zoom;
  S.yaw -= e.movementX * k;
  S.pitch -= e.movementY * k;
  S.pitch = Math.max(-1.5, Math.min(1.5, S.pitch));
});
document.addEventListener('mousedown', (e) => {
  if (!S.joined || isOverlay()) return;
  if (document.pointerLockElement !== canvas) return;
  if (e.button === 0) S.mouseDown = true;
  if (e.button === 2) {
    S.rightDown = true;
    if (WEAPONS[S.current] && WEAPONS[S.current].scope && S.alive) S.scoped = !S.scoped;
  }
});
document.addEventListener('mouseup', (e) => {
  if (e.button === 0) { S.mouseDown = false; S.triggerReady = true; }
  if (e.button === 2) S.rightDown = false;
});
document.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('wheel', (e) => {
  if (!S.joined || isOverlay() || !S.alive) return;
  const order = ownedWeapons();
  const i = order.indexOf(S.current);
  const n = order[(i + (e.deltaY > 0 ? 1 : -1) + order.length) % order.length];
  switchWeapon(n);
});

function ownedWeapons() {
  const me = S.me;
  if (!me) return ['knife'];
  return [me.pri, me.sec, 'knife', me.gr > 0 ? 'grenade' : null].filter(Boolean);
}

function switchWeapon(key) {
  if (!key || key === S.current || !S.alive) return;
  if (!ownedWeapons().includes(key)) return;
  S.lastWeapon = S.current;
  S.current = key;
  S.switchAt = performance.now();
  S.scoped = false;
  S.nextFire = Math.max(S.nextFire, performance.now() + 200);
  setViewWeapon(key);
  vmSwing = 0.25;
  send({ t: 'switch', w: key });
}

document.addEventListener('keydown', (e) => {
  if (!S.joined) return;
  const chat = $('chat-input');
  if (S.overlay === 'chat') {
    if (e.code === 'Enter') {
      const txt = chat.value.trim();
      if (txt) send({ t: 'chat', m: txt });
      closeChat();
      e.preventDefault();
    } else if (e.code === 'Escape') closeChat();
    return;
  }
  if (e.code === 'Tab') { e.preventDefault(); $('scoreboard').classList.remove('hidden'); return; }
  if (S.overlay === 'buy') {
    if (e.code === 'KeyB' || e.code === 'Escape') { closeOverlay(); e.preventDefault(); return; }
    const n = parseInt(e.key, 10);
    if (n >= 1 && n <= SHOP.length) send({ t: 'buy', item: SHOP[n - 1] });
    return;
  }
  if (S.overlay === 'team') {
    if (e.code === 'KeyM' || e.code === 'Escape') closeOverlay();
    return;
  }
  if (S.overlay === 'pause') return;
  S.keys[e.code] = true;
  switch (e.code) {
    case 'Digit1': switchWeapon(S.me && S.me.pri); break;
    case 'Digit2': switchWeapon(S.me && S.me.sec); break;
    case 'Digit3': switchWeapon('knife'); break;
    case 'Digit4': switchWeapon(S.me && S.me.gr > 0 ? 'grenade' : null); break;
    case 'KeyQ': switchWeapon(ownedWeapons().includes(S.lastWeapon) ? S.lastWeapon : null); break;
    case 'KeyR': send({ t: 'reload' }); break;
    case 'KeyB':
      if (S.me && S.me.buy) openOverlay('buy');
      else hud.notice('Nakupovat můžeš jen na začátku kola u svého spawnu.');
      break;
    case 'KeyM': openOverlay('team'); break;
    case 'KeyY': case 'KeyT':
      e.preventDefault();
      S.overlay = 'chat';
      S.keys = {};
      chat.classList.remove('hidden');
      chat.value = '';
      chat.focus();
      break;
    case 'Space': e.preventDefault(); break;
    default:
  }
});
document.addEventListener('keyup', (e) => {
  S.keys[e.code] = false;
  if (e.code === 'Tab') $('scoreboard').classList.add('hidden');
});
window.addEventListener('blur', () => { S.keys = {}; S.mouseDown = false; });

function closeChat() {
  const chat = $('chat-input');
  chat.blur();
  chat.classList.add('hidden');
  S.overlay = null;
}

function openOverlay(kind) {
  S.overlay = kind;
  S.keys = {};
  S.mouseDown = false;
  $('pause').classList.toggle('hidden', kind !== 'pause');
  $('team-menu').classList.toggle('hidden', kind !== 'team');
  $('buy-menu').classList.toggle('hidden', kind !== 'buy');
  $('click-to-play').classList.add('hidden');
  if (kind === 'buy' && S.me) hud.renderBuy(S.me);
  if (kind === 'team' && S.last) {
    $('tm-e-count').textContent = `${S.last.pl.filter((p) => p.tm === 'E').length} hráčů`;
    $('tm-k-count').textContent = `${S.last.pl.filter((p) => p.tm === 'K').length} hráčů`;
  }
  if (document.pointerLockElement) document.exitPointerLock();
}
function closeOverlay() {
  S.overlay = null;
  $('pause').classList.add('hidden');
  $('team-menu').classList.add('hidden');
  $('buy-menu').classList.add('hidden');
  lockPointer();
  setTimeout(() => {
    if (document.pointerLockElement !== canvas && S.overlay === null) $('click-to-play').classList.remove('hidden');
  }, 300);
}

// tlačítka menu
document.querySelectorAll('#menu [data-team]').forEach((b) => b.addEventListener('click', () => {
  const name = $('name-input').value.trim() || 'Skřítek' + Math.floor(Math.random() * 100);
  if (!S.ws || S.ws.readyState !== 1) { $('menu-status').textContent = 'Ještě nejsem připojen k serveru, chvilku…'; return; }
  settings.name = name;
  localStorage.setItem('vs_name', name);
  sfx.initAudio();
  send({ t: 'join', name, team: b.dataset.team });
  S.joined = true;
  $('menu').classList.add('hidden');
  $('hud').classList.remove('hidden');
  lockPointer();
}));
document.querySelectorAll('#team-menu [data-switch]').forEach((b) => b.addEventListener('click', () => {
  send({ t: 'team', team: b.dataset.switch });
  closeOverlay();
}));
$('team-close').addEventListener('click', closeOverlay);
$('resume-btn').addEventListener('click', closeOverlay);
$('team-btn').addEventListener('click', () => openOverlay('team'));
$('buy-items').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-item]');
  if (btn) send({ t: 'buy', item: btn.dataset.item });
});
$('name-input').value = settings.name;
$('name-input').addEventListener('keydown', (e) => {
  if (e.code === 'Enter') document.querySelector('#menu [data-team="auto"]').click();
});
const sens = $('sens'), vol = $('vol');
sens.value = settings.sens; vol.value = settings.vol;
const showSettings = () => {
  $('sens-val').textContent = Number(sens.value).toFixed(2);
  $('vol-val').textContent = Math.round(vol.value * 100) + ' %';
};
showSettings();
sens.addEventListener('input', () => { settings.sens = parseFloat(sens.value); localStorage.setItem('vs_sens', sens.value); showSettings(); });
vol.addEventListener('input', () => { settings.vol = parseFloat(vol.value); sfx.setVolume(settings.vol); localStorage.setItem('vs_vol', vol.value); showSettings(); });
$('share-url').textContent = location.href;

// ---------------------------------------------------------------- pohyb hráče
function canMove() {
  return S.alive && S.roundState !== 'freeze' && S.overlay !== 'chat' && S.overlay !== 'pause' && S.overlay !== 'team';
}

function updateMovement(dt) {
  const keys = S.keys;
  const me = S.me;
  const using = !!keys.KeyE && me && (me.plant > 0 || me.defuse > 0);
  let fx = 0, fz = 0;
  if (canMove() && !using) {
    if (keys.KeyW) fz -= 1;
    if (keys.KeyS) fz += 1;
    if (keys.KeyA) fx -= 1;
    if (keys.KeyD) fx += 1;
  }
  const wantCrouch = canMove() && (keys.ControlLeft || keys.ControlRight || keys.KeyC);
  if (wantCrouch) S.crouch = true;
  else if (S.crouch) {
    if (isFree({ x: S.pos.x, y: S.pos.y + 0.01, z: S.pos.z }, PLAYER.radius, PLAYER.height)) S.crouch = false;
  }
  const w = WEAPONS[S.current] || WEAPONS.knife;
  let speed = S.crouch ? PLAYER.crouchSpeed : (keys.ShiftLeft || keys.ShiftRight) ? PLAYER.walkSpeed : PLAYER.runSpeed;
  speed *= w.speedMul || 1;
  if (S.scoped) speed *= 0.6;
  const len = Math.hypot(fx, fz);
  let wx = 0, wz = 0;
  if (len > 0) {
    fx /= len; fz /= len;
    const sin = Math.sin(S.yaw), cos = Math.cos(S.yaw);
    wx = (fx * cos + fz * sin) * speed;
    wz = (-fx * sin + fz * cos) * speed;
  }
  const accel = S.onGround ? 14 : 2.5;
  const k = Math.min(1, accel * dt);
  S.vel.x += (wx - S.vel.x) * k;
  S.vel.z += (wz - S.vel.z) * k;
  if (S.onGround && canMove() && keys.Space && !S.crouch) {
    S.vel.y = PLAYER.jumpVel;
    S.onGround = false;
  }
  S.vel.y -= PLAYER.gravity * dt;
  const h = S.crouch ? PLAYER.crouchHeight : PLAYER.height;
  const wasGround = S.onGround;
  const fallSpeed = S.vel.y;
  const res = moveAABB(S.pos, PLAYER.radius, h, S.vel.x * dt, S.vel.y * dt, S.vel.z * dt);
  if (res.x) S.vel.x = 0;
  if (res.z) S.vel.z = 0;
  if (res.y) S.vel.y = 0;
  S.onGround = res.onGround;
  if (S.onGround && !wasGround && fallSpeed < -6) sfx.land();
  // kroky ve sněhu
  const hs = Math.hypot(S.vel.x, S.vel.z);
  if (S.onGround && hs > 3.5 && !(keys.ShiftLeft || keys.ShiftRight) && !S.crouch) {
    S.stepAcc += hs * dt;
    if (S.stepAcc > 2.2) { S.stepAcc = 0; sfx.step(null, 0.18); }
  }
  S.crouchAmt += ((S.crouch ? 1 : 0) - S.crouchAmt) * Math.min(1, dt * 12);
}

// ---------------------------------------------------------------- střelba
function aimDir(spread) {
  const yaw = S.yaw + S.punchYaw;
  const pitch = S.pitch + S.punch;
  const cp = Math.cos(pitch);
  const f = new THREE.Vector3(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp);
  if (spread > 0) {
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const up = new THREE.Vector3().crossVectors(right, f).normalize();
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * spread;
    f.addScaledVector(right, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).normalize();
  }
  return f;
}

function eyePos() {
  const eye = PLAYER.eye + (PLAYER.crouchEye - PLAYER.eye) * S.crouchAmt;
  return [S.pos.x, S.pos.y + eye, S.pos.z];
}

function predictedAmmo() {
  const me = S.me;
  if (!me || !me.ammo[S.current]) return { mag: 0, res: 0 };
  const a = me.ammo[S.current];
  const pend = S.pending.filter((p) => p.w === S.current).length;
  return { mag: Math.max(0, a.mag - pend), res: a.res };
}

function currentSpread(w) {
  let base = w.spread;
  if (w.scope && S.scoped) base = w.scopedSpread;
  const hs = Math.hypot(S.vel.x, S.vel.z);
  const moveFrac = Math.min(1, hs / PLAYER.runSpeed);
  let s = base + w.moveSpread * moveFrac * moveFrac;
  if (!S.onGround) s += 0.08;
  if (S.crouch) s *= 0.75;
  return s + S.spray;
}

function tryShoot() {
  const now = performance.now();
  const me = S.me;
  if (!S.alive || !me || !S.mouseDown || isOverlay()) return;
  if (S.roundState === 'freeze') return;
  if (now < S.nextFire) return;
  const w = WEAPONS[S.current];
  if (!w) return;

  if (w.type === 'grenade') {
    if (!S.triggerReady || me.gr <= 0) return;
    S.triggerReady = false;
    const d = aimDir(0);
    send({ t: 'throw', dir: [d.x, d.y + 0.08, d.z] });
    S.nextFire = now + 700;
    vmSwing = 0.4;
    sfx.swing(null);
    return;
  }
  if (w.type === 'melee') {
    S.nextFire = now + w.rate * 1000;
    const d = aimDir(0);
    send({ t: 'shoot', seq: ++S.seq, time: serverNow() - INTERP_DELAY, dirs: [[d.x, d.y, d.z]] });
    vmSwing = 0.35;
    sfx.swing(null);
    return;
  }
  if (!w.auto && !S.triggerReady) return;
  if (me.rl > 0) return;
  const ammo = predictedAmmo();
  if (ammo.mag <= 0) {
    S.triggerReady = false;
    sfx.dryFire();
    if (ammo.res > 0) send({ t: 'reload' });
    S.nextFire = now + 250;
    return;
  }
  S.triggerReady = false;
  S.nextFire = now + w.rate * 1000;
  const spread = currentSpread(w);
  const dirs = [];
  const o = eyePos();
  for (let i = 0; i < (w.pellets || 1); i++) {
    const d = aimDir(spread);
    dirs.push([d.x, d.y, d.z]);
    // vlastní stopa střely (jen zdi – zásahy hlásí server)
    const hit = raycastWorld(o, [d.x, d.y, d.z], 200);
    const end = [o[0] + d.x * hit.t, o[1] + d.y * hit.t, o[2] + d.z * hit.t];
    if (vmMuzzle && !S.scoped) {
      const mv = new THREE.Vector3();
      vmMuzzle.getWorldPosition(mv);
      addTracer([mv.x, mv.y, mv.z], end);
    }
    if (hit.hit) addPuff(end, 0xffffff, 0.3);
  }
  S.seq++;
  S.pending.push({ seq: S.seq, w: S.current });
  send({ t: 'shoot', seq: S.seq, time: serverNow() - INTERP_DELAY, dirs });
  sfx.shot(S.current, null);
  // zpětný ráz
  S.punch += w.recoil * (0.8 + Math.random() * 0.4);
  S.punchYaw += (Math.random() - 0.5) * w.recoil * 0.6;
  S.spray = Math.min(0.06, S.spray + w.recoil * 0.4);
  vmKick = 1;
  muzzleLight.intensity = 6;
  flashSprite.material.opacity = 1;
  if (S.scoped && w.scope) S.scoped = false; // po výstřelu z odstřelovačky se zaměřovač zavře
}

// ---------------------------------------------------------------- vzdálení hráči
function getRemote(p) {
  let r = S.remotes.get(p.i);
  if (r && r.team !== p.tm) { scene.remove(r.model.root); r = null; S.remotes.delete(p.i); }
  if (!r) {
    const model = makePlayerModel(p.tm || 'E');
    scene.add(model.root);
    const tag = makeNameTag(p.n, p.tm === 'K' ? '#ff8a80' : '#9dffbf');
    tag.position.y = 2.35;
    model.root.add(tag);
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: DOT_TEX.tex, color: 0xffd36b, transparent: true, opacity: 0, depthWrite: false }));
    flash.scale.set(0.5, 0.5, 1);
    scene.add(flash);
    r = { model, tag, team: p.tm, name: p.n, pos: [p.x, p.y, p.z], yaw: p.yw, alive: !!p.a, deadT: 0, swing: 0, flash: 0, flashSprite: flash, stepAcc: 0, crouch: 0 };
    S.remotes.set(p.i, r);
  }
  return r;
}

function lerpAngle(a, b, t) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

function updateRemotes(dt) {
  if (!S.last || S.snaps.length === 0) return;
  const renderT = serverNow() - INTERP_DELAY;
  let a = null, b = null;
  for (let i = S.snaps.length - 1; i >= 0; i--) {
    if (S.snaps[i].time <= renderT) { a = S.snaps[i]; b = S.snaps[i + 1] || null; break; }
  }
  if (!a) { a = S.snaps[0]; b = null; }
  const f = b ? (renderT - a.time) / Math.max(1, b.time - a.time) : 0;
  const latest = S.snaps[S.snaps.length - 1];
  const seen = new Set();
  for (const p of latest.map.values()) {
    if (p.i === S.id || !p.tm) continue;
    seen.add(p.i);
    const r = getRemote(p);
    const pa = a.map.get(p.i) || p;
    const pb = b ? (b.map.get(p.i) || pa) : pa;
    const ff = Math.max(0, Math.min(1, f));
    const nx = pa.x + (pb.x - pa.x) * ff, ny = pa.y + (pb.y - pa.y) * ff, nz = pa.z + (pb.z - pa.z) * ff;
    const moved = Math.hypot(nx - r.pos[0], nz - r.pos[2]);
    r.pos = [nx, ny, nz];
    r.yaw = lerpAngle(pa.yw, pb.yw, ff);
    const pitch = pa.pt + (pb.pt - pa.pt) * ff;
    const alive = !!pa.a;
    const root = r.model.root;
    root.position.set(nx, ny, nz);
    root.rotation.y = r.yaw;
    r.model.arms.rotation.x = pitch;
    const crouchTarget = pa.c ? PLAYER.crouchHeight / PLAYER.height : 1;
    r.crouch += (crouchTarget - (r.crouch || 1)) * Math.min(1, dt * 12);
    r.model.body.scale.y = r.crouch || 1;
    r.model.setWeapon(p.w === 'grenade' ? 'grenade' : p.w);
    r.model.bomb.visible = !!p.b;
    // chůze – kývání nohou
    const speed = moved / Math.max(dt, 0.001);
    r.walk = (r.walk || 0) + speed * dt * 2.2;
    const swingAmt = alive && speed > 0.5 ? Math.sin(r.walk) * 0.5 : 0;
    r.model.legL.rotation.x = swingAmt;
    r.model.legR.rotation.x = -swingAmt;
    if (alive && speed > 4 && ny < 0.1) {
      r.stepAcc += speed * dt;
      if (r.stepAcc > 2.2) { r.stepAcc = 0; sfx.step(r.pos, 0.35); }
    }
    // smrt – postava se překotí
    if (!alive && r.alive) r.deadT = 0;
    if (!alive) {
      r.deadT += dt;
      root.rotation.x = -Math.min(1, r.deadT * 3) * Math.PI / 2 * 0.95;
      root.position.y = ny + 0.2;
      root.visible = r.deadT < 5;
    } else {
      root.rotation.x = 0;
      root.visible = true;
    }
    r.alive = alive;
    r.tag.visible = alive && !!S.team && p.tm === S.team;
    if (S.spectate === p.i && !S.alive) root.visible = false;
    if (r.swing > 0) { r.swing -= dt; r.model.arms.rotation.x -= Math.sin(r.swing * 10) * 0.8; }
    // záblesk z hlavně
    if (r.flash > 0 && r.model.muzzle) {
      r.flash -= dt;
      const v = new THREE.Vector3();
      r.model.muzzle.getWorldPosition(v);
      r.flashSprite.position.copy(v);
      r.flashSprite.material.opacity = 1;
    } else r.flashSprite.material.opacity = 0;
  }
  for (const [id, r] of S.remotes) {
    if (!seen.has(id)) {
      scene.remove(r.model.root);
      scene.remove(r.flashSprite);
      S.remotes.delete(id);
    }
  }

  // granáty
  const gseen = new Set();
  for (const g of latest.g) {
    gseen.add(g.i);
    let m = S.grenadeMeshes.get(g.i);
    if (!m) {
      m = makeWeaponModel('grenade').group;
      m.scale.setScalar(1.6);
      scene.add(m);
      S.grenadeMeshes.set(g.i, m);
    }
    const ga = a.g ? a.g.find((x) => x.i === g.i) : null;
    const gb = b && b.g ? b.g.find((x) => x.i === g.i) : null;
    if (ga && gb) m.position.set(ga.x + (gb.x - ga.x) * f, ga.y + (gb.y - ga.y) * f + 0.1, ga.z + (gb.z - ga.z) * f);
    else m.position.set(g.x, g.y + 0.1, g.z);
    m.rotation.x += dt * 8;
  }
  for (const [id, m] of S.grenadeMeshes) {
    if (!gseen.has(id)) { scene.remove(m); S.grenadeMeshes.delete(id); }
  }

  // bomba na zemi
  const bomb = S.last.bomb;
  const showBomb = bomb.s === 'dropped' || bomb.s === 'planted';
  if (showBomb) {
    if (!S.bombMesh) {
      S.bombMesh = makeWeaponModel('bomb').group;
      S.bombMesh.scale.setScalar(2.5);
      const light = new THREE.PointLight(0xff2020, 0, 6, 2);
      light.position.y = 0.4;
      S.bombMesh.add(light);
      S.bombMesh.userData.light = light;
      scene.add(S.bombMesh);
    }
    S.bombMesh.visible = true;
    S.bombMesh.position.set(bomb.x, bomb.y + 0.2, bomb.z);
    if (bomb.s === 'planted') {
      const interval = Math.max(0.15, Math.min(1, bomb.tl / 20));
      const nowS = performance.now() / 1000;
      const on = (nowS % interval) < interval * 0.3;
      S.bombMesh.userData.light.intensity = on ? 8 : 0;
      if (on && nowS - S.lastBeep > interval * 0.9) { S.lastBeep = nowS; sfx.beep([bomb.x, bomb.y, bomb.z]); }
    } else S.bombMesh.userData.light.intensity = 0;
  } else if (S.bombMesh) S.bombMesh.visible = false;
}

// ---------------------------------------------------------------- kamera
function spectateTarget() {
  if (!S.last) return null;
  const alive = S.last.pl.filter((p) => p.a && p.tm && p.i !== S.id);
  if (!alive.length) return null;
  const pref = S.team ? alive.filter((p) => p.tm === S.team) : alive;
  const pool = pref.length ? pref : alive;
  if (S.spectate != null && pool.some((p) => p.i === S.spectate)) return S.spectate;
  return pool[0].i;
}

function cycleSpectate() {
  if (!S.last) return;
  const alive = S.last.pl.filter((p) => p.a && p.tm && p.i !== S.id && (!S.team || p.tm === S.team));
  if (!alive.length) return;
  const i = alive.findIndex((p) => p.i === S.spectate);
  S.spectate = alive[(i + 1) % alive.length].i;
}
document.addEventListener('mousedown', (e) => {
  if (e.button === 0 && S.joined && !S.alive && !isOverlay()) cycleSpectate();
});

function updateCamera(dt) {
  if (S.alive) {
    const e = eyePos();
    camera.position.set(e[0], e[1], e[2]);
    camera.rotation.set(S.pitch + S.punch, S.yaw + S.punchYaw, 0);
    viewModel.visible = !S.scoped;
    hud.spectateText(null);
  } else {
    viewModel.visible = false;
    const sinceDeath = performance.now() - S.deathTime;
    const target = sinceDeath > 2000 || !S.deathTime ? spectateTarget() : null;
    S.spectate = target;
    const r = target != null ? S.remotes.get(target) : null;
    if (r) {
      const eye = (r.crouch || 1) < 0.9 ? PLAYER.crouchEye : PLAYER.eye;
      camera.position.set(r.pos[0], r.pos[1] + eye, r.pos[2]);
      const p = S.last.pl.find((q) => q.i === target);
      camera.rotation.set(p ? p.pt : 0, r.yaw, 0);
      hud.spectateText(`👀 Sleduješ: ${r.name} · klikni pro dalšího hráče`);
    } else {
      // pohled shora na vesnici
      const t = performance.now() / 1000;
      if (!S.team || sinceDeath > 2000) {
        camera.position.set(Math.sin(t * 0.08) * 45, 30, Math.cos(t * 0.08) * 45);
        camera.lookAt(0, 0, 0);
      } else {
        camera.position.set(S.pos.x, S.pos.y + 3, S.pos.z + 2);
        camera.lookAt(S.pos.x, S.pos.y, S.pos.z);
      }
      hud.spectateText(S.team ? (S.roundState === 'warmup' ? 'Za chvíli se znovu objevíš…' : 'Počkej na další kolo…') : 'Jsi divák · M = vybrat tým');
    }
  }
  const scoped = S.alive && S.scoped && WEAPONS[S.current] && WEAPONS[S.current].scope;
  const targetFov = scoped ? 20 : 75;
  if (Math.abs(camera.fov - targetFov) > 0.1) {
    camera.fov = targetFov;
    camera.updateProjectionMatrix();
  }
  hud.el.scope.classList.toggle('hidden', !scoped);
  hud.el.crosshair.style.visibility = scoped || !S.alive ? 'hidden' : 'visible';
  sfx.setListener(camera.position.x, camera.position.y, camera.position.z, camera.rotation.y);
}

function updateViewModel(dt, time) {
  const hs = Math.hypot(S.vel.x, S.vel.z);
  const bob = S.onGround ? Math.min(1, hs / 6) : 0;
  vmKick = Math.max(0, vmKick - dt * 10);
  vmSwing = Math.max(0, vmSwing - dt);
  viewModel.position.set(
    VM_BASE.x + Math.sin(time * 9) * 0.012 * bob,
    VM_BASE.y + Math.abs(Math.cos(time * 9)) * 0.012 * bob - vmSwing * 0.4 + (S.me && S.me.rl > 0 ? -0.12 : 0),
    VM_BASE.z + vmKick * 0.06,
  );
  viewModel.rotation.set(vmKick * 0.15 + (S.current === 'knife' ? -vmSwing * 3 : 0), 0, 0);
  muzzleLight.intensity = Math.max(0, muzzleLight.intensity - dt * 80);
  flashSprite.material.opacity = Math.max(0, flashSprite.material.opacity - dt * 25);
  if (vmMuzzle) {
    const v = new THREE.Vector3();
    vmMuzzle.getWorldPosition(v);
    camera.worldToLocal(v);
    flashSprite.position.copy(v);
  }
}

// ---------------------------------------------------------------- HUD každý snímek
function updateHud() {
  const s = S.last, me = S.me;
  if (!s || !me) return;
  hud.updateTop(s, s.pl);
  const ammo = predictedAmmo();
  hud.updateStatus(me, S.alive, { current: S.current, mag: ammo.mag, res: ammo.res, hasBomb: S.alive && !!(s.pl.find((p) => p.i === S.id) || {}).b });

  // průběh – pokládání / zneškodňování / přebíjení
  if (me.plant > 0) hud.progress('Pokládám uhelnou bombu…', me.plant / ROUND.plantTime);
  else if (me.defuse > 0) hud.progress('Zneškodňuji bombu…', me.defuse / ROUND.defuseTime);
  else if (me.rl > 0 && WEAPONS[S.current] && WEAPONS[S.current].reload) hud.progress('Přebíjím…', 1 - me.rl / WEAPONS[S.current].reload);
  else hud.progress(null);

  // nápovědy k bombě
  let hint = null;
  const mine = s.pl.find((p) => p.i === S.id);
  if (S.alive && mine && mine.b && s.st === 'live') hint = me.site ? `Jsi u stromu ${me.site} – drž E pro položení bomby` : 'Neseš bombu – dones ji ke stromu A nebo B';
  if (S.alive && S.team === 'E' && s.bomb.s === 'planted') {
    const d = Math.hypot(S.pos.x - s.bomb.x, S.pos.y - s.bomb.y, S.pos.z - s.bomb.z);
    hint = d < 2 ? 'Drž E pro zneškodnění bomby!' : `Bomba tiká u stromu ${s.bomb.site}! Zneškodni ji!`;
  }
  if (S.alive && S.team === 'K' && s.bomb.s === 'dropped') hint = 'Bomba leží na zemi – seber ji (červená tečka na radaru)';
  if (s.st === 'freeze' && S.alive) hint = 'Nákupní čas – stiskni B';
  hud.bombHint(hint);

  if (!$('scoreboard').classList.contains('hidden')) hud.renderScoreboard(s.pl, S.id, s.sc);
  if (S.overlay === 'buy') {
    if (!me.buy) closeOverlay();
    else if (S.lastBuyKey !== me.$ + '|' + me.pri + me.sec + me.gr + me.ar) {
      S.lastBuyKey = me.$ + '|' + me.pri + me.sec + me.gr + me.ar;
      hud.renderBuy(me);
    }
  }
  const radarPos = S.alive ? S.pos : camera.position;
  hud.drawRadar(radarPos, S.alive ? S.yaw : camera.rotation.y, s.pl, S.team, s.bomb, S.id);
}

// ---------------------------------------------------------------- hlavní smyčka
let lastFrame = performance.now();
function frame() {
  requestAnimationFrame(frame);
  const now = performance.now();
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  const time = now / 1000;

  if (S.joined && S.me) {
    if (S.alive) {
      updateMovement(dt);
      tryShoot();
    }
    S.punch *= Math.exp(-dt * 7);
    S.punchYaw *= Math.exp(-dt * 7);
    S.spray = Math.max(0, S.spray - dt * 0.12);
    if (now - S.lastSend > 1000 / SEND_RATE) {
      S.lastSend = now;
      send({
        t: 'in', x: S.pos.x, y: S.pos.y, z: S.pos.z, yw: S.yaw, pt: S.pitch,
        c: S.crouch ? 1 : 0, u: S.alive && !!S.keys.KeyE && S.overlay === null ? 1 : 0,
      });
    }
    if (now - S.lastPing > 2000) {
      S.lastPing = now;
      send({ t: 'ping', c: now, r: S.rtt });
    }
  }
  updateRemotes(dt);
  updateCamera(dt);
  updateViewModel(dt, time);
  updateEffects(dt);
  world.update(dt, time, camera.position);
  updateHud();
  renderer.render(scene, camera);
}

// úvodní kamera v menu
camera.position.set(0, 25, 50);
camera.lookAt(0, 0, 0);
connect();
frame();

// pro ladění v konzoli
window.__game = { S, send };
