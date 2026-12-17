// Stavba 3D scény: vesnice, stromy, sníh, světýlka, postavy a zbraně.
import * as THREE from 'three';
import { BOXES, DECOR, SITES, WORLD } from '/shared/map.js';

const SKY = 0x0c1838;

// ------------------------------------------------------------------ textury
function canvasTex(w, h, draw, repeat = null) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}

function snowTexture() {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#eef4ff'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2500; i++) {
      const v = 215 + Math.random() * 40;
      g.fillStyle = `rgba(${v - 10},${v - 4},${v + 10},${Math.random() * 0.5})`;
      g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    for (let i = 0; i < 40; i++) {
      g.fillStyle = 'rgba(170,190,230,0.12)';
      g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 6 + Math.random() * 18, 0, Math.PI * 2); g.fill();
    }
  }, [24, 24]);
}

function wallTexture(color, windows = true, door = false) {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = color; g.fillRect(0, 0, w, h);
    // prkna / omítka
    g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 2;
    for (let y = 0; y < h; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    if (windows) {
      const drawWin = (x, y) => {
        g.fillStyle = '#3b2412'; g.fillRect(x - 4, y - 4, 58, 66);
        const grd = g.createRadialGradient(x + 25, y + 29, 5, x + 25, y + 29, 45);
        grd.addColorStop(0, '#fff2b0'); grd.addColorStop(1, '#ffb347');
        g.fillStyle = grd; g.fillRect(x, y, 50, 58);
        g.fillStyle = '#3b2412'; g.fillRect(x + 23, y, 4, 58); g.fillRect(x, y + 27, 50, 4);
        g.fillStyle = '#f4f8ff'; g.fillRect(x - 6, y + 60, 62, 8); // sníh na parapetu
      };
      drawWin(30, 70); drawWin(176, 70);
    }
    if (door) {
      g.fillStyle = '#5a2e14'; g.fillRect(103, 130, 50, 126);
      g.fillStyle = '#1e7a3a'; g.beginPath(); g.arc(128, 160, 16, 0, Math.PI * 2); g.fill(); // věnec
      g.fillStyle = '#d11'; g.fillRect(124, 170, 8, 8);
    }
  });
}

function giftTexture(color) {
  return canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = color; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.12)';
    for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 6, 0, Math.PI * 2); g.fill(); }
    const ribbon = color === '#e6b422' ? '#c8102e' : '#ffd36b';
    g.fillStyle = ribbon;
    g.fillRect(w / 2 - 10, 0, 20, h);
    g.fillRect(0, h / 2 - 10, w, 20);
  });
}

function fenceTexture() {
  return canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = '#6b4325'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 32) {
      g.fillStyle = x % 64 ? '#7a4d2b' : '#5e391f';
      g.fillRect(x, 0, 30, h);
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x + 30, 0, 2, h);
    }
  }, [12, 1]);
}

function brickTexture() {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#7b2a22'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) {
      for (let x = (y / 16) % 2 ? -16 : 0; x < w; x += 32) {
        g.fillStyle = `hsl(${6 + Math.random() * 6}, 55%, ${30 + Math.random() * 8}%)`;
        g.fillRect(x + 1, y + 1, 30, 14);
      }
    }
    const drawWin = (x, y) => {
      g.fillStyle = '#e8e0d0'; g.fillRect(x - 5, y - 5, 50, 80);
      g.fillStyle = '#ffd77a'; g.fillRect(x, y, 40, 70);
      g.fillStyle = '#e8e0d0'; g.fillRect(x + 18, y, 4, 70); g.fillRect(x, y + 33, 40, 4);
    };
    drawWin(30, 40); drawWin(108, 40); drawWin(186, 40);
    drawWin(30, 150); drawWin(186, 150);
    g.fillStyle = '#3b1d0e'; g.fillRect(108, 150, 40, 106);
  });
}

function letterTexture(letter, color) {
  return canvasTex(128, 128, (g) => {
    g.font = 'bold 100px sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 8; g.strokeStyle = '#000';
    g.strokeText(letter, 64, 70);
    g.fillStyle = color; g.fillText(letter, 64, 70);
  });
}

function dotTexture() {
  return canvasTex(32, 32, (g) => {
    const grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.5, 'rgba(255,255,255,0.8)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 32, 32);
  });
}

