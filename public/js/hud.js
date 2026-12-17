// Ovládání HTML rozhraní nad hrou.
import { WEAPONS, EQUIPMENT, SHOP, TEAMS } from '/shared/constants.js';
import { BOXES, SITES, WORLD } from '/shared/map.js';

const $ = (id) => document.getElementById(id);
const el = {};
[
  'hud', 'hp', 'armor', 'money-val', 'buy-hint', 'weapon-name', 'ammo', 'ammo-mag', 'ammo-res', 'slots',
  'score-e', 'score-k', 'alive-e', 'alive-k', 'timer', 'round-info', 'killfeed', 'center-msg', 'notice',
  'progress', 'progress-label', 'progress-fill', 'bomb-hint', 'spectate', 'hitmarker', 'scope',
  'damage-flash', 'dmg-dirs', 'chat-log', 'chat-input', 'buy-menu', 'buy-items', 'buy-money',
  'scoreboard', 'sb-e', 'sb-k', 'sb-score-e', 'sb-score-k', 'sb-spec', 'radar', 'crosshair',
].forEach((id) => { el[id] = $(id); });

export { el };

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let cache = {};
function setText(node, key, value) {
  if (cache[key] === value) return;
  cache[key] = value;
  node.textContent = value;
}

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
  let timeTxt;
  const planted = s.bomb.s === 'planted';
  if (planted) timeTxt = '💣 ' + fmtTime(s.bomb.tl);
  else if (s.st === 'warmup') timeTxt = s.tl > 0 ? fmtTime(s.tl) : '∞';
  else timeTxt = fmtTime(s.tl);
  setText(el.timer, 'tm', timeTxt);
  el.timer.classList.toggle('bomb', planted);
  for (const team of ['E', 'K']) {
    const list = players.filter((p) => p.tm === team);
    const key = team + list.map((p) => p.a).join('');
    if (cache['alive' + team] !== key) {
      cache['alive' + team] = key;
      el['alive-' + team.toLowerCase()].innerHTML = list.map((p) => `<i class="${p.a ? '' : 'dead'}"></i>`).join('');
    }
  }
}

