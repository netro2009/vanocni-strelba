// Mapa 2: Santova dílna – tovární dvůr, výrobní hala s ochozem, sklady a hangár se saněmi.
export default {
  id: 'dilna',
  name: 'Santova dílna',
  desc: 'Tovární areál: výrobní hala s pásy a ochozem, sklady, kontejnery a hangár se saněmi. Hodně boje na krátkou vzdálenost.',
  half: 58,
  theme: {
    sky: ['#05060f', '#2a1f3a'], fog: '#221a30', fogDensity: 0.012, ground: 'yard',
    moon: 0.9, hemi: 1.0, aurora: 0, snow: 0.7, warm: true,
  },
  build(m) {
    const H = 58;
    m.perimeter(H, 8, 'brickwall');

    // ---- výrobní hala (bez střechy), vnitřek x -16..16, z -10..10, 4 vchody ----
    const hw = 7;
    m.wall(-17, -11, -3, -11, hw, 1, 'brickwall');
    m.wall(3, -11, 17, -11, hw, 1, 'brickwall');
    m.wall(-17, 11, -3, 11, hw, 1, 'brickwall');
    m.wall(3, 11, 17, 11, hw, 1, 'brickwall');
    m.wall(-17, -11, -17, -3, hw, 1, 'brickwall');
    m.wall(-17, 3, -17, 11, hw, 1, 'brickwall');
    m.wall(17, -11, 17, -3, hw, 1, 'brickwall');
    m.wall(17, 3, 17, 11, hw, 1, 'brickwall');
    // výrobní pásy
    m.box(-2, -5, 16, 1.6, 1.0, 'conveyor');
    m.box(2, 5, 16, 1.6, 1.0, 'conveyor');
    // stroje
    m.box(12, -6, 3, 3, 2.6, 'machine');
    m.box(-12, 6, 3, 3, 2.6, 'machine');
    // ochoz na západní straně haly + schody
    m.platform(-13, -3, 6, 6, 2.5);
    m.stairs(-5.5, -1, -1, 0, 2, 5, 0.5, 1, 'step'); // schody stoupají na západ k ochozu
    // bedny s hračkami
    m.crate(8, -1, 1.4);
    m.crate(-4, 3, 1.4);
    m.crate(-4, 3, 1.0, 1.4);

    // ---- sklady ----
    m.house(-38, 12, 14, 10, 6, { color: '#6b4a32', style: 'wood', roofColor: '#3a2a20' });
    m.house(38, 12, 14, 10, 6, { color: '#5a6b7a', style: 'wood', roofColor: '#2a3a4a' });
    m.house(-44, -44, 10, 8, 6, { color: '#7a3a2a', style: 'brick' });
    m.house(44, -44, 10, 8, 6, { color: '#7a3a2a', style: 'brick' });
    m.house(-24, 44, 10, 8, 5, { color: '#4d6a8a', style: 'wood' });
    m.house(24, 44, 10, 8, 5, { color: '#8a5a3a', style: 'wood' });

    // ---- kontejnery na dvoře ----
    m.container(-22, 28, 6.5, 2.6, '#2f7dd2');
    m.container(22, 28, 6.5, 2.6, '#c8102e');
    m.container(0, 26, 2.6, 6.5, '#1f8a45');
    m.container(-30, -14, 2.6, 6.5, '#d9a441');
    m.container(30, -12, 2.6, 6.5, '#2f7dd2');
    m.container(-4, -30, 6.5, 2.6, '#8d5aa6');

    // ---- Stanoviště A: balírna (bedny, dárky) ----
    m.crate(-40, -22, 1.6);
    m.crate(-38.4, -22, 1.6);
    m.crate(-40, -22, 1.2, 1.6);
    m.crate(-32, -28, 1.6);
    m.gift(-44, -30, 1.3, 0, '#d2302f');
    m.gift(-44, -28.7, 1.3, 0, '#2fae5a');
    m.tree(-48, -24, 1.2);

    // ---- Stanoviště B: hangár se saněmi ----
    m.sleigh(38, -24, Math.PI / 2);
    m.crate(32, -30, 1.6);
    m.crate(46, -20, 1.6);
    m.crate(46, -18.4, 1.6);
    m.wall(30, -36, 46, -36, 4, 0.6, 'brickwall');
    m.tree(48, -30, 1.1);

    // nádrže a obří hůlky
    m.tank(-50, 30, 2.4, 6);
    m.tank(50, 30, 2.4, 6);
    m.tank(0, -46, 2, 5);
    m.candycane(-10, 18, 1.2);
    m.candycane(10, 18, 1.2);

    // lampy
    for (const [x, z, l] of [[-20, -18, 1], [20, -18, 1], [-20, 18, 1], [20, 18, 1], [0, 36, 1], [0, -22, 1],
      [-46, 0, 0], [46, 0, 0], [-30, -40, 0], [30, -40, 0]]) m.lamp(x, z, !!l);

    m.snowman(-12, -40, 0.5);
    m.snowman(12, 48, Math.PI);

    m.site('A', -38, -27, 7.5);
    m.site('B', 38, -25, 7.5);
    m.spawn('E', 0, -50, Math.PI);
    m.spawn('K', 0, 50, 0);
  },
};