export const DOT_TEX = { tex: null };

// ------------------------------------------------------------------ světýlka (instancované)
const BULB_COLORS = [0xff3040, 0x30ff60, 0x3080ff, 0xffd030, 0xff60ff, 0xffffff].map((c) => new THREE.Color(c));

class Bulbs {
  constructor() { this.points = []; }
  add(x, y, z) { this.points.push([x, y, z]); }
  build(scene) {
    const geo = new THREE.SphereGeometry(0.08, 6, 4);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, this.points.length));
    const m = new THREE.Matrix4();
    this.points.forEach((p, i) => {
      m.makeTranslation(p[0], p[1], p[2]);
      this.mesh.setMatrixAt(i, m);
      this.mesh.setColorAt(i, BULB_COLORS[i % BULB_COLORS.length]);
    });
    this.mesh.count = this.points.length;
    scene.add(this.mesh);
    this.phase = 0;
  }
  update(time) {
    const phase = Math.floor(time * 1.5) % 3;
    if (phase === this.phase || !this.mesh) return;
    this.phase = phase;
    const dark = new THREE.Color(0x222222);
    for (let i = 0; i < this.points.length; i++) {
      const on = (i + phase) % 3 !== 0;
      this.mesh.setColorAt(i, on ? BULB_COLORS[i % BULB_COLORS.length] : dark);
    }
    this.mesh.instanceColor.needsUpdate = true;
  }
}

// ------------------------------------------------------------------ objekty mapy
function addHouse(scene, b, bulbs, mats) {
  const w = b.max[0] - b.min[0], d = b.max[2] - b.min[2], h = b.max[1] - b.min[1];
  const cx = (b.min[0] + b.max[0]) / 2, cz = (b.min[2] + b.max[2]) / 2;
  const tex = wallTexture(b.color, true, false);
  const texDoor = wallTexture(b.color, true, true);
  const side = new THREE.MeshLambertMaterial({ map: tex });
  const front = new THREE.MeshLambertMaterial({ map: texDoor });
  const top = mats.snow;
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [side, side, top, top, front, front]);
  body.position.set(cx, h / 2, cz);
  scene.add(body);

  // sedlová střecha (trojboký hranol)
  const along = b.roofAlongX;
  const span = (along ? d : w) + 0.8;
  const len = (along ? w : d) + 0.8;
  const roofH = Math.min(3, span * 0.45);
  const geo = new THREE.CylinderGeometry(1, 1, len, 3, 1);
  geo.rotateX(-Math.PI / 2); // osa podél z, vrchol nahoru
  const roof = new THREE.Mesh(geo, mats.roof);
  roof.scale.set(span / 1.732, roofH / 1.5, 1);
  if (along) roof.rotation.y = Math.PI / 2;
  roof.position.set(cx, h + roofH / 3, cz);
  scene.add(roof);
  const snowRoof = new THREE.Mesh(geo, mats.snow);
  snowRoof.scale.set((span - 0.2) / 1.732, roofH / 1.5, 0.98);
  snowRoof.rotation.y = roof.rotation.y;
  snowRoof.position.set(cx, h + roofH / 3 + 0.12, cz);
  scene.add(snowRoof);

  // komín
  const ch = new THREE.Mesh(new THREE.BoxGeometry(0.8, 2, 0.8), mats.brick);
  ch.position.set(cx + (along ? w * 0.25 : span * 0.2), h + roofH * 0.7, cz + (along ? span * 0.2 : d * 0.25));
  scene.add(ch);
  const chSnow = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.15, 0.9), mats.snow);
  chSnow.position.set(ch.position.x, ch.position.y + 1.05, ch.position.z);
  scene.add(chSnow);

  // světýlka podél okapů
  const eaveY = h + 0.05;
  const n = Math.max(4, Math.round(len / 0.6));
  for (let i = 0; i <= n; i++) {
    const t = -len / 2 + (len * i) / n;
    for (const s of [-1, 1]) {
      const sag = -Math.abs(Math.sin((i / n) * Math.PI * 4)) * 0.18;
      if (along) bulbs.add(cx + t, eaveY + sag, cz + s * span / 2);
      else bulbs.add(cx + s * span / 2, eaveY + sag, cz + t);
    }
  }
}

