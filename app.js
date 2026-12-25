// Live-lit rooms, the Design studio: walking, time of day and lamps, picking and dragging things, and the panel with everything that can be done with them.
import { start } from './svetlo.js?v=18';
import { materials } from './materialy.js?v=2';
import { studio, scaled } from './studio.js?v=2';
import { handles, icon } from './vyber.js?v=2';
import { planPane } from './pudorys.js?v=1';
import { el, chip, seg, slider, pct, thingCard, doorCard, wallCard, shop, wallOf, keyOf, free as movable, canOpen } from './karta.js?v=2';
import { keeper, designPage, planOut, save } from './navrh.js?v=2';
import { calcPage, need } from './vypocet.js?v=1';
import { photo } from './snimek.js?v=1';

const $ = (id) => document.getElementById(id), Q = new URLSearchParams(location.search), APP = Q.has('app');
const say = (t, k) => { $('ltxt').textContent = t; $('bar').style.width = Math.round(k * 100) + '%'; };
const fail = (t) => { $('start').hidden = false; $('start').classList.add('err'); $('ltxt').textContent = t; throw new Error(t); };
const LIST = await fetch('data/seznam.json', { cache: 'no-cache' }).then((r) => r.json()), entry = LIST.find((r) => r.id === decodeURIComponent(location.hash.slice(1))) || LIST[0], id = entry.id;
const phone = Q.has('mobil') || (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900), touch = phone || matchMedia('(pointer: coarse)').matches, narrow = matchMedia('(max-width: 700px)');
addEventListener('hashchange', () => location.reload());
if (APP) document.body.classList.add('app'); // inside Scanity 3D: the app has its own header and choice of rooms
$('lname').textContent = entry.name; document.title = entry.name + ' | Design studio | Scanity';
if (!navigator.gpu) fail('Tento prohlížeč neumí WebGPU. Potřebuje iPhone s iOS 26 a novějším, Chrome na Androidu 12 a novějším, nebo aktuální Chrome či Edge na počítači.');
const store = keeper(id, APP); await store.open(); const scale = store.scale;
const canvas = document.createElement('canvas'); document.body.prepend(canvas);
const E = await start({ canvas, dir: `data/${id}/`, ver: entry.v ? '?v=' + entry.v : '', phone, say, fail, onFrame: frame, scale }).catch((e) => fail('Místnost se nepodařilo spustit: ' + e.message));
const { S: L, cam, movers, room } = E, FLOOR = room.floor, IN = room.inner, keys = {}, pad = { x: 0, y: 0 };
let S = null, M = null, H = null, F = null, plan = null, solid = null, sel = null, drag = null, brought = null, tab = 'mistnost', living = false; // S: the studio, M: materials, H: arrows and menus, F: the photo, plan: the floor plan; ready a moment after the room shows

// ---------- walking ----------
function look(p, t) { cam.splice(0, 3, p[0], p[2], -p[1]); const d = [t[0] - p[0], t[2] - p[2], -(t[1] - p[1])]; E.yaw = Math.atan2(-d[0], -d[2]); E.pitch = Math.atan2(d[1], Math.hypot(d[0], d[2])); }
const calm = matchMedia('(prefers-reduced-motion: reduce)'); let flight = null; const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
/** goes somewhere else within a moment; to: where to look */
function fly(p, to = null) { const d = to?.map((v, i) => v - p[i]); flight = { k: 0, a: [...cam], b: p, y0: E.yaw, y1: d ? E.yaw + angle(Math.atan2(-d[0], -d[2]) - E.yaw) : E.yaw, p0: E.pitch, p1: d ? Math.max(-1.3, Math.min(1.3, Math.atan2(d[1], Math.hypot(d[0], d[2])))) : E.pitch }; E.wake(); }
function frame(dt) {
  const on = (a, b) => (keys[a] || keys[b] ? 1 : 0), f = on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown') - pad.y, s = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft') + pad.x, v = (keys.ShiftLeft ? 3.2 : 1.6) * dt, sy = Math.sin(E.yaw), cy = Math.cos(E.yaw);
  if (f || s) { // walls and furniture push the walker away, so one slides along them and never sticks
    flight = null; let x = cam[0] + (-sy * f + cy * s) * v, z = cam[2] + (-cy * f - sy * s) * v; const was = E.space(cam[0], cam[2]);
    for (let i = 0; i < 4; i++) { const d = E.space(x, z); if (d >= 0.2) break; const h = 0.03, gx = E.space(x + h, z) - E.space(x - h, z), gz = E.space(x, z + h) - E.space(x, z - h), l = Math.hypot(gx, gz); if (l < 1e-4) break; const p = Math.min(0.2 - d, v + 0.01); x += gx / l * p; z += gz / l * p; }
    if (E.space(x, z) > 0.1 || E.space(x, z) >= was) { cam[0] = x; cam[2] = z; }
  }
  if (flight) { const q = flight; q.k = calm.matches ? 1 : Math.min(1, q.k + dt / 0.45); const k = q.k * q.k * (3 - 2 * q.k); for (let i = 0; i < 3; i++) cam[i] = q.a[i] + (q.b[i] - q.a[i]) * k; E.yaw = q.y0 + (q.y1 - q.y0) * k; E.pitch = q.p0 + (q.p1 - q.p0) * k; if (q.k >= 1) flight = null; }
  cam[1] += (on('KeyE') - on('KeyQ')) * dt; const lim = (i, a, b) => { cam[i] = Math.min(b, Math.max(a, cam[i])); }; lim(0, IN[0][0], IN[0][1]); lim(2, IN[2][0], IN[2][1]); lim(1, FLOOR + 0.4, IN[1][1] - 0.05);
  const by = drag?.h ? drag : brought; if (by?.h.more) by.go(); flow(dt); pace(dt); S?.tick(dt);
}
E.after = () => { H?.draw(); plan?.look(); F?.tick(); };
{
  const p = $('pad'), k = $('knob'), r = 44; let held = null;
  const to = (e) => { const b = p.getBoundingClientRect(); let x = (e.clientX - b.left - b.width / 2) / r, y = (e.clientY - b.top - b.height / 2) / r; const l = Math.max(1, Math.hypot(x, y)); pad.x = x / l; pad.y = y / l; k.style.translate = `${pad.x * r}px ${pad.y * r}px`; };
  p.addEventListener('pointerdown', (e) => { held = e.pointerId; p.setPointerCapture(held); to(e); }); p.addEventListener('pointermove', (e) => { if (e.pointerId === held) to(e); });
  const off = () => { held = null; pad.x = pad.y = 0; k.style.translate = '0 0'; }; p.addEventListener('pointerup', off); p.addEventListener('pointercancel', off); p.hidden = !matchMedia('(pointer: coarse)').matches && !Q.has('mobil');
}
addEventListener('keyup', (e) => { keys[e.code] = false; }); addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
addEventListener('keydown', (e) => {
  if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== 'range') return; const ctrl = e.ctrlKey || e.metaKey; if (ctrl && S && (e.code === 'KeyZ' || e.code === 'KeyY' || e.key.toLowerCase() === 'z' || e.key.toLowerCase() === 'y')) { e.preventDefault(); return e.key.toLowerCase() === 'y' || e.shiftKey ? S.redo() : S.undo(); } if (ctrl || e.altKey) return; if (F?.on && e.code === 'Escape') { if (F.phase === 'camera') go('mistnost'); else { F.back(); refresh(); } return; } if (F?.on && F.phase !== 'camera') return; keys[e.code] = true; if (S && e.code === 'KeyM' && !e.repeat) $('magnet').click(); if (!S || !sel) return;
  if (e.code === 'Escape') select(null); if (e.code === 'KeyO' && (sel.id || sel.door)) swingIt(); if (e.code === 'KeyR' && sel.id && movable(S, S.act(sel.id))) turn(e.shiftKey ? -1 : 1); if ((e.code === 'Delete' || e.code === 'Backspace') && sel.id) { S.remove(sel.id); select(null); }
});

