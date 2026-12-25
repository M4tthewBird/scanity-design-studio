// Design studio: what the things of a room are like. Nothing is typed in by hand: loose parts, doors and drawers with their handles, doors of the
// room and what lies on what are read from the shapes themselves, the same way in every model.
const S = 4000, H = 65536, DEG = Math.PI / 180;
const round = (v) => Math.round(v * S) + H;

/** loose parts of a thing: { tris: [drawing, place in its list, ...], lo, hi, area, glass, pal } */
export function loose(t) {
  if (t.loose) return t.loose; // forgotten when the thing gets another shape
  const ids = new Map(), up = [], root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, T = [];
  for (const d of t.draws) { const P = d.V, n = P.length / 8, w = new Int32Array(n).fill(-1), g = d.glass ? 1 : 0;
    const at = (i) => { if (w[i] >= 0) return w[i]; const k = (round(P[i * 8]) * 262144 + round(P[i * 8 + 1])) * 131072 + round(P[i * 8 + 2]), h = g ? -1 - k : k; let v = ids.get(h); if (v === undefined) { v = up.length; up.push(v); ids.set(h, v); } return w[i] = v; };
    for (let q = 0; q < d.I.length; q += 3) { const a = root(at(d.I[q])), b = root(at(d.I[q + 1])); if (a !== b) up[a] = b; const c = root(at(d.I[q + 2])), e = root(b); if (c !== e) up[c] = e; T.push(d, q, w[d.I[q]]); } }
  const out = new Map(); for (let i = 0; i < T.length; i += 3) {
    const d = T[i], q = T[i + 1], r = root(T[i + 2]), P = d.V; let c = out.get(r); if (!c) out.set(r, c = { tris: [], lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9], area: 0, glass: d.glass, pal: d.pal }); c.tris.push(d, q); const v = [0, 1, 2].map((k) => d.I[q + k] * 8);
    for (const p of v) for (let k = 0; k < 3; k++) { if (P[p + k] < c.lo[k]) c.lo[k] = P[p + k]; if (P[p + k] > c.hi[k]) c.hi[k] = P[p + k]; }
    const u = [0, 1, 2].map((k) => P[v[1] + k] - P[v[0] + k]), w = [0, 1, 2].map((k) => P[v[2] + k] - P[v[0] + k]); c.area += Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2;
  }
  return t.loose = [...out.values()];
}
/** the corners of loose parts, one after another: f(x, y, z) */
export function corners(list, f) { for (const c of list) for (let i = 0; i < c.tris.length; i += 2) { const d = c.tris[i], q = c.tris[i + 1], P = d.V; for (let k = 0; k < 3; k++) { const p = d.I[q + k] * 8; f(P[p], P[p + 1], P[p + 2]); } } }

/** loose parts as bits for a new thing, drawing by drawing */
export function cut(list, joint, change) {
  const by = new Map(); for (const c of list) for (let i = 0; i < c.tris.length; i += 2) { const d = c.tris[i]; if (!by.has(d)) by.set(d, []); by.get(d).push(c.tris[i + 1]); }
  return [...by].map(([d, qs]) => { const P = d.V, no = new Map(), V = [], I = []; for (const q of qs) for (let k = 0; k < 3; k++) { const i = d.I[q + k]; let n = no.get(i); if (n === undefined) { n = no.size; no.set(i, n); for (let j = 0; j < 8; j++) V.push(P[i * 8 + j]); } I.push(n); } const v = new Float32Array(V); change?.(v); return { V: v, I: new Uint32Array(I), pal: d.pal, like: d, glass: d.glass, joint, part: d.part }; });
}

