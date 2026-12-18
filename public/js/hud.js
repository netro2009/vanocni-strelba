// Ovládání HTML rozhraní nad hrou.
import { WEAPONS, EQUIPMENT, SHOP, TEAMS, NADES, BOT_DIFFS, BOT_DIFF_IDS } from '/shared/constants.js';
import { BOXES, SITES, WORLD, MAPS, MAP_IDS } from '/shared/map.js';
import { ACTIONS, settings, keyName, bindName } from './settings.js';

const $ = (id) => document.getElementById(id);
const el = {};
[
  'hud', 'hp', 'armor', 'money-val', 'buy-hint', 'weapon-name', 'ammo', 'ammo-mag', 'ammo-res', 'slots',
  'score-e', 'score-k', 'alive-e', 'alive-k', 'timer', 'round-info', 'map-name', 'killfeed', 'center-msg', 'notice',
  'progress', 'progress-label', 'progress-fill', 'bomb-hint', 'spectate', 'hitmarker', 'scope', 'flashbang',
  'damage-flash', 'dmg-dirs', 'dmg-numbers', 'chat-log', 'chat-input', 'buy-menu', 'buy-items', 'buy-money',
  'npc-n', 'npc-fill', 'npc-diff', 'npc-status',
  'scoreboard', 'sb-e', 'sb-k', 'sb-score-e', 'sb-score-k', 'sb-spec', 'radar', 'crosshair', 'prompts',
  'keyhelp', 'fps', 'map-list', 'bind-list', 'map-status', 'map-change',
].forEach((id) => { el[id] = $(id); });

export { el };

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const k = (action) => `<kbd>${esc(bindName(action))}</kbd>`;

const cache = {};
function setText(node, key, value) {
  if (!node || cache[key] === value) return;
  cache[key] = value;
  node.textContent = value;
}
function setHtml(node, key, value) {
  if (!node || cache[key] === value) return;
  cache[key] = value;
  node.innerHTML = value;
}
export function invalidate() { for (const key of Object.keys(cache)) delete cache[key]; }

