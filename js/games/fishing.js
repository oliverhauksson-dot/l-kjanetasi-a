/* Fishing (game id "fishing"). Loaded on demand by js/arcade.js the first time the game is opened.
   Two ways to play, picked on the start menu:
   - Adventure: no clock and no score. Six places with their own fish, weather and time of day, a fish book, special bait
     from missions, treasure chests, an aquarium, a rumour a day, fish that only come in one season, and giants (Mythic, Divine
     and Cosmic) that come by the clock: every 25, 50 and 100 minutes, at the same moment for everyone (GIANTS).
   - 60 seconds: one round from morning to sunset for points. It has the leaderboard and the "Challenge a friend" link. Its
     fish and their numbers (ROUND) are exactly the ones from before the adventure, so old and new scores can be compared.
   Both are fished the same way. Hold to swing the rod back, let go to cast (longer hold = further). The hook sinks until you
   tap again, so you choose how deep to fish. Fish come and nibble; when the float is pulled under, press fast to hook the
   fish. Then reel: holding pulls the fish in but tightens the line. Keep the tension in the green. Too tight for too long
   and the line snaps; too slack and the fish shakes the hook.

   How the file is laid out: 1. the numbers and lists (places, fish, bait, treasure), 2. what is saved, 3. sound, 4. painting
   fish, 5. painting everything else that is small (bait, treasure, icons), 6. painting the places and the weather, 7. the
   game, 8. the pictures on the screen while you fish, 9. the menu, the book, the map, the bait box and the aquarium.
   Everything is drawn here with canvas shapes: there are no picture or sound files.
   A new fish: one line in FISH, with its picture in the same line (ART says what the words in there do). */
(() => {
  const { ctx, rand, clamp, sfx, setScore, over, tween } = Arcade;
  const calm = () => !!(Arcade.calm && Arcade.calm());
  const TOUCH = Arcade.touch, TAP = TOUCH ? 'Tap' : 'Click';
  const TAU = Math.PI * 2, INK = '#1c1433';
  const FONT = '"Lilita One", "Arial Black", Impact, sans-serif';
  if (typeof FontFace === 'function' && document.fonts) {
    try { const f = new FontFace('Lilita One', 'url(' + (Arcade.root || '') + 'fonts/lilita-one.woff2)'); document.fonts.add(f); f.load().then(() => game.repaint(), () => {}); } catch (e) {}
  }

  /* ---------- 1. Numbers and lists ---------- */
  const LO = 0.3;        // Below this on the tension bar the line is slack.
  const ROUND = 60;      // Seconds in a round.
  // The lake of the round, in pixels: the surface, the bottom, the end of the dock and its planks (see section 6). Never another
  // shape than this one, so that everybody on the leaderboard played on the same lake.
  const FIELD = { W: 400, H: 560, SURF: 182, BOTTOM: 516, DOCK: 96, DECK: 160, tall: true, small: false };
  // The fish of the round. pts: points for an average one. len, ht: size in pixels. depth: the band they swim in (pixels).
  // speed: swimming speed. see: how far away they notice the hook. pull: how hard they fight. zone: how wide the green part of
  // the tension bar is. bite: seconds you have to hook them. runs: how often they make a run for it. reel: how fast they come
  // in. cm: real size range. weight: how often they turn up. Changing one changes the scores: the leaderboard would not be fair.
  const RACE = {
    minnow: { pts: 10, len: 16, ht: 6, depth: [196, 300], speed: 55, see: 90, pull: 0.3, zone: 0.46, bite: 0.8, runs: 0.25, reel: 220, cm: [5, 9], weight: 24 },
    perch: { pts: 25, len: 24, ht: 11, depth: [200, 350], speed: 45, see: 95, pull: 0.45, zone: 0.42, bite: 0.7, runs: 0.35, reel: 195, cm: [15, 28], weight: 22 },
    trout: { pts: 50, len: 32, ht: 11, depth: [260, 420], speed: 50, see: 100, pull: 0.6, zone: 0.38, bite: 0.6, runs: 0.45, reel: 170, cm: [25, 45], weight: 18 },
    salmon: { pts: 80, len: 40, ht: 13, depth: [300, 460], speed: 60, see: 110, pull: 0.75, zone: 0.34, bite: 0.55, runs: 0.55, reel: 160, cm: [50, 80], weight: 12 },
    pike: { pts: 120, len: 54, ht: 11, depth: [240, 440], speed: 72, see: 130, pull: 0.95, zone: 0.3, bite: 0.5, runs: 0.65, reel: 135, cm: [60, 110], weight: 9 },
    catfish: { pts: 150, len: 50, ht: 15, depth: [450, 504], speed: 28, see: 95, pull: 1.0, zone: 0.32, bite: 0.7, runs: 0.5, reel: 115, cm: [60, 120], weight: 8 },
    gold: { pts: 400, len: 26, ht: 12, depth: [230, 440], speed: 88, see: 120, pull: 0.9, zone: 0.26, bite: 0.42, runs: 0.75, reel: 145, cm: [20, 30], weight: 2.6 },
    shark: { pts: 1000, len: 96, ht: 26, depth: [430, 488], speed: 50, see: 150, pull: 1.25, zone: 0.24, bite: 0.45, runs: 0.8, reel: 95, cm: [180, 260], weight: 1.3 },
  };
  // What else can hang on the hook. It lies on the bottom: leave the hook next to it.
  const JUNK = {
    boot: { name: 'Old Boot', pts: 0, len: 26, ht: 22, pull: 0.15, zone: 0.5, bite: 1.4, runs: 0, reel: 200, cm: [27, 31] },
    chest: { name: 'Treasure Chest', pts: 0, len: 34, ht: 26, pull: 0.5, zone: 0.42, bite: 1.8, runs: 0, reel: 105, cm: [60, 60] },
  };

  // How rare a fish is. w: how often it comes. The rest is how it fights, as in RACE, for the fish without numbers of their own.
  const TIERS = {
    common: { name: 'Common', c: '#6f879e', w: 24, pull: 0.42, zone: 0.46, bite: 0.9, runs: 0.3, reel: 195, see: 95 },
    uncommon: { name: 'Uncommon', c: '#34a04c', w: 13, pull: 0.62, zone: 0.41, bite: 0.8, runs: 0.45, reel: 170, see: 100 },
    rare: { name: 'Rare', c: '#2382e2', w: 6.5, pull: 0.85, zone: 0.36, bite: 0.7, runs: 0.6, reel: 150, see: 115 },
    epic: { name: 'Epic', c: '#9747e4', w: 3.2, pull: 1, zone: 0.32, bite: 0.65, runs: 0.65, reel: 135, see: 125 },
    legendary: { name: 'Legendary', c: '#ee8d0c', w: 1.4, pull: 1.15, zone: 0.28, bite: 0.6, runs: 0.78, reel: 115, see: 140 },
    secret: { name: 'Secret', c: '#e23a7b', w: 0, pull: 0.9, zone: 0.34, bite: 0.9, runs: 0.6, reel: 130, see: 150 },
    // The giants. c2: their colour runs into a second one. reel: how much of the way to the dock in a second. More about them in GIANTS.
    mythic: { name: 'Mythic', c: '#e0263a', c2: '#ff8a1f', w: 0, pull: 1.05, zone: 0.165, bite: 0.9, runs: 0.78, reel: 0.37, see: 200 },
    divine: { name: 'Divine', c: '#e39a00', c2: '#ffe14a', w: 0, pull: 1.1, zone: 0.16, bite: 0.85, runs: 0.68, reel: 0.42, see: 200 },
    cosmic: { name: 'Cosmic', c: '#5a2fff', c2: '#ff4fc0', w: 0, pull: 1.15, zone: 0.157, bite: 0.8, runs: 0.7, reel: 0.44, see: 200 },
  };
  const TOP = ['epic', 'legendary', 'secret', 'mythic', 'divine', 'cosmic']; // They get a bigger show.

  // The giants come by the real clock, at the same moment for everyone, so nothing has to be asked from a server. every: minutes from
  // one visit to the next, from: where in the clock they start, so that two of them never come at the same time. stay: minutes that a
  // visit lasts. hearts: how often one has to be pulled to the dock before it gives up. sway: how fast the green part of the bar
  // moves around. warn: how long it shakes its head before it pulls. fish: who comes. The mythic one depends on the place, the others take turns and come to every place.
  const GIANTS = {
    cosmic: { every: 100, from: 0, stay: 6, hearts: 4, sway: 0.37, warn: 0.37, fish: ['ufo', 'planet', 'blackhole'] },
    divine: { every: 50, from: 25, stay: 5, hearts: 3, sway: 0.36, warn: 0.38, fish: ['unicorn', 'cloudwhale', 'sundragon'] },
    mythic: { every: 25, from: 12.5, stay: 4, hearts: 2, sway: 0.4, warn: 0.385, fish: { pine: 'moose', frost: 'mammoth', marsh: 'turtle', coral: 'captain', ember: 'rex', deep: 'megalodon' } },
  };
  const TRIES = 3; // So often a giant bites in one visit. After that it has seen enough of you.

  // A day at the lake: from, to: hours. secs: how long that part takes. "Daytime" is everything but the night.
  const PARTS = [
    { id: 'dawn', name: 'Morning', from: 5, to: 8, secs: 35 },
    { id: 'day', name: 'Day', from: 8, to: 18, secs: 110 },
    { id: 'eve', name: 'Evening', from: 18, to: 21, secs: 60 },
    { id: 'night', name: 'Night', from: 21, to: 29, secs: 110 },
  ];
  // name: on the screen. fish: how the fish book says when a fish comes.
  const WEATHER = {
    clear: { name: 'Clear', fish: 'Clear weather' }, clouds: { name: 'Cloudy', fish: 'Cloudy' }, rain: { name: 'Rain', fish: 'Rain' }, storm: { name: 'Thunder', fish: 'Thunder' },
    fog: { name: 'Fog', fish: 'Fog' }, snow: { name: 'Snow', fish: 'Snow' }, aurora: { name: 'Northern lights', fish: 'Northern lights' }, ash: { name: 'Ash rain', fish: 'Ash rain' },
    lava: { name: 'Eruption', fish: 'Eruption' }, stars: { name: 'Shooting stars', fish: 'Shooting stars' }, rainbow: { name: 'Rainbow', fish: 'Rainbow' },
  };
  const WET = ['rain', 'storm', 'fog'];
  const HOURS = { day: 'Daytime', night: 'Night', eve: 'Evening', midnight: 'Midnight' };

  // The places. need: how many kinds of fish you have to know before it opens. sky: how often each weather comes, for every part
  // of the day. clue: the note about its secret fish, found in a treasure chest. prize: what a full page in the book brings.
  const PLACES = [
    { id: 'pine', short: 'Pine', name: 'Pine Lake', need: 0, prize: 'cabin', about: 'Calm water and tall trees',
      sky: { dawn: { clear: 4, fog: 3, clouds: 2 }, day: { clear: 5, clouds: 3, rain: 3 }, eve: { clear: 5, clouds: 2, rain: 2 }, night: { clear: 5, clouds: 2, rain: 2 } },
      clue: 'Fish up the old boot at Pine Lake. Then use it as bait.' },
    { id: 'frost', short: 'Frost', name: 'Frost Lake', need: 5, prize: 'igloo', about: 'Snow, ice and northern lights',
      sky: { dawn: { clear: 3, snow: 4 }, day: { clear: 3, snow: 5, clouds: 1 }, eve: { clear: 3, snow: 3 }, night: { clear: 3, snow: 3, aurora: 4 } },
      clue: 'At Frost Lake something fluffy wakes up at midnight.' },
    { id: 'marsh', short: 'Marsh', name: 'Misty Marsh', need: 11, prize: 'frog', about: 'Fog, frogs and fireflies',
      sky: { dawn: { fog: 5, clouds: 2 }, day: { clouds: 3, rain: 4, fog: 3, clear: 2 }, eve: { fog: 4, rain: 2, storm: 3 }, night: { fog: 5, clear: 2, storm: 4 } },
      clue: 'A foggy night at Misty Marsh? Follow the bubbles that have no fish.' },
    { id: 'coral', short: 'Coral', name: 'Coral Bay', need: 18, prize: 'palm', about: 'Warm sea and bright coral',
      sky: { dawn: { clear: 4, clouds: 2 }, day: { clear: 5, rain: 2, rainbow: 3 }, eve: { clear: 5, clouds: 1 }, night: { clear: 4, storm: 1, rain: 1 } },
      clue: 'It can\'t dive. At Coral Bay, stop your hook at the very top.' },
    { id: 'ember', short: 'Ember', name: 'Ember Lake', need: 26, prize: 'volcano', about: 'A lake next to a volcano',
      sky: { dawn: { clear: 3, ash: 3 }, day: { clear: 4, ash: 4, lava: 2 }, eve: { clear: 3, ash: 2, lava: 3 }, night: { clear: 3, ash: 2, lava: 3 } },
      clue: 'At Ember Lake, three perfect hooks in a row wake it up.' },
    { id: 'deep', short: 'Deep', name: 'The Deep', need: 35, prize: 'lighthouse', about: 'Dark water where fish glow',
      sky: { dawn: { clear: 3, fog: 3 }, day: { clear: 4, clouds: 3, storm: 2 }, eve: { clear: 4, storm: 3 }, night: { clear: 2, stars: 4, storm: 4 } },
      clue: 'It comes when you have met everyone else in The Deep.' },
  ];
  // The seasons, by the real date. Their fish swim at every place while the season lasts.
  const SEASONS = [
    { id: 'winter', name: 'Winter', months: [12, 1, 2], span: 'December to February' }, { id: 'spring', name: 'Spring', months: [3, 4, 5], span: 'March to May' },
    { id: 'summer', name: 'Summer', months: [6, 7, 8], span: 'June to August' }, { id: 'autumn', name: 'Autumn', months: [9, 10, 11], span: 'September to November' },
  ];

  // Bait. count: which number of the save its mission looks at (see stats in section 2), goal: how high that has to be.
  const BAIT = [
    { id: 'worm', name: 'Worm', text: 'Every fish bites on it sometimes' },
    { id: 'corn', name: 'Sweetcorn', text: 'Small fish and carp love it', count: 'fish', goal: 5, job: 'Catch 5 fish' },
    { id: 'fly', name: 'Rain Fly', text: 'For fish that look up to the top', count: 'wet', goal: 4, job: 'Catch 4 fish in rain or fog' },
    { id: 'glow', name: 'Glow Worm', text: 'Shines for fish that love the dark', count: 'night', goal: 5, job: 'Catch 5 fish at night' },
    { id: 'shrimp', name: 'Ice Shrimp', text: 'The best snack in cold water', count: 'snow', goal: 4, job: 'Catch 4 fish while it snows' },
    { id: 'spoon', name: 'Silver Spoon', text: 'Big hunters come for it', count: 'big', goal: 1, job: 'Catch a fish longer than 1 metre' },
    { id: 'lamp', name: 'Deep Lamp', text: 'Fish near the bottom see it', count: 'deep', goal: 6, job: 'Catch 6 fish near the bottom' },
    { id: 'magnet', name: 'Magnet', text: 'Finds more treasure chests', count: 'chest', goal: 3, job: 'Open 3 treasure chests' },
    { id: 'lure', name: 'Golden Lure', text: 'Rare fish can\'t say no', count: 'perfect', goal: 15, job: 'Catch 15 fish with a perfect hook' },
    { id: 'boot', name: 'Old Boot', text: 'Nobody eats this. Or do they?', count: 'boot', goal: 1, job: 'Fish up the old boot' },
  ];
  const BAITS = Object.fromEntries(BAIT.map((b) => [b.id, b]));

  // What stands in the aquarium. The first ones come out of treasure chests, the ones after them are prizes.
  const CHEST_DECOR = ['castle', 'ship', 'anchor', 'chest', 'diver', 'skull', 'stone', 'shell', 'sub', 'disco'];
  const DECOR = { castle: 'Castle', ship: 'Sunken Ship', anchor: 'Old Anchor', chest: 'Bubble Chest', diver: 'Diver', skull: 'Skull Rock', stone: 'Stone Head', shell: 'Pearl Shell', sub: 'Submarine', disco: 'Disco Ball',
    cabin: 'Pine Cabin', igloo: 'Igloo', frog: 'Frog King', palm: 'Palm Island', volcano: 'Little Volcano', lighthouse: 'Lighthouse', gold: 'Golden Fish Statue', egg: 'Dino Egg', rainbow: 'Rainbow', rocket: 'Rocket' };

  /* The fish. at: the place it lives (a PLACES id, or a season), tier: how rare it is, when: day, eve, night or midnight, sky: the
     weather it comes in, y: how deep it swims (0 the surface, 1 the bottom), len: how long on the screen, v: how fast, cm: the
     smallest and the biggest one, like: the bait it loves, say: its line in the book, art: [who paints it, how]. w: comes more or less often than its tier. */
  const KOI = [[-26, -0.3, 15, 9], [4, -0.55, 13, 8, 0.2], [30, -0.35, 9, 7]];
  const FISH = {
    // Pine Lake
    minnow: { at: 'pine', name: 'Minnow', tier: 'common', like: 'corn', say: 'Tiny, quick and always hungry.', art: ['fish', { c: ['#c5d3e2', '#7b93b3', '#ffffff'], f: '#a9bcd6', h: 14, ts: 15, w: 4, skin: [['band', '#6f8fd0', -0.1, 0.2]], eye: [30, -2.6, 6.4], under: [[-4, 0.6]] }] },
    perch: { at: 'pine', name: 'Perch', tier: 'common', like: 'fly', say: 'Its red fins say: look at me!', art: ['fish', { c: ['#d9c94a', '#75882c', '#fff6cc'], f: '#ff6f45', h: 22, top: 'spiky', skin: [['bars', '#4f6222', 5, 9]] }] },
    rainbow: { at: 'pine', name: 'Rainbow Trout', tier: 'common', when: 'day', y: [0.1, 0.6], len: 34, v: 52, cm: [25, 48], like: 'fly', say: 'Wears a rainbow. Comes out only in daylight.', art: ['fish', { c: ['#a9d6b4', '#4e8f7e', '#fff4ee'], f: '#8cc3b0', h: 18, skin: [['band', '#ff7fa8', 0.02, 0.44], ['band', '#ffb15c', 0.34, 0.14], ['band', '#6fb7ff', -0.32, 0.14], ['spots', '#2c5a50', 13, 1.9, -0.3]] }] },
    trout: { at: 'pine', name: 'Brown Trout', tier: 'uncommon', like: 'fly', say: 'Hides under a stone. You can still see it.', art: ['fish', { c: ['#d09a52', '#7a4f24', '#ffeec4'], f: '#b5793a', h: 18, skin: [['spots', '#4a2c12', 12, 2.3, 0.1], ['patch', '#e2432f', [[-22, 0.12, 2.4, 2.4], [-6, 0.22, 2.4, 2.4], [8, 0.1, 2.4, 2.4], [-34, 0.05, 2, 2]]]] }] },
    salmon: { at: 'pine', name: 'Salmon', tier: 'uncommon', like: 'spoon', say: 'Can jump higher than you.', art: ['fish', { c: ['#e8edf4', '#55779e', '#fff5ef'], f: '#f08c86', h: 17, skin: [['spots', '#33506e', 12, 1.9, -0.3]] }] },
    pike: { at: 'pine', name: 'Pike', tier: 'rare', like: 'spoon', say: 'A long mouth full of teeth. Mind your fingers.', art: ['fish', { c: ['#8fb35a', '#3f622c', '#f4efc0'], f: '#d0803a', h: 11.5, p: 4, n: 0.1, top: 'back', ts: 14, q: 4, skin: [['eyes', '#dbe79a', '#b8cf6e', 9]], eye: [25, -4.6, 4.4], mouth: 'teeth', under: [[-26, 0.6], [4, 0.5]], cheek: false }] },
    catfish: { at: 'pine', name: 'Catfish', tier: 'uncommon', like: 'lamp', say: 'Tastes the water with its whiskers.', art: ['fish', { c: ['#8a715a', '#4a3a2e', '#e2cfae'], f: '#6a5443', h: 16, p: 20, n: 1, tail: 'fan', ts: 14, skin: [['spots', '#4a3a2e', 9, 2.6, 0]], eye: [33, -5, 4.6], more: ['whiskers'] }] },
    carp: { at: 'pine', name: 'Golden Carp', tier: 'rare', sky: 'clear', y: [0.15, 0.6], len: 44, v: 40, cm: [40, 85], like: 'corn', say: 'Shines like a coin when the sky is clear.', art: ['fish', { c: ['#ffb52e', '#d9720f', '#ffeaa0'], f: '#ff8a1f', f2: '#ffd257', h: 24, p: 4, tail: 'flow', ts: 22, top: 'long', skin: [['scales', 'rgba(170,80,0,.5)']], more: ['barbel'] }] },
    eel: { at: 'pine', name: 'Midnight Eel', tier: 'epic', when: 'night', w: 4.6, y: [0.35, 0.95], len: 62, v: 46, cm: [60, 130], like: 'glow', say: 'Sleeps all day and dances all night.', art: ['eel', { c: ['#3a3f96', '#1c1b4d', '#8f8ff0'], f: '#6d4fd6', f2: '#2a2470', dots: ['#ffe98a', '#fff6c8', 'star'], look: { lid: 0.3 } }] },
    gold: { at: 'pine', name: 'Golden Fish', tier: 'legendary', like: 'lure', say: 'Most people only see a yellow flash.', art: ['fish', { c: ['#ffd83d', '#ffa51f', '#fff8c9'], f: '#ff7a24', f2: '#ffd23f', h: 25, tail: 'flow', ts: 26, top: 'flow', skin: [['scales', 'rgba(214,120,0,.45)']], eye: [30, -5, 7.4] }], shiny: 1 },
    shark: { at: 'pine', name: 'Lake Shark', tier: 'legendary', like: 'spoon', say: 'Nobody knows how a shark got into the lake.', art: ['fish', { c: ['#8fa4bb', '#54677f', '#f2f6fa'], f: '#5f738c', h: 17, p: 14, n: 0.35, tail: 'shark', ts: 24, top: 'shark', under: [[-26, 0.6], [6, 1.2]], eye: [32, -4, 4.6, { brow: 1 }], mouth: 'teeth', gill: false, more: ['gills'], cheek: false }] },
    bootfish: { at: 'pine', name: 'Bootfish', tier: 'secret', y: [0.5, 0.95], len: 40, v: 34, cm: [28, 45], like: 'boot', say: 'It was never just an old boot.', art: ['boot', { alive: 1 }] },
    // Frost Lake
    char: { at: 'frost', name: 'Arctic Char', tier: 'common', y: [0.1, 0.7], len: 32, v: 50, cm: [25, 60], like: 'shrimp', say: 'Loves water that turns your toes blue.', art: ['fish', { c: ['#7fa8c9', '#3d6386', '#ff9a72'], f: '#ff7a55', h: 17, skin: [['spots', '#ffd3e0', 14, 1.9, 0.3]] }] },
    icicle: { at: 'frost', name: 'Icicle Fish', tier: 'common', y: [0.05, 0.45], len: 26, v: 60, cm: [8, 16], like: 'shrimp', say: 'You can almost see through it.', art: ['fish', { c: ['#d4f3ff', '#8fd0f2', '#ffffff'], f: '#bfe8fb', h: 13, n: 0.1, ts: 15, skin: [['rings', 'rgba(255,255,255,.7)', 4, 4]], eye: [27, -3, 5.6], more: ['icenose', 'drips'], under: false, mouth: 'none' }] },
    penguin: { at: 'frost', name: 'Penguin Fish', tier: 'uncommon', when: 'day', y: [0.1, 0.6], len: 36, v: 58, cm: [30, 50], like: 'shrimp', say: 'Dressed up for a party every day.', art: ['fish', { c: ['#2c3556', '#161c38', '#2c3556'], f: '#ffa52b', h: 23, n: 0.8, tail: 'fan', ts: 15, top: 'none', skin: [['patch', '#fff', [[8, 0.62, 44, 14], [30, 0.1, 17, 13]]]], eye: [32, -2, 5.6], wing: [6, 2, 1.25], wc: '#161c38', mouth: 'none', more: ['beak', 'bow'] }] },
    snowpuff: { at: 'frost', name: 'Snowball Puffer', tier: 'uncommon', sky: 'snow', y: [0.2, 0.8], len: 36, v: 26, cm: [15, 30], like: 'shrimp', say: 'Please do not throw it.', art: ['puff', { c: ['#f4fbff', '#cfe6f7', '#ffffff'], f: '#8fc4ea', skin: [['flakes', '#a9d2ee', [[-22, 0.2, 7], [-8, 0.62, 6], [14, -0.72, 6], [-14, -0.42, 5]]]] }] },
    cod: { at: 'frost', name: 'Glacier Cod', tier: 'uncommon', y: [0.72, 0.96], len: 46, v: 34, cm: [50, 120], like: 'lamp', say: 'Older than your grandmother.', art: ['fish', { c: ['#a9bccb', '#5d7488', '#f3f8fb'], f: '#7d95a8', h: 19, p: 12, n: 0.7, tail: 'fan', ts: 14, top: 'three', skin: [['spots', '#53697c', 16, 2.2, 0.1], ['band', '#eaf4fb', 0.05, 0.1]], eye: [31, -4, 6, { lid: 0.32 }], more: ['barbel'], mouth: 'sad' }] },
    icepike: { at: 'frost', name: 'Ice Pike', tier: 'rare', sky: 'snow', w: 8, y: [0.1, 0.7], len: 56, v: 74, cm: [60, 115], like: 'shrimp', say: 'Cold eyes, colder teeth. It hunts while it snows.', art: ['fish', { c: ['#8fd3f5', '#2f77b5', '#f0fbff'], f: '#5fb4ea', h: 12, p: 4, n: 0.1, top: 'back', ts: 15, q: 4, skin: [['eyes', '#d9f4ff', '#a9e0fa', 8]], eye: [25, -4.6, 4.6, { c: '#c21f4e', brow: 1 }], mouth: 'teeth', under: [[-26, 0.6], [4, 0.5]], cheek: false, more: ['ice'] }] },
    crystal: { at: 'frost', name: 'Crystal Fish', tier: 'epic', when: 'night', sky: 'clear', w: 7, y: [0.3, 0.8], len: 42, v: 48, cm: [20, 40], like: 'glow', say: 'It sparkles in clear nights.', art: ['crystal', {}], shiny: 1 },
    narwhal: { at: 'frost', name: 'Baby Narwhal', tier: 'legendary', y: [0.4, 0.85], len: 74, v: 46, cm: [120, 180], like: 'lamp', say: 'Yes, the horn is real. No, you can\'t have it.', art: ['whale', { c: ['#9fb4cf', '#6680a4', '#f4f8fd'], horn: 1, skin: [['spots', '#5a7397', 16, 2.4, -0.2]] }] },
    aurora: { at: 'frost', name: 'Aurora Salmon', tier: 'legendary', sky: 'aurora', w: 9, y: [0.1, 0.6], len: 54, v: 70, cm: [60, 105], like: 'glow', say: 'It swam through the northern lights.', art: ['fish', { c: ['#37d6a8', '#2b2f86', '#c9a6ff'], f: '#7cf5b8', f2: '#b45cff', h: 18, tail: 'flow', ts: 24, top: 'flow', skin: [['band', '#7dffb0', -0.28, 0.36], ['band', '#5cc8ff', 0.1, 0.24], ['band', '#d77bff', 0.42, 0.26], ['stars', '#fff', 16]] }], shiny: 1 },
    yeti: { at: 'frost', name: 'Yeti Fish', tier: 'secret', when: 'midnight', y: [0.3, 0.7], len: 62, v: 44, cm: [90, 140], like: 'shrimp', say: 'Big feet? No. Big fins.', art: ['yeti', {}] },
    // Misty Marsh
    tadpole: { at: 'marsh', name: 'Big Tadpole', tier: 'common', y: [0.1, 0.7], len: 28, v: 50, cm: [8, 18], like: 'corn', say: 'Will be a frog one day. Or maybe not.', art: ['tadpole', { c: ['#6f8f4a', '#435a2c', '#e8efb0'], f: '#a9c46a' }] },
    skipper: { at: 'marsh', name: 'Mud Skipper', tier: 'common', y: [0.6, 0.95], len: 34, v: 40, cm: [10, 24], like: 'fly', say: 'It can walk, but it likes to swim.', art: ['fish', { c: ['#b08a5c', '#6b4c2c', '#f1ddb4'], f: '#6fa8b8', h: 14, p: 16, n: 0.8, tail: 'fan', ts: 12, top: 'long', skin: [['spots', '#5fd0dc', 12, 1.9, 0]], under: false, mouth: 'none', eye: [0, 0, 0], gill: false, more: ['legs', 'topeyes'], cheek: false, wing: false }] },
    frogfish: { at: 'marsh', name: 'Frog Fish', tier: 'uncommon', sky: 'rain', w: 15, y: [0.05, 0.6], len: 36, v: 46, cm: [12, 28], like: 'fly', say: 'Says ribbit when it rains.', art: ['fish', { c: ['#6cc24a', '#3a8a34', '#f1f7b4'], f: '#a6dc5a', h: 24, p: 12, n: 1, tail: 'fan', ts: 15, top: 'none', skin: [['patch', '#3a8a34', [[-24, -0.5, 6, 5], [-8, -0.7, 5, 4], [-14, -0.1, 4, 3.4], [2, -0.35, 4, 3]]]], under: false, mouth: 'none', eye: [0, 0, 0], gill: false, more: ['legs', 'topeyes'], cheek: false, wing: false }] },
    mossy: { at: 'marsh', name: 'Mossback Carp', tier: 'uncommon', y: [0.6, 0.95], len: 46, v: 24, cm: [50, 110], like: 'corn', say: 'So old that a garden grows on its back.', art: ['fish', { c: ['#a08b4e', '#5b5228', '#eadfa6'], f: '#7f7436', h: 25, p: 4, n: 0.7, top: 'none', tail: 'fan', ts: 17, skin: [['scales', 'rgba(60,50,20,.4)']], eye: [31, -4, 6, { lid: 0.4 }], more: ['moss', 'barbel'] }] },
    leaf: { at: 'marsh', name: 'Leaf Fish', tier: 'uncommon', y: [0.03, 0.4], len: 34, v: 22, cm: [10, 22], like: 'fly', say: 'Are you sure that is not a leaf?', art: ['leaf', { c: ['#a5c93f', '#4f8f2e'], h: 24 }] },
    gar: { at: 'marsh', name: 'Crocodile Gar', tier: 'rare', y: [0.3, 0.9], len: 62, v: 60, cm: [90, 200], like: 'spoon', say: 'Half fish, half crocodile, all teeth.', art: ['fish', { c: ['#7a9a55', '#42602f', '#eee6ac'], f: '#5d7f3c', h: 12.5, p: 0, n: 0.6, q: 5, tail: 'fan', ts: 14, top: 'none', skin: [['scales', 'rgba(40,60,20,.45)']], eye: [27, -6, 4.8, { c: '#1c1433', white: '#ffe13a' }], mouth: 'none', under: [[-26, 0.6], [2, 0.6]], cheek: false, more: ['jaws', 'scutes'], gill: false }] },
    firefly: { at: 'marsh', name: 'Firefly Fish', tier: 'rare', when: 'night', w: 9, y: [0.1, 0.6], len: 32, v: 48, cm: [6, 14], like: 'glow', say: 'Brings its own lamp.', art: ['fish', { c: ['#5a5f4a', '#33372c', '#c9c98f'], f: '#c94f3a', h: 16, n: 0.8, tail: 'none', top: 'none', skin: [['rings', 'rgba(255,225,58,.7)', 3, 5, -34, -12]], eye: [31, -4, 7], under: [[4, 0.6]], more: ['bulb', 'flywings'], wing: false }], shiny: 1 },
    mistray: { at: 'marsh', name: 'Mist Ray', tier: 'epic', sky: 'fog', w: 5, y: [0.3, 0.8], len: 56, v: 40, cm: [70, 150], like: 'fly', say: 'Glides through the fog without a sound.', art: ['ray', { c: ['#c9d6e8', '#8a9cc0', '#ffffff'], skin: [['patch', 'rgba(255,255,255,.7)', [[-4, -0.5, 7, 5], [-4, 0.5, 7, 5], [14, 0.22, 4, 3], [14, -0.22, 4, 3], [-20, 0.16, 5, 4], [-20, -0.16, 5, 4]]]] }] },
    thunder: { at: 'marsh', name: 'Thunder Eel', tier: 'legendary', sky: 'storm', w: 8, y: [0.2, 0.8], len: 72, v: 60, cm: [120, 240], like: 'lure', say: 'Do not touch it with wet hands. Or any hands.', art: ['eel', { c: ['#3b4a63', '#1c2438', '#ffe36a'], f: '#ffd23f', f2: '#ff9a1f', bolt: '#fff04a', th: 9.5, look: { brow: 1, white: '#fff6b0' }, more: ['zaps'] }], shiny: 1 },
    ghost: { at: 'marsh', name: 'Ghost Fish', tier: 'secret', when: 'night', sky: 'fog', y: [0.3, 0.7], len: 52, v: 30, cm: [50, 90], like: 'glow', say: 'Boo.', art: ['ghost', {}] },
    // Coral Bay
    clown: { at: 'coral', name: 'Clownfish', tier: 'common', y: [0.5, 0.95], len: 28, v: 44, cm: [6, 12], like: 'shrimp', say: 'Its best joke is about a fish.', art: ['fish', { c: ['#ff8a24', '#e8601a', '#ffb14f'], f: '#ff8a24', h: 23, n: 0.8, tail: 'fan', ts: 16, top: 'long', skin: [['rings', '#1c1433', 3, 15, -34, 20], ['rings', '#ffffff', 3, 10, -34, 20]], eye: [34, -4, 6.4] }] },
    tang: { at: 'coral', name: 'Blue Tang', tier: 'common', y: [0.2, 0.75], len: 32, v: 52, cm: [12, 28], like: 'corn', say: 'Forgot what it wanted to say.', art: ['fish', { c: ['#2f7df0', '#1b4cc4', '#5fa8ff'], f: '#1b4cc4', f2: '#4f93ff', h: 28, n: 0.7, tail: 'fork', ts: 18, top: 'long', skin: [['patch', '#101c54', [[-12, -0.34, 26, 9, 0.1], [-34, 0, 12, 7]]], ['patch', '#2f7df0', [[-8, -0.1, 9, 6]]], ['patch', '#ffd23f', [[-48, 0, 10, 8]]]], wc: '#ffd23f' }] },
    angel: { at: 'coral', name: 'Angelfish', tier: 'uncommon', when: 'day', y: [0.15, 0.7], len: 34, v: 38, cm: [15, 35], like: 'shrimp', say: 'Very pretty, and it knows it.', art: ['angel', { c: ['#ffe14a', '#f2a81a', '#fff7c0'], f: '#ffc42e', stripe: '#33246b' }] },
    puffer: { at: 'coral', name: 'Pufferfish', tier: 'uncommon', y: [0.3, 0.85], len: 38, v: 26, cm: [15, 40], like: 'shrimp', say: 'Small when it is calm. It is not calm.', art: ['puff', { c: ['#ffd24f', '#d99a22', '#fffbe2'], f: '#ff9a3c', spikes: '#fff3c0', skin: [['spots', '#a86a12', 16, 3, -0.2]] }] },
    seahorse: { at: 'coral', name: 'Seahorse', tier: 'uncommon', y: [0.55, 0.92], len: 36, v: 16, cm: [8, 25], like: 'shrimp', say: 'The slowest horse in the race.', art: ['seahorse', { c: ['#ff9f5a', '#e0663a', '#ffe3b0'], f: '#ffd257' }] },
    parrot: { at: 'coral', name: 'Parrotfish', tier: 'rare', sky: 'clear', w: 8, y: [0.35, 0.9], len: 42, v: 46, cm: [30, 70], like: 'corn', say: 'Eats coral and poops sand. Really.', art: ['fish', { c: ['#2fc6b0', '#2b7fd0', '#ffd257'], f: '#ff6fa3', f2: '#8f5cf0', h: 24, n: 0.8, tail: 'moon', ts: 21, top: 'long', skin: [['scales', 'rgba(20,70,140,.5)'], ['patch', '#ff7fae', [[24, 0.2, 10, 6]]], ['band', '#7df0a0', -0.4, 0.18]], more: ['beak'], mouth: 'none', eye: [29, -6, 6] }] },
    lion: { at: 'coral', name: 'Lionfish', tier: 'rare', when: 'night', w: 9, y: [0.4, 0.9], len: 42, v: 30, cm: [20, 45], like: 'glow', say: 'It does not roar. It has spikes.', art: ['fish', { c: ['#e8604a', '#9c2a2a', '#ffe9cf'], f: '#d8453a', h: 19, n: 0.6, tail: 'fan', ts: 15, top: 'none', skin: [['rings', '#fff1dc', 6, 4.6, -40, 34]], behind: ['fanfin'], under: false, wing: false }] },
    flying: { at: 'coral', name: 'Flying Fish', tier: 'rare', y: [0.02, 0.2], len: 40, v: 84, cm: [20, 45], like: 'fly', say: 'Always asks for the window seat.', art: ['fish', { c: ['#7fb6f0', '#2f5fae', '#ffffff'], f: '#9fd4ff', f2: '#d9f2ff', h: 14, n: 0.5, tail: 'moon', ts: 19, top: 'none', behind: ['wingup'], more: ['wings'], wing: false, skin: [['band', '#dff1ff', 0.05, 0.16]] }] },
    manta: { at: 'coral', name: 'Manta Ray', tier: 'epic', when: 'eve', w: 7, y: [0.2, 0.7], len: 76, v: 50, cm: [200, 420], like: 'shrimp', say: 'Flies at sunset, under the water.', art: ['ray', { c: ['#3b5a94', '#1f3160', '#dfe9ff'], horns: 1, skin: [['patch', 'rgba(223,233,255,.9)', [[8, -0.3, 9, 4, -0.5], [8, 0.3, 9, 4, 0.5]]], ['spots', '#9fb8ea', 14, 2, 0.8]] }] },
    marlin: { at: 'coral', name: 'Rainbow Marlin', tier: 'legendary', sky: 'rainbow', w: 8, y: [0.1, 0.6], len: 78, v: 96, cm: [200, 380], like: 'spoon', say: 'It raced the rainbow and won.', art: ['fish', { c: ['#5c9cf0', '#27408f', '#f4faff'], f: '#7a4fe0', f2: '#ff6fa3', h: 15, p: 14, n: 0.2, q: 3, tail: 'moon', ts: 25, top: 'sail', skin: [['band', '#ff5c6e', -0.34, 0.16], ['band', '#ffb02e', -0.16, 0.16], ['band', '#ffe94a', 0.02, 0.16], ['band', '#4fd66a', 0.2, 0.16], ['band', '#4fb4ff', 0.38, 0.16]], more: ['sword'], under: [[8, 0.7]], cheek: false }], shiny: 1 },
    duck: { at: 'coral', name: 'Rubber Duck', tier: 'secret', y: [0, 0.01], len: 36, v: 34, cm: [10, 14], like: 'corn', say: 'Quack. It is looking for its bathtub.', art: ['duck', {}] },
    // Ember Lake
    sparky: { at: 'ember', name: 'Spark Minnow', tier: 'common', y: [0.05, 0.5], len: 24, v: 66, cm: [5, 10], like: 'corn', say: 'Too hot to hold for long.', art: ['fish', { c: ['#ffb02e', '#e0481c', '#fff0a0'], f: '#ff6a24', f2: '#ffe14a', h: 14, tail: 'fire', ts: 15, w: 3.6, skin: [['band', '#fff0a0', 0, 0.2]], eye: [30, -2.6, 6.2], under: [[-4, 0.6]] }] },
    magma: { at: 'ember', name: 'Magma Carp', tier: 'common', y: [0.3, 0.85], len: 38, v: 32, cm: [30, 70], like: 'corn', say: 'Gives the warmest hugs in the lake.', art: ['fish', { c: ['#5c3a48', '#33202e', '#8a4a44'], f: '#e0561f', f2: '#ffb02e', h: 24, p: 4, tail: 'fan', ts: 18, top: 'long', skin: [['cracks', '#ff9a2a']], dull: 1, more: ['barbel'] }] },
    coal: { at: 'ember', name: 'Coal Catfish', tier: 'uncommon', y: [0.8, 0.96], len: 46, v: 26, cm: [50, 110], like: 'lamp', say: 'Sleeps in the ashes.', art: ['fish', { c: ['#4a4652', '#26232e', '#8d8794'], f: '#37333f', h: 17, p: 20, n: 1, tail: 'fan', ts: 15, skin: [['spots', '#ff7a2a', 9, 1.8, 0.2]], eye: [33, -5, 5, { white: '#ffe13a' }], more: ['whiskers'] }] },
    chilli: { at: 'ember', name: 'Chilli Fish', tier: 'uncommon', when: 'day', y: [0.15, 0.7], len: 34, v: 56, cm: [10, 22], like: 'fly', say: 'Spicy. Keep some milk close.', art: ['chilli', {}] },
    ashray: { at: 'ember', name: 'Ash Ray', tier: 'rare', sky: 'ash', w: 9, y: [0.5, 0.95], len: 56, v: 38, cm: [60, 140], like: 'lamp', say: 'Looks grey until it gets angry.', art: ['ray', { c: ['#8f8a94', '#56505e', '#c9c2cc'], skin: [['cracks', '#ff7a2a']] }] },
    obsidian: { at: 'ember', name: 'Obsidian Pike', tier: 'rare', when: 'night', w: 9, y: [0.15, 0.8], len: 58, v: 76, cm: [70, 130], like: 'spoon', say: 'Sharp like black glass.', art: ['fish', { c: ['#3b3354', '#15101f', '#6f5fa0'], f: '#7a4fd0', h: 12, p: 4, n: 0.1, top: 'back', ts: 15, q: 4, skin: [['bars', '#8f7bd8', 6, 5]], eye: [25, -4.6, 4.6, { white: '#ff8a4a', brow: 1 }], mouth: 'teeth', under: [[-26, 0.6], [4, 0.5]], cheek: false }] },
    betta: { at: 'ember', name: 'Flame Betta', tier: 'epic', when: 'eve', w: 7, y: [0.2, 0.7], len: 40, v: 44, cm: [8, 18], like: 'glow', say: 'Its fins burn. The water does not mind.', art: ['fish', { c: ['#e8362e', '#8f1430', '#ff8a4a'], f: '#ff4a1f', f2: '#ffd23f', h: 16, tail: 'fire', ts: 38, top: 'fire', under: [[-26, 2.3], [2, 1.3]], skin: [['scales', 'rgba(90,0,30,.4)']] }], shiny: 1 },
    volpuff: { at: 'ember', name: 'Volcano Puffer', tier: 'epic', y: [0.45, 0.9], len: 42, v: 24, cm: [25, 60], like: 'lamp', say: 'Stand back when it hiccups.', art: ['puff', { c: ['#6a4650', '#442b36', '#8f5a55'], f: '#ff7a2a', skin: [['cracks', '#ff9a2a']], pale: false, more: ['crater'] }] },
    phoenix: { at: 'ember', name: 'Phoenix Koi', tier: 'legendary', sky: 'lava', w: 8, y: [0.1, 0.6], len: 56, v: 62, cm: [50, 95], like: 'lure', say: 'Born again each time the volcano wakes up.', art: ['fish', { c: ['#ff9a1f', '#e03a1c', '#fff3b0'], f: '#ff4a1c', f2: '#ffe14a', h: 20, tail: 'fire', ts: 34, top: 'none', skin: [['patch', '#fff3b0', KOI], ['scales', 'rgba(150,20,0,.3)']], more: ['crest'] }], shiny: 1 },
    dragon: { at: 'ember', name: 'Little Dragon', tier: 'secret', y: [0.3, 0.7], len: 64, v: 50, cm: [70, 110], like: 'lure', say: 'It can\'t fly yet. Don\'t tell it.', art: ['eel', { c: ['#2fbfa0', '#137a6a', '#e4f7b8'], f: '#ffe2a0', fin: 3.4, th: 12, long: 122, amp: 11, more: ['dragonwings'], head: 'dragonhead' }] },
    // The Deep
    hatchet: { at: 'deep', name: 'Hatchetfish', tier: 'common', y: [0.15, 0.7], len: 28, v: 44, cm: [4, 10], like: 'glow', say: 'Thin as a coin, with lamps on its belly.', art: ['hatchet', { c: ['#b9cbe6', '#5f78a8', '#eef6ff'], f: '#8fa9d6' }] },
    tetra: { at: 'deep', name: 'Glow Tetra', tier: 'common', y: [0.05, 0.6], len: 26, v: 60, cm: [3, 7], like: 'glow', say: 'The night light of the sea.', art: ['fish', { c: ['#2a4a9a', '#182a66', '#6f8fe0'], f: '#3fd6ff', f2: '#1f5fd0', h: 17, skin: [['band', '#4ff5ff', -0.1, 0.34], ['band', '#ff5c8f', 0.42, 0.24]], eye: [30, -3, 6.8], w: 3.6 }], shiny: 1 },
    jelly: { at: 'deep', name: 'Moon Jelly', tier: 'uncommon', y: [0.1, 0.7], len: 40, v: 18, cm: [15, 40], like: 'glow', say: 'No brain, no worries.', art: ['jelly', { c: ['#b9a6ff', '#7a5fe0', '#f1ebff'], f: '#ffb3e6' }] },
    blob: { at: 'deep', name: 'Blob Fish', tier: 'uncommon', y: [0.84, 0.97], len: 40, v: 14, cm: [20, 38], like: 'lamp', say: 'It is not sad. That is just its face.', art: ['blob', { c: ['#ffb0c0', '#e07f98', '#ffd9e0'], f: '#e88fa6' }] },
    angler: { at: 'deep', name: 'Anglerfish', tier: 'rare', y: [0.6, 0.96], len: 46, v: 28, cm: [40, 100], like: 'lamp', say: 'It goes fishing too.', art: ['angler', { c: ['#6f5a8a', '#3a2c57', '#a48fc0'], f: '#54407a' }] },
    dumbo: { at: 'deep', name: 'Dumbo Octopus', tier: 'rare', y: [0.7, 0.95], len: 40, v: 24, cm: [20, 60], like: 'shrimp', say: 'Flaps its ears to swim.', art: ['dumbo', { c: ['#ff9f8a', '#e8685f', '#ffd6c0'], f: '#ffb8a0' }] },
    viper: { at: 'deep', name: 'Viperfish', tier: 'rare', when: 'night', w: 9, y: [0.3, 0.85], len: 50, v: 58, cm: [25, 60], like: 'glow', say: 'Its teeth don\'t fit in its mouth.', art: ['fish', { c: ['#3a5a7a', '#182c48', '#7fa8c4'], f: '#4f86a8', h: 13, p: 14, n: 0.8, tail: 'fork', ts: 15, top: 'back', skin: [['lights', '#7df5ff', 8]], eye: [28, -6, 6, { brow: 1, white: '#c9fff4' }], mouth: 'none', more: ['maw', 'lamp'], cheek: false, under: [[-26, 0.6]] }] },
    goblin: { at: 'deep', name: 'Goblin Shark', tier: 'epic', y: [0.5, 0.92], len: 86, v: 48, cm: [250, 400], like: 'spoon', say: 'Its nose arrives first.', art: ['fish', { c: ['#d9a9b8', '#9c6f88', '#fbeef2'], f: '#b0809a', h: 16, p: 12, n: 0.5, tail: 'shark', ts: 22, top: 'shark', under: [[-26, 0.7], [4, 1]], eye: [27, -4, 4.6, { brow: 1 }], mouth: 'teeth', gill: false, behind: ['snout'], more: ['gills'], cheek: false }] },
    whale: { at: 'deep', name: 'Star Whale', tier: 'legendary', when: 'night', sky: 'stars', w: 9, y: [0.2, 0.7], len: 104, v: 40, cm: [600, 1400], like: 'lamp', say: 'Carries a piece of the night sky.', art: ['whale', { c: ['#4a3fa8', '#241a6a', '#d9ccff'], stars: 1 }], shiny: 1 },
    squid: { at: 'deep', name: 'Giant Squid', tier: 'legendary', sky: 'storm', w: 7, y: [0.4, 0.9], len: 96, v: 56, cm: [400, 1200], like: 'spoon', say: 'Ten arms, and it still can\'t tie shoes.', art: ['squid', { c: ['#e8604f', '#a82c3c', '#ffc2a8'], f: '#d0454a' }] },
    serpent: { at: 'deep', name: 'Sea Serpent', tier: 'secret', y: [0.3, 0.7], len: 112, v: 60, cm: [900, 2400], like: 'lure', say: 'So the old stories were true.', art: ['eel', { c: ['#2fa79c', '#155f6b', '#f4eeb0'], f: '#ff8fb8', f2: '#9a4be0', fin: 7, th: 12, amp: 17, long: 150, head: 'serpenthead' }] },
    // The seasons
    snowkoi: { at: 'winter', name: 'Snowflake Koi', tier: 'rare', y: [0.1, 0.6], len: 46, v: 42, cm: [35, 75], like: 'shrimp', say: 'No two of them look the same.', art: ['fish', { c: ['#eef8ff', '#a6cdf0', '#ffffff'], f: '#d6ecff', f2: '#8fc0f5', h: 21, tail: 'flow', ts: 24, top: 'long', skin: [['patch', '#7fb2ee', KOI], ['flakes', '#ffffff', [[-26, -0.3, 7], [4, -0.5, 6.6], [-8, 0.3, 5]]]], more: ['flakes'] }] },
    woolly: { at: 'winter', name: 'Woolly Cod', tier: 'uncommon', y: [0.4, 0.95], len: 44, v: 36, cm: [50, 100], like: 'shrimp', say: 'Its grandmother knitted that.', art: ['fish', { c: ['#c9b48f', '#8a7350', '#fff6e2'], f: '#a48c66', h: 21, p: 10, n: 0.7, tail: 'fan', ts: 15, top: 'none', skin: [['patch', '#f4ead6', [[-16, 0, 36, 26]]], ['knit', '#5b3f36', '#c8453e']], more: ['barbel', 'hat'], dull: 1 }] },
    blossom: { at: 'spring', name: 'Blossom Koi', tier: 'rare', y: [0.1, 0.6], len: 46, v: 42, cm: [35, 75], like: 'corn', say: 'Leaves petals wherever it swims.', art: ['fish', { c: ['#fff0f6', '#ffb3d0', '#ffffff'], f: '#ffd0e2', f2: '#ff8fbc', h: 21, tail: 'flow', ts: 24, top: 'long', skin: [['patch', '#ff7fae', KOI]], more: ['petals'] }] },
    flutter: { at: 'spring', name: 'Butterfly Fish', tier: 'uncommon', y: [0.05, 0.5], len: 34, v: 48, cm: [8, 18], like: 'fly', say: 'It was a caterpillar fish last week.', art: ['fish', { c: ['#a77bea', '#6a3fb8', '#f1dcff'], f: '#ff8ed0', h: 15, ts: 14, top: 'none', behind: ['butterfly'], more: ['feelers'], under: false }] },
    sunny: { at: 'summer', name: 'Sunny Sunfish', tier: 'rare', y: [0.05, 0.45], len: 46, v: 28, cm: [60, 180], like: 'corn', say: 'Always wears sunscreen.', art: ['mola', { c: ['#ffd84a', '#ffb02e', '#fff7c0'], f: '#ff9a2a' }], shiny: 1 },
    melon: { at: 'summer', name: 'Melon Fish', tier: 'uncommon', y: [0.2, 0.8], len: 36, v: 38, cm: [20, 40], like: 'corn', say: 'It is mostly water, like the lake.', art: ['fish', { c: ['#58b84a', '#2f8a38', '#d9f0a0'], f: '#ff5c6e', f2: '#ff9aa4', h: 27, p: 2, n: 0.9, tail: 'fan', ts: 18, skin: [['zig', '#246b2e', 6]] }] },
    pumpkin: { at: 'autumn', name: 'Pumpkin Puffer', tier: 'rare', y: [0.3, 0.85], len: 42, v: 26, cm: [20, 50], like: 'corn', say: 'Not for soup.', art: ['puff', { c: ['#ff9a2e', '#e06a14', '#ffc06a'], f: '#7cc04a', skin: [['ribs', 'rgba(150,60,0,.55)']], pale: false, face: 'lantern', more: ['stalk'], tail: true }] },
    maple: { at: 'autumn', name: 'Maple Fish', tier: 'uncommon', y: [0.05, 0.6], len: 36, v: 44, cm: [15, 35], like: 'fly', say: 'Turns red when you look at it.', art: ['fish', { c: ['#f0683a', '#b8322a', '#ffd9a0'], f: '#ff8a2e', f2: '#d8342a', h: 18, tail: 'leaf', ts: 25, top: 'spiky', skin: [['patch', '#ffb34a', [[-20, -0.2, 9, 5], [6, 0.1, 8, 4]]]] }] },
    // The giants, one for every place, and the ones that come to all of them (see GIANTS). home: the place a mythic one lives in.
    moose: { at: 'giants', home: 'pine', name: 'Moose Fish', tier: 'mythic', y: [0.34, 0.74], len: 110, v: 44, cm: [280, 460], like: 'corn', say: 'Its antlers get stuck in every net.', art: ['moose', {}] },
    mammoth: { at: 'giants', home: 'frost', name: 'Mammoth Fish', tier: 'mythic', y: [0.36, 0.76], len: 100, v: 40, cm: [450, 780], like: 'shrimp', say: 'Nobody told it that the ice age is over.', art: ['mammoth', {}] },
    turtle: { at: 'giants', home: 'marsh', name: 'Island Turtle', tier: 'mythic', y: [0.36, 0.72], len: 115, v: 34, cm: [900, 1500], like: 'fly', say: 'Somebody lives up there. They never noticed.', art: ['turtle', {}] },
    captain: { at: 'giants', home: 'coral', name: 'Captain Octo', tier: 'mythic', y: [0.34, 0.7], len: 106, v: 46, cm: [380, 720], like: 'spoon', say: 'It counts its gold with eight arms.', art: ['captain', {}] },
    rex: { at: 'giants', home: 'ember', name: 'Lava Rex', tier: 'mythic', y: [0.34, 0.74], len: 98, v: 52, cm: [700, 1200], like: 'lamp', say: 'It can bite. It just can\'t clap.', art: ['rex', {}] },
    megalodon: { at: 'giants', home: 'deep', name: 'Megalodon', tier: 'mythic', y: [0.34, 0.76], len: 126, v: 56, cm: [1200, 1900], like: 'spoon', say: 'Books say it is gone. Books don\'t go fishing.', art: ['megalodon', {}] },
    unicorn: { at: 'giants', name: 'Unicorn Fish', tier: 'divine', y: [0.32, 0.66], len: 115, v: 56, cm: [500, 900], like: 'glow', say: 'It makes a wish when it sees you.', art: ['unicorn', {}], shiny: 1 },
    cloudwhale: { at: 'giants', name: 'Cloud Whale', tier: 'divine', y: [0.36, 0.68], len: 130, v: 38, cm: [2600, 4200], like: 'fly', say: 'When it is sad, it rains a little.', art: ['cloudwhale', {}], shiny: 1 },
    sundragon: { at: 'giants', name: 'Sun Dragon', tier: 'divine', y: [0.32, 0.66], len: 92, v: 60, cm: [2000, 3600], like: 'lure', say: 'It gets dark when this one goes to bed.', art: ['sundragon', {}], shiny: 1 },
    ufo: { at: 'giants', name: 'UFO Fish', tier: 'cosmic', y: [0.32, 0.62], len: 130, v: 60, cm: [1800, 2600], like: 'magnet', say: 'It only wanted to ask for the way home.', art: ['ufo', {}], shiny: 1 },
    planet: { at: 'giants', name: 'Planet Fish', tier: 'cosmic', y: [0.36, 0.66], len: 134, v: 36, cm: [5000, 9000], like: 'lure', say: 'It has its own moon. You don\'t.', art: ['planet', {}], shiny: 1 },
    blackhole: { at: 'giants', name: 'Black Hole Fish', tier: 'cosmic', y: [0.36, 0.66], len: 138, v: 44, cm: [6000, 9900], like: 'boot', say: 'It eats everything. Even the end of this sent', art: ['blackhole', {}], shiny: 1 },
  };

  /* ---------- 2. What is saved ----------
     One save for the whole adventure. It also goes along with the player's name to their other devices (SAVES in js/arcade.js
     puts two saves together: of every number the bigger one, of every list both), so numbers in here only ever go up.
     f: the fish that were caught, id: [how many, the longest in cm, the first day as yymmdd]. m: counters for the missions.
     d: decorations for the aquarium. n: places whose note was found. r: rumours that came true, rd: the day of the last one,
     rt: [day, fish] of today's rumour. u: goes up with every change of what follows. w: the place, g: the bait,
     a: the aquarium: { t: how it looks, f: [fish in it], d: { decoration: where it stands, 0 to 1 } }. seen: news that was shown. */
  const SAVE = 'arcade:fishing-save', BOOK = 'arcade:fishbook';
  const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o), num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0), list = (v) => (Array.isArray(v) ? v : []);
  const readJSON = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const writeJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const COUNTS = ['fish', 'wet', 'night', 'snow', 'big', 'deep', 'chest', 'perfect', 'boot', 'days', 'giant', 'visit']; // visit: when the giant came that was caught last.
  let me = null; // The save of whoever plays now.
  function load() {
    const s = readJSON(SAVE), o = isObj(s) ? s : {}, a = isObj(o.a) ? o.a : {};
    me = { f: {}, m: Object.fromEntries(COUNTS.map((k) => [k, isObj(o.m) ? num(o.m[k]) : 0])), d: list(o.d).filter((k) => DECOR[k]), n: list(o.n).filter((k) => PLACES.some((p) => p.id === k)),
      r: num(o.r), rd: String(o.rd || ''), rt: list(o.rt), u: num(o.u), w: PLACES.some((p) => p.id === o.w) ? o.w : 'pine', g: BAITS[o.g] ? o.g : 'worm', seen: list(o.seen),
      a: { t: SCENE[a.t] ? a.t : 'pine', f: list(a.f).filter((k) => FISH[k]), d: isObj(a.d) ? Object.fromEntries(Object.entries(a.d).filter(([k]) => DECOR[k]).map(([k, x]) => [k, clamp(num(x), 0, 1)])) : {} } };
    if (isObj(o.f)) for (const [id, v] of Object.entries(o.f)) if (FISH[id] && Array.isArray(v)) me.f[id] = [num(v[0]), num(v[1]), num(v[2])];
    for (const id of list(readJSON(BOOK))) if (FISH[id] && !me.f[id]) me.f[id] = [0, 0, 0]; // Found before the adventure was there: how long it was is not known.
    if (!openPlace(me.w)) me.w = 'pine'; if (!hasBait(me.g)) me.g = 'worm';
  }
  // look: only how something looks changed (the place, the bait, the aquarium).
  function save(look) {
    if (look) me.u++;
    const ids = Object.keys(me.f), old = list(readJSON(BOOK)).filter((k) => typeof k === 'string');
    writeJSON(SAVE, me); if (ids.some((id) => !old.includes(id))) writeJSON(BOOK, [...new Set([...old, ...ids])]);
  }
  const yymmdd = () => { const d = new Date(); return (d.getFullYear() % 100) * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const dayText = (n) => (n ? new Date(2000 + Math.floor(n / 10000), Math.floor(n / 100) % 100 - 1, n % 100).toLocaleDateString(document.documentElement.lang, { day: 'numeric', month: 'short', year: 'numeric' }) : '');
  const sizeText = (cm) => (cm >= 1000 ? (cm / 100).toFixed(1) + ' m' : cm + ' cm');

  // Everything the rest of the game asks about the save.
  const IDS = Object.keys(FISH), has = (id) => !!me.f[id], found = () => IDS.reduce((n, id) => n + (has(id) ? 1 : 0), 0);
  const placeOf = (id) => PLACES.find((p) => p.id === id), openPlace = (id) => found() >= placeOf(id).need;
  const pageOf = (at) => IDS.filter((id) => FISH[id].at === at), SEASONAL = SEASONS.flatMap((s) => pageOf(s.id)), LAKE = IDS.filter((id) => PLACES.some((p) => p.id === FISH[id].at)); // LAKE: what "every fish" means, without the seasons and the giants.
  const full = (at) => pageOf(at).every((id) => has(id) || FISH[id].tier === 'secret');
  const hasBait = (id) => { const b = BAITS[id]; return !b.goal || me.m[b.count] >= b.goal; };
  const season = () => SEASONS.find((s) => s.months.includes(new Date().getMonth() + 1));
  const room = () => Math.min(16, 5 + Math.floor(found() / 4)); // How many fish fit in the aquarium.
  // How long a fish is that has size s (0.85 to 1.2, as in the round), and the other way around.
  const cmOf = (range, s) => { const v = range[0] + (range[1] - range[0]) * (s - 0.85) / 0.35; return range[1] < 20 ? Math.round(v * 10) / 10 : Math.round(v); };
  const trophy = (id) => { const c = stats(id, true).cm; return Math.round((c[0] + (c[1] - c[0]) * 0.88) * (c[1] < 20 ? 10 : 1)) / (c[1] < 20 ? 10 : 1); };

  // The numbers a fish swims, bites and fights with. The round has its own (RACE). In the adventure they come from its tier,
  // they give a little more time, and everything is bigger: it is about looking at the fish.
  const FREE = Object.fromEntries(IDS.map((id) => {
    const f = FISH[id], r = RACE[id], t = TIERS[f.tier], len = f.len || r.len;
    return [id, { pull: r ? r.pull : t.pull, zone: (r ? r.zone : t.zone) + (GIANTS[f.tier] ? 0 : 0.03), bite: (r ? r.bite : t.bite) + 0.15, runs: r ? r.runs : t.runs, reel: r ? r.reel : t.reel, see: t.see, speed: f.v || r.speed, cm: f.cm || r.cm,
      len: len * 1.05 + 14, ht: len * 0.4, y: f.y || r.depth.map((d) => (d - FIELD.SURF) / (FIELD.BOTTOM - FIELD.SURF)), w: f.w || t.w }];
  }));
  const stats = (id, free) => (free ? FREE[id] : JUNK[id] || (game.mode === 'round' ? RACE[id] : FREE[id]));
  const nameOf = (id) => (FISH[id] || JUNK[id]).name;

  // Today's rumour: a legendary fish at a place that is open. The same day gives the same order for everyone.
  function rumour() {
    const day = today();
    if (me.rt[0] !== day || !FISH[me.rt[1]]) {
      const all = IDS.filter((id) => FISH[id].tier === 'legendary'), roll = Arcade.seeded([...day].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7));
      for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(roll() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
      me.rt = [day, all.find((id) => openPlace(FISH[id].at)) || 'gold']; save();
    }
    return { id: me.rt[1], at: FISH[me.rt[1]].at, done: me.rd === day };
  }

  /* The clock of the giants. Everything in minutes since 1970, so it is the same moment on every device. */
  const minutes = () => Date.now() / 60000;
  // The visit of a tier that started last. on: it still lasts. left: until it ends, next: until the one after it starts.
  const visitOf = (tier) => { const k = GIANTS[tier], now = minutes(), n = Math.floor((now - k.from) / k.every), start = n * k.every + k.from; return { tier, n, start, on: now < start + k.stay, left: start + k.stay - now, next: start + k.every - now }; };
  const ready = () => me.m.fish > 2; // They only come for somebody who knows how to fish.
  const visits = () => Object.keys(GIANTS).map(visitOf);
  const visit = () => visits().find(isHere) || null; // The one that is on now, unless its giant was caught.
  const comes = (tier, n, place) => { const l = GIANTS[tier].fish; return Array.isArray(l) ? l[n % l.length] : l[place]; };
  // How long it takes until this giant is there. 0: now.
  const isHere = (v) => v.on && v.start !== me.m.visit;
  const waitFor = (id) => { const v = visitOf(FISH[id].tier); if (isHere(v) && comes(v.tier, v.n, FISH[id].home) === id) return 0; let k = 1; while (comes(v.tier, v.n + k, FISH[id].home) !== id) k++; return v.next + (k - 1) * GIANTS[v.tier].every; };
  const timeText = (min) => { const s = Math.max(0, Math.ceil(min * 60)), h = Math.floor(s / 3600), pad = (v) => String(v).padStart(2, '0'); return (h ? h + ':' + pad(Math.floor(s / 60) % 60) : Math.floor(s / 60)) + ':' + pad(s % 60); };

  /* ---------- 3. Sound, made on the fly ---------- */
  const snd = {
    noise: null, of: null, wait: 0,
    ready() { return sfx.on && sfx.ac && sfx.ac.state === 'running'; },
    out(vol, when, dur, rise = 0.02) {
      const q = sfx.ac.createGain();
      q.gain.setValueAtTime(0.0001, when);
      q.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), when + Math.min(rise, dur / 2));
      q.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      q.connect(sfx.ac.destination);
      return q;
    },
    note(f, dur, type, vol, delay, to) {
      if (!this.ready()) return;
      try {
        const t = sfx.ac.currentTime + (delay || 0), o = sfx.ac.createOscillator();
        o.type = type; o.frequency.setValueAtTime(f, t);
        if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
        o.connect(this.out(vol, t, dur)); o.start(t); o.stop(t + dur + 0.02);
      } catch (e) {}
    },
    hiss(dur, vol, kind, f, to, delay, rise) {
      if (!this.ready()) return;
      try {
        const ac = sfx.ac, t = ac.currentTime + (delay || 0);
        if (!this.noise || this.of !== ac) {
          this.of = ac; this.noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
          const d = this.noise.getChannelData(0);
          for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        }
        const src = ac.createBufferSource(), flt = ac.createBiquadFilter();
        src.buffer = this.noise; src.loop = true;
        flt.type = kind; flt.frequency.setValueAtTime(f, t);
        if (to) flt.frequency.exponentialRampToValueAtTime(to, t + dur);
        src.connect(flt); flt.connect(this.out(vol, t, dur, rise));
        src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
      } catch (e) {}
    },
    tune(notes, type, vol, step = 0.09, dur = 0.13, delay = 0) { notes.forEach((f, i) => this.note(f, dur, type, vol, delay + i * step)); },
    cast() { this.hiss(0.32, 0.06, 'bandpass', 500, 2600); },
    plop() { this.hiss(0.2, 0.09, 'lowpass', 1100, 180); this.note(340, 0.12, 'sine', 0.08, 0, 110); },
    nibble() { this.note(1300, 0.04, 'triangle', 0.04); },
    bite() { this.note(880, 0.07, 'square', 0.045); this.note(1320, 0.12, 'square', 0.045, 0.07); this.hiss(0.15, 0.05, 'lowpass', 900, 200); },
    hook() { this.note(200, 0.16, 'square', 0.06, 0, 70); this.hiss(0.2, 0.07, 'bandpass', 900, 300); },
    click() { this.note(2600, 0.012, 'square', 0.012); },
    splash() { this.hiss(0.25, 0.06, 'bandpass', 1400, 400); },
    snap() { this.note(700, 0.35, 'sawtooth', 0.05, 0, 60); this.hiss(0.12, 0.08, 'highpass', 3000); },
    lost() { this.note(392, 0.16, 'triangle', 0.06); this.note(311, 0.3, 'triangle', 0.06, 0.16); },
    tick() { this.note(1000, 0.05, 'square', 0.03); },
    tooSoon() { this.note(260, 0.12, 'square', 0.04, 0, 180); },
    tap() { this.note(620, 0.05, 'triangle', 0.05, 0, 880); },
    page() { this.hiss(0.12, 0.05, 'bandpass', 2400, 900); },
    // The rarer the fish, the longer the tune.
    landed(tier, fresh) {
      this.hiss(0.3, 0.08, 'bandpass', 1600, 300);
      if (tier === 'junk') return this.tune([392, 330, 262], 'triangle', 0.05, 0.09, 0.13, 0.1);
      const up = { common: [659, 784, 1047], uncommon: [659, 784, 988, 1319], rare: [659, 784, 1047, 1319, 1568], epic: [523, 659, 784, 1047, 1319, 1568], legendary: [523, 659, 784, 1047, 784, 1047, 1319, 1568, 2093], secret: [440, 523, 659, 880, 1047, 1319, 1760, 2093],
        mythic: [392, 523, 659, 784, 659, 784, 1047, 1319, 1568, 2093], divine: [523, 659, 784, 1047, 1319, 1047, 1319, 1568, 2093, 2637], cosmic: [262, 392, 523, 784, 1047, 784, 1047, 1568, 2093, 1568, 2093, 3136] }[tier];
      this.tune(up, 'square', 0.036, 0.09, 0.15, 0.1); if (fresh || TOP.includes(tier)) this.tune(up.map((f) => f / 2), 'triangle', 0.05, 0.09, 0.2, 0.1);
    },
    news() { this.tune([784, 988, 1175, 1568], 'triangle', 0.06, 0.1, 0.24); this.tune([1568, 1976, 2349], 'sine', 0.025, 0.1, 0.3, 0.36); },
    rattle() { for (let i = 0; i < 5; i++) { this.hiss(0.05, 0.05, 'bandpass', 900 + i * 90, 0, i * 0.07); } },
    open() { this.hiss(0.3, 0.05, 'bandpass', 400, 1600); this.tune([523, 784, 1047, 1319, 1568, 2093], 'triangle', 0.055, 0.07, 0.22, 0.12); },
    // The giants: a clock a minute before, then the ground shakes, then it is there. It growls before it pulls, and roars when it breaks free.
    bell() { this.tune([1319, 1047, 1319, 1047], 'triangle', 0.05, 0.16, 0.3); },
    omen() { for (const [w, f] of [[0, 62], [0.9, 62], [1.8, 58], [2.6, 58], [3.2, 55]]) { this.note(f, 0.7, 'sine', 0.24, w, f * 0.6); this.note(f * 3, 0.3, 'triangle', 0.12, w, f); this.hiss(0.7, 0.09, 'lowpass', 160, 50, w); } this.hiss(4.4, 0.05, 'lowpass', 120, 700, 0, 3.6); },
    giant(tier) { this.hiss(1.1, 0.1, 'bandpass', 900, 200); const base = { mythic: 147, divine: 262, cosmic: 110 }[tier]; for (const k of tier === 'mythic' ? [1, 1.5, 2, 2.4, 3] : [1, 1.5, 2, 2.5, 3, 4]) this.note(base * k, 1.7, k > 2 ? 'triangle' : 'sawtooth', k > 2 ? 0.045 : 0.03, k * 0.05); if (tier !== 'mythic') this.tune([1047, 1319, 1568, 2093, 2637], tier === 'cosmic' ? 'sine' : 'triangle', 0.035, 0.12, 0.4, 0.3); },
    growl() { this.note(96, 0.3, 'sawtooth', 0.06, 0, 74); },
    roar() { this.note(120, 0.7, 'sawtooth', 0.085, 0, 52); this.note(181, 0.6, 'square', 0.035, 0.03, 70); this.hiss(0.7, 0.12, 'bandpass', 700, 160); },
    munch() { this.note(500, 0.05, 'sine', 0.05, 0, 760); },
    thunder() { this.hiss(1.9, 0.11, 'lowpass', 420, 60, 0.35, 0.12); this.hiss(0.5, 0.06, 'lowpass', 900, 120, 0.3); },
    // Quiet sounds of the place: rain, wind, crickets, birds, waves.
    around(dt) {
      this.wait -= dt; if (this.wait > 0 || !this.ready()) return; this.wait = 0.5;
      const night = world.light().n > 0.6, wet = world.of('rain') + world.of('storm'), p = world.place, r = Math.random();
      if (wet > 0.2) this.hiss(0.9, 0.013 * Math.min(1.4, wet), 'highpass', 2600, 0, 0, 0.3);
      if (world.of('snow') + world.of('storm') + world.of('ash') > 0.4 && r < 0.25) this.hiss(2.4, 0.016, 'bandpass', rand(260, 420), rand(300, 620), 0, 1);
      if (wet > 0.4) return;
      if (night && (p === 'pine' || p === 'marsh') && r < 0.34) for (let i = 0; i < 4; i++) this.note(4300, 0.035, 'sine', 0.007, i * 0.06);
      else if (!night && (p === 'pine' || p === 'coral') && r < 0.09) { const f = rand(2100, 3000); for (let i = 0; i < 3; i++) this.note(f * (1 + i * 0.06), 0.09, 'sine', 0.012, i * 0.12, f * (i % 2 ? 0.86 : 1.2)); }
      else if (p === 'marsh' && r < 0.12) { this.note(150, 0.11, 'square', 0.014, 0, 118); this.note(150, 0.13, 'square', 0.014, 0.17, 108); }
      if ((p === 'coral' || p === 'deep') && r > 0.86) this.hiss(2.6, 0.022, 'lowpass', 500, 900, 0, 1.1);
      if (p === 'deep' && r > 0.45 && r < 0.49) this.note(1180, 1.4, 'sine', 0.014, 0, 1150);
      if (p === 'ember' && r > 0.9 - world.of('lava') * 0.4) this.hiss(1.5, 0.05, 'lowpass', 130, 60, 0, 0.5);
    },
  };

  /* ---------- 4. Painting fish ----------
     Every fish looks to the right, with its nose at 50 and its body ending at -50 (the tail comes after that), so a fish of
     40 pixels is painted at a scale of 0.4. g is where the drawing goes: the screen, or a picture that is painted once.
     mono: one colour for everything. That is how a fish looks that isn't found yet. */
  let g = ctx, mono = null;
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const two = (v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0');
  const mix = (a, b, f) => { const x = hex(a), y = hex(b); return '#' + x.map((v, i) => two(v + (y[i] - v) * f)).join(''); };
  const fade = (c, a) => { const [r, q, b] = hex(c); return 'rgba(' + r + ',' + q + ',' + b + ',' + a + ')'; };
  const fill = (c) => { g.fillStyle = mono || c; g.fill(); };
  const stroke = (c, w) => { g.strokeStyle = mono || c; g.lineWidth = w; g.lineJoin = 'round'; g.lineCap = 'round'; g.stroke(); };
  const el = (x, y, rx, ry = rx, a = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, TAU); };
  const path = (p, close = true) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); if (close) g.closePath(); };
  // A soft closed shape: the points pull the line towards them.
  const soft = (p) => {
    const n = p.length / 2, at = (i) => [p[(i % n) * 2], p[(i % n) * 2 + 1]], mid = (i) => { const a = at(i), b = at(i + 1); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
    g.beginPath(); g.moveTo(...mid(n - 1)); for (let i = 0; i < n; i++) g.quadraticCurveTo(...at(i), ...mid(i)); g.closePath();
  };
  const curve = (p) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 4) g.quadraticCurveTo(p[i], p[i + 1], p[i + 2], p[i + 3]); };
  const shade = (x0, y0, x1, y1, ...stops) => { const q = g.createLinearGradient(x0, y0, x1, y1); stops.forEach((s, i) => (Array.isArray(s) ? q.addColorStop(s[0], s[1]) : q.addColorStop(i / (stops.length - 1), s))); return q; };
  const glow = (x, y, r, c, a = 0.6) => { if (mono) return; const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, fade(c, a)); q.addColorStop(1, fade(c, 0)); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); };
  // The same "random" numbers every time, so spots stay where they are.
  let dice = 1;
  const rnd = (a = 0, b = 1) => { dice = (dice * 16807) % 2147483647; return a + (dice / 2147483647) * (b - a); };
  // A tube along the points [x, y, half its width], with round ends: eels, arms, tails.
  function tube(p, n = p.length * 5) {
    const q = [], at = (i) => p[clamp(i, 0, p.length - 1)];
    for (let i = 0; i <= n; i++) {
      const u = i / n * (p.length - 1), k = Math.min(p.length - 2, Math.floor(u)), f = u - k, a = at(k - 1), b = at(k), c = at(k + 1), d = at(k + 2);
      q.push([0, 1, 2].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * f + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * f * f + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * f * f * f)));
    }
    const side = q.map(([x, y, r], i) => { const a = q[Math.max(0, i - 1)], b = q[Math.min(n, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; r = Math.max(0.4, r); return [x, y, r, -dy / l, dx / l]; });
    const first = side[0], last = side[n];
    g.beginPath();
    side.forEach(([x, y, r, nx, ny], i) => (i ? g.lineTo(x + nx * r, y + ny * r) : g.moveTo(x + nx * r, y + ny * r)));
    { const a = Math.atan2(last[4], last[3]); g.arc(last[0], last[1], last[2], a, a - Math.PI, true); }
    for (let i = n; i >= 0; i--) { const [x, y, r, nx, ny] = side[i]; g.lineTo(x - nx * r, y - ny * r); }
    { const a = Math.atan2(-first[4], -first[3]); g.arc(first[0], first[1], first[2], a, a - Math.PI, true); }
    g.closePath();
    return side;
  }

  // An eye. o: look: where the pupil looks, lid: sleepy (0 to 1), brow: angry.
  function eye(x, y, r, o = {}) {
    if (mono) return;
    el(x, y, r, r * 1.06); fill(o.white || '#fff'); stroke(o.edge || INK, Math.max(1.2, r * 0.22));
    el(x + r * (o.look ?? 0.26), y + r * (o.up ?? 0.05), r * 0.6, r * 0.68); fill(o.c || INK);
    el(x + r * 0.05, y - r * 0.32, r * 0.24); fill('#fff');
    if (o.lid) { g.save(); el(x, y, r, r * 1.06); g.clip(); g.fillStyle = o.skin; g.fillRect(x - r - 1, y - r * 1.2, r * 2 + 2, r * 2.2 * o.lid); g.restore(); g.beginPath(); g.moveTo(x - r * 0.95, y - r * 1.2 + r * 2.2 * o.lid); g.lineTo(x + r * 0.95, y - r * 1.2 + r * 2.2 * o.lid); stroke(INK, 1.6); }
    if (o.brow) { g.beginPath(); g.moveTo(x - r * 1.1, y - r * 1.35); g.lineTo(x + r * 1.1, y - r * 0.55); stroke(o.edge || INK, r * 0.42); }
  }
  const cheek = (x, y, r = 4) => { if (mono) return; el(x, y, r, r * 0.7); fill('rgba(255,90,120,.45)'); };
  const smile = (x, y, w, c = INK, d = 0.5) => { if (mono) return; g.beginPath(); g.moveTo(x - w / 2, y); g.quadraticCurveTo(x, y + w * d, x + w / 2, y - w * 0.12); stroke(c, 2); };
  const fang = (x, y, w, h) => { path([x - w / 2, y, x + w / 2, y, x, y + h]); fill('#fff'); if (!mono) stroke(INK, 0.9); };

  // What can be painted on a skin. The body is the only place where it shows. h: half the height of the body.
  const SKIN = {
    bars(h, c, n = 5, w = 8) { for (let i = 0; i < n; i++) { const x = -34 + i * 62 / Math.max(1, n - 1); path([x - w / 2 + 2, -h - 2, x + w / 2 + 2, -h - 2, x + 1, h * 0.45]); fill(c); } },
    rings(h, c, n = 3, w = 9, from = -26, to = 24) { for (let i = 0; i < n; i++) { const x = from + i * (to - from) / Math.max(1, n - 1); g.beginPath(); g.moveTo(x - w / 2, -h * 1.3); g.quadraticCurveTo(x - w / 2 + 6, 0, x - w / 2, h * 1.8); g.lineTo(x + w / 2, h * 1.8); g.quadraticCurveTo(x + w / 2 + 6, 0, x + w / 2, -h * 1.3); fill(c); } },
    band(h, c, y = 0, w = 0.36) { g.beginPath(); g.moveTo(-52, h * (y - w * 0.3)); g.quadraticCurveTo(0, h * (y - w), 52, h * (y - w * 0.4)); g.lineTo(52, h * (y + w * 0.4)); g.quadraticCurveTo(0, h * (y + w * 0.6), -52, h * (y + w * 0.3)); fill(c); },
    spots(h, c, n = 14, r = 2.2, low = 0.1) { dice = 77; for (let i = 0; i < n; i++) { el(rnd(-44, 26), rnd(-h * 0.92, h * low), r * rnd(0.7, 1.25)); fill(c); } },
    eyes(h, c, c2, n = 6) { dice = 41; for (let i = 0; i < n; i++) { const x = -38 + i * 60 / n + rnd(-3, 3), y = rnd(-h * 0.7, h * 0.2); el(x, y, 4.6); fill(c); el(x, y, 2.2); fill(c2); } },
    scales(h, c) { for (let y = -h; y < h * 0.7; y += 7) for (let x = -46 + (Math.round((y + h) / 7) % 2) * 4.5; x < 22; x += 9) { g.beginPath(); g.arc(x, y, 4.6, -0.9, 0.9); stroke(c, 1.2); } },
    patch(h, c, list) { for (const [x, y, rx, ry, a = 0] of list) { el(x, y * h, rx, ry, a); fill(c); } },
    cracks(h, c) { dice = 13; for (let i = 0; i < 6; i++) { let x = -42 + i * 13, y = -h; g.beginPath(); g.moveTo(x, y); while (y < h) { x += rnd(-6, 7); y += rnd(5, 9); g.lineTo(x, y); } stroke(fade(c, 0.4), 5); stroke(c, 1.8); } },
    stars(h, c, n = 22) { dice = 29; for (let i = 0; i < n; i++) { const x = rnd(-46, 44), y = rnd(-h, h * 0.7), r = rnd(0.7, 1.9); if (i % 5) { el(x, y, r); fill(c); } else { spark(x, y, r * 2.6); fill('#fff'); } } },
    ribs(h, c) { for (const x of [-30, -16, 0, 16, 30]) { g.beginPath(); g.moveTo(x * 0.5, -h * 1.05); g.quadraticCurveTo(x * 1.35, 0, x * 0.5, h * 1.05); stroke(c, 2.4); } },
    zig(h, c, n = 7) { for (let i = 0; i < n; i++) { const x = -40 + i * 72 / (n - 1); g.beginPath(); g.moveTo(x, -h * 1.1); for (let k = 0; k < 7; k++) g.lineTo(x + (k % 2 ? 3 : -3), -h * 1.1 + k * h * 0.36); stroke(c, 5); } },
    flakes(h, c, list) { for (const [x, y, r] of list) { flake(x, y * h, r); stroke(c, 1.9); } },
    knit(h, c, c2) { for (let x = -42; x < 18; x += 6) for (let k = 0; k < 3; k++) { const y = -h * 0.55 + k * 7 + (x / 6 % 2 ? 3 : 0); path([x, y - 3, x + 3, y, x, y + 3, x - 3, y]); fill(k === 1 ? c2 : c); } },
    facets(h, list) { list.forEach(([c, ...p]) => { path(p); fill(c); }); },
    shine(h) { el(10, -h * 0.58, 26, h * 0.2, 0.06); fill('rgba(255,255,255,.34)'); },
    lights(h, c, n = 7) { for (let i = 0; i < n; i++) { const x = -34 + i * 66 / (n - 1); if (!mono) glow(x, h * 0.42, 7, c, 0.7); el(x, h * 0.42, 1.9); fill('#fff'); } },
  };
  const spark = (x, y, r) => { g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 - Math.PI / 2, q = i % 2 ? r * 0.3 : r; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); };
  const flake = (x, y, r) => { g.beginPath(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + 0.3, c = Math.cos(a), s = Math.sin(a); g.moveTo(x, y); g.lineTo(x + c * r, y + s * r); for (const k of [-0.7, 0.7]) { g.moveTo(x + c * r * 0.6, y + s * r * 0.6); g.lineTo(x + c * r * 0.6 + Math.cos(a + k) * r * 0.34, y + s * r * 0.6 + Math.sin(a + k) * r * 0.34); } } };

  // The body of an ordinary fish. h: half its height, b: how much of that is belly, p: where it is highest, n: 0 a sharp nose, 1 a round one, q: half the height where the tail starts.
  function body(h, b = 1, p = 8, n = 0.4, q = h * 0.26) {
    const d = h * b, k = 46 + n * 7;
    g.beginPath(); g.moveTo(50, 0);
    g.bezierCurveTo(k, -h * (0.3 + n * 0.62), p + 24, -h, p, -h);
    g.bezierCurveTo(p - 28, -h, -32, -q, -50, -q); g.lineTo(-50, q);
    g.bezierCurveTo(-32, q, p - 28, d, p, d);
    g.bezierCurveTo(p + 24, d, k, d * (0.3 + n * 0.62), 50, 0); g.closePath();
  }
  // The tail, painted from where the body ends. s: half its height. It swings: narrower and wider, and a little up and down.
  function tail(kind, s, q, c, c2, edge, w, t) {
    if (kind === 'none') return;
    g.save(); g.translate(-46, 0); g.transform(0.87 + 0.15 * Math.cos(t * 9), Math.sin(t * 9) * 0.13, 0, 1, 0, 0);
    const v = Math.sin(t * 5) * 4;
    g.beginPath(); g.moveTo(6, -q);
    if (kind === 'fork') { g.quadraticCurveTo(-12, -q, -34, -s); g.quadraticCurveTo(-28, -s * 0.35, -19, 0); g.quadraticCurveTo(-28, s * 0.35, -34, s); g.quadraticCurveTo(-12, q, 6, q); }
    else if (kind === 'fan') { g.quadraticCurveTo(-10, -q, -26, -s); g.quadraticCurveTo(-40, 0, -26, s); g.quadraticCurveTo(-10, q, 6, q); }
    else if (kind === 'moon') { g.quadraticCurveTo(-8, -q, -30, -s * 1.15); g.quadraticCurveTo(-13, -s * 0.1, -25, s); g.quadraticCurveTo(-8, q, 6, q); }
    else if (kind === 'shark') { g.quadraticCurveTo(-10, -q, -36, -s * 1.3); g.quadraticCurveTo(-19, -s * 0.2, -26, s * 0.75); g.quadraticCurveTo(-10, q, 6, q); }
    else if (kind === 'flow') { g.bezierCurveTo(-14, -q, -26, -s * 1.1, -58, -s + v); g.quadraticCurveTo(-44, -s * 0.4, -40, -s * 0.16); g.quadraticCurveTo(-58, 0, -66, s * 0.3 - v); g.quadraticCurveTo(-46, s * 0.42, -52, s * 1.05 + v); g.bezierCurveTo(-24, s, -14, q, 6, q); }
    else if (kind === 'point') { g.quadraticCurveTo(-20, -q, -44, 0); g.quadraticCurveTo(-20, q, 6, q); }
    else if (kind === 'fire') { g.bezierCurveTo(-10, -q, -18, -s * 1.2, -60, -s * 1.1 + v); g.quadraticCurveTo(-38, -s * 0.7, -36, -s * 0.45); g.quadraticCurveTo(-52, -s * 0.4, -74, -s * 0.05 - v); g.quadraticCurveTo(-46, s * 0.1, -38, s * 0.3); g.quadraticCurveTo(-48, s * 0.8, -58, s * 1.1 + v); g.bezierCurveTo(-22, s * 1.1, -10, q, 6, q); }
    else if (kind === 'leaf') { for (const [x, y] of [[-10, -5], [-14, -s], [-22, -s * 0.55], [-33, -s * 1.1], [-34, -s * 0.4], [-52, -s * 0.55], [-44, 0], [-52, s * 0.55], [-34, s * 0.4], [-33, s * 1.1], [-22, s * 0.55], [-14, s], [-10, 5]]) g.lineTo(x, y); g.lineTo(6, q); }
    g.closePath(); fill(c2 && !mono ? shade(0, 0, kind === 'fire' ? -70 : -40, 0, c, c2) : c); stroke(edge, w);
    if (!mono && kind !== 'leaf') { g.beginPath(); for (const k of [-0.55, 0, 0.55]) { g.moveTo(-6, k * q); g.lineTo(kind === 'flow' || kind === 'fire' ? -36 : k ? -24 : -16, k * s * 0.9); } stroke(fade(INK, 0.22), 1.4); }
    else if (!mono) { g.beginPath(); for (const [x, y] of [[-33, -s * 0.9], [-46, 0], [-33, s * 0.9]]) { g.moveTo(0, 0); g.lineTo(x, y); } stroke(fade(INK, 0.3), 1.4); }
    g.restore();
  }
  // The fin on the back. h: half the height of the body.
  function topFin(kind, h, c, c2, edge, w, t) {
    const v = Math.sin(t * 5) * 2;
    if (kind === 'none') return;
    if (kind === 'tri') curve([-20, -h * 0.6, -16, -h - 9, -8, -h - 13, 4, -h - 9, 20, -h * 0.7]);
    else if (kind === 'long') curve([-38, -h * 0.3, -40, -h * 0.75 - 7, -30, -h * 0.85 - 7, -6, -h - 13, 16, -h - 6, 24, -h - 2, 28, -h * 0.6]);
    else if (kind === 'spiky') { const p = [-32, -h * 0.5]; for (let i = 0; i < 6; i++) { const x = -24 + i * 9; p.push(x - 5, -h * 0.8 - 7 - Math.sin((i + 1) / 7 * Math.PI) * 9, x, -h * 0.75 - 4); } p.push(28, -h * 0.6); path(p); }
    else if (kind === 'back') curve([-40, -h * 0.3, -42, -h - 6, -34, -h - 8, -24, -h - 7, -14, -h * 0.5]);
    else if (kind === 'sail') curve([-40, -h * 0.3, -40, -h - 12, -28, -h - 16, -6, -h - 24 + v, 14, -h - 30, 24, -h - 26, 26, -h * 0.6]);
    else if (kind === 'shark') curve([-10, -h * 0.6, -6, -h - 14, -4, -h - 21, 10, -h - 14, 24, -h * 0.6]);
    else if (kind === 'flow') curve([-30, -h * 0.5, -44, -h - 12, -58, -h - 18 + v, -30, -h - 26, 0, -h - 22, 14, -h - 16, 22, -h * 0.6]);
    else if (kind === 'fire') { g.beginPath(); g.moveTo(-34, -h * 0.4); for (const [x, y, x2, y2] of [[-50, -h - 6, -56, -h - 20 + v], [-38, -h - 16, -34, -h - 13], [-36, -h - 24, -34, -h - 34 - v], [-20, -h - 24, -14, -h - 18], [-10, -h - 26, -4, -h - 34 + v], [8, -h - 22, 24, -h * 0.6]]) g.quadraticCurveTo(x, y, x2, y2); }
    else if (kind === 'three') { for (const [x, s] of [[-34, 0.7], [-12, 1], [14, 0.9]]) { curve([x - 9, -h * 0.4, x - 9, -h * 0.85 - 9 * s, x - 6, -h * 0.85 - 11 * s, x + 6, -h * 0.85 - 8 * s, x + 11, -h * 0.5]); fill(c); stroke(edge, w); } return; }
    g.closePath(); fill(c2 && !mono ? shade(0, -h, 0, -h - 26, c, c2) : c); stroke(edge, w);
    if (mono) return;
    const top = { tri: 8, long: 6, sail: 21, flow: 16, fire: 18, shark: 0, spiky: 0, back: 0 }[kind];
    if (top) { g.beginPath(); for (let i = 0; i < 5; i++) { const x = (kind === 'tri' ? -12 : -26) + i * (kind === 'tri' ? 6 : 10); g.moveTo(x + 3, -h * 0.8); g.lineTo(x - 3, -h - top * Math.sin((i + 1.4) / 6.4 * Math.PI)); } stroke(fade(INK, 0.22), 1.3); }
  }

  const ART = {
    // An ordinary fish. c: [side, back, belly], f: fins, f2: where the fins fade to, h: half its height (the length is 100), b, p, n, q: see body(),
    // tail and ts: its kind and half its height, top: the fin on the back, skin: [name in SKIN, ...], eye: [x, y, size, how], up: eyes on top of the head,
    // mouth: smile, teeth, big, beak or none, more: extra pictures by name (EXTRA), under: false: no fins under the belly, wing: how the side fin looks.
    fish(a, t) {
      const [side, back, belly] = a.c, h = a.h, w = a.w || 3, edge = mix(back, '#130a26', 0.66), f = a.f, b = a.b || 1, q = a.q || h * 0.26;
      for (const m of a.behind || []) EXTRA[m](a, t);
      tail(a.tail || 'fork', a.ts || h * 1.05, q, f, a.f2, edge, w, t);
      topFin(a.top || 'tri', h, f, a.f2, edge, w, t);
      if (a.under !== false) for (const [x, s] of a.under || [[-24, 0.8], [6, 0.9]]) { curve([x - 9, h * b * 0.5, x - 12, h * b * 0.8 + 8 * s, x - 9, h * b * 0.8 + 12 * s, x + 4, h * b * 0.8 + 8 * s, x + 11, h * b * 0.6]); fill(f); stroke(edge, w); }
      body(h, b, a.p, a.n, q); fill(mono || shade(0, -h, 0, h * b, back, [0.36, side], [0.66, side], [0.92, belly]));
      if (!mono) {
        g.save(); body(h, b, a.p, a.n, q); g.clip();
        for (const [k, ...o] of a.skin || []) SKIN[k](h, ...o);
        if (!a.dull) SKIN.shine(h);
        g.restore();
      }
      body(h, b, a.p, a.n, q); stroke(edge, w);
      const [ex, ey, er, how] = a.eye || [31, -h * 0.2, clamp(h * 0.36, 5, 8)];
      if (!mono && a.gill !== false) { g.beginPath(); g.moveTo(ex - er - 6, -h * 0.42); g.quadraticCurveTo(ex - er - 11, 0, ex - er - 7, h * 0.42); stroke(fade(INK, 0.3), 1.8); }
      if (a.wing !== false) { // The side fin flaps.
        g.save(); g.translate(a.wing ? a.wing[0] : 8, a.wing ? a.wing[1] : h * 0.26); g.rotate(0.25 + Math.sin(t * 6) * 0.22); const s = a.wing ? a.wing[2] : 1;
        curve([4 * s, -4 * s, -8 * s, -7 * s, -17 * s, 1 * s, -14 * s, 9 * s, -4 * s, 8 * s, 3 * s, 6 * s, 4 * s, -4 * s]); fill(a.wc || f); stroke(edge, w * 0.8); g.restore();
      }
      if (!mono) {
        eye(ex, ey, er, { edge, skin: side, ...how });
        const m = a.mouth || 'smile', mx = 43, my = h * b * 0.2;
        if (m === 'smile') smile(mx, my, 9, edge); else if (m === 'sad') smile(mx, my + 3, 9, edge, -0.4);
        else if (m === 'teeth') { g.beginPath(); g.moveTo(50, 1); g.quadraticCurveTo(38, 5, 22, my + 2); stroke(edge, 2.4); for (let i = 0; i < 4; i++) fang(46 - i * 6, 2.6 + i * 0.9, 3.6, 4.4); }
        else if (m === 'big') { g.beginPath(); g.moveTo(49, -1); g.quadraticCurveTo(38, h * 0.1, 24, -h * 0.05); g.quadraticCurveTo(30, h * 0.75, 48, 5); g.closePath(); fill('#5b1230'); stroke(edge, 2.2); }
        if (a.cheek !== false) cheek(ex - 3, ey + er + 4.5, 3.8);
      }
      for (const m of a.more || []) EXTRA[m](a, t);
    },
    // Long and thin, it winds through the water. th: half its width, amp: how much it winds, f: the fin along its back, dots: lights on its side.
    eel(a, t) {
      const [side, back, belly] = a.c, th = a.th || 8.5, edge = mix(back, '#130a26', 0.6), w = a.w || 3, N = 13, p = [];
      for (let i = 0; i <= N; i++) { const u = i / N; p.push([44 - u * (a.long || 142), Math.sin(u * 7.6 - t * 4.4) * (1.5 + u * (a.amp || 13)), i === N ? 0.8 : i === N - 1 ? 2.2 : th * (u < 0.1 ? 0.92 + u : 1.02 - Math.max(0, u - 0.25) * 0.95)]); }
      if (a.f) { tube(p.slice(1).map(([x, y, r], i) => [x, y - r * 0.6, r + (a.fin || 5) * Math.sin(Math.min(1, (i + 1) / 4) * Math.PI / 2)])); fill(a.f2 && !mono ? shade(40, 0, -90, 0, a.f, a.f2) : a.f); stroke(edge, w); }
      tube(p); fill(mono || side); if (a.skin && !mono) { g.save(); g.clip(); for (const [k, ...o] of a.skin) SKIN[k](th + (a.amp || 13), ...o); g.restore(); tube(p); } stroke(edge, w);
      if (!mono) {
        tube(p.map(([x, y, r]) => [x, y + r * 0.5, Math.max(0.3, r * 0.34)])); fill(belly);
        tube(p.slice(0, -2).map(([x, y, r]) => [x, y - r * 0.5, Math.max(0.3, r * 0.2)])); fill('rgba(255,255,255,.25)');
        if (a.dots) for (let i = 2; i < N - 1; i++) { const [x, y, r] = p[i]; if (a.dots[1]) glow(x, y - r * 0.1, 10, a.dots[0], 0.75); (a.dots[2] === 'star' ? spark(x, y - r * 0.1, r * 0.62) : el(x, y - r * 0.1, r * 0.3)); fill(a.dots[1] || a.dots[0]); }
        if (a.bolt) { g.beginPath(); for (let i = 1; i < N; i++) { const [x, y, r] = p[i]; g[i > 1 ? 'lineTo' : 'moveTo'](x, y + (i % 2 ? -r * 0.7 : r * 0.7)); } stroke(fade(a.bolt, 0.45), 6); stroke(a.bolt, 2.4); }
      }
      const [hx, hy] = p[0];
      g.save(); g.translate(hx, hy);
      if (a.head) EXTRA[a.head](a, t);
      else {
        el(-1, 0, th * 1.32, th * 1.1); fill(side); stroke(edge, w);
        if (!mono) { el(-1, th * 0.45, th * 1.0, th * 0.5); fill(belly); }
        eye(1, -th * 0.28, th * 0.46, { edge, skin: side, ...(a.look || {}) }); smile(th * 0.5, th * 0.42, 8, edge); cheek(-th * 0.5, th * 0.5, 2.8);
      }
      g.restore();
      for (const m of a.more || []) EXTRA[m](a, t);
    },
    // A ray, seen from above. Its wings flap. horns: a manta.
    ray(a, t) {
      const [side, back, belly] = a.c, edge = mix(back, '#130a26', 0.6), w = a.w || 3, W = 47 * (0.84 + 0.16 * Math.sin(t * 3.4)), v = Math.sin(t * 2.6);
      curve([-30, 0, -58, 9 * v, -100, -7 * v]); stroke(edge, 7); stroke(back, 3.4);
      if (a.horns) for (const s of [-1, 1]) { curve([38, 9 * s, 54, 13 * s, 60, 6 * s, 54, 5 * s, 44, 3 * s]); g.closePath(); fill(side); stroke(edge, w); }
      const wing = () => { g.beginPath(); g.moveTo(46, -7); g.bezierCurveTo(34, -15, 18, -20, -4, -W); g.bezierCurveTo(-12, -W * 0.62, -14, -20, -38, -8); g.quadraticCurveTo(-46, 0, -38, 8); g.bezierCurveTo(-14, 20, -12, W * 0.62, -4, W); g.bezierCurveTo(18, 20, 34, 15, 46, 7); g.quadraticCurveTo(51, 0, 46, -7); g.closePath(); };
      wing(); fill(mono || shade(48, 0, -44, 0, side, back));
      if (!mono) { g.save(); wing(); g.clip(); for (const [k, ...o] of a.skin || []) SKIN[k](W, ...o); el(2, 0, 38, 11); fill(fade(belly, 0.35)); g.restore(); wing(); }
      stroke(edge, w);
      if (!mono) { for (const s of [-1, 1]) eye(33, 8.5 * s, 4.6, { edge }); g.beginPath(); g.moveTo(44, -3); g.quadraticCurveTo(47, 0, 44, 3); stroke(edge, 1.8); for (const s of [-1, 1]) cheek(26, 10 * s, 3); }
      for (const m of a.more || []) EXTRA[m](a, t);
    },
    // Round and full of air, it looks at you. r: how big, spikes: their colour.
    puff(a, t) {
      const [side, back, belly] = a.c, r = (a.r || 36) * (1 + 0.025 * Math.sin(t * 3)), edge = mix(back, '#130a26', 0.6), w = a.w || 3;
      g.save(); g.translate(6, 0);
      if (a.tail !== false) { g.save(); g.translate(49 - r, 0); tail('fan', 15, 5, a.f, a.f2, edge, w, t); g.restore(); }
      for (const m of a.behind || []) EXTRA[m](a, t);
      if (a.spikes) for (let i = 0; i < 18; i++) { const k = i / 18 * TAU + 0.1, x = Math.cos(k), y = Math.sin(k); path([x * r * 0.94 - y * 4.6, y * r * 0.94 + x * 4.6, x * (r + 9), y * (r + 9), x * r * 0.94 + y * 4.6, y * r * 0.94 - x * 4.6]); fill(a.spikes); stroke(edge, w * 0.8); }
      el(0, 0, r * 1.05, r); fill(mono || shade(0, -r, 0, r, back, [0.38, side], [0.62, side], [0.95, belly]));
      if (!mono) { g.save(); el(0, 0, r * 1.05, r); g.clip(); for (const [k, ...o] of a.skin || []) SKIN[k](r, ...o); if (a.pale !== false) { el(8, r * 0.72, r * 0.86, r * 0.5); fill(fade(belly, 0.85)); } el(-6, -r * 0.62, r * 0.5, r * 0.2, -0.2); fill('rgba(255,255,255,.35)'); g.restore(); el(0, 0, r * 1.05, r); }
      stroke(edge, w);
      for (const s of [0, 1]) { g.save(); g.translate(s ? r * 0.98 : -r * 0.62, r * 0.16); g.scale(s ? -1 : 1, 1); g.rotate(-0.1 + Math.sin(t * 9) * 0.35); curve([4, -5, -8, -10, -15, -2, -12, 8, 3, 6, 6, 1, 4, -5]); fill(a.f); stroke(edge, w * 0.8); g.restore(); }
      if (a.face) EXTRA[a.face](a, t);
      else if (!mono) { eye(1, -r * 0.16, r * 0.21, { edge, look: 0.2 }); eye(r * 0.56, -r * 0.16, r * 0.19, { edge, look: 0.2 }); el(r * 0.3, r * 0.26, r * 0.12, r * 0.13); fill('#5b1230'); stroke(edge, 2.2); cheek(-r * 0.16, r * 0.2, r * 0.12); cheek(r * 0.74, r * 0.18, r * 0.1); }
      for (const m of a.more || []) EXTRA[m](a, t);
      g.restore();
    },
  };
  Object.assign(ART, {
    seahorse(a, t) {
      const [side, back, belly] = a.c, edge = mix(back, '#130a26', 0.6), v = Math.sin(t * 2.4) * 2;
      const p = [[31, -40, 3.4], [22, -40, 4.2], [9, -42, 10], [-2, -31, 7.5], [-3, -14, 11.5], [2, 4, 14], [-3, 21, 9.5], [-9, 34, 6.2], [-4 + v * 0.4, 46, 4.6], [8 + v, 46, 3.4], [10 + v, 37, 2.6], [4 + v, 35, 1.6]];
      g.save(); g.translate(-10, 0); g.rotate(Math.sin(t * 9) * 0.25); curve([2, -14, -16, -22, -20, -8, -22, 6, 0, 10]); g.closePath(); fill(a.f); stroke(edge, 2.8); if (!mono) { g.beginPath(); for (const y of [-10, -2, 5]) { g.moveTo(0, y * 0.6); g.lineTo(-17, y); } stroke(fade(INK, 0.25), 1.3); } g.restore();
      for (const [x, y, r] of [[3, -55, 5], [11, -56, 4.4], [-5, -49, 4.4]]) { el(x, y, r * 0.8, r * 1.3, 0.1); fill(a.f); stroke(edge, 2.4); }
      tube(p); fill(mono || shade(-14, 0, 18, 0, back, side, side)); stroke(edge, 3);
      if (mono) return;
      g.save(); tube(p); g.clip(); el(13, 2, 9, 25, 0.06); fill(belly); g.beginPath(); for (let y = -24; y < 40; y += 7) { g.moveTo(-18, y - 2); g.quadraticCurveTo(2, y + 4, 20, y - 2); } stroke(fade(edge, 0.35), 1.6); g.restore();
      eye(9, -44, 5.6, { edge }); cheek(5, -35, 3); g.beginPath(); g.moveTo(33, -41); g.lineTo(33, -38); stroke(edge, 1.8);
    },
    jelly(a, t) {
      const [side, back, belly] = a.c, edge = mix(back, '#130a26', 0.5), k = Math.sin(t * 3), w = 34 * (1 - k * 0.05), h = 40 * (1 + k * 0.05);
      if (!mono) glow(0, -10, 66, side, 0.35);
      for (let i = 0; i < 7; i++) { const x = -26 + i * 8.6, p = [], l = i % 2 ? 58 : 44; for (let j = 0; j <= 5; j++) p.push([x * (1 - j * 0.05) + Math.sin(t * 3 + i + j * 1.1) * (1 + j * 1.3), 2 + j * l / 5, 3.4 - j * 0.55]); tube(p); fill(i % 2 ? a.f : belly); stroke(fade(edge, 0.8), 1.6); }
      const bell = () => { g.beginPath(); g.moveTo(-w, 4); g.bezierCurveTo(-w - 2, -h * 1.25, w + 2, -h * 1.25, w, 4); for (let i = 0; i < 5; i++) { const x = w - i * w * 0.4; g.quadraticCurveTo(x - w * 0.2, 13, x - w * 0.4, 4); } g.closePath(); };
      bell(); fill(mono || shade(0, -h, 0, 10, back, side, belly)); if (!mono) { g.save(); bell(); g.clip(); for (const x of [-15, 0, 15]) { el(x, -21 + Math.abs(x) * 0.12, 5.4, 4); stroke(fade(belly, 0.9), 2.6); } el(-10, -h * 0.72, 12, 5, -0.4); fill('rgba(255,255,255,.5)'); g.restore(); bell(); } stroke(edge, 3);
      if (!mono) { eye(-8, -7, 5, { edge, look: 0.3 }); eye(12, -7, 5, { edge, look: 0.3 }); smile(3, -1, 8, edge, 0.7); cheek(-17, -1, 4); cheek(21, -1, 4); }
    },
    dumbo(a, t) {
      const [side, back, belly] = a.c, edge = mix(back, '#130a26', 0.6), f = Math.sin(t * 5);
      for (const s of [-1, 1]) { g.save(); g.translate(s * 26, -20); g.scale(s, 1); g.rotate(-0.5 + f * 0.35); curve([-4, 6, 4, -20, 24, -16, 34, -6, 20, 8, 8, 14, -4, 8]); g.closePath(); fill(a.f); stroke(edge, 3); g.restore(); }
      for (let i = 0; i < 6; i++) { const x = -27 + i * 10.8, s = Math.sin(t * 3 + i) * 3; tube([[x * 0.8, 10, 8], [x, 26, 7], [x * 1.16 + s, 38, 4.6], [x * 1.3 + s * 1.6, 45, 2.4]]); fill(mono || (i % 2 ? side : mix(side, back, 0.4))); stroke(edge, 2.8); }
      g.beginPath(); g.moveTo(-35, 16); g.bezierCurveTo(-44, -48, 44, -48, 35, 16); g.quadraticCurveTo(0, 32, -35, 16); g.closePath(); fill(mono || shade(0, -36, 0, 24, back, side, belly)); stroke(edge, 3);
      if (mono) return;
      el(-12, -24, 12, 5, -0.4); fill('rgba(255,255,255,.4)'); for (const [x, y] of [[8, -28], [16, -22], [20, -29]]) { el(x, y, 1.8); fill(fade(back, 0.7)); }
      eye(-13, 0, 7.4, { edge, look: 0.3 }); eye(15, 0, 7.4, { edge, look: 0.3 }); smile(2, 8, 9, edge, 0.8); cheek(-24, 9, 4.6); cheek(26, 9, 4.6);
    },
    squid(a, t) {
      const [side, back, belly] = a.c, edge = mix(back, '#130a26', 0.6), v = Math.sin(t * 3);
      for (const [y, l, i] of [[-7, 92, 0], [8, 98, 1]]) { const p = [[18, y * 0.6, 4]]; for (let j = 1; j <= 5; j++) p.push([18 + j * l / 6, y + Math.sin(t * 2.4 + j * 1.2 + i * 2) * j * 2.2, 2.2]); p.push([18 + l, y + Math.sin(t * 2.4 + 7 + i * 2) * 11, 6]); tube(p); fill(side); stroke(edge, 2.6); }
      for (let i = 0; i < 6; i++) { const y = -13 + i * 5.4, p = []; for (let j = 0; j <= 4; j++) p.push([14 + j * 13, y * (1 + j * 0.16) + Math.sin(t * 3 + i * 1.3 + j) * j * 1.8, 5.4 - j * 1.1]); tube(p); fill(mono || (i % 2 ? side : mix(side, back, 0.45))); stroke(edge, 2.6); }
      curve([-44, -2, -66, -36 - v * 3, -40, -38, -26, -30, -18, -14]); g.closePath(); fill(a.f); stroke(edge, 3); curve([-44, 2, -66, 36 + v * 3, -40, 38, -26, 30, -18, 14]); g.closePath(); fill(a.f); stroke(edge, 3);
      const mantle = () => { g.beginPath(); g.moveTo(-72, 0); g.quadraticCurveTo(-44, -19, -8, -19); g.quadraticCurveTo(22, -22, 28, -10); g.quadraticCurveTo(32, 0, 28, 10); g.quadraticCurveTo(22, 22, -8, 19); g.quadraticCurveTo(-44, 19, -72, 0); g.closePath(); };
      mantle(); fill(mono || shade(0, -20, 0, 20, back, side, belly)); if (!mono) { g.save(); mantle(); g.clip(); SKIN.spots(18, fade(back, 0.6), 18, 2.6, 0.3); el(-20, -11, 30, 4); fill('rgba(255,255,255,.3)'); g.restore(); mantle(); } stroke(edge, 3);
      if (!mono) { eye(12, -3, 8.6, { edge, look: 0.3, brow: 1 }); cheek(4, 10, 4); }
    },
    // A whale. horn: a narwhal. stars: the night sky on its back.
    whale(a, t) {
      const [side, back, belly] = a.c, edge = mix(back, '#130a26', 0.6), v = Math.sin(t * 2.6) * 5;
      if (a.horn) { path([41, -13, 45, -7, 98, -27]); fill('#fff3d2'); stroke(edge, 2.6); if (!mono) { g.beginPath(); for (let i = 0; i < 6; i++) { const x = 49 + i * 7.4; g.moveTo(x, -14 - i * 2.1); g.lineTo(x + 3, -8.8 - i * 2.7); } stroke('#c99a4e', 1.8); } }
      g.save(); g.translate(-58, -8 + v * 0.4); g.rotate(v * 0.03); curve([6, 0, -6, -4, -16, -20, -24, -27, -30, -24, -26, -10, -14, 0, -26, 8, -34, 4, -34, 14, -24, 16, -8, 12, 6, 6]); g.closePath(); fill(mono || back); stroke(edge, 3); g.restore();
      const skin = () => { g.beginPath(); g.moveTo(51, 4); g.bezierCurveTo(52, -22, 26, -31, 0, -29); g.bezierCurveTo(-26, -27, -42, -12, -62, -11 + v * 0.4); g.lineTo(-62, -1 + v * 0.4); g.bezierCurveTo(-42, 8, -26, 25, 4, 27); g.bezierCurveTo(32, 28, 50, 20, 51, 4); g.closePath(); };
      skin(); fill(mono || shade(0, -28, 0, 26, back, [0.45, side], [0.6, side], [0.72, belly]));
      if (!mono) {
        g.save(); skin(); g.clip(); if (a.stars) { glow(-14, -14, 34, '#ff6fd0', 0.55); glow(18, -18, 30, '#4fd8ff', 0.5); glow(-38, -4, 22, '#8f7bff', 0.6); SKIN.stars(28, '#ffe9a8', 34); }
        for (const [k, ...o] of a.skin || []) SKIN[k](27, ...o);
        g.beginPath(); g.moveTo(52, 9); g.quadraticCurveTo(24, 11, -14, 27); g.lineTo(52, 30); g.closePath(); fill(belly); g.beginPath(); for (let i = 0; i < 5; i++) { g.moveTo(46 - i * 2, 13 + i * 3.6); g.quadraticCurveTo(22, 14 + i * 4, -4 + i * 5, 27 + i); } stroke(fade(edge, 0.3), 1.5); g.restore(); skin();
      }
      stroke(edge, 3);
      g.save(); g.translate(8, 14); g.rotate(0.35 + Math.sin(t * 2.6) * 0.25); curve([4, -4, -14, 2, -22, 18, -10, 20, 8, 6]); g.closePath(); fill(mono || back); stroke(edge, 2.8); g.restore();
      if (!mono) { eye(29, -1, 5.6, { edge }); g.beginPath(); g.moveTo(50, 8); g.quadraticCurveTo(38, 11, 30, 8); stroke(edge, 2.4); cheek(23, 8, 4.4); }
    },
    duck(a, t) {
      const e = '#a45a00';
      curve([-30, 4, -48, -12, -44, 0, -42, 26, -4, 28, 34, 28, 34, 6, 32, -4, 18, -6, -10, -8, -30, 4]); g.closePath(); fill(mono || shade(0, -10, 0, 28, '#ffe14a', '#ffc21a')); stroke(e, 3);
      el(17, -21, 20, 19); fill(mono || shade(0, -40, 0, 0, '#ffed7a', '#ffd02c')); stroke(e, 3); if (!mono) { el(16, -5, 14, 5); fill('#ffd02c'); }
      curve([33, -26, 44, -30, 54, -20, 50, -12, 34, -13]); g.closePath(); fill('#ff7a1f'); stroke(e, 2.8); if (!mono) { g.beginPath(); g.moveTo(35, -19); g.quadraticCurveTo(44, -17, 52, -19); stroke(e, 1.8); }
      curve([-22, 4, -8, -4, 6, 6, 2, 18, -14, 18, -24, 14, -22, 4]); fill('#ffb40f'); stroke(e, 2.4);
      if (mono) return; eye(23, -25, 5.4, { edge: e, look: 0.2 }); cheek(14, -15, 4); el(5, -31, 7, 4, -0.6); fill('rgba(255,255,255,.6)');
    },
    // An old boot. alive: with fins, a tail and an eye.
    boot(a, t) {
      const e = '#2c1810';
      if (a.alive) { g.save(); g.translate(18, 8); tail('fork', 20, 6, '#58b06a', '#2c7a55', e, 3, t); g.restore(); curve([-22, -20, -38, -24, -40, -8, -38, 6, -22, 0]); g.closePath(); fill('#58b06a'); stroke(e, 2.8); }
      const leather = () => { g.beginPath(); g.moveTo(-26, -40); g.lineTo(8, -40); g.quadraticCurveTo(8, -18, 13, -9); g.quadraticCurveTo(42, -10, 49, 6); g.lineTo(49, 15); g.lineTo(-27, 15); g.quadraticCurveTo(-21, -12, -26, -40); g.closePath(); };
      leather(); fill(mono || shade(0, -40, 0, 16, '#9a6a42', '#6d4527')); stroke(e, 3);
      if (!mono) { g.save(); leather(); g.clip(); el(30, -3, 16, 5, 0.2); fill('rgba(255,255,255,.22)'); el(40, 10, 13, 10); fill('rgba(44,24,16,.35)'); g.restore(); }
      path([-29, 15, 50, 15, 50, 23, 14, 23, 12, 19, -6, 19, -7, 25, -29, 25]); fill('#3d2415'); stroke(e, 2.6);
      path([-28, -45, 10, -45, 10, -37, -28, -37]); fill('#c08a58'); stroke(e, 2.6);
      if (mono) return;
      if (a.alive) { eye(-6, -20, 9, { edge: e }); g.beginPath(); g.moveTo(49, 7); g.quadraticCurveTo(34, 10, 22, 6); stroke(e, 2.6); fang(44, 7.4, 4.4, 5); fang(36, 8.4, 4.4, 5); cheek(8, -4, 4.4); }
      else { for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(-6 + i * 4, -28 + i * 9); g.lineTo(10 + i * 5, -26 + i * 8); stroke('#f0e2c2', 3); } curve([-34, -30, -44, -22, -36, -14, -28, -6, -38, 0]); stroke('#4f9a5a', 5); }
    },
    yeti(a, t) {
      const e = '#5b7ea6', fur = (rx, ry, x, y, n, d, k = 0) => { g.beginPath(); for (let i = 0; i <= n * 2; i++) { const an = i / n * Math.PI + k, q = i % 2 ? 1 : 1 + d; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(an) * rx * q, y + Math.sin(an) * ry * q); } g.closePath(); };
      g.save(); g.translate(-40, 0); g.rotate(Math.sin(t * 8) * 0.22); fur(19, 23, -15, 0, 9, 0.24, 0.3); fill('#e6f1fb'); stroke(e, 3); g.restore();
      for (const s of [-1, 1]) { curve([10 + s * 9, -30, 10 + s * 12, -46, 10 + s * 22, -48, 10 + s * 20, -36, 10 + s * 17, -26]); g.closePath(); fill('#c9a26a'); stroke('#6b4a22', 2.6); }
      fur(48, 33, 0, 0, 20, 0.12); fill(mono || shade(0, -34, 0, 34, '#ffffff', '#f3f9ff', '#c9def1')); stroke(e, 3);
      g.save(); g.translate(-4, 20); g.rotate(0.4 + Math.sin(t * 6) * 0.3); fur(9, 15, -6, 8, 6, 0.26); fill('#e6f1fb'); stroke(e, 2.6); g.restore();
      if (mono) return;
      el(24, 0, 23, 18); fill('#8fc4ea'); stroke(e, 2.4); eye(16, -5, 6.4, { edge: '#234' }); eye(33, -5, 6, { edge: '#234' });
      g.beginPath(); g.moveTo(13, 6); g.quadraticCurveTo(25, 17, 37, 5); g.closePath(); fill('#3a1a3a'); stroke('#234', 2.2); fang(19, 7.6, 4, 4.4); fang(31, 7.2, 4, 4.4); cheek(10, 4, 3.6); cheek(40, 3, 3.2);
    },
    ghost(a, t) {
      const v = Math.sin(t * 3) * 5, e = '#7f88d8'; if (!mono) glow(6, 0, 64, '#cfd8ff', 0.4);
      const sheet = () => { g.beginPath(); g.moveTo(48, 0); g.bezierCurveTo(48, -40, 0, -42, -18, -24); g.bezierCurveTo(-36, -8, -58, -14, -92, -20 + v); g.quadraticCurveTo(-68, -4, -84, 6 + v); g.quadraticCurveTo(-60, 6, -70, 24 - v); g.bezierCurveTo(-40, 18, -24, 34, 4, 33); g.bezierCurveTo(34, 33, 48, 22, 48, 0); g.closePath(); };
      sheet(); fill(mono || shade(0, -36, 0, 34, '#ffffff', '#eef1ff', '#bcc6ff')); stroke(e, 3);
      for (const s of [0, 1]) { g.save(); g.translate(-2 + s * 20, 14); g.rotate(0.5 + Math.sin(t * 4 + s) * 0.3); curve([4, -4, -12, -2, -14, 10, -4, 14, 5, 4]); g.closePath(); fill('#f4f6ff'); stroke(e, 2.4); g.restore(); }
      if (mono) return;
      for (const x of [14, 33]) { el(x, -9, 5, 8); fill('#2a2350'); el(x + 1, -13, 1.8, 2.4); fill('#fff'); } el(25, 6, 5, 6.4); fill('#2a2350'); el(25, 9, 3, 2.6); fill('#ff7aa8'); cheek(5, 2, 4); cheek(41, 1, 3.4);
    },
    tadpole(a, t) {
      const [side, back, belly] = a.c, edge = mix(back, '#130a26', 0.6), p = [], q = [];
      for (let i = 0; i <= 7; i++) { const u = i / 7, y = Math.sin(u * 5 - t * 9) * u * 11; p.push([-8 - u * 84, y, 8.5 * (1 - u) + 0.6]); q.push([-6 - u * 88, y, 5 + 13 * Math.sin(Math.min(1, u * 1.15) * Math.PI) ** 0.8]); }
      tube(q); fill(fade(a.f, 0.7)); stroke(edge, 2.6); tube(p); fill(side); if (!mono) stroke(fade(edge, 0.4), 1.6);
      el(16, 0, 34, 28); fill(mono || shade(0, -28, 0, 28, back, side, belly)); if (!mono) { g.save(); el(16, 0, 34, 28); g.clip(); el(20, 19, 26, 14); fill(fade(belly, 0.8)); el(4, -17, 15, 6, -0.3); fill('rgba(255,255,255,.35)'); g.restore(); el(16, 0, 34, 28); } stroke(edge, 3);
      if (!mono) { eye(20, -8, 7.4, { edge, look: 0.2 }); eye(38, -8, 6.8, { edge, look: 0.2 }); smile(31, 5, 13, edge, 0.6); cheek(13, 4, 4); cheek(44, 3, 3); }
    },
    leaf(a, t) {
      const [side, back] = a.c, edge = mix(back, '#130a26', 0.6), h = a.h, blade = () => { g.beginPath(); g.moveTo(51, 1); g.bezierCurveTo(34, -h * 0.9, 2, -h * 1.35, -50, -4); g.lineTo(-50, 4); g.bezierCurveTo(-6, h * 1.35, 32, h, 51, 1); g.closePath(); };
      curve([-48, 0, -60, Math.sin(t * 6) * 6, -76, Math.sin(t * 6 + 1) * 8]); stroke(edge, 7); stroke(back, 3); g.save(); g.translate(-64, Math.sin(t * 6 + 0.6) * 6); g.rotate(0.6); el(-4, -9, 9, 4.6, -0.8); fill(side); stroke(edge, 2.4); g.restore();
      blade(); fill(mono || shade(-50, 0, 50, 0, '#ffd257', side, back)); if (!mono) { g.save(); blade(); g.clip(); g.beginPath(); g.moveTo(-52, 0); g.quadraticCurveTo(0, -3, 24, 0); for (let i = 0; i < 6; i++) { const x = -40 + i * 11; g.moveTo(x, -1); g.lineTo(x - 9, -h); g.moveTo(x, 1); g.lineTo(x - 9, h); } stroke(fade(edge, 0.4), 2.2); el(-26, h * 0.5, 4, 3); fill('rgba(110,70,20,.5)'); el(2, -h * 0.6, 3, 2.4); fill('rgba(110,70,20,.5)'); SKIN.shine(h); g.restore(); blade(); } stroke(edge, 3);
      g.save(); g.translate(6, 5); g.rotate(0.3 + Math.sin(t * 6) * 0.25); curve([4, -4, -10, -7, -18, 3, -10, 10, 3, 5]); g.closePath(); fill('#ffd257'); stroke(edge, 2.4); g.restore();
      if (!mono) { eye(29, -3, 6, { edge }); smile(42, 5, 8, edge); cheek(24, 7, 3.6); }
    },
    blob(a, t) {
      const [side, back, belly] = a.c, e = '#8f3f5c', v = Math.sin(t * 2) * 1.6, skin = () => { g.beginPath(); g.moveTo(-40, 22); g.bezierCurveTo(-52, 4, -44, -18, -20, -27 + v); g.bezierCurveTo(4, -38 + v, 40, -34 + v, 48, -8); g.bezierCurveTo(56, 10, 50, 27, 34, 29); g.bezierCurveTo(12, 33, -28, 34, -40, 22); g.closePath(); };
      g.save(); g.translate(-2, 6); tail('fan', 17, 7, a.f, null, e, 3, t * 0.5); g.restore();
      skin(); fill(mono || shade(0, -34, 0, 32, belly, side, back)); if (!mono) { g.save(); skin(); g.clip(); el(-14, -20, 18, 6, -0.3); fill('rgba(255,255,255,.45)'); for (const [x, y] of [[-26, 10], [-18, 20], [-34, 0]]) { el(x, y, 3); fill(fade(back, 0.6)); } g.restore(); skin(); } stroke(e, 3);
      g.save(); g.translate(-12, 14); g.rotate(0.2 + Math.sin(t * 3) * 0.2); curve([4, -5, -14, -4, -18, 6, -8, 13, 5, 6]); g.closePath(); fill(a.f); stroke(e, 2.6); g.restore();
      if (mono) return;
      for (const x of [4, 36]) { eye(x, -12, 5.6, { edge: e, look: 0.1, up: 0.2, lid: 0.35, skin: side }); }
      g.beginPath(); g.moveTo(-2, 20); g.quadraticCurveTo(20, 4, 42, 19); stroke(e, 3); curve([14, -8, 12, 4, 13, 8, 21, 16, 29, 8, 30, 3, 27, -8]); fill(back); stroke(e, 2.6); el(18, 3, 3, 4, 0.3); fill('rgba(255,255,255,.4)');
    },
    mola(a, t) {
      const [side, back, belly] = a.c, edge = mix(back, '#130a26', 0.6), v = Math.sin(t * 3) * 0.12;
      if (!mono) glow(0, 0, 74, '#ffd34d', 0.35);
      for (const s of [-1, 1]) { g.save(); g.translate(-16, 24 * s); g.rotate(v * s); curve([14, 0, 4, 34 * s, -10, 44 * s, -18, 30 * s, -14, 0]); g.closePath(); fill(a.f); stroke(edge, 3); g.restore(); }
      const disc = () => { g.beginPath(); g.moveTo(50, 2); g.bezierCurveTo(48, -30, 14, -40, -12, -35); g.quadraticCurveTo(-34, -30, -40, -20); for (let i = 0; i < 4; i++) g.quadraticCurveTo(-54 - (i % 2) * 2, -15 + i * 10, -40, -10 + i * 10); g.quadraticCurveTo(-34, 30, -12, 35); g.bezierCurveTo(14, 40, 48, 30, 50, 2); g.closePath(); };
      disc(); fill(mono || shade(0, -36, 0, 36, back, side, belly)); if (!mono) { g.save(); disc(); g.clip(); for (let i = 0; i < 12; i++) { const k = i / 12 * TAU + t * 0.15; path([-4 + Math.cos(k - 0.1) * 15, Math.sin(k - 0.1) * 15, -4 + Math.cos(k) * 30, Math.sin(k) * 30, -4 + Math.cos(k + 0.1) * 15, Math.sin(k + 0.1) * 15]); fill('#ff9d1f'); } el(-4, 0, 12); fill('#ffb52e'); stroke('#ff8a14', 2); el(12, -25, 20, 5, 0.2); fill('rgba(255,255,255,.45)'); g.restore(); disc(); } stroke(edge, 3);
      if (!mono) { eye(29, -6, 6.6, { edge }); el(45, 6, 2.6, 3.4); fill('#8a3a10'); cheek(26, 7, 4.4); }
    },
    hatchet(a, t) {
      const [side, back, belly] = a.c, edge = mix(back, '#130a26', 0.6), skin = () => { g.beginPath(); g.moveTo(49, -8); g.bezierCurveTo(36, -30, 2, -30, -22, -14); g.lineTo(-50, -5); g.lineTo(-50, 4); g.quadraticCurveTo(-26, 8, -14, 24); g.bezierCurveTo(-4, 44, 24, 44, 34, 20); g.quadraticCurveTo(44, 6, 49, -8); g.closePath(); };
      tail('fork', 17, 5, a.f, null, edge, 3, t); topFin('tri', 17, a.f, null, edge, 3, t);
      skin(); fill(mono || shade(0, -28, 0, 40, back, side, belly)); if (!mono) { g.save(); skin(); g.clip(); el(8, -12, 22, 5); fill('rgba(255,255,255,.5)'); g.restore(); skin(); } stroke(edge, 3);
      if (!mono) { for (let i = 0; i < 6; i++) { const x = -12 + i * 8.4, y = [17, 27, 32, 32, 25, 15][i]; glow(x, y, 9, '#7df5ff', 0.8); el(x, y, 2.6); fill('#eaffff'); } eye(29, -9, 9.4, { edge, up: -0.2 }); g.beginPath(); g.moveTo(49, -6); g.quadraticCurveTo(44, 6, 37, 7); stroke(edge, 2.4); }
      g.save(); g.translate(8, 6); g.rotate(-0.5 + Math.sin(t * 6) * 0.3); curve([4, -4, -10, -6, -16, 2, -8, 8, 4, 4]); g.closePath(); fill(a.f); stroke(edge, 2.4); g.restore();
    },
    angel(a, t) {
      const [side, back, belly] = a.c, edge = mix(back, '#130a26', 0.6), v = Math.sin(t * 3) * 4;
      tail('fan', 17, 6, a.f, null, edge, 3, t);
      for (const s of [-1, 1]) { g.beginPath(); g.moveTo(12, 30 * s); g.quadraticCurveTo(-10, 54 * s, -46, 74 * s + v); g.quadraticCurveTo(-26, 44 * s, -30, 12 * s); g.closePath(); fill(a.f); stroke(edge, 3); }
      const skin = () => { g.beginPath(); g.moveTo(50, 2); g.quadraticCurveTo(32, -10, 24, -26); g.quadraticCurveTo(12, -42, -4, -38); g.quadraticCurveTo(-26, -30, -50, -6); g.lineTo(-50, 6); g.quadraticCurveTo(-26, 30, -4, 38); g.quadraticCurveTo(12, 42, 24, 26); g.quadraticCurveTo(34, 10, 50, 2); g.closePath(); };
      skin(); fill(mono || shade(0, -40, 0, 40, back, side, belly)); if (!mono) { g.save(); skin(); g.clip(); SKIN.rings(38, a.stripe, 3, 10, -28, 24); SKIN.shine(34); g.restore(); skin(); } stroke(edge, 3);
      curve([12, 34, 8, 54, -6, 66 + v]); stroke(edge, 4.4); stroke(a.f, 1.8);
      if (!mono) { eye(29, -4, 6.4, { edge }); smile(44, 7, 8, edge); cheek(24, 8, 4); }
      g.save(); g.translate(2, 8); g.rotate(0.2 + Math.sin(t * 6) * 0.25); curve([4, -4, -10, -7, -17, 3, -9, 9, 4, 5]); g.closePath(); fill(belly); stroke(edge, 2.4); g.restore();
    },
    angler(a, t) {
      const [side, back, belly] = a.c, h = 35, edge = mix(back, '#130a26', 0.6), k = 0.75 + 0.25 * Math.sin(t * 4);
      tail('fan', 20, 9, a.f, null, edge, 3, t); topFin('spiky', h * 0.8, a.f, null, edge, 3, t);
      const skin = () => { g.beginPath(); g.moveTo(42, -13); g.bezierCurveTo(30, -36, -2, -40, -20, -26); g.quadraticCurveTo(-34, -14, -50, -9); g.lineTo(-50, 9); g.quadraticCurveTo(-34, 18, -20, 29); g.bezierCurveTo(4, 44, 40, 40, 51, 18); g.quadraticCurveTo(44, 10, 22, 3); g.quadraticCurveTo(38, -2, 42, -13); g.closePath(); };
      curve([14, -32, 18, -66, 44, -62, 60, -60, 60, -46]); stroke(edge, 6); stroke(back, 2.6);
      if (!mono) glow(60, -40, 44 * k, '#fff27a', 0.85); el(60, -39, 8); fill('#fffbd0'); stroke('#b8940f', 2.4);
      skin(); fill(mono || shade(0, -36, 0, 40, back, side, belly)); if (!mono) { g.save(); skin(); g.clip(); SKIN.spots(30, fade(back, 0.7), 12, 3, 0.6); SKIN.shine(h); g.restore(); path([42, -13, 22, 3, 51, 18, 47, 4]); fill('#3a0d24'); skin(); } stroke(edge, 3);
      if (mono) { path([42, -13, 22, 3, 51, 18]); fill('#000'); return; }
      for (const [x, y, d] of [[39, -9, 8], [34, -4, 7], [29, 0, 6]]) { path([x - 2.6, y - 2, x + 2.8, y - 4.4, x + 2, y + d]); fill('#fff'); stroke(INK, 1); } for (const [x, y, d] of [[47, 15, 9], [40, 12, 8], [33, 8, 6]]) { path([x - 3, y - 1.4, x + 3, y + 1.4, x + 0.6, y - d]); fill('#fff'); stroke(INK, 1); }
      eye(16, -14, 7.4, { edge, brow: 1 }); g.save(); g.translate(-4, 12); g.rotate(0.2 + Math.sin(t * 5) * 0.3); curve([4, -5, -12, -8, -20, 3, -11, 12, 4, 6]); g.closePath(); fill(a.f); stroke(edge, 2.4); g.restore();
    },
    crystal(a, t) {
      const e = '#3a6fb0', T = [[-46, 0, -76, -24, -62, -2], [-46, 0, -62, -2, -78, 20]]; if (!mono) glow(0, 0, 66, '#9fe8ff', 0.35);
      g.save(); g.translate(-46, 0); g.scale(0.88 + 0.12 * Math.cos(t * 7), 1); g.translate(46, 0); T.forEach((p, i) => { path(p); fill(i ? '#a9d8ff' : '#dff6ff'); stroke(e, 2.8); }); g.restore();
      path([-18, -18, -6, -42, 6, -24, 14, -36, 20, -18]); fill('#c4b6ff'); stroke(e, 2.8); path([-12, 16, -16, 34, 2, 20]); fill('#c4b6ff'); stroke(e, 2.8);
      const all = [52, 0, 30, -20, 0, -26, -28, -14, -48, -4, -48, 4, -26, 15, 2, 24, 32, 17];
      path(all); fill('#c9ecff'); SKIN.facets(0, mono ? [] : [['#ffffff', 30, -20, 0, -26, 10, -4], ['#a6d9ff', 0, -26, -28, -14, 10, -4], ['#e3d6ff', -28, -14, -48, -4, -48, 4, -14, 2], ['#8cc4f7', -28, -14, 10, -4, -14, 2], ['#b9f0ff', 10, -4, 2, 24, -26, 15, -14, 2], ['#7fb6ef', 10, -4, 2, 24, 32, 17], ['#d8f4ff', 52, 0, 30, -20, 10, -4, 32, 17]]);
      path(all); stroke(e, 3); if (mono) return; g.beginPath(); for (const p of [[30, -20, 10, -4, 2, 24], [0, -26, 10, -4, -14, 2, -28, -14], [-14, 2, -26, 15], [10, -4, 32, 17]]) { g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); } stroke('rgba(58,111,176,.35)', 1.4);
      eye(31, -3, 6.4, { edge: e }); smile(43, 6, 8, e); const s = (t * 0.7) % 1; spark(-14 + 40 * Math.sin(t), -12, 9 * Math.sin(s * Math.PI)); fill('#fff');
    },
    chilli(a, t) {
      const e = '#6e0f16', v = Math.sin(t * 8) * 4;
      curve([-42, -2, -58, -6, -62, -20 + v]); stroke(e, 9); stroke('#4f9a3a', 4.4);
      const skin = () => { g.beginPath(); g.moveTo(54, 14); g.bezierCurveTo(42, -6, 18, -23, -16, -23); g.bezierCurveTo(-38, -23, -46, -10, -45, 0); g.bezierCurveTo(-45, 15, -30, 24, -8, 21); g.bezierCurveTo(18, 18, 32, 14, 54, 14); g.closePath(); };
      curve([-20, 14, -30, 30, -20, 33, -8, 32, -4, 16]); g.closePath(); fill('#ff9a2a'); stroke(e, 2.8); curve([-26, -18, -24, -38, -10, -40, 2, -36, 8, -18]); g.closePath(); fill('#ff9a2a'); stroke(e, 2.8);
      skin(); fill(mono || shade(0, -24, 0, 22, '#ff5a3c', '#e8242c', '#b30f22')); if (!mono) { g.save(); skin(); g.clip(); el(2, -14, 26, 4.4, 0.24); fill('rgba(255,255,255,.55)'); g.restore(); skin(); } stroke(e, 3);
      path([-34, -20, -46, -26, -50, -10, -60, -4, -50, 4, -48, 16, -37, 12, -32, 18, -31, 4, -26, -4]); fill('#5fae3f'); stroke('#234d1c', 2.8);
      g.save(); g.translate(-6, 6); g.rotate(0.25 + Math.sin(t * 7) * 0.3); curve([4, -4, -10, -7, -16, 2, -9, 9, 4, 5]); g.closePath(); fill('#ff9a2a'); stroke(e, 2.4); g.restore();
      if (!mono) { eye(17, -5, 6.6, { edge: e, brow: 1 }); g.beginPath(); g.moveTo(43, 10); g.quadraticCurveTo(34, 12, 27, 8); stroke(e, 2.4); cheek(11, 7, 4); }
    },
  });

  // Extra pictures on a fish: hats, horns, whiskers.
  const EXTRA = {
    whiskers(a, t) { const e = mix(a.c[1], '#130a26', 0.6), v = Math.sin(t * 4) * 3; g.beginPath(); g.moveTo(46, 3); g.quadraticCurveTo(62, 2, 66, 14 + v); g.moveTo(43, 6); g.quadraticCurveTo(54, 14, 52, 24 - v); g.moveTo(44, -2); g.quadraticCurveTo(58, -12, 68, -7 - v); stroke(e, 2.8); },
    barbel(a, t) { g.beginPath(); g.moveTo(40, a.h * 0.55); g.quadraticCurveTo(40, a.h * 0.9 + 4, 45 + Math.sin(t * 4) * 2, a.h + 8); stroke(mix(a.c[1], '#130a26', 0.6), 2.8); },
    gills(a) { if (mono) return; g.beginPath(); for (const x of [10, 5, 0]) { g.moveTo(x + 2, -a.h * 0.32); g.quadraticCurveTo(x - 3, 0, x + 1, a.h * 0.34); } stroke(fade(INK, 0.45), 2); },
    snout(a) { const e = mix(a.c[1], '#130a26', 0.6); curve([34, -a.h * 0.62, 54, -a.h * 0.75, 74, -a.h * 0.42, 62, -a.h * 0.1, 46, -a.h * 0.08]); g.closePath(); fill(a.c[0]); stroke(e, 3); },
    sword() { curve([46, -4, 66, -5, 96, -3]); g.lineTo(46, 5); g.closePath(); fill('#33507e'); stroke('#141b3c', 2.6); },
    beak() { curve([42, -10, 56, -8, 55, 3, 52, 11, 40, 8, 45, 0, 42, -10]); fill('#ffe9a8'); stroke('#8a5a12', 2.6); if (!mono) { g.beginPath(); g.moveTo(43, 0); g.lineTo(54, 2); stroke('#8a5a12', 2); } },
    hat(a, t) {
      g.save(); g.translate(22, -a.h * 0.82); g.rotate(0.32); g.beginPath(); g.moveTo(-15, 2); g.bezierCurveTo(-14, -26, 14, -26, 15, 2); g.closePath(); fill('#e0483e'); stroke('#5b1420', 2.6); if (!mono) for (let i = -2; i < 3; i++) { path([i * 6, -12, i * 6 + 3, -9, i * 6, -6, i * 6 - 3, -9]); fill('#fff'); }
      g.beginPath(); g.moveTo(-17, 2); g.quadraticCurveTo(0, -5, 17, 2); g.lineTo(17, 8); g.quadraticCurveTo(0, 1, -17, 8); g.closePath(); fill('#fff4e2'); stroke('#5b1420', 2.6); el(Math.sin(t * 4) * 1.5, -23, 7); fill('#fff4e2'); stroke('#5b1420', 2.4); g.restore();
    },
    bow() { path([36, 13, 27, 7, 27, 20]); fill('#ff4f6e'); stroke('#5b1420', 2.2); path([36, 13, 45, 7, 45, 20]); fill('#ff4f6e'); stroke('#5b1420', 2.2); el(36, 13.4, 3.4); fill('#ff8a9e'); stroke('#5b1420', 2); },
    moss(a, t) {
      const h = a.h; soft([-40, -h * 0.45, -34, -h * 1.12, -20, -h * 1.02, -8, -h * 1.34, 6, -h * 1.1, 18, -h * 1.24, 24, -h * 0.72, 12, -h * 0.6, 2, -h * 0.78, -10, -h * 0.58, -22, -h * 0.76, -32, -h * 0.4]); fill('#5aa843'); stroke('#234d1c', 2.8);
      for (const [x, y, l] of [[-28, -h, 13], [-24, -h, 17], [10, -h * 1.1, 14]]) { curve([x, y, x + Math.sin(t * 3 + x) * 3, y - l * 0.6, x + Math.sin(t * 3 + x) * 5, y - l]); stroke('#234d1c', 4.6); stroke('#7ccb52', 2); }
      for (const [x, y, c] of [[-6, -h * 1.36, '#ff8fc0'], [15, -h * 1.26, '#fff']]) { for (let i = 0; i < 5; i++) { const k = i / 5 * TAU; el(x + Math.cos(k) * 4, y - 4 + Math.sin(k) * 4, 3); fill(c); } el(x, y - 4, 2.6); fill('#ffc21a'); }
    },
    ice(a) { const h = a.h, q = [[-34, 0.62], [-18, 0.9], [-2, 1], [12, 0.98]]; q.forEach(([x, k], i) => { path([x - 5, -h * k + 3, x + 5, -h * k + 2, x - 3, -h * k - [11, 17, 14, 10][i]]); fill('#eafaff'); stroke('#3f7fb4', 2.2); }); },
    drips(a) { const h = a.h; for (const [x, l] of [[-24, 10], [-12, 15], [0, 11], [12, 14], [22, 8]]) { path([x - 3.6, h * 0.8, x + 3.6, h * 0.8, x, h * 0.8 + l]); fill('#eafaff'); stroke('#3f7fb4', 1.9); } },
    icenose() { path([45, -5, 84, 1, 45, 6]); fill('#eafaff'); stroke('#3f7fb4', 2.4); },
    bulb(a, t) { const k = 0.7 + 0.3 * Math.sin(t * 3.4); if (!mono) glow(-50, 0, 46 * k + 8, '#ffe95a', 0.85); el(-50, 0, 15, 12); fill(mono || shade(-64, 0, -36, 0, '#fffbd0', '#ffe13a', '#8a7a1a')); stroke('#4d4310', 2.8); },
    flywings(a, t) { for (const s of [1, 0.72]) { g.save(); g.translate(2 - (1 - s) * 20, -a.h * 0.5); g.rotate(-0.55 + Math.sin(t * 16 + s * 3) * 0.3); el(-14, -13 * s, 7 * s, 18 * s, -0.4); fill(mono || 'rgba(225,250,255,.75)'); stroke('#4d6a7a', 2); g.restore(); } },
    wingup(a, t) { g.save(); g.translate(0, -4); g.scale(1, -1); g.rotate(-0.12); EXTRA.wings(a, t + 0.5); g.restore(); },
    wings(a, t) {
      const f = 0.74 + 0.26 * Math.sin(t * 5), e = mix(a.c[1], '#130a26', 0.6); g.save(); g.translate(14, 3); g.scale(1, f);
      g.beginPath(); g.moveTo(6, -3); g.quadraticCurveTo(-10, 34, -52, 56); g.quadraticCurveTo(-46, 44, -52, 38); g.quadraticCurveTo(-40, 34, -44, 24); g.quadraticCurveTo(-30, 20, -10, -4); g.closePath(); fill(mono || shade(0, 0, -44, 46, a.f, a.f2 || a.f)); stroke(e, 2.8);
      if (!mono) { g.beginPath(); for (const [x, y] of [[-48, 52], [-45, 37], [-37, 24]]) { g.moveTo(2, 0); g.lineTo(x, y); } stroke(fade(INK, 0.25), 1.6); } g.restore();
    },
    butterfly(a, t) {
      const f = 0.55 + 0.45 * Math.abs(Math.sin(t * 4)), e = '#5a2368'; g.save(); g.translate(-2, -a.h * 0.35); g.scale(1, f);
      curve([-2, 2, -30, -8, -52, -26, -60, -44, -38, -46, -16, -42, -2, 2]); g.closePath(); fill('#7fd4ff'); stroke(e, 3);
      curve([4, 2, -14, -30, -22, -64, -4, -74, 18, -68, 34, -56, 26, -30, 20, -10, 4, 2]); g.closePath(); fill(mono || shade(0, 0, 0, -72, '#ff8ed0', '#ffce4a')); stroke(e, 3);
      if (!mono) { el(8, -52, 9); fill('#fff'); el(8, -52, 5); fill('#7a3cc8'); el(6, -30, 5); fill('#fff'); el(-36, -34, 5); fill('#fff'); g.beginPath(); g.moveTo(4, 0); g.lineTo(-14, -62); g.moveTo(4, 0); g.lineTo(26, -56); stroke(fade(INK, 0.2), 1.6); } g.restore();
    },
    feelers(a, t) { const e = '#5a2368', v = Math.sin(t * 4) * 2; for (const x of [32, 40]) { curve([x, -a.h * 0.7, x + 2, -a.h - 12, x + 8 + v, -a.h - 17]); stroke(e, 2.4); el(x + 8 + v, -a.h - 18, 2.8); fill('#ff8ed0'); stroke(e, 1.6); } },
    legs(a, t) { const e = mix(a.c[1], '#130a26', 0.6), v = Math.sin(t * 6) * 4; for (const [x, s] of [[18, 1], [-18, -1]]) { tube([[x, a.h * 0.7, 6], [x + 4 * s + v * s * 0.4, a.h + 10, 4.6], [x + 12 * s + v, a.h + 15, 3.4]]); fill(a.c[0]); stroke(e, 2.6); for (const k of [-0.5, 0.1, 0.7]) { el(x + 14 * s + v + Math.cos(k) * 5 * s, a.h + 16 + Math.sin(k) * 5, 2.8); fill(a.c[0]); stroke(e, 1.8); } } },
    topeyes(a) { const e = mix(a.c[1], '#130a26', 0.6); for (const x of [18, 33]) { el(x, -a.h * 0.86, 9.4); fill(a.c[0]); stroke(e, 2.6); eye(x + 0.6, -a.h * 0.9, 6.6, { edge: e, look: 0.22 }); } if (mono) return; g.beginPath(); g.moveTo(49, 0); g.quadraticCurveTo(34, a.h * 0.62, 15, a.h * 0.02); stroke(e, 2.6); cheek(16, a.h * 0.28, 4); },
    scutes(a) { const h = a.h, e = mix(a.c[1], '#130a26', 0.6); for (let i = 0; i < 8; i++) { const x = -40 + i * 8.4, y = -h * (0.42 + 0.52 * Math.sin(clamp((x + 46) / 60, 0, 1) * Math.PI / 2)); path([x - 4.4, y + 3, x - 1, y - 7, x + 4.4, y + 2]); fill(a.f); stroke(e, 2); } },
    jaws(a) { const h = a.h, e = mix(a.c[1], '#130a26', 0.6); curve([34, -h * 0.5, 54, -h * 0.5, 78, -h * 0.3, 84, 0, 78, h * 0.1, 56, h * 0.22, 34, h * 0.3]); g.closePath(); fill(a.c[0]); stroke(e, 3); if (mono) return; g.beginPath(); g.moveTo(80, -1); g.lineTo(32, 2); stroke(e, 2.2); for (let i = 0; i < 6; i++) fang(74 - i * 7, 0, 4, 5); el(74, -h * 0.26, 1.6); fill(e); },
    maw(a) { if (mono) return; const e = mix(a.c[1], '#130a26', 0.6); g.beginPath(); g.moveTo(50, -5); g.quadraticCurveTo(36, -1, 22, -3); g.quadraticCurveTo(32, 14, 52, 13); g.quadraticCurveTo(44, 4, 50, -5); g.closePath(); fill('#3a0d24'); stroke(e, 2.6); for (const [x, y, d] of [[47, -4, 13], [40, -2.4, 9], [33, -2, 7]]) { path([x - 2, y, x + 2, y, x, y + d]); fill('#fff'); stroke(INK, 0.8); } for (const [x, y, d] of [[49, 12, 12], [42, 11, 9], [35, 7, 6]]) { path([x - 2, y, x + 2, y, x + 0.6, y - d]); fill('#fff'); stroke(INK, 0.8); } },
    lamp(a, t) { const y = -a.h - 14; curve([12, -a.h * 0.8, 14, y - 10, 34, y - 6, 46, y - 2, 48, y + 6]); stroke(mix(a.c[1], '#130a26', 0.6), 4.6); stroke(a.c[1], 2); glow(48, y + 9, 18 + 5 * Math.sin(t * 5), '#7df5ff', 0.9); el(48, y + 9, 5); fill('#eaffff'); },
    crest(a, t) { const h = a.h; for (const [x, k, c] of [[4, -0.7, '#ff5a1f'], [12, -0.35, '#ffb81f'], [20, 0, '#ff5a1f']]) { g.save(); g.translate(x, -h * 0.8); g.rotate(k + Math.sin(t * 4 + x) * 0.08); curve([-4, 4, -10, -14, -2, -26, 6, -14, 5, 4]); g.closePath(); fill(c); stroke('#7a1a10', 2.4); g.restore(); } },
    fanfin(a, t) { const e = mix(a.c[1], '#130a26', 0.6); for (const [x0, y0, from, n, l] of [[-4, -a.h * 0.7, -2.5, 8, 34], [6, a.h * 0.4, 1.1, 6, 32]]) for (let i = 0; i < n; i++) { const k = from + i * 0.24 + Math.sin(t * 3 + i) * 0.03, x = x0 + i * 4 * (y0 < 0 ? 1 : -0.6), q = l * (0.75 + 0.25 * Math.sin((i + 1) / (n + 1) * Math.PI)); path([x - 3, y0, x + Math.cos(k) * q, y0 + Math.sin(k) * q, x + 3, y0]); fill(i % 2 ? '#fff1dc' : a.f); stroke(e, 2); } },
    crater(a, t) { const r = a.r || 36; curve([-17, -r * 0.86, -10, -r - 11, -9, -r - 12, 0, -r - 7, 9, -r - 12, 10, -r - 11, 17, -r * 0.86]); g.closePath(); fill('#5a3a44'); stroke('#22101c', 2.8); if (mono) return; el(0, -r - 10, 9, 3.6); fill('#ff8a1f'); for (let i = 0; i < 3; i++) { const k = (t * 0.5 + i / 3) % 1; el(Math.sin(k * 5 + i) * 6, -r - 14 - k * 26, 3 + k * 6); fill('rgba(120,96,108,' + (0.65 * (1 - k)).toFixed(2) + ')'); } },
    stalk(a) { const r = a.r || 36; tube([[0, -r + 3, 7], [1, -r - 8, 5], [8, -r - 16, 4.4]]); fill('#5f9a3a'); stroke('#234d1c', 2.8); curve([2, -r - 2, 20, -r - 16, 30, -r - 4, 20, -r + 4, 4, -r]); g.closePath(); fill('#7cc04a'); stroke('#234d1c', 2.6); },
    lantern(a) { if (mono) return; const r = a.r || 36; for (const x of [2, r * 0.58]) { path([x - 8, -r * 0.02, x, -r * 0.42, x + 8, -r * 0.02]); fill('#4a1a06'); el(x + 2, -r * 0.12, 2.6); fill('#ffe13a'); } g.beginPath(); g.moveTo(-10, r * 0.2); g.lineTo(-2, r * 0.32); g.lineTo(5, r * 0.22); g.lineTo(12, r * 0.36); g.lineTo(20, r * 0.22); g.lineTo(27, r * 0.32); g.lineTo(34, r * 0.18); g.quadraticCurveTo(14, r * 0.78, -10, r * 0.2); g.closePath(); fill('#4a1a06'); },
    petals(a, t) { if (!mono) for (let i = 0; i < 4; i++) { const k = (t * 0.25 + i * 0.27) % 1; g.save(); g.globalAlpha *= Math.sin(k * Math.PI); g.translate(20 - k * 110 + i * 9, -28 + ((i * 37) % 60) + Math.sin(t * 2 + i) * 5); g.rotate(t + i); el(0, 0, 5.4, 3); fill('#ffb3d1'); g.restore(); } },
    flakes(a, t) { if (!mono) for (let i = 0; i < 4; i++) { const k = (t * 0.22 + i * 0.27) % 1; g.save(); g.globalAlpha *= Math.sin(k * Math.PI); flake(20 - k * 110 + i * 9, -30 + ((i * 37) % 64) + Math.sin(t * 2 + i) * 4, 5); stroke('#fff', 1.6); g.restore(); } },
    zaps(a, t) { if (mono || Math.sin(t * 7) < 0.1) return; dice = 1 + Math.floor(t * 9) * 97; for (let i = 0; i < 3; i++) { let x = 20 - i * 42 + rnd(-8, 8), y = -20; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += rnd(-9, 9); y -= 6; g.lineTo(x, y); } stroke('rgba(255,240,90,.5)', 5); stroke('#fffbd0', 2); } },
    // The heads of the dragon and of the sea serpent, at the front end of their long bodies (ART.eel).
    dragonhead(a, t) {
      const e = '#0f4a44';
      for (const s of [-1, 1]) { curve([-6 + s * 5, -13, -14 + s * 5, -26, -22 + s * 6, -29]); stroke(e, 7); stroke('#ffe2a0', 3.4); }
      curve([-16, -10, -6, -19, 8, -15, 16, -10, 27, -6, 34, 3, 24, 10, 8, 17, -10, 13]); g.closePath(); fill(mono || shade(0, -16, 0, 14, '#3fd0b0', '#22a68d')); stroke(e, 3); if (mono) return;
      curve([8, 13, 22, 12, 29, 5, 18, 9, 4, 8]); g.closePath(); fill('#c9f5d2'); eye(4, -5, 6.6, { edge: e }); el(26, -2, 1.7); fill(e); smile(18, 6, 14, e, 0.35); cheek(2, 7, 3.6);
      for (let i = 0; i < 2; i++) { const k = (t * 0.7 + i / 2) % 1; el(32 + k * 24, -4 - k * 12, 2.4 + k * 6); fill('rgba(235,235,245,' + (0.7 * (1 - k)).toFixed(2) + ')'); }
    },
    dragonwings(a, t) {
      const f = Math.sin(t * 7), e = '#7a2a10'; for (const [x, s] of [[-26, 0.86], [-14, 1]]) { g.save(); g.translate(x, -8); g.scale(s, s * (0.75 + 0.35 * f)); path([4, 4, -6, -40, -20, -28, -30, -34, -34, -18, -46, -16, -36, 0]); fill(s < 1 ? '#e2701c' : '#ff9a3c'); stroke(e, 2.8); if (!mono) { g.beginPath(); for (const [q, r] of [[-20, -28], [-34, -18]]) { g.moveTo(4, 4); g.lineTo(q, r); } stroke('rgba(122,42,16,.45)', 2); } g.restore(); }
      for (let i = 0; i < 5; i++) { const x = 22 - i * 5 - i * i * 0.2, y = -14 - i; if (i < 2) { path([x - 5, y + 5, x - 2, y - 6, x + 4, y + 5]); fill('#ffe2a0'); stroke('#0f4a44', 2); } }
    },
    serpenthead(a, t) {
      const e = '#123a4c', v = Math.sin(t * 3) * 0.1;
      g.save(); g.rotate(v); curve([-8, -10, -26, -34, -34, -26, -26, -20, -36, -14, -28, -8, -38, 0, -28, 4, -32, 14, -16, 14]); g.closePath(); fill(mono || shade(-36, 0, 0, 0, '#ff8fb8', '#9a4be0')); stroke(e, 3); g.restore();
      for (const x of [-4, 6]) { curve([x, -14, x - 4, -28, x - 12, -34]); stroke(e, 7.4); stroke('#ffe9a8', 3.6); }
      curve([-16, -8, -10, -20, 6, -18, 20, -14, 34, -6, 42, 2, 32, 11, 12, 19, -12, 15]); g.closePath(); fill(mono || shade(0, -18, 0, 16, '#46c2b0', '#1f8f94')); stroke(e, 3); if (mono) return;
      curve([12, 16, 30, 13, 37, 5, 20, 9, 4, 9]); g.closePath(); fill('#f4eeb0'); eye(5, -6, 7.4, { edge: e }); el(33, -2, 2); fill(e); smile(22, 7, 18, e, 0.3); cheek(3, 8, 4); fang(30, 6.6, 4, 5); curve([14, 17, 16, 28, 10 + v * 30, 34]); stroke(e, 4); stroke('#ff8fb8', 1.8);
    },
  };

  /* The giants, the fish of the three tiers above legendary. They are painted bigger than the others, so they have more to look at. */
  const RAINBOW = ['#ff5c6e', '#ff9f2e', '#ffe14a', '#5fd66a', '#4fb4ff', '#a56bf0'];
  Object.assign(ART, {
    // Pine Lake: a fish with the head of a moose.
    moose(a, t) {
      const e = '#33200f', nod = Math.sin(t * 2.2) * 0.04, antler = (x, y, s) => {
        g.save(); g.translate(x, y); g.scale(s, 1); g.rotate(0.06);
        const p = [-4, 3, 0, -9, 4, -17, 1, -30, 6, -41, 11, -31, 15, -32, 19, -46, 24, -33, 28, -32, 34, -42, 36, -28, 45, -32, 40, -19, 47, -15, 36, -10, 24, -8, 12, -7, 6, 4];
        path(p); fill(mono || shade(0, -44, 0, 2, '#ffeec4', '#e2bd7c')); stroke(e, 2.8); if (!mono) { g.beginPath(); for (const [x1, y1, x2, y2] of [[10, -15, 7, -32], [15, -16, 19, -36], [21, -15, 32, -34], [24, -13, 40, -22]]) { g.moveTo(x1, y1); g.lineTo(x2, y2); } stroke('rgba(120,78,30,.38)', 1.8); }
        g.restore();
      };
      tail('fan', 25, 7, '#d99a52', '#8f5a2c', e, 2.8, t);
      for (const [x, s] of [[-22, 1], [4, 1.1]]) { curve([x - 8, 14, x - 14, 24 + 6 * s, x - 9, 24 + 10 * s, x + 6, 24 + 8 * s, x + 12, 14]); fill('#d99a52'); stroke(e, 2.8); }
      body(25, 1, 4, 0.7, 7); fill(mono || shade(0, -25, 0, 25, '#5b3820', [0.4, '#8f5f36'], [0.68, '#8f5f36'], [0.95, '#e2c391'])); stroke(e, 2.8);
      soft([-42, -5, -37, -16, -28, -23, -20, -34, -10, -31, -2, -38, 8, -31, 14, -22, 4, -13, -8, -19, -20, -13, -32, -9]); fill('#46290f'); stroke(e, 2.6);
      g.save(); g.translate(20, -8); g.rotate(nod); g.translate(-20, 8);
      antler(13, -21, -0.92); antler(27, -23, 0.92);
      for (const [x, s] of [[9, -1], [33, 1]]) { g.save(); g.translate(x, -20); g.rotate(s * (0.9 + Math.sin(t * 5 + s) * 0.08)); el(0, -7, 4.6, 9); fill('#8f5f36'); stroke(e, 2.4); g.restore(); }
      curve([27, 13, 24, 24, 29 + nod * 30, 32, 36, 26, 38, 13]); g.closePath(); fill('#5b3820'); stroke(e, 2.4); // The skin that hangs from its chin.
      const head = () => { g.beginPath(); g.moveTo(6, -14); g.bezierCurveTo(8, -30, 30, -31, 38, -19); g.bezierCurveTo(46, -12, 64, -14, 70, -3); g.bezierCurveTo(75, 8, 68, 18, 57, 16); g.bezierCurveTo(48, 14, 44, 18, 34, 18); g.bezierCurveTo(18, 19, 5, 8, 6, -14); g.closePath(); };
      head(); fill(mono || shade(0, -28, 0, 18, '#7a4c28', '#a8733f')); if (!mono) { g.save(); head(); g.clip(); el(64, 4, 17, 15); fill('#c49260'); el(66, -8, 9, 3.4, 0.3); fill('rgba(255,255,255,.28)'); g.restore(); head(); } stroke(e, 2.8);
      if (!mono) { eye(29, -9, 6.6, { edge: e }); el(63, -1, 2.4, 3.6, 0.3); fill(e); el(70, 1, 1.6, 2.8, 0.2); fill(e); g.beginPath(); g.moveTo(68, 11); g.quadraticCurveTo(56, 14, 47, 8); stroke(e, 2.4); cheek(37, 4, 4.6); }
      g.restore();
      g.save(); g.translate(-3, 7); g.rotate(0.3 + Math.sin(t * 5) * 0.22); curve([5, -5, -10, -9, -22, 2, -16, 13, -3, 9]); g.closePath(); fill('#d99a52'); stroke(e, 2.6); g.restore();
    },
    // Frost Lake: a woolly one with tusks.
    mammoth(a, t) {
      const e = '#33180e', v = Math.sin(t * 2.4), fur = (x, y, rx, ry, n, d, k = 0) => { g.beginPath(); for (let i = 0; i <= n * 2; i++) { const an = i / n * Math.PI + k, q = i % 2 ? 1 : 1 + d; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(an) * rx * q, y + Math.sin(an) * ry * q); } g.closePath(); };
      const tusk = (dy, c) => { tube([[32, 12 + dy, 5], [44, 26 + dy, 4.8], [60, 32 + dy, 4], [75, 26 + dy, 2.8], [83, 13 + dy, 0.8]]); fill(c); stroke(e, 2.6); };
      g.save(); g.translate(2, 0); tail('fan', 27, 10, '#c9743a', '#8a4424', e, 2.8, t); g.restore();
      for (const x of [-22, 6]) { g.save(); g.translate(x, 24); g.rotate(0.35 + Math.sin(t * 4 + x) * 0.2); curve([10, -6, 6, 14, -4, 20, -18, 20, -16, 8, -12, -4, -8, -8]); g.closePath(); fill('#8a4424'); stroke(e, 2.6); if (!mono) for (const q of [-15, -10, -5]) { el(q, 14.6, 2.4, 3); fill('#fff3d2'); } g.restore(); }
      g.save(); g.translate(8, -5); tusk(0, '#e8d3a0'); g.restore();
      fur(-6, 0, 43, 31, 17, 0.12); fill(mono || shade(0, -34, 0, 34, '#7a3a1e', '#b0643a', '#8a4424')); stroke(e, 2.8);
      if (!mono) { g.beginPath(); for (const [x, y] of [[-34, -8], [-24, 4], [-12, -14], [-16, 14], [-32, 12], [-2, 20], [-22, -20]]) { g.moveTo(x, y); g.quadraticCurveTo(x - 1, y + 5, x - 5, y + 8); g.moveTo(x + 5, y - 1); g.quadraticCurveTo(x + 4, y + 4, x, y + 7); } stroke('rgba(60,24,10,.35)', 2); }
      soft([-40, -17, -34, -33, -20, -38, -8, -35, 0, -30, -8, -25, -16, -28, -26, -23, -34, -20]); fill('#ffffff'); stroke('#7fa6cc', 2.2); // Snow on its back.
      // The trunk swings.
      tube([[38, 0, 11], [54, 5, 8.6], [67, 3, 7.2], [76 + v, -8, 6.2], [79 + v * 2, -20, 5.4], [74 + v * 3, -30, 5], [65 + v * 3, -33, 4.4]]); fill('#b0643a'); stroke(e, 2.8); if (!mono) { g.beginPath(); for (const [x, y, x2, y2] of [[53, 12, 55, -2], [62, 10, 62, -3], [72, 2, 65, -6], [81 + v, -8, 71 + v, -11]]) { g.moveTo(x, y); g.lineTo(x2, y2); } stroke('rgba(60,24,10,.4)', 2); }
      fur(24, -12, 25, 27, 15, 0.1, 0.1); fill(mono || shade(0, -40, 0, 14, '#8a4424', '#c47844')); stroke(e, 2.8);
      soft([6, -31, 4, -45, 14, -50, 22, -47, 30, -52, 42, -46, 47, -36, 42, -25, 37, -34, 31, -26, 25, -35, 18, -27, 13, -34]); fill('#7a3a1e'); stroke(e, 2.6); // Its hair.
      g.save(); g.translate(8, -14); g.rotate(0.12 + v * 0.08); soft([4, -12, -12, -13, -20, 2, -13, 19, -2, 14, 5, 4]); fill('#9a4e2a'); stroke(e, 2.6); if (!mono) { soft([0, -6, -9, -6, -13, 3, -9, 12, -2, 8]); fill('#e8a07c'); } g.restore();
      tusk(1, '#fff6dc');
      if (!mono) { eye(33, -13, 6.4, { edge: e }); cheek(26, 0, 4.6); g.beginPath(); g.moveTo(24, -24); g.quadraticCurveTo(31, -28, 38, -24); stroke(e, 3); }
    },
    // Misty Marsh: a turtle that carries an island.
    turtle(a, t) {
      const e = '#1f3a1c', v = Math.sin(t * 2.6), flip = (x, y, s, k) => { g.save(); g.translate(x, y); g.rotate(k); g.scale(s, s); curve([8, -6, -2, 14, -22, 30, -34, 30, -28, 18, -22, 4, -10, -8]); g.closePath(); fill(mono || shade(0, 0, -20, 30, '#9ac85a', '#5f9440')); stroke(e, 2.8); if (!mono) for (const [px, py, r] of [[-14, 8, 3], [-20, 16, 2.6], [-8, 2, 2.4]]) { el(px, py, r); fill('rgba(46,92,34,.4)'); } g.restore(); };
      path([-46, 10, -64, 4 + v * 2, -48, 17]); fill('#7fb04c'); stroke(e, 2.6);
      flip(-24, 14, 0.72, 0.1 - v * 0.22); g.save(); g.globalAlpha *= 1; flip(26, 12, 0.9, -0.35 + v * 0.3); g.restore();
      // The neck and the head.
      tube([[30, 8, 9], [46, 4, 8.6], [57, -5, 9]]); fill(mono || '#8fbf52'); stroke(e, 2.8);
      soft([50, 2, 60, 6, 72, 4, 73, 12, 65, 22, 60, 13, 55, 18, 50, 10]); fill('#5aa843'); stroke(e, 2.4); // A beard of moss.
      const head = () => soft([46, -8, 48, -20, 60, -23, 72, -17, 80, -6, 74, 4, 60, 6, 49, 3]);
      head(); fill(mono || shade(0, -22, 0, 6, '#a8d468', '#7fb04c')); stroke(e, 2.8);
      if (!mono) { eye(62, -9, 6, { edge: e, lid: 0.36, skin: '#a8d468' }); g.beginPath(); g.moveTo(79, -3); g.quadraticCurveTo(70, 2, 62, 0); stroke(e, 2.2); el(76, -9, 1.3); fill(e); cheek(55, -1, 3.8); g.beginPath(); g.moveTo(55, -18); g.quadraticCurveTo(62, -22, 69, -17); stroke('#e9f2da', 4); }
      // The shell, with the island on top of it.
      el(-6, 13, 45, 12); fill('#e6d59a'); stroke(e, 2.8);
      const shell = () => { g.beginPath(); g.moveTo(-52, 11); g.bezierCurveTo(-50, -34, 38, -34, 40, 11); g.quadraticCurveTo(-6, 21, -52, 11); g.closePath(); };
      shell(); fill(mono || shade(0, -24, 0, 16, '#7a8a3c', '#54632a')); if (!mono) { g.save(); shell(); g.clip(); for (const [x, y] of [[-34, 2], [-6, 2], [22, 2], [-20, 14], [8, 14], [-48, 14], [36, 14]]) { path([x - 13, y, x - 7, y - 10, x + 7, y - 10, x + 13, y, x + 7, y + 10, x - 7, y + 10]); fill('rgba(190,196,90,.3)'); stroke('rgba(38,54,20,.55)', 2.2); } g.restore(); shell(); } stroke(e, 2.8);
      soft([-46, -8, -48, -16, -38, -26, -24, -31, -6, -33, 12, -31, 26, -25, 36, -14, 33, -7, 26, -13, 16, -9, 6, -16, -6, -10, -18, -16, -28, -9, -38, -12]); fill(mono || shade(0, -34, 0, -6, '#86d85a', '#4f9e3e')); stroke(e, 2.6);
      const pine = (x, y, h) => { path([x - 2, y, x - 2, y - h * 0.3, x + 2, y - h * 0.3, x + 2, y]); fill('#6b4526'); stroke(e, 2); for (let i = 0; i < 3; i++) { const b = y - h * (0.2 + i * 0.24), q = h * (0.3 - i * 0.06); path([x - q, b, x, b - h * 0.4, x + q, b]); fill(i % 2 ? '#3f9a58' : '#2f8048'); stroke(e, 2.2); } };
      pine(-28, -27, 32); pine(20, -27, 25);
      path([-15, -29, -15, -43, 5, -43, 5, -29]); fill('#c98a52'); stroke(e, 2.4); path([-20, -42, -5, -56, 10, -42]); fill('#d8483e'); stroke(e, 2.4); path([-8, -29, -8, -38, -2, -38, -2, -29]); fill('#4a2a1a'); if (!mono) { g.fillStyle = '#ffe58a'; g.fillRect(-13, -39.4, 4, 4.6); g.fillRect(-0.4, -39.4, 4, 4.6); for (let i = 0; i < 3; i++) { const k = (t * 0.4 + i / 3) % 1; el(2 + Math.sin(k * 5 + i) * 3 - k * 8, -54 - k * 22, 2.4 + k * 4); fill('rgba(255,255,255,' + (0.75 * (1 - k)).toFixed(2) + ')'); } }
      flip(10, 17, 1, -0.25 - v * 0.3);
    },
    // Coral Bay: a pirate with eight arms.
    captain(a, t) {
      const side = '#9a62e8', back = '#6a37b8', e = '#2a1250', arm = (p, c) => { tube(p); fill(mono || c); stroke(e, 2.8); }, w = (i, k = 1) => Math.sin(t * 2.6 + i) * 4 * k;
      // The arms behind, then the ones in front. One has a hook, one holds a sword.
      arm([[-10, 12, 9], [-32, 16, 7.4], [-50, 8 + w(0), 5.8], [-64, -6 + w(0), 4.6], [-60, -20 + w(0), 3.6]], back);
      if (!mono) stroke(e, 2.8); g.save(); g.translate(-59, -23 + w(0)); g.beginPath(); g.arc(1, -10, 8, 1.2, 4.9); stroke(e, 7); stroke('#ffd23f', 3.4); path([-6, 0, 6, 0, 5, 7, -5, 7]); fill('#8a5a34'); stroke(e, 2.2); g.restore();
      arm([[-14, 14, 9], [-30, 28, 7.4], [-48, 32 + w(1), 5.6], [-64, 26 + w(2), 3.6], [-70, 17 + w(2), 1.8]], back); arm([[24, 14, 9], [38, 28, 7], [54, 34 + w(3), 5], [68, 27 + w(3), 2.6]], back);
      g.save(); g.translate(62, -4 + w(4, 0.7)); g.rotate(0.12 + Math.sin(t * 2.6 + 4) * 0.12); curve([-2, -4, 20, -22, 24, -50, 34, -26, 8, 4]); g.closePath(); fill(mono || shade(0, 0, 26, -40, '#aebfd6', '#ffffff')); stroke(e, 2.6); path([-8, -7, -3, -12, 13, 5, 7, 9]); fill('#ffd23f'); stroke(e, 2.4); g.restore();
      arm([[24, 8, 9], [42, 15, 7.4], [57, 12 + w(4, 0.5), 6], [62, 0 + w(4, 0.7), 5.4]], side);
      arm([[-8, 18, 9], [-16, 36, 7.2], [-32, 46 + w(5), 5], [-46, 42 + w(5), 2.6]], side); arm([[6, 20, 9], [6, 38, 7.2], [16, 50 + w(6), 5], [30, 48 + w(6), 2.6]], side); arm([[16, 18, 8], [26, 34, 6.4], [40, 44 + w(7), 4.4], [50, 40 + w(7), 2.2]], side);
      if (!mono) for (const [x, y, r] of [[-17, 38, 2.2], [-26, 44, 1.9], [8, 41, 2.2], [15, 49, 1.9], [27, 37, 2], [35, 42, 1.7]]) { el(x, y, r); fill('#e3caff'); }
      const head = () => { g.beginPath(); g.moveTo(-24, 16); g.bezierCurveTo(-46, -6, -36, -48, 4, -48); g.bezierCurveTo(44, -48, 50, -6, 33, 14); g.quadraticCurveTo(4, 30, -24, 16); g.closePath(); };
      head(); fill(mono || shade(0, -48, 0, 24, '#b98aff', side, back)); if (!mono) { g.save(); head(); g.clip(); for (const [x, y, r] of [[-26, -14, 4], [-20, -4, 3], [-28, 0, 2.4]]) { el(x, y, r); fill('rgba(74,32,140,.4)'); } g.restore(); head(); } stroke(e, 2.8);
      // The hat.
      soft([-34, -26, -42, -36, -30, -44, -18, -58, 6, -68, 30, -60, 40, -46, 52, -42, 46, -29, 26, -33, 4, -37, -18, -32]); fill('#2a2438'); stroke(e, 2.8); if (!mono) { curve([-35, -30, -16, -38, 4, -42, 28, -38, 47, -34]); stroke('#ffd23f', 3.4); el(6, -52, 7.4, 6.6); fill('#fff'); rr(1.6, -48, 8.8, 5.6, 1.6); fill('#fff'); for (const x of [3, 9]) { el(x, -52, 1.9, 2.3); fill('#2a2438'); } g.beginPath(); g.moveTo(-6, -43.6); g.lineTo(18, -57); g.moveTo(-6, -57); g.lineTo(18, -43.6); g.globalCompositeOperation = 'destination-over'; g.globalCompositeOperation = 'source-over'; }
      if (mono) return;
      eye(24, -13, 8, { edge: e, brow: 1 }); g.beginPath(); g.moveTo(-30, -25); g.lineTo(-4, -14); g.lineTo(12, -28); stroke('#1c1433', 3); soft([-11, -21, 6, -21, 6, -10, -3, -3, -11, -10]); fill('#1c1433'); stroke(e, 2);
      g.beginPath(); g.moveTo(-6, 5); g.quadraticCurveTo(12, 19, 31, 2); g.quadraticCurveTo(12, 11, -6, 5); g.closePath(); fill('#fff'); stroke(e, 2.4); path([12, 9.6, 17, 9, 17, 14, 12.6, 14.6]); fill('#ffd23f'); stroke(e, 1.4); cheek(-14, 2, 4.4); cheek(36, -2, 3.4);
    },
    // Ember Lake: a dinosaur with a tail of fire.
    rex(a, t) {
      const side = '#5f3d50', back = '#38212f', e = '#1a0c16', bite = 0.1 + 0.1 * Math.sin(t * 3);
      tail('fire', 26, 9, '#ff5a1f', '#ffe14a', e, 2.8, t);
      for (const [x, y, s, k] of [[-38, -9, 0.7, -0.5], [-26, -14, 0.9, -0.4], [-13, -18, 1.1, -0.3], [1, -24, 1.15, -0.2], [14, -32, 1, -0.12]]) { g.save(); g.translate(x, y); g.rotate(k + Math.sin(t * 6 + x) * 0.08); g.scale(s, s); curve([-7, 6, -12, -8, -3, -22, 8, -10, 7, 6]); g.closePath(); fill(mono || shade(0, -20, 0, 6, '#ffe14a', '#ff5a1f')); stroke(e, 2.6); g.restore(); }
      for (const [x, k] of [[-20, 0.2], [2, 0.35]]) { g.save(); g.translate(x, 14); g.rotate(k + Math.sin(t * 5 + x) * 0.2); curve([9, -4, 7, 15, -4, 24, -19, 26, -16, 12, -10, -2, -6, -6]); g.closePath(); fill(back); stroke(e, 2.6); if (!mono) for (const q of [-16, -10, -4]) { path([q - 2.4, 20, q + 2.4, 20, q - 1, 27]); fill('#fff3d2'); } g.restore(); }
      const trunk = () => { g.beginPath(); g.moveTo(34, 8); g.bezierCurveTo(24, 24, -6, 26, -50, 8); g.lineTo(-50, -7); g.bezierCurveTo(-26, -14, -8, -28, 16, -32); g.lineTo(34, 8); g.closePath(); };
      trunk(); fill(mono || shade(0, -28, 0, 22, back, side, '#b8705a')); if (!mono) { g.save(); trunk(); g.clip(); SKIN.cracks(24, '#ff8a2a'); g.restore(); trunk(); } stroke(e, 2.8);
      // The lower jaw opens and shuts.
      path([20, 0, 62, -10, 57, 8 + bite * 40, 30, 12]); fill('#5b1230'); if (!mono) { el(44, 6 + bite * 26, 13, 4, bite); fill('#e0607c'); }
      g.save(); g.translate(22, 0); g.rotate(bite); g.translate(-22, 0); curve([16, 0, 30, 3, 58, 3, 68, 4, 62, 13, 44, 20, 22, 15]); g.closePath(); fill(mono || shade(0, 0, 0, 18, side, '#b8705a')); stroke(e, 2.8); if (!mono) for (const x of [38, 46, 54, 61]) { path([x - 2.8, 3.4, x + 2.8, 3.4, x + 0.4, -4]); fill('#fff'); stroke(e, 1.2); } g.restore();
      const top = () => { g.beginPath(); g.moveTo(6, -14); g.bezierCurveTo(8, -38, 26, -44, 40, -40); g.bezierCurveTo(48, -38, 52, -32, 60, -30); g.bezierCurveTo(74, -28, 78, -18, 75, -8); g.quadraticCurveTo(52, -3, 32, 2); g.quadraticCurveTo(22, 6, 14, 3); g.quadraticCurveTo(6, -2, 6, -14); g.closePath(); };
      if (!mono) for (const [x, y, d] of [[70, -7, 9], [62, -5.4, 7], [54, -4, 8], [46, -2, 6.4], [39, -0.6, 5.4]]) { path([x - 3, y - 2, x + 3, y - 2.4, x, y + d]); fill('#fff'); stroke(e, 1.2); }
      top(); fill(mono || shade(0, -40, 0, 4, back, side)); if (!mono) { g.save(); top(); g.clip(); g.beginPath(); for (const p of [[16, -34, 22, -27, 18, -20, 24, -12], [66, -28, 62, -21, 67, -14]]) { g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); } stroke('rgba(255,138,42,.4)', 5); stroke('#ff9a2a', 1.8); g.restore(); top(); } stroke(e, 2.8);
      if (!mono) { eye(39, -26, 6.8, { edge: e, brow: 1, white: '#ffe13a' }); el(69, -23, 1.9, 2.6, 0.4); fill('#ff9a2a'); }
      // Such small arms.
      for (const [x, y, s] of [[22, 13, 0.9], [14, 16, 1]]) { g.save(); g.translate(x, y); g.rotate(Math.sin(t * 9 + x) * 0.3); g.scale(s, s); tube([[-3, -3, 4.4], [3, 6, 3.6], [11, 6, 3]]); fill(side); stroke(e, 2.4); for (const q of [-0.5, 0.4]) { path([12, 6 + q * 5 - 1.4, 12, 6 + q * 5 + 1.6, 17, 6 + q * 7]); fill('#fff3d2'); stroke(e, 1); } g.restore(); }
    },
    // The Deep: the biggest shark there ever was.
    megalodon(a, t) {
      const side = '#56749a', back = '#26395c', belly = '#f1f6fb', e = '#0f1a30', h = 27, open = 0.5 + 0.5 * Math.sin(t * 2.4);
      g.save(); g.translate(0, -2); tail('shark', 27, 6, '#3f5a80', '#26395c', e, 2.8, t); g.restore();
      curve([-16, -20, -12, -44, -14, -52, 8, -46, 18, -22]); g.closePath(); fill(mono || shade(0, -50, 0, -20, back, side)); stroke(e, 2.8); curve([-42, -9, -44, -18, -46, -21, -36, -18, -30, -11]); g.closePath(); fill(back); stroke(e, 2.6);
      curve([-34, 9, -40, 20, -42, 23, -30, 20, -24, 12]); g.closePath(); fill('#3f5a80'); stroke(e, 2.6);
      const jaw = 17 + open * 6, skin = () => { g.beginPath(); g.moveTo(-50, -6); g.bezierCurveTo(-30, -12, -20, -h, 8, -h - 1); g.bezierCurveTo(36, -h - 1, 56, -22, 64, -9); g.quadraticCurveTo(66, -5, 58, -4); g.quadraticCurveTo(38, -3, 26, 4); g.quadraticCurveTo(36, jaw - 6, 53, jaw - 2); g.quadraticCurveTo(56, jaw + 4, 46, jaw + 7); g.bezierCurveTo(26, 33, -10, 30, -50, 6); g.closePath(); };
      if (!mono) { path([60, -5, 26, 4, 34, jaw, 54, jaw - 1, 56, 6]); fill('#5b1230'); el(40, jaw - 4, 11, 4, 0.2); fill('#e0607c'); }
      skin(); fill(mono || shade(0, -h, 0, 30, back, [0.34, side], [0.5, side], [0.6, belly])); if (!mono) { g.save(); skin(); g.clip(); for (const [x, y, l] of [[-22, -12, 9], [-17, -10, 7], [16, -20, 8]]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + 5, y + l); stroke('rgba(214,228,244,.55)', 2); } el(0, -20, 34, 4, 0.05); fill('rgba(255,255,255,.24)'); g.restore(); skin(); } stroke(e, 2.8);
      if (!mono) {
        for (const [x, y, d] of [[57, -4, 9], [50, -3.4, 8], [43, -1.8, 7.4], [36, 0.6, 6.4], [30, 3, 5]]) { path([x - 3.2, y - 1, x + 3.2, y - 1.4, x - 0.4, y + d]); fill('#fff'); stroke(e, 1.1); }
        for (const [x, y, d] of [[51, jaw - 1.6, 8], [44, jaw - 2.6, 7.4], [37, jaw - 4.8, 6.4]]) { path([x - 3, y + 1, x + 3, y + 1.4, x + 0.4, y - d]); fill('#fff'); stroke(e, 1.1); }
        g.beginPath(); for (const x of [14, 8, 2, -4]) { g.moveTo(x + 2, -9); g.quadraticCurveTo(x - 4, 1, x + 1, 11); } stroke('rgba(15,26,48,.6)', 2.4); eye(40, -14, 5.4, { edge: e, brow: 1 }); el(57, -13, 1.6, 1.2, 0.5); fill(e);
      }
      g.save(); g.translate(-2, 15); g.rotate(0.12 + Math.sin(t * 2.4) * 0.14); curve([12, -6, 0, 14, -18, 32, -20, 18, -10, -2]); g.closePath(); fill(mono || shade(0, -4, -10, 28, side, back)); stroke(e, 2.8); g.restore();
      // A small friend, to show how big it is.
      const fx = 26 + Math.sin(t * 1.2) * 5, fy = 40 + Math.sin(t * 3) * 2; path([fx - 6, fy, fx - 13, fy - 5, fx - 11, fy, fx - 13, fy + 5]); fill('#ffb02e'); stroke(e, 1.8); el(fx, fy, 7.4, 4.6); fill('#ffd23f'); stroke(e, 1.8); if (!mono) { g.beginPath(); g.moveTo(fx - 1, fy - 4); g.lineTo(fx - 1, fy + 4); stroke('#3a4a6a', 2); el(fx + 4, fy - 1, 1.2); fill(INK); }
    },
    // Divine: the sun itself, as a dragon.
    sundragon(a, t) {
      const hx = 44, hy = -Math.sin(t * 4.4) * 1.5; if (!mono) glow(hx - 4, hy, 78, '#ffe27a', 0.6);
      g.save(); g.translate(hx - 6, hy); g.rotate(t * 0.25); for (let i = 0; i < 12; i++) { g.rotate(TAU / 12); path([-5, -30, 5, -30, 0, i % 2 ? -41 : -47]); fill(i % 2 ? '#ffb52e' : '#ffd84a'); stroke('#a85a08', 2); } el(0, 0, 31); fill(mono || shade(0, -30, 0, 30, '#fff3b0', '#ffc93c')); stroke('#a85a08', 2.4); g.restore();
      const e = '#7a3206', N = 13, p = [], flame = (x, y, k, s, c) => { g.save(); g.translate(x, y); g.rotate(k); g.scale(s, s); curve([-7, 5, -16, -8, -8, -24, 6, -14, 8, 5]); g.closePath(); fill(c); stroke(e, 2.6); g.restore(); };
      for (let i = 0; i <= N; i++) { const u = i / N; p.push([hx - u * 150, Math.sin(u * 7.6 - t * 4.4) * (1.5 + u * 16), 11.5 * (1 - u * u * 0.8)]); }
      const turn = (i) => Math.atan2(p[i - 1][1] - p[Math.min(N, i + 1)][1], p[i - 1][0] - p[Math.min(N, i + 1)][0]), v = Math.sin(t * 6) * 0.12;
      for (const [k, s, c] of [[-2.5, 1.15, '#ff5a2a'], [-0.75, 1.15, '#ff5a2a'], [-1.62, 1.5, '#ffb02e']]) flame(p[N][0], p[N][1], k + v + turn(N), s, c);
      for (let i = N - 1; i > 1; i--) { const [x, y, r] = p[i], k = turn(i); flame(x + Math.sin(k) * r * 0.7, y - Math.cos(k) * r * 0.7, k - 0.25 + v, 0.5 + r / 22, i % 2 ? '#ff5a2a' : '#ff8a2a'); }
      for (const i of [3, 8]) { const [x, y, r] = p[i], q = Math.sin(t * 4.4 + i) * 3; tube([[x, y + r * 0.6, 4.6], [x - 5 + q, y + r + 8, 3.8], [x + 3 + q, y + r + 14, 3.4]]); fill('#ffb52e'); stroke(e, 2.4); if (!mono) for (const d of [-0.2, 0.5, 1.2]) { path([x + 3 + q, y + r + 12, x + 3 + q + Math.cos(d) * 9, y + r + 14 + Math.sin(d) * 7, x + 2 + q, y + r + 17]); fill('#fff3d2'); stroke(e, 1.2); } }
      tube(p); fill(mono || shade(hx, 0, -110, 0, '#ffd23f', '#ff9a1f')); stroke(e, 2.8);
      if (!mono) { tube(p.map(([x, y, r]) => [x, y + r * 0.52, Math.max(0.4, r * 0.36)])); fill('#fff6c8'); g.beginPath(); for (let i = 2; i < N; i += 0.5) { const j = Math.floor(i), f = i - j, x = p[j][0] + (p[j + 1][0] - p[j][0]) * f, y = p[j][1] + (p[j + 1][1] - p[j][1]) * f, r = p[j][2]; g.moveTo(x + 2, y - r * 0.55); g.quadraticCurveTo(x - 3, y - r * 0.2, x + 1, y + r * 0.12); } stroke('rgba(160,80,0,.42)', 2); }
      g.save(); g.translate(hx, hy); EXTRA.sunhead(a, t); g.restore();
    },
    // Divine: a whale made of clouds, with a rainbow where others have a fountain.
    cloudwhale(a, t) {
      const e = '#5f86bd', v = Math.sin(t * 2.2), puffs = [[-44, -2, 11], [-32, -12, 14], [-15, -20, 17], [5, -23, 18], [25, -17, 17], [39, -4, 15], [36, 9, 12], [-26, 6, 14], [-6, 10, 17], [16, 12, 17], [4, -4, 18], [-20, -6, 13]], cloud = (d) => { g.beginPath(); for (const [x, y, r] of puffs) { g.moveTo(x + r + d, y); g.arc(x, y, r + d, 0, TAU); } };
      if (!mono) glow(0, -4, 78, '#fff6cf', 0.5);
      // The rainbow goes up and comes down again.
      const n = RAINBOW.length; RAINBOW.forEach((c, i) => { for (const s of [-1, 1]) { g.beginPath(); g.moveTo(8 + s * 1.5, -36); g.bezierCurveTo(8 + s * 2, -66 + i * 2.6, 8 + s * (30 - i * 2.8), -68 + i * 2.6, 8 + s * (31 - i * 3), -44 + v); if (i === 0) stroke(e, 7); g.strokeStyle = mono || c; g.lineWidth = 3.4; g.stroke(); } });
      // The tail: two small clouds.
      g.save(); g.translate(-52, -4 + v * 2); g.rotate(v * 0.08); for (const d of [2.6, 0]) { g.beginPath(); for (const [x, y, r] of [[2, 2, 8], [-9, -3, 7], [-19, -13, 9], [-28, -20, 6], [-19, 9, 9], [-28, 15, 6]]) { g.moveTo(x + r + d, y); g.arc(x, y, r + d, 0, TAU); } fill(d ? e : mono || '#eaf4ff'); } g.restore();
      cloud(2.6); fill(e); cloud(0); fill(mono || shade(0, -40, 0, 28, '#ffffff', [0.55, '#ffffff'], '#bfdcff'));
      if (!mono) { g.save(); cloud(0); g.clip(); el(26, 24, 40, 15, -0.12); fill('#fff3c4'); g.beginPath(); for (let i = 0; i < 4; i++) { g.moveTo(54 - i * 3, 13 + i * 3.4); g.quadraticCurveTo(26, 14 + i * 4, 0 + i * 4, 28); } stroke('rgba(160,130,70,.3)', 1.6); for (const [x, y, r] of [[-20, -16, 9], [4, -26, 10], [-34, 0, 7]]) { g.beginPath(); g.arc(x, y, r, 2.6, 5.2); stroke('rgba(130,170,220,.4)', 2.4); } g.restore(); }
      g.save(); g.translate(2, 16); g.rotate(0.4 + v * 0.16); for (const d of [2.6, 0]) { g.beginPath(); for (const [x, y, r] of [[-2, 2, 8], [-11, 9, 7.4], [-18, 17, 5.4]]) { g.moveTo(x + r + d, y); g.arc(x, y, r + d, 0, TAU); } fill(d ? e : mono || '#eaf4ff'); } g.restore();
      // A ring of light over its head.
      g.beginPath(); g.ellipse(36, -38 + v, 15, 4.6, -0.12, 0, TAU); stroke('#a87a10', 6); stroke('#ffe14a', 3.2);
      if (mono) return; g.beginPath(); g.arc(34, -5, 6, 3.5, 5.9); stroke(INK, 3); cheek(25, 4, 5); smile(45, 4, 12, INK, 0.5);
    },
    // Divine: a unicorn of the sea.
    unicorn(a, t) {
      const e = '#8a4f9c', v = Math.sin(t * 4) * 2.4; if (!mono) glow(4, -4, 74, '#ffd6f4', 0.55);
      // A tail and a mane in all the colours.
      const strand = (p, c, w) => { curve(p); stroke(e, w + 3.4); stroke(c, w); };
      RAINBOW.forEach((c, i) => { const s = (i - 2.5) * 7; strand([-44, s * 0.24, -62, s * 0.5 + v, -72, s * 0.9 - v, -80, s * 1.2 - v * 1.6, -94 + Math.abs(s) * 0.4, s * 1.5 + v], c, 5.6); });
      for (const [x, s] of [[-20, 0.9], [8, 1]]) { curve([x - 8, 12, x - 12, 20 + 8 * s, x - 8, 20 + 12 * s, x + 6, 20 + 8 * s, x + 12, 12]); fill('#ffc3ea'); stroke(e, 2.6); }
      const p = [[45, -9], [33, -24], [38, -37]]; // The horn grows out of its forehead.
      body(21, 1.02, 8, 0.75, 6); fill(mono || shade(0, -21, 0, 21, '#ffd9f2', [0.36, '#ffffff'], [0.7, '#ffffff'], '#ffe3c4')); if (!mono) { g.save(); body(21, 1.02, 8, 0.75, 6); g.clip(); SKIN.stars(20, '#ffd84a', 9); SKIN.shine(21); g.restore(); body(21, 1.02, 8, 0.75, 6); } stroke(e, 2.6);
      const horn = () => path([26, -16, 37, -14, 57, -56]); horn(); fill(mono || shade(28, -14, 57, -56, '#ffb52e', '#fff3a8')); if (!mono) { g.save(); horn(); g.clip(); g.beginPath(); for (let i = 0; i < 7; i++) { const q = -16 - i * 6.4; g.moveTo(22 + i * 3.6, q - 3); g.lineTo(44 + i * 3, q + 5); } stroke('rgba(190,110,10,.6)', 2.2); g.restore(); horn(); } stroke('#a85a08', 2.4);
      RAINBOW.forEach((c, i) => { const x = 27 - i * 8.4, y = -17 - Math.sin((i + 1) / 7 * Math.PI) * 5; strand([x, y + 3, x - 5, y - 12, x - 15, y - 13 + v * 0.4, x - 24, y - 12 + v * 0.6, x - 28, y - 3 + v], c, 6); });
      g.save(); g.translate(25, -17); g.rotate(-0.4 + v * 0.02); el(0, -6, 4, 8); fill('#ffffff'); stroke(e, 2.4); if (!mono) { el(0, -5, 1.8, 4.6); fill('#ffb3d9'); } g.restore();
      if (!mono) { eye(33, -4, 7, { edge: e, c: '#5a2fa8' }); g.beginPath(); for (const [x, y] of [[-6, -8], [-9, -4]]) { g.moveTo(33 + x * 0.75, -4 + y * 0.75); g.lineTo(33 + x * 1.2, -4 + y * 1.3); } stroke(e, 2); cheek(28, 6, 4.4); smile(44, 5, 9, e); }
      g.save(); g.translate(2, 6); g.rotate(0.25 + Math.sin(t * 6) * 0.25); curve([4, -5, -10, -9, -20, 1, -14, 11, -3, 8]); g.closePath(); fill('#ffc3ea'); stroke(e, 2.4); g.restore();
      if (!mono) for (let i = 0; i < 4; i++) { const k = (t * 0.5 + i / 4) % 1; spark([-30, 60, 14, -62][i], [30, 14, 38, -28][i] - k * 6, 6 * Math.sin(k * Math.PI)); fill('#fff'); }
    },
    // Cosmic: somebody from very far away.
    ufo(a, t) {
      const e = '#26304a', bob = Math.sin(t * 3) * 0.04, lights = ['#ff5c8f', '#ffd23f', '#5cffb0', '#4fd8ff'];
      if (!mono) { g.save(); g.globalAlpha *= 0.4 + 0.1 * Math.sin(t * 5); path([-14, 20, 26, 20, 50, 66, -38, 66]); g.fillStyle = shade(0, 18, 0, 66, 'rgba(150,255,190,.95)', 'rgba(150,255,190,0)'); g.fill(); g.restore(); }
      g.save(); g.rotate(bob);
      g.save(); g.translate(1, 7); tail('fork', 26, 8, '#5fe07c', '#1f9a6a', e, 2.8, t); g.restore();
      // The one who drives it, under a dome of glass.
      for (const s of [-1, 1]) { const x = 8 + s * 7, tipx = 8 + s * (15 + Math.sin(t * 4 + s) * 2); curve([x, -28, x + s, -40, tipx, -46]); stroke(e, 5); stroke('#5fe07c', 2.2); el(tipx, -47, 3.6); fill(s < 0 ? '#ff5c8f' : '#ffd23f'); stroke(e, 2); }
      const dome = () => { g.beginPath(); g.moveTo(-24, 0); g.bezierCurveTo(-24, -44, 40, -44, 40, 0); g.closePath(); };
      dome(); fill(mono || shade(0, -34, 0, 0, 'rgba(190,240,255,.55)', 'rgba(120,200,255,.35)'));
      if (!mono) { soft([-12, 4, -14, -12, -4, -28, 12, -30, 26, -24, 31, -8, 28, 4]); fill(shade(0, -30, 0, 4, '#8ff09a', '#3fc46a')); stroke(e, 2.6); for (const [x, k] of [[3, 0.35], [21, -0.35]]) { el(x, -13, 6, 8.6, k); fill('#14102a'); el(x + 1.6, -17, 1.9, 2.6); fill('#fff'); } g.beginPath(); g.moveTo(7, -2); g.quadraticCurveTo(13, 3, 19, -2.4); stroke(e, 2.2); }
      dome(); stroke(e, 2.8); if (!mono) { g.beginPath(); g.moveTo(-17, -9); g.quadraticCurveTo(-15, -25, -3, -30); stroke('rgba(255,255,255,.8)', 3.4); }
      const plate = () => { g.beginPath(); g.moveTo(62, 8); g.bezierCurveTo(56, -6, -42, -6, -50, 8); g.bezierCurveTo(-34, 27, 46, 27, 62, 8); g.closePath(); };
      plate(); fill(mono || shade(0, -4, 0, 24, '#f4f8ff', '#aebcd6', '#6f7fa4')); stroke(e, 2.8); if (!mono) { curve([-46, 7, -30, 14, 6, 14, 44, 14, 58, 7]); stroke('rgba(38,48,74,.35)', 2.4); for (let i = 0; i < 6; i++) { const x = -31 + i * 15, y = 12 + Math.sin((i + 0.5) / 6 * Math.PI) * 4, on = (Math.floor(t * 5) + i) % 3 === 0; if (on) glow(x, y, 12, lights[i % 4], 0.8); el(x, y, 4); fill(on ? '#fff' : lights[i % 4]); stroke(e, 2); } }
      g.restore();
    },
    // Cosmic: a whole planet, with its ring and its moon.
    planet(a, t) {
      const e = '#43215c', r = 32, tilt = -0.24, ring = (from, to) => { for (const [k, c, w] of [[1, e, 15], [1, '#ffd98a', 9.6], [1.05, '#ff9ac0', 3.4]]) { g.beginPath(); g.ellipse(0, 0, 61 * k, 17 * k, 0, from, to); g.strokeStyle = mono || c; g.lineWidth = w; g.lineCap = 'butt'; g.stroke(); } };
      const m = t * 0.9, mx = Math.cos(m) * 60, my = Math.sin(m) * 26 - 12, moon = () => { el(mx, my, 8); fill('#e6ecf6'); stroke(e, 2.4); if (!mono) for (const [x, y, q] of [[-2, -2, 2.2], [3, 2, 1.6]]) { el(mx + x, my + y, q); fill('#b4c0d6'); } };
      if (!mono) glow(0, 0, 76, '#b98aff', 0.5); if (Math.sin(m) < 0) moon();
      // A tail like the one of a comet.
      const v = Math.sin(t * 5) * 4; for (const [y, l, c] of [[-13, 62, '#7f6bff'], [13, 66, '#4fd8ff'], [0, 78, '#ff8ad8']]) { curve([-18, y - 9, -40, y * 1.3 - 8, -l, y * 1.6 + v, -40, y * 1.2 + 8, -18, y + 9]); g.closePath(); fill(c); stroke(e, 2.6); }
      g.save(); g.rotate(tilt); ring(Math.PI - 0.03, TAU + 0.03); g.restore();
      const ball = () => el(0, 0, r); ball(); fill(mono || '#ffb35c'); if (!mono) { g.save(); ball(); g.clip(); g.rotate(tilt); for (const [y, h, c] of [[-26, 8, '#ff8a5a'], [-13, 7, '#ffd79a'], [0, 9, '#ff9a52'], [13, 7, '#ffe3b0'], [25, 10, '#e06a6a']]) { g.beginPath(); g.moveTo(-40, y); g.quadraticCurveTo(0, y + 7, 40, y); g.lineTo(40, y + h); g.quadraticCurveTo(0, y + h + 7, -40, y + h); g.closePath(); fill(c); } el(-15, 17, 7, 4); fill('#e2554f'); g.rotate(-tilt); el(-12, -16, 34, 34); g.strokeStyle = 'rgba(0,0,0,0)'; const q = g.createRadialGradient(-10, -14, 8, 0, 0, r + 3); q.addColorStop(0, 'rgba(255,255,255,.4)'); q.addColorStop(0.45, 'rgba(255,255,255,0)'); q.addColorStop(1, 'rgba(70,20,90,.5)'); g.fillStyle = q; g.fillRect(-r, -r, r * 2, r * 2); g.restore(); } ball(); stroke(e, 2.8);
      g.save(); g.rotate(tilt); ring(0, Math.PI); g.restore();
      if (!mono) { eye(5, -10, 6.8, { edge: e }); eye(21, -11, 6, { edge: e }); smile(15, 0, 10, e, 0.6); cheek(-4, -2, 4); cheek(27, -4, 3); }
      if (Math.sin(m) >= 0) moon();
    },
    // Cosmic: a hole in space. The hardest fish there is.
    blackhole(a, t) {
      const r = 25, tilt = -0.3, spin = t * 1.4, hot = ['#5a2fff', '#ff4fc0', '#ff8a2a', '#ffe14a', '#ffffff'];
      if (!mono) { glow(0, 0, 84, '#ff5ab4', 0.5); glow(0, 0, 52, '#ffb02e', 0.6); }
      // Two long arms of light turn into it, and stars fall in with them.
      for (const s of [0, 1]) { const arm = (w) => tube(Array.from({ length: 9 }, (_, i) => { const u = i / 8, k = 24 + u * 46; return [Math.cos(u * 2.7) * k, Math.sin(u * 2.7) * k * 0.74, w * (1 - u) + 0.5]; })); g.save(); g.rotate(spin * 0.45 + s * Math.PI); arm(10); fill('#7a3fff'); arm(6.4); fill('#ff4fc0'); arm(2.6); fill('#ffe9b0'); g.restore(); }
      if (!mono) for (let i = 0; i < 9; i++) { const k = (t * 0.3 + i / 9) % 1, u = i * 2.4 + k * 5, q = 78 - k * 50; spark(Math.cos(u) * q, Math.sin(u) * q * 0.7, 5.4 * Math.sin(k * Math.PI)); fill(i % 3 ? '#fff' : '#ffe14a'); }
      const disc = (from, to) => hot.forEach((c, i) => { g.beginPath(); g.ellipse(0, 0, 63 - i * 6, 18 - i * 2.4, 0, from, to); g.strokeStyle = mono || c; g.lineWidth = 9 - i * 1.4; g.lineCap = 'butt'; g.stroke(); });
      g.save(); g.rotate(tilt); disc(Math.PI - 0.03, TAU + 0.03); g.restore();
      el(0, 0, r + 6.4); fill('#ff8a2a'); el(0, 0, r + 4.6); fill('#fff3c4'); el(0, 0, r + 1.4); fill('#1a0a2e'); el(0, 0, r); fill(mono || '#05020c');
      g.save(); g.rotate(tilt); disc(0, Math.PI); g.restore();
      if (mono) return; const blink = t % 4 < 0.14 ? 0.1 : 1; for (const x of [2, 17]) { glow(x, -9, 13, '#8ff0ff', 0.7); el(x, -9, 4.6, 6.6 * blink); fill('#ffffff'); el(x + 1.2, -8, 2.2, 3.4 * blink); fill('#2a1a6a'); }
    },
  });
  Object.assign(EXTRA, {
    // The head of the sun dragon, at the front end of its long body (ART.eel).
    sunhead(a, t) {
      const e = '#7a3206', v = Math.sin(t * 3);
      for (const [k, l, c] of [[2.05, 27, '#ff8a2a'], [2.5, 32, '#ff5a2a'], [2.95, 34, '#ff8a2a'], [3.4, 33, '#ff5a2a'], [3.85, 30, '#ff8a2a'], [4.3, 25, '#ff5a2a']]) { g.save(); g.rotate(k + v * 0.06); curve([4, -9, 18, -13, l, -3, 20, 1, 4, 9]); g.closePath(); fill(c); stroke(e, 2.4); g.restore(); }
      for (const x of [-7, 5]) { curve([x, -12, x - 3, -26, x - 13, -35]); stroke(e, 7); stroke('#fff3d2', 3.4); curve([x - 4, -25, x + 1, -30, x + 1, -37]); stroke(e, 6); stroke('#fff3d2', 2.6); }
      curve([-17, -8, -10, -21, 6, -19, 15, -18, 20, -11, 33, -12, 38, -4, 39, 4, 30, 8, 14, 18, -10, 15]); g.closePath(); fill(mono || shade(0, -20, 0, 16, '#ffe27a', '#ffb52e')); stroke(e, 2.8);
      curve([10, 14, 26, 14, 36, 6, 22, 10, 4, 9]); g.closePath(); fill('#fff6c8'); stroke(e, 2.2);
      curve([32, 4, 48, 6 + v * 2, 58, 16 + v * 4]); stroke(e, 4.6); stroke('#ff5a2a', 2); curve([30, -8, 48, -16 - v * 2, 62, -10 - v * 4]); stroke(e, 4.6); stroke('#ff5a2a', 2);
      if (mono) return; eye(8, -6, 6.4, { edge: e }); g.beginPath(); g.moveTo(1, -16); g.quadraticCurveTo(9, -20, 16, -14); stroke('#ff5a2a', 4.4); el(33, -6, 1.9, 1.5); fill(e); smile(25, 6, 16, e, 0.3); cheek(3, 5, 4); fang(31, 6, 4, 5);
    },
  });

  /* ---------- 5. Small things: bait, treasure, signs, the fisher ----------
     Each is painted around 0, 0 and about 40 high, unless it says something else. */
  const LURES = {
    worm(t) { tube([[-15, 7, 3.6], [-9, -3, 5], [-1, 5, 5.4], [6, -4, 5.4], [13, 1 + Math.sin(t * 5) * 1.5, 5.2]]); fill('#ff8fa8'); stroke('#8f2f52', 2.4); g.beginPath(); for (const [x, y] of [[-10, -1], [-4, 3], [2, 2], [6, -3]]) { g.moveTo(x - 2, y - 4); g.lineTo(x + 1, y + 4); } stroke('rgba(143,47,82,.45)', 1.8); eye(13, -1, 3.2); smile(15, 3.6, 5, '#8f2f52'); },
    corn() { g.save(); g.rotate(0.5); soft([-2, 17, -13, 12, -12, -4, -5, -8, 0, 4]); fill('#6fbf4a'); stroke('#2f6a28', 2.2); el(1, -1, 8.4, 16); fill('#ffd23f'); stroke('#a86a12', 2.4); g.save(); el(1, -1, 8.4, 16); g.clip(); g.beginPath(); for (let i = -14; i < 16; i += 5) { g.moveTo(-9, i); g.quadraticCurveTo(1, i + 3, 11, i); } for (const x of [-3, 1.5, 6]) { g.moveTo(x, -18); g.lineTo(x, 18); } stroke('rgba(200,120,10,.6)', 1.5); el(-2, -7, 3, 5); fill('rgba(255,255,255,.55)'); g.restore(); soft([3, 18, 14, 11, 12, -3, 7, 3, 2, 8]); fill('#86d05a'); stroke('#2f6a28', 2.2); g.restore(); },
    fly(t) { for (const s of [-1, 1]) { g.save(); g.translate(-2, -4); g.rotate(-0.5 * s + Math.sin(t * 14) * 0.15); el(-7, -8 * s, 6, 11, 0.7 * s); fill('rgba(214,240,255,.9)'); stroke('#4a6a86', 2); g.restore(); } el(-3, 3, 11, 6.6, 0.12); fill('#5a4fb0'); stroke(INK, 2.4); g.beginPath(); for (const x of [-8, -3, 2]) { g.moveTo(x, -2); g.lineTo(x, 8); } stroke('#ffd23f', 2); el(9, 0, 6.4); fill('#ff7a4a'); stroke(INK, 2.4); eye(11, -1.6, 2.8); },
    glow(t) { glow(0, 0, 24, '#c8ff4a', 0.6 + 0.2 * Math.sin(t * 4)); tube([[-15, 4, 4], [-8, -2, 6], [0, 2, 7], [8, -2, 6.4], [14, 1, 5.4]]); fill('#d6ff5a'); stroke('#4a7a12', 2.4); g.beginPath(); for (const x of [-9, -3, 3, 8]) { g.moveTo(x, -5); g.lineTo(x - 1, 6); } stroke('rgba(74,122,18,.45)', 1.8); eye(14, -1, 3.2); },
    shrimp() { g.beginPath(); g.arc(1, 2, 10, -2.7, 1.9); stroke('#a83a52', 13); stroke('#ff9f9a', 8.6); g.beginPath(); for (const a of [-2.2, -1.5, -0.8, -0.1, 0.6, 1.2]) { g.moveTo(1 + Math.cos(a) * 6.5, 2 + Math.sin(a) * 6.5); g.lineTo(1 + Math.cos(a) * 14, 2 + Math.sin(a) * 14); } stroke('rgba(168,58,82,.5)', 1.8); curve([-7, -3, -15, -11, -19, -7]); stroke('#a83a52', 1.8); curve([-6, -4, -10, -14, -17, -15]); stroke('#a83a52', 1.8); path([-3, 10, -13, 9, -9, 14, -12, 18, -2, 15]); fill('#ff7a7a'); stroke('#a83a52', 2); el(-6, -3.4, 1.9); fill(INK); flake(13, -13, 5); stroke('#8fd8ff', 1.8); },
    spoon() { g.save(); g.rotate(0.6); soft([-5, -16, 5, -16, 9, 6, 0, 17, -9, 6]); fill(shade(-9, 0, 9, 0, '#8fa3b8', '#ffffff', '#a9bccf')); stroke('#3d4f66', 2.4); el(0, -14, 2); fill('#3d4f66'); el(-2, 2, 2.4, 6, 0.2); fill('rgba(255,255,255,.9)'); path([-4, 9, 4, 9, 0, 14]); fill('#ff4f5e'); g.restore(); g.beginPath(); g.arc(-9, 15, 4, 0, Math.PI * 1.1); stroke('#3d4f66', 2.2); },
    lamp(t) { glow(0, 3, 26, '#7df5ff', 0.6 + 0.15 * Math.sin(t * 3)); g.beginPath(); g.arc(0, -11, 6, Math.PI, TAU); stroke('#3d4f66', 2.6); rr(-9, -11, 18, 5, 2); fill('#5a7390'); stroke(INK, 2.2); rr(-8, -6, 16, 17, 5); fill('#c9fbff'); stroke(INK, 2.2); el(0, 3, 3.6, 5.6); fill('#ffffff'); rr(-9, 10, 18, 5, 2); fill('#5a7390'); stroke(INK, 2.2); },
    magnet() { g.save(); g.rotate(0.5); g.beginPath(); g.arc(0, 1, 9.5, 0, Math.PI, true); g.lineTo(-9.5, 13); g.moveTo(9.5, 1); g.lineTo(9.5, 13); g.strokeStyle = INK; g.lineWidth = 12; g.lineCap = 'butt'; g.stroke(); g.strokeStyle = '#ee3f4a'; g.lineWidth = 7.6; g.stroke(); g.beginPath(); g.moveTo(-9.5, 7); g.lineTo(-9.5, 13.2); g.moveTo(9.5, 7); g.lineTo(9.5, 13.2); g.strokeStyle = '#eef3f8'; g.stroke(); g.restore(); },
    lure(t) { glow(0, 0, 24, '#ffd23f', 0.5); g.save(); g.rotate(-0.25); el(1, 0, 14, 7.4); fill(shade(0, -8, 0, 8, '#fff3a0', '#ffc21a', '#e08a0c')); stroke('#7a4a06', 2.4); path([-12, 0, -20, -7, -18, 0, -20, 7]); fill('#ff5c4a'); stroke('#7a4a06', 2.2); eye(8, -1.6, 3); g.beginPath(); g.arc(-1, 11, 4, 0, Math.PI * 1.1); g.moveTo(6, 7); g.lineTo(6, 10); stroke('#7a4a06', 2); g.restore(); spark(9, -12, 5 + 1.5 * Math.sin(t * 5)); fill('#fff'); },
    boot() { g.save(); g.scale(0.38, 0.38); g.translate(-10, 12); ART.boot({}, 0); g.restore(); },
  };

  // The treasure chest. open: 0 shut to 1 open.
  function chestArt(open = 0) {
    const e = '#3a2010'; if (open > 0) { g.save(); g.globalAlpha *= open; glow(0, -8, 56, '#ffe14a', 0.9); g.restore(); }
    rr(-24, -6, 48, 24, 3); fill(shade(0, -6, 0, 18, '#b9773c', '#8a5228')); stroke(e, 3);
    if (open > 0.4) { el(0, -6, 20, 5); fill('#5a2f12'); for (const [x, y] of [[-12, -7], [-4, -10], [5, -9], [13, -7], [0, -6]]) { el(x, y, 5, 4); fill('#ffd23f'); stroke('#a86a12', 1.6); } }
    g.save(); g.translate(-24, -6); g.rotate(-open * 0.9); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(0, -19, 12, -19); g.lineTo(36, -19); g.quadraticCurveTo(48, -19, 48, 0); g.closePath(); fill(shade(0, -19, 0, 0, '#d08c4a', '#a8662f')); stroke(e, 3); g.fillStyle = '#ffc93c'; g.fillRect(7, -18.4, 5, 17.6); g.fillRect(36, -18.4, 5, 17.6); g.restore();
    g.fillStyle = '#ffc93c'; g.fillRect(-17, -4.6, 5, 21); g.fillRect(12, -4.6, 5, 21); rr(-6, -8, 12, 13, 2.5); fill('#ffd95a'); stroke(e, 2.4); el(0, -2, 2); fill(e); g.fillStyle = e; g.fillRect(-0.9, -2, 1.8, 4.6);
  }

  // What stands in the aquarium, on its own bottom at y 0. Up to about 90 high.
  const THINGS = {
    castle() { const e = '#4a3f66'; for (const [x, w, h] of [[-26, 20, 50], [26, 20, 50], [0, 26, 70]]) { g.fillStyle = shade(x - w / 2, 0, x + w / 2, 0, '#d8c9f0', '#a694cc'); rr(x - w / 2, -h, w, h, 2); g.fill(); stroke(e, 2.6); for (const q of [-1, 0, 1]) { g.fillStyle = '#c3b2e4'; rr(x + q * w * 0.36 - w * 0.14, -h - 6, w * 0.28, 8, 1); g.fill(); stroke(e, 2); } } path([-13, -76, 0, -96, 13, -76]); fill('#ff6f91'); stroke(e, 2.6); g.beginPath(); g.moveTo(-9, 0); g.lineTo(-9, -16); g.arc(0, -16, 9, Math.PI, TAU); g.lineTo(9, 0); g.closePath(); fill('#54406e'); stroke(e, 2.4); for (const [x, y] of [[-26, -34], [26, -34], [0, -46]]) { el(x, y, 4, 6); fill('#54406e'); stroke(e, 2); } },
    ship() { const e = '#3a2414'; g.save(); g.rotate(-0.09); path([-50, -8, -42, -34, 30, -28, 52, -42, 46, -4, 34, 4, -40, 4]); fill('#8a5f3a'); stroke(e, 3); g.beginPath(); for (const y of [-22, -12]) { g.moveTo(-44, y - 3); g.lineTo(46, y - 2); } stroke('rgba(58,36,20,.5)', 2); g.beginPath(); g.moveTo(-4, -30); g.lineTo(-2, -84); stroke(e, 7); stroke('#a87a4e', 3.4); path([0, -80, 34, -62, 26, -44, 0, -40, 8, -52]); fill('#efe6cf'); stroke(e, 2.6); path([-3, -88, -22, -82, -3, -76]); fill('#e8433f'); stroke(e, 2.2); for (const x of [-26, -6, 14]) { el(x, -14, 5); fill('#2a1a3a'); stroke(e, 2); } g.restore(); },
    anchor() { const e = '#2f3a4c'; g.beginPath(); g.moveTo(0, -52); g.lineTo(0, -6); g.moveTo(-15, -42); g.lineTo(15, -42); g.moveTo(-26, -20); g.quadraticCurveTo(-20, -4, 0, -4); g.quadraticCurveTo(20, -4, 26, -20); stroke(e, 11); stroke('#8fa3b8', 6); el(0, -58, 6.4); stroke(e, 7); stroke('#8fa3b8', 3); for (const s of [-1, 1]) { path([18 * s, -20, 34 * s, -14, 27 * s, -30]); fill('#8fa3b8'); stroke(e, 2.6); } curve([0, -58, 16, -50, 14, -34, 10, -20, 24, -2]); stroke('#6b4a2a', 3.4); },
    chest(t) { g.save(); g.translate(0, -18); chestArt(0.35 + 0.3 * Math.max(0, Math.sin(t * 1.2))); g.restore(); for (let i = 0; i < 4; i++) { const k = (t * 0.4 + i / 4) % 1; el(Math.sin(k * 8 + i) * 6, -30 - k * 70, 2 + k * 3.4); stroke('rgba(255,255,255,' + (0.8 * (1 - k)).toFixed(2) + ')', 1.6); } },
    diver() { const e = '#5a3a14'; rr(-17, -22, 34, 22, 6); fill('#c98a3a'); stroke(e, 2.8); el(0, -40, 21, 20); fill(shade(-20, 0, 20, 0, '#ffd27a', '#d9983c')); stroke(e, 3); el(0, -40, 12.5); fill('#2f6f9c'); stroke(e, 3.4); el(-4, -44, 4, 3); fill('rgba(255,255,255,.8)'); g.beginPath(); g.moveTo(-12, -40); g.lineTo(12, -40); g.moveTo(0, -52); g.lineTo(0, -28); stroke(e, 2); for (const s of [-1, 1]) { el(20 * s, -40, 4.4, 6); fill('#e0a04a'); stroke(e, 2.4); } rr(-6, -65, 12, 7, 2); fill('#e0a04a'); stroke(e, 2.4); for (const x of [-11, 0, 11]) { el(x, -15, 2.2); fill('#ffe2a0'); } },
    skull() { const e = '#5f6472'; soft([-32, -2, -36, -34, -20, -58, 10, -60, 32, -42, 32, -20, 22, -14, 22, 0, -14, 2]); fill(shade(0, -60, 0, 0, '#f4f1e6', '#c4c0b4')); stroke(e, 3); for (const x of [-9, 14]) { el(x, -32, 8.4, 9.4); fill('#3a3550'); } path([1, -24, 7, -24, 4, -16]); fill('#3a3550'); g.beginPath(); for (const x of [-7, 0, 7, 14]) { g.moveTo(x, -10); g.lineTo(x, 0); } stroke(e, 2.4); soft([-34, -36, -40, -50, -24, -64, -12, -58, -20, -50]); fill('#5fae5a'); stroke('#2f6a38', 2.2); },
    stone() { const e = '#4a5468'; g.beginPath(); g.moveTo(-19, 0); g.lineTo(-20, -56); g.quadraticCurveTo(-18, -76, 2, -76); g.quadraticCurveTo(19, -75, 18, -56); g.lineTo(20, -34); g.lineTo(16, 0); g.closePath(); fill(shade(-20, 0, 20, 0, '#a9b4c8', '#7c88a0')); stroke(e, 3); path([-16, -58, 17, -60, 16, -51, -15, -50]); fill('#66728c'); path([4, -50, 13, -28, 0, -28]); fill('#c3ccdc'); stroke(e, 2.2); g.beginPath(); g.moveTo(-8, -18); g.lineTo(12, -18); stroke(e, 3); for (const x of [-9, 11]) { el(x, -48, 3.4, 2.6); fill('#2f3648'); } },
    shell(t) { const e = '#a8456e', k = 0.5 + 0.5 * Math.sin(t * 1.4); g.save(); g.translate(0, -6); g.rotate(-0.12 - k * 0.1); g.beginPath(); g.moveTo(-6, 2); for (let i = 0; i <= 6; i++) { const a = Math.PI + i * Math.PI / 6; g.quadraticCurveTo(Math.cos(a - 0.26) * 44, Math.sin(a - 0.26) * 42, Math.cos(a) * 35, Math.sin(a) * 34); } g.lineTo(6, 2); g.closePath(); fill(shade(0, -40, 0, 0, '#ffd0e4', '#ff8fb8')); stroke(e, 2.8); g.beginPath(); for (let i = 1; i < 6; i++) { const a = Math.PI + i * Math.PI / 6; g.moveTo(0, 0); g.lineTo(Math.cos(a) * 33, Math.sin(a) * 32); } stroke('rgba(168,69,110,.5)', 2); g.restore(); el(0, -3, 32, 8); fill('#ffb8d4'); stroke(e, 2.8); el(0, -9, 8.4); fill('#ffffff'); stroke('#b9a6d6', 2); el(-2.6, -12, 2.6); fill('#ffe9f6'); if (k > 0.6) { spark(9, -17, 7 * (k - 0.6) * 2.5); fill('#fff'); } },
    sub(t) { const e = '#7a4a06', y = -34 + Math.sin(t * 1.6) * 3; g.save(); g.translate(0, y); rr(-10, -32, 20, 18, 5); fill('#ffc93c'); stroke(e, 2.8); g.beginPath(); g.moveTo(4, -32); g.lineTo(4, -44); g.lineTo(13, -44); stroke(e, 6); stroke('#ffc93c', 2.6); el(0, 0, 40, 19); fill(shade(0, -18, 0, 18, '#ffe27a', '#ffc21a', '#e59a0c')); stroke(e, 3); for (const x of [-16, 2, 20]) { el(x, -1, 6.6); fill('#8fe0ff'); stroke(e, 2.6); el(x - 2, -3, 2); fill('#fff'); } g.save(); g.translate(-42, 0); g.scale(1, Math.cos(t * 9)); el(0, -8, 3.4, 8); fill('#ff7a4a'); stroke(e, 2); el(0, 8, 3.4, 8); fill('#ff7a4a'); stroke(e, 2); g.restore(); g.restore(); },
    disco(t) { g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -34); stroke(INK, 5); stroke('#8f9bb0', 2.4); rr(-14, -5, 28, 6, 3); fill('#5a6680'); stroke(INK, 2.4); const y = -52; for (let i = 0; i < 5; i++) { const a = t * 0.8 + i * TAU / 5; glow(Math.cos(a) * 34, y + Math.sin(a) * 22, 14, ['#ff5c8f', '#ffd23f', '#5cffb0', '#4fb4ff', '#c46bff'][i], 0.6); } g.save(); el(0, y, 20); g.clip(); g.fillStyle = '#c9d6ea'; g.fillRect(-20, y - 20, 40, 40); for (let r = 0; r < 7; r++) for (let q = 0; q < 7; q++) { const k = Math.sin(r * 2.1 + q * 1.7 + t * 3); g.fillStyle = k > 0.5 ? '#ffffff' : k > 0 ? '#a9bbd8' : k > -0.5 ? '#7f93b8' : ['#ff9ac0', '#8fe0ff', '#ffe27a'][(r + q) % 3]; g.fillRect(-20 + q * 6, y - 20 + r * 6, 5.2, 5.2); } g.restore(); el(0, y, 20); stroke(INK, 2.8); },
    cabin() { house(0, 0, 1.5, '#b9774a', '#8f3f3a'); lit(0, 0, 1.5); pineTree(-46, 0, 50, '#3f8a58', '#2f6f49'); pineTree(48, 0, 40, '#3f8a58', '#2f6f49'); },
    igloo() { const e = '#5f8fb8'; g.beginPath(); g.moveTo(-40, 0); g.bezierCurveTo(-42, -58, 34, -58, 34, 0); g.closePath(); fill(shade(0, -46, 0, 0, '#ffffff', '#cfe8fa')); stroke(e, 3); g.beginPath(); for (const [y, x0, x1] of [[-14, -39, 32], [-28, -32, 26]]) { g.moveTo(x0, y); g.quadraticCurveTo(-3, y - 5, x1, y); } for (const [x, y] of [[-20, 0], [-28, -15], [-10, -16], [-18, -30], [0, -31]]) { g.moveTo(x, y); g.lineTo(x, y - 13); } stroke('rgba(95,143,184,.6)', 2); g.beginPath(); g.moveTo(14, 0); g.lineTo(14, -14); g.arc(28, -14, 14, Math.PI, TAU); g.lineTo(42, 0); g.closePath(); fill('#e4f4ff'); stroke(e, 3); g.beginPath(); g.moveTo(20, 0); g.lineTo(20, -12); g.arc(28, -12, 8, Math.PI, TAU); g.lineTo(36, 0); g.closePath(); fill('#27476e'); },
    frog() { const e = '#1f5a28'; rr(-30, -13, 60, 13, 4); fill('#8f9bb0'); stroke(INK, 2.6); soft([-28, -12, -32, -30, -18, -42, 18, -42, 32, -30, 28, -12]); fill('#5fbf4a'); stroke(e, 3); el(0, -22, 17, 11); fill('#dff2a0'); el(0, -46, 25, 17); fill('#6fd05a'); stroke(e, 3); for (const x of [-13, 13]) { el(x, -61, 9); fill('#6fd05a'); stroke(e, 2.8); eye(x, -62, 6, { look: 0 }); } g.beginPath(); g.moveTo(-15, -45); g.quadraticCurveTo(0, -34, 15, -45); stroke(e, 2.8); path([-15, -70, -17, -88, -7, -79, 0, -92, 7, -79, 17, -88, 15, -70]); fill('#ffd23f'); stroke('#a86a12', 2.6); for (const s of [-1, 1]) { el(23 * s, -14, 9, 5); fill('#6fd05a'); stroke(e, 2.6); } },
    palm() { el(0, -4, 44, 11); fill('#ffe0a0'); stroke('#b98a3c', 2.6); palmTree(-4, -8, 70, 0.2); el(24, -11, 7, 5); fill('#8a5a34'); stroke('#4a2c14', 2); },
    volcano(t) { const e = '#2f1a26'; path([-46, 0, -16, -56, 14, -56, 44, 0]); fill('#6a4650'); stroke(e, 3); path([-9, -55, -14, -26, -6, -30, -2, -10, 4, -34, 10, -24, 9, -55]); fill('#ff7a2a'); path([-5, -55, -6, -36, 0, -40, 4, -55]); fill('#ffd23f'); el(-1, -56, 15, 4.4); fill('#ffb02e'); stroke(e, 2.6); for (let i = 0; i < 4; i++) { const k = (t * 0.35 + i / 4) % 1; el(Math.sin(k * 7 + i) * 9, -60 - k * 46, 2.4 + k * 4); fill('rgba(255,' + Math.round(200 - 90 * k) + ',120,' + (0.75 * (1 - k)).toFixed(2) + ')'); } },
    lighthouse(t) { const a = Math.sin(t * 0.9); g.save(); g.globalAlpha *= 0.4; g.beginPath(); g.moveTo(0, -84); g.lineTo(a * 110, -102); g.lineTo(a * 110, -62); g.closePath(); fill(mono || shade(0, 0, a * 110, 0, 'rgba(255,240,170,.95)', 'rgba(255,240,170,0)')); g.restore(); soft([-34, 2, -30, -10, 0, -16, 28, -11, 34, 2]); fill('#6f7a90'); stroke(INK, 2.6); path([-13, -10, -9, -74, 9, -74, 13, -10]); fill('#f7f3ea'); stroke(INK, 2.8); for (const [y, q] of [[-26, -38], [-52, -64]]) { const w = (v) => 13 + (v + 10) * 4 / 64; path([-w(y), y, -w(q), q, w(q), q, w(y), y]); fill('#e0453f'); } g.fillStyle = INK; g.fillRect(-13, -78, 26, 4.6); g.fillStyle = '#ffe58a'; g.fillRect(-7, -91, 14, 13); path([-11, -91, 0, -103, 11, -91]); fill('#e0453f'); stroke(INK, 2.4); },
    egg(t) { const e = '#4a3524', up = Math.max(0, Math.sin(t * 1.1)) * 9, wob = Math.sin(t * 9) * 0.03 * (up > 0 ? 0 : 1); el(0, -3, 40, 8); fill('#8a6a3c'); stroke(e, 2.6); g.beginPath(); for (let i = 0; i < 9; i++) { const x = -34 + i * 8.4; g.moveTo(x, -1); g.lineTo(x + 7, -9 - (i % 3) * 2); } stroke('#c79a58', 3); g.save(); g.rotate(wob);
      const cup = (k) => { g.beginPath(); g.moveTo(-25, -30); if (k) { for (const [x, y] of [[-17, -23], [-9, -31], [0, -22], [9, -31], [17, -23], [25, -30]]) g.lineTo(x, y); g.bezierCurveTo(29, 4, -29, 4, -25, -30); } else { for (const [x, y] of [[-17, -23], [-9, -31], [0, -22], [9, -31], [17, -23], [25, -30]]) g.lineTo(x, y); g.bezierCurveTo(22, -76, -22, -76, -25, -30); } g.closePath(); };
      if (up > 0) { el(0, -26, 21, 7); fill('#2a1a2e'); g.save(); g.translate(0, up - 9); soft([-15, -14, -17, -34, -8, -46, 8, -46, 17, -34, 15, -14]); fill('#7fc850'); stroke('#2f5a22', 2.4); g.restore(); g.save(); g.translate(0, up - 9); for (const x of [-6, 6]) eye(x, -36, 4.8, { edge: '#2f5a22', look: 0 }); g.restore(); }
      cup(1); fill(shade(-24, 0, 24, 0, '#fff6dc', '#e2cfa2')); stroke(e, 2.8); for (const [x, y, r] of [[-12, -12, 4], [8, -14, 5], [-2, -5, 3], [15, -22, 3]]) { el(x, y, r, r * 0.8); fill('#d97b4a'); } g.save(); g.translate(0, -up * 1.5); g.rotate(up * 0.012); cup(0); fill(shade(-24, 0, 24, 0, '#fff6dc', '#e2cfa2')); stroke(e, 2.8); for (const [x, y, r] of [[-8, -46, 4.4], [9, -42, 3.6], [2, -56, 3]]) { el(x, y, r, r * 0.8); fill('#d97b4a'); } g.restore(); g.restore(); },
    rainbow(t) { RAINBOW.forEach((c, i) => { g.beginPath(); g.arc(0, -8, 46 - i * 5.4, Math.PI, TAU); if (!i) { stroke(INK, 11); } g.strokeStyle = c; g.lineWidth = 6; g.lineCap = 'butt'; g.stroke(); }); g.beginPath(); g.arc(0, -8, 16, Math.PI, TAU); stroke(INK, 2.4); for (const s of [-1, 1]) for (const d of [2.4, 0]) { g.beginPath(); for (const [x, y, r] of [[0, -8, 11], [-11, -6, 8], [11, -6, 8], [-2, -13, 9]]) { g.moveTo(s * 33 + x + r + d, y); g.arc(s * 33 + x, y, r + d, 0, TAU); } fill(d ? INK : '#ffffff'); } const k = (t * 0.6) % 1; spark(-20 + 40 * ((t * 0.37) % 1), -64 + Math.sin(t * 2) * 6, 8 * Math.sin(k * Math.PI)); fill('#fff'); },
    rocket(t) { const e = '#33203f', y = -6 + Math.sin(t * 2.2) * 2; for (let i = 0; i < 3; i++) { const k = (t * 1.6 + i / 3) % 1; el(Math.sin(k * 9 + i) * 3, y - 2 + k * 10, 6 * (1 - k) + 2); fill(i % 2 ? 'rgba(255,225,74,.9)' : 'rgba(255,122,42,.9)'); } g.save(); g.translate(0, y);
      for (const s of [-1, 1]) { curve([15 * s, -34, 32 * s, -22, 29 * s, -2, 21 * s, -9, 13 * s, -10]); g.closePath(); fill('#ff5c6e'); stroke(e, 2.8); } const hull = () => { g.beginPath(); g.moveTo(0, -94); g.bezierCurveTo(24, -72, 23, -30, 13, -6); g.lineTo(-13, -6); g.bezierCurveTo(-23, -30, -24, -72, 0, -94); g.closePath(); }; hull(); fill(shade(-18, 0, 18, 0, '#ffffff', '#c3d2e8')); g.save(); hull(); g.clip(); g.fillStyle = '#ff5c6e'; g.fillRect(-26, -96, 52, 24); g.fillRect(-26, -15, 52, 6); g.restore(); hull(); stroke(e, 3); el(0, -50, 9.6); fill('#4fd8ff'); stroke(e, 3); el(-3, -53, 2.8); fill('#fff'); path([-4, -30, 4, -30, 5, -4, -5, -4]); fill('#ff5c6e'); stroke(e, 2.6); g.restore(); },
    gold(t) { rr(-22, -12, 44, 12, 3); fill('#7a5230'); stroke(INK, 2.6); rr(-16, -20, 32, 9, 2); fill('#9a6a40'); stroke(INK, 2.4); g.save(); g.translate(2, -44); g.rotate(-0.5); g.scale(0.62, 0.62); ART.fish({ c: ['#ffd23f', '#d98f0c', '#fff3b0'], f: '#ffb81f', h: 24, tail: 'flow', ts: 22, top: 'flow', cheek: false, under: [[6, 0.9]] }, 0); g.restore(); spark(20, -66, 6 + 2 * Math.sin(t * 4)); fill('#fff'); },
  };

  // Signs for the weather and the hours, about 24 across.
  const SIGNS = {
    sun() { g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.moveTo(Math.cos(a) * 8.6, Math.sin(a) * 8.6); g.lineTo(Math.cos(a) * 12, Math.sin(a) * 12); } stroke('#ffb02e', 2.8); el(0, 0, 6.6); fill('#ffd23f'); stroke('#e08a0c', 1.6); },
    moon() { g.beginPath(); g.arc(0, 0, 9, 0.6, TAU - 1.6); g.quadraticCurveTo(-3, -3, 7.4, 5); g.closePath(); fill('#ffe9a8'); stroke('#c99a3c', 1.6); },
    dusk() { g.save(); g.beginPath(); g.rect(-13, -13, 26, 17); g.clip(); SIGNS.sun(); g.restore(); g.beginPath(); g.moveTo(-11, 5); g.lineTo(11, 5); g.moveTo(-6, 9); g.lineTo(6, 9); stroke('#ff8a4a', 2.4); },
    puffy(c = '#ffffff', e = '#7f93ae') { for (const f of [1, 0]) { g.beginPath(); for (const [x, y, r] of [[-6, 0, 5], [0, -3.6, 6.4], [6.4, 0, 4.8], [0, 1.6, 5]]) { g.moveTo(x + r + f * 1.4, y); g.arc(x, y, r + f * 1.4, 0, TAU); } fill(f ? e : c); } },
    clouds() { SIGNS.puffy(); },
    rain() { g.save(); g.translate(0, -3); SIGNS.puffy('#c9d6e6'); g.restore(); g.beginPath(); for (const x of [-6, 0, 6]) { g.moveTo(x + 1, 6); g.lineTo(x - 1.4, 11); } stroke('#3f9cf0', 2.4); },
    storm() { g.save(); g.translate(0, -3); SIGNS.puffy('#8f9db4', '#4a566e'); g.restore(); path([1, 2, -5, 9, -1, 9, -3, 14, 5, 6.4, 1, 6.4, 4, 2]); fill('#ffd23f'); stroke('#a86a12', 1.4); },
    fog() { g.beginPath(); for (const [y, a, b] of [[-7, -7, 9], [-2, -11, 7], [3, -8, 11], [8, -10, 5]]) { g.moveTo(a, y); g.lineTo(b, y); } stroke('#8fa6b4', 3); },
    snow() { flake(0, 0, 11); stroke('#4fa9e8', 2.2); },
    aurora() { for (const [x, c] of [[-7, '#3fd68f'], [0, '#3fb8f0'], [7, '#a56bf0']]) { curve([x - 2, 10, x - 6, 0, x, -3, x + 5, -6, x + 1, -12]); stroke(c, 4); } },
    ash() { g.save(); g.translate(0, -3); SIGNS.puffy('#8f7f88', '#54444e'); g.restore(); for (const [x, y] of [[-6, 8], [0, 11], [6, 7]]) { el(x, y, 1.9); fill('#6a5a64'); } },
    lava() { path([-12, 10, -4, -4, 4, -4, 12, 10]); fill('#6a4650'); stroke('#3a2430', 1.6); path([-3, -4, -4, 3, 0, 1, 2, 5, 3, -4]); fill('#ff7a2a'); for (const [x, y] of [[0, -9], [-5, -8], [5, -9]]) { el(x, y, 1.9); fill('#ff9a2a'); } },
    stars() { spark(3, 2, 7.6); fill('#ffd23f'); g.beginPath(); g.moveTo(-1, -2); g.lineTo(-11, -10); g.moveTo(-3, 4); g.lineTo(-10, -1); stroke('#ffb02e', 2); },
    rainbow() { ['#ff5c6e', '#ffb02e', '#4fd66a', '#4fb4ff'].forEach((c, i) => { g.beginPath(); g.arc(0, 7, 12 - i * 2.8, Math.PI, TAU); stroke(c, 2.8); }); },
  };
  // The sign for a weather at an hour: clear weather is a sun or a moon.
  const signOf = (sky, part) => (sky === 'clear' ? (part === 'night' ? 'moon' : part === 'day' ? 'sun' : 'dusk') : sky);
  const HOURSIGN = { day: 'sun', night: 'moon', eve: 'dusk', midnight: 'moon' };

  // Pictures on the buttons, about 30 across.
  const ICONS = {
    book() { path([-14, -9, -2, -6, 0, -4, 2, -6, 14, -9, 14, 9, 2, 12, 0, 13, -2, 12, -14, 9]); fill('#fff6e2'); stroke(INK, 2.4); g.beginPath(); g.moveTo(0, -4); g.lineTo(0, 13); stroke(INK, 2); g.save(); g.translate(-7, 1); g.scale(0.1, 0.1); mono = '#2382e2'; ART.fish({ c: ['#fff', '#fff', '#fff'], f: '#fff', h: 22, w: 0.1 }, 0); mono = null; g.restore(); g.beginPath(); for (const y of [-2, 2, 6]) { g.moveTo(4, y); g.lineTo(11, y - 1.4); } stroke('#b9a88f', 1.8); },
    tank() { rr(-14, -10, 28, 21, 4); fill('#8fe0ff'); stroke(INK, 2.4); g.fillStyle = '#ffd98a'; g.fillRect(-12.6, 6, 25.2, 3.8); g.save(); g.translate(1, -1); g.scale(0.13, 0.13); ART.fish({ c: ['#ff8a24', '#e8601a', '#ffd9a0'], f: '#ff8a24', h: 26, w: 9, gill: false }, 0); g.restore(); el(-9, -4, 1.6); stroke('#fff', 1.2); },
    map() { path([-14, -9, -5, -12, 5, -9, 14, -12, 14, 9, 5, 12, -5, 9, -14, 12]); fill('#ffe9b8'); stroke(INK, 2.4); g.beginPath(); g.moveTo(-5, -12); g.lineTo(-5, 9); g.moveTo(5, -9); g.lineTo(5, 12); stroke('rgba(120,80,30,.35)', 1.8); g.beginPath(); g.moveTo(-10, 5); g.quadraticCurveTo(-3, -3, 3, 3); g.setLineDash([3, 3]); stroke('#b9773c', 2); g.setLineDash([]); el(8, -4, 3.6); fill('#ee3f4a'); path([4.8, -2.4, 8, 4, 11.2, -2.4]); fill('#ee3f4a'); el(8, -4.2, 1.4); fill('#fff'); },
    rest() { g.beginPath(); g.moveTo(-14, 10); g.lineTo(2, -12); g.lineTo(14, 10); g.closePath(); fill('#ff9a3c'); stroke(INK, 2.4); path([-5, 10, 1, -6, 6, 10]); fill('#5a2f3c'); stroke(INK, 2); g.beginPath(); g.moveTo(2, -12); g.lineTo(5, -15); stroke(INK, 2.4); },
    home() { path([-11, 0, 0, -10, 11, 0, 8, 0, 8, 10, -8, 10, -8, 0]); fill('#ffffff'); stroke(INK, 2.4); g.fillStyle = INK; g.fillRect(-2.6, 3, 5.2, 7); },
    lock(c = '#5a4a72') { g.beginPath(); g.arc(0, -4, 6, Math.PI, TAU); g.lineTo(6, 1); g.moveTo(-6, -4); g.lineTo(-6, 1); stroke(c, 3.4); rr(-10, -1, 20, 15, 4); fill(c); el(0, 5, 2.4); fill('#fff'); g.fillStyle = '#fff'; g.fillRect(-1.1, 5, 2.2, 5); },
    cup(c = '#ffc21a') { path([-9, -11, 9, -11, 7, 1, 2, 5, 2, 8, 7, 11, -7, 11, -2, 8, -2, 5, -7, 1]); fill(c); stroke(INK, 2.2); g.beginPath(); g.arc(-9, -6, 4, 1, 4.6); g.moveTo(11, -9.6); g.arc(9, -6, 4, -1.4, 2); stroke(INK, 2); },
    heart(on = true, c = '#ff3b5c') { const p = () => { g.beginPath(); g.moveTo(0, 9); g.bezierCurveTo(-15, -1, -10, -11, -4.6, -9.6); g.quadraticCurveTo(-1, -9, 0, -5.4); g.quadraticCurveTo(1, -9, 4.6, -9.6); g.bezierCurveTo(10, -11, 15, -1, 0, 9); g.closePath(); }; p(); fill(on ? c : '#5a4a72'); stroke(INK, 2.6); if (on) { el(-5, -5, 2.4, 1.8, -0.5); fill('rgba(255,255,255,.8)'); } },
    clock() { el(0, 1, 11); fill('#fff'); stroke(INK, 2.6); g.beginPath(); g.moveTo(0, 1); g.lineTo(0, -6); g.moveTo(0, 1); g.lineTo(5, 4); stroke(INK, 2.4); rr(-3, -14, 6, 4, 1.4); fill('#ee3f4a'); stroke(INK, 2); },
    back() { g.beginPath(); g.moveTo(4, -8); g.lineTo(-5, 0); g.lineTo(4, 8); stroke(INK, 5); }, next() { g.beginPath(); g.moveTo(-4, -8); g.lineTo(5, 0); g.lineTo(-4, 8); stroke(INK, 5); }, shut() { g.beginPath(); g.moveTo(-7, -7); g.lineTo(7, 7); g.moveTo(7, -7); g.lineTo(-7, 7); stroke(INK, 5); }, tick(c = '#fff') { g.beginPath(); g.moveTo(-6, 0); g.lineTo(-1.6, 5); g.lineTo(7, -6); stroke(c, 4); },
  };

  // The fisher, feet at 0, 0, about 74 high. It dresses for the place. o: lean, blink, happy.
  const COAT = { pine: ['#ffc21a', '#e09a0c'], frost: ['#e0483e', '#b02c34'], marsh: ['#7fae4a', '#5c8433'], coral: ['#3fc6e8', '#1f9cc4'], ember: ['#8f5ad8', '#6a3cb0'], deep: ['#3a5fc4', '#26449a'] };
  function fisher(t, place, hand, o = {}) {
    const [coat, dark] = COAT[place], skin = '#ffcfa6', lean = o.lean || 0, up = Math.sin(t * 2) * 0.7;
    for (const x of [-10, 2]) { rr(x + 0.6, -22, 8.6, 16, 3); fill('#3f4f9c'); stroke(INK, 2.2); rr(x - 0.6, -8.6, 13, 8.6, 3.6); fill('#5a3a2a'); stroke(INK, 2.2); }
    g.save(); g.translate(lean, up);
    g.beginPath(); g.moveTo(-10, -47); g.quadraticCurveTo(1, -53, 12, -47); g.lineTo(15, -19); g.quadraticCurveTo(1, -14, -14, -19); g.closePath(); fill(shade(-14, 0, 15, 0, dark, coat, coat)); stroke(INK, 2.6); g.beginPath(); g.moveTo(3, -48); g.lineTo(4, -17); stroke(dark, 1.8); for (const y of [-40, -32, -24]) { el(7.4, y, 1.3); fill('#fff'); }
    // The head, big and round.
    el(1, -61, 14.6, 13.8); fill(skin); stroke(INK, 2.6); el(-11.6, -60, 3.2, 4); fill('#ffbd8c'); stroke(INK, 1.8); g.beginPath(); g.moveTo(-12, -66); g.quadraticCurveTo(-13, -56, -8, -52); g.quadraticCurveTo(-15, -52, -14, -64); g.closePath(); fill('#7a4526');
    if (o.blink) { g.beginPath(); g.moveTo(2, -61); g.lineTo(6, -61); g.moveTo(9, -61); g.lineTo(13, -61); stroke(INK, 2); } else { el(4.6, -61, 1.9, 2.7); fill(INK); el(11, -61, 1.8, 2.7); fill(INK); el(5.2, -62, 0.7); fill('#fff'); el(11.6, -62, 0.7); fill('#fff'); }
    if (o.happy) { g.beginPath(); g.moveTo(3.4, -56); g.quadraticCurveTo(8, -48.6, 12, -56.4); g.closePath(); fill('#8f1f3a'); stroke(INK, 1.6); } else { g.beginPath(); g.moveTo(5, -54.6); g.quadraticCurveTo(8, -52.4, 11, -55); stroke(INK, 1.8); } el(0.6, -55.6, 2.6, 1.8); fill('rgba(255,90,110,.4)');
    HATS[place](t);
    g.restore();
    // The arm goes to the rod.
    const hx = hand.x, hy = hand.y; curve([5 + lean, -42 + up, (5 + lean + hx) / 2 - 1, (-42 + up + hy) / 2 + 6, hx, hy]); stroke(INK, 10); stroke(coat, 6); el(hx, hy, 4); fill(skin); stroke(INK, 2);
  }
  const HATS = {
    pine() { el(1, -70, 19, 5, -0.04); fill('#4f8f5a'); stroke(INK, 2.4); g.beginPath(); g.moveTo(-10, -71); g.bezierCurveTo(-10, -86, 12, -86, 12, -72); g.quadraticCurveTo(1, -68, -10, -71); g.closePath(); fill('#5fa86c'); stroke(INK, 2.4); g.beginPath(); g.moveTo(-9.6, -74); g.quadraticCurveTo(1, -70, 11.6, -74.6); stroke('#ffd257', 2.6); },
    frost(t) { g.beginPath(); g.moveTo(-14, -67); g.bezierCurveTo(-14, -90, 16, -90, 15.6, -69); g.closePath(); fill('#3f7fd8'); stroke(INK, 2.4); rr(-15, -74, 31, 8, 4); fill('#fff'); stroke(INK, 2.2); el(1 + Math.sin(t * 2), -87, 5.6); fill('#fff'); stroke(INK, 2.2); rr(-9, -51, 22, 7, 3.4); fill('#ffd257'); stroke(INK, 2.2); rr(-10, -48, 7, 15, 3); fill('#ffd257'); stroke(INK, 2.2); },
    marsh() { path([-23, -66, 1, -84, 25, -67, 1, -64]); fill('#e8c67a'); stroke(INK, 2.4); g.beginPath(); for (const x of [-12, -4, 6, 14]) { g.moveTo(1, -83); g.lineTo(x, -65.6); } stroke('rgba(150,100,30,.5)', 1.5); },
    coral() { rr(-1.6, -65.6, 18, 7.6, 3.4); fill('#2a2140'); stroke(INK, 1.6); g.beginPath(); g.moveTo(-2, -63); g.lineTo(-12, -62); stroke(INK, 2); el(3.4, -63.4, 2, 1.2); fill('rgba(255,255,255,.7)'); g.beginPath(); g.moveTo(-14, -64); g.bezierCurveTo(-16, -84, 14, -84, 15, -68); g.quadraticCurveTo(0, -74, -14, -64); g.closePath(); fill('#ff6f4a'); stroke(INK, 2.4); path([12, -71, 26, -67, 25, -63.4, 13, -66.6]); fill('#ff8a5c'); stroke(INK, 2.2); },
    ember() { el(1, -69, 20, 4.8); fill('#d8352c'); stroke(INK, 2.4); g.beginPath(); g.moveTo(-12, -70); g.bezierCurveTo(-13, -87, 15, -87, 14, -70.6); g.closePath(); fill('#ee4a3a'); stroke(INK, 2.4); g.beginPath(); g.moveTo(1, -83); g.lineTo(1, -70); stroke('#ffb02e', 4); path([5, -80, 12, -80, 11.6, -73, 8.4, -70.6, 5, -73]); fill('#ffd257'); stroke(INK, 1.8); },
    deep() { g.beginPath(); g.moveTo(-14, -70); g.quadraticCurveTo(-18, -85, 1, -85); g.quadraticCurveTo(20, -85, 16, -70); g.closePath(); fill('#ffffff'); stroke(INK, 2.4); rr(-14, -73, 30, 6.4, 2.4); fill('#26376e'); stroke(INK, 2.2); path([10, -68, 23, -66, 14, -63.6]); fill(INK); el(1, -77, 3.4); fill('#ffd257'); stroke(INK, 1.6); },
  };
  // A puffin sits at the end of the dock and waits for fish. k: how happy it is (0 to 1).
  function puffin(t, k, dark) {
    const hop = k ? -Math.abs(Math.sin(t * 11)) * 8 * k : 0, look = Math.sin(t * 0.7) > 0.55 ? -1 : 1; g.save(); g.translate(0, hop); g.scale(0.92, 0.92);
    for (const x of [-3, 3]) { path([x, -3, x - 3, 0.6, x + 4, 0.6]); fill('#ff8a24'); stroke(INK, 1.4); }
    el(0, -12, 8.6, 10.6); fill('#2a2745'); stroke(INK, 2); el(1.6 * look, -10, 5.8, 8.2); fill('#ffffff');
    for (const s of [-1, 1]) { g.save(); g.translate(s * 7, -15); g.rotate(s * (k ? -1.1 + Math.sin(t * 30) * 0.7 : -0.16)); el(0, 5, 2.8, 6.8); fill('#38345c'); stroke(INK, 1.6); g.restore(); }
    el(0, -24, 7.4, 6.8); fill('#2a2745'); stroke(INK, 2); el(2 * look, -23.4, 5, 5); fill('#ffffff'); el(2.6 * look, -24.6, 1.6); fill(INK); g.save(); g.scale(look, 1); curve([5, -28, 14, -28, 15, -21, 10, -19.6, 5, -20]); g.closePath(); fill('#ff7a24'); stroke(INK, 1.7); g.beginPath(); g.moveTo(7.6, -27.4); g.lineTo(7.2, -20.4); stroke('#ffd257', 2); g.restore();
    g.restore();
  }

  /* ---------- 6. The places and the weather ----------
     V: where things are on the screen. The 60-second round is always 400 x 560, exactly as it was before the adventure, so the
     field is the same for everyone on the leaderboard. The adventure and the menu take the shape of the screen.
     SURF: the surface of the water. BOTTOM: the top of the sand. DOCK: the right end of the dock. DECK: the top of its planks. */
  let V = FIELD;
  function layout() {
    if (game.mode === 'round') { if (V !== FIELD) { V = FIELD; Arcade.dropLayers((k) => k.startsWith('fish/')); } return; }
    const box = Arcade.room && Arcade.room(), iw = Math.max(1, Math.round(box ? box.w : innerWidth)), ih = Math.max(1, Math.round(box ? box.h : innerHeight));
    if (V.iw === iw && V.ih === ih) return;
    const r = iw / ih, v = { iw, ih, tall: r < 0.95, small: r >= 0.95 && ih < 520 };
    if (v.tall) { v.H = Math.round(clamp(400 / r, 560, 800)); v.W = Math.round(Math.max(400, v.H * r)); }
    else if (v.small) { v.H = 400; v.W = Math.round(clamp(400 * r, 560, 1000)); } // A phone on its side: fewer pixels, so everything is big enough for a finger.
    else { v.H = 560; v.W = Math.round(clamp(560 * r, 560, 1120)); }
    v.SURF = Math.round(v.H * (v.tall ? 0.318 : 0.33)); v.BOTTOM = v.H - (v.tall ? 80 : v.small ? 32 : 44); // On a phone the buttons fill the whole width: they stand on the sand.
    v.DOCK = Math.round(clamp(v.W * 0.13, 96, 124)); v.DECK = v.SURF - 22;
    V = v; Arcade.dropLayers((k) => k.startsWith('fish/')); // Painted for the old shape.
  }
  const hands = () => ({ x: V.DOCK - 26, y: V.DECK - 32 });  // Where the fisher holds the rod.
  const shore = () => ({ x: V.DOCK + 14, y: V.SURF + 12 });  // Where a reeled-in fish is lifted out.
  const wide = () => V.W / 400;

  // A drawing that never changes is painted once, into a picture of its own (Arcade.cached), and copied from then on.
  const painted = (key, w, h, draw) => { w = Math.max(1, Math.ceil(w)); h = Math.max(1, Math.ceil(h)); return Arcade.cached('fish/' + key + ' ' + w + 'x' + h, w, h, (c) => { const was = g, m = mono; g = c; mono = null; g.save(); try { draw(w, h); } finally { g.restore(); g = was; mono = m; } }); };
  // Copies it to its place. When it is just as sharp as the screen it goes over pixel by pixel: ten times quicker without a graphics card.
  const put = (img, x, y, w, h) => {
    const m = g.getTransform(); if (m.b || m.c || Math.abs(m.a - img.dpr) > 1e-4 || Math.abs(m.d - img.dpr) > 1e-4) { g.drawImage(img, x, y, Math.ceil(w), Math.ceil(h)); return; }
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(img, Math.round(m.e + x * m.a), Math.round(m.f + y * m.d)); g.setTransform(m);
  };
  // One that changes now and then: painted again, in the same picture, as soon as its stamp is another one. That is what keeps
  // the game quick on a phone: the land, the fish and the buttons are only painted when there is something new to see.
  function slowly(key, w, h, stamp, draw) {
    const layer = painted(key, w, h, draw); if (layer.stamp === undefined || layer.stamp === stamp) { layer.stamp = stamp; return layer; }
    const was = g; g = layer.getContext('2d'); g.clearRect(0, 0, w + 1, h + 1); g.save(); try { draw(w, h); } finally { g.restore(); g = was; } layer.stamp = stamp; return layer;
  }

  /* The colours of a place: [day, evening, night], each from the top to the bottom. land: how the evening and the night colour the land. */
  const LAND = ['rgba(255,112,64,.3)', 'rgba(14,18,66,.68)'];
  const pineTree = (x, y, h, c, c2, snow) => {
    const w = h * 0.5; g.fillStyle = '#4a3022'; g.fillRect(x - h * 0.04, y - h * 0.16, h * 0.08, h * 0.16);
    for (let i = 0; i < 3; i++) { const b = y - h * (0.12 + i * 0.25), t = b - h * 0.4, q = w * (0.5 - i * 0.12); path([x - q, b, x, t, x + q, b]); fill(c); path([x, t, x + q, b, x + q * 0.1, b]); fill(c2); if (snow) { path([x - q * 0.42, b - h * 0.23, x, t, x + q * 0.42, b - h * 0.23, x + q * 0.16, b - h * 0.18, x, b - h * 0.24, x - q * 0.2, b - h * 0.17]); fill('#fff'); } }
  };
  const ridge = (list, w, h, c) => { path([0, h, ...list.flatMap(([x, y]) => [x * w, h - y * h]), w, h]); fill(c); };
  const house = (x, y, s, wall, roof, snow) => {
    g.save(); g.translate(x, y); g.scale(s, s); g.fillStyle = '#6b5a55'; g.fillRect(11, -39, 7, 14); g.fillStyle = wall; g.fillRect(-20, -21, 40, 21); g.fillStyle = 'rgba(0,0,0,.14)'; for (let i = -16; i < 20; i += 7) g.fillRect(i, -21, 1.4, 21);
    path([-26, -20, 0, -39, 26, -20]); fill(roof); if (snow) { path([-26, -20, 0, -39, 26, -20, 22, -21, 0, -35, -22, -21]); fill('#fff'); }
    g.fillStyle = '#3a2530'; g.fillRect(-5, -14, 10, 14); g.fillStyle = '#bfe4f7'; g.fillRect(-16, -15, 8, 7); g.fillRect(9, -15, 8, 7); g.restore();
  };
  const lit = (x, y, s) => { g.save(); g.translate(x, y); g.scale(s, s); for (const q of [-12, 13]) { glow(q, -11.5, 13, '#ffd257', 0.7); g.fillStyle = '#ffe58a'; g.fillRect(q - 4, -15, 8, 7); } g.restore(); };
  const palmTree = (x, y, h, lean = 0.2) => {
    const tx = x + h * lean, ty = y - h; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + h * lean * 0.2, y - h * 0.6, tx, ty); stroke('#6e4a2c', h * 0.12); stroke('#a5764a', h * 0.075);
    for (const [a, l] of [[-2.9, 1], [-2.3, 0.86], [-1.6, 0.7], [-0.8, 0.86], [-0.2, 1], [0.35, 0.8], [-3.5, 0.8]]) { const ex = tx + Math.cos(a) * h * 0.5 * l, ey = ty + Math.sin(a) * h * 0.26 * l + h * 0.1; curve([tx, ty, (tx + ex) / 2, Math.min(ty, ey) - h * 0.16, ex, ey, (tx + ex) / 2, Math.min(ty, ey) - h * 0.02, tx, ty]); fill(Math.abs(a) > 2 ? '#2f9a4f' : '#46b85a'); }
    el(tx - 1, ty + h * 0.05, h * 0.05); fill('#7a4a24'); el(tx + h * 0.06, ty + h * 0.05, h * 0.05); fill('#8f5a2e');
  };
  const stone = (x, y, w, h, c, c2) => { soft([x - w * 0.6, y + 2, x - w * 0.52, y - h * 0.7, x - w * 0.1, y - h * 1.15, x + w * 0.4, y - h * 0.95, x + w * 0.62, y - h * 0.2, x + w * 0.55, y + 2]); fill(c); soft([x - w * 0.4, y - h * 0.5, x - w * 0.28, y - h * 0.88, x + w * 0.05, y - h * 1.02, x + w * 0.2, y - h * 0.8, x - w * 0.1, y - h * 0.62]); fill(c2); };
  const coralTree = (x, y, h, c, c2) => { h *= 1.35; dice = Math.round(x * 7 + 3) % 1000 + 1; const twig = (px, py, a, l, w, n) => { const qx = px + Math.cos(a) * l, qy = py + Math.sin(a) * l; g.beginPath(); g.moveTo(px, py); g.lineTo(qx, qy); stroke(n % 2 ? c2 : c, w); if (n > 0) { twig(qx, qy, a - rnd(0.3, 0.7), l * 0.76, w * 0.72, n - 1); twig(qx, qy, a + rnd(0.3, 0.7), l * 0.76, w * 0.72, n - 1); } }; twig(x, y, -Math.PI / 2 + 0.05, h * 0.36, h * 0.13, 3); };
  // Far away under water: soft shapes that are only a little darker than the water. list: [x, height] as in ridge(), reach: how high they go.
  const depths = (w, y, reach, lists, c) => lists.forEach((list, i) => { path([0, y + 12, ...list.flatMap(([x, k]) => [x * w, y - k * reach]), w, y + 12]); fill(fade(c, 0.2 + i * 0.16)); });
  // The ground under water: a soft line of sand with a darker edge.
  const ground = (w, h, y, c, c2) => { const top = (x, d) => y + d + Math.sin(x * 0.045) * 4 + Math.sin(x * 0.13) * 2; for (const [d, q] of [[-3, c2], [4, c]]) { g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w + 8; x += 8) g.lineTo(x, top(x, d)); g.lineTo(w, h); g.closePath(); fill(q); } dice = 7; for (let i = 0; i < w / 14; i++) { el(rnd(0, w), y + rnd(13, h - y), rnd(1, 2.6), rnd(0.8, 1.6)); fill(fade(c2.length > 7 ? '#000000' : c2, 0.55)); } };

  const SCENE = {
    pine: {
      sky: [['#45a8ee', '#d9f4ff'], ['#41458f', '#ff9d63'], ['#0b1238', '#2b3f7d']], sea: [['#3fa9d8', '#0f4166'], ['#6a5f9c', '#1b1b45'], ['#1d3a72', '#070f2b']], floor: ['#c9a96e', '#8f7a52'], weed: ['#2f7d4b', '#48a35c'], dock: ['#a8703f', '#8a5a34', '#4a3020'],
      far(w, h) {
        ridge([[0, 0.4], [0.1, 0.54], [0.17, 0.46], [0.3, 0.66], [0.42, 0.48], [0.54, 0.6], [0.66, 0.46], [0.8, 0.7], [0.92, 0.5], [1, 0.58]], w, h, '#9fc4dc');
        for (const [x, y, q] of [[0.1, 0.54, 0.05], [0.3, 0.66, 0.06], [0.54, 0.6, 0.05], [0.8, 0.7, 0.065]]) { path([(x - q) * w, h - (y - 0.15) * h, x * w, h - y * h, (x + q) * w, h - (y - 0.15) * h, (x + q * 0.4) * w, h - (y - 0.11) * h, x * w, h - (y - 0.17) * h, (x - q * 0.4) * w, h - (y - 0.1) * h]); fill('#fff'); }
        ridge([[0, 0.34], [0.14, 0.42], [0.34, 0.3], [0.55, 0.44], [0.74, 0.32], [1, 0.42]], w, h, '#7dba8a'); ridge([[0, 0.2], [0.2, 0.26], [0.5, 0.18], [0.8, 0.27], [1, 0.2]], w, h, '#57a068');
        dice = 5; const n = Math.round(w / 22); for (let i = 0; i < n; i++) { const x = (i + rnd(0.1, 0.9)) * w / n; if (Math.abs(x / w - 0.71) > 0.05) pineTree(x, h - rnd(10, 18), h * rnd(0.22, 0.34), '#3f8a58', '#2f6f49'); }
        house(w * 0.71, h - 7, h / 190, '#b9774a', '#8f3f3a'); for (let i = 0; i < n * 0.8; i++) { const x = rnd(0, w); if (Math.abs(x / w - 0.71) > 0.06) pineTree(x, h - rnd(1, 5), h * rnd(0.26, 0.42), '#2c6b46', '#20543a'); }
        g.fillStyle = '#3d8a4c'; g.fillRect(0, h - 5, w, 5); g.beginPath(); for (let i = 0; i < w / 9; i++) { const x = rnd(0, w); g.moveTo(x, h); g.lineTo(x + rnd(-3, 3), h - rnd(6, 13)); } stroke('#5aa84e', 1.8);
      },
      lights(w, h) { lit(w * 0.71, h - 7, h / 190); },
      under(w, h, y) { depths(w, y, 190, [[[0, 0.5], [0.16, 0.62], [0.3, 0.3], [0.48, 0.2], [0.62, 0.42], [0.76, 0.3], [0.9, 0.66], [1, 0.8]], [[0, 0.2], [0.2, 0.34], [0.38, 0.14], [0.55, 0.1], [0.72, 0.26], [0.86, 0.16], [1, 0.4]]], '#0a2c4c'); ground(w, h, y, '#c9a96e', '#8f7a52'); for (const [x, q, s] of [[0.36, 26, 15], [0.4, 14, 8], [0.78, 34, 18], [0.83, 18, 9], [0.97, 24, 14]]) stone(x * w, y + 8, q, s, '#5d6a84', '#7f8ca8'); g.save(); g.translate(w * 0.6, y + 6); g.rotate(-0.08); g.fillStyle = '#5a3c26'; rr(-40, -11, 80, 13, 6); fill('#6e4a30'); rr(-40, -11, 80, 5, 3); fill('#8a6242'); el(40, -4.5, 4, 6.5); fill('#c89a6a'); el(40, -4.5, 1.8, 3.2); stroke('#8a6242', 1.4); g.restore(); },
      plants: [[0.3, 70, 0], [0.325, 46, 1], [0.56, 58, 0], [0.585, 84, 1], [0.68, 40, 0], [0.88, 66, 1], [0.91, 44, 0]],
    },
    frost: {
      sky: [['#7cc3f2', '#eef9ff'], ['#4d4a98', '#ffb08a'], ['#070d2e', '#1f3f78']], sea: [['#5fb7dc', '#123f6b'], ['#7a78b4', '#1c2150'], ['#1b4076', '#050d28']], floor: ['#c3d3e2', '#7f97b4'], weed: ['#3b7f8f', '#5aa9b4'], dock: ['#a07a5c', '#7f5c42', '#4a3528'], snow: 1,
      far(w, h) {
        ridge([[0, 0.38], [0.08, 0.52], [0.16, 0.38], [0.28, 0.66], [0.36, 0.46], [0.44, 0.56], [0.56, 0.38], [0.7, 0.7], [0.8, 0.44], [0.9, 0.58], [1, 0.42]], w, h, '#8fb3d4');
        for (const [x, y, q] of [[0.08, 0.52, 0.052], [0.28, 0.66, 0.07], [0.44, 0.56, 0.05], [0.7, 0.7, 0.08], [0.9, 0.58, 0.056]]) { path([(x - q) * w, h - (y - 0.27) * h, x * w, h - y * h, (x + q) * w, h - (y - 0.27) * h, (x + q * 0.55) * w, h - (y - 0.22) * h, (x + q * 0.2) * w, h - (y - 0.3) * h, (x - q * 0.2) * w, h - (y - 0.2) * h, (x - q * 0.6) * w, h - (y - 0.31) * h]); fill('#ffffff'); path([x * w, h - y * h, (x + q) * w, h - (y - 0.27) * h, (x + q * 0.3) * w, h - (y - 0.25) * h]); fill('#dbeafa'); }
        ridge([[0, 0.3], [0.2, 0.38], [0.42, 0.26], [0.62, 0.36], [0.82, 0.26], [1, 0.36]], w, h, '#cfe1f1'); dice = 9; for (let i = 0; i < w / 40; i++) { const x = rnd(0, w); pineTree(x, h - rnd(14, 24), h * rnd(0.18, 0.28), '#5a8f94', '#477880', 1); }
        ridge([[0, 0.16], [0.25, 0.2], [0.5, 0.12], [0.75, 0.2], [1, 0.14]], w, h, '#f4faff'); house(w * 0.55, h - 10, h / 175, '#c8433c', '#8f2f36', 1); for (const [x, q] of [[0.36, 0.38], [0.4, 0.28], [0.66, 0.4], [0.7, 0.3], [0.9, 0.42], [0.95, 0.3]]) pineTree(x * w, h - 4, h * q, '#3f7d80', '#2f6468', 1);
        g.fillStyle = '#ffffff'; g.fillRect(0, h - 5, w, 3); g.fillStyle = '#bfe0f4'; g.fillRect(0, h - 2, w, 2);
      },
      lights(w, h) { lit(w * 0.55, h - 10, h / 175); },
      under(w, h, y) { depths(w, y, 200, [[[0, 0.4], [0.12, 0.7], [0.2, 0.42], [0.34, 0.2], [0.5, 0.44], [0.56, 0.3], [0.74, 0.18], [0.86, 0.72], [1, 0.5]], [[0, 0.2], [0.18, 0.3], [0.4, 0.1], [0.66, 0.26], [0.78, 0.12], [1, 0.36]]], '#0d2f55'); ground(w, h, y, '#c3d3e2', '#7f97b4'); for (const [x, q, s] of [[0.35, 30, 17], [0.76, 24, 13], [0.95, 34, 20]]) stone(x * w, y + 8, q, s, '#5f7694', '#cfe4f5'); for (const [x, s] of [[0.52, 1], [0.56, 0.66], [0.84, 0.86], [0.87, 0.6]]) { const b = y + 8, k = 44 * s; path([x * w - k * 0.24, b, x * w - k * 0.14, b - k * 0.8, x * w, b - k, x * w + k * 0.16, b - k * 0.7, x * w + k * 0.26, b]); fill('#9fd8f7'); path([x * w - k * 0.14, b - k * 0.8, x * w, b - k, x * w + k * 0.03, b, x * w - k * 0.24, b]); fill('#dcf4ff'); } },
      plants: [[0.31, 48, 0], [0.45, 60, 1], [0.47, 40, 0], [0.66, 52, 1], [0.92, 44, 0]],
    },
    marsh: {
      sky: [['#8fb8a8', '#e6efc4'], ['#4d4a6e', '#e8a55a'], ['#0c1f2c', '#2a5548']], sea: [['#6f9a62', '#1f3a30'], ['#6d6748', '#201f28'], ['#24483f', '#070f14']], floor: ['#7d6a48', '#4f4530'], weed: ['#4a7a34', '#7ba83e'], dock: ['#8a7a52', '#6a5c3c', '#3a3222'],
      far(w, h) {
        ridge([[0, 0.5], [0.15, 0.58], [0.3, 0.46], [0.5, 0.6], [0.7, 0.48], [0.86, 0.6], [1, 0.5]], w, h, '#a9c7a2'); ridge([[0, 0.3], [0.2, 0.4], [0.45, 0.28], [0.7, 0.42], [1, 0.3]], w, h, '#86ad82');
        const willow = (x, s, c, c2) => { const y = h, k = h * s; curve([x - k * 0.11, y, x - k * 0.02, y - k * 0.4, x - k * 0.09, y - k * 0.62, x, y - k * 0.7, x + k * 0.1, y - k * 0.62, x + k * 0.04, y - k * 0.4, x + k * 0.14, y]); g.closePath(); fill('#5b4934'); soft([x - k * 0.46, y - k * 0.6, x - k * 0.4, y - k * 0.94, x - k * 0.06, y - k * 1.08, x + k * 0.36, y - k * 0.98, x + k * 0.5, y - k * 0.62, x + k * 0.2, y - k * 0.52, x, y - k * 0.6, x - k * 0.24, y - k * 0.5]); fill(c); g.beginPath(); dice = Math.round(x) + 3; for (let i = 0; i < 13; i++) { const q = x + (i / 12 - 0.5) * k * 0.9, top = y - k * rnd(0.62, 0.78); g.moveTo(q, top); g.quadraticCurveTo(q + 3, top + k * 0.2, q + rnd(-2, 2), top + k * rnd(0.24, 0.5)); } stroke(c2, 3); };
        willow(w * 0.42, 0.86, '#6f9a4e', '#7fae58'); willow(w * 0.9, 1, '#5f8a42', '#6f9c4c');
        g.fillStyle = '#4a3a28'; for (const q of [-17, -5, 7, 18]) g.fillRect(w * 0.66 + q * h / 170, h - 28 * h / 170, 3, 30 * h / 170); house(w * 0.66, h - 26 * h / 170, h / 180, '#8f7a4e', '#5f7a3a');
        g.fillStyle = '#5d7f3d'; g.fillRect(0, h - 4, w, 4); dice = 21; for (let i = 0; i < w / 16; i++) { const x = rnd(w * 0.2, w), t = h - rnd(16, 40); g.beginPath(); g.moveTo(x, h); g.quadraticCurveTo(x + 1, (h + t) / 2, x + rnd(-4, 5), t); stroke('#6c8f3c', 2.2); if (i % 3 === 0) { rr(x - 1.6, t - 2, 5, 13, 2.5); fill('#7a4c28'); } }
      },
      lights(w, h) { lit(w * 0.66, h - 26 * h / 170, h / 180); },
      under(w, h, y) { depths(w, y, 200, [[[0, 0.5], [0.2, 0.4], [0.42, 0.66], [0.58, 0.3], [0.8, 0.4], [0.92, 0.7], [1, 0.6]], [[0, 0.24], [0.3, 0.16], [0.52, 0.3], [0.7, 0.12], [1, 0.36]]], '#14261c'); ground(w, h, y, '#7d6a48', '#4f4530'); g.save(); for (const [x, s] of [[0.42, 1], [0.92, 1.2]]) { for (const [q, l] of [[-30, 60], [-10, 84], [14, 74], [34, 52]]) { g.beginPath(); g.moveTo(x * w + q * 0.3, y - l * s); g.quadraticCurveTo(x * w + q * 0.5, y - 20, x * w + q * s, y + 10); stroke('#4a3a28', 8 * s); stroke('#67533a', 4 * s); } } g.restore(); for (const [x, q, s] of [[0.33, 22, 12], [0.7, 30, 15]]) stone(x * w, y + 8, q, s, '#4f5a48', '#6f8a4e'); },
      plants: [[0.29, 90, 1], [0.31, 62, 0], [0.5, 74, 1], [0.53, 100, 0], [0.62, 56, 1], [0.78, 88, 0], [0.81, 64, 1], [0.97, 70, 0]],
    },
    coral: {
      sky: [['#2f9df5', '#c6f3ff'], ['#5a3f9c', '#ff8f7a'], ['#0d1450', '#3a4f9c']], sea: [['#38cfe0', '#0e5f9c'], ['#c0789c', '#2c2a68'], ['#1f4f98', '#0a1440']], floor: ['#f2dca4', '#c9a868'], weed: ['#2f9a7a', '#55c08a'], dock: ['#d9b36a', '#b48c48', '#7a5a2c'],
      far(w, h) {
        ridge([[0, 0.08], [0.2, 0.08], [0.24, 0.2], [0.32, 0.32], [0.4, 0.22], [0.45, 0.08], [1, 0.08]], w, h, '#8fc7d8'); ridge([[0, 0.06], [0.55, 0.06], [0.62, 0.24], [0.72, 0.4], [0.8, 0.3], [0.9, 0.46], [1, 0.36]], w, h, '#5fb07a'); ridge([[0, 0.05], [0.56, 0.05], [0.66, 0.15], [0.82, 0.2], [1, 0.18]], w, h, '#7cc884');
        g.beginPath(); g.moveTo(w * 0.48, h); g.quadraticCurveTo(w * 0.62, h * 0.86, w * 0.8, h * 0.88); g.lineTo(w, h * 0.86); g.lineTo(w, h); g.closePath(); fill('#ffe6ac');
        palmTree(w * 0.72, h * 0.93, h * 0.5, 0.18); palmTree(w * 0.93, h * 0.92, h * 0.62, -0.22); palmTree(w * 0.33, h * 0.98, h * 0.2, 0.12); const s = h / 180, x = w * 0.82, y = h * 0.92; g.save(); g.translate(x, y); g.scale(s, s); g.beginPath(); g.moveTo(0, 6); g.lineTo(-3, -26); stroke('#fff', 2.4); for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(-3, -30); g.arc(-3, -18, 20, Math.PI + i * Math.PI / 6, Math.PI + (i + 1) * Math.PI / 6); g.closePath(); fill(i % 2 ? '#fff' : '#ff5c6e'); } g.restore();
        g.fillStyle = '#2f9fd0'; g.fillRect(0, h - 3, w * 0.5, 3);
        for (const q of [0.6, 0.87]) { g.beginPath(); g.moveTo(q * w, h * 0.96); g.lineTo(q * w, h * 0.96 - 24); stroke('#6e4a2c', 3); }
      },
      lights(w, h) { for (const q of [0.6, 0.87]) { glow(q * w, h * 0.96 - 28, 30, '#ffb02e', 0.8); el(q * w, h * 0.96 - 28, 3.4, 5.4); fill('#ffe14a'); } },
      under(w, h, y) { depths(w, y, 190, [[[0, 0.36], [0.14, 0.5], [0.24, 0.3], [0.36, 0.5], [0.42, 0.34], [0.58, 0.2], [0.7, 0.62], [0.78, 0.44], [0.9, 0.6], [1, 0.42]], [[0, 0.16], [0.3, 0.26], [0.5, 0.1], [0.68, 0.34], [0.84, 0.16], [1, 0.3]]], '#0a4a86'); ground(w, h, y, '#f2dca4', '#c9a868'); for (const [x, q, s] of [[0.36, 34, 22], [0.7, 44, 26], [0.94, 36, 24]]) stone(x * w, y + 9, q, s, '#8a7fb0', '#b0a4d4'); for (const [x, q, c, c2] of [[0.33, 58, '#ff6f91', '#ff9ab0'], [0.4, 44, '#ffb02e', '#ffd257'], [0.58, 50, '#a56bf0', '#c79aff'], [0.68, 66, '#ff7a4a', '#ffa47a'], [0.75, 46, '#ff6fc0', '#ffa3da'], [0.9, 60, '#ffb02e', '#ffd257'], [0.97, 48, '#ff6f91', '#ff9ab0']]) coralTree(x * w, y + 8, q, c, c2); for (const [x, c] of [[0.47, '#ff8a5a'], [0.84, '#ff6f91']]) { g.save(); g.translate(x * w, y + 11); spark5(0, 0, 9); fill(c); stroke('#b0452e', 1.6); g.restore(); } for (const [x, r] of [[0.52, 13], [0.8, 10]]) { el(x * w, y + 5, r, r * 0.86); fill('#ffcf5a'); g.beginPath(); for (let i = -2; i < 3; i++) { g.moveTo(x * w + i * r * 0.3 - 2, y - 3); g.quadraticCurveTo(x * w + i * r * 0.3 + 3, y + 5, x * w + i * r * 0.3 - 2, y + 12); } stroke('#e09a2a', 1.6); } },
      plants: [[0.3, 48, 0], [0.44, 40, 1], [0.62, 54, 0], [0.86, 50, 1]],
    },
    ember: {
      sky: [['#8f5a6a', '#ffc48a'], ['#4a2350', '#ff7a4a'], ['#180a24', '#6a2338']], sea: [['#b0604f', '#3a1c30'], ['#a04a4a', '#2a1228'], ['#5a2338', '#12060f']], floor: ['#4a3a44', '#2c2029'], weed: ['#7a2f3a', '#b04a3c'], dock: ['#6a5a66', '#4c3f4a', '#2a2029'],
      far(w, h) {
        ridge([[0, 0.3], [0.12, 0.44], [0.24, 0.3], [0.4, 0.4], [0.55, 0.28], [1, 0.4]], w, h, '#8a5560'); const x = w * 0.66, k = Math.min(w * 0.3, h * 1.5);
        path([x - k, h, x - k * 0.5, h * 0.56, x - k * 0.17, h * 0.27, x + k * 0.17, h * 0.27, x + k * 0.55, h * 0.6, x + k, h]); fill('#5a3a48'); path([x + k * 0.17, h * 0.27, x + k * 0.55, h * 0.6, x + k, h, x + k * 0.2, h, x + k * 0.02, h * 0.46]); fill('#472c3a');
        for (const [q, l, d] of [[-0.05, 0.86, -0.28], [0.08, 0.62, 0.2]]) { g.beginPath(); g.moveTo(x + k * q, h * 0.28); g.bezierCurveTo(x + k * (q + d * 0.2), h * 0.42, x + k * (q + d * 0.3), h * 0.48, x + k * (q + d), h * l); stroke('#e0481c', k * 0.075); stroke('#ff9a2a', k * 0.045); stroke('#ffe14a', k * 0.016); } el(x, h * 0.27, k * 0.17, h * 0.028); fill('#ff9a2a'); el(x, h * 0.27, k * 0.12, h * 0.016); fill('#ffe14a');
        ridge([[0, 0.12], [0.2, 0.2], [0.36, 0.1], [0.5, 0.17], [0.7, 0.09], [0.88, 0.2], [1, 0.14]], w, h, '#3a2632'); const dead = (px, s) => { g.beginPath(); for (const [a, b, c, d] of [[0, 0, 2, -30], [1, -14, -11, -26], [1.6, -21, 13, -34], [2, -30, -4, -44], [2, -30, 9, -45], [-11, -26, -15, -36]]) { g.moveTo(px + a * s, h - 4 + b * s); g.lineTo(px + c * s, h - 4 + d * s); } stroke('#2a1a24', 4 * s); }; dead(w * 0.38, h / 170); dead(w * 0.94, h / 140);
        dice = 3; for (let i = 0; i < w / 34; i++) { const q = rnd(w * 0.2, w), s = rnd(7, 19); path([q - s, h, q - s * 0.4, h - s * 1.1, q + s * 0.1, h - s * 0.7, q + s * 0.5, h - s * 1.3, q + s, h]); fill(i % 2 ? '#2f1e2a' : '#3f2a36'); }
      },
      lights(w, h) { glow(w * 0.66, h * 0.24, h * 0.62, '#ff7a2a', 0.5); },
      under(w, h, y) { depths(w, y, 200, [[[0, 0.4], [0.14, 0.3], [0.2, 0.64], [0.28, 0.34], [0.5, 0.2], [0.6, 0.56], [0.66, 0.7], [0.72, 0.4], [0.9, 0.34], [1, 0.66]], [[0, 0.2], [0.24, 0.3], [0.44, 0.12], [0.62, 0.3], [0.82, 0.14], [1, 0.3]]], '#220d1c'); ground(w, h, y, '#4a3a44', '#2c2029'); for (const [x, q, s] of [[0.35, 36, 30], [0.39, 20, 14], [0.72, 46, 38], [0.79, 24, 17], [0.95, 38, 30]]) { const px = x * w; path([px - q * 0.6, y + 10, px - q * 0.44, y - s * 0.6, px - q * 0.1, y - s, px + q * 0.2, y - s * 0.66, px + q * 0.42, y - s * 0.74, px + q * 0.62, y + 10]); fill('#3a2a36'); path([px - q * 0.44, y - s * 0.6, px - q * 0.1, y - s, px, y + 10, px - q * 0.6, y + 10]); fill('#54404e'); } for (const x of [0.52, 0.86]) { const px = x * w; path([px - 17, y + 10, px - 7, y - 24, px + 7, y - 24, px + 17, y + 10]); fill('#54404e'); } },
      shine(w, h, y) { dice = 17; for (let i = 0; i < w / 70; i++) { let x = rnd(0, w), q = y + rnd(13, 20); g.beginPath(); g.moveTo(x, q); for (let j = 0; j < 5; j++) { x += rnd(8, 17); q += rnd(-4, 5); g.lineTo(x, clamp(q, y + 10, h)); } stroke('rgba(255,110,30,.4)', 7); stroke('#ff9a2a', 2.6); stroke('#ffe14a', 1); } for (const x of [0.52, 0.86]) { el(x * w, y - 24, 7.4, 2.8); fill('#ff9a2a'); } },
      plants: [[0.31, 44, 0], [0.46, 58, 1], [0.6, 40, 0], [0.9, 52, 1]], vents: [0.52, 0.86],
    },
    deep: {
      sky: [['#4a6f9c', '#a9c9dc'], ['#33305f', '#c97a7a'], ['#050920', '#1a2f63']], sea: [['#235a8c', '#061530'], ['#3f3c78', '#080a24'], ['#122a5a', '#02040f']], floor: ['#2f3a5c', '#1a2240'], weed: ['#2a6f8f', '#3fd0c0'], dock: ['#7a7f94', '#565b70', '#2f3346'], dark: 0.45,
      far(w, h) {
        ridge([[0, 0.1], [0.3, 0.1], [0.36, 0.26], [0.42, 0.18], [0.48, 0.1], [1, 0.1]], w, h, '#6f8fae'); const x = w * 0.76, s = h / 190; soft([x - 74 * s, h + 6, x - 60 * s, h - 24 * s, x - 22 * s, h - 40 * s, x + 26 * s, h - 38 * s, x + 66 * s, h - 20 * s, x + 90 * s, h + 6]); fill('#4a566e'); soft([x - 50 * s, h, x - 34 * s, h - 24 * s, x, h - 34 * s, x + 14 * s, h - 20 * s, x - 14 * s, h - 8 * s]); fill('#65738c');
        g.save(); g.translate(x, h - 34 * s); g.scale(s, s); path([-13, 0, -9, -72, 9, -72, 13, 0]); fill('#f4f1ea'); for (const [a, b] of [[-15, -32], [-47, -62]]) { const q = (y) => 13 + y * 4 / 72; path([-q(a), a, -q(b), b, q(b), b, q(a), a]); fill('#d8413c'); } g.fillStyle = '#2f3346'; g.fillRect(-13, -76, 26, 5); g.fillStyle = '#ffe9a0'; g.fillRect(-7, -88, 14, 12); path([-10, -88, 0, -98, 10, -88]); fill('#d8413c'); g.fillStyle = '#2f3346'; g.fillRect(-3.5, -11, 7, 11); g.restore();
        g.save(); g.translate(w * 0.4, h - 2); g.scale(s, s); g.rotate(-0.13); path([-44, 6, -36, -11, 34, -13, 46, 6]); fill('#5b4636'); g.fillStyle = '#7a6048'; g.fillRect(-36, -13, 70, 3); g.beginPath(); g.moveTo(-6, -12); g.lineTo(-6, -60); g.moveTo(-22, -46); g.lineTo(12, -46); stroke('#43352c', 3); path([-20, -45, 10, -45, 13, -22, 4, -27, -4, -20, -12, -26, -19, -21]); fill('#a5a08f'); g.restore();
      },
      lights(w, h) { const x = w * 0.76, s = h / 190; glow(x, h - 116 * s, 46 * s, '#ffe9a0', 0.9); },
      under(w, h, y) { depths(w, y, 230, [[[0, 0.9], [0.08, 0.72], [0.18, 0.76], [0.28, 0.36], [0.44, 0.2], [0.62, 0.3], [0.78, 0.5], [0.86, 0.84], [1, 1]], [[0, 0.5], [0.14, 0.4], [0.3, 0.14], [0.6, 0.1], [0.8, 0.26], [0.92, 0.5], [1, 0.6]]], '#02060f'); ground(w, h, y, '#2f3a5c', '#1a2240'); g.save(); g.translate(w * 0.62, y + 14); g.scale(1.1, 1.1); g.rotate(-0.09); g.globalAlpha = 0.9; path([-70, 0, -58, -34, -30, -26, 26, -26, 58, -44, 74, -4, 60, 6, -58, 6]); fill('#2a2a44'); g.beginPath(); for (let i = 0; i < 7; i++) { g.moveTo(-50 + i * 17, -27); g.lineTo(-47 + i * 16, 4); } stroke('#3b3c5c', 2.6); g.beginPath(); g.moveTo(-10, -26); g.lineTo(-4, -78); g.moveTo(-28, -60); g.lineTo(20, -66); stroke('#2a2a44', 5); for (const q of [-34, -8, 18, 42]) { el(q, -12, 4.4); fill('#0a1026'); } g.restore(); for (const [x, q, s] of [[0.34, 30, 19], [0.88, 40, 25]]) stone(x * w, y + 9, q, s, '#25304e', '#3d4c74'); },
      shine(w, h, y) { for (const [x, c] of [[0.3, '#3fe0d0'], [0.41, '#c77bff'], [0.8, '#3fe0d0'], [0.93, '#ff8fd0']]) for (const [q, l] of [[-9, 20], [0, 30], [9, 17]]) { g.beginPath(); g.moveTo(x * w + q * 0.5, y + 9); g.lineTo(x * w + q, y + 9 - l); stroke('#35507c', 3.4); glow(x * w + q, y + 7 - l, 16, c, 0.75); el(x * w + q, y + 7 - l, 5.4, 4.2); fill(c); } },
      plants: [[0.37, 90, 0], [0.45, 66, 1], [0.76, 100, 0], [0.97, 74, 1]],
    },
  };
  const spark5 = (x, y, r) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, q = i % 2 ? r * 0.45 : r; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); };
  const rr = (x, y, w, h, r) => { r = Math.max(0, Math.min(r, w / 2, h / 2)); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };

  // How the light changes with the hour. n: night (0 to 1), d: evening or morning red (0 to 1).
  const ramp = (v, a, b) => clamp((v - a) / (b - a), 0, 1);
  const lightAt = (h) => ({ n: h < 12 ? 1 - ramp(h, 4.8, 6.4) : ramp(h, 19.7, 21.4), d: h < 12 ? ramp(h, 4.4, 5.6) * (1 - ramp(h, 6, 8.2)) * 0.85 : ramp(h, 16.8, 18.8) * (1 - ramp(h, 20.6, 22)) });
  const three = (list, i, L, grey) => { let c = list[0][i]; if (L.d > 0.01) c = mix(c, list[1][i], L.d); if (L.n > 0.01) c = mix(c, list[2][i], L.n); return grey > 0.01 ? mix(c, L.n > 0.5 ? '#141a2c' : '#74818f', grey) : c; };
  // How dark the clouds of a weather make it, and how much of the sky they fill.
  const GLOOM = { clouds: 0.22, rain: 0.42, storm: 0.6, fog: 0.3, snow: 0.2, ash: 0.34, rainbow: 0.06, lava: 0.12 };
  const COVER = { clear: 0.22, clouds: 0.85, rain: 0.95, storm: 1, fog: 0.4, snow: 0.7, ash: 0.7, rainbow: 0.4, lava: 0.35, aurora: 0, stars: 0 };

  // What a giant does to the light. sky and sea: the colours from the top to the bottom. n and d: as dark or as red as that.
  const OMEN = {
    mythic: { sky: ['#260a1e', '#e0482c'], sea: ['#8a3446', '#1c0a1e'], n: 0.42, d: 0.7 },
    divine: { sky: ['#5fb0ff', '#fff2b8'], sea: ['#7fd6f0', '#2f77b8'], n: 0, d: 0.12 },
    cosmic: { sky: ['#0a0430', '#6a35b0'], sea: ['#4a34b4', '#0b0530'], n: 0.8, d: 0 },
  };

  /* The world around the lake: the place, the hour and the weather, and everything in the picture that moves by itself.
     mood: how much there is of every weather (0 to 1), so that one fades into the next. */
  const world = {
    place: 'pine', hour: 9, sky: 'clear', mood: { clear: 1 }, t: 0, clouds: [], flash: 0, bolt: null, bang: 3, omen: null, fall: [], embers: [], streak: null, wind: 0, shape: '',
    // Straight to this weather, without a change that can be seen.
    set(place, hour, sky) { if (place !== this.place) Arcade.dropLayers((k) => /^fish\/(far|under|sky|swim)/.test(k)); this.place = place; this.hour = hour; this.sky = sky; this.mood = { [sky]: 1 }; this.embers = []; this.streak = null; this.bolt = null; this.flash = 0; },
    // The sky of a giant: it comes and goes slowly. now: at once.
    giant(tier, now) { if (tier) { if (!this.omen || this.omen.tier !== tier) this.omen = { tier, k: 0 }; this.omen.on = true; } else if (this.omen) { this.omen.on = false; if (now) this.omen = null; } },
    of(...ids) { return ids.reduce((s, k) => s + (this.mood[k] || 0), 0); },
    sum(table) { let s = 0; for (const k in this.mood) s += (table[k] || 0) * this.mood[k]; return s; },
    light() { const L = lightAt(this.hour), o = this.omen; if (!o) return L; const w = OMEN[o.tier]; return { n: L.n + (w.n - L.n) * o.k, d: L.d + (w.d - L.d) * o.k }; },
    fit() { // The things that float around fill the new shape of the screen.
      const key = V.W + 'x' + V.H; if (key === this.shape) return; this.shape = key; const n = Math.round(6 + V.W / 120);
      this.clouds = Array.from({ length: n }, (_, i) => ({ x: (i + rand(0, 0.8)) / n * (V.W + 160) - 80, y: rand(0.08, 0.5) * V.SURF, s: rand(0.55, 1.15), v: rand(4, 10), at: (i * 7 % n + 0.5) / n }));
      this.fall = Array.from({ length: Math.round(V.W / (calm() ? 16 : 8)) }, () => ({ x: rand(0, V.W), y: rand(0, V.SURF), v: rand(0.8, 1.25), p: rand(0, TAU) }));
    },
    update(dt) {
      this.fit(); this.t += dt;
      if (this.omen) { const o = this.omen; o.k = clamp(o.k + (o.on ? dt : -dt) / 2.4, 0, 1); if (!o.on && !o.k) this.omen = null; }
      if (!this.mood[this.sky]) this.mood[this.sky] = 0; for (const k in this.mood) { const m = this.mood[k] + (k === this.sky ? dt : -dt) / 2.6; if (m <= 0 && k !== this.sky) delete this.mood[k]; else this.mood[k] = clamp(m, 0, 1); }
      const storm = this.of('storm'); for (const c of this.clouds) { c.x += c.v * (1 + storm * 2) * dt; if (c.x > V.W + 90) { c.x = -110; c.y = rand(0.08, 0.5) * V.SURF; } }
      this.flash = Math.max(0, this.flash - dt * 2.4); if (this.bolt && (this.bolt.life -= dt) <= 0) this.bolt = null;
      if (storm > 0.6 && (this.bang -= dt) <= 0) { // Thunder, never more than one flash in a few seconds.
        this.bang = rand(4, 9); const x = rand(V.W * 0.3, V.W * 0.95), p = [x, 0]; let y = 0, q = x; while (y < V.SURF * 0.8) { y += rand(12, 24); q += rand(-16, 16); p.push(q, y); } this.bolt = { p, life: 0.28 }; this.flash = calm() ? 0.12 : 0.55; snd.thunder();
      }
      const hot = SCENE[this.place].vents ? 0.5 + this.of('lava') * 14 : 0;
      if (hot && Math.random() < dt * hot) { const x = V.W * 0.66, y = V.SURF * 0.26; this.embers.push({ x: x + rand(-8, 8), y, vx: rand(-34, 34), vy: rand(-90, -30) * (0.5 + this.of('lava') * 0.6), life: rand(1, 2.2) }); }
      for (const e of this.embers) { e.x += e.vx * dt; e.y += e.vy * dt; e.vy += 62 * dt; e.life -= dt; } this.embers = this.embers.filter((e) => e.life > 0 && e.y < V.SURF);
      if ((this.of('stars') > 0.6 || (this.omen && this.omen.tier === 'cosmic' && this.omen.k > 0.6)) && !this.streak && Math.random() < dt * 1.3) this.streak = { x: rand(V.W * 0.2, V.W), y: rand(4, V.SURF * 0.35), k: 0 };
      if (this.streak && (this.streak.k += dt * 1.6) > 1) this.streak = null;
    },

    /* ---- The picture ---- */
    colours() {
      const S = SCENE[this.place], L = this.light(), o = this.omen, k = o ? o.k : 0, grey = this.sum(GLOOM) * (1 - L.n * 0.35) * (1 - k * 0.7), wet = grey * 0.5, to = (c, q, i) => (k ? mix(c, OMEN[o.tier][q][i], k * (q === 'sea' ? 0.62 : 1)) : c);
      return { S, L, grey, top: to(three(S.sky, 0, L, grey), 'sky', 0), low: to(three(S.sky, 1, L, grey), 'sky', 1), sea: to(three(S.sea, 0, L, wet), 'sea', 0), deep: to(three(S.sea, 1, L, wet), 'sea', 1) };
    },
    // Changes a few times a second, and faster while the light or the weather changes: then the slow pictures are painted again.
    stamp() { const o = this.omen; return this.place + Math.floor(this.t * (game.nap || Object.keys(this.mood).length > 1 || (o && (o.k < 1 || !o.on)) ? 20 : 4)) + (o ? o.tier : ''); },
    drawSky(c) {
      const { W, SURF } = V, { S, L, grey } = c, t = calm() ? 0 : this.t, far = this.omen ? this.omen.k : 0, dark = L.n * (1 - Math.min(1, grey * 1.5)) * (1 - far); // far: the sky of a giant hides the sun, the moon and the stars.
      put(slowly('skyback', W + 1, SURF + 1, this.stamp(), () => { // One pixel bigger than it has to be, so that no edge ever shows.
        g.fillStyle = shade(0, 0, 0, SURF, c.top, c.low); g.fillRect(0, 0, W + 1, SURF + 1);
        if (dark > 0.03) { g.globalAlpha = dark; put(painted('skystars', W, SURF, () => { dice = 11; for (let i = 0; i < W * SURF / 760; i++) { const r = rnd(0.5, 1.3); el(rnd(0, W), rnd(0, SURF * 0.86), r); fill(fade('#ffffff', rnd(0.35, 0.95))); } }), 0, 0, W, SURF); g.globalAlpha = 1; }
        // The sun goes over the lake from morning to evening, the moon follows it at night.
        const h = this.hour, up = (from, to) => (h - from + (h < from ? 24 : 0)) / (to - from), sun = up(5, 21), moon = up(20.5, 30);
        if (sun < 1) { const x = W * (0.2 + sun * 0.7), y = SURF * (0.98 - Math.sin(sun * Math.PI) * 0.72); g.globalAlpha = (1 - grey * 0.75) * (1 - far); glow(x, y, 74, L.d > 0.5 ? '#ffb46a' : '#fff3b0', 0.75); el(x, y, 18); fill(mix('#fff6c4', '#ffa24a', L.d)); g.globalAlpha = 1; }
        if (moon < 1) { const x = W * (0.24 + moon * 0.6), y = SURF * (0.92 - Math.sin(clamp(moon, 0, 1) * Math.PI) * 0.7); g.globalAlpha = lightAt(h).n * (1 - grey * 0.8) * (1 - far); glow(x, y, 60, '#cfe0ff', 0.5); el(x, y, 15); fill('#f6f3df'); for (const [a, b, r] of [[-5, -4, 3.4], [4, 3, 2.6], [-2, 6, 2]]) { el(x + a, y + b, r); fill('#dcd8bd'); } g.globalAlpha = 1; }
      }), 0, 0, W + 1, SURF + 1);
      if (dark > 0.03) { g.fillStyle = '#fff'; for (let i = 0; i < 7; i++) { g.globalAlpha = dark * (0.35 + 0.65 * Math.abs(Math.sin(t * 1.3 + i * 1.9))); spark((i * 0.137 + 0.06) % 1 * W, (0.08 + (i * 0.31) % 0.5) * SURF, 4.4); g.fill(); } g.globalAlpha = 1; }
      if (this.streak) { const s = this.streak, k = s.k, x = s.x - k * 190, y = s.y + k * 80; g.globalAlpha = Math.sin(k * Math.PI); g.beginPath(); g.moveTo(x, y); g.lineTo(x + 60, y - 25); g.strokeStyle = shade(x, y, x + 60, y - 25, 'rgba(255,255,255,.95)', 'rgba(160,200,255,0)'); g.lineWidth = 2.6; g.lineCap = 'round'; g.stroke(); spark(x, y, 6); fill('#fff'); g.globalAlpha = 1; }
      if (far) this.drawOmen(far, t); this.drawAurora(L); this.drawRainbow();
      const cover = this.sum(COVER) * (far && this.omen.tier !== 'mythic' ? 1 - far * 0.75 : 1), look = L.n > 0.5 ? 3 : L.d > 0.5 ? 2 : grey > 0.3 ? 1 : 0, cloudy = painted('skycloud' + look, 170, 74, () => {
        for (const [x, y, r] of [[40, 48, 22], [70, 34, 28], [106, 38, 25], [134, 50, 18], [84, 52, 22], [58, 54, 18]]) { el(x, y, r * 1.12, r * 0.78); fill('#ffffff'); }
        g.globalCompositeOperation = 'source-atop'; g.fillStyle = shade(0, 14, 0, 74, ...[['rgba(255,255,255,0)', 'rgba(176,212,240,.7)'], ['rgba(160,172,188,.85)', 'rgba(104,116,138,.95)'], ['rgba(255,206,176,.75)', 'rgba(214,120,140,.8)'], ['rgba(52,66,112,.9)', 'rgba(28,36,74,.95)']][look]); g.fillRect(0, 0, 170, 74);
      });
      for (const q of this.clouds) { const a = clamp((cover - q.at) * 5 + 0.5, 0, 1) * 0.92; if (a <= 0) continue; g.globalAlpha = a; g.drawImage(cloudy, q.x - 85 * q.s, q.y - 37 * q.s, 170 * q.s, 74 * q.s); } g.globalAlpha = 1;
      if (this.bolt) { path(this.bolt.p, false); stroke('rgba(200,220,255,.5)', 7); stroke('#ffffff', 2.4); }
      // The land behind the lake, in the colours of the hour and the weather, with its lights on when it gets dark.
      put(slowly('skyland', W + 1, SURF + 1, this.stamp(), () => {
        put(painted('far' + this.place, W + 1, SURF + 1, () => S.far(W + 1, SURF)), 0, 0, W + 1, SURF + 1); g.globalCompositeOperation = 'source-atop';
        for (const [q, a] of [[LAND[0], L.d], [LAND[1], L.n], [L.n > 0.5 ? '#0d1322' : '#8b97a6', grey * 0.42]]) if (a > 0.02) { g.globalAlpha = a; g.fillStyle = q; g.fillRect(0, 0, W + 1, SURF + 1); }
        g.globalCompositeOperation = 'source-over'; const shine = this.place === 'ember' ? Math.max(0.3, L.n * 0.7, this.of('lava')) : Math.max(L.n, L.d * 0.8); if (shine > 0.05) { g.globalAlpha = shine; put(painted('farlights' + this.place, W, SURF, () => S.lights(W, SURF)), 0, 0, W, SURF); } g.globalAlpha = 1;
      }), 0, 0, W + 1, SURF + 1);
      if (this.place === 'deep' && L.n > 0.2) { const s = SURF / 190, x = W * 0.76, y = SURF - 116 * s, a = Math.sin(t * 0.6); g.globalAlpha = L.n * 0.3 * Math.abs(a); g.beginPath(); g.moveTo(x, y); g.lineTo(x + a * W * 0.7, y - 34 * s); g.lineTo(x + a * W * 0.7, y + 40 * s); g.closePath(); g.fillStyle = shade(x, 0, x + a * W * 0.7, 0, 'rgba(255,240,180,.95)', 'rgba(255,240,180,0)'); g.fill(); g.globalAlpha = 1; }
      if (this.place === 'ember') { for (let i = 0; i < 4; i++) { const k = (t * 0.08 + i / 4) % 1; el(W * 0.66 + Math.sin(k * 5 + i) * 10 + k * 30, SURF * (0.22 - k * 0.3), 8 + k * 22, 6 + k * 14); fill('rgba(70,52,66,' + (0.42 * (1 - k)).toFixed(2) + ')'); } for (const e of this.embers) { g.globalAlpha = clamp(e.life, 0, 1); el(e.x, e.y, 2.1); fill('#ffd257'); } g.globalAlpha = 1; }
      if (this.place === 'marsh' && L.n > 0.2) for (let i = 0; i < 12; i++) { const x = (i * 0.0831 + 0.12) % 1 * W + Math.sin(t * 0.5 + i * 2) * 16, y = SURF * (0.52 + 0.4 * ((i * 0.37) % 1)) + Math.cos(t * 0.7 + i) * 8, a = L.n * (0.3 + 0.7 * Math.max(0, Math.sin(t * 1.6 + i * 1.7))); g.globalAlpha = a; glow(x, y, 9, '#e8ff7a', 0.9); el(x, y, 1.5); fill('#fbffd0'); g.globalAlpha = 1; }
    },
    // The sky of a giant. a: how much of it there is.
    drawOmen(a, t) {
      const { W, SURF } = V, tier = this.omen.tier; g.save(); g.globalAlpha = a;
      if (tier === 'cosmic') { // Clouds of light, a lot of stars, and a planet that is far too near.
        put(painted('skycosmic', W + 1, SURF + 1, () => {
          for (const [x, y, r, c, q] of [[0.3, 0.35, 0.34, '#ff4fc0', 0.42], [0.62, 0.2, 0.36, '#6a5bff', 0.5], [0.84, 0.62, 0.3, '#2fc8ff', 0.36], [0.5, 0.7, 0.3, '#c04fff', 0.36], [0.1, 0.7, 0.26, '#3a7bff', 0.34]]) { g.save(); g.translate(x * W, y * SURF); g.scale(1, Math.min(1, SURF / W * 1.6)); glow(0, 0, r * W, c, q); g.restore(); }
          dice = 19; for (let i = 0; i < W * SURF / 420; i++) { el(rnd(0, W), rnd(0, SURF), rnd(0.5, 1.5)); fill(fade(['#ffffff', '#ffe9b0', '#b8e4ff'][i % 3], rnd(0.4, 1))); }
          const r = Math.min(34, SURF * 0.17), x = W * 0.76, y = SURF * 0.36; g.save(); g.translate(x, y); g.rotate(-0.35); const ring = (from, to) => { g.beginPath(); g.ellipse(0, 0, r * 1.9, r * 0.46, 0, from, to); g.strokeStyle = '#ffc8f0'; g.lineWidth = r * 0.2; g.stroke(); }; ring(Math.PI, TAU); el(0, 0, r); fill(shade(-r, -r, r, r, '#8ff0e0', '#3f6be0', '#241a70')); g.save(); el(0, 0, r); g.clip(); for (const [q, l] of [[-0.5, 0.16], [0, 0.22], [0.5, 0.14]]) { g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(-r, q * r, r * 2, l * r); } g.restore(); ring(0, Math.PI); g.restore();
          el(W * 0.42, SURF * 0.2, 9); fill(shade(0, SURF * 0.2 - 9, 0, SURF * 0.2 + 9, '#ffd9a0', '#c0603f'));
        }), 0, 0, W + 1, SURF + 1);
        for (let i = 0; i < 8; i++) { g.globalAlpha = a * (0.3 + 0.7 * Math.abs(Math.sin(t * 1.5 + i * 1.7))); spark((i * 0.131 + 0.05) % 1 * W, (0.08 + (i * 0.37) % 0.7) * SURF, 6); fill('#fff'); }
      } else if (tier === 'divine') { // Beams of light out of the middle of the sky.
        const x = W * 0.6, y = SURF * 0.12; glow(x, y, Math.max(W * 0.4, SURF), '#fff6cf', 0.95); g.save(); g.translate(x, y); g.rotate(t * 0.05); for (let i = 0; i < 14; i++) { g.rotate(TAU / 14); path([0, 0, W, -W * 0.055, W, W * 0.055]); g.fillStyle = 'rgba(255,250,214,.34)'; g.fill(); } g.restore();
        for (let i = 0; i < 12; i++) { const k = (t * 0.07 + i * 0.29) % 1; g.globalAlpha = a * Math.sin(k * Math.PI); spark((i * 0.0871 + 0.1) % 1 * W + Math.sin(t + i) * 8, k * SURF, 5.4); fill(i % 2 ? '#fff' : '#ffd84a'); }
      } else { // Dark clouds, with a fire behind them that flickers.
        const k = 0.75 + 0.25 * Math.sin(t * 2.3) * Math.sin(t * 1.1); g.globalAlpha = a * k; g.save(); g.translate(W * 0.56, SURF); g.scale(1, Math.min(1, SURF / W * 1.5)); glow(0, 0, W * 0.6, '#ffb02e', 0.8); g.restore(); g.globalAlpha = a;
        put(painted('skymythic', W + 60, SURF + 1, (w) => { dice = 23; for (const [y, c] of [[0.02, 'rgba(24,6,20,.95)'], [0.2, 'rgba(52,12,30,.7)'], [0.36, 'rgba(96,22,34,.45)']]) for (let i = 0; i < w / 34; i++) { el(rnd(0, w), y * SURF + rnd(-10, 12), rnd(36, 70), rnd(9, 20)); fill(c); } }), -30 + Math.sin(t * 0.22) * 28, 0, W + 60, SURF + 1);
      }
      g.restore();
    },
    drawAurora(L) {
      const a = this.of('aurora') * Math.max(L.n, 0.25); if (a < 0.02) return; const t = calm() ? 1 : this.t, { W, SURF } = V;
      ['#5cffb0', '#4fd8ff', '#c46bff'].forEach((c, i) => {
        const strip = painted('skyaurora' + i, 4, 100, () => { g.fillStyle = shade(0, 0, 0, 100, fade(c, 0), [0.62, fade(c, 0.6)], [0.86, fade('#e6fff2', 0.75)], fade(c, 0)); g.fillRect(0, 0, 4, 100); }), step = 7;
        for (let x = 0; x < W; x += step) { const u = x / W, y = SURF * (0.3 + 0.1 * i) + Math.sin(u * 5.2 + t * 0.32 + i * 1.7) * SURF * 0.13 + Math.sin(u * 13 - t * 0.5 + i) * SURF * 0.035, h = SURF * (0.4 + 0.16 * Math.sin(u * 17 + t * 0.8 + i * 2)); g.globalAlpha = a * (0.36 + 0.34 * Math.sin(u * 9 - t * 0.6 + i * 2.4) ** 2); g.drawImage(strip, x, y - h, step + 0.6, h); }
      }); g.globalAlpha = 1;
    },
    drawRainbow() { const a = this.of('rainbow'); if (a < 0.02) return; const { W, SURF } = V, r = Math.min(W * 0.4, SURF * 1.06), x = W * 0.56, y = SURF + 14; ['#ff5c6e', '#ffa53c', '#ffe94a', '#5fd66a', '#4fb4ff', '#a56bf0'].forEach((c, i) => { g.beginPath(); g.arc(x, y, r - i * 5, Math.PI, TAU); g.strokeStyle = fade(c, 0.62 * a); g.lineWidth = 5.4; g.stroke(); }); },
    // Everything under the surface that isn't a fish.
    drawSea(c) {
      const { W, H, SURF, BOTTOM } = V, { S, L } = c, t = calm() ? 0 : this.t, up = 150, low = H - BOTTOM + up;
      put(slowly('undersea', W + 1, H - SURF + 1, this.stamp(), () => {
        g.translate(0, -SURF); put(painted('under' + this.place, W + 1, low + 1, () => S.under(W + 1, low + 1, up)), 0, BOTTOM - up, W + 1, low + 1);
        if (L.n > 0.02) { g.globalCompositeOperation = 'source-atop'; g.globalAlpha = L.n; g.fillStyle = 'rgba(8,12,52,.6)'; g.fillRect(0, SURF, W + 1, H - SURF + 1); g.globalAlpha = 1; }
        g.globalCompositeOperation = 'destination-over'; g.fillStyle = shade(0, SURF, 0, BOTTOM, c.sea, c.deep); g.fillRect(0, SURF, W + 1, H - SURF + 1); g.globalCompositeOperation = 'source-over';
        const day = (1 - L.n) * (1 - c.grey * 0.8) * (S.dark ? 0.5 : 1); if (day > 0.05) for (let i = 0; i < Math.round(W / 90); i++) this.ray(90 + i * 92 + Math.sin(t * 0.5 + i) * 14, SURF, BOTTOM - 40, 0.13 * day);
        g.fillStyle = shade(0, SURF, 0, BOTTOM, fade(c.deep, 0), fade(c.deep, 0.5)); g.fillRect(0, SURF, W + 1, BOTTOM - SURF);
      }), 0, SURF, W + 1, H - SURF + 1);
      if (S.shine) { g.globalAlpha = 0.78 + 0.22 * Math.sin(t * 1.5); put(painted('under' + this.place + 's', W, low, (w, h) => { S.shine(w, h, up); glow(w * 0.5, up + 20, w * 0.4, this.place === 'deep' ? '#2fb8d8' : '#ff6a24', 0.13); }), 0, BOTTOM - up, W, low); g.globalAlpha = 1; }
      this.weeds(S, W, BOTTOM, BOTTOM - SURF, L.n > 0.5, c.deep);
      if (S.vents) for (const x of S.vents) for (let i = 0; i < 5; i++) { const k = (t * 0.22 + i / 5) % 1; el(x * W + Math.sin(k * 9 + i) * 7, BOTTOM - 26 - k * (BOTTOM - SURF - 40), 1.6 + k * 2.6); fill('rgba(255,190,120,' + (0.5 * (1 - k)).toFixed(2) + ')'); }
    },
    // A ray of sunlight that falls into the water, from y down to end. a: how bright.
    ray(x, y, end, a) { path([x, y, x + 30, y, x - 26, end, x - 78, end]); g.fillStyle = shade(0, y, 0, end, 'rgba(255,255,255,' + a.toFixed(3) + ')', 'rgba(255,255,255,0)'); g.fill(); },
    // The water plants of a place sway along the bottom. high: how deep the water is.
    weeds(S, w, y, high, dark, deep) {
      const t = calm() ? 0 : this.t; for (const [x, h, k] of S.plants) { const px = x * w, q = h * 1.35 * high / 334, a = Math.sin(t * 1.3 + x * 40) * 0.12 * q, b = Math.sin(t * 1.3 + x * 40 + 1) * 0.16 * q; for (const s of [-1, 0, 1]) { const l = q * (s ? 0.66 : 1); g.beginPath(); g.moveTo(px + s * 4, y + 8); g.quadraticCurveTo(px + s * 9 + a, y - l * 0.5, px + s * 11 + b, y - l); stroke(dark ? mix(S.weed[k], '#0a1440', 0.5) : deep ? mix(S.weed[k], deep, 0.3) : S.weed[k], s ? 3 : 4.2); } }
    },
    // The surface: a bright line with waves, glints of the sun or the moon, and what floats on it.
    wave(x) { const s = 1.2 + this.of('storm') * 2.6 + this.of('rain') * 0.6; return Math.sin(x * 0.06 + this.t * 2) * s + Math.sin(x * 0.023 - this.t * 1.3) * s * 0.6; },
    drawSurface(c) {
      const { W, SURF } = V, { L } = c; g.beginPath(); g.moveTo(0, SURF + 3 + this.wave(0)); for (let x = 0; x <= W + 6; x += 6) g.lineTo(x, SURF + this.wave(x) - 1.6); for (let x = W + 6; x >= 0; x -= 12) g.lineTo(x, SURF + this.wave(x) + 2.4); g.closePath(); fill('rgba(255,255,255,' + (0.42 - L.n * 0.18).toFixed(2) + ')');
      const h = this.hour, sun = h > 5 && h < 21, k = sun ? (h - 5) / 16 : (h - 20.5 + (h < 20.5 ? 24 : 0)) / 9.5, sx = W * (sun ? 0.2 + k * 0.7 : 0.24 + k * 0.6); g.globalAlpha = (1 - c.grey) * 0.62; g.fillStyle = sun ? '#fff4c0' : '#dfe9ff'; for (let i = 0; i < 7; i++) { const w = 30 - i * 3.4; g.fillRect(sx - w / 2 + Math.sin(this.t * 2 + i) * 5, SURF + 6 + i * 5, w, 2); } g.globalAlpha = 1;
      if (this.omen) { g.globalAlpha = this.omen.k * 0.5; g.fillStyle = shade(0, SURF, 0, SURF + 80, { mythic: 'rgba(255,96,40,.75)', divine: 'rgba(255,250,200,.95)', cosmic: 'rgba(214,110,255,.8)' }[this.omen.tier], 'rgba(255,255,255,0)'); g.fillRect(0, SURF, W, 80); g.globalAlpha = 1; }
      const fire = this.of('lava'), a = this.of('aurora') * L.n; if (fire > 0.02 || a > 0.02) { g.globalAlpha = Math.max(fire * 0.5, a * 0.4); g.fillStyle = shade(0, SURF, 0, SURF + 60, fire > a ? 'rgba(255,120,40,.8)' : 'rgba(92,255,176,.7)', 'rgba(255,255,255,0)'); g.fillRect(0, SURF, W, 60); g.globalAlpha = 1; }
      if (this.place === 'marsh') for (const [x, s, f] of [[0.36, 1, 1], [0.41, 0.7, 0], [0.62, 0.9, 0], [0.8, 1.1, 1], [0.85, 0.75, 0]]) { const px = x * W, y = SURF + this.wave(px) - 1; el(px, y, 17 * s, 4.4 * s); fill(L.n > 0.5 ? '#27573a' : '#4f9a3c'); stroke(L.n > 0.5 ? '#173a28' : '#2f6a28', 1.6); if (f) { for (const q of [-0.9, -0.3, 0.3, 0.9]) { el(px + 3 + Math.sin(q) * 5, y - 6 - Math.cos(q) * 3, 2.6, 5, q); fill(L.n > 0.5 ? '#c79ab8' : '#ffb3d9'); } el(px + 3, y - 5, 2.2); fill('#ffd257'); } }
      if (this.place === 'frost') for (const [x, w] of [[0.44, 34], [0.62, 24], [0.79, 44], [0.95, 28]]) { const px = x * W + Math.sin(this.t * 0.2 + x * 9) * 5, y = SURF + this.wave(px); path([px - w / 2, y - 5, px + w / 2, y - 6, px + w / 2 - 4, y + 4, px + w * 0.1, y + 9, px - w / 2 + 6, y + 5]); fill(L.n > 0.5 ? '#6f96c4' : '#bfe6fb'); rr(px - w / 2 - 1, y - 8, w + 2, 5, 2.4); fill(L.n > 0.5 ? '#b4c9ea' : '#ffffff'); }
      if (this.place === 'coral' || this.place === 'deep') { const px = W * 0.9, y = SURF + this.wave(px); g.save(); g.translate(px, y); g.rotate(Math.sin(this.t * 1.4) * 0.12); el(0, 0, 8, 7); fill('#ff5c4a'); stroke(INK, 1.8); g.fillStyle = '#fff'; g.fillRect(-7.4, -1.6, 14.8, 3); g.beginPath(); g.moveTo(0, -7); g.lineTo(0, -14); stroke(INK, 2); if (L.n > 0.3) glow(0, -15, 16, '#ff7a5a', 0.4 + 0.4 * Math.sin(this.t * 3)); el(0, -15, 2.4); fill('#ffd257'); g.restore(); }
    },
    // What falls out of the sky, over the land and the fisher.
    drawFall(c) {
      const { W, SURF } = V, t = this.t, rain = this.of('rain') + this.of('storm') * 1.2, snow = this.of('snow'), ash = this.of('ash'), fog = this.of('fog');
      if (rain > 0.02) { g.beginPath(); const s = this.of('storm') * 5; this.fall.forEach((f, i) => { if (i / this.fall.length > rain) return; const y = (f.y + t * 420 * f.v) % (SURF + 14), x = (f.x + 900 - t * (60 + s * 20)) % W; g.moveTo(x, y - 12); g.lineTo(x - 2 - s, y); }); g.globalAlpha = 0.6; stroke('#d6ebff', 1.3); g.globalAlpha = 1; g.beginPath(); for (let i = 0; i < W / 26; i++) { const k = (t * 1.7 + i * 0.37) % 1, x = (i * 97 + Math.floor(t * 1.7 + i * 0.37) * 53) % W; if (i / (W / 26) > rain) break; g.moveTo(x + k * 9, SURF + 1.4); g.ellipse(x, SURF + 1.4, k * 9, k * 2.2, 0, 0, TAU); } g.globalAlpha = 0.45; stroke('#ffffff', 1); g.globalAlpha = 1; }
      if (snow > 0.02 || ash > 0.02) { const dot = painted('skyflake' + (ash > snow ? 'a' : 's'), 8, 8, () => { el(4, 4, 3.4); fill(ash > snow ? 'rgba(74,64,76,.9)' : 'rgba(255,255,255,.95)'); }); const a = Math.max(snow, ash); this.fall.forEach((f, i) => { if (i / this.fall.length > a) return; const y = (f.y + t * (ash > snow ? 26 : 40) * f.v) % (SURF + 4), x = (f.x + Math.sin(t * 0.9 + f.p) * 16 + W) % W, r = 1.8 + (i % 4) * 0.75; g.drawImage(dot, x - r, y - r, r * 2, r * 2); }); }
      if (fog > 0.02) { const puff = painted('skyfog' + (c.L.n > 0.5 ? 'n' : 'd'), 200, 70, () => { g.scale(1, 0.35); const q = g.createRadialGradient(100, 100, 0, 100, 100, 100), k = c.L.n > 0.5 ? '#8ea4b8' : '#f4faf6'; q.addColorStop(0, fade(k, 0.85)); q.addColorStop(0.6, fade(k, 0.4)); q.addColorStop(1, fade(k, 0)); g.fillStyle = q; g.fillRect(0, 0, 200, 200); }); g.globalAlpha = fog * 0.32; g.fillStyle = c.L.n > 0.5 ? '#5a7084' : '#e8f2ee'; g.fillRect(0, 0, W, SURF); for (let i = 0; i < 9; i++) { const w = W * 0.5 + (i % 3) * 60, x = ((i * 0.23 * W + t * (6 + i % 4 * 3)) % (W + w)) - w; g.globalAlpha = fog * 0.6; g.drawImage(puff, x, SURF * (0.3 + (i % 5) * 0.15), w, 64); } g.globalAlpha = 1; }
      if (this.flash > 0) { g.fillStyle = 'rgba(226,236,255,' + (this.flash * 0.6).toFixed(2) + ')'; g.fillRect(0, 0, W, SURF); }
    },
    drawDock() {
      const { DOCK, DECK, SURF, H } = V, S = SCENE[this.place], [a, b, d] = S.dock, L = this.light(), deep = Math.min(H - 60, SURF + 130);
      for (const x of [20, DOCK - 18]) { rr(x, DECK, 10, deep - DECK, 3); fill(d); stroke(INK, 2); g.fillStyle = 'rgba(14,40,80,.45)'; g.fillRect(x + 1, SURF + 2, 8, deep - SURF - 3); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x + 1.5, DECK + 8, 2, SURF - DECK - 8); }
      rr(-8, DECK, DOCK + 8, 11, 3); fill(b); stroke(INK, 2.2); g.fillStyle = a; g.fillRect(0, DECK + 1.2, DOCK - 2, 4); g.fillStyle = 'rgba(28,20,51,.4)'; for (let x = 14; x < DOCK - 4; x += 17) g.fillRect(x, DECK + 1, 1.6, 9);
      if (S.snow) { rr(-8, DECK - 3, DOCK + 7, 6, 3); fill('#ffffff'); for (const x of [10, 38, 62, DOCK - 8]) { path([x - 3, DECK + 10, x + 3, DECK + 10, x, DECK + 19]); fill('#dff4ff'); } }
      // A lantern that is lit when it gets dark.
      const y = DECK - 50; g.beginPath(); g.moveTo(6, DECK); g.lineTo(6, y - 8); g.lineTo(18, y - 8); stroke(INK, 5); stroke(b, 2.6); const k = Math.max(L.n, L.d * 0.6, S.dark || 0); if (k > 0.05) { g.globalAlpha = k; glow(18, y + 5, 46, '#ffd257', 0.6); g.globalAlpha = 1; } rr(13, y - 3, 10, 14, 3); fill(k > 0.3 ? '#ffe58a' : '#dcecf4'); stroke(INK, 2); path([11, y - 2, 18, y - 9, 25, y - 2]); fill(d); stroke(INK, 1.8);
    },
  };

  /* ---------- 7. The game ----------
     mode: menu, adv (the adventure) or round (60 seconds). panel: what lies over the lake, see section 9. The lake itself goes
     through these states: aim, charge, fly, sink, wait, fight, lift, show, lost, and done at the end of a round. */
  const $ = Arcade.$;
  const game = {
    get W() { layout(); return V.W; }, get H() { return V.H; },
    color: 'var(--cyan)', title: 'Fishing', label: 'Points', quietScore: true,
    intro: 'Find every fish in six places, or play one quick round for points.',
    hint: 'Hold <kbd>Space</kbd> (or touch) to cast, tap to hook, hold to reel. <kbd>P</kbd> to pause',
    mode: 'menu', linked: false, panel: null, news: [], part: 1, partT: 0, next: 'clear', missed: {}, streak: 0, caughtToday: 0, t: 0,

    reset() {
      load();
      // A "Beat my score" link is about points, so it goes straight to the round. Only the first time: after that the menu is back.
      const q = new URLSearchParams(location.search);
      if (!this.linked && q.get('play') === 'fishing' && q.has('beat')) { this.linked = true; this.mode = 'round'; }
      if (this.mode === 'round') this.startRound(); else this.toMenu();
    },
    stop() { this.mode = 'menu'; this.panel = null; this.news = []; ctx.canvas.style.cursor = ''; },
    // js/arcade.js calls this right before reset() when Fishing is played in a match between two friends (Jurtu Rivals): that is
    // always a round, and until it is over there is no way back to the menu.
    forTry() { this.linked = true; this.mode = 'round'; },
    get mayLeave() { return !(Arcade.trying && Arcade.trying()); },
    // The words above the score on the site's own bar: points in a round, the fish you know everywhere else.
    // In a match between two friends the bar already says whose score is the one to beat.
    labels() { const r = this.mode === 'round', a = $('#slabel'), b = $('#blabel'); if (this.mayLeave) { if (a) a.textContent = r ? 'Points' : 'Fish found'; if (b) b.textContent = r ? 'Best' : '60 s best'; } setScore(r ? this.score : found()); },
    // The round has a shape of its own (400 x 560), so the canvas gets the new shape when the mode changes.
    shape() { const w = V.W, h = V.H; V.iw = 0; layout(); if (V.W !== w || V.H !== h) window.dispatchEvent(new Event('resize')); },
    repaint() { Arcade.dropLayers((k) => /^fish\/(kept|letter|back)/.test(k)); if (this.fish && !Arcade.playing()) try { this.draw(); } catch (e) {} },
    get adv() { return this.mode !== 'round'; },

    // Everything of the lake back to the start: no line out, new fish.
    lake() {
      this.state = 'aim'; this.held = false; this.heldT = 0; this.charge = 0; this.chargeT = 0; this.waitT = 0;
      this.lure = null;        // { bx, by: float; hx, hy: hook; tx: landing x; ft: flight time }.
      this.eng = null;         // The fish that is interested in, nibbling or hooked on the line.
      this.fish = []; this.parts = []; this.ripples = []; this.bubbles = [];
      this.thing = null; this.thingT = 0; // An old boot or a treasure chest on the bottom: { kind, x, y }.
      this.msg = null;         // Big message in the middle: { a, b, color, life }.
      this.toast = null; this.shake = 0; this.flash = 0; this.clicks = 0; this.landed = null; this.card = null; this.nap = 0; this.glee = 0;
      this.secretT = 0; this.rumourT = 0; this.topT = 0;
      this.bt = null;          // The fight with a giant, see battle().
      if (this.hunt) { this.hunt.f = null; this.hunt.place = ''; } // It swims in again.
    },
    toMenu() {
      this.mode = 'menu'; this.panel = null; this.news = []; this.lake(); this.shape(); this.sel = ''; this.keys = false;
      this.arrive(me.w, true); this.labels();
    },
    startAdventure(place) {
      if (place && openPlace(place) && place !== me.w) { me.w = place; save(true); }
      this.mode = 'adv'; this.panel = null; this.lake(); this.shape(); this.arrive(me.w); this.labels(); this.firstCast = !me.m.fish;
      const r = rumour(); if (r.at === me.w && !r.done) this.tell(FISH[r.id].name + ' was seen here today!', 'rumour');
    },
    startRound() {
      this.mode = 'round'; this.panel = null; this.lake(); this.shape();
      this.t = 0;              // Seconds since the round started (also drives animations).
      this.left = ROUND;       // Seconds left.
      this.score = 0; this.count = 0;
      this.caught = {};        // How many of each kind this round.
      this.best = null;        // Biggest catch by points.
      this.ticked = 0; this.firstCast = true; this.fresh = 0;
      this.thing = { kind: 'boot', x: rand(170, 360), y: V.BOTTOM - 6 };
      world.set('pine', 8, 'clear'); world.giant(null, true);
      for (let i = 0; i < 9; i++) this.spawn(rand(V.DOCK + 40, V.W - 20));
      this.labels();
    },
    // At a place: its weather, its fish.
    arrive(id) {
      if (world.place !== id || !this.came) { this.came = true; this.missed = {}; if (!me.m.fish) { this.part = 1; this.partT = 0; } world.set(id, this.hour(), me.m.fish ? this.roll(id, this.part) : 'clear'); this.next = this.roll(id, (this.part + 1) % 4); }
      this.fish = []; for (let i = 0; i < this.crowd(); i++) this.spawn(rand(V.DOCK + 50, V.W - 20));
      if (id === 'pine' && !me.m.boot) this.thing = { kind: 'boot', x: this.bed(), y: V.BOTTOM - 6 };
    },

    /* ---------- The hours and the weather ---------- */
    hour() { const p = PARTS[this.part]; return (p.from + (p.to - p.from) * clamp(this.partT / p.secs, 0, 1)) % 24; },
    roll(id, part) { // The weather of one part of the day. What did not come for a while gets more likely, and so does what a new fish waits for.
      const table = placeOf(id).sky[PARTS[part].id], ask = Object.entries(table).map(([k, w]) => [k, w * (1 + 0.5 * (this.missed[k] || 0)) * (pageOf(id).some((f) => FISH[f].sky === k && !has(f)) ? 1.4 : 1)]);
      let r = rand(0, ask.reduce((s, a) => s + a[1], 0)), sky = ask[0][0]; for (const [k, w] of ask) { r -= w; if (r <= 0) { sky = k; break; } }
      for (const k in table) this.missed[k] = k === sky ? 0 : (this.missed[k] || 0) + 1; return sky;
    },
    nextPart() {
      this.part = (this.part + 1) % 4; this.partT = 0; const was = world.sky; world.sky = this.next; this.next = this.roll(world.place, (this.part + 1) % 4);
      if (!this.part) { me.m.days++; save(); this.dayDone(); }
      // Fish that do not like it now swim away, the ones that were waiting for it come.
      for (const f of this.fish) if (!f.rumour && !f.giant && f !== this.eng && !this.fits(f.kind)) f.leave = true;
      const p = PARTS[this.part], w = WEATHER[world.sky].name, fresh = this.mode === 'adv' && pageOf(world.place).find((id) => !has(id) && FISH[id].tier !== 'secret' && (FISH[id].sky || FISH[id].when) && this.fits(id));
      if (this.mode === 'adv') this.tell((was === world.sky ? p.name : p.name + ': ' + w) + (fresh ? '. Something new is here!' : ''), signOf(world.sky, p.id), fresh ? 4 : 2.4);
    },
    // A day at the lake counts as a finished game, for the streak and the badges (js/progress.js).
    dayDone() { if (this.caughtToday) { this.caughtToday = 0; Arcade.ended(0); } },
    rest() { if (this.state !== 'aim' || this.nap) return; this.nap = 0.001; this.napFrom = this.hour(); this.napTo = PARTS[(this.part + 1) % 4].from; if (this.napTo < this.napFrom) this.napTo += 24; snd.note(392, 0.3, 'sine', 0.05); snd.note(294, 0.5, 'sine', 0.05, 0.22); },
    fits(id) {
      const f = FISH[id], p = PARTS[this.part].id, h = world.hour, s = season();
      if (f.at !== world.place && f.at !== s.id) return false;
      if ((f.when === 'day' && p === 'night') || (f.when === 'night' && p !== 'night') || (f.when === 'eve' && p !== 'eve') || (f.when === 'midnight' && h > 1.6 && h < 23)) return false;
      return !f.sky || f.sky === world.sky;
    },

    /* ---------- Fish coming and going ---------- */
    crowd() { return !this.adv ? 9 : this.hunt && this.hunt.f ? 5 : clamp(Math.round((V.W - V.DOCK) / 46), 8, 15); }, // The others keep away from a giant.
    spawn(x) {
      let kind, size = rand(0.85, 1.2);
      if (this.adv) {
        const bait = me.g, ask = IDS.filter((id) => FREE[id].w && this.fits(id) && !(TOP.includes(FISH[id].tier) && this.fish.some((f) => f.kind === id)));
        const like = (id) => FREE[id].w * (FISH[id].sky ? 2 : 1) * (FISH[id].like === bait ? 2.3 : 1) * (bait === 'lure' && !['common', 'uncommon'].includes(FISH[id].tier) ? 2.2 : 1) * (has(id) ? 1 : 1.35);
        let r = rand(0, ask.reduce((s, id) => s + like(id), 0)); kind = ask[0]; for (const id of ask) { r -= like(id); if (r <= 0) { kind = id; break; } }
        size = 0.85 + 0.35 * (Math.random() < 0.05 ? rand(0.88, 1) : (Math.random() + Math.random() + Math.random()) / 3); // Most are of a middle size, a very big one is rare.
      } else {
        const all = Object.keys(RACE); let total = 0; for (const s of all) total += RACE[s].weight;
        let r = rand(0, total); kind = all[0];
        for (const s of all) { r -= RACE[s].weight; if (r <= 0) { kind = s; break; } }
        // Only one shark at a time, and it is a big lake but not that big.
        if (kind === 'shark' && this.fish.some((f) => f.kind === 'shark')) kind = 'catfish';
      }
      return this.add(kind, size, x);
    },
    band(kind) { const k = stats(kind); return this.adv ? k.y.map((v) => V.SURF + 14 + v * (V.BOTTOM - V.SURF - 26)) : k.depth; },
    add(kind, size, x) {
      const k = stats(kind), [a, b] = this.band(kind);
      const f = {
        kind, size, x: x ?? V.W + 30 + k.len, y: rand(a, b),
        dir: x === undefined ? -1 : (Math.random() < 0.5 ? -1 : 1),
        spd: k.speed * rand(0.8, 1.15), ty: 0, retarget: 0, wob: rand(0, 6),
        state: 'swim', cool: 0, nib: 0, nibT: 0, biteT: 0,
      };
      f.ty = f.y; this.fish.push(f); return f;
    },
    mouth(f) { const k = stats(f.kind); return { x: f.x + f.dir * k.len * f.size / 2, y: f.y + k.ht * f.size * 0.08 }; },

    /* ---------- The giants ----------
       hunt: the visit that is going on. { start: which visit, tier, id: who comes here, place, f: the giant when it is in the lake,
       t: seconds since its shadow showed up, tries: how often it will still bite, over: it is gone again. } */
    giants(dt) {
      const v = visit(), menu = this.mode === 'menu'; let h = this.hunt;
      if (!menu && ready()) { // A minute before, everybody hears about it.
        const soon = visits().sort((a, b) => a.next - b.next)[0], at = soon.start + GIANTS[soon.tier].every;
        if (soon.next < 1 && this.told !== at) { this.told = at; this.tell('A ' + TIERS[soon.tier].name + ' fish comes in ' + (soon.next > 0.8 ? '1 minute' : Math.ceil(soon.next * 60) + ' seconds') + '!', 'clock', 5); snd.bell(); }
      }
      if (v && ready() && !(h && h.start === v.start) && !(h && h.f && h.f === this.eng)) h = this.hunt = { start: v.start, tier: v.tier, n: v.n, tries: TRIES, over: false, place: '' };
      if (!h) { world.giant(null); return; }
      if (!h.over && h.place !== world.place) { h.place = world.place; h.id = comes(h.tier, h.n, h.place); h.f = null; h.t = 0; }
      const late = !v || v.start !== h.start, busy = h.f && (h.f === this.eng || this.bt);
      if (!h.over && (late || h.tries < 1) && !busy) {
        h.over = true; if (h.f) { h.f.leave = true; h.f.state = 'swim'; h.f.dir = 1; if (!menu && late) this.tell(FISH[h.id].name + ' swims away. It will be back!', 'clock', 4.5); } h.f = null;
      }
      world.giant(h.over ? null : h.tier); if (h.over || h.f) return;
      // First the sky changes and a big shadow swims by, then it is there.
      if (menu) { if (!h.t) h.f = this.addGiant(h, rand(V.DOCK + 120, V.W - 40)); return; }
      if (!h.t) { snd.omen(); this.shake = 0.5; this.toast = null; if (!this.msg) this.say('Something is coming...', '', '#ffffff', 2.6); for (const f of this.fish) if (f !== this.eng && !f.rumour && Math.random() < 0.6) { f.leave = true; f.dir = 1; } }
      if (!['fight', 'lift', 'show'].includes(this.state) || h.t < 3) h.t += dt; if (h.t < 4.6) return;
      const T = TIERS[h.tier], left = Math.max(1, Math.round(v.left)); h.f = this.addGiant(h); snd.giant(h.tier); this.shake = 0.3;
      this.say(T.name.toUpperCase() + '!', FISH[h.id].name + ' is here', T.c2, 3); this.tell('It stays for ' + left + (left > 1 ? ' minutes. ' : ' minute. ') + (h.tries > 1 ? 'You have ' + h.tries + ' tries!' : 'One more try!'), 'clock', 5.5);
    },
    // How big a giant is painted. The lake of a phone is narrow, the one of a phone on its side is not deep.
    giantSize: () => clamp(Math.min(V.W / 420, (V.BOTTOM - V.SURF) / 285), 0.8, 1.35),
    addGiant(h, x) { const f = this.add(h.id, this.giantSize(), x); f.giant = true; f.cm = 0.85 + 0.35 * (Math.random() + Math.random() + Math.random()) / 3; if (x === undefined) f.x = V.W + stats(h.id).len * 0.8; f.dir = -1; return f; },
    // A giant fights in its own way. How far out it is goes from 1 to 0, so that it takes as long on a phone as on a big screen. At
    // the dock it loses a heart, breaks free and races out again, and every time it is angrier. The green part of the bar moves around.
    // hearts, far, c and w: the middle and the width of the green part, v: how fast it moves, to: where it goes, turn: for how long,
    // warn: seconds until it pulls, dash: seconds that it still races out.
    battleFor(f) {
      const T = TIERS[FISH[f.kind].tier], k = GIANTS[FISH[f.kind].tier], calm = FISH[f.kind].like === me.g ? 1 : 0, w = T.zone + calm * 0.03, [a, b] = this.path(f); // It is calmer with the bait it loves.
      return { T, k, runs: T.runs * (1 - calm * 0.17), shake: k.warn + calm * 0.13, hearts: k.hearts, all: k.hearts, far: clamp((f.x - a.x) / (b.x - a.x), 0.45, 1), c: 0.45, w, w0: w, v: 0, to: 0.5, turn: 1, warn: 0, dash: 0 };
    },
    path(f) { const l = stats(f.kind).len * f.size; return [{ x: V.DOCK + 10 + l * 0.5, y: V.SURF + 20 + l * 0.22 }, { x: V.W - l * 0.42, y: V.SURF + (V.BOTTOM - V.SURF) * 0.6 }]; },
    battle(dt) {
      const f = this.eng, b = this.bt, T = b.T, rage = b.all - b.hearts, [near, out] = this.path(f); this.fightT += dt;
      if (b.dash > 0) { // It is loose, and nothing can go wrong until it is far out.
        b.dash -= dt; const k = clamp(1 - b.dash / 1.4, 0, 1); b.far = k * k * (3 - 2 * k); this.tension += (b.c - this.tension) * Math.min(1, dt * 6); this.redT = 0; this.slackT = 0; f.dir = 1;
        if (Math.random() < dt * 22) this.bubbles.push({ x: f.x - 30, y: f.y + rand(-20, 20), r: rand(1.5, 4), life: 2 });
      } else {
        // It pulls every now and then. Before that it shakes its head, so you can be quicker than it.
        if (this.run > 0) this.run -= dt; else if (b.warn > 0) { b.warn -= dt; if (b.warn <= 0) { this.run = rand(0.55, 1.05) * (1 + rage * 0.08); snd.splash(); if (f.y < V.SURF + 90) this.splashAt(f.x, V.SURF, 8, true); } }
        else if (this.fightT > 1 && Math.random() < b.runs * (1 + rage * 0.15) * dt) { b.warn = b.shake; snd.growl(); }
        const running = this.run > 0 ? 1 : 0, pull = T.pull * (1 + rage * 0.05);
        this.tension = clamp(this.tension + ((this.held ? 0.75 + running * pull * 1.2 : -0.8 + running * pull * 0.5) + Math.sin(this.t * 7.3 + f.wob) * 0.1) * dt, 0, 1);
        if (!running) { // While it pulls, the green part stands still.
          b.turn -= dt; if (b.turn <= 0) { b.to = rand(b.w / 2 + 0.17, 0.9 - b.w / 2); b.turn = rand(0.9, 2.2); }
          const most = b.k.sway * (1 + rage * 0.16); b.v += (clamp((b.to - b.c) * 4, -most, most) - b.v) * Math.min(1, dt * 6); b.c += b.v * dt;
        }
        const lo = this.lo(), hi = this.hi();
        if (this.tension > hi) { this.redT += dt * (1 + (this.tension - hi) * 4) * (this.tension >= 1 ? 2 : 1); this.slackT = Math.max(0, this.slackT - dt); }
        else if (this.tension < lo) { if (!running) this.slackT += dt; this.redT = Math.max(0, this.redT - dt); } // While it pulls, the line can't be slack.
        else { this.redT = Math.max(0, this.redT - dt * 0.7); this.slackT = Math.max(0, this.slackT - dt * 0.7); }
        if (this.redT > 0.9) return this.lose('snap'); if (this.slackT > 2) return this.lose('slack');
        b.far = clamp(b.far + (this.held && this.tension >= lo ? -T.reel * (this.tension > hi ? 0.8 : 1) : running ? 0 : 0.02) * dt + (running ? (this.held ? 0.04 : 0.1) * dt : 0), 0, 1); f.dir = running ? 1 : -1;
        if (this.held && this.tension >= lo) { this.clicks += dt * 16; if (this.clicks >= 1) { this.clicks -= 1; snd.click(); } }
        if (Math.random() < dt * (3 + running * 10)) this.bubbles.push({ x: f.x, y: f.y, r: rand(1, 3), life: 2 });
        if (b.far <= 0) {
          b.hearts--; this.splashAt(f.x, V.SURF, 22, true); this.shake = 0.35;
          if (b.hearts < 1) { this.bt = null; return this.land(); }
          b.dash = 1.4; b.c = 0.5; b.v = 0; b.turn = 1.2; b.to = 0.5; b.w = b.w0 * (1 - 0.08 * (b.all - b.hearts)); this.run = 0; b.warn = 0; this.stam = 1; snd.roar();
          this.say('IT BREAKS FREE!', b.hearts > 1 ? b.hearts + ' hearts left' : 'One heart left!', b.hearts > 1 ? '#ffffff' : '#ffe14a', 1.5);
        }
      }
      const k = Math.min(1, dt * 5), x = near.x + (out.x - near.x) * b.far, y = near.y + (out.y - near.y) * b.far; f.x += (x - f.x) * k + Math.sin(this.t * 3 + f.wob) * 16 * dt; f.y += (y - f.y) * k + Math.cos(this.t * 2.3 + f.wob) * 14 * dt;
      f.y = clamp(f.y, V.SURF + 14, V.BOTTOM - 10);
    },
    loseGiant(f, why) {
      const h = this.hunt, left = --h.tries; this.bt = null; this.streak = 0; this.eng = null; this.lure = null; this.state = 'lost'; this.lostT = 1.9;
      if (why === 'snap') { snd.snap(); this.shake = 0.3; } else snd.lost(); f.state = 'flee'; f.dir = 1; f.fleeT = 1.6; f.cool = 3;
      this.say(why === 'snap' ? 'SNAP!' : 'It got away!', left > 1 ? left + ' tries left' : left ? 'One try left!' : 'It has seen enough and swims away', why === 'snap' ? '#ff6b9a' : '#ffc21a', 1.9);
    },
    wonGiant(f) {
      const h = this.hunt, d = { mythic: 'egg', divine: 'rainbow', cosmic: 'rocket' }[h.tier]; h.over = true; h.f = null; me.m.giant++; me.m.visit = Math.max(me.m.visit, h.start);
      if (!me.d.includes(d)) { me.d.push(d); this.news.unshift({ k: 'giant', id: f.kind, prize: d }); } save();
    },

    /* ---------- Input ---------- */
    key(e, down) {
      if (this.panel || this.mode === 'menu') { if (down) this.menuKey(e); return; }
      if (['Space', 'ArrowUp', 'ArrowDown', 'Enter'].includes(e.code)) { if (!(down && e.repeat)) this.input(down); return; }
      if (!down || e.repeat || this.state !== 'aim' || this.nap) return;
      if (this.mode === 'round') { if (e.code === 'KeyM' && this.firstCast && this.mayLeave) this.toMenu(); return; }
      const to = { KeyB: 'bait', KeyF: 'book', KeyA: 'tank', KeyT: 'tank', KeyM: 'map' }[e.code]; if (to) this.show(to); else if (e.code === 'KeyR') this.rest();
    },
    esc() { if (!this.panel) return false; if (this.panel.id !== 'chest' || this.panel.t > 1.5) this.shut(); return true; },
    // Where on the picture a finger landed, or null when it landed beside it (then it can only fish).
    spot(e) { if (!e || e.clientX === undefined || e.target !== ctx.canvas) return null; const r = ctx.canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * V.W, y: (e.clientY - r.top) / r.height * V.H }; },
    press(down, e) {
      if (down) {
        const p = this.spot(e), b = p && hit(p); this.keys = false; this.at = p; this.down = null;
        if (b) { this.down = b; return; }
        if (this.panel || this.mode === 'menu') { if (p && this.panel) this.touch(p); return; }
        this.input(true);
      } else {
        const b = this.down; this.down = null;
        if (b) { const q = this.at && hit(this.at); if (q && q.id === b.id) { snd.tap(); b.go(); } return; }
        if (this.drag) { this.drag = null; save(true); return; }
        this.input(false);
      }
    },
    point(p) {
      this.at = p; if (this.drag) { me.a.d[this.drag] = clamp((p.x - this.tank.x) / this.tank.w, 0.04, 0.96); return; }
      if (!TOUCH) { const b = hit(p); this.hot = b ? b.id : ''; ctx.canvas.style.cursor = b ? 'pointer' : ''; }
    },
    // The game is paused (or the phone takes the finger away) with the rod swung back: the rod comes down again, nothing is cast.
    cancel() { this.down = null; if (this.drag) { this.drag = null; save(true); } if (this.state === 'charge') { this.state = 'aim'; this.charge = 0; this.held = false; } },
    input(down) {
      if (down === this.held) return;
      this.held = down; this.heldT = 0;
      if (down) this.onPress(); else if (this.state === 'charge') this.cast();
    },
    onPress() {
      const s = this.state; if (this.nap) return;
      if (s === 'aim') { this.state = 'charge'; this.charge = 0; this.chargeT = 0; }
      else if (s === 'sink') { this.state = 'wait'; this.lure.stopped = true; snd.nibble(); }
      else if (s === 'wait') {
        const f = this.eng;
        if (f && f.state === 'bite') this.hook(f);
        else if (f && f.state === 'nibble') {
          this.say('Too soon!', 'Wait for the float to go under', '#ffc21a', 1.1);
          snd.tooSoon(); this.scare(f);
        }
      } else if (s === 'show' && this.showT > 0.5) this.go();
    },

    /* ---------- Casting ---------- */
    castTo(p) { return V.DOCK + 44 + p * (V.W - V.DOCK - 70); },
    cast() {
      const p = this.charge, tip = this.tip();
      this.state = 'fly';
      this.lure = { x: tip.x, y: tip.y, sx: tip.x, sy: tip.y, tx: this.castTo(p), ft: 0, dur: 0.45 + p * 0.3 * Math.sqrt(wide()), hx: 0, hy: 0, stopped: false };
      this.firstCast = false; this.toast = null;
      snd.cast();
    },
    splashAt(x, y, n, big) {
      for (let i = 0; i < n; i++) this.parts.push({ x, y, vx: rand(-60, 60) * (big ? 1.6 : 1), vy: rand(-160, -60) * (big ? 1.4 : 1), life: rand(0.4, 0.8), c: Math.random() < 0.5 ? '#ffffff' : '#bfe8ff', s: 2 });
      this.ripples.push({ x, r: 2, life: 1 });
    },

    /* ---------- Bites, hooking and fighting ---------- */
    scare(f) {
      f.state = 'flee'; f.dir = f.x < this.lure.hx ? -1 : 1; if (f.x < V.DOCK + 60) f.dir = 1;
      f.fleeT = 1.2; f.cool = 5;
      if (this.eng === f) this.eng = null;
    },
    hook(f) {
      const k = stats(f.kind);
      this.perfect = f.biteT > k.bite * 0.55; // Pressed in the first part of the bite.
      this.low = this.lure.hy > V.BOTTOM - (V.BOTTOM - V.SURF) * 0.26; // Near the bottom.
      this.eng = f; f.state = 'hooked';
      this.state = 'fight';
      this.tension = 0.45; this.redT = 0; this.slackT = 0;
      this.stam = 1; this.run = 0; this.fightT = 0;
      this.bt = f.giant ? this.battleFor(f) : null;
      this.splashAt(this.lure.bx, V.SURF, 10, false);
      this.shake = 0.15;
      snd.hook();
      if (f.giant && !me.m.giant) this.say('FOLLOW THE GREEN!', 'Let go when it shakes its head', '#b8f05c', 2.4);
      else if (this.perfect && !JUNK[f.kind]) this.say('PERFECT HOOK!', '', '#b8f05c', 0.9);
    },
    // Zones of the tension bar for this fish: slack below lo, green up to hi, red above.
    lo() { return this.bt ? this.bt.c - this.bt.w / 2 : LO; },
    hi() { return this.bt ? this.bt.c + this.bt.w / 2 : LO + stats(this.eng.kind).zone; },
    fight(dt) {
      if (this.bt) return this.battle(dt);
      const f = this.eng, k = stats(f.kind), end = shore();
      this.fightT += dt;
      // The fish makes runs for it, less often as it tires.
      if (this.run > 0) {
        this.run -= dt;
        if (this.run <= 0) { this.stam = Math.max(0.3, this.stam - 0.12); }
      } else if (k.runs && this.fightT > 0.6 && Math.random() < k.runs * (0.35 + 0.65 * this.stam) * dt) {
        this.run = rand(0.5, 1.2) * (0.6 + this.stam * 0.4);
        snd.splash();
        if (f.y < V.SURF + 60) this.splashAt(f.x, V.SURF, 6, false);
      }
      this.stam = Math.max(0.3, this.stam - dt * 0.03);
      const running = this.run > 0 ? 1 : 0, pull = k.pull * (0.55 + 0.45 * this.stam);
      // Holding winds the reel: the line gets tighter. Letting go gives the fish line.
      const wob = Math.sin(this.t * 7.3 + f.wob) * 0.12 * k.pull;
      this.tension += ((this.held ? 0.75 + running * pull * 1.2 : -0.8 + running * pull * 0.5) + wob) * dt;
      this.tension = clamp(this.tension, 0, 1);
      const hi = this.hi();
      if (this.tension > hi) {
        this.redT += dt * (1 + (this.tension - hi) * 4) * (this.tension >= 1 ? 2 : 1);
        this.slackT = Math.max(0, this.slackT - dt);
      } else if (this.tension < LO) {
        this.slackT += dt;
        this.redT = Math.max(0, this.redT - dt);
      } else {
        this.redT = Math.max(0, this.redT - dt * 0.7);
        this.slackT = Math.max(0, this.slackT - dt * 0.7);
      }
      if (this.redT > 0.9) return this.lose('snap');
      if (this.slackT > 2.2) return this.lose('slack');

      // Where the fish goes: towards the dock while you reel, away while it runs.
      const dx = end.x - f.x, dy = end.y - f.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d, far = this.adv ? clamp(V.W / 520, 1, 1.7) : 1; // far: the lake of the adventure can be much wider.
      let move = 0;
      if (this.held && this.tension >= LO) move += k.reel * far * (this.tension > hi ? 0.8 : 1);
      if (running) move -= (k.speed || 0) * 1.1 * (0.5 + 0.5 * this.stam) * (this.held ? 0.35 : 1);
      else if (!this.held) move -= 6;
      f.x += ux * move * dt + Math.sin(this.t * 3 + f.wob) * 18 * dt * (running ? 2 : 1);
      f.y += uy * move * dt + Math.cos(this.t * 2.3 + f.wob) * 10 * dt + (running ? 20 * dt : 0);
      f.x = clamp(f.x, end.x, V.W - 14); f.y = clamp(f.y, V.SURF + 10, V.BOTTOM - 8);
      f.dir = running ? 1 : -1;
      if (this.held && this.tension >= LO) {
        this.clicks += dt * 16;
        if (this.clicks >= 1) { this.clicks -= 1; snd.click(); }
      }
      if (Math.random() < dt * (2 + running * 8)) this.bubbles.push({ x: f.x, y: f.y, r: rand(1, 2.5), life: 2 });
      if (Math.hypot(f.x - end.x, f.y - end.y) < 16) this.land();
    },
    lose(why) {
      const f = this.eng; if (f.giant) return this.loseGiant(f, why);
      if (why === 'snap') { this.say('SNAP!', 'The line was too tight', '#ff6b9a', 1.4); snd.snap(); this.shake = 0.3; }
      else { this.say('It got away!', 'Don\'t let the line go slack', '#ffc21a', 1.4); snd.lost(); }
      if (f.junk) { if (f.kind === 'chest') this.thing = { kind: 'chest', x: this.bed(clamp(f.x, V.DOCK + 60, V.W - 34)), y: V.BOTTOM - 6 }; } // A chest sinks back to the bottom.
      else { f.state = 'flee'; f.dir = 1; f.fleeT = 2; f.cool = 8; }
      this.streak = 0; this.eng = null; this.lure = null;
      this.state = 'lost'; this.lostT = 1.4;
    },
    land() {
      const f = this.eng, k = stats(f.kind);
      this.fish = this.fish.filter((o) => o !== f);
      if (this.adv) this.keep(f); else {
        const cm = Math.round(k.cm[0] + (k.cm[1] - k.cm[0]) * (f.size - 0.85) / 0.35);
        const pts = Math.round(k.pts * f.size * (this.perfect ? 1.25 : 1)), got = f.junk ? {} : this.write(f.kind, cm);
        if (f.junk) { me.m.boot++; save(); }
        this.landed = { kind: f.kind, cm, pts, perfect: this.perfect && pts > 0, ...got, x: f.x, y: f.y, size: f.size };
        if (got.fresh) this.fresh++;
        this.score += pts; setScore(this.score);
        if (!f.junk) {
          this.count++; this.caught[f.kind] = (this.caught[f.kind] || 0) + 1;
          if (!this.best || pts > this.best.pts) this.best = this.landed;
        }
      }
      this.splashAt(f.x, V.SURF, 16, true);
      if (this.landed.kind === 'gold' || this.landed.kind === 'shark' || (this.adv && TOP.includes(this.landed.tier))) this.flash = 0.35;
      snd.landed(f.junk ? 'junk' : FISH[f.kind].tier, this.landed.fresh);
      this.glee = 1.6; this.eng = null; this.lure = null; this.thingT = 0;
      this.state = 'lift'; this.liftT = 0;
    },
    // What is there now, to see afterwards what a catch brought.
    status() { return { bait: BAIT.filter((b) => hasBait(b.id)).map((b) => b.id), place: PLACES.filter((p) => openPlace(p.id)).map((p) => p.id), page: PLACES.filter((p) => full(p.id)).map((p) => p.id), all: LAKE.every(has) }; },
    // Writes a fish down in the book. Says if it is new, and if it is the longest one so far.
    write(id, cm) {
      const old = me.f[id], was = this.status(), known = old || [0, 0, 0], tier = FISH[id].tier; me.f[id] = [known[0] + 1, Math.max(known[1], cm), known[2] || yymmdd()];
      me.m.fish++; if (this.perfect) me.m.perfect++; if (this.low) me.m.deep++; if (cm >= 100) me.m.big++;
      if (this.mode === 'adv') { if (PARTS[this.part].id === 'night') me.m.night++; if (world.sky === 'snow') me.m.snow++; if (WET.includes(world.sky)) me.m.wet++; }
      if (!old && me.a.f.length < room()) { me.a.f.push(id); me.u++; }
      this.brought(was); save(); this.caughtToday++; this.badges(tier);
      return { fresh: !old, record: !!old && known[1] > 0 && cm > known[1], big: cm >= trophy(id), tier };
    },
    brought(was) { // New bait, new places, full pages: cards that show after the catch.
      const now = this.status(), is = (k) => now[k].filter((id) => !was[k].includes(id));
      for (const id of is('page')) { const d = placeOf(id).prize; if (!me.d.includes(d)) me.d.push(d); this.news.push({ k: 'page', id }); }
      for (const id of is('place')) this.news.push({ k: 'place', id }); for (const id of is('bait')) this.news.push({ k: 'bait', id });
      if (now.all && !was.all) this.news.push({ k: 'all' });
    },
    badges(tier) { const n = found(); if (n >= 10) Arcade.stat('fish10'); if (n >= 40) Arcade.stat('fish40'); if (tier === 'legendary') Arcade.stat('legendfish'); if (tier === 'secret') Arcade.stat('secretfish'); if (GIANTS[tier]) Arcade.stat(tier + 'fish'); if (LAKE.every(has)) Arcade.stat('fishall'); },
    // A catch in the adventure.
    keep(f) {
      const id = f.kind, k = stats(id), at = { x: f.x, y: f.y, size: f.size, kind: id };
      if (id === 'boot') { const was = this.status(); me.m.boot++; this.brought(was); save(); this.streak = 0; this.landed = { ...at, cm: cmOf(k.cm, f.size), tier: 'junk' }; return; }
      if (id === 'chest') { this.landed = { ...at, tier: 'junk', cm: 0 }; return; }
      const cm = f.rumour ? cmOf(k.cm, rand(1.2, 1.24)) : cmOf(k.cm, f.cm || f.size), got = this.write(id, cm);
      this.landed = { ...at, cm, perfect: this.perfect && !f.giant, ...got, rumour: !!f.rumour };
      if (got.fresh) this.newInBook = true; this.streak = this.perfect ? this.streak + 1 : 0; if (id === 'dragon') this.streak = 0;
      if (f.rumour) { const prize = !me.d.includes('gold') ? 'gold' : this.pick(CHEST_DECOR.filter((d) => !me.d.includes(d))); me.r++; me.rd = today(); if (prize) me.d.push(prize); save(); this.news.unshift({ k: 'rumour', id, prize }); Arcade.stat('rumourfish'); }
      if (f.giant) this.wonGiant(f);
      if (!me.m.chest && me.m.fish >= 4 && !this.thing) this.drop('chest'); // The first chest comes early, so everybody meets one.
      setScore(found());
    },
    pick: (l) => l[Math.floor(Math.random() * l.length)],
    // What is in a treasure chest: something for the aquarium, or a note about a secret fish. With everything found it is only gold.
    prize() {
      const was = this.status(), notes = PLACES.filter((p) => openPlace(p.id) && !me.n.includes(p.id) && !pageOf(p.id).some((id) => FISH[id].tier === 'secret' && has(id))), things = CHEST_DECOR.filter((d) => !me.d.includes(d));
      const note = notes.length && me.m.chest && (!things.length || Math.random() < 0.5), out = {};
      if (note) { const p = notes.find((q) => q.id === world.place) || notes[0]; me.n.push(p.id); out.note = p.id; } else if (things.length) { out.decor = this.pick(things); me.d.push(out.decor); }
      me.m.chest++; this.brought(was); save(); Arcade.stat('treasure'); return out;
    },
    // Where a boot or a chest lies on the bottom. On a wide screen the buttons are in the middle, and nothing hides behind them.
    bed(x) {
      const { W, DOCK } = V, left = W / 2 - 250, right = W / 2 + 250, a = DOCK + 80, b = W - 34; if (V.tall || right > b - 40) return x || rand(a, b);
      return x && (x < left || x > right) ? x : left > a + 20 && Math.random() < 0.3 ? rand(a, left) : rand(right, b);
    },
    drop(kind) {
      this.thing = { kind, x: this.bed(), y: V.BOTTOM - 6, born: this.t };
      if (kind === 'chest' && me.m.chest < 2) this.tell('A treasure chest! Drop your hook next to it.', 'chest', 6);
    },
    // On to the next cast, after the card with the catch.
    go() {
      if (this.mode === 'round' && this.left <= 0) return this.finish();
      this.state = 'aim'; this.landed = null;
      if (this.mode === 'adv' && this.news.length) this.show('news');
    },
    // Leaving. A round whose last catch still shows after sunset is over, so the score counts. And so does a day in the adventure.
    finishNow() { if (this.mode === 'round') { if (this.left <= 0 && ['fight', 'lift', 'show', 'lost'].includes(this.state)) this.finish(); } else this.dayDone(); },
    finish() {
      if (this.state === 'done') return;
      this.state = 'done'; this.caughtToday = 0;
      const names = Object.keys(RACE).filter((s) => this.caught[s]).map((s) => Arcade.say(this.caught[s] + ' ' + FISH[s].name.toLowerCase()));
      let msg;
      if (!this.count) msg = 'No fish this time. Wait for the float to go under, then press!';
      else msg = 'You caught ' + this.count + ' fish (' + names.join(', ') + ') for ' + this.score + ' points. Biggest: ' + FISH[this.best.kind].name + ', ' + this.best.cm + ' cm.';
      msg += ' Fish book: ' + found() + ' of ' + IDS.length + ' found.';
      over(this.score, msg, 'Sunset!');
    },
    // Looks only: the catch card springs open, the fish wiggles big, then the points and NEW! bounce in one after another.
    cardIn() {
      const c = this.card = { s: 0.4, fish: 1.7, pts: 0, stamp: 2.6, sa: 0 };
      tween(c, { s: 1 }, 520, { ease: 'elastic' });
      tween(c, { fish: 1 }, 700, { delay: 120, ease: 'elastic' });
      tween(c, { pts: 1 }, 420, { delay: 300, ease: 'back' });
      tween(c, { stamp: 1, sa: 1 }, 450, { delay: 480, ease: 'bounce' });
    },
    say(a, b, color, life) { this.msg = { a, b, color, life, max: life }; },
    tell(a, icon, life = 3.4) { this.toast = { a, icon, life, max: life }; },

    /* ---------- Update ---------- */
    update(dt) {
      this.t += dt; this.glee = Math.max(0, this.glee - dt);
      if (this.held) this.heldT += dt;
      world.update(dt); snd.around(dt);
      if (this.adv && !this.panel && !this.nap) this.giants(dt);
      if (this.mode === 'round') {
        const busy = ['fight', 'lift', 'show', 'lost'].includes(this.state);
        if (this.left > 0) {
          this.left = Math.max(0, this.left - dt);
          if (this.left <= 10 && Math.ceil(this.left) !== this.ticked) { this.ticked = Math.ceil(this.left); if (this.left > 0) snd.tick(); }
          if (this.left === 0 && busy) this.say('Last fish!', 'Land it before dark', '#ffc21a', 1.5);
        }
        if (this.left <= 0 && !busy) return this.finish();
        world.hour = 8 + 11.7 * (1 - this.left / ROUND);
      } else if (this.nap) {
        this.nap += dt / 1.7; const k = Math.min(1, this.nap), h = this.napFrom + (this.napTo - this.napFrom) * (k * k * (3 - 2 * k)); world.hour = h % 24;
        if (this.nap >= 1) { this.nap = 0; this.nextPart(); world.hour = this.hour(); }
      } else if (!this.panel) {
        this.partT += dt * (this.mode === 'menu' ? 0.5 : 1); if (this.partT >= PARTS[this.part].secs) this.nextPart(); world.hour = this.hour();
      }
      if (this.panel) this.panelTick(dt);

      // Splashes, ripples and bubbles.
      for (const p of this.parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 420 * dt * (p.star ? 0 : 1); p.life -= dt; }
      this.parts = this.parts.filter((p) => p.life > 0 && !(p.y > V.SURF + 4 && p.vy > 0 && !p.star));
      for (const r of this.ripples) { r.r += 26 * dt; r.life -= dt * 0.9; }
      this.ripples = this.ripples.filter((r) => r.life > 0);
      if (Math.random() < dt * 1.2 * wide()) this.bubbles.push({ x: rand(V.DOCK + 10, V.W), y: V.BOTTOM - 4, r: rand(1, 2), life: 4 });
      for (const b of this.bubbles) { b.y -= 34 * dt; b.x += Math.sin(this.t * 4 + b.r * 9) * 8 * dt; b.life -= dt; }
      this.bubbles = this.bubbles.filter((b) => b.life > 0 && b.y > V.SURF + 2);
      if (this.msg) { this.msg.life -= dt; if (this.msg.life <= 0) this.msg = null; }
      if (this.toast && !this.panel) { this.toast.life -= dt; if (this.toast.life <= 0) this.toast = null; }
      this.shake = Math.max(0, this.shake - dt); this.flash = Math.max(0, this.flash - dt);
      for (const f of this.fish) if ((f.kind === 'gold' || (this.adv && (f.rumour || FISH[f.kind].shiny))) && Math.random() < dt * (f.rumour ? 9 : f.giant ? 12 : 4)) this.parts.push({ x: f.x + rand(-0.4, 0.4) * stats(f.kind).len, y: f.y + rand(-8, 8) * (f.giant ? 5 : 1), vx: 0, vy: -10, life: 0.6, c: f.rumour ? '#ffd23f' : '#fff4b0', s: 2, star: true });

      const s = this.state, L = this.lure;
      if (this.mode === 'menu' || this.panel) { this.swim(dt); return; }
      if (s === 'aim') {
        // Holding since just before the rod was ready counts too. A short tap that only closes the catch card doesn't cast.
        if (this.held && this.heldT > 0.3 && !this.nap) { this.state = 'charge'; this.charge = 0; this.chargeT = 0; }
      } else if (s === 'charge') {
        // The power swings up and down while you hold, so you have to let go at the right time.
        this.chargeT += dt; this.charge = 1 - Math.abs(1 - (this.chargeT * 0.9) % 2);
      } else if (s === 'fly') {
        L.ft += dt; const p = Math.min(1, L.ft / L.dur);
        L.x = L.sx + (L.tx - L.sx) * p; L.y = L.sy + (V.SURF - L.sy) * p - Math.sin(p * Math.PI) * Math.min(V.SURF * 0.75, 50 + (L.tx - L.sx) * 0.25);
        if (p >= 1) {
          this.state = 'sink'; this.waitT = 0; L.bx = L.tx; L.by = V.SURF; L.hx = L.tx; L.hy = V.SURF + 4; L.dip = 0;
          this.splashAt(L.tx, V.SURF, 8, false); snd.plop();
        }
      } else if (s === 'sink') {
        L.hy += 115 * dt;
        if (L.hy >= V.BOTTOM - 8) { L.hy = V.BOTTOM - 8; this.state = 'wait'; }
      } else if (s === 'wait') {
        // Holding winds the line in and drags the hook back towards the dock.
        if (this.held && !(this.eng && this.eng.state === 'bite')) {
          L.bx -= 70 * dt * (this.adv ? Math.sqrt(wide()) : 1); L.hx += (L.bx - L.hx) * Math.min(1, dt * 3); L.hy = Math.max(V.SURF + 8, L.hy - 26 * dt);
          this.clicks += dt * 14; if (this.clicks >= 1) { this.clicks -= 1; snd.click(); }
          if (L.bx < V.DOCK + 12) { this.lure = null; this.eng = null; this.state = 'aim'; if (this.held) { this.state = 'charge'; this.charge = 0; this.chargeT = 0; } }
        }
        this.waitT += dt;
        this.snag(dt); if (this.adv && this.lure) this.lateGuests(dt); // No line any more when it was just wound in all the way.
      } else if (s === 'fight') this.fight(dt);
      else if (s === 'lift') { this.liftT += dt; if (this.liftT > 0.5) { this.state = 'show'; this.showT = 0; this.cardIn(); if (this.landed.kind === 'chest') { this.state = 'aim'; this.landed = null; this.show('chest'); } } }
      else if (s === 'show') { this.showT += dt; const l = this.landed, stay = this.adv && (l.fresh || l.record || TOP.includes(l.tier)); if (this.showT > (stay ? 9 : this.adv ? 2.3 : 1.9)) this.go(); }
      else if (s === 'lost') { this.lostT -= dt; if (this.lostT <= 0) this.go(); }
      if (this.lure && this.lure.dip !== undefined) this.lure.dip = Math.max(0, this.lure.dip - dt * 30);

      this.swim(dt);
    },
    // The old boot and the treasure chest lie on the bottom. Leave the hook next to one and it gets stuck in it.
    snag(dt) {
      const L = this.lure, b = this.thing; if (this.adv && b && b.kind === 'boot' && this.t - (b.born || 0) > 50 && me.m.boot) { this.thing = null; return; } // An old boot drifts away after a while. A chest never does.
      if (!L || !b || this.eng || this.held) { this.thingT = 0; return; }
      if (Math.abs(L.hx - b.x) < (b.kind === 'chest' ? 30 : 20) && L.hy > V.BOTTOM - 26) {
        this.thingT += dt;
        if (this.thingT > (b.kind === 'chest' ? 0.7 : 1.4)) {
          this.eng = { kind: b.kind, size: 1, x: b.x, y: b.y, dir: -1, spd: 0, wob: 0, state: 'bite', biteT: JUNK[b.kind].bite, junk: true };
          this.thing = null; L.dip = 9; snd.bite(); this.thingT = 0;
        }
      } else this.thingT = 0;
    },
    // The ones that only come when something special happens: today's rumour and the secret fish.
    lateGuests(dt) {
      if (this.hunt && this.hunt.f) return; // One special guest at a time.
      const L = this.lure, r = rumour(), p = world.place, there = (id) => this.fish.some((f) => f.kind === id), side = () => (L.hx > (V.W + V.DOCK) / 2 ? L.hx - 190 : L.hx + 190);
      if (r.at === p && !r.done && !this.fish.some((f) => f.rumour)) {
        this.rumourT += dt; if (this.rumourT > 14) { this.rumourT = 0; const f = this.add(r.id, 1.3); f.rumour = true; f.y = f.ty = clamp(L.hy + rand(-30, 30), V.SURF + 30, V.BOTTOM - 16); this.tell('Look! ' + FISH[r.id].name + '!', 'rumour'); snd.tune([523, 659, 784, 1047], 'triangle', 0.05, 0.12, 0.3); }
      }
      this.secretT += dt; if (this.eng) { this.topT = 0; return; }
      this.topT = L.hy < V.SURF + 22 ? this.topT + dt : 0;
      const id = { pine: 'bootfish', frost: 'yeti', marsh: 'ghost', coral: 'duck', ember: 'dragon', deep: 'serpent' }[p];
      if (there(id)) return;
      if (has(id) && this.secretT < 200) return; // An old friend: it does come again, but not all the time.
      const ready = { pine: () => me.g === 'boot' && this.secretT > 5, frost: () => this.fits('yeti') && this.secretT > 1.5, marsh: () => this.fits('ghost') && this.secretT > 6, coral: () => this.topT > 3.5, ember: () => this.streak >= 3, deep: () => full('deep') && this.secretT > 16 }[p]();
      if (!ready) return;
      this.secretT = -12; const f = this.add(id, 0.85 + 0.35 * Math.random(), clamp(side(), V.DOCK + 50, V.W + 30)); f.secret = true; f.dir = f.x < L.hx ? 1 : -1; f.y = f.ty = id === 'duck' ? V.SURF + 2 : clamp(L.hy + rand(-40, 40), V.SURF + 26, V.BOTTOM - 20);
    },
    // How much a fish wants what hangs on the hook, 0 to 1.
    taste(f) {
      if (!this.adv) return 0.45; if (f.giant) return 1;
      if (me.g === 'boot') return f.kind === 'bootfish' ? 1 : f.rumour ? 0.6 : 0;
      if (f.kind === 'duck') return this.lure.hy < V.SURF + 40 ? 1 : 0; // It can't dive.
      if (f.rumour || f.secret) return 1;
      const t = FISH[f.kind], more = me.m.fish < 3 ? 0.3 : 0; return ((t.like === me.g ? 0.82 : me.g === 'lure' && !['common', 'uncommon'].includes(t.tier) ? 0.8 : 0.4) + more) * (this.fish.some((o) => o.rumour || o.secret || o.giant) ? 0.35 : 1); // They make room for a special guest.
    },
    swim(dt) {
      const L = this.lure, fishable = this.state === 'wait' && L, W = V.W;
      for (const f of this.fish) {
        const k = stats(f.kind);
        f.cool = Math.max(0, f.cool - dt);
        if (f.state === 'swim') {
          f.x += f.dir * f.spd * dt * (f.leave ? 1.8 : 1);
          f.retarget -= dt;
          if (f.retarget <= 0) { const [a, b] = this.band(f.kind); f.ty = rand(a, b); f.retarget = rand(2, 5); }
          if (f.kind === 'duck') f.y = V.SURF - 4 + world.wave(f.x); else f.y += (f.ty - f.y) * dt * 0.5 + Math.sin(this.t * 2 + f.wob) * 6 * dt;
          if (f.leave) { f.dir = 1; continue; }
          if (f.x < V.DOCK + 30 && f.dir < 0) f.dir = 1; if ((f.rumour || f.secret || f.giant) && f.x > W - 24) f.dir = -1; // A special guest stays until it is caught.
          if (Math.random() < dt * 0.08) f.dir = -f.dir;
          // Notice the hook?
          if (fishable && !this.eng && !f.cool && !this.held) {
            const m = this.mouth(f), d = Math.hypot(L.hx - m.x, L.hy - m.y), see = k.see * (f.rumour || f.secret || f.giant ? 3 : this.adv && FISH[f.kind].like === me.g ? 1.25 : 1);
            // Close enough: it either comes for the worm, or isn't hungry and looks again in a moment.
            // The longer the worm hangs there, the further away fish notice it.
            if (d < see * (1 + this.waitT / 3)) { if (Math.random() < this.taste(f)) { f.state = 'come'; this.eng = f; } else f.cool = rand(0.6, 1.4); }
          }
        } else if (f.state === 'come' || f.state === 'nibble' || f.state === 'bite') {
          if (!fishable) { f.state = 'swim'; if (this.eng === f) this.eng = null; continue; }
          f.dir = L.hx >= f.x ? 1 : -1;
          const m = this.mouth(f), dx = L.hx - m.x, dy = L.hy - m.y, d = Math.hypot(dx, dy);
          if (f.state === 'come') {
            const v = Math.max(45, f.spd) * dt;
            if (d > 3) { f.x += dx / d * Math.min(v, d); f.y += dy / d * Math.min(v, d); }
            else if (!this.held) { f.state = 'nibble'; f.nib = Math.floor(rand(0, 2.6)); f.nibT = rand(0.3, 0.7); }
          } else {
            f.x += dx * Math.min(1, dt * 10); f.y += dy * Math.min(1, dt * 10);
            if (this.held && f.state === 'nibble') { f.state = 'come'; continue; }
            if (f.state === 'nibble') {
              f.nibT -= dt;
              if (f.nibT <= 0) {
                if (f.nib > 0) { f.nib--; f.nibT = rand(0.4, 0.9); L.dip = 3.5; snd.nibble(); this.ripples.push({ x: L.bx, r: 2, life: 0.5 }); }
                else { f.state = 'bite'; f.biteT = k.bite; L.dip = 10; snd.bite(); this.splashAt(L.bx, V.SURF, 4, false); }
              }
            } else {
              f.biteT -= dt; L.dip = Math.max(L.dip, 8);
              if (f.biteT <= 0) { this.say('Missed it!', 'Press when the float goes under', '#ffc21a', 1.2); snd.lost(); this.scare(f); }
            }
          }
        } else if (f.state === 'flee') {
          f.x += f.dir * f.spd * 2.2 * dt; f.fleeT -= dt;
          if (f.fleeT <= 0) f.state = 'swim';
        }
      }
      // A boot or a chest "bites" on its own (see snag()), and it doesn't need to swim.
      if (this.eng && this.eng.junk && this.eng.state === 'bite') {
        const f = this.eng;
        if (!fishable) { this.thing = { kind: f.kind, x: f.x, y: f.y }; this.eng = null; }
        else { f.biteT -= dt; L.dip = Math.max(L.dip, 8); if (f.biteT <= 0) { this.thing = { kind: f.kind, x: f.x, y: f.y }; this.eng = null; this.thingT = -1; this.say('Snagged...', 'Something on the bottom', '#e4dcf4', 1); } }
      }
      // Fish that swim off the side are replaced by new ones.
      const before = this.fish.length, n = this.crowd();
      this.fish = this.fish.filter((f) => f === this.eng || f.rumour || (f.giant && !f.leave) || !(f.x > W + 40 + stats(f.kind).len && f.dir > 0) && !(f.x < -60));
      for (let i = this.fish.length; i < n; i++) if (Math.random() < (before > this.fish.length ? 1 : dt * 0.6)) this.spawn();
      if (!this.thing && this.state !== 'fight' && !(this.eng && this.eng.junk) && this.mode !== 'menu' && !this.panel && Math.random() < dt * 0.05) {
        if (!this.adv) this.thing = { kind: 'boot', x: rand(170, 360), y: V.BOTTOM - 6 };
        else { const r = Math.random(), gold = me.g === 'magnet' ? 0.5 : 0.17; if (r < gold) this.drop('chest'); else if (r < gold + (world.place === 'pine' ? 0.4 : 0.08)) this.drop('boot'); }
      }
    },
  };

  /* ---------- 8. The pictures on the screen while you fish ---------- */
  const PAPER = '#fff6e2', SOFT = '#75648a', GREEN = '#43b356', BLUE = '#3a92e6', ORANGE = '#f7952b', PINK = '#ef4f7b', YELLOW = '#ffc93c';

  // Text in the game's own letters. o: c: colour, line: colour of an outline, align, max: the letters get smaller until it fits in so many pixels.
  function text(s, x, y, size, o = {}) {
    s = String(s); g.font = size + 'px ' + FONT;
    if (o.max) { const w = g.measureText(s).width; if (w > o.max) { size *= o.max / w; g.font = size + 'px ' + FONT; } }
    g.textAlign = o.align || 'center'; g.textBaseline = 'middle'; y += size * 0.05;
    if (o.line) { g.lineJoin = 'round'; g.lineWidth = o.lw || Math.max(3, size * 0.26); g.strokeStyle = o.line; g.strokeText(s, x, y); }
    g.fillStyle = o.c || INK; g.fillText(s, x, y);
  }
  const widthOf = (s, size) => { g.font = size + 'px ' + FONT; return g.measureText(s).width; };
  // The same over more than one line, w pixels wide. o.mid: y is the middle of it all. Says how high it was.
  function lines(s, x, y, size, w, o = {}) {
    g.font = size + 'px ' + FONT; const out = []; let row = '';
    for (const word of String(Arcade.say(s)).split(' ')) { const next = row ? row + ' ' + word : word; if (row && g.measureText(next).width > w) { out.push(row); row = word; } else row = next; }
    if (row) out.push(row); const gap = o.gap || size * 1.24, top = o.mid ? y - (out.length - 1) * gap / 2 : y;
    out.forEach((l, i) => text(l, x, top + i * gap, size, o)); return out.length * gap;
  }
  // A piece of card with a dark line around it and a thick lower edge: everything on the screen is made of it.
  const sheet = (x, y, w, h, r = 10, c = PAPER, edge = 3) => { rr(x - 2.4, y - 2.4, w + 4.8, h + 4.8 + edge, r + 2.4); fill(INK); rr(x, y, w, h + edge, r); fill(mix(c, INK, 0.24)); rr(x, y, w, h, r); fill(c); };
  const icon = (k, x, y, s = 1, ...o) => { g.save(); g.translate(x, y); g.scale(s, s); (ICONS[k] || SIGNS[k])(...o); g.restore(); };
  const lure = (k, x, y, s, t = 0, shadow) => { g.save(); g.translate(x, y); g.scale(s, s); if (shadow) mono = shadow; try { LURES[k](t); } finally { mono = null; g.restore(); } };
  const thing = (k, x, y, s, t = 0) => { g.save(); g.translate(x, y); g.scale(s, s); THINGS[k](t); g.restore(); };
  // The colour of a tier between two places. The giants have two colours.
  const tone = (T, x0, x1) => (T.c2 ? shade(x0, 0, x1, 0, T.c, T.c2) : T.c);
  // The hearts of a giant, in a row around x.
  const hearts = (n, all, x, y, s) => { for (let i = 0; i < all; i++) icon('heart', x + (i - (all - 1) / 2) * 27 * s, y, s, i < n); };
  // The star of the rumour.
  const star = (x, y, r, t = 0) => { g.save(); g.translate(x, y); g.rotate(Math.sin(t * 2) * 0.12); spark5(0, 0, r); fill(YELLOW); stroke(INK, 2.2); g.restore(); };

  // Everything that can be pressed now. The list is made again with every picture.
  const btns = [];
  const hit = (p) => { for (let i = btns.length - 1; i >= 0; i--) { const b = btns[i]; if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) return b; } return null; };
  // A button. o: c: colour, label, icon, sub: a second line, size, row: icon beside the label, mark: a red "!", draw: paints what is on it.
  function button(id, x, y, w, h, o, go) {
    const on = !!game.down && game.down.id === id, hot = !on && (game.keys ? game.sel === id : game.hot === id), c = o.c || PAPER, r = o.r || 12;
    btns.push({ id, x, y, w, h: h + 4, go });
    g.save(); if (on) g.translate(0, 3);
    if (hot) { rr(x - 5.4, y - 5.4, w + 10.8, h + 14.8, r + 5); fill('#ffffff'); }
    sheet(x, y, w, h, r, hot ? mix(c, '#ffffff', 0.2) : c, on ? 1 : 4);
    if (h > 34 && !o.flat) { rr(x + 5, y + 3, w - 10, 6, 3); fill('rgba(255,255,255,.34)'); }
    const cx = x + w / 2, cy = y + h / 2, light = c !== PAPER && !o.ink, look = light ? { c: '#fff', line: INK } : { c: INK };
    if (o.draw) o.draw(x, y, w, h);
    else if (o.icon && o.label && !o.row) { icon(o.icon, cx, y + h * 0.4, o.s || 0.95); text(o.label, cx, y + h - 11, o.size || 13, { ...look, max: w - 6 }); }
    else if (o.icon && o.label) { const s = o.size || 18, l = Math.min(w - 50, widthOf(o.label, s)); icon(o.icon, cx - l / 2 - 8, cy, o.s || 0.95); text(o.label, cx + 14, cy, s, { ...look, max: w - 50 }); }
    else if (o.icon) icon(o.icon, cx, cy, o.s || 0.9); else { text(o.label, cx, o.sub ? cy - 8 : cy, o.size || 18, { ...look, max: w - 14 }); if (o.sub) text(o.sub, cx, cy + 13, 13, { ...look, max: w - 14 }); }
    if (o.mark) { el(x + w - 5, y + 5, 9); fill('#ee3f4a'); stroke(INK, 2.2); text('!', x + w - 5, y + 5, 13, { c: '#fff' }); }
    g.restore();
  }

  // A part of the screen with buttons that is only painted again when its stamp changes, or when a button is touched.
  function kept(key, x, y, w, h, stamp, draw) {
    let mine = null; stamp += '|' + (game.down ? game.down.id : game.keys ? 'k' + game.sel : game.hot);
    const img = slowly('kept' + key, w, h, stamp, () => { const from = btns.length; g.translate(-x, -y); draw(); mine = btns.splice(from); }); if (mine) img.btns = mine;
    btns.push(...img.btns); put(img, x, y, w, h);
  }

  // Paints a fish around 0, 0 that is len pixels long. shadow: the one colour of a fish that isn't found yet.
  function paintFish(id, len, t, shadow) {
    g.save(); const s = len / 100; g.scale(s, s); mono = shadow || null;
    try { if (id === 'boot') ART.boot({}, t); else if (id === 'chest') { g.scale(2.1, 2.1); chestArt(0); } else { const a = FISH[id].art; ART[a[0]](a[1], t); } } finally { mono = null; g.restore(); }
  }
  // Where the picture of a fish really is: fins and tails stick out, a seahorse stands up. Looked up once, on a small canvas, with a
  // few moments of its swimming on top of each other. ink: only the fish itself, all: with everything that glows around it.
  const BOXES = {};
  function boxOf(id, all) {
    const key = id + (all ? '+' : ''); if (BOXES[key]) return BOXES[key];
    const c = document.createElement('canvas'), was = g, s = 0.4, w = 160, h = 130; c.width = w; c.height = h; const q = c.getContext('2d', { willReadFrequently: true });
    g = q; q.translate(w / 2, h / 2); try { for (let i = 0; i < (all ? 12 : 1); i++) paintFish(id, 100 * s, 0.6 + i * 0.53, all ? null : '#000000'); } finally { g = was; }
    const d = q.getImageData(0, 0, w, h).data, low = all ? 5 : 60; let x0 = w, x1 = 0, y0 = h, y1 = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > low) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return (BOXES[key] = { x: ((x0 + x1) / 2 - w / 2) / s, y: ((y0 + y1) / 2 - h / 2) / s, w: (x1 - x0 + 2) / s, h: (y1 - y0 + 2) / s });
  }
  // A fish that swims: a picture of its own that is painted 20 times a second, whatever the screen does. slot: which of its kind.
  function swimmer(id, len, t, shadow, slot) {
    const b = boxOf(id, true), s = len / 100, w = Math.ceil(b.w * s + 8), h = Math.ceil(b.h * s + 8);
    g.drawImage(slowly('swim' + id + slot, w, h, Math.floor(t * 20) + (shadow || ''), () => { g.translate(w / 2 - b.x * s, h / 2 - b.y * s); paintFish(id, len, t, shadow); }), b.x * s - w / 2, b.y * s - h / 2, w, h);
  }
  // A fish in the middle of a window of w x h pixels.
  function fishIn(id, x, y, w, h, t, shadow) { const b = boxOf(id), s = Math.min(w / b.w, h / b.h); g.save(); g.translate(x - b.x * s, y - b.y * s); paintFish(id, 100 * s, t, shadow); g.restore(); }
  // The same as a picture that is painted once, for pages with a lot of fish.
  const pic = (id, x, y, w, h, shadow) => put(painted('pic' + id + (shadow || ''), w, h, () => fishIn(id, w / 2, h / 2, w - 4, h - 4, 0.6, shadow)), x - w / 2, y - h / 2, w, h);

  Object.assign(game, {
    tip() { // The rod tip moves with what the fisher is doing.
      const s = this.state, p = hands();
      if (s === 'charge') { const a = -0.35 - this.charge * 1.5; return { x: p.x + Math.cos(a) * 62, y: p.y + Math.sin(a) * 62 }; }
      if (s === 'fight' && this.eng) { const f = this.eng, bend = this.tension * 26, dx = f.x - p.x, dy = f.y - p.y, d = Math.hypot(dx, dy) || 1; return { x: p.x + 46 + dx / d * bend, y: p.y - 40 + dy / d * bend + bend * 0.6 }; }
      if (s === 'lift' || s === 'show') return { x: p.x + 30, y: p.y - 58 };
      if (s === 'fly') return { x: p.x + 56, y: p.y - 22 };
      return { x: p.x + 48, y: p.y - 44 + Math.sin(this.t * 1.5) * 1.5 };
    },
    draw() {
      layout(); world.fit(); g = ctx; mono = null; btns.length = 0; if (!me) load();
      if (this.panel && this.panel.id === 'tank') { this.drawTank(); return; }
      // Behind a page the lake stands still: it is painted once, dark, when the page opens.
      if (this.panel) { put(slowly('back', V.W + 1, V.H + 1, this.panel.key, () => { this.drawLake(); g.fillStyle = fade(INK, 0.6); g.fillRect(0, 0, V.W + 1, V.H + 1); }), 0, 0, V.W + 1, V.H + 1); this.drawPanel(); return; }
      this.drawLake();
      if (this.mode === 'menu') this.drawMenu(); else this.drawHud();
    },
    drawLake() {
      const c = world.colours();
      g.save(); if (this.shake && !calm()) g.translate(rand(-3, 3) * this.shake * 6, rand(-3, 3) * this.shake * 6);
      world.drawSky(c); world.drawSea(c); this.drawFish(c); world.drawSurface(c); this.drawRipples(); world.drawDock(); this.drawPeople(c); this.drawLine();
      for (const p of this.parts) { g.globalAlpha = clamp(p.life * 2, 0, 1); if (p.star) { spark(p.x, p.y, 4.6); fill(p.c); } else { el(p.x, p.y, p.s * 0.85); fill(p.c); } } g.globalAlpha = 1;
      world.drawFall(c); g.restore();
      if (this.flash) { g.fillStyle = 'rgba(255,244,176,' + (this.flash * 1.5).toFixed(2) + ')'; g.fillRect(0, 0, V.W, V.H); }
    },

    // The things on the bottom, the fish and the bubbles.
    drawFish(c) {
      const { SURF, BOTTOM } = V, mid = mix(c.sea, c.deep, 0.55), [r, q, b] = hex(mid), dark = r * 0.3 + q * 0.59 + b * 0.11 < 62;
      this.shadow = dark ? mix(mid, '#9fc4f0', 0.36) : mix(mid, '#050d22', 0.64); // A fish that isn't found yet: darker than the water, or lighter where the water is dark.
      const o = this.thing; if (o) { g.save(); g.translate(o.x, o.y - (o.kind === 'chest' ? 10 : 4)); g.rotate(o.kind === 'chest' ? 0.08 : -0.15); if (o.kind === 'chest') { glow(0, 0, 34, '#ffe14a', 0.35 + 0.2 * Math.sin(this.t * 3)); g.scale(0.62, 0.62); chestArt(0); } else { g.globalAlpha = 0.85; paintFish('boot', 26, 0); } g.restore(); }
      const a = this.hunt; if (a && !a.f && !a.over && this.mode === 'adv' && a.t > 0.5) { // The big shadow that swims by before a giant comes.
        const k = clamp((a.t - 0.5) / 4, 0, 1), l = Math.min(V.W * 0.85, 540, (BOTTOM - SURF) * 90 / boxOf(a.id).h), show = Math.sin(k * Math.PI) ** 0.5; g.save(); g.beginPath(); g.rect(0, SURF, V.W, V.H - SURF); g.clip(); g.translate(V.W + l * 0.6 - k * (V.W + l * 1.2), SURF + (BOTTOM - SURF) * 0.5);
        g.globalAlpha = show; glow(0, 0, l * 0.75, TIERS[a.tier].c2, 0.3); g.globalAlpha = show * 0.62; g.scale(-2, 2); swimmer(a.id, l / 2, this.t * 0.7, '#0a0c24', 'omen'); g.restore();
      }
      const n = {}, big = a && a.f; for (const f of this.fish) if (f !== big) this.drawOne(f, (n[f.kind] = (n[f.kind] || 0) + 1)); if (big) this.drawOne(big, 1);
      if (this.eng && this.eng.junk && this.state === 'fight') { const e = this.eng; g.save(); g.translate(e.x, e.y); g.rotate(Math.sin(this.t * 5) * 0.2); paintFish(e.kind, e.kind === 'boot' ? 26 : 32, 0); g.restore(); }
      for (const a of this.bubbles) { el(a.x, a.y, a.r * 0.9 + 0.4); g.fillStyle = 'rgba(220,242,255,.3)'; g.fill(); g.strokeStyle = 'rgba(235,248,255,.6)'; g.lineWidth = 0.8; g.stroke(); }
    },
    drawOne(f, slot) {
      const k = stats(f.kind), deep = clamp((f.y - V.SURF) / (V.BOTTOM - V.SURF), 0, 1), hooked = f.state === 'hooked', hidden = this.adv && !has(f.kind) && !f.giant, fast = hooked && this.run > 0, b = f.giant && hooked && this.bt, warn = b && b.warn > 0;
      g.save(); g.translate(f.x, f.y);
      if (f.giant) glow(0, 0, k.len * f.size * 0.95, TIERS[FISH[f.kind].tier].c2, 0.36 + 0.08 * Math.sin(this.t * 2.4)); else if (f.rumour) glow(0, 0, k.len * 0.95, '#ffd23f', 0.42 + 0.12 * Math.sin(this.t * 4)); else if (this.adv && FISH[f.kind].shiny) glow(0, 0, k.len * 0.75, '#fff2b0', 0.3);
      g.globalAlpha = hidden && f.kind === 'ghost' ? 0.14 : f.giant ? 1 : 1 - deep * (this.adv ? 0.16 : 0.3);
      if (f.giant) { if (hooked) g.rotate(warn ? Math.sin(this.t * 40) * 0.09 : fast ? Math.sin(this.t * 18) * 0.12 - 0.08 : Math.sin(this.t * 5) * 0.06); } else if (hooked) g.rotate(Math.sin(this.t * (fast ? 30 : 12)) * (fast ? 0.3 : 0.12));
      g.scale(f.dir * f.size, f.size); if (hooked) paintFish(f.kind, k.len, this.t * 2 + f.wob, hidden ? this.shadow : null); else swimmer(f.kind, k.len, this.t + f.wob, hidden ? this.shadow : null, slot); g.restore();
    },
    drawRipples() { for (const r of this.ripples) { g.globalAlpha = clamp(r.life, 0, 1) * 0.8; el(r.x, V.SURF + 1, r.r, r.r * 0.22); stroke('#ffffff', 1.5); } g.globalAlpha = 1; },
    // The bucket, the fisher and the puffin.
    drawPeople(c) {
      const { DOCK, DECK } = V, s = this.state, x = DOCK - 44, h = hands(), n = this.mode === 'round' ? this.count : this.caughtToday, fight = s === 'fight', happy = this.glee > 0 || (s === 'show' && !!this.landed && this.landed.kind !== 'boot');
      if (n) for (const [q, a] of [[21, -0.2], [27, 0.25]].slice(0, n)) { g.save(); g.translate(q, DECK - 18); g.rotate(a); path([-1.6, 4, -4.6, -6, 0, -3, 4.6, -6, 1.6, 4]); fill('#8fc4e0'); stroke(INK, 1.6); g.restore(); }
      path([14, DECK - 16, 34, DECK - 16, 32, DECK - 0.6, 16, DECK - 0.6]); fill('#5ce1e6'); stroke(INK, 2.2); g.fillStyle = '#2b9aa4'; g.fillRect(15, DECK - 13.4, 18, 2.6);
      const lean = fight ? (this.held ? -2.4 : 1) : 0, blink = this.nap > 0 || (this.t % 3.4) < 0.13; put(slowly('fisher', 80, 106, [world.place, lean, blink, happy, Math.floor(this.t * 12)].join(), () => { g.translate(36, 104); fisher(this.t, world.place, { x: h.x - x, y: h.y - DECK }, { lean, blink, happy }); }), x - 36, DECK - 104, 80, 106);
      if (this.nap) for (let i = 0; i < 3; i++) { const k = (this.t * 0.7 + i / 3) % 1; g.globalAlpha = Math.sin(k * Math.PI); text('z', x + 16 + k * 22, DECK - 82 - k * 26, 14 + i * 4, { c: '#fff', line: INK }); g.globalAlpha = 1; }
      g.save(); g.translate(DOCK - 9, DECK + 0.6); puffin(this.t, clamp(this.glee, 0, 1), c.L.n); g.restore();
      // The catch, held up for everyone to see.
      if (s === 'show' && this.landed) { g.save(); g.translate(x + 1, Math.max(17, DECK - 106) + Math.sin(this.t * 6) * 1.5); g.rotate(-0.12 + Math.sin(this.t * 8) * 0.06); fishIn(this.landed.kind, 0, 0, 46, 30, this.t * 1.6); g.restore(); }
    },
    drawFloat(x, y) { g.beginPath(); g.moveTo(x, y - 5); g.lineTo(x, y - 11); stroke(INK, 2); el(x, y, 5.4, 6); fill('#ffffff'); stroke(INK, 2); g.beginPath(); g.ellipse(x, y, 4.6, 5.2, 0, Math.PI, 0); g.closePath(); fill('#ff3b5c'); },
    drawLine() {
      const tip = this.tip(), s = this.state, h = hands(), L = this.lure, SURF = V.SURF, thin = (c, w = 1.2) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.stroke(); };
      // Rod: from behind the hands to the tip, bending when a fish pulls. The reel spins while you wind.
      const bx = h.x - (tip.x - h.x) * 0.25, by = h.y - (tip.y - h.y) * 0.25, bend = s === 'fight' ? this.tension * 18 : 0, rod = () => { g.beginPath(); g.moveTo(h.x, h.y); g.quadraticCurveTo((h.x + tip.x) / 2 + bend * 0.3, (h.y + tip.y) / 2 - 4 + bend * 0.2, tip.x, tip.y); };
      g.beginPath(); g.moveTo(bx, by); g.lineTo(h.x, h.y); stroke(INK, 6.4); stroke('#8a5a34', 3); rod(); stroke(INK, 5); stroke('#c79aff', 2.4);
      el(h.x - 3, h.y + 6, 5); fill('#d5dcec'); stroke(INK, 2); const spin = this.held && (s === 'fight' || s === 'wait') ? this.t * 20 : 0.6; g.beginPath(); g.moveTo(h.x - 3, h.y + 6); g.lineTo(h.x - 3 + Math.cos(spin) * 5.4, h.y + 6 + Math.sin(spin) * 5.4); stroke(INK, 1.8);
      if (s === 'fly' && L) { g.beginPath(); g.moveTo(tip.x, tip.y); g.lineTo(L.x, L.y); thin('rgba(255,255,255,.8)'); this.drawFloat(L.x, L.y); }
      else if ((s === 'sink' || s === 'wait') && L) {
        const y = SURF - 2 + (L.dip || 0) + Math.sin(this.t * 3); g.beginPath(); g.moveTo(tip.x, tip.y); g.quadraticCurveTo((tip.x + L.bx) / 2, Math.max(tip.y, SURF) + 6, L.bx, y); thin('rgba(255,255,255,.8)');
        g.beginPath(); g.moveTo(L.bx, y + 4); g.lineTo(L.hx, L.hy); thin('rgba(255,255,255,.5)'); g.beginPath(); g.arc(L.hx - 2, L.hy + 2, 3.4, 0, Math.PI); thin('#e4eaf6', 1.8);
        lure(this.adv ? me.g : 'worm', L.hx, L.hy + 8, this.adv ? 0.46 : 0.34, this.t); this.drawFloat(L.bx, y);
        if (this.eng && this.eng.state === 'bite') { const k = 1 + Math.sin(this.t * 30) * 0.08; g.save(); g.translate(L.bx, SURF - 38); g.scale(k, k); el(0, 0, 17); fill('#ee3f4a'); stroke(INK, 2.8); path([-5, 14, 0, 24, 5, 14]); fill('#ee3f4a'); text('!', 0, 0, 27, { c: '#fff' }); g.restore(); }
      } else if (s === 'fight' && this.eng) {
        // Tight line: straight. Slack line: it sags.
        const m = this.eng, x = m.x + (m.junk ? 0 : m.dir * stats(m.kind).len * m.size * 0.45), red = this.tension > this.hi(); g.beginPath(); g.moveTo(tip.x, tip.y); g.quadraticCurveTo((tip.x + x) / 2, (tip.y + m.y) / 2 + (1 - this.tension) * 50, x, m.y); thin(red ? '#ff6b9a' : 'rgba(255,255,255,.9)', red ? 2 : 1.4);
      } else if (s === 'lift' && this.landed) {
        // The fish flies out of the water to the fisher.
        const c = this.landed, p = Math.min(1, this.liftT / 0.5), x = c.x + (V.DOCK - 42 - c.x) * p, y = c.y + (V.DECK - 104 - c.y) * p - Math.sin(p * Math.PI) * 60, len = c.kind === 'boot' ? 26 : c.kind === 'chest' ? 32 : stats(c.kind).len * c.size;
        g.beginPath(); g.moveTo(tip.x, tip.y); g.lineTo(x, y); thin('rgba(255,255,255,.8)'); g.save(); g.translate(x, y); g.rotate(-p * 0.6); g.scale(-1, 1); const small = 1 - p * (1 - Math.min(1, 44 / len)); paintFish(c.kind, len * small, this.t * 3, this.adv && c.fresh && !GIANTS[c.tier] ? '#2f3f66' : null); g.restore();
      } else if (s === 'aim' || s === 'charge' || s === 'lost') { g.beginPath(); g.moveTo(tip.x, tip.y); g.lineTo(tip.x, tip.y + 12); thin('rgba(255,255,255,.8)'); if (s !== 'lost') this.drawFloat(tip.x, tip.y + 18); }
      if (s === 'charge') { // Where the float will land.
        const x = this.castTo(this.charge), n = 9; for (let i = 1; i < n; i++) { const k = i / n; el(tip.x + (x - tip.x) * k, tip.y + (SURF - tip.y) * k - Math.sin(k * Math.PI) * Math.min(SURF * 0.6, 40 + (x - tip.x) * 0.22), 2.8); fill('#ffffff'); stroke(INK, 1.5); }
        const y = SURF - 20 + Math.sin(this.t * 9) * 2; path([x - 9, y - 9, x + 9, y - 9, x, y + 5]); fill(YELLOW); stroke(INK, 2.4);
      }
    },

    /* ---------- What is written on the screen ---------- */
    drawHud() {
      const { W, H, small } = V, s = this.state, round = this.mode === 'round';
      if (round) {
        const secs = Math.ceil(this.left), low = this.left <= 10 && this.left > 0, red = low && Math.floor(this.t * 4) % 2 === 0;
        sheet(W - 90, 10, 80, 36, 10, red ? '#ff6f87' : PAPER); icon('clock', W - 72, 28, 0.8); text(secs > 59 ? '1:00' : '0:' + String(secs).padStart(2, '0'), W - 35, 28, 20, { max: 46 });
        if (this.firstCast && this.mayLeave) button('home', 10, 10, 40, 36, { icon: 'home' }, () => { snd.page(); this.toMenu(); });
        else { sheet(10, 10, 70, 36, 10); fishIn('perch', 30, 28, 28, 22, 0); text('x' + this.count, 60, 28, 17, { max: 32 }); }
      } else { const free = s === 'aim', p = PARTS[this.part], h = world.hour, late = h >= 23 || h < 1.6; kept('top', 0, 0, W, 60, [world.place, found(), free, p.id, late, world.sky, this.next, Math.round(this.partT / p.secs * 130)].join(), () => { this.drawPlace(free); this.drawChip(late ? 'Midnight' : p.name); }); if (ready()) this.drawClock(free); }
      if (this.toast) this.drawToast();
      if (s === 'aim' && !round && !this.nap) this.drawBar();
      if (s === 'charge') this.gauge('LET GO TO CAST', '', this.charge);
      // Depth while sinking and waiting.
      if ((s === 'sink' || s === 'wait') && this.lure) text(((this.lure.hy - V.SURF) / (V.BOTTOM - V.SURF) * (round ? 6.7 : 20)).toFixed(1) + ' m', this.lure.hx + 14, this.lure.hy + 4, 13, { c: '#fff', line: fade(INK, 0.6), align: 'left' });
      if (s === 'fight' && this.eng) this.drawTension();
      const bite = this.eng && this.eng.state === 'bite', tips = { aim: round ? (this.firstCast ? 'HOLD TO CAST' : 'HOLD TO CAST AGAIN') : '', sink: TAP.toUpperCase() + ' TO STOP THE HOOK', wait: bite ? 'PRESS NOW!' : this.eng && this.eng.state === 'nibble' ? 'WAIT FOR IT...' : 'WAIT FOR A BITE. HOLD TO REEL BACK' };
      if (tips[s]) this.pill(tips[s], H - (small ? 24 : 28), bite ? '#ff5c7a' : null);
      // Big message in the middle of the screen.
      if (this.msg) { const m = this.msg, y = Math.max(V.SURF + 56, 96) - (1 - m.life / m.max) * 8; g.globalAlpha = clamp(m.life * 3, 0, 1); text(m.a, W / 2, y, 34, { c: m.color, line: INK, max: W - 30 }); if (m.b) text(m.b, W / 2, y + 30, 17, { c: '#fff', line: INK, max: W - 30 }); g.globalAlpha = 1; }
      if (s === 'show' && this.landed) this.drawCard();
    },
    pill(s, y, c, size = 16) { const w = Math.min(V.W - 20, widthOf(s, size) + 30); rr((V.W - w) / 2, y - 15, w, 30, 15); g.fillStyle = c || fade(INK, 0.66); g.fill(); if (c) stroke(INK, 2.4); text(s, V.W / 2, y, size, { c: '#fff', max: w - 20 }); },
    // Left at the top: back to the menu, the name of the place and how many of its fish are found.
    drawPlace(free) { // On a phone on its side the name stands on the right, because the fisher's head is on the left.
      const all = pageOf(world.place), n = all.filter(has).length, small = V.small, w = 132, x = small ? V.W - 298 : free ? 58 : 10; if (free) button('home', small ? 8 : 10, small ? 7 : 10, small ? 36 : 40, small ? 30 : 38, { icon: 'home', s: small ? 0.76 : 0.9 }, () => { snd.page(); this.dayDone(); this.toMenu(); });
      sheet(x, 10, w, 38, 10); text(placeOf(world.place).name, x + 9, 22, 16, { align: 'left', max: w - 18 }); this.bar(x + 9, 32, 66, 9, n / all.length); text(n + '/' + all.length, x + w - 9, 36.5, 13, { align: 'right', c: SOFT });
    },
    // Right at the top: the part of the day, the weather, and what comes next.
    drawChip(name) {
      const p = PARTS[this.part], w = 148, x = V.W - w - 10, next = PARTS[(this.part + 1) % 4]; sheet(x, 10, w, 38, 10);
      icon(signOf(world.sky, p.id), x + 20, 28, 1.08); text(name, x + 38, 21, 15, { align: 'left', max: 74 }); text(WEATHER[world.sky].name, x + 38, 36, 12.5, { align: 'left', c: SOFT, max: 74 });
      g.beginPath(); g.moveTo(x + 116, 16); g.lineTo(x + 116, 42); stroke('#dcc9a4', 2); path([x + 114, 24, x + 120, 29, x + 114, 34]); fill('#b9a27a'); icon(signOf(this.next, next.id), x + 133, 29, 0.74);
      rr(x + 6, 45, w - 12, 3, 1.5); fill('#dcc9a4'); rr(x + 6, 45, (w - 12) * clamp(this.partT / p.secs, 0.02, 1), 3, 1.5); fill(ORANGE);
    },
    // Under it the clock of the giants: which one comes next, or how long the one that is here still stays, and how often it will bite.
    drawClock(free) {
      const v = visit(), h = this.hunt, here = v && !(h && h.start === v.start && h.over), n = here ? v : visits().sort((a, b) => a.next - b.next)[0], T = TIERS[n.tier], w = 148, x = V.W - w - 10, y = 58, tries = here && h && h.start === v.start && h.f ? h.tries : 0, s = timeText(here ? v.left : n.next);
      kept('clock', x - 6, y - 7, w + 12, 40, [s, n.tier, here, tries, free].join(), () => {
        const draw = () => { if (here) { rr(x, y, w, 23, 8); fill(tone(T, x, x + w)); } else { rr(x + 4, y + 3, 68, 17, 6); fill(tone(T, x + 4, x + 72)); } text(T.name, here ? x + 9 : x + 38, y + 12, 14, { c: '#fff', line: INK, lw: 3, align: here ? 'left' : 'center', max: 60 }); text(s, here ? x + 93 : x + 109, y + 12, 15, here ? { c: '#fff', line: INK, lw: 3, align: 'right' } : {}); for (let i = 0; i < TRIES && here && tries; i++) { el(x + 106 + i * 15, y + 11.5, 5); fill(i < tries ? '#fff' : fade(INK, 0.4)); stroke(INK, 2); } };
        if (free) button('clock', x, y, w, 23, { r: 8, flat: true, draw }, () => this.show('book', { tab: 'giants' })); else { sheet(x, y, w, 23, 8); draw(); }
      });
    },
    drawToast() {
      const t = this.toast, a = clamp(Math.min(t.life * 3, (t.max - t.life) * 5), 0, 1), size = 16, w = Math.min(V.W - 24, widthOf(t.a, size) + (t.icon ? 58 : 30)), x = (V.W - w) / 2, y = (this.mode === 'adv' ? 94 : 60) - (1 - a) * 12;
      g.save(); g.globalAlpha = a; sheet(x, y, w, 32, 16, '#ffffff'); if (t.icon) { if (t.icon === 'rumour') star(x + 21, y + 16, 11, this.t); else if (t.icon === 'chest') { g.translate(x + 21, y + 25); g.scale(0.5, 0.5); chestArt(0); g.scale(2, 2); g.translate(-x - 21, -y - 25); } else icon(t.icon, x + 21, y + 16, 0.95); } text(t.a, x + (t.icon ? 38 : 15), y + 16, size, { align: 'left', max: w - (t.icon ? 52 : 28) }); g.restore();
    },
    // What there is to do next, in one line.
    goal() {
      if (this.hunt && this.hunt.f) return 'CAST! ' + FISH[this.hunt.id].name + ' is here!';
      const next = PLACES.find((p) => !openPlace(p.id)), left = IDS.length - found(); if (me.m.fish < 2) return 'HOLD ANYWHERE TO CAST'; if (this.thing && this.thing.kind === 'chest') return 'There is treasure down there!';
      if (next) { const n = next.need - found(); return n + ' more new fish and ' + next.name + ' opens'; }
      return left ? left + ' fish are still hiding' : 'You found every fish!';
    },
    // The five buttons at the bottom, only while no line is out.
    drawBar() {
      const { W, H, tall, small } = V, w = tall ? 70 : 84, h = small ? 50 : 58, gap = tall ? 6 : 8, y = H - h - (small ? 10 : 14), all = [['bait', 'BAIT', null, this.fresh1('b', BAIT.filter((b) => b.goal && hasBait(b.id)))], ['book', 'BOOK', 'book', this.newInBook], ['tank', 'TANK', 'tank', this.fresh1('d', me.d.map((id) => ({ id })))], ['map', 'MAP', 'map', this.fresh1('p', PLACES.filter((p) => p.need && openPlace(p.id)))], ['rest', 'REST', 'rest']], x = (W - all.length * w - (all.length - 1) * gap) / 2, up = tall && this.thing ? 58 : 24; // up: the line about what to do next stays clear of what lies on the bottom.
      kept('bar', 0, y - 80, W, H - y + 80, all.map((o) => (o[3] ? 1 : 0)).join('') + me.g + up + this.goal(), () => { this.pill(this.goal(), y - up); all.forEach(([id, label, ic, mark], i) => { const q = x + i * (w + gap); button(id, q, y, w, h, { c: [YELLOW, '#ff8fb0', '#7fdcff', '#a6e36a', '#ffb36b'][i], ink: true, mark, draw: () => { if (ic) icon(ic, q + w / 2, y + h * 0.4, 0.98); else lure(me.g, q + w / 2, y + h * 0.4, 0.82); text(label, q + w / 2, y + h - 11, 14); } }, () => (id === 'rest' ? this.rest() : this.show(id))); }); });
    },
    // Is there something in this list that wasn't looked at yet?
    fresh1(k, all) { return all.some((o) => !me.seen.includes(k + o.id)); },
    looked(k, all) { const more = all.map((o) => k + o.id).filter((s) => !me.seen.includes(s)); if (more.length) { me.seen.push(...more); save(); } },
    // The bar at the bottom: how far you cast, or how tight the line is.
    gauge(a, b, v, zone, colour, lo = LO) {
      const w = Math.min(V.W - 32, 460), x = (V.W - w) / 2, y = V.H - (V.small ? 58 : 64), bx = x + 12, bw = w - 24, by = y + 26;
      rr(x, y, w, 50, 12); fill(PAPER); stroke(INK, 2.8); text(a, x + 13, y + 14, 15, { align: 'left', max: w * 0.5 - 14, c: zone ? INK : INK }); if (b) text(b, x + w - 13, y + 14, 15, { align: 'right', c: colour, max: w * 0.5 - 14 });
      rr(bx, by, bw, 15, 7); fill('#cfc3dc'); g.save(); rr(bx, by, bw, 15, 7); g.clip();
      if (zone) { g.fillStyle = '#9fb0cc'; g.fillRect(bx, by, bw * lo, 15); g.fillStyle = GREEN; g.fillRect(bx + bw * lo, by, bw * (zone - lo), 15); g.fillStyle = '#ee3f5a'; g.fillRect(bx + bw * zone, by, bw * (1 - zone), 15); } else { g.fillStyle = mix('#7fd34a', '#ff5c7a', v); g.fillRect(bx, by, bw * v, 15); }
      g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(bx, by, bw, 5); g.restore(); rr(bx, by, bw, 15, 7); stroke(INK, 2.4);
      if (zone) { const m = bx + bw * v; rr(m - 4, by - 5, 8, 25, 4); fill('#fff'); stroke(INK, 2.4); }
    },
    drawTension() {
      const e = this.eng, hi = this.hi(), len = stats(e.kind).len * e.size * (this.adv ? 0.72 : 1), what = e.junk ? 'Something odd...' : e.rumour ? 'The one from the rumour!' : (this.adv ? FISH[e.kind].shiny : e.kind === 'gold') ? 'Something shiny!' : len > 70 ? 'Something HUGE!!' : len > 40 ? 'Something big!' : len > 22 ? 'A good one!' : 'A little one', tight = this.tension > hi, slack = this.tension < this.lo(), bt = this.bt;
      if (bt) return this.drawBattle(e, bt, hi, tight, slack);
      this.gauge(what, this.run > 0 ? 'IT PULLS! LET GO' : tight ? 'TOO TIGHT' : slack ? 'REEL IN' : 'HOLD TO REEL', this.tension, hi, this.run > 0 || tight ? '#d8264a' : slack ? '#c4740a' : '#2c8a3e');
      if ((this.redT > 0.35 || this.slackT > 1.2) && Math.floor(this.t * 8) % 2) { const w = Math.min(V.W - 32, 460); rr((V.W - w) / 2, V.H - (V.small ? 58 : 64), w, 50, 12); stroke(this.redT > 0.35 ? '#ff3b5c' : ORANGE, 4.4); }
    },
    // The same for a giant: its hearts stand over the bar, and there is a warning before it pulls.
    drawBattle(e, b, hi, tight, slack) {
      const loose = b.dash > 0, pull = this.run > 0, warn = b.warn > 0, w = Math.min(V.W - 32, 460), y = V.H - (V.small ? 58 : 64), hw = b.all * 24 + 22, danger = this.redT > 0.35 || this.slackT > 1.1;
      sheet(V.W / 2 - hw / 2, y - 31, hw, 26, 13, '#fff'); hearts(b.hearts, b.all, V.W / 2, y - 17.5, 0.88);
      this.gauge(FISH[e.kind].name, loose ? 'HOLD ON!' : pull ? 'IT PULLS! LET GO' : warn ? 'WATCH OUT!' : tight ? 'TOO TIGHT' : slack ? 'REEL IN' : 'STAY IN THE GREEN', this.tension, hi, pull || warn || tight ? '#d8264a' : slack ? '#c4740a' : '#2c8a3e', this.lo());
      if (warn) { const l = stats(e.kind).len * e.size, s = 1.15 + Math.sin(this.t * 40) * 0.08; g.save(); g.translate(clamp(e.x + e.dir * l * 0.3, 24, V.W - 24), Math.max(V.SURF + 6, e.y - l * 0.5)); g.scale(s, s); path([0, -17, 18, 13, -18, 13]); g.lineJoin = 'round'; fill(YELLOW); stroke(INK, 3); text('!', 0, 3, 23); g.restore(); }
      if (warn || (danger && Math.floor(this.t * 8) % 2)) { rr((V.W - w) / 2, y, w, 50, 12); stroke(warn ? YELLOW : this.redT > 0.35 ? '#ff3b5c' : ORANGE, 4.4); }
    },
    // Light that turns slowly behind something special.
    rays(x, y, r, c) { g.save(); g.translate(x, y); g.rotate(calm() ? 0.2 : this.t * 0.35); const q = g.createRadialGradient(0, 0, 0, 0, 0, r); q.addColorStop(0, fade(c, 0.6)); q.addColorStop(0.55, fade(c, 0.4)); q.addColorStop(1, fade(c, 0)); g.fillStyle = q; for (let i = 0; i < 12; i++) { g.rotate(TAU / 12); path([0, 0, r, -r * 0.13, r, r * 0.13]); g.fill(); } g.restore(); },
    // The card with the catch.
    drawCard() {
      const c = this.landed, round = this.mode === 'round', boot = c.kind === 'boot', tier = boot ? { name: 'Oh no...', c: '#857b92' } : TIERS[FISH[c.kind].tier], special = !boot && (c.fresh || (this.adv ? TOP : ['legendary']).includes(FISH[c.kind].tier)), a = this.card || { s: 1, fish: 1, pts: 1, stamp: 1, sa: 1 };
      const w = 292, h = 212, x = (V.W - w) / 2, y = Math.round(V.tall ? V.SURF + Math.min(80, (V.H - V.SURF - h) * 0.3) : (V.H - h) / 2 + 10), mx = V.W / 2, my = y + h / 2;
      g.save(); g.globalAlpha = clamp(this.showT * 5, 0, 1); if (special) this.rays(mx, my, 330, tier.c);
      g.translate(mx, my); g.scale(a.s, a.s); g.translate(-mx, -my); sheet(x, y, w, h, 18, PAPER, 5); rr(x + 4, y + 4, w - 8, h - 8, 15); stroke(tier.c, 4);
      const wy = y + 22; g.save(); rr(x + 14, wy, w - 28, 96, 11); g.clip(); g.fillStyle = shade(0, wy, 0, wy + 96, ...(tier.c2 ? OMEN[FISH[c.kind].tier].sky : ['#8fe0f7', '#2f86c4'])); g.fillRect(x, wy, w, 96); for (let i = 0; i < 6; i++) { const k = (this.t * 0.25 + i / 6) % 1; el(x + 34 + i * 45, wy + 96 - k * 110, 2 + i % 3); g.fillStyle = 'rgba(255,255,255,' + (0.5 * (1 - k)).toFixed(2) + ')'; g.fill(); } g.restore();
      g.save(); g.translate(mx, wy + 49); g.scale(a.fish, a.fish); const s = boot ? 90 : Math.min(220, 86 + stats(c.kind).len * 1.1); fishIn(c.kind, 0, 0, s, 82, this.t * 1.4); g.restore(); rr(x + 14, wy, w - 28, 96, 11); stroke(INK, 2.4);
      const tw = widthOf(tier.name, 17) + 34; rr(mx - tw / 2, y - 12, tw, 27, 9); fill(tone(tier, mx - tw / 2, mx + tw / 2)); stroke(INK, 2.6); text(tier.name, mx, y + 1.6, 17, { c: '#fff', line: INK, lw: 3 });
      text(nameOf(c.kind), mx, y + 137, 27, { max: w - 30 });
      if (round) {
        text(c.cm + ' cm', x + 18, y + 170, 18, { align: 'left', c: SOFT }); if (c.perfect) text('PERFECT x1.25', mx, y + 194, 15, { c: '#2c8a3e' });
        if (a.pts > 0.01) { g.save(); g.translate(x + w - 18, y + 170); g.scale(a.pts, a.pts); text('+' + c.pts, 0, 0, 27, { align: 'right', c: c.pts ? '#2c8a3e' : SOFT }); g.restore(); }
      } else {
        text(boot ? 'A good bait for something strange?' : sizeText(c.cm), mx, y + 163, boot ? 15 : 21, { c: SOFT, max: w - 30 });
        const tags = boot ? [] : [c.record && ['NEW RECORD', PINK], c.big && ['BIG ONE', '#e08a0c'], c.perfect && ['PERFECT', '#2c8a3e']].filter(Boolean), total = tags.reduce((q, [l]) => q + widthOf(l, 14) + 26, -6); let q = mx - total / 2;
        if (a.pts > 0.01) for (const [l, col] of tags) { const lw = widthOf(l, 14) + 20; g.save(); g.translate(q + lw / 2, y + 190); g.scale(a.pts, a.pts); rr(-lw / 2, -11, lw, 22, 11); fill(col); stroke(INK, 2); text(l, 0, 0, 14, { c: '#fff' }); g.restore(); q += lw + 6; }
        if (!tags.length && !boot) text(c.fresh ? 'Fish ' + found() + ' of ' + IDS.length + ' in your book' : 'You have caught ' + me.f[c.kind][0] + ' of these', mx, y + 190, 14, { c: SOFT });
      }
      if (c.fresh) { g.save(); g.translate(x + w - 26, y + 14); g.rotate(0.24); g.scale(a.stamp, a.stamp); g.globalAlpha *= Math.min(1, a.sa); rr(-48, -15, 96, 30, 8); fill(PINK); stroke(INK, 2.8); text('NEW FISH!', 0, 0, 18, { c: '#fff' }); g.restore(); }
      g.restore();
    },
  });

  /* ---------- 9. The menu, the book, the map, the bait box and the aquarium ----------
     game.panel says which one is open: { id, t: seconds it has been open, and what that one needs }. Everything that can be
     pressed is a button(), so the mouse, a finger and the keys (arrows and Enter) all work the same way everywhere. */
  // A small picture of a place.
  const view = (id, x, y, w, h) => put(painted('map' + id, w, h, () => {
    const S = SCENE[id], k = w / 400, q = h / k, s = Math.min(240, q * 0.74); g.save(); g.scale(k, k); g.fillStyle = shade(0, 0, 0, s, ...S.sky[id === 'ember' ? 1 : 0]); g.fillRect(0, 0, 400, s);
    S.far(400, s); if (id === 'ember' || id === 'deep') S.lights(400, s); g.fillStyle = shade(0, s, 0, q, ...S.sea[0]); g.fillRect(0, s, 400, q - s); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(0, s - 1, 400, 4); g.restore();
  }), x, y, w, h);
  const DARK = '#2b2440'; // How a fish looks in the book before it is found.

  let opened = 0; // Counts the pages that were opened, so that each gets a new picture.

  Object.assign(game, {
    /* ---------- Opening, closing, keys ---------- */
    show(id, o) {
      this.panel = { id, t: 0, key: ++opened, ...o }; this.held = false; this.down = null; this.drag = null; this.hot = ''; this.sel = ''; btns.length = 0; if (id !== 'news') snd.page();
      if (id === 'book') { this.newInBook = false; if (!this.panel.tab) this.panel.tab = this.mode === 'menu' ? me.w : world.place; }
      if (id === 'bait') this.looked('b', BAIT.filter((b) => hasBait(b.id))); if (id === 'map') this.looked('p', PLACES.filter((p) => openPlace(p.id)));
      if (id === 'tank') { this.looked('d', me.d.map((d) => ({ id: d }))); this.fillTank(); } if (id === 'news') snd.news();
    },
    shut() {
      const p = this.panel; if (!p) return; this.down = null; this.sel = ''; this.hot = ''; btns.length = 0; ctx.canvas.style.cursor = '';
      if (p.fish) { this.sel = 'f' + p.fish; p.fish = null; snd.page(); return; }
      if (p.pick) { this.show('tank'); return; }
      if (p.id === 'news') { this.news.shift(); if (this.news.length) { this.show('news'); return; } }
      this.panel = null; snd.page(); if (p.id === 'chest' && this.news.length) this.show('news');
    },
    menuKey(e) {
      const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.code], p = this.panel, find = (id) => btns.find((b) => b.id === id), at = find(this.sel), main = find(p ? 'ok' : 'adv');
      const first = main || find({ book: p.fish ? 'next' : 'tab' + p.tab, map: 'go' + world.place, bait: 'b' + me.g, tank: p.decor ? 'tDECOR' : 'tFISH' }[p.id]) || btns[0]; // Where the arrows start.
      if (dir) {
        this.keys = true; let best = null, far = 1e9; const x = at && at.x + at.w / 2, y = at && at.y + at.h / 2;
        if (at) for (const b of btns) { const dx = b.x + b.w / 2 - x, dy = b.y + b.h / 2 - y, on = dx * dir[0] + dy * dir[1], off = Math.abs(dx * dir[1] + dy * dir[0]); if (b !== at && on > 4 && on + off * 2.4 < far) { far = on + off * 2.4; best = b; } }
        this.sel = (best || at || first || { id: '' }).id; snd.nibble();
      } else if ((e.code === 'Enter' || e.code === 'Space') && !e.repeat) { const b = this.keys && at ? at : main; if (b) { snd.tap(); b.go(); } else if (first) { this.keys = true; this.sel = first.id; } }
      else if (this.panel && !e.repeat && ['KeyB', 'KeyF', 'KeyA', 'KeyT', 'KeyM'].includes(e.code) && this.panel.id !== 'chest' && this.panel.id !== 'news') this.shut();
    },
    drawPanel() {
      const p = this.panel, k = calm() ? 1 : Math.min(1, p.t * 6), s = 0.94 + 0.06 * (1 - (1 - k) ** 3);
      g.save(); g.globalAlpha = k; g.translate(V.W / 2, V.H / 2); g.scale(s, s); g.translate(-V.W / 2, -V.H / 2); const draw = { book: this.drawBook, map: this.drawMap, bait: this.drawBait, news: this.drawNews, chest: this.drawChest }[p.id].bind(this, p);
      // A page of the book only changes when something is pressed. The map and the bait box move a little, the rest all the time.
      if (p.fish || p.id === 'news' || p.id === 'chest') draw(); else kept('page', 0, 0, V.W, V.H, [p.key, p.tab, me.a.f.length, me.u, p.id !== 'book' ? Math.floor(this.t * 8) : p.tab === 'giants' ? Math.floor(minutes() * 60) : ''].join(), draw); g.restore();
    },
    panelTick(dt) {
      const p = this.panel, was = p.t; p.t += dt; const at = (s) => was < s && p.t >= s;
      if (p.id === 'chest') { if (at(0.15)) snd.rattle(); if (at(0.9)) { snd.open(); this.flash = 0.2; p.got = this.prize(); } }
      if (p.id === 'tank') this.tankTick(dt);
    },
    // The big sheet of paper most of them are on. Gives back the free part of it.
    box(title, c) {
      const { W, H, tall, small } = V, w = tall ? W - 16 : Math.min(W - 24, 780), h = H - (tall ? 26 : small ? 16 : 40), x = (W - w) / 2, y = (H - h) / 2 - 2; sheet(x, y, w, h, 18, PAPER, 5);
      g.save(); rr(x, y, w, h, 18); g.clip(); g.fillStyle = c; g.fillRect(x, y, w, 44); g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x, y, w, 7); g.fillStyle = INK; g.fillRect(x, y + 43, w, 2.6); g.restore();
      text(title, x + w / 2, y + 23, 25, { c: '#fff', line: INK, max: w - 110 }); button('shut', x + w - 43, y + 4, 34, 30, { icon: 'shut', s: 0.7, c: '#ff8a9a', ink: true, r: 9 }, () => this.shut()); return { x: x + 10, y: y + 54, w: w - 20, h: h - 62 };
    },
    bar(x, y, w, h, v, c = GREEN) { rr(x, y, w, h, h / 2); fill('#dcc9a4'); if (v > 0) { rr(x, y, Math.max(h, w * Math.min(1, v)), h, h / 2); fill(c); } },

    /* ---------- The start menu ---------- */
    drawMenu() {
      const { W, H, SURF, DOCK, tall, small } = V, n = found(), best = Arcade.store.get('fishing'), r = rumour(), cx = tall ? W / 2 + 20 : (DOCK + W) / 2 + 6;
      // The name of the game rocks on the waves.
      const size = tall ? 66 : small ? 54 : 84, word = [...Arcade.say('FISHING')], left = cx - (widthOf('FISHING', size) + 18) / 2, y = tall ? 46 + (H - 560) * 0.16 : small ? 46 : 78, t = calm() ? 0 : this.t, edges = [], tops = [];
      let x = left; word.forEach((l, i) => { // First the dark edge of every letter, then the letters: painted once each.
        const w = widthOf(l, size), pw = w + size * 0.5, ph = size * 1.4, at = [x + w / 2, y + Math.sin(t * 2 + i * 0.7) * 3.4, Math.sin(t * 1.4 + i) * 0.03]; x += w + 3;
        for (const top of [0, 1]) (top ? tops : edges).push([at, pw, ph, painted('letter' + i + top, pw, ph, () => { g.translate(pw / 2, ph / 2); if (top) text(l, 0, 0, size, { c: shade(0, -size * 0.4, 0, size * 0.4, '#fff7c2', '#ffc93c') }); else for (const d of [5, 0]) text(l, 0, d, size, { c: INK, line: INK, lw: size * 0.22 }); })]);
      });
      for (const [[a, b, turn], pw, ph, img] of [...edges, ...tops]) { g.save(); g.translate(a, b); g.rotate(turn); put(img, -pw / 2, -ph / 2, pw, ph); g.restore(); }
      kept('menu', 0, SURF, W, H - SURF, [n, best, r.done, r.id, Math.floor(this.t * 12)].join(), () => {
      const adventure = (q, z, w, h) => button('adv', q, z, w, h, { c: ORANGE, r: 18, draw: () => { const f = this.showOff(), s = Math.min(92, h * 1.1); fishIn(f, q + 16 + s / 2, z + h / 2, s, h - 26, this.t, has(f) ? null : DARK); const m = q + s + 24, l = w - s - 38; text('ADVENTURE', m + l / 2, z + h / 2 - 12, 32, { c: '#fff', line: INK, max: l }); this.bar(m + 4, z + h / 2 + 11, l - 8, 13, n / IDS.length, '#8fe05a'); rr(m + 4, z + h / 2 + 11, l - 8, 13, 6.5); stroke(INK, 2); text(n + ' of ' + IDS.length + ' fish', m + l / 2, z + h / 2 + 17.6, 13.5, { c: n > 34 ? INK : INK }); } }, () => { this.startAdventure(); snd.cast(); });
      const quick = (q, z, w, h) => button('quick', q, z, w, h, { c: BLUE, r: 16, draw: () => { icon('clock', q + 34, z + h / 2, 1.25); text('60 SECONDS', q + 62, z + h / 2 - 9, 23, { c: '#fff', line: INK, align: 'left', max: w - 74 }); text(best ? 'Best ' + best : 'One round for points', q + 62, z + h / 2 + 14, 15, { c: '#fff', line: fade(INK, 0.55), align: 'left', max: w - 74 }); } }, () => { this.startRound(); snd.cast(); });
      const book = (q, z, w, h) => button('book', q, z, w, h, { c: '#ff9dbb', ink: true, icon: 'book', label: 'BOOK', row: true, size: 18, r: 14 }, () => this.show('book'));
      const tank = (q, z, w, h) => button('tank', q, z, w, h, { c: '#8fe4ff', ink: true, icon: 'tank', label: 'AQUARIUM', row: true, size: 18, r: 14 }, () => this.show('tank'));
      const news = (q, z, w, h) => button('rumour', q, z, w, h, { r: 14, draw: () => {
        star(q + 23, z + 21, 12, this.t); text(r.done ? 'YOU SOLVED IT TODAY!' : 'TODAY\'S RUMOUR', q + 42, z + 20, 16, { align: 'left', c: r.done ? '#2c8a3e' : '#c4640a', max: w - 54 }); const s = 88;
        lines(r.done ? 'It was a ' + FISH[r.id].name + '. A new rumour comes tomorrow.' : FISH[r.id].name + ' was seen at ' + placeOf(r.at).name + '!', q + 14, z + 42, 16, w - s - 34, { align: 'left', c: INK, gap: 19 }); g.save(); rr(q + w - s - 10, z + 10, s, h - 20, 9); g.clip(); view(r.at, q + w - s - 10, z + 10, s, h - 20); g.fillStyle = 'rgba(20,16,44,.25)'; g.fillRect(q + w - s - 10, z + 10, s, h - 20); g.restore(); fishIn(r.id, q + w - s / 2 - 10, z + h / 2, s - 18, h - 38, this.t, has(r.id) ? null : DARK); rr(q + w - s - 10, z + 10, s, h - 20, 9); stroke(INK, 2.2);
      } }, () => { this.startAdventure(r.at); snd.cast(); });
      if (tall) { const k = clamp((H - 560) / 240, 0, 1), gap = 12 + k * 8, w = 320, q = (W - w) / 2, z = SURF + 20 + k * 26, h1 = 86 + k * 12, h2 = 60 + k * 6, h3 = 50 + k * 6; adventure(q, z, w, h1); quick(q, z + h1 + gap, w, h2); book(q, z + h1 + h2 + gap * 2, 154, h3); tank(q + 166, z + h1 + h2 + gap * 2, 154, h3); news(q - 10, z + h1 + h2 + h3 + gap * 3, w + 20, 88); }
      else { const w = Math.min(304, (W - DOCK - 44) / 2), q = cx - w - 9, m = cx + 9, z = SURF + (small ? 18 : 62), h1 = 112, h2 = 96, a = 80; adventure(q, z, w, h1); news(q, z + h1 + 16, w, h2); quick(m, z, w, a); const h3 = (h1 + h2 + 16 - a - 32) / 2; book(m, z + a + 16, w, h3); tank(m, z + a + h3 + 32, w, h3); }
      });
      if (ready()) { const w = Math.min(304, (W - DOCK - 44) / 2); if (tall) this.drawClocks(140, y + 40 + (SURF - y - 40 - 50) * 0.42, W - 152, 46); else this.drawClocks(cx - w - 9, small ? SURF - 43 : SURF + 9, w * 2 + 18, small ? 34 : 38); }
    },
    // When the next giants come. One that is here now has its own colours, and one press brings you to it.
    drawClocks(x, y, w, h) {
      const all = visits().sort((a, b) => GIANTS[a.tier].every - GIANTS[b.tier].every), now = all.find(isHere), gap = 9, cw = (w - 2 * gap) / 3, row = cw > 130, white = { c: '#fff', line: INK, lw: 3.4 };
      kept('clocks', x - 8, y - 8, w + 16, h + 22, [Math.floor(minutes() * 60), now ? Math.floor(this.t * 10) : ''].join(), () => all.forEach((v, i) => {
        const T = TIERS[v.tier], here = v === now, q = x + i * (cw + gap), s = timeText(here ? v.left : v.next), beat = here ? 1 + Math.sin(this.t * 7) * 0.05 : 1, tw = row ? 78 : cw - 8;
        button('clock' + v.tier, q, y, cw, h, { r: 11, flat: true, draw: () => {
          if (here) { rr(q, y, cw, h, 11); fill(tone(T, q, q + cw)); } else { rr(q + 4, y + 4, tw, row ? h - 8 : h / 2 - 4, 7.5); fill(tone(T, q + 4, q + 4 + tw)); }
          text(T.name, q + 4 + tw / 2, y + (row ? h / 2 : h * 0.29), row ? 16 : 14.5, { ...white, max: tw - 8 }); const l = row ? cw - tw - 12 : cw - 12; text(here ? (row ? 'HERE! ' + s : 'HERE!') : s, q + cw - 6 - l / 2, y + (row ? h / 2 : h * 0.73), (row ? 18 : 17) * beat, here ? { ...white, max: l } : { max: l });
        } }, () => { if (here) { this.startAdventure(); snd.cast(); } else this.show('book', { tab: 'giants' }); });
      }));
    },
    // The fish on the ADVENTURE button: one of yours, or somebody you still have to meet.
    showOff() { const mine = Object.keys(me.f).filter((id) => FISH[id]); const from = mine.length ? mine : ['rainbow', 'carp', 'eel', 'aurora']; return from[Math.floor(this.t / 3.2) % from.length]; },

    /* ---------- The fish book ---------- */
    drawBook(p) {
      const b = this.box(p.pick ? 'Fish for your aquarium: ' + me.a.f.length + '/' + room() : 'Fish book: ' + found() + ' of ' + IDS.length, BLUE); if (p.fish) return this.drawFishPage(b, p);
      const { tall, small } = V, tabs = [...PLACES.map((q) => [q.id, q.short]), ['seasons', 'Seasons'], ['giants', 'Giants'], ...(p.pick ? [] : [['records', 'Records']])], n = tall ? 5 : tabs.length, tw = (b.w - (n - 1) * 6) / n, th = small ? 24 : 28;
      tabs.forEach(([id, name], i) => { const on = p.tab === id; button('tab' + id, b.x + (i % n) * (tw + 6), b.y + Math.floor(i / n) * (th + 10), tw, th, { label: name, size: 14, flat: true, ink: true, c: on ? YELLOW : '#eadcc0', r: 8 }, () => { p.tab = id; snd.page(); }); });
      const top = b.y + Math.ceil(tabs.length / n) * (th + 10) + 2; if (p.tab === 'records' || p.tab === 'giants') return this[p.tab === 'giants' ? 'drawGiants' : 'drawRecords']({ x: b.x, y: top, w: b.w, h: b.y + b.h - top }, p);
      // One line about the page, then the fish.
      const ids = p.tab === 'seasons' ? SEASONAL : pageOf(p.tab), have = ids.filter(has).length, place = PLACES.find((q) => q.id === p.tab), hl = small ? 22 : 30, my = top + hl / 2 - 1; let x = b.x + 4;
      if (place && !openPlace(place.id)) { icon('lock', x + 8, my - 4, 0.68); x += 24; text('Opens when you know ' + place.need + ' kinds of fish', x, my, 16, { align: 'left', c: SOFT, max: b.w - 90 }); }
      else text(place ? place.name + ': ' + place.about.toLowerCase() : 'They come to every place, but only in their season', x, my, 16, { align: 'left', c: SOFT, max: b.w - (place ? 170 : 90) });
      text(have + '/' + ids.length, b.x + b.w - 4, my, 19, { align: 'right' }); if (place && openPlace(place.id) && !tall || (place && b.w > 340 && openPlace(place.id))) { const done = full(place.id); g.save(); if (!done) g.globalAlpha = 0.45; thing(place.prize, b.x + b.w - 74, my + 12, 0.26, 0); g.restore(); if (done) icon('tick', b.x + b.w - 98, my, 0.7, GREEN); }
      const season4 = SEASONS.map((s) => pageOf(s.id)), cells = p.tab !== 'seasons' ? ids : !tall && !small ? [...SEASONS, ...season4.map((l) => l[0]), ...season4.map((l) => l[1])] : SEASONS.flatMap((s, i) => [s, ...season4[i]]), cols = tall ? 3 : small ? 6 : 4, rows = Math.ceil(cells.length / cols), y0 = top + hl + 2, gap = small ? 8 : 9, w = (b.w - (cols - 1) * gap) / cols, h = Math.min(tall ? 126 : 150, (b.y + b.h - y0 - (rows - 1) * (gap + 3) - 4) / rows);
      cells.forEach((c, i) => { const q = b.x + (i % cols) * (w + gap), z = y0 + Math.floor(i / cols) * (h + gap + 3); if (typeof c === 'string') this.cell(c, q, z, w, h, p); else { const now = c === season(), mid = z + h / 2; text(c.name, q + w / 2, mid - 12, 22, { c: { winter: '#2f8fd0', spring: '#d8588f', summer: '#e08a0c', autumn: '#b8521c' }[c.id], max: w - 6 }); lines(now ? 'Here now!' : c.span, q + w / 2, mid + 11, 13.5, w - 8, { c: now ? '#2c8a3e' : SOFT }); } });
    },
    // The giants: a line for each tier that says when the next one comes, and under it its fish.
    drawGiants(b, p) {
      const { tall, small } = V, cols = tall ? 3 : 6, rows = tall ? 4 : 2, hh = small ? 25 : 29, gap = small ? 8 : 9, w = (b.w - (cols - 1) * gap) / cols, h = Math.min(tall ? 126 : 150, (b.h - (tall ? 3 : 2) * hh - rows * (gap + 3)) / rows);
      const part = (tier, x, y, n) => {
        const T = TIERS[tier], k = GIANTS[tier], v = visitOf(tier), here = isHere(v), ww = n * w + (n - 1) * gap, tw = widthOf(T.name, 15) + 20, my = y + hh / 2 - 2, s = !ready() ? 'First catch 3 fish' : here ? 'HERE! ' + timeText(v.left) : 'in ' + timeText(v.next), sw = widthOf(s, 16);
        rr(x + 1, my - 10.5, tw, 21, 8); fill(tone(T, x, x + tw)); stroke(INK, 2.2); text(T.name, x + 1 + tw / 2, my, 15, { c: '#fff', line: INK, lw: 3 }); text('every ' + k.every + ' minutes', x + tw + 9, my, 14, { align: 'left', c: SOFT, max: ww - tw - sw - 18 }); text(s, x + ww - 2, my, 16, { align: 'right', c: here ? '#2c8a3e' : INK });
        pageOf('giants').filter((id) => FISH[id].tier === tier).forEach((id, i) => this.cell(id, x + (i % n) * (w + gap), y + hh + Math.floor(i / n) * (h + gap + 3), w, h, p));
      };
      const one = hh + h + gap + 3; part('mythic', b.x, b.y, cols); const y = b.y + one + (tall ? h + gap + 3 : 0); part('divine', b.x, y, 3); if (tall) part('cosmic', b.x, y + one, 3); else part('cosmic', b.x + 3 * (w + gap), y, 3);
    },
    // One fish on a page. Before it is found it is only a dark shape, with the signs of when it comes.
    cell(id, x, y, w, h, p) {
      const f = FISH[id], k = has(id), secret = f.tier === 'secret' && !k, tier = TIERS[f.tier], hint = !secret || me.n.includes(f.at), inTank = me.a.f.includes(id), dim = p.pick && !k, wet = tier.c2 ? OMEN[f.tier].sky : (SCENE[f.at] || SCENE.coral).sea[0], grey = tier.c2 ? [mix(tier.c, '#8b83a3', 0.55), mix(tier.c2, '#a79fbb', 0.5)] : ['#a79fbb', '#8b83a3'];
      button('f' + id, x, y, w, h, { r: 10, flat: true, c: k ? '#fffaf0' : '#d9d0e2', draw: () => {
        const ih = h - 25; g.save(); if (dim) g.globalAlpha *= 0.5; rr(x + 4, y + 4, w - 8, ih, 7); g.clip(); g.fillStyle = k ? shade(0, y, 0, y + ih, ...(tier.c2 ? wet : [mix(wet[0], '#ffffff', 0.34), mix(wet[0], wet[1], 0.3)])) : shade(0, y, 0, y + ih, ...grey); g.fillRect(x, y, w, h);
        if (hint) pic(id, x + w / 2, y + 4 + ih / 2, w - 22, ih - 12, k ? null : DARK); else text('?', x + w / 2, y + 6 + ih / 2, Math.min(50, ih * 0.8), { c: DARK }); g.restore();
        const signs = secret ? [] : [f.sky && signOf(f.sky, f.when === 'night' ? 'night' : 'day'), f.when && HOURSIGN[f.when]].filter((s, i, l) => s && l.indexOf(s) === i); signs.forEach((s, i) => { el(x + 15 + i * 20, y + 15, 9.4); fill('rgba(255,255,255,.88)'); icon(s, x + 15 + i * 20, y + 15, 0.6); });
        if (f.home) { const s = placeOf(f.home).short, tw = widthOf(s, 12) + 11; rr(x + 8, y + 8, tw, 16, 6); fill('rgba(255,255,255,.9)'); text(s, x + 8 + tw / 2, y + 16, 12); }
        if (k && me.f[id][1] >= trophy(id)) icon('cup', x + w - 15, y + 16, 0.72);
        text(k ? f.name : '???', x + w / 2, y + h - 11.5, 13.5, { max: w - 10, c: k ? INK : SOFT }); g.fillStyle = tone(tier, x + 4, x + w - 4); rr(x + 4, y + 1 + ih, w - 8, 4, 2); g.fill();
        if (p.pick && inTank) { el(x + w - 14, y + 14, 11); fill(GREEN); stroke(INK, 2); icon('tick', x + w - 14, y + 14, 0.72); }
      } }, () => { if (p.pick) { if (k) this.tankFish(id); } else { p.fish = id; snd.page(); } });
    },
    drawFishPage(b, p) {
      const id = p.fish, f = FISH[id], k = has(id), m = me.f[id] || [0, 0, 0], tier = TIERS[f.tier], secret = f.tier === 'secret' && !k, note = secret && me.n.includes(f.at), { tall, small } = V, ids = p.tab === 'seasons' ? SEASONAL : pageOf(f.at) , at = ids.indexOf(id), place = PLACES.find((q) => q.id === f.at), s = SEASONS.find((q) => q.id === f.at);
      const pw = tall ? b.w : Math.round(b.w * 0.46), ph = tall ? Math.min(290, b.h * 0.4) : b.h - (small ? 46 : 58), wet = tier.c2 ? OMEN[f.tier].sky : (SCENE[f.at] || SCENE[me.w]).sea[0], home = f.home && placeOf(f.home), wait = tier.c2 && waitFor(id);
      // The fish in its own water.
      g.save(); rr(b.x, b.y, pw, ph, 14); g.clip(); g.fillStyle = shade(0, b.y, 0, b.y + ph, ...(k ? wet : tier.c2 ? [mix(tier.c, '#8b83a3', 0.5), mix(tier.c2, '#9a92b2', 0.45)] : ['#9a92b2', '#5f5878'])); g.fillRect(b.x, b.y, pw, ph); if (k && TOP.includes(f.tier)) this.rays(b.x + pw / 2, b.y + ph / 2, pw, tier.c);
      for (let i = 0; i < 9; i++) { const q = (this.t * 0.16 + i / 9) % 1; el(b.x + ((i * 0.37 + 0.08) % 1) * pw, b.y + ph - q * (ph + 20), 2 + i % 3 * 1.4); g.fillStyle = 'rgba(255,255,255,' + (0.4 * (1 - q)).toFixed(2) + ')'; g.fill(); }
      if (secret && !note) text('?', b.x + pw / 2, b.y + ph / 2, ph * 0.6, { c: DARK }); else fishIn(id, b.x + pw / 2, b.y + ph / 2 + Math.sin(this.t * 1.6) * 3, pw * 0.72, ph * 0.66, this.t, k ? null : DARK); g.restore(); rr(b.x, b.y, pw, ph, 14); stroke(INK, 2.6);
      if (k && m[1] >= trophy(id)) icon('cup', b.x + pw - 26, b.y + 26, 1.5);
      const go = (d) => () => { p.fish = ids[(at + d + ids.length) % ids.length]; snd.page(); }; button('prev', b.x + 8, b.y + ph / 2 - 20, 34, 38, { icon: 'back', s: 0.8 }, go(-1)); button('next', b.x + pw - 42, b.y + ph / 2 - 20, 34, 38, { icon: 'next', s: 0.8 }, go(1));
      // What is known about it.
      const x = tall ? b.x + 4 : b.x + pw + 18, w = b.x + b.w - x - 4; let y = tall ? b.y + ph + 26 : b.y + 16; text(k ? f.name : '???', x, y, small ? 25 : 28, { align: 'left', max: w - 100 }); const tw = widthOf(tier.name, 15) + 22; rr(x + w - tw, y - 13, tw, 26, 9); fill(tone(tier, x + w - tw, x + w)); stroke(INK, 2.2); text(tier.name, x + w - tw / 2, y, 15, { c: '#fff' });
      y += small ? 24 : 30; const row = small ? 25 : tall ? clamp((b.y + b.h - y - 128) / 6, 23, 30) : 33, when = [HOURS[f.when], f.sky && WEATHER[f.sky].fish].filter(Boolean).join(', ') || 'Any time', bait = BAITS[f.like];
      const facts = tier.c2 ? [['Where', home ? home.name : 'Every place', home && !openPlace(home.id) && 'lock'], ['When', 'Every ' + GIANTS[f.tier].every + ' minutes' + (home ? '' : ', in turns')], ['Next time', !ready() ? 'First catch 3 fish' : wait ? 'In ' + timeText(wait) : 'It is here now!'], ['Loves', bait.name, null, f.like], ['Hearts', '', null, null, GIANTS[f.tier].hearts], ['Caught', m[0] + (m[0] > 1 ? ' times' : ' time') + ', longest ' + sizeText(m[1])]] : [['Where', place ? place.name : 'Every place'], ['When', secret ? 'Unknown' : s ? s.span : when, !secret && !s && (f.sky ? signOf(f.sky, f.when === 'night' ? 'night' : 'day') : HOURSIGN[f.when])], ['Loves', secret ? 'Unknown' : bait.name, null, !secret && f.like], ['Caught', m[0] ? m[0] + (m[0] > 1 ? ' times' : ' time') : k ? 'In a 60 second round' : 'Not yet'], ['Longest', m[1] ? sizeText(m[1]) + (m[1] >= trophy(id) ? '' : '  (cup from ' + sizeText(trophy(id)) + ')') : '-'], ['First day', m[2] ? dayText(m[2]) : '-']];
      for (const [a, v, sign, l, n] of k ? facts : facts.slice(0, tier.c2 ? 5 : 3)) { text(a, x, y, 15.5, { align: 'left', c: SOFT }); let q = x + 78; if (sign) { icon(sign, q + 10, y, 0.8); q += 26; } if (l) { lure(l, q + 10, y, 0.56, 0); q += 28; } if (n) hearts(n, n, q + n * 11, y, 0.8); text(v, q, y, 17, { align: 'left', max: x + w - q }); y += row; }
      const say = k ? f.say : tier.c2 ? 'Pull it in ' + GIANTS[f.tier].hearts + ' times to catch it. Each time it breaks free, it gets angrier!' : note ? place.clue : secret ? 'Nobody knows how to meet it. Maybe there is a note in a treasure chest?' : s ? 'It only comes in ' + s.name.toLowerCase() + '.' : 'Not found yet. ' + (hasBait(f.like) ? 'You have the bait it loves!' : 'You don\'t have its bait yet, but it may bite anyway.'), by = b.y + b.h - (small ? 38 : 46);
      lines('“' + say + '”', x, y + (tall ? 6 : 4), tall ? 17 : small ? 15.5 : 18, w, { align: 'left', c: note ? '#c4640a' : '#4a3a63' });
      const mw = tall ? (b.w - 12) / 2 : (pw - 12) / 2, bh = small ? 32 : 40; button('back', b.x, by, mw, bh, { label: 'BACK', size: 17 }, () => this.shut());
      if (k) { const on = me.a.f.includes(id), all = !on && me.a.f.length >= room(); button('tankit', b.x + mw + 12, by, mw, bh, { label: on ? 'TAKE OUT' : all ? 'AQUARIUM FULL' : 'TO AQUARIUM', size: 16, c: on ? '#c9bdd6' : all ? '#d8cfe0' : '#7fdcff', ink: true }, () => { if (all) this.show('book', { pick: true, tab: p.tab }); else this.tankFish(id); }); }
    },
    drawRecords(b) {
      const { tall, small } = V, m = me.m, cups = IDS.filter((id) => has(id) && me.f[id][1] >= trophy(id)).length, tiles = [['Fish caught', m.fish], ['Cups for big ones', cups], ['Perfect hooks', m.perfect], ['Treasure chests', m.chest], ['Rumours solved', me.r], ['Giants caught', m.giant]];
      const cols = tall ? 3 : 2, w = tall ? (b.w - 16) / 3 : (b.w * 0.4 - 8) / 2, h = tall ? 62 : Math.min(76, (b.h - 20) / 3); tiles.forEach(([a, n], i) => { const x = b.x + (i % cols) * (w + 8), y = b.y + 4 + Math.floor(i / cols) * (h + 8); rr(x, y, w, h, 10); fill('#ffe9b8'); stroke('#dcbf86', 2); text(n, x + w / 2, y + h * 0.38, 25, { max: w - 10 }); text(a, x + w / 2, y + h * 0.78, 13, { c: SOFT, max: w - 8 }); });
      const x = tall ? b.x : b.x + b.w * 0.4 + 14, w2 = b.x + b.w - x, y0 = tall ? b.y + 162 : b.y + 14, long = IDS.filter((id) => has(id) && me.f[id][1]).sort((p, q) => me.f[q][1] - me.f[p][1]); text('Your longest fish', x + 2, y0, 19, { align: 'left' });
      if (!long.length) { lines('Catch a fish in the adventure and it shows up here.', x + 2, y0 + 30, 16, w2 - 8, { align: 'left', c: SOFT }); return; }
      const row = small ? 38 : 46, n = Math.min(long.length, Math.floor((b.y + b.h - y0 - 14) / row)); long.slice(0, n).forEach((id, i) => { const y = y0 + 16 + i * row; rr(x, y, w2, row - 6, 9); fill(i % 2 ? '#fff1d3' : '#ffe9c2'); text(i + 1, x + 17, y + row / 2 - 3, 18, { c: ['#d08a00', '#75808f', '#b0632c'][i] || SOFT }); pic(id, x + 66, y + row / 2 - 3, 62, row - 12); text(FISH[id].name, x + 106, y + row / 2 - 3, 17, { align: 'left', max: w2 - 214 }); text(sizeText(me.f[id][1]), x + w2 - 12, y + row / 2 - 3, 18, { align: 'right' }); if (me.f[id][1] >= trophy(id)) icon('cup', x + w2 - 88, y + row / 2 - 3, 0.72); });
    },

    /* ---------- The map ---------- */
    drawMap() {
      const b = this.box('Where do you want to fish?', GREEN), { tall, small } = V, r = rumour(), cols = tall ? 2 : 3, rows = 6 / cols, gap = 12, w = (b.w - (cols - 1) * gap) / cols, h = Math.min(tall ? 210 : 220, (b.h - (rows - 1) * (gap + 4) - 6) / rows), y0 = b.y + (b.h - rows * h - (rows - 1) * (gap + 4)) / 2;
      PLACES.forEach((q, i) => {
        const x = b.x + (i % cols) * (w + gap), y = y0 + Math.floor(i / cols) * (h + gap + 4), open = openPlace(q.id), here = this.mode === 'adv' && q.id === world.place, all = pageOf(q.id), n = all.filter(has).length, low = small ? 40 : 46;
        button('go' + q.id, x, y, w, h, { r: 14, flat: true, c: here ? '#d8f5c0' : PAPER, draw: () => {
          g.save(); rr(x + 5, y + 5, w - 10, h - low - 5, 10); g.clip(); view(q.id, x + 5, y + 5, w - 10, h - low - 5); if (!open) { g.fillStyle = 'rgba(38,30,62,.72)'; g.fillRect(x, y, w, h); } g.restore(); rr(x + 5, y + 5, w - 10, h - low - 5, 10); stroke(INK, 2);
          if (!open) { const my = y + (h - low) / 2; icon('lock', x + w / 2, my - 12, 1.05, '#ffffff'); text('Find ' + (q.need - found()) + ' more', x + w / 2, my + 20, 17, { c: '#fff', max: w - 20 }); }
          text(q.name, x + 11, y + h - low + 13, 18, { align: 'left', max: w - 22 }); this.bar(x + 11, y + h - 16, w - 62, 9, n / all.length); text(n + '/' + all.length, x + w - 11, y + h - 11, 14, { align: 'right', c: SOFT });
          if (here) { rr(x + 11, y + 11, 52, 22, 8); fill(GREEN); stroke(INK, 2); text('HERE', x + 37, y + 22, 14, { c: '#fff' }); } if (open && r.at === q.id && !r.done) { star(x + w - 24, y + 25, 14, this.t); }
        } }, () => { if (!open) { snd.tooSoon(); return; } if (here) { this.shut(); return; } this.startAdventure(q.id); snd.cast(); });
      });
    },

    /* ---------- The bait box ---------- */
    drawBait() {
      const b = this.box('Bait box', '#f0a51e'), { small } = V, gap = 10, w = (b.w - gap) / 2, h = Math.min(114, (b.h - 4 * (gap + 3)) / 5), y0 = b.y + (b.h - 5 * h - 4 * (gap + 3)) / 2;
      BAIT.forEach((q, i) => {
        const x = b.x + (i % 2) * (w + gap), y = y0 + Math.floor(i / 2) * (h + gap + 3), open = hasBait(q.id), on = me.g === q.id, r = Math.min(27, h * 0.4), tx = x + r * 2 + 17, tw = w - r * 2 - 25;
        button('b' + q.id, x, y, w, h, { r: 13, flat: true, c: on ? '#c9f0a8' : open ? PAPER : '#e2dae8', draw: () => {
          el(x + r + 9, y + h / 2, r); fill(open ? '#aee6fa' : '#b7aec6'); stroke(INK, 2.2); lure(q.id, x + r + 9, y + h / 2, r / 25, this.t, open ? null : DARK); const v = Math.min(q.goal || 1, me.m[q.count] || 0), one = small || h < 62;
          text(q.name, tx, y + (one ? 14 : 18), 17, { align: 'left', max: on ? tw - 30 : tw }); if (on) { el(x + w - 17, y + 17, 11); fill(GREEN); stroke(INK, 2); icon('tick', x + w - 17, y + 17, 0.72); }
          if (open) lines(q.text, tx, y + (one ? 31 : 37), 13.5, tw, { align: 'left', c: SOFT, gap: 15 }); else { const l = lines(q.job, tx, y + (one ? 30 : 36), 13.5, tw, { align: 'left', c: '#5a4a72', gap: 14.5 }); if (l < 20 || h > 74) { this.bar(tx, y + h - 17, tw - 38, 9, v / q.goal, ORANGE); text(v + '/' + q.goal, x + w - 9, y + h - 12, 13.5, { align: 'right' }); } else text(v + '/' + q.goal, x + w - 9, y + (one ? 14 : 18), 13.5, { align: 'right' }); }
        } }, () => { if (!open) { snd.tooSoon(); return; } if (!on) { me.g = q.id; save(true); snd.hook(); } this.shut(); });
      });
    },

    /* ---------- Cards with news, and the treasure chest ---------- */
    small(h, c, title) { // A card in the middle. Gives back the middle and the top.
      const w = 312, x = (V.W - w) / 2, y = (V.H - h) / 2; this.rays(V.W / 2, y + h / 2, 380, c); sheet(x, y, w, h, 20, PAPER, 5); rr(x + 4, y + 4, w - 8, h - 8, 17); stroke(c, 4); const tw = Math.min(w + 10, widthOf(title, 22) + 40); rr(V.W / 2 - tw / 2, y - 17, tw, 36, 12); fill(c); stroke(INK, 2.8); text(title, V.W / 2, y + 1, 22, { c: '#fff', line: INK, max: tw - 22 }); return { x: V.W / 2, y, w, left: x };
    },
    choice(b, y, yes, go, no) { // One or two buttons at the bottom of a card.
      if (no) button('no', b.left + 20, y, 118, 44, { label: no, size: 17 }, () => this.shut()); const w = no ? 142 : 170; button('ok', no ? b.left + b.w - 20 - w : b.x - w / 2, y, w, 44, { label: yes, size: 19, c: GREEN }, go || (() => this.shut()));
    },
    drawNews() {
      const n = this.news[0]; if (!n) { this.panel = null; return; } const t = this.t, say = (b, big, small, y) => { text(big, b.x, b.y + y, 25, { max: b.w - 34 }); lines(small, b.x, b.y + y + 27, 16, b.w - 44, { c: SOFT, gap: 19 }); };
      if (n.k === 'bait') { const b = this.small(296, ORANGE, 'NEW BAIT!'); el(b.x, b.y + 84, 50); fill('#aee6fa'); stroke(INK, 2.8); lure(n.id, b.x, b.y + 84, 1.9, t); say(b, BAITS[n.id].name, BAITS[n.id].text, 160); this.choice(b, b.y + 234, 'USE IT', () => { me.g = n.id; save(true); this.looked('b', [n]); this.shut(); }, 'LATER'); }
      else if (n.k === 'place') { const b = this.small(306, GREEN, 'A NEW PLACE!'); g.save(); rr(b.left + 20, b.y + 32, b.w - 40, 122, 12); g.clip(); view(n.id, b.left + 20, b.y + 32, b.w - 40, 122); g.restore(); rr(b.left + 20, b.y + 32, b.w - 40, 122, 12); stroke(INK, 2.6); say(b, placeOf(n.id).name, placeOf(n.id).about, 180); this.choice(b, b.y + 244, 'GO THERE', () => { this.news.shift(); this.looked('p', [n]); this.startAdventure(n.id); snd.cast(); }, 'LATER'); }
      else if (n.k === 'giant') { const T = TIERS[FISH[n.id].tier], b = this.small(306, T.c, 'YOUR FIRST ' + T.name.toUpperCase() + '!'); glow(b.x, b.y + 90, 84, T.c2, 0.75); thing(n.prize, b.x, b.y + 146, 1.12, t); say(b, DECOR[n.prize], 'Only the best fishers have one. This is for your aquarium.', 176); this.choice(b, b.y + 246, 'WOW!'); }
      else if (n.k === 'page') { const b = this.small(304, BLUE, 'PAGE FULL!'), d = placeOf(n.id).prize; glow(b.x, b.y + 90, 80, '#ffe27a', 0.7); thing(d, b.x, b.y + 146, 1.12, t); say(b, DECOR[d], 'You found every fish of ' + placeOf(n.id).name + '. This is for your aquarium.', 174); this.choice(b, b.y + 244, 'THANK YOU!'); }
      else if (n.k === 'rumour') { const b = this.small(308, '#ee8d0c', 'THE RUMOUR IS TRUE!'); fishIn(n.id, b.x, b.y + 84, 180, 92, t); say(b, FISH[n.id].name, n.prize ? 'Everybody talks about it. You get a prize for your aquarium: ' + DECOR[n.prize] + '.' : 'Everybody talks about it. That was number ' + me.r + '!', 156); this.choice(b, b.y + 248, 'HOORAY!'); }
      else { const b = this.small(300, PINK, 'YOU DID IT!'); ['gold', 'aurora', 'phoenix', 'serpent'].forEach((id, i) => fishIn(id, b.x + (i % 2 ? 66 : -66), b.y + 62 + Math.floor(i / 2) * 58, 104, 50, t + i)); say(b, 'The whole fish book!', 'Every fish of every lake. You are the best fisher of Jurtu.', 172); this.choice(b, b.y + 240, 'HOORAY!'); }
    },
    drawChest(p) {
      const b = this.small(338, '#c9862a', 'TREASURE!'), t = this.t, open = clamp((p.t - 0.9) * 3, 0, 1), got = p.got, wob = p.t < 0.9 ? Math.sin(p.t * 50) * 0.06 * clamp(p.t * 2, 0, 1) : 0, up = clamp((p.t - 1.15) * 2.4, 0, 1), rise = 1 - (1 - up) ** 3;
      g.save(); g.translate(b.x, b.y + 146); g.rotate(wob); g.scale(2.1, 2.1); chestArt(open); g.restore();
      if (got && up > 0) {
        g.save(); g.globalAlpha *= rise; if (got.decor) thing(got.decor, b.x, b.y + 168 - rise * 44, 0.5 + rise * 0.5, t); else if (got.note) { g.save(); g.translate(b.x, b.y + 116 - rise * 40); g.rotate(-0.06 + Math.sin(t * 2) * 0.03); g.scale(0.5 + rise * 0.5, 0.5 + rise * 0.5); rr(-44, -34, 88, 68, 5); fill('#fdf0c8'); stroke(INK, 2.6); text('?', 0, 0, 52, { c: '#e23a7b' }); g.restore(); } else for (let i = 0; i < 7; i++) { el(b.x - 45 + i * 15, b.y + 96 - Math.abs(Math.sin(t * 3 + i)) * 16 * rise, 9); fill(YELLOW); stroke('#a86a12', 2); } g.restore();
        text(got.decor ? DECOR[got.decor] : got.note ? 'A note about a secret!' : 'Gold coins!', b.x, b.y + 212, 24, { max: b.w - 34 }); lines(got.decor ? 'Something new for your aquarium.' : got.note ? placeOf(got.note).clue : 'You have found everything that hides in chests.', b.x, b.y + 236, 15.5, b.w - 40, { c: got.note ? '#c4640a' : SOFT, gap: 18 });
        if (p.t > 1.5) this.choice(b, b.y + 280, 'GREAT!');
      }
    },

    /* ---------- The aquarium ---------- */
    fillTank() { const p = this.panel; p.swim = me.a.f.map((id, i, l) => this.tankOne(id, (i * 5 % l.length + rand(0.2, 0.8)) / l.length)); p.food = []; p.hearts = []; p.tag = null; },
    tankOne(id, at) { const cm = me.f[id] && me.f[id][1] || (FREE[id].cm[0] + FREE[id].cm[1]) / 2, len = Math.min(31 * (cm / 7) ** 0.29 * clamp((V.W / 400) ** 0.45, 1, 1.5) * (V.small ? 0.8 : 1), 170, V.W * 0.4), [a, b] = FREE[id].y, dir = Math.random() < 0.5 ? -1 : 1; return { id, len, at: 0.08 + at * 0.84, y: rand(a, b), ty: rand(a, b), dir, face: dir, v: rand(0.7, 1.1) * (14 + FREE[id].speed * 0.35), wob: rand(0, 6), next: rand(1, 4), spin: 0 }; },
    tankFish(id) { // In or out.
      const i = me.a.f.indexOf(id); if (i >= 0) me.a.f.splice(i, 1); else if (me.a.f.length >= room()) { snd.tooSoon(); return; } else me.a.f.push(id); snd.plop(); save(true);
    },
    tankArea() { const { W, H, tall, small } = V, p = this.panel, strip = p.decor ? (small ? 70 : 92) : 0, y = small ? 50 : 58, bar = small ? 52 : 76; return { x: 10, y, w: W - 20, h: H - y - bar - strip - 6, strip, floor: H - bar - strip - (small ? 26 : tall ? 44 : 38) }; },
    tankTick(dt) {
      const p = this.panel, a = this.tankArea(), top = a.y + 26, deep = a.floor - 14 - top;
      for (const f of p.swim) {
        const x = a.x + f.at * a.w, y = top + f.y * deep; let food = null, near = 1e9; for (const q of p.food) { const d = Math.hypot(q.x - x, q.y - y); if (d < near) { near = d; food = q; } }
        f.next -= dt; f.spin = Math.max(0, f.spin - dt * 1.4); if (food) { const m = x + f.dir * f.len * 0.4, d = Math.hypot(food.x - m, food.y - y) || 1; if (Math.abs(food.x - x) > 6) f.dir = food.x > x ? 1 : -1; f.at += (food.x - m) / d * dt * 95 / a.w; f.y += (food.y - y) / d * dt * 95 / deep; if (d < 13) { food.gone = true; snd.munch(); p.hearts.push({ x, y: y - f.len * 0.3, life: 1 }); } }
        else { f.at += f.dir * f.v * dt / a.w; if (f.next < 0) { const [lo, hi] = FREE[f.id].y; f.next = rand(2, 6); f.ty = clamp(rand(lo - 0.1, hi + 0.1), 0.02, 0.98); if (Math.random() < 0.3) f.dir = -f.dir; } f.y += (f.ty - f.y) * dt * 0.4; }
        const edge = f.len * 0.55 / a.w + 0.01; if (f.at < edge) { f.at = edge; f.dir = 1; } if (f.at > 1 - edge) { f.at = 1 - edge; f.dir = -1; } f.y = clamp(f.y, 0, 1); f.face += (f.dir - f.face) * Math.min(1, dt * 7);
      }
      for (const q of p.food) { q.y += 24 * dt; q.x += Math.sin(this.t * 3 + q.w) * 9 * dt; q.life -= dt; if (q.y > a.floor - 4) q.y = a.floor - 4; } p.food = p.food.filter((q) => !q.gone && q.life > 0); for (const h of p.hearts) { h.y -= 26 * dt; h.life -= dt; } p.hearts = p.hearts.filter((h) => h.life > 0); if (p.tag && (p.tag.t -= dt) <= 0) p.tag = null;
    },
    drawTank() {
      const p = this.panel, { W, H, tall, small } = V, a = this.tankArea(), S = SCENE[me.a.t], t = this.t, dark = me.a.t === 'deep', top = a.y + 26, deep = a.floor - 14 - top, sc = (small ? 0.72 : tall ? 1 : 1.2); this.tank = a;
      // The wall, the water and the ground of the place that was picked: painted once.
      const r = (k) => { rr(a.x, a.y, a.w, a.h, 16); if (k) g.clip(); }; put(painted('tank' + me.a.t + a.strip, W + 1, H + 1, () => {
        g.fillStyle = shade(0, 0, 0, H, '#4b3a78', '#2b2150'); g.fillRect(0, 0, W + 1, H + 1); g.fillStyle = 'rgba(255,255,255,.05)'; for (let i = 0; i < W / 60; i++) if (i % 2) g.fillRect(i * 60, 0, 60, H);
        g.save(); r(1); g.fillStyle = shade(0, a.y, 0, a.floor + 30, mix(S.sea[0][0], '#ffffff', dark ? 0.05 : 0.22), S.sea[0][1]); g.fillRect(a.x, a.y, a.w, a.h); for (let i = 0; i < 4; i++) world.ray(a.x + a.w * (0.2 + i * 0.25), a.y, a.floor, dark ? 0.12 : 0.2);
        g.translate(a.x, a.floor - 150); S.under(a.w, 150 + a.y + a.h - a.floor, 150); if (S.shine) S.shine(a.w, 150 + a.y + a.h - a.floor, 150); g.restore();
      }), 0, 0, W + 1, H + 1);
      g.save(); r(1); g.save(); g.translate(a.x, 0); world.weeds(S, a.w, a.floor, (a.floor - a.y) * 0.7, false); g.restore();
      for (const [k, x] of Object.entries(me.a.d)) { g.save(); if (this.drag === k) g.translate(0, -4); thing(k, a.x + x * a.w, a.floor + 9, sc, t); g.restore(); }
      for (const f of [...p.swim].sort((m, n) => m.len - n.len)) {
        const x = a.x + f.at * a.w, y = top + f.y * deep + Math.sin(t * 1.5 + f.wob) * 3; f.px = x; f.py = y; g.save(); g.translate(x, y); g.rotate(f.spin * TAU * f.dir); const k = Math.abs(f.face) < 0.12 ? 0.12 * Math.sign(f.face || 1) : f.face; g.scale(k, 1); if (dark) glow(0, 0, f.len * 0.7, '#9fe8ff', 0.2); swimmer(f.id, f.len, t + f.wob, null, 'tank'); g.restore();
      }
      for (const q of p.food) { el(q.x, q.y, 2.6, 2); fill('#ffb35a'); } for (const h of p.hearts) { g.globalAlpha = clamp(h.life, 0, 1); g.beginPath(); g.moveTo(h.x, h.y + 6); g.bezierCurveTo(h.x - 12, h.y - 3, h.x - 5, h.y - 11, h.x, h.y - 4); g.bezierCurveTo(h.x + 5, h.y - 11, h.x + 12, h.y - 3, h.x, h.y + 6); fill('#ff5c7a'); stroke(INK, 1.6); g.globalAlpha = 1; }
      for (let i = 0; i < 12; i++) { const k = (t * 0.13 + i * 0.083) % 1; el(a.x + ((i * 0.31 + 0.06) % 1) * a.w + Math.sin(k * 9 + i) * 5, a.floor - k * (a.floor - a.y), 1.4 + i % 3); g.fillStyle = 'rgba(235,250,255,' + (0.45 * (1 - k)).toFixed(2) + ')'; g.fill(); }
      g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.moveTo(a.x, a.y + 9); for (let x = 0; x <= a.w; x += 8) g.lineTo(a.x + x, a.y + 9 + Math.sin(x * 0.05 + t * 2) * 1.8); g.lineTo(a.x + a.w, a.y); g.lineTo(a.x, a.y); g.closePath(); g.fillStyle = 'rgba(210,236,255,.8)'; g.fill();
      for (const [x, w] of [[0.05, 16], [0.1, 7]]) { path([a.x + a.w * x + 40, a.y, a.x + a.w * x + 40 + w, a.y, a.x + a.w * x - 40 + w, a.y + a.h, a.x + a.w * x - 40, a.y + a.h]); g.fillStyle = 'rgba(255,255,255,.09)'; g.fill(); } g.restore();
      r(); stroke(INK, 7); stroke('#cfe3f5', 2.6);
      if (!p.swim.length) lines('Your aquarium is empty. Catch fish in the adventure and they move in.', W / 2, a.y + a.h * 0.4, 20, a.w - 70, { c: '#fff', line: INK, mid: true });
      if (p.tag) { const f = p.tag.f, m = me.f[f.id], s = FISH[f.id].name + (m[1] ? '  ' + sizeText(m[1]) : ''), w = widthOf(s, 16) + 26, x = clamp(f.px, a.x + w / 2 + 6, a.x + a.w - w / 2 - 6), y = Math.max(a.y + 30, f.py - f.len * 0.42 - 22); sheet(x - w / 2, y - 13, w, 26, 9); text(s, x, y, 16); }
      // The buttons around it.
      kept('round', 0, 0, W, a.y - 5, [me.a.f.length, found()].join(), () => {
        const hy = small ? 7 : 10; sheet(W / 2 - 116, hy, 232, small ? 32 : 36, 11); text('My aquarium', W / 2 - 104, hy + (small ? 16 : 18), 19, { align: 'left' }); text(me.a.f.length + '/' + room(), W / 2 + 104, hy + (small ? 16 : 18), 17, { align: 'right', c: SOFT }); button('shut', W - 50, hy, 38, small ? 30 : 34, { icon: 'shut', s: 0.75, c: '#ff8a9a', ink: true, r: 10 }, () => this.shut());
      });
      const low = a.y + a.h + 5; kept('low', 0, low, W, H - low, [a.strip, me.u, me.d.length].join(), () => { this.drawTankBar(a); });
    },
    drawTankBar(a) {
      const p = this.panel, { W, H, small } = V;
      if (a.strip) {
        const all = me.d, n = all.length, h = a.strip - 14, y = H - (small ? 52 : 76) - a.strip + 6, w = Math.min(h, (a.w - (n - 1) * 5) / Math.max(1, n)); if (!n) this.pillAt('Treasure chests bring things for your aquarium', y + h / 2);
        all.forEach((k, i) => { const x = a.x + (a.w - n * w - (n - 1) * 5) / 2 + i * (w + 5), on = me.a.d[k] !== undefined; button('d' + k, x, y, w, h, { r: 9, flat: true, c: on ? '#bff0a0' : PAPER, draw: () => { g.save(); rr(x, y, w, h, 9); g.clip(); thing(k, x + w / 2, y + h - 8, Math.min(w, h) / 118, 0); g.restore(); if (on) icon('tick', x + w - 10, y + 10, 0.55, '#2c8a3e'); } }, () => { if (on) delete me.a.d[k]; else me.a.d[k] = this.freeSpot(); save(true); snd.plop(); }); });
      }
      const h = small ? 38 : 50, y = H - h - (small ? 9 : 16), w = Math.min(112, (W - 20 - 24) / 4), x0 = (W - 4 * w - 24) / 2, looks = PLACES.filter((q) => openPlace(q.id)).map((q) => q.id);
      [['FISH', '#ff9dbb', () => this.show('book', { pick: true, tab: PLACES.find((q) => pageOf(q.id).some(has)) ? (pageOf(me.w).some(has) ? me.w : 'pine') : 'pine' })], ['DECOR', '#ffd76a', () => { p.decor = !p.decor; snd.page(); }], ['LOOK', '#a6e36a', () => { me.a.t = looks[(looks.indexOf(me.a.t) + 1) % looks.length]; save(true); snd.page(); }], ['FEED', '#ffb36b', () => this.feed(a.x + a.w * rand(0.25, 0.75))]].forEach(([l, c, go], i) => button('t' + l, x0 + i * (w + 8), y, w, h, { label: l, size: 18, c, ink: true }, go));
    },
    pillAt(s, y) { text(s, V.W / 2, y, 16, { c: '#fff', max: V.W - 40 }); },
    // Where there is still room on the ground.
    freeSpot() { const used = Object.values(me.a.d); let best = 0.5, far = -1; for (let x = 0.1; x < 0.92; x += 0.08) { const d = Math.min(1, ...used.map((u) => Math.abs(u - x))); if (d > far + 0.01) { far = d; best = x; } } return Math.round(best * 100) / 100; },
    feed(x) { const p = this.panel, a = this.tankArea(); if (p.food.length > 40) return; for (let i = 0; i < 7; i++) p.food.push({ x: clamp(x + rand(-34, 34), a.x + 14, a.x + a.w - 14), y: a.y + 12 + rand(0, 8), w: rand(0, 6), life: 14 }); snd.plop(); },
    // A press in the open part of a panel. Only the aquarium does something with it.
    touch(q) {
      const p = this.panel; if (p.id !== 'tank') return; const a = this.tankArea(); if (q.y < a.y || q.y > a.y + a.h) return;
      const f = p.swim.find((s) => Math.abs(q.x - s.px) < Math.max(22, s.len * 0.55) && Math.abs(q.y - s.py) < Math.max(18, s.len * 0.32)); if (f) { p.tag = { f, t: 3 }; f.spin = calm() ? 0 : 1; p.hearts.push({ x: f.px, y: f.py - f.len * 0.3, life: 1.2 }); snd.note(880, 0.1, 'triangle', 0.05); snd.note(1175, 0.14, 'triangle', 0.05, 0.08); return; }
      const d = Object.entries(me.a.d).find(([, x]) => Math.abs(q.x - a.x - x * a.w) < 34 && q.y > a.floor - 74 && q.y < a.floor + 16); if (d) { this.drag = d[0]; return; }
      this.feed(q.x);
    },
  });

  // Another player is on this device now, or the save of another device came in: read it again.
  for (const what of ['own', 'saves']) if (Arcade.on) Arcade.on(what, () => { if (!me) return; load(); const now = Arcade.current && Arcade.current(); if (now && now.id === 'fishing') { game.labels(); if (game.panel && game.panel.id === 'tank') game.fillTank(); if (game.mode === 'menu' || (game.adv && !openPlace(world.place))) game.toMenu(); } });

  Arcade.register('fishing', game);
})();