function addHall(scene, b, mats, bulbs) {
  const w = b.max[0] - b.min[0], d = b.max[2] - b.min[2], h = b.max[1] - b.min[1];
  const cx = (b.min[0] + b.max[0]) / 2, cz = (b.min[2] + b.max[2]) / 2;
  const tex = brickTexture();
  const m = new THREE.MeshLambertMaterial({ map: tex });
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [m, m, mats.snow, mats.snow, m, m]);
  body.position.set(cx, h / 2, cz);
  scene.add(body);
  // věž s hodinami
  const tower = new THREE.Mesh(new THREE.BoxGeometry(3, 4, 3), m);
  tower.position.set(cx, h + 2, cz);
  scene.add(tower);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(2.4, 3.5, 4), mats.roof);
  spire.position.set(cx, h + 5.75, cz);
  spire.rotation.y = Math.PI / 4;
  scene.add(spire);
  const clockTex = canvasTex(128, 128, (g) => {
    g.fillStyle = '#f6efd8'; g.beginPath(); g.arc(64, 64, 60, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#222'; g.lineWidth = 6; g.stroke();
    g.lineWidth = 5; g.beginPath(); g.moveTo(64, 64); g.lineTo(64, 18); g.moveTo(64, 64); g.lineTo(92, 64); g.stroke();
  });
  const clockMat = new THREE.MeshBasicMaterial({ map: clockTex, transparent: true });
  for (const s of [-1, 1]) {
    const clock = new THREE.Mesh(new THREE.CircleGeometry(1.1, 24), clockMat);
    clock.position.set(cx, h + 2.2, cz + s * 1.52);
    if (s < 0) clock.rotation.y = Math.PI;
    scene.add(clock);
    // věnec na fasádě
    const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.28, 8, 20), mats.pine);
    wreath.position.set(cx, h - 1.6, cz + s * (d / 2 + 0.2));
    scene.add(wreath);
    const bow = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.35, 0.2), mats.red);
    bow.position.set(cx, h - 2.45, cz + s * (d / 2 + 0.35));
    scene.add(bow);
  }
  // světýlka po obvodu střechy
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    bulbs.add(b.min[0] + w * t, h + 0.1, b.min[2] - 0.05);
    bulbs.add(b.min[0] + w * t, h + 0.1, b.max[2] + 0.05);
  }
}

function addTree(scene, x, z, s, mats, bulbs, ornaments) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25 * s, 0.32 * s, 1.2 * s, 8), mats.trunk);
  trunk.position.y = 0.6 * s;
  g.add(trunk);
  const layers = [[2.1, 2.6, 1.0], [1.6, 2.2, 2.4], [1.1, 1.9, 3.6], [0.65, 1.5, 4.7]];
  for (const [r, h, y] of layers) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r * s, h * s, 10), mats.pine);
    cone.position.y = (y + h / 2) * s;
    g.add(cone);
    const snowCone = new THREE.Mesh(new THREE.ConeGeometry(r * s * 0.55, h * s * 0.35, 10), mats.snow);
    snowCone.position.y = (y + h * 0.83) * s;
    g.add(snowCone);
    // ozdoby a světýlka po obvodu vrstvy
    const count = Math.round(r * 7);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + y;
      const rr = r * s * 0.82;
      const yy = (y + 0.35) * s;
      if (i % 2) ornaments.push([x + Math.cos(a) * rr, yy, z + Math.sin(a) * rr]);
      else bulbs.add(x + Math.cos(a) * rr * 0.95, yy + 0.35 * s, z + Math.sin(a) * rr * 0.95);
    }
  }
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.4 * s), mats.star);
  star.position.y = 6.45 * s;
  g.add(star);
  g.position.set(x, 0, z);
  scene.add(g);
  return star;
}

function addLamp(scene, x, z, light, mats) {
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 4, 8), mats.iron);
  post.position.set(x, 2, z);
  scene.add(post);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.6, 0.5), mats.lampGlow);
  head.position.set(x, 4.2, z);
  scene.add(head);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.35, 4), mats.iron);
  cap.position.set(x, 4.65, z);
  cap.rotation.y = Math.PI / 4;
  scene.add(cap);
  // stuha jako na cukrové hůlce
  const ribbon = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.04, 6, 12), mats.red);
  ribbon.position.set(x, 3.4, z);
  ribbon.rotation.x = Math.PI / 2;
  scene.add(ribbon);
  if (light) {
    const l = new THREE.PointLight(0xffc070, 30, 20, 1.6);
    l.position.set(x, 3.9, z);
    scene.add(l);
  }
}