export function fmtTime(s) {
  s = Math.max(0, Math.ceil(s));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const STATE_TEXT = {
  warmup: 'Rozcvička',
  freeze: 'Nákup – připrav se!',
  live: 'Kolo běží',
  end: 'Konec kola',
  matchend: 'Konec zápasu',
};

export function updateTop(s, players) {
  setText(el['score-e'], 'se', String(s.sc.E));
  setText(el['score-k'], 'sk', String(s.sc.K));
  let info = STATE_TEXT[s.st] || '';
  if (s.st !== 'warmup') info = `Kolo ${s.rn} · ${info}`;
  setText(el['round-info'], 'ri', info);
  setText(el['map-name'], 'mn', MAPS[s.map] ? MAPS[s.map].name : '');
  const planted = s.bomb.s === 'planted';
  let timeTxt;
  if (planted) timeTxt = '💣 ' + fmtTime(s.bomb.tl);
  else if (s.st === 'warmup') timeTxt = s.tl > 0 ? fmtTime(s.tl) : '∞';
  else timeTxt = fmtTime(s.tl);
  setText(el.timer, 'tm', timeTxt);
  el.timer.classList.toggle('bomb', planted);
  for (const team of ['E', 'K']) {
    const list = players.filter((p) => p.tm === team);
    setHtml(el['alive-' + team.toLowerCase()], 'alive' + team, list.map((p) => `<i class="${p.a ? '' : 'dead'}"></i>`).join(''));
  }
}

function nadeCount(me) {
  return NADES.reduce((a, n) => a + (me.nd ? me.nd[n] || 0 : 0), 0);
}

export function updateStatus(me, alive, view) {
  setText(el.hp, 'hp', String(alive ? me.hp : 0));
  setText(el.armor, 'ar', String(me.ar));
  setText(el['money-val'], 'money', String(me.$));
  setHtml(el['buy-hint'], 'bh2', me.buy ? `${view.touch ? '🛒' : k('buy')} obchod` : '');
  const w = WEAPONS[view.current];
  setText(el['weapon-name'], 'wn', w ? w.name : '');
  if (w && w.type === 'gun') {
    el.ammo.style.visibility = 'visible';
    setText(el['ammo-mag'], 'mag', String(view.mag));
    setText(el['ammo-res'], 'res', String(view.res));
    el['ammo-mag'].classList.toggle('low', view.mag <= Math.ceil(w.mag * 0.25));
  } else if (w && w.type === 'nade') {
    el.ammo.style.visibility = 'visible';
    setText(el['ammo-mag'], 'mag', String(me.nd[view.current] || 0));
    setText(el['ammo-res'], 'res', String(w.max));
    el['ammo-mag'].classList.remove('low');
  } else el.ammo.style.visibility = 'hidden';

  const nd = me.nd || {};
  const slots = [
    ['slot1', me.pri], ['slot2', me.sec], ['slot3', 'knife'],
    ...NADES.filter((n) => nd[n] > 0).map((n) => ['slot4', n]),
  ];
  const key = slots.map((s) => s[1]).join() + view.current + (view.hasBomb ? 'b' : '') + JSON.stringify(nd) + settings.binds.slot1 + settings.binds.slot4 + view.touch;
  if (cache.slots !== key) {
    cache.slots = key;
    el.slots.innerHTML = slots.filter((s) => s[1]).map(([act, wk]) => {
      const cnt = NADES.includes(wk) && nd[wk] > 1 ? ` ×${nd[wk]}` : '';
      return `<span class="slot ${wk === view.current ? 'active' : ''}">${view.touch ? '' : k(act)} ${esc(WEAPONS[wk].name)}${cnt}</span>`;
    }).join('') + (view.hasBomb ? '<span class="slot bomb">💣 bomba</span>' : '');
  }
}

// Kontextové nápovědy s klávesou (vpravo dole nad municí).
export function updatePrompts(list) {
  const html = list.map((p) => `<div class="prompt">${p}</div>`).join('');
  setHtml(el.prompts, 'prompts', html);
}

let centerTimer = 0;
export function centerMsg(text, cls = '', ms = 3000) {
  el['center-msg'].textContent = text;
  el['center-msg'].className = 'show ' + cls;
  clearTimeout(centerTimer);
  centerTimer = setTimeout(() => { el['center-msg'].className = cls; }, ms);
}

let noticeTimer = 0;
export function notice(text, ms = 2500) {
  el.notice.textContent = text;
  el.notice.className = 'show';
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { el.notice.className = ''; }, ms);
}

export function progress(label, frac) {
  if (label == null) { el.progress.classList.add('hidden'); return; }
  el.progress.classList.remove('hidden');
  setText(el['progress-label'], 'pl', label);
  el['progress-fill'].style.width = Math.round(Math.max(0, Math.min(1, frac)) * 100) + '%';
}

export function bombHint(html) {
  if (!html) { el['bomb-hint'].classList.add('hidden'); return; }
  el['bomb-hint'].classList.remove('hidden');
  setHtml(el['bomb-hint'], 'bh', html);
}

export function spectateText(text) {
  if (!text) { el.spectate.classList.add('hidden'); return; }
  el.spectate.classList.remove('hidden');
  setText(el.spectate, 'spec', text);
}

export function killfeed(killer, victim, weapon, head, mine, backstab) {
  const div = document.createElement('div');
  div.className = 'kf' + (mine ? ' mine' : '');
  const wname = weapon === 'bomb' ? '💣 bomba' : weapon === 'air' ? '✈️ nálet' : (WEAPONS[weapon] ? WEAPONS[weapon].name : weapon);
  const kk = killer ? `<span class="${(killer.tm || '').toLowerCase()}">${esc(killer.n)}</span>` : '';
  div.innerHTML = `${kk}<span class="w">[${esc(wname)}${head ? ' · 🎯 hlava' : ''}${backstab ? ' · do zad' : ''}]</span><span class="${(victim.tm || '').toLowerCase()}">${esc(victim.n)}</span>`;
  el.killfeed.prepend(div);
  while (el.killfeed.children.length > 4) el.killfeed.lastChild.remove();
  setTimeout(() => div.remove(), 7000);
}

