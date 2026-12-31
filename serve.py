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
import time
import webbrowser

PORT = 8000


TAG = re.compile(r"(\{%.*?%\}|\{\{.*?\}\})", re.S)
NOTE = re.compile(r"\{% comment %\}.*?\{% endcomment %\}", re.S)
TOP = os.path.dirname(os.path.abspath(__file__))
STARTED = str(int(time.time()))  # Stands for the time the site was published. It only makes a file's address new.

# What can stand after a | in a page, like {{ site.data.games | size }}.
FILTERS = {
    "size": len,
    "default": lambda text, other: other if text in (None, False, "") else text,
    "replace": lambda text, old, new: text.replace(str(old), str(new)),
    "remove_first": lambda text, old: text.replace(old, "", 1),
    "slice": lambda text, start, size=1: text[start:start + size],
    "append": lambda text, more: text + str(more),
    "split": lambda text, sign: text.split(sign),
    "downcase": str.lower,
    "jsonify": lambda thing: json.dumps(thing, ensure_ascii=False),
    "date": lambda _, how: STARTED if how == "%s" else datetime.date.today().strftime(how),
}


class Continue(Exception):
    """{% continue %}: on to the next one in the list."""


def cut(text, sign):
    """Cuts a text at every | (or comma), but not inside quotes."""
    return [m.strip() for m in re.findall(r"""((?:"[^"]*"|'[^']*'|[^"'%s])+)""" % sign, text)]


def named(name, scope):
    """What a name in a page stands for: "text", 4, g.id, include.skip, pair[0], site.data.es[list] ..."""
    if name[:1] in "\"'":
        return name[1:-1]
    if name in ("true", "false"):
        return name == "true"
    if name.isdigit():
        return int(name)
    thing = {**scope["set"], **scope}  # Names made with {% assign %} and {% capture %} count everywhere in the page.
    for part, inside in re.findall(r"([\w-]+)|\[([^\]]+)\]", name):
        part = part or named(inside, scope)
        if isinstance(thing, dict):
            thing = thing.get(part)
        else:
            thing = thing[part] if isinstance(thing, (list, tuple)) and isinstance(part, int) and part < len(thing) else None
    return thing


def value(what, scope):
    """The same, with the filters after it: g.name | default: "x"."""
    name, *filters = cut(what, "|")
    thing = named(name, scope)
    for filter in filters:
        filter, _, rest = filter.partition(":")
        if filter.strip() not in FILTERS:
            raise ValueError("serve.py does not know the filter " + filter + " yet. Teach it in FILTERS.")
        thing = FILTERS[filter.strip()](thing, *[named(n, scope) for n in cut(rest, ",")])
    return thing


def true(test, scope):
    for sign, holds in ((" contains ", lambda a, b: a is not None and b in a), ("==", lambda a, b: a == b)):
        if sign in test:
            left, right = test.split(sign)
            return holds(named(left.strip(), scope), named(right.strip(), scope))
    return named(test, scope) not in (None, False)


def parse(text):
    """Cuts a page into parts: a text, or [tag, what it says, the parts inside it, the parts after its {% else %}]."""
    top = ["", "", [], []]
    blocks, into = [top], top[2]
    for part in TAG.split(NOTE.sub("", text)):
        if part.startswith("{{"):
            into.append(["=", part[2:-2].strip(), [], []])
            continue
        if not part.startswith("{%"):
            into.append(part)
            continue
        tag, _, says = part[2:-2].strip().partition(" ")
        if tag == "else":
            into = blocks[-1][3]
        elif tag == "end" + blocks[-1][0]:
            blocks.pop()
            into = blocks[-1][3] or blocks[-1][2]
        else:
            block = [tag, says.strip(), [], []]
            into.append(block)
            if tag in ("if", "unless", "for", "capture"):
                blocks.append(block)
                into = block[2]
    if len(blocks) > 1:
        raise ValueError("{% " + blocks[-1][0] + " " + blocks[-1][1] + " %} has no end.")
    return top[2]


