// Hlavní herní klient – Vánoční střílečka v2.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { PLAYER, WEAPONS, TEAMS, SHOP, ROUND, NADES, AIRSTRIKE, BOT_MAX } from '/shared/constants.js';
import { MAPS, WORLD, loadMap, DEFAULT_MAP } from '/shared/map.js';
import { movePlayer, isFree, raycastWorld, lineOfSight, onIce, simulateThrow, raySphere } from '/shared/physics.js';
import { buildWorld, DOT_TEX } from './world.js';
import { makePlayerModel, makeWeaponModel, makeViewHands, makeNameTag, preloadCharacters } from './models.js';
import { isTouchDevice, createTouchControls } from './touch.js';
import { openLocker, closeLocker } from './locker.js';
import { settings, saveSetting, resetBinds, actionsFor, keyName, kbd } from './settings.js';
import * as hud from './hud.js';
import * as sfx from './audio.js';
import { createAirstrikeFx } from './airstrike.js';
import { createMushroomFx } from './mushroom.js';
import { playMusic, setMusicVolume, setMusicTension, duckMusic } from './music.js';

const $ = (id) => document.getElementById(id);
const INTERP_DELAY = 100; // ms
const SEND_RATE = 30;
const TOUCH = isTouchDevice();
if (TOUCH) document.body.classList.add('touch');

// ---------------------------------------------------------------- renderer a scéna
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: settings.quality !== 'low', powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(settings.fov, window.innerWidth / window.innerHeight, 0.05, 900);
camera.rotation.order = 'YXZ';
scene.add(camera);

let composer = null, bloom = null;
function pixelRatio() {
  const dpr = window.devicePixelRatio || 1;
  if (settings.quality === 'high') return Math.min(dpr, 1.75);
  if (settings.quality === 'medium') return Math.min(dpr, 1.25);
  return Math.min(dpr, TOUCH ? 1 : 1);
}
function setupRendering() {
  renderer.setPixelRatio(pixelRatio());
  renderer.setSize(window.innerWidth, window.innerHeight);
  if (composer) {
    for (const ps of composer.passes) if (ps.dispose) ps.dispose();
    composer.dispose(); composer = null; bloom = null;
  }
  if (settings.quality === 'high') {
    composer = new EffectComposer(renderer);
    composer.setPixelRatio(pixelRatio());
    composer.setSize(window.innerWidth, window.innerHeight);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth / 2, window.innerHeight / 2), 0.45, 0.5, 0.82);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }
}
setupRendering();

let world = null;
function rebuildWorld() {
  $('loading').classList.remove('hidden');
  if (world) { try { world.dispose(); } catch (err) { console.error(err); } }
  world = buildWorld(scene, renderer, settings.quality);
  hud.invalidate();
  updateMenuMap();
  $('loading').classList.add('hidden');
}
function setMap(id) {
  if (!MAPS[id]) return;
  if (WORLD.id === id && world) return;
  loadMap(id);
  rebuildWorld();
  clearSmokes();
  airFx.clear();
  mushFx.clear();
  if (S.joined) playMusic(id); // každá mapa má vlastní znělku
}

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  if (composer) composer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
});

sfx.setVolume(settings.vol);

// ---------------------------------------------------------------- stav
const S = {
  ws: null, id: null, joined: false,
  snaps: [], last: null, me: null, timeOffset: null,
  pos: { x: 0, y: 0, z: -40 }, vel: { x: 0, y: 0, z: 0 },
  yaw: Math.PI, pitch: 0, punch: 0, punchYaw: 0,
  onGround: true, lastGround: 0, jumpBuffer: 0, crouch: false, crouchWant: false, crouchAmt: 0,
  alive: false, wasAlive: false, team: null,
  current: 'pistol', lastWeapon: 'knife', switchAt: 0,
  mouseDown: false, rightDown: false, triggerReady: true, touchFirePrev: false,
  nextFire: 0, seq: 0, pending: [], spray: 0, burst: 0, lastShot: 0,
  scoped: false, rescopeAt: 0, act: {}, tp: -1,
  nadeHold: null, touchNear: false, altQueued: false,
  lastSend: 0, stepAcc: 0, lastPing: 0, rtt: 0,
  spectate: null, deathTime: 0,
  reloading: 0,
  remotes: new Map(),
  grenadeMeshes: new Map(),
  roundState: 'warmup',
  bombMesh: null, lastBeep: 0,
  overlay: null, // 'buy' | 'pause' | 'team' | 'map' | 'locker' | 'chat' | null
  waitingBind: null, helpOverride: null,
  stamina: 1, sprinting: false, sprintAmt: 0, lastSprint: 0, exhausted: false, touchSprintT: 0,
  lastBuyKey: '', lastMapKey: '',
  ads: false, adsAmt: 0, // míření mířidly (pravé tlačítko) u zbraní bez optiky
};

// ---------------------------------------------------------------- pohledová zbraň a ruce
const viewModel = new THREE.Group();
camera.add(viewModel);
const VM_BASE = new THREE.Vector3(0.2, -0.2, -0.42);
viewModel.position.copy(VM_BASE);
viewModel.scale.setScalar(0.7);
// paže: ramena jsou „u těla“ (hýbou se se zbraní jen částečně), lokty a zápěstí dopočítá IK
const vmArms = new THREE.Group();
camera.add(vmArms);
vmArms.position.copy(VM_BASE);
vmArms.scale.setScalar(0.7);
let vmWeapon = null, vmWeaponKey = '', vmHands = null, vmHandsKey = '';
let vmKick = 0, vmSwing = 0, vmHeavy = 0;
// animace zbraně v ruce: trik / prohlídka (F) a útok nožem
let vmRest = null, vmTrick = null, vmAtk = null, lastTrick = '', slashSide = 1;
// poloha mířidel zbraně v souřadnicích pohledové skupiny (pro míření přes mířidla)
const vmSight = new THREE.Vector3(0, 0.05, 0);
const ADS_ZOOM = { pistol: 0.82, magnum: 0.78, smg: 0.8, shotgun: 0.86, rifle: 0.7 };
function canAds(w) { return !!(w && w.type === 'gun' && !w.scope); }

function disposeModel(m) { try { if (m && m.dispose) m.dispose(); } catch (err) { console.error(err); } }

function setViewWeapon(key) {
  const wrap = settings.cos.wraps[key] || 'factory';
  const id = key + ':' + wrap;
  if (id === vmWeaponKey && vmWeapon) return;
  if (vmWeapon) { viewModel.remove(vmWeapon.group); disposeModel(vmWeapon); }
  vmWeapon = makeWeaponModel(key, wrap, { view: true, lite: settings.quality === 'low' });
  vmWeaponKey = id;
  vmRest = { p: vmWeapon.group.position.clone(), q: vmWeapon.group.quaternion.clone() };
  try {
    vmWeapon.group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(vmWeapon.group);
    if (!box.isEmpty()) vmSight.set((box.min.x + box.max.x) / 2, box.max.y, 0);
  } catch (err) { vmSight.set(0, 0.05, 0); }
  viewModel.add(vmWeapon.group);
}
function setViewHands() {
  const team = S.team === 'K' ? 'K' : 'E';
  const id = team + ':' + settings.cos.skin[team];
  if (id === vmHandsKey && vmHands) return;
  if (vmHands) { vmArms.remove(vmHands.group); disposeModel(vmHands); }
  vmHands = makeViewHands(team, settings.cos.skin[team], { view: true, lite: settings.quality === 'low' });
  vmHandsKey = id;
  vmArms.add(vmHands.group);
}
setViewWeapon('pistol');
setViewHands();

const muzzleLight = new THREE.PointLight(0xffd080, 0, 9, 2);
camera.add(muzzleLight);
muzzleLight.position.set(0.2, -0.1, -1);
const flashSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: DOT_TEX.tex, color: 0xffd36b, transparent: true, depthTest: false, depthWrite: false, opacity: 0 }));
flashSprite.scale.set(0.25, 0.25, 1);
flashSprite.renderOrder = 20;
camera.add(flashSprite);

// stálé světlo pro výbuchy (počet světel se nemění => žádné překompilování shaderů)
const boomLights = [0, 1].map(() => {
  const l = new THREE.PointLight(0xffa040, 0, 30, 1.6);
  scene.add(l);
  return { light: l, life: 0, max: 1, base: 0 };
});
const bombLight = new THREE.PointLight(0xff2020, 0, 7, 2);
scene.add(bombLight);

// ---------------------------------------------------------------- efekty
const effects = [];
const airFx = createAirstrikeFx(scene);
const mushFx = createMushroomFx(scene, { low: settings.quality === 'low' }); // výbuch uhelné bomby
const tracerMat = new THREE.LineBasicMaterial({ color: 0xfff2c0, transparent: true, opacity: 0.9 });
function addTracer(from, to) {
  const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...from), new THREE.Vector3(to[0], to[1], to[2])]);
  const line = new THREE.Line(geo, tracerMat.clone());
  scene.add(line);
  effects.push({ obj: line, life: 0.07, max: 0.07, kind: 'fade' });
}
const puffMat = new THREE.SpriteMaterial({ map: DOT_TEX.tex, color: 0xffffff, transparent: true, depthWrite: false });
function sprite(p, color, size) {
  const m = puffMat.clone();
  m.color.set(color);
  const s = new THREE.Sprite(m);
  s.position.set(p[0], p[1], p[2]);
  s.scale.set(size, size, 1);
  scene.add(s);
  return s;
}
function addPuff(p, color = 0xffffff, size = 0.35, life = 0.4) {
  effects.push({ obj: sprite(p, color, size), life, max: life, kind: 'puff', grow: size * 2 });
}
function addSparkles(p, n = 8) {
  const colors = [0xff3040, 0xffd36b, 0xffffff, 0x30ff60];
  for (let i = 0; i < n; i++) {
    effects.push({ obj: sprite(p, colors[i % colors.length], 0.12), life: 0.5, max: 0.5, kind: 'spark', v: [(Math.random() - 0.5) * 4, Math.random() * 4, (Math.random() - 0.5) * 4] });
  }
}
function flashLight(p, intensity, life) {
  const slot = boomLights.reduce((a, b) => (a.life < b.life ? a : b));
  slot.light.position.set(p[0], p[1] + 1, p[2]);
  slot.base = intensity; slot.life = life; slot.max = life;
  slot.light.intensity = intensity;
}
function addExplosion(p, big) {
  const r = big ? 9 : 4.5;
  const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshBasicMaterial({ color: 0xffb040, transparent: true, opacity: 0.9, depthWrite: false }));
  ball.position.set(p[0], p[1], p[2]);
  scene.add(ball);
  effects.push({ obj: ball, life: 0.55, max: 0.55, kind: 'boom', r });
  flashLight(p, big ? 600 : 260, 0.6);
  for (let i = 0; i < (big ? 40 : 20); i++) {
    const sp = big ? 14 : 9;
    effects.push({ obj: sprite(p, i % 3 ? 0xffffff : 0xffd36b, 0.5), life: 1.2, max: 1.2, kind: 'spark', v: [(Math.random() - 0.5) * sp, Math.random() * sp * 0.8, (Math.random() - 0.5) * sp] });
  }
  // kouř po výbuchu
  for (let i = 0; i < (big ? 14 : 7); i++) {
    const q = [p[0] + (Math.random() - 0.5) * 2, p[1] + Math.random(), p[2] + (Math.random() - 0.5) * 2];
    effects.push({ obj: sprite(q, 0x555a66, 1.5), life: 2.2, max: 2.2, kind: 'smoke', v: [(Math.random() - 0.5) * 1.5, 1 + Math.random(), (Math.random() - 0.5) * 1.5], grow: big ? 7 : 4 });
  }
}
function addFlashBurst(p) {
  flashLight(p, 900, 0.25);
  for (let i = 0; i < 26; i++) {
    effects.push({ obj: sprite(p, i % 2 ? 0xffffff : 0xfff0a0, 0.25), life: 0.7, max: 0.7, kind: 'spark', v: [(Math.random() - 0.5) * 12, Math.random() * 9, (Math.random() - 0.5) * 12] });
  }
  const s = sprite(p, 0xffffff, 3);
  s.material.depthTest = false;
  effects.push({ obj: s, life: 0.2, max: 0.2, kind: 'puff', grow: 8 });
}
function updateEffects(dt) {
  for (const b of boomLights) {
    if (b.life > 0) { b.life -= dt; b.light.intensity = Math.max(0, b.base * (b.life / b.max)); } else b.light.intensity = 0;
  }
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
    } else if (e.kind === 'smoke') {
      e.obj.position.x += e.v[0] * dt; e.obj.position.y += e.v[1] * dt; e.obj.position.z += e.v[2] * dt;
      const s = 1.5 + e.grow * (1 - f);
      e.obj.scale.set(s, s, 1);
      e.obj.material.opacity = f * 0.55;
    } else if (e.kind === 'boom') { const s = e.r * (1 - f * f) + 0.3; e.obj.scale.set(s, s, s); e.obj.material.opacity = f * 0.8; }
    if (e.life <= 0) {
      scene.remove(e.obj);
      if (e.obj.geometry && e.kind !== 'puff' && e.kind !== 'spark' && e.kind !== 'smoke') e.obj.geometry.dispose();
      if (e.obj.material) e.obj.material.dispose();
      effects.splice(i, 1);
    }
  }
}

