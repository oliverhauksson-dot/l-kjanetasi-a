# Útlendingaleikurinn's question bank

Over 10,000 niche questions, built from [Wikidata](https://www.wikidata.org) (free to use, CC0). The hand-written
questions are in `../questions.js`. A game of 5, 7 or 10 questions has almost only everyday hand-written ones ("Name a
farm animal"), plus one for fans, and none from here: these niche questions ("Name a Prime Minister of Latvia") were
too hard for most players. They come in for a longer game, or when `EASY_SHARE` in `../game.js` is lowered.

- `index.json`: how many questions each kind has, file by file: `{"v":1,"cats":{"band":[100,100,...]}}`.
- `<kind>-<n>.json`: up to 100 questions, each `[question, topic, answers]`. The answers use the same text format as
  `questions.js` (tiers 1 to 4, `=` for other spellings). Question `k` of `band-3.json` has the id `wband3-k`.
- The game only downloads the files of the questions in its game, so the page stays small.

How a kind works: "Name a member of {band}", "Name a film directed by {director}", "Name a river in {country}"...
Each answer list is everything Wikidata has for that subject (only short lists are kept), and the rarity tier comes
from how well known each answer is (how many Wikipedias have a page about it): the best known 15% give 10 points,
the least known 30% give 100.

These files are made by a script, so don't edit them by hand: a fix would be lost at the next build. To fix or drop a
question, change the build (its scripts and notes are kept with the project, not in this repo) and build again.