export function hitmarker(head, dmg) {
  el.hitmarker.classList.toggle('head', !!head);
  el.hitmarker.style.transition = 'none';
  el.hitmarker.style.opacity = '1';
  requestAnimationFrame(() => {
    el.hitmarker.style.transition = 'opacity .25s';
    el.hitmarker.style.opacity = '0';
  });
  if (dmg) {
    const d = document.createElement('div');
    d.className = 'dmg-num' + (head ? ' head' : '');
    d.textContent = String(dmg);
    d.style.left = (Math.random() * 40 - 20) + 'px';
    el['dmg-numbers'].appendChild(d);
    setTimeout(() => d.remove(), 800);
  }
}

export function damageFlash(angle) {
  el['damage-flash'].style.transition = 'none';
  el['damage-flash'].style.opacity = '1';
  requestAnimationFrame(() => {
    el['damage-flash'].style.transition = 'opacity .5s';
    el['damage-flash'].style.opacity = '0';
  });
  if (angle == null) return;
  const d = document.createElement('div');
  d.className = 'dmg-dir';
  d.style.transform = `rotate(${angle}rad) translateY(-140px)`;
  el['dmg-dirs'].appendChild(d);
  setTimeout(() => { d.style.opacity = '0'; }, 400);
  setTimeout(() => d.remove(), 1300);
}

// Oslnění prskavkou: síla 0..1, délka v sekundách.
let flashUntil = 0, flashLen = 1;
export function flashbang(sec) {
  const now = performance.now();
  const until = now + sec * 1000;
  if (until > flashUntil) { flashUntil = until; flashLen = sec * 1000; }
}
export function updateFlash() {
  const left = flashUntil - performance.now();
  const v = left > 0 ? Math.min(1, (left / flashLen) * 1.6) : 0;
  el.flashbang.style.opacity = v.toFixed(3);
}

export function chatLine(name, team, text, sys) {
  const div = document.createElement('div');
  div.className = 'chat-line' + (sys ? ' sys' : '');
  if (sys) div.textContent = text;
  else div.innerHTML = `<span class="${team ? team.toLowerCase() : 's'}">${esc(name)}:</span> ${esc(text)}`;
  el['chat-log'].appendChild(div);
  while (el['chat-log'].children.length > 8) el['chat-log'].firstChild.remove();
  setTimeout(() => { div.style.opacity = '0'; }, 9000);
  setTimeout(() => div.remove(), 10500);
}

// ---------------------------------------------------------------- obchod
export function renderBuy(me, touch) {
  el['buy-money'].textContent = '$' + me.$;
  el['buy-items'].innerHTML = SHOP.map((key, i) => {
    const item = WEAPONS[key] || EQUIPMENT[key];
    let info = '';
    const w = WEAPONS[key];
    if (w) {
      if (w.type === 'gun') info = `Poškození ${w.damage}${w.pellets > 1 ? '×' + w.pellets : ''} · zásobník ${w.mag}${w.auto ? ' · automat' : ''}${w.scope ? ' · zaměřovač' : ''}`;
      else if (w.type === 'nade') info = w.desc + (w.max > 1 ? ` (max. ${w.max})` : '');
      info += w.slot === 1 ? ' · hlavní' : w.slot === 2 ? ' · pistole' : '';
    } else info = item.desc;
    const nd = me.nd || {};
    const owned = key === me.pri || key === me.sec || (w && w.type === 'nade' && nd[key] >= w.max) || (key === 'armor' && me.ar >= 100);
    const cant = owned || me.$ < item.price;
    return `<button class="buy-item ${cant ? 'cant' : ''}" data-item="${key}">
      ${touch ? '' : `<span class="key"><kbd>${i + 1}</kbd></span>`}<span class="nm">${esc(item.name)}</span>
      <span class="pr">${owned ? 'Vlastníš' : '$' + item.price}</span><span class="info">${esc(info)}</span></button>`;
  }).join('');
}

