/* jurtu.com favourites and recently played games, saved in this browser like the best scores.
   - Favourites ("arcade:favs"): the games a player hearted on the front page, newest first.
   - Recently played ("arcade:recent"): the last 12 games opened, newest first. A Daily Challenge doesn't count,
     because the Word Ladder is not a game in the list.
   Loaded on the front page and on every game's own page (so a game played there shows up too), after js/arcade.js.
   js/home.js shows them; Jurtu.lib.onChange() tells it when they change, also from another tab. */
(() => {
  const FAV = 'arcade:favs', RECENT = 'arcade:recent', MAX = 12;
  const read = (k) => {
    try { const v = JSON.parse(localStorage.getItem(k) || '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string' && /^[a-z0-9]+$/.test(x)) : []; } catch (e) { return []; }
  };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const listeners = [];
  const changed = (what) => listeners.forEach((fn) => { try { fn(what); } catch (e) { console.error(e); } });

  const lib = {
    favs: () => read(FAV),
    isFav: (id) => read(FAV).includes(id),
    // Hearts a game, or takes the heart away again. Returns true when it is now a favourite.
    toggleFav(id) {
      const f = read(FAV), i = f.indexOf(id);
      if (i >= 0) f.splice(i, 1); else f.unshift(id);
      write(FAV, f); changed('favs');
      if (window.track) window.track(i >= 0 ? 'unfavourite' : 'favourite', { game_name: id });
      return i < 0;
    },
    recent: () => read(RECENT),
    played(id) {
      const r = read(RECENT).filter((x) => x !== id);
      r.unshift(id); write(RECENT, r.slice(0, MAX)); changed('recent');
    },
    onChange(fn) { listeners.push(fn); },
  };
  window.Jurtu = Object.assign(window.Jurtu || {}, { lib });

  const A = window.Arcade;
  if (A && A.on) A.on('open', (d) => { if (d && d.id && !d.daily) lib.played(d.id); });
  window.addEventListener('storage', (e) => { if (e.key === FAV) changed('favs'); else if (e.key === RECENT) changed('recent'); });
})();
