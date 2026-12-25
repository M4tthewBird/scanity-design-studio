// Live-lit room, solid things. Every object of a model gets a case: a few boxes made from its shape by itself, whatever the room is. Cases never go into
// each other: a piece of furniture stops at them and slides along. Where there is room for a piece, it can also be put down behind what stands in its way.
// What reaches into something in the model already may come out of it, never deeper.
const CELLS = [0.045, 0.07, 0.1], MANY = 20, STEP = 0.05, FULL = 0.75; let GAP = 0.008; // size of the cells a case is made from: larger ones for a round or soft thing that would need more than MANY boxes; what furniture goes over (rugs, sills), how full a box has to be, the gap left between two cases (m)

// ---------- once for a room, in a worker: cases ----------
// parts: { label, V: 8 numbers a corner, I }, grid: points inside the room; the answer: for every object a list of boxes [x, z, half length, half width, cos, sin, bottom, top]
export function build({ parts, floor, grid }) {
  const groups = new Map(), low = floor + STEP; let top = low; parts.forEach((p) => { if (!groups.has(p.label)) groups.set(p.label, { shell: p.shell, parts: [] }); groups.get(p.label).parts.push(p); for (let q = 1; q < p.V.length; q += 8) top = Math.max(top, p.V[q]); });
  const air = [], { lo, n, step } = grid; for (let z = 0; z < n[2]; z++) for (let y = 0; y < n[1]; y++) for (let x = 0; x < n[0]; x++) if (grid.in[x + n[0] * (y + n[1] * z)]) air.push([lo[0] + x * step, lo[1] + y * step, lo[2] + z * step]);
  const out = []; for (const [id, g] of groups) { const l = []; for (const [c, s, T] of sides(g.parts)) { let b = []; for (const cell of CELLS) { b = boxes(T, c, s, low, top, air, cell); if (b.length <= MANY || b.large) break; } l.push(...b); } if (l.length) out.push({ id, shell: !!g.shell, boxes: l }); }
  return out;
}
// the triangles of an object sorted by the way its sides look: a turned desk gets turned boxes, a wall at an angle as well. [cos, sin, corners of triangles]
function sides(parts) {
  const A = new Float64Array(90), ang = []; let all = 0, count = 0; for (const { V, I } of parts) for (let i = 0; i < I.length; i += 3, count++) {
    const [p, q, r] = [I[i] * 8, I[i + 1] * 8, I[i + 2] * 8], ux = V[q] - V[p], uy = V[q + 1] - V[p + 1], uz = V[q + 2] - V[p + 2], vx = V[r] - V[p], vy = V[r + 1] - V[p + 1], vz = V[r + 2] - V[p + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, h = Math.hypot(nx, nz);
    if (h < 2 * Math.abs(ny) || h < 1e-9) { ang.push(-1); continue; } const a = (Math.atan2(nz, nx) * 180 / Math.PI + 360) % 90; ang.push(a); A[Math.floor(a) % 90] += h; all += h; }
  const near = (a, b) => Math.abs(((a - b) % 90 + 135) % 90 - 45), peak = () => { let best = 0, at = 0; for (let a = 0; a < 90; a++) { const v = A[(a + 89) % 90] + A[a] + A[(a + 1) % 90]; if (v > best) { best = v; at = a; } } let x = 0, w = 0; for (let k = -1; k <= 1; k++) { const v = A[(at + k + 90) % 90]; x += v * (at + k + 0.5); w += v; } return [w ? x / w : 0, best]; };
  const ways = []; while (ways.length < 3) { const [a, v] = peak(); if (ways.length && v < all * 0.2) break; ways.push(a); for (let b = 0; b < 90; b++) if (near(b + 0.5, a) < 5) A[b] = 0; if (!all) break; }
  const fine = ways.map((w) => { let x = 0, k = 0; for (const a of ang) if (a >= 0 && near(a, w) < 1.5) { x += ((a - w) % 90 + 135) % 90 - 45; k++; } return w + (k ? x / k : 0); }), T = ways.map(() => []); let t = 0;
  for (const { V, I } of parts) for (let i = 0; i < I.length; i += 3, t++) { let w = 0; if (ang[t] >= 0) for (let k = 1; k < ways.length; k++) if (near(ang[t], ways[k]) < 4 && near(ang[t], ways[k]) < near(ang[t], ways[0])) w = k; T[w].push(V, I[i] * 8, I[i + 1] * 8, I[i + 2] * 8); }
  return T.map((l, k) => [Math.cos(fine[k] * Math.PI / 180), Math.sin(fine[k] * Math.PI / 180), l]);
}
// boxes round triangles: the shape is drawn into cells, hollow things are filled, full cells are put together and every box is drawn in to the shape again
function boxes(T, c, s, low, top, air, CELL) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], P = []; // points on the triangles in the directions of the object
  for (let t = 0; t < T.length; t += 4) {
    const V = T[t], [p, q, r] = [T[t + 1], T[t + 2], T[t + 3]]; if (Math.max(V[p + 1], V[q + 1], V[r + 1]) < low || Math.min(V[p + 1], V[q + 1], V[r + 1]) > top) continue;
    const ux = V[q] - V[p], uy = V[q + 1] - V[p + 1], uz = V[q + 2] - V[p + 2], vx = V[r] - V[p], vy = V[r + 1] - V[p + 1], vz = V[r + 2] - V[p + 2], n = Math.max(1, Math.ceil(Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(ux - vx, uy - vy, uz - vz)) / (CELL * 0.5)));
    for (let i = 0; i <= n; i++) for (let j = 0; i + j <= n; j++) { const a = i / n, b = j / n, y = V[p + 1] + a * uy + b * vy; if (y < low || y > top) continue; const x = V[p] + a * ux + b * vx, z = V[p + 2] + a * uz + b * vz, X = c * x + s * z, Z = -s * x + c * z; P.push(X, y, Z); if (X < lo[0]) lo[0] = X; if (X > hi[0]) hi[0] = X; if (y < lo[1]) lo[1] = y; if (y > hi[1]) hi[1] = y; if (Z < lo[2]) lo[2] = Z; if (Z > hi[2]) hi[2] = Z; }
  }
  const out = []; if (!P.length) return out; out.large = Math.max(hi[0] - lo[0], hi[2] - lo[2]) > 3.2;
  const n = lo.map((l, k) => Math.max(1, Math.ceil((hi[k] - l) / CELL - 1e-6))), e = lo.map((l, k) => Math.max(1e-6, (hi[k] - l) / n[k])), [nx, ny, nz] = n, N = nx * ny * nz, F = new Uint8Array(N), B = new Float32Array(N * 6); // F: 1 surface, 2 inside; B: the part of a cell the shape takes up
  for (let i = 0; i < P.length; i += 3) { const x = Math.min(nx - 1, Math.floor((P[i] - lo[0]) / e[0])), y = Math.min(ny - 1, Math.floor((P[i + 1] - lo[1]) / e[1])), z = Math.min(nz - 1, Math.floor((P[i + 2] - lo[2]) / e[2])), k = x + nx * (y + ny * z), b = k * 6; if (!F[k]) { F[k] = 1; B[b] = B[b + 1] = P[i]; B[b + 2] = B[b + 3] = P[i + 1]; B[b + 4] = B[b + 5] = P[i + 2]; } else for (let a = 0; a < 3; a++) { const v = P[i + a]; if (v < B[b + a * 2]) B[b + a * 2] = v; else if (v > B[b + a * 2 + 1]) B[b + a * 2 + 1] = v; } }
  // the inside: in every layer what cannot be got to from outside; the air of the room is never the inside of its walls
  const seeds = Array.from({ length: ny }, () => []); for (const [x, y, z] of air) { const i = Math.floor((c * x + s * z - lo[0]) / e[0]), k = Math.floor((-s * x + c * z - lo[2]) / e[2]); if (i >= 0 && k >= 0 && i < nx && k < nz) for (const l of seeds) l.push(i + nx * k); }
  const open = new Uint8Array(nx * nz), st = []; for (let y = 0; y < ny; y++) {
    open.fill(0); st.length = 0; const go = (i, k) => { if (i < 0 || k < 0 || i >= nx || k >= nz) return; const a = i + nx * k; if (open[a] || F[i + nx * (y + ny * k)]) return; open[a] = 1; st.push(a); }; for (let i = 0; i < nx; i++) { go(i, 0); go(i, nz - 1); } for (let k = 0; k < nz; k++) { go(0, k); go(nx - 1, k); } for (const a of seeds[y]) go(a % nx, Math.floor(a / nx));
    while (st.length) { const a = st.pop(), i = a % nx, k = (a - i) / nx; go(i - 1, k); go(i + 1, k); go(i, k - 1); go(i, k + 1); } for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) if (!open[i + nx * k] && !F[i + nx * (y + ny * k)]) F[i + nx * (y + ny * k)] = 2;
  }
  const mx = nx + 1, my = ny + 1, S = new Int32Array(mx * my * (nz + 1)), sum = (b) => { const at = (x, y, z) => S[x + mx * (y + my * z)]; return at(b[1], b[3], b[5]) - at(b[0], b[3], b[5]) - at(b[1], b[2], b[5]) - at(b[1], b[3], b[4]) + at(b[0], b[2], b[5]) + at(b[0], b[3], b[4]) + at(b[1], b[2], b[4]) - at(b[0], b[2], b[4]); };
  for (let z = 1; z <= nz; z++) for (let y = 1; y <= ny; y++) for (let x = 1; x <= nx; x++) { const i = x + mx * (y + my * z); S[i] = (F[x - 1 + nx * (y - 1 + ny * (z - 1))] ? 1 : 0) + S[i - 1] + S[i - mx] + S[i - mx * my] - S[i - 1 - mx] - S[i - 1 - mx * my] - S[i - mx - mx * my] + S[i - 1 - mx - mx * my]; }
  const left = []; for (let i = 0; i < N; i++) if (F[i]) left.push(i); const done = new Uint8Array(N), size = (b) => (b[1] - b[0]) * (b[3] - b[2]) * (b[5] - b[4]), ORDER = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]; let rnd = 12345, made = 0; const own = [];
  const grow = (i) => { const x = i % nx, r = (i - x) / nx, y = r % ny, z = (r - y) / ny; let best = null, most = 0; for (const o of ORDER) { const b = [x, x + 1, y, y + 1, z, z + 1]; for (let more = true; more;) { more = false; for (const a of o) for (const d of [0, 1]) for (;;) { const f = b.slice(); if (d) { if (b[a * 2 + 1] >= n[a]) break; f[a * 2] = b[a * 2 + 1]; f[a * 2 + 1]++; } else { if (!b[a * 2]) break; f[a * 2 + 1] = b[a * 2]; f[a * 2]--; } if (sum(f) < FULL * size(f)) break; b[a * 2 + d] += d ? 1 : -1; more = true; } } if (size(b) > most) { most = size(b); best = b; } } return best; };
  while (left.length && made < 600) {
    let best = null; for (let k = 0; k < 14 && left.length; k++) { rnd = rnd * 16807 % 2147483647; const j = rnd % left.length, i = left[j]; if (done[i]) { left[j] = left[left.length - 1]; left.pop(); k--; continue; } const b = grow(i); if (!best || size(b) > size(best)) best = b; } if (!best) break;
    const t = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9]; let any = false; for (let z = best[4]; z < best[5]; z++) for (let y = best[2]; y < best[3]; y++) for (let x = best[0]; x < best[1]; x++) { const i = x + nx * (y + ny * z); done[i] = 1; if (F[i] !== 1) continue; any = true; for (let a = 0; a < 3; a++) { if (B[i * 6 + a * 2] < t[a * 2]) t[a * 2] = B[i * 6 + a * 2]; if (B[i * 6 + a * 2 + 1] > t[a * 2 + 1]) t[a * 2 + 1] = B[i * 6 + a * 2 + 1]; } }
    if (!any) continue; const o = own.find(({ was }) => [0, 1, 2].every((a) => t[a * 2] > was[a * 2] - CELL / 3 && t[a * 2 + 1] < was[a * 2 + 1] + CELL / 3)); if (!o) { own.push({ was: t, t: t.slice() }); made++; continue; } // what hardly reaches out of another box makes that one a little larger
    for (let a = 0; a < 3; a++) { o.t[a * 2] = Math.min(o.t[a * 2], t[a * 2]); o.t[a * 2 + 1] = Math.max(o.t[a * 2 + 1], t[a * 2 + 1]); }
  }
  for (const { t } of own) { const X = (t[0] + t[1]) / 2, Z = (t[4] + t[5]) / 2; out.push([c * X - s * Z, s * X + c * Z, Math.max(0.005, (t[1] - t[0]) / 2), Math.max(0.005, (t[5] - t[4]) / 2), c, s, t[2] < low + CELL / 2 ? low : t[2], Math.max(t[2] + 0.01, t[3])]); } return out; // what goes on under the height that furniture steps over starts right there
}
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) self.onmessage = (e) => self.postMessage(build(e.data));

