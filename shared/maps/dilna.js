// Mapa 2: Santova dílna – průmyslový areál, většina boje uvnitř budov.
// Sever: nádraží s vagony (spawn Krampusů). Střed: výrobní hala s pásy, ochozy a lávkou přes halu.
// Západ: sklad s regály (bludiště) → západní dvůr s kontejnery a průduchem → balírna (A) s galerií.
// Východ: kotelna a nakládací rampa → hangár se saněmi (B) a kanceláří mistra v patře. Jih: expedice a vrátnice.
export default {
  id: 'dilna',
  name: 'Santova dílna',
  desc: 'Tovární areál: nádraží s vagony, výrobní hala s pásy, ochozy a lávkou, sklad s bludištěm regálů, průduch do balírny (A) a hangár se saněmi a kanceláří v patře (B). Hodně boje uvnitř na krátkou vzdálenost.',
  half: 58,
  theme: {
    sky: ['#05060f', '#2a1f3a'], fog: '#221a30', fogDensity: 0.012, ground: 'yard',
    moon: 0.9, hemi: 1.0, aurora: 0, snow: 0.7, warm: true,
  },
  checkpoints: [
    { name: 'západní ochoz haly', x: -14.2, y: 3.9, z: -6 },
    { name: 'lávka přes halu', x: 0, y: 3.9, z: 3.2 },
    { name: 'východní ochoz haly', x: 14.2, y: 3.9, z: 12 },
    { name: 'průduch do balírny', x: -52, y: 0, z: -11, crouch: true },
    { name: 'galerie v balírně', x: -27, y: 3.0, z: -18 },
    { name: 'kancelář v hangáru', x: 34, y: 3.6, z: -40 },
    { name: 'nakládací rampa', x: 17.5, y: 1.2, z: 6 },
    { name: 'dispečink na rampě', x: 18.5, y: 1.2, z: 11 },
    { name: 'střecha dispečinku', x: 18.0, y: 4.2, z: 12 },
    { name: 'střecha kontejneru (výskokem po bednách)', x: -42, y: 2.6, z: -2, jump: true },
    { name: 'sklad – uličky', x: -43.5, y: 0, z: 26 },
    { name: 'vrátnice', x: 1, y: 0, z: -29 },
    { name: 'střecha vrátnice', x: -2, y: 3.7, z: -29 },
    { name: 'kotelna – podesta', x: 55, y: 3.65, z: 16.5 },
    { name: 'střecha kotelny (poklopem)', x: 44, y: 7.3, z: 22 },
    { name: 'kotelna – přízemí', x: 44, y: 0, z: 10 },
    { name: 'balírna – přízemí', x: -40, y: 0, z: -40 },
    { name: 'hangár – přízemí', x: 46, y: 0, z: -40 },
  ],
  build(m) {
    const H = 58;
    m.perimeter(H, 10, 'brickwall');
    const D = (at, w = 3, h = 3.2) => ({ at, w, h, kind: 'door' });
    const HW = (at, w = 2.2, y0 = 4.8, h = 1.15) => ({ at, w, y0, h, kind: 'window' });
    const WIN = (at, w = 1.6) => ({ at, w, y0: 1.25, h: 1.15, kind: 'window' });
    const RAIL = { mat: 'metal' };
    const STEEL = { mat: 'metal', color: '#5a6068' };

    // ================================================================ výrobní hala (střed)
    {
      const x1 = -16, x2 = 16, z1 = -12, z2 = 18, h = 8;
      m.rooms(x1, z1, x2, z2, {
        h, t: 0.5, mat: 'brick', cap: false, floor: 'concrete',
        open: {
          N: [D(0, 4, 3.6), HW(-10), HW(-4), HW(5), HW(10)],
          S: [D(0, 4, 3.6), HW(-10), HW(10)],
          W: [D(8), HW(-7), HW(1), HW(13)],
          E: [D(-8), HW(-2), HW(5), HW(13)],
        },
      });
      m.slab(x1, z1, x2, z2, h + 0.3, { t: 0.3, mat: 'metal', color: '#4a5058', snow: true });
      // ochozy podél západní a východní zdi + lávka napříč halou (rošt, horní hrana 3,9)
      const cw = 3.9;
      m.slab(-15.5, -11.5, -13, 17.5, cw, { t: 0.3, mat: 'grate' });
      m.slab(13, -11.5, 15.5, 17.5, cw, { t: 0.3, mat: 'grate' });
      m.slab(-13, 2, 13, 4.4, cw, { t: 0.3, mat: 'grate' });
      // zábradlí (kulky jím projdou)
      m.railing(-13.08, -11.5, -13.08, 2, cw, RAIL);
      m.railing(-13.08, 4.4, -13.08, 9.6, cw, RAIL);
      m.railing(-13.08, 11.0, -13.08, 17.5, cw, RAIL);
      m.railing(13.08, -11.5, 13.08, -9.0, cw, RAIL);
      m.railing(13.08, -7.6, 13.08, 2, cw, RAIL);
      m.railing(13.08, 4.4, 13.08, 17.5, cw, RAIL);
      m.railing(-13, 2.08, 13, 2.08, cw, RAIL);
      m.railing(-13, 4.32, 13, 4.32, cw, RAIL);
      // kovová schodiště na ochozy
      m.flight(-4.45, 10.3, 'W', 1.4, 9, cw / 9, 0.95, 0, STEEL);
      m.flight(4.45, -8.3, 'E', 1.4, 9, cw / 9, 0.95, 0, STEEL);
      // podpěry lávky
      for (const x of [-6, 6]) m.box(x, 3.2, 0.5, 0.5, 3.6, 'bwall', 0, { mat: 'metal', color: '#4a5058', cap: false });
      // výroba
      m.box(-4, -4, 14, 1.6, 1.0, 'conveyor');
      m.box(4, 13, 12, 1.6, 1.0, 'conveyor');
      m.box(10, -4.5, 3, 3, 2.6, 'machine');
      m.box(-9, 14.5, 3, 3, 2.6, 'machine');
      m.box(-9, -9.5, 2.6, 2.6, 2.4, 'machine');
      m.crate(8, 8, 1.4);
      m.crate(-3, 7.5, 1.4);
      m.crate(-3, 7.5, 1.0, 1.4);
      m.crate(11, 1, 1.2);
      m.gift(-12, 0, 1.2, 0, '#d2302f');
      m.crate(-14.2, -9, 1.0, cw);
      m.crate(14.2, 15, 1.0, cw);
      for (const [x, z] of [[-8, -4], [8, -4], [-8, 10], [8, 10], [0, 16]]) m.hanglamp(x, 6.6, z, 0xffb870, 20, 14);
    }

    // ================================================================ sklad s regály (severozápad)
    {
      const x1 = -57, x2 = -26, z1 = 8, z2 = 34;
      m.rooms(x1, z1, x2, z2, {
        h: 6, mat: 'corrugated', color: '#6a7a8a', cap: false, floor: 'concrete',
        open: {
          N: [D(-47, 2.6), D(-33, 2.6)],
          S: [D(-42, 2.6)],
          E: [D(21, 2.6), HW(14, 2, 3.65, 1.15), HW(28, 2, 3.65, 1.15)],
          W: [],
        },
      });
      m.slab(x1, z1, x2, z2, 6.3, { t: 0.3, mat: 'metal', color: '#5a6470' });
      m.roof(x1, z1, x2, z2, 6.3, { color: '#4a5a6a', gable: 'corrugated', gableColor: '#6a7a8a', roofH: 2.2, chimney: false });
      // regály – bludiště uliček
      for (const [x, z, w, d] of [
        [-51, 13.5, 1.2, 8], [-51, 25, 1.2, 8], [-46, 13.5, 1.2, 8], [-41, 25.5, 1.2, 9], [-36, 13.5, 1.2, 8],
        [-36, 26, 1.2, 6], [-31, 14, 1.2, 9], [-46.5, 30.5, 5, 1.2], [-30.5, 24, 5, 1.2],
      ]) m.shelf(x, z, w, d, 3.2);
      m.crate(-43.5, 19, 1.4);
      m.crate(-33.5, 31, 1.2);
      m.crate(-28.5, 10.5, 1.4);
      m.gift(-48.5, 20.5, 1.2, 0, '#2fae5a');
      for (const [x, z] of [[-48, 20], [-34, 20], [-41, 11], [-41, 31]]) m.hanglamp(x, 5.2, z, 0xfff0d0, 14, 11);
    }

    // ================================================================ západní dvůr (kontejnery, průduch)
    m.container(-42, -2, 6.5, 2.6, '#c8102e');
    m.crate(-44.2, -4.2, 0.9);
    m.crate(-43.2, -4.2, 1.8);
    m.container(-30, -7, 2.6, 6.5, '#2f7dd2');
    m.container(-50, 3.5, 6.5, 2.6, '#1f8a45');
    m.container(-22, 3, 2.6, 6.5, '#d9a441');
    m.box(-36, 5.5, 4, 0.8, 1.1, 'snowwall');
    m.tank(-25, -9, 1.4, 4);
    // průduch (krčení, 1,3 m) ze dvora do balírny
    m.box(-52.75, -11.5, 0.2, 11, 1.5, 'duct');
    m.box(-51.25, -11.5, 0.2, 11, 1.5, 'duct');
    m.box(-52, -11.5, 1.7, 11, 0.2, 'duct', 1.3);
    // zídka s dveřmi mezi dvorem a expedicí
    m.wallX(-24, -16, -13, { h: 4, t: 0.4, mat: 'brick', open: [D(-20, 2, 2.6)] });
    for (const [x, z, l] of [[-36, -10, 1], [-54, 6, 1], [-20, 6, 0]]) m.lamp(x, z, !!l);

    // ================================================================ balírna – stanoviště A
    {
      const x1 = -57, x2 = -24, z1 = -44, z2 = -14;
      m.rooms(x1, z1, x2, z2, {
        h: 6.5, mat: 'brick', cap: false, floor: 'concrete',
        open: {
          N: [D(-42), { at: -52, w: 1.3, h: 1.3, kind: 'gap' }, WIN(-34), WIN(-29)],
          E: [D(-25, 3), WIN(-34)],
          S: [D(-38), WIN(-48), WIN(-30)],
          W: [],
        },
      });
      m.slab(x1, z1, x2, z2, 6.8, { t: 0.3, mat: 'metal', color: '#5a6470' });
      m.roof(x1, z1, x2, z2, 6.8, { color: '#7a3a2a', gable: 'brick', roofH: 2.6, alongX: false });
      // galerie v SV rohu se schody
      m.slab(-31, -22, -24.4, -14.4, 3.0, { t: 0.3, mat: 'grate' });
      m.railing(-31, -21.92, -24.4, -21.92, 3.0, RAIL);
      m.railing(-30.92, -22, -30.92, -21.1, 3.0, RAIL);
      m.railing(-30.92, -19.5, -30.92, -14.4, 3.0, RAIL);
      m.flight(-37.3, -20.3, 'E', 1.4, 7, 3.0 / 7, 0.9, 0, STEEL);
      m.box(-25.5, -21.6, 0.3, 0.3, 2.7, 'bwall', 0, { mat: 'metal', color: '#4a5058', cap: false });
      // regály a balicí linka
      m.shelf(-55.6, -24, 1.2, 7, 3.2);
      m.shelf(-55.6, -36, 1.2, 7, 3.2);
      m.box(-46.5, -38.5, 11, 1.6, 1.0, 'conveyor');
      m.box(-50, -31, 2.6, 2.6, 2.4, 'machine');
      // krytí na stanovišti
      m.gift(-45, -26, 1.3, 0, '#d2302f');
      m.gift(-45, -24.7, 1.3, 0, '#2fae5a');
      m.gift(-45, -25.35, 1.0, 1.3, '#e6b422');
      m.crate(-38, -32, 1.6);
      m.crate(-36.4, -32, 1.6);
      m.crate(-37.2, -32, 1.2, 1.6);
      m.crate(-40, -21, 1.4);
      m.box(-34, -26, 3.2, 1.0, 1.0, 'crate');
      m.gift(-48, -20, 1.2, 0, '#2f7dd2');
      for (const [x, z] of [[-48, -22], [-40, -29], [-32, -36], [-48, -36]]) m.hanglamp(x, 5.6, z, 0xffd8a0, 16, 12);
    }

    // ================================================================ nádraží (sever, Krampusové)
    m.rails(-57, 40, 57, 40);
    m.wagon(-43, 40, 12, true, '#8a2a22');
    m.wagon(-24, 40, 10, true, '#2a5a8a', true);
    m.wagon(25, 40, 12, true, '#2a6a3a');
    m.wagon(44, 40, 10, true, '#8a6a2a', true);
    m.sleigh(-12, 47, 0);
    m.crate(13, 46, 1.4);
    m.crate(14.4, 46, 1.4);
    m.crate(13.7, 46, 1.0, 1.4);
    m.candycane(-8, 36, 1.2);
    m.candycane(8, 36, 1.2);
    m.snowman(-30, 52, 0.5);
    m.tank(-50, 50, 2.2, 6);
    m.tank(50, 50, 2.2, 6);
    for (const [x, z, l] of [[-20, 46, 1], [20, 46, 1], [0, 36, 1], [-40, 46, 0], [40, 46, 0]]) m.lamp(x, z, !!l);
    // nádvoří před halou
    m.gift(-6, 24, 1.2, 0, '#9b3fd2');
    m.gift(6, 26, 1.2, 0, '#2fae5a');
    m.box(-12, 28, 5, 0.8, 1.1, 'snowwall');
    m.box(12, 29, 5, 0.8, 1.1, 'snowwall');
    m.box(-21, 22, 0.8, 5, 1.1, 'snowwall');
    m.crate(23, 22, 1.4);
    m.tree(0, 30, 1.0);
    m.lamp(-20, 12, true);
    m.lamp(22, 14, true);

    // ================================================================ kotelna (severovýchod)
    {
      const x1 = 30, x2 = 57, z1 = 6, z2 = 30;
      m.rooms(x1, z1, x2, z2, {
        h: 7, mat: 'brick', cap: false, floor: 'concrete',
        open: { W: [D(18), WIN(12), WIN(25)], S: [D(44), WIN(36)], N: [D(38), WIN(48)], E: [] },
      });
      // střecha s poklopem: dvě ramena ocelového schodiště u východní zdi (podesta 3,65)
      m.slab(x1, z1, x2, z2, 7.3, { t: 0.3, mat: 'metal', color: '#4a5058', snow: true, holes: [[52.9, 7.6, 54.6, 14.6]] });
      m.flight(55.5, 8.0, 'N', 1.5, 8, 3.65 / 8, 0.9, 0, STEEL);
      m.slab(53.0, 15.2, 56.6, 17.6, 3.65, { t: 0.3, mat: 'grate' });
      m.railing(53.0, 17.52, 56.6, 17.52, 3.65, RAIL);
      m.railing(53.08, 15.2, 53.08, 17.6, 3.65, RAIL);
      m.flight(53.75, 15.2, 'S', 1.5, 8, 3.65 / 8, 0.9, 3.65, STEEL);
      m.railing(52.82, 9.0, 52.82, 14.6, 7.3, { mat: 'metal', h: 1.3 });
      m.railing(52.9, 14.68, 54.6, 14.68, 7.3, { mat: 'metal', h: 1.3 });
      // atika: sever vysoko (bez výhledu na spawn Krampusů), jinak po prsa
      const at = { y0: 7.3, t: 0.3, mat: 'brick', cap: true };
      m.wallX(x1, x2, z2 - 0.15, { ...at, h: 1.8 });
      m.wallX(x1, x2, z1 + 0.15, { ...at, h: 1.3 });
      m.wallZ(z1 + 0.3, z2 - 0.3, x1 + 0.15, { ...at, h: 1.8 });
      m.wallZ(z1 + 0.3, z2 - 0.3, x2 - 0.15, { ...at, h: 1.3 });
      m.box(35, 25, 1.8, 1.8, 7.0, 'bwall', 7.3, { mat: 'brick', cap: true }); // komín kotelny
      m.box(44, 16, 3.2, 1.6, 1.5, 'machine', 7.3); // ventilátor na střeše (kryt, nedá se na něj vyskočit)
      m.light(44, 9.5, 18, 0xffb070, 14, 14);
      m.tank(40, 13, 2.2, 6);
      m.tank(50, 23, 2.2, 6);
      m.tank(51, 12, 1.6, 4.5);
      m.box(37, 24, 3, 3, 2.6, 'machine');
      m.crate(46, 17, 1.4);
      m.crate(34, 9, 1.2);
      for (const [x, z] of [[36, 18], [46, 18]]) m.hanglamp(x, 5.8, z, 0xffa860, 16, 12);
    }

    // ================================================================ východní dvůr a nakládací rampa
    m.box(18.5, 8, 4, 16, 1.2, 'floor', 0, { mat: 'concrete', color: '#9a9690' });
    m.flight(18.5, -2.1, 'N', 3.6, 3, 0.4, 0.7, 0, { mat: 'concrete' });
    m.flight(18.5, 18.1, 'S', 3.6, 3, 0.4, 0.7, 0, { mat: 'concrete' });
    // dispečink na rampě (průchozí budka) s plochou střechou; schody na střechu po rampě (stoupají na sever)
    {
      const x1 = 16.5, x2 = 20.5, z1 = 9.0, z2 = 14.5, y0 = 1.2, h = 2.7;
      m.rooms(x1, z1, x2, z2, {
        y0, h, t: 0.3, mat: 'corrugated', color: '#c8a040', cap: false,
        open: { N: [D(18.5, 1.6, 2.3)], W: [D(11.75, 1.6, 2.3)], E: [WIN(11.75, 1.6)], S: [] },
      });
      m.slab(x1, z1, x2, z2, y0 + h + 0.3, { t: 0.3, mat: 'metal', color: '#5a6470', snow: true });
      const top = y0 + h + 0.3;
      const at = { y0: top, t: 0.25, mat: 'metal', color: '#6a7078', cap: true };
      m.wallX(x1, x2, z2 - 0.125, { ...at, h: 1.8 });
      m.wallX(x1, x2, z1 + 0.125, { ...at, h: 1.3, open: [{ at: 19.8, w: 1.3, h: 1.3, kind: 'gap' }] });
      m.wallZ(z1 + 0.25, z2 - 0.25, x1 + 0.125, { ...at, h: 1.3 });
      m.wallZ(z1 + 0.25, z2 - 0.25, x2 - 0.125, { ...at, h: 1.3 });
      m.flight(19.8, 3.8, 'N', 1.2, 6, (top - y0) / 6, 0.8, y0, STEEL);
      m.box(17.3, 13.6, 1.2, 0.8, 0.9, 'crate', y0);
      m.hanglamp(18.5, 3.5, 11.75, 0xffe0b0, 5, 6);
    }
    m.container(25, -5, 2.6, 6.5, '#2f7dd2');
    m.container(37, -2, 6.5, 2.6, '#c8102e');
    m.container(37, -2, 6.5, 2.6, '#8d5aa6', 2.6);
    m.container(50, -7, 6.5, 2.6, '#1f8a45');
    m.crate(31, -3.7, 1.2);
    m.crate(31, -3.7 + 1.2, 1.2);
    m.crate(44, 2.5, 1.4);
    m.wallX(16, 28, -13, { h: 7.5, t: 0.4, mat: 'brick', open: [D(22, 2, 2.6)] });
    for (const [x, z, l] of [[28, 3, 1], [46, -11, 1], [55, 2, 0]]) m.lamp(x, z, !!l);

    // ================================================================ hangár se saněmi – stanoviště B
    {
      const x1 = 28, x2 = 57, z1 = -44, z2 = -14;
      m.rooms(x1, z1, x2, z2, {
        h: 8, mat: 'corrugated', color: '#5a6a7a', cap: false, floor: 'concrete',
        open: {
          N: [{ at: 43, w: 12, h: 6, kind: 'gap' }, HW(32, 2, 5), HW(53, 2, 5)],
          W: [D(-30)],
          S: [D(51)],
          E: [],
        },
      });
      m.slab(x1, z1, x2, z2, 8.3, { t: 0.3, mat: 'metal', color: '#5a6470' });
      m.roof(x1, z1, x2, z2, 8.3, { color: '#3a4450', gable: 'corrugated', gableColor: '#5a6a7a', roofH: 2.0, alongX: false, chimney: false });
      // kancelář mistra v patře (JZ roh)
      m.slab(28.4, -43.6, 40, -37, 3.6, { t: 0.3, mat: 'planks', color: '#8a6a48' });
      m.wallX(28.4, 40, -37.15, { y0: 3.6, h: 3.0, t: 0.3, mat: 'plaster', color: '#d8d0c0', cap: false, open: [{ at: 31, w: 1.6, y0: 0.95, h: 1.15, kind: 'window' }, { at: 34.5, w: 1.6, y0: 0.95, h: 1.15, kind: 'window' }, { at: 38.5, w: 1.6, h: 2.4, kind: 'door' }] });
      m.wallZ(-43.6, -37.3, 39.85, { y0: 3.6, h: 3.0, t: 0.3, mat: 'plaster', color: '#d8d0c0', cap: false, open: [{ at: -40.5, w: 1.6, y0: 0.95, h: 1.15, kind: 'window' }] });
      m.box(39.6, -37.3, 0.4, 0.4, 3.3, 'bwall', 0, { mat: 'metal', color: '#4a5058', cap: false });
      // schodiště a podesta před kanceláří
      m.slab(37, -37, 40, -35.6, 3.6, { t: 0.3, mat: 'grate' });
      m.flight(47.2, -36.3, 'W', 1.4, 8, 0.45, 0.9, 0, STEEL);
      m.railing(37, -35.68, 40, -35.68, 3.6, RAIL);
      m.railing(37.08, -37, 37.08, -35.6, 3.6, RAIL);
      m.crate(30, -42, 1.0, 3.6);
      m.hanglamp(34, 6.1, -40, 0xfff0d0, 12, 8);
      // saně a krytí
      m.sleigh(44, -26, 0);
      m.crate(38, -24, 1.6);
      m.crate(38, -22.4, 1.6);
      m.crate(38, -23.2, 1.2, 1.6);
      m.gift(50, -30, 1.3, 0, '#9b3fd2');
      m.gift(51.3, -30, 1.3, 0, '#d2302f');
      m.gift(50.65, -30, 1.0, 1.3, '#2fae5a');
      m.box(33, -30, 1.0, 3.2, 1.0, 'crate');
      m.crate(54, -40, 1.4);
      m.box(46, -18, 4, 1.2, 0.9, 'log');
      for (const [x, z] of [[36, -24], [48, -24], [48, -36]]) m.hanglamp(x, 6.8, z, 0xffd8a0, 18, 14);
    }

    // ================================================================ expedice a vrátnice (jih, střed)
    {
      const x1 = -6, x2 = 8, z1 = -34, z2 = -24;
      m.rooms(x1, z1, x2, z2, {
        h: 3.4, mat: 'plaster', color: '#c8b890', cap: false,
        open: { W: [D(-29, 1.8, 2.5)], E: [D(-29, 1.8, 2.5)], N: [D(-3, 1.8, 2.5)], S: [WIN(-2), WIN(4)] },
      });
      m.slab(x1, z1, x2, z2, 3.7, { t: 0.3, mat: 'concrete', color: '#9a9690', snow: true });
      // plochá střecha s atikou; venkovní schody podél severní fasády (stoupají na západ)
      const at = { y0: 3.7, t: 0.3, mat: 'plaster', color: '#c8b890', cap: true };
      m.wallX(x1, x2, z1 + 0.15, { ...at, h: 1.8 }); // jih vysoko – bez výhledu na spawn skřítků
      m.wallX(x1, x2, z2 - 0.15, { ...at, h: 1.3, open: [{ at: 0.75, w: 1.6, h: 1.3, kind: 'gap' }] });
      m.wallZ(z1 + 0.3, z2 - 0.3, x1 + 0.15, { ...at, h: 1.3 });
      m.wallZ(z1 + 0.3, z2 - 0.3, x2 - 0.15, { ...at, h: 1.3 });
      m.flight(7.5, -23.25, 'W', 1.4, 8, 3.7 / 8, 0.9, 0, { mat: 'concrete' });
      m.box(4, -31, 1.4, 1.4, 1.5, 'bwall', 3.7, { mat: 'brick', cap: true }); // komínek
      m.crate(-3.5, -31.5, 1.2);
      m.crate(5.5, -26.5, 1.0);
      m.hanglamp(1, 2.9, -29, 0xffe0b0, 12, 8);
    }
    m.container(-16, -20, 6.5, 2.6, '#d9a441');
    m.container(18, -21, 2.6, 6.5, '#2f7dd2');
    m.container(-15, -38, 2.6, 6.5, '#1f8a45');
    m.container(18, -38, 6.5, 2.6, '#c8102e');
    m.box(-8, -17, 4, 0.8, 1.1, 'snowwall');
    m.box(9, -17, 4, 0.8, 1.1, 'snowwall');
    m.crate(-20, -28, 1.4);
    m.crate(22, -28, 1.4);
    m.tank(0, -40, 1.6, 4.5);
    for (const [x, z, l] of [[-10, -24, 1], [12, -32, 1], [-20, -42, 1], [24, -42, 1]]) m.lamp(x, z, !!l);
    m.snowman(-10, -54, 0.4);
    m.snowman(10, -54, -0.4);

    m.site('A', -42, -29, 7.5);
    m.site('B', 43, -29, 7.5);
    m.spawn('E', 0, -50, Math.PI);
    m.spawn('K', 0, 50, 0);
  },
};