// ---------------------------------------------------------------- sněhové clony (kouř)
const smokeClouds = new Map(); // id -> { group, sprites, born }
const smokeMat = new THREE.SpriteMaterial({ map: DOT_TEX.tex, color: 0xe9eef6, transparent: true, depthWrite: false, fog: true });
function makeSmoke(s) {
  const group = new THREE.Group();
  group.position.set(s.x, s.y, s.z);
  const sprites = [];
  const R = WEAPONS.smoke.radius;
  for (let i = 0; i < 34; i++) {
    const m = smokeMat.clone();
    const shade = 0.82 + Math.random() * 0.18;
    m.color.setRGB(shade, shade, shade * 1.03);
    const sp = new THREE.Sprite(m);
    // rozmístění v polokouli
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * R * 0.78;
    const target = new THREE.Vector3(Math.cos(a) * r, 0.6 + Math.random() * R * 0.75, Math.sin(a) * r);
    sp.userData = { target, size: 3.2 + Math.random() * 2.4, rot: (Math.random() - 0.5) * 0.4 };
    sp.scale.set(0.5, 0.5, 1);
    group.add(sp);
    sprites.push(sp);
  }
  scene.add(group);
  return { group, sprites, born: performance.now(), tl: s.tl };
}
function updateSmokes(list, dt) {
  const seen = new Set();
  for (const s of list || []) {
    seen.add(s.i);
    let c = smokeClouds.get(s.i);
    if (!c) { c = makeSmoke(s); smokeClouds.set(s.i, c); }
    c.tl = s.tl;
  }
  for (const [id, c] of smokeClouds) {
    if (!seen.has(id)) { removeSmoke(id); continue; }
    const age = (performance.now() - c.born) / 1000;
    const grow = Math.min(1, age / 1.4);
    const fade = Math.max(0, Math.min(1, c.tl / 2.5));
    for (const sp of c.sprites) {
      const u = sp.userData;
      sp.position.copy(u.target).multiplyScalar(0.25 + 0.75 * grow);
      const sz = u.size * (0.3 + 0.7 * grow);
      sp.scale.set(sz, sz, 1);
      sp.material.rotation += u.rot * dt;
      sp.material.opacity = 0.93 * fade * Math.min(1, age * 3);
    }
  }
}
function removeSmoke(id) {
  const c = smokeClouds.get(id);
  if (!c) return;
  scene.remove(c.group);
  for (const sp of c.sprites) sp.material.dispose();
  smokeClouds.delete(id);
}
function clearSmokes() { for (const id of [...smokeClouds.keys()]) removeSmoke(id); }
// Zakrývá kouř úsečku a–b?
function smokeBlocks(a, b) {
  if (!S.last || !S.last.sm) return false;
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const len = Math.hypot(d[0], d[1], d[2]);
  if (len < 1e-6) return false;
  const n = [d[0] / len, d[1] / len, d[2] / len];
  return S.last.sm.some((s) => raySphere(a, n, [s.x, s.y + 1.5, s.z], WEAPONS.smoke.radius * 0.8, len) < len);
}

// ---------------------------------------------------------------- náhled hodu granátu
const trajGeo = new THREE.BufferGeometry();
trajGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 200), 3));
const trajLine = new THREE.Points(trajGeo, new THREE.PointsMaterial({ color: 0xfff3b0, size: 7, sizeAttenuation: false, map: DOT_TEX.tex, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false }));
trajLine.frustumCulled = false;
trajLine.renderOrder = 10;
trajLine.visible = false;
scene.add(trajLine);
const trajEnd = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.5, 28), new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthTest: false }));
trajEnd.rotation.x = -Math.PI / 2;
trajEnd.renderOrder = 11;
trajEnd.visible = false;
scene.add(trajEnd);

function updateTrajectory() {
  const show = S.alive && S.nadeHold && NADES.includes(S.current) && !S.overlay;
  trajLine.visible = trajEnd.visible = !!show;
  if (!show) return;
  const d = aimDir(0);
  const res = simulateThrow(eyePos(), [d.x, d.y, d.z], S.nadeHold, [S.vel.x, S.vel.y, S.vel.z], WEAPONS[S.current].fuse);
  const pts = res.pts.slice(1, 200);
  const arr = trajGeo.attributes.position.array;
  for (let i = 0; i < pts.length; i++) { arr[i * 3] = pts[i][0]; arr[i * 3 + 1] = pts[i][1]; arr[i * 3 + 2] = pts[i][2]; }
  trajGeo.setDrawRange(0, pts.length);
  trajGeo.attributes.position.needsUpdate = true;
  trajGeo.computeBoundingSphere();
  trajEnd.position.set(res.end[0], res.end[1] + 0.05, res.end[2]);
  const r = S.current === 'grenade' ? WEAPONS.grenade.radius / 8 : S.current === 'smoke' ? WEAPONS.smoke.radius / 4 : 1;
  trajEnd.scale.setScalar(Math.max(1, r * 2));
  const col = S.current === 'grenade' ? 0xff8a5a : S.current === 'smoke' ? 0xdde8ff : 0xfff3b0;
  trajEnd.material.color.set(col);
  trajLine.material.color.set(col);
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
    try { onMessage(msg); } catch (err) { console.error(err); }
  };
  ws.onclose = () => {
    S.ws = null;
    $('menu-status').textContent = 'Spojení se serverem se přerušilo. Obnov stránku (F5).';
    if (S.joined) {
      hud.centerMsg('Odpojeno od serveru – obnov stránku', '', 600000);
      if (document.exitPointerLock) document.exitPointerLock();
    }
  };
}
function send(obj) {
  if (S.ws && S.ws.readyState === 1) S.ws.send(JSON.stringify(obj));
}
function serverNow() { return performance.now() + (S.timeOffset || 0); }
function playerById(id) { return S.last ? S.last.pl.find((p) => p.i === id) || null : null; }

