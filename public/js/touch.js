// Vánoční střílečka – dotykové ovládání pro telefony a tablety.
// Vykreslí vrstvu s joystickem a tlačítky nad plátnem (pod menu) a hlásí stav hře.

const LOOK_ZONE = 0.4;      // levých 40 % obrazovky = joystick, zbytek = rozhlížení
const DEAD_ZONE = 0.12;
const WALK_LIMIT = 0.5;

function queryForce() {
  try {
    const v = new URLSearchParams(window.location.search).get('touch');
    if (v === '1' || v === 'true') return true;
    if (v === '0' || v === 'false') return false;
  } catch { /* ignore */ }
  return null;
}

export function isTouchDevice() {
  const forced = queryForce();
  if (forced !== null) return forced;
  const hasTouch = (navigator.maxTouchPoints || 0) > 0 || 'ontouchstart' in window;
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  return !!(hasTouch && coarse);
}

// definice tlačítek: id, ikona, popisek, typ (hold = drží stav, tap = akce při stisku, ui = akce po puštění)
const BUTTONS = [
  { id: 'fire', icon: '🔥', label: 'Střelba', kind: 'fire' },
  { id: 'fire2', icon: '🔥', label: 'Střelba', kind: 'fire' },
  { id: 'jump', icon: '⤒', label: 'Skok', kind: 'hold' },
  { id: 'crouch', icon: '⤓', label: 'Podřep', kind: 'toggle' },
  { id: 'reload', icon: '↻', label: 'Přebít', kind: 'tap', handler: 'onReload' },
  { id: 'alt', icon: '🎯', label: 'Zaměřit', kind: 'tap', handler: 'onAlt' },
  { id: 'next', icon: '🔀', label: 'Zbraň', kind: 'tap', handler: 'onNextWeapon' },
  { id: 'nade', icon: '💣', label: 'Granát', kind: 'tap', handler: 'onNade' },
  { id: 'use', icon: '✋', label: 'E', kind: 'hold' },
  { id: 'air', icon: '✈️', label: 'Nálet', kind: 'tap', handler: 'onAir' },
  { id: 'insp', icon: '✨', label: 'Trik', kind: 'tap', handler: 'onInspect' },
  { id: 'buy', icon: '🛒', label: 'Obchod', kind: 'ui', handler: 'onBuy' },
  { id: 'score', icon: '📋', label: 'Skóre', kind: 'score' },
  { id: 'chat', icon: '💬', label: 'Chat', kind: 'ui', handler: 'onChat' },
  { id: 'menu', icon: '☰', label: 'Menu', kind: 'ui', handler: 'onMenu' },
];

