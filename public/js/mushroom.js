// Výbuch uhelné bomby jako atomový hřib – jen vzhled a zvuk v prohlížeči (poškození počítá server).
// Fáze: oslnivý záblesk → ohnivá koule stoupá a táhne za sebou sloup → klobouk se valí (toroidní vír),
// po zemi se žene rázová vlna a prstenec prachu, kolem sloupu se na chvíli objeví kondenzační prstenec,
// žár chladne do uhelně černého kouře a padají žhavé uhlíky. Celý efekt trvá asi 15 s.
//
// Všechny obláčky jedné vrstvy se kreslí jedním voláním (instancované čtverce otočené ke kameře),
// takže efekt zvládne i telefon. Počet světel ve scéně se nemění (světlo existuje stále, jen svítí/nesvítí).
import * as THREE from 'three';

const DUR = 15;          // s – celková délka
const H = 30;            // m – výška klobouku nad místem výbuchu
const RISE = 1.7;        // s – časová konstanta stoupání
const SHOCK_SPEED = 70;  // m/s – rychlost rázové vlny po zemi (pro otřes kamery)

// měkká „chuchvalcovitá“ textura obláčku (několik rozmazaných skvrn)
function puffTexture() {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 22; i++) {
    const a = rnd() * Math.PI * 2, r = rnd() * S * 0.22;
    const x = S / 2 + Math.cos(a) * r, y = S / 2 + Math.sin(a) * r;
    const rad = S * (0.16 + rnd() * 0.2);
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    const v = 0.55 + rnd() * 0.45;
    gr.addColorStop(0, `rgba(${Math.round(255 * v)},${Math.round(255 * v)},${Math.round(255 * v)},0.55)`);
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, S, S);
  }
  // okraj do ztracena (žádné hrany čtverce)
  const img = g.getImageData(0, 0, S, S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const d = Math.hypot(x - S / 2 + 0.5, y - S / 2 + 0.5) / (S / 2);
      const k = Math.max(0, Math.min(1, (1 - d) * 2.2));
      img.data[(y * S + x) * 4 + 3] *= k;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const VERT = /* glsl */`
  attribute vec3 iPos;
  attribute vec4 iCol;
  attribute float iSize;
  attribute float iRot;
  varying vec2 vUv;
  varying vec4 vCol;
  void main() {
    vUv = uv;
    vCol = iCol;
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    float c = cos(iRot), s = sin(iRot);
    vec2 p = vec2(c * position.x - s * position.y, s * position.x + c * position.y) * iSize;
    vec3 w = iPos + right * p.x + up * p.y;
    gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
  }
`;
const FRAG = /* glsl */`
  uniform sampler2D map;
  uniform float uBoost;
  varying vec2 vUv;
  varying vec4 vCol;
  void main() {
    vec4 t = texture2D(map, vUv);
    float a = t.a * vCol.a;
    if (a < 0.004) discard;
    // barvy jsou zadané v sRGB → do lineárního prostoru jako zbytek scény;
    // tone mapping a převod do sRGB pak udělá renderer (nebo OutputPass při záři)
    vec3 c = pow(vCol.rgb * (0.55 + 0.45 * t.r), vec3(2.2)) * uBoost;
    gl_FragColor = vec4(c, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// vrstva instancovaných obláčků (jedno volání kreslení)
function makeLayer(max, tex, additive) {
  const geo = new THREE.InstancedBufferGeometry();
  const plane = new THREE.PlaneGeometry(1, 1);
  geo.index = plane.index;
  geo.setAttribute('position', plane.getAttribute('position'));
  geo.setAttribute('uv', plane.getAttribute('uv'));
  const pos = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
  const col = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
  const size = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
  const rot = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
  for (const a of [pos, col, size, rot]) a.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('iPos', pos);
  geo.setAttribute('iCol', col);
  geo.setAttribute('iSize', size);
  geo.setAttribute('iRot', rot);
  geo.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: tex }, uBoost: { value: additive ? 1.6 : 1.0 } },
    vertexShader: VERT, fragmentShader: FRAG,
    transparent: true, depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = additive ? 12 : 11;
  mesh.visible = false;
  return { mesh, geo, pos, col, size, rot, max, n: 0 };
}

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

// barva žáru podle „teploty“ 0–1 (bílá → žlutá → oranžová → tmavě rudá)
function fireColor(h, out) {
  if (h > 0.75) { const t = (h - 0.75) / 0.25; out[0] = 1; out[1] = lerp(0.82, 1, t); out[2] = lerp(0.45, 0.9, t); }
  else if (h > 0.4) { const t = (h - 0.4) / 0.35; out[0] = 1; out[1] = lerp(0.42, 0.82, t); out[2] = lerp(0.08, 0.45, t); }
  else { const t = h / 0.4; out[0] = lerp(0.35, 1, t); out[1] = lerp(0.05, 0.42, t); out[2] = lerp(0.02, 0.08, t); }
  return out;
}

export function createMushroomFx(scene, opts = {}) {
  const tex = puffTexture();
  const low = !!opts.low;
  const smoke = makeLayer(low ? 200 : 380, tex, false);
  const fire = makeLayer(low ? 120 : 220, tex, true);
  scene.add(smoke.mesh, fire.mesh);

  // rázová vlna po zemi
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 96), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.visible = false;
  ring.renderOrder = 10;
  scene.add(ring);
  // stálé světlo (jen mění intenzitu)
  const light = new THREE.PointLight(0xffa050, 0, 160, 1.15);
  scene.add(light);

  // záblesk přes obrazovku
  const flashEl = document.createElement('div');
  flashEl.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:40;opacity:0;' +
    'background:radial-gradient(circle at 50% 45%, rgba(255,252,235,1) 0%, rgba(255,214,140,.95) 35%, rgba(255,140,60,.75) 70%, rgba(120,40,10,.6) 100%);';
  document.body.appendChild(flashEl);

  let blast = null; // aktivní výbuch
  const tmp = [0, 0, 0];

  function start(p, cam) {
    const [x, y, z] = p;
    const rnd = Math.random;
    const parts = [];
    // klobouk: částice na toru (θ kolem svislé osy, φ kolem trubice) + kopule nahoře
    const capN = low ? 110 : 200;
    for (let i = 0; i < capN; i++) {
      const dome = i % 4 === 0;
      parts.push({ k: dome ? 'dome' : 'cap', th: rnd() * Math.PI * 2, ph: rnd() * Math.PI * 2, rr: 0.75 + rnd() * 0.35, s: 0.8 + rnd() * 0.5, rot: rnd() * 6, spin: (rnd() - 0.5) * 0.4, sh: rnd() });
    }
    // sloup
    const stemN = low ? 45 : 90;
    for (let i = 0; i < stemN; i++) parts.push({ k: 'stem', u: rnd(), th: rnd() * Math.PI * 2, rr: rnd(), s: 0.8 + rnd() * 0.5, rot: rnd() * 6, spin: (rnd() - 0.5) * 0.5, sh: rnd() });
    // prachový prstenec u země
    const skirtN = low ? 40 : 80;
    for (let i = 0; i < skirtN; i++) parts.push({ k: 'skirt', th: rnd() * Math.PI * 2, rr: 0.7 + rnd() * 0.45, hh: rnd(), s: 0.7 + rnd() * 0.6, rot: rnd() * 6, spin: (rnd() - 0.5) * 0.6, sh: rnd() });
    // kondenzační prstenec (bílý, krátce)
    const condN = low ? 0 : 36;
    for (let i = 0; i < condN; i++) parts.push({ k: 'cond', th: (i / condN) * Math.PI * 2 + rnd() * 0.15, rr: 0.92 + rnd() * 0.16, s: 0.8 + rnd() * 0.4, rot: rnd() * 6, spin: 0.2, sh: rnd() });
    // oheň: ohnivá koule + žhavý spodek sloupu
    const fireN = low ? 70 : 130;
    for (let i = 0; i < fireN; i++) {
      const a = rnd() * Math.PI * 2, b = Math.acos(2 * rnd() - 1), r = Math.cbrt(rnd());
      parts.push({ k: i % 5 === 0 ? 'fstem' : 'fball', u: rnd(), dx: Math.sin(b) * Math.cos(a) * r, dy: Math.cos(b) * r, dz: Math.sin(b) * Math.sin(a) * r, s: 0.7 + rnd() * 0.6, rot: rnd() * 6, spin: (rnd() - 0.5) * 1.2, heat: 0.7 + rnd() * 0.3 });
    }
    // žhavé uhlíky
    const emberN = low ? 40 : 80;
    for (let i = 0; i < emberN; i++) {
      const a = rnd() * Math.PI * 2, sp = 8 + rnd() * 22;
      parts.push({ k: 'ember', px: x, py: y + 1, pz: z, vx: Math.cos(a) * sp * 0.6, vy: 10 + rnd() * 26, vz: Math.sin(a) * sp * 0.6, life: 2.5 + rnd() * 3.5, s: 0.35 + rnd() * 0.45, rot: 0, spin: 0 });
    }
    blast = { x, y, z, t: 0, parts };
    smoke.mesh.visible = fire.mesh.visible = ring.visible = true;
    // záblesk podle vzdálenosti a toho, jestli se hráč dívá tím směrem
    if (cam) {
      const dx = x - cam.position.x, dy = y + 4 - cam.position.y, dz = z - cam.position.z;
      const d = Math.hypot(dx, dy, dz) || 1;
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
      const facing = clamp01((fwd.x * dx + fwd.y * dy + fwd.z * dz) / d * 0.7 + 0.45);
      const k = clamp01(1.15 - d / 140) * facing;
      if (k > 0.02) {
        flashEl.style.transition = 'none';
        flashEl.style.opacity = (0.95 * k).toFixed(3);
        void flashEl.offsetWidth; // reflow → přechod začne z plné hodnoty
        flashEl.style.transition = `opacity ${(0.9 + 1.6 * k).toFixed(2)}s ease-out`;
        flashEl.style.opacity = '0';
      }
    }
  }

  function clear() {
    blast = null;
    smoke.mesh.visible = fire.mesh.visible = ring.visible = false;
    smoke.geo.instanceCount = fire.geo.instanceCount = 0;
    light.intensity = 0;
    flashEl.style.transition = 'none';
    flashEl.style.opacity = '0';
  }

  function put(L, x, y, z, size, r, g, b, a, rot) {
    if (L.n >= L.max || a <= 0.003 || size <= 0.01) return;
    const i = L.n++;
    L.pos.array[i * 3] = x; L.pos.array[i * 3 + 1] = y; L.pos.array[i * 3 + 2] = z;
    L.col.array[i * 4] = r; L.col.array[i * 4 + 1] = g; L.col.array[i * 4 + 2] = b; L.col.array[i * 4 + 3] = a;
    L.size.array[i] = size;
    L.rot.array[i] = rot;
  }

  // vrací sílu otřesu kamery (0–1)
  function update(dt, cam) {
    if (!blast) return 0;
    const B = blast;
    B.t += dt;
    const t = B.t;
    if (t > DUR) { clear(); return 0; }
    smoke.n = fire.n = 0;

    const capY = B.y + 2 + H * (1 - Math.exp(-t / RISE));           // střed klobouku
    const R = 3 + 10 * (1 - Math.exp(-t / 2.2));                      // poloměr toru
    const r = R * 0.55;                                               // poloměr trubice
    const heat = 1 - smooth(0.4, 6.5, t);                             // 1 = rozžhavené, 0 = vychladlé
    const fadeOut = 1 - smooth(DUR - 4.5, DUR, t);
    const fadeIn = smooth(0, 0.35, t);
    const roll = t * 0.75;                                            // valení klobouku
    const stemTop = capY - r * 0.6;
    const stemR = 1.6 + 2.2 * smooth(0, 3, t);
    // barva kouře: uhelně černá, nahoře nasvícená, zespodu dlouho žhne
    const soot = [0.16, 0.14, 0.13], lit = [0.42, 0.37, 0.33];

    for (const p of B.parts) {
      p.rot += p.spin * dt;
      if (p.k === 'cap' || p.k === 'dome') {
        let x, y, z;
        if (p.k === 'cap') {
          const ph = p.ph + roll;
          const rad = R + r * Math.cos(ph) * p.rr;
          x = B.x + Math.cos(p.th) * rad; z = B.z + Math.sin(p.th) * rad;
          y = capY + Math.sin(ph) * r * 0.75 * p.rr;
        } else {
          const rad = R * 0.9 * Math.sqrt(p.sh);
          x = B.x + Math.cos(p.th) * rad; z = B.z + Math.sin(p.th) * rad;
          y = capY + r * (0.55 + 0.35 * (1 - p.sh));
        }
        const below = clamp01((capY - y) / r * 0.8 + 0.4);           // spodek klobouku žhne déle
        const h = clamp01(heat * (0.75 + below * 0.6) - p.sh * 0.15);
        fireColor(h, tmp);
        const top = clamp01((y - capY) / r * 0.5 + 0.5);
        const sr = lerp(soot[0], lit[0], top), sg = lerp(soot[1], lit[1], top), sb = lerp(soot[2], lit[2], top);
        const fm = smooth(0.25, 0.9, h);
        put(smoke, x, y, z, (r * 1.15 + 1.5) * p.s,
          lerp(sr, tmp[0], fm), lerp(sg, tmp[1], fm), lerp(sb, tmp[2], fm), 0.85 * fadeIn * fadeOut, p.rot);
      } else if (p.k === 'stem') {
        const u = (p.u + t * 0.07) % 1;                               // kouř proudí sloupem vzhůru
        const y = B.y + 0.5 + (stemTop - B.y - 0.5) * u;
        const widen = 1 + 1.8 * Math.pow(1 - u, 3) + 0.6 * Math.pow(u, 4);
        const rad = stemR * widen * (0.35 + 0.65 * p.rr);
        const th = p.th + t * 0.35;
        const h = clamp01(heat * (1.05 - u * 0.5) - p.sh * 0.2);
        fireColor(h, tmp);
        const fm = smooth(0.3, 0.95, h);
        const grow = smooth(0, 0.6, (stemTop - B.y) * u / 4 + t * 2);
        put(smoke, B.x + Math.cos(th) * rad, y, B.z + Math.sin(th) * rad, (stemR * 1.5 + 1) * p.s * grow,
          lerp(0.2, tmp[0], fm), lerp(0.17, tmp[1], fm), lerp(0.15, tmp[2], fm), 0.8 * fadeIn * fadeOut, p.rot);
      } else if (p.k === 'skirt') {
        const rad = (5 + 26 * (1 - Math.exp(-t / 1.3))) * p.rr;
        const th = p.th + t * 0.05;
        const y = B.y + 0.6 + p.hh * (1.5 + 2.5 * smooth(0, 4, t));
        const a = 0.6 * smooth(0.05, 0.5, t) * (1 - smooth(5, 11, t));
        put(smoke, B.x + Math.cos(th) * rad, y, B.z + Math.sin(th) * rad, (3.5 + 4 * smooth(0, 3, t)) * p.s,
          0.33, 0.3, 0.28, a, p.rot);
      } else if (p.k === 'cond') {
        const rad = (4 + 16 * smooth(0.5, 2.6, t)) * p.rr;
        const y = B.y + (capY - B.y) * 0.52;
        const a = 0.55 * smooth(0.5, 0.9, t) * (1 - smooth(1.8, 3.2, t));
        put(smoke, B.x + Math.cos(p.th) * rad, y, B.z + Math.sin(p.th) * rad, 3 * p.s, 0.92, 0.94, 0.98, a, p.rot);
      } else if (p.k === 'fball') {
        // ohnivá koule stoupá s kloboukem a mění se v něj
        const rad = Math.max(2.5, R * 0.95);
        const x = B.x + p.dx * rad, y = capY + p.dy * rad * 0.8, z = B.z + p.dz * rad;
        const h = clamp01(p.heat * (1 - smooth(0.2, 4.5, t)) + 0.15 * (1 - smooth(4, 7, t)));
        fireColor(h, tmp);
        const a = smooth(0, 0.08, t) * (1 - smooth(2.5, 6.5, t)) * 0.6;
        put(fire, x, y, z, (rad * 0.6 + 1.5) * p.s * (0.6 + 0.4 * h), tmp[0], tmp[1], tmp[2], a, p.rot);
      } else if (p.k === 'fstem') {
        const u = (p.u + t * 0.3) % 1;
        const y = B.y + 0.5 + (stemTop - B.y) * u * 0.8;
        const rad = stemR * 0.6;
        const h = clamp01(0.95 - u * 0.5 - smooth(0.5, 4, t) * 0.6);
        fireColor(h, tmp);
        const a = (1 - smooth(1.5, 4.5, t)) * 0.8 * smooth(0, 0.1, t);
        put(fire, B.x + p.dx * rad, y, B.z + p.dz * rad, (stemR + 0.8) * p.s, tmp[0], tmp[1], tmp[2], a, p.rot);
      } else if (p.k === 'ember') {
        p.life -= dt;
        if (p.life <= 0) continue;
        p.vy -= 12 * dt;
        p.vx *= Math.exp(-dt * 0.3); p.vz *= Math.exp(-dt * 0.3);
        p.px += p.vx * dt; p.py += p.vy * dt; p.pz += p.vz * dt;
        if (p.py < B.y + 0.1) { p.py = B.y + 0.1; p.vy = 0; p.vx *= 0.5; p.vz *= 0.5; }
        const fl = 0.75 + 0.25 * Math.sin(t * 23 + p.vx);
        put(fire, p.px, p.py, p.pz, p.s, 1, 0.45 * fl, 0.1, clamp01(p.life / 1.5) * fl, 0);
      }
    }
    // první okamžik: oslnivé jádro
    if (t < 0.6) {
      const a = 1 - smooth(0, 0.6, t);
      put(fire, B.x, B.y + 2 + t * 6, B.z, 14 + t * 40, 1, 0.97, 0.85, a, 0);
    }

    // kouř seřadit odzadu dopředu (průhlednost bez artefaktů)
    if (cam && smoke.n > 1) sortLayer(smoke, cam.position);
    for (const L of [smoke, fire]) {
      L.geo.instanceCount = L.n;
      L.pos.needsUpdate = L.col.needsUpdate = L.size.needsUpdate = L.rot.needsUpdate = true;
    }

    // rázová vlna
    const ringR = 2 + SHOCK_SPEED * t;
    ring.position.set(B.x, B.y + 0.25, B.z);
    ring.scale.set(ringR, ringR, ringR);
    ringMat.opacity = 0.75 * (1 - smooth(0, 1.3, t));
    ring.visible = ringMat.opacity > 0.01;

    // světlo
    light.position.set(B.x, capY - r * 0.3, B.z);
    light.intensity = 3500 * Math.exp(-t / 0.3) + 450 * heat * heat;

    // otřes kamery: silný, když přejde rázová vlna, pak doznívá
    if (!cam) return 0;
    const d = Math.hypot(cam.position.x - B.x, cam.position.z - B.z);
    const arrive = d / SHOCK_SPEED;
    if (t < arrive) return 0;
    const strength = clamp01(1.2 - d / 110);
    return strength * Math.exp(-(t - arrive) / 1.1);
  }

  // řazení instancí podle vzdálenosti od kamery (nejvzdálenější první)
  const order = [];
  const scratch = { p: null, c: null, s: null, r: null };
  function sortLayer(L, cp) {
    const n = L.n;
    order.length = n;
    const P = L.pos.array;
    for (let i = 0; i < n; i++) {
      const dx = P[i * 3] - cp.x, dy = P[i * 3 + 1] - cp.y, dz = P[i * 3 + 2] - cp.z;
      order[i] = { i, d: dx * dx + dy * dy + dz * dz };
    }
    order.sort((a, b) => b.d - a.d);
    if (!scratch.p || scratch.p.length < L.max * 3) {
      scratch.p = new Float32Array(L.max * 3); scratch.c = new Float32Array(L.max * 4);
      scratch.s = new Float32Array(L.max); scratch.r = new Float32Array(L.max);
    }
    const C = L.col.array, S = L.size.array, Rr = L.rot.array;
    for (let k = 0; k < n; k++) {
      const i = order[k].i;
      scratch.p[k * 3] = P[i * 3]; scratch.p[k * 3 + 1] = P[i * 3 + 1]; scratch.p[k * 3 + 2] = P[i * 3 + 2];
      scratch.c[k * 4] = C[i * 4]; scratch.c[k * 4 + 1] = C[i * 4 + 1]; scratch.c[k * 4 + 2] = C[i * 4 + 2]; scratch.c[k * 4 + 3] = C[i * 4 + 3];
      scratch.s[k] = S[i]; scratch.r[k] = Rr[i];
    }
    P.set(scratch.p.subarray(0, n * 3));
    C.set(scratch.c.subarray(0, n * 4));
    S.set(scratch.s.subarray(0, n));
    Rr.set(scratch.r.subarray(0, n));
  }

  return { start, update, clear, get active() { return !!blast; } };
}
