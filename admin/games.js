---
---
/* The games' names for the admin page, filled in from _data/games.json when the site is published
   (the two --- lines at the very top ask GitHub Pages to do that). A new game shows up here by itself. */
window.ADMIN_GAMES = [{% for g in site.data.games %}["{{ g.id }}", "{{ g.name }}"], {% endfor %}];
