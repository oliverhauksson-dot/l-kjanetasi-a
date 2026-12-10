/* jurtu.com game registry: what the new front page needs to know about each game, on top of its card.
   The card in _includes/cards.html still holds each game's name, short description, best score and leaderboard settings.
   This file adds the rest: its categories, its picture and the day it came out.

   A new game: add its card to _includes/cards.html (as before), then one line to GAMES below, and its picture to
   images/thumbs/<id>.webp (640 x 480). A game without a line here still shows up, under Arcade, with its card's
   little pixel picture, so nothing breaks if this step is forgotten.

   cats:  the categories it shows up under. The first one is printed on its card.
   added: the day it came out, for "Newest first".
   thumb: false when it has no picture yet (the card's pixel picture is used instead). */
(() => {
  const CATEGORIES = ['Arcade', 'Puzzle', 'Racing', 'Sports', 'Action', 'Strategy', 'Casual', 'Word Games'];

  const GAMES = {
    ski:         { cats: ['Sports', 'Action'], added: '2026-10-21' },
    snake:       { cats: ['Arcade', 'Casual'], added: '2026-10-11' },
    flappy:      { cats: ['Arcade', 'Casual'], added: '2026-10-11' },
    runner:      { cats: ['Arcade', 'Action'], added: '2026-10-11' },
    breakout:    { cats: ['Arcade'], added: '2026-10-11' },
    stack:       { cats: ['Casual', 'Arcade'], added: '2026-11-14' },
    higherlower: { cats: ['Casual', 'Puzzle'], added: '2026-11-21' },
    pong:        { cats: ['Arcade', 'Sports'], added: '2026-10-11' },
    snapgrid:    { cats: ['Puzzle', 'Casual'], added: '2026-10-21' },
    invaders:    { cats: ['Arcade', 'Action'], added: '2026-10-11' },
    muncher:     { cats: ['Arcade'], added: '2026-10-11' },
    minigolf:    { cats: ['Sports', 'Casual'], added: '2026-11-14' },
    memory:      { cats: ['Puzzle', 'Casual'], added: '2026-10-11' },
    rhythm:      { cats: ['Action', 'Arcade'], added: '2026-12-09' },
    tower:       { cats: ['Strategy'], added: '2026-11-04' },
    fishing:     { cats: ['Casual', 'Sports'], added: '2026-11-04' },
    chase:       { cats: ['Racing', 'Action'], added: '2026-10-21' },
    words:       { cats: ['Word Games', 'Puzzle'], added: '2026-11-14' },
    pool:        { cats: ['Sports'], added: '2026-12-01' },
    gp:          { cats: ['Racing', 'Sports'], added: '2026-12-04' },
    pingpong:    { cats: ['Sports'], added: '2026-12-06' },
    territory:   { cats: ['Strategy', 'Action'], added: '2026-12-09' },
    fliprider:   { cats: ['Action', 'Racing'], added: '2026-12-10' },
  };

  // The big card under the top of the front page. Change id to feature another game.
  // text is a longer line than the card's; image is a bigger picture (1280 x 960). Leave either out to use the card's.
  const FEATURED = {
    id: 'gp',
    text: 'Grand Prix racing in 3D. Race seven cars on three tracks, manage your fuel and tyres, or send friends a room code and race them live.',
    image: 'images/thumbs/gp-feature.webp',
    tags: ['3D', 'Race friends live', 'Lap-time top 10'],
  };

  // The six pictures next to the big title: games that look good small. Games without a picture are skipped.
  const HERO = ['chase', 'ski', 'fishing', 'muncher', 'minigolf', 'stack'];

  const info = (id) => {
    const g = GAMES[id] || {};
    return {
      id,
      cats: g.cats && g.cats.length ? g.cats : ['Arcade'],
      added: g.added || '',
      thumb: g.thumb === false || !GAMES[id] ? '' : g.thumb || 'images/thumbs/' + id + '.webp',
    };
  };

  window.Jurtu = Object.assign(window.Jurtu || {}, { CATEGORIES, GAMES, FEATURED, HERO, info });
})();
