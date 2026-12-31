/* jurtu.com progress: daily streaks, badges, the My profile page, and challenge links from friends.
   Everything here is saved in this browser (localStorage "arcade:progress"), like the best scores. With a leaderboard name,
   js/arcade.js also keeps a copy with the name on the server, so it follows the player to every device ("Your scores on
   every device" there). It listens to js/arcade.js through Arcade.on(). */
(() => {
  const A = window.Arcade;
  if (!A) return;
  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  // The game cards come from js/arcade.js: the front page menu, or the hidden copy on a game's own page.
  const cards = () => A.cards();
  const card = (gid) => A.card(gid);
  const nameOf = (gid) => { const c = card(gid); return c ? c.querySelector('h2').textContent : gid; };

  /* ---------- Saved progress ---------- */
  const KEY = 'arcade:progress';
  const fresh = () => ({ streak: { n: 0, best: 0, last: '' }, played: {}, total: 0, bests: 0, words: 0, dailyDays: [], ladderDays: [], saved: 0, sent: 0, beat: 0, flags: {}, badges: {} });
  let P = fresh();
  try { P = Object.assign(fresh(), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  let full = false; // The browser had no room left to save: what this page knows is then newer than what is saved.
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(P)); full = false; } catch (e) { full = true; } };
  // Read again before anything is added: the site can be open in two tabs, or this page can be one the browser kept while
  // the player was on a game's own page. Writing the old copy back would throw away the badges earned there.
  const reload = () => { if (!full) try { const s = localStorage.getItem(KEY); if (s) P = Object.assign(fresh(), JSON.parse(s)); } catch (e) {} };

  // The player's own calendar day (not UTC), so a streak follows their own midnight.
  const localDay = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const dayBefore = (day) => { const d = new Date(day + 'T12:00:00'); d.setDate(d.getDate() - 1); return localDay(d); };
  // The streak as it stands today: still alive if the last game was today or yesterday.
  // A streak played "tomorrow" is a clock that was a day ahead, or a flight west just after midnight: that day counts as today.
  const playedToday = () => P.streak.last === localDay() || P.streak.last === localDay(new Date(Date.now() + 864e5));
  const liveStreak = () => (playedToday() || P.streak.last === dayBefore(localDay()) ? P.streak.n : 0);

  /* ---------- Badges ---------- */
  // [id, emoji, name, how to get it, test]. Add a new badge by adding a line here.
  // With true at the end it is a secret badge: My badges only says "Secret badge. Find it!" until the player has it.
  // Only games that are still on the site count (old saves can have Blackjack, which was taken off).
  const tried = () => cards().filter((c) => P.played[c.dataset.game]).length;
  // The most days in a row with a solved Daily Word Ladder (the first try of the day counts).
  function ladderRun() {
    const days = [...new Set((Array.isArray(P.ladderDays) ? P.ladderDays : []).map(String))].filter((d) => !Number.isNaN(Date.parse(d + 'T12:00:00Z'))).sort();
    let best = 0, run = 0, prev = '';
    days.forEach((d) => {
      const next = prev && new Date(Date.parse(prev + 'T12:00:00Z') + 864e5).toISOString().slice(0, 10);
      run = d === next ? run + 1 : 1; best = Math.max(best, run); prev = d;
    });
    return best;
  }
  const BADGES = [
    ['first', '🎮', 'First game', 'Finish any game.', () => P.total >= 1],
    ['explorer', '🧭', 'Explorer', 'Play 5 different games.', () => tried() >= 5],
    ['collector', '🗂️', 'Collector', 'Play every game on jurtu.com.', () => tried() >= cards().length],
    ['regular', '🕹️', 'Regular', 'Finish 50 games.', () => P.total >= 50],
    ['legend', '👑', 'Arcade legend', 'Finish 250 games.', () => P.total >= 250],
    ['streak3', '🔥', 'On fire', 'Play 3 days in a row.', () => P.streak.best >= 3],
    ['streak7', '📅', 'Week warrior', 'Play 7 days in a row.', () => P.streak.best >= 7],
    ['streak30', '☄️', 'Unstoppable', 'Play 30 days in a row.', () => P.streak.best >= 30],
    ['daily', '☀️', 'Daily player', 'Play a Daily Challenge.', () => P.dailyDays.length >= 1],
    ['daily10', '🗓️', 'Daily devotee', 'Play the Daily Challenge on 10 different days.', () => P.dailyDays.length >= 10],
    ['ladder3', '🪜', 'Ladder climber', 'Solve the Daily Word Ladder 3 days in a row.', () => ladderRun() >= 3],
    ['ladder7', '🧗', 'Sky high', 'Solve the Daily Word Ladder 7 days in a row.', () => ladderRun() >= 7],
    ['pb', '📈', 'Personal best', 'Beat your own best score 10 times.', () => P.bests >= 10],
    ['board', '📋', 'On the board', 'Save a score on a leaderboard.', () => P.saved >= 1],
    ['top10', '🏆', 'Top 10', 'Make the top 10 of any leaderboard.', () => !!P.flags.top10],
    ['number1', '🥇', 'Number one', 'Be #1 on any leaderboard.', () => !!P.flags.number1],
    ['challenger', '📨', 'Challenger', 'Send a challenge to a friend.', () => P.sent >= 1],
    ['rival', '⚔️', 'Rival', 'Beat a friend\'s challenge.', () => P.beat >= 1],
    // Jurtu Rivals. The leaderboard server works out who has these (prizes() in leaderboard/worker.js), and A.earn() below puts them here.
    ['rivalfirst', '🤝', 'First rivalry', 'Finish a week against a friend in Jurtu Rivals.', () => !!P.flags.rivalfirst],
    ['rivalwon', '🎖️', 'Rivalry won', 'Win a week in Jurtu Rivals.', () => !!P.flags.rivalwon],
    ['rivalsweep', '🧹', 'Clean sweep', 'Win all five games of a week in Jurtu Rivals.', () => !!P.flags.rivalsweep],
    ['rivalback', '🪃', 'Comeback', 'Be behind on Sunday and still win the week in Jurtu Rivals.', () => !!P.flags.rivalback],
    ['rivalhat', '🎩', 'Hat-trick', 'Win three weeks in a row in Jurtu Rivals.', () => !!P.flags.rivalhat],
    ['rivalold', '🦕', 'Old rivals', 'Play ten weeks against the same friend in Jurtu Rivals.', () => !!P.flags.rivalold],
    ['rivalgroup', '🥳', 'Best of the bunch', 'Win a week in a group in Jurtu Rivals.', () => !!P.flags.rivalgroup],
    ['rivalfull', '👥', 'Full house', 'Play a week in a group where all 12 play in Jurtu Rivals.', () => !!P.flags.rivalfull],
    ['snake', '🐍', 'Long snake', 'Eat 25 fruit in one game of Snake.', () => !!P.flags.snake],
    ['stack', '🏙️', 'Skyscraper', 'Stack 25 blocks in Stack Tower.', () => !!P.flags.stack],
    ['ace', '⛳', 'Hole in one', 'Get a hole in one in Minigolf.', () => !!P.flags.ace],
    ['golfwin', '🏌️', 'Golf champ', 'Beat all 3 bots in a round of Minigolf.', () => !!P.flags.golfwin],
    ['words10', '🔤', 'Word nerd', 'Solve 10 words in Word Guesser.', () => P.words >= 10],
    ['words100', '📚', 'Dictionary', 'Solve 100 words in Word Guesser.', () => P.words >= 100],
    ['quiz10', '🧠', 'Know-it-all', 'Get 10 right in a row in Higher or Lower.', () => !!P.flags.quiz10],
    ['poolwin', '🎱', 'Pool champ', 'Beat the computer in Pool.', () => !!P.flags.poolwin],
    ['poolhard', '🎯', 'Cue master', 'Beat the Hard computer in Pool.', () => !!P.flags.poolhard],
    ['poolrun', '⚡', 'On a roll', 'Pot 4 of your balls in one turn in Pool.', () => !!P.flags.poolrun],
    ['bowlturkey', '🦃', 'Turkey', 'Throw 3 strikes in a row in Jurtu Bowling.', () => !!P.flags.bowlturkey],
    ['bowl200', '🎳', '200 club', 'Score 200 in one game of Jurtu Bowling.', () => !!P.flags.bowl200],
    ['bowl300', '💯', 'Perfect game', 'Score 300 in Jurtu Bowling: 12 strikes in a row.', () => !!P.flags.bowl300],
    ['bowlwins', '👾', 'Beat Jurtu', 'Beat Jurtu 3 times in a row in Jurtu Bowling.', () => !!P.flags.bowlwins],
    ['ppgame', '🏓', 'Game point', 'Win a game against the computer in Ping Pong at 50% or harder.', () => !!P.flags.ppgame],
    ['ppwin', '🥇', 'Table tennis champ', 'Beat the computer in a Ping Pong match at 50% or harder.', () => !!P.flags.ppwin],
    ['pprally', '🔁', 'Long rally', 'Win a point after a rally of 12 shots or more in Ping Pong.', () => !!P.flags.pprally],
    ['skichal', '🎿', 'Challenge accepted', 'Beat a park challenge in Endless Ski.', () => !!P.flags.skichal],
    ['skichal5', '🏔️', 'Park boss', 'Beat 5 park challenges in one run of Endless Ski.', () => !!P.flags.skichal5],
    ['terr10', '🗺️', 'Land grabber', 'Hold 10% of the map in Territory.io.', () => !!P.flags.terr10],
    ['terrko', '✂️', 'Trail cutter', 'Knock out 5 players in one game of Territory.io.', () => !!P.flags.terrko],
    ['terrtop', '👑', 'Top of the map', 'Be #1 on the map ranking during a Territory.io game.', () => !!P.flags.terrtop],
    ['riderflip2', '🤸', 'Double flip', 'Land a double flip in Flip Rider.', () => !!P.flags.riderflip2],
    ['riderdone', '🏍️', 'Stunt rider', 'Finish all 20 levels of Flip Rider.', () => !!P.flags.riderdone],
    ['ridergold', '🥇', 'Gold rider', 'Win a gold medal on every level of Flip Rider.', () => !!P.flags.ridergold],
    ['riderbike', '🔧', 'New wheels', 'Buy a new bike in the Flip Rider garage.', () => !!P.flags.riderbike],
    ['ridersecret', '💎', 'Secret route', 'Find a secret gem in Flip Rider.', () => !!P.flags.ridersecret],
    ['lightspro', '🚦', 'Pro driver', 'Average under 230 ms in a Start Lights race.', () => !!P.flags.lightspro],
    ['lightsfast', '⚡', 'Lightning start', 'Average under 180 ms in a Start Lights race.', () => !!P.flags.lightsfast],
    ['sliceblast', '🥤', 'Blender Blast', 'Fill the smoothie cup in Smoothie Slice.', () => !!P.flags.sliceblast],
    ['slicecombo', '🍉', 'Fruit salad', 'Slice 10 fruit in one swipe in Smoothie Slice.', () => !!P.flags.slicecombo],
    ['slice100', '🍓', 'Juice master', 'Score 100 in Smoothie Slice Classic.', () => !!P.flags.slice100],
    ['gppodium', '🏁', 'Podium', 'Finish in the top 3 of an Apex GP race.', () => !!P.flags.gppodium],
    ['gpwin', '🏆', 'Race winner', 'Win an Apex GP race.', () => !!P.flags.gpwin],
    ['gpnostop', '🛞', 'One stop hero', 'Win an Apex GP race with just one pit stop.', () => !!P.flags.gpnostop],
    ['rjfirst', '🎵', 'On the beat', 'Finish a level in Rhythm Jumper.', () => !!P.flags.rjfirst],
    ['rjcombo', '⚡', 'Combo king', 'Get a 50 jump combo in Rhythm Jumper.', () => !!P.flags.rjcombo],
    ['rjall', '🎧', 'Rhythm master', 'Finish all 15 levels of Rhythm Jumper.', () => !!P.flags.rjall],
    ['chain10', '⛓️', 'Strong link', 'Say back a chain of 10 words in Reaction Chain.', () => !!P.flags.chain10],
    ['chain20', '🐘', 'Never forgets', 'Say back a chain of 20 words in Reaction Chain.', () => !!P.flags.chain20],
    ['flipcaps', '🧢', 'Cap collector', 'Find all 3 bottle caps of a level in Bottle Flip.', () => !!P.flags.flipcaps],
    ['flipperfect', '👌', 'Perfect five', 'Land right in the middle 5 times in a row in Bottle Flip.', () => !!P.flags.flipperfect],
    ['flipdone', '💧', 'Bottle boss', 'Clear all 40 levels of Bottle Flip.', () => !!P.flags.flipdone],
    ['flipgold', '🏅', 'Solid gold', 'Find all 120 bottle caps in Bottle Flip.', () => !!P.flags.flipgold],
    ['jurtufound', '🔎', 'Found you!', 'Find Jurtu 3 times on a day he is hiding.', () => !!P.flags.jurtufound, true], // js/mascot.js, "Secret days".
    ['fish10', '🐟', 'Good catch', 'Find 10 kinds of fish in Fishing.', () => !!P.flags.fish10],
    ['fish40', '🎣', 'Fish expert', 'Find 40 kinds of fish in Fishing.', () => !!P.flags.fish40],
    ['fishall', '📖', 'The whole book', 'Find every fish of all six places in Fishing.', () => !!P.flags.fishall],
    ['treasure', '💰', 'Treasure hunter', 'Open a treasure chest in Fishing.', () => !!P.flags.treasure],
    ['legendfish', '🌟', 'Living legend', 'Catch a legendary fish in Fishing.', () => !!P.flags.legendfish],
    ['rumourfish', '🗞️', 'It was true!', 'Catch the fish from the rumour of the day in Fishing.', () => !!P.flags.rumourfish],
    ['mythicfish', '🦖', 'Not a myth', 'Catch a Mythic fish in Fishing.', () => !!P.flags.mythicfish],
    ['divinefish', '🌈', 'Golden moment', 'Catch a Divine fish in Fishing.', () => !!P.flags.divinefish],
    ['cosmicfish', '🛸', 'Out of this world', 'Catch a Cosmic fish in Fishing.', () => !!P.flags.cosmicfish],
    ['night', '🦉', 'Night owl', 'Finish a game between midnight and 5 am.', () => !!P.flags.night],
    ['bowl67', '🙌', 'Six Seven', 'Leave only pins 6 and 7 standing in Jurtu Bowling.', () => !!P.flags.bowl67, true],
    ['sleigh67', '🤷', 'How Did You Find This?', 'Get exactly 67 in Jurtu Run.', () => !!P.flags.sleigh67, true],
    ['secretfish', '👻', 'Who Was That?', 'Catch a secret fish in Fishing.', () => !!P.flags.secretfish, true],
  ];
  // Checks every badge and returns the ones that were just earned. changed: false when nothing was added to what is saved.
  function check(changed = true) {
    const got = [];
    BADGES.forEach(([bid, , , , test]) => { if (!P.badges[bid] && test()) { P.badges[bid] = Date.now(); got.push(bid); } });
    if (changed || got.length) save();
    return got;
  }
  const badge = (bid) => BADGES.find((b) => b[0] === bid);

  /* ---------- Pop-up messages ---------- */
  // "Badge unlocked" and streak messages slide in at the top. While a game is being played they wait for game over.
  const toastBox = el('div', 'toasts'); toastBox.setAttribute('aria-live', 'polite'); document.body.appendChild(toastBox);
  let waiting = [];
  function toast(icon, title, text) {
    if (A.playing()) { waiting.push([icon, title, text]); return; }
    const t = el('div', 'toast');
    const words = el('div'); words.append(el('b', '', title), el('span', '', text));
    t.append(el('span', 'ticon', icon), words);
    toastBox.appendChild(t);
    requestAnimationFrame(() => t.classList.add('in'));
    // Its time stands still while a game is played (css/arcade.css hides it then), so it is back at the next game over.
    let left = 3600 + toastBox.childElementCount * 400;
    const clock = setInterval(() => {
      if (A.playing() || (left -= 200) > 0) return;
      clearInterval(clock); t.classList.remove('in'); setTimeout(() => t.remove(), 400);
    }, 200);
  }
  const flush = () => { const w = waiting; waiting = []; w.forEach((m, i) => setTimeout(() => toast(...m), i * 350)); };
  A.toast = toast; // For js/tv.js: "You are on Jurtu TV!".
  const announce = (list) => list.forEach((bid) => { const b = badge(bid); toast(b[1], 'Badge unlocked: ' + b[2], b[3]); });
  // For js/rivals.js: a badge's line in BADGES, and the badges that the server says this player has. quiet: those that the page tells about itself.
  A.badge = badge;
  A.earn = (ids, quiet) => {
    reload();
    if (ids.every((bid) => P.flags[bid])) return;
    ids.forEach((bid) => { P.flags[bid] = true; });
    announce(check().filter((bid) => !quiet.includes(bid)));
  };

  /* ---------- A friend's challenge ---------- */
  // A link like ?play=stack&beat=40&from=OLIVER (or ?daily&on=2026-11-21&beat=...) from the "Challenge a friend" button.
  const q = new URLSearchParams(location.search);
  let chal = null;
  if (/^\d{1,8}(\.\d+)?$/.test(q.get('beat') || '')) {
    const day = q.has('daily') ? q.get('on') || A.today() : null;
    const gid = day ? A.dailyGame(day) : q.get('play');
    const from = String(q.get('from') || '').toUpperCase().replace(/[^A-Z0-9 _-]/g, '').slice(0, 12).trim() || 'your friend';
    // board: a game with a board per track (Apex GP) also says which track (&board=gpvalley).
    const its = ((gid && card(gid) && card(gid).dataset.boards) || '').split(',').map((b) => b.split(':')[0]);
    const board = !day && its.includes(q.get('board')) ? q.get('board') : gid;
    if (gid && (card(gid) || day) && (!day || day === A.today())) chal = { gid, board, day, score: Math.round(Number(q.get('beat'))), from, won: false };
  }
  const chalBox = el('div', 'chal'); chalBox.hidden = true;
  $('#stage').before(chalBox);
  const forThis = (d) => chal && d && d.id === chal.gid && (d.daily || null) === chal.day && (!d.board || d.board === chal.board);
  const show = (v) => (A.fmt ? A.fmt(chal.board, v) : String(v));
  const timed = () => card(chal.gid) && card(chal.gid).dataset.boardfmt === 'time';
  // What a game's extra board is called on its card: "60-Second Rush" for slicerush.
  const boardName = () => { const c = card(chal.gid), b = ((c && c.dataset.boards) || '').split(',').map((x) => x.split(':')).find((x) => x[0] === chal.board); return b ? b[1] : chal.board; };
  function paintChal(d) {
    chalBox.hidden = !forThis(d);
    if (chalBox.hidden) return;
    chalBox.textContent = '';
    const what = d.id === 'higherlower' ? 'run' : /^(points|moves|strokes)$/i.test(d.label || '') ? 'score' : (d.label || 'score').toLowerCase(); // That game's label is "In a row". Nobody says "ANNA's points of 900".
    chalBox.append(el('span', 'ticon', chal.won ? '🏆' : '⚔️'), el('span', '', chal.won
      ? 'You beat ' + chal.from + '! Send them a challenge back.'
      : 'Challenge: beat ' + chal.from + '\'s ' + what + ' of ' + show(chal.score) + (chal.board !== chal.gid ? ' (' + (timed() ? chal.board.replace(/^gp/, '') + ' track' : boardName()) + ')' : '') + (timed() ? '' : d.lowerWins ? ' (fewer is better)' : '') + '.'));
  }

  /* ---------- What happens in the games ---------- */
  A.on('open', (d) => {
    paintChal(d);
  });

  // The streak: the first finished game of a day adds one, or starts again at 1 after a missed day. True if it went up.
  function countDay() {
    const day = localDay();
    if (playedToday()) return false;
    P.streak.n = P.streak.last === dayBefore(day) ? P.streak.n + 1 : 1;
    P.streak.last = day; P.streak.best = Math.max(P.streak.best, P.streak.n);
    return true;
  }

  A.on('over', (d) => {
    reload();
    const streakUp = countDay();
    P.total++;
    P.played[d.id] = (P.played[d.id] || 0) + 1;
    if (d.better && d.prev !== null) P.bests++;
    if (d.daily && !P.dailyDays.includes(d.daily)) { P.dailyDays.push(d.daily); P.dailyDays = P.dailyDays.slice(-400); }
    if (new Date().getHours() < 5) P.flags.night = true;
    if (d.id === 'snake' && d.score >= 25) P.flags.snake = true;
    if (d.id === 'stack' && d.score >= 25) P.flags.stack = true;
    if (d.id === 'flappy' && d.score === 67) P.flags.sleigh67 = true; // Jurtu Run (it was Sleigh Ride when the badge was made). 68 is too many.

    // A friend's challenge: did this game beat it?
    const line = $('#ovp');
    if (forThis(d) && !d.none) {
      const won = d.lowerWins ? d.score < chal.score : d.score > chal.score;
      const gap = Math.abs(chal.score - d.score);
      const note = el('span', 'chalres', won
        ? '🏆 You beat ' + chal.from + '\'s ' + show(chal.score) + '!'
        : chal.from[0].toUpperCase() + chal.from.slice(1) + '\'s ' + show(chal.score) + ' still stands. ' + (gap === 0 ? 'You tied it, one more!' : timed() ? (gap / 100).toFixed(2) + ' s faster to go.' : gap + (d.daily ? ' too few this time.' : (d.lowerWins ? ' fewer' : ' more') + ' to go.')));
      line.append(' ', note);
      if (won && !chal.won) { chal.won = true; P.beat++; }
      paintChal(d);
    }

    const got = check();
    flush();
    if (streakUp && P.streak.n > 1) toast('🔥', P.streak.n + '-day streak!', 'Come back tomorrow to keep it going.');
    else if (streakUp) toast('🔥', 'Streak started!', 'Play a game every day to build your streak.');
    announce(got);
    paintHome();
  });

  A.on('saved', (d) => {
    reload();
    P.saved++;
    if (d.me && d.me.rank <= 10) P.flags.top10 = true;
    if (d.me && d.me.rank === 1) P.flags.number1 = true;
    announce(check());
  });
  A.on('shared', () => { reload(); P.sent++; announce(check()); });
  A.on('stat', (d) => {
    reload();
    if (d.kind === 'word') P.words += d.n;
    else if (d.kind === 'ladderday') { // Word Ladder: today's Daily ladder was solved on the first try. n is the day.
      if (!Array.isArray(P.ladderDays)) P.ladderDays = [];
      if (!P.ladderDays.includes(String(d.n))) { P.ladderDays.push(String(d.n)); P.ladderDays = P.ladderDays.slice(-400); }
    }
    else P.flags[d.kind] = true;
    // Rhythm Jumper's levels end on a screen of their own, not with a game over, so a finished level is counted here.
    if (d.kind === 'rjfirst') { countDay(); P.total++; P.played.rhythm = (P.played.rhythm || 0) + 1; }
    save();
    // Shown at game over, so nothing pops up while you play. No game open (Jurtu was found on the front page): right away.
    check().forEach((bid) => { const b = badge(bid); waiting.push([b[1], 'Badge unlocked: ' + b[2], b[3]]); });
    if (!A.current()) flush();
  });
  A.on('home', () => { reload(); paintHome(); flush(); });
  window.addEventListener('pageshow', (e) => { if (e.persisted) { reload(); paintHome(); } });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { reload(); paintHome(); } }); // A page left open: it can be another day now.

  /* ---------- Front page: streak and profile buttons ---------- */
  const streakBtn = $('#streak'), profBtn = $('#profopen');
  function paintHome() {
    if (!streakBtn) return; // A game's own page has no streak or badges buttons.
    const n = liveStreak();
    streakBtn.textContent = n ? '🔥 ' + n + '-DAY STREAK' : '🔥 START A STREAK';
    streakBtn.classList.toggle('cold', !n);
    streakBtn.title = !n ? 'Finish a game today to start a streak.'
      : playedToday() ? 'You played today. Come back tomorrow!' : 'Play a game today to keep your streak!';
    profBtn.textContent = '🏅 MY BADGES ' + Object.keys(P.badges).filter((b) => badge(b)).length + '/' + BADGES.length;
    paintRivals();
  }

  // The box of Jurtu Rivals. It tells about your match or your group, the one you looked at last, as the Rivals page saw it (js/rivals.js
  // keeps the server's last answer on this device). Nothing is asked here, so it only says what can't have changed since: against whom,
  // and how much is left.
  const rbox = $('#rivals'), rboxNew = rbox && rbox.innerHTML; // As it is for somebody without a match.
  function paintRivals() {
    if (!rbox) return;
    const me = A.player.get();
    let k = null; try { k = me && JSON.parse(localStorage.getItem('arcade:rivals@' + me.name)); } catch (e) {}
    const see = k && k.see, on = see && see.rivals ? see.rivals.map((r) => r.name) : [], old = see && see.past && see.past.length ? see.past[0].name : '';
    const groups = (see && see.groups) || [], crew = groups.find((c) => '#' + c.id === k.tab) || (on.includes(k && k.tab) ? null : groups[0]), others = crew ? crew.players.map((p) => p.name).filter((n) => n !== me.name) : on;
    if (rbox.innerHTML !== rboxNew) rbox.innerHTML = rboxNew;
    if (!on.length && !old && !crew) return;
    const name = on.length ? on[on.length - 1] : old, ms = see.end - Date.now() - (k.skew || 0), over = ms <= 0, n = (v, one, more) => v + ' ' + (v === 1 ? one : more);
    const time = (ms >= 864e5 ? n(Math.floor(ms / 864e5), 'day', 'days') : n(Math.max(1, Math.floor(ms / 36e5)), 'hour', 'hours')) + ' left';
    const tries = see.games.length * see.tries - Object.values(see.mine).reduce((s, t) => s + t.length, 0);
    let line = time + '. ' + (tries ? 'You still have ' + n(tries, 'try', 'tries') + '.' : 'You have played all your tries.'), go = tries ? '▶ PLAY' : '▶ LOOK';
    if (over) { line = others.length ? 'The week is over. Who won?' : crew ? 'Five new games are here.' : 'Five new games are here. Ask for a rematch!'; go = others.length ? '▶ SEE' : '▶ PLAY'; }
    else if (!crew && !on.length) { line = 'Ask for a rematch this week: ' + time + '.'; go = '▶ PLAY'; }
    rbox.querySelector('.dtag').textContent = 'JURTU RIVALS';
    rbox.querySelector('h2').textContent = crew ? (crew.owner === me.name ? 'Your group' : crew.owner + '\'s group') : 'You against ' + (on.length > 1 ? on.length + ' friends' : name);
    $('#rbline').textContent = line; $('#rbplay').textContent = go;
    const last = see.past.find((p) => p.name === name && p.me !== p.them); // Who lost it wears the fish, as on the Rivals page.
    const face = (who, fish) => { const s = el('span', fish ? 'fish' : ''); s.append(A.pic(who, see.pics[who])); return s; };
    if (crew) { $('#rbpics').replaceChildren(...[me.name, ...others.slice(0, 2)].map((n) => face(n))); return; }
    $('#rbpics').replaceChildren(face(me.name, last && last.me < last.them), face(name, last && last.me > last.them));
  }

  /* ---------- My profile page ---------- */
  const prof = $('#profile'), home = $('#home');
  function stat(n, label) { const d = el('div', 'pstat'); d.append(el('b', '', String(n)), el('span', '', label)); return d; }
  function openProfile() {
    const me = A.player.get();
    $('#pname').textContent = me ? 'Playing as ' + me.name : 'No leaderboard name yet. Pick one in the Daily Challenge box.';
    if (me) {
      const change = el('button', 'link', 'Change pic'); change.type = 'button'; change.dataset.rivals = '';
      change.addEventListener('click', () => A.pickPic());
      $('#pname').prepend(A.pic(me.name, A.myPic())); $('#pname').append(' ', change);
    }
    const n = liveStreak();
    const nudge = !P.total ? 'Finish any game to start your first streak.'
      : playedToday() ? 'You played today. Come back tomorrow to make it ' + (n + 1) + '!'
        : n ? 'Play a game today to keep your ' + n + '-day streak!' : 'Your streak ended. Play a game today to start a new one.';
    $('#pnudge').textContent = nudge;
    const stats = $('#pstats'); stats.textContent = '';
    const earned = BADGES.filter((b) => P.badges[b[0]]).length;
    stats.append(stat('🔥 ' + n, 'Day streak'), stat(P.streak.best, 'Best streak'), stat(P.total, 'Games finished'),
      stat(tried() + '/' + cards().length, 'Games tried'), stat(earned + '/' + BADGES.length, 'Badges'));
    const grid = $('#pbadges'); grid.textContent = '';
    // Earned badges first, newest first, then the ones still to get.
    const order = BADGES.slice().sort((a, b) => (P.badges[b[0]] || 0) - (P.badges[a[0]] || 0));
    order.forEach(([bid, icon, title, how, , secret]) => {
      const has = !!P.badges[bid];
      if (secret && !has) { icon = '❓'; title = 'Secret badge'; how = 'Find it!'; }
      const t = el('div', 'pbadge' + (has ? ' got' : ''));
      t.append(el('span', 'ticon', icon), el('b', '', title), el('span', '', how));
      if (has) t.append(el('em', '', 'Earned ' + new Date(P.badges[bid]).toLocaleDateString('en', { month: 'short', day: 'numeric' })));
      t.title = has ? 'Earned!' : 'Not yet: ' + how;
      grid.appendChild(t);
    });
    const list = $('#pbest'); list.textContent = '';
    cards().forEach((c) => {
      const gid = c.dataset.game, best = A.store.get(gid);
      const li = el('li'); li.style.setProperty('--c', c.style.getPropertyValue('--c'));
      li.append(el('span', '', nameOf(gid)), el('b', '', best === null ? '—' : A.fmt ? A.fmt(gid, best) : String(best)), el('span', 'plays', (P.played[gid] || 0) + '×'));
      list.appendChild(li);
    });
    home.hidden = true; $('#boards').hidden = true; $('#game').hidden = true; prof.hidden = false;
    if (A.pageStep) A.pageStep(); // The phone's back button then goes back to the games.
    window.scrollTo(0, 0);
  }
  function closeProfile() { if (A.pageStepDone) A.pageStepDone(); prof.hidden = true; home.hidden = false; paintHome(); profBtn.focus(); }
  if (prof) { // The profile page is only on the front page.
    streakBtn.addEventListener('click', openProfile);
    profBtn.addEventListener('click', openProfile);
    $('#pback').addEventListener('click', closeProfile);
  }

  // Scores and badges from the player's other devices just arrived (js/arcade.js, "Your scores on every device"): load them.
  A.on('synced', () => {
    try { P = Object.assign(fresh(), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { P = fresh(); }
    check(false); // Not saved again: another tab can be emptying the device right now ("Switch player").
    paintHome();
    if (prof && !prof.hidden) openProfile();
  });

  // Older players already have best scores saved: count those games as tried, so their badges show up right away.
  cards().forEach((c) => { const gid = c.dataset.game; if (A.store.get(gid) !== null && !P.played[gid]) P.played[gid] = 1; });
  // (Not Manhattan Landscape: it is tried by looking at it, but nothing is finished there. See games/manhattan/visit.js.)
  if (!P.total) P.total = Object.entries(P.played).reduce((s, [g, v]) => (g === 'manhattan' ? s : s + v), 0);
  check();
  paintHome();
  const now = A.current(); if (now) paintChal(Object.assign({}, now, { label: '' }));
  if (q.has('profile') && prof) openProfile();
})();