function addSnowman(scene, x, z, rot, mats) {
  const g = new THREE.Group();
  const s1 = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 10), mats.snowBright);
  s1.position.y = 0.5;
  const s2 = new THREE.Mesh(new THREE.SphereGeometry(0.4, 14, 10), mats.snowBright);
  s2.position.y = 1.18;
  const s3 = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 10), mats.snowBright);
  s3.position.y = 1.68;
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.3, 8), mats.carrot);
  nose.rotation.x = -Math.PI / 2;
  nose.position.set(0, 1.68, -0.38);
  const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.3, 12), mats.black);
  hat.position.y = 2.0;
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.04, 12), mats.black);
  brim.position.y = 1.86;
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.07, 6, 14), mats.red);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 1.45;
  for (const sx of [-0.1, 0.1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 4), mats.black);
    eye.position.set(sx, 1.76, -0.25);
    g.add(eye);
  }
  g.add(s1, s2, s3, nose, hat, brim, scarf);
  g.position.set(x, 0, z);
  g.rotation.y = rot;
  scene.add(g);
}

// ------------------------------------------------------------------ celá scéna
export function buildWorld(scene) {
  scene.background = new THREE.Color(SKY);
  scene.fog = new THREE.Fog(SKY, 35, 150);
  DOT_TEX.tex = dotTexture();

  const mats = {
    snow: new THREE.MeshLambertMaterial({ color: 0xf2f7ff }),
    snowBright: new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x1a2030 }),
    roof: new THREE.MeshLambertMaterial({ color: 0x7a2420 }),
    brick: new THREE.MeshLambertMaterial({ color: 0x8a3a2a }),
    pine: new THREE.MeshLambertMaterial({ color: 0x1d6b3a }),
    trunk: new THREE.MeshLambertMaterial({ color: 0x5a3a1e }),
    star: new THREE.MeshBasicMaterial({ color: 0xffe066 }),
    iron: new THREE.MeshLambertMaterial({ color: 0x222831 }),
    lampGlow: new THREE.MeshBasicMaterial({ color: 0xffd890 }),
    red: new THREE.MeshLambertMaterial({ color: 0xc8102e }),
    carrot: new THREE.MeshLambertMaterial({ color: 0xff7a1a }),
    black: new THREE.MeshLambertMaterial({ color: 0x111111 }),
    snowWall: new THREE.MeshLambertMaterial({ color: 0xe6eefc }),
  };

  // světla
  scene.add(new THREE.HemisphereLight(0xa8c0ff, 0x4a5070, 1.6));
  const moon = new THREE.DirectionalLight(0xc8d8ff, 1.3);
  moon.position.set(-60, 90, -40);
  scene.add(moon);
  scene.add(new THREE.AmbientLight(0x404a70, 0.6));

  // zem
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(WORLD.half * 2, WORLD.half * 2), new THREE.MeshLambertMaterial({ map: snowTexture() }));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);
  const outer = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshLambertMaterial({ color: 0xdfe8f8 }));
  outer.rotation.x = -Math.PI / 2;
  outer.position.y = -0.02;
  scene.add(outer);

  const bulbs = new Bulbs();
  const ornaments = [];
  const fenceMat = new THREE.MeshLambertMaterial({ map: fenceTexture() });
  const giftMats = new Map();

  for (const b of BOXES) {
    if (!b.v) continue;
    const w = b.max[0] - b.min[0], h = b.max[1] - b.min[1], d = b.max[2] - b.min[2];
    const cx = (b.min[0] + b.max[0]) / 2, cy = (b.min[1] + b.max[1]) / 2, cz = (b.min[2] + b.max[2]) / 2;
    if (b.k === 'house') { addHouse(scene, b, bulbs, mats); continue; }
    if (b.k === 'hall') { addHall(scene, b, mats, bulbs); continue; }
    let mat;
    if (b.k === 'fence') mat = [fenceMat, fenceMat, mats.snow, mats.snow, fenceMat, fenceMat];
    else if (b.k === 'snowwall') mat = mats.snowWall;
    else if (b.k === 'gift') {
      if (!giftMats.has(b.color)) giftMats.set(b.color, new THREE.MeshLambertMaterial({ map: giftTexture(b.color) }));
      mat = giftMats.get(b.color);
    } else mat = mats.snowWall;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(cx, cy, cz);
    scene.add(m);
    if (b.k === 'gift') {
      const bow = new THREE.Mesh(new THREE.TorusGeometry(0.14 * w, 0.05 * w, 6, 12), new THREE.MeshLambertMaterial({ color: b.color === '#e6b422' ? 0xc8102e : 0xffd36b }));
      bow.position.set(cx, b.max[1] + 0.05, cz);
      bow.rotation.y = Math.PI / 4;
      scene.add(bow);
    }
    if (b.k === 'fence') {
      // světýlka po plotě
      const len = Math.max(w, d);
      const n = Math.round(len / 2.5);
      for (let i = 0; i <= n; i++) {
        const t = -len / 2 + (len * i) / n;
        const inward = 1.05;
        if (w > d) bulbs.add(cx + t, h - 0.3 + Math.sin(i) * 0.1, cz + (cz < 0 ? inward : -inward));
        else bulbs.add(cx + (cx < 0 ? inward : -inward), h - 0.3 + Math.sin(i) * 0.1, cz + t);
      }
    }
  }

  const stars = [];
  for (const d of DECOR) {
    if (d.k === 'tree') stars.push(addTree(scene, d.x, d.z, d.s, mats, bulbs, ornaments));
    else if (d.k === 'lamp') addLamp(scene, d.x, d.z, d.light, mats);
    else if (d.k === 'snowman') addSnowman(scene, d.x, d.z, d.rot, mats);
  }

  // vánoční ozdoby na stromech (instancované koule)
  if (ornaments.length) {
    const om = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x222222 }), ornaments.length);
    const colors = [0xc8102e, 0xffd36b, 0x2f7dd2, 0xdddddd, 0x9b3fd2].map((c) => new THREE.Color(c));
    const mtx = new THREE.Matrix4();
    ornaments.forEach((p, i) => { mtx.makeTranslation(p[0], p[1], p[2]); om.setMatrixAt(i, mtx); om.setColorAt(i, colors[i % colors.length]); });
    scene.add(om);
  }

  // stromy za plotem (les)
  const forestGeo = new THREE.ConeGeometry(2.5, 9, 7);
  const forestCount = 160;
  const forest = new THREE.InstancedMesh(forestGeo, new THREE.MeshLambertMaterial({ color: 0x163f2a }), forestCount);
  const mtx = new THREE.Matrix4();
  for (let i = 0; i < forestCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = WORLD.half + 6 + Math.random() * 45;
    const s = 0.7 + Math.random() * 0.9;
    mtx.compose(new THREE.Vector3(Math.cos(a) * r, 4.5 * s, Math.sin(a) * r), new THREE.Quaternion(), new THREE.Vector3(s, s, s));
    forest.setMatrixAt(i, mtx);
  }
  scene.add(forest);

  // označení stanovišť A a B
  for (const [name, s] of Object.entries(SITES)) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(s.r - 0.35, s.r, 48), new THREE.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(s.x, 0.03, s.z);
    scene.add(ring);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: letterTexture(name, '#ffd36b'), depthTest: true }));
    sp.scale.set(2.2, 2.2, 1);
    sp.position.set(s.x, 9.5, s.z);
    scene.add(sp);
  }

  bulbs.build(scene);

  // obloha: hvězdy a měsíc
  const starGeo = new THREE.BufferGeometry();
  const sp = [];
  for (let i = 0; i < 1500; i++) {
    const th = Math.random() * Math.PI * 2;
    const ph = Math.random() * Math.PI * 0.45;
    const r = 380;
    sp.push(Math.cos(th) * Math.sin(ph) * r, Math.cos(ph) * r * 0.7 + 20, Math.sin(th) * Math.sin(ph) * r);
  }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false })));
  const moonMesh = new THREE.Mesh(new THREE.SphereGeometry(14, 24, 16), new THREE.MeshBasicMaterial({ color: 0xfff6d8, fog: false }));
  moonMesh.position.set(-160, 150, -260);
  scene.add(moonMesh);

  // padající sníh
  const SNOW_N = 3500;
  const snowGeo = new THREE.BufferGeometry();
  const pos = new Float32Array(SNOW_N * 3);
  const speeds = new Float32Array(SNOW_N);
  for (let i = 0; i < SNOW_N; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 90;
    pos[i * 3 + 1] = Math.random() * 35;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 90;
    speeds[i] = 0.8 + Math.random() * 1.4;
  }
  snowGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.16, map: DOT_TEX.tex, transparent: true, depthWrite: false, opacity: 0.9 }));
  snow.frustumCulled = false;
  scene.add(snow);

  return {
    update(dt, time, cam) {
      bulbs.update(time);
      for (const st of stars) st.rotation.y += dt * 1.2;
      const a = snowGeo.attributes.position.array;
      for (let i = 0; i < SNOW_N; i++) {
        const k = i * 3;
        a[k + 1] -= speeds[i] * dt;
        a[k] += Math.sin(time * 0.7 + i) * 0.3 * dt;
        if (a[k + 1] < 0) a[k + 1] += 35;
        // drž sníh kolem kamery
        let dx = a[k] - cam.x;
        if (dx > 45) a[k] -= 90; else if (dx < -45) a[k] += 90;
        let dz = a[k + 2] - cam.z;
        if (dz > 45) a[k + 2] -= 90; else if (dz < -45) a[k + 2] += 90;
      }
      snowGeo.attributes.position.needsUpdate = true;
    },
  };
}

