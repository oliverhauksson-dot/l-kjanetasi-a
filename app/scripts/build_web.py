#!/usr/bin/env python3
"""Turns the website's own files into the files the jurtu.com iPhone app carries.

Xcode runs this every time the app is built (the "Build the site into the app" step of the
App target), so the app always holds the site as it is in this folder right now. To run it by hand:

    python3 app/scripts/build_web.py            # writes app/www
    python3 app/scripts/build_web.py --out DIR  # writes DIR (Xcode passes the app's own folder)

What it does, in this order:
 1. Reads the site the way GitHub Pages does: the pages that start with a --- line get their
    {% ... %} and {{ ... }} parts filled in (the small set of them this site uses, the same set as
    serve.py), everything else is copied as it is. _config.yml says what is not part of the site.
 2. Sets site.app, so the pages come out the way the app wants them (see _includes/head-top.html,
    _includes/head-end.html and the pages that say site.app), and adds the app's own files from app/web/.
 3. Leaves out what the app does not carry: the games in NOT_IN_APP below, the admin page, the
    offline worker and the files only search engines read. See LEFT_OUT below.
 4. Fixes the pages for the app: links to a folder (quiz/) point at its index.html, every page
    fills the whole screen, the cards and texts about the games in NOT_IN_APP are taken out, and
    the games in APP_NAMES get the names they have in the app.
 5. Checks the result: every link and file a page asks for must be there, and no page may load a
    script from another site. A problem stops the build with a line that says what and where.

It needs nothing but Python 3 (3.9 or newer, the one that comes with Xcode), no extra packages.
--site writes the plain website instead (steps 1 only), to compare with what GitHub Pages makes.
"""
import argparse
import json
import os
import posixpath
import re
import shutil
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.dirname(HERE)
SITE = os.path.dirname(APP)
MARK = ".jurtu-app-build"  # Written into the folder this script fills, so it only ever empties its own folders.

# The games the app does not carry (the id from _data/games.json, and the name the pages call it).
# To put one back, take its line out: nothing else in the app knows about it.
NOT_IN_APP = {
    "gp": "Apex GP",            # Oliver's choice for the first release.
    "muncher": "Maze Muncher",  # Held back until its maze is redrawn: it is too close to a well-known game's.
}
# Games that go by another name in the app. The website's names are another company's trademarks,
# and Apple turns such names down (App Store Review Guidelines 4.1 and 5.2.1). Only what is shown
# changes: the game's id, its page's address and its leaderboard stay the same.
APP_NAMES = {
    "pong": ("Pong", "Paddle Duel"),
    "breakout": ("Breakout", "Brick Breaker"),
}

# Not in the app (paths from the top of the site; a name ending in / is a folder).
LEFT_OUT = [
    "admin/",                 # The admin page is for the website's owner, in a browser.
    "sw.js",                  # The offline worker: the app's files are on the phone already.
    "manifest.webmanifest",   # "Add to home screen" is for the website.
    "404.html", "CNAME", "ads.txt", "robots.txt", "sitemap.xml", "llms.txt", "og-image.jpg",
    "favicon.ico",
]
for _gid in NOT_IN_APP:
    LEFT_OUT += ["games/%s.html" % _gid, "js/games/%s.js" % _gid, "previews/%s.mp4" % _gid, "images/games/%s.jpg" % _gid]
LEFT_OUT_NAMES = re.compile(r"^(README\.md|[0-9a-f]{32}\.txt|\.DS_Store)$")  # Anywhere: notes for people, the IndexNow key.

# Sentences the game pages share that are about the website, and what the app says instead.
# In this order: the longer sentences first. A page with its own wording uses {% if site.app %}.
APP_WORDING = [
    ("It is free to play in your browser on a phone, tablet or computer, with no download and no account.",
     "It is free to play, and you need no account."),
    ("Free to play in your browser, with no download and no account.", "Free to play, and you need no account."),
    ("Free to play, with no download and no account.", "Free to play, and you need no account."),
    (" Works on phones, tablets and computers.", ""),
    ("in your browser", "on your device"),
]

TAG = re.compile(r"(\{%.*?%\}|\{\{.*?\}\})", re.S)


class Problem(Exception):
    pass


# ---------- 1. Filling in the pages, the way GitHub Pages (Jekyll) does ----------

