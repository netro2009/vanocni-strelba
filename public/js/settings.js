// Nastavení hráče: klávesy, citlivost, grafika, kosmetika. Ukládá se do localStorage.
import { WRAPPABLE } from '/shared/cosmetics.js';

export const ACTIONS = [
  ['forward', 'Dopředu', 'KeyW'],
  ['back', 'Dozadu', 'KeyS'],
  ['left', 'Doleva', 'KeyA'],
  ['right', 'Doprava', 'KeyD'],
  ['jump', 'Skok', 'Space'],
  ['crouch', 'Podřep', 'KeyC'],
  ['sprint', 'Sprint (držet)', 'ShiftLeft'],
  ['walk', 'Tichá chůze (držet)', 'KeyX'],
  ['reload', 'Přebít', 'KeyR'],
  ['use', 'Položit / zneškodnit bombu (držet)', 'KeyE'],
  ['slot1', 'Hlavní zbraň', 'Digit1'],
  ['slot2', 'Pistole', 'Digit2'],
  ['slot3', 'Nůž (cukrová hůlka)', 'Digit3'],
  ['slot4', 'Granáty (opakovaně = další druh)', 'Digit4'],
  ['nade', 'Rychlý výběr granátu', 'KeyG'],
  ['airstrike', 'Nálet (za sérii zabití)', 'KeyT'],
  ['inspect', 'Prohlédnout zbraň / trik s nožem', 'KeyF'],
  ['lastWeapon', 'Předchozí zbraň', 'KeyQ'],
  ['buy', 'Obchod', 'KeyB'],
  ['scoreboard', 'Tabulka skóre (držet)', 'Tab'],
  ['chat', 'Chat', 'KeyY'],
  ['team', 'Změna týmu', 'KeyM'],
  ['mapvote', 'Hlasování o mapě', 'KeyN'],
  ['locker', 'Šatna (skiny a wrapy)', 'KeyL'],
  ['help', 'Zobrazit / skrýt nápovědu kláves', 'KeyH'],
];

const DEFAULT_BINDS = Object.fromEntries(ACTIONS.map(([id, , key]) => [id, key]));

function load(key, def) {
  try {
    const v = localStorage.getItem(key);
    return v == null ? def : JSON.parse(v);
  } catch { return def; }
}
function save(key, v) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* soukromý režim */ }
}

const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

export const settings = {
  sens: load('vs2_sens', 1.0),
  touchSens: load('vs2_touchSens', 1.0),
  vol: load('vs2_vol', 0.6),
  music: load('vs2_music', 0.4),
  fov: load('vs2_fov', 80),
  invertY: load('vs2_invertY', false),
  crouchToggle: load('vs2_crouchToggle', false),
  adsToggle: load('vs2_adsToggle', false),
  touchLayout: load('vs2_touchLayout', null),
  showHints: load('vs2_hints', true),
  showFps: load('vs2_fps', false),
  quality: load('vs2_quality', coarse ? 'low' : 'high'),
  name: load('vs2_name', ''),
  binds: { ...DEFAULT_BINDS, ...load('vs2_binds', {}) },
  cos: load('vs2_cos', { skin: { E: 'classic', K: 'classic' }, wraps: {} }),
};
// Podřep býval na Ctrl – jenže Ctrl + W (dopředu) zavře kartu prohlížeče a Ctrl + R ji znovu načte.
// Starší uložené nastavení jednou přesuneme na C (pokud C nepoužívá jiná akce).
if (!load('vs2_ctrlFix', false)) {
  const b = settings.binds;
  if ((b.crouch === 'ControlLeft' || b.crouch === 'ControlRight') && !Object.entries(b).some(([id, k]) => id !== 'crouch' && k === 'KeyC')) {
    b.crouch = 'KeyC';
    save('vs2_binds', b);
  }
  save('vs2_ctrlFix', true);
}
// starší uložené klávesy: sprint a tichá chůze nesmí sdílet klávesu
if (settings.binds.walk === settings.binds.sprint) settings.binds.walk = DEFAULT_BINDS.walk === settings.binds.sprint ? 'KeyX' : DEFAULT_BINDS.walk;
// nově přidané akce (např. nálet) nesmí převzít klávesu, kterou si hráč už dřív přiřadil jinam
{
  const saved = load('vs2_binds', {}) || {};
  for (const [id] of ACTIONS) {
    if (id in saved) continue;
    const key = settings.binds[id];
    if (Object.entries(saved).some(([o, k]) => o !== id && k === key)) settings.binds[id] = '';
  }
}
if (!settings.cos || typeof settings.cos !== 'object') settings.cos = { skin: { E: 'classic', K: 'classic' }, wraps: {} };
settings.cos.skin = { E: 'classic', K: 'classic', ...(settings.cos.skin || {}) };
settings.cos.wraps = { ...(settings.cos.wraps || {}) };
for (const w of WRAPPABLE) if (!settings.cos.wraps[w]) settings.cos.wraps[w] = 'factory';

const KEYS = { music: 'vs2_music', sens: 'vs2_sens', touchSens: 'vs2_touchSens', vol: 'vs2_vol', fov: 'vs2_fov', invertY: 'vs2_invertY', crouchToggle: 'vs2_crouchToggle', adsToggle: 'vs2_adsToggle', touchLayout: 'vs2_touchLayout', showHints: 'vs2_hints', showFps: 'vs2_fps', quality: 'vs2_quality', name: 'vs2_name', binds: 'vs2_binds', cos: 'vs2_cos' };

export function saveSetting(name) {
  if (KEYS[name]) save(KEYS[name], settings[name]);
}

export function resetBinds() {
  settings.binds = { ...DEFAULT_BINDS };
  saveSetting('binds');
}

// Akce pro danou klávesu (Ctrl/C pro podřep, levý i pravý Shift/Ctrl).
export function actionsFor(code) {
  const out = [];
  for (const [id, key] of Object.entries(settings.binds)) {
    if (key === code) out.push(id);
    else if (key === 'ControlLeft' && code === 'ControlRight') out.push(id);
    else if (key === 'ShiftLeft' && code === 'ShiftRight') out.push(id);
  }
  if (code === 'KeyC' && settings.binds.crouch === 'ControlLeft' && !Object.values(settings.binds).includes('KeyC')) out.push('crouch');
  return out;
}

const NAMES = {
  Space: 'Mezerník', ControlLeft: 'Ctrl', ControlRight: 'P-Ctrl', ShiftLeft: 'Shift', ShiftRight: 'P-Shift',
  AltLeft: 'Alt', AltRight: 'AltGr', Tab: 'Tab', Enter: 'Enter', Backspace: '⌫', CapsLock: 'Caps',
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Backquote: ';', Minus: '=', Equal: '´',
  Comma: ',', Period: '.', Slash: '-', Semicolon: 'ů', Quote: '§', BracketLeft: 'ú', BracketRight: ')', Backslash: '¨',
};
export function keyName(code) {
  if (!code) return '—';
  if (NAMES[code]) return NAMES[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'Num' + code.slice(6);
  return code;
}
export function bindName(action) { return keyName(settings.binds[action]); }
export const kbd = (action) => `<kbd>${bindName(action)}</kbd>`;
