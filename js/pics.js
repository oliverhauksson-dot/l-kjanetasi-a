/* The box "Pick your pic". A player's pic is a round drawing next to their name on the leaderboards, in Jurtu Rivals and on
   their profile ("Profile pics" in js/arcade.js, which opens this box and only fetches this file then). The Rivals page has the
   file from the start, because its forms show the pics as well: see picker().
   The drawings are in icons/pics/. A new pic goes in one of the lists here and in the same list in leaderboard/worker.js.
   Never take one away that somebody may wear. */
(() => {
  const A = window.Arcade;
  if (!A || !A.pickPic) return;
  // For everybody (RIVAL_PICS on the server).
  const FREE = { snake: 'Snake', jurtu: 'Jurtu', alien: 'Alien', shark: 'Shark', skier: 'Skier', ninja: 'Ninja', fish: 'Fish', melon: 'Melon', helmet: 'Racing driver', cube: 'Cube', eight: 'Eight ball', golf: 'Golf ball' };
  // To win in Jurtu Rivals, one for every week with a win, in this order (RIVAL_WINS on the server, which says who has won what).
  const PRIZES = { hotdog: 'Hot Dog', basket: 'Basketball', wing: 'Wingsuit', muncher: 'Muncher', queen: 'Slime Queen', police: 'Police car', golem: 'Iron Golem', count: 'Count Bat' };
  // The golden snake is in neither: nobody can pick it. It is on whoever is number 1 in Snake (picOf() in js/arcade.js).
  const GOLD = 'goldsnake';
  const nameOf = (id) => FREE[id] || PRIZES[id];

  function el(tag, cls, ...kids) { const n = document.createElement(tag); if (cls) n.className = cls; n.append(...kids); return n; }
  // The pics as buttons. picked: the one with the ring. news: those that get the word NEW. tapped(id): what to do then.
  function picker(ids, picked, tapped, news = []) {
    const box = el('div', 'facepick'); box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Profile pics');
    const ring = (id) => [...box.children].forEach((b, i) => b.setAttribute('aria-pressed', String(ids[i] === id)));
    box.append(...ids.map((id) => {
      const b = el('button', news.includes(id) ? 'new' : '', A.drawing(id)); b.type = 'button'; b.dataset.k = 'pic-' + id;
      b.setAttribute('aria-label', nameOf(id) + (news.includes(id) ? ', new' : ''));
      b.addEventListener('click', () => { ring(id); tapped(id, ring); });
      return b;
    }));
    ring(picked);
    return box;
  }

  /* ---------- What somebody has won ----------
     js/rivals.js keeps the server's last answer on this device under arcade:rivals@<name>: see.won is the list of pics they have won.
     pics, next to it, is the list of those they have seen in this box. The others get the word NEW. */
  const key = (name) => 'arcade:rivals@' + name;
  const kept = (name) => { try { return JSON.parse(localStorage.getItem(key(name))) || {}; } catch (e) { return {}; } };
  const wonBy = (see) => ((see && see.won) || []).filter((id) => PRIZES[id]);

  /* ---------- The box ----------
     closed: what to do when it is gone. It looks like the sign-in box (.signin-pop in css/arcade.css). */
  function open({ closed } = {}) {
    const me = A.player.get(), from = document.activeElement;
    if (!me || document.getElementById('pic-pop')) return;
    let won = wonBy(kept(me.name).see), busy = false, gone = false;
    const seen = kept(me.name).pics || [], own = () => A.pic(me.name, A.myPic()).dataset.own; // own: also the one they have if they never picked any.
    const pop = el('div', 'signin-pop pic-pop'), box = el('div', 'sbox'), body = el('div', 'picbody'), msg = el('p', 'smsg'), done = el('button', 'sguest', 'Close');
    pop.id = 'pic-pop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-modal', 'true'); pop.setAttribute('aria-labelledby', 'pic-title');
    msg.setAttribute('aria-live', 'polite'); done.type = 'button';
    const head = el('h2', '', 'Pick your pic'); head.id = 'pic-title';
    box.append(head, el('p', 'slead', 'It is next to your name on every leaderboard.'), body, msg, done);
    pop.append(box);

    function close() {
      if (gone) return; gone = true;
      if (won.length) { try { localStorage.setItem(key(me.name), JSON.stringify({ ...kept(me.name), pics: won })); } catch (e) {} } // Seen now.
      document.removeEventListener('keydown', keys);
      pop.classList.add('out'); setTimeout(() => pop.remove(), 180);
      if (from && from.isConnected) from.focus({ preventScroll: true });
      if (closed) closed();
    }
    function keys(e) {
      if (e.key === 'Escape') { close(); return; }
      if (e.key !== 'Tab') return; // Tab stays in the box.
      const all = [...pop.querySelectorAll('button, a')], first = all[0], last = all[all.length - 1], on = document.activeElement;
      if (e.shiftKey ? on === first || !pop.contains(on) : on === last || !pop.contains(on)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
    }
    async function pick(id, ring) {
      if (busy) return;
      if (id === A.myPic()) { close(); return; }
      busy = true; msg.textContent = '';
      const { error, taken } = await A.api('/api/rivals', { act: 'pic', name: me.name, pin: me.pin, pic: id });
      busy = false;
      if (taken) { A.wrongPin(me); close(); if (!closed) A.pickPic(); return; } // Not this name's PIN any more: the sign-in box asks for it (the Rivals page has its own form).
      if (error) { msg.textContent = error; ring(own()); return; }
      A.keepPic(me.name, id); // It changes everywhere on the page.
      if (window.track) window.track('pic_picked', { pic: id });
      close();
    }
    // Snake: right here if this page has its card, or else on the game's own page. After a game of Snake its Play again button is behind this box.
    function toSnake() {
      const card = A.card('snake'), on = A.current();
      close();
      if (on && on.id === 'snake') return;
      if (document.contains(card)) card.click(); else location.href = A.root + 'games/snake.html#play';
    }
    function paint() {
      const top = A.champ && A.champ('snake'), mine = A.isGold(me.name), left = Object.keys(PRIZES).filter((id) => !won.includes(id));
      const gold = el('div', 'picgold' + (mine ? ' mine' : ''), A.drawing(GOLD),
        el('p', '', el('b', '', mine ? 'You wear the golden snake!' : 'The golden snake'),
          mine ? 'You are number 1 in Snake. When somebody beats you, it is theirs and you get your own pic back.'
            : 'Only the number 1 in Snake wears it.' + (top ? ' Now that is ' + top.name + ', with ' + top.score + '.' : '')));
      if (!mine) { const go = el('button', '', top ? 'Beat ' + top.name : 'Play Snake'); go.type = 'button'; go.addEventListener('click', toSnake); gold.append(go); }
      const list = picker([...won].reverse().concat(Object.keys(FREE)), own(), pick, won.filter((id) => !seen.includes(id)));
      body.replaceChildren(gold, ...(mine ? [el('p', 'picown', 'Your own pic:')] : []), list);
      if (!left.length) return;
      const more = el('div', 'picmore', el('p', '', el('b', '', left.length + (won.length ? ' more to win' : ' pics to win')), 'Win a week in Jurtu Rivals and you get the next one.'), el('div', '', ...left.map(A.drawing)));
      if (!document.getElementById('rv')) { const go = el('a', '', 'Play a friend'); go.href = A.root + 'rivals/'; more.append(go); } // Not on the Rivals page itself.
      body.append(more);
    }
    paint();
    done.addEventListener('click', close);
    pop.addEventListener('click', (e) => { if (e.target === pop) close(); }); // A tap beside the box.
    document.addEventListener('keydown', keys);
    document.body.append(pop);
    (pop.querySelector('[aria-pressed="true"]') || done).focus({ preventScroll: true });
    // Pics can have been won since this device last heard about it, or on another one. Only somebody who has played a week can have any:
    // they have a badge for it (js/progress.js).
    let played = false; try { played = !!JSON.parse(localStorage.getItem('arcade:progress')).flags.rivalfirst; } catch (e) {}
    if (played || kept(me.name).see) A.api('/api/rivals', { act: 'see', name: me.name, pin: me.pin }).then(({ data }) => {
      const now = wonBy(data);
      if (gone || busy || !data || now.join() === won.join()) return;
      won = now; paint();
    });
  }

  A.pics = { free: FREE, prizes: PRIZES, picker, open };
})();
