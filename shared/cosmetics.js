// Skiny postav a wrapy (potahy) zbraní. Jen vzhled – nemají vliv na hratelnost.

export const SKINS = {
  E: [
    { id: 'classic', name: 'Klasický skřítek', main: '#1f9d55', sec: '#c8102e', skin: '#f1c7a3', trim: '#ffffff', hat: 'pointy', boots: '#5a2e14' },
    { id: 'ginger', name: 'Perníček', main: '#a0642a', sec: '#8a4f1c', skin: '#b97a3c', trim: '#ffffff', hat: 'pointy', boots: '#5a2e14', icing: true },
    { id: 'frost', name: 'Mrazík', main: '#cfeaff', sec: '#2f7dd2', skin: '#eaf6ff', trim: '#ffffff', hat: 'pointy', boots: '#2f4a7a' },
    { id: 'reindeer', name: 'Sobík', main: '#7a4a24', sec: '#5a3418', skin: '#a06a3a', trim: '#e8d8b0', hat: 'antlers', boots: '#2a1a0c', nose: '#ff2020' },
    { id: 'santa', name: 'Malý Santa', main: '#c8102e', sec: '#1a1a1a', skin: '#f1c7a3', trim: '#ffffff', hat: 'santa', boots: '#111111', beard: true },
    { id: 'nutcracker', name: 'Louskáček', main: '#b3122e', sec: '#16183a', skin: '#f4d6b8', trim: '#e3b24a', hat: 'shako', boots: '#0e0e10', pants: '#f3efe4', nutcracker: true },
  ],
  K: [
    { id: 'classic', name: 'Klasický Krampus', main: '#3a2a22', sec: '#1a1010', skin: '#5a1c14', fur: '#241812', horn: '#e8dcc0', eyes: '#ffdd00' },
    { id: 'coal', name: 'Uhelný', main: '#1c1c1c', sec: '#0c0c0c', skin: '#2a2a2a', fur: '#111111', horn: '#5a5a5a', eyes: '#ff5a00' },
    { id: 'ice', name: 'Ledový', main: '#5b7fa6', sec: '#2c4a70', skin: '#9cc8f0', fur: '#e0f0ff', horn: '#ffffff', eyes: '#40e0ff' },
    { id: 'gold', name: 'Zlatý', main: '#6b4a12', sec: '#3a2808', skin: '#8a5a14', fur: '#d4a52a', horn: '#ffd36b', eyes: '#ffffff' },
    { id: 'ember', name: 'Žhavý', main: '#4a0e0a', sec: '#220606', skin: '#8a1a10', fur: '#ff6a1a', horn: '#2a2a2a', eyes: '#ffee55' },
    { id: 'bone', name: 'Kostěj', main: '#151518', sec: '#3a3d44', skin: '#d6c6b2', fur: '#62656e', horn: '#e9e3d0', eyes: '#58d8ff', bone: true },
  ],
};

export const WRAPS = [
  { id: 'factory', name: 'Tovární' },
  { id: 'candy', name: 'Cukrová hůlka' },
  { id: 'gold', name: 'Zlatá ozdoba' },
  { id: 'ginger', name: 'Perník s polevou' },
  { id: 'ice', name: 'Ledový krystal' },
  { id: 'aurora', name: 'Polární záře' },
  { id: 'gift', name: 'Dárkový papír' },
  { id: 'ember', name: 'Uhel a žár' },
  { id: 'sweater', name: 'Svetr se soby' },
  { id: 'snowcamo', name: 'Sněhová kamufláž' },
  { id: 'starry', name: 'Hvězdná noc' },
];

export const WRAPPABLE = ['knife', 'pistol', 'magnum', 'smg', 'shotgun', 'rifle', 'sniper'];

export function validSkin(team, id) {
  return !!(SKINS[team] && SKINS[team].some((s) => s.id === id));
}

export function validWrap(id) {
  return WRAPS.some((w) => w.id === id);
}

export function skinOf(team, id) {
  const list = SKINS[team] || SKINS.E;
  return list.find((s) => s.id === id) || list[0];
}

// Očištění kosmetiky poslané klientem.
export function cleanCosmetics(raw) {
  const out = { skin: { E: 'classic', K: 'classic' }, wraps: {} };
  if (!raw || typeof raw !== 'object') return out;
  if (raw.skin && typeof raw.skin === 'object') {
    for (const t of ['E', 'K']) if (validSkin(t, raw.skin[t])) out.skin[t] = raw.skin[t];
  }
  if (raw.wraps && typeof raw.wraps === 'object') {
    for (const w of WRAPPABLE) if (validWrap(raw.wraps[w])) out.wraps[w] = raw.wraps[w];
  }
  return out;
}