// ---------------------------------------------------------------- hlasování o mapě
export function renderMapVote(snap, myVote) {
  const v = snap ? snap.vt || {} : {};
  const players = snap ? snap.pl.filter((p) => !p.bt).length : 0; // hlasují jen lidé
  const need = Math.floor(players / 2) + 1;
  const mc = snap ? snap.mc : null;
  const warm = snap && snap.st === 'warmup';
  let status;
  if (mc && MAPS[mc.id]) {
    status = `✅ Další mapa: <b>${esc(MAPS[mc.id].name)}</b> – ${mc.tl >= 0 ? `změna za ${Math.ceil(mc.tl)} s` : 'změní se po tomto kole'}.`;
  } else {
    status = `Mapa se změní, jakmile pro ni hlasuje <b>${need} z ${players}</b> hráčů (většina). ${warm ? 'V rozcvičce za 5 s.' : 'Během zápasu po skončení kola.'} Opětovným klepnutím svůj hlas zrušíš.`;
  }
  el['map-status'].innerHTML = status;
  el['map-list'].innerHTML = MAP_IDS.map((id) => {
    const m = MAPS[id];
    const cur = snap && snap.map === id;
    const n = v[id] || 0;
    const pct = players ? Math.min(100, Math.round(n / need * 100)) : 0;
    const next = mc && mc.id === id;
    return `<button class="map-item ${cur ? 'current' : ''} ${myVote === id ? 'voted' : ''} ${next ? 'next' : ''}" data-map="${id}" ${cur ? 'disabled' : ''}>
      <span class="nm">${esc(m.name)} ${cur ? '<small>(hraje se)</small>' : ''}${next ? '<small class="nx">➜ další mapa</small>' : ''}</span>
      <span class="info">${esc(m.desc)}</span>
      ${cur ? '' : `<span class="votebar"><i style="width:${pct}%"></i></span>`}
      <span class="info">Velikost ${m.half * 2} × ${m.half * 2} m${cur ? '' : ` · hlasy: <b>${n}/${need}</b>${myVote === id ? ' · ✔ tvůj hlas (klepni znovu pro zrušení)' : ''}`}</span></button>`;
  }).join('');
}

// ---------------------------------------------------------------- NPC boti
export function renderNpcMenu(snap) {
  const bc = (snap && snap.bc) || { n: 0, f: 1, d: 'normal' };
  el['npc-n'].textContent = bc.n;
  el['npc-fill'].checked = !!bc.f;
  el['npc-diff'].innerHTML = BOT_DIFF_IDS.map((id) =>
    `<button class="${bc.d === id ? 'on' : ''}" data-npc-diff="${id}"><span class="nm">${esc(BOT_DIFFS[id].name)}${bc.d === id ? ' ✔' : ''}</span><span class="info">${esc(BOT_DIFFS[id].desc)}</span></button>`).join('');
  const pl = snap ? snap.pl : [];
  const bots = pl.filter((p) => p.bt);
  const be = bots.filter((p) => p.tm === 'E').length, bk = bots.filter((p) => p.tm === 'K').length;
  const he = pl.filter((p) => !p.bt && p.tm === 'E').length, hk = pl.filter((p) => !p.bt && p.tm === 'K').length;
  const hr = (n) => `${n} ${n === 1 ? 'hráč' : n >= 2 && n <= 4 ? 'hráči' : 'hráčů'}`;
  el['npc-status'].innerHTML = `Teď ve hře: <b>Skřítci</b> ${hr(he)} + ${be} NPC · <b>Krampusové</b> ${hr(hk)} + ${bk} NPC.` +
    (bots.length && snap && snap.st !== 'warmup' ? ' Nově přidaní boti nastoupí od dalšího kola.' : '');
}

