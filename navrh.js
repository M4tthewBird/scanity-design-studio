// Design studio, the design as a whole: it is kept between visits, more versions of it can be put aside, and it goes out as a list, a plan or a picture.
import { el, chip, nameOf } from './karta.js?v=2';
import { nearRal, fromHex } from './barvy.js?v=2';
import { drawing, dxf } from './pudorys.js?v=1';

/** where a design of a room is kept: in this browser, inside the app also in the folder of the project */
export function keeper(id, app) {
  const KEY = 'scanity-navrh:' + id, URL_ = `data/${encodeURIComponent(id)}/navrh.json`; let all = {}, timer = 0;
  try { all = JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { /* no memory in this browser */ }
  const write = () => { clearTimeout(timer); timer = 0; const t = JSON.stringify(all); try { localStorage.setItem(KEY, t); } catch { /* the same */ } return app ? fetch(URL_, { method: 'PUT', body: t, keepalive: t.length < 6e4 }).catch(() => {}) : null; }; addEventListener('pagehide', () => { if (timer) write(); });
  return {
    async open() { if (app) { const r = await fetch(URL_, { cache: 'no-store' }).then((q) => (q.ok ? q.json() : null)).catch(() => null); if (r && (r.t ?? 0) >= (all.t ?? 0)) all = r; } all.list ??= []; return all; },
    get now() { return all.now ?? null; }, get list() { return all.list ??= []; }, get shots() { return all.shots ??= []; }, keepShots() { all.t = Date.now(); write(); }, get scale() { return all.now?.scale || 1; },
    keep(D, scale, at_once) { all.t = Date.now(); all.now = D || scale !== 1 ? { D: D ? JSON.parse(JSON.stringify(D)) : null, scale } : null; clearTimeout(timer); if (at_once) return write(); timer = setTimeout(write, 500); return null; },
    aside(name, D, scale) { this.list.unshift({ n: name, t: Date.now(), D: JSON.parse(JSON.stringify(D)), scale }); all.t = Date.now(); write(); }, drop(i) { this.list.splice(i, 1); all.t = Date.now(); write(); },
  };
}

export function save(name, data, type) { const b = data instanceof Blob ? data : new Blob([data], { type }), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); }
const cm = (v) => (Math.round(v * 1000) / 10).toString().replace('.', ','), m2 = (v) => v.toFixed(2).replace('.', ',');

/** what has been changed, in lines of a table: [what, detail, how much] by headings */
export function bill(C) {
  const { S, M } = C, D = S.D(), { K, P } = S, L = S.layout(), out = [], net = (w, H) => w.l * H - w.holes.reduce((a, q) => a + (q.s1 - q.s0) * (q.h.y1 - q.h.y0), 0), part = (t, rows) => { if (rows.length) out.push([t, rows]); };
  part('Místnosti', (L?.rooms ?? []).map((r) => { const W = P.walls(r), len = W.reduce((a, w) => a + w.l, 0), all = W.reduce((a, w) => a + net(w, r.top - r.floor), 0); return [r.name, `výška ${cm(r.top - r.floor)} cm, obvod ${cm(len)} cm, stěny ${m2(all)} m²`, `${m2(P.area(r.poly))} m²`]; }));
  const same = new Map(); for (const m of Object.values(D.made)) { const I = K.ITEMS[m.type]; if (!I || m.type === '_top') continue; const t = m.type === '_copy' ? S.ids.get(m.of)?.title ?? 'Kopie' : m.title ?? I.t, w = m.type === '_copy' ? '' : `${cm(m.w)} × ${cm(m.d ?? I.d)} × ${cm(m.h ?? I.h)} cm`, k = t + '|' + w; same.set(k, [t, m.type === '_copy' ? 'kopie' : K.GROUPS[I.g] ?? '', w, (same.get(k)?.[3] ?? 0) + 1]); } part('Nové kusy', [...same.values()].map(([t, g, w, n]) => [t, [g, w].filter(Boolean).join(', '), `${n} ks`]));
  const of = new Set(Object.values(D.made).filter((m) => m.type === '_top').map((m) => m.of)); part('Odstraněné', Object.keys(D.gone).filter((k) => !of.has(k) && S.ids.get(k)?.title).map((k) => [S.ids.get(k).title, '', '']));
  const what = (spec) => { const r = spec.own ? nearRal(fromHex(spec.own)) : null; return nameOf(M, spec) + (r ? `, nejblíž RAL ${r.code}` : '') + (spec.rg !== undefined ? `, lesk ${Math.round((1 - spec.rg) * 100)} %` : ''); }, area = (s) => { for (const R of L?.rooms ?? []) { if (s.at >= 0 && R.i !== s.at) continue; if (s.floor || /strop/i.test(s.title)) return m2(P.area(R.poly)) + ' m²'; const w = P.walls(R).find((W) => S.wallPals({ R, W }).some((p) => s.pals.includes(p))); if (w) return m2(net(w, R.top - R.floor)) + ' m²'; } return ''; };
  const rows = Object.entries(D.paint).map(([k, spec]) => { const s = S.surface(k); return s && [s.title, what(spec), s.thing ? '' : area(s)]; }).filter(Boolean); for (const z of Object.values(D.zones)) { const q = S.stretch(z); if (!q) continue; rows.push([`${q.R.name}: ${{ linka: 'za linkou', pas: 'spodní pás', svisly: 'svislý pás', volny: 'část stěny' }[z.kind]}`, what(z.spec), m2(q.list.reduce((a, e) => a + (e.s1 - e.s0) * (e.y1 - e.y0), 0)) + ' m²']); }
  for (const [id, m] of [...Object.entries(D.skin), ...Object.entries(D.made).filter(([, m]) => m.skin).map(([k, m]) => [k, m.skin])]) { const t = S.things.get(id); if (!t) continue; for (const [k, spec] of Object.entries(m)) { const p = S.parts(t).find((q) => q.part === k); rows.push([`${t.title}${p && p.title !== t.title ? ', ' + p.title.toLowerCase() : ''}`, what(spec), '']); } } part('Barvy a materiály', rows); return out;
}
export const csv = (B) => '\ufeff' + B.map(([t, rows]) => [t, ...rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';'))].join('\r\n')).join('\r\n\r\n') + '\r\n';