def value(name, scope):
    """What a name in a page stands for: "text", g.id, include.skip, site.data.games ..."""
    name = name.strip()
    if name[:1] in "\"'":
        return name[1:-1]
    scope = dict(scope["set"], **scope)  # Names made with {% assign %} count everywhere in the page.
    for part in name.split("."):
        scope = scope.get(part) if isinstance(scope, dict) else None
    return scope


def true(test, scope):
    if "==" in test:
        left, right = test.split("==")
        return value(left, scope) == value(right, scope)
    return value(test, scope) not in (None, False)


def skipped(scope):
    """For a part of the page that is left out: what it sets with {% assign %} must not count."""
    return dict(scope, set=dict(scope["set"]))


def output(part, scope, where):
    """One {{ ... }}: a name, with at most one of the two filters the site uses."""
    name, _, flt = part[2:-2].partition("|")
    flt = flt.strip()
    val = value(name, scope)
    if not flt:
        return "" if val is None else str(val)
    if flt == "size":
        return str(len(val or ""))
    if re.match(r"^date:\s*(['\"])%s\1$", flt):
        return str(int(val))  # {{ site.time | date: '%s' }}: the time the site was built, in seconds.
    raise Problem("%s: build_web.py does not know the filter in %s yet. Teach it in output()." % (where, part))


def render(parts, scope, where, stop=()):
    """Fills in the {{ ... }} and {% ... %} parts. Stops at one of the `stop` tags (like endfor)
    and returns the text so far and the parts that are left."""
    out = []
    while parts:
        part = parts.pop(0)
        if part.startswith("{{"):
            out.append(output(part, scope, where))
            continue
        if not part.startswith("{%"):
            out.append(part)
            continue
        tag, _, rest = part[2:-2].strip().partition(" ")
        rest = rest.strip()
        if tag in stop:
            return "".join(out), parts
        if tag == "include":
            name, _, args = rest.partition(" ")
            given = {}
            for key, quoted, _, bare in re.findall(r"""(\w+)=(?:(["'])(.*?)\2|([\w.]+))""", args):
                given[key] = value(bare, scope) if bare else _
            with open(os.path.join(SITE, "_includes", name), encoding="utf-8") as f:
                inner = dict(scope, include=given)
                out.append(render(TAG.split(f.read()), inner, "_includes/" + name)[0])  # An include can use another one.
        elif tag == "for":
            name, _, items = rest.partition(" in ")
            items, body = value(items, scope) or [], None
            for i, item in enumerate(items):
                loop = {"index": i + 1, "index0": i, "first": i == 0, "last": i == len(items) - 1, "length": len(items)}
                text, body = render(list(parts), dict(scope, **{name.strip(): item, "forloop": loop}), where, ("endfor",))
                out.append(text)
            parts = body if body is not None else render(parts, skipped(scope), where, ("endfor",))[1]
        elif tag in ("if", "unless"):
            wanted = true(rest, scope) == (tag == "if")
            text, parts = render(parts, scope if wanted else skipped(scope), where, ("end" + tag,))
            if wanted:
                out.append(text)
        elif tag == "assign":
            name, _, what = rest.partition("=")
            scope["set"][name.strip()] = value(what, scope)
        else:
            raise Problem("%s: build_web.py does not know {%% %s %%} yet. Teach it in render() (and serve.py too)." % (where, tag))
    if stop:
        raise Problem("%s: a {%% %s %%} is missing." % (where, stop[0]))
    return "".join(out), parts


def has_front_matter(path):
    with open(path, "rb") as f:
        return f.read(4) in (b"---\n", b"---\r")


def fill_in(path, where, site):
    with open(path, encoding="utf-8") as f:
        text = f.read()
    text = re.sub(r"\A---\r?\n.*?^---[ \t]*\r?\n", "", text, count=1, flags=re.S | re.M)  # The --- lines at the top.
    return render(TAG.split(text), {"site": site, "set": {}}, where)[0]


def config_excludes():
    """The exclude: list of _config.yml (files GitHub Pages does not publish)."""
    names, inside = [], False
    with open(os.path.join(SITE, "_config.yml"), encoding="utf-8") as f:
        for line in f:
            if re.match(r"^exclude:\s*$", line):
                inside = True
            elif inside and re.match(r"^\s+-\s+\S", line):
                names.append(line.split("-", 1)[1].strip().strip("\"'").rstrip("/"))
            elif line.strip() and not line.lstrip().startswith("#"):
                inside = False
    return names


