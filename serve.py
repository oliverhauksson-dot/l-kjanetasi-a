"""Preview the site on your computer: run `python3 serve.py`, then open http://localhost:8000

The shared top of every page lives in _includes/. GitHub Pages fills it in when it publishes
the site; this server does the same here, so the pages look the same on your computer.

The pages tell the browser to load everything over https (upgrade-insecure-requests).
Safari applies that to localhost too, so the games can't load. This server removes
that rule from the pages it sends, only here on your computer. The live site keeps it.
"""
import datetime
import http.server
import json
import os
import re
import webbrowser

PORT = 8000


TAG = re.compile(r"(\{%.*?%\}|\{\{.*?\}\})", re.S)
DATA = {}  # The one list of games, and the one of stories. The pages, the sitemap and sw.js are filled in from them.
for name in ("games", "stories"):
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "_data", name + ".json"), encoding="utf-8") as f:
        DATA[name] = json.load(f)


def value(name, scope):
    """What a name in a page stands for: "text", g.id, include.skip, site.data.games ..."""
    name = name.strip()
    if name[:1] in "\"'":
        return name[1:-1]
    scope = {**scope["set"], **scope}  # Names made with {% assign %} count everywhere in the page.
    for part in name.split("."):
        scope = scope.get(part) if isinstance(scope, dict) else None
    return scope


def true(test, scope):
    if "==" in test:
        left, right = test.split("==")
        return value(left, scope) == value(right, scope)
    if " contains " in test:
        items, item = test.split(" contains ")
        return value(item, scope) in (value(items, scope) or [])
    return value(test, scope) not in (None, False)


def skipped(scope):
    """For a part of the page that is left out: what it sets with {% assign %} must not count."""
    return dict(scope, set=dict(scope["set"]))


def render(parts, scope, stop=()):
    """Fill in the {{ ... }} and {% ... %} parts of a page, the small set of them this site uses.
    Stops at one of the `stop` tags (like endfor) and returns the text so far, the parts that are left, and the tag it stopped at."""
    out = []
    while parts:
        part = parts.pop(0)
        if part.startswith("{{"):
            name, _, filter = part[2:-2].partition("|")
            if filter.strip() == "size":
                out.append(str(len(value(name, scope))))
            elif not filter and value(name, scope) is not None:
                out.append(str(value(name, scope)))
            elif filter.strip() == "date: '%Y'":
                out.append(str(datetime.date.today().year))  # The year in the footer.
            elif filter:
                out.append(part)  # Like {{ site.time | date: '%s' }}: left as it is, it only makes a file's address new.
            continue
        if not part.startswith("{%"):
            out.append(part)
            continue
        tag, _, rest = part[2:-2].strip().partition(" ")
        if tag in stop:
            return "".join(out), parts, tag
        if tag == "include":
            name, _, args = rest.partition(" ")
            with open(os.path.join("_includes", name), encoding="utf-8") as f:
                inner = dict(scope, include=dict(re.findall(r'(\w+)="([^"]*)"', args)))
                out.append(render(TAG.split(f.read()), inner)[0])  # An include can use another one.
        elif tag == "for":
            name, _, items = rest.partition(" in ")
            items, body, text = value(items, scope) or [], None, ""
            for i, item in enumerate(items):
                loop = {"index": i + 1, "first": i == 0, "last": i == len(items) - 1}
                text, body, _ = render(list(parts), {**scope, name.strip(): item, "forloop": loop}, ("endfor",))
                out.append(text)
            parts = body if body is not None else render(parts, skipped(scope), ("endfor",))[1]
        elif tag in ("if", "unless"):
            wanted = true(rest, scope) == (tag == "if")
            text, parts, ended = render(parts, scope if wanted else skipped(scope), ("else", "end" + tag))
            if wanted:
                out.append(text)
            if ended == "else":
                text, parts, _ = render(parts, skipped(scope) if wanted else scope, ("end" + tag,))
                if not wanted:
                    out.append(text)
        elif tag == "assign":
            name, _, what = rest.partition("=")
            scope["set"][name.strip()] = value(what, scope)
        else:
            raise ValueError("serve.py does not know {% " + tag + " %} yet. Teach it in render().")
    return "".join(out), parts, ""


def build(text):
    """Do what GitHub Pages does: drop the --- lines at the top and fill in the {% ... %} and {{ ... }} parts."""
    if text.startswith("---\n"):
        text = text.split("---\n", 2)[2]
    return render(TAG.split(text), {"site": {"data": DATA}, "set": {}})[0]


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def send_head(self):
        path = self.translate_path(self.path)
        if os.path.isdir(path):
            if not self.path.split("?", 1)[0].endswith("/"):
                return super().send_head()  # Sends the browser to the same address with a / at the end.
            path = os.path.join(path, "index.html")
        if not os.path.isfile(path):
            return super().send_head()
        with open(path, "rb") as f:
            page = path.endswith(".html") or f.read(4) == b"---\n"  # A file that starts with --- has parts to fill in (sw.js, sitemap.xml, llms.txt).
        if not page:
            return super().send_head()
        with open(path, encoding="utf-8") as f:
            body = build(f.read()).replace("; upgrade-insecure-requests", "").encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", self.guess_type(path) + "; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)
        return None


os.chdir(os.path.dirname(os.path.abspath(__file__)))
server = http.server.ThreadingHTTPServer(("localhost", PORT), Handler)
print(f"jurtu.com is running at http://localhost:{PORT}  (press Ctrl+C to stop)")
webbrowser.open(f"http://localhost:{PORT}")
try:
    server.serve_forever()
except KeyboardInterrupt:
    pass
