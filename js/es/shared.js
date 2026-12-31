---
---
/* What js/translate.js needs to know on every Spanish page. The --- lines at the top tell GitHub Pages to fill it in: which pages
   exist in Spanish (the folder es/), which games have a word list (the other files in this folder), and the words of the shared
   scripts (_data/es/scripts.json: change them there, not here). */
if (window.Lang && Lang.add) {
  Lang.pages = [{% for p in site.pages %}{% assign start = p.url | slice: 0, 4 %}{% if start == "/es/" %}'{{ p.url | remove_first: "/es/" }}', {% endif %}{% endfor %}];
  Lang.games = [{% for f in site.static_files %}{% if f.path contains "/js/es/" %}'{{ f.basename }}', {% endif %}{% endfor %}];
  Lang.add({{ site.data.es.scripts | jsonify }});
}