def fill(parts, scope, out):
    """Fills in the {{ ... }} and {% ... %} parts of a page, the small set of them this site uses, and adds the text to `out`."""
    for part in parts:
        if isinstance(part, str):
            out.append(part)
            continue
        tag, says, inside, other = part
        if tag == "=":
            thing = value(says, scope)
            out.append("" if thing is None else str(thing))
        elif tag == "include":
            name, _, args = says.partition(" ")
            with open(os.path.join(TOP, "_includes", name), encoding="utf-8") as f:
                given = {k: named(v, scope) for k, v in re.findall(r'(\w+)=("[^"]*"|[\w.]+)', args)}
                fill(parse(f.read()), dict(scope, include=given), out)  # An include can use another one.
        elif tag == "for":
            name, _, items = says.partition(" in ")
            items = named(items.strip(), scope) or []
            items = list(items.items()) if isinstance(items, dict) else items
            for i, item in enumerate(items):
                loop = {"index": i + 1, "first": i == 0, "last": i == len(items) - 1}
                try:
                    fill(inside, {**scope, name: item, "forloop": loop}, out)
                except Continue:
                    pass
        elif tag in ("if", "unless"):
            fill(inside if true(says, scope) == (tag == "if") else other, scope, out)
        elif tag == "assign":
            name, _, what = says.partition("=")
            scope["set"][name.strip()] = value(what, scope)
        elif tag == "capture":
            text = []
            fill(inside, scope, text)
            scope["set"][says] = "".join(text)
        elif tag == "continue":
            raise Continue
        else:
            raise ValueError("serve.py does not know {% " + tag + " %} yet. Teach it in fill().")
    return out


def front(text):
    """The lines between the --- lines at the top of a page (updated: 2026-12-27), and the page after them."""
    if not text.startswith("---\n"):
        return {}, text
    _, lines, text = text.split("---\n", 2)
    return dict(re.findall(r"^(\w+): *(.*)$", lines, re.M)), text


def site():
    """What the pages can ask about the site: the lists in _data/, and which pages and files there are."""
    data, pages, files = {}, [], []
    for folder, folders, names in os.walk(TOP):
        here = os.path.relpath(folder, TOP).replace(os.sep, "/")
        here = "/" if here == "." else "/" + here + "/"
        folders[:] = sorted(f for f in folders if f[0] not in "._" or here + f == "/_data")
        for name in sorted(names):
            path = os.path.join(folder, name)
            if here.startswith("/_data/"):
                into = data
                for part in here.split("/")[2:-1]:
                    into = into.setdefault(part, {})
                with open(path, encoding="utf-8") as f:
                    into[name.partition(".")[0]] = json.load(f)
                continue
            with open(path, "rb") as f:
                start = f.read(300).decode("utf-8", "ignore")
            if start.startswith("---\n"):
                pages.append({**front(start + "\n---\n")[0], "url": here + ("" if name == "index.html" else name)})
            else:
                files.append({"path": here + name, "basename": name.rpartition(".")[0]})
    return {"data": data, "pages": pages, "static_files": files}


def build(text, url):
    """Do what GitHub Pages does: drop the --- lines at the top and fill in the {% ... %} and {{ ... }} parts."""
    return "".join(fill(parse(front(text)[1]), {"site": site(), "page": {"url": url}, "set": {}}, []))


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
            url = "/" + os.path.relpath(path, TOP).replace(os.sep, "/")
            body = build(f.read(), re.sub(r"(^|/)index\.html$", r"\1", url)).replace("; upgrade-insecure-requests", "").encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", self.guess_type(path) + "; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)
        return None


os.chdir(TOP)
server = http.server.ThreadingHTTPServer(("localhost", PORT), Handler)
print(f"jurtu.com is running at http://localhost:{PORT}  (press Ctrl+C to stop)")
webbrowser.open(f"http://localhost:{PORT}")
try:
    server.serve_forever()
except KeyboardInterrupt:
    pass