// ------------------------------------------------------------------ zbraně
const WMAT = {};
function wm(color, extra = {}) {
  const key = color + JSON.stringify(extra);
  if (!WMAT[key]) WMAT[key] = new THREE.MeshLambertMaterial({ color, ...extra });
  return WMAT[key];
}
let caneTex = null;
function caneMat() {
  if (!caneTex) {
    caneTex = canvasTex(64, 64, (g) => {
      g.fillStyle = '#fff'; g.fillRect(0, 0, 64, 64);
      g.fillStyle = '#d0102a';
      for (let i = -64; i < 128; i += 22) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 10, 0); g.lineTo(i + 74, 64); g.lineTo(i + 64, 64); g.fill(); }
    });
    caneTex.wrapS = caneTex.wrapT = THREE.RepeatWrapping;
    caneTex.repeat.set(1, 4);
  }
  return new THREE.MeshLambertMaterial({ map: caneTex });
}

function boxM(w, h, d, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}

// Model zbraně míří hlavní do -z. Vrací { group, muzzle } (muzzle = Object3D na ústí).
export function makeWeaponModel(key) {
  const g = new THREE.Group();
  const muzzle = new THREE.Object3D();
  switch (key) {
    case 'knife': {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.45, 8), caneMat());
      shaft.rotation.x = Math.PI / 2;
      shaft.position.z = -0.15;
      const hook = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.025, 8, 12, Math.PI), caneMat());
      hook.position.set(0, 0.07, 0.07);
      hook.rotation.y = Math.PI / 2;
      g.add(shaft, hook);
      muzzle.position.set(0, 0, -0.4);
      break;
    }
    case 'pistol':
      g.add(boxM(0.06, 0.08, 0.26, wm(0xd4a52a), 0, 0.02, -0.08));
      g.add(boxM(0.05, 0.13, 0.06, wm(0x5a2e14), 0, -0.07, 0.02));
      g.add(new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), wm(0xffe680)).translateZ(-0.22).translateY(0.02));
      muzzle.position.set(0, 0.02, -0.23);
      break;
    case 'magnum':
      g.add(boxM(0.07, 0.1, 0.34, wm(0x8a5a2b), 0, 0.03, -0.1));
      g.add(boxM(0.06, 0.14, 0.07, wm(0x3a1f0c), 0, -0.08, 0.04));
      // parohy
      g.add(boxM(0.02, 0.08, 0.02, wm(0xe8d8b0), 0.02, 0.11, 0.02), boxM(0.02, 0.08, 0.02, wm(0xe8d8b0), -0.02, 0.11, 0.02));
      muzzle.position.set(0, 0.03, -0.28);
      break;
    case 'smg':
      g.add(boxM(0.08, 0.1, 0.42, wm(0x1f8a45), 0, 0.02, -0.12));
      g.add(boxM(0.05, 0.16, 0.06, wm(0xc8102e), 0, -0.1, -0.12));
      g.add(boxM(0.05, 0.12, 0.06, wm(0x222222), 0, -0.07, 0.04));
      g.add(boxM(0.03, 0.03, 0.1, wm(0x333333), 0, 0.03, -0.37));
      muzzle.position.set(0, 0.03, -0.43);
      break;
    case 'shotgun':
      g.add(boxM(0.09, 0.09, 0.62, wm(0xa0642a), 0, 0.02, -0.2));
      g.add(boxM(0.07, 0.07, 0.2, wm(0xf2e6d0), 0, -0.04, -0.3)); // poleva
      g.add(boxM(0.07, 0.13, 0.18, wm(0x7a4a1c), 0, -0.04, 0.12));
      for (let i = 0; i < 3; i++) g.add(boxM(0.095, 0.02, 0.02, wm(0xd0102a), 0, 0.065, -0.4 + i * 0.12));
      muzzle.position.set(0, 0.02, -0.52);
      break;
    case 'rifle':
      g.add(boxM(0.08, 0.1, 0.7, wm(0x9fd8ff, { emissive: 0x16324a }), 0, 0.02, -0.22));
      g.add(boxM(0.05, 0.15, 0.07, wm(0x2a3a55), 0, -0.1, -0.12));
      g.add(boxM(0.06, 0.12, 0.2, wm(0xe8f4ff), 0, -0.02, 0.18));
      g.add(boxM(0.025, 0.025, 0.14, wm(0x335577), 0, 0.03, -0.62));
      muzzle.position.set(0, 0.03, -0.7);
      break;
    case 'sniper':
      g.add(boxM(0.08, 0.1, 0.95, wm(0xf4f8ff), 0, 0.02, -0.3));
      g.add(boxM(0.03, 0.03, 0.25, wm(0x445566), 0, 0.03, -0.85));
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.3, 10), wm(0x1a1a1a)).rotateX(Math.PI / 2).translateY(-0.12).translateZ(-0.1));
      g.add(boxM(0.06, 0.14, 0.25, wm(0x5a7a9a), 0, -0.03, 0.22));
      muzzle.position.set(0, 0.03, -0.98);
      break;
    case 'grenade': {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), wm(0xc8102e, { emissive: 0x220000 }));
      const capM = boxM(0.04, 0.04, 0.04, wm(0xd4a52a), 0, 0.085, 0);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.006, 6, 10), wm(0xd4a52a));
      ring.position.y = 0.115;
      g.add(ball, capM, ring);
      muzzle.position.set(0, 0, -0.1);
      break;
    }
    case 'bomb':
      g.add(boxM(0.22, 0.16, 0.14, wm(0x1a1a1a)));
      g.add(boxM(0.05, 0.03, 0.03, wm(0xff2020, { emissive: 0xff0000 }), 0.05, 0.09, 0));
      g.add(boxM(0.2, 0.02, 0.15, wm(0xc8102e), 0, 0, 0));
      break;
    default:
      g.add(boxM(0.06, 0.08, 0.3, wm(0x888888)));
  }
  g.add(muzzle);
  return { group: g, muzzle };
}