// ---------- every time something is moved ----------
// things: Map of all things ({ id, title, shell, piv, x, y, z, rot, gone, cases? }), grid: points inside the room. A group ({ th, base, piv, x, y, z, rot }) is taken in hand,
// moved and turned; everything else stands still meanwhile
export function solid(cases, { things, grid, inner }) {
  const W = 0.11, R = 0.5, UP = 99, shapes = new Map(cases.map((o) => [o.id, o.boxes])), boxesOf = (t) => t.cases ?? shapes.get(t.id) ?? [];
  // a box of a thing that stands at x, z, turned by rot
  const at = (b, piv, x, y, z, rot) => { const c = Math.cos(rot), s = Math.sin(rot), rx = b[0] - piv[0], rz = b[1] - piv[2]; return [piv[0] + x + c * rx + s * rz, piv[2] + z - s * rx + c * rz, b[2], b[3], c * b[4] + s * b[5], c * b[5] - s * b[4], b[6] + y, b[7] + y]; };
  const worldOf = (t) => boxesOf(t).map((b) => at(b, t.piv, t.x, t.y, t.z, t.rot)), nameOf = (t) => t.shell ? 'zeď' : t.title || '';
  let me = null, own = [], still = [], cells = new Map(), reach = 0.05, join = new Map(), outer = false, mark = 0, worst = 0, wx = 0, wz = 0; const hit = new Set(), key = (i, k) => i + 512 + 4096 * (k + 512), EDGE = { id: '', title: '', piv: [0, 0, 0] };

  function index(skip) { // everything that stands still, sorted into squares
    const [[x0, x1], , [z0, z1]] = inner; still = []; cells = new Map();
    for (const b of [[x0 - W - 5, 0, 5, 99], [x1 + W + 5, 0, 5, 99], [0, z0 - W - 5, 99, 5], [0, z1 + W + 5, 99, 5]]) still.push({ b: [...b, 1, 0, -UP, UP], of: EDGE, r: 99, mark: 0 }); // round the room there is nothing to stand on
    for (const t of things.values()) if (!t.gone && !skip.has(t)) for (const b of worldOf(t)) still.push({ b, of: t, r: Math.hypot(b[2], b[3]), mark: 0 });
    for (const q of still.slice(4)) { const [x, z, hx, hz, c, s] = q.b, ex = Math.abs(c) * hx + Math.abs(s) * hz, ez = Math.abs(s) * hx + Math.abs(c) * hz; for (let i = Math.floor((x - ex) / R); i <= Math.floor((x + ex) / R); i++) for (let k = Math.floor((z - ez) / R); k <= Math.floor((z + ez) / R); k++) { const a = key(i, k); if (!cells.has(a)) cells.set(a, []); cells.get(a).push(q); } }
  }

  // how deep two boxes are in each other seen from above, and the shortest way out for the first one. fx, fz: how the first one has come here; it goes back on the side it came from
  function deep(ax, az, ahx, ahz, ac, as, bx, bz, bhx, bhz, bc, bs, fx, fz) {
    const dx = ax - bx, dz = az - bz, cc = Math.abs(ac * bc + as * bs), ss = Math.abs(ac * bs - as * bc); let best = 1e9, came = 1e9, ox = 0, oz = 0, cx = 0, cz = 0;
    for (let k = 0; k < 4; k++) {
      const nx = k === 0 ? bc : k === 1 ? -bs : k === 2 ? ac : -as, nz = k === 0 ? bs : k === 1 ? bc : k === 2 ? as : ac, r = k < 2 ? (k ? bhz + ahx * ss + ahz * cc : bhx + ahx * cc + ahz * ss) : k === 2 ? ahx + bhx * cc + bhz * ss : ahz + bhx * ss + bhz * cc, d = dx * nx + dz * nz, o = r - Math.abs(d); if (o <= -GAP) return 0;
      const g = d < 0 ? -1 : 1; if (o < best) { best = o; ox = nx * g; oz = nz * g; } if (fx || fz) { const p = d - fx * nx - fz * nz, h = p < 0 ? -1 : 1, out = r - d * h; if (Math.abs(p) > r - 0.001 && out < came) { came = out; cx = nx * h; cz = nz * h; } }
    }
    if (came < 1e8) { deep.x = cx; deep.z = cz; return came + GAP; } deep.x = ox; deep.z = oz; return best + GAP;
  }

  // the group at a place: is it in anything? keeps the worst touch and the way out of it. drop: put down from above, nothing may reach over its lower side; seen: called for every touch; moved: only what is not where the model has it
  function test(x, z, rot, { drop = false, fx = 0, fz = 0, seen = null, moved = false } = {}) {
    const m = me, c = Math.cos(rot), s = Math.sin(rot), px = m.piv[0] + x, pz = m.piv[2] + z, y = m.y || 0; worst = 0; if (drop) hit.clear();
    const look = (b, ax, az, a, ac, as, of) => { if (a[6] + y > b[7] - 0.002 || (drop && !of.shell ? UP : a[7] + y) < b[6] + 0.002) return; /* the ceiling is over everything */ let d = deep(ax, az, a[2], a[3], ac, as, b[0], b[1], b[2], b[3], b[4], b[5], fx, fz); if (d <= 0) return; if (seen) return seen(of, d); if (!drop) d -= join.get(of) ?? 0; if (d <= 1e-5) return; hit.add(of); if (d > worst) { worst = d; wx = deep.x; wz = deep.z; } };
    for (const a of own) {
      const ax = px + c * a[0] + s * a[1], az = pz - s * a[0] + c * a[1], ac = c * a[4] + s * a[5], as = c * a[5] - s * a[4], ar = Math.hypot(a[2], a[3]) + GAP;
      if (!moved) for (let k = 0; k < 4; k++) look(still[k].b, ax, az, a, ac, as, EDGE);
      mark++; for (let i = Math.floor((ax - ar) / R); i <= Math.floor((ax + ar) / R); i++) for (let k = Math.floor((az - ar) / R); k <= Math.floor((az + ar) / R); k++) { const l = cells.get(key(i, k)); if (l) for (const q of l) { if (q.mark === mark) continue; q.mark = mark; if (moved && !q.of.made && !q.of.x && !q.of.z && !q.of.rot) continue; const b = q.b; if ((ax - b[0]) ** 2 + (az - b[1]) ** 2 < (ar + q.r) ** 2) look(b, ax, az, a, ac, as, q.of); } }
    } return worst;
  }
  function out(x, z, rot, tries, most, from, drop) { // a little aside from what it has run into; from: the free place it comes from
    const X = x, Z = z; for (let t = 0; t < tries; t++) { if (test(x, z, rot, { drop, fx: from ? x - from[0] : 0, fz: from ? z - from[1] : 0 }) <= 0) return [x, z]; x += wx * (worst + 2e-5); z += wz * (worst + 2e-5); if (Math.hypot(x - X, z - Z) > most) return null; } return null;
  }
  const within = (x, z, rot) => { const now = new Map(); test(x, z, rot, { seen: (t, d) => now.set(t, Math.max(now.get(t) || 0, d + 0.001)) }); return now; };
  const apart = () => { const now = within(me.x, me.z, me.rot); for (const [t, was] of join) { const d = now.get(t); if (!d) join.delete(t); else if (d < was) join.set(t, d); } }; // as it comes out the way back closes
  const lit = (x, z) => { const { lo, n, step } = grid, i = Math.floor((x - lo[0]) / step), k = Math.floor((z - lo[2]) / step); for (let y = 0; y < Math.min(n[1], Math.ceil(1.5 / step)); y++) for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { const u = i + a, v = k + b; if (u >= 0 && v >= 0 && u < n[0] && v < n[2] && grid.in[u + n[0] * (y + n[1] * v)]) return true; } return false; }; // is this place in the room?
  const inRoom = (x, z) => lit(me.piv[0] + x, me.piv[2] + z), names = () => [...new Set([...hit].map(nameOf))];
  const take = (g) => { // what it is in already, it may come out of, never deeper
    me = g; const base = g.base ?? new Map(g.th.map((t) => [t, t])); own = []; for (const [t, p] of base) for (const b of boxesOf(t)) { const w = at(b, t.piv, p.x, p.y, p.z, p.rot); w[0] -= g.piv[0]; w[1] -= g.piv[2]; own.push(w); }
    reach = Math.max(0.05, ...own.map((b) => Math.hypot(b[0], b[1]) + Math.hypot(b[2], b[3]))); index(new Set([...g.th, ...(g.skip ?? [])])); join = new Map(); join = within(g.x, g.z, g.rot); outer = !inRoom(g.x, g.z);
  };
  return {
    // Towards x, z. Where there is room for it, it is put down; otherwise it slides as near as it gets, or to a free place close by, whichever is nearer.
    // Returns whether it has moved. A long way along things may take more than one frame: `more` says it is not over
    more: false, take, let: () => { me = null; }, gap: (v) => { GAP = v; me = null; }, // cupboards stand closer to each other than chairs
     move(m, tx, tz, budget = Infinity) {
      if (me !== m) take(m); const [[x0, x1], , [z0, z1]] = inner, t0 = budget < Infinity ? performance.now() : 0, fromX = m.x, fromZ = m.z, rot = m.rot; this.more = false; tx = Math.min(x1 - m.piv[0], Math.max(x0 - m.piv[0], tx)); tz = Math.min(z1 - m.piv[2], Math.max(z0 - m.piv[2], tz));
      const put = (x, z) => { m.x = x; m.z = z; const did = x !== fromX || z !== fromZ; if (did) apart(); return did; }, room = (x, z) => outer || inRoom(x, z); if (room(tx, tz) && test(tx, tz, rot, { drop: true }) <= 0) return put(tx, tz);
      let x = fromX, z = fromZ, go = 0.03; for (let g = 0; g < 2000; g++) {
        const rx = tx - x, rz = tz - z, left = Math.hypot(rx, rz); if (left < 0.0005) break; if ((g & 3) === 3 && budget < Infinity && performance.now() - t0 > budget) { this.more = true; break; }
        const d = Math.min(go, left), o = out(x + rx / left * d, z + rz / left * d, rot, 8, d * 1.5 + 0.002, [x, z], false); if (o && Math.hypot(tx - o[0], tz - o[1]) < left - d * 0.02) { [x, z] = o; go = Math.min(0.03, go * 2); } else if ((go /= 3) < 0.0008) break;
      }
      const far = Math.hypot(tx - x, tz - z); if (!this.more && far > 0.15) { const o = out(tx, tz, rot, 12, Math.min(0.4, far - 0.1), null, true); if (o && room(o[0], o[1])) [x, z] = o; } return put(x, z);
    },
    // turns by an angle; near a wall it steps aside to make room. Returns null, or what is in the way when there is no room at all
    turn(m, angle) {
      if (me !== m) take(m); const n = Math.max(1, Math.ceil(Math.abs(angle) * reach / 0.02)); let x = m.x, z = m.z; for (let i = 1; i <= n; i++) { hit.clear(); const o = out(x, z, m.rot + angle * i / n, 30, 0.12, null, false); if (!o || Math.hypot(o[0] - m.x, o[1] - m.z) > 0.4) return names(); [x, z] = o; } m.x = x; m.z = z; m.rot += angle; apart(); return null;
    },
    // what stands in a place that a thing would like to go to: names; moved: only things that have been moved there. deeper: how much of a touch does not matter
    stands(g, x, z, rot, { moved = false, deeper = 0.004 } = {}) { if (me !== g) take(g); const l = new Map(), j = join; join = new Map(); test(x, z, rot, { moved, seen: (t, d) => { if (d > deeper + GAP) l.set(t, d); } }); join = j; return [...l.keys()]; },
    boxesOf, worldOf, nameOf, shapes,
  };
}