/** the plan as a picture, or straight to a printer */
export const planSvg = (C, scale = 50) => drawing(C.E, C.S, { scale, name: C.name });
export async function planPng(C) { const d = planSvg(C), i = new Image(), u = URL.createObjectURL(new Blob([d.svg], { type: 'image/svg+xml' })); await new Promise((ok, no) => { i.onload = ok; i.onerror = no; i.src = u; }); const k = Math.min(300 / 25.4, 6000 / Math.max(d.w, d.h)), c = document.createElement('canvas'); c.width = Math.round(d.w * k); c.height = Math.round(d.h * k); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u); return new Promise((ok) => c.toBlob(ok, 'image/png')); }
export function planOut(C, kind) {
  const n = `pudorys-${C.id}`; if (kind === 'svg') return save(n + '.svg', planSvg(C).svg, 'image/svg+xml'); if (kind === 'dxf') return save(n + '.dxf', dxf(C.E, C.S), 'application/dxf'); if (kind === 'png') return planPng(C).then((b) => save(n + '.png', b));
  const f = el('iframe'), d = planSvg(C); f.style.cssText = 'position:fixed;width:0;height:0;border:0;visibility:hidden'; f.srcdoc = `<!doctype html><title>${n}</title><style>@page{size:A4 ${d.w > d.h ? 'landscape' : 'portrait'};margin:8mm}body{margin:0}svg{max-width:100%;height:auto}</style>${d.svg}`; f.onload = () => { f.contentWindow.focus(); f.contentWindow.print(); setTimeout(() => f.remove(), 60000); }; document.body.append(f);
}

// ---------- the page of the panel ----------
const when = (t) => new Date(t).toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
export function designPage(C, box) {
  const { S, store } = C, changed = S.changed(), sub = (t, ...e) => { const g = el('div', 'sub'); g.append(el('h3', 'label', t), ...e); box.append(g); return g; }, row = (...b) => { const c = el('div', 'chips'); c.append(...b); return c; };
  const f = el('form', 'line'), i = el('input'), b = el('button', 'go', 'Uložit'); Object.assign(i, { type: 'text', placeholder: `Varianta ${store.list.length + 1}`, maxLength: 40, autocomplete: 'off' }); i.setAttribute('aria-label', 'Název varianty'); i.onkeydown = (e) => e.stopPropagation(); f.onsubmit = (e) => { e.preventDefault(); store.aside(i.value.trim() || i.placeholder, S.D(), C.scale); C.refresh(); C.say('Varianta je uložená.'); }; f.append(i, b);
  const l = el('ul', 'vars'); store.list.forEach((v, n) => { const li = el('li'), o = el('button', 'var'), x = el('button', 'x2'); o.type = x.type = 'button'; o.append(el('b', '', v.n), el('span', '', when(v.t))); o.onclick = () => C.load(v); x.textContent = 'Smazat'; x.setAttribute('aria-label', `Smazat variantu ${v.n}`); x.onclick = () => { store.drop(n); C.refresh(); }; li.append(o, x); l.append(li); });
  sub('Varianty', el('p', 'hint', 'Rozpracovaný návrh se ukládá sám. Varianta je kopie, ke které se dá vrátit.'), f, ...(store.list.length ? [l] : [])); if (changed) box.append(row(chip('Vrátit všechno na původní', null, () => { S.reset(); C.select(null); C.say('Všechno je jako na začátku. Zpět to vrátíš šipkou nahoře.'); })));
  const B = bill(C), t = el('div', 'bill'); for (const [h, rows] of B) { t.append(el('h4', '', h)); const u = el('ul'); for (const [a, d, n] of rows) { const li = el('li'); li.append(el('b', '', a)); if (n) li.append(el('em', '', n)); if (d) li.append(el('span', 'd', d)); u.append(li); } t.append(u); } sub('Soupis', t, row(chip('Stáhnout tabulku', null, () => save(`soupis-${C.id}.csv`, csv(B), 'text/csv;charset=utf-8'))));
  sub('Uložit ven', row(chip('Snímek', null, C.photo), chip('Půdorys PNG', null, () => planOut(C, 'png')), chip('Půdorys SVG', null, () => planOut(C, 'svg')), chip('Půdorys DXF', null, () => planOut(C, 'dxf')), chip('Vytisknout půdorys', null, () => planOut(C, 'tisk'))));
}
