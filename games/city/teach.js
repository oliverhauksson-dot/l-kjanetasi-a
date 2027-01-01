/* Jurtu City: Jurtu teaches the first steps, in the real town and with the real buttons. Nothing is locked. Every step looks at what
   stands in the town, so whoever does something early has done it, and whoever does it another way is fine too.
   Jurtu, the strip and the hand are the site's own (js/mascot.js, css/mascot.css). If they can't be loaded, the game goes on without. */
import { PLACE } from './town.js?1';
import { toRiver } from './land.js?1';
const GAME = 'city', root = new URL('../../', import.meta.url).href, me = document.querySelector('script[src*="main.js"]'), version = me && me.src.includes('?') ? me.src.slice(me.src.indexOf('?')) : '';
const saved = (k) => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch { return {}; } };
export const wanted = () => { const t = saved('arcade:mascot').taught; return !(Array.isArray(t) && t.includes(GAME)); };
const get = (tag, more) => new Promise((ok, no) => document.head.append(Object.assign(document.createElement(tag), more, { onload: ok, onerror: () => no(new Error('file ' + tag)) })));
let files; const load = () => files || (files = window.Jurtu ? Promise.resolve() : Promise.all([get('link', { rel: 'stylesheet', href: root + 'css/mascot.css' + version }), get('script', { src: root + 'js/mascot-art.js' + version }).then(() => get('script', { src: root + 'js/mascot.js' + version }))]).catch((e) => { files = null; throw e; }));
export function start({ game, hud, tools, practice }, done) {
  const touch = matchMedia('(pointer: coarse)').matches, { town, net, view } = game, $ = (q) => document.querySelector(q), tap = touch ? 'Tap' : 'Click'; let C = null, at = -1, praise = 0, over = 0, oops = 0, lookIn = 0, now = 0, asked = 0, P = null, dead = false, did = 0;
  const gate = net.nodes.get(net.gate), linked = (s) => town.groupOf(s.id) && town.groupOf(s.id) === town.groupOf(town.gateSeg()), mine = () => { let m = 0; for (const s of net.segs.values()) if (!s.lock && linked(s)) m += s.len; return m; }, base = mine();
  const cells = (...z) => { let n = 0; for (const s of net.segs.values()) if (s.zone) for (const v of s.zone) if (z.includes(v)) n++; return n; }, has = (...m) => { for (const b of town.B.values()) if (m.includes(b.model)) return true; return false; };
  const end = () => { let b = gate, d = 0; for (const s of net.segs.values()) if (!s.lock && linked(s)) for (const id of [s.a, s.b]) { const n = net.nodes.get(id), e = Math.hypot(n.x - gate.x, n.z - gate.z); if (e > d) { d = e; b = n; } } return b; };
  const bank = (n) => { for (let x = n.x; x < n.x + 800; x += 4) if (toRiver(x, n.z) < 40) return { x: Math.max(n.x + 40, x), z: n.z }; return null; };
  const homes = () => { let x = 0, z = 0, n = 0; for (const s of net.segs.values()) if (s.zone) for (let k = 0; k < s.zone.length; k += 3) if (s.zone[k] > 0 && s.zone[k] < 4) { const c = net.cell(s, k); x += c.x; z += c.z; n++; } return n ? { x: x / n, z: z / n } : null; };
  const strips = () => { const o = []; for (const s of net.segs.values()) if (s.cols > 3 && linked(s)) for (const side of [0, 1]) { const L = town.strip(s, side).filter(([q, k]) => !q.zone[k] && !q.used[k]); if (L.length < 14) continue; const c = net.cell(s, L[L.length >> 1][1]); o.push({ x: c.x, z: c.z, n: L.length }); } return o; };
  const side = (why) => { const L = strips(), h = homes(), far = (q) => (h ? Math.hypot(q.x - h.x, q.z - h.z) : 0), f = { home: (q) => q.n, factory: far, shop: (q) => -far(q) }[why]; return L.sort((a, b) => f(b) - f(a))[0]; };
  const place = (id) => { if (PLACE[id].river) return town.spots(id, view.aim.x, view.aim.z, 1)[0]; for (const s of net.segs.values()) if (!s.lock && linked(s)) for (let a = 20; a < s.len; a += 16) { const q = net.at(s, a); for (const k of [24, -24]) { const o = town.spot(id, q.x - q.dz * k, q.z + q.dx * k); if (o.ok) return o; } } return null; };
  // say: what Jurtu asks for. pick: the button, and the picture above it. ok: when it is done. show: where on the land
  const STEPS = [
    { say: 'Drag a road down from the highway.', pick: ['road', 'street'], ok: () => mine() > base + 40, show: () => [gate, { x: gate.x, z: gate.z + 112 }] },
    { say: 'Now drag one to the river.', pick: ['road', 'street'], ok: () => town.spots('pump', 0, 0, 1).length > 0, show: () => { const a = end(), b = bank(a); return b && [a, b]; }, also: () => [{ x: P[1].x + 75, z: P[1].z }] },
    { say: tap + ' beside a road to paint homes.', pick: ['home', 'z1'], ok: () => cells(1, 2, 3) > 15, show: () => [side('home')] },
    { say: 'Homes need power. Put a windmill by the road.', pick: ['power', 'windmill'], ok: () => has('windmill', 'coalplant'), show: () => [place('windmill')] },
    { say: 'They need water. Put a pump by the river.', pick: ['water', 'pump'], ok: () => has('pump', 'tankontower'), show: () => [place('pump')] },
    { say: 'Waste water goes back in, further down the river.', pick: ['water', 'drain'], ok: () => has('drain'), show: () => [place('drain')] },
    { say: 'People need work. Paint factories away from the homes.', pick: ['factory', 'z9'], ok: () => cells(9) > 11, show: () => [side('factory')] },
    { say: 'And shops, close to the homes.', pick: ['shop', 'z4'], ok: () => cells(4, 5, 6) > 7, show: () => [side('shop')] },
    { say: 'Now watch who moves in.', ok: () => town.people >= 10 || now - asked > 45000 }
  ];
  hud.quiet = true; load().then(begin, () => stop());
  function begin() { if (dead) return; C = window.Jurtu.teacher(STEPS.length); C.skip.onclick = (e) => { e.preventDefault(); stop(); }; $('#ui').append(C.show, C.strip); document.body.classList.add('teaching'); next(); }
  function next() { do at++; while (at < STEPS.length - 1 && STEPS[at].ok()); praise = 0; C.step(at); ask(); }
  function ask() { const s = STEPS[at]; asked = now; oops = 0; C.ask(s.say, ''); P = null; lookIn = now + 250; if (!s.pick) { hud.drop(); if (game.speed < 2) hud.speed(2); const h = homes(); if (h) Object.assign(view.want, { x: h.x, z: h.z, far: 330 }); return; } aim(); }
  function box() { const low = view.h < 480, slim = view.w < 760; return [C.strip.getBoundingClientRect().bottom + (low ? 14 : 30), slim && !low ? 40 : low ? 60 : 110, low ? 190 : slim ? 300 : 306, 40]; }   // what lies over the picture: top, right, bottom, left
  function aim() { // where the hand goes. It stays there as long as that place is good
    const s = STEPS[at]; if (P && s.pick) { const q = P[0]; if (s.pick[0] === 'road') return; if (PLACE[s.pick[1]]) { const o = town.spot(s.pick[1], q.x, q.z); if ((o.ok || o.why.startsWith('You need')) && Math.hypot(o.x - q.x, o.z - q.z) < 20) return; } else { const c = town.plot(q.x, q.z); if (c && !c[0].zone[c[1]] && !c[0].used[c[1]]) return; } }
    P = s.show && s.show(); if (P && P.some((q) => !q)) P = null; if (!P) return; const b = box(), up = view.w < view.h * .8 && at > 0, all = [...P, ...(s.also ? s.also() : at > 2 ? [gate, end()] : [])], out = (q) => { const [x, y] = view.screen(q.x, Math.max(0, view.land.y(q.x, q.z)), q.z); return x < b[3] || x > view.w - b[1] || y < b[0] || y > view.h - b[2]; }; if (up || all.some(out)) view.fit(all, b, up ? -Math.PI / 2 : 0);
  }
  function well() { C.well(); praise = now + 1150; did++; if (at === STEPS.length - 1) { over = now + 9000; praise = 0; setTimeout(() => { if (C && !dead) { C.strip.classList.remove('well'); C.tell('Your town! The rings show what it wants next.', 'cheer', 1600); } }, 1300); } }
  const was = tools.on.road; tools.on.road = (plan, r) => { if (was) was(plan, r); if (C && !praise && at < 2 && r.made.length && !linked(r.made[0])) { C.oops('Start where the other road ends.'); oops = now + 2300; } };
  function frame(t) {
    now = t; if (!C || dead) return; const hide = !hud.modal.hidden; C.strip.hidden = C.show.hidden = hide; if (hide) return; if (over) { const b = $('#bar [data-id=home]').getBoundingClientRect(); C.arrow(t, { x: b.left + b.width / 2, y: b.top + 30, r: 30 }); if (t > over) stop(); return; } if (praise) { C.arrow(t); if (t > praise) next(); return; } if (oops) { C.arrow(t); if (t > oops) ask(); return; }
    const s = STEPS[at]; if (t > lookIn) { lookIn = t + 180; if (s.ok()) { well(); return; } if (!tools.P.size) aim(); } if (!s.pick) { C.arrow(t); return; }
    const [cat, item] = s.pick, b = hud.cat !== cat ? $('#bar [data-id=' + cat + ']') : hud.item !== item ? $('#opts [data-id=' + item + ']') : null; if (b) { C.hush(); const r = b.getBoundingClientRect(); if (r.left < 0 || r.right > view.w) b.scrollIntoView({ inline: 'center', block: 'nearest' }); C.arrow(t, { x: r.left + r.width / 2, y: r.top + 30, r: 26 }); return; } C.arrow(t); if (tools.P.size || !P) { C.hush(); return; }
    const q = P.map((o) => { const [x, y] = view.screen(o.x, Math.max(0, view.land.y(o.x, o.z)), o.z); return { x, y }; }); if (q.length > 1) C.hand(t, 'drag', q[0], q[1]); else C.hand(t, 'tap', q[0]);
  }
  function stop() { if (dead) return; dead = true; hud.quiet = false; tools.on.road = was; document.body.classList.remove('teaching'); if (C) { C.strip.remove(); C.show.remove(); if (window.Jurtu && (did || !practice)) window.Jurtu.learned(GAME); } C = null; done(); }
  return { frame, stop };
}