// ---------- quality: the picture is as sharp as the device manages in time ----------
const LEVELS = { 'Automaticky': () => { E.auto = true; E.half = 2; E.max = phone ? 0.8 : 1; E.min = phone ? 0.42 : 0.5; }, 'Nejlepší obraz': () => { E.auto = false; E.half = phone ? 2 : 1; E.max = 1; E.scale = 1; }, 'Nejplynulejší': () => { E.auto = true; E.half = 2; E.max = phone ? 0.8 : 1; E.min = 0.35; E.scale = Math.min(E.scale, 0.5); } }; let level = 'Automaticky', shown = 0;
function quality(n) { level = n; LEVELS[n](); E.wake(); $('qual').replaceChildren(...Object.keys(LEVELS).map((t) => chip(t, t === n, () => quality(t)))); }
function camera(on) { E.camera = on ? 1 : 0; E.wake(); $('photo').replaceChildren(...[['Jako z fotoaparátu', true], ['Bez úprav', false]].map(([t, v]) => chip(t, v === on, () => camera(v)))); }
function pace(dt) {
  shown += dt; if (shown < 0.4) return; shown = 0; clear = null; const w = where(); if (w >= 0 && w !== here) { here = w; if (tab === 'upravit' && !sel) refresh(); } if (tab !== 'mistnost') return; const n = (v) => v.toFixed(1).replace('.', ',');
  $('fps').textContent = E.rest ? 'Obraz je hotový, grafika odpočívá.' : `${Math.round(E.fps)} snímků za sekundu. Obraz ${canvas.width} × ${canvas.height}, počítá se ${E.W} × ${E.H}.${E.gpu ? ` Grafika ${n(E.gpu)} ms.` : ''} Kreslím ${E.drawn} z ${E.pieces} částí.`;
}

