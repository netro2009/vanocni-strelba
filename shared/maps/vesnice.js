// Mapa 1: Zasněžená vesnice – husté staré město rozdělené zamrzlým kanálem.
// Sever (Krampusové): spawn, Horní ulice, tržiště, hostinec a pekárna se střešní terasou.
// Jih (skřítci): Horní náměstí s radnicí, kostelní hřbitov (A) za branou s tunelem, pivovarský dvůr (B) s pavlačí.
// Přes kanál vedou kamenný most (střed), dřevěná lávka (západ), brod po ledu (východ) a sestupy k vodě.
export default {
  id: 'vesnice',
  name: 'Zasněžená vesnice',
  desc: 'Staré město rozdělené zamrzlým kanálem: kamenný most a lávka, pod nimi kluzká cesta po ledu. Na severu tržiště, hostinec a pekárna se střešní terasou; na jihu brána s tunelem ke hřbitovu u kostela (A) a pivovarský dvůr s pavlačí a průjezdem (B).',
  half: 64,
  theme: {
    sky: ['#03081a', '#1d3566'], fog: '#13244a', fogDensity: 0.011, ground: 'snow',
    moon: 1.2, hemi: 1.1, aurora: 0.25, snow: 1,
  },
  // kontrolní body pro testy (musí být dosažitelné pěšky ze spawnu Krampusů)
  checkpoints: [
    { name: 'kamenný most', x: 0, y: 2.4, z: 2 },
    { name: 'lávka', x: -47, y: 2.4, z: 2 },
    { name: 'led pod mostem', x: 0, y: 0, z: 2 },
    { name: 'tunel brány', x: -20, y: 0, z: -16 },
    { name: 'patro brány', x: -20, y: 3.4, z: -16 },
    { name: 'patro hostince', x: -30, y: 3.4, z: 20 },
    { name: 'terasa pekárny', x: 28, y: 4.0, z: 22 },
    { name: 'pavlač pivovaru', x: 44, y: 3.4, z: -16.8 },
    { name: 'patro pivovaru', x: 46, y: 3.4, z: -12 },
    { name: 'průjezd pivovaru', x: 46, y: 0, z: -12 },
    { name: 'fara', x: -20, y: 0, z: -31 },
    { name: 'terasa u kostela', x: -51, y: 0.9, z: -26 },
    { name: 'střecha hostince (poklopem)', x: -36, y: 6.6, z: 19 },
    { name: 'radnice – síň', x: -4, y: 0, z: -29 },
    { name: 'střecha radnice', x: 0, y: 4.3, z: -29 },
    { name: 'pekárna – přízemí', x: 24, y: 0, z: 20 },
    { name: 'hostinec – přízemí', x: -34, y: 0, z: 24 },
  ],
  build(m) {
    const H = 64;
    m.perimeter(H, 7, 'fence');

    // otvory
    const D = (at, w = 1.8, h = 2.5) => ({ at, w, h, kind: 'door' });
    const W1 = (at, w = 1.4) => ({ at, w, y0: 1.15, h: 1.15, kind: 'window' });
    const W2 = (at, w = 1.4) => ({ at, w, y0: 4.55, h: 1.15, kind: 'window' });
    const GAP = (at, w = 3, h = 1.3) => ({ at, w, h, kind: 'gap' });
    const C = ['#b8473d', '#3f6fa6', '#d9a441', '#4d8a5a', '#8d5aa6', '#c96f3a', '#3c8c8c', '#a33b5c', '#e0d2b4'];

    // ================================================================ kanál
    m.ice(-63, -1, 63, 5);
    const quay = { h: 1.3, t: 0.5, mat: 'stone', color: '#c8c0b0' };
    m.wallX(-63, 63, 5.25, { ...quay, open: [GAP(-40), GAP(12), GAP(47)] });
    m.wallX(-63, 63, -1.25, { ...quay, open: [GAP(-40), GAP(24), GAP(47)] });

    // kamenný most (střed): paluba y = 2,4 nad kanálem, schody z obou břehů
    m.slab(-3, -1.5, 3, 5.5, 2.4, { t: 0.5, mat: 'stone', color: '#b0aa9e', snow: true, k: 'bridge' });
    m.flight(0, -6.3, 'N', 6, 5, 0.48, 0.96, 0, { mat: 'stone', color: '#a8a296' });
    m.flight(0, 10.3, 'S', 6, 5, 0.48, 0.96, 0, { mat: 'stone', color: '#a8a296' });
    m.railing(-2.92, -1.5, -2.92, 5.5, 2.4, { mat: 'stone', h: 0.9 });
    m.railing(2.92, -1.5, 2.92, 5.5, 2.4, { mat: 'stone', h: 0.9 });
    // dřevěná lávka (západ)
    m.slab(-48.5, -1.5, -45.5, 5.5, 2.4, { t: 0.35, mat: 'planks', color: '#a07850', snow: true, k: 'bridge' });
    m.flight(-47, -6.3, 'N', 3, 5, 0.48, 0.96, 0, { color: '#9a7452' });
    m.flight(-47, 10.3, 'S', 3, 5, 0.48, 0.96, 0, { color: '#9a7452' });
    m.railing(-48.42, -1.5, -48.42, 5.5, 2.4, { mat: 'wood' });
    m.railing(-45.58, -1.5, -45.58, 5.5, 2.4, { mat: 'wood' });
    for (const x of [-24, 30]) m.lamp(x, 6.3, true);
    for (const x of [-30, 38]) m.lamp(x, -2.3, true);

    // ================================================================ SEVER – Krampusové
    // domy za spawnem a podél Horní ulice (z 40–48)
    m.house(-40, 56, 18, 12, 5.5, { color: C[0] });
    m.house(-56.5, 56, 13, 12, 5, { color: C[2], style: 'wood' });
    m.house(-24, 57, 12, 10, 5, { color: C[6] });
    m.house(24, 57, 12, 10, 5, { color: C[3] });
    m.house(40, 56, 18, 12, 5.5, { color: C[1] });
    m.house(56.5, 56, 13, 12, 5, { color: C[7], style: 'wood' });
    // západní a východní blok domů (u uliček)
    m.house(-56.5, 19, 13, 14, 6, { color: C[4] });
    m.house(-56.5, 33, 13, 14, 5.5, { color: C[5], style: 'wood' });
    m.house(56.5, 19, 13, 14, 6, { color: C[8] });
    m.house(56.5, 33, 13, 14, 5.5, { color: C[2], style: 'wood' });
    // kryty v Horní ulici
    m.box(-30, 44, 6, 0.8, 1.1, 'snowwall');
    m.box(30, 44, 6, 0.8, 1.1, 'snowwall');
    m.sleigh(-14, 45, 0);
    m.gift(14, 46.5, 1.2, 0, '#2f7dd2');
    m.box(-45, 46.5, 0.8, 3, 1.1, 'snowwall');
    m.box(43, 41.5, 0.8, 3, 1.1, 'snowwall');
    for (const [x, z, l] of [[-20, 41, 1], [20, 41, 1]]) m.lamp(x, z, !!l);
    m.garland(-50, 4.8, 40.2, -44, 4.8, 40.2);
    m.garland(44, 4.8, 40.2, 50, 4.8, 40.2);

    // ---------------------------------------------------------------- tržiště (střed sever)
    m.tree(0, 28, 1.35);
    m.stall(-8, 21, 0, '#c8102e');
    m.stall(8, 21, 0, '#1f7a3a');
    m.stall(-8, 35, Math.PI, '#d9a441');
    m.stall(8, 35, Math.PI, '#2f5fa6');
    m.box(-11, 15, 0.8, 5, 1.1, 'snowwall');
    m.box(11, 15, 0.8, 5, 1.1, 'snowwall');
    m.gift(-3.5, 15, 1.2, 0, '#9b3fd2');
    m.snowman(-12, 38, 0.4);
    m.candycane(-5, 41, 1);
    m.candycane(5, 41, 1);
    m.garland(-14, 5.2, 21, 14, 5.2, 21, 0.8);
    m.garland(-14, 5.2, 35, 14, 5.2, 35, 0.8);
    m.lamp(-13, 13, true);
    m.lamp(13, 13, true);

    // ---------------------------------------------------------------- hostinec U Zlaté husy (2 patra, průchozí)
    {
      const x1 = -44, x2 = -24, z1 = 14, z2 = 30;
      const o = { h: 6.6, mat: 'plaster', color: '#d9c49a', cap: false };
      m.rooms(x1, z1, x2, z2, {
        ...o,
        open: {
          N: [D(-29), W1(-39), W1(-34), W2(-39), W2(-34), W2(-29)],
          S: [D(-29), W1(-39), W1(-34), W2(-39)],
          W: [D(22), W1(17.5), W1(26.5), W2(17.5), W2(22), W2(26.5)],
          E: [D(18), W1(23), W2(18), W2(23)],
        },
      });
      // schodiště podél severní zdi (stoupá na východ), díra ve stropě nad ním
      m.flight(-40.4, 28.75, 'E', 1.5, 7, 3.4 / 7, 0.9, 0, { color: '#8a6440' });
      m.slab(x1 + 0.4, z1 + 0.4, x2 - 0.4, z2 - 0.4, 3.4, { mat: 'planks', color: '#a07850', holes: [[-40.6, 27.2, -34.0, 29.6]] });
      m.railing(-40.4, 27.12, -34.3, 27.12, 3.4, { mat: 'wood' });
      // plochá střecha s atikou, vstup poklopem po druhém schodišti (podél jižní zdi, stoupá na západ)
      m.slab(x1, z1, x2, z2, 6.6, { mat: 'stone', color: '#a8a49c', snow: true, holes: [[-33.4, 14.4, -26.6, 16.4]] });
      m.flight(-27, 15.25, 'W', 1.5, 7, 3.2 / 7, 0.9, 3.4, { color: '#8a6440' });
      m.railing(-33.4, 16.48, -26.6, 16.48, 6.6, { mat: 'wood', h: 1.3 });
      m.railing(-26.52, 14.4, -26.52, 16.4, 6.6, { mat: 'wood', h: 1.3 });
      // severní atika vysoká (žádný výhled na spawn Krampusů), ostatní po prsa
      const at = { y0: 6.6, t: 0.3, mat: 'plaster', color: '#d9c49a', cap: true };
      m.wallX(x1, x2, z2 - 0.15, { ...at, h: 1.8 });
      m.wallX(x1, x2, z1 + 0.15, { ...at, h: 1.3 });
      m.wallZ(z1 + 0.3, z2 - 0.3, x1 + 0.15, { ...at, h: 1.3 });
      m.wallZ(z1 + 0.3, z2 - 0.3, x2 - 0.15, { ...at, h: 1.8 }); // východ k tržišti a spawnu Krampusů vysoko
      m.box(-39, 24, 1.4, 1.4, 1.5, 'bwall', 6.6, { mat: 'brick', cap: true }); // komín
      m.light(-34, 8.4, 22, 0xffc070, 14, 12);
      // výčep a stoly (krytí)
      m.box(-28, 26.5, 4, 1.2, 1.1, 'crate');
      m.crate(-37, 19, 1.2);
      m.crate(-31, 18.5, 1.2);
      m.gift(-27, 17.5, 1.0, 0, '#d2302f');
      m.crate(-36, 23, 1.0, 3.4);
      m.crate(-27, 24, 1.2, 3.4);
      m.hanglamp(-34, 2.7, 21);
      m.hanglamp(-27, 2.7, 21);
      m.hanglamp(-36, 5.9, 20);
      m.hanglamp(-28, 5.9, 25);
    }
    // dvorek u hostince
    m.box(-34, 34.5, 6, 1.2, 0.9, 'log');
    m.box(-19, 25, 0.8, 6, 1.1, 'snowwall');
    m.lamp(-23, 33, true);

    // ---------------------------------------------------------------- pekárna se střešní terasou
    {
      const x1 = 20, x2 = 36, z1 = 16, z2 = 28, h = 4.0;
      m.rooms(x1, z1, x2, z2, {
        h, mat: 'brick', cap: false, floor: 'stone',
        open: {
          N: [D(28), W1(23), W1(33)],
          S: [D(23), W1(27)],
          W: [D(22), W1(25.5)],
          E: [D(19), W1(24.5)],
        },
      });
      // pec a pult
      m.box(31.5, 25.5, 3, 2, 2.2, 'bwall', 0, { mat: 'brick', cap: false });
      m.box(26, 21.5, 3.4, 1, 1.05, 'crate');
      m.gift(33, 19, 1.0, 0, '#e6b422');
      m.hanglamp(24.5, 3.3, 22);
      m.hanglamp(31, 3.3, 20);
      // plochá střecha s atikou
      m.slab(x1, z1, x2, z2, h, { mat: 'stone', color: '#a8a49c', snow: true });
      const at = { h: 1.3, y0: h, t: 0.3, mat: 'brick', cap: true };
      m.wallX(x1, x2, z2 - 0.15, { ...at, h: 1.8 }); // sever a západ ke spawnu Krampusů vysoko
      m.wallX(x1, x2, z1 + 0.15, { ...at, open: [{ at: 28.5, w: 2.2, h: 1.3, kind: 'gap' }] });
      m.wallZ(z1 + 0.3, z2 - 0.3, x1 + 0.15, { ...at, h: 1.8 });
      m.wallZ(z1 + 0.3, z2 - 0.3, x2 - 0.15, at);
      // venkovní schody ke střeše podél jižní stěny (stoupají na západ)
      m.flight(36.4, 15.25, 'W', 1.5, 8, 0.5, 0.9, 0, { mat: 'stone', color: '#9c968c' });
      m.box(28.5, 15.25, 1.8, 1.5, h, 'step', 0, { mat: 'stone', color: '#9c968c' });
      m.box(23, 26, 1.4, 1.4, 1.5, 'bwall', h, { mat: 'brick', cap: true }); // komín pece
      m.light(28, h + 2.2, 22, 0xffc070, 22, 16);
    }
    m.box(40, 33, 5, 0.8, 1.1, 'snowwall');
    m.tree(40, 21, 0.9);

    // ================================================================ JIH – skřítci
    // ---------------------------------------------------------------- Horní náměstí a radnice
    // radnice: velká síň (průchozí), venkovní schody na plochou střechu s atikou
    {
      const x1 = -9, x2 = 9, z1 = -36, z2 = -26, h = 4.0;
      m.rooms(x1, z1, x2, z2, {
        h, mat: 'stone', color: '#d8cfbd', cap: false, floor: 'stone',
        open: {
          N: [D(0, 2.2, 2.6), W1(-5, 1.6), W1(5, 1.6)],
          S: [D(0, 2.2, 2.6)],
          W: [D(-31, 1.8, 2.5)],
          E: [],
        },
      });
      m.slab(x1, z1, x2, z2, h + 0.3, { mat: 'stone', color: '#a8a49c', snow: true });
      const at = { y0: h + 0.3, t: 0.3, mat: 'stone', color: '#d8cfbd', cap: true };
      m.wallX(x1, x2, z1 + 0.15, { ...at, h: 1.8 }); // jih vysoko – žádný výhled na spawn skřítků
      m.wallX(x1, x2, z2 - 0.15, { ...at, h: 1.3 });
      m.wallZ(z1 + 0.3, z2 - 0.3, x1 + 0.15, { ...at, h: 1.3 });
      m.wallZ(z1 + 0.3, z2 - 0.3, x2 - 0.15, { ...at, h: 1.3, open: [{ at: -27.2, w: 1.6, h: 1.3, kind: 'gap' }] });
      // schody podél východní fasády (stoupají na sever)
      m.flight(9.75, -35.6, 'N', 1.5, 9, (h + 0.3) / 9, 0.9, 0, { mat: 'stone', color: '#9c968c' });
      // uvnitř: zasedací stůl, bedny s dárky; na střeše komín jako kryt
      m.box(0, -31, 5, 1.4, 0.9, 'crate');
      m.gift(-7, -34.5, 1.1, 0, '#d2302f');
      m.crate(7.2, -27.8, 1.1);
      m.box(-3, -32, 1.2, 1.2, 1.4, 'bwall', h + 0.3, { mat: 'brick', cap: true });
      m.hanglamp(-4, 3.3, -31, 0xffd090, 16, 11);
      m.hanglamp(4, 3.3, -31, 0xffd090, 16, 11);
    }
    m.box(-7, -12, 0.8, 5, 1.1, 'snowwall');
    m.box(7, -16, 0.8, 5, 1.1, 'snowwall');
    m.gift(-10, -20, 1.2, 0, '#d2302f');
    m.gift(10.5, -9, 1.2, 0, '#e6b422');
    m.candycane(-5.5, -24.8, 1);
    m.candycane(5.5, -24.8, 1);
    m.snowman(12, -21, -1.2);
    for (const [x, z, l] of [[-12, -4, 1], [12, -4, 1], [-12, -23, 1]]) m.lamp(x, z, !!l);

    // ---------------------------------------------------------------- brána s tunelem (náměstí → hřbitov A)
    {
      const x1 = -26, x2 = -14;
      const stone = { mat: 'stone', color: '#d4ccbc', cap: false };
      m.box(-20, -12, 12, 4, 3.4, 'bwall', 0, stone); // severní masiv
      m.box(-20, -20, 12, 4, 3.4, 'bwall', 0, stone); // jižní masiv
      m.slab(x1, -18, x2, -14, 3.4, { t: 0.3, mat: 'stone', color: '#a29a8c' }); // klenba tunelu
      m.groundFloor(x1, -18, x2, -14, 'stone');
      DECORLIGHT(m, -20, 2.6, -16);
      m.rooms(x1, -22, x2, -10, {
        h: 3.2, y0: 3.4, mat: 'plaster', color: '#e6d8b8', cap: false,
        open: {
          N: [{ at: -23.2, w: 1.8, h: 2.4, kind: 'door' }],
          E: [{ at: -19.5, w: 1.4, y0: 1.05, h: 1.15, kind: 'window' }, { at: -13, w: 1.4, y0: 1.05, h: 1.15, kind: 'window' }],
          W: [{ at: -19.5, w: 1.4, y0: 1.05, h: 1.15, kind: 'window' }, { at: -13, w: 1.4, y0: 1.05, h: 1.15, kind: 'window' }],
          S: [],
        },
      });
      m.slab(x1, -22, x2, -10, 6.6, { mat: 'planks', color: '#7a5a3a' });
      m.roof(x1, -22, x2, -10, 6.6, { color: '#4a3a5a', gableColor: '#e6d8b8', alongX: false });
      // venkovní schodiště podél severní fasády (stoupá na západ) a podesta u dveří
      m.flight(-15.0, -9.3, 'W', 1.4, 7, 3.4 / 7, 0.9, 0, { mat: 'stone', color: '#9c968c' });
      m.box(-22.85, -9.3, 3.1, 1.4, 3.4, 'step', 0, { mat: 'stone', color: '#9c968c' });
      m.crate(-17, -17.5, 1.1, 3.4);
      m.hanglamp(-20, 5.9, -16);
    }

    // ---------------------------------------------------------------- kostel a hřbitov (A)
    m.church(-58.5, -27, 9, 18, 8);
    m.house(-58.5, -43, 9, 14, 5, { color: C[5], style: 'wood' });
    {
      const yw = { h: 1.4, t: 0.5, mat: 'stone', color: '#a49e92' };
      m.wallX(-54, -26, -10.25, { ...yw, open: [{ at: -42, w: 4, h: 1.4, kind: 'gap' }] }); // sever, brána k lávce
      m.wallX(-54, -26, -41.75, { ...yw, open: [{ at: -38, w: 4, h: 1.4, kind: 'gap' }] }); // jih, brána ze zadní ulice
      m.wallZ(-41.5, -36, -53.75, yw);
      m.wallZ(-18, -10.5, -53.75, yw);
      // terasa před kostelem
      m.terrain(-54, -31, -50.5, -21, 0.9, 0, 'stone');
      m.flight(-49.3, -26, 'W', 3, 2, 0.45, 0.6, 0, { mat: 'stone', color: '#9c968c' });
      // náhrobky
      for (const [x, z] of [[-46, -16], [-31, -16], [-43, -36]]) m.box(x, z, 0.9, 0.35, 1.0, 'bwall', 0, { mat: 'stone', color: '#8e8a84', cap: true });
      m.tree(-44, -33, 1.2);
      m.gift(-36, -24, 1.2, 0, '#d2302f');
      m.gift(-34.8, -24, 1.2, 0, '#2f7dd2');
      m.gift(-40, -20, 1.2, 0, '#2fae5a');
      m.box(-30, -30, 0.8, 4, 1.1, 'snowwall');
      m.crate(-47, -21, 1.4);
      m.lamp(-48, -13, true);
      m.lamp(-30, -40, true);
    }
    // fara – průchozí domek mezi hřbitovem a zadní ulicí
    {
      const x1 = -26.4, x2 = -14, z1 = -42, z2 = -22;
      m.rooms(x1, z1, x2, z2, {
        h: 3.6, mat: 'clapboard', color: '#5a7a9a', cap: false,
        open: { W: [D(-31), W1(-26), W1(-36)], S: [D(-21)], E: [W1(-28), W1(-35)], N: [] },
      });
      m.wallZ(-41.6, -31, -18.2, { h: 3.6, t: 0.3, mat: 'planks', color: '#8a6a4a', cap: false, open: [D(-35, 1.6)] });
      m.slab(x1, z1, x2, z2, 3.6, { mat: 'planks', color: '#6a4a30' });
      m.roof(x1, z1, x2, z2, 3.6, { color: '#2a3a4a', gableColor: '#5a7a9a', alongX: false });
      m.crate(-17, -25, 1.2);
      m.crate(-23, -38, 1.1);
      m.hanglamp(-21, 3.0, -26);
      m.hanglamp(-17, 3.0, -36);
    }
    // břeh na západě (pod lávkou)
    m.box(-34, -6.5, 5, 0.8, 1.1, 'snowwall');
    m.box(-28, -3.5, 2.6, 1.4, 1.2, 'crate');
    m.lamp(-52, -9, true);

    // ---------------------------------------------------------------- pivovar (B)
    // severní křídlo se 2 patry, průjezdem a pavlačí do dvora
    {
      const x1 = 28, x2 = 63, z1 = -16, z2 = -8;
      m.rooms(x1, z1, x2, z2, {
        h: 6.6, mat: 'plaster', color: '#c8b890', cap: false,
        open: {
          N: [{ at: 46, w: 4, h: 3.1, kind: 'gap' }, D(36), W1(32), W1(55), W2(32), W2(41), W2(55)],
          S: [{ at: 46, w: 4, h: 3.1, kind: 'gap' }, D(41), { at: 41, w: 1.6, y0: 3.4, h: 2.4, kind: 'door' }, { at: 52, w: 1.6, y0: 3.4, h: 2.4, kind: 'door' }],
          W: [],
          E: [],
        },
      });
      // stěny průjezdu (jen přízemí)
      m.wallZ(-15.6, -8.4, 43.8, { h: 3.4, mat: 'plaster', color: '#c8b890', cap: false, open: [D(-12, 1.6)] });
      m.wallZ(-15.6, -8.4, 48.2, { h: 3.4, mat: 'plaster', color: '#c8b890', cap: false, open: [D(-12, 1.6)] });
      m.slab(x1 + 0.4, z1 + 0.4, x2 - 0.4, z2 - 0.4, 3.4, { mat: 'planks', color: '#8a6440', holes: [[55.8, -10.4, 62.6, -8.4]] });
      // vnitřní schodiště ve východní části (stoupá na západ podél severní zdi)
      m.flight(56.0, -9.2, 'E', 1.5, 7, 3.4 / 7, 0.85, 0, { color: '#8a6440' });
      m.slab(x1, z1, x2, z2, 6.6, { mat: 'planks', color: '#6a4a30' });
      m.roof(x1, z1, x2, z2, 6.6, { color: '#6a2a20', gableColor: '#c8b890' });
      // pavlač
      m.slab(36.1, -17.6, 54, -16, 3.4, { t: 0.25, mat: 'planks', color: '#9a7452', snow: true });
      m.railing(36.3, -17.52, 54, -17.52, 3.4, { mat: 'wood', h: 1.3 });
      m.railing(53.92, -17.6, 53.92, -16, 3.4, { mat: 'wood', h: 1.3 });
      m.flight(29.8, -16.8, 'E', 1.6, 7, 3.4 / 7, 0.9, 0, { color: '#9a7452' });
      m.crate(32, -11, 1.2);
      m.crate(56, -13.5, 1.2);
      m.crate(31, -10.5, 1.0, 3.4);
      m.crate(41, -10, 1.2, 3.4);
      m.gift(57, -14, 1.0, 3.4, '#2fae5a');
      m.hanglamp(36, 2.7, -12);
      m.hanglamp(46, 2.7, -12);
      m.hanglamp(54, 2.7, -11);
      m.hanglamp(36, 5.9, -12);
      m.hanglamp(50, 5.9, -12);
    }
    // obvod dvora
    {
      const yw = { h: 2.6, t: 0.5, mat: 'brick', cap: true };
      m.wallZ(-42, -16, 28.25, { ...yw, open: [{ at: -28, w: 4, h: 2.6, kind: 'gap' }] });
      m.wallX(28, 54, -41.75, { ...yw, open: [{ at: 38, w: 4, h: 2.6, kind: 'gap' }] });
      m.house(58.5, -29, 9, 26, 5.5, { color: C[1], style: 'brick' });
      // B – krytí
      m.tank(34, -37, 1.7, 4.2);
      m.sleigh(47, -24, Math.PI / 2);
      m.crate(37, -25, 1.6);
      m.crate(38.6, -25, 1.6);
      m.crate(37.8, -25, 1.2, 1.6);
      m.box(45, -34, 1.2, 4, 0.9, 'log');
      m.gift(50, -38, 1.2, 0, '#9b3fd2');
      m.gift(31.5, -21, 1.2, 0, '#2f7dd2');
      m.tree(51, -20, 1.0);
      m.lamp(30.5, -40, true);
    }
    // břeh na východě (ledový brod, průjezd)
    m.box(36, -6.8, 4, 0.8, 1.1, 'snowwall');

    // bloky mezi náměstím a dvorem
    m.house(21, -17, 14, 18, 6, { color: C[0] });
    m.house(21, -36, 14, 12, 5, { color: C[3], style: 'wood' });
    m.box(20, -28, 3, 0.8, 1.1, 'snowwall');

    // ---------------------------------------------------------------- zadní ulice a spawn skřítků
    m.house(-40.5, -57, 23, 12, 5.5, { color: C[4] });
    m.house(-58, -57, 12, 12, 5, { color: C[6], style: 'wood' });
    m.house(40.5, -57, 23, 12, 5.5, { color: C[2], style: 'wood' });
    m.house(58, -57, 12, 12, 5, { color: C[7] });
    m.box(-24, -44, 4, 0.8, 1.1, 'snowwall');
    m.box(24, -44, 4, 0.8, 1.1, 'snowwall');
    m.snowman(-12, -60, 0.3);
    m.snowman(12, -60, -0.3);
    for (const [x, z, l] of [[-30, -44, 1], [30, -44, 1], [-13.5, -43, 1], [13.5, -43, 1]]) m.lamp(x, z, !!l);

    m.site('A', -40, -27, 7.5);
    m.site('B', 41, -29, 7.5);
    m.spawn('E', 0, -55, Math.PI);
    m.spawn('K', 0, 55, 0);
  },
};

// světlo pod klenbou tunelu (bez lampy, jen bodové světlo)
function DECORLIGHT(m, x, y, z) { m.light(x, y, z, 0xffb060, 18, 10); }
