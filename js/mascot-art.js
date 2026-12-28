/* What Jurtu looks like. Jurtu is the site's mascot: the small green creature from the site icon and the Talk to Jurtu
   button. Here it is drawn on a grid twice as fine (24 squares wide), so there is room for arms, faces and clothes.
   js/mascot.js decides what it does, css/mascot.css moves it.

   Everything is drawn with letters: one letter is one square, and INK says which colour it is. A dot is nothing.
   The body is 24 squares wide and 18 high, with its top left corner at 0,0. Hats are above that (y below 0).
   A new outfit: add it to WEAR below and give it a date in SEASONS in js/mascot.js.

   window.JurtuArt.draw('santa') gives the <svg> as text. Its data-do says what it is doing, and css/mascot.css shows the
   face and the arms that go with that. */
(() => {
  const INK = {
    g: '#b8e65c', h: '#dcf7a0', d: '#93c043', k: '#0b1026', w: '#f7f9ff', s: '#b9c3dc', // Jurtu's own green (light and dark), the eyes, white, grey
    r: '#f0424d', R: '#b9222f', p: '#ff7fa8', P: '#d6497b', o: '#ff8f3f', y: '#ffd95a', Y: '#e6a129',
    v: '#8f63f5', V: '#5f38c0', b: '#4f90ff', B: '#2d60cf', c: '#62e0e8', t: '#f0d096', T: '#cda05a', n: '#a56b3c', N: '#6e4224',
  };

  // Rows of letters, with their top left corner at x,y, as the paths of an <svg>: one path for each colour.
  function pix(x, y, rows) {
    const by = {};
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length;) {
        const c = row[i]; let n = 1;
        while (row[i + n] === c) n++;
        if (INK[c]) by[c] = (by[c] || '') + 'M' + (x + i) + ' ' + (y + j) + 'h' + n + 'v1h-' + n + 'z';
        i += n;
      }
    });
    return Object.keys(by).map((c) => '<path fill="' + INK[c] + '" d="' + by[c] + '"/>').join('');
  }
  const group = (cls, inside, more) => '<g class="' + cls + '"' + (more || '') + '>' + inside + '</g>';
  const mirror = ' transform="matrix(-1 0 0 1 24 0)"'; // The left arm is the right arm, seen in a mirror.

  /* ---------- The body ---------- */
  const line = (c, n) => c.repeat(n);
  const BODY = pix(0, 0, [
    '..' + line('h', 20) + '..',
    ...Array(5).fill('..' + line('g', 20) + '..'),
    'hh' + line('g', 20) + 'hh',
    ...Array(4).fill(line('g', 24)),
    'gggg' + line('d', 16) + 'gggg',
  ]);
  const LEG = ['gggg', 'gggg', 'gggg', 'gggg', 'gggg', 'dddd'];

  // The right arm. It is only there while it does something: standing still, Jurtu looks just like the icon.
  const ARM = {
    up: pix(24, -4, ['..hhh..', '..ggg..', '..ggg..', '..gg...', '..gg...', '..gg...', '.ggg...', '.gg....', '.gg....', 'ggg....', 'gg.....', 'gg.....', 'dd.....']),
    out: pix(24, -1, ['....hhh', '....ggg', '...gggg', '...gg..', '..ggg..', '..gg...', '.ggg...', 'ggg....', 'gg.....', 'dd.....']),
    hold: pix(24, 7, ['ggggg', 'ggggg', 'ddddd']),
  };

  /* ---------- Faces ---------- */
  const two = (y, rows) => pix(6, y, rows) + pix(14, y, rows); // The left and the right eye.
  const eyes = (y, rows) => group('jt-eyes', group('jt-lid', two(y, rows))); // Eyes that look around (jt-eyes) and blink (jt-lid).
  const OPEN = eyes(4, ['kkkk', 'kwkk', 'kkkk', 'kkkk']), SMILE = pix(9, 9, ['k....k', '.kkkk.']);
  const FACE = {
    calm: eyes(8, ['kkkk', 'kkkk']), // The face of the icon.
    open: OPEN + SMILE,
    talk: OPEN + group('jt-m1', SMILE) + group('jt-m2', pix(9, 8, ['kkkkkk', 'kppppk', '.kkkk.'])),
    happy: two(4, ['.kk.', 'k..k', 'k..k']) + pix(8, 8, ['kkkkkkkk', '.kppppk.', '..kkkk..']),
    sleep: two(8, ['k..k', '.kk.']) + group('jt-z', pix(22, -6, ['wwwww', '...w.', '..w..', '.w...', 'wwwww'])) + group('jt-z jt-z2', pix(27, -12, ['wwww', '..w.', '.w..', 'wwww'])),
    wow: eyes(3, ['kkkk', 'kwkk', 'kkkk', 'kkkk', 'kkkk']) + pix(10, 9, ['kkkk', 'kkkk']),
  };

  /* ---------- Clothes ----------
     back: behind the body. top: over it. hand: held in the right hand. shades: something in front of the eyes. */
  const PARTY = (a, b) => pix(6, -13, [
    '.....yy.....', '....yyyy....', '.....yy.....', '.....' + a + a + '.....', '....' + line(b, 4) + '....', '....' + line(b, 4) + '....', '...' + line(a, 6) + '...', '...' + line(a, 6) + '...',
    '..' + line(b, 8) + '..', '..' + line(b, 8) + '..', '.' + line(a, 10) + '.', '.' + line(a, 10) + '.', line('y', 12)]);
  const WEAR = {
    // New Year: a party hat and a sparkler.
    party: {
      top: PARTY('p', 'c'),
      hand: pix(27, 0, ['s', 's', 's', 's', 's', 's', 's', 's']) + group('jt-sp1', pix(24, -4, ['y..w..y', '.y.y.y.', '..ywy..', 'wyywyyw', '..ywy..', '.y.y.y.', 'y..w..y'])) + group('jt-sp2', pix(24, -4, ['...y...', '.w...w.', '...w...', 'y.wyw.y', '...w...', '.w...w.', '...y...'])),
    },
    // jurtu.com's birthday: another party hat and a balloon.
    birthday: {
      top: PARTY('b', 'o'),
      hand: pix(25, -10, ['.rrrr.', 'rwrrrr', 'rwrrrr', 'rrrrrr', 'rrrrrR', '.rrrR.', '..rR..', '...s..', '...s..', '..s...', '..s...', '..s...', '...s..', '...s..', '..s...', '..s...', '..s...']),
    },
    // Christmas.
    santa: {
      top: pix(1, -10, [
        '.........rrrrrr.........', '......rrrrrrrrrrr.......', '....rrrrrrrrrrrrrrr.....', '...rrrrrrrrrrrrrrrrrr...', '..rrrrrrrrrrrrrrrrRrrr..',
        '..rrrrrrrrrrrrrrrrRRrrr.', '..rrrrrrrrrrrrrrrrRRrrr.', '.rrrrrrrrrrrrrrrrrrRrrr.', line('w', 22) + '..', line('w', 22) + '..', '.' + line('s', 20) + '...']) +
        pix(21, -3, ['.www.', 'wwwww', 'wwwww', 'wwwws', '.wss.']),
    },
    // Winter: a woolly hat and a scarf.
    winter: {
      top: pix(2, -11, [
        '.........ww.........', '........wwww........', '........wwws........', '......bbbbbbbb......', '....bbbbbbbbbbbb....', '...bbbbbbbbbbbbbb...',
        '..wwwwwwwwwwwwwwww..', '..bbbbbbbbbbbbbbbb..', '.bbbbbbbbbbbbbbbbbb.', '.BbBbBbBbBbBbBbBbBb.', '.BbBbBbBbBbBbBbBbBb.', '.BbBbBbBbBbBbBbBbBb.']) +
        pix(0, 11, ['rrrrwwrrrrwwrrrrwwrrrrrr', 'RRRRssRRRRssRRRRssRRRRRR']) + pix(15, 13, ['rrrr', 'wwww', 'rrrr', 'R.R.']),
    },
    // Valentine's Day: two hearts on springs.
    hearts: {
      top: pix(2, -11, [
        '.rr.rr........rr.rr.', 'rwrrrrr......rwrrrrr', 'rrrrrrr......rrrrrrr', '.rrrrR........rrrrR.', '..rrR..........rrR..', '...R............R...',
        '...s............s...', '..s............s....', '...s............s...', '....s..........s....', '...PPPPPPPPPPPPPP...']),
    },
    // Easter: bunny ears and a painted egg.
    bunny: {
      top: pix(4, -13, [
        '..www......www..', '.wwwww....wwwww.', '.wpppw....wpppw.', '.wpppw....wpppw.', '.wpppw....wpppw.', '.wpppw....wpppw.', '.wpppw....wpppw.', '.wpppw....wpppw.',
        '..wppw....wppw..', '..wppw....wppw..', '..wwww....wwww..', '...sww....wws...', '.PPPPPPPPPPPPPP.']),
      hand: pix(25, 0, ['..yy..', '.yyyy.', 'yyyyyy', 'pppppp', 'ycycyc', 'cycycy', 'pppppp', '.yyyy.']),
    },
    // Summer: a straw hat and sunglasses.
    summer: {
      top: pix(-2, -9, [
        '.........tttttttttt.........', '........tttttttttttt........', '.......tttttttttttttt.......', '.......tttttttttttttt.......', '.......rrrrrrrrrrrrrr.......',
        '.......RRRRRRRRRRRRRR.......', '.tttttttttttttttttttttttttt.', 'ttTtTtTtTtTtTtTtTtTtTtTtTttt', '.TTTTTTTTTTTTTTTTTTTTTTTTTT.']),
      shades: pix(3, 4, ['kkkkkkkkkkkkkkkkkk', 'kbckkkkk..kbckkkkk', 'kckkkkkk..kckkkkkk', '.kkkkkk....kkkkkk.']),
    },
    // Halloween: a witch's hat.
    witch: {
      top: pix(-1, -13, [
        '...............vvv........', '.............vvvvvv.......', '............vvvvv.VV......', '...........vvvvvV.........', '..........vvvvvvvV........', '.........vvvvvvvvV........',
        '........vvvvvvvvvvV.......', '........vvvvvvvvvvvV......', '.......ooooyyyyyoooo......', '.......ooooyoooyoooo......', '.......ooooyyyyyoooo......', '..vvvvvvvvvvvvvvvvvvvvvv..',
        line('V', 26), '..VVVVVVVVVVVVVVVVVVVVVV..']),
    },
    // For number 1 on a leaderboard.
    crown: {
      top: pix(4, -9, [
        '.......rr.......', 'r......rr......r', 'y.....yyyy.....y', 'yy....yyyy....yy', 'yyy..yyyyyy..yyy', 'yyyyyyyyyyyyyyyy', 'yyryyyyccyyyyryy', 'yyyyyyyyyyyyyyyy', 'YYYYYYYYYYYYYYYY']),
    },
  };

  // box: how much of the grid the picture shows. The body with room for a hat, two arms and a hop.
  const BOX = { x: -7, y: -14, w: 38, h: 32 };
  // The sign that stands in its place on a secret day (its words are put on it by js/mascot.js).
  const SIGN = pix(-4, -5, [line('N', 32), ...Array(12).fill('N' + line('n', 30) + 'N'), line('N', 32)]) + pix(-2, -3, ['s']) + pix(25, -3, ['s']) + pix(-2, 6, ['s']) + pix(25, 6, ['s']) + pix(10, 9, Array(9).fill('NnnN'));

  function draw(outfit, doing) {
    const w = WEAR[outfit] || {};
    if (outfit === 'sign') return '<svg class="jt" viewBox="' + [BOX.x, BOX.y, BOX.w, BOX.h].join(' ') + '" shape-rendering="crispEdges" aria-hidden="true">' + SIGN + '</svg>';
    return '<svg class="jt" viewBox="' + [BOX.x, BOX.y, BOX.w, BOX.h].join(' ') + '" data-do="' + (doing || 'idle') + '"' + (w.shades ? ' data-shades' : '') + ' shape-rendering="crispEdges" aria-hidden="true">' +
      group('jt-all',
        group('jt-leg', pix(0, 12, LEG)) + group('jt-leg jt-leg2', pix(20, 12, LEG)) +
        group('jt-top',
          (w.back || '') +
          group('jt-arms', group('jt-up', ARM.up) + group('jt-up jt-left', ARM.up, mirror) + group('jt-out', ARM.out)) +
          (w.hand ? group('jt-hand', w.hand + ARM.hold) : '') +
          BODY + Object.keys(FACE).map((f) => group('jt-f jt-' + f, FACE[f])).join('') +
          (w.shades ? group('jt-shades', w.shades) : '') + (w.top || ''))) +
      '</svg>';
  }
  window.JurtuArt = { draw, pix, INK, WEAR, BOX };
})();
