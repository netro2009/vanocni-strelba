// Mapa 4: Betlémské městečko – pouštní město v noci pod velkou hvězdou.
// Sever (Krampusové): karavanní tábor před městskou bránou. Jih (skřítci): dvůr hostince.
// Tři cesty: západní ulička u hradeb (tesařova dílna), střed (brána, hlavní ulice, náměstí se studnou),
// východní hrnčířská ulice (hrnčířova dílna). Ze středu vedou klenuté uličky k oběma stanovištím
// a krytý bazar na východ. A = dvůr s betlémskou stájí, B = tržiště.
export default {
  id: 'betlem',
  name: 'Betlémské městečko',
  desc: 'Noční pouštní městečko pod velkou hvězdou: pískovcové domy s plochými střechami, klenuté uličky, palmy se světýlky a lucerny. Brána a hlavní ulice vedou na náměstí se studnou, odtud klenutá ulička ke stáji s jesličkami (A) a krytý bazar k tržišti (B). Na střechy tesařovy a hrnčířovy dílny, domu tkalce a hostince vedou schody.',
  half: 56,
  theme: {
    sky: ['#070a24', '#3a2a4a'], fog: '#2a2034', fogDensity: 0.008, ground: 'sand',
    moon: 1.0, hemi: 1.2, aurora: 0, snow: 0, warm: true, star: true, starDir: [-0.35, 0.42, -0.84],
  },
  checkpoints: [
    { name: 'městská brána', x: 0, y: 0, z: 37 },
    { name: 'hlavní ulice', x: 0, y: 0, z: 20 },
    { name: 'náměstí se studnou', x: -6, y: 0, z: 0 },
    { name: 'západní ulička u hradeb', x: -42, y: 0, z: 0 },
    { name: 'tesařova dílna', x: -49, y: 0, z: 18 },
    { name: 'střecha tesařovy dílny (poklopem)', x: -49, y: 4.3, z: 22.5 },
    { name: 'dům tkalce', x: -17, y: 0, z: 24 },
    { name: 'střecha domu tkalce (poklopem)', x: -14, y: 4.3, z: 22 },
    { name: 'klenutá ulička k A', x: -22, y: 0, z: -11 },
    { name: 'betlémská stáj', x: -49, y: 0, z: -21 },
    { name: 'hostinec', x: -20, y: 0, z: -32 },
    { name: 'střecha hostince (poklopem)', x: -20, y: 4.3, z: -30 },
    { name: 'krytý bazar', x: 26.5, y: 0, z: -0.5 },
    { name: 'bazarová ulička k B', x: 22, y: 0, z: -11 },
    { name: 'hrnčířova dílna', x: 50, y: 0, z: 6 },
    { name: 'střecha hrnčířovy dílny', x: 50, y: 4.3, z: 8 },
    { name: 'tržiště', x: 42, y: 0, z: -24 },
    { name: 'jižní ulice', x: 8.5, y: 0, z: -28 },
  ],
  build(m) {
    const H = 56;
    // hradby (první 4 kvádry = obvod)
    const WALL = { mat: 'sandstone', color: '#d2b88e', cap: true };
    m.box(0, -H, 2 * H + 2, 2, 8, 'bwall', 0, WALL);
    m.box(0, H, 2 * H + 2, 2, 8, 'bwall', 0, WALL);
    m.box(-H, 0, 2, 2 * H, 8, 'bwall', 0, WALL);
    m.box(H, 0, 2, 2 * H, 8, 'bwall', 0, WALL);

    const SS = { mat: 'sandstone', color: '#e8d4ae' };
    const D = (at, w = 1.6, h = 2.4) => ({ at, w, h, kind: 'door', arch: true });
    const WIN = (at, w = 1.2) => ({ at, w, y0: 1.2, h: 1.1, kind: 'window' });
    const ARCH = (at, w, h = 3.6) => ({ at, w, h, kind: 'gap', arch: true });
    const WOOD = { mat: 'planks', color: '#7a5434' };
    const STONE = { mat: 'sandstone', color: '#d8c49e' };
    // parapety plochých střech: výška 1,3 (nedá se na ně vyskočit), k soupeřově straně 1,8
    const parapets = (x1, z1, x2, z2, y, hs, gaps = {}) => {
      const at = { y0: y, t: 0.3, mat: 'sandstone', color: '#e2ceaa', cap: true };
      m.wallX(x1, x2, z2 - 0.15, { ...at, h: hs.N, open: gaps.N || [] });
      m.wallX(x1, x2, z1 + 0.15, { ...at, h: hs.S, open: gaps.S || [] });
      m.wallZ(z1 + 0.3, z2 - 0.3, x2 - 0.15, { ...at, h: hs.E, open: gaps.E || [] });
      m.wallZ(z1 + 0.3, z2 - 0.3, x1 + 0.15, { ...at, h: hs.W, open: gaps.W || [] });
    };

    // ================================================================ sever: karavanní tábor a severní řada domů
    m.dhouse(-49.5, 44.5, 11, 21, 7, { dome: true });
    m.dhouse(-31.5, 36.5, 15, 11, 6);
    m.dhouse(-15, 36.5, 18, 11, 5.5, { style: 'plaster', color: '#f0e6d2' });
    // městská brána: silná zeď s klenutým průchodem (z 33..41)
    m.wallX(-6, 6, 37, { h: 6.5, t: 8, ...SS, cap: true, open: [ARCH(0, 4.2, 3.8)] });
    m.lantern(-1.6, 3.0, 36, { intensity: 10, dist: 8 });
    m.lantern(1.6, 3.0, 38, { intensity: 10, dist: 8 });
    m.dhouse(15, 36.5, 18, 11, 5.5);
    m.dhouse(31.5, 36.5, 15, 11, 6, { style: 'plaster', color: '#efe2c8' });
    m.dhouse(49.5, 44.5, 11, 21, 7);
    // tábor: stany (markýzy u hradby), bedny, seno, palmy
    m.awning(-30, 52.5, -20, 55, 3.2, 'N', '#8a2a3a', true);
    m.awning(20, 52.5, 30, 55, 3.2, 'N', '#2a5a7a', true);
    m.crate(-24, 53.6, 1.2);
    m.crate(-22.6, 53.6, 1.2);
    m.crate(-23.3, 53.6, 1.0, 1.2);
    m.hay(25, 53.4, 2.4, 1.2, 1.0);
    m.hay(-36, 46, 1.2, 2.4, 1.0);
    m.crate(36, 47, 1.4);
    m.crate(14, 44.5, 1.2);
    m.crate(-14, 45, 1.2);
    m.palm(-12, 52, 1.05);
    m.palm(12, 52, 0.95);
    m.palm(-40, 52, 1);
    m.palm(40, 52, 1.1);
    m.lantern(-25, 2.9, 54.4);
    m.lantern(25, 2.9, 54.4);

    // ================================================================ západní ulička u hradeb a tesařova dílna
    {
      const x1 = -55, z1 = 12, x2 = -45, z2 = 24;
      m.rooms(x1, z1, x2, z2, {
        h: 4.0, t: 0.5, ...SS, cap: false, floor: 'sandstone',
        open: { E: [D(16), WIN(21)], N: [D(-49)], S: [WIN(-50)], W: [] },
      });
      // schody podél západní zdi (stoupají na sever) a poklop ve střeše
      m.flight(-53.8, 13.0, 'N', 1.4, 9, 4.3 / 9, 0.9, 0, WOOD);
      m.slab(x1, z1, x2, z2, 4.3, { t: 0.3, mat: 'sandstone', color: '#d8c49e', holes: [[-54.5, 13.0, -53.1, 21.1]] });
      m.railing(-53.02, 13.0, -53.02, 21.0, 4.3, { h: 1.3 });
      parapets(x1, z1, x2, z2, 4.3, { N: 1.8, S: 1.3, E: 1.3, W: 1.3 });
      // vybavení: ponk, prkna, seno
      m.box(-48.5, 13.6, 3, 1.0, 0.9, 'crate');
      m.crate(-46.4, 22.6, 1.0);
      m.hay(-51.5, 22.8, 1.8, 0.9, 0.9);
      m.lantern(-49, 3.3, 18, { intensity: 12, dist: 9 });
      m.lantern(-49, 5.0, 22.5, { intensity: 8, dist: 8 });
    }
    // dvorek v uličce: nízké zídky (kryt), palmy, seno
    m.box(-42, 27, 4, 0.6, 1.0, 'bwall', 0, { ...STONE, cap: true });
    m.box(-42, 6, 0.6, 4, 1.0, 'bwall', 0, { ...STONE, cap: true });
    m.box(-50, 4, 5, 0.6, 1.0, 'bwall', 0, { ...STONE, cap: true });
    m.hay(-52, 30, 2.4, 1.2, 1.0);
    m.palm(-41, 20, 1);
    m.palm(-53, -2, 0.95);
    m.crate(-41, -4, 1.3);
    m.lantern(-44.4, 2.9, 16);
    // klenutá brána do dvora stáje (A)
    m.wallX(-55, -39, -8, { h: 5.0, t: 1.0, ...SS, cap: true, open: [ARCH(-47, 3.6, 3.4)] });

    // ================================================================ střed: bloky, dům tkalce, hlavní ulice
    m.dhouse(-30.5, 24.5, 17, 13, 6);
    {
      // dům tkalce (x -22..-6, z 18..31): dveře na hlavní ulici a do uličky, poklop na střechu
      const x1 = -22, z1 = 18, x2 = -6, z2 = 31;
      m.rooms(x1, z1, x2, z2, {
        h: 4.0, t: 0.5, mat: 'plaster', color: '#f2e8d4', cap: false, floor: 'sandstone',
        open: { E: [D(22), WIN(27)], S: [D(-17), WIN(-10)], W: [], N: [] },
      });
      m.flight(-7.0, 29.8, 'W', 1.4, 9, 4.3 / 9, 0.9, 0, WOOD);
      m.slab(x1, z1, x2, z2, 4.3, { t: 0.3, mat: 'sandstone', color: '#d8c49e', holes: [[-15.1, 29.1, -6.5, 30.5]] });
      m.railing(-15.1, 29.02, -7.4, 29.02, 4.3, { h: 1.3 });
      parapets(x1, z1, x2, z2, 4.3, { N: 1.8, S: 1.3, E: 1.3, W: 1.3 });
      // stav a role látek
      m.box(-18, 26, 2.4, 1.4, 1.4, 'crate');
      m.hay(-20.6, 20.4, 1.2, 1.4, 0.9);
      m.crate(-8, 19.4, 1.0);
      m.lantern(-14, 3.3, 24, { intensity: 12, dist: 9 });
      m.lantern(-10, 5.0, 21, { intensity: 8, dist: 8 });
      m.awning(-21, 16.8, -13, 18, 3.4, 'N', '#7a2a5a');
    }
    // hlavní ulice: stánky a palmy
    m.stall(-4.2, 12, Math.PI / 2, '#b8322a');
    m.stall(4.2, 25, -Math.PI / 2, '#2a5a7a');
    m.palm(4.6, 14, 0.9);
    m.palm(-4.8, 27.5, 1);
    m.garland(-6, 4.2, 20, 6, 4.2, 20, 0.5);
    m.garland(-6, 4.2, 10, 6, 4.2, 10, 0.5);
    m.dhouse(14, 24.5, 16, 13, 5);
    m.dhouse(30.5, 24.5, 17, 13, 6, { dome: true });
    // uličky na sever od náměstí (z 14..18) – přechody do bočních cest
    m.dhouse(-26.5, 3, 25, 22, 5.5, { style: 'plaster', color: '#eee0c4' });
    m.dhouse(-10, 11, 8, 6, 4.5);
    m.dhouse(10, 11, 8, 6, 4.5, { style: 'plaster', color: '#f0e4cc' });
    m.lantern(-22, 3.0, 16.6);
    m.lantern(22, 3.0, 16.6);

    // ================================================================ náměstí se studnou
    m.well(-2, -1);
    m.dhouse(6.2, -10, 6.5, 4, 3.2, { dome: true }); // kiosek – láme průhled z brány na jižní ulici
    m.palm(-9, 4, 1.1);
    m.palm(9, 4, 1);
    m.palm(-10, -10, 0.95);
    m.stall(-11.2, -2, Math.PI / 2, '#c8a030');
    m.crate(10.5, -3, 1.3);
    m.crate(11.8, -3, 1.3);
    m.crate(11.15, -3, 1.0, 1.3);
    m.lantern(-2, 3.5, 2.5, { intensity: 14, dist: 11 });
    m.garland(-14, 4.5, 6, 14, 4.5, 6, 0.6);
    m.garland(-14, 4.5, -13, 3, 4.5, -13, 0.6);

    // klenutá ulička na A (z -14..-8, x -30..-14) se dvěma oblouky
    m.wallZ(-14, -8, -18, { h: 5.2, t: 0.8, ...SS, cap: true, open: [ARCH(-11, 5.2, 3.6)] });
    m.wallZ(-14, -8, -26, { h: 5.2, t: 0.8, ...SS, cap: true, open: [ARCH(-11, 5.2, 3.6)] });
    m.lantern(-22, 3.1, -9.2);
    m.crate(-15.5, -12.8, 1.2);
    // bazarová ulička na B (z -14..-8, x 14..30)
    m.wallZ(-14, -8, 21, { h: 5.2, t: 0.8, ...SS, cap: true, open: [ARCH(-11, 5.2, 3.6)] });
    m.lantern(26, 3.1, -12.8);
    m.hay(27.5, -9, 2.4, 1.2, 1.0);

    // ================================================================ krytý bazar (x 14..39, z -8..14)
    {
      const x1 = 14, z1 = -8, x2 = 39, z2 = 14;
      m.rooms(x1, z1, x2, z2, {
        h: 5.0, t: 0.5, ...SS, cap: false, floor: 'sandstone',
        open: { W: [D(0, 3, 3.2)], S: [D(24, 2.4, 3.0)], E: [D(4, 2.4, 3.0)], N: [D(30, 2.4, 3.0), WIN(20)] },
      });
      m.slab(x1, z1, x2, z2, 5.3, { t: 0.3, mat: 'sandstone', color: '#c8b48e' });
      for (const [px, pz] of [[22, 6], [31, 6], [22, -1], [31, -1]]) m.box(px, pz, 0.9, 0.9, 5.0, 'bwall', 0, { ...SS, cap: false });
      m.stall(26.5, 9.5, 0, '#b8322a');
      m.stall(18, -4.5, Math.PI, '#2a5a7a');
      m.stall(35.5, 0, -Math.PI / 2, '#c8a030');
      m.crate(26.5, 2.5, 1.4);
      m.crate(27.9, 2.5, 1.0);
      m.awning(15, 10, 20, 13.5, 3.6, 'N', '#7a2a5a', true);
      m.awning(33, -7.5, 38.5, -4, 3.6, 'S', '#2a6a4a', true);
      for (const [lx, lz] of [[18, 3], [26.5, 6], [26.5, -3], [34, 6], [34, -4]]) m.lantern(lx, 3.9, lz, { intensity: 11, dist: 9, glass: lx > 30 ? '#ff7a40' : '#ffc060' });
    }

    // ================================================================ východní hrnčířská ulice a dílna (střecha po venkovních schodech)
    {
      const x1 = 46, z1 = 2, x2 = 55, z2 = 14;
      m.rooms(x1, z1, x2, z2, {
        h: 4.0, t: 0.5, mat: 'plaster', color: '#f0e2c4', cap: false, floor: 'sandstone',
        open: { W: [D(8), WIN(4.5)], S: [D(50)], N: [], E: [] },
      });
      m.slab(x1, z1, x2, z2, 4.3, { t: 0.3, mat: 'sandstone', color: '#d8c49e' });
      // venkovní schody podél severní fasády (stoupají na východ), na střechu průchodem v atice
      m.flight(46.2, 14.7, 'E', 1.4, 9, 4.3 / 9, 0.9, 0, { mat: 'sandstone', color: '#dcc8a0' });
      parapets(x1, z1, x2, z2, 4.3, { N: 1.3, S: 1.3, E: 1.3, W: 1.3 }, { N: [{ at: 53.6, w: 1.5, h: 1.3, kind: 'gap' }] });
      // pec a hrnce
      m.box(53.2, 4, 1.6, 1.6, 1.6, 'bwall', 0, { mat: 'brick', cap: false });
      m.crate(48, 12.8, 1.0);
      m.crate(52.5, 12.8, 1.0);
      m.lantern(50, 3.3, 7, { intensity: 12, dist: 9, glass: '#ff8040' });
    }
    m.palm(42, 24, 1);
    m.palm(53, -4, 1);
    m.hay(41.5, 8, 1.2, 2.4, 1.0);
    m.box(42, -2, 0.6, 4, 1.0, 'bwall', 0, { ...STONE, cap: true });
    m.crate(52, 26, 1.3);
    m.lantern(44.4, 2.9, 0);
    // klenutá brána na tržiště (B)
    m.wallX(39, 55, -8, { h: 5.0, t: 1.0, ...SS, cap: true, open: [ARCH(47, 3.6, 3.4)] });

    // ================================================================ stanoviště A – dvůr s betlémskou stájí
    {
      // stáj u hradby: boční stěny, zadní je hradba, otevřená na východ, sedlová střecha
      m.wallX(-55, -46, -17.8, { h: 3.2, t: 0.4, ...WOOD, cap: false });
      m.wallX(-55, -46, -30.2, { h: 3.2, t: 0.4, ...WOOD, cap: false });
      m.slab(-55, -30.4, -45.6, -17.6, 3.5, { t: 0.3, mat: 'planks', color: '#6a4a2c' });
      m.roof(-55.2, -30.6, -45.4, -17.4, 3.5, { color: '#7a5a3a', gable: 'planks', gableColor: '#7a5434', roofH: 1.8, alongX: false, chimney: false });
      m.box(-45.9, -18.2, 0.35, 0.35, 3.2, 'bwall', 0, { ...WOOD, cap: false });
      m.box(-45.9, -29.8, 0.35, 0.35, 3.2, 'bwall', 0, { ...WOOD, cap: false });
      m.manger(-51.5, -24, Math.PI / 2);
      m.hay(-53.6, -20, 1.2, 2.4, 1.0);
      m.hay(-53.6, -28.4, 1.2, 2.4, 1.0);
      m.hay(-53.6, -28.4, 1.2, 1.2, 0.9, 1.0);
      m.lantern(-50, 2.8, -24, { glass: '#fff0c0', intensity: 10, dist: 8 });
      m.lantern(-45.6, 5.6, -24, { glass: '#fff6d0', intensity: 6, dist: 6 }); // hvězdička nad stájí
      // kryt na dvoře
      m.well(-38, -30);
      m.box(-36, -18, 4, 1.2, 1.0, 'bwall', 0, { ...STONE, cap: true });
      m.box(-33.5, -26, 1.2, 4, 1.1, 'crate');
      m.crate(-42, -36, 1.4);
      m.crate(-40.6, -36, 1.4);
      m.crate(-41.3, -36, 1.0, 1.4);
      m.hay(-44, -12, 2.4, 1.2, 1.0);
      m.palm(-32, -36.5, 1);
      m.palm(-43, -20, 0.9, false);
      m.lantern(-31, 2.9, -20);
    }
    // jižní vstup na A z dvora hostince
    m.wallX(-40, -30, -40, { h: 4.5, t: 0.8, ...SS, cap: true, open: [ARCH(-35, 4.0, 3.4)] });

    // ================================================================ stanoviště B – tržiště
    {
      m.stall(36, -16, 0, '#b8322a');
      m.stall(48, -16, 0, '#2a5a7a');
      m.stall(42, -31, Math.PI, '#c8a030');
      m.stall(52, -26, -Math.PI / 2, '#7a2a5a');
      m.crate(37, -24, 1.4);
      m.crate(38.4, -24, 1.4);
      m.crate(37.7, -24, 1.0, 1.4);
      m.box(46, -22, 1.2, 4, 1.1, 'crate');
      m.hay(33, -34, 2.4, 1.2, 1.0);
      m.palm(41, -11.5, 1.05);
      m.palm(53.5, -37, 1);
      m.awning(43, -9.5, 50, -8.5, 3.4, 'N', '#b8322a', true);
      m.lantern(31, 2.9, -28);
      m.lantern(46, 3.2, -9.0);
    }
    m.wallX(30, 40, -40, { h: 4.5, t: 0.8, ...SS, cap: true, open: [ARCH(35, 4.0, 3.4)] });

    // ================================================================ jižní řada: hostinec, bloky, jižní ulice
    {
      // hostinec (x -30..-10, z -40..-24): dveře do dvora a na A, schody na střechu
      const x1 = -30, z1 = -40, x2 = -10, z2 = -24;
      m.rooms(x1, z1, x2, z2, {
        h: 4.0, t: 0.5, ...SS, cap: false, floor: 'planks',
        open: { S: [D(-20, 2.0, 2.6), WIN(-26), WIN(-15)], W: [D(-32), WIN(-27), WIN(-37)], N: [], E: [] },
      });
      m.flight(-11.2, -39.0, 'N', 1.4, 9, 4.3 / 9, 0.9, 0, WOOD);
      m.slab(x1, z1, x2, z2, 4.3, { t: 0.3, mat: 'sandstone', color: '#d8c49e', holes: [[-11.9, -39.0, -10.5, -30.9]] });
      m.railing(-11.98, -39.0, -11.98, -31.0, 4.3, { h: 1.3 });
      parapets(x1, z1, x2, z2, 4.3, { N: 1.8, S: 1.3, E: 1.3, W: 1.3 });
      // stoly, sudy, seno pro „není místa“
      m.box(-24, -30, 2.4, 1.2, 0.8, 'crate');
      m.box(-18, -34, 2.4, 1.2, 0.8, 'crate');
      m.crate(-28.6, -25.4, 1.1);
      m.hay(-15, -25.3, 2.4, 1.0, 0.9);
      m.lantern(-24, 3.3, -30, { intensity: 12, dist: 9 });
      m.lantern(-16, 3.3, -34, { intensity: 12, dist: 9 });
      m.lantern(-20, 3.0, -41.0);
    }
    m.dhouse(-20, -19, 20, 10, 5);
    m.dhouse(-2, -27, 16, 26, 5.5, { dome: true });
    m.dhouse(20.5, -27, 19, 26, 5, { style: 'plaster', color: '#efe2c6' });
    m.lantern(8.5, 3.0, -20);
    m.palm(8.5, -36, 0.9);

    // ================================================================ jih: dvůr hostince (Skřítci)
    m.dhouse(-47.5, -47.5, 15, 15, 6);
    m.dhouse(47.5, -47.5, 15, 15, 6, { dome: true });
    m.palm(-26, -45, 1);
    m.palm(26, -45, 1.05);
    m.crate(-14, -44, 1.3);
    m.crate(16, -43.5, 1.3);
    m.hay(-34, -52, 2.4, 1.2, 1.0);
    m.awning(-8, -55, 8, -53.6, 3.2, 'S', '#b8322a', true);
    m.lantern(-36, 2.9, -54.4);
    m.lantern(36, 2.9, -54.4);

    m.site('A', -42, -24, 7.5);
    m.site('B', 42, -24, 7.5);
    m.spawn('E', 0, -48, Math.PI);
    m.spawn('K', 0, 48, 0);
  },
};
