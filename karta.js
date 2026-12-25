// Design studio, the card of what is picked: what it is made of, what can stand in its place, how large it is and where it stands; and the catalogue.
import { icon } from './vyber.js?v=2';
import { picker, toHex } from './barvy.js?v=2';
import { sideName } from './pudorys.js?v=1';

export const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== '') e.textContent = text; return e; };
export const chip = (t, on, f) => { const b = el('button', 'chip', t); b.type = 'button'; if (on !== null) b.setAttribute('aria-pressed', on); b.onclick = f; return b; };
export const pct = (v) => Math.round(v * 100) + ' %';
/** f(value, done): done when the hand is off */
export function slider(t, v, a, b, st, f, show, ids) {
  const l = el('label', 'sl'), i = el('input'), o = el('output', '', show(v)); Object.assign(i, { type: 'range', min: a, max: b, step: st, value: v }); if (ids) { i.id = ids; o.id = ids + 'T'; }
  i.oninput = () => { o.textContent = show(+i.value); f(+i.value, false); }; i.onchange = () => f(+i.value, true); l.append(el('span', '', t), o, i); return l;
}
/** one of a few */
export function seg(list, now, f, label) { const g = el('div', 'seg'); g.setAttribute('role', 'group'); if (label) g.setAttribute('aria-label', label); for (const [k, t] of list) { const b = el('button', '', t); b.type = 'button'; b.setAttribute('aria-pressed', k === now); b.onclick = () => { [...g.children].forEach((q) => q.setAttribute('aria-pressed', q === b)); f(k); }; g.append(b); } return g; }
/** a number in centimetres that can be rewritten; f gets metres */
export function field(label, value, f) { const l = el('label', 'num'), i = el('input'), show = (v) => (Math.round(v * 1000) / 10).toString().replace('.', ','); Object.assign(i, { type: 'text', inputMode: 'decimal', value: show(value), autocomplete: 'off' }); i.onfocus = () => i.select(); i.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') i.blur(); if (e.key === 'Escape') { i.value = show(value); i.blur(); } }; i.onchange = () => { const v = parseFloat(i.value.replace(/\s/g, '').replace(',', '.')); if (!Number.isFinite(v) || v < 0) { i.value = show(value); return; } if (Math.abs(v / 100 - value) > 4e-4) f(v / 100); }; l.append(el('span', '', label), i, el('span', 'u', 'cm')); return l; }
const act = (k, text, f, on) => { const b = el('button', 'act'); b.type = 'button'; b.innerHTML = icon(k, 20) + '<span></span>'; b.lastChild.textContent = text; if (on !== undefined) b.setAttribute('aria-pressed', on); b.onclick = f; return b; }, group = (label, ...more) => { const g = el('div', 'sub'); if (label) g.append(el('h3', 'label', label)); g.append(...more.filter(Boolean)); return g; };

// ---------- materials ----------
const LAST = 'scanity-barvy', opened = new Map(); let last = []; try { last = JSON.parse(localStorage.getItem(LAST)) ?? []; } catch { /* no memory in this browser */ }
const keepColour = (h) => { last = [h, ...last.filter((x) => x !== h)].slice(0, 9); try { localStorage.setItem(LAST, JSON.stringify(last)); } catch { /* the same */ } };
export const hexOf = (c) => toHex(c.slice(0, 3).map((v) => 255 * Math.min(1, Math.max(0, v)) ** (1 / 2.2)));
/** choice of a material: s = what it is for, base = its first colour { col, rg }, spec = what is on it now; on(spec or null, live) */
export function chooser(M, { s, base, spec, on }) {
  const { MATS, GROUPS } = M, box = el('div', 'choose'), groups = M.kindOf(s), who = s.role ?? s.kind ?? (s.floor ? 'floor' : /strop/i.test(s.title) ? 'ceil' : 'wall'); let now = spec ?? { k: 'orig' }, tint = false;
  let tab = now.k === 'vlastni' ? 'own' : groups.includes(MATS[now.k]?.g) ? MATS[now.k].g : opened.get(who) ?? groups[0]; if (tab !== 'own' && !groups.includes(tab)) tab = groups[0];
  const about = () => ({ thing: s.thing, floor: s.floor, title: s.title, kind: s.kind, role: s.role, base: base.rg }), tell = (v, live) => { now = v; on(v.k === 'orig' && v.rg === undefined ? null : v, live); }, set = (v) => { tell(v, false); draw(); }, field_ = (hex, gloss, f) => picker({ hex, gloss: Math.min(0.96, Math.max(0.04, gloss)), last, on: (h, g, done) => { f(h, +(1 - g).toFixed(3), !done); if (done) keepColour(h); } });
  function draw() {
    box.replaceChildren(); const p = M.plan(now, about()), top = el('div', 'chips'); const to = (k) => { tab = k; tint = false; opened.set(who, k); draw(); }; top.append(...groups.map((g) => chip(GROUPS[g], g === tab, () => to(g)))); top.append(chip('Vlastní barva', tab === 'own', () => to('own'))); box.append(top);
    if (tab === 'own') { box.append(field_(now.k === 'vlastni' ? now.own : now.own ?? hexOf(p.m.col ?? base.col), 1 - p.rg, (h, rg, live) => tell({ k: 'vlastni', own: h, rg }, live))); if (now.k !== 'orig') { const c = el('div', 'chips'); c.append(chip('Vrátit původní', null, () => set({ k: 'orig' }))); box.append(c); } return; }
    const g = el('div', 'sw'), one = (k, t, css, under) => { const b = el('button'), i = el('i'); b.type = 'button'; b.setAttribute('aria-pressed', now.k === k); i.style.background = css; if (under) { i.style.backgroundColor = under; i.style.backgroundBlendMode = 'multiply'; } b.append(i, t); b.onclick = () => set({ k }); g.append(b); };
    one('orig', 'Původní', M.srgb(base.col)); for (const [k, m] of Object.entries(MATS)) if (m.g === tab && !(m.wall && (s.floor || s.kind === 'top'))) one(k, m.t, m.css, m.under); box.append(g); requestAnimationFrame(() => { const b = g.querySelector('[aria-pressed="true"]'); if (b && b.offsetTop > g.clientHeight - 40) g.scrollTop = b.offsetTop - 60; });
    const kind = Math.floor(p.o[0] + 0.001), more = el('div', 'sub'); if (now.k !== 'orig' && MATS[now.k]?.g !== tab) return; // the ones below belong to what is chosen
    if (kind === 15) { const lay = now.lay ?? 0; more.append(seg([[0, 'Na výšku'], [1, 'Naležato'], [2, 'Na vazbu']], lay, (n) => set({ ...now, lay: n, size: undefined }), 'Jak jsou položené')); }
    if ([2, 3, 4, 12, 14, 15, 20].includes(kind) && MATS[now.k]?.p !== 'omitka') more.append(slider(kind === 20 ? 'Měřítko vzoru' : kind === 12 ? 'Šířka pruhů' : kind === 14 ? 'Rozteč lamel' : 'Velikost', p.o[1], 0.02, kind === 20 ? 4 : 1.2, 0.01, (v, done) => tell({ ...now, size: v }, !done), (v) => Math.round(v * 100) + ' cm'));
    const word = (v) => [['Mat', 0.1], ['Polomat', 0.35], ['Pololesk', 0.6], ['Lesk', 0.88]].reduce((a, b) => (Math.abs(b[1] - v) < Math.abs(a[1] - v) ? b : a))[0]; more.append(slider('Mat a lesk', 1 - p.rg, 0.04, 0.96, 0.01, (v, done) => tell({ ...now, rg: +(1 - v).toFixed(3) }, !done), (v) => `${word(v)} · ${pct(v)}`));
    if (now.k !== 'orig' && M.free(now.k)) { more.append(chip('Vlastní odstín', tint || !!now.own, () => { tint = !tint; if (!tint && now.own) { const { own, ...rest } = now; void own; return set(rest); } draw(); })); if (tint || now.own) more.append(field_(now.own ?? hexOf(p.m.col), 1 - p.rg, (h, rg, live) => tell({ ...now, own: h, rg }, live))); } box.append(more);
  }
  draw(); return box;
}
/** the name of a choice */
export const nameOf = (M, spec) => (!spec || spec.k === 'orig' ? 'Původní' : spec.k === 'vlastni' ? `Vlastní barva ${spec.own.toUpperCase()}` : M.MATS[spec.k]?.t + (spec.own ? ` ${spec.own.toUpperCase()}` : ''));

// ---------- a thing ----------
const KIND = { cabinet: 'Skříňka', base: 'Skříňka pod dřez', dishwasher: 'Myčka', oven: 'Trouba', fridge: 'Lednice', washer: 'Pračka', micro: 'Mikrovlnka', hob: 'Varná deska', hood: 'Digestoř', duct: 'Komín digestoře', sink: 'Dřez', tap: 'Baterie', mixer: 'Baterie', worktop: 'Pracovní deska', panel: 'Krycí bok', toilet: 'WC', basin: 'Umyvadlo' };
const FRONTS = [['hladka', 'Hladká'], ['ramecek', 'S rámečkem'], ['lamely', 'Lamelová'], ['sklo', 'Prosklená']], GRIPS = [['puvodni', 'Původní'], ['tyc', 'Tyč'], ['knopka', 'Knopka'], ['musle', 'Mušle'], ['lista', 'Lišta'], ['zadna', 'Bez úchytky']];
const UNITS = new Set(['cabinet', 'base']), num = (v) => (Math.round(v * 1000) / 10).toString().replace('.', ',');
/** can its place be changed by hand? Windows, blinds and worktops stay where the room has them */
export const free = (S, t) => !!t && !t.shell && !t.blind && !t.door && S.kind(t) !== 'worktop' && !/window|okno|blind|skirt|building|electrical|partition|column|radiator|heating/i.test(t.cls);
export const canOpen = (S, t) => !!t && (t.info?.type ? t.info.fronts.length > 0 : !!S.fronts(S.ids.get(S.idOf(t)) ?? t));

/** C: { S, M, part: which page of the card is open, one: only this piece, say, select, refresh, spot(type) } ; sel: { id, front } */
export function thingCard(C, box, sel) {
  const { S, M } = C, t = S.act(sel.id); if (!t) return ''; const id = S.idOf(t), made = S.D().made[id], kind = S.kind(t), s = S.size(t), move = free(S, t), wide = Math.max(s.w, s.d, s.h) > 0.3, opts = S.options(t), P = S.parts(t);
  box.append(el('p', 'hint', [made && made.type !== '_top' ? 'Z katalogu' : KIND[kind], `${num(s.w)} × ${num(s.d)} × ${num(s.h)} cm`].filter(Boolean).join(' · ')));
  const acts = el('div', 'acts'), open = canOpen(S, t); if (open) acts.append(act('open', S.isOpen(id) ? 'Zavřít' : 'Otevřít', () => { S.open(id, null, S.isOpen(id) ? 0 : 1); C.refresh(); })); if (move) { acts.append(act('turn', 'Otočit', () => { const r = S.spin(id, Math.PI / (UNITS.has(kind) || made ? 2 : 12)); if (r?.no) C.say(r.no, true); })); acts.append(act('copy', 'Kopie', () => { const k = S.once(() => S.twin(id)); if (k) { C.select({ id: k }); C.face(S.act(k)); } })); } if (S.D().move[id] || S.D().fit[id]) acts.append(act('home', 'Na místo', () => S.home(id))); if (move || (kind === 'worktop' && !made?.auto) || t.blind) acts.append(act('del', 'Odstranit', () => { S.remove(id); C.select(null); C.say('Odstraněno. Zpět to vrátíš šipkou nahoře.'); })); if (acts.children.length) box.append(acts);
  const L = S.lamp(t), pages = [...(L ? [['svetlo', 'Světlo']] : []), ...(P.length || !L ? [['barva', 'Přebarvit']] : []), ...(opts.length ? [['vymena', 'Vyměnit']] : []), ...(move && wide ? [['rozmery', 'Rozměry']] : [])]; let page = pages.some(([k]) => k === C.part) ? C.part : pages[0][0]; if (pages.length > 1) box.append(seg(pages, page, (k) => { C.part = k; C.refresh(); }, 'Co změnit'));
  if (page === 'svetlo') return lampPage(C, box, id, L), title(S, t); if (page === 'vymena') return swapPage(C, box, t, id, sel, opts), title(S, t); if (page === 'rozmery') return sizePage(C, box, t, id, sel), title(S, t);
  if (!P.length) { box.append(el('p', 'hint', 'Tahle věc je na přebarvení moc malá.')); return title(S, t); } let p = P.find((q) => q.part === C.piece) ?? P.find((q) => q.part === sel.part && !(UNITS.has(kind) && q.role === 'handle')) ?? P[0]; /* a handle is easily hit by mistake */ C.piece = p.part;
  if (P.length > 1) { const c = el('div', 'chips'); c.append(...P.map((q) => chip(q.title, q === p, () => { C.piece = q.part; C.refresh(); }))); box.append(c); }
  const same = S.alike(t, p).length; let all = false; if (same) { all = p.own ? false : C.all ?? (UNITS.has(kind) || kind === 'dishwasher' || !!p.key); box.append(seg([[true, `Všechny stejné (${same + 1})`], [false, 'Jen tahle']], all, (v) => { C.all = v; all = v; if (v && p.own) { S.dress(id, p.part, p.spec, { all: true }); } }, 'Na čem se barva změní')); }
  box.append(chooser(M, { s: p.s, base: p.base, spec: p.spec, on: (spec, live) => C.live(live, () => S.dress(id, p.part, spec, { all, live })) }));
  if (UNITS.has(kind) && open && p.role === 'front') { const st = made?.front ?? 'hladka', grip = made?.grip ?? 'puvodni', wear = (what) => { const r = S.restyle(id, what, all); if (r?.no) return C.say(r.no, true); if (r?.note) C.say(r.note); C.select({ id: r.id }); }; const f = el('div', 'chips'), h = el('div', 'chips'); f.append(...FRONTS.filter(([k]) => k !== 'sklo' || made).map(([k, n]) => chip(n, k === st, () => wear({ front: k })))); h.append(...GRIPS.map(([k, n]) => chip(n, k === grip, () => wear({ grip: k })))); box.append(group('Tvar dvířek', f), group('Úchytky', h)); }
  return title(S, t);
}
/** one lamp: on or off, how strong, how warm, or a colour */
function lampPage(C, box, id, L) {
  const { S } = C, set = (what, live) => { C.live(live, () => S.light(id, what, live)); if (!live) C.refresh(); };
  box.append(seg([[true, 'Svítí'], [false, 'Nesvítí'], [null, 'S místností']], L.on, (v) => set({ on: v }), 'Svítidlo')); if (!L.light) return box.append(el('p', 'hint', 'Jen svítí sama, místnost neosvětluje.')); if (L.lm) box.append(el('p', 'hint', `Asi ${Math.round(L.lm * L.k / 10) * 10} lumenů.`));
  const T = slider('Teplota světla', L.T, 1800, 6500, 50, (v, done) => set({ T: v, hex: null }, !done), (v) => `${v} K`), c = el('div', 'chips'); T.classList.add('warm'); c.append(...[[1900, 'Svíčka'], [2700, 'Teplá'], [4000, 'Neutrální'], [6500, 'Denní']].map(([k, t]) => chip(t, !L.hex && Math.abs(L.T - k) < 26, () => set({ T: k, hex: null }))));
  box.append(slider('Jas', L.k, 0.05, 2.5, 0.05, (v, done) => set({ k: v }, !done), pct), T, c); const tint = L.hex || C.tint === id, b = el('div', 'chips'); b.append(chip('Barevné světlo', !!tint, () => { if (tint) { C.tint = null; if (L.hex) return set({ hex: null }); } else C.tint = id; C.refresh(); })); box.append(b); if (tint) box.append(picker({ hex: L.hex ?? '#ff7a3c', gloss: null, last, on: (h, g, done) => { set({ hex: h }, !done); if (done) keepColour(h); } }));
}
const title = (S, t) => t.title || S.K.ITEMS[t.info?.type]?.t || KIND[S.kind(t)] || 'Předmět';

/** small pictures of pieces, made only once they are to be seen */
function tiles(C, list, room, f, now, carry) {
  const { S, M } = C, { K } = S, g = el('div', 'cat'), tint = {}; for (const r of ['front', 'handle', 'plinth']) { const l = [false, true].map((h) => S.style(room, h).like?.[r]).find(Boolean); if (l) { const c = C.E.palette[l.pal].col; tint[r] = c; } } void M;
  const seen = new IntersectionObserver((L) => { for (const e of L) if (e.isIntersecting) { seen.unobserve(e.target); const k = e.target.dataset.k, I = K.ITEMS[k]; requestAnimationFrame(() => { try { e.target.src = K.picture(k, I.w / 100, S.style(room, I.at === 'wall'), tint); } catch (x) { console.error(k, x.message); } }); } }, { root: null, rootMargin: '80px' });
  for (const k of list) { const I = K.ITEMS[k], b = el('button', 'tile'), i = el('img'), W = (I.any && !I.fix) || I.W.length > 1 ? `${I.W[0]} až ${I.W.at(-1)} cm` : `${num((I.w ?? 60) / 100)} cm`; b.type = 'button'; b.dataset.type = k; i.alt = ''; i.draggable = false; i.dataset.k = k; if (now === k) b.setAttribute('aria-pressed', true); b.append(i, el('span', 'n', I.t), el('span', 'w', I.at === 'tap' ? '' : W)); b.onclick = () => f(k); if (carry) b.onpointerdown = (e) => carry(k, e); g.append(b); seen.observe(i); } return g;
}
function swapPage(C, box, t, id, sel, opts) {
  const { S } = C, { K } = S, now = S.D().made[id]?.type, by = new Map(); for (const k of opts) { const I = K.ITEMS[k]; if (I.hid) continue; if (!by.has(I.g)) by.set(I.g, []); by.get(I.g).push(k); } const room = Math.max(0, S.room(t)), go = (k) => { const r = S.swap(id, k, null, sel.front); if (!r) return; if (r.no) return C.say(r.no, true); C.select({ id: r.id }); };
  if (!S.D().made[id] && sel.front && widthOf(S, id, sel.front) !== null) box.append(el('p', 'hint', 'U širší skříňky se vymění jen část, na kterou jsi klikl.')); for (const [g, list] of by) box.append(group(by.size > 1 ? K.GROUPS[g] : '', tiles(C, list, room, go, now)));
}
function sizePage(C, box, t, id, sel) {
  const { S } = C, { K } = S, m = S.D().made[id], I = K.ITEMS[m?.type], kind = S.kind(t), f = S.frame(t), unit = ['cabinet', 'base', 'panel'].includes(kind) || ['base', 'wall', 'tall'].includes(I?.at), high = f.y0 > C.E.room.floor + 0.9, set = (w) => { const r = S.width(id, w, sel.front); if (r?.no) { C.say(r.no, true); return C.refresh(); } if (r?.gap) C.say(`Vedle zbylo místo ${num(r.gap)} cm.`); C.select({ id: r?.id ?? id }); };
  if (m && I && I.fix && (I.W.length > 1 || I.drop)) { const c = el('div', 'chips'), again = (w) => { S.resize(id, { w }); C.refresh(); }; if (I.W.length > 1) c.append(...I.W.map((v) => chip(`${v} cm`, Math.abs(v / 100 - m.w) < 0.004, () => again(v / 100)))); box.append(group(I.W.length > 1 ? 'Velikost' : '', c.children.length ? c : null, I.drop ? (() => { const P = el('div', 'nums'); P.append(field('Celá výška i s kabelem', m.h, (v) => { S.resize(id, { h: Math.min(3, Math.max(m.w * 0.6 + 0.12, v)) }); C.refresh(); })); return P; })() : null)); }
  else if (!S.fixed(t) && !unit && !m) box.append(group('Velikost', (() => { const P = el('div', 'nums'); P.append(field('Šířka', f.w, set), field('Hloubka', f.d, (v) => { const r = S.depth(id, v); if (r?.no) C.say(r.no, true); C.refresh(); })); return P; })())); else if (S.fixed(t)) box.append(el('p', 'hint', `Tenhle kus má danou šířku ${num(f.w)} cm. Při změně rozměrů místnosti se nemění.`)); else { const one = !m && unit && sel.front ? widthOf(S, id, sel.front) : null, w = one ?? f.w, W = I?.W?.length ? I.W : unit ? (high ? [30, 40, 45, 50, 60, 80, 90] : [30, 40, 45, 50, 60, 80, 90, 100]) : []; const c = el('div', 'chips'); c.append(...W.map((v) => chip(num(v / 100), Math.abs(v / 100 - w) < 0.004, () => set(v / 100)))); box.append(group('Šířka', c.children.length ? c : null, field(one !== null && Math.abs(one - f.w) > 0.02 ? 'Šířka téhle části' : 'Vlastní šířka', w, set))); if (unit) box.append(el('p', 'hint', 'Vedlejší skříňky se přizpůsobí, spotřebiče si šířku nechají.')); }
  const g = S.gaps(t), P = el('div', 'nums'), go = (r) => { if (r?.no) C.say(r.no, true); C.refresh(); }; for (const [k, n] of [['left', 'Zleva'], ['right', 'Zprava'], ['back', 'Zezadu'], ['front', 'Zepředu']]) if (g[k].gap < 8) P.append(field(n, g[k].gap, (v) => go(S.nudge(id, k, v)))); P.append(field('Nad zemí', S.above(t), (v) => { S.lift(id, v); C.refresh(); })); box.append(group('Vzdálenosti', P));
}
const widthOf = (S, id, front) => { const i = S.fronts(S.ids.get(id)), f = i?.fronts[+front.slice(1)]; if (!f) return null; const cols = new Set(i.fronts.map((q) => Math.round(q.u0 * 20))); return cols.size > 1 ? f.u1 - f.u0 + 0.003 : null; };

// ---------- a door ----------
export function doorCard(C, box, id) {
  const { S, M } = C, d = S.doors.find((q) => q.id === id); if (!d) return ''; const acts = el('div', 'acts'); acts.append(act('open', S.isOpen(id) ? 'Zavřít' : 'Otevřít', () => { S.open(id, null, S.isOpen(id) ? 0 : 1); C.refresh(); }), act('del', 'Odstranit', () => { S.remove(id); C.select(null); })); box.append(el('p', 'hint', `${num(d.w)} cm široké. Místo ve zdi se mění v půdorysu.`), acts);
  const P = d.things.flatMap((t) => S.parts(t).map((p) => ({ ...p, of: t.id, a: p.a, name: p.key ? S.surface(p.key).short : p.title }))).sort((a, b) => b.a - a.a).slice(0, 4), p = P.find((q) => q.of + q.part === C.piece) ?? P[0]; if (!p) return 'Dveře'; if (P.length > 1) { const c = el('div', 'chips'); c.append(...P.map((q) => chip(q.name, q === p, () => { C.piece = q.of + q.part; C.refresh(); }))); box.append(c); }
  box.append(chooser(M, { s: p.s, base: p.base, spec: p.spec, on: (spec, live) => C.live(live, () => S.dress(p.of, p.part, spec, { all: !!p.key, live })) })); return S.surfaceOf(+P[0].part)?.short ?? 'Dveře';
}

// ---------- a wall, a floor, a ceiling ----------
const WHAT = { linka: 'Za linkou', pas: 'Spodní pás', svisly: 'Svislý pás', volny: 'Obdélník' };
export function wallCard(C, box, sel) {
  const { S, M } = C, s = S.surface(sel.key), at = sel.wall; if (!s) return ''; const zones = at ? S.zonesOf(at.r, at.w) : [], z = zones.find((q) => q.id === sel.zone);
  if (at) { const c = el('div', 'chips'), pick = (id) => C.select({ ...sel, zone: id }); c.append(chip('Celá stěna', !z, () => pick(null)), ...zones.map((q) => chip(WHAT[q.z.kind], q === z, () => pick(q.id)))); const more_ = chip('Rozdělit', !!C.split, () => { C.split = !C.split; C.refresh(); }); more_.insertAdjacentHTML('afterbegin', icon(C.split ? 'close' : 'plus', 14)); more_.classList.add('plus'); c.append(more_); const add = el('div', 'chips add'), can = S.behind(S.wallOf(at.r, at.w)); for (const k of ['linka', 'pas', 'svisly', 'volny']) if ((k !== 'linka' || can) && !(k === 'linka' && zones.some((q) => q.z.kind === 'linka'))) { const b = chip(WHAT[k], null, () => { const r = S.addZone(at.r, at.w, k, at); if (r?.no) return C.say(r.no, true); C.split = false; pick(r.id); }); add.append(b); } box.append(c); if (C.split) box.append(group('Jiná barva nebo obklad jen na části', add)); }
  const much = C.need(sel); if (much) { const p = el('p', 'hint', much + ' '), b = el('button', 'link in', 'Spočítat materiál'); b.type = 'button'; b.onclick = C.calc; p.append(b); box.append(p); }
  if (z) {
    const m = (k, f) => f(...(z.list ?? [{ s0: 0, s1: 0, y0: 0, y1: 0 }]).map((e) => e[k])), b = { s0: m('s0', Math.min), s1: m('s1', Math.max), y0: m('y0', Math.min), y1: m('y1', Math.max) }, L = z.W.l, P = el('div', 'nums'), set = (what) => { S.setZone(z.id, what); C.refresh(); };
    P.append(field('Zleva', b.s0, (v) => set({ s0: v })), field('Zprava', L - b.s1, (v) => set({ s1: L - v })), field('Od země', b.y0, (v) => set({ y0: v })), field('Výška', b.y1 - b.y0, (v) => set({ y1: b.y0 + v }))); const c = el('div', 'chips'); c.append(chip('Odstranit část', null, () => { S.dropZone(z.id); C.select({ ...sel, zone: null }); })); box.append(P, el('p', 'hint', 'Okraje jde chytit i přímo na stěně.'), chooser(M, { s: { kind: 'wall', title: 'stěna' }, base: { col: s.base.slice(0, 3), rg: s.base[3] }, spec: z.z.spec, on: (spec, live) => C.live(live, () => S.setZone(z.id, { spec: spec ?? { k: 'orig' } }, live)) }), c); return `${title2(s)}: ${WHAT[z.z.kind].toLowerCase()}`;
  }
  box.append(chooser(M, { s, base: { col: s.base.slice(0, 3), rg: s.base[3] }, spec: S.D().paint[s.key], on: (spec, live) => { C.live(live, () => S.paint(s.key, spec, live)); if (!live) after(); } })); const more = el('div', 'chips'); box.append(more);
  function after() { // the same on the rest of the room
    more.replaceChildren(); const spec = S.D().paint[s.key], wall = /stěna/i.test(s.title), L = S.surfaces.filter((q) => q !== s && !q.thing && (wall ? q.at === s.at && !q.floor && /stěna/i.test(q.title) : s.floor ? q.floor : /strop/i.test(q.title) && !q.floor)); if (spec && L.length && L.some((q) => JSON.stringify(S.D().paint[q.key]) !== JSON.stringify(spec))) more.append(chip(wall ? 'Na všechny stěny místnosti' : s.floor ? 'Na všechny podlahy' : 'Na všechny stropy', null, () => { S.edit((D) => { for (const q of L) D.paint[q.key] = spec; }); C.refresh(); }));
  } after(); return s.title;
}
const title2 = (s) => s.title.replace(/, část \d+$/, '');
/** the wall a surface belongs to, for a surface picked by its name */
export function wallOf(S, key) { const s = S.surface(key); if (!s || s.floor || s.thing || /strop/i.test(s.title)) return null; for (const R of S.layout()?.rooms ?? []) { if (s.at >= 0 && R.i !== s.at) continue; const W = S.P.walls(R), n = W.findIndex((w) => S.wallPals({ R, W: w }).some((p) => s.pals.includes(p))); if (n >= 0) return { r: R.i, w: n }; } return null; }
/** the surface of a wall picked on the plan */
export function keyOf(S, r, w) { const q = S.wallOf(r, w); for (const p of q ? S.wallPals(q) : []) { const s = S.surfaceOf(p); if (s && !s.thing) return s.key; } return null; }
export { sideName };

// ---------- the catalogue ----------
export function shop(C, box) { const { S } = C, { K } = S, now = C.shop ?? 'base', c = el('div', 'chips'); c.append(...Object.entries(K.GROUPS).map(([k, t]) => chip(t, k === now, () => { C.shop = k; box.replaceChildren(); shop(C, box); }))); const room = C.here(); box.append(c, el('p', 'hint', (C.touch ? 'Klepnutím přidáš kus před sebe.' : 'Klikni, nebo kus přetáhni myší na místo.') + (now === 'light' ? ' Každé svítidlo opravdu svítí. Jas a teplotu mu nastavíš po kliknutí na něj.' : now === 'green' ? ' Malé rostliny si stoupnou na stůl nebo na desku.' : now === 'more' ? '' : ' Nové skříňky mají barvu a dvířka jako zbytek kuchyně.')), tiles(C, Object.entries(K.ITEMS).filter(([, I]) => I.g === now && !I.hid).map(([k]) => k).sort((a, b) => /_(lista|bok)$/.test(a) - /_(lista|bok)$/.test(b)), room, C.place, null, C.carry)); }
