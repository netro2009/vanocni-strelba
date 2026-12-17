// Šatna: výběr skinů postav a wrapů zbraní s 3D náhledem.
import * as THREE from 'three';
import { SKINS, WRAPS, WRAPPABLE } from '/shared/cosmetics.js';
import { WEAPONS, TEAMS } from '/shared/constants.js';
import { makePlayerModel, makeWeaponModel, wrapSwatch } from './models.js';
import { settings, saveSetting } from './settings.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let renderer = null, scene = null, camera = null, holder = null, current = null;
let open = false, raf = 0, tab = 'skins', team = 'E', weapon = 'rifle', onChange = null;
let drag = null, spin = 0.6, angle = 0.5, last = 0;
const swatchCache = {};

function swatch(id) {
  if (!swatchCache[id]) {
    try { swatchCache[id] = wrapSwatch(id); } catch { swatchCache[id] = ''; }
  }
  return swatchCache[id];
}

function ensureRenderer() {
  if (renderer) return;
  const canvas = $('locker-canvas');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(35, 1, 0.05, 50);
  scene.add(new THREE.HemisphereLight(0xdfe9ff, 0x3a2a20, 1.6));
  const key = new THREE.DirectionalLight(0xfff2dd, 2.4);
  key.position.set(2, 4, 3);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x88aaff, 1.4);
  rim.position.set(-3, 2, -3);
  scene.add(rim);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1.2, 40), new THREE.MeshStandardMaterial({ color: 0xe8f0ff, roughness: 0.9 }));
  floor.rotation.x = -Math.PI / 2;
  floor.name = 'floor';
  scene.add(floor);
  holder = new THREE.Group();
  scene.add(holder);

  // otáčení náhledu tahem (myš i prst)
  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX }; try { canvas.setPointerCapture(e.pointerId); } catch { /* */ } });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    angle += (e.clientX - drag.x) * 0.012;
    drag.x = e.clientX;
    spin = 0;
  });
  const end = () => { drag = null; };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
}

function resize() {
  const canvas = $('locker-canvas');
  const w = canvas.clientWidth || 300, h = canvas.clientHeight || 300;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

function clearModel() {
  if (!current) return;
  holder.remove(current.obj);
  try { current.dispose && current.dispose(); } catch { /* */ }
  current = null;
}

function showModel() {
  clearModel();
  const floor = scene.getObjectByName('floor');
  if (tab === 'skins') {
    const m = makePlayerModel(team, settings.cos.skin[team], { preview: true });
    const wk = team === 'K' ? 'rifle' : 'smg';
    if (m.setWeapon) m.setWeapon(wk, settings.cos.wraps[wk]);
    current = { obj: m.root, dispose: m.dispose };
    holder.add(m.root);
    floor.visible = true;
    camera.position.set(0, 1.25, 4.2);
    camera.lookAt(0, 0.95, 0);
  } else {
    const m = makeWeaponModel(weapon, settings.cos.wraps[weapon], { preview: true });
    // vystředit a zvětšit model podle jeho velikosti
    const box = new THREE.Box3().setFromObject(m.group);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const wrap = new THREE.Group();
    m.group.position.sub(center);
    wrap.add(m.group);
    const s = 1.4 / Math.max(size.x, size.y, size.z, 0.05);
    wrap.scale.setScalar(s);
    wrap.position.y = 0.9;
    current = { obj: wrap, dispose: m.dispose };
    holder.add(wrap);
    floor.visible = false;
    camera.position.set(0, 1.15, 2.6);
    camera.lookAt(0, 0.9, 0);
  }
}

function renderOptions() {
  const box = $('locker-options');
  if (tab === 'skins') {
    const list = SKINS[team];
    box.innerHTML = `<div class="seg">${['E', 'K'].map((t) => `<button class="seg-btn ${t === team ? 'active' : ''} ${t.toLowerCase()}" data-lteam="${t}">${esc(TEAMS[t].name)}</button>`).join('')}</div>
      <div class="opt-grid">${list.map((s) => `<button class="opt ${settings.cos.skin[team] === s.id ? 'active' : ''}" data-skin="${s.id}">
        <span class="sw" style="background:linear-gradient(135deg, ${s.main} 0 55%, ${s.sec || s.fur || s.main} 55% 80%, ${s.trim || s.horn || '#fff'} 80%)"></span>
        <span>${esc(s.name)}</span></button>`).join('')}</div>
      <p class="sub small">Skin uvidí ostatní hráči, když hraješ za daný tým.</p>`;
  } else {
    box.innerHTML = `<div class="seg wrap-weapons">${WRAPPABLE.map((w) => `<button class="seg-btn ${w === weapon ? 'active' : ''}" data-lweapon="${w}">${esc(WEAPONS[w].name)}</button>`).join('')}</div>
      <div class="opt-grid">${WRAPS.map((w) => {
        const sw = swatch(w.id);
        return `<button class="opt ${settings.cos.wraps[weapon] === w.id ? 'active' : ''}" data-wrap="${w.id}">
        <span class="sw" style="${sw ? `background-image:url(${sw})` : ''}"></span><span>${esc(w.name)}</span></button>`;
      }).join('')}</div>
      <button class="ghost small-btn" data-allwraps="1">Použít tento wrap na všechny zbraně</button>`;
  }
}

function persist() {
  saveSetting('cos');
  if (onChange) onChange(settings.cos);
}

function onClick(e) {
  const t = e.target.closest('button');
  if (!t) return;
  if (t.dataset.ltab) { tab = t.dataset.ltab; document.querySelectorAll('#locker [data-ltab]').forEach((b) => b.classList.toggle('active', b === t)); }
  else if (t.dataset.lteam) team = t.dataset.lteam;
  else if (t.dataset.skin) { settings.cos.skin[team] = t.dataset.skin; persist(); }
  else if (t.dataset.lweapon) weapon = t.dataset.lweapon;
  else if (t.dataset.wrap) { settings.cos.wraps[weapon] = t.dataset.wrap; persist(); }
  else if (t.dataset.allwraps) {
    const id = settings.cos.wraps[weapon];
    for (const w of WRAPPABLE) settings.cos.wraps[w] = id;
    persist();
  } else return;
  renderOptions();
  showModel();
}

function loop(t) {
  if (!open) return;
  raf = requestAnimationFrame(loop);
  const dt = Math.min(0.05, (t - last) / 1000 || 0);
  last = t;
  if (!drag) spin = Math.min(0.6, spin + dt * 0.3);
  angle += spin * dt;
  holder.rotation.y = angle;
  renderer.render(scene, camera);
}

let wired = false;
export function openLocker(myTeam, changed) {
  onChange = changed;
  if (myTeam === 'E' || myTeam === 'K') team = myTeam;
  ensureRenderer();
  if (!wired) {
    wired = true;
    $('locker').addEventListener('click', onClick);
  }
  open = true;
  $('locker').classList.remove('hidden');
  resize();
  renderOptions();
  showModel();
  last = performance.now();
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(loop);
}

export function closeLocker() {
  open = false;
  cancelAnimationFrame(raf);
  $('locker').classList.add('hidden');
  if (renderer) clearModel();
}

export function lockerOpen() { return open; }