// ---------- time of day: the sun moves from east to west, the sky changes colour, lamps come on in the dark; with them off the moon looks in ----------
const mix = (a, b, k) => a + (b - a) * k, ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mixV = (a, b, k) => a.map((v, i) => mix(v, b[i], k));
const MOON = 0.0042; // its strength beside the sun: a patch of light with the shape of the window, the rest of the room stays dark
let hour = null, lampMode = 'Automaticky', lampLevel = 1, playing = false; // hour null = the light of the photos
function goal() {
  if (hour === null) return { sky: 1, sun: 0, el: 28, az: 12, tint: [1, 1, 1], sunTint: [1, 0.85, 0.68], lamps: lampMode === 'Zhasnuto' ? 0 : lampLevel, stay: lampMode === 'Zhasnuto' ? 0 : lampLevel, level: lampLevel };
  const el_ = 50 * Math.sin((hour - 6) / 12 * Math.PI), day = ease(-7, 14, el_), low = ease(-8, 0, el_) * (1 - ease(4, 20, el_)), dusk = 0.05 * ease(-20, 0, el_) ** 2; // dusk: what is left of the light after sunset
  const lamps = lampMode === 'Zhasnuto' ? 0 : lampMode === 'Rozsvíceno' ? 1 : mix(1, E.day.lamps, ease(0.45, 0.85, day));
  const moon = E.moon && el_ < -9 && lamps * lampLevel < 0.02 ? ease(-9, -20, el_) : 0; // beside a lamp it would not be seen
  return { sky: mix(E.day.night, E.day.max, Math.max(day ** 1.6, dusk)), moon: moon > 0, sun: moon ? moon * MOON : ease(0, 9, el_), el: moon ? E.moon.el : Math.max(el_, 0.5), az: moon ? E.moon.az : (hour - 6) * 15, tint: mixV(mixV([0.42, 0.58, 1], [1, 1, 1], day), [1.15, 0.72, 0.52], low * 0.8), sunTint: moon ? [0.6, 0.82, 1.25] : mixV([1, 0.5, 0.2], [1, 0.88, 0.72], ease(3, 25, el_)), lamps: lamps * lampLevel, stay: lampMode === 'Zhasnuto' ? 0 : lampLevel, level: lampLevel };
}
function flow(dt) { if (!E.ready) return; // slides to the chosen light instead of jumping
  if (playing) { hour = (hour + dt * 0.8) % 24; if ($('hour')) { $('hour').value = hour; $('hourT').textContent = clock(hour); } }
  // the sun goes down before the moon comes out, and the other way round
  const g = goal(), k = 1 - Math.exp(-dt * 5); if (!!g.moon !== !!L.moon) { if (L.sun > 2e-4) { g.sun = 0; g.az = L.az; g.el = L.el; g.sunTint = L.sunTint; } else { L.moon = g.moon; L.az = g.az; L.el = g.el; L.sunTint = g.sunTint; } } let far = 0; const step = (a, b) => { const d = b - a; far = Math.max(far, Math.abs(d) / (Math.abs(b) + 0.05)); return Math.abs(d) < 1e-4 ? b : a + d * k; };
  for (const n of ['sky', 'sun', 'lamps', 'stay', 'level', 'el', 'az']) L[n] = step(L[n], g[n]); for (const n of ['tint', 'sunTint']) L[n] = L[n].map((v, i) => step(v, g[n][i])); if (far > 0.01) E.change(8);
}
const clock = (h) => String(Math.floor(h)).padStart(2, '0') + ':' + String(Math.floor(h % 1 * 4) * 15).padStart(2, '0');
function lights() {
  const at = (t, h) => chip(t, h === null ? hour === null : hour !== null && Math.abs(hour - h) < 0.13, () => { hour = h; playing = false; lights(); });
  $('time').replaceChildren(at('Jako na fotkách', null), at('Ráno', 8), at('Poledne', 12.5), at('Západ slunce', 17.25), at('Noc', 23), chip(playing ? 'Zastavit' : 'Přehrát den', playing, () => { playing = !playing; hour ??= 7; lights(); }));
  $('timeS').replaceChildren(slider('Hodina', hour ?? 12, 0, 23.75, 0.25, (v) => { hour = v; playing = false; [...$('time').children].forEach((b) => b.setAttribute('aria-pressed', false)); }, clock, 'hour'));
  $('lamp').replaceChildren(...['Automaticky', 'Rozsvíceno', 'Zhasnuto'].map((t) => chip(t, t === lampMode, () => { lampMode = t; S?.lightsOut(); lights(); })));
  $('lampS').replaceChildren(slider('Síla svítidel', lampLevel, 0.1, 3, 0.05, (v) => { lampLevel = v; }, pct), slider('Jas obrazu', L.exp, 0.3, 3, 0.02, (v) => { L.exp = v; E.wake(); }, pct));
}
function views(i = 0) { flight = null; look(room.views[i][1], room.views[i][2]); $('views').replaceChildren(...room.views.map((v, n) => chip(v[0], n === i, () => views(n)))); }