function onMessage(m) {
  switch (m.t) {
    case 'welcome': S.id = m.id; if (m.map) setMap(m.map); break;
    case 'full':
      S.joined = false;
      $('menu').classList.remove('hidden');
      $('hud').classList.add('hidden');
      if (touch) touch.setVisible(false);
      if (document.pointerLockElement) document.exitPointerLock();
      $('menu-status').textContent = 'Server je plný (max. 20 hráčů). Zkus to za chvíli znovu.';
      break;
    case 'snap': onSnap(m.s, m.me); break;
    case 'pong': S.rtt = performance.now() - m.c; break;
    case 'shot': onRemoteShot(m); break;
    case 'map':
      setMap(m.id);
      hud.centerMsg(`🗺 Nová mapa: ${MAPS[m.id] ? MAPS[m.id].name : m.id}`, '', 3500);
      if (S.overlay === 'map') closeOverlay();
      break;
    case 'swing': {
      const r = S.remotes.get(m.i);
      if (r) { r.swing = 0.3; sfx.swing(r.pos); }
      break;
    }
    case 'throw': {
      const r = S.remotes.get(m.i);
      if (r) { r.swing = 0.3; sfx.swing(r.pos); }
      break;
    }
    case 'hit':
      hud.hitmarker(m.h, m.d);
      sfx.hit(m.h);
      if (m.bs) sfx.stab();
      if (m.k) sfx.killChime();
      break;
    case 'hurt': {
      sfx.hurt();
      let ang = null;
      if (m.from) {
        const dx = m.from[0] - S.pos.x, dz = m.from[1] - S.pos.z;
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
      if (v) hud.killfeed(k, v, m.w, m.h, m.k === S.id || m.v === S.id, false);
      if (m.v === S.id) {
        S.deathTime = performance.now();
        S.nadeHold = null;
        S.scoped = false; S.ads = false;
        hud.centerMsg(k && k.i !== S.id ? `Vyřadil tě ${k.n}` : 'Padl jsi', 'k', 2500);
      } else if (m.k === S.id && v) {
        hud.notice(`Vyřadil jsi hráče ${v.n}${m.h ? ' – střelou do hlavy! 🎯' : ''}`);
      }
      const r = S.remotes.get(m.v);
      if (r) addSparkles([r.pos[0], r.pos[1] + 1, r.pos[2]], 16);
      break;
    }
    case 'air':
      airFx.start(m, S.team);
      break;
    case 'airReady':
      hud.centerMsg(`✈️ Nálet připraven! ${TOUCH ? 'Ťukni na ✈️' : 'Zamiř a stiskni ' + kbd('airstrike')}`, '', 3500);
      sfx.buy();
      break;
    case 'boom':
      addExplosion([m.x, m.y, m.z], m.k === 'bomb');
      if (m.k === 'air') addExplosion([m.x, m.y + 0.6, m.z], false);
      if (m.k === 'bomb') { mushFx.start([m.x, m.y - 0.5, m.z], camera); sfx.nukeRumble([m.x, m.y, m.z]); duckMusic(6, 0.12); }
      sfx.boom([m.x, m.y, m.z], m.k === 'bomb');
      if (Math.hypot(m.x - camera.position.x, m.z - camera.position.z) < (m.k === 'bomb' ? 30 : 14)) S.punch += 0.05;
      break;
    case 'smoke':
      sfx.smokePop([m.x, m.y, m.z]);
      break;
    case 'flash': onFlash(m); break;
    case 'round':
      airFx.clear();
      sfx.jingle();
      hud.centerMsg(`Kolo ${m.n} – nakupuj!`, '', 2500);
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
      duckMusic(2.5);
      break;
    case 'matchEnd':
      hud.centerMsg(`🏆 ${TEAMS[m.w].name} vyhráli zápas ${m.score[m.w]}:${m.score[m.w === 'E' ? 'K' : 'E']}! Nový zápas za chvíli…`, m.w.toLowerCase(), 9000);
      if (S.team) sfx.fanfare(m.w === S.team);
      duckMusic(3);
      break;
    case 'planted':
      hud.centerMsg(`💣 Uhelná bomba položena u stromu ${m.site}!`, 'k', 3000);
      sfx.beep(null);
      break;
    case 'defused': hud.notice(`${m.n} zneškodnil bombu!`); break;
    case 'announce': hud.centerMsg(m.text, '', m.kind === 'big' ? 4000 : 3500); break;
    case 'notice': hud.notice(m.text, 3500); break;
    case 'bought': sfx.buy(); break;
    case 'chat':
      if (m.team && S.team !== m.team) break;
      hud.chatLine(m.n, m.tm, m.m, !!m.sys);
      break;
    default:
  }
}

// Oslnění prskavkou: záleží na vzdálenosti, výhledu a na tom, kam se díváš.
function onFlash(m) {
  const p = [m.x, m.y, m.z];
  addFlashBurst(p);
  sfx.flashBang(p);
  if (!S.joined) return;
  const eye = [camera.position.x, camera.position.y, camera.position.z];
  const dx = p[0] - eye[0], dy = p[1] - eye[1], dz = p[2] - eye[2];
  const dist = Math.hypot(dx, dy, dz);
  if (dist > 34 || !lineOfSight(eye, p) || smokeBlocks(eye, p)) return;
  const fwd = new THREE.Vector3();
  camera.getWorldDirection(fwd);
  const dot = (fwd.x * dx + fwd.y * dy + fwd.z * dz) / Math.max(0.001, dist);
  const facing = dot > 0.5 ? 1 : dot > 0 ? 0.55 : dot > -0.5 ? 0.25 : 0.08;
  const near = Math.max(0, 1 - dist / 34);
  const sec = 4.2 * facing * Math.min(1, near * 1.35);
  if (sec < 0.15) return;
  hud.flashbang(sec);
  if (sec > 1.2) sfx.earRing(Math.min(3.5, sec * 0.8));
}

function onSnap(s, me) {
  const now = performance.now();
  const est = s.time - now;
  if (S.timeOffset === null || est > S.timeOffset) S.timeOffset = est;
  else S.timeOffset += (est - S.timeOffset) * 0.02;
  S.snaps.push({ time: s.time, map: new Map(s.pl.map((p) => [p.i, p])), g: s.g });
  while (S.snaps.length > 40) S.snaps.shift();
  if (s.st === 'warmup' && S.roundState !== 'warmup') airFx.clear(); // server zrušil nálety
  setMusicTension(s.st === 'live' && s.bomb && s.bomb.s === 'planted'); // položená bomba → napjatější hudba
  const newRound = s.rn !== S.lastRn || s.map !== S.lastMap;
  S.lastRn = s.rn; S.lastMap = s.map;
  S.last = s;
  S.me = me;
  S.roundState = s.st;
  if (s.map && s.map !== WORLD.id) setMap(s.map);

  const mine = s.pl.find((p) => p.i === S.id);
  S.team = mine ? mine.tm : null;
  S.alive = !!(mine && mine.a);
  setViewHands();

  if (me.tp !== S.tp && mine) {
    S.tp = me.tp;
    S.pos.x = mine.x; S.pos.y = mine.y; S.pos.z = mine.z;
    S.vel.x = S.vel.y = S.vel.z = 0;
    if (S.alive && (!S.wasAlive || newRound)) { S.yaw = isFinite(me.syw) ? me.syw : mine.yw; S.pitch = 0; }
    S.crouch = false; S.crouchWant = false;
  }
  if (S.alive && !S.wasAlive) {
    S.current = me.cur;
    setViewWeapon(S.current);
    S.spectate = null;
    S.pending = [];
    S.scoped = false; S.ads = false;
    S.nadeHold = null;
    S.burst = 0;
    S.stamina = 1; S.exhausted = false; S.sprinting = false;
  }
  S.wasAlive = S.alive;
  S.pending = S.pending.filter((p) => p.seq > me.ack);

  if (S.alive && me.cur !== S.current && now - S.switchAt > 400) {
    S.current = me.cur;
    setViewWeapon(S.current);
    S.scoped = false; S.ads = false;
    S.nadeHold = null;
  }
  if (me.rl > 0 && !S.reloading) (sfx.reloadFor ? sfx.reloadFor(S.current) : sfx.reload());
  S.reloading = me.rl;
}

function onRemoteShot(m) {
  const r = S.remotes.get(m.i);
  let from = m.o;
  const muzzle = r && r.model && r.model.muzzle;
  if (muzzle) {
    const v = new THREE.Vector3();
    muzzle.getWorldPosition(v);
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

// ---------------------------------------------------------------- zbraně
function ownedWeapons() {
  const me = S.me;
  if (!me) return ['knife'];
  const nd = me.nd || {};
  return [me.pri, me.sec, 'knife', ...NADES.filter((n) => nd[n] > 0)].filter(Boolean);
}

function switchWeapon(key) {
  if (!key || key === S.current || !S.alive) return;
  if (!ownedWeapons().includes(key)) return;
  S.lastWeapon = S.current;
  S.current = key;
  S.switchAt = performance.now();
  S.scoped = false; S.ads = false;
  S.nadeHold = null;
  S.burst = 0;
  S.nextFire = Math.max(S.nextFire, performance.now() + 200);
  setViewWeapon(key);
  vmSwing = 0.25;
  vmAtk = null;
  // nůž se do ruky vytáhne s otočkou
  vmTrick = key === 'knife' ? { kind: 'draw', t: 0, dur: 0.5 } : null;
  if (key === 'knife') vmSwing = 0;
  send({ t: 'switch', w: key });
}

function nextNade() {
  const nd = (S.me && S.me.nd) || {};
  const owned = NADES.filter((n) => nd[n] > 0);
  if (!owned.length) { hud.notice('Nemáš žádné granáty – kup si je v obchodě.'); return; }
  const i = owned.indexOf(S.current);
  switchWeapon(owned[(i + 1) % owned.length]);
}

function cycleWeapon(dir) {
  const order = ownedWeapons();
  const i = order.indexOf(S.current);
  switchWeapon(order[(i + dir + order.length) % order.length]);
}

// ---------------------------------------------------------------- vstup: akce
const isOverlay = () => S.overlay !== null;
const held = (a) => !!S.act[a];

function pressAction(a) {
  if (!S.joined) return;
  switch (a) {
    case 'slot1': switchWeapon(S.me && S.me.pri); break;
    case 'slot2': switchWeapon(S.me && S.me.sec); break;
    case 'slot3': switchWeapon('knife'); break;
    case 'slot4': case 'nade': nextNade(); break;
    case 'lastWeapon': switchWeapon(ownedWeapons().includes(S.lastWeapon) ? S.lastWeapon : null); break;
    case 'reload': send({ t: 'reload' }); S.scoped = false; break;
    case 'jump': S.jumpBuffer = performance.now(); break;
    case 'crouch': if (settings.crouchToggle) S.crouchWant = !S.crouchWant; break;
    case 'buy':
      if (S.me && S.me.buy) openOverlay('buy');
      else hud.notice('Nakupovat můžeš jen na začátku kola u svého spawnu.');
      break;
    case 'team': openOverlay('team'); break;
    case 'mapvote': openOverlay('map'); break;
    case 'locker': openOverlay('locker'); break;
    case 'chat': openChat(); break;
    case 'scoreboard': $('scoreboard').classList.remove('hidden'); break;
    case 'airstrike': callAirstrike(); break;
    case 'inspect': startInspect(); break;
    case 'help':
      S.helpOverride = !hud.el.keyhelp.classList.contains('hidden') ? false : true;
      break;
    default:
  }
}
// nálet: cíl = místo, kam míří zaměřovač (nebo bod před hráčem, když míří do nebe)
function callAirstrike() {
  const me = S.me;
  if (!S.alive || !me) return;
  if (me.air && S.roundState === 'freeze') { hud.notice('Nálet můžeš přivolat až po skončení nákupního času.'); return; }
  if (!me.air) {
    hud.notice(`Nálet získáš za ${AIRSTRIKE.streak} zabití v řadě bez vlastní smrti (teď ${me.ks || 0}/${AIRSTRIKE.streak}).`);
    return;
  }
  const o = eyePos();
  const d = aimDir(0);
  const hit = raycastWorld(o, [d.x, d.y, d.z], AIRSTRIKE.maxRange);
  let x, z;
  if (hit.hit) { x = o[0] + d.x * hit.t; z = o[2] + d.z * hit.t; }
  else {
    const h = Math.hypot(d.x, d.z) || 1;
    x = o[0] + d.x / h * 45; z = o[2] + d.z / h * 45;
  }
  send({ t: 'air', x, z });
}
function releaseAction(a) {
  if (a === 'scoreboard') $('scoreboard').classList.add('hidden');
}

// které akce mají zavřít otevřené okno stejnou klávesou
const OVERLAY_KEY = { buy: 'buy', team: 'team', map: 'mapvote', locker: 'locker' };

document.addEventListener('keydown', (e) => {
  // přenastavení klávesy
  if (S.waitingBind) {
    e.preventDefault();
    if (e.code !== 'Escape') {
      const id = S.waitingBind;
      const old = settings.binds[id];
      for (const [other, key] of Object.entries(settings.binds)) if (other !== id && key === e.code) settings.binds[other] = old;
      settings.binds[id] = e.code;
      saveSetting('binds');
      hud.invalidate();
      hud.renderKeyHelp(TOUCH);
    }
    S.waitingBind = null;
    hud.renderBindList(null);
    return;
  }
  if (!S.joined) return;
  if (S.overlay === 'chat') return; // řeší políčko chatu
  // zkratky prohlížeče s Ctrl/Cmd (Ctrl+R znovu načte stránku, Ctrl+S, Ctrl+D…) ve hře nic nedělají;
  // Ctrl+W stránka zablokovat nemůže – proti zavření chrání dotaz v beforeunload a zámek klávesnice
  if (e.ctrlKey || e.metaKey) e.preventDefault();
  const acts = actionsFor(e.code);
  if (e.code === 'Tab' || e.code === 'Space' || acts.includes('scoreboard') || acts.includes('chat')) e.preventDefault();
  if (S.overlay) {
    if (S.overlay === 'buy') {
      const m = /^(Digit|Numpad)([1-9])$/.exec(e.code);
      if (m) { const it = SHOP[parseInt(m[2], 10) - 1]; if (it) send({ t: 'buy', item: it }); return; }
    }
    if (e.code === 'Escape' && S.overlay !== 'pause') { closeOverlay(); return; }
    if (OVERLAY_KEY[S.overlay] && acts.includes(OVERLAY_KEY[S.overlay])) { closeOverlay(); return; }
    if (acts.includes('scoreboard')) pressAction('scoreboard');
    return;
  }
  if (e.repeat) return;
  for (const a of acts) {
    S.act[a] = true;
    pressAction(a);
  }
});
document.addEventListener('keyup', (e) => {
  for (const a of actionsFor(e.code)) {
    S.act[a] = false;
    releaseAction(a);
  }
});
window.addEventListener('blur', () => { S.act = {}; S.mouseDown = false; S.rightDown = false; $('scoreboard').classList.add('hidden'); });

// ---------------------------------------------------------------- vstup: myš
canvas.addEventListener('click', () => {
  if (S.joined && !isOverlay() && !TOUCH) lockPointer();
});
function lockPointer() {
  if (TOUCH || document.pointerLockElement === canvas) return;
  try {
    const p = canvas.requestPointerLock();
    if (p && p.catch) p.catch(() => {});
  } catch { /* některé prohlížeče */ }
}
document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === canvas;
  $('click-to-play').classList.toggle('hidden', locked || !S.joined || isOverlay() || TOUCH);
  if (!locked && S.joined && S.overlay === null && !TOUCH) openOverlay('pause');
});

function lookScale() {
  const w = WEAPONS[S.current];
  if (S.scoped && w && w.scope) return 0.3;
  // při míření se citlivost zmenší úměrně přiblížení, aby se mířilo přesněji
  return 1 - (1 - (ADS_ZOOM[S.current] || 1)) * S.adsAmt;
}
document.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== canvas) return;
  const k = 0.0022 * settings.sens * lookScale();
  S.yaw -= e.movementX * k;
  S.pitch -= e.movementY * k * (settings.invertY ? -1 : 1);
  S.pitch = Math.max(-1.5, Math.min(1.5, S.pitch));
});
document.addEventListener('mousedown', (e) => {
  if (!S.joined || isOverlay() || document.pointerLockElement !== canvas) return;
  if (e.button === 0) {
    S.mouseDown = true;
    if (!S.alive) cycleSpectate();
    else if (NADES.includes(S.current) && !S.nadeHold) S.nadeHold = 'far';
  }
  if (e.button === 2) {
    S.rightDown = true;
    if (S.alive) altPress();
  }
});
document.addEventListener('mouseup', (e) => {
  if (e.button === 0) {
    S.mouseDown = false; S.triggerReady = true;
    if (S.nadeHold === 'far') throwNade('far');
  }
  if (e.button === 2) {
    S.rightDown = false;
    if (S.nadeHold === 'near') throwNade('near');
    if (!TOUCH && !settings.adsToggle) S.ads = false;
  }
});
document.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('wheel', (e) => {
  if (!S.joined || isOverlay() || !S.alive || document.pointerLockElement !== canvas) return;
  cycleWeapon(e.deltaY > 0 ? 1 : -1);
});

// Pravé tlačítko / dotykové „alt“: zaměřit, silný úder nožem, krátký hod.
function altPress() {
  const w = WEAPONS[S.current];
  if (!w) return;
  if (w.scope) { S.scoped = !S.scoped; S.rescopeAt = 0; }
  else if (canAds(w)) S.ads = (TOUCH || settings.adsToggle) ? !S.ads : true;
  else if (w.type === 'melee') S.altQueued = true;
  else if (w.type === 'nade') {
    if (TOUCH) S.touchNear = !S.touchNear;
    else if (!S.nadeHold) S.nadeHold = 'near';
  }
}

