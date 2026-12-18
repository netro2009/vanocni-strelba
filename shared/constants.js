// Sdílená pravidla hry – používá je server i prohlížeč.

export const TICK_RATE = 30;

export const PLAYER = {
  radius: 0.4,
  height: 1.8,
  crouchHeight: 1.2,
  eye: 1.62,
  crouchEye: 1.05,
  runSpeed: 6.0,
  walkSpeed: 3.0,
  sprintSpeed: 8.4,      // sprint (jen dopředu, nejde při něm střílet)
  staminaTime: 4.5,      // jak dlouho vydrží sprint s plnou výdrží (s)
  staminaRegen: 3.5,     // za jak dlouho se výdrž doplní z nuly (s)
  staminaDelay: 0.8,     // prodleva před doplňováním (s)
  crouchSpeed: 2.4,
  jumpVel: 7.0,
  gravity: 20,
  stepHeight: 0.55,
  maxHp: 100,
};

// Zásahové zóny hráče stojícího nohama v bodě (x, y, z).
export function hitbox(x, y, z, crouch) {
  const h = crouch ? PLAYER.crouchHeight : PLAYER.height;
  return {
    head: { c: [x, y + h * 0.889, z], r: 0.27 },
    body: { min: [x - 0.33, y, z - 0.33], max: [x + 0.33, y + h * 0.78, z + 0.33] },
  };
}

export const TEAMS = {
  E: {
    key: 'E',
    name: 'Skřítci',
    color: '#3ddc84',
    goal: 'Braňte vánoční stromy A a B. Když Krampusové položí uhelnou bombu, zneškodněte ji.',
  },
  K: {
    key: 'K',
    name: 'Krampusové',
    color: '#ff5a4d',
    goal: 'Doneste uhelnou bombu ke stromu A nebo B a položte ji, nebo vyřaďte všechny skřítky.',
  },
};

export const OTHER_TEAM = { E: 'K', K: 'E' };

// slot: 1 = hlavní, 2 = pistole, 3 = nůž, 4 = granáty
// falloff: poškození klesá lineárně od falloffStart do falloffEnd až na minMul násobek.
export const WEAPONS = {
  knife: {
    slot: 3, name: 'Cukrová hůlka', type: 'melee', price: 0,
    damage: 40, headMult: 1.5, range: 2.3, rate: 0.45,
    heavyDamage: 65, heavyRange: 2.0, heavyRate: 1.0, backstabMult: 2.5,
    speedMul: 1.05, reward: 1500,
  },
  pistol: {
    slot: 2, name: 'Rolničková pistole', type: 'gun', price: 0,
    damage: 30, headMult: 4, rate: 0.15, mag: 12, reserve: 48, reload: 2.0,
    spread: 0.006, moveSpread: 0.03, recoil: 0.022, auto: false, speedMul: 1.0, pellets: 1,
    falloffStart: 20, falloffEnd: 55, minMul: 0.6, reward: 300,
  },
  magnum: {
    slot: 2, name: 'Sobí magnum', type: 'gun', price: 700,
    damage: 58, headMult: 3.5, rate: 0.32, mag: 7, reserve: 35, reload: 2.2,
    spread: 0.005, moveSpread: 0.06, recoil: 0.06, auto: false, speedMul: 0.98, pellets: 1,
    falloffStart: 30, falloffEnd: 75, minMul: 0.75, reward: 300,
  },
  smg: {
    slot: 1, name: 'Skřítkův samopal', type: 'gun', price: 1250,
    damage: 24, headMult: 3, rate: 0.075, mag: 30, reserve: 120, reload: 2.3,
    spread: 0.012, moveSpread: 0.018, recoil: 0.012, auto: true, speedMul: 0.97, pellets: 1,
    falloffStart: 15, falloffEnd: 45, minMul: 0.6, reward: 600,
  },
  shotgun: {
    slot: 1, name: 'Perníková brokovnice', type: 'gun', price: 1100,
    damage: 19, headMult: 2, rate: 0.85, mag: 7, reserve: 28, reload: 2.8,
    spread: 0.065, moveSpread: 0.02, recoil: 0.07, auto: false, speedMul: 0.95, pellets: 9,
    falloffStart: 6, falloffEnd: 22, minMul: 0.25, reward: 900,
  },
  rifle: {
    slot: 1, name: 'Ledová puška', type: 'gun', price: 2700,
    damage: 34, headMult: 4, rate: 0.1, mag: 30, reserve: 90, reload: 2.5,
    spread: 0.004, moveSpread: 0.07, recoil: 0.017, auto: true, speedMul: 0.9, pellets: 1,
    falloffStart: 40, falloffEnd: 110, minMul: 0.8, reward: 300,
  },
  sniper: {
    slot: 1, name: 'Polární odstřelovačka', type: 'gun', price: 4750,
    damage: 115, headMult: 4, rate: 1.4, mag: 5, reserve: 20, reload: 3.4,
    spread: 0.09, scopedSpread: 0.0015, moveSpread: 0.12, recoil: 0.09, auto: false,
    speedMul: 0.85, pellets: 1, scope: true, reward: 100,
  },
  grenade: {
    slot: 4, name: 'Ozdobný granát', type: 'nade', price: 300, max: 1,
    damage: 100, radius: 8, fuse: 1.7, speedMul: 1.0, reward: 300,
    desc: 'Výbušná vánoční koule – zraňuje v okruhu 8 m',
  },
  smoke: {
    slot: 4, name: 'Sněhová clona', type: 'nade', price: 300, max: 1,
    fuse: 1.7, duration: 16, radius: 5, speedMul: 1.0, reward: 0,
    desc: 'Vytvoří hustý sněhový mrak, přes který není vidět',
  },
  flash: {
    slot: 4, name: 'Prskavka', type: 'nade', price: 200, max: 2,
    fuse: 1.4, speedMul: 1.0, reward: 0,
    desc: 'Oslní každého, kdo se na ni dívá',
  },
};