/** which way the sides of a thing look: the angle of its first direction, 0 to 90 degrees */
export function turned(list) {
  const A = new Float64Array(180), L = []; for (const c of list) for (let i = 0; i < c.tris.length; i += 2) { const d = c.tris[i], q = c.tris[i + 1], P = d.V, [a, b, e] = [0, 1, 2].map((k) => d.I[q + k] * 8), ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[e] - P[a], vy = P[e + 1] - P[a + 1], vz = P[e + 2] - P[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, h = Math.hypot(nx, nz); if (h < 2 * Math.abs(ny) || h < 1e-9) continue; const g = ((Math.atan2(nz, nx) / DEG) % 90 + 90) % 90; A[Math.floor(g * 2)] += h; L.push(g, h); }
  let best = 0, at = 0; for (let i = 0; i < 180; i++) { const v = A[(i + 179) % 180] + A[i] + A[(i + 1) % 180]; if (v > best) { best = v; at = i / 2 + 0.25; } } let x = 0, w = 0; for (let i = 0; i < L.length; i += 2) { const e = ((L[i] - at) % 90 + 135) % 90 - 45; if (Math.abs(e) < 1.2) { x += e * L[i + 1]; w += L[i + 1]; } } const r = w ? at + x / w : 0; return (Math.abs(r) < 0.05 || Math.abs(r - 90) < 0.05 ? 0 : r) * DEG;
}

const APPLIANCE = /troub|oven|myčk|dishwash|ledni|chladni|mraz|fridge|freez|mikrovln|microwave|pračk|suši[čc]|wash|dryer|vinot|wine/i, HOLDER = /cabinet|skř[ií]|komod|dresser|nightstand|noční stol|pedestal|kontejner|drawer|zásuvkov|vanity|umyvadlov|wardrobe|šatn|kitchen_?unit|kuchyňsk\S* link|botník|regál|shelf|locker|sideboard|credenza/i, NEVER = /radiator|radiát|heating|socket|zásuvka|vypínač|switch|electrical|window|okno|\btv|television|televiz|monitor|laptop|notebook|picture|obraz|bracket|konzol|curtain|závěs|textil|^light|lamp|\bdoor|dveř|zárub/i;
/** what kind of thing it is, by its name and class; fixed: comes in a set size and is never stretched */
export function sort(t) {
  const n = (t.title + ' ' + t.id + ' ' + t.cls).toLowerCase(), is = (r) => r.test(n);
  const k = is(/skřín\S* (s|na) myčk|dishwash|myčk/) ? 'dishwasher' : is(/kabel|cable|valve|armatur/) ? 'other' : is(/dřezov\S* skř|sink_cab|cabinet\S*sink/) ? 'base' : is(/dřezov\S* bat|faucet_kitchen|kitchen_faucet|kitchen_tap/) ? 'tap' : is(/faucet|mixer|bateri/) ? 'mixer' : is(/hood_duct|odtahov/) ? 'duct' : is(/hood|digesto/) ? 'hood' : is(/\boven|_oven|trouba/) && !is(/mikrovln|microwave/) ? 'oven' : is(/mikrovln|microwave/) ? 'micro' : is(/\bhob|_hob|varná desk|indukční|sklokeram|cooktop|stove|sporák/) ? 'hob' : is(/fridge|ledni|chladni|freez|mrazák/) ? 'fridge' : is(/pračk|washing|suši[čc]k|dryer/) && !is(/hair|vlas|prádl/) ? 'washer' : is(/worktop|countertop|pracovní deska/) ? 'worktop' : is(/sink_kitchen|kitchen_sink|^dřez|web_sink/) ? 'sink' : is(/end_panel|boční panel|krycí/) ? 'panel' : is(/washbasin|umyvadl(o|ov)/) && !is(/skř|vanity|cabinet/) ? 'basin' : is(/^wc\b|toilet(?!_)|toilet$|záchod/) && !is(/brush|roll|block|štětk|závěs|papír/) ? 'toilet' : is(HOLDER) && !is(NEVER) ? 'cabinet' : /appliance/.test(t.cls) ? 'device' : 'other';
  return k;
}
const FIXED = new Set(['dishwasher', 'oven', 'micro', 'hob', 'fridge', 'washer', 'sink', 'tap', 'mixer', 'hood', 'toilet', 'basin']);
export const isFixed = (t) => FIXED.has(t.info?.sort ?? sort(t));

/**
 * Doors and drawers of a thing: { angle, C, S, box, sides, fronts: [{ parts, side, u0, u1, y0, y1, out, in, kind, hinge, handle }], body, rest } or null.
 * a, b: the thing's own directions (angle turned from x); a side is { ax: 0 | 1, g: 1 | -1 }: which of them it looks along and where to; u runs along the side.
 * kind: door (hinge: 0 at u0, 1 at u1), drawer, down (hinged at the bottom), up.
 */
export function doors(t, { free = () => 1, more = [] } = {}) {
  if (t.fronts !== undefined) return t.fronts; t.fronts = null;
  const word = t.cls + ' ' + t.id + ' ' + t.title; if (t.shell || t.made || NEVER.test(t.cls) || (NEVER.test(t.id + ' ' + t.title) && !HOLDER.test(t.title))) return null;
  const all = [...loose(t), ...more.flatMap(loose)], solid = all.filter((c) => !c.glass), appliance = APPLIANCE.test(t.title + ' ' + t.id) && !/kabel|cable|hair|vlas/i.test(word); if (!HOLDER.test(word) && !appliance) return null; if (!solid.length || all.length > 400) return null;
  const angle = turned([...solid].sort((a, b) => b.area - a.area).slice(0, 12)), C = Math.cos(angle), K = Math.sin(angle);
  const L = all.map((c) => { const l = { c, a0: 1e9, a1: -1e9, b0: 1e9, b1: -1e9, y0: c.lo[1], y1: c.hi[1] }; corners([c], (x, y, z) => { const a = x * C + z * K, b = -x * K + z * C; if (a < l.a0) l.a0 = a; if (a > l.a1) l.a1 = a; if (b < l.b0) l.b0 = b; if (b > l.b1) l.b1 = b; }); return l; });
  const box = { a0: Math.min(...L.map((l) => l.a0)), a1: Math.max(...L.map((l) => l.a1)), b0: Math.min(...L.map((l) => l.b0)), b1: Math.max(...L.map((l) => l.b1)), y0: Math.min(...L.map((l) => l.y0)), y1: Math.max(...L.map((l) => l.y1)) };
  const fridge = /ledni|chladni|fridge|freez|mraz/i.test(t.title + t.id), THICK = fridge ? 0.12 : 0.05, sides = [];
  for (const ax of [0, 1]) for (const g of [1, -1]) {
    const [n0, n1, u0, u1] = ax ? ['b0', 'b1', 'a0', 'a1'] : ['a0', 'a1', 'b0', 'b1'], out = (l) => g > 0 ? l[n1] : -l[n0], ins = (l) => g > 0 ? l[n0] : -l[n1], view = (l) => ({ l, u0: l[u0], u1: l[u1], y0: l.y0, y1: l.y1, out: out(l), in: ins(l), w: l[u1] - l[u0], h: l.y1 - l.y0, d: l[n1] - l[n0] }), V = L.map(view);
    let P = V.filter((v) => v.d <= THICK && v.w >= 0.09 && v.h >= 0.055 && (v.l.c.glass || v.l.c.area * 0.5 >= 0.55 * v.w * v.h)); if (!P.length) continue; const top = Math.max(...P.map((v) => v.out)); P = P.filter((v) => v.out > top - 0.07).sort((a, b) => b.w * b.h - a.w * a.h);
    const held = (v, p, e) => v.u0 > p.u0 - e && v.u1 < p.u1 + e && v.y0 > p.y0 - e && v.y1 < p.y1 + e; P = P.filter((v, i) => !P.some((p, j) => j < i && held(v, p, 0.004))); // a plate on a plate belongs to it
    const grips = V.filter((v) => !P.includes(v) && Math.max(v.w, v.h, v.d) < 0.7 && [v.w, v.h, v.d].sort((a, b) => a - b)[1] < 0.075);
    const F = P.map((p) => ({ p, grips: grips.filter((v) => v.out > p.out + 0.006 && v.in > p.out - 0.022 && v.in < p.out + 0.06 && (v.u0 + v.u1) / 2 > p.u0 - 0.01 && (v.u0 + v.u1) / 2 < p.u1 + 0.01 && (v.y0 + v.y1) / 2 > p.y0 - 0.01 && (v.y0 + v.y1) / 2 < p.y1 + 0.012) })); // a handle stands out in front of its door
    sides.push({ ax, g, V, F, held, hands: F.filter((f) => f.grips.length).length });
  }
  let use = sides.filter((s) => s.hands); if (!use.length) { // no handles at all: the side with several plates that looks into the room
    const wide = (s) => (s.ax ? box.a1 - box.a0 : box.b1 - box.b0) * (box.y1 - box.y0), look = (s) => { const n = s.ax ? [-K * s.g, C * s.g] : [C * s.g, K * s.g], m = [(box.a0 + box.a1) / 2, (box.b0 + box.b1) / 2], e = (s.ax ? box.b1 - box.b0 : box.a1 - box.a0) / 2 + 0.25, x = m[0] * C - m[1] * K, z = m[0] * K + m[1] * C; return free(x + n[0] * e, z + n[1] * e); };
    use = sides.filter((s) => { const F = s.F.filter((f) => f.p.w > 0.14 && f.p.h > 0.09), a = F.reduce((q, f) => q + f.p.w * f.p.h, 0); return F.length > 1 && a > 0.5 * wide(s) && look(s) > 0.1; }).sort((a, b) => b.F.length - a.F.length).slice(0, 1);
  } else if (use.length > 1) { const most = Math.max(...use.map((s) => s.hands)); use = use.filter((s) => s.hands >= most * 0.5 || s.ax !== use.find((q) => q.hands === most).ax); }
  // the other half of a corner door: a plate without a handle that meets the one with a handle at the corner
  if (use.length === 1 && use[0].hands) { const o = use[0], s = sides.find((s) => s.ax !== o.ax && s.F.some((f) => !f.grips.length && f.p.w > 0.12 && o.F.some((q) => q.grips.length && Math.abs(q.p.y0 - f.p.y0) < 0.03 && Math.abs(q.p.y1 - f.p.y1) < 0.03 && Math.min(Math.abs(f.p.u0 - q.p.out * o.g), Math.abs(f.p.u1 - q.p.out * o.g)) < 0.06 && Math.min(Math.abs(q.p.u0 - f.p.out * s.g), Math.abs(q.p.u1 - f.p.out * s.g)) < 0.06))); if (s && box.a1 - box.a0 > 0.6 && box.b1 - box.b0 > 0.6) use.push(s); }
  if (!use.length) return null;
  const taken = new Set(), fronts = [], drum = /pračk|washing|suši[čc]k|dryer/i.test(word); if (drum) return t.fronts = washer(); const some = use.some((s) => s.hands);
  for (const s of use) for (const f of s.F) {
    const { p, grips } = f, title = t.title + ' ' + t.id; if (taken.has(p.l) || p.w < 0.13 || (some && !grips.length && use.length < 2)) continue; if (/troub|oven/i.test(title) && !/mikrovln|microwave/i.test(title) && p.h < 0.16 && p.y0 > box.y0 + 0.45) continue; // the panel with the knobs
    const parts = s.V.filter((v) => !taken.has(v.l) && (v === p || grips.includes(v) || (!s.F.some((q) => q.p === v) && s.held(v, p, 0.012) && v.in > p.in - 0.04 && v.out < p.out + 0.12 && v.d < 0.1))); for (const v of parts) taken.add(v.l);
    const g = grips.sort((a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h))[0], flat = g ? g.w > g.h * 1.3 : false, gu = g ? ((g.u0 + g.u1) / 2 - p.u0) / p.w : 0.5, gy = g ? ((g.y0 + g.y1) / 2 - p.y0) / p.h : 0.5, high = p.y0 > box.y0 + 1.1 || p.y0 > 1.15; let kind = 'door', hinge = gu > 0.5 ? 0 : 1;
    if (/troub|oven|myčk|dishwash/i.test(title) && !/mikrovln|microwave/i.test(title) && p.h > 0.3) kind = 'down'; else if (fridge || /mikrovln|microwave/i.test(title)) kind = 'door';
    else if (!g) { if (p.h < 0.42 && p.w > p.h * 1.15) kind = high ? 'up' : 'drawer'; else { const i = s.F.filter((q) => Math.abs(q.p.y0 - p.y0) < 0.02 && Math.abs(q.p.h - p.h) < 0.03).sort((a, b) => a.p.u0 - b.p.u0).findIndex((q) => q.p === p); hinge = i % 2; } }
    else if (flat && Math.abs(gu - 0.5) < 0.2) kind = high && gy < 0.4 ? 'up' : p.h < 0.42 || p.w > p.h * 0.95 ? 'drawer' : 'door'; else if (Math.abs(gu - 0.5) < 0.12 && p.h < 0.42 && p.w > p.h) kind = 'drawer';
    if (kind === 'door' && g && Math.abs(gu - 0.5) < 0.08) { const mate = s.F.find((q) => q.p !== p && Math.abs(q.p.y0 - p.y0) < 0.02 && (Math.abs(q.p.u0 - p.u1) < 0.02 || Math.abs(q.p.u1 - p.u0) < 0.02)); hinge = mate ? (mate.p.u0 > p.u0 ? 0 : 1) : 0; }
    fronts.push({ parts: parts.map((v) => v.l.c), side: { ax: s.ax, g: s.g }, u0: p.u0, u1: p.u1, y0: p.y0, y1: p.y1, out: p.out, in: p.in, kind, hinge, handle: g ? { u0: g.u0, u1: g.u1, y0: g.y0, y1: g.y1, out: g.out } : null, parts1: grips.map((v) => v.l.c), panel: p.l.c });
  }
  // a corner cabinet: two plates that meet at the corner open together
  if (use.length === 2 && use[0].ax !== use[1].ax) for (const f of fronts) { if (f.handle || f.gone) continue; const o = fronts.find((q) => q !== f && q.side.ax !== f.side.ax && q.handle && Math.abs(q.y0 - f.y0) < 0.03 && Math.abs(q.y1 - f.y1) < 0.03 && Math.min(Math.abs(f.u0 - q.out * q.side.g), Math.abs(f.u1 - q.out * q.side.g)) < 0.06 && Math.min(Math.abs(q.u0 - f.out * f.side.g), Math.abs(q.u1 - f.out * f.side.g)) < 0.06); if (!o) continue; o.gone = true; f.parts.push(...o.parts); f.parts1.push(...o.parts1); f.bent = { u0: o.u0, u1: o.u1, side: o.side, out: o.out, in: o.in }; f.kind = 'door'; f.hinge = Math.abs(f.u0 - o.out * o.side.g) < Math.abs(f.u1 - o.out * o.side.g) ? 1 : 0; }
  const F = fronts.filter((f) => !f.gone && (f.handle || f.bent || !some)); if (!F.length) return null; // where the others have handles, a plate without one does not open
  return t.fronts = finish(F);
  function finish(F) {
  const mine = new Set(F.flatMap((f) => f.parts)), body = L.filter((l) => !mine.has(l.c) && !l.c.glass && F.some((f) => { const s = f.side, d = s.ax ? l.b1 - l.b0 : l.a1 - l.a0, [u0, u1] = s.ax ? [l.a0, l.a1] : [l.b0, l.b1], out = s.g > 0 ? (s.ax ? l.b1 : l.a1) : -(s.ax ? l.b0 : l.a0); return d > 0.12 && u1 - u0 > 0.1 && Math.min(u1, f.u1) - Math.max(u0, f.u0) > 0.5 * (f.u1 - f.u0) && Math.min(l.y1, f.y1) - Math.max(l.y0, f.y0) > 0.5 * (f.y1 - f.y0) && out > f.in - 0.06 && l.c.area > 0.3 * (f.u1 - f.u0) * (f.y1 - f.y0); })); // the block behind the doors
  return { angle, C, S: K, box, fronts: F, body: body.map((l) => ({ c: l.c, a0: l.a0, a1: l.a1, b0: l.b0, b1: l.b1, y0: l.y0, y1: l.y1 })), rest: L.filter((l) => !mine.has(l.c) && !body.includes(l)).map((l) => l.c), appliance, L };
  }
  // a washing machine: what is round in front is the door, the small plate beside the knob is the drawer for the powder
  function washer() {
    const s = [...use].sort((a, b) => b.F.length - a.F.length)[0], round_ = s.V.filter((v) => Math.abs(v.w - v.h) < 0.03 && v.w > 0.25 && v.w < 0.62 && v.d < 0.1).sort((a, b) => b.w - a.w), r = round_[0]; if (!r) return null; const face = r.in - 0.012;
    const parts = s.V.filter((v) => v === r || (s.held(v, r, 0.02) && v.in > face && v.d < 0.09)), g = parts.filter((v) => v.w < 0.06 && v.h > v.w && v.h < 0.2).sort((a, b) => b.h - a.h)[0], u = g ? (g.u0 + g.u1) / 2 : r.u1, F = [{ parts: parts.map((v) => v.l.c), side: { ax: s.ax, g: s.g }, u0: r.u0, u1: r.u1, y0: r.y0, y1: r.y1, out: r.out, in: r.in, kind: 'door', hinge: u > (r.u0 + r.u1) / 2 ? 0 : 1, handle: null, parts1: [], panel: r.l.c, round: true }];
    return finish(F);
  }
}

/** what everything stands on: Map thing -> thing under it (or the one it hangs on); null for what stands on the floor or hangs on a wall */
export function under(things, worldOf, floor) {
  const list = [...things.values()].filter((t) => !t.gone && !t.shell), B = new Map(list.map((t) => [t, worldOf(t)])), walls = [...things.values()].filter((t) => t.shell && !t.gone).flatMap(worldOf), out = new Map();
  const flat = (b) => { const ex = Math.abs(b[4]) * b[2] + Math.abs(b[5]) * b[3], ez = Math.abs(b[5]) * b[2] + Math.abs(b[4]) * b[3]; return [b[0] - ex, b[0] + ex, b[1] - ez, b[1] + ez]; }, over = (p, q) => Math.max(0, Math.min(p[1], q[1]) - Math.max(p[0], q[0])) * Math.max(0, Math.min(p[3], q[3]) - Math.max(p[2], q[2]));
  const F = new Map(list.map((t) => [t, B.get(t).map((b) => [...flat(b), b[6], b[7]])])), W = walls.map((b) => [...flat(b), b[6], b[7]]);
  for (const t of list) {
    out.set(t, null); if (t.min[1] < floor + 0.06) continue; const f = [t.min[0], t.max[0], t.min[2], t.max[2]], area = Math.max(1e-4, (f[1] - f[0]) * (f[3] - f[2])), big = Math.max(f[1] - f[0], f[3] - f[2]) > 0.95; let best = null, most = 0;
    const touch = (q, m, e) => q[0] < m[1] + e && q[1] > m[0] - e && q[2] < m[3] + e && q[3] > m[2] - e && q[4] < m[5] + e && q[5] > m[4] - e, mine = F.get(t).length ? F.get(t) : [[...f, t.min[1], t.max[1]]]; if (/electrical|window|heating|light/.test(t.cls) && mine.some((m) => W.some((q) => touch(q, m, 0.02)))) continue; // hangs on a wall, whatever stands under it
    const near = list.filter((o) => o !== t && o.min[0] < f[1] + 0.02 && o.max[0] > f[0] - 0.02 && o.min[2] < f[3] + 0.02 && o.max[2] > f[2] - 0.02 && o.min[1] < t.max[1] + 0.02 && o.max[1] > t.min[1] - 0.04);
    for (const o of near) { let a = 0; for (const q of F.get(o)) for (const m of mine) if (Math.abs(q[5] - m[4]) < 0.03 || (m[4] < t.min[1] + 0.01 && q[5] > t.min[1] - 0.03 && q[5] < t.min[1] + 0.02)) a = Math.max(a, over(q, m)); if (a > most && o.max[1] < t.max[1] + 0.6) { most = a; best = o; } }
    if (best && most > area * (big ? 0.6 : 0.18)) { out.set(t, best); continue; } if (big) continue;
    if (mine.some((m) => W.some((q) => touch(q, m, 0.02)))) continue; // hangs on a wall
    let close = null, small = 1e9; for (const o of near) { if (!F.get(o).some((q) => mine.some((m) => touch(q, m, 0.012)))) continue; const v = (o.max[0] - o.min[0]) * (o.max[1] - o.min[1]) * (o.max[2] - o.min[2]); if (v > area * 0.05 && v < small && v > (t.max[1] - t.min[1]) * area) { small = v; close = o; } } out.set(t, close);
  }
  for (const [t] of out) { const seen = new Set([t]); let o = out.get(t); while (o) { if (seen.has(o)) { out.set(t, null); break; } seen.add(o); o = out.get(o); } } return out; // nothing may stand on itself
}
/** a thing with everything that lies on it */
export function load(t, on) { const l = [t]; for (let i = 0; i < l.length; i++) for (const [q, o] of on) if (o === l[i] && !l.includes(q)) l.push(q); return l; }

const DOOR = /^door|door_|dveř|klik|zárub|(^|\s)pant|závěs dveř|fitting/i;
/**
 * Doors of the room itself. For each: { things, parts (those that move), still (the frame), hinge: [x, z], turn: how far it is turned from closed, way: 1 | -1, w, kind: swing | slide, dir, ... }.
 * meet(o, d, want): what a ray runs into; inside(x, z): is this place in a room
 */
export function passages(things, meet, inside) {
  const T = [...things.values()].filter((t) => !t.shell && !t.gone && !t.made && !/cabinet|appliance|skř/i.test(t.cls) && (DOOR.test(t.cls) || DOOR.test(t.id + ' ' + t.title)) && !/stop|zaráž|doorbell|domácí|mat\b|rohož/i.test(t.id + ' ' + t.title)), all = T.flatMap((t) => loose(t).map((c) => ({ c, t }))), out = [], used = new Set();
  for (const q of all) { const { c } = q, h = c.hi[1] - c.lo[1]; q.h = h; if (h < 1.6 || c.glass) continue; q.a = turned([c]); const C = Math.cos(q.a), S_ = Math.sin(q.a); let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; corners([c], (x, y, z) => { const a = x * C + z * S_, b = -x * S_ + z * C; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }); const flip = b1 - b0 > a1 - a0; q.w = flip ? b1 - b0 : a1 - a0; q.d = flip ? a1 - a0 : b1 - b0; q.dir = flip ? [-S_, C] : [C, S_]; const m = [(a0 + a1) / 2, (b0 + b1) / 2]; q.mid = [m[0] * C - m[1] * S_, m[0] * S_ + m[1] * C]; q.full = c.area / 2 / (q.w * h); }
  const frames = all.filter((q) => q.w && q.w > 0.6 && q.full < 0.62), leaves = all.filter((q) => q.w && q.d <= 0.09 && q.full >= 0.62 && q.w > 0.1 && q.w < 1.4).sort((a, b) => b.c.tris.length - a.c.tris.length);
  for (const l of leaves) {
    if (used.has(l) || out.some((o) => Math.hypot(o.mid[0] - l.mid[0], o.mid[1] - l.mid[1]) < 0.35)) continue; // one leaf a door: a second plate behind it is its back
    const N = [-l.dir[1], l.dir[0]], u = (x, z) => (x - l.mid[0]) * l.dir[0] + (z - l.mid[1]) * l.dir[1], v = (x, z) => (x - l.mid[0]) * N[0] + (z - l.mid[1]) * N[1];
    const f = frames.map((q) => ({ q, r: Math.hypot(q.mid[0] - l.mid[0], q.mid[1] - l.mid[1]) })).filter((q) => q.r < 1.1).sort((a, b) => a.r - b.r)[0]?.q, F = f ?? l, dot = l.dir[0] * F.dir[0] + l.dir[1] * F.dir[1], D = dot < 0 ? F.dir.map((x) => -x) : F.dir; // D: along the wall
    const parts = [], still = []; for (const q of all) { if (used.has(q)) continue; let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; corners([q.c], (x, y, z) => { const a = u(x, z), b = v(x, z); u0 = Math.min(u0, a); u1 = Math.max(u1, a); v0 = Math.min(v0, b); v1 = Math.max(v1, b); }); const near = u1 > -l.w / 2 - 0.05 && u0 < l.w / 2 + 0.05 && v1 > -0.14 && v0 < 0.14, on = q === l || (q.h < 1.95 * 1 && near && u0 > -l.w / 2 - 0.01 && u1 < l.w / 2 + 0.012 && v0 > -l.d / 2 - 0.1 && v1 < l.d / 2 + 0.1 && !(q.h > 1.6 && q.c.tris.length <= 24) && !/hinge|pant|závěs|stop/i.test(q.t.id + ' ' + q.t.title)); q.on = on; q.u = (u0 + u1) / 2; q.v = (v0 + v1) / 2; if (on) parts.push(q); }
    const wide = (q) => Math.max(q.c.hi[0] - q.c.lo[0], q.c.hi[2] - q.c.lo[2]), mine = new Set(parts.map((q) => q.t)), named = parts.filter((q) => /handle|klik|madlo|knob|pull|koule/i.test(q.t.id + ' ' + q.t.title)), grip = (named.length ? named : parts.filter((q) => q !== l && q.h < 0.4 && wide(q) > 0.07 && q.c.lo[1] > l.c.lo[1] + 0.7 && q.c.hi[1] < l.c.lo[1] + 1.35)).sort((a, b) => Math.abs(b.u) - Math.abs(a.u))[0];
    // hinges: things called so, or a few small upright pins one above another at one end of the leaf
    const small = all.filter((q) => q !== l && q.h > 0.04 && q.h < 0.17 && wide(q) < 0.045 && Math.abs(Math.abs(q.u) - l.w / 2) < 0.07 && Math.abs(q.v) < 0.12), rows = [1, -1].map((s) => small.filter((q) => q.u * s > 0)).filter((r) => r.length > 1 && Math.max(...r.map((q) => q.c.lo[1])) - Math.min(...r.map((q) => q.c.lo[1])) > 0.5), pins = [...all.filter((q) => !q.on && /hinge|pant|závěs/i.test(q.t.id + ' ' + q.t.title)), ...rows.flat()].map((q) => ({ u: u((q.c.lo[0] + q.c.hi[0]) / 2, (q.c.lo[2] + q.c.hi[2]) / 2), v: v((q.c.lo[0] + q.c.hi[0]) / 2, (q.c.lo[2] + q.c.hi[2]) / 2) })).filter((q) => Math.abs(q.u) < l.w / 2 + 0.12 && Math.abs(q.v) < 0.2)[0];
    let turn = Math.atan2(l.dir[0] * D[1] - l.dir[1] * D[0], l.dir[0] * D[0] + l.dir[1] * D[1]); const o = { things: [...mine], parts: parts.map((q) => q.c), mid: l.mid, w: l.w, y0: l.c.lo[1], y1: l.c.hi[1], d: l.d, dir: D, frame: f && { mid: f.mid, w: f.w, d: f.d }, leaf: l.c };
    if (f && l.w < 0.45 && Math.abs(turn) < 0.1) { // a sliding door, most of it hidden in the wall
      const y = l.c.lo[1] + 1.05, c0 = [f.mid[0], y, l.mid[1]]; if (Math.abs(D[0]) < 0.5) { c0[0] = l.mid[0]; c0[2] = f.mid[1]; } const want = (t) => !mine.has(t), a = meet(c0, [D[0], 0, D[1]], want), b = meet(c0, [-D[0], 0, -D[1]], want); if (!a || !b || a.t + b.t > 1.4 || a.t + b.t < 0.45) continue; const s = Math.sign((l.mid[0] - f.mid[0]) * D[0] + (l.mid[1] - f.mid[1]) * D[1]) || 1;
      Object.assign(o, { kind: 'slide', way: -s, clear: a.t + b.t, travel: a.t + b.t - l.w + 0.02, c0 });
    } else {
      if (l.w < 0.45) continue; const jambs = f ? [1, -1].map((s) => [f.mid[0] + D[0] * s * f.w * 0.44, f.mid[1] + D[1] * s * f.w * 0.44]) : null, ends = [1, -1].map((s) => [l.mid[0] + l.dir[0] * s * l.w / 2, l.mid[1] + l.dir[1] * s * l.w / 2]);
      if (Math.abs(turn) > 0.09 && jambs) { // it stands open: hinged where it is nearest to the frame; closed it points to the other side
        let best = 9, e = 0, j = 0; ends.forEach((p, a) => jambs.forEach((q, b) => { const r = Math.hypot(p[0] - q[0], p[1] - q[1]); if (r < best) { best = r; e = a; j = b; } })); if (best > 0.35) continue; const open = [ends[1 - e][0] - ends[e][0], ends[1 - e][1] - ends[e][1]], shut = [jambs[1 - j][0] - jambs[j][0], jambs[1 - j][1] - jambs[j][1]]; turn = Math.atan2(shut[0] * open[1] - shut[1] * open[0], shut[0] * open[0] + shut[1] * open[1]);
        const n = [-open[1], open[0]], k = Math.hypot(...n), back = Math.sign(turn) * l.d / 2 / k; Object.assign(o, { kind: 'swing', hinge: [ends[e][0] - n[0] * back, ends[e][1] - n[1] * back], turn, way: Math.sign(turn) }); // the pin is at the edge of the side it opens to
      } else { // closed: hinged away from the handle, and it opens to the side where its hinges are, or into the room
        const e = pins ? (pins.u > 0 ? 0 : 1) : grip ? (grip.u > 0 ? 1 : 0) : 0, side = pins ? Math.sign(pins.v) : inside(l.mid[0] + N[0] * 0.5, l.mid[1] + N[1] * 0.5) ? 1 : -1, s = e ? -1 : 1; // s: which end the hinge is at
        Object.assign(o, { kind: 'swing', hinge: [ends[e][0] + N[0] * side * l.d / 2, ends[e][1] + N[1] * side * l.d / 2], turn: 0, way: side * -s });
      }
    }
    o.still = all.filter((q) => mine.has(q.t) && !q.on).map((q) => q.c); for (const q of parts) used.add(q); const n = [-D[1], D[0]], P = f?.mid ?? l.mid; o.sides = [1, -1].map((s) => inside(P[0] + n[0] * 0.45 * s, P[1] + n[1] * 0.45 * s)); o.wall = n; o.at = P; out.push(o);
  }
  return out;
}
