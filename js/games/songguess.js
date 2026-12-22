/* Song Guesser. Loaded on demand by js/arcade.js the first time the game is opened.
   Guess the tune from its first notes. A band of five bugs plays it on a stage in the grass at night: the cricket starts
   alone with 3 notes, and every bug you bring in (spider on bass, moth on mushroom keys, beetle on drums, snail on horn)
   plays more of the tune but makes the song worth less. Four tickets, one is right. A wrong one blows out one of your
   three lanterns. A show is 10 songs, and some of them come with a twist (double speed, half speed, deep, or with
   happy and sad swapped).
   Points for a song: 100, 80, 60, 40 or 20 for the number of bugs, up to 50 for being quick, 10 for every right song in a
   row before it (at most 50), and 30 for a twist. So 1970 is the most a show can give (leaderboard/worker.js takes 2000).
   The music is played live by the browser from the notes below, so there is nothing to download. The one sound file is
   sounds/silence.wav, which has no sound in it: see "iPhones on silent". */
(() => {
  const { ctx, clamp, sfx, setScore, over, cached, calm } = Arcade;

  const SHOW = 10, LANTERNS = 3;
  const WORTH = [100, 80, 60, 40, 20]; // Points with 1, 2, 3, 4 or 5 bugs on the stage.
  const QUICK = 50, QUICK_FOR = 14; // Bonus for a fast answer: from QUICK down to 0 over this many seconds.
  const BUGS = [
    { id: 'cricket', name: 'CRICKET', plays: 'FIDDLE' }, { id: 'spider', name: 'SPIDER', plays: 'BASS' }, { id: 'moth', name: 'MOTH', plays: 'KEYS' },
    { id: 'beetle', name: 'BEETLE', plays: 'DRUMS' }, { id: 'snail', name: 'SNAIL', plays: 'HORN' },
  ];
  const TWISTS = {
    fast: { name: 'DOUBLE SPEED' }, slow: { name: 'HALF SPEED' }, deep: { name: 'WAY DOWN LOW' }, mood: { name: 'HAPPY AND SAD SWAPPED' },
  };
  const TWIST_AT = { 5: ['fast', 'slow'], 7: ['deep'], 9: ['mood'], 10: ['fast', 'slow', 'deep', 'mood'] }; // Which songs of the show have one.

  /* ---------- The songs ----------
     Every tune here is free for anyone to use: the people who wrote them died more than 70 years ago, or nobody knows
     who they were. The arrangements are this game's own, and the browser plays them live, so there are no sound files.
     Keep it that way: a newer song needs a licence, and Apple, Spotify and Deezer don't lend theirs to games.
     A line is: title, who and when, kind (classic, folk, kids or xmas), fame (1 everyone, 3 harder), beats a minute,
     units in a beat, units in a bar, groove (see GROOVES), notes, chords.
     Notes: e5 is one unit long, e5:2 two units, - is a rest, ~ makes the note before it longer. | is a bar line, and
     the notes before the first one are the upbeat. Chords: one a bar, or two with a comma (each gets half the bar). */
  const LIST = [
    // Classical
    ['Für Elise', 'Beethoven, 1810', 'classic', 1, 70, 4, 6, 'soft', 'e5 d#5 | e5 d#5 e5 b4 d5 c5 | a4:2 - c4 e4 a4 | b4:2 - e4 g#4 b4 | c5:2 - e4 e5 d#5 | e5 d#5 e5 b4 d5 c5 | a4:2 - c4 e4 a4 | b4:2 - e4 c5 b4 | a4:4', 'Am | Am | E | Am | Am | Am | E | Am'],
    ['Ode to Joy', 'Beethoven, 1824', 'classic', 1, 164, 1, 4, 'disco', 'e5 e5 f5 g5 | g5 f5 e5 d5 | c5 c5 d5 e5 | e5:1.5 d5:.5 d5:2 | e5 e5 f5 g5 | g5 f5 e5 d5 | c5 c5 d5 e5 | d5:1.5 c5:.5 c5:2', 'C | G | Am | G | C | G | Am | G,C'],
    ['Symphony No. 5', 'Beethoven, 1808', 'classic', 1, 132, 2, 4, 'rock', '- g4 g4 g4 | eb4:4 | - f4 f4 f4 | d4:4 | - g4 g4 g4 | eb4 ab4 ab4 ab4 | g4 eb5 eb5 eb5 | c5:4 | - g4 g4 g4 | d4 ab4 ab4 ab4 | g4 f5 f5 f5 | d5:4', 'Cm | Cm | G | G | Cm | Cm | Cm | Cm | G | G | G | G'],
    ['Turkish March', 'Mozart, 1783', 'classic', 1, 126, 4, 8, 'march', 'b4 a4 g#4 a4 | c5:2 -:2 d5 c5 b4 c5 | e5:2 -:2 f5 e5 d#5 e5 | b5 a5 g#5 a5 b5 a5 g#5 a5 | c6:4 a5:2 c6:2 | b5:2 a5:2 g5:2 a5:2 | b5:2 a5:2 g5:2 a5:2 | b5:2 a5:2 g5:2 f#5:2 | e5:4', 'Am | Am | Am | Am | Em | Em | Em,B | Em'],
    ['Eine kleine Nachtmusik', 'Mozart, 1787', 'classic', 1, 132, 2, 8, 'march', 'g4:2 - d4 g4:2 - d4 | g4 d4 g4 b4 d5:2 -:2 | c5:2 - a4 c5:2 - a4 | c5 a4 f#4 a4 d4:2 -:2 | g4:2 - d4 g4:2 - d4 | g4 d4 g4 b4 d5:4', 'G | G | D | D | G | G'],
    ['Spring (The Four Seasons)', 'Vivaldi, 1725', 'classic', 1, 104, 2, 8, 'disco', 'e4 | g#4 g#4 g#4 f#4:.5 e4:.5 b4:3 b4:.5 a4:.5 | g#4 g#4 g#4 f#4:.5 e4:.5 b4:3 b4:.5 a4:.5 | g#4 a4:.5 b4:.5 a4 g#4 f#4:3 e4 | g#4 g#4 g#4 f#4:.5 e4:.5 b4:4', 'E | E | A,B | E'],
    ['Canon in D', 'Pachelbel, about 1690', 'classic', 1, 88, 2, 4, 'lofi', 'f#5:2 e5:2 | d5:2 c#5:2 | b4:2 a4:2 | b4:2 c#5:2 | d5 f#5 a5 g5 | f#5 d5 f#5 e5 | d5 b4 d5 a5 | g5 b5 a5 g5 | f#5:4', 'D,A | Bm,F#m | G,D | G,A | D,A | Bm,F#m | G,D | G,A | D'],
    ['In the Hall of the Mountain King', 'Grieg, 1875', 'classic', 1, 144, 2, 8, 'rock', 'b3 c#4 d4 e4 f#4 d4 f#4:2 | f4 c#4 f4:2 e4 c4 e4:2 | b3 c#4 d4 e4 f#4 d4 f#4 b4 | a4 f#4 d4 f#4 a4:4 | b4 c#5 d5 e5 f#5 d5 f#5:2 | b4:4', 'Bm | F#,C | Bm | D | Bm | Bm'],
    ['Morning Mood', 'Grieg, 1875', 'classic', 2, 62, 3, 6, 'soft', 'g5 e5 d5 c5 d5 e5 | g5 e5 d5 c5 d5:.5 e5:.5 d5:.5 e5:.5 | g5 e5 g5 a5 e5 a5 | g5 e5 d5 c5:3', 'C | C | Am | C'],
    ['William Tell Overture', 'Rossini, 1829', 'classic', 1, 144, 4, 8, 'march', 'g4 g4 | g4:2 g4 g4 g4:2 g4 g4 | c5:2 d5:2 e5:2 g4 g4 | g4:2 g4 g4 c5:2 e5 e5 | d5:2 b4:2 g4:2 g4 g4 | g4:2 g4 g4 g4:2 g4 g4 | c5:2 d5:2 e5:2 c5 e5 | g5:5 f5 e5 d5 | c5:2 e5:2 c5:4', 'C | C | C | G | C | C | G | C'],
    ['Can-Can', 'Offenbach, 1858', 'classic', 1, 152, 2, 4, 'disco', 'c5:4 | d5 f5 e5 d5 | g5:2 g5:2 | g5 a5 e5 f5 | d5:2 d5:2 | d5 f5 e5 d5 | c5 c6 b5 a5 | g5 f5 e5 d5 | c5:4', 'C | G | C | C | G | G | C | G | C'],
    ['Dance of the Sugar Plum Fairy', 'Tchaikovsky, 1892', 'classic', 1, 92, 4, 8, 'tiptoe', 'g5 e5 g5:2 f#5:2 d#5:2 | e5:2 d5 d5 d5:2 c#5 c#5 | c#5:2 c5 c5 c5:2 b4 e5 | c5 e5 b4:2 -:4', 'Em | G,A | Am,Em | Em'],
    ['Swan Lake', 'Tchaikovsky, 1876', 'classic', 1, 100, 2, 8, 'lofi', 'f#5:4 b4 c#5 d5 e5 | f#5:3 d5 f#5:3 d5 | f#5:3 b4 d5 b4 g4 d5 | b4:8', 'Bm | Bm | Bm,Em | Bm'],
    ['The Blue Danube', 'Johann Strauss II, 1866', 'classic', 1, 168, 1, 3, 'waltz', 'c4 | c4 e4 g4 | g4 - g5 | g5 - e5 | e5 - c4 | c4 e4 g4 | g4 - g5 | g5 - f5 | f5:2 -', 'C | C | C | C | C | C | G | G'],
    ['Bridal Chorus', 'Wagner, 1850', 'classic', 1, 152, 1, 4, 'march', 'g4:2 c5:1.5 c5:.5 | c5:4 | g4:2 d5:1.5 b4:.5 | c5:4 | g4:2 c5:1.5 f5:.5 | f5:2 e5:1.5 d5:.5 | c5:2 b4:1.5 c5:.5 | d5:4', 'C | C | G | C | C | F,C | C,G | G'],
    ['Ride of the Valkyries', 'Wagner, 1870', 'classic', 1, 100, 6, 18, 'gallop', 'b4:3 f#4 b4:2 d5:6 b4:6 | d5:3 b4 d5:2 f#5:6 d5:6 | f#5:3 d5 f#5:2 a5:6 a4:6 | d5:3 a4 d5:2 f#5:12', 'Bm | Bm | D | D'],
    ['Toreador Song', 'Bizet, 1875', 'classic', 2, 112, 2, 8, 'march', 'c5:2 d5:1.5 c5:.5 a4:2 a4:2 | a4:1.5 g4:.5 a4:1.5 bb4:.5 a4:4 | bb4:2 g4:1.5 c5:.5 a4:4 | f4:2 d4:1.5 g4:.5 c4:4', 'F | F | C,F | Dm,C'],
    ['La donna è mobile', 'Verdi, 1851', 'classic', 2, 138, 2, 6, 'waltz', 'g5:2 g5:2 g5:2 | b5:1.5 a5:.5 f5:4 | f5:2 f5:2 f5:2 | a5:1.5 g5:.5 e5:4', 'C | G | G | C'],
    ['Flight of the Bumblebee', 'Rimsky-Korsakov, 1900', 'classic', 1, 150, 4, 8, 'gallop', 'e6 d#6 d6 c#6 d6 c#6 c6 b5 | c6 b5 bb5 a5 ab5 g5 f#5 f5 | e5 d#5 d5 c#5 c5 f5 e5 d#5 | e5 d#5 d5 c#5 c5 c#5 d5 d#5 | e5 d#5 d5 c#5 c5 f5 e5 d#5 | e5 d#5 d5 c#5 c5 c#5 d5 d#5 | e5:4 a5:2 -:2', 'Am | Am | Am | Am | Am | Am | E,Am'],
    ['Toccata in D minor', 'J. S. Bach, about 1705', 'classic', 1, 84, 4, 8, 'epic', 'a5:.5 g5:.5 a5:7 | g5 f5 e5 d5 c#5:2 d5:2 | a4:.5 g4:.5 a4:5 -:2 | e4:2 f4:2 c#4:2 d4:2 | a4:.5 g4:.5 a4:7 | g4 f4 e4 d4 c#4:2 d4:2', 'Dm | A,Dm | Dm | A,Dm | Dm | A,Dm'],
    ['Minuet in G', 'Petzold, about 1725', 'classic', 2, 144, 2, 6, 'waltz', 'd5:2 g4 a4 b4 c5 | d5:2 g4:2 g4:2 | e5:2 c5 d5 e5 f#5 | g5:2 g4:2 g4:2 | c5:2 d5 c5 b4 a4 | b4:2 c5 b4 a4 g4 | f#4:2 g4 a4 b4 g4 | a4:6', 'G | G | C | G | Am | G | D | D'],
    ['Lullaby', 'Brahms, 1868', 'classic', 1, 116, 1, 3, 'waltz', 'e4:.5 e4:.5 | g4:1.5 e4:.5 e4 | g4:2 e4:.5 g4:.5 | c5 b4 a4 | a4 g4 d4:.5 e4:.5 | f4 d4 d4:.5 e4:.5 | f4:2 d4:.5 f4:.5 | b4:.5 a4:.5 g4 b4 | c5:3', 'C | C | C | G | G | G | G | C'],
    ['Moonlight Sonata', 'Beethoven, 1801', 'classic', 2, 84, 3, 12, 'pad', 'g#4 c#5 e5 g#4 c#5 e5 g#4 c#5 e5 g#4 c#5 e5 | a4 c#5 e5 a4 c#5 e5 a4 d5 f#5 a4 d5 f#5 | g#4 c5 f#5 g#4 c#5 e5 g#4 c#5 d#5 f#4 c5 d#5 | e4 g#4 c#5 g#4 c#5 e5 c#5:6', 'C#m | A,D | G#,C#m | C#m'],
    ['The Entertainer', 'Scott Joplin, 1902', 'classic', 1, 76, 4, 8, 'march', 'd4 d#4 | e4 c5:2 e4 c5:2 e4 c5 | ~:5 c5 d5 d#5 | e5 c5 d5 e5:2 b4 d5:2 | c5:4 -:2 d4 d#4 | e4 c5:2 e4 c5:2 e4 c5 | ~:4 -:4', 'C | C | C,G | C | C | C'],
    ['Also sprach Zarathustra', 'Richard Strauss, 1896', 'classic', 2, 108, 1, 4, 'epic', 'c4:2 g4:2 | c5:3.5 e5:.5 | eb5:4 | c4:2 g4:2 | c5:3.5 eb5:.5 | e5:4', 'C5 | C5 | Cm | C5 | C5 | C'],
    ['New World Symphony (Largo)', 'Dvořák, 1893', 'classic', 2, 150, 1, 4, 'lofi', 'e5:1.5 g5:.5 g5:2 | e5:1.5 d5:.5 c5:2 | d5:1.5 e5:.5 g5:1.5 e5:.5 | d5:4 | e5:1.5 g5:.5 g5:2 | e5:1.5 d5:.5 c5:2 | d5 e5 d5:1.5 c5:.5 | c5:4', 'C | F,C | G | G | C | F,C | G | C'],
    ['Pomp and Circumstance', 'Elgar, 1901', 'classic', 2, 104, 1, 4, 'march', 'g4:2 f#4:.5 g4:.5 a4 | e4:2 d4:2 | c4:2 b3:.5 c4:.5 d4 | a3:4', 'G | C,G | C | D'],
    ['Funeral March', 'Chopin, 1839', 'classic', 2, 80, 1, 4, 'epic', 'c4 c4:.75 c4:.25 c4 eb4:.75 d4:.25 | d4:.75 c4:.25 c4:.75 b3:.25 c4:2 | c4 c4:.75 c4:.25 c4 eb4:.75 d4:.25 | d4:.75 c4:.25 c4:.75 b3:.25 c4:2', 'Cm | Cm | Cm | Cm'],
    ['Surprise Symphony', 'Haydn, 1791', 'classic', 3, 112, 2, 4, 'tiptoe', 'c4 c4 e4 e4 | g4 g4 e4:2 | f4 f4 d4 d4 | b3 b3 g3:2 | c4 c4 e4 e4 | g4 g4 e4:2 | c5 c5 f#4 f#4 | g4:4', 'C | C | G | G | C | C | D | G'],
    ['Symphony No. 40', 'Mozart, 1788', 'classic', 1, 176, 2, 8, 'disco', 'eb5 d5 | d5:2 eb5 d5 d5:2 eb5 d5 | d5:2 bb5:2 -:2 bb5 a5 | g5:2 g5 f5 eb5:2 eb5 d5 | c5:2 c5:2 -:2 d5 c5 | c5:2 d5 c5 c5:2 d5 c5 | c5:2 a5:2 -:4', 'Gm | Gm | Cm | Cm | D | D'],
    ['Gymnopédie No. 1', 'Satie, 1888', 'classic', 2, 112, 1, 3, 'pad', '- f#5 a5 | g5 f#5 c#5 | b4 c#5 d5 | a4:3 | f#4:3', 'Gmaj7 | Dmaj7 | Gmaj7 | Dmaj7 | Gmaj7'],
    // Folk songs and anthems
    ['Korobeiniki', 'Russian folk song, 1860s', 'folk', 1, 160, 2, 8, 'rock', 'e5:2 b4 c5 d5:2 c5 b4 | a4:2 a4 c5 e5:2 d5 c5 | b4:3 c5 d5:2 e5:2 | c5:2 a4:2 a4:4 | - d5:2 f5 a5:2 g5 f5 | e5:3 c5 e5:2 d5 c5 | b4:2 b4 c5 d5:2 e5:2 | c5:2 a4:2 a4:4', 'E | Am | E | Am | Dm | C | E | Am'],
    ['Greensleeves', 'English folk song, 1580', 'folk', 1, 92, 3, 6, 'jig', 'a4 | c5:2 d5 e5:1.5 f5:.5 e5 | d5:2 b4 g4:1.5 a4:.5 b4 | c5:2 a4 a4:1.5 g#4:.5 a4 | b4:2 g#4 e4:2 a4 | c5:2 d5 e5:1.5 f5:.5 e5 | d5:2 b4 g4:1.5 a4:.5 b4 | c5:1.5 b4:.5 a4 g#4:1.5 f#4:.5 g#4 | a4:6', 'Am | G | Am | E | Am | G | Am,E | Am'],
    ['Scarborough Fair', 'English folk song', 'folk', 2, 138, 1, 3, 'waltz', 'd4:2 d4 | a4:2 a4 | e4:1.5 f4:.5 e4 | d4:3 | - a4 c5 | d5:2 c5 | a4 b4 g4 | a4:3', 'Dm | Dm | C | Dm | Dm | F | G | Am'],
    ['Amazing Grace', 'Hymn, 1829', 'folk', 1, 116, 1, 3, 'waltz', 'd4 | g4:2 b4:.5 g4:.5 | b4:2 a4 | g4:2 e4 | d4:2 d4 | g4:2 b4:.5 g4:.5 | b4:2 a4 | d5:3', 'G | G | C | G | G | Em,A | D'],
    ['When the Saints Go Marching In', 'American, traditional', 'folk', 1, 200, 1, 4, 'swing', '- c4 e4 f4 | g4:4 | - c4 e4 f4 | g4:4 | - c4 e4 f4 | g4:2 e4:2 | c4:2 e4:2 | d4:4', 'C | C | C | C | C | C | C | G'],
    ['Oh! Susanna', 'Stephen Foster, 1848', 'folk', 1, 104, 2, 4, 'hoedown', 'c5:.5 d5:.5 | e5 g5 g5:1.5 a5:.5 | g5 e5 c5:1.5 d5:.5 | e5 e5 d5 c5 | d5:3 c5:.5 d5:.5 | e5 g5 g5:1.5 a5:.5 | g5 e5 c5:1.5 d5:.5 | e5 e5 d5 d5 | c5:3 -', 'C | C | C | G | C | C | C,G | C'],
    ['Yankee Doodle', 'American folk song, 1750s', 'folk', 1, 116, 2, 4, 'march', 'c5 c5 d5 e5 | c5 e5 d5 g4 | c5 c5 d5 e5 | c5:2 b4:2 | c5 c5 d5 e5 | f5 e5 d5 c5 | b4 g4 a4 b4 | c5:2 c5:2', 'C | C,G | C | C,G | C | F | G | C'],
    ['Auld Lang Syne', 'Scottish folk song, 1788', 'folk', 1, 164, 1, 4, 'rock', 'c4 | f4:1.5 f4:.5 f4 a4 | g4:1.5 f4:.5 g4 a4 | f4:1.5 f4:.5 a4 c5 | d5:3 d5 | c5:1.5 a4:.5 a4 f4 | g4:1.5 f4:.5 g4 a4 | f4:1.5 d4:.5 d4 c4 | f4:3 -', 'F | C | F | Bb | F | C | Bb,C | F'],
    ['La Cucaracha', 'Mexican folk song', 'folk', 1, 144, 2, 6, 'waltz', 'g4 g4 g4 | c5:3 e5:3 | -:3 g4 g4 g4 | c5:3 e5:3 | -:3 c5:2 c5 | b4 b4 a4 a4 g4:2', 'C | C | C | C | G'],
    ['Drunken Sailor', 'Sea shanty, 1830s', 'folk', 1, 120, 2, 4, 'hoedown', 'a4 a4:.5 a4:.5 a4 a4:.5 a4:.5 | a4 d4 f4 a4 | g4 g4:.5 g4:.5 g4 g4:.5 g4:.5 | g4 c4 e4 g4 | a4 a4:.5 a4:.5 a4 a4:.5 a4:.5 | a4 b4 c5 d5 | c5 a4 g4 e4 | d4:2 d4:2', 'Dm | Dm | C | C | Dm | Dm | C | Dm'],
    ['Sakura Sakura', 'Japanese folk song', 'folk', 3, 126, 1, 4, 'pad', 'a4 a4 b4:2 | a4 a4 b4:2 | a4 b4 c5 b4 | a4 b4:.5 a4:.5 f4:2 | e4 c4 e4 f4 | e4 e4:.5 c4:.5 b3:2', 'Am | Am | Am | F | Am | E'],
    ['La Marseillaise', 'Rouget de Lisle, 1792', 'folk', 1, 112, 1, 4, 'march', 'g4:.25 g4:.75 g4:.25 | c5 c5 d5 d5 | g5:1.5 e5:.5 c5:.75 c5:.25 e5:.75 c5:.25 | a4 f5:2 d5:.75 b4:.25 | c5:4', 'C,G | C | F,G | C'],
    ['The Star-Spangled Banner', 'John Stafford Smith, 1770s', 'folk', 1, 126, 1, 3, 'waltz', 'g4:.75 e4:.25 | c4 e4 g4 | c5:2 e5:.75 d5:.25 | c5 e4 f#4 | g4:2 g4:.5 g4:.5 | e5:1.5 d5:.5 c5 | b4:2 a4:.75 b4:.25 | c5 c5 g4 | e4 c4 -', 'C | C | Am,D | G | C | G | C | C'],
    // Songs for children
    ['Frère Jacques', 'French, 1780', 'kids', 1, 184, 1, 4, 'disco', 'c4 d4 e4 c4 | c4 d4 e4 c4 | e4 f4 g4:2 | e4 f4 g4:2 | g4:.5 a4:.5 g4:.5 f4:.5 e4 c4 | g4:.5 a4:.5 g4:.5 f4:.5 e4 c4 | c4 g3 c4:2 | c4 g3 c4:2', 'C | C | C | C | C | C | C,G | C'],
    ['Twinkle, Twinkle, Little Star', 'French, 1761', 'kids', 1, 126, 1, 4, 'lofi', 'c4 c4 g4 g4 | a4 a4 g4:2 | f4 f4 e4 e4 | d4 d4 c4:2', 'C | F,C | F,C | G,C'],
    ['Mary Had a Little Lamb', 'American, 1830', 'kids', 1, 176, 1, 4, 'rock', 'e4 d4 c4 d4 | e4 e4 e4:2 | d4 d4 d4:2 | e4 g4 g4:2 | e4 d4 c4 d4 | e4 e4 e4 e4 | d4 d4 e4 d4 | c4:4', 'C | C | G | C | C | C | G | C'],
    ['London Bridge Is Falling Down', 'English, 1744', 'kids', 1, 184, 1, 4, 'march', 'g4:1.5 a4:.5 g4 f4 | e4 f4 g4:2 | d4 e4 f4:2 | e4 f4 g4:2 | g4:1.5 a4:.5 g4 f4 | e4 f4 g4:2 | d4:2 g4:2 | e4 c4:3', 'C | C | G | C | C | C | G | C'],
    ['Row, Row, Row Your Boat', 'American, 1852', 'kids', 1, 108, 3, 6, 'jig', 'c4:3 c4:3 | c4:2 d4 e4:3 | e4:2 d4 e4:2 f4 | g4:6 | c5 c5 c5 g4 g4 g4 | e4 e4 e4 c4 c4 c4 | g4:2 f4 e4:2 d4 | c4:6', 'C | C | C | C | C | C | G | C'],
    ['Old MacDonald Had a Farm', 'Traditional', 'kids', 1, 176, 1, 4, 'hoedown', 'g4 g4 g4 d4 | e4 e4 d4:2 | b4 b4 a4 a4 | g4:3 d4 | g4 g4 g4 d4 | e4 e4 d4:2 | b4 b4 a4 a4 | g4:4', 'G | C,G | G,D | G | G | C,G | G,D | G'],
    ['Itsy Bitsy Spider', 'American, about 1910', 'kids', 1, 112, 3, 6, 'jig', 'g3 | c4:2 c4 c4:2 d4 | e4:3 e4:2 e4 | d4:2 c4 d4:2 e4 | c4:3 -:3 | e4:3 e4:2 f4 | g4:3 g4:3 | f4:2 e4 f4:2 g4 | e4:6', 'C | C | G | C | C | C | G | C'],
    ['Pop Goes the Weasel', 'English, 1850s', 'kids', 1, 126, 3, 6, 'jig', 'c4:2 c4 d4:2 d4 | e4 g4 e4 c4:2 g3 | c4:2 c4 d4:2 d4 | e4:3 c4:2 g3 | c4:2 c4 d4:2 d4 | e4 g4 e4 c4:3 | a4:3 d4:2 f4 | e4:3 c4:3', 'C,G | C | C,G | C | C,G | C | F,G | C'],
    ['Three Blind Mice', 'English, 1609', 'kids', 1, 108, 3, 6, 'jig', 'e4:3 d4:3 | c4:6 | e4:3 d4:3 | c4:6 | g4:3 f4:2 f4 | e4:6 | g4:3 f4:2 f4 | e4:6', 'C,G | C | C,G | C | C,G | C | C,G | C'],
    ['Happy Birthday', 'Mildred Hill, 1893', 'kids', 1, 138, 1, 3, 'waltz', 'g4:.75 g4:.25 | a4 g4 c5 | b4:2 g4:.75 g4:.25 | a4 g4 d5 | c5:2 g4:.75 g4:.25 | g5 e5 c5 | b4 a4 f5:.75 f5:.25 | e5 c5 d5 | c5:3', 'C | G | G | C | C | F | C,G | C'],
    ["For He's a Jolly Good Fellow", 'French tune, 1700s', 'kids', 1, 116, 3, 6, 'jig', 'c4 | e4:2 e4 e4 d4 e4 | f4:3 e4:2 e4 | d4:2 d4 d4 c4 d4 | e4:3 c4:2 d4 | e4:2 e4 e4 d4 e4 | f4:3 a4:2 a4 | g4 g4 g4 f4:2 d4 | c4:6', 'C | F,C | G | C | C | F | G | C'],
    // Christmas
    ['Jingle Bells', 'James Pierpont, 1857', 'xmas', 1, 200, 1, 4, 'rock', 'e5 e5 e5:2 | e5 e5 e5:2 | e5 g5 c5:1.5 d5:.5 | e5:4 | f5 f5 f5:1.5 f5:.5 | f5 e5 e5 e5:.5 e5:.5 | e5 d5 d5 e5 | d5:2 g5:2', 'C | C | C | C | F | C | D | G'],
    ['Deck the Halls', 'Welsh, 1500s', 'xmas', 1, 168, 1, 4, 'disco', 'g5:1.5 f5:.5 e5 d5 | c5 d5 e5 c5 | d5:.5 e5:.5 f5:.5 d5:.5 e5:1.5 d5:.5 | c5 b4 c5:2 | g5:1.5 f5:.5 e5 d5 | c5 d5 e5 c5 | d5:.5 e5:.5 f5:.5 d5:.5 e5:1.5 d5:.5 | c5 b4 c5:2', 'C | C | G,C | G,C | C | C | G,C | G,C'],
    ['Silent Night', 'Franz Xaver Gruber, 1818', 'xmas', 1, 66, 3, 6, 'soft', 'g4:1.5 a4:.5 g4 e4:3 | g4:1.5 a4:.5 g4 e4:3 | d5:2 d5 b4:3 | c5:2 c5 g4:3 | a4:2 a4 c5:1.5 b4:.5 a4 | g4:1.5 a4:.5 g4 e4:3', 'C | C | G | C | F | C'],
    ['We Wish You a Merry Christmas', 'English folk song', 'xmas', 1, 168, 1, 3, 'waltz', 'g4 | c5 c5:.5 d5:.5 c5:.5 b4:.5 | a4 a4 a4 | d5 d5:.5 e5:.5 d5:.5 c5:.5 | b4 g4 g4 | e5 e5:.5 f5:.5 e5:.5 d5:.5 | c5 a4 g4:.5 g4:.5 | a4 d5 b4 | c5:3', 'C | F | D | G | E | Am | F,G | C'],
    ['Joy to the World', 'Lowell Mason, 1848', 'xmas', 1, 168, 1, 4, 'march', 'c5:2 b4:1.5 a4:.5 | g4:3 f4 | e4:2 d4:2 | c4:3 g4 | a4:3 a4 | b4:3 b4 | c5:4', 'C | C | C,G | C | F | G | C'],
    ['Carol of the Bells', 'Mykola Leontovych, 1916', 'xmas', 1, 162, 2, 6, 'waltz', 'c5:2 b4 c5 a4:2 | c5:2 b4 c5 a4:2 | c5:2 b4 c5 a4:2 | c5:2 b4 c5 a4:2 | c6:2 b5 c6 a5:2 | c6:2 b5 c6 a5:2 | c6:2 b5 c6 a5:2 | c6:2 b5 c6 a5:2', 'Am | Em | F | Em | Am | Em | F | Em'],
    ['O Christmas Tree', 'German folk song, 1799', 'xmas', 1, 126, 1, 3, 'waltz', 'c4 | f4:.75 f4:.25 f4:1.5 g4:.5 | a4:.75 a4:.25 a4:1.5 a4:.5 | g4:.5 a4:.5 bb4 e4 | g4 f4 c4 | f4:.75 f4:.25 f4:1.5 g4:.5 | a4:.75 a4:.25 a4:1.5 a4:.5 | g4:.5 a4:.5 bb4 e4 | g4 f4:2', 'F | F | C | F | F | F | C | F'],
    ['God Rest Ye Merry, Gentlemen', 'English, 1650s', 'xmas', 2, 176, 1, 4, 'swing', 'e4 | e4 b4 b4 a4 | g4 f#4 e4 d4 | e4 f#4 g4 a4 | b4:3 e4 | e4 b4 b4 a4 | g4 f#4 e4 d4 | e4 f#4 g4 a4 | b4:3 -', 'Em | Em,B | C | B | Em | Em,B | C | B'],
    ['O Come, All Ye Faithful', 'John Francis Wade, 1740s', 'xmas', 1, 160, 1, 4, 'march', 'g4 | g4:2 d4 g4 | a4:2 d4:2 | b4 a4 b4 c5 | b4:2 a4 g4 | g4:2 f#4 e4 | f#4 g4 a4 b4 | f#4:2 e4:1.5 d4:.5 | d4:4', 'G | D | G | G | Em | D | D,A | D'],
  ];

  /* ---------- From the list to notes and a band ---------- */
  const STEP = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const SONGS = LIST.map(([title, by, kind, fame, bpm, unit, bar, groove, tune, chords]) => ({ title, by, kind, fame, bpm, unit, bar, groove, tune, chords }));
  function chordOf(name) {
    const m = name.trim().match(/^([A-G])(#|b)?(.*)$/), root = (STEP[m[1].toLowerCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? 11 : 0)) % 12, q = m[3];
    return { root, minor: q === 'm', tones: q === 'm' ? [0, 3, 7] : q === '5' ? [0, 7] : q === 'maj7' ? [0, 4, 7, 11] : [0, 4, 7] };
  }
  // The whole arrangement of a song as a list of events in seconds: { t, who, ... }. twist: see TWISTS.
  function arrange(s, twist) {
    const speed = twist === 'fast' ? 1.75 : twist === 'slow' ? 0.55 : 1, beat = 60 / s.bpm / speed, u = beat / s.unit;
    const bars = s.tune.split('|').map((b) => b.trim().split(/\s+/)), ev = [], notes = [];
    const first = chordOf(s.chords.split(/[|,]/)[0]);
    // Happy and sad swapped: the notes that make a key major go down half a step, or the minor ones up.
    const bend = (pc) => {
      if (twist !== 'mood') return 0;
      const r = (pc - first.root + 120) % 12;
      return first.minor ? (r === 3 || r === 8 || r === 10 ? 1 : 0) : (r === 4 || r === 9 ? -1 : 0);
    };
    let t = 0;
    bars.forEach((b) => b.forEach((tok) => {
      const [p, len] = tok.split(':'), d = (len ? Number(len) : 1) * u;
      if (p === '~') notes[notes.length - 1].d += d;
      else if (p !== '-') {
        const m = p.match(/^([a-g])(#|b)?(\d)$/), midi = 12 * (Number(m[3]) + 1) + STEP[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
        notes.push({ t, d, m: midi + bend(midi % 12) - (twist === 'deep' ? 24 : 0) });
      }
      t += d;
    }));
    const total = t, units = (b) => b.reduce((a, tok) => a + Number(tok.split(':')[1] || 1), 0);
    const up = units(bars[0]) < s.bar - 1e-6 ? units(bars[0]) * u : 0; // The upbeat, in seconds.
    notes.forEach((n, i) => ev.push({ t: n.t, who: 0, m: n.m, d: n.d, i }));
    const nb = s.bar / s.unit, chords = s.chords.split('|').map((c) => c.split(',').map(chordOf));
    chords.forEach((pair, b) => {
      const at = (x) => up + (b * nb + x) * beat, ch = (x) => pair[pair.length > 1 && x >= (nb === 3 ? 2 : nb / 2) - 0.01 ? 1 : 0];
      const bass = (x, step = 0, d = 0.9, v = 1) => {
        const c = ch(x), tone = step === 5 ? (c.tones.includes(7) ? 7 : 0) : step === 3 ? c.tones[1] : step === 12 ? 12 : 0, pc = c.root + tone;
        let m = 36 + (c.root % 12) + tone; if (c.root > 7) m -= 12; // Between low G and the G above.
        ev.push({ t: at(x), who: 1, m: m + bend(pc % 12), d: d * beat, v });
      };
      const keys = (x, d = 0.4, v = 1, pad = 0) => {
        const c = ch(x);
        ev.push({ t: at(x), who: 2, d: d * beat, v, pad, ms: c.tones.map((k) => { let m = 60 + ((c.root + k) % 12); if (m > 67) m -= 12; return m + bend((c.root + k) % 12); }) });
      };
      const one = (x, k, v = 1) => { const c = ch(x), n = c.tones[k % c.tones.length]; ev.push({ t: at(x), who: 2, d: 0.6 * beat, v, pad: 0, ms: [60 + ((c.root + n) % 12) + bend((c.root + n) % 12)] }); };
      const drum = (x, kind, v = 1) => ev.push({ t: at(x), who: 3, kind, v });
      GROOVES[s.groove]({ nb, sub: s.unit % 3 === 0 ? 3 : 2, bass, keys, one, drum, b });
    });
    // The snail plays under the tune: the nearest note of the chord below every note that is long enough to be heard.
    notes.forEach((n, i) => {
      if (n.d < beat * 0.48) return;
      const x = (n.t - up) / beat, b = clamp(Math.floor(x / nb + 1e-4), 0, chords.length - 1), pair = chords[b], c = pair[pair.length > 1 && x - b * nb >= nb / 2 - 0.01 ? 1 : 0];
      for (let m = n.m - 3; m > n.m - 16; m--) if (c.tones.some((k) => (c.root + k + bend((c.root + k) % 12) + 120) % 12 === (m + 120) % 12)) { ev.push({ t: n.t, who: 4, m: Math.max(m, 43), d: n.d, i }); break; }
    });
    ev.forEach((e) => { if (e.t >= total - 0.02) e.late = true; });
    ev.sort((a, b) => a.t - b.t);
    // Where each clue ends, in notes: 3, about 6, then 40%, 70% and all of it. Very quick notes get a few more.
    const n = notes.length, ends = [3, 6, Math.max(8, Math.ceil(n * 0.42)), Math.max(11, Math.ceil(n * 0.7)), n].map((k) => Math.min(k, n));
    const floor = [0.7, 1.4, 2.4, 3.6, 0];
    for (let c = 0; c < 4; c++) { while (ends[c] < n - 1 && notes[ends[c] - 1].t + notes[ends[c] - 1].d < floor[c]) ends[c]++; if (c && ends[c] <= ends[c - 1]) ends[c] = Math.min(n, ends[c - 1] + 2); }
    const lo = Math.min(...notes.map((x) => x.m)), hi = Math.max(...notes.map((x) => x.m));
    return { song: s, twist, notes, ev: ev.filter((e) => !e.late), total, beat, ends, lo, hi };
  }
  // What each kind of groove plays in one bar. nb: beats in the bar, sub: 3 when the beat falls in three.
  const GROOVES = {
    disco({ nb, bass, keys, drum }) { for (let i = 0; i < nb; i++) { drum(i, 'kick'); drum(i + 0.5, 'hat'); if (i % 2) drum(i, 'clap'); bass(i, 0, 0.4); bass(i + 0.5, 12, 0.3, 0.7); keys(i + 0.5, 0.25, 0.9); } },
    rock({ nb, bass, keys, drum }) { for (let i = 0; i < nb; i++) { if (i % 2) drum(i, 'snare'); else drum(i, 'kick'); drum(i, 'hat', 0.8); drum(i + 0.5, 'hat', 0.5); bass(i, 0, 0.42); bass(i + 0.5, 0, 0.42, 0.75); if (!(i % 2)) keys(i, 1.7, 0.9); } if (nb > 2) drum(2.5, 'kick', 0.8); },
    lofi({ nb, bass, keys, drum }) { drum(0, 'kick'); if (nb > 2) drum(2.5, 'kick', 0.7); for (let i = 0; i < nb; i++) { if (i % 2) drum(i, 'brush'); drum(i, 'hat', 0.4); drum(i + 0.6, 'hat', 0.3); } bass(0, 0, 1.6); if (nb > 2) bass(2.5, 5, 1.2, 0.8); keys(0, nb * 0.9, 0.8, 1); if (nb > 2) keys(2, 1.6, 0.6); },
    swing({ nb, bass, keys, drum }) { for (let i = 0; i < nb; i++) { drum(i, 'hat', 0.8); if (i % 2) { drum(i, 'brush', 0.9); drum(i + 0.67, 'hat', 0.6); keys(i, 0.3); } else drum(i, 'kick', 0.7); bass(i, [0, 3, 5, 3][i % 4], 0.8); } },
    march({ nb, bass, keys, drum }) {
      if (nb > 2) for (let i = 0; i < nb; i++) { if (i % 2) { drum(i, 'snare', 0.8); drum(i + 0.5, 'snare', 0.35); keys(i, 0.35); } else { drum(i, 'kick'); bass(i, i % 4 ? 5 : 0, 0.8); } }
      else for (let i = 0; i < nb; i++) { drum(i, 'kick'); drum(i + 0.5, 'snare', 0.7); bass(i, i % 2 ? 5 : 0, 0.45); keys(i + 0.5, 0.25); }
    },
    hoedown({ nb, bass, keys, drum }) { for (let i = 0; i < nb; i++) { drum(i, 'kick'); drum(i + 0.5, 'clap', 0.7); for (let k = 0; k < 4; k++) drum(i + k / 4, 'hat', k % 2 ? 0.25 : 0.5); bass(i, i % 2 ? 5 : 0, 0.45); keys(i + 0.5, 0.25); } },
    waltz({ nb, bass, keys, drum }) { drum(0, 'kick'); bass(0, 0, 1.4); for (let i = 1; i < nb; i++) { drum(i, 'brush', 0.7); drum(i, 'hat', 0.5); keys(i, 0.4, 0.9); } },
    jig({ nb, bass, keys, drum }) { for (let i = 0; i < nb; i++) { drum(i, i % 2 ? 'snare' : 'kick', 0.9); drum(i, 'hat', 0.6); drum(i + 0.667, 'hat', 0.5); bass(i, i % 2 ? 5 : 0, 0.8); keys(i + 0.333, 0.2, 0.6); keys(i + 0.667, 0.25, 0.9); } },
    soft({ nb, sub, bass, one, drum }) { bass(0, 0, nb); drum(0, 'kick', 0.6); let k = 0; for (let x = 0; x < nb - 0.01; x += 1 / sub, k++) { one(x, [0, 2, 1][k % 3], 0.8); drum(x, 'hat', 0.25); } },
    tiptoe({ nb, bass, keys, drum }) { for (let i = 0; i < nb; i++) { bass(i, i % 2 ? 5 : 0, 0.3); keys(i + 0.5, 0.15, 0.8); drum(i, 'hat', 0.6); drum(i + 0.5, 'brush', 0.4); } drum(0, 'kick', 0.8); },
    gallop({ nb, bass, keys, drum }) { for (let i = 0; i < nb; i++) { drum(i, 'kick'); drum(i + 0.5, 'snare', 0.5); drum(i + 0.75, 'snare', 0.4); drum(i, 'hat', 0.6); drum(i + 0.5, 'hat', 0.4); bass(i, 0, 0.45); bass(i + 0.75, 0, 0.2, 0.7); keys(i, 0.6, 0.8); } },
    epic({ nb, b, bass, keys, drum }) { drum(0, 'tom', 1.1); if (!b) drum(0, 'crash', 0.7); for (let i = 1; i < nb; i++) drum(i, 'tom', i % 2 ? 0.5 : 0.8); bass(0, 0, nb); keys(0, nb, 0.9, 1); },
    pad({ nb, bass, keys, drum }) { bass(0, 0, nb); keys(0, nb, 0.9, 1); drum(0, 'kick', 0.5); for (let i = 1; i < nb; i++) drum(i, 'brush', 0.4); },
  };

  /* ---------- The sound ----------
     Every bug is a small synthesizer. A clue (or the whole tune) is one "take": all its notes are handed to the browser
     at once, on the browser's sound clock, and the drawings follow that same clock, so they never drift apart. */
  const band = {
    ac: null, out: null, room: null, take: null,
    // Builds the desk (volume, a limiter, and the echo of a small room) once for every sound clock.
    desk(ac) {
      if (this.ac === ac) return;
      this.ac = ac;
      const out = this.out = ac.createGain(), lim = ac.createDynamicsCompressor();
      lim.threshold.value = -14; lim.ratio.value = 5; lim.attack.value = 0.004; lim.release.value = 0.18;
      out.connect(lim); lim.connect(ac.destination);
      const n = Math.floor(ac.sampleRate * 1.5), ir = ac.createBuffer(2, n, ac.sampleRate);
      let s = 7; const r = () => { s = (s * 16807) % 2147483647; return s / 1073741823.5 - 1; };
      for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < n; i++) { lp += (r() - lp) * (0.75 - 0.6 * i / n); d[i] = lp * Math.pow(1 - i / n, 3.2) * (i < 600 ? i / 600 : 1); } }
      this.room = ac.createConvolver(); this.room.buffer = ir;
      const wet = ac.createGain(); wet.gain.value = 0.34; this.room.connect(wet); wet.connect(out);
      const len = ac.sampleRate, nb = this.noise = ac.createBuffer(1, len, ac.sampleRate), d = nb.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = r();
    },
    env(t, a, v, d, rel, to) { // A volume that goes up in a, holds v for d and falls away in rel.
      const g = this.ac.createGain(), e = Math.max(t + a + 0.005, t + d);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a);
      g.gain.setValueAtTime(v, e); g.gain.exponentialRampToValueAtTime(0.0001, e + rel); g.connect(to); return g;
    },
    ping(t, v, rel, to) { const g = this.ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + rel); g.connect(to); return g; },
    osc(type, f, t, end, to, cents = 0) { const o = this.ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = cents; o.connect(to); o.start(t); o.stop(end); return o; },
    filter(type, f, q, to) { const b = this.ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; },
    hiss(t, end, to) { const n = this.ac.createBufferSource(); n.buffer = this.noise; n.start(t, (t * 7.3) % 0.7); n.stop(end); n.connect(to); },
    fiddle(t, m, d, to, v = 1) {
      const f = hz(m), end = t + d + 0.16, len = Math.max(0.06, d * 0.94);
      const g = this.env(t, Math.min(0.028, len * 0.4), 0.15 * v, len, 0.09, to), lp = this.filter('lowpass', clamp(f * 5, 1500, 5200), 0.8, g), body = this.filter('peaking', 1150, 1.1, lp); body.gain.value = 5;
      const a = this.osc('sawtooth', f, t, end, body, -4), b = this.osc('sawtooth', f, t, end, body, 5);
      const low = this.ac.createGain(); low.gain.value = 0.7; low.connect(g); this.osc('triangle', f, t, end, low);
      if (d > 0.22) { const w = this.ac.createGain(); w.gain.setValueAtTime(0, t); w.gain.linearRampToValueAtTime(0, t + 0.12); w.gain.linearRampToValueAtTime(f * 0.0075, t + 0.3); w.connect(a.frequency); w.connect(b.frequency); this.osc('sine', 5.6, t, end, w); }
    },
    bass(t, m, d, to, v = 1) {
      const f = hz(m), rel = clamp(d * 1.2, 0.22, 1.1), g = this.ping(t, 0.34 * v, rel, to), lp = this.filter('lowpass', 900, 1, g);
      lp.frequency.setValueAtTime(1300, t); lp.frequency.exponentialRampToValueAtTime(260, t + rel * 0.7);
      this.osc('triangle', f, t, t + rel + 0.05, lp); this.osc('sawtooth', f, t, t + rel + 0.05, lp, 6);
    },
    keys(t, ms, d, to, v = 1, pad = 0) {
      ms.forEach((m, i) => {
        const f = hz(m), at = t + i * 0.012;
        if (pad) { const g = this.env(at, 0.09, 0.05 * v, d * 0.9, 0.4, to), lp = this.filter('lowpass', 1500, 0.5, g); this.osc('triangle', f, at, at + d + 0.6, lp, -5); this.osc('sawtooth', f, at, at + d + 0.6, lp, 6); }
        const rel = clamp(d * 1.4, 0.3, 0.9), g = this.ping(at, 0.13 * v, rel, to), k = this.ping(at, 0.045 * v, 0.12, to);
        this.osc('sine', f, at, at + rel + 0.05, g); this.osc('sine', f * 4, at, at + 0.2, k);
      });
    },
    horn(t, m, d, to, v = 1) {
      const f = hz(m), len = Math.max(0.08, d * 0.9), g = this.env(t, 0.035, 0.085 * v, len, 0.1, to), lp = this.filter('lowpass', 500, 1.4, g);
      lp.frequency.setValueAtTime(420, t); lp.frequency.linearRampToValueAtTime(clamp(f * 5, 1200, 2600), t + 0.07); lp.frequency.linearRampToValueAtTime(clamp(f * 3, 800, 1700), t + len);
      this.osc('sawtooth', f, t, t + d + 0.2, lp, -6); this.osc('sawtooth', f, t, t + d + 0.2, lp, 6);
    },
    drum(t, kind, to, v = 1) {
      if (kind === 'kick' || kind === 'tom') { const tom = kind === 'tom', rel = tom ? 0.5 : 0.24, o = this.osc('sine', tom ? 130 : 165, t, t + rel + 0.05, this.ping(t, 0.55 * v, rel, to)); o.frequency.exponentialRampToValueAtTime(tom ? 62 : 48, t + (tom ? 0.2 : 0.09)); return; }
      const [f, type, vol, rel] = { snare: [1900, 'highpass', 0.17, 0.15], clap: [1500, 'bandpass', 0.3, 0.13], brush: [3200, 'bandpass', 0.14, 0.12], hat: [7500, 'highpass', 0.085, 0.05], crash: [4200, 'highpass', 0.12, 1.1] }[kind];
      this.hiss(t, t + rel + 0.05, this.filter(type, f, 0.7, this.ping(t, vol * v, rel, to)));
      if (kind === 'snare') this.osc('triangle', 200, t, t + 0.12, this.ping(t, 0.13 * v, 0.1, to));
    },
    // Plays the first `upTo` notes of an arrangement with this many bugs. Gives back the take.
    play(arr, bugs, upTo, delay = 0.08) {
      this.stop();
      const ac = this.ac, to = ac.createGain(), t0 = ac.currentTime + delay, last = arr.notes[upTo - 1], end = last.t + last.d;
      to.connect(this.out); to.connect(this.room);
      const ev = arr.ev.filter((e) => e.who < bugs && e.t < end - 0.02);
      for (const e of ev) {
        const t = t0 + e.t, d = Math.min(e.d || 0, end - e.t + 0.05);
        if (e.who === 0) { if (arr.twist === 'deep') { this.horn(t, e.m, d, to, 1.7); this.fiddle(t, e.m, d, to, 0.5); } else this.fiddle(t, e.m, d, to); }
        else if (e.who === 1) this.bass(t, e.m, d, to, e.v);
        else if (e.who === 2) this.keys(t, e.ms, d, to, e.v, e.pad);
        else if (e.who === 3) this.drum(t, e.kind, to, e.v);
        else this.horn(t, e.m, d, to);
      }
      this.take = { arr, bugs, ev, t0, end, to, i: 0, upTo };
      return this.take;
    },
    stop() {
      const k = this.take; if (!k) return;
      this.take = null;
      try { const g = k.to.gain, t = this.ac.currentTime; g.setValueAtTime(1, t); g.linearRampToValueAtTime(0, t + 0.07); } catch (e) {}
      setTimeout(() => { try { k.to.disconnect(); } catch (e) {} }, 160);
    },
    fx(kind) { // Short sounds: a bug arriving, a ticket picked, a lantern blown out, the crowd.
      if (!this.ac || !sfx.on) return;
      const t = this.ac.currentTime + 0.01, to = this.out;
      const slide = (type, a, b, d, v, at = 0) => { const o = this.osc(type, a, t + at, t + at + d + 0.05, this.ping(t + at, v, d, to)); o.frequency.exponentialRampToValueAtTime(b, t + at + d); };
      if (kind === 'pop') { slide('sine', 300, 900, 0.12, 0.2); slide('triangle', 700, 1500, 0.08, 0.08, 0.08); }
      else if (kind === 'tick') slide('triangle', 1200, 800, 0.05, 0.12);
      else if (kind === 'wrong') { slide('sawtooth', 220, 150, 0.22, 0.1); slide('sawtooth', 165, 82, 0.42, 0.12, 0.2); this.hiss(t + 0.25, t + 0.8, this.filter('bandpass', 900, 0.8, this.ping(t + 0.25, 0.12, 0.5, to))); }
      else if (kind === 'leaf') this.hiss(t, t + 0.5, this.filter('bandpass', 2400, 0.5, this.ping(t, 0.08, 0.45, to)));
      else if (kind === 'cheer') {
        [784, 988, 1175, 1568].forEach((f, i) => slide('triangle', f, f, 0.22, 0.13, i * 0.06));
        for (let i = 0; i < 12; i++) { const f = 2400 + (i * 397) % 1500, at = 0.1 + i * 0.06; slide('sine', f, f * 1.05, 0.05, 0.03, at); slide('sine', f, f * 1.05, 0.05, 0.03, at + 0.07); }
        this.hiss(t, t + 1.1, this.filter('bandpass', 1500, 0.6, this.ping(t, 0.09, 1, to)));
      }
    },
  };

  /* ---------- Colours, letters and layout ---------- */
  const P = { ink: '#0b2226', cream: '#fff2d0', paper: '#f7e2b0', coral: '#ff6b4a', amber: '#ffc24d', mint: '#9be3a8', berry: '#cf4580', sky: '#74c8e4', honey: '#f2a03d', moss: '#3f8f63', dim: '#8fb8ad' };
  const BIG = '"Lilita One", "Arial Black", Impact, sans-serif'; // A chunky font, served from this site.
  try { const ff = new FontFace('Lilita One', 'url(' + Arcade.root + 'fonts/lilita-one.woff2)'); document.fonts.add(ff); ff.load().catch(() => {}); } catch (e) {}
  // Tall on a phone, wide on a computer. Picked when the game is opened, and kept until it is closed.
  // slots: where every bug stands (x, y of its feet, size). staff: the silk threads the fireflies sit on.
  let L = null;
  function layout() {
    if (L) return L;
    const wide = innerWidth > innerHeight * 1.1;
    L = wide ? {
      wide, W: 860, H: 600, floor: 352, sceneH: 396, staff: { x: 96, y: 62, w: 668, h: 66 },
      slots: [[430, 352, 1.12], [596, 296, 1], [156, 348, 1.1], [286, 304, 1], [716, 350, 1.12]],
      again: [20, 402, 200, 46], more: [230, 402, 380, 46], worth: [620, 402, 220, 46],
      tiles: [[20, 458, 405, 60], [435, 458, 405, 60], [20, 528, 405, 60], [435, 528, 405, 60]], card: [150, 408, 560, 180], lamp: [650, 20, 62], chip: [18, 16],
    } : {
      wide, W: 400, H: 690, floor: 366, sceneH: 408, staff: { x: 26, y: 92, w: 348, h: 58 },
      slots: [[200, 368, 0.92], [288, 300, 0.8], [66, 366, 0.84], [116, 306, 0.8], [334, 366, 0.88]],
      again: [12, 418, 118, 48], more: [138, 418, 250, 48], worth: [126, 14, 112, 28],
      tiles: [[12, 478, 183, 98], [205, 478, 183, 98], [12, 586, 183, 98], [205, 586, 183, 98]], card: [16, 424, 368, 254], lamp: [262, 14, 46], chip: [12, 14],
    };
    return L;
  }

  /* ---------- Small helpers ---------- */
  const TAU = Math.PI * 2, noise = Math.random;
  const ease = {
    out: (p) => 1 - Math.pow(1 - p, 3), in: (p) => p * p * p, back: (p) => 1 + 2.7 * Math.pow(p - 1, 3) + 1.7 * Math.pow(p - 1, 2),
    elastic: (p) => (p <= 0 ? 0 : p >= 1 ? 1 : Math.pow(2, -9 * p) * Math.sin((p * 9 - 0.75) * TAU / 3) + 1),
    bounce: (p) => { const n = 7.5625, d = 2.75; if (p < 1 / d) return n * p * p; if (p < 2 / d) return n * (p -= 1.5 / d) * p + 0.75; if (p < 2.5 / d) return n * (p -= 2.25 / d) * p + 0.9375; return n * (p -= 2.625 / d) * p + 0.984; },
  };
  const rr = (g, x, y, w, h, r) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); };
  const oval = (g, x, y, a, b, rot = 0) => { g.beginPath(); g.ellipse(x, y, Math.max(0.1, a), Math.max(0.1, b), rot, 0, TAU); };
  // Fill, then the dark outline every bug and prop has.
  const ink = (g, fill, w = 3) => { if (fill) { g.fillStyle = fill; g.fill(); } if (w) { g.lineWidth = w; g.strokeStyle = P.ink; g.lineJoin = g.lineCap = 'round'; g.stroke(); } };
  const line = (g, pts, w, color) => { g.beginPath(); g.moveTo(pts[0], pts[1]); if (pts.length === 6) g.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5]); else for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.lineWidth = w; g.strokeStyle = color; g.lineCap = g.lineJoin = 'round'; g.stroke(); };
  const limb = (g, pts, w, color) => { line(g, pts, w + 5, P.ink); line(g, pts, w, color); }; // An arm or leg with an outline.
  const say = (g, text, x, y, px, color, align = 'center', edge = 0) => { g.font = px + 'px ' + BIG; g.textAlign = align; g.textBaseline = 'middle'; if (edge) { g.lineJoin = 'round'; g.lineWidth = edge; g.strokeStyle = P.ink; g.strokeText(text, x, y); } g.fillStyle = color; g.fillText(text, x, y); };
  // Breaks a title into at most `max` lines that fit w, making the letters smaller until they do.
  const fits = new Map();
  function fitText(text, w, max, px, least) {
    const key = text + '|' + w + '|' + max + '|' + px; let f = fits.get(key);
    if (f) return f;
    for (let s = px; ; s--) {
      ctx.font = s + 'px ' + BIG;
      const rows = ['']; for (const word of text.split(' ')) { const i = rows.length - 1, t = rows[i] ? rows[i] + ' ' + word : word; if (ctx.measureText(t).width <= w || !rows[i]) rows[i] = t; else rows.push(word); }
      f = { px: s, rows };
      if ((rows.length <= max && rows.every((r) => ctx.measureText(r).width <= w)) || s <= least) break;
    }
    if (document.fonts && document.fonts.check && document.fonts.check('20px "Lilita One"')) fits.set(key, f);
    return f;
  }
  const glow = (name, color) => cached('bb-glow-' + name, 64, 64, (g) => { const r = g.createRadialGradient(32, 32, 1, 32, 32, 32); r.addColorStop(0, color + 'ff'); r.addColorStop(0.25, color + '99'); r.addColorStop(1, color + '00'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
  const shine = (name, color, x, y, r, a) => { if (a <= 0) return; const was = ctx.globalAlpha, op = ctx.globalCompositeOperation; ctx.globalAlpha = Math.min(1, a) * was; ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(glow(name, color), x - r, y - r, r * 2, r * 2); ctx.globalAlpha = was; ctx.globalCompositeOperation = op; };
  // Dice of the drawings' own, so the same meadow grows every time.
  const dice = (seed) => { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };

  /* ---------- The meadow at night (painted once) ---------- */
  const meadow = () => { const { W, H, floor, sceneH, wide } = layout(); return cached('bb-meadow', W, H, (g) => {
    const r = dice(41), sky = g.createLinearGradient(0, 0, 0, sceneH);
    sky.addColorStop(0, '#061a2b'); sky.addColorStop(0.55, '#0e4150'); sky.addColorStop(1, '#2f7f70'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
    for (let i = 0; i < (wide ? 90 : 55); i++) { g.globalAlpha = 0.25 + r() * 0.6; g.fillStyle = '#eafff4'; oval(g, r() * W, r() * sceneH * 0.6, 0.6 + r() * 0.9, 0.6 + r() * 0.9); g.fill(); }
    g.globalAlpha = 1;
    // The moon, low behind the stage, so the band stands out against it.
    const mx = W * 0.5, my = floor - (wide ? 128 : 122), mr = wide ? 136 : 118, halo = g.createRadialGradient(mx, my, mr * 0.8, mx, my, mr * 2.2);
    halo.addColorStop(0, 'rgba(255,226,150,.5)'); halo.addColorStop(1, 'rgba(255,226,150,0)'); g.fillStyle = halo; g.fillRect(0, 0, W, sceneH);
    g.fillStyle = '#ffe3a0'; oval(g, mx, my, mr, mr); g.fill();
    g.save(); g.clip(); g.fillStyle = '#f6cf83'; for (const [x, y, a] of [[-0.5, -0.3, 0.2], [0.35, -0.55, 0.15], [0.55, 0.12, 0.22], [-0.15, 0.3, 0.12], [-0.68, 0.28, 0.13], [0.05, -0.2, 0.09]]) { oval(g, mx + x * mr, my + y * mr, a * mr, a * mr * 0.92); g.fill(); } g.restore();
    // Far grass, then nearer and darker grass.
    for (const [base, tall, color, n] of [[floor - 40, 120, '#1f6a63', wide ? 60 : 32], [floor - 14, 92, '#14504f', wide ? 74 : 38]]) {
      g.fillStyle = color; g.fillRect(0, base, W, H - base);
      for (let i = 0; i < n; i++) { const x = (i + r()) / n * W, h = tall * (0.3 + r() * 0.75) * (0.5 + Math.abs(x / W - 0.5) * 1.35), lean = (r() - 0.5) * 34; g.beginPath(); g.moveTo(x - 5, base + 4); g.quadraticCurveTo(x - 2, base - h * 0.6, x + lean, base - h); g.quadraticCurveTo(x + 5, base - h * 0.5, x + 6, base + 4); g.fill(); }
    }
    // The stage: a fallen log with moss on top, cut rings at both ends.
    const top = floor - 6, x0 = wide ? 40 : 6, x1 = W - x0;
    g.fillStyle = '#0a2b2e'; g.fillRect(0, floor + 20, W, H);
    rr(g, x0, top, x1 - x0, 44, 20); ink(g, '#7a4a30', 4);
    g.save(); g.clip(); for (let i = 0; i < (wide ? 34 : 16); i++) { const y = top + 16 + r() * 26, x = x0 + r() * (x1 - x0); line(g, [x, y, x + 20 + r() * 46, y + r() * 2], 2, 'rgba(40,18,12,.45)'); } g.restore();
    g.beginPath(); g.moveTo(x0 + 8, top + 10); for (let x = x0 + 8; x < x1 - 8; x += 18) g.quadraticCurveTo(x + 9, top + 14 + r() * 13, Math.min(x + 18, x1 - 8), top + 10); g.lineTo(x1 - 14, top - 3); g.lineTo(x0 + 14, top - 3); g.closePath(); ink(g, '#58ab6b', 3.5);
    g.fillStyle = '#83cf86'; for (let i = 0; i < (wide ? 46 : 22); i++) { oval(g, x0 + 18 + r() * (x1 - x0 - 36), top + 1 + r() * 5, 5 + r() * 5, 1.8); g.fill(); }
    // The branch at the top, for the lanterns and the silk.
    g.beginPath(); g.moveTo(-10, wide ? 10 : 4); g.quadraticCurveTo(W * 0.4, wide ? -8 : -4, W + 10, wide ? 16 : 8); g.lineTo(W + 10, -20); g.lineTo(-10, -20); g.closePath(); ink(g, '#123033', 0);
    for (let i = 0; i < (wide ? 26 : 14); i++) { const x = r() * W, y = 2 + r() * 8; g.save(); g.translate(x, y); g.rotate(0.6 + r() * 1.9); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(12, -9, 26 + r() * 10, 0); g.quadraticCurveTo(12, 9, 0, 0); g.fillStyle = i % 3 ? '#12393b' : '#195049'; g.fill(); g.restore(); }
    // Under the scene: the dark ground the tickets lie on.
    const gr = g.createLinearGradient(0, sceneH - 6, 0, H); gr.addColorStop(0, '#0d3436'); gr.addColorStop(1, '#071d22'); g.fillStyle = gr; g.fillRect(0, sceneH - 4, W, H);
  }); };

  /* ---------- The bugs ----------
     Each is drawn standing on 0,0 (its feet), about 100 high, facing us. b: { hit (1 at a note, falls to 0), arm (which
     arm played last), blink, look, happy, sad }. beat: how far the music is, in beats, for the bobbing. */
  function face(g, x, y, gap, r, b, o = {}) {
    const shut = b.blink > 0 || b.happy > 0.5;
    for (const k of [-1, 1]) {
      const ex = x + k * gap;
      if (shut) { g.beginPath(); if (b.happy > 0.5) g.arc(ex, y + r * 0.35, r * 0.75, Math.PI * 1.12, Math.PI * 1.88); else { g.moveTo(ex - r * 0.7, y); g.lineTo(ex + r * 0.7, y); } g.lineWidth = 3.4; g.strokeStyle = P.ink; g.lineCap = 'round'; g.stroke(); continue; }
      oval(g, ex, y, r, r * 1.08); ink(g, '#fffdf3', 2.6);
      g.fillStyle = P.ink; oval(g, ex + b.look * r * 0.36, y + (b.sad ? r * 0.3 : r * 0.05), r * 0.52, r * 0.56); g.fill();
      g.fillStyle = '#fff'; oval(g, ex + b.look * r * 0.36 - r * 0.18, y - r * 0.2, r * 0.18, r * 0.18); g.fill();
    }
    const my = y + (o.mouth || r * 1.7), mw = o.mw || r * 0.8;
    g.beginPath();
    if (b.sad) g.arc(x, my + mw * 0.7, mw * 0.7, Math.PI * 1.15, Math.PI * 1.85);
    else if (b.happy > 0.2 || (b.hit > 0.35 && o.sing)) { g.moveTo(x - mw, my - 2); g.quadraticCurveTo(x, my + mw * (0.9 + b.hit), x + mw, my - 2); g.closePath(); ink(g, '#8f2740', 2.6); return; }
    else { g.moveTo(x - mw * 0.8, my - 1); g.quadraticCurveTo(x, my + mw * 0.55, x + mw * 0.8, my - 1); }
    g.lineWidth = 2.8; g.strokeStyle = P.ink; g.lineCap = 'round'; g.stroke();
  }
  const feelers = (g, x, y, w, h, sway, tip) => { for (const k of [-1, 1]) { const tx = x + k * w + sway * 7, ty = y - h; line(g, [x + k * 6, y, x + k * w * 0.35 + sway * 3, y - h * 0.95, tx, ty], 3.2, P.ink); oval(g, tx, ty, 4.4, 4.4); ink(g, tip, 2.2); } };
  const DRAW = {
    // The cricket: long back legs, a coral waistcoat, and a fiddle under the chin. The bow swaps direction at every note.
    cricket(g, b, beat) {
      const sway = Math.sin(beat * Math.PI);
      for (const k of [-1, 1]) { limb(g, [k * 14, -30, k * 44, -66 - b.hit * 5, k * 34, -2], 8, '#6fbf4a'); limb(g, [k * 34, -2, k * 40, 0, k * 48, -1], 6, '#6fbf4a'); }
      oval(g, 0, -40, 23, 36); ink(g, '#8fd957');
      g.save(); oval(g, 0, -40, 23, 36); g.clip(); g.fillStyle = P.coral; g.beginPath(); g.moveTo(-26, -66); g.lineTo(-5, -60); g.lineTo(0, -22); g.lineTo(5, -60); g.lineTo(26, -66); g.lineTo(26, -18); g.quadraticCurveTo(0, -4, -26, -18); g.closePath(); g.fill(); g.restore();
      oval(g, 0, -40, 23, 36); ink(g, null); g.fillStyle = P.amber; for (const y of [-34, -24]) { oval(g, 0, y, 2.4, 2.4); g.fill(); }
      g.save(); g.translate(sway * 2, -84); g.rotate(sway * 0.06 - 0.05);
      feelers(g, 0, -18, 34, 34, -sway - b.hit * 0.5, P.amber);
      g.beginPath(); g.moveTo(-26, -4); g.quadraticCurveTo(-26, -27, 0, -27); g.quadraticCurveTo(26, -27, 26, -4); g.quadraticCurveTo(22, 19, 0, 20); g.quadraticCurveTo(-22, 19, -26, -4); ink(g, '#a9e86b');
      face(g, 0, -6, 11, 8.6, b, { mouth: 15, mw: 7 }); g.restore();
      // Fiddle, the arm that holds it, then the bow arm.
      g.save(); g.translate(15, -60); g.rotate(-0.42 + sway * 0.03);
      line(g, [6, 0, 46, 0], 8.5, P.ink); line(g, [6, 0, 45, 0], 4, '#5a2c18');
      g.beginPath(); g.moveTo(-15, 0); g.bezierCurveTo(-15, -15, 0, -14, 2, -8); g.bezierCurveTo(6, -13, 18, -11, 18, 0); g.bezierCurveTo(18, 11, 6, 13, 2, 8); g.bezierCurveTo(0, 14, -15, 15, -15, 0); ink(g, '#d9702c');
      line(g, [-9, -1.4, 44, -1.4], 1, '#fff2d0'); line(g, [-9, 1.4, 44, 1.4], 1, '#fff2d0'); g.restore();
      limb(g, [18, -52, 40, -52, 50, -74], 6, '#8fd957');
      const s = b.arm ? 1 : -1, slide = s * (1 - b.hit * 2) * 11;
      g.save(); g.translate(22, -58); g.rotate(0.62); line(g, [-30 + slide, 0, 34 + slide, 0], 5.6, P.ink); line(g, [-30 + slide, 0, 34 + slide, 0], 2.4, '#fff2d0'); g.restore();
      const hx = 22 - Math.cos(0.62) * (30 - slide), hy = -58 - Math.sin(0.62) * (30 - slide) + 3;
      limb(g, [-17, -52, -34, -46, hx, hy], 6, '#8fd957');
    },
    // The spider hangs on a thread and plucks a web of four strings.
    spider(g, b, beat) {
      const sway = Math.sin(beat * Math.PI * 0.5) * 3, y = -56 + Math.sin(beat * Math.PI) * 2.5 - b.hit * 3;
      g.save(); g.translate(sway, 0);
      for (const k of [-1, 1]) for (let i = 0; i < 3; i++) { const lift = i === 0 && (b.arm ? 1 : -1) === k ? b.hit * 16 : 0; limb(g, [k * 16, y + i * 6 - 4, k * (44 - i * 4), y - 32 + i * 21 - lift, k * (40 - i * 3 - lift * 0.5), y + 8 + i * 19 - lift], 4.4, '#a8336a'); }
      oval(g, 0, y, 29, 27); ink(g, P.berry);
      g.fillStyle = 'rgba(255,255,255,.22)'; oval(g, -10, y - 13, 9, 5, -0.5); g.fill();
      for (let i = 0; i < 7; i++) line(g, [-21 + i * 7, y - 24 + Math.abs(i - 3) * 2.4, -23 + i * 7.6, y - 32 + Math.abs(i - 3) * 2.8], 3, P.ink);
      for (const k of [-1, 1]) { oval(g, k * 19, y - 13, 3.8, 3.8); ink(g, '#fffdf3', 2); g.fillStyle = P.ink; oval(g, k * 19 + b.look, y - 13, 1.6, 1.6); g.fill(); }
      face(g, 0, y - 4, 9.5, 8.4, b, { mouth: 14, mw: 7 });
      if (!b.sad) { g.fillStyle = '#fff'; for (const k of [-1, 1]) { g.beginPath(); g.moveTo(k * 4 - 2, y + 10); g.lineTo(k * 4 + 2, y + 10); g.lineTo(k * 4, y + 15); g.fill(); } }
      g.restore();
    },
    // The moth: big soft wings that beat with the music, a fluffy collar, two mallets.
    moth(g, b, beat) {
      const flap = 0.86 + Math.sin(beat * TAU) * 0.1 + b.hit * 0.12;
      for (const k of [-1, 1]) {
        g.save(); g.translate(k * 10, -58); g.scale(k * flap, 1);
        g.beginPath(); g.moveTo(0, 4); g.bezierCurveTo(16, 6, 38, 22, 30, 38); g.bezierCurveTo(20, 48, 4, 34, 0, 16); ink(g, '#e9a86a');
        g.beginPath(); g.moveTo(0, 4); g.bezierCurveTo(8, -34, 46, -48, 56, -30); g.bezierCurveTo(60, -6, 34, 18, 0, 14); g.closePath(); ink(g, '#f6d3a0');
        oval(g, 34, -16, 11, 11); ink(g, P.sky, 2.6); g.fillStyle = P.ink; oval(g, 34, -16, 5, 5); g.fill(); g.fillStyle = '#fff'; oval(g, 32, -18, 1.8, 1.8); g.fill();
        line(g, [14, -14, 24, -30, 46, -34], 2.4, '#c98a4d'); g.restore();
      }
      oval(g, 0, -32, 17, 29); ink(g, '#fff0d6'); for (const y of [-24, -14]) line(g, [-13, y, 0, y + 5, 13, y], 2.4, '#d9b98d');
      g.beginPath(); for (let i = 0; i < 9; i++) { const x = -24 + i * 6; g.moveTo(x + 7, -54); g.arc(x, -54 + Math.abs(i - 4) * -1.2, 7, 0, TAU); } ink(g, '#fffaf0', 2.6); g.fillStyle = '#fffaf0'; rr(g, -23, -60, 46, 10, 5); g.fill();
      g.save(); g.translate(0, -78 - b.hit * 2);
      for (const k of [-1, 1]) { const tx = k * 30, ty = -34 + Math.sin(beat * Math.PI) * 2; line(g, [k * 7, -14, k * 12, -34, tx, ty], 3, P.ink); for (let i = 1; i < 6; i++) { const p = i / 5, x = k * 7 + (tx - k * 7) * p, y = -14 + (ty + 14) * Math.pow(p, 0.6); line(g, [x, y, x + k * 7, y + 6], 2.4, '#e9a86a'); line(g, [x, y, x + k * 1, y - 8], 2.4, '#e9a86a'); } }
      oval(g, 0, 0, 22, 19); ink(g, '#fff0d6'); face(g, 0, -2, 9.4, 8, b, { mouth: 12, mw: 5 }); g.restore();
    },
    // The beetle behind its drums, sticks up.
    beetle(g, b, beat) {
      const bob = Math.sin(beat * TAU) * 1.5 - b.hit * 3;
      g.save(); g.translate(0, bob);
      oval(g, 0, -50, 33, 31); ink(g, P.coral); g.save(); oval(g, 0, -50, 33, 31); g.clip(); line(g, [0, -90, 0, -10], 3.4, P.ink); g.fillStyle = P.ink; for (const [x, y, r] of [[-17, -58, 6.4], [17, -58, 6.4], [-20, -38, 5.4], [20, -38, 5.4]]) { oval(g, x, y, r, r); g.fill(); } g.fillStyle = 'rgba(255,255,255,.25)'; oval(g, -15, -73, 10, 4, -0.4); g.fill(); g.restore();
      feelers(g, 0, -92, 17, 20, Math.sin(beat * Math.PI), P.coral);
      oval(g, 0, -84, 22, 17); ink(g, '#24474d'); face(g, 0, -86, 9, 7.4, b, { mouth: 12, mw: 5.6, sing: 1 });
      g.restore();
    },
    beetleArms(g, b) { for (const k of [-1, 1]) { const mine = (b.arm ? 1 : -1) === k, down = mine ? 1 - b.hit * 0 : 0.2, a = mine ? 1 - b.hit : 1, hx = k * 40, hy = -62 + (mine ? b.hit * 14 : 0); limb(g, [k * 24, -58, k * 42, -46, hx, hy], 5.4, '#24474d'); const tx = hx - k * (12 + 8 * (1 - a)), ty = hy - 22 * a + 16 * (1 - a) * down; line(g, [hx, hy, tx, ty], 6, P.ink); line(g, [hx, hy, tx, ty], 2.6, '#ffe3a0'); } },
    // The snail blows a morning glory. The shell is the lung: it swells with every note.
    snail(g, b, beat) {
      const puff = 1 + b.hit * 0.09 + Math.sin(beat * Math.PI) * 0.012;
      g.beginPath(); g.moveTo(44, 0); g.quadraticCurveTo(56, -4, 40, -14); g.lineTo(-14, -20); g.quadraticCurveTo(-10, -46, -14, -66); g.quadraticCurveTo(-24, -82, -38, -66); g.quadraticCurveTo(-44, -30, -36, -8); g.quadraticCurveTo(-30, 0, -10, 0); g.closePath(); ink(g, '#f6c76a');
      g.save(); g.translate(12, -42); g.scale(puff, puff); oval(g, 0, 0, 33, 32); ink(g, '#5f7fe0'); g.beginPath(); for (let a = 0; a < TAU * 2.35; a += 0.16) { const r = 27 - a * 1.72; if (a) g.lineTo(Math.cos(a - 0.7) * r, Math.sin(a - 0.7) * r); else g.moveTo(Math.cos(-0.7) * r, Math.sin(-0.7) * r); } g.lineWidth = 6; g.strokeStyle = '#a9bcff'; g.lineCap = 'round'; g.stroke(); g.lineWidth = 2.4; g.strokeStyle = P.ink; g.stroke(); g.restore();
      const sway = Math.sin(beat * Math.PI) * 2;
      for (const k of [-1, 1]) { const ex = -28 + k * 10 + sway, ey = -94 - (k > 0 ? 4 : 0); limb(g, [-28 + k * 6, -70, -28 + k * 9, -82, ex, ey], 4, '#f6c76a'); if (b.blink > 0 || b.happy > 0.5) { oval(g, ex, ey, 8, 8); ink(g, '#f6c76a', 2.6); line(g, [ex - 4, ey + 1, ex, ey - 3, ex + 4, ey + 1], 2.6, P.ink); } else { oval(g, ex, ey, 8, 8.6); ink(g, '#fffdf3', 2.6); g.fillStyle = P.ink; oval(g, ex + b.look * 3, ey + (b.sad ? 3 : 0), 4.2, 4.6); g.fill(); g.fillStyle = '#fff'; oval(g, ex + b.look * 3 - 1.4, ey - 1.8, 1.4, 1.4); g.fill(); } }
      if (b.hit > 0.2) { g.fillStyle = 'rgba(255,107,74,.55)'; oval(g, -26, -56, 6 + b.hit * 3, 5 + b.hit * 2); g.fill(); }
      g.save(); g.translate(-42, -58); g.rotate(-0.16 - b.hit * 0.16); g.scale(1 + b.hit * 0.12, 1 + b.hit * 0.2);
      g.beginPath(); g.moveTo(6, -4); g.quadraticCurveTo(-22, -5, -36, -22); g.quadraticCurveTo(-44, 0, -36, 22); g.quadraticCurveTo(-22, 5, 6, 4); g.closePath(); ink(g, '#e65fa0');
      for (const y of [-11, 0, 11]) line(g, [-10, y * 0.2, -26, y * 0.5, -37, y], 2, '#ffc4df'); oval(g, -37, 0, 6.5, 22); ink(g, '#ffd9ea', 3); oval(g, -37, 0, 2.6, 11); g.fillStyle = '#b53474'; g.fill(); g.restore();
    },
  };
  /* ---------- The instruments that stand on the stage ----------
     They are there from the start, in the dark, so you can see who is still to come. */
  const shroom = (g, x, y, w, h, cap, hit) => {
    const sq = 1 - hit * 0.28, top = y - h * sq;
    g.beginPath(); g.moveTo(x - w * 0.2, y); g.quadraticCurveTo(x - w * 0.12, y - h * 0.4, x - w * 0.16, top); g.lineTo(x + w * 0.16, top); g.quadraticCurveTo(x + w * 0.12, y - h * 0.4, x + w * 0.2, y); g.closePath(); ink(g, '#fff0d6', 2.6);
    g.beginPath(); g.moveTo(x - w / 2, top + 2); g.quadraticCurveTo(x - w * 0.46, top - w * 0.44 * sq, x, top - w * 0.46 * sq); g.quadraticCurveTo(x + w * 0.46, top - w * 0.44 * sq, x + w / 2, top + 2); g.quadraticCurveTo(x, top + 8, x - w / 2, top + 2); ink(g, cap, 2.8);
    g.fillStyle = 'rgba(255,255,255,.6)'; for (const [a, b, r] of [[-0.22, 0.2, 0.07], [0.1, 0.3, 0.09], [0.28, 0.12, 0.055]]) { oval(g, x + a * w, top - b * w * sq, r * w, r * w * 0.8); g.fill(); }
  };
  const CAPS = [P.coral, P.amber, P.mint, P.sky, P.berry];
  const PROP = {
    web(g, b, t) { // Four strings from the branch down to the log. The one that was plucked shakes.
      for (let i = 0; i < 4; i++) {
        const x = [-46, -36, 36, 46][i], shake = b.on && b.str === i ? Math.sin(t * 90) * b.hit * 7 : 0, top = -(layout().floor - 6) / 1.1;
        g.beginPath(); g.moveTo(x * 0.8, top); g.quadraticCurveTo(x + shake * 2, top * 0.4, x, 2); g.lineWidth = 2; g.strokeStyle = b.on ? 'rgba(234,255,244,.85)' : 'rgba(234,255,244,.25)'; g.stroke();
      }
    },
    keys(g, b) { for (let i = 0; i < 5; i++) shroom(g, -46 + i * 23, 6, 25, 24 - i * 2.5, CAPS[i], b.on && b.caps ? b.caps[i] || 0 : 0); },
    kit(g, b) {
      const k = b.on ? b.drum : {};
      for (const [x, k1] of [[-50, 'hat'], [50, 'crash']]) { line(g, [x, 0, x, -50], 5.4, P.ink); line(g, [x, 0, x, -50], 2, '#c98a4d'); g.save(); g.translate(x, -52); g.rotate(((k && k[k1]) || 0) * 0.3 * (x < 0 ? 1 : -1)); g.beginPath(); g.moveTo(-19, 2); g.quadraticCurveTo(0, -11, 19, 2); g.quadraticCurveTo(0, 6, -19, 2); ink(g, P.amber, 2.8); g.restore(); }
      const kick = 1 + ((k && k.kick) || 0) * 0.13; g.save(); g.translate(0, -19); g.scale(kick, kick); oval(g, 0, 0, 23, 21); ink(g, '#8a5535', 3.4); oval(g, 0, 0, 17.5, 15.5); ink(g, '#ffe3a0', 2.4); g.strokeStyle = '#d9a45a'; g.lineWidth = 2; for (const r of [11, 6]) { oval(g, 0, 0, r, r * 0.88); g.stroke(); } g.restore();
      shroom(g, -29, 0, 30, 22, P.coral, (k && k.snare) || 0); shroom(g, 29, 0, 30, 22, P.sky, (k && k.tom) || 0);
    },
  };

  /* ---------- The show ---------- */
  const inSeason = () => { const d = new Date(), k = (d.getMonth() + 1) * 100 + d.getDate(); return k >= 1114 || k <= 106; }; // Christmas songs only then, like the snow on the front page.
  const pool = () => SONGS.filter((s) => s.kind !== 'xmas' || inSeason());
  const seen = []; // Songs of the last shows, so Play again brings new ones.
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  // Ten songs: the best known first, harder ones towards the end, and no more than three of children's songs or carols.
  function program() {
    const list = [], count = {};
    for (let n = 1; n <= SHOW; n++) {
      const most = n <= 6 ? 1 : n <= 8 ? 2 : 3, ok = (s, strict) => !list.includes(s) && s.fame <= most && (!strict || (!seen.includes(s) && (count[s.kind] || 0) < (s.kind === 'classic' ? 5 : 3)));
      const from = pool().filter((s) => ok(s, true)), s = pick(from.length ? from : pool().filter((x) => ok(x, false)));
      list.push(s); count[s.kind] = (count[s.kind] || 0) + 1;
    }
    seen.push(...list); while (seen.length > 30) seen.shift();
    return list;
  }
  // The four tickets. The later the song, the more of the wrong ones are of its own kind.
  function tickets(song, n) {
    const alike = n <= 3 ? 1 : n <= 6 ? 2 : 3, out = [song], add = (list) => { const s = pick(list.filter((x) => !out.includes(x))); if (s) out.push(s); };
    for (let i = 0; i < alike; i++) add(pool().filter((s) => s.kind === song.kind));
    while (out.length < 4) add(pool().filter((s) => s.fame <= 2));
    return Arcade.shuffle(out);
  }

  /* ---------- iPhones on silent ----------
     An iPhone or iPad on silent mutes the sound of a web page too, and this game is nothing without its music. While the
     game is open it asks to count as a music player, which silent mode leaves alone (navigator.audioSession, iOS 17 and
     newer). A page shown inside another page may not ask, and older iPhones can't: there a file with nothing in it plays
     on repeat, because a page that plays a sound file counts as a music player too. That file can only start at the end
     of a tap. Every other device is left as it is. */
  const APPLE = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const loud = {
    file: null,
    ask(type) { const a = navigator.audioSession; if (!a) return false; try { a.type = type; return a.type === type; } catch (e) { return false; } },
    on() {
      if (!APPLE || !S || !sfx.on || document.hidden || this.ask('playback')) return;
      if (!this.file) { this.file = new Audio((Arcade.root || '') + 'sounds/silence.wav'); this.file.loop = true; }
      if (this.file.paused) this.file.play().catch(() => {}); // Refused when this is not a tap: the next tap tries again.
    },
    off() { if (!APPLE) return; this.ask('auto'); if (this.file) this.file.pause(); },
  };
  for (const t of ['touchend', 'click']) document.addEventListener(t, () => { if (sfx.on) loud.on(); else loud.off(); }, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) loud.off(); });

  let S = null, T = 0, touched = 0, lastUpdate = 0; // touched: when the player first tapped or pressed a key.
  // S: this show. T: seconds since the game was opened, for everything that sways.
  const bugNew = () => ({ on: false, at: 0, hit: 0, arm: 0, blink: 0, next: 1 + noise() * 3, look: 0, happy: 0, sad: false, str: 0, caps: [0, 0, 0, 0, 0], drum: {} });
  const heard = () => !!(sfx.ac && sfx.ac.state === 'running');

  function newShow() {
    S = { n: 0, songs: program(), score: 0, right: 0, row: 0, lamps: LANTERNS, lampOut: [0, 0, 0], bugs: BUGS.map(bugNew), phase: 'door', t: 0, wipe: 0, wipeTo: null, bits: [], flies: [], notes: [], crowd: [], tiles: [], hover: null, zones: [], beat: 0, party: 0, wonder: 0, pts: null, lost: false, shown: 0, waited: 0, ended: false };
    for (let i = 0; i < 26; i++) S.crowd.push({ x: ((i * 11 + 4) % 26 + 0.5) / 26 * 0.96 + 0.02 + (noise() - 0.5) * 0.02, s: 0.75 + noise() * 0.55, p: noise() * TAU, up: 0, kind: Math.floor(noise() * 3) });
    for (let i = 0; i < 16; i++) S.flies.push({ x: noise(), y: noise(), p: noise() * TAU, v: 0.4 + noise() * 0.8 });
  }
  const go = (phase) => { S.phase = phase; S.t = 0; };
  function newSong() {
    S.n++;
    S.song = S.songs[S.n - 1];
    const tw = TWIST_AT[S.n]; S.twist = tw ? pick(tw) : null;
    S.arr = arrange(S.song, S.twist); S.plain = S.twist ? arrange(S.song, null) : S.arr;
    S.clue = 0; S.used = 0; S.heardEnd = false; S.notes = []; S.pts = null; S.wrongs = 0; S.party = 0; S.wonder = 0; S.lost = false; S.waited = 0;
    S.tiles = tickets(S.song, S.n).map((song, i) => ({ song, i, at: -0.35 - i * 0.07, gone: 0, won: 0, tilt: (noise() - 0.5) * 0.035, push: 0 }));
    S.bugs.forEach((b) => { b.on = false; b.at = 0; b.hit = 0; b.happy = 0; b.sad = false; b.caps = [0, 0, 0, 0, 0]; b.drum = {}; });
    go('enter'); enter(0);
  }
  function enter(i) { const b = S.bugs[i]; if (b.on) return; b.on = true; b.at = 0; band.fx('pop'); }
  // Two big leaves close over the scene, `then` happens behind them, and they open again.
  function curtain(then) { if (S.wipeTo) return; S.wipeTo = then; S.wipe = 0.0001; band.fx('leaf'); }
  function playClue() {
    if (!heard()) return;
    S.notes = S.notes.filter((n) => n.i < 0);
    band.play(S.arr, S.clue + 1, S.arr.ends[S.clue]);
    S.heardEnd = false;
    if (S.phase !== 'listen') go('listen');
  }
  function moreBugs() {
    if (S.phase !== 'listen' || S.clue >= 4) return;
    band.stop(); S.clue++; S.waited = 0; enter(S.clue); S.queue = 0.62;
  }
  const quick = () => Math.max(0, Math.round(QUICK * (1 - S.used / QUICK_FOR)));
  const worth = () => WORTH[S.clue] + quick() + Math.min(50, S.row * 10) + (S.twist ? 30 : 0);
  function answer(i) {
    const tile = S.tiles[i];
    if (S.phase !== 'listen' || !tile || tile.gone || tile.at < 0.3) return;
    if (tile.song === S.song) {
      S.pts = worth(); S.score += S.pts; S.right++; S.row++; tile.won = 0.0001;
      band.stop(); band.fx('cheer'); confetti(tile); setScore(S.score);
      S.bugs.forEach((b) => { b.happy = 1; b.sad = false; });
      go('right');
      if (Arcade.stat && S.clue === 0) Arcade.stat('onebug');
    } else {
      tile.gone = 0.0001; S.row = 0; S.wrongs++; S.lamps--; S.lampOut[S.lamps] = 0.0001; band.stop(); band.fx('wrong'); if (!calm()) Arcade.shake(5, 300);
      S.bugs.forEach((b) => { b.sad = true; }); S.sadFor = 1.1;
      if (S.lamps <= 0) { S.lost = true; go('right'); } else S.queue = 1.25;
    }
  }
  function reveal() {
    S.notes = []; S.bugs.forEach((b, i) => { b.sad = false; b.happy = S.lost ? 0 : 1; if (!b.on) enter(i); });
    if (heard()) band.play(S.plain, 5, S.plain.notes.length, 0.3);
    go('reveal');
  }
  function onward() {
    if (S.phase !== 'reveal' || S.t < 0.5 || S.wipeTo || S.ended) return;
    if (S.lost || S.n >= SHOW) {
      S.ended = true; band.stop();
      const all = S.right + ' of ' + (S.lost ? S.n : SHOW) + (S.lost && S.n === 1 ? ' song' : ' songs') + ' right.';
      if (S.lost) over(S.score, 'All three lanterns are out. ' + all, 'Lights out'); else over(S.score, all, S.right === SHOW ? 'A perfect show!' : 'What a night!');
      return;
    }
    curtain(newSong);
  }

  /* ---------- Bits that fly: petals, torn paper, smoke, rings ---------- */
  function confetti(tile) {
    const [x, y, w, h] = layout().tiles[tile.i], n = calm() ? 10 : 46;
    for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (noise() - 0.5) * 2, v = 200 + noise() * 330; S.bits.push({ kind: 'petal', x: x + w / 2 + (noise() - 0.5) * w * 0.7, y: y + h / 2, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 420, r: noise() * TAU, vr: (noise() - 0.5) * 12, s: 4 + noise() * 5, c: CAPS[i % 5], life: 1.5 + noise() * 0.7, t: 0 }); }
    S.bits.push({ kind: 'ring', x: x + w / 2, y: y + h / 2, s: 130, c: P.amber, life: 0.55, t: 0, vx: 0, vy: 0, g: 0, r: 0, vr: 0 });
  }
  const spark = (x, y, c) => S.bits.push({ kind: 'ring', x, y, s: 15, c, life: 0.4, t: 0, vx: 0, vy: 0, g: 0, r: 0, vr: 0 });
  // Where a note sits on the silk: the tune runs from left to right, high notes sit high.
  function perch(arr, n) { const { staff: f } = layout(), span = Math.max(7, arr.hi - arr.lo), mid = (arr.hi + arr.lo) / 2, p = (n.t + 0.0001) / arr.total; return [f.x + 10 + p * (f.w - 20), f.y + f.h / 2 - (n.m - mid) / span * f.h + sag(p)]; }
  const sag = (p) => Math.sin(p * Math.PI) * 7;

  // A note is heard: the bug that plays it moves.
  function heardNote(e, take) {
    const b = S.bugs[e.who]; if (!b) return;
    b.hit = Math.max(b.hit, e.who === 3 ? 0.55 + (e.v || 1) * 0.45 : 1); b.arm = b.arm ? 0 : 1;
    if (e.who === 0) {
      const n = take.arr.notes[e.i], [x, y] = perch(take.arr, n), sl = layout().slots[0];
      S.notes.push({ i: e.i, x, y, x0: sl[0] + 30 * sl[2], y0: sl[1] - 80 * sl[2], t: 0, d: n.d, m: n.m });
      S.notes.forEach((o) => { if (o.i !== e.i) o.hot = 0; });
    } else if (e.who === 1) b.str = (b.str + 1) % 4;
    else if (e.who === 2) e.ms.forEach((m) => { b.caps[(m * 3) % 5] = 1; });
    else if (e.who === 3) b.drum[{ kick: 'kick', tom: 'tom', snare: 'snare', clap: 'snare', brush: 'snare', hat: 'hat', crash: 'crash' }[e.kind]] = 1;
  }

  // While another box is up (paused, game over) or the game is closed nothing calls update, so the music is stopped here.
  const mine = () => { const c = Arcade.current(); return !!c && c.id === 'songguess' && Arcade.playing(); };
  setInterval(() => { if (band.take && (!mine() || (sfx.ac && sfx.ac.state !== 'running'))) { band.stop(); if (S) S.cut = true; } }, 120);

  function update(dt) {
    if (!S) return;
    T += dt; S.t += dt;
    if (sfx.ac && heard()) { band.desk(sfx.ac); band.out.gain.value = sfx.on ? 0.72 : 0; }
    if (S.phase === 'door') { if (heard()) { newSong(); } else S.mute = touched > 0 && T - touched > 2.5; }
    if (S.cut) { S.cut = false; if (S.phase === 'listen') playClue(); else if (S.phase === 'reveal' && heard() && S.t < 6) band.play(S.plain, 5, S.plain.notes.length, 0.3); }
    // The leaves.
    if (S.wipeTo) {
      const was = S.wipe; S.wipe += dt / 0.95;
      if (was < 0.5 && S.wipe >= 0.5) { const f = S.wipeTo; f(); S.wipeTo = f; }
      if (S.wipe >= 1) { S.wipe = 0; S.wipeTo = null; }
    }
    // The music: every note whose moment has come moves its bug.
    const k = band.take;
    if (k) {
      const at = band.ac.currentTime - k.t0;
      while (k.i < k.ev.length && k.ev[k.i].t <= at) heardNote(k.ev[k.i++], k);
      S.beat = Math.max(0, at) / k.arr.beat;
      if (at > k.end + 0.12) { band.take = null; S.heardEnd = true; const to = k.to; setTimeout(() => { try { to.disconnect(); } catch (e) {} }, 2200); }
    } else S.beat += dt * 0.9;
    if (S.phase === 'enter' && S.t > 0.85 && !S.wipeTo) { go('listen'); playClue(); }
    if (S.phase === 'listen') {
      S.used += dt; if (S.heardEnd) S.waited += dt;
      if (S.queue > 0 && (S.queue -= dt) <= 0) playClue();
    }
    if (S.phase === 'right' && S.t > (S.lost ? 1.1 : 0.85)) reveal();
    if (S.phase === 'reveal') {
      S.party = Math.min(1, S.party + dt * 2.5);
      if ((!band.take && S.t > 2.6 && S.heardEnd) || S.t > (S.lost ? 6.5 : 12)) onward();
    } else S.party = Math.max(0, S.party - dt * 3);
    if (S.sadFor > 0 && (S.sadFor -= dt) <= 0 && S.phase === 'listen') S.bugs.forEach((b) => { b.sad = false; });
    S.shown += (S.score - S.shown) * Math.min(1, dt * 7);
    // The bugs.
    for (const b of S.bugs) {
      if (b.on) b.at = Math.min(1, b.at + dt / 0.8);
      b.hit = Math.max(0, b.hit - dt * 5.5); b.blink -= dt; if ((b.next -= dt) < 0) { b.blink = 0.12; b.next = 1.4 + noise() * 3.6; }
      for (let i = 0; i < 5; i++) b.caps[i] = Math.max(0, b.caps[i] - dt * 6);
      for (const d in b.drum) b.drum[d] = Math.max(0, b.drum[d] - dt * 7);
      const want = S.hover !== null ? (layout().tiles[S.hover][0] + layout().tiles[S.hover][2] / 2 < layout().W / 2 ? -1 : 1) : Math.sin(T * 0.7 + b.next) * 0.4; b.look += (want - b.look) * Math.min(1, dt * 8);
    }
    for (const t of S.tiles) { t.at = Math.min(1, t.at + dt / 0.42); if (t.gone) t.gone = Math.min(1, t.gone + dt / 0.75); if (t.won) t.won = Math.min(1, t.won + dt / 0.5); t.push += ((S.hover === t.i ? 1 : 0) - t.push) * Math.min(1, dt * 14); }
    for (const n of S.notes) n.t += dt;
    for (let i = 0; i < 3; i++) if (S.lampOut[i]) S.lampOut[i] = Math.min(1, S.lampOut[i] + dt / 1.4);
    for (const b of S.bits) { b.t += dt; b.vy += b.g * dt; b.vx *= 1 - dt * 1.4; b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.vr * dt; }
    S.bits = S.bits.filter((b) => b.t < b.life);
    const fans = 5 + S.right * 2; S.crowd.forEach((c, i) => { c.up += ((i < fans ? 1 : 0) - c.up) * Math.min(1, dt * 3); });
    if (S.phase === 'reveal' && !S.lost && !calm() && noise() < dt * 16) S.bits.push({ kind: 'petal', x: noise() * layout().W, y: -8, vx: (noise() - 0.5) * 40, vy: 50 + noise() * 60, g: 26, r: noise() * TAU, vr: (noise() - 0.5) * 6, s: 3.5 + noise() * 4, c: CAPS[Math.floor(noise() * 5)], life: 5, t: 0 });
  }

  /* ---------- Drawing ---------- */
  // How a bug gets to its place: p goes from 0 to 1. Gives [dx, dy, turn].
  const ARRIVE = [
    (p) => [-(1 - p) * 250, -Math.abs(Math.sin(p * Math.PI * 3)) * 58 * (1 - p * 0.45), (1 - p) * -0.2],
    (p) => [0, -(1 - ease.elastic(p)) * 300, Math.sin(p * 14) * 0.12 * (1 - p)],
    (p) => [-(1 - ease.out(p)) * 190, -(1 - p) * 170 + Math.sin(p * 11) * 16 * (1 - p), Math.sin(p * 9) * 0.22 * (1 - p)],
    (p) => [(1 - p) * 60, -(1 - ease.bounce(p)) * 280, (1 - p) * 1.1],
    (p) => [(1 - ease.back(p)) * 240, 0, (1 - p) * 0.24],
  ];
  function drawBug(i) {
    const b = S.bugs[i], [x, y, z] = layout().slots[i]; if (!b.on) return;
    const p = calm() ? 1 : b.at, [dx, dy, turn] = calm() ? [0, 0, 0] : ARRIVE[i](p), jump = b.happy && S.phase !== 'listen' && !calm() ? Math.abs(Math.sin(S.beat * Math.PI + i * 0.5)) * 13 * (S.phase === 'reveal' ? 1 : 0.6) : 0;
    const back = i === 1 || i === 3 ? 0 : 1, sq = 1 + Math.sin(S.beat * TAU) * 0.018 + b.hit * 0.035;
    ctx.save();
    if (i !== 1) { ctx.fillStyle = 'rgba(4,20,22,.35)'; oval(ctx, x + dx, y + 2, 36 * z * (1 - Math.min(0.5, (jump - Math.min(0, dy)) / 200)), 6 * z); ctx.fill(); }
    ctx.translate(x + dx, y + dy - jump); ctx.rotate(turn); ctx.scale(z * (i === 1 ? 1 : 2 - sq), z * (i === 1 ? 1 : sq)); ctx.globalAlpha = calm() ? b.at : 1;
    if (i === 1) { line(ctx, [0, -78, 0, -(y + dy) / z - 20], 2, 'rgba(234,255,244,.8)'); }
    DRAW[BUGS[i].id](ctx, b, S.beat + i * 0.25);
    ctx.restore(); return back;
  }
  function drawProp(i, fn) {
    const b = S.bugs[i], [x, y, z] = layout().slots[i];
    ctx.save(); ctx.translate(x, y); ctx.scale(z, z); ctx.globalAlpha = b.on ? 1 : 0.62; fn(ctx, b, T); ctx.restore();
    if (!b.on && i !== 1) { ctx.save(); ctx.translate(x, y - 58 * z); const q = 1 + Math.sin(T * 2.4 + i) * 0.05; ctx.scale(q, q); ctx.globalAlpha = 0.9; say(ctx, '?', 0, 0, 34 * z, P.cream, 'center', 6); ctx.restore(); }
    if (!b.on && i === 1) { ctx.globalAlpha = 0.9; say(ctx, '?', x, y - 58 * z, 34 * z, P.cream, 'center', 6); ctx.globalAlpha = 1; }
  }
  // A soft beam from the branch on everyone who is on stage, stronger at the party.
  function beams() {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    BUGS.forEach((_, i) => {
      const b = S.bugs[i]; if (!b.on) return;
      const [x, y, z] = layout().slots[i], a = (0.07 + S.party * 0.09 + b.hit * 0.05) * b.at, sw = S.party && !calm() ? Math.sin(S.beat * Math.PI * 0.5 + i * 1.3) * 60 * S.party : 0;
      const g = ctx.createLinearGradient(0, 0, 0, y); g.addColorStop(0, 'rgba(255,240,190,' + a * 1.6 + ')'); g.addColorStop(1, 'rgba(255,240,190,' + a * 0.25 + ')');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x + sw - 7, 0); ctx.lineTo(x + sw + 7, 0); ctx.lineTo(x + 52 * z, y); ctx.lineTo(x - 52 * z, y); ctx.fill();
    });
    ctx.restore();
  }
  // The silk threads, and the fireflies that show the tune so far.
  function silk() {
    const { staff: f } = layout(), k = band.take, arr = S.phase === 'reveal' ? S.plain : S.arr;
    for (let i = 0; i < 5; i++) {
      const y = f.y + f.h * i / 4, sh = S.bugs[0].hit * Math.sin(T * 70 + i) * 1.4;
      ctx.beginPath(); ctx.moveTo(f.x - 16, y - 3); ctx.quadraticCurveTo(f.x + f.w / 2, y + 14 + sh * 2, f.x + f.w + 16, y - 3); ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(234,255,244,.3)'; ctx.stroke();
    }
    if (!arr) return;
    // Small dots for the notes that are still to come, so you can see how long the tune is.
    if (S.phase === 'listen') { ctx.fillStyle = 'rgba(234,255,244,.32)'; const from = arr.ends[S.clue]; for (let i = from; i < arr.notes.length; i++) { const p = arr.notes[i].t / arr.total; oval(ctx, f.x + 10 + p * (f.w - 20), f.y + f.h / 2 + sag(p), 1.7, 1.7); ctx.fill(); } }
    for (const n of S.notes) {
      const p = Math.min(1, n.t / 0.3), e = ease.out(p), hop = calm() ? 0 : Math.sin(p * Math.PI) * -26, x = n.x0 + (n.x - n.x0) * e, y = n.y0 + (n.y - n.y0) * e + hop, on = clamp(1 - (n.t - n.d) * 2.2, 0, 1);
      shine('note', '#ffd55e', x, y, 15 + on * 10 + Math.sin(T * 5 + n.i) * 1.5, 0.55 + on * 0.45);
      ctx.fillStyle = on > 0.3 ? '#fffbe2' : '#ffe08a'; oval(ctx, x, y, 3.6 + on * 2, 3.2 + on * 1.7); ctx.fill();
    }
  }
  function lanterns() {
    const { lamp: [x, y, gap] } = layout();
    for (let i = 0; i < LANTERNS; i++) {
      const out = S.lampOut[i], sway = Math.sin(T * 1.3 + i * 0.9) * 0.07 + (out ? Math.sin(out * 26) * 0.5 * (1 - out) : 0), lit = out ? Math.max(0, 1 - out * 5) : 1, flick = 0.92 + Math.sin(T * 11 + i * 4) * 0.05;
      ctx.save(); ctx.translate(x + i * gap, y - 12); ctx.rotate(calm() ? 0 : sway); line(ctx, [0, -12, 0, 14], 2.4, P.ink);
      if (lit) shine('lamp', '#ffb23d', 0, 31, 44, 0.75 * lit * flick);
      rr(ctx, -13, 16, 26, 31, 11); ink(ctx, lit ? '#ffb84a' : '#31484b', 3); if (lit) { ctx.fillStyle = '#fff0b8'; oval(ctx, 0, 34, 5.5, 8 * flick); ctx.fill(); }
      line(ctx, [-13, 27, 0, 29.5, 13, 27], 1.6, lit ? '#d9822b' : '#1d3033'); line(ctx, [-13, 37, 0, 39.5, 13, 37], 1.6, lit ? '#d9822b' : '#1d3033');
      rr(ctx, -8, 12, 16, 6, 2); ink(ctx, P.coral, 2.4); rr(ctx, -6, 46, 12, 4, 2); ink(ctx, P.coral, 2.4);
      if (out && out < 1) for (let k = 0; k < 4; k++) { const q = (out * 1.6 - k * 0.14); if (q > 0 && q < 1) { ctx.globalAlpha = (1 - q) * 0.5; ctx.fillStyle = '#cfe3dd'; oval(ctx, Math.sin(q * 6 + k) * 7, 12 - q * 40, 4 + q * 8, 4 + q * 8); ctx.fill(); } }
      ctx.restore();
    }
  }
  function crowd() {
    const { W, sceneH } = layout();
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, sceneH + 2); ctx.clip();
    S.crowd.forEach((c, i) => {
      if (c.up < 0.02) return;
      const x = c.x * W, wild = S.phase === 'reveal' && !S.lost ? 1 : S.phase === 'right' && !S.lost ? 0.8 : 0.16, hop = calm() ? 0 : Math.abs(Math.sin(S.beat * Math.PI + c.p)) * 12 * wild, r = 13 * c.s, y = sceneH + 16 - c.up * (19 + r) - hop;
      ctx.fillStyle = '#06191d';
      for (const k of [-1, 1]) { const tx = x + k * r * 0.9, ty = y - r * 1.9 - (c.kind ? 0 : 3); line(ctx, [x + k * 3, y - r * 0.6, x + k * r * 0.4, y - r * 1.7, tx, ty], 2.4, '#06191d'); if (c.kind !== 2) { oval(ctx, tx, ty, 2.6, 2.6); ctx.fill(); } if (wild > 0.5 && c.kind !== 1) line(ctx, [x + k * r * 0.8, y + r * 0.6, x + k * r * 1.5, y - r * 0.5 - hop * 0.3], 3.4, '#06191d'); }
      oval(ctx, x, y, r, r * 0.95); ctx.fill(); rr(ctx, x - r * 0.95, y + r * 0.3, r * 1.9, 40, r * 0.8); ctx.fill();
      ctx.beginPath(); ctx.arc(x, y, r - 1, Math.PI * 1.12, Math.PI * 1.88); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,214,130,.6)'; ctx.stroke(); // The light of the stage on their heads.
    });
    // Grass in front, so the crowd sits in the meadow.
    ctx.fillStyle = '#082226'; const r = dice(9);
    for (let x = -6; x < W + 10; x += 9) { const h = 9 + r() * 15, s = calm() ? 0 : Math.sin(T * 1.6 + x * 0.05) * 3; ctx.beginPath(); ctx.moveTo(x - 5, sceneH + 6); ctx.quadraticCurveTo(x, sceneH - h * 0.5, x + s + (r() - 0.5) * 10, sceneH - h); ctx.quadraticCurveTo(x + 4, sceneH - h * 0.4, x + 7, sceneH + 6); ctx.fill(); }
    ctx.restore();
  }
  const zone = (r, act) => S.zones.push({ r, act });
  function button(r, fill, act, on = true, pulse = 0) {
    const [x, y, w, h] = r, s = 1 + pulse * 0.022;
    ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.scale(s, s); ctx.translate(-w / 2, -h / 2); ctx.globalAlpha *= on ? 1 : 0.45;
    rr(ctx, 0, 4, w, h, 14); ctx.fillStyle = P.ink; ctx.fill(); rr(ctx, 0, 0, w, h, 14); ink(ctx, fill, 3);
    if (on && act) zone(r, act);
    return [w, h];
  }
  function controls() {
    const l = layout(), k = band.take;
    if (S.phase !== 'enter' && S.phase !== 'listen') return;
    // Hear it again. While it plays, a coral bar fills up behind the words.
    let [w, h] = button(l.again, '#1d5356', () => { S.queue = 0; band.fx('tick'); playClue(); });
    if (k) { ctx.save(); rr(ctx, 1.5, 1.5, w - 3, h - 3, 12.5); ctx.clip(); ctx.fillStyle = '#2c7a75'; ctx.fillRect(0, 0, w * clamp((band.ac.currentTime - k.t0) / k.end, 0, 1), h); ctx.restore(); }
    ctx.beginPath(); ctx.moveTo(l.wide ? 22 : 13, h / 2 - 8); ctx.lineTo(l.wide ? 36 : 27, h / 2); ctx.lineTo(l.wide ? 22 : 13, h / 2 + 8); ctx.closePath(); ctx.fillStyle = P.cream; ctx.fill();
    say(ctx, l.wide ? 'HEAR IT AGAIN' : 'AGAIN', (l.wide ? 20 : 17) + w / 2, h / 2 + 1, l.wide ? 17 : 18, P.cream); ctx.restore();
    // The next bug, and what the song is then worth.
    const n = BUGS[S.clue + 1], ready = S.phase === 'listen' && !!n;
    [w, h] = button(l.more, n ? P.coral : '#1d5356', ready ? moreBugs : null, !!n, n && S.waited > 3 && !calm() ? 1 + Math.sin(T * 6) : 0);
    if (n) { say(ctx, '+ ' + n.name + ' ON ' + n.plays, 16, h / 2 + 1, l.wide ? 19 : 17, P.ink, 'left'); const g = '-20'; ctx.fillStyle = P.ink; rr(ctx, w - 50, h / 2 - 13, 40, 26, 9); ctx.fill(); say(ctx, g, w - 30, h / 2 + 1, 16, P.cream); }
    else say(ctx, 'THE WHOLE BAND IS HERE', w / 2, h / 2 + 1, l.wide ? 18 : 16, P.cream);
    ctx.restore();
    // What a right answer gives now. It ticks down with the quick bonus.
    const [x, y, ww, hh] = l.worth, v = worth();
    if (l.wide) { say(ctx, 'NOW WORTH', x + 8, y + hh / 2 + 1, 16, P.dim, 'left'); say(ctx, String(v), x + ww - 6, y + hh / 2 + 1, 36, P.amber, 'right'); }
    else { rr(ctx, x, y, ww, hh, 15); ctx.fillStyle = 'rgba(6,26,32,.72)'; ctx.fill(); say(ctx, 'WORTH', x + 12, y + hh / 2 + 1, 13, P.dim, 'left'); say(ctx, String(v), x + ww - 11, y + hh / 2 + 1, 22, P.amber, 'right'); }
  }
  // One ticket: cream paper with a coral stub and two bites out of the sides.
  function ticket(g, w, h, i, song) {
    const stub = Math.min(44, w * 0.2), bite = 7;
    const shape = () => { g.beginPath(); g.moveTo(10, 0); g.lineTo(stub - bite, 0); g.arc(stub, 0, bite, Math.PI, 0, true); g.lineTo(w - 10, 0); g.quadraticCurveTo(w, 0, w, 10); g.lineTo(w, h - 10); g.quadraticCurveTo(w, h, w - 10, h); g.lineTo(stub + bite, h); g.arc(stub, h, bite, 0, Math.PI, true); g.lineTo(10, h); g.quadraticCurveTo(0, h, 0, h - 10); g.lineTo(0, 10); g.quadraticCurveTo(0, 0, 10, 0); g.closePath(); };
    g.save(); g.translate(0, 5); shape(); g.fillStyle = 'rgba(3,16,19,.6)'; g.fill(); g.restore();
    shape(); g.fillStyle = P.cream; g.fill(); g.save(); g.clip(); g.fillStyle = CAPS[[0, 3, 1, 2][i]]; g.fillRect(0, 0, stub, h); g.restore(); shape(); g.lineWidth = 3; g.strokeStyle = P.ink; g.stroke();
    g.setLineDash([4, 5]); line(g, [stub, bite + 4, stub, h - bite - 3], 2, 'rgba(11,34,38,.5)'); g.setLineDash([]);
    say(g, String(i + 1), stub / 2 + 1, h / 2 + 1, 22, P.ink);
    const f = fitText(song.title, w - stub - 20, h > 80 ? 4 : 2, h > 80 ? 19 : 21, 12), lh = f.px * 1.12, x = stub + (w - stub) / 2;
    f.rows.forEach((r, k) => say(g, r, x, h / 2 + 1 + (k - (f.rows.length - 1) / 2) * lh, f.px, P.ink));
  }
  function tilesDraw() {
    if (S.phase !== 'enter' && S.phase !== 'listen' && S.phase !== 'right') return;
    const l = layout();
    [...S.tiles].sort((a, b) => a.gone - b.gone).forEach((t) => { // A torn one falls in front of the others.
      const [x, y, w, h] = l.tiles[t.i], p = clamp(t.at, 0, 1); if (t.at <= 0 || t.gone >= 1) return;
      const up = calm() ? 0 : (1 - ease.back(p)) * 150, fade = S.phase === 'right' && !t.won && !(S.lost && t.song === S.song) ? clamp(1 - S.t * 3, 0, 1) : 1;
      if (S.phase === 'listen' && !t.gone) zone([x, y, w, h], () => answer(t.i));
      ctx.save(); ctx.globalAlpha = fade * (calm() ? p : 1); ctx.translate(x + w / 2, y + h / 2 + up); ctx.rotate(t.tilt * (1 - t.push));
      const s = 1 + t.push * 0.03 + (t.won ? Math.sin(Math.min(1, t.won) * Math.PI) * 0.1 : 0); ctx.scale(s, s);
      if (t.gone) { // Torn in two: the halves turn and fall.
        const q = t.gone; for (const k of [-1, 1]) { ctx.save(); ctx.globalAlpha = 1 - ease.in(q); ctx.translate(k * q * 44, q * q * 130); ctx.rotate(k * q * 0.7); ctx.beginPath(); const e = k < 0 ? -w : w; ctx.moveTo(e, -h); for (let j = 0; j <= 8; j++) ctx.lineTo((j % 2 ? 7 : -7), -h / 2 - 8 + j / 8 * (h + 16)); ctx.lineTo(e, h); ctx.closePath(); ctx.clip(); ctx.translate(-w / 2, -h / 2); ticket(ctx, w, h, t.i, t.song); ctx.restore(); }
      } else {
        ctx.translate(-w / 2, -h / 2); ticket(ctx, w, h, t.i, t.song);
        if (t.won) { const q = ease.back(clamp(t.won * 1.6, 0, 1)); ctx.translate(w - 34, 20); ctx.rotate(-0.24); ctx.scale(2 - q, 2 - q); ctx.globalAlpha = Math.min(1, t.won * 4); rr(ctx, -34, -15, 68, 30, 8); ink(ctx, P.mint, 3); say(ctx, 'YES!', 0, 1, 20, P.ink); }
      }
      ctx.restore();
    });
  }
  // The song's name at the end of a round, on one big ticket.
  function card() {
    if (S.phase !== 'reveal') return;
    const l = layout(), [x, y, w, h] = l.card, p = calm() ? 1 : ease.back(clamp(S.t / 0.45, 0, 1)), s = S.song;
    ctx.save(); ctx.globalAlpha = clamp(S.t * 5, 0, 1); ctx.translate(x + w / 2, y + h / 2 + (1 - p) * 120); ctx.scale(0.9 + p * 0.1, 0.9 + p * 0.1); ctx.translate(-w / 2, -h / 2);
    rr(ctx, 0, 6, w, h, 20); ctx.fillStyle = 'rgba(3,16,19,.6)'; ctx.fill(); rr(ctx, 0, 0, w, h, 20); ink(ctx, P.cream, 4);
    ctx.setLineDash([5, 6]); rr(ctx, 8, 8, w - 16, h - 16, 14); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(11,34,38,.28)'; ctx.stroke(); ctx.setLineDash([]);
    const f = fitText(s.title, l.wide ? w - 170 : w - 44, 2, l.wide ? 32 : 30, 18), lh = f.px * 1.08, top = l.wide ? 46 : 62, tx = l.wide ? 28 : w / 2, al = l.wide ? 'left' : 'center';
    f.rows.forEach((r, k) => say(ctx, r, tx, top + (k - (f.rows.length - 1) / 2) * lh, f.px, P.ink, al));
    const under = top + (f.rows.length - 1) / 2 * lh + (l.wide ? 32 : 36); say(ctx, s.by, tx, under, 17, '#8a5535', al);
    const q = ease.back(clamp((S.t - 0.25) / 0.4, 0, 1)), px = l.wide ? w - 76 : w / 2, py = l.wide ? 54 : 154;
    ctx.save(); ctx.translate(px, py); ctx.rotate(-0.07); ctx.scale(Math.max(0.01, q), Math.max(0.01, q));
    if (S.lost) { rr(ctx, -66, -20, 132, 40, 11); ink(ctx, P.coral, 3); say(ctx, 'LIGHTS OUT', 0, 1, 19, P.ink); } else { rr(ctx, -54, -24, 108, 48, 13); ink(ctx, P.amber, 3); say(ctx, '+' + S.pts, 0, 2, 32, P.ink); }
    ctx.restore();
    const bw = l.wide ? 230 : w - 48, bh = 48, bx = l.wide ? w - 256 : 24, by = h - 66;
    if (l.wide && !S.lost) { say(ctx, 'With ' + (S.clue + 1) + (S.clue ? ' bugs' : ' bug') + (S.wrongs ? '' : ', first try'), 28, by + (S.row > 1 ? 12 : bh / 2 + 1), 18, P.ink, 'left'); if (S.row > 1) say(ctx, S.row + ' in a row', 28, by + 37, 18, P.berry, 'left'); }
    ctx.restore();
    if (!l.wide && S.row > 1 && !S.lost) { ctx.globalAlpha = clamp(S.t * 3 - 1, 0, 1); say(ctx, S.row + ' IN A ROW', x + w - 22, y + 24, 14, P.berry, 'right'); ctx.globalAlpha = 1; }
    ctx.globalAlpha = clamp(S.t * 4 - 1, 0, 1);
    const [aw, ah] = button([x + bx, y + by, bw, bh], P.coral, onward); say(ctx, S.lost ? 'SEE MY SCORE' : S.n >= SHOW ? 'END THE SHOW' : 'NEXT SONG', aw / 2, ah / 2 + 1, 20, P.ink); ctx.restore(); ctx.globalAlpha = 1;
  }
  function signs() {
    const l = layout(), [x, y] = l.chip;
    if (S.n) { rr(ctx, x, y, 106, 28, 14); ctx.fillStyle = 'rgba(6,26,32,.72)'; ctx.fill(); say(ctx, 'SONG ' + S.n + ' / ' + SHOW, x + 53, y + 15, 15, P.cream); }
    if (S.row > 1 && S.phase !== 'reveal') { rr(ctx, x, y + 34, 106, 24, 12); ctx.fillStyle = P.berry; ctx.fill(); say(ctx, S.row + ' IN A ROW', x + 53, y + 47, 13, '#fff6e2'); }
    if (S.twist && (S.phase === 'enter' || S.phase === 'listen')) {
      const t = 'TWIST: ' + TWISTS[S.twist].name + '  +30'; ctx.font = '15px ' + BIG; const w = ctx.measureText(t).width + 30, cx = l.W / 2, cy = l.wide ? 34 : 172, k = S.phase === 'enter' && !calm() ? ease.back(clamp(S.t * 2, 0, 1)) : 1;
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(-0.018); ctx.scale(k, k); rr(ctx, -w / 2, -14, w, 29, 9); ink(ctx, P.amber, 3); say(ctx, t, 0, 1, 15, P.ink); ctx.restore();
    }
    if (!sfx.on && S.phase !== 'door') { const w = l.wide ? 420 : 350; rr(ctx, l.W / 2 - w / 2, l.floor - 190, w, 40, 12); ink(ctx, P.coral, 3); say(ctx, 'SOUND IS OFF. TURN IT ON TO PLAY!', l.W / 2, l.floor - 169, l.wide ? 20 : 17, P.ink); }
  }
  function flies() { const { W, floor } = layout(); for (const f of S.flies) { const x = (f.x + Math.sin(T * 0.13 * f.v + f.p) * 0.09) * W, y = 40 + (f.y * 0.8 + Math.cos(T * 0.17 * f.v + f.p * 2) * 0.08) * floor, a = 0.5 + Math.sin(T * 1.7 * f.v + f.p * 3) * 0.5; shine('fly', '#d8ff7a', x, y, 9 + S.party * 5, a * 0.8); } }
  function bits() {
    for (const b of S.bits) {
      const p = b.t / b.life; ctx.save(); ctx.translate(b.x, b.y);
      if (b.kind === 'ring') { ctx.globalAlpha = 1 - p; ctx.lineWidth = 7 * (1 - p) + 1; ctx.strokeStyle = b.c; oval(ctx, 0, 0, b.s * (0.25 + ease.out(p)), b.s * (0.25 + ease.out(p)) * 0.8); ctx.stroke(); }
      else { ctx.globalAlpha = Math.min(1, (1 - p) * 3); ctx.rotate(b.r); ctx.scale(1, 0.35 + Math.abs(Math.sin(b.r * 1.7)) * 0.65); ctx.fillStyle = b.c; ctx.beginPath(); ctx.moveTo(-b.s, 0); ctx.quadraticCurveTo(0, -b.s * 1.1, b.s * 1.2, 0); ctx.quadraticCurveTo(0, b.s * 1.1, -b.s, 0); ctx.fill(); }
      ctx.restore();
    }
  }
  // The two leaves that close between songs.
  const leaf = (k) => cached('bb-leaf' + k, layout().W * 0.86, layout().H * 1.3, (g) => {
    const w = layout().W * 0.86, h = layout().H * 1.3; if (k > 0) { g.translate(w, 0); g.scale(-1, 1); }
    g.beginPath(); g.moveTo(-10, -10); g.lineTo(w * 0.55, -10); g.bezierCurveTo(w * 1.02, h * 0.2, w * 1.02, h * 0.72, w * 0.5, h + 10); g.lineTo(-10, h + 10); g.closePath(); ink(g, k > 0 ? '#2f8a5b' : '#3a9c63', 6);
    g.save(); g.clip(); line(g, [-20, h * 0.5, w * 0.5, h * 0.42, w * 0.9, h * 0.47], 9, '#7fd08a'); for (let i = 0; i < 7; i++) for (const s of [-1, 1]) line(g, [w * (0.05 + i * 0.12), h * (0.49 - i * 0.006), w * (0.14 + i * 0.12), h * (0.48 + s * 0.14), w * (0.17 + i * 0.13), h * (0.48 + s * (0.44 - i * 0.03))], 4.5, 'rgba(127,208,138,.65)'); g.restore();
  });
  function leaves() {
    if (!S.wipe) return;
    const { W, H } = layout(), p = S.wipe, c = p < 0.42 ? ease.out(p / 0.42) : p < 0.56 ? 1 : 1 - ease.in((p - 0.56) / 0.44);
    if (calm()) { ctx.globalAlpha = c; ctx.fillStyle = '#0d3436'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; return; }
    const w = W * 0.86; for (const k of [-1, 1]) { const x = k < 0 ? -w * 1.06 + c * w * 0.98 : W + w * 0.06 - c * w * 0.98; ctx.save(); ctx.translate(k < 0 ? 0 : W, H / 2); ctx.rotate(k * (1 - c) * 0.22); ctx.translate(k < 0 ? 0 : -W, -H / 2); ctx.drawImage(leaf(k), x, -H * 0.15, w, H * 1.3); ctx.restore(); }
    if (c > 0.9) say(ctx, 'SONG ' + Math.min(SHOW, S.n + (p < 0.5 ? 1 : 0)), W / 2, H * 0.47, 46, P.cream, 'center', 10);
  }
  function door() { // Only when a link opened the game: browsers keep the sound off until the first tap.
    if (S.phase !== 'door') return;
    const { W, floor, wide } = layout(), w = wide ? 340 : 300; const r = [W / 2 - w / 2, floor + (wide ? 96 : 130), w, 66];
    const [bw, bh] = button(r, P.coral, () => {}, true, calm() ? 0 : 1 + Math.sin(T * 5)); say(ctx, S.mute ? 'NO SOUND HERE' : 'TAP TO START THE SHOW', bw / 2, bh / 2 + 1, 23, P.ink); ctx.restore();
    say(ctx, S.mute ? 'This browser will not play sound.' : 'Turn your sound up!', W / 2, r[1] + 92, 17, P.cream);
  }
  function draw() {
    if (!S) return;
    const { W, H } = layout();
    S.zones = [];
    ctx.save(); ctx.drawImage(meadow(), 0, 0, W, H);
    flies(); silk(); beams();
    drawProp(1, PROP.web); drawBug(1); drawBug(3); drawProp(3, PROP.kit);
    if (S.bugs[3].on && S.bugs[3].at > 0.95) { const [x, y, z] = layout().slots[3]; ctx.save(); ctx.translate(x, y); ctx.scale(z, z); DRAW.beetleArms(ctx, S.bugs[3]); ctx.restore(); }
    drawBug(2); drawProp(2, PROP.keys); drawBug(4); if (!S.bugs[4].on) drawProp(4, () => {}); drawBug(0);
    crowd(); lanterns(); signs();
    controls(); tilesDraw(); card(); door(); bits(); leaves();
    ctx.restore();
  }

  /* ---------- Taps and keys ---------- */
  let down = false;
  const hit = (x, y) => [...S.zones].reverse().find((z) => x >= z.r[0] && y >= z.r[1] && x <= z.r[0] + z.r[2] && y <= z.r[1] + z.r[3]);
  const over4 = (x, y) => { const i = layout().tiles.findIndex((r) => x >= r[0] && y >= r[1] && x <= r[0] + r[2] && y <= r[1] + r[3]); return i >= 0 && S.phase === 'listen' && S.tiles[i] && !S.tiles[i].gone ? i : null; };
  Arcade.register('songguess', {
    color: 'var(--gold)', title: 'Song Guesser', label: 'Score', quietScore: true,
    hint: 'Pick the right ticket: tap it or press <kbd>1</kbd> to <kbd>4</kbd>. <kbd>Space</kbd> plays the tune again, <kbd>→</kbd> brings in the next bug.',
    get W() { return layout().W; }, get H() { return layout().H; },
    reset() { band.stop(); touched = 0; newShow(); loud.on(); }, update, draw,
    press(on) { touched = touched || T || 0.01; down = on; if (!on && Arcade.touch && S) S.hover = null; },
    point({ x, y }) {
      if (!S) return;
      S.hover = over4(x, y);
      if (!down) return;
      down = false;
      if (S.wipeTo) return;
      const z = hit(x, y); if (z) z.act();
    },
    key(e, on) {
      touched = touched || T || 0.01; if (!on || e.repeat || !S || S.wipeTo) return;
      const n = '1234'.indexOf(String(e.code).slice(-1)); if (/^(Digit|Numpad)[1-4]$/.test(e.code)) { answer(n); return; }
      if (e.code === 'Space') { if (S.phase === 'reveal') onward(); else if (S.phase === 'listen') { S.queue = 0; playClue(); } }
      else if (e.code === 'Enter' && S.phase === 'reveal') onward();
      else if (e.code === 'ArrowRight' || e.code === 'KeyM') { if (S.phase === 'reveal') onward(); else moreBugs(); }
    },
    stop() { band.stop(); loud.off(); S = null; L = null; fits.clear(); },
    shareText: (s) => 'I got ' + s.score + ' points in Song Guesser on jurtu.com. Can you beat it?',
    // For tests: the songs, the band and the show that is on.
    debug: { SONGS, arrange, band, loud, show: () => S },
  });
})();
