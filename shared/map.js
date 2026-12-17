// Mapa "Zasněžená vesnice". Souřadnice v metrech, y = výška, zem je y = 0.
// BOXES = kolizní kvádry (pohyb i střely). DECOR = jen to, co se vykreslí navíc.

export const WORLD = { half: 48 };

export const BOXES = [];
export const DECOR = [];

// k = druh kvádru, v = vykreslit kvádr jako kvádr
function box(cx, cz, w, d, h, k, y0 = 0, extra = {}) {
  const b = {
    min: [cx - w / 2, y0, cz - d / 2],
    max: [cx + w / 2, y0 + h, cz + d / 2],
    k,
    v: true,
    ...extra,
  };
  BOXES.push(b);
  return b;
}

function collider(cx, cz, w, d, h, y0 = 0) {
  BOXES.push({ min: [cx - w / 2, y0, cz - d / 2], max: [cx + w / 2, y0 + h, cz + d / 2], k: 'col', v: false });
}

const HOUSE_COLORS = ['#b8473d', '#3f6fa6', '#d9a441', '#4d8a5a', '#8d5aa6', '#c96f3a', '#3c8c8c'];
let houseIdx = 0;

function house(cx, cz, w, d, h, opts = {}) {
  const color = opts.color || HOUSE_COLORS[houseIdx++ % HOUSE_COLORS.length];
  box(cx, cz, w, d, h, 'house', 0, { color, roofAlongX: w > d });
}

function tree(x, z, scale = 1) {
  DECOR.push({ k: 'tree', x, z, s: scale });
  // Kmen + větve jako tři stupně kolizí, ať se dá krýt za stromem.
  collider(x, z, 3.4 * scale, 3.4 * scale, 1.6 * scale, 0);
  collider(x, z, 2.4 * scale, 2.4 * scale, 1.6 * scale, 1.6 * scale);
  collider(x, z, 1.3 * scale, 1.3 * scale, 2.2 * scale, 3.2 * scale);
}

function lamp(x, z, light = false) {
  DECOR.push({ k: 'lamp', x, z, light });
  collider(x, z, 0.3, 0.3, 4.2);
}

function snowman(x, z, rot = 0) {
  DECOR.push({ k: 'snowman', x, z, rot });
  collider(x, z, 1.1, 1.1, 1.9);
}

function gift(x, z, size = 1.1, y0 = 0, color) {
  box(x, z, size, size, size, 'gift', y0, { color });
}

// --- Obvodová zeď (dřevěný plot se sněhem) ---
const H = WORLD.half;
box(0, -H, 2 * H + 2, 2, 7, 'fence');
box(0, H, 2 * H + 2, 2, 7, 'fence');
box(-H, 0, 2, 2 * H, 7, 'fence');
box(H, 0, 2, 2 * H, 7, 'fence');

// --- Radnice uprostřed ---
box(0, -2, 14, 10, 7, 'hall');

// --- Domy ---
house(-14, 14, 8, 8, 4.5);
house(14, 14, 8, 8, 4.5);
house(-36, 6, 10, 10, 5);
house(36, 6, 10, 10, 5);
house(-14, -30, 8, 6, 4);
house(14, -32, 8, 6, 4);
house(0, 26, 6, 5, 4);
house(-39, -39, 8, 8, 5);
house(39, -40, 8, 8, 5);
house(-30, 38, 9, 7, 4.5);
house(30, 38, 9, 7, 4.5);

// --- Nízké sněhové zídky (kryt v podřepu) ---
box(-24, -10, 6, 0.8, 1.1, 'snowwall');
box(24, -8, 6, 0.8, 1.1, 'snowwall');
box(0, 14, 8, 0.8, 1.1, 'snowwall');
box(-30, 24, 0.8, 8, 1.1, 'snowwall');
box(30, 24, 0.8, 8, 1.1, 'snowwall');
box(-22, -36, 0.8, 6, 1.1, 'snowwall');
box(22, -36, 0.8, 6, 1.1, 'snowwall');

// --- Dárky (bedny) ---
gift(-24, -20, 1.2, 0, '#d2302f');
gift(-22.8, -20, 1.2, 0, '#2f7dd2');
gift(-24, -20, 0.9, 1.2, '#e6b422');
gift(-31, -15, 1.2, 0, '#2fae5a');
gift(24, -17, 1.2, 0, '#9b3fd2');
gift(25.2, -17, 1.2, 0, '#d2302f');
gift(24.6, -17, 0.9, 1.2, '#2fae5a');
gift(32, -12, 1.2, 0, '#2f7dd2');
gift(-8, 20, 1.2, 0, '#e6b422');
gift(8, 20, 1.2, 0, '#d2302f');
gift(-20, 0, 1.2, 0, '#2f7dd2');
gift(20, -2, 1.2, 0, '#9b3fd2');
gift(-43, 18, 1.2, 0, '#d2302f');
gift(43, 18, 1.2, 0, '#2fae5a');
gift(-4, -22, 1.2, 0, '#e6b422');
gift(4, -22, 1.2, 0, '#2f7dd2');

// --- Stromy ---
tree(-32, -27, 1.25); // strom A
tree(31, -25, 1.25); // strom B
tree(0, 8, 1.1); // náměstí
tree(-44, -20, 0.8);
tree(44, -22, 0.8);
tree(-20, 30, 0.8);
tree(20, 30, 0.8);

// --- Lampy ---
lamp(-7.5, -14, true);
lamp(7.5, -14, true);
lamp(-7.5, 10, true);
lamp(7.5, 10, true);
lamp(-24, 6, true);
lamp(24, 6, true);
lamp(-26, -30, false);
lamp(26, -28, false);

// --- Sněhuláci ---
snowman(-4, 33, 0.3);
snowman(5, -37, Math.PI);
snowman(-41, -8, 1.2);
snowman(41, -6, -1.2);

export const SITES = {
  A: { x: -27, z: -21, r: 6.5 },
  B: { x: 27, z: -19, r: 6.5 },
};

function spawnGrid(cz, dir) {
  const out = [];
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 5; i++) {
      out.push({ x: -6 + i * 3, z: cz + row * 3 * dir, yaw: dir > 0 ? Math.PI : 0 });
    }
  }
  return out;
}

// yaw 0 = pohled směrem -z
export const SPAWNS = {
  E: spawnGrid(-40, -1).map((s) => ({ ...s, yaw: Math.PI })), // skřítci na severu, koukají na jih (+z)
  K: spawnGrid(40, 1).map((s) => ({ ...s, yaw: 0 })), // krampusové na jihu, koukají na sever (-z)
};

export const BUY_ZONES = {
  E: { x: 0, z: -41.5, r: 13 },
  K: { x: 0, z: 41.5, r: 13 },
};