// ---------------------------------------------------------------- dotykové ovládání
let touch = null;
if (TOUCH) {
  touch = createTouchControls(document.body, {
    onReload: () => pressAction('reload'),
    onNextWeapon: () => { if (S.alive) cycleWeapon(1); },
    onPrevWeapon: () => { if (S.alive) cycleWeapon(-1); },
    onNade: () => { if (S.alive) nextNade(); },
    onAlt: () => { if (S.alive) altPress(); },
    onBuy: () => pressAction('buy'),
    onScoreboard: (down) => $('scoreboard').classList.toggle('hidden', !down),
    onMenu: () => openOverlay('pause'),
    onChat: () => openChat(),
    onJumpPress: () => { S.jumpBuffer = performance.now(); },
    onAir: () => { if (S.alive) callAirstrike(); },
    onInspect: () => startInspect(),
    onLayoutChange: (l) => { settings.touchLayout = l; saveSetting('touchLayout'); },
  }, { layout: settings.touchLayout });
  touch.setVisible(false);
}
function touchInput() {
  if (!touch) return;
  const look = touch.consumeLook();
  if (!isOverlay()) {
    const k = 0.0042 * settings.touchSens * lookScale();
    S.yaw -= look.dx * k;
    S.pitch -= look.dy * k * (settings.invertY ? -1 : 1);
    S.pitch = Math.max(-1.5, Math.min(1.5, S.pitch));
  }
  const fire = touch.state.fire && !isOverlay();
  if (fire && !S.touchFirePrev) {
    if (!S.alive) cycleSpectate();
    else if (NADES.includes(S.current) && !S.nadeHold) S.nadeHold = S.touchNear ? 'near' : 'far';
  }
  if (!fire && S.touchFirePrev) {
    S.triggerReady = true;
    if (S.nadeHold) throwNade(S.nadeHold);
  }
  S.touchFirePrev = fire;
}
function updateTouchContext() {
  if (!touch) return;
  const w = WEAPONS[S.current];
  const me = S.me;
  const nd = (me && me.nd) || {};
  let useLabel = null;
  const mine = S.last && S.last.pl.find((p) => p.i === S.id);
  if (S.alive && mine && mine.b && me && me.site) useLabel = 'Položit';
  if (S.alive && S.team === 'E' && S.last && S.last.bomb.s === 'planted' &&
      Math.hypot(S.pos.x - S.last.bomb.x, S.pos.y - S.last.bomb.y, S.pos.z - S.last.bomb.z) < 2.5) useLabel = 'Zneškodnit';
  let altLabel = 'Zaměřit', scope = false;
  if (w && w.scope) { scope = true; altLabel = S.scoped ? 'Zrušit' : 'Zaměřit'; }
  else if (canAds(w)) { scope = true; altLabel = S.ads ? 'Zrušit' : 'Mířit'; }
  else if (w && w.type === 'melee') { scope = true; altLabel = 'Silný úder'; }
  else if (w && w.type === 'nade') { scope = true; altLabel = S.touchNear ? 'Krátký hod' : 'Daleký hod'; }
  touch.setContext({
    alive: S.alive,
    canBuy: !!(me && me.buy && S.alive),
    scope, altLabel,
    hasNades: NADES.some((n) => nd[n] > 0),
    useLabel,
    isNade: !!(w && w.type === 'nade'),
    isKnife: S.current === 'knife',
    hasAir: !!(me && me.air && S.alive),
  });
}

// ---------------------------------------------------------------- okna (overlay)
const OVERLAYS = { pause: 'pause', team: 'team-menu', buy: 'buy-menu', map: 'map-menu', locker: 'locker', npc: 'npc-menu' };
function openOverlay(kind) {
  // otevření jiného okna během úprav rozložení úpravy ukončí (rozložení je už uložené)
  if (touch && touch.isEditing() && S.overlay === 'layout') { S.overlay = kind; touch.stopEdit(); }
  if (S.overlay === 'locker' && kind !== 'locker') closeLocker();
  if (S.overlay === 'chat') closeChat();
  S.overlay = kind;
  S.act = {};
  S.mouseDown = false; S.rightDown = false;
  S.nadeHold = null;
  for (const [k, id] of Object.entries(OVERLAYS)) if (k !== 'locker') $(id).classList.toggle('hidden', k !== kind);
  $('click-to-play').classList.add('hidden');
  $('scoreboard').classList.add('hidden');
  if (kind === 'buy' && S.me) { S.lastBuyKey = ''; hud.renderBuy(S.me, TOUCH); }
  if (kind === 'team' && S.last) {
    const cnt = (t) => {
      const all = S.last.pl.filter((p) => p.tm === t);
      const bots = all.filter((p) => p.bt).length;
      return `${all.length - bots} ${all.length - bots === 1 ? 'hráč' : 'hráčů'}${bots ? ` + ${bots} NPC` : ''}`;
    };
    $('tm-e-count').textContent = cnt('E');
    $('tm-k-count').textContent = cnt('K');
  }
  if (kind === 'map') { S.lastMapKey = ''; renderMapMenu(); }
  if (kind === 'npc') { S.lastNpcKey = ''; renderNpcMenu(); }
  if (kind === 'locker') openLocker(S.team, onCosmeticsChanged);
  if (kind === 'pause') { syncSettingsUi(); hud.renderBindList(null); }
  if (touch) touch.setVisible(false);
  if (document.pointerLockElement) document.exitPointerLock();
}
function closeOverlay() {
  if (S.overlay === 'locker') closeLocker();
  S.waitingBind = null;
  S.overlay = null;
  for (const [k, id] of Object.entries(OVERLAYS)) if (k !== 'locker') $(id).classList.add('hidden');
  if (!S.joined) return;
  if (touch) touch.setVisible(true);
  lockPointer();
  if (!TOUCH) {
    setTimeout(() => {
      if (document.pointerLockElement !== canvas && S.overlay === null && S.joined) $('click-to-play').classList.remove('hidden');
    }, 300);
  }
}
function openChat() {
  if (!S.joined) return;
  if (S.overlay && S.overlay !== 'chat') return;
  S.overlay = 'chat';
  S.act = {};
  const chat = $('chat-input');
  chat.classList.remove('hidden');
  chat.value = '';
  chat.focus(); // synchronně – iOS otevře klávesnici jen během gesta uživatele
}
function closeChat() {
  const chat = $('chat-input');
  chat.blur();
  chat.classList.add('hidden');
  if (S.overlay === 'chat') S.overlay = null;
  if (!TOUCH && S.joined) lockPointer();
}
$('chat-input').addEventListener('keydown', (e) => {
  e.stopPropagation();
  if (e.key === 'Enter' || e.code === 'Enter' || e.code === 'NumpadEnter') {
    e.preventDefault();
    const txt = $('chat-input').value.trim();
    if (txt) send({ t: 'chat', m: txt });
    closeChat();
  } else if (e.key === 'Escape') closeChat();
});
$('chat-input').addEventListener('blur', () => { if (S.overlay === 'chat') setTimeout(() => { if (S.overlay === 'chat') closeChat(); }, 100); });

function renderMapMenu() {
  if (!S.last) return;
  const mc = S.last.mc;
  const key = JSON.stringify(S.last.vt) + S.last.map + (S.me && S.me.vote) + S.last.pl.length + S.last.st + (mc ? mc.id + (mc.tl >= 0 ? Math.ceil(mc.tl) : 'r') : '');
  if (key === S.lastMapKey) return;
  S.lastMapKey = key;
  hud.renderMapVote(S.last, S.me ? S.me.vote : null);
}
// NPC boti: nastavení posílá server všem (platí pro celý server)
function renderNpcMenu() {
  if (!S.last) return;
  const pl = S.last.pl;
  const key = JSON.stringify(S.last.bc) + S.last.st + pl.map((p) => (p.bt ? 'b' : 'h') + p.tm).join('');
  if (key === S.lastNpcKey) return;
  S.lastNpcKey = key;
  hud.renderNpcMenu(S.last);
}
$('npc-menu').addEventListener('click', (e) => {
  const bc = (S.last && S.last.bc) || { n: 0 };
  const step = e.target.closest('[data-npc-step]');
  if (step) {
    const n = Math.max(0, Math.min(BOT_MAX, bc.n + Number(step.dataset.npcStep)));
    if (n !== bc.n) { send({ t: 'bots', n }); sfx.uiClick(); }
    return;
  }
  const d = e.target.closest('[data-npc-diff]');
  if (d) { send({ t: 'bots', d: d.dataset.npcDiff }); sfx.uiClick(); }
});
$('npc-fill').addEventListener('change', (e) => { send({ t: 'bots', fill: e.target.checked }); sfx.uiClick(); });
$('map-list').addEventListener('click', (e) => {
  const b = e.target.closest('[data-map]');
  if (b) { send({ t: 'vote', map: b.dataset.map }); sfx.uiClick(); }
});

function onCosmeticsChanged(cos) {
  send({ t: 'cos', cos });
  setViewHands();
  setViewWeapon(S.current);
}

// ---------------------------------------------------------------- menu a nastavení
function updateMenuMap() {
  const m = MAPS[WORLD.id];
  $('menu-map').textContent = m ? `mapa: ${m.name}` : '';
}
function startGame(team) {
  const name = $('name-input').value.trim() || 'Skřítek' + Math.floor(Math.random() * 100);
  if (!S.ws || S.ws.readyState !== 1) { $('menu-status').textContent = 'Ještě nejsem připojen k serveru, chvilku…'; return; }
  settings.name = name;
  saveSetting('name');
  sfx.initAudio();
  setMusicVolume(settings.music);
  playMusic(WORLD.id);
  send({ t: 'join', name, team, cos: settings.cos });
  S.joined = true;
  $('menu').classList.add('hidden');
  $('hud').classList.remove('hidden');
  if (touch) {
    touch.setVisible(true);
    tryFullscreen();
  }
  applyHintVisibility();
  lockPointer();
}
function tryFullscreen() {
  const d = document.documentElement;
  try {
    if (!document.fullscreenElement && d.requestFullscreen) {
      const p = d.requestFullscreen({ navigationUI: 'hide' });
      if (p && p.then) p.then(() => { try { screen.orientation.lock('landscape').catch(() => {}); } catch { /* */ } }).catch(() => {});
    }
  } catch { /* iOS Safari fullscreen nepodporuje */ }
}
document.querySelectorAll('#menu [data-team]').forEach((b) => b.addEventListener('click', () => startGame(b.dataset.team)));
document.querySelectorAll('#team-menu [data-switch]').forEach((b) => b.addEventListener('click', () => {
  if (!S.joined) { // volba týmu z menu před vstupem do hry = vstup do hry
    $('team-menu').classList.add('hidden');
    S.overlay = null;
    startGame(b.dataset.switch);
    return;
  }
  send({ t: 'team', team: b.dataset.switch });
  closeOverlay();
}));
document.querySelectorAll('.close-btn').forEach((b) => b.addEventListener('click', () => {
  if (!S.joined) { closeLocker(); $('menu').classList.remove('hidden'); S.overlay = null; return; }
  closeOverlay();
}));
$('resume-btn').addEventListener('click', closeOverlay);
$('pause-leave').addEventListener('click', () => { S.leaving = true; location.reload(); });
// omylem zavřená karta (Ctrl+W, Ctrl+Q…) – prohlížeč se nejdřív zeptá, jestli opravdu odejít
window.addEventListener('beforeunload', (e) => {
  if (!S.joined || S.leaving) return;
  e.preventDefault();
  e.returnValue = '';
});
// na celé obrazovce (Chrome, Edge) si hra přivlastní i zkratky jako Ctrl+W nebo Ctrl+T
document.addEventListener('fullscreenchange', () => {
  const kb = navigator.keyboard;
  if (!kb || !kb.lock) return;
  try {
    if (document.fullscreenElement) {
      const p = kb.lock(['KeyW', 'KeyT', 'KeyN', 'KeyQ', 'KeyR', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyF', 'Tab']);
      if (p && p.catch) p.catch(() => {});
    } else kb.unlock();
  } catch { /* nepodporováno */ }
});
$('team-btn').addEventListener('click', () => openOverlay('team'));
$('map-btn').addEventListener('click', () => openOverlay('map'));
$('npc-btn').addEventListener('click', () => openOverlay('npc'));
$('locker-btn').addEventListener('click', () => openOverlay('locker'));
// úprava rozložení dotykových tlačítek (jen telefon/tablet)
$('layout-btn').addEventListener('click', () => {
  if (!touch) return;
  for (const id of Object.values(OVERLAYS)) $(id).classList.add('hidden');
  S.overlay = 'layout';
  S.act = {};
  touch.startEdit(() => { if (S.overlay === 'layout') openOverlay('pause'); });
});
$('full-btn').addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else tryFullscreen();
});
$('menu-locker').addEventListener('click', () => {
  $('menu').classList.add('hidden');
  S.overlay = 'locker';
  openLocker(null, (cos) => saveSetting('cos') || cos);
});
$('menu-settings').addEventListener('click', () => {
  $('menu').classList.add('hidden');
  S.overlay = 'pause';
  syncSettingsUi();
  hud.renderBindList(null);
  $('pause').classList.remove('hidden');
});
// tlačítka v pauze mimo hru vrací do hlavního menu
$('resume-btn').addEventListener('click', () => {
  if (!S.joined) { $('pause').classList.add('hidden'); $('menu').classList.remove('hidden'); S.overlay = null; }
});
$('buy-items').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-item]');
  if (btn) send({ t: 'buy', item: btn.dataset.item });
});
$('name-input').value = settings.name;
$('name-input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') startGame('auto');
});