export const NADES = ['grenade', 'smoke', 'flash'];

export const EQUIPMENT = {
  armor: { name: 'Svetr se sobem (vesta)', price: 650, desc: 'Pohltí polovinu poškození' },
};

// Pořadí v nabídce nákupu (klávesy 1–9).
export const SHOP = ['magnum', 'smg', 'shotgun', 'rifle', 'sniper', 'grenade', 'smoke', 'flash', 'armor'];

export const ROUND = {
  freezeTime: 6,
  roundTime: 135,
  buyTime: 25,
  bombTime: 40,
  plantTime: 3,
  defuseTime: 6,
  endTime: 6,
  matchEndTime: 12,
  winsToMatch: 8,
  warmupRespawn: 3,
  warmupStartDelay: 5,
};

export const ECON = {
  startMoney: 800,
  warmupMoney: 16000,
  maxMoney: 16000,
  winElim: 2400,
  winTime: 2400,
  winBomb: 2600,
  winDefuse: 2600,
  lossBase: 1400,
  lossStep: 500,
  lossMax: 2400,   // prohra nikdy nevynese víc než výhra
  plantReward: 300,
  defuseReward: 300,
  plantTeamBonus: 800,
};

export const BOMB = { radius: 20, damage: 400 };

// Nálet sobího spřežení: dostaneš ho za sérii zabití bez vlastní smrti.
// Bomby dopadají v řadě podél směru pohledu přes zamířené místo.
export const AIRSTRIKE = {
  streak: 4,        // počet zabití v řadě
  delay: 3,         // s od vyvolání do první bomby (varování na zemi)
  bombs: 7,
  spacing: 3.4,     // m mezi bombami
  interval: 0.16,   // s mezi bombami
  radius: 5.5,
  damage: 130,
  maxRange: 90,     // jak daleko lze nálet navést
  height: 34,       // výška letu saní
};

// Hod granátem – sdílí server i náhled trajektorie v prohlížeči.
export const THROW = { far: 19, near: 9, up: 2.2, inherit: 0.8, maxInherit: 8 };

// NPC boti – obtížnosti (server je používá pro AI, prohlížeč pro nabídku)
// react = reakční doba (s), turn = rychlost otáčení (rad/s), aimErr = chyba míření (rad),
// settle = za jak dlouho se mířidla ustálí (s), settleMin = zbytková chyba, head = šance mířit na hlavu,
// view = dohled (m), fov = kosinus poloviny zorného úhlu, hear = slyšitelnost střelby (m),
// burst = dávka u samopalů, spray = kontrola zpětného rázu (0–1), semi = prodleva mezi výstřely z pistole (s),
// stop = zastaví se při střelbě, air = použije nálet.
export const BOT_DIFFS = {
  easy: { name: 'Lehká', desc: 'Pomalé reakce, často netrefí – pro začátečníky', react: 1.0, turn: 3.2, aimErr: 0.13, settle: 1.6, settleMin: 0.55, head: 0.05, view: 42, fov: 0.5, hear: 20, burst: 3, spray: 0.15, semi: 0.45, stop: false, air: false },
  normal: { name: 'Střední', desc: 'Vyrovnaný soupeř pro běžnou hru', react: 0.5, turn: 5.5, aimErr: 0.06, settle: 1.1, settleMin: 0.32, head: 0.15, view: 62, fov: 0.34, hear: 28, burst: 5, spray: 0.45, semi: 0.25, stop: true, air: true },
  hard: { name: 'Těžká', desc: 'Rychlé reakce, přesná muška, krátké dávky', react: 0.3, turn: 9, aimErr: 0.035, settle: 0.7, settleMin: 0.22, head: 0.3, view: 85, fov: 0.2, hear: 36, burst: 8, spray: 0.7, semi: 0.13, stop: true, air: true },
  expert: { name: 'Expert', desc: 'Bleskové reakce a míření na hlavu', react: 0.18, turn: 14, aimErr: 0.019, settle: 0.45, settleMin: 0.15, head: 0.5, view: 120, fov: 0.1, hear: 45, burst: 12, spray: 0.9, semi: 0.06, stop: true, air: true },
};
export const BOT_DIFF_IDS = Object.keys(BOT_DIFFS);
export const BOT_MAX = 10;