// ---------- the panel ----------
const TABS = [['mistnost', 'Místnost', 'room'], ['upravit', 'Upravit', 'edit'], ['pudorys', 'Půdorys', 'plan'], ['katalog', 'Katalog', 'shop'], ['vypocet', 'Výpočet', 'calc'], ['navrh', 'Návrh', 'save']], sheet = () => narrow.matches;
const fold = (c) => { $('panel').classList.toggle('closed', c); $('fold').setAttribute('aria-expanded', !c); clear = null; F?.fit(); }, folded = () => $('panel').classList.contains('closed');
const planning = () => !!plan && !plan.root.hidden;
/** shows a page of the panel; quiet: without opening it when it is folded away; beside: the floor plan stays open */
function go(t, quiet = false, beside = false) {
  if (F) { if (t === 'snimek') { select(null); H.hide(true); } else if (F.on) { F.leave(); H.hide(false); } $('snap').setAttribute('aria-pressed', t === 'snimek'); } const same = t === tab, draws = t === 'pudorys' || (beside && planning()); if (same && sheet() && !quiet && !folded() && t !== 'pudorys') return fold(true); tab = t; $('t-snimek').hidden = t !== 'snimek'; for (const [k] of TABS) { $('t-' + k).hidden = k !== t; $('tab-' + k).setAttribute('aria-selected', k === t); } plan?.show(draws); clear = null; document.body.classList.toggle('planning', draws); H?.hide(sheet() && draws); if (!quiet || !sheet()) fold(sheet() && t === 'pudorys'); if (!same) $('panelBody').scrollTop = 0; if (t === 'snimek') { F?.enter(); F?.fit(); } refresh();
}
$('tabs').append(...TABS.map(([k, t, i]) => { const b = el('button', 'tab'); b.type = 'button'; b.id = 'tab-' + k; b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', 't-' + k); b.innerHTML = icon(i, 20) + '<span></span>'; b.lastChild.textContent = t; b.onclick = () => go(k); return b; }));
$('fold').onclick = () => fold(!folded());
let clear = null; const rect = () => (clear ??= (() => { const p = $('panel').getBoundingClientRect(), q = plan && !plan.root.hidden ? plan.root.getBoundingClientRect() : null; return sheet() ? [0, 54, innerWidth, p.top] : [folded() ? 0 : p.right, 56, q ? q.left : innerWidth, innerHeight]; })()); addEventListener('resize', () => { clear = null; F?.fit(); });
let toastT = 0; function toast(t, bad = false) { const e = $('toast'); e.textContent = t; e.hidden = !t; e.classList.toggle('bad', !!bad); clearTimeout(toastT); toastT = setTimeout(() => { e.hidden = true; }, 2200 + t.length * 45); }
// which room of a flat one stands in
const PLAN = room.rooms && { ...room.rooms, map: Uint8Array.from(atob(room.rooms.map), (c) => c.charCodeAt(0)) }; let here = 0;
function where(x = cam[0], z = cam[2]) { const l = S?.layout(); if (l) return l.at(x, z)?.i ?? -1; if (!PLAN) return -1; const i = Math.floor((x - PLAN.at[0]) / PLAN.step), j = Math.floor((-z - PLAN.at[1]) / PLAN.step); return i < 0 || j < 0 || i >= PLAN.n[0] || j >= PLAN.n[1] ? -1 : PLAN.map[i + PLAN.n[0] * j] - 1; }

// ---------- what is picked ----------
const C = { E, get S() { return S; }, get M() { return M; }, id, name: entry.name, scale, store, part: 'barva', piece: null, all: undefined, shop: 'base', say: toast, select, refresh, face, here: () => Math.max(0, here), touch, place, carry, photo: () => go('snimek'), load, need: (x) => need(C, x), calc: () => go('vypocet'), live(live, f) { living = true; f(); living = false; if (!live) chrome(); } };
let due = 0; function refresh() { if (!due) due = requestAnimationFrame(() => { due = 0; render(); }); }
function chrome() { // everything round the open page that follows the design
  const [u, r] = S.can(); $('undo').disabled = !u; $('redo').disabled = !r; $('was').disabled = !S.changed(); if (!S.peeking()) store.keep(S.changed() ? S.D() : null, scale); plan?.draw();
}
let shape = '{}'; function changed() { if (living) return; chrome(); const p = JSON.stringify(S.D().plan); if (p !== shape) { shape = p; if (S.layout() && where() < 0) { const m = S.layout().rooms.map((r) => { const q = r.poly.reduce((a, c) => [a[0] + c[0] / r.poly.length, a[1] + c[1] / r.poly.length], [0, 0]); return [Math.hypot(q[0] - cam[0], q[1] - cam[2]), q]; }).sort((a, b) => a[0] - b[0])[0][1]; fly([m[0], FLOOR + 1.55, m[1]]); } } // a wall has gone over the place where one stood
  if (sel?.id && !S.act(sel.id)) return select(null); if (sel?.zone && !S.D().zones[sel.zone]) return select({ ...sel, zone: null }); marks(); refresh(); }
const marks = () => { const d = sel?.door && S.doors.find((q) => q.id === sel.door), t = sel?.id && S.act(sel.id); E.mark(d ? (S.act(sel.door) ? [S.act(sel.door)] : d.things) : t ? [t] : []); };
function select(x, stay = false) { // stay: the page of the panel does not change
  const other = !x || !sel || x.id !== sel.id || x.door !== sel.door || x.key !== sel.key; if (other) { C.piece = null; C.all = undefined; const lamp = S && x?.id && S.lamp(S.act(x.id)); if (lamp) C.part = 'svetlo'; else if (C.part === 'svetlo') C.part = 'barva'; } sel = x; if (!S) return; marks(); plan?.pick(x?.id ?? null); buttons(); if (x && !stay) { if (tab !== 'upravit') go('upravit', !planning(), true); else if (!sheet()) fold(false); } if (other) $('panelBody').scrollTop = 0; refresh();
}
function buttons() { // the menu beside what is picked
  const x = sel, page = (part) => () => { C.part = part; if (tab !== 'upravit') go('upravit', false, true); else fold(false); refresh(); bring(); }; if (!x) return H.pick(null);
  if (x.door) { const d = S.doors.find((q) => q.id === x.door), t = d.things[0]; return H.pick({ at: [d.at[0] + t.x, d.y0 + 1.1, d.at[1] + t.z] }, [{ icon: 'open', text: S.isOpen(x.door) ? 'Zavřít' : 'Otevřít', run: swingIt }, { icon: 'paint', text: 'Přebarvit', run: page('barva') }]); }
  if (x.id) { const t = S.act(x.id); if (!t) return H.pick(null); const f = S.size(t), axes = movable(S, t), l = [], lamp = S.lamp(t); if (lamp) l.push({ icon: 'bulb', text: lamp.now ? 'Zhasnout' : 'Rozsvítit', run: switchIt }); if (canOpen(S, t)) l.push({ icon: 'open', text: S.isOpen(x.id) ? 'Zavřít' : 'Otevřít', run: swingIt }); if (S.parts(t).length) l.push({ icon: 'paint', text: 'Přebarvit', run: page('barva') }); if (S.options(t).length) l.push({ icon: 'swap', text: 'Vyměnit', run: page('vymena') }); if (axes && Math.max(f.w, f.d, f.h) > 0.3) l.push({ icon: 'size', text: 'Rozměry', run: page('rozmery') }); if (axes) l.push({ icon: 'del', text: 'Odstranit', danger: true, run: () => { S.remove(x.id); select(null); } }); return H.pick({ id: x.id, axes }, l); }
  const l = [{ icon: 'paint', text: x.wall ? 'Barva a obklad' : 'Přebarvit', run: page('barva') }]; if (x.wall && !x.zone && S.behind(S.wallOf(x.wall.r, x.wall.w)) && !S.zonesOf(x.wall.r, x.wall.w).some((z) => z.z.kind === 'linka')) l.push({ icon: 'split', text: 'Obklad za linku', run: () => { const r = S.addZone(x.wall.r, x.wall.w, 'linka'); if (r.id) select({ ...x, zone: r.id }); } }); H.pick(x.zone ? { zone: x.zone } : x.p ? { at: x.p } : null, l);
}
function switchIt() { const a = S.lamp(S.act(sel.id)); if (!a) return; S.light(a.id, { on: !a.now }); buttons(); refresh(); }
function swingIt() { const k = sel.door ?? sel.id; S.open(k, null, S.isOpen(k) ? 0 : 1); buttons(); refresh(); }
/** the picked thing is brought to where nothing covers it */
function bring() { if (!sheet() || !sel) return; requestAnimationFrame(() => { clear = null; const t = sel.id && S.act(sel.id), p = t ? [0, 1, 2].map((k) => (t.min[k] + t.max[k]) / 2) : sel.p, c = p && E.screen(p); if (!c) return; const [x0, y0, x1, y1] = rect(), f = innerHeight / 2 / E.tan, a = (v, m) => Math.atan((v - m) / f); if (c[1] < y1 - 50 && c[1] > y0 + 40 && c[0] > 30 && c[0] < innerWidth - 30) return; const q = [...cam]; flight = { k: 0, a: q, b: q, y0: E.yaw, y1: E.yaw - a(c[0], innerWidth / 2) + a((x0 + x1) / 2, innerWidth / 2), p0: E.pitch, p1: Math.max(-1.4, Math.min(1.4, E.pitch - a(c[1], innerHeight / 2) + a((y0 + y1) / 2, innerHeight / 2))) }; }); }
/** a look at a thing, from the room it stands in */
function face(t) {
  const c = [0, 1, 2].map((k) => (t.min[k] + t.max[k]) / 2), s = E.screen(c), [x0, y0, x1, y1] = rect(), R = S.layout()?.at(c[0], c[2]) ?? null; if (s && s[0] > x0 + 40 && s[0] < x1 - 40 && s[1] > y0 + 30 && s[1] < y1 - 30 && (!R || R.i === here)) return; const f = S.frame(t), big = Math.hypot(t.max[0] - t.min[0], t.max[1] - t.min[1], t.max[2] - t.min[2]); let best = null, most = -9;
  for (let a = 0; a < 16; a++) for (const d of [0.9, 1.3, 1.7, 2.2, 2.8]) { const u = [Math.cos(a * 0.3927), Math.sin(a * 0.3927)], x = c[0] + u[0] * d, z = c[2] + u[1] * d; if (E.space(x, z) < 0.24 || (R && S.layout().at(x, z) !== R)) continue; const v = (u[0] * f.n[0] + u[1] * f.n[1]) * 1.2 - Math.abs(d - Math.max(1.2, big * 1.25)); if (v > most) { most = v; best = [x, FLOOR + 1.55, z]; } } if (best) fly(best, c);
}

// ---------- touch and mouse: look around, pick, drag ----------
const covers = (t, x, y) => { const P = []; for (let i = 0; i < 8; i++) { const p = E.screen([0, 1, 2].map((k) => (i >> k & 1 ? t.max[k] : t.min[k]))); if (!p) return false; P.push(p); } const m = touch ? 14 : 5, X = P.map((p) => p[0]), Y = P.map((p) => p[1]); return x > Math.min(...X) - m && x < Math.max(...X) + m && y > Math.min(...Y) - m && y < Math.max(...Y) + m; };
const AIMS = ['wall', 'ceil', 'on']; // these go to the very place the pointer shows, the rest slides over the floor or along its wall
canvas.addEventListener('pointerdown', async (e) => {
  if (drag || (e.pointerType === 'mouse' && e.button > 0)) return; flight = null; canvas.setPointerCapture(e.pointerId); const d = drag = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, far: 0, mode: 'wait' };
  d.hit = await E.pick(d.x0, d.y0); d.mode = 'look'; const t = d.hit?.th, k = t && S && !F?.on && !t.shell && !t.door ? S.idOf(t) : null; if (k && !H.tape.on && (t.mv || (sel?.id === k && movable(S, t)))) { // furniture goes along with the finger, anything else once it has been picked
    const p = E.meet(cam, E.ray(d.x0, d.y0), (q) => q === t)?.p; if (p) { d.mode = 'move'; d.k = k; d.p = p; const f = S.frame(t); d.n = f.n; d.u = f.u; } }
  if (d.mode === 'look' && S && sel?.id && !H.tape.on && !F?.on) { const q = S.act(sel.id); if (q && movable(S, q) && AIMS.includes(S.way(q)) && covers(q, d.x0, d.y0)) { d.mode = 'move'; d.k = sel.id; } } // a plant has holes between its leaves and a lamp is small: what is picked can be taken a little beside it too
  if (d.up) click(d);
});
canvas.addEventListener('pointermove', (e) => {
  const d = drag; if (!d || e.pointerId !== d.id) return; const dx = e.clientX - d.x, dy = e.clientY - d.y, k = phone ? 0.0052 : 0.0032; d.far += Math.abs(dx) + Math.abs(dy); d.x = e.clientX; d.y = e.clientY;
  if (d.mode === 'look') { E.yaw += dx * k; E.pitch = Math.max(-1.45, Math.min(1.45, E.pitch + dy * k)); }
  if (d.mode === 'move' && d.far > 6) {
    if (!d.h) { if (sel?.id !== d.k) select({ id: d.k }); d.h = S.grab(d.k); H.hide(true); if (!d.h) { d.mode = 'look'; return; } H.lead(d.h); const s = E.screen(d.h.foot()); d.off = s ? [s[0] - d.x0, s[1] - d.y0] : [0, 0]; }
    const h = d.h; h.alt = e.altKey; h.reach = H.reach(h.foot()); if (AIMS.includes(h.way)) { d.go = () => h.aim(cam, E.ray(d.x + d.off[0], d.y + d.off[1])); d.go(); return; } let to = null; if (h.way === 'along') { const q = H.upright([d.p[0], d.p[2]], d.n, e.clientX, e.clientY); if (q) { const s = (q[0] - d.p[0]) * d.u[0] + (q[2] - d.p[2]) * d.u[1]; to = [d.u[0] * s, d.u[1] * s]; } } else { const q = H.level([d.p[0], Math.min(d.p[1], cam[1] - 0.45), d.p[2]], e.clientX, e.clientY); d.q0 ??= H.level([d.p[0], Math.min(d.p[1], cam[1] - 0.45), d.p[2]], d.x0, d.y0); if (q && d.q0) to = [q[0] - d.q0[0], q[1] - d.q0[1]]; } // what hangs goes along its wall, the rest over the floor
    if (to) { d.go = () => h.to(...to); d.go(); }
  }
});
const letGo = (d) => { if (d.h) { d.h.drop(); H.lead(null); H.hide(false); } };
canvas.addEventListener('pointerup', (e) => { const d = drag; if (!d || e.pointerId !== d.id) return; drag = null; letGo(d); d.up = true; if (d.mode !== 'wait') click(d); });
canvas.addEventListener('pointercancel', () => { const d = drag; drag = null; if (d) letGo(d); });
let clicked = { t: 0, k: null };
function click(d) {
  if (d.far > 8 || !S) return; if (F?.on) return F.click(d.x0, d.y0); const ray = E.ray(d.x0, d.y0); if (H.tape.on) { const q = E.meet(cam, ray, (t) => !t.blind); if (q) H.tape.tap(q.p); return; } if (!d.hit) return select(null); const t = d.hit.th, now = performance.now(), twice = (k) => { const y = clicked.k === k && now - clicked.t < 380; clicked = { t: y ? 0 : now, k }; return y; }; // two quick ones: open or close
  if (t.shell) { const q = E.meet(cam, ray, (x) => x.shell), s = S.surfaceOf(d.hit.draw.pal); if (!s) return select(null); const w = q && Math.abs(q.n[1]) < 0.5 ? S.wallAt(q.p) : null; return select({ key: s.key, p: q?.p, wall: w && { r: w.r, w: w.w, s: w.s, y: w.y }, zone: w ? S.zoneAt(q.p)?.id ?? null : null }); }
  if (t.door) { const k = t.door.id; if (twice(k)) { select({ door: k }); return swingIt(); } return select({ door: k }); }
  const k = S.idOf(t), p = E.meet(cam, ray, (x) => x === t)?.p, front = p ? S.frontAt(k, p, d.hit.draw) : null, part = String(t.info?.type ? d.hit.draw.part : d.hit.draw.pal0 ?? d.hit.draw.pal); const quick = twice(k + front); if (quick && S.lamp(t) && !canOpen(S, t)) { select({ id: k, front, part }); return switchIt(); } if (quick && canOpen(S, t)) { S.open(k, front ? [front] : null, S.isOpen(k, front ?? undefined) ? 0 : 1); select({ id: k, front, part }); return; } C.piece = null; select({ id: k, front, part });
}
function turn(way = 1) { const r = S.spin(sel.id, way * Math.PI / 12); if (r?.no) toast(r.no + (r.who?.filter?.(Boolean).length ? ` V cestě: ${r.who.filter(Boolean).join(', ')}.` : ''), true); }
/** a new piece in front of the one who looks */
function place(type) {
  const [x0, y0, x1, y1] = rect(), d = E.ray((x0 + x1) / 2, y0 + (y1 - y0) * 0.55), h = E.meet(cam, d, (t) => !t.blind && !t.gone, 9), l = Math.hypot(d[0], d[2]) || 1, k = h ? Math.max(0.5, h.t * l - 0.3) : 1.6; let x = cam[0] + d[0] / l * k, z = cam[2] + d[2] / l * k; if (S.layout() && !S.layout().at(x, z)) { x = cam[0] + d[0] / l * 0.6; z = cam[2] + d[2] / l * 0.6; }
  const q = S.once(() => S.add(type, { x, z, y: h?.p[1] })); if (sheet()) fold(true); C.part = 'rozmery'; select({ id: q }, true); const t = S.act(q); if (t) face(t); toast('Přidáno. Šipkami ho posuneš na místo.');
}
/** a piece dragged out of the catalogue with the mouse: it comes into the room as soon as the pointer leaves the panel and goes along with it */
function carry(type, e) {
  if (e.pointerType !== 'mouse' || e.button) return; const over = ['top', 'tap', 'table', 'ceil'].includes(S.K.ITEMS[type].at); let id_ = null, h = null, c = null, n = 0; const at = (q) => { const d = E.ray(q.clientX, q.clientY), m = E.meet(cam, d, (t) => !t.blind && !t.gone && (over ? S.idOf(t) !== id_ : t.shell || !!t.door), 12); /* furniture is looked through: what stands on the floor goes to the floor behind it */ return m ? [m.p[0] + m.n[0] * 0.02, m.p[2] + m.n[2] * 0.02, m.p[1]] : null; };
  const move = (q) => { if (!h) { if (Math.hypot(q.clientX - e.clientX, q.clientY - e.clientY) < 8 || q.clientX < $('panel').getBoundingClientRect().right + 10) return; const p = at(q); if (!p || !S.layout()?.at(p[0], p[1])) return; n = S.steps(); id_ = S.add(type, { x: p[0], z: p[1], y: p[2] }); select({ id: id_ }, true); h = S.grab(id_); H.hide(true); H.lead(h); c = S.middle(h.t); } h.alt = q.altKey; h.reach = H.reach(h.foot()); const p = at(q), go = AIMS.includes(h.way) ? () => h.aim(cam, E.ray(q.clientX, q.clientY)) : p && (() => h.to(p[0] - c[0], p[1] - c[1])); if (go) { brought = { h, go }; go(); } }, up = () => { brought = null; removeEventListener('pointermove', move); removeEventListener('pointerup', up); if (!h) return; h.drop(); S.merge(n); H.lead(null); H.hide(false); buttons(); };
  addEventListener('pointermove', move); addEventListener('pointerup', up);
}

// ---------- the pages ----------
function render() {
  if (!S) return; if (tab === 'katalog') { const b = $('t-katalog'); if (b.dataset.room !== String(here) || !b.childElementCount) { b.dataset.room = here; b.replaceChildren(); shop(C, b); } } if (tab === 'navrh') { const b = $('t-navrh'); b.replaceChildren(); designPage(C, b); } if (tab === 'snimek' && F) { const b = $('t-snimek'), y = $('panelBody').scrollTop; b.replaceChildren(); F.page(b); $('panelBody').scrollTop = y; if (sheet()) { clear = null; F.fit(); } } /* on a phone the sheet is as high as its page: the frame takes what is left */ if (tab === 'vypocet') { const b = $('t-vypocet'), y = $('panelBody').scrollTop, all = () => [...b.querySelectorAll('input, select')], k = all().indexOf(document.activeElement); b.replaceChildren(); calcPage(C, b); $('panelBody').scrollTop = y; if (k >= 0) all()[k]?.focus({ preventScroll: true }); } if (tab === 'pudorys') planSide(); if (tab !== 'upravit') return;
  const box = $('sel'), top = $('panelBody').scrollTop; box.replaceChildren(); let title; if (!sel) title = touch ? 'Klepni na stěnu, podlahu nebo vybavení' : 'Klikni na stěnu, podlahu nebo vybavení'; else title = sel.door ? doorCard(C, box, sel.door) : sel.id ? thingCard(C, box, sel) : wallCard(C, box, sel); $('selT').textContent = title; $('unsel').hidden = !sel;
  if (!sel) box.append(el('p', 'hint', touch ? 'Dvojité klepnutí na skříňku nebo dveře je otevře.' : 'Dvojklik na skříňku nebo dveře je otevře.')); const list = (q) => S.surfaces.filter((s) => !s.thing === !q && (s.at < 0 ? !PLAN : s.at === here)), names = S.layout()?.rooms.find((r) => r.i === here)?.name;
  $('lists').hidden = !!sel; $('where').hidden = !PLAN; if (PLAN) $('where').textContent = names ?? PLAN.names[here] ?? ''; $('surf').replaceChildren(...list(0).map((s) => chip(s.short, null, () => select({ key: s.key, wall: wallOf(S, s.key), zone: null })))); const t = list(1); $('thingsT').hidden = !t.length; $('things').replaceChildren(...t.map((s) => chip(s.short, null, () => { const q = [...S.things.values()].find((x) => !x.gone && !x.of && x.draws.some((d) => s.pals.includes(d.pal0 ?? d.pal))); if (!q) return; if (q.door) select({ door: q.door.id }); else select({ id: S.idOf(q), part: String(s.pals[0]) }); face(q); })));
  const open = [...S.things.values()].filter((q) => !q.gone && !q.of && !q.shell && S.room(q) === here && canOpen(S, q)).map((q) => S.idOf(q)), doors = S.doors.filter((d) => !d.things.every((q) => S.D().gone[q.id])).map((d) => d.id), all = (l, a, b) => { const on = l.some((k) => S.isOpen(k)); return l.length ? [chip(on ? b : a, null, () => { for (const k of l) S.open(k, null, on ? 0 : 1); refresh(); })] : []; }; $('doors').hidden = !open.length && !doors.length; $('doorsC').replaceChildren(...all(open, 'Otevřít skříňky', 'Zavřít skříňky'), ...all(doors, 'Otevřít dveře', 'Zavřít dveře')); $('panelBody').scrollTop = top;
}
function planSide() { // the rooms beside the plan
  const b = $('t-pudorys'), G = plan.shapes(), n = (v) => (Math.round(v * 1000) / 10).toString().replace('.', ','); b.replaceChildren(el('h2', '', 'Rozměry'), el('p', 'hint', 'Klikni v půdorysu na rozměr stěny a přepiš ho. Skříňky na míru se roztáhnou nebo zkrátí, spotřebiče si šířku nechají.')); const l = el('ul', 'rooms-l'); for (const r of G.rooms) { const li = el('li'), q = el('button'); q.type = 'button'; q.append(el('b', '', r.name), el('em', '', r.area.toFixed(1).replace('.', ',') + ' m²'), el('span', '', `výška ${n(r.height)} cm`)); q.onclick = () => { fly([r.mid[0], FLOOR + 1.55, r.mid[1]]); plan.editRoom(r.r.i); }; li.append(q); l.append(li); } b.append(l);
  const c = el('div', 'chips'); c.append(chip('Srovnat měřítko', null, plan.scale)); const o = el('div', 'chips'); for (const [k, t] of [['png', 'PNG'], ['svg', 'SVG'], ['dxf', 'DXF'], ['tisk', 'Tisk']]) o.append(chip(t, null, () => planOut(C, k))); const s1 = el('div', 'sub'), s2 = el('div', 'sub'); s1.append(el('h3', 'label', 'Všechny rozměry podle jedné naměřené stěny'), c); s2.append(el('h3', 'label', 'Uložit půdorys'), o); b.append(s1, s2);
}
/** everything k times larger than now: the room is read again in its new size, with all that has been changed in it */
async function rescale(k) { await store.keep(S.changed() ? scaled(S.D(), k) : null, Math.abs(scale * k - 1) < 1e-4 ? 1 : +(scale * k).toFixed(6), true); location.reload(); }
async function load(v) { const k = v.scale || 1; if (Math.abs(k - scale) > 1e-6) { await store.keep(v.D, k, true); return location.reload(); } select(null); S.load(v.D); toast('Varianta je otevřená.'); }
/** the light of the day in few words, for the page of the photo */
function hours(box) { box.append(slider('Denní doba', hour ?? 12, 0, 23.75, 0.25, (v) => { hour = v; playing = false; lights(); }, (v) => (hour === null ? 'jako na fotkách' : clock(v)))); const c = el('div', 'chips'); c.append(chip('Jako na fotkách', hour === null, () => { hour = null; playing = false; lights(); refresh(); }), ...['Automaticky', 'Rozsvíceno', 'Zhasnuto'].map((t) => chip(t, t === lampMode && !(t === 'Automaticky' && hour === null), () => { lampMode = t; S?.lightsOut(); lights(); refresh(); }))); box.append(c); }

// ---------- the start ----------
const PLACE = 'scanity-misto'; // going over to the other level one stays standing in the same place
if (entry.splat && !APP) { $('levelG').hidden = false; $('levels').replaceChildren(chip('Level 1 · Živé světlo', true, () => {}), chip('Level 2 · Gaussian', false, () => { sessionStorage.setItem(PLACE, JSON.stringify({ id, cam, yaw: E.yaw, pitch: E.pitch })); location.href = `gaussian.html${location.search}#${id}`; })); }
$('rooms').replaceChildren(...LIST.map((r) => chip(r.name, r.id === id, () => { if (r.id !== id) location.hash = r.id; })));
views(); try { const p = JSON.parse(sessionStorage.getItem(PLACE)); if (p?.id === id) { cam.splice(0, 3, ...p.cam); E.yaw = p.yaw; E.pitch = p.pitch; } } catch { /* nothing kept */ } sessionStorage.removeItem(PLACE);
lights(); quality(level); camera(true); go('mistnost'); fold(sheet()); E.run(); E.change(60); say('', 1); $('start').hidden = true; here = Math.max(0, where());
if (entry.credits) fetch(`data/${id}/zdroje.json`).then((r) => (r.ok ? r.json() : null)).then((d) => {
  if (!d?.zdroje?.length) return; $('credits').hidden = false;
  $('creditsL').replaceChildren(...d.zdroje.map((z) => { const l = el('li', '', `${z.title}: `), a = el('a', '', z.nazev); a.href = z.odkaz; a.target = '_blank'; a.rel = 'noopener'; l.append(a, `, ${z.autor}, ${z.licence}`); return l; }));
}).catch(() => {});
solid = await E.solid; await new Promise((r) => setTimeout(r, 30)); M = materials(E, (t) => toast(t, true)); S = studio(E, { solid, mats: M, onChange: changed });
for (const s of S.surfaces) Object.defineProperty(s, 'now', { get: () => S.D().paint[s.key]?.k ?? 'orig' });
H = handles(E, S, { touch: sheet() || phone, free: rect, onDone: () => { buttons(); refresh(); }, onTap: async (x, y) => click({ far: 0, x0: x, y0: y, hit: await E.pick(x, y) }) });
plan = planPane({ E, S, touch, say: toast, scale, rescale, onClose: () => go('upravit', true), goTo: (x, z) => fly([x, FLOOR + 1.55, z]), onPick: (k) => { const t = S.act(k); select({ id: k }); if (t && !sheet()) face(t); }, onWall: (r, w, m) => { const key = keyOf(S, r, w), q = S.wallOf(r, w); if (!key) return toast('Tahle stěna barvu změnit nemůže.', true); go('upravit'); select({ key, wall: { r, w }, zone: null, p: [m[0], FLOOR + 1.4, m[1]] }); const c = [m[0] - q.W.n[0] * 1.9, m[1] - q.W.n[1] * 1.9]; fly([c[0], FLOOR + 1.55, c[1]], [m[0], FLOOR + 1.3, m[1]]); } }); document.body.append(plan.root);
$('undo').onclick = () => S.undo(); $('redo').onclick = () => S.redo(); $('unsel').onclick = () => select(null); $('tape').onclick = () => { const on = !H.tape.on; H.tape.on = on; if (!on) H.tape.clear(); $('tape').setAttribute('aria-pressed', on); if (on) { select(null); toast(touch ? 'Klepni na dva body. Změří se vzdálenost mezi nimi.' : 'Klikni na dva body. Změří se vzdálenost mezi nimi.'); } E.wake(); }; $('snap').onclick = () => go(tab === 'snimek' ? 'mistnost' : 'snimek');
F = photo({ E, C, free: rect, touch: touch || sheet(), phone, floor: () => S.layout()?.at(cam[0], cam[2])?.floor ?? FLOOR, top: () => S.layout()?.at(cam[0], cam[2])?.top ?? IN[1][1], aim: (x, y) => E.meet(cam, E.ray(x, y), (t) => !t.gone)?.p ?? null, go: (p, yaw, pitch) => { flight = { k: 0, a: [...cam], b: p, y0: E.yaw, y1: E.yaw + angle(yaw - E.yaw), p0: E.pitch, p1: pitch }; E.wake(); }, hours });
// ---------- the magnet: what moved things click to ----------
const MAGNET = 'scanity-magnet', CLICKS = [['floor', 'Na zem a plochy'], ['wall', 'Ke stěnám'], ['side', 'K sousedům'], ['turn', 'Otáčet po 15°']]; try { const v = JSON.parse(localStorage.getItem(MAGNET)); for (const k in S.snap) if (typeof v?.[k] === 'boolean') S.snap[k] = v[k]; } catch { /* no memory in this browser */ }
function magnet(what = {}) { Object.assign(S.snap, what); try { localStorage.setItem(MAGNET, JSON.stringify(S.snap)); } catch { /* the same */ } const on = S.snap.on; $('magnet').setAttribute('aria-pressed', on); const c = el('div', 'chips'); c.append(...CLICKS.map(([k, t]) => chip(t, S.snap[k], () => magnet({ [k]: !S.snap[k] })))); $('magnetG').replaceChildren(seg([[true, 'Zapnuté'], [false, 'Vypnuté']], on, (v) => magnet({ on: v }), 'Přichytávání'), ...(on ? [c, el('p', 'hint', touch ? 'Nové i posouvané věci si samy doléhají k tomu, co je blízko.' : 'Nové i posouvané věci si samy doléhají k tomu, co je blízko. S klávesou Alt se jednou posunou volně.')] : [])); }
$('magnet').onclick = () => { magnet({ on: !S.snap.on }); toast(S.snap.on ? 'Přichytávání je zapnuté.' : 'Přichytávání je vypnuté. Věci jdou posouvat volně.'); }; magnet();
{ const b = $('was'), off = () => { if (S.peeking()) { S.peek(false); toast(''); H.hide(false); } }; b.onpointerdown = (e) => { b.setPointerCapture(e.pointerId); if (!S.changed()) return; H.hide(true); S.peek(true); toast('Původní stav. Pusť a vrátíš se k návrhu.'); }; b.onpointerup = b.onpointercancel = off; b.onkeydown = (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat && !S.peeking()) S.peek(true); } }; b.onkeyup = b.onblur = off; b.oncontextmenu = (e) => e.preventDefault(); }
if (store.now?.D) { try { S.load(store.now.D, true); toast('Pokračuješ ve svém návrhu.'); } catch (e) { console.error('navrh', e); S.reset(); } } $('tools').hidden = false; chrome(); go(tab, true);
// what the tests and the app reach for
window.zive = { E, S, M, H, F, C, plan, SURF: S.surfaces, MATS: M.MATS, movers, room, select, views, quality, camera, go, fold, get sel() { return sel; }, get tab() { return tab; }, turn, set(h, m) { hour = h; if (m) lampMode = m; lights(); },
  async apply(s, key) { S.paint(s.key, key === 'orig' ? null : { k: key, ...(s.own && { own: s.own }) }); const p = M.MATS[key]?.p; if (p) await E.paint(p, new Set([p])).catch(() => {}); }, put(m, x, z) { if (solid?.move(m, x, z, 7)) { E.place(); E.change(24); } } };
