// Mapa 3: Zamrzlé jezero – výšková mapa. Uprostřed jezero v kotlině (led) se zátokou k lodenici,
// na západě skalní hřbet s jeskyní, na severu vyhlídkový kopec, na východě les s hájovnou.
// A = horská chata na skalní terase (dvě patra, veranda), B = lodenice s molem v zátoce.
export default {
  id: 'jezero',
  name: 'Zamrzlé jezero',
  desc: 'Jezero v kotlině s rybářskými boudami a loděnicí, zamrzlý vodopád, zřícená strážní věž, skalní hřbet s jeskyní a vyhlídkou, vysoké návěje dělící pláň na cesty, lesní hájovna, horská chata s vyhlídkovou střechou (A) a lodenice s molem (B).',
  half: 62,
  theme: {
    sky: ['#020617', '#0f2d3a'], fog: '#0e2533', fogDensity: 0.009, ground: 'snow',
    moon: 1.4, hemi: 1.15, aurora: 1, snow: 0.6,
  },
  checkpoints: [
    { name: 'jeskyně ve hřbetu', x: -48, y: 0, z: 6 },
    { name: 'okno jeskyně nad jezerem', x: -42.5, y: 0, z: 6 },
    { name: 'hřbet – vyhlídka', x: -44, y: 4.5, z: 14 },
    { name: 'hřbet – jižní konec', x: -44, y: 4.5, z: -3 },
    { name: 'vrchol kopce', x: 0, y: 1.8, z: 34 },
    { name: 'led uprostřed', x: 0, y: 0, z: 0 },
    { name: 'molo', x: 53, y: 0.5, z: -24 },
    { name: 'chata – přízemí', x: -52, y: 1.0, z: -40 },
    { name: 'chata – patro', x: -50, y: 4.2, z: -37 },
    { name: 'veranda chaty', x: -52, y: 0.9, z: -31.5 },
    { name: 'lodenice – půda', x: 58, y: 2.7, z: -40 },
    { name: 'hájovna', x: 43, y: 0, z: 12 },
    { name: 'bouda u vleku', x: 0, y: 0, z: -29 },
    { name: 'střecha boudy u vleku', x: -2, y: 3.3, z: -28 },
    { name: 'střecha hájovny', x: 46, y: 3.5, z: 12 },
    { name: 'střecha chaty (poklopem)', x: -50, y: 7.8, z: -40 },
    { name: 'roubenka JZ', x: -24, y: 0, z: -50 },
    { name: 'roubenka JV', x: 24, y: 0, z: -50 },
    { name: 'roubenka SZ', x: -32, y: 0, z: 46 },
    { name: 'roubenka SV', x: 32, y: 0, z: 46 },
    { name: 'zřícená věž', x: -31, y: 0, z: -4 },
  ],
  build(m) {
    const H = 62;
    m.perimeter(H, 6, 'fence');
    const D = (at, w = 1.6, h = 2.4) => ({ at, w, h, kind: 'door' });
    const WIN = (at, w = 1.4, y0 = 1.0, h = 1.1) => ({ at, w, y0, h, kind: 'window' });
    const LOG = { mat: 'planks', color: '#7a5434' };

    // ================================================================ jezero v kotlině
    m.ice(-22, -12, 24, 14);
    m.ice(24, -22, 50, -8); // zátoka k lodenici
    // sněhové břehy (0,45 m) s průchody – kotlina
    for (const [x1, z1, x2, z2] of [
      [-26, 15, -12, 17], [-6, 15, 8, 17], [14, 15, 26, 17], // sever
      [12, -15, 22, -13], // jih (východní část nízká)
      [-25, -11, -23, -1], [-25, 5, -23, 13], // západ
      [25, -5, 27, 6], [28, -7, 40, -5], [30, -25, 44, -23], // východ a zátoka
    ]) m.terrain(x1, z1, x2, z2, 0.45, 0, 'snow');
    // jižní břeh: vysoké návěje (2,2 m) s průchody – střed jezera nevidí na jižní pláň
    m.terrain(-26, -15, -14, -13, 2.2, 0, 'drift');
    m.terrain(-8, -15, 6, -13, 2.2, 0, 'drift');
    // druhý stupeň břehu na rozích
    m.terrain(-24, 15.5, -16, 16.5, 0.9, 0.45, 'snow');
    m.terrain(18, 15.5, 25, 16.5, 0.9, 0.45, 'snow');
    // rybářské boudy a kryt na ledu
    m.house(-11, 3, 4, 3.5, 2.6, { color: '#8a3a2a', style: 'wood', roofColor: '#2a1a12' });
    m.house(10, 7, 4, 3.5, 2.6, { color: '#3a5a8a', style: 'wood', roofColor: '#1a2a3a' });
    m.house(4, -6, 3.5, 4, 2.6, { color: '#4d7a4a', style: 'wood', roofColor: '#1a2a1a' });
    m.box(-3, 9, 1.2, 4, 0.9, 'log');
    m.box(16, -4, 4, 1.2, 0.9, 'log');
    m.box(-16, -6, 3, 0.9, 1.0, 'snowwall');
    m.rock(20, 10, 2.5, 2, 1.3);
    m.crate(-6, -2, 1.2);
    // další rybářské boudy a loděnice v zátoce – kryt proti průhledům přes led
    m.house(-15, 9, 4, 3.5, 2.6, { color: '#7a5a2a', style: 'wood', roofColor: '#2a1a12' });
    m.house(16, -9, 4, 3.5, 2.6, { color: '#8a2a3a', style: 'wood', roofColor: '#2a1218' });
    m.house(37, -15, 6, 3.5, 3.0, { color: '#4a5a6a', style: 'wood', roofColor: '#1a222a' });

    // ================================================================ skalní práh se zamrzlým vodopádem (sever jezera)
    m.terrain(-7, 18.5, 7, 21.5, 4.0, 0, 'cliff');
    m.icefall(-5.5, 5.5, 18.5, 4.0);

    // ================================================================ zřícená strážní věž na západním břehu
    {
      // zdi různě vysoké (rozpadlé), průchody sever–jih, střílna k jezeru; bez střechy
      const st = { t: 0.6, mat: 'stone', color: '#9a948a', cap: true, plain: true };
      m.wallX(-33.5, -28.5, -1.8, { ...st, h: 5.0, open: [{ at: -31, w: 1.6, h: 2.4, kind: 'gap' }] });
      m.wallX(-33.5, -28.5, -6.2, { ...st, h: 2.8, open: [{ at: -31, w: 1.6, h: 2.4, kind: 'gap' }] });
      m.wallZ(-5.9, -2.1, -33.2, { ...st, h: 6.6 });
      m.wallZ(-5.9, -2.1, -28.8, { ...st, h: 3.6, open: [{ at: -4, w: 1.2, y0: 1.25, h: 1.1, kind: 'window' }] });
    }

    // ================================================================ západní skalní hřbet s jeskyní
    // hřbet x -61..-40, z -6..18, výška 4,5; jeskyně (chodba S–J) x -50..-46, strop 2,8
    m.terrain(-61, -6, -50, 18, 4.5, 0, 'cliff');
    m.terrain(-46, -6, -40, 4.4, 4.5, 0, 'cliff');
    m.terrain(-46, 7.6, -40, 18, 4.5, 0, 'cliff');
    m.terrain(-50, -6, -46, 18, 4.5, 2.8, 'cliff'); // strop jeskyně
    m.terrain(-46, 4.4, -40, 7.6, 4.5, 2.8, 'cliff'); // nadpraží okna k jezeru
    // kameny v jeskyni (kryt) a lucerny
    m.rock(-47.2, 12, 1.4, 1.6, 1.0);
    m.rock(-48.8, -1, 1.4, 1.4, 0.9);
    m.hanglamp(-48, 2.4, 13, 0xffb060, 10, 9);
    m.hanglamp(-48, 2.4, 1, 0xffb060, 10, 9);
    m.hanglamp(-43, 2.4, 6, 0xffb060, 8, 7);
    // terasy na hřbet: z jezera (východ, z 10..16) a od severu (x -58..-52)
    for (let i = 0; i < 9; i++) m.terrain(-31 - i, 10.5, -30 - i, 15.5, 0.5 * (i + 1), 0, 'snow'); // -31..-40, top 0.5..4.5
    for (let i = 0; i < 9; i++) m.terrain(-58.5, 27 - i, -52.5, 28 - i, 0.5 * (i + 1), 0, 'snow'); // z 28..19
    m.terrain(-58.5, 18, -52.5, 19, 4.5, 0, 'snow');
    // jižní sestup k chatě (z -6 → -15)
    for (let i = 0; i < 8; i++) m.terrain(-58, -7 - i, -51, -6 - i, 4.0 - 0.5 * i, 0, 'snow');
    // kryt nahoře na hřbetu
    m.box(-44, 16.5, 3, 1.2, 1.0, 'rock', 4.5);
    m.box(-41.8, 0, 1.2, 3, 1.0, 'rock', 4.5);
    m.box(-35, 1, 1, 5, 1.1, 'snowwall');
    m.box(-34, 22, 5, 1, 1.1, 'snowwall');

    // ================================================================ vyhlídkový kopec (sever)
    m.terrain(-14, 26, 14, 42, 0.45, 0, 'snow');
    m.terrain(-10, 28, 10, 40, 0.9, 0.45, 'snow');
    m.terrain(-6, 30, 6, 38, 1.35, 0.9, 'snow');
    m.terrain(-3, 32, 3, 36, 1.8, 1.35, 'stone');
    m.box(-8.5, 33, 1.5, 3, 1.0, 'rock', 0.9);
    m.box(5, 29, 2.5, 1.2, 0.9, 'rock', 0.9);
    m.box(0, 37.5, 3, 0.8, 0.9, 'log', 1.35);
    m.tree(0, 46, 0.9);

    // ================================================================ východní les a hájovna
    {
      const x1 = 40, z1 = 6, x2 = 52, z2 = 18;
      m.rooms(x1, z1, x2, z2, {
        h: 3.2, mat: 'planks', color: '#6b4a2c', t: 0.4,
        open: { N: [D(44), WIN(49)], S: [D(43)], W: [D(12), WIN(9)], E: [WIN(12)] },
      });
      // plochá střecha s atikou (vyhlídka nad lesem), venkovní schody podél jižní stěny (stoupají na západ)
      m.slab(x1, z1, x2, z2, 3.5, { t: 0.3, mat: 'planks', color: '#5a3e26', snow: true });
      const at = { y0: 3.5, t: 0.3, mat: 'planks', color: '#6b4a2c', cap: true };
      m.wallX(x1, x2, z2 - 0.15, { ...at, h: 1.8 });
      m.wallX(x1, x2, z1 + 0.15, { ...at, h: 1.3, open: [{ at: 45.65, w: 1.6, h: 1.3, kind: 'gap' }] });
      m.wallZ(z1 + 0.3, z2 - 0.3, x1 + 0.15, { ...at, h: 1.8 });
      m.wallZ(z1 + 0.3, z2 - 0.3, x2 - 0.15, { ...at, h: 1.3 });
      m.flight(51.5, 5.25, 'W', 1.4, 7, 0.5, 0.9, 0, LOG);
      m.box(49, 14, 1.2, 1.2, 1.6, 'bwall', 3.5, { mat: 'stone', color: '#a49e92', cap: true }); // komín
      m.wallZ(6.4, 17.6, 46, { h: 3.2, t: 0.3, mat: 'planks', color: '#7a5434', cap: false, open: [D(10.5), D(15)] });
      m.crate(42, 8, 1.2);
      m.box(50, 15.5, 2.4, 1.0, 1.0, 'crate');
      m.hanglamp(43, 2.8, 12, 0xffc080, 12, 9);
      m.hanglamp(49, 2.8, 12, 0xffc080, 12, 9);
    }
    m.terrain(54, 22, 61, 34, 0.45, 0, 'snow');
    m.terrain(56, 24, 61, 32, 0.9, 0.45, 'snow');
    m.terrain(28, 22, 36, 28, 0.45, 0, 'snow');
    m.box(38, -2, 1.2, 5, 0.9, 'log');
    m.box(55, 0, 5, 1.2, 0.9, 'log');
    m.rock(33, 12, 3, 2.5, 2.4);
    m.rock(57, 12, 2.5, 3, 1.5);

    // ================================================================ stanoviště A – horská chata na skalní terase
    {
      // skalní útes za chatou
      m.terrain(-61, -61, -48, -47, 5.5, 0, 'cliff');
      m.terrain(-48, -61, -40, -52, 3.0, 0, 'cliff');
      // terasa pod chatou (0,9) + schod (0,45)
      m.terrain(-58, -47, -44, -34, 0.9, 0, 'stone');
      m.terrain(-44, -47, -43, -34, 0.45, 0, 'stone');
      // veranda na sever (dřevěné molo jako podlaha)
      m.box(-51, -31.5, 14, 5, 0.9, 'pier');
      m.flight(-45.5, -27.6, 'S', 2, 2, 0.45, 0.7, 0, { mat: 'planks' }); // schody na verandu (stoupají na jih)
      m.railing(-58, -29.08, -46.5, -29.08, 0.9);
      m.railing(-44.08, -34, -44.08, -29.5, 0.9);
      // chata: x -57..-45, z -46..-34, dvě patra (podlaha patra 4,2)
      const cx1 = -57, cz1 = -46, cx2 = -45, cz2 = -34, y0 = 0.9;
      m.slab(cx1 + 0.4, cz1 + 0.4, cx2 - 0.4, cz2 - 0.4, 1.0, { t: 0.1, mat: 'planks', color: '#7a5434' });
      m.rooms(cx1, cz1, cx2, cz2, {
        y0, h: 6.6, mat: 'planks', color: '#6a4426', t: 0.4,
        open: {
          N: [D(-52, 1.6, 2.4), WIN(-48), WIN(-55)],
          E: [D(-40, 1.6, 2.4), WIN(-37), WIN(-44), WIN(-37, 1.4, 4.15, 1.15), WIN(-43, 1.4, 4.15, 1.15)],
          S: [],
          W: [WIN(-40)],
        },
      });
      // strop přízemí = podlaha patra, otvor pro schody u jižní zdi
      m.slab(cx1 + 0.4, cz1 + 0.4, cx2 - 0.4, cz2 - 0.4, 4.2, { t: 0.3, mat: 'planks', color: '#6a4a2c', holes: [[-56.7, -45.6, -47.4, -43.6]] });
      m.flight(-47.6, -44.6, 'W', 1.6, 8, (4.2 - 1.0) / 8, 1.1, 1.0, LOG);
      m.railing(-54.5, -43.52, -47.4, -43.52, 4.2);
      // plochá střecha s vyhlídkou: poklop nad schodištěm podél severní zdi (stoupá na východ)
      m.slab(cx1, cz1, cx2, cz2, 7.8, { t: 0.3, mat: 'planks', color: '#5a3e26', snow: true, holes: [[-55.9, -36.1, -48.0, -34.4]] });
      m.flight(-55.5, -35.2, 'E', 1.5, 8, 3.6 / 8, 0.9, 4.2, LOG);
      m.railing(-55.9, -36.18, -48.6, -36.18, 7.8, { h: 1.3 });
      m.railing(-55.98, -36.1, -55.98, -34.4, 7.8, { h: 1.3 });
      // atika: západ a jih vysoko (útes a plot za chatou), sever a východ po prsa
      const at = { y0: 7.8, t: 0.3, mat: 'planks', color: '#6a4426', cap: true };
      m.wallX(cx1, cx2, cz2 - 0.15, { ...at, h: 1.3 });
      m.wallX(cx1, cx2, cz1 + 0.15, { ...at, h: 2.0 });
      m.wallZ(cz1 + 0.3, cz2 - 0.3, cx1 + 0.15, { ...at, h: 2.0 });
      m.wallZ(cz1 + 0.3, cz2 - 0.3, cx2 - 0.15, { ...at, h: 1.8 });
      m.box(-52, -42, 1.2, 1.2, 1.6, 'bwall', 7.8, { mat: 'stone', color: '#a49e92', cap: true }); // komín
      // vybavení
      m.box(-55.5, -37, 2, 1.2, 0.9, 'crate', 1.0);
      m.crate(-47, -36, 1.0, 1.0);
      m.crate(-55.6, -40, 1.0, 4.2);
      m.box(-48, -38.5, 2.4, 1.0, 0.9, 'crate', 4.2);
      m.hanglamp(-51, 3.6, -39, 0xffc080, 20, 12);
      m.hanglamp(-51, 7.0, -39, 0xffc080, 18, 11);
      // kryt na stanovišti (na zemi)
      m.box(-36, -27.5, 1.2, 4, 0.9, 'log');
      m.box(-32, -38, 4, 1.2, 0.9, 'log');
      m.gift(-39, -35, 1.3, 0, '#d2302f');
      m.gift(-37.7, -35, 1.3, 0, '#e6b422');
      m.gift(-38.35, -35, 1.0, 1.3, '#2fae5a');
      m.crate(-30, -30, 1.4);
      m.sleigh(-41, -42, Math.PI / 2);
      m.tree(-28, -42, 1.2);
      m.lamp(-42, -30, true);
    }

    // ================================================================ stanoviště B – lodenice s molem
    {
      const x1 = 47, z1 = -46, x2 = 61, z2 = -30;
      m.rooms(x1, z1, x2, z2, {
        h: 5.4, mat: 'planks', color: '#4a5a6a', t: 0.4,
        open: {
          N: [{ at: 53, w: 4.2, h: 3.6, kind: 'gap' }, WIN(58.5, 1.4, 3.2, 1.0)],
          W: [D(-38, 2.2, 2.6), WIN(-34), WIN(-43)],
          S: [D(51, 1.6, 2.4)],
          E: [],
        },
      });
      m.slab(x1, z1, x2, z2, 5.7, { t: 0.3, mat: 'planks', color: '#3a4450' });
      m.roof(x1, z1, x2, z2, 5.7, { color: '#2a3440', gable: 'planks', gableColor: '#4a5a6a', roofH: 2.8, alongX: false });
      // půda (podest) podél východní zdi se schody
      m.slab(56, -45.6, 60.6, -36.1, 2.7, { t: 0.3, mat: 'planks', color: '#6a5a48' });
      m.flight(59.8, -31, 'S', 1.4, 6, 2.7 / 6, 0.85, 0, LOG); // schody podél východní zdi na půdu
      m.railing(55.92, -45.6, 55.92, -36.1, 2.7);
      m.railing(56, -36.18, 59.0, -36.18, 2.7);
      m.crate(59.5, -44.5, 1.0, 2.7);
      // lodní skluz: molo dovnitř lodenice a ven do zátoky
      m.box(53, -24, 3.6, 12, 0.5, 'pier');
      m.box(53, -33, 3.6, 6, 0.5, 'pier');
      m.box(47, -20, 8, 2.2, 0.5, 'pier');
      // kryt
      m.crate(49.5, -43.5, 1.4);
      m.crate(49.5, -42.1, 1.4);
      m.crate(49.5, -42.8, 1.0, 1.4);
      m.box(50, -36, 1.0, 3.0, 0.9, 'log');
      m.hanglamp(51, 4.6, -40, 0xffd8a0, 22, 14);
      m.hanglamp(53, 4.6, -33, 0xffd8a0, 18, 12);
      m.hanglamp(58.3, 4.9, -41, 0xffd8a0, 14, 9);
      // venku na stanovišti
      m.crate(38, -26, 1.4);
      m.crate(42, -38, 1.4);
      m.crate(43.4, -38, 1.4);
      m.crate(42.7, -38, 1.0, 1.4);
      m.box(34, -34, 1.2, 4, 0.9, 'log');
      m.gift(40, -30, 1.3, 0, '#9b3fd2');
      m.tree(31, -40, 1.1);
      m.lamp(44, -27, true);
    }

    // ================================================================ jih (Skřítci): vlek a bouda
    {
      m.rooms(-5, -32, 5, -26, {
        h: 3.0, mat: 'planks', color: '#8a5a34', t: 0.4,
        open: { N: [WIN(-3)], W: [D(-29)], E: [D(-29)], S: [WIN(-2), WIN(2)] },
      });
      // plochá střecha: jižní atika vysoká (bez výhledu na spawn skřítků), schody podél severní stěny (stoupají na východ)
      m.slab(-5, -32, 5, -26, 3.3, { t: 0.3, mat: 'planks', color: '#5a3e26', snow: true });
      const at = { y0: 3.3, t: 0.3, mat: 'planks', color: '#8a5a34', cap: true };
      m.wallX(-5, 5, -31.85, { ...at, h: 1.8 });
      m.wallX(-5, 5, -26.15, { ...at, h: 1.3, open: [{ at: 0.65, w: 1.5, h: 1.3, kind: 'gap' }] });
      m.wallZ(-31.7, -26.3, -4.85, { ...at, h: 1.3 });
      m.wallZ(-31.7, -26.3, 4.85, { ...at, h: 1.3 });
      m.flight(-4.5, -25.3, 'E', 1.2, 7, 3.3 / 7, 0.8, 0, LOG);
      m.hanglamp(0, 2.6, -29, 0xffc080, 10, 8);
      m.crate(3.2, -30.6, 1.0);
    }
    m.pylon(-20, -24);
    m.pylon(-20, 36);
    cabin(m, -24, -50, 8, 7, '#8a5a34', { N: [D(-26)], E: [D(-50)] });
    cabin(m, 24, -50, 8, 7, '#8a5a34', { N: [D(26)], W: [D(-50)] });
    m.box(-12, -40, 5, 1, 1.1, 'snowwall');
    m.box(14, -38, 5, 1, 1.1, 'snowwall');
    m.box(0, -18, 8, 1, 1.1, 'snowwall');
    m.rock(-20, -34, 2.5, 2.5, 1.4);
    m.rock(-10, -22, 2.5, 4.5, 2.6); // skalní výchozy na jižní pláni (lámou průhled A ↔ B)
    m.rock(10, -23, 2.5, 4.5, 2.6);
    m.rock(22, -30, 3, 2, 1.5);
    m.terrain(-34, -22, -26, -17, 0.45, 0, 'snow');
    m.terrain(26, -46, 32, -36, 0.45, 0, 'snow');
    m.snowman(10, -44, Math.PI);

    // ================================================================ sever (Krampusové)
    cabin(m, -32, 46, 9, 8, '#7a4a24', { S: [D(-30)], E: [D(46)] });
    cabin(m, 32, 46, 9, 8, '#7a4a24', { S: [D(30)], W: [D(46)] });
    // vysoké sněhové návěje (2 m) dělí severní pláň na cesty
    m.terrain(-25, 29.2, -19, 30.8, 2.0, 0, 'drift');
    m.terrain(21, 31.2, 27, 32.8, 2.0, 0, 'drift');
    m.snowman(-12, 48, 0.4);
    m.pylon(-20, 50);

    // les – stromy bez ozdob
    const pines = [
      [-36, 34, 1.1], [-44, 30, 0.9], [-50, 40, 1.1], [-56, 52, 1], [-40, 54, 0.9], [-28, 24, 0.9],
      [38, 24, 1], [30, 36, 1], [48, 26, 0.9], [44, 34, 0.9], [50, 44, 1], [56, 54, 1], [40, 56, 0.9], [34, 2, 1.1], [56, -8, 1.1], [44, -4, 1],
      [-14, 22, 0.8], [16, 24, 0.8], [-30, -48, 1], [-8, -48, 0.9], [8, -52, 0.9], [36, -54, 1], [-36, -56, 1],
      [-30, -26, 0.9], [20, -20, 0.9], [56, -54, 1], [18, -24, 0.8],
    ];
    for (const [x, z, s] of pines) m.pine(x, z, s);
    m.tree(-22, 40, 0.9);

    for (const [x, z, l] of [[-26, -18, 1], [22, -18, 1], [-24, 18, 1], [24, 18, 1], [0, -36, 1], [0, 24, 1], [-40, 24, 0], [40, 22, 1], [-14, -52, 0], [14, -54, 0]]) m.lamp(x, z, !!l);

    m.site('A', -36, -35, 7.5);
    m.site('B', 40, -32, 7.5);
    m.spawn('E', 0, -55, Math.PI);
    m.spawn('K', 0, 55, 0);
  },
};

// Průchozí roubenka: dveře podle `open`, strop, sedlová střecha, lampa a bedna uvnitř.
function cabin(m, cx, cz, w, d, color, open) {
  const x1 = cx - w / 2, x2 = cx + w / 2, z1 = cz - d / 2, z2 = cz + d / 2;
  m.rooms(x1, z1, x2, z2, { h: 3.0, mat: 'planks', color, t: 0.4, open });
  m.slab(x1, z1, x2, z2, 3.3, { t: 0.3, mat: 'planks', color: '#5a3e26' });
  m.roof(x1 - 0.3, z1 - 0.3, x2 + 0.3, z2 + 0.3, 3.3, { color: '#3a2a1a', gable: 'planks', gableColor: color, roofH: 2.2 });
  m.crate(x1 + 1.2, z1 + 1.2, 1.0);
  m.box(x2 - 1.4, z2 - 0.9, 1.8, 0.8, 0.9, 'crate');
  m.hanglamp(cx, 2.6, cz, 0xffc080, 10, 8);
}
