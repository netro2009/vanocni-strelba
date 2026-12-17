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
  crouchSpeed: 2.4,
  jumpVel: 7.0,
  gravity: 20,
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
    goal: 'Braňte vánoční stromy A a B. Když Krampusové položí uhelnou bombu, zneškodněte ji (držte E).',
  },
  K: {
    key: 'K',
    name: 'Krampusové',
    color: '#ff5a4d',
    goal: 'Doneste uhelnou bombu ke stromu A nebo B a položte ji (držte E), nebo vyřaďte všechny skřítky.',
  },
};

export const OTHER_TEAM = { E: 'K', K: 'E' };

// slot: 1 = hlavní, 2 = pistole, 3 = nůž, 4 = granát
export const WEAPONS = {
  knife: {
    slot: 3, name: 'Cukrová hůlka', type: 'melee', price: 0,
    damage: 45, headMult: 1.5, range: 2.3, rate: 0.5, speedMul: 1.05, reward: 1500,
  },
  pistol: {
    slot: 2, name: 'Rolničková pistole', type: 'gun', price: 0,
    damage: 30, headMult: 4, rate: 0.15, mag: 12, reserve: 48, reload: 2.0,
    spread: 0.006, moveSpread: 0.03, recoil: 0.022, auto: false, speedMul: 1.0, pellets: 1, reward: 300,
  },
  magnum: {
    slot: 2, name: 'Sobí magnum', type: 'gun', price: 700,
    damage: 58, headMult: 3.5, rate: 0.32, mag: 7, reserve: 35, reload: 2.2,
    spread: 0.005, moveSpread: 0.06, recoil: 0.06, auto: false, speedMul: 0.98, pellets: 1, reward: 300,
  },
  smg: {
    slot: 1, name: 'Skřítkův samopal', type: 'gun', price: 1250,
    damage: 24, headMult: 3, rate: 0.075, mag: 30, reserve: 120, reload: 2.3,
    spread: 0.012, moveSpread: 0.018, recoil: 0.012, auto: true, speedMul: 0.97, pellets: 1, reward: 600,
  },
  shotgun: {
    slot: 1, name: 'Perníková brokovnice', type: 'gun', price: 1100,
    damage: 19, headMult: 2, rate: 0.85, mag: 7, reserve: 28, reload: 2.8,
    spread: 0.065, moveSpread: 0.02, recoil: 0.07, auto: false, speedMul: 0.95, pellets: 9,
    falloffStart: 6, falloffEnd: 22, reward: 900,
  },
  rifle: {
    slot: 1, name: 'Ledová puška', type: 'gun', price: 2700,
    damage: 34, headMult: 4, rate: 0.1, mag: 30, reserve: 90, reload: 2.5,
    spread: 0.004, moveSpread: 0.07, recoil: 0.017, auto: true, speedMul: 0.9, pellets: 1, reward: 300,
  },
  sniper: {
    slot: 1, name: 'Polární odstřelovačka', type: 'gun', price: 4750,
    damage: 115, headMult: 4, rate: 1.4, mag: 5, reserve: 20, reload: 3.4,
    spread: 0.09, scopedSpread: 0.0015, moveSpread: 0.12, recoil: 0.09, auto: false,
    speedMul: 0.85, pellets: 1, scope: true, reward: 100,
  },
  grenade: {
    slot: 4, name: 'Ozdobný granát', type: 'grenade', price: 300,
    damage: 98, radius: 7, fuse: 1.6, speedMul: 1.0, reward: 300,
  },
};

export const EQUIPMENT = {
  armor: { name: 'Svetr se sobem (vesta)', price: 650 },
};

// Pořadí v nabídce nákupu (klávesy 1–8).
export const SHOP = ['magnum', 'smg', 'shotgun', 'rifle', 'sniper', 'grenade', 'armor'];

export const ROUND = {
  freezeTime: 6,
  roundTime: 115,
  buyTime: 25,
  bombTime: 40,
  plantTime: 3,
  defuseTime: 6,
  endTime: 6,
  matchEndTime: 10,
  winsToMatch: 8,
  warmupRespawn: 3,
  warmupStartDelay: 5,
};

export const ECON = {
  startMoney: 800,
  warmupMoney: 16000,
  maxMoney: 16000,
  winElim: 3250,
  winTime: 3250,
  winBomb: 3500,
  winDefuse: 3500,
  lossBase: 1400,
  lossStep: 500,
  lossMax: 3400,
  plantReward: 300,
  defuseReward: 300,
  plantTeamBonus: 800,
};

export const BOMB = { radius: 18, damage: 400 };