export function createTouchControls(container, handlers = {}, options = {}) {
  const forced = queryForce() === true;
  const call = (name, ...args) => {
    const fn = handlers[name];
    if (typeof fn === 'function') {
      try { fn(...args); } catch (err) { console.error(err); }
    }
  };

  const state = {
    moveX: 0, moveY: 0,
    fire: false, jump: false, crouch: false, use: false, walk: false,
  };
  let lookDX = 0, lookDY = 0;
  let visible = true;
  let destroyed = false;

  // ------------------------------------------------------------------ DOM
  const layer = document.createElement('div');
  layer.id = 'tc-layer';
  layer.setAttribute('aria-hidden', 'true');

  const stickHint = document.createElement('div');
  stickHint.className = 'tc-hint tc-hint-move';
  stickHint.innerHTML = '<span>🕹️</span><b>Pohyb</b><small>táhni palcem</small>';
  const lookHint = document.createElement('div');
  lookHint.className = 'tc-hint tc-hint-look';
  lookHint.innerHTML = '<span>👆</span><b>Rozhlížení</b><small>táhni prstem</small>';

  const stickBase = document.createElement('div');
  stickBase.className = 'tc-stick hidden-stick';
  const stickKnob = document.createElement('div');
  stickKnob.className = 'tc-knob';
  stickBase.appendChild(stickKnob);

  layer.append(stickHint, lookHint, stickBase);

  const btn = {};
  for (const def of BUTTONS) {
    const el = document.createElement('div');
    el.className = `tc-btn tc-${def.id}`;
    el.dataset.btn = def.id;
    const ic = document.createElement('span');
    ic.className = 'tc-ic';
    ic.textContent = def.icon;
    const lb = document.createElement('span');
    lb.className = 'tc-lb';
    lb.textContent = def.label;
    el.append(ic, lb);
    layer.appendChild(el);
    btn[def.id] = { def, el, ic, lb, pointers: new Set(), shown: true };
  }
  // tlačítko E má navíc klávesu jako odznak
  btn.use.el.insertBefore(Object.assign(document.createElement('span'), { className: 'tc-key', textContent: 'E' }), btn.use.lb);
  btn.use.lb.textContent = 'Použít';

  const rotate = document.createElement('div');
  rotate.id = 'tc-rotate';
  rotate.innerHTML = '<div class="tc-rot-ic">📱</div><div class="tc-rot-t">Otoč zařízení na šířku</div><div class="tc-rot-s">Vánoční střílečka se hraje naležato 🎄</div>';

  container.appendChild(layer);
  container.appendChild(rotate);

  // ------------------------------------------------------------------ vlastní rozložení
  // layout = { pos: { id: [x, y] } (střed tlačítka jako podíl šířky/výšky obrazovky), size: 0.7–1.4 }
  let layout = sanitizeLayout(options.layout);
  let editing = false, onEditDone = null;
  const editBar = document.createElement('div');
  editBar.id = 'tc-edit-bar';
  editBar.className = 'hidden';
  editBar.innerHTML = '<div class="tc-eb-t">✋ Přetáhni tlačítka, kam ti vyhovují</div>'
    + '<label class="tc-eb-size">Velikost <input type="range" min="70" max="140" step="5"><b></b></label>'
    + '<button type="button" class="tc-eb-move" title="Přesunout lištu">⇅</button>'
    + '<button type="button" class="tc-eb-reset">↺ Výchozí</button>'
    + '<button type="button" class="tc-eb-done">✔ Hotovo</button>';
  container.appendChild(editBar);
  const sizeInput = editBar.querySelector('input');
  const sizeOut = editBar.querySelector('b');

  function sanitizeLayout(l) {
    const out = { pos: {}, size: 1 };
    if (!l || typeof l !== 'object') return out;
    const sz = Number(l.size);
    if (Number.isFinite(sz)) out.size = Math.max(0.7, Math.min(1.4, sz));
    if (l.pos && typeof l.pos === 'object') {
      for (const def of BUTTONS) {
        const v = l.pos[def.id];
        if (Array.isArray(v) && v.length === 2 && v.every((n) => Number.isFinite(n))) {
          out.pos[def.id] = [Math.max(0, Math.min(1, v[0])), Math.max(0, Math.min(1, v[1]))];
        }
      }
    }
    return out;
  }
  function applyLayout() {
    layer.style.setProperty('--k', String(layout.size));
    for (const b of Object.values(btn)) {
      const v = layout.pos[b.def.id];
      if (v) {
        b.el.classList.add('tc-custom');
        b.el.style.left = (v[0] * 100).toFixed(3) + '%';
        b.el.style.top = (v[1] * 100).toFixed(3) + '%';
      } else {
        b.el.classList.remove('tc-custom');
        b.el.style.left = '';
        b.el.style.top = '';
      }
    }
    sizeInput.value = String(Math.round(layout.size * 100));
    sizeOut.textContent = Math.round(layout.size * 100) + ' %';
  }
  function emitLayout() {
    const copy = { pos: { ...layout.pos }, size: layout.size };
    call('onLayoutChange', copy);
  }
  function setLayout(l) { layout = sanitizeLayout(l); applyLayout(); }
  function getLayout() { return { pos: { ...layout.pos }, size: layout.size }; }
  function startEdit(done) {
    releaseAll();
    editing = true;
    onEditDone = typeof done === 'function' ? done : null;
    layer.classList.add('tc-editing');
    layer.classList.remove('tc-hidden');
    visible = true;
    editBar.classList.remove('hidden');
  }
  function stopEdit() {
    if (!editing) return;
    releaseAll();
    editing = false;
    layer.classList.remove('tc-editing');
    editBar.classList.add('hidden');
    const cb = onEditDone;
    onEditDone = null;
    if (cb) { try { cb(); } catch (err) { console.error(err); } }
  }
  function moveButton(b, cx, cy) {
    const rc = b.el.getBoundingClientRect();
    const W = window.innerWidth, H = window.innerHeight;
    const hw = Math.min(W / 2, rc.width / 2), hh = Math.min(H / 2, rc.height / 2);
    cx = Math.max(hw, Math.min(W - hw, cx));
    cy = Math.max(hh, Math.min(H - hh, cy));
    layout.pos[b.def.id] = [cx / W, cy / H];
    b.el.classList.add('tc-custom');
    b.el.style.left = (cx / W * 100).toFixed(3) + '%';
    b.el.style.top = (cy / H * 100).toFixed(3) + '%';
  }

  // ------------------------------------------------------------------ ukazatele
  // pointerId -> { kind: 'stick'|'look'|'btn', ... }
  const active = new Map();
  let stickId = null;
  let stick = { x: 0, y: 0, r: 60 };

  const acceptPointer = (e) => e.pointerType === 'touch' || e.pointerType === 'pen' || (forced && e.pointerType === 'mouse') || e.pointerType === '';

  function capture(el, e) {
    try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  }

  function stickRadius() {
    const vmin = Math.min(window.innerWidth, window.innerHeight);
    return Math.max(44, Math.min(64, vmin * 0.15));
  }

  function setStickVector(cx, cy) {
    const r = stick.r;
    let dx = cx - stick.x, dy = cy - stick.y;
    const dist = Math.hypot(dx, dy);
    if (dist > r) { dx = dx / dist * r; dy = dy / dist * r; }
    stickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    const m = Math.min(1, dist / r);
    if (m < DEAD_ZONE || dist === 0) {
      state.moveX = 0; state.moveY = 0; state.walk = false;
      return;
    }
    const scaled = (m - DEAD_ZONE) / (1 - DEAD_ZONE);
    const nx = dx / Math.hypot(dx, dy), ny = dy / Math.hypot(dx, dy);
    state.moveX = nx * scaled;
    state.moveY = ny * scaled;
    state.walk = scaled < WALK_LIMIT;
    stickBase.classList.toggle('walk', state.walk);
  }

  function startStick(e) {
    stickId = e.pointerId;
    stick.r = stickRadius();
    const pad = stick.r + 8;
    stick.x = Math.max(pad, Math.min(window.innerWidth * LOOK_ZONE, e.clientX));
    stick.y = Math.max(pad, Math.min(window.innerHeight - pad, e.clientY));
    stickBase.style.width = stickBase.style.height = `${stick.r * 2}px`;
    stickBase.style.left = `${stick.x - stick.r}px`;
    stickBase.style.top = `${stick.y - stick.r}px`;
    stickBase.classList.remove('hidden-stick');
    stickHint.classList.add('used');
    setStickVector(e.clientX, e.clientY);
  }

  function endStick() {
    stickId = null;
    state.moveX = 0; state.moveY = 0; state.walk = false;
    stickKnob.style.transform = 'translate(0px, 0px)';
    stickBase.classList.add('hidden-stick');
    stickBase.classList.remove('walk');
  }

  // --- vrstva: joystick a rozhlížení
  function onLayerDown(e) {
    if (!acceptPointer(e) || destroyed) return;
    if (editing) { e.preventDefault(); return; }
    if (e.target.closest && e.target.closest('.tc-btn')) return; // řeší tlačítko
    e.preventDefault();
    if (e.clientX < window.innerWidth * LOOK_ZONE && stickId === null) {
      capture(layer, e);
      active.set(e.pointerId, { kind: 'stick' });
      startStick(e);
    } else {
      capture(layer, e);
      active.set(e.pointerId, { kind: 'look', x: e.clientX, y: e.clientY });
      lookHint.classList.add('used');
    }
  }

  function onLayerMove(e) {
    const p = active.get(e.pointerId);
    if (!p) return;
    e.preventDefault();
    if (p.kind === 'stick') setStickVector(e.clientX, e.clientY);
    else if (p.kind === 'look' || p.kind === 'fire') {
      lookDX += e.clientX - p.x;
      lookDY += e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
    }
  }

  function onLayerUp(e) {
    const p = active.get(e.pointerId);
    if (!p || (p.kind !== 'stick' && p.kind !== 'look')) return;
    active.delete(e.pointerId);
    if (p.kind === 'stick' && stickId === e.pointerId) endStick();
  }

  // --- tlačítka
  function anyFireHeld() {
    return btn.fire.pointers.size > 0 || btn.fire2.pointers.size > 0;
  }

  function refreshHoldState() {
    state.fire = anyFireHeld();
    state.jump = btn.jump.pointers.size > 0;
    state.use = btn.use.pointers.size > 0;
  }

  function onBtnDown(b, e) {
    if (!acceptPointer(e) || destroyed) return;
    e.preventDefault();
    e.stopPropagation();
    capture(b.el, e);
    if (editing) {
      // úprava rozložení: tlačítko se jen přesouvá, akce se nespouští
      if (b.pointers.size) return;
      const rc = b.el.getBoundingClientRect();
      b.pointers.add(e.pointerId);
      b.el.classList.add('dragging');
      active.set(e.pointerId, { kind: 'drag', btn: b, ox: e.clientX - (rc.left + rc.width / 2), oy: e.clientY - (rc.top + rc.height / 2) });
      return;
    }
    b.pointers.add(e.pointerId);
    b.el.classList.add('pressed');
    const { def } = b;
    switch (def.kind) {
      case 'fire':
        active.set(e.pointerId, { kind: 'fire', btn: b, x: e.clientX, y: e.clientY });
        if (navigator.vibrate) { try { navigator.vibrate(10); } catch { /* ignore */ } }
        break;
      case 'hold':
        active.set(e.pointerId, { kind: 'btn', btn: b });
        if (def.id === 'jump' && b.pointers.size === 1) call('onJumpPress');
        break;
      case 'toggle':
        active.set(e.pointerId, { kind: 'btn', btn: b });
        state.crouch = !state.crouch;
        b.el.classList.toggle('on', state.crouch);
        break;
      case 'tap':
        active.set(e.pointerId, { kind: 'btn', btn: b });
        call(def.handler);
        break;
      case 'score':
        active.set(e.pointerId, { kind: 'btn', btn: b });
        if (b.pointers.size === 1) call('onScoreboard', true);
        break;
      case 'ui':
        active.set(e.pointerId, { kind: 'btn', btn: b, x: e.clientX, y: e.clientY });
        break;
      default: break;
    }
    refreshHoldState();
  }

  function onBtnMove(b, e) {
    const p = active.get(e.pointerId);
    if (!p) return;
    e.preventDefault();
    e.stopPropagation();
    if (p.kind === 'drag') {
      moveButton(b, e.clientX - p.ox, e.clientY - p.oy);
      return;
    }
    if (p.kind === 'fire') {
      lookDX += e.clientX - p.x;
      lookDY += e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
    } else if (p.kind === 'btn' && b.def.kind === 'ui') {
      p.x = e.clientX; p.y = e.clientY;
    }
  }

  function releaseBtn(b, pointerId, fireUi) {
    const p = active.get(pointerId);
    if (!b.pointers.has(pointerId)) return;
    b.pointers.delete(pointerId);
    active.delete(pointerId);
    if (p && p.kind === 'drag') {
      b.el.classList.remove('dragging');
      emitLayout();
      return;
    }
    if (b.pointers.size === 0) b.el.classList.remove('pressed');
    if (b.def.kind === 'score' && b.pointers.size === 0) call('onScoreboard', false);
    if (b.def.kind === 'ui' && fireUi && p) {
      const rc = b.el.getBoundingClientRect();
      const m = 14; // malá tolerance, když prst trochu ujede
      if (p.x >= rc.left - m && p.x <= rc.right + m && p.y >= rc.top - m && p.y <= rc.bottom + m) call(b.def.handler);
    }
    refreshHoldState();
  }

  function onBtnUp(b, e) {
    e.stopPropagation();
    if (e.cancelable) e.preventDefault();
    releaseBtn(b, e.pointerId, e.type === 'pointerup');
  }

  const listeners = [];
  const on = (target, type, fn, opts) => { target.addEventListener(type, fn, opts); listeners.push([target, type, fn, opts]); };

  for (const b of Object.values(btn)) {
    on(b.el, 'pointerdown', (e) => onBtnDown(b, e));
    on(b.el, 'pointermove', (e) => onBtnMove(b, e));
    on(b.el, 'pointerup', (e) => onBtnUp(b, e));
    on(b.el, 'pointercancel', (e) => onBtnUp(b, e));
    on(b.el, 'lostpointercapture', (e) => { if (b.pointers.has(e.pointerId)) releaseBtn(b, e.pointerId, false); });
  }
  on(layer, 'pointerdown', onLayerDown);
  on(layer, 'pointermove', onLayerMove);
  on(layer, 'pointerup', onLayerUp);
  on(layer, 'pointercancel', onLayerUp);
  on(layer, 'lostpointercapture', onLayerUp);
  // žádné posouvání, zoom ani kontextové menu na dlouhý stisk
  const stop = (e) => { if (e.cancelable) e.preventDefault(); };
  on(layer, 'touchstart', stop, { passive: false });
  on(layer, 'touchmove', stop, { passive: false });
  on(layer, 'touchend', stop, { passive: false });
  on(layer, 'contextmenu', stop);
  on(layer, 'gesturestart', stop);
  on(rotate, 'touchmove', stop, { passive: false });
  on(sizeInput, 'input', () => {
    const v = Number(sizeInput.value) / 100;
    if (Number.isFinite(v)) { layout.size = Math.max(0.7, Math.min(1.4, v)); applyLayout(); emitLayout(); }
  });
  on(editBar.querySelector('.tc-eb-reset'), 'click', () => { layout = sanitizeLayout(null); applyLayout(); emitLayout(); });
  on(editBar.querySelector('.tc-eb-done'), 'click', () => stopEdit());
  on(editBar.querySelector('.tc-eb-move'), 'click', () => editBar.classList.toggle('bottom'));
  on(window, 'resize', () => applyLayout());
  applyLayout();

  function releaseAll() {
    for (const b of Object.values(btn)) {
      for (const id of [...b.pointers]) releaseBtn(b, id, false);
    }
    active.clear();
    endStick();
    lookDX = 0; lookDY = 0;
    refreshHoldState();
  }
  const onBlur = () => releaseAll();
  const onVis = () => { if (document.visibilityState !== 'visible') releaseAll(); };
  on(window, 'blur', onBlur);
  on(document, 'visibilitychange', onVis);

  // ------------------------------------------------------------------ kontext
  let ctx = {};
  function show(b, yes) {
    if (b.shown === yes) return;
    b.shown = yes;
    b.el.classList.toggle('tc-off', !yes);
    if (!yes) for (const id of [...b.pointers]) releaseBtn(b, id, false);
  }
  function setText(node, text) {
    if (node.textContent !== text) node.textContent = text;
  }

  function setContext(c = {}) {
    const n = {
      alive: c.alive !== false,
      canBuy: !!c.canBuy,
      scope: !!c.scope,
      altLabel: c.altLabel || 'Zaměřit',
      hasNades: !!c.hasNades,
      useLabel: c.useLabel || null,
      isNade: !!c.isNade,
      hasAir: !!c.hasAir,
      isKnife: !!c.isKnife,
    };
    if (n.alive === ctx.alive && n.canBuy === ctx.canBuy && n.scope === ctx.scope && n.altLabel === ctx.altLabel
      && n.hasNades === ctx.hasNades && n.useLabel === ctx.useLabel && n.isNade === ctx.isNade && n.hasAir === ctx.hasAir && n.isKnife === ctx.isKnife) return;
    const prevAlive = ctx.alive;
    ctx = n;
    const alive = n.alive;
    if (prevAlive === true && !alive && state.crouch) {
      state.crouch = false;
      btn.crouch.el.classList.remove('on');
    }
    layer.classList.toggle('tc-dead', !alive);
    // mrtvý hráč: střelba přepíná sledovaného hráče
    const fireIcon = !alive ? '👀' : n.isNade ? '🎯' : '🔥';
    const fireLabel = !alive ? 'Další hráč' : n.isNade ? 'Hodit' : 'Střelba';
    for (const f of [btn.fire, btn.fire2]) { setText(f.ic, fireIcon); setText(f.lb, fireLabel); }
    show(btn.fire2, alive);
    show(btn.jump, alive);
    show(btn.crouch, alive);
    show(btn.reload, alive && !n.isNade);
    show(btn.next, alive);
    show(btn.alt, alive && n.scope);
    setText(btn.alt.ic, /úder|nůž|bodn/i.test(n.altLabel) ? '🗡️' : '🎯');
    setText(btn.alt.lb, n.altLabel);
    btn.alt.el.classList.toggle('tc-long', n.altLabel.length > 7);
    show(btn.nade, alive && n.hasNades);
    show(btn.use, alive && !!n.useLabel);
    if (n.useLabel) setText(btn.use.lb, n.useLabel);
    show(btn.buy, n.canBuy);
    show(btn.air, alive && n.hasAir);
    show(btn.insp, alive && n.isKnife);
  }
  setContext({ alive: true });

  function setVisible(v) {
    v = !!v;
    if (editing) return; // během úprav rozložení zůstává vrstva vidět
    if (v === visible) return;
    visible = v;
    layer.classList.toggle('tc-hidden', !v);
    if (!v) releaseAll();
  }

  function consumeLook() {
    const r = { dx: lookDX, dy: lookDY };
    lookDX = 0; lookDY = 0;
    return r;
  }

  function destroy() {
    if (destroyed) return;
    releaseAll();
    destroyed = true;
    for (const [t, type, fn, opts] of listeners) t.removeEventListener(type, fn, opts);
    listeners.length = 0;
    layer.remove();
    rotate.remove();
    editBar.remove();
  }

  return { state, consumeLook, setVisible, setContext, destroy, element: layer, setLayout, getLayout, startEdit, stopEdit, isEditing: () => editing };
}