// záložky v nastavení
document.querySelectorAll('#pause [data-tab]').forEach((t) => t.addEventListener('click', () => {
  document.querySelectorAll('#pause [data-tab]').forEach((x) => x.classList.toggle('active', x === t));
  document.querySelectorAll('#pause .tab-body').forEach((b) => b.classList.toggle('hidden', b.id !== t.dataset.tab));
  S.waitingBind = null;
  hud.renderBindList(null);
}));
$('bind-list').addEventListener('click', (e) => {
  const b = e.target.closest('[data-bind]');
  if (!b) return;
  S.waitingBind = b.dataset.bind;
  hud.renderBindList(S.waitingBind);
});
$('bind-reset').addEventListener('click', () => {
  resetBinds();
  S.waitingBind = null;
  hud.renderBindList(null);
  hud.invalidate();
  hud.renderKeyHelp(TOUCH);
});

const sliders = [
  ['sens', 'sens', (v) => v.toFixed(2)],
  ['tsens', 'touchSens', (v) => v.toFixed(2)],
  ['fov', 'fov', (v) => Math.round(v) + '°'],
  ['vol', 'vol', (v) => Math.round(v * 100) + ' %'],
  ['music', 'music', (v) => (v > 0 ? Math.round(v * 100) + ' %' : 'vypnuto')],
];
function syncSettingsUi() {
  for (const [id, key, fmt] of sliders) {
    $(id).value = settings[key];
    $(id + '-val').textContent = fmt(Number(settings[key]));
  }
  $('quality').value = settings.quality;
  $('invert').checked = !!settings.invertY;
  $('ctoggle').checked = !!settings.crouchToggle;
  $('adstoggle').checked = !!settings.adsToggle;
  $('hints').checked = !!settings.showHints;
  $('fpsbox').checked = !!settings.showFps;
}
for (const [id, key, fmt] of sliders) {
  $(id).addEventListener('input', () => {
    settings[key] = parseFloat($(id).value);
    saveSetting(key);
    $(id + '-val').textContent = fmt(settings[key]);
    if (key === 'vol') sfx.setVolume(settings.vol);
    if (key === 'music') setMusicVolume(settings.music);
  });
}
$('quality').addEventListener('change', () => {
  settings.quality = $('quality').value;
  saveSetting('quality');
  setupRendering();
  rebuildWorld();
});
$('invert').addEventListener('change', () => { settings.invertY = $('invert').checked; saveSetting('invertY'); });
$('adstoggle').addEventListener('change', () => { settings.adsToggle = $('adstoggle').checked; saveSetting('adsToggle'); S.ads = false; });
$('ctoggle').addEventListener('change', () => { settings.crouchToggle = $('ctoggle').checked; saveSetting('crouchToggle'); S.crouchWant = false; });
$('hints').addEventListener('change', () => { settings.showHints = $('hints').checked; saveSetting('showHints'); applyHintVisibility(); });
$('fpsbox').addEventListener('change', () => { settings.showFps = $('fpsbox').checked; saveSetting('showFps'); applyHintVisibility(); });
$('share-url').textContent = location.origin + location.pathname;

function applyHintVisibility() {
  hud.renderKeyHelp(TOUCH);
  S.helpOverride = null;
  hud.el.fps.classList.toggle('hidden', !settings.showFps);
}
// ovládání v hlavním menu
hud.renderKeyHelp(TOUCH);
$('menu-controls').innerHTML = hud.el.keyhelp.innerHTML;
applyHintVisibility();

// ---------------------------------------------------------------- pohyb hráče
function canMove() {
  return S.alive && S.roundState !== 'freeze' && (S.overlay === null || S.overlay === 'buy' || S.overlay === 'map');
}

function updateMovement(dt) {
  const me = S.me;
  const now = performance.now();
  const useHeld = (held('use') || (touch && touch.state.use)) && !isOverlay();
  const using = useHeld && me && (me.plant > 0 || me.defuse > 0);
  let fx = 0, fz = 0, analog = 1;
  if (canMove() && !using) {
    if (held('forward')) fz -= 1;
    if (held('back')) fz += 1;
    if (held('left')) fx -= 1;
    if (held('right')) fx += 1;
    if (touch && (touch.state.moveX || touch.state.moveY)) {
      fx += touch.state.moveX; fz += touch.state.moveY;
      analog = Math.min(1, Math.hypot(touch.state.moveX, touch.state.moveY));
    }
  }
  const crouchHeld = settings.crouchToggle ? S.crouchWant : held('crouch');
  const wantCrouch = canMove() && (crouchHeld || (touch && touch.state.crouch));
  if (wantCrouch) S.crouch = true;
  else if (S.crouch && isFree({ x: S.pos.x, y: S.pos.y + 0.01, z: S.pos.z }, PLAYER.radius, PLAYER.height)) S.crouch = false;

  const w = WEAPONS[S.current] || WEAPONS.knife;
  const walking = held('walk') || (touch && touch.state.walk);
  // sprint: držet klávesu (na dotyku joystick úplně dopředu), jen při pohybu dopředu a bez střelby
  let touchSprint = false;
  if (touch) {
    const full = Math.hypot(touch.state.moveX, touch.state.moveY) > 0.96 && touch.state.moveY < -0.8;
    S.touchSprintT = full ? S.touchSprintT + dt : 0;
    touchSprint = S.touchSprintT > 0.25;
  }
  const firingNow = S.mouseDown || (touch && touch.state.fire) || !!S.nadeHold;
  if (S.exhausted && S.stamina > 0.3) S.exhausted = false;
  const sprintWanted = (held('sprint') || touchSprint) && fz < -0.3 && !S.crouch && !S.scoped && !S.ads && !walking && !firingNow && !(me && me.plant > 0);
  S.sprinting = sprintWanted && !S.exhausted && S.stamina > 0 && (S.onGround || S.sprinting);
  if (S.sprinting) {
    S.lastSprint = now;
    if (S.onGround && Math.hypot(S.vel.x, S.vel.z) > 2) S.stamina = Math.max(0, S.stamina - dt / PLAYER.staminaTime);
    if (S.stamina <= 0) { S.exhausted = true; S.sprinting = false; }
  } else if (now - S.lastSprint > PLAYER.staminaDelay * 1000) {
    S.stamina = Math.min(1, S.stamina + dt / PLAYER.staminaRegen);
  }
  S.sprintAmt += ((S.sprinting ? 1 : 0) - S.sprintAmt) * Math.min(1, dt * 8);
  let speed = S.crouch ? PLAYER.crouchSpeed : walking ? PLAYER.walkSpeed : S.sprinting ? PLAYER.sprintSpeed : PLAYER.runSpeed;
  speed *= w.speedMul || 1;
  if (S.scoped) speed *= 0.6;
  else speed *= 1 - 0.3 * S.adsAmt;
  const len = Math.hypot(fx, fz);
  let wx = 0, wz = 0;
  if (len > 0) {
    fx /= len; fz /= len;
    const sin = Math.sin(S.yaw), cos = Math.cos(S.yaw);
    const sp = speed * (touch && !walking && !S.sprinting ? Math.max(analog, 0.55) : 1);
    wx = (fx * cos + fz * sin) * sp;
    wz = (-fx * sin + fz * cos) * sp;
  }
  const ice = S.onGround && onIce(S.pos.x, S.pos.y, S.pos.z);
  const accel = S.onGround ? (ice ? 1.6 : 14) : 2.5;
  const k = Math.min(1, accel * dt);
  S.vel.x += (wx - S.vel.x) * k;
  S.vel.z += (wz - S.vel.z) * k;
  // skok: buffer stisku + krátká „coyote“ prodleva po sjetí z hrany
  if (S.onGround) S.lastGround = now;
  const canJump = canMove() && !S.crouch && now - S.lastGround < 110 && S.vel.y <= 0.5;
  if (canJump && (now - S.jumpBuffer < 140 || (touch && touch.state.jump && S.onGround))) {
    S.vel.y = PLAYER.jumpVel;
    S.onGround = false;
    S.lastGround = 0;
    S.jumpBuffer = 0;
  }
  S.vel.y -= PLAYER.gravity * dt;
  const h = S.crouch ? PLAYER.crouchHeight : PLAYER.height;
  const wasGround = S.onGround;
  const fallSpeed = S.vel.y;
  const res = movePlayer(S.pos, h, S.vel.x * dt, S.vel.y * dt, S.vel.z * dt, wasGround);
  if (res.x) S.vel.x = 0;
  if (res.z) S.vel.z = 0;
  if (res.y) S.vel.y = 0;
  S.onGround = res.onGround;
  if (S.onGround && !wasGround && fallSpeed < -6) sfx.land();
  const hs = Math.hypot(S.vel.x, S.vel.z);
  if (S.onGround && hs > 3.5 && !walking && !S.crouch) {
    S.stepAcc += hs * dt;
    if (S.stepAcc > (S.sprinting ? 2.6 : 2.2)) { S.stepAcc = 0; sfx.step(null, S.sprinting ? 0.26 : 0.18); }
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
  if (!me || !me.ammo || !me.ammo[S.current]) return { mag: 0, res: 0 };
  const a = me.ammo[S.current];
  const pend = S.pending.filter((p) => p.w === S.current).length;
  return { mag: Math.max(0, a.mag - pend), res: a.res };
}
function currentSpread(w) {
  let base = w.spread;
  if (w.scope && S.scoped) base = w.scopedSpread;
  const a = canAds(w) ? S.adsAmt : 0;
  // míření přes mířidla: menší rozptyl (brokovnice méně, broky se rozptylují vždy)
  if (a) base *= 1 - a * (S.current === 'shotgun' ? 0.3 : 0.6);
  const hs = Math.hypot(S.vel.x, S.vel.z);
  const moveFrac = Math.min(1, hs / PLAYER.runSpeed);
  let s = base + w.moveSpread * moveFrac * moveFrac * (1 - 0.35 * a);
  if (!S.onGround) s += 0.08;
  if (S.crouch) s *= 0.75;
  return s + S.spray;
}

function throwNade(power) {
  const now = performance.now();
  const kind = S.current;
  S.nadeHold = null;
  const me = S.me;
  if (!S.alive || !me || !NADES.includes(kind) || !(me.nd && me.nd[kind] > 0)) return;
  if (S.roundState === 'freeze' || now < S.nextFire || isOverlay()) return;
  if (now - S.lastSprint < 160) S.nextFire = now; // hod hned po sprintu je v pořádku
  const d = aimDir(0);
  send({ t: 'throw', dir: [d.x, d.y, d.z], power, vel: [S.vel.x, S.vel.y, S.vel.z] });
  S.nextFire = now + 700;
  S.switchAt = 0; // server po hodu sám vybere další zbraň
  vmSwing = 0.45;
  sfx.swing(null);
}

function tryShoot() {
  const now = performance.now();
  const me = S.me;
  if (!S.alive || !me || isOverlay()) return;
  if (S.roundState === 'freeze') return;
  const w = WEAPONS[S.current];
  if (!w) return;
  const firing = S.mouseDown || (touch && touch.state.fire);
  if (S.sprinting || now - S.lastSprint < 160) return; // zbraň se po sprintu zvedá

  // odstřelovačka: po výstřelu se zaměřovač po přetažení závěru vrátí
  if (S.rescopeAt && now >= S.rescopeAt) {
    S.rescopeAt = 0;
    if (w.scope && (S.rightDown || TOUCH)) S.scoped = true;
  }
  if (w.type === 'melee') {
    if (now < S.nextFire) { S.altQueued = false; return; }
    const heavy = S.altQueued;
    S.altQueued = false;
    if (!heavy && !firing) return;
    S.nextFire = now + (heavy ? w.heavyRate : w.rate) * 1000;
    const d = aimDir(0);
    send({ t: 'shoot', seq: ++S.seq, time: serverNow() - INTERP_DELAY, dirs: [[d.x, d.y, d.z]], alt: heavy ? 1 : 0 });
    vmTrick = null;
    if (heavy) vmAtk = { kind: 'stab', t: 0, dur: 0.6 };
    else { slashSide = -slashSide; vmAtk = { kind: slashSide > 0 ? 'slashR' : 'slashL', t: 0, dur: 0.36 }; }
    sfx.swing(null);
    return;
  }
  if (w.type !== 'gun' || !firing || now < S.nextFire) return;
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
  if (now - S.lastShot > w.rate * 1000 + 260) S.burst = 0;
  S.lastShot = now;
  const spread = currentSpread(w);
  const dirs = [];
  const o = eyePos();
  for (let i = 0; i < (w.pellets || 1); i++) {
    const d = aimDir(spread);
    dirs.push([d.x, d.y, d.z]);
    const hit = raycastWorld(o, [d.x, d.y, d.z], 200);
    const end = [o[0] + d.x * hit.t, o[1] + d.y * hit.t, o[2] + d.z * hit.t];
    if (vmWeapon && vmWeapon.muzzle && !S.scoped) {
      const mv = new THREE.Vector3();
      vmWeapon.muzzle.getWorldPosition(mv);
      addTracer([mv.x, mv.y, mv.z], end);
    }
    if (hit.hit) addPuff(end, 0xffffff, 0.3);
  }
  S.seq++;
  S.pending.push({ seq: S.seq, w: S.current });
  send({ t: 'shoot', seq: S.seq, time: serverNow() - INTERP_DELAY, dirs });
  sfx.shot(S.current, null);
  // zpětný ráz: první rány míří nahoru, delší dávka se vlní do stran
  const n = S.burst++;
  const adsK = 1 - 0.25 * S.adsAmt;
  const climb = w.recoil * (n < 6 ? 1 + n * 0.12 : 1.5) * adsK;
  S.punch += climb * (0.9 + Math.random() * 0.2);
  S.punchYaw += (n > 3 ? Math.sin(n * 0.7) * 0.8 : (Math.random() - 0.5) * 0.4) * w.recoil * adsK;
  S.spray = Math.min(0.06, S.spray + w.recoil * 0.4);
  vmKick = 1;
  muzzleLight.intensity = 8;
  flashSprite.material.opacity = 1;
  if (S.scoped && w.scope) {
    S.scoped = false;
    S.rescopeAt = now + w.rate * 1000;
  }
}

// ---------------------------------------------------------------- vzdálení hráči
function destroyRemote(r) {
  scene.remove(r.model.root);
  scene.remove(r.flashSprite);
  r.flashSprite.material.dispose();
  if (r.tag && r.tag.material) { if (r.tag.material.map) r.tag.material.map.dispose(); r.tag.material.dispose(); }
  disposeModel(r.model);
}
function getRemote(p) {
  let r = S.remotes.get(p.i);
  const skin = p.sk || 'classic';
  if (r && (r.team !== p.tm || r.skin !== skin || r.name !== p.n)) { destroyRemote(r); r = null; S.remotes.delete(p.i); }
  if (!r) {
    const model = makePlayerModel(p.tm || 'E', skin, { lite: settings.quality === 'low' });
    scene.add(model.root);
    const tag = makeNameTag(p.n, p.tm === 'K' ? '#ff8a80' : '#9dffbf');
    tag.position.y = 2.35;
    model.root.add(tag);
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: DOT_TEX.tex, color: 0xffd36b, transparent: true, opacity: 0, depthWrite: false }));
    flash.scale.set(0.5, 0.5, 1);
    scene.add(flash);
    r = { model, tag, team: p.tm, skin, name: p.n, pos: [p.x, p.y, p.z], yaw: p.yw, alive: !!p.a, deadT: 0, swing: 0, flash: 0, flashSprite: flash, stepAcc: 0, crouch: 1, walk: 0, wkey: '' };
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