// banner o naplánované změně mapy (ve hře)
let lastMc = '';
export function mapChangeBanner(snap) {
  const mc = snap ? snap.mc : null;
  const key = mc && MAPS[mc.id] ? mc.id + ':' + (mc.tl >= 0 ? Math.ceil(mc.tl) : 'r') : '';
  if (key === lastMc) return;
  lastMc = key;
  const b = el['map-change'];
  if (!key) { b.classList.add('hidden'); return; }
  b.classList.remove('hidden');
  b.innerHTML = `🗺 Další mapa: <b>${esc(MAPS[mc.id].name)}</b> · ${mc.tl >= 0 ? `za ${Math.ceil(mc.tl)} s` : 'po tomto kole'}`;
}

// ---------------------------------------------------------------- nápověda kláves
export function renderKeyHelp(touch) {
  if (touch) {
    el.keyhelp.innerHTML = `<b>Ovládání dotykem</b>
      <div>Levý palec: pohyb (joystick) · úplně dopředu = sprint</div><div>Tah pravou stranou: míření</div>
      <div>🔥 střelba (táhni i při střelbě) · ⤒ skok · ⤓ podřep</div>
      <div>↻ přebít · 🔀 zbraň · 💣 granát · 🎯 zaměřit · ✈️ nálet</div><div>✋ položit / zneškodnit bombu</div>`;
    return;
  }
  const rows = [
    [`${k('forward')}${k('left')}${k('back')}${k('right')}`, 'pohyb'],
    [k('jump'), 'skok'], [k('crouch'), 'podřep'], [k('sprint'), 'sprint'], [k('walk'), 'tichá chůze'],
    ['<kbd>LTM</kbd>', 'střelba / hod'], ['<kbd>PTM</kbd>', 'zaměřit / úder / krátký hod'],
    [k('reload'), 'přebít'], [`${k('slot1')}–${k('slot4')}`, 'zbraně'], [k('nade'), 'granát'], [k('airstrike'), 'nálet (série)'], [k('inspect'), 'trik nožem / prohlídka'],
    [k('use'), 'bomba (držet)'], [k('buy'), 'obchod'], [k('scoreboard'), 'skóre'],
    [k('chat'), 'chat'], [k('mapvote'), 'mapa'], [k('locker'), 'šatna'], [k('team'), 'tým'],
    ['<kbd>Esc</kbd>', 'menu a nastavení'], [k('help'), 'nápověda'],
  ];
  el.keyhelp.innerHTML = '<b>Ovládání</b>' + rows.map(([a, b]) => `<div><span>${a}</span> ${esc(b)}</div>`).join('');
}

export function renderBindList(waitingFor) {
  el['bind-list'].innerHTML = ACTIONS.map(([id, label]) =>
    `<div class="bind-row"><span>${esc(label)}</span><button class="bind-btn ${waitingFor === id ? 'waiting' : ''}" data-bind="${id}">${waitingFor === id ? 'Stiskni klávesu…' : esc(keyName(settings.binds[id]))}</button></div>`).join('');
}

// ---------------------------------------------------------------- skóre
export function renderScoreboard(players, myId, score) {
  el['sb-score-e'].textContent = score.E;
  el['sb-score-k'].textContent = score.K;
  for (const team of ['E', 'K']) {
    const rows = players.filter((p) => p.tm === team).sort((a, b) => b.k - a.k || a.d - b.d);
    el['sb-' + team.toLowerCase()].innerHTML = rows.map((p) =>
      `<tr class="${p.i === myId ? 'me' : ''} ${p.a ? '' : 'dead'}"><td>${p.b ? '💣 ' : ''}${esc(p.n)}${p.a ? '' : ' ☠'}</td><td>${p.k}</td><td>${p.d}</td><td>${p.bt ? '<span class="sb-bot">BOT</span>' : p.pg}</td></tr>`).join('') ||
      '<tr><td colspan="4">nikdo</td></tr>';
  }
  const spec = players.filter((p) => !p.tm).map((p) => esc(p.n));
  el['sb-spec'].textContent = spec.length ? 'Diváci: ' + spec.join(', ') : '';
}

