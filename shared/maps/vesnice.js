// Mapa 1: Zasněžená vesnice – náměstí s radnicí, vánoční trh, kostel a kluziště.
export default {
  id: 'vesnice',
  name: 'Zasněžená vesnice',
  desc: 'Náměstí s radnicí, vánoční trh, kostel a kluziště. Vyvážená mapa pro všechny zbraně.',
  half: 64,
  theme: {
    sky: ['#03081a', '#1d3566'], fog: '#13244a', fogDensity: 0.011, ground: 'snow',
    moon: 1.2, hemi: 1.1, aurora: 0.25, snow: 1,
  },
  build(m) {
    const H = 64;
    m.perimeter(H, 7, 'fence');

    // radnice + věž
    m.hall(0, -4, 16, 12, 8);

    // kostel u dlouhé cesty k A
    m.church(-50, -12, 9, 13, 8);

    // domy
    const C = ['#b8473d', '#3f6fa6', '#d9a441', '#4d8a5a', '#8d5aa6', '#c96f3a', '#3c8c8c', '#a33b5c'];
    m.house(-18, 20, 10, 9, 5, { color: C[0] });
    m.house(18, 20, 10, 9, 5, { color: C[1] });
    m.house(-48, 8, 12, 11, 5.5, { color: C[2], style: 'wood' });
    m.house(48, 8, 12, 11, 5.5, { color: C[3], style: 'wood' });
    m.house(-18, -42, 10, 7, 4.5, { color: C[4] });
    m.house(18, -44, 10, 7, 4.5, { color: C[5] });
    m.house(0, 36, 8, 6, 4.5, { color: C[6] });
    m.house(-52, -52, 10, 10, 5.5, { color: C[7], style: 'wood' });
    m.house(52, -52, 10, 10, 5.5, { color: C[0], style: 'wood' });
    m.house(-42, 52, 11, 8, 5, { color: C[1] });
    m.house(42, 52, 11, 8, 5, { color: C[2] });
    m.house(-30, 36, 8, 8, 4.5, { color: C[3], style: 'wood' });
    m.house(30, 36, 8, 8, 4.5, { color: C[4], style: 'wood' });
    m.house(54, -22, 8, 10, 5, { color: C[5] });

    // vánoční trh mezi radnicí a jihem
    m.tree(0, 12, 1.35);
    m.stall(-10, 9, 0, '#c8102e');
    m.stall(10, 9, 0, '#1f7a3a');
    m.stall(-10, 16, Math.PI, '#d9a441');
    m.stall(10, 16, Math.PI, '#2f5fa6');

    // kluziště (led) s mantinely
    m.ice(22, -14, 40, 0);
    m.box(22, -7, 0.4, 6, 1.0, 'board');
    m.box(40, -11, 0.4, 6, 1.0, 'board');
    m.box(31, -14, 6, 0.4, 1.0, 'board');
    m.box(31, 0, 6, 0.4, 1.0, 'board');

    // nízké sněhové zídky
    m.box(-32, -16, 8, 0.8, 1.1, 'snowwall');
    m.box(0, 24, 10, 0.8, 1.1, 'snowwall');
    m.box(-40, 32, 0.8, 9, 1.1, 'snowwall');
    m.box(40, 32, 0.8, 9, 1.1, 'snowwall');
    m.box(-28, -50, 0.8, 7, 1.1, 'snowwall');
    m.box(28, -50, 0.8, 7, 1.1, 'snowwall');
    m.box(-22, 2, 6, 0.8, 1.1, 'snowwall');

    // dárky – krytí na stanovištích a cestách
    m.gift(-33, -26, 1.2, 0, '#d2302f');
    m.gift(-31.8, -26, 1.2, 0, '#2f7dd2');
    m.gift(-33, -26, 0.9, 1.2, '#e6b422');
    m.gift(-40, -20, 1.2, 0, '#2fae5a');
    m.gift(32, -24, 1.2, 0, '#9b3fd2');
    m.gift(33.2, -24, 1.2, 0, '#d2302f');
    m.gift(32.6, -24, 0.9, 1.2, '#2fae5a');
    m.gift(44, -18, 1.2, 0, '#2f7dd2');
    m.gift(-8, 28, 1.2, 0, '#e6b422');
    m.gift(8, 28, 1.2, 0, '#d2302f');
    m.gift(-26, 10, 1.2, 0, '#2f7dd2');
    m.gift(26, 8, 1.2, 0, '#9b3fd2');
    m.gift(-58, 22, 1.2, 0, '#d2302f');
    m.gift(58, 22, 1.2, 0, '#2fae5a');
    m.gift(-5, -28, 1.2, 0, '#e6b422');
    m.gift(5, -28, 1.2, 0, '#2f7dd2');
    m.gift(-14, -20, 1.2, 0, '#d2302f');
    m.gift(14, -22, 1.2, 0, '#2fae5a');

    // stromy
    m.tree(-42, -34, 1.4); // strom A
    m.tree(42, -34, 1.4); // strom B
    m.tree(-58, -30, 0.9);
    m.tree(-26, 44, 0.9);
    m.tree(26, 44, 0.9);
    m.pine(-58, 40, 1.1);
    m.pine(58, 40, 1.1);
    m.pine(-58, -4, 1.0);

    // lampy
    for (const [x, z, l] of [[-9, -18, 1], [9, -18, 1], [-9, 22, 1], [9, 22, 1], [-28, 4, 1], [28, 4, 0],
      [-34, -40, 1], [34, -40, 1], [-48, 30, 0], [48, 30, 0], [0, -34, 0], [-16, 32, 0], [16, 32, 0]]) m.lamp(x, z, !!l);

    // sněhuláci a velké cukrové hůlky
    m.snowman(-5, 44, 0.3);
    m.snowman(6, -50, Math.PI);
    m.snowman(-56, 0, 1.2);
    m.snowman(58, -8, -1.2);
    m.candycane(-6, -14, 1);
    m.candycane(6, -14, 1);

    m.site('A', -36, -28, 7.5);
    m.site('B', 34, -28, 7.5);
    m.spawn('E', 0, -55, Math.PI);
    m.spawn('K', 0, 55, 0);
  },
};