def site_files(excluded):
    """Every file of the website, as paths from the top of the site with / between the parts."""
    found = []
    for folder, dirs, files in os.walk(SITE):
        rel = os.path.relpath(folder, SITE).replace(os.sep, "/")
        rel = "" if rel == "." else rel + "/"
        dirs[:] = sorted(d for d in dirs if d[:1] not in "._" and d != "node_modules" and (rel + d) not in excluded)
        for name in sorted(files):
            if name[:1] in "._" or (rel + name) in excluded:
                continue
            found.append(rel + name)
    return found


# ---------- 4. Fixing the pages for the app ----------

def without_game(html, gid, name):
    """Takes the texts about a game the app does not carry out of a page. The rules, in this order:
    its card goes; a news entry (<h2> and its list) whose heading names the game goes; a list line
    that starts with the game goes; inside a sentence that lists several games only its name goes;
    any other list line that still names it goes; a link to its page that is still left becomes
    plain words."""
    link = r'<a href="[^"]*\b%s\.html[^"]*">\s*%s\s*</a>' % (gid, re.escape(name))
    any_ = r"(?:%s|%s)" % (link, re.escape(name))
    html = re.sub(r'[ \t]*<button class="card" data-game="%s"(?:(?!</button>).)*</button>[ \t]*\n?' % gid, "", html, flags=re.S)
    html = re.sub(r"[ \t]*<h2>[^<]*%s[^<]*</h2>\s*<ul>.*?</ul>[ \t]*\n?" % re.escape(name), "", html, flags=re.S)
    html = re.sub(r"[ \t]*<li>\s*(?:<b>\s*)?%s(?:(?!</li>).)*</li>[ \t]*\n?" % any_, "", html, flags=re.S)
    html = re.sub(r",\s*%s\s+and\s+" % any_, " and ", html)
    html = re.sub(r"%s,\s*" % any_, "", html)
    html = re.sub(r"(?:,|\s+and)\s+%s" % any_, "", html)
    html = re.sub(r"[ \t]*<li>(?:(?!</li>).)*%s(?:(?!</li>).)*</li>[ \t]*\n?" % re.escape(name), "", html, flags=re.S)
    html = re.sub(r'<a href="[^"]*\b%s\.html[^"]*">(.*?)</a>' % gid, r"\1", html, flags=re.S)
    return html


def renamed(html, page):
    """A page with the app's names for the games in APP_NAMES. A page of the quiz archive keeps the old
    name: there it is a fact about the game from the 1970s, not the name of ours. "Ping Pong" is
    another game and keeps its name."""
    if page.startswith("quiz/"):
        return html
    for old, new in APP_NAMES.values():
        # The page's own "short history" tells about the other company's game. Not in the app.
        html = re.sub(r"[ \t]*<h2>A short history of %s</h2>\s*<p>.*?</p>[ \t]*\n?" % re.escape(old), "", html, flags=re.S)
        html = re.sub(r"(?<![\w-])(?<!Ping )%s(?![\w-])" % re.escape(old), new, html)
        html = re.sub(r"(?<![\w-])(?<!PING )%s(?![\w-])" % re.escape(old.upper()), new.upper(), html)
        # "Brick Breaker is a brick breaker game. Bounce the ball ..." says the same thing twice.
        html = re.sub(r"%s is an? %s game\.\s+" % (re.escape(new), re.escape(new.lower())), "", html)
    return html


def local_target(link, page):
    """Where a link in a page points inside the site: (path from the top, the rest of the link),
    or None for a link that leaves the site (https:, mailto:, #top ...)."""
    if not link or link.startswith("#") or link.startswith("//") or re.match(r"^[a-zA-Z][a-zA-Z0-9+.-]*:", link):
        return None
    path, rest = re.match(r"^([^?#]*)(.*)$", link).groups()
    base = posixpath.dirname(page)
    full = posixpath.normpath(posixpath.join("/", base, path)).lstrip("/")
    if full == ".":
        full = ""
    if path.endswith("/") or path in ("", ".", ".."):
        full = full + "/" if full else ""
    return full, rest