// ---------------------------------------------------------------- radar
const R = el.radar.getContext('2d');
let staticRadar = null, staticKey = '';
function radarBackground() {
  const key = WORLD.id + ':' + BOXES.length;
  if (staticRadar && staticKey === key) return staticRadar;
  staticKey = key;
  const size = 512;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const sc = size / (WORLD.half * 2);
  g.fillStyle = 'rgba(200,215,245,0.4)';
  for (const b of BOXES) {
    if (b.max[1] < 0.9 && b.k !== 'platform') continue;
    g.fillRect((b.min[0] + WORLD.half) * sc, (b.min[2] + WORLD.half) * sc, (b.max[0] - b.min[0]) * sc, (b.max[2] - b.min[2]) * sc);
  }
  staticRadar = c;
  return c;
}

export function drawRadar(me, yaw, players, myTeam, bomb, myId, smokes, range = 45) {
  const W = el.radar.width, H = el.radar.height;
  const sc = (W / 2) / range;
  R.clearRect(0, 0, W, H);
  R.save();
  R.beginPath(); R.arc(W / 2, H / 2, W / 2 - 1, 0, Math.PI * 2); R.clip();
  R.translate(W / 2, H / 2);
  R.rotate(yaw);
  R.scale(sc, sc);
  R.translate(-me.x, -me.z);
  const bg = radarBackground();
  R.drawImage(bg, -WORLD.half, -WORLD.half, WORLD.half * 2, WORLD.half * 2);
  R.strokeStyle = 'rgba(255,255,255,0.4)'; R.lineWidth = 1 / sc;
  R.strokeRect(-WORLD.half, -WORLD.half, WORLD.half * 2, WORLD.half * 2);
  for (const [name, s] of Object.entries(SITES)) {
    R.fillStyle = 'rgba(255,60,60,0.25)';
    R.beginPath(); R.arc(s.x, s.z, s.r, 0, Math.PI * 2); R.fill();
    R.save(); R.translate(s.x, s.z); R.rotate(-yaw); R.scale(1 / sc, 1 / sc);
    R.fillStyle = '#ffd36b'; R.font = 'bold 14px sans-serif'; R.textAlign = 'center'; R.textBaseline = 'middle';
    R.fillText(name, 0, 0); R.restore();
  }
  if (smokes) {
    R.fillStyle = 'rgba(230,236,245,0.55)';
    for (const s of smokes) { R.beginPath(); R.arc(s.x, s.z, 5, 0, Math.PI * 2); R.fill(); }
  }
  for (const p of players) {
    if (!p.a || p.i === myId || !p.tm) continue;
    if (myTeam && p.tm !== myTeam) continue; // jen spoluhráči
    R.fillStyle = p.tm === 'E' ? '#3ddc84' : '#ff5a4d';
    R.beginPath(); R.arc(p.x, p.z, 1.3, 0, Math.PI * 2); R.fill();
  }
  if (bomb && (bomb.s === 'planted' || (bomb.s === 'dropped' && myTeam !== 'E'))) {
    R.fillStyle = '#ff2020';
    R.fillRect(bomb.x - 1.2, bomb.z - 1.2, 2.4, 2.4);
  }
  R.restore();
  R.fillStyle = '#fff';
  R.beginPath(); R.moveTo(W / 2, H / 2 - 7); R.lineTo(W / 2 - 5, H / 2 + 5); R.lineTo(W / 2 + 5, H / 2 + 5); R.closePath(); R.fill();
}

export function teamName(t) { return TEAMS[t] ? TEAMS[t].name : 'Divák'; }