// ------------------------------------------------------------------ postavy
const SKIN = 0xf1c7a3;
export function makePlayerModel(team) {
  const root = new THREE.Group();
  const body = new THREE.Group(); // škáluje se při podřepu
  root.add(body);
  const elf = team === 'E';
  const cMain = elf ? 0x1f9d55 : 0x3a2a22;
  const cSec = elf ? 0xc8102e : 0x1a1010;
  const mMain = new THREE.MeshLambertMaterial({ color: cMain });
  const mSec = new THREE.MeshLambertMaterial({ color: cSec });
  const mSkin = new THREE.MeshLambertMaterial({ color: elf ? SKIN : 0x5a1c14 });
  const mWhite = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const mBelt = new THREE.MeshLambertMaterial({ color: 0x111111 });
  const mGold = new THREE.MeshLambertMaterial({ color: 0xffd36b });

  // nohy
  const legL = boxM(0.2, 0.75, 0.24, elf ? mSec : mMain, -0.13, 0.375, 0);
  const legR = boxM(0.2, 0.75, 0.24, elf ? mSec : mMain, 0.13, 0.375, 0);
  body.add(legL, legR);
  const bootMat = new THREE.MeshLambertMaterial({ color: elf ? 0x5a2e14 : 0x111111 });
  body.add(boxM(0.22, 0.14, 0.32, bootMat, -0.13, 0.07, -0.04), boxM(0.22, 0.14, 0.32, bootMat, 0.13, 0.07, -0.04));
  // trup
  body.add(boxM(0.6, 0.65, 0.36, mMain, 0, 1.08, 0));
  body.add(boxM(0.62, 0.08, 0.38, mBelt, 0, 0.82, 0));
  body.add(boxM(0.1, 0.08, 0.02, mGold, 0, 0.82, -0.2));
  if (elf) {
    body.add(boxM(0.64, 0.1, 0.4, mWhite, 0, 0.76, 0)); // lem
  } else {
    // srst
    for (let i = 0; i < 6; i++) body.add(boxM(0.12, 0.2, 0.06, new THREE.MeshLambertMaterial({ color: 0x241812 }), -0.25 + i * 0.1, 0.7, -0.17));
  }
  // hlava
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 14, 12), mSkin);
  head.position.y = 1.6;
  body.add(head);
  const eyeMat = new THREE.MeshBasicMaterial({ color: elf ? 0x111111 : 0xffdd00 });
  for (const sx of [-0.09, 0.09]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 4), eyeMat);
    e.position.set(sx, 1.65, -0.22);
    body.add(e);
  }
  if (elf) {
    // čepice s bambulí
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.6, 12), mSec);
    hat.position.set(0, 1.98, 0.06);
    hat.rotation.x = 0.35;
    body.add(hat);
    const brim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.05, 6, 16), mWhite);
    brim.rotation.x = Math.PI / 2;
    brim.position.y = 1.76;
    body.add(brim);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), mWhite);
    pom.position.set(0, 2.2, 0.2);
    body.add(pom);
    // špičaté uši
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.22, 6), mSkin);
      ear.position.set(s * 0.27, 1.65, 0);
      ear.rotation.z = -s * 1.2;
      body.add(ear);
    }
  } else {
    // rohy a jazyk
    const hornMat = new THREE.MeshLambertMaterial({ color: 0xe8dcc0 });
    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.45, 8), hornMat);
      horn.position.set(s * 0.17, 1.92, 0.02);
      horn.rotation.z = -s * 0.5;
      horn.rotation.x = 0.2;
      body.add(horn);
    }
    const tongue = boxM(0.08, 0.02, 0.14, new THREE.MeshLambertMaterial({ color: 0xd04060 }), 0, 1.5, -0.25);
    tongue.rotation.x = 0.6;
    body.add(tongue);
    // řetěz s rolničkou
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), mGold);
    bell.position.set(0, 1.28, -0.21);
    body.add(bell);
  }
  // ruce + zbraň (otáčí se podle sklonu pohledu)
  const arms = new THREE.Group();
  arms.position.y = 1.32;
  body.add(arms);
  const armMat = elf ? mMain : new THREE.MeshLambertMaterial({ color: 0x2a1c16 });
  arms.add(boxM(0.14, 0.14, 0.5, armMat, -0.24, 0, -0.2), boxM(0.14, 0.14, 0.5, armMat, 0.2, 0, -0.22));
  const gunHolder = new THREE.Group();
  gunHolder.position.set(0.05, 0.02, -0.5);
  arms.add(gunHolder);

  // bomba na zádech
  const bomb = makeWeaponModel('bomb').group;
  bomb.position.set(0, 1.1, 0.26);
  bomb.scale.setScalar(1.4);
  bomb.visible = false;
  body.add(bomb);

  let currentWeapon = null;
  return {
    root, body, arms, legL, legR, bomb,
    setWeapon(key) {
      if (key === currentWeapon) return;
      currentWeapon = key;
      gunHolder.clear();
      const w = makeWeaponModel(key);
      w.group.scale.setScalar(1.6);
      gunHolder.add(w.group);
      this.muzzle = w.muzzle;
    },
    muzzle: null,
  };
}

export function makeNameTag(text, color) {
  const tex = canvasTex(256, 64, (g) => {
    g.font = 'bold 30px sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 5; g.strokeStyle = 'rgba(0,0,0,0.85)';
    g.strokeText(text, 128, 32);
    g.fillStyle = color; g.fillText(text, 128, 32);
  });
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sp.scale.set(1.6, 0.4, 1);
  sp.renderOrder = 10;
  return sp;
}
