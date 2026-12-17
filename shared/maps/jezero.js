// Mapa 3: Zamrzlé jezero – kluzký led uprostřed, horská chata (A), lodenice (B), les a lanovka.
export default {
  id: 'jezero',
  name: 'Zamrzlé jezero',
  desc: 'Otevřené kluzké jezero s rybářskými boudami, horská chata, lodenice a hustý les. Ráj odstřelovačů pod polární září.',
  half: 62,
  theme: {
    sky: ['#020617', '#0f2d3a'], fog: '#0e2533', fogDensity: 0.009, ground: 'snow',
    moon: 1.4, hemi: 1.15, aurora: 1, snow: 0.6,
  },
  build(m) {
    const H = 62;
    m.perimeter(H, 6, 'fence');

    // jezero (led) uprostřed
    m.ice(-22, -14, 22, 16);
    // rybářské boudy na ledu
    m.house(-11, 1, 4, 3.5, 2.6, { color: '#8a3a2a', style: 'wood', roofColor: '#2a1a12' });
    m.house(9, 8, 4, 3.5, 2.6, { color: '#3a5a8a', style: 'wood', roofColor: '#1a2a3a' });
    m.house(3, -7, 3.5, 4, 2.6, { color: '#4d7a4a', style: 'wood', roofColor: '#1a2a1a' });
    // kameny na břehu
    m.rock(-25, -6, 3, 4, 1.6);
    m.rock(25, 4, 3.5, 3, 1.8);
    m.rock(-6, 19, 4, 2.5, 1.4);
    m.rock(12, -17, 3, 2.5, 1.3);
    m.rock(-18, -18, 2.5, 2.5, 1.2);
    m.rock(20, 20, 2.5, 3, 1.5);

    // ---- Stanoviště A: horská chata ----
    m.house(-46, -42, 14, 10, 6.5, { color: '#7a4a24', style: 'log', roofColor: '#3a2a1a' });
    m.box(-40, -27, 1.2, 4, 0.9, 'log'); // hraniční polena
    m.box(-34, -36, 4, 1.2, 0.9, 'log');
    m.crate(-30, -24, 1.4);
    m.gift(-44, -30, 1.3, 0, '#d2302f');
    m.gift(-42.7, -30, 1.3, 0, '#e6b422');
    m.tree(-28, -34, 1.3);

    // ---- Stanoviště B: lodenice a molo ----
    m.house(44, -40, 12, 9, 5.5, { color: '#5a6a7a', style: 'log', roofColor: '#2a3440' });
    m.box(30, -26, 8, 2, 0.5, 'pier');
    m.box(26.5, -22, 1, 6, 0.5, 'pier');
    m.crate(38, -26, 1.4);
    m.crate(46, -26, 1.4);
    m.crate(46, -24.6, 1.0, 0);
    m.tree(50, -28, 1.2);

    // chaty po stranách a u spawnů
    m.house(-48, 10, 10, 9, 5, { color: '#6b3a22', style: 'log', roofColor: '#2a1a12' });
    m.house(48, 12, 10, 9, 5, { color: '#5a4030', style: 'log', roofColor: '#2a1a12' });
    m.house(-30, 46, 9, 8, 4.5, { color: '#7a4a24', style: 'log', roofColor: '#3a2a1a' });
    m.house(30, 46, 9, 8, 4.5, { color: '#7a4a24', style: 'log', roofColor: '#3a2a1a' });
    m.house(-18, -50, 8, 7, 4.5, { color: '#8a5a34', style: 'log', roofColor: '#3a2a1a' });
    m.house(20, -52, 8, 7, 4.5, { color: '#8a5a34', style: 'log', roofColor: '#3a2a1a' });

    // lanovka (sloupy)
    m.pylon(-54, -10);
    m.pylon(-54, 20);
    m.pylon(-54, 50);

    // les – stromy bez ozdob
    const pines = [
      [-36, 0, 1], [-38, 24, 1.1], [-44, 30, 0.9], [-30, 18, 1], [-52, 36, 1.1], [-40, -12, 1],
      [36, 26, 1], [42, 32, 0.9], [32, 18, 1.1], [52, 30, 1], [38, -8, 1], [54, -6, 1.1],
      [-12, 30, 0.9], [14, 32, 1], [-4, 38, 0.8], [-50, -24, 1], [56, -54, 1], [-56, -54, 1],
      [-24, -56, 0.9], [26, -40, 0.9], [-8, -40, 1], [6, -38, 0.9], [0, 50, 0.8],
    ];
    for (const [x, z, s] of pines) m.pine(x, z, s);
    // ozdobené stromky
    m.tree(0, 28, 1.1);
    m.tree(-22, 36, 0.9);

    // sněhové valy (kryt)
    m.box(-26, 26, 7, 1, 1.1, 'snowwall');
    m.box(26, 28, 7, 1, 1.1, 'snowwall');
    m.box(0, -24, 8, 1, 1.1, 'snowwall');
    m.box(-30, -14, 1, 6, 1.1, 'snowwall');
    m.box(32, -12, 1, 6, 1.1, 'snowwall');

    for (const [x, z, l] of [[-26, -20, 1], [26, -18, 1], [-24, 14, 1], [24, 14, 1], [0, -34, 1], [0, 40, 0], [-40, -50, 0], [40, -50, 0]]) m.lamp(x, z, !!l);
    m.snowman(-8, 46, 0.4);
    m.snowman(10, -44, Math.PI);

    m.site('A', -38, -32, 7.5);
    m.site('B', 38, -31, 7.5);
    m.spawn('E', 0, -55, Math.PI);
    m.spawn('K', 0, 55, 0);
  },
};