const tmpV = new THREE.Vector3();
const tmpV2 = new THREE.Vector3();
function updateRemotes(dt) {
  if (!S.last || S.snaps.length === 0) return;
  const renderT = serverNow() - INTERP_DELAY;
  let a = null, b = null;
  for (let i = S.snaps.length - 1; i >= 0; i--) {
    if (S.snaps[i].time <= renderT) { a = S.snaps[i]; b = S.snaps[i + 1] || null; break; }
  }
  if (!a) { a = S.snaps[0]; b = null; }
  const f = b ? Math.max(0, Math.min(1, (renderT - a.time) / Math.max(1, b.time - a.time))) : 0;
  const latest = S.snaps[S.snaps.length - 1];
  const seen = new Set();
  for (const p of latest.map.values()) {
    if (p.i === S.id || !p.tm) continue;
    seen.add(p.i);
    const r = getRemote(p);
    const pa = a.map.get(p.i) || p;
    const pb = b ? (b.map.get(p.i) || pa) : pa;
    const nx = pa.x + (pb.x - pa.x) * f, ny = pa.y + (pb.y - pa.y) * f, nz = pa.z + (pb.z - pa.z) * f;
    const moved = Math.hypot(nx - r.pos[0], nz - r.pos[2]);
    const dy = ny - r.pos[1];
    r.pos = [nx, ny, nz];
    r.yaw = lerpAngle(pa.yw, pb.yw, f);
    const pitch = pa.pt + (pb.pt - pa.pt) * f;
    const alive = !!pa.a;
    const root = r.model.root;
    root.position.set(nx, ny, nz);
    root.rotation.y = r.yaw;
    const anim = typeof r.model.animate === 'function';
    if (!anim && r.model.arms) r.model.arms.rotation.x = pitch;
    const crouchTarget = pa.c ? PLAYER.crouchHeight / PLAYER.height : 1;
    r.crouch += (crouchTarget - r.crouch) * Math.min(1, dt * 12);
    const cr = PLAYER.crouchHeight / PLAYER.height;
    const crouchF = Math.max(0, Math.min(1, (1 - r.crouch) / (1 - cr)));
    if (!anim) {
      if (r.model.setCrouch) r.model.setCrouch(crouchF);
      else if (r.model.body) r.model.body.scale.y = r.crouch;
      if (r.model.setIdle) r.model.setIdle(performance.now() / 1000 + p.i * 0.37);
    }
    const wkey = p.w + ':' + (p.wr || 'factory');
    if (wkey !== r.wkey) { r.wkey = wkey; r.model.setWeapon(p.w, p.wr || 'factory'); }
    if (r.model.bomb) r.model.bomb.visible = !!p.b;
    const speed = moved / Math.max(dt, 0.001);
    r.spd = (r.spd || 0) + (Math.min(12, speed) - (r.spd || 0)) * Math.min(1, dt * 10);
    r.walk += speed * dt * 2.2;
    if (!anim && r.model.setWalk) r.model.setWalk(r.walk, alive ? Math.min(1, speed / 5) : 0);
    if (alive && speed > 4 && Math.abs(dy) < 0.02) {
      r.stepAcc += speed * dt;
      if (r.stepAcc > 2.2) { r.stepAcc = 0; sfx.step(r.pos, 0.35); }
    }
    if (!alive && r.alive) r.deadT = 0;
    if (!alive) {
      r.deadT += dt;
      if (anim) { /* animace smrti řeší animate() */ }
      else if (r.model.setDead) r.model.setDead(Math.min(1, r.deadT * 1.6));
      else {
        root.rotation.x = -Math.min(1, r.deadT * 3) * Math.PI / 2 * 0.95;
        root.position.y = ny + 0.2;
      }
      root.visible = r.deadT < 5;
    } else {
      root.rotation.x = 0;
      root.visible = true;
      if (r.deadT > 0) { r.deadT = 0; if (!anim && r.model.setDead) r.model.setDead(0); }
    }
    r.alive = alive;
    r.tag.visible = alive && !!S.team && p.tm === S.team;
    if (S.spectate === p.i && !S.alive) root.visible = false;
    if (anim) {
      if (r.swing > 0) r.swing = Math.max(0, r.swing - dt);
      r.model.animate(dt, {
        speed: alive ? r.spd : 0,
        crouch: crouchF,
        pitch,
        dead: alive ? 0 : Math.min(1, r.deadT * 1.6),
        swing: Math.min(1, r.swing / 0.3),
        time: performance.now() / 1000 + p.i * 0.37,
      });
    } else if (r.swing > 0 && r.model.arms) { r.swing -= dt; r.model.arms.rotation.x -= Math.sin(r.swing * 10) * 0.8; }
    const muzzle = r.model.muzzle;
    if (r.flash > 0 && muzzle) {
      r.flash -= dt;
      muzzle.getWorldPosition(tmpV);
      r.flashSprite.position.copy(tmpV);
      r.flashSprite.material.opacity = 1;
    } else r.flashSprite.material.opacity = 0;
  }
  for (const [id, r] of S.remotes) {
    if (!seen.has(id)) { destroyRemote(r); S.remotes.delete(id); }
  }

  // granáty
  const gseen = new Set();
  for (const g of latest.g) {
    gseen.add(g.i);
    let m = S.grenadeMeshes.get(g.i);
    if (!m) {
      const model = makeWeaponModel(g.k || 'grenade', 'factory', { lite: settings.quality === 'low' });
      model.group.scale.multiplyScalar(1.6);
      scene.add(model.group);
      m = { model, b: g.b || 0, spin: (Math.random() - 0.5) * 16 };
      S.grenadeMeshes.set(g.i, m);
    }
    const ga = a.g ? a.g.find((x) => x.i === g.i) : null;
    const gb = b && b.g ? b.g.find((x) => x.i === g.i) : null;
    if (ga && gb) m.model.group.position.set(ga.x + (gb.x - ga.x) * f, ga.y + (gb.y - ga.y) * f + 0.08, ga.z + (gb.z - ga.z) * f);
    else m.model.group.position.set(g.x, g.y + 0.08, g.z);
    m.model.group.rotation.x += dt * m.spin;
    if ((g.b || 0) > m.b) { m.b = g.b; m.spin *= 0.6; sfx.bounce([g.x, g.y, g.z]); }
  }
  for (const [id, m] of S.grenadeMeshes) {
    if (!gseen.has(id)) { scene.remove(m.model.group); disposeModel(m.model); S.grenadeMeshes.delete(id); }
  }

  // bomba na zemi
  const bomb = S.last.bomb;
  const showBomb = bomb.s === 'dropped' || bomb.s === 'planted';
  if (showBomb) {
    if (!S.bombMesh) {
      S.bombMesh = makeWeaponModel('bomb', 'factory', { lite: settings.quality === 'low' }).group;
      S.bombMesh.scale.multiplyScalar(2.5);
      scene.add(S.bombMesh);
    }
    S.bombMesh.visible = true;
    S.bombMesh.position.set(bomb.x, bomb.y + 0.2, bomb.z);
    bombLight.position.set(bomb.x, bomb.y + 0.6, bomb.z);
    if (bomb.s === 'planted') {
      const interval = Math.max(0.15, Math.min(1, bomb.tl / 20));
      const nowS = performance.now() / 1000;
      const on = (nowS % interval) < interval * 0.3;
      bombLight.intensity = on ? 12 : 0;
      if (on && nowS - S.lastBeep > interval * 0.9) { S.lastBeep = nowS; sfx.beep([bomb.x, bomb.y, bomb.z]); }
    } else bombLight.intensity = 0;
  } else {
    if (S.bombMesh) S.bombMesh.visible = false;
    bombLight.intensity = 0;
  }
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

function updateCamera() {
  if (S.alive && S.joined) {
    const e = eyePos();
    camera.position.set(e[0], e[1], e[2]);
    camera.rotation.set(S.pitch + S.punch, S.yaw + S.punchYaw, 0);
    viewModel.visible = !S.scoped;
    vmArms.visible = viewModel.visible;
    hud.spectateText(null);
  } else {
    viewModel.visible = false;
    vmArms.visible = false;
    const sinceDeath = performance.now() - S.deathTime;
    const target = S.joined && (sinceDeath > 2000 || !S.deathTime) ? spectateTarget() : null;
    S.spectate = target;
    const r = target != null ? S.remotes.get(target) : null;
    if (r) {
      const eye = r.crouch < 0.9 ? PLAYER.crouchEye : PLAYER.eye;
      camera.position.set(r.pos[0], r.pos[1] + eye, r.pos[2]);
      const p = S.last.pl.find((q) => q.i === target);
      camera.rotation.set(p ? p.pt : 0, r.yaw, 0);
      hud.spectateText(`👀 Sleduješ: ${r.name} · ${TOUCH ? 'ťukni na 👀' : 'klikni'} pro dalšího hráče`);
    } else {
      const t = performance.now() / 1000;
      const R = WORLD.half * 0.8;
      if (!S.joined || !S.team || sinceDeath > 2000) {
        camera.position.set(Math.sin(t * 0.06) * R, 28, Math.cos(t * 0.06) * R);
        camera.lookAt(0, 0, 0);
      } else {
        camera.position.set(S.pos.x, S.pos.y + 3, S.pos.z + 2);
        camera.lookAt(S.pos.x, S.pos.y, S.pos.z);
      }
      if (S.joined) hud.spectateText(S.team ? (S.roundState === 'warmup' ? 'Za chvíli se znovu objevíš…' : 'Počkej na další kolo…') : `Jsi divák · ${TOUCH ? 'menu ☰' : keyName(settings.binds.team)} = vybrat tým`);
    }
  }
  const scoped = S.alive && S.scoped && WEAPONS[S.current] && WEAPONS[S.current].scope;
  const zoom = 1 - (1 - (ADS_ZOOM[S.current] || 1)) * S.adsAmt;
  const targetFov = scoped ? 20 : (settings.fov + (S.alive ? S.sprintAmt * 6 : 0)) * (S.alive ? zoom : 1);
  if (Math.abs(camera.fov - targetFov) > 0.05) {
    camera.fov = targetFov;
    camera.updateProjectionMatrix();
  }
  hud.el.scope.classList.toggle('hidden', !scoped);
  hud.el.crosshair.style.visibility = scoped || !S.alive || NADES.includes(S.current) && S.nadeHold ? 'hidden' : 'visible';
  hud.el.crosshair.classList.toggle('ads', S.alive && S.adsAmt > 0.55);
  if (S.alive) {
    // rozevření zaměřovače podle rozptylu
    const w = WEAPONS[S.current];
    const gap = w && w.type === 'gun' ? Math.min(28, 3 + currentSpread(w) * 260) : 4;
    hud.el.crosshair.style.setProperty('--gap', gap.toFixed(1) + 'px');
  }
  sfx.setListener(camera.position.x, camera.position.y, camera.position.z, camera.rotation.y);
}

function updateViewModel(dt, time) {
  const hs = Math.hypot(S.vel.x, S.vel.z);
  const bob = S.onGround ? Math.min(1.6, hs / 6) : 0;
  const sa = S.sprintAmt;
  vmKick = Math.max(0, vmKick - dt * 10);
  vmSwing = Math.max(0, vmSwing - dt);
  const reloading = S.me && S.me.rl > 0;
  const aimingNade = S.nadeHold ? 1 : 0;
  // míření: zbraň se plynule přesune do středu, mířidla na osu pohledu
  const wNow = WEAPONS[S.current];
  const adsWant = S.alive && S.ads && canAds(wNow) && !reloading && !S.sprinting && !(S.me && (S.me.plant > 0 || S.me.defuse > 0));
  S.adsAmt += ((adsWant ? 1 : 0) - S.adsAmt) * Math.min(1, dt * 14);
  if (S.adsAmt < 0.001) S.adsAmt = 0;
  const ad = S.adsAmt, sc = viewModel.scale.x;
  const adsPos = tmpV2.set(-vmSight.x * sc, -vmSight.y * sc - 0.004, VM_BASE.z - 0.04);
  const bobK = 1 - 0.8 * ad;
  viewModel.position.set(
    VM_BASE.x + (adsPos.x - VM_BASE.x) * ad + Math.sin(time * (9 + sa * 3)) * 0.012 * bob * bobK - sa * 0.05,
    VM_BASE.y + (adsPos.y - VM_BASE.y) * ad + Math.abs(Math.cos(time * (9 + sa * 3))) * 0.012 * bob * bobK - vmSwing * 0.4 + (reloading ? -0.12 : 0) + aimingNade * 0.05 - sa * 0.07,
    VM_BASE.z + (adsPos.z - VM_BASE.z) * ad + vmKick * (0.06 - 0.03 * ad) + aimingNade * 0.08 + sa * 0.04,
  );
  const knifeRot = S.current === 'knife' ? (vmHeavy ? -vmSwing * 4 : -vmSwing * 3) : 0;
  viewModel.rotation.set(vmKick * (0.15 - 0.1 * ad) + knifeRot - aimingNade * 0.5 - sa * 0.35, sa * 0.6, (reloading ? 0.35 : 0) + sa * 0.25);
  if (vmSwing <= 0) vmHeavy = 0;
  animateHeldWeapon(dt);
  updateViewArms(dt);
  muzzleLight.intensity = Math.max(0, muzzleLight.intensity - dt * 90);
  flashSprite.material.opacity = Math.max(0, flashSprite.material.opacity - dt * 25);
  if (vmWeapon && vmWeapon.muzzle) {
    vmWeapon.muzzle.getWorldPosition(tmpV);
    camera.worldToLocal(tmpV);
    flashSprite.position.copy(tmpV);
  }
}

// ---------------------------------------------------------------- paže v pohledu z první osoby
// Oběma rukama se drží jen dlouhé zbraně; pistole, nůž, granáty a bomba jen pravou rukou.
const TWO_HANDED = new Set(['smg', 'shotgun', 'rifle', 'sniper']);
const _armM = new THREE.Matrix4(), _armRest = new THREE.Matrix4(), _armFrame = new THREE.Matrix4(), _armHand = new THREE.Matrix4();
const _armQ = new THREE.Quaternion(), _armE = new THREE.Euler(), _armOne = new THREE.Vector3(1, 1, 1);
function updateViewArms(dt) {
  if (!vmHands || !vmHands.update || !vmWeapon || !vmRest) return;
  // ramena následují pohyb zbraně jen zčásti (trup se lehce nakloní), zbytek vyrovnají lokty
  const vp = viewModel.position, vr = viewModel.rotation;
  vmArms.position.set(
    VM_BASE.x + (vp.x - VM_BASE.x) * 0.3,
    VM_BASE.y + (vp.y - VM_BASE.y) * 0.45,
    VM_BASE.z + (vp.z - VM_BASE.z) * 0.3,
  );
  _armE.set(vr.x * 0.2, vr.y * 0.2, vr.z * 0.15);
  vmArms.quaternion.setFromEuler(_armE);
  vmArms.updateMatrix();
  viewModel.updateMatrix();
  vmWeapon.group.updateMatrix();
  // rámec zbraně v souřadnicích paží: paže⁻¹ · pohled · zbraň · klid⁻¹
  _armRest.compose(vmRest.p, vmRest.q, _armOne).invert();
  _armM.copy(vmArms.matrix).invert().multiply(viewModel.matrix);
  _armFrame.copy(_armM).multiply(vmWeapon.group.matrix).multiply(_armRest);
  // při triku se nůž točí / letí sám, ruka zůstává v klidové poloze vůči pohledu
  const trick = vmTrick && vmTrick.kind !== 'draw' && vmTrick.kind !== 'inspect' && vmTrick.kind !== 'gun';
  const hand = trick ? _armHand.copy(_armM) : null;
  vmArms.updateMatrixWorld(true);
  vmHands.update(_armFrame, hand, TWO_HANDED.has(S.current), dt);
}

// ---------------------------------------------------------------- triky s nožem a prohlídka zbraně
const KNIFE_TRICKS = {
  spin: { dur: 1.05, name: 'Točení' },
  toss: { dur: 1.3, name: 'Vyhození a chycení' },
  roll: { dur: 1.35, name: 'Vrtule' },
  flip: { dur: 0.95, name: 'Motýlek' },
  inspect: { dur: 2.2, name: 'Prohlídka' },
};
function startInspect() {
  if (!S.alive || S.overlay || !vmWeapon || !S.joined) return;
  const w = WEAPONS[S.current];
  if (!w || w.type === 'nade' || S.scoped || (S.me && S.me.rl > 0)) return;
  if (vmTrick && vmTrick.kind !== 'draw' && vmTrick.t < vmTrick.dur * 0.6) return; // nech dokončit
  S.ads = false;
  vmAtk = null;
  if (S.current === 'knife') {
    const kinds = Object.keys(KNIFE_TRICKS).filter((k) => k !== lastTrick);
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    lastTrick = kind;
    vmTrick = { kind, t: 0, dur: KNIFE_TRICKS[kind].dur, snd: 0 };
  } else vmTrick = { kind: 'gun', t: 0, dur: 2.0, snd: 0 };
}
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const seg = (p, a, b) => clamp01((p - a) / (b - a));
const easeIO = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const bump = (p) => Math.sin(Math.PI * clamp01(p));
const _qT = new THREE.Quaternion(), _eT = new THREE.Euler(0, 0, 0, 'XYZ');
function animateHeldWeapon(dt) {
  if (!vmWeapon || !vmRest) return;
  const g = vmWeapon.group;
  g.position.copy(vmRest.p);
  g.quaternion.copy(vmRest.q);
  // trik se přeruší při střelbě, míření, přebíjení, sprintu i smrti
  if (vmTrick && vmTrick.kind !== 'draw' && (!S.alive || S.ads || S.scoped || S.sprinting || S.nadeHold || (S.me && S.me.rl > 0))) vmTrick = null;
  const vp = viewModel.position, vr = viewModel.rotation;
  let kx = 0, ky = 0, kz = 0; // natočení zbraně kolem úchopu (rad)
  if (vmTrick) {
    const T = vmTrick;
    T.t += dt;
    const p = T.t / T.dur;
    if (p >= 1) vmTrick = null;
    else {
      const sound = (at, fn) => { if (T.snd < at && p >= at) { T.snd = at; fn(); } };
      switch (T.kind) {
        case 'draw': // nůž přiletí zespodu s otočkou o 360°
          kx = -(1 - easeOut(p)) * Math.PI * 2;
          vp.y -= (1 - easeOut(p)) * 0.12;
          break;
        case 'spin': { // dvě otočky přes hřbet ruky
          kx = easeIO(seg(p, 0.08, 0.9)) * Math.PI * 4;
          vp.y += bump(p) * 0.05;
          vr.z += bump(p) * 0.22;
          sound(0.1, () => sfx.swing(null));
          sound(0.5, () => sfx.swing(null));
          break;
        }
        case 'toss': { // vyhodí nůž do vzduchu, ten se dvakrát přetočí a ruka ho chytí
          const f = seg(p, 0.14, 0.8);
          vp.y += (p < 0.14 ? -bump(p / 0.28) * 0.04 : 0) - bump(seg(p, 0.8, 1)) * 0.05;
          g.position.y += 4 * f * (1 - f) * 0.55;
          g.position.x -= bump(f) * 0.06;
          kx = easeIO(f) * Math.PI * 4;
          vr.x += bump(f) * 0.18; // pohled za nožem
          sound(0.14, () => sfx.swing(null));
          sound(0.8, () => sfx.uiClick());
          break;
        }
        case 'roll': { // nůž přetočený bokem se roztočí kolem své osy jako vrtule
          const b = bump(p);
          vp.x -= b * 0.1;
          vp.y += b * 0.03;
          ky = b * 1.05;
          kz = easeIO(seg(p, 0.15, 0.85)) * Math.PI * 6;
          sound(0.15, () => sfx.swing(null));
          break;
        }
        case 'flip': { // rychlé prohození v prstech (vodorovná otočka) s pohybem zápěstí
          ky = easeIO(seg(p, 0.05, 0.85)) * Math.PI * 2;
          vr.z -= bump(p) * 0.35;
          vp.x -= bump(p) * 0.04;
          sound(0.05, () => sfx.swing(null));
          break;
        }
        case 'inspect': { // přiblížit, ukázat bok, přetočit na druhou stranu a zpět
          const inn = easeIO(seg(p, 0, 0.25)) * (1 - easeIO(seg(p, 0.82, 1)));
          vp.x -= inn * 0.12;
          vp.y += inn * 0.04;
          vp.z += inn * 0.05;
          ky = inn * 1.25;
          kz = easeIO(seg(p, 0.35, 0.6)) * Math.PI - easeIO(seg(p, 0.62, 0.82)) * Math.PI;
          vr.x += inn * 0.12;
          break;
        }
        case 'gun': { // prohlídka pistole/pušky: natočit bokem, naklonit, vrátit
          const inn = easeIO(seg(p, 0, 0.25)) * (1 - easeIO(seg(p, 0.8, 1)));
          const tilt = bump(seg(p, 0.3, 0.75));
          vr.y += inn * 0.75;
          vr.z += inn * 0.3 - tilt * 0.45;
          vr.x += tilt * 0.15;
          vp.x -= inn * 0.06;
          vp.y += inn * 0.03;
          break;
        }
        default:
      }
    }
  }
  if (vmAtk) {
    const A = vmAtk;
    A.t += dt;
    const p = A.t / A.dur;
    if (p >= 1 || S.current !== 'knife') vmAtk = null;
    else if (A.kind === 'stab') {
      // nápřah dozadu, prudký bod vpřed, návrat
      const back = easeOut(seg(p, 0, 0.32)) * (1 - seg(p, 0.32, 0.45));
      const thrust = easeOut(seg(p, 0.32, 0.5)) * (1 - easeIO(seg(p, 0.6, 1)));
      vp.z += back * 0.1 - thrust * 0.26;
      vp.y += back * 0.03 + thrust * 0.02;
      vp.x -= thrust * 0.08;
      vr.x += back * 0.35 - thrust * 0.15;
      kx = -back * 0.5;
    } else {
      // sek: krátký nápřah na jednu stranu, švih přes celý obraz, návrat
      const s = A.kind === 'slashR' ? 1 : -1;
      const wind = easeOut(seg(p, 0, 0.22));
      const swing = easeIO(seg(p, 0.22, 0.55));
      const ret = easeIO(seg(p, 0.6, 1));
      const k = (wind - swing * 2) * (1 - ret); // +1 nápřah … −1 konec švihu
      vp.x += s * k * 0.14 + (s < 0 ? -0.05 : 0) * bump(seg(p, 0.1, 0.9));
      vp.y += bump(seg(p, 0, 0.9)) * 0.05;
      vp.z -= bump(seg(p, 0.2, 0.7)) * 0.08;
      vr.y += s * k * 0.55;
      vr.z += s * k * 0.5;
      vr.x -= bump(seg(p, 0.15, 0.75)) * 0.25;
      kz = -s * bump(seg(p, 0.1, 0.9)) * 1.1; // čepel naplocho
    }
  }
  if (kx || ky || kz) {
    _eT.set(kx, ky, kz);
    _qT.setFromEuler(_eT);
    g.quaternion.multiply(_qT);
  }
}

// ---------------------------------------------------------------- HUD každý snímek
const K = (a) => (TOUCH ? '' : kbd(a) + ' ');
function updateHud() {
  const s = S.last, me = S.me;
  if (!s || !me) return;
  hud.updateTop(s, s.pl);
  hud.mapChangeBanner(s);
  const ammo = predictedAmmo();
  const mine = s.pl.find((p) => p.i === S.id);
  hud.updateStatus(me, S.alive, { current: S.current, mag: ammo.mag, res: ammo.res, hasBomb: S.alive && !!(mine && mine.b), touch: TOUCH });

  if (me.plant > 0) hud.progress('Pokládám uhelnou bombu…', me.plant / ROUND.plantTime);
  else if (me.defuse > 0) hud.progress('Zneškodňuji bombu…', me.defuse / ROUND.defuseTime);
  else if (me.rl > 0 && WEAPONS[S.current] && WEAPONS[S.current].reload) hud.progress('Přebíjím…', 1 - me.rl / WEAPONS[S.current].reload);
  else hud.progress(null);

  // cíle kola
  let hint = null;
  const useKey = TOUCH ? '✋' : kbd('use');
  if (S.alive && mine && mine.b && s.st === 'live') hint = me.site ? `Jsi u stromu ${me.site} – drž ${useKey} pro položení bomby` : 'Neseš bombu – dones ji ke stromu A nebo B';
  if (S.alive && S.team === 'E' && s.bomb.s === 'planted') {
    const d = Math.hypot(S.pos.x - s.bomb.x, S.pos.y - s.bomb.y, S.pos.z - s.bomb.z);
    hint = d < 2 ? `Drž ${useKey} pro zneškodnění bomby!` : `Bomba tiká u stromu ${s.bomb.site}! Zneškodni ji!`;
  }
  if (S.alive && S.team === 'K' && s.bomb.s === 'dropped') hint = 'Bomba leží na zemi – seber ji (červená tečka na radaru)';
  if (s.st === 'freeze' && S.alive) hint = `Nákupní čas – ${TOUCH ? 'ťukni na 🛒' : 'stiskni ' + kbd('buy')}`;
  hud.bombHint(hint);
  const stam = $('stamina');
  stam.classList.toggle('show', S.alive && S.stamina < 0.995);
  stam.classList.toggle('low', S.exhausted);
  $('stamina-fill').style.width = (S.stamina * 100).toFixed(1) + '%';
  // nálet: série zabití / připravený nálet
  const airInd = $('air-ind');
  const airKey = S.alive && me.air ? 'R' : S.alive && me.ks > 0 ? 'S' + me.ks : '';
  if (airInd.dataset.k !== airKey) {
    airInd.dataset.k = airKey;
    airInd.classList.toggle('hidden', !airKey);
    airInd.classList.toggle('ready', airKey === 'R');
    if (airKey === 'R') airInd.innerHTML = `✈️ Nálet připraven · ${TOUCH ? 'ťukni na ✈️' : kbd('airstrike')}`;
    else if (airKey) {
      let pips = '';
      for (let i = 0; i < AIRSTRIKE.streak; i++) pips += `<span class="pip${i < me.ks ? ' on' : ''}"></span>`;
      airInd.innerHTML = `✈️ Série${pips}`;
    }
  }

  // kontextové nápovědy kláves
  const prompts = [];
  if (S.alive && settings.showHints) {
    const w = WEAPONS[S.current];
    const L = TOUCH ? '' : '<kbd>LTM</kbd> ', R = TOUCH ? '' : '<kbd>PTM</kbd> ';
    if (w && w.type === 'gun' && ammo.mag === 0 && ammo.res > 0 && !me.rl) prompts.push(`${TOUCH ? '↻' : K('reload')}přebít`);
    if (w && w.scope) prompts.push(`${TOUCH ? '🎯' : R}${S.scoped ? 'zrušit zaměření' : 'zaměřovač'}`);
    else if (canAds(w)) prompts.push(`${TOUCH ? '🎯' : R}${S.ads ? (TOUCH || settings.adsToggle ? 'přestat mířit' : 'mířit (drž)') : (TOUCH || settings.adsToggle ? 'mířit' : 'mířit (drž)')}`);
    if (w && w.type === 'melee') prompts.push(`${L}rychlý úder · ${TOUCH ? '🗡️ ' : R}silný úder (do zad ×${w.backstabMult})`);
    if (w && w.type === 'nade') {
      prompts.push(TOUCH ? `drž 🎯 a pusť = hod (${S.touchNear ? 'krátký' : 'daleký'}) · přepnout vzdálenost: tlačítko vlevo`
        : `drž ${L}a pusť = daleký hod · drž ${R}= krátký hod`);
      if (!TOUCH) prompts.push(`${K('nade')}další granát`);
    }
    if (me.buy && !TOUCH) prompts.push(`${K('buy')}obchod`);
  }
  if (s.st === 'warmup' && S.joined && settings.showHints) prompts.push(`${TOUCH ? '☰ → 🗺' : K('mapvote')}hlasování o mapě`);
  hud.updatePrompts(prompts);
  // nápověda kláves: automaticky mimo boj (rozcvička, nákup, smrt), jinak na klávesu H
  const autoHelp = settings.showHints && (s.st === 'warmup' || s.st === 'freeze' || !S.alive);
  const showHelp = !TOUCH && S.joined && (S.helpOverride == null ? autoHelp : S.helpOverride);
  hud.el.keyhelp.classList.toggle('hidden', !showHelp);
  hud.el.prompts.style.display = showHelp ? 'none' : '';

  if (!$('scoreboard').classList.contains('hidden')) hud.renderScoreboard(s.pl, S.id, s.sc);
  if (S.overlay === 'buy') {
    if (!me.buy) closeOverlay();
    else {
      const key = me.$ + '|' + me.pri + me.sec + JSON.stringify(me.nd) + me.ar;
      if (S.lastBuyKey !== key) { S.lastBuyKey = key; hud.renderBuy(me, TOUCH); }
    }
  }
  if (S.overlay === 'map') renderMapMenu();
  if (S.overlay === 'npc') renderNpcMenu();
  const radarPos = S.alive ? S.pos : camera.position;
  hud.drawRadar(radarPos, S.alive ? S.yaw : camera.rotation.y, s.pl, S.team, s.bomb, S.id, s.sm);
}

// ---------------------------------------------------------------- hlavní smyčka
let lastFrame = performance.now();
let fpsAcc = 0, fpsFrames = 0;
function frame() {
  requestAnimationFrame(frame);
  const now = performance.now();
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  const time = now / 1000;
  try {
    if (S.joined && S.me) {
      touchInput();
      if (S.alive) {
        updateMovement(dt);
        tryShoot();
      }
      S.punch *= Math.exp(-dt * 7);
      S.punchYaw *= Math.exp(-dt * 7);
      S.spray = Math.max(0, S.spray - dt * 0.12);
      if (now - S.lastSend > 1000 / SEND_RATE) {
        S.lastSend = now;
        const use = S.alive && S.overlay === null && (held('use') || (touch && touch.state.use));
        send({ t: 'in', x: S.pos.x, y: S.pos.y, z: S.pos.z, yw: S.yaw, pt: S.pitch, c: S.crouch ? 1 : 0, u: use ? 1 : 0 });
      }
      if (now - S.lastPing > 2000) {
        S.lastPing = now;
        send({ t: 'ping', c: now, r: S.rtt });
      }
      updateTouchContext();
    }
    updateRemotes(dt);
    updateSmokes(S.last ? S.last.sm : null, dt);
    updateCamera();
    // otřes kamery po výbuchu uhelné bomby (rázová vlna)
    const shake = mushFx.update(dt, camera);
    if (shake > 0.002) {
      camera.rotation.x += (Math.random() - 0.5) * 0.06 * shake;
      camera.rotation.y += (Math.random() - 0.5) * 0.06 * shake;
      camera.position.y += (Math.random() - 0.5) * 0.12 * shake;
    }
    updateViewModel(dt, time);
    updateTrajectory();
    updateEffects(dt);
    airFx.update(dt);
    if (world) world.update(dt, time, camera.position);
    updateHud();
    hud.updateFlash();
  } catch (err) {
    console.error(err);
  }
  if (composer) composer.render();
  else renderer.render(scene, camera);

  fpsAcc += now - (frame.prev || now);
  frame.prev = now;
  if (++fpsFrames >= 20) {
    if (settings.showFps) hud.el.fps.textContent = Math.round(1000 * fpsFrames / Math.max(1, fpsAcc)) + ' FPS';
    fpsAcc = 0; fpsFrames = 0;
  }
}

setMap(DEFAULT_MAP);
camera.position.set(0, 25, 50);
camera.lookAt(0, 0, 0);
frame();
// postavy (kostra + animace) se načtou před připojením; při chybě zůstanou jednodušší modely
connect();
// postavy (kostra + animace) se načítají na pozadí; do té doby se kreslí jednodušší modely,
// po načtení se všechny postavy i ruce přestaví
preloadCharacters().catch(() => false).then((ok) => {
  if (!ok) return;
  vmHandsKey = '';
  setViewHands();
  for (const [id, r] of S.remotes) { destroyRemote(r); S.remotes.delete(id); }
});

// pro ladění v konzoli a testy
window.__game = { S, send, settings, switchWeapon, throwNade, openOverlay, closeOverlay, pressAction };
