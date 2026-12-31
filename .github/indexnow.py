"""Works out which pages of jurtu.com a change touched, for .github/workflows/indexnow.yml.

IndexNow is a free way to tell Bing (and the search engines that share with it) "these pages changed, come and
read them again", so new games and updates show up in Bing in hours, not weeks. Google does not use it.

Run as: python3 .github/indexnow.py <commit before> <commit after>
It prints the message to send. Only pages that are in the sitemap are ever listed.
The key is the name of the 32-letter .txt file at the top of the repository. It is not a password: the file is
public on purpose, and it proves to Bing that the list really comes from this site.
"""
import json
import os
import re
import subprocess
import sys

SITE = "https://jurtu.com/"
before, after = sys.argv[1], sys.argv[2]

key = next(f[:-4] for f in sorted(os.listdir(".")) if re.fullmatch(r"[0-9a-f]{32}\.txt", f))
with open("_data/games.json", encoding="utf-8") as f:
    games = [g["id"] for g in json.load(f)]
with open("_data/stories.json", encoding="utf-8") as f:
    stories = [s["id"] for s in json.load(f)]
with open("sitemap.xml", encoding="utf-8") as f:
    in_sitemap = set(re.findall(r"<loc>https://jurtu\.com/([^<{]*)</loc>", f.read()))
in_sitemap |= {"games/" + g + ".html" for g in games} | {"stories/" + s + ".html" for s in stories}
for folder, _, files in os.walk("es"):  # The Spanish pages: es/index.html is the page es/.
    in_sitemap |= {re.sub(r"(^|/)index\.html$", r"\1", folder.replace(os.sep, "/") + "/" + f) for f in files if f.endswith(".html")}


def pages(path):
    """The pages (as in the sitemap) that show a changed file."""
    if path in ("_data/games.json", "_includes/cards.html"):
        return ["", "games/", "es/"]  # The front pages and the list of all games show every game.
    if path == "_includes/home.html":
        return ["", "es/"]  # The front page, in both languages.
    if path.startswith("_data/es/"):
        return ["es/"]  # Its Spanish words.
    if path == "_data/stories.json":
        return ["stories/"]
    if path == "_includes/daily-box.html":
        return ["", "games/ladder.html", "es/"]  # The Daily Challenge box is on all three.
    if path == "js/ladder-days.js":
        return ["games/ladder.html"]
    game = re.fullmatch(r"js/games/([\w-]+)\.js", path)
    if game:
        return ["games/" + game[1] + ".html", "es/games/" + game[1] + ".html"]
    game = re.fullmatch(r"js/es/([\w-]+)\.js", path)  # The Spanish words of a game.
    if game:
        return ["es/games/" + game[1] + ".html", "es/" + game[1] + "/"]  # es/rivals/ has its words in js/es/ too.
    if path.startswith("utlendingaleikurinn/"):
        return ["utlendingaleikurinn/"]
    if path.endswith("index.html"):
        return [path[: -len("index.html")]]
    return [path] if path.endswith(".html") else []


changed = []
if before.strip("0"):  # All zeros means there is no "before" (a brand new branch): nothing to compare.
    diff = subprocess.run(["git", "diff", "--name-only", before, after], capture_output=True, text=True)
    changed = diff.stdout.splitlines() if diff.returncode == 0 else []

urls = sorted({SITE + p for path in changed for p in pages(path) if p in in_sitemap})
print(json.dumps({"host": "jurtu.com", "key": key, "keyLocation": SITE + key + ".txt", "urlList": urls}, indent=1))