export function updateStatus(me, alive, view) {
  setText(el.hp, 'hp', String(alive ? me.hp : 0));
  setText(el.armor, 'ar', String(me.ar));
  setText(el['money-val'], 'money', String(me.$));
  el['buy-hint'].style.visibility = me.buy ? 'visible' : 'hidden';
  const w = WEAPONS[view.current];
  setText(el['weapon-name'], 'wn', w ? w.name : '');
  if (w && w.type === 'gun') {
    el.ammo.style.visibility = 'visible';
    setText(el['ammo-mag'], 'mag', String(view.mag));
    setText(el['ammo-res'], 'res', String(view.res));
  } else if (view.current === 'grenade') {
    el.ammo.style.visibility = 'visible';
    setText(el['ammo-mag'], 'mag', String(me.gr));
    setText(el['ammo-res'], 'res', '1');
  } else el.ammo.style.visibility = 'hidden';
  const slots = [
    ['1', me.pri], ['2', me.sec], ['3', 'knife'], ['4', me.gr > 0 ? 'grenade' : null],
  ];
  const key = slots.map((s) => s[1]).join() + view.current + (view.hasBomb ? 'b' : '');
  if (cache.slots !== key) {
    cache.slots = key;
    el.slots.innerHTML = slots.filter((s) => s[1]).map(([k, wk]) =>
      `<span class="slot ${wk === view.current ? 'active' : ''}">${k} ${esc(WEAPONS[wk].name)}</span>`).join('') +
      (view.hasBomb ? '<span class="slot">💣 bomba</span>' : '');
  }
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

export function bombHint(text) {
  if (!text) { el['bomb-hint'].classList.add('hidden'); return; }
  el['bomb-hint'].classList.remove('hidden');
  setText(el['bomb-hint'], 'bh', text);
}

export function spectateText(text) {
  if (!text) { el.spectate.classList.add('hidden'); return; }
  el.spectate.classList.remove('hidden');
  setText(el.spectate, 'spec', text);
}

export function killfeed(killer, victim, weapon, head, mine) {
  const div = document.createElement('div');
  div.className = 'kf' + (mine ? ' mine' : '');
  const wname = weapon === 'bomb' ? '💣 bomba' : (WEAPONS[weapon] ? WEAPONS[weapon].name : weapon);
  const k = killer ? `<span class="${(killer.tm || '').toLowerCase()}">${esc(killer.n)}</span>` : '';
  div.innerHTML = `${k}<span class="w">[${esc(wname)}${head ? ' · 🎯 hlava' : ''}]</span><span class="${(victim.tm || '').toLowerCase()}">${esc(victim.n)}</span>`;
  el.killfeed.prepend(div);
  while (el.killfeed.children.length > 6) el.killfeed.lastChild.remove();
  setTimeout(() => div.remove(), 7000);
}

export function hitmarker(head) {
  el.hitmarker.classList.toggle('head', !!head);
  el.hitmarker.style.transition = 'none';
  el.hitmarker.style.opacity = '1';
  requestAnimationFrame(() => {
    el.hitmarker.style.transition = 'opacity .25s';
    el.hitmarker.style.opacity = '0';
  });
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
export function renderBuy(me) {
  el['buy-money'].textContent = '$' + me.$;
  el['buy-items'].innerHTML = SHOP.map((key, i) => {
    const item = WEAPONS[key] || EQUIPMENT[key];
    let info = '';
    if (WEAPONS[key]) {
      const w = WEAPONS[key];
      if (w.type === 'gun') info = `Poškození ${w.damage}${w.pellets > 1 ? '×' + w.pellets : ''} · zásobník ${w.mag}${w.auto ? ' · automat' : ''}`;
      if (w.type === 'grenade') info = 'Výbušná ozdoba, hoď levým tlačítkem';
      info += w.slot === 1 ? ' · hlavní' : w.slot === 2 ? ' · pistole' : '';
    } else info = 'Pohltí polovinu poškození';
    const owned = key === me.pri || key === me.sec || (key === 'grenade' && me.gr > 0) || (key === 'armor' && me.ar >= 100);
    const cant = owned || me.$ < item.price;
    return `<button class="buy-item ${cant ? 'cant' : ''}" data-item="${key}">
      <span class="key">${i + 1}</span><span class="nm">${esc(item.name)}</span>
      <span class="pr">${owned ? 'Vlastníš' : '$' + item.price}</span><span class="info">${esc(info)}</span></button>`;
  }).join('');
}

// ---------------------------------------------------------------- skóre
export function renderScoreboard(players, myId, score) {
  el['sb-score-e'].textContent = score.E;
  el['sb-score-k'].textContent = score.K;
  for (const team of ['E', 'K']) {
    const rows = players.filter((p) => p.tm === team).sort((a, b) => b.k - a.k || a.d - b.d);
    el['sb-' + team.toLowerCase()].innerHTML = rows.map((p) =>
      `<tr class="${p.i === myId ? 'me' : ''} ${p.a ? '' : 'dead'}"><td>${p.b ? '💣 ' : ''}${esc(p.n)}${p.a ? '' : ' ☠'}</td><td>${p.k}</td><td>${p.d}</td><td>${p.pg}</td></tr>`).join('') ||
      '<tr><td colspan="4">nikdo</td></tr>';
  }
  const spec = players.filter((p) => !p.tm).map((p) => esc(p.n));
  el['sb-spec'].textContent = spec.length ? 'Diváci: ' + spec.join(', ') : '';
}

// ---------------------------------------------------------------- radar
const R = el.radar.getContext('2d');
const RAD_RANGE = 40; // metrů od středu k okraji
export function drawRadar(me, yaw, players, myTeam, bomb, myId) {
  const W = el.radar.width, H = el.radar.height;
  const sc = (W / 2) / RAD_RANGE;
  R.clearRect(0, 0, W, H);
  R.save();
  R.beginPath(); R.arc(W / 2, H / 2, W / 2 - 1, 0, Math.PI * 2); R.clip();
  R.translate(W / 2, H / 2);
  R.rotate(yaw); // pohled vždy nahoru
  R.scale(sc, sc);
  R.translate(-me.x, -me.z);
  R.fillStyle = 'rgba(200,215,245,0.35)';
  for (const b of BOXES) {
    if (b.max[1] < 0.9) continue;
    R.fillRect(b.min[0], b.min[2], b.max[0] - b.min[0], b.max[2] - b.min[2]);
  }
  R.strokeStyle = 'rgba(255,255,255,0.4)'; R.lineWidth = 1 / sc;
  R.strokeRect(-WORLD.half, -WORLD.half, WORLD.half * 2, WORLD.half * 2);
  for (const [name, s] of Object.entries(SITES)) {
    R.fillStyle = 'rgba(255,60,60,0.25)';
    R.beginPath(); R.arc(s.x, s.z, s.r, 0, Math.PI * 2); R.fill();
    R.save(); R.translate(s.x, s.z); R.rotate(-yaw); R.scale(1 / sc, 1 / sc);
    R.fillStyle = '#ffd36b'; R.font = 'bold 14px sans-serif'; R.textAlign = 'center'; R.textBaseline = 'middle';
    R.fillText(name, 0, 0); R.restore();
  }
  for (const p of players) {
    if (!p.a || p.i === myId || !p.tm) continue;
    if (myTeam && p.tm !== myTeam) continue; // jen spoluhráči
    R.fillStyle = p.tm === 'E' ? '#3ddc84' : '#ff5a4d';
    R.beginPath(); R.arc(p.x, p.z, 1.1, 0, Math.PI * 2); R.fill();
  }
  if (bomb && (bomb.s === 'planted' || ((bomb.s === 'dropped') && myTeam !== 'E'))) {
    R.fillStyle = '#ff2020';
    R.fillRect(bomb.x - 1, bomb.z - 1, 2, 2);
  }
  R.restore();
  // hráč uprostřed (šipka nahoru)
  R.fillStyle = '#fff';
  R.beginPath(); R.moveTo(W / 2, H / 2 - 7); R.lineTo(W / 2 - 5, H / 2 + 5); R.lineTo(W / 2 + 5, H / 2 + 5); R.closePath(); R.fill();
}

export function teamName(t) { return TEAMS[t] ? TEAMS[t].name : 'Divák'; }