def for_the_app(html, page, written):
    """A page as the app wants it."""
    for gid, name in NOT_IN_APP.items():
        html = without_game(html, gid, name)
    html = renamed(html, page)
    for website, app in APP_WORDING:
        html = html.replace(website, app)
    html = re.sub(r"[ \t]*<li>Works on phones, tablets and computers\.</li>[ \t]*\n?", "", html)  # The same, as a list line.
    html = html.replace("<li>Works on phones, tablets and computers. ", "<li>")
    # What a page tells search engines and link previews (description, keywords, the questions as data) is written
    # for the website: it talks about browsers and adding the site to the home screen. Nobody sees it in an app.
    html = re.sub(r'[ \t]*<script\b[^>]*type="application/ld\+json"[^>]*>.*?</script>\n?', "", html, flags=re.S)
    html = re.sub(r'[ \t]*<meta (?:name="(?:description|keywords|robots|twitter:[^"]*)"|property="og:[^"]*")[^>]*>\n?', "", html)
    html = re.sub(r'[ \t]*<link rel="canonical"[^>]*>\n?', "", html)
    # Every page fills the whole screen (the front page already says so); css/in-app.css keeps it clear of the clock.
    def cover(m):
        return m.group(0) if "viewport-fit" in m.group(0) else m.group(1) + ", viewport-fit=cover" + m.group(2)
    html = re.sub(r'(<meta name="viewport" content="[^"]*)(")', cover, html, count=1)

    # The app opens files, not folders: a link to quiz/ would show the front page. So it gets index.html.
    def folder_link(m):
        target = local_target(m.group(2), page)
        if not target or not target[0].endswith("/") or (target[0] + "index.html") not in written:
            return m.group(0)
        path = re.match(r"^[^?#]*", m.group(2)).group(0)
        return m.group(1) + path + "index.html" + target[1] + m.group(3)
    return re.sub(r'(<a\b[^>]*?\bhref=")([^"]*)(")', folder_link, html)


# ---------- 5. Checking the result ----------

def check(out, written):
    problems, warnings = [], []
    for page in sorted(written):
        if not page.endswith(".html"):
            continue
        with open(os.path.join(out, page), encoding="utf-8") as f:
            html = f.read()
        body = re.sub(r"<script\b[^>]*type=\"application/ld\+json\"[^>]*>.*?</script>", "", html, flags=re.S)
        body = re.sub(r"<!--.*?-->", "", body, flags=re.S)  # Notes for whoever reads the page's code.
        for kind, link in re.findall(r'<(a|link|script|img|source|video|audio|iframe)\b[^>]*?\b(?:href|src)="([^"]*)"', body):
            target = local_target(link, page)
            if target is None:
                if kind in ("script", "iframe") or (kind == "link" and "stylesheet" in link):
                    problems.append("%s loads %s from another site. The app must carry its own code." % (page, link))
                continue
            path = target[0]
            if path == "":
                continue  # The front page.
            if path.endswith("/"):
                problems.append("%s links to the folder %s. The app can only open files." % (page, link))
            elif path not in written:
                problems.append("%s asks for %s, which is not in the app." % (page, link))
        if re.search(r"<script\b(?![^>]*\bsrc=)(?![^>]*type=\"application/ld\+json\")", html):
            problems.append("%s has a script written straight into the page. The security rules block it." % page)
        for name in NOT_IN_APP.values():
            if name in body:
                warnings.append("%s still mentions %s. Teach without_game() in app/scripts/build_web.py the new wording." % (page, name))
        if not page.startswith("quiz/"):
            for old, new in APP_NAMES.values():
                if re.search(r"(?<![\w-])(?<!Ping )%s(?![\w-])" % re.escape(old), body):
                    warnings.append("%s still says %s. In the app that game is called %s: see renamed() in app/scripts/build_web.py." % (page, old, new))
    for name in ("index.html", "js/in-app.js", "css/in-app.css", "js/arcade.js"):
        if name not in written:
            problems.append("%s is missing from the app." % name)
    for path in written:
        for gid, name in NOT_IN_APP.items():
            if re.search(r"(^|/)%s\.(html|js|mp4|jpg)$" % gid, path):
                problems.append("%s is in the app, but %s is left out of it." % (path, name))
    return problems, warnings


# ---------- The build ----------

def empty(out):
    """Empties the folder to fill, but only a folder this script made (or one that is empty or new)."""
    if os.path.isdir(out) and os.listdir(out) and not os.path.exists(os.path.join(out, MARK)):
        raise Problem("%s is not empty and was not made by this script, so it is left alone. Pick another --out." % out)
    if os.path.isdir(out):
        shutil.rmtree(out)
    os.makedirs(out)
    with open(os.path.join(out, MARK), "w", encoding="utf-8") as f:
        f.write("Made by app/scripts/build_web.py. Do not edit: change the site's own files.\n")


