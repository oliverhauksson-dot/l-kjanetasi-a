/* Jurtu City: starts the page. Loads the town, shows the start screen, saves, and runs the clock. */
import { Game } from './game.js?1';
import { Hud, h, bullet, MENU } from './hud.js?1';
import { Tools } from './tools.js?1';
import { Sound } from './sound.js?1';
import { icon } from './icons.js?1';
import { TOWNS } from './names.js?1';
const $ = (id) => document.getElementById(id), KEY = 'jurtucity.save.1', ask = new URLSearchParams(location.search), read = (k) => { try { const v = JSON.parse(localStorage.getItem(k)); return v && v.v === 1 ? v : null; } catch { return null; } }, write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
// What to open after the page is loaded again. Without storage the name of the window carries it
const GO = 'jurtucity.go', next = (v) => { try { sessionStorage.setItem(GO, v); } catch { window.name = GO + '=' + v; } }, asked = () => { let v = null; try { v = sessionStorage.getItem(GO); sessionStorage.removeItem(GO); } catch { /* no storage */ } if (!v && window.name.startsWith(GO + '=')) { v = window.name.slice(GO.length + 1); window.name = ''; } return v; };
const canvas = $('view'), ui = $('ui'), sound = new Sound(), step = (t, v) => { $('loadingText').textContent = t; $('loadingBar').style.width = Math.round(v * 100) + '%'; };
const sorry = (t) => { $('loading').classList.add('sorry'); $('loadingText').textContent = t; };
let game, hud, tools, behind = null, run = false, lesson = null, saveIn = 20, tickIn = 0, slot = KEY, covered = true;
async function open() {
  try { game = new Game(canvas, { level: ask.has('level') ? +ask.get('level') : undefined, check: ask.has('check') }); } catch (e) { sorry('This browser can’t show 3D here. Try another browser, or update this one.'); return; }
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); save(); sorry('The graphics chip gave up. Your town is saved. Load the page again to go on.'); $('loading').hidden = false; run = false; });
  try { await game.load((v) => step('Bringing in the buildings', .08 + v * .8)); } catch (e) { sorry('The game could not be loaded. Look at your internet and try again.'); if (window.oops && !/fetch|network|load failed|file /i.test(e.message)) window.oops(e.message); return; }
  step('Warming up', .9); await new Promise((r) => setTimeout(r, 30)); tools = new Tools(game, canvas, sound); hud = new Hud(ui, game, tools, sound); tools.hud = hud; window.addEventListener('resize', size); if (window.visualViewport) visualViewport.addEventListener('resize', size); hud.onHome = () => { save(); location.reload(); }; hud.onSave = save; hud.onTeach = () => { save(); next('teach'); location.reload(); }; await home();
}
// The land is there, but nobody has seen it yet: get everything ready, draw one picture, then take the loading screen away
async function ready(keep) { step('Warming up', .96); await game.view.warm([game.art.treeC, game.art.treeN]); game.last = performance.now(); game.frame(game.last); await new Promise((r) => setTimeout(r, 0)); $('loading').hidden = true; if (!keep) uncover(); run = true; game.last = performance.now(); requestAnimationFrame(frame); }
function uncover() { const c = $('cover'); if (!c || !covered) return; covered = false; c.classList.add('away'); setTimeout(() => c.remove(), 900); }
function size() { game.view.size(); tools.fresh = true; }
// ---- the start screen stands in front of the land
async function home() {
  const a = read(KEY), b = read(KEY + '.free'), lines = (n) => n.toLocaleString('en-US') + (n === 1 ? ' person' : ' people'), go = (n, s, f, x) => h('button', { type: 'button', cls: 'go' + (x || ''), 'data-first': x ? '' : null, on: { click: () => { sound.wake(); sound.play('place'); f(); } } }, h('b', {}, n), h('small', {}, s)); const letters = [['J', '#996633'], ['u', '#00933C'], ['r', '#FCCC0A', '#000'], ['t', '#00ADD0', '#000'], ['u', '#EE352E']];
  const fresh = () => { if (a) { sure('Start again?', 'Your town ' + (a.name || '') + ' will be gone.', 'Start a new town', () => play(null, {})); } else play(null, {}); }; const box = h('div', { id: 'home' }, h('div', { cls: 'sign title' }, h('h1', { 'aria-label': 'Jurtu City' }, letters.map(([l, c, i]) => h('i', { cls: 'bullet', style: '--c:' + c + ';--i:' + (i || '#fff'), 'aria-hidden': 'true' }, l)), h('span', { 'aria-hidden': 'true' }, 'City')), h('p', {}, 'Draw roads, paint homes and shops, and watch people move in.')), h('div', { cls: 'choices' }, a ? go('Go on with ' + (a.name || 'your town'), 'Day ' + a.day + ', ' + lines(a.b.reduce((s, q) => s + q[7], 0)), () => play(a, {}), ' main') : null, go(a ? 'New town' : 'Build your town', 'Start with $70,000 and an empty field', fresh, a ? '' : ' main'), go(b ? 'Go on in the sandbox' : 'Sandbox', b ? 'Day ' + b.day + ', everything is free' : 'Everything is open and free', () => play(b, { free: true }))), h('p', { cls: 'links' }, h('a', { href: '../' }, 'jurtu.com'), h('a', { href: 'city-guide.html' }, 'How it works')));
  behind = ask.has('empty') ? null : a; game.begin(behind, {}); // the town you had is the picture behind it
  game.view.want.far = 620; game.view.want.pitch = .5; game.speed = a ? 1 : 0; ui.append(box); document.body.className = 'home'; game.locked = true; await ready(!behind); const m = box.querySelector('.main'); if (m && matchMedia('(pointer: fine)').matches) m.focus({ preventScroll: true });
}
function sure(t, s, y, f) { hud.panel(t, h('h2', {}, t), h('p', { cls: 'lead' }, s), h('div', { cls: 'list' }, h('button', { type: 'button', cls: 'big bad', on: hud.tap(() => { hud.close(); f(); }) }, y), h('button', { type: 'button', cls: 'big', 'data-first': '', on: hud.tap(() => hud.close()) }, 'No, go back'))); }
// A town can only be started on a clean page, so another one than the one behind the start screen comes with a fresh start of the page
function play(s, o) {
  if (o.free && !s && !behind) { game.town.free = true; game.town.money = 1e6; started(s, o); return; }
  if (o.free || !s !== !behind) { next(o.free ? 'free' : s ? 'go' : 'new'); if (!s && !o.free) { try { localStorage.removeItem(KEY); } catch { /* no storage */ } } location.reload(); return; } started(s, o);
}
function started(s, o) {
  slot = o.teach ? '' : o.free ? KEY + '.free' : KEY; const b = $('home'); if (b) b.remove(); document.body.className = 'play'; game.locked = false; uncover(); hud.setName(s && s.name || TOWNS[Math.floor(Math.random() * TOWNS.length)]); hud.ready = true; hud.refreshBar(); hud.speed(1); const g = game.net.nodes.get(game.net.gate); Object.assign(game.view.want, s && s.cam || { x: g.x, z: g.z + 70, far: 400, yaw: 0, pitch: .72 }); tools.take(null); const T = game.on; T.mile = (e) => hud.mile(e); T.done = (e) => { const v = game.view; if (e.b && Math.hypot(e.b.x - v.aim.x, e.b.z - v.aim.z) < v.far * 1.2) sound.play('done', Math.max(.2, 1 - v.far / 1400)); }; T.bank = () => { sound.play('cash'); hud.say('You were out of money. The bank gives you $20,000. Build slower for a while.', { ms: 8000 }); }; if (window.countPlay) window.countPlay(); if (!s) { save(); teach(!!o.teach); } window.city = ask.has('check') ? { game, hud, tools, sound } : undefined;
}
async function teach(practice) { // practice: a town that is only for learning and is not kept
  const back = () => { lesson = null; if (practice) hud.panel('Practice', h('h2', {}, 'That was the practice'), h('p', { cls: 'lead' }, 'This town is not saved.'), h('div', { cls: 'list' }, h('button', { type: 'button', cls: 'big', 'data-first': '', on: hud.tap(() => { if (read(KEY)) next('go'); location.reload(); }) }, read(KEY) ? 'Back to my town' : 'Back to the start'), h('button', { type: 'button', cls: 'big', on: hud.tap(() => hud.close()) }, 'Stay here a bit'))); };
  try { const m = await import('./teach.js?1'); if (!practice && !m.wanted()) return; lesson = m.start({ game, hud, tools, practice }, back); } catch (e) { if (practice) back(); if (window.oops) window.oops('teach ' + e.message); }
}
// ---- saving
function save() { if (!game || !game.town || game.locked || !slot) return; const o = game.save(); o.name = hud.townName; if (!write(slot, o) && !save.told) { save.told = true; hud.say('This browser doesn’t let the game save. Your town is gone when you close the page.', { ms: 8000 }); } }
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); else if (game) game.last = performance.now(); }); addEventListener('pagehide', save);
// ---- the clock
let spin = 0; function frame(now) {
  if (!run) return; requestAnimationFrame(frame); if (covered) { game.last = now; return; } const dt = Math.min(.1, Math.max(0, (now - game.last) / 1000)); if (game.locked) { spin += dt; game.view.want.yaw = Math.sin(spin * .05) * .5 + .3; } else tools.frame(dt); if (lesson) lesson.frame(now); game.frame(now); if ((tickIn -= dt) < 0) { tickIn = .25; if (!game.locked) { hud.tick(); const v = game.view, n = game.traffic.cars.filter((c) => Math.hypot(c.x - v.aim.x, c.z - v.aim.z) < v.far * .6).length; sound.town(v.far, n, v.night || 0, game.town.people < 400 ? 1 : .4); } } if (!game.locked && (saveIn -= dt) < 0) { saveIn = 20; save(); }
}
// ---- keys
addEventListener('keydown', (e) => {
  if (!game || game.locked || !hud || e.target.matches && e.target.matches('input')) return; if (e.code === 'Escape') { if (!hud.modal.hidden) { if (!hud.fixed) hud.close(); } else if (!tools.back()) hud.menuPanel(); return; } if (!hud.modal.hidden || e.ctrlKey || e.metaKey || e.altKey) return; if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) hud.speed(game.speed ? 0 : hud.was || 1); return; } const n = e.code.match(/^Digit(\d)$/); if (n) { const m = MENU[(+n[1] + 9) % 10]; if (m && !hud.btn[m.id].hidden) { sound.wake(); sound.play('tap'); hud.pick(m.id); } return; } if (e.code === 'KeyU') { tools.undo(); return; } if (e.code === 'KeyM') { sound.wake(); sound.set(!sound.on); hud.say(sound.on ? 'Sound on' : 'Sound off', { ms: 1200 }); return; } if (/^(Key[WASDQERF]|Arrow|Equal|Minus|Numpad|Shift)/.test(e.code)) { if (/^Arrow/.test(e.code)) { if (document.activeElement && document.activeElement.matches('button')) document.activeElement.blur(); e.preventDefault(); } tools.keys.add(e.code); }
}); addEventListener('keyup', (e) => { if (tools) tools.keys.delete(e.code); });
// A new town or the sandbox, asked for on the start screen just before the page was loaded again
const was = asked(); if (was) { home = async function () { const free = was === 'free', s = was === 'new' || was === 'teach' ? null : read(free ? KEY + '.free' : KEY); game.begin(s, { free }); await ready(); started(s, { free, teach: was === 'teach' }); }; }   // eslint-disable-line no-func-assign
open(); void icon; void bullet;