def build(out, app, when):
    with open(os.path.join(SITE, "_data", "games.json"), encoding="utf-8") as f:
        games = json.load(f)  # The one list of games.
    if app:
        for gid, name in list(NOT_IN_APP.items()) + [(gid, names[0]) for gid, names in APP_NAMES.items()]:
            if not any(g["id"] == gid for g in games):
                raise Problem("_data/games.json has no game called %s. Is %s gone or renamed? See NOT_IN_APP and APP_NAMES in build_web.py." % (gid, name))
        games = [g for g in games if g["id"] not in NOT_IN_APP]
        games = [dict(g, name=APP_NAMES[g["id"]][1]) if g["id"] in APP_NAMES else g for g in games]
    site = {"data": {"games": games}, "time": when}
    if app:
        site["app"] = True

    left_out = set(p for p in LEFT_OUT if not p.endswith("/"))
    left_out_folders = tuple(p for p in LEFT_OUT if p.endswith("/"))
    files = site_files(set(config_excludes()))
    if app:
        files = [p for p in files if p not in left_out and not p.startswith(left_out_folders)
                 and not LEFT_OUT_NAMES.match(posixpath.basename(p))]

    empty(out)
    written, pages = set(), {}
    for path in files:
        src, dst = os.path.join(SITE, path), os.path.join(out, path)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        if has_front_matter(src):
            pages[path] = fill_in(src, path, site)
        else:
            shutil.copyfile(src, dst)
        written.add(path)
    if app:
        for name, to in (("in-app.js", "js/in-app.js"), ("in-app.css", "css/in-app.css")):
            os.makedirs(os.path.dirname(os.path.join(out, to)), exist_ok=True)
            shutil.copyfile(os.path.join(APP, "web", name), os.path.join(out, to))
            written.add(to)
        # The app's names for the games, for the scripts (js/arcade.js shows a game's name above it).
        with open(os.path.join(out, "js", "in-app.js"), "a", encoding="utf-8", newline="") as f:
            f.write("\n// Added by app/scripts/build_web.py from APP_NAMES.\nwindow.JURTU_NAMES = %s;\n"
                    % json.dumps(dict((gid, names[1]) for gid, names in sorted(APP_NAMES.items()))))
        # Pictures that have a game's name drawn on them: the app's own copies, from app/web/images.
        pictures = os.path.join(APP, "web", "images")
        for folder, _, names in os.walk(pictures):
            for name in sorted(names):
                if LEFT_OUT_NAMES.match(name):
                    continue
                to = "images/" + os.path.relpath(os.path.join(folder, name), pictures).replace(os.sep, "/")
                if to not in written:
                    raise Problem("app/web/%s has no picture of the website's to take the place of." % to)
                shutil.copyfile(os.path.join(folder, name), os.path.join(out, to))
    for path, text in pages.items():
        if app and path.endswith(".html"):
            text = for_the_app(text, path, written)
        with open(os.path.join(out, path), "w", encoding="utf-8", newline="") as f:
            f.write(text)
    return written


def main():
    ask = argparse.ArgumentParser(description="Builds the files of the jurtu.com iPhone app from the website's files.")
    ask.add_argument("--out", default=os.path.join(APP, "www"), help="the folder to fill (default: app/www)")
    ask.add_argument("--site", action="store_true", help="the plain website, as GitHub Pages makes it (to compare)")
    ask.add_argument("--time", type=int, default=int(time.time()), help="the build time in seconds (default: now)")
    args = ask.parse_args()
    out = os.path.abspath(args.out)
    if out == SITE or SITE.startswith(out + os.sep) or (out.startswith(SITE + os.sep) and not out.startswith(APP + os.sep)):
        raise Problem("--out must be a folder of its own, outside the site's files (app/www is fine).")
    written = build(out, not args.site, args.time)
    size = sum(os.path.getsize(os.path.join(out, p)) for p in written)
    print("%s: %d files, %.1f MB, in %s" % ("website" if args.site else "app", len(written), size / 1e6, out))
    if args.site:
        return 0
    problems, warnings = check(out, written)
    # Xcode shows lines that start with "warning:" and "error:" in its list of issues.
    for line in warnings:
        print("warning: " + line)
    for line in problems:
        print("error: " + line)
    return 1 if problems else 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Problem as e:
        print("error: %s" % e)
        sys.exit(1)
