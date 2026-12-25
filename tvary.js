// Design studio: shapes of things made while editing. A corner is 8 numbers (place, normal, place in the picture), all in metres.
// A mesh collects parts by their role (front, body, handle...) and by the joint they move with (a door on its hinge).
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };

export function sculpt() {
  const parts = new Map(); // role|joint -> { role, joint, V, I }
  let joint;
  const of = (role) => { const k = role + '|' + (joint ?? ''); if (!parts.has(k)) parts.set(k, { role, joint, V: [], I: [] }); return parts.get(k); };
  // flat picture of a side: across the side and up it; turn: the picture lies the other way (grain across a drawer)
  const lay = (p, n, turn) => { const a = Math.abs(n[0]), b = Math.abs(n[1]), c = Math.abs(n[2]), q = b > a && b > c ? [p[0], p[2]] : a > c ? [p[2], p[1]] : [p[0], p[1]]; return turn ? [q[1], q[0]] : q; };
  const put = (m, p, n, turn) => { m.V.push(...p, ...n, ...lay(p, n, turn)); return m.V.length / 8 - 1; };
  const M = {
    parts, at: (j) => { joint = j; return M; }, // what follows moves with this joint
    // a board or a block; r: how much its edges are cut off, so that they catch the light
    box(role, lo, hi, { r = 0.0012, turn = false } = {}) {
      const m = of(role), s = lo.map((v, k) => hi[k] - v); if (s.some((v) => v < 1e-5)) return M; r = Math.min(r, ...s.map((v) => v * 0.4));
      if (r < 2e-4) { for (let a = 0; a < 3; a++) for (const g of [-1, 1]) { const n = [0, 0, 0]; n[a] = g; const b = (a + 1) % 3, c = (a + 2) % 3, q = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => { const p = []; p[a] = g < 0 ? lo[a] : hi[a]; p[b] = u ? hi[b] : lo[b]; p[c] = v ? hi[c] : lo[c]; return put(m, p, n, turn); }); m.I.push(...(g > 0 ? [q[0], q[1], q[2], q[0], q[2], q[3]] : [q[0], q[2], q[1], q[0], q[3], q[2]])); } return M; }
      const id = {}; for (let i = 0; i < 8; i++) for (let a = 0; a < 3; a++) { const p = [0, 1, 2].map((k) => { const h = (i >> k) & 1, v = h ? hi[k] : lo[k]; return k === a ? v : v + (h ? -r : r); }), n = [0, 0, 0]; n[a] = (i >> a) & 1 ? 1 : -1; id[i * 3 + a] = put(m, p, n, turn); }
      const tri = (a, b, c, out) => { const P = (i) => m.V.slice(i * 8, i * 8 + 3), n = cross(P(b).map((v, k) => v - P(a)[k]), P(c).map((v, k) => v - P(a)[k])); m.I.push(...(n[0] * out[0] + n[1] * out[1] + n[2] * out[2] > 0 ? [a, b, c] : [a, c, b])); }, quad = (a, b, c, d, out) => { tri(a, b, c, out); tri(a, c, d, out); };
      for (let a = 0; a < 3; a++) for (const g of [0, 1]) { const b = 1 << (a + 1) % 3, c = 1 << (a + 2) % 3, o = g << a, n = [0, 0, 0]; n[a] = g ? 1 : -1; quad(...[o, o | b, o | b | c, o | c].map((i) => id[i * 3 + a]), n); }
      for (let a = 0; a < 3; a++) { const b = (a + 1) % 3, c = (a + 2) % 3; for (let u = 0; u < 2; u++) for (let v = 0; v < 2; v++) { const i = (u << b) | (v << c), j = i | (1 << a), n = [0, 0, 0]; n[b] = u ? 1 : -1; n[c] = v ? 1 : -1; quad(id[i * 3 + b], id[j * 3 + b], id[j * 3 + c], id[i * 3 + c], n); } }
      for (let i = 0; i < 8; i++) tri(id[i * 3], id[i * 3 + 1], id[i * 3 + 2], [0, 1, 2].map((k) => ((i >> k) & 1 ? 1 : -1))); return M;
    },
    // a round bar or a disc from a to b; ends closed; r1: another radius at b; seg: how many sides
    rod(role, a, b, r, { r1 = r, seg = 18, caps = true, soft = 0 } = {}) {
      const m = of(role), d = unit(b.map((v, k) => v - a[k])), u = unit(cross(Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], d)), w = cross(d, u), ring = (c, rad, n) => Array.from({ length: seg + 1 }, (_, i) => { const t = i / seg * 2 * Math.PI, e = u.map((v, k) => v * Math.cos(t) + w[k] * Math.sin(t)); return put(m, c.map((v, k) => v + e[k] * rad), n ?? e); });
      const join = (p, q) => { for (let i = 0; i < seg; i++) m.I.push(p[i], p[i + 1], q[i + 1], p[i], q[i + 1], q[i]); }, s = Math.min(soft, r * 0.5, r1 * 0.5), A = a.map((v, k) => v + d[k] * s), Z = b.map((v, k) => v - d[k] * s); join(ring(A, r), ring(Z, r1));
      if (caps) for (const [c, C, rad, g] of [[a, A, r, -1], [b, Z, r1, 1]]) { const n = d.map((v) => v * g); if (s) { const p = ring(C, rad), q = ring(c, rad - s, n); if (g > 0) join(p, q); else join(q, p); } const q = ring(c, rad - s, n), o = put(m, c, n); for (let i = 0; i < seg; i++) m.I.push(...(g > 0 ? [o, q[i], q[i + 1]] : [o, q[i + 1], q[i]])); } return M;
    },
    // a tube along a line of points
    tube(role, P, r, { seg = 14, caps = true, flat = 1 } = {}) {
      const m = of(role), n = P.length, rows = []; let u = null; for (let i = 0; i < n; i++) {
        const d = unit([0, 1, 2].map((k) => P[Math.min(n - 1, i + 1)][k] - P[Math.max(0, i - 1)][k])); if (!u) u = unit(cross(Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], d)); else { const q = u[0] * d[0] + u[1] * d[1] + u[2] * d[2]; u = unit(u.map((v, k) => v - d[k] * q)); } const w = cross(d, u);
        rows.push(Array.from({ length: seg + 1 }, (_, j) => { const t = j / seg * 2 * Math.PI, e = u.map((v, k) => v * Math.cos(t) + w[k] * Math.sin(t) * flat); return put(m, P[i].map((v, k) => v + e[k] * r), unit(e)); }));
      }
      for (let i = 0; i + 1 < n; i++) for (let j = 0; j < seg; j++) m.I.push(rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i][j], rows[i + 1][j + 1], rows[i + 1][j]);
      if (caps) for (const [i, g] of [[0, -1], [n - 1, 1]]) { const d = unit([0, 1, 2].map((k) => P[Math.min(n - 1, i + 1)][k] - P[Math.max(0, i - 1)][k])).map((v) => v * g), q = rows[i].map((c) => put(m, m.V.slice(c * 8, c * 8 + 3), d)), o = put(m, P[i], d); for (let j = 0; j < seg; j++) m.I.push(...(g > 0 ? [o, q[j], q[j + 1]] : [o, q[j + 1], q[j]])); } return M;
    },
    // a flat ring facing forward (+z)
    ring(role, c, r0, r1, { seg = 36, n = [0, 0, 1] } = {}) { const m = of(role), q = []; for (let i = 0; i <= seg; i++) { const t = i / seg * 2 * Math.PI; for (const r of [r0, r1]) q.push(put(m, n[1] ? [c[0] + Math.cos(t) * r, c[1], c[2] - Math.sin(t) * r] : [c[0] + Math.cos(t) * r, c[1] + Math.sin(t) * r, c[2]], n)); } for (let i = 0; i < seg; i++) m.I.push(q[i * 2], q[i * 2 + 1], q[i * 2 + 3], q[i * 2], q[i * 2 + 3], q[i * 2 + 2]); return M; },
    // any flat quad, its corners against the clock as seen from in front
    quad(role, a, b, c, d) { const m = of(role), n = unit(cross(b.map((v, k) => v - a[k]), d.map((v, k) => v - a[k]))), q = [a, b, c, d].map((p) => put(m, p, n)); m.I.push(q[0], q[1], q[2], q[0], q[2], q[3]); return M; },
    // a body drawn up from an outline (x, z against the clock from above) between two heights
    prism(role, P, y0, y1) { const n = P.length, m = of(role); for (let i = 0; i < n; i++) { const [a, b] = [P[i], P[(i + 1) % n]]; M.quad(role, [b[0], y0, b[1]], [a[0], y0, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]]); } for (const [y, g] of [[y0, -1], [y1, 1]]) { const q = P.map((p) => put(m, [p[0], y, p[1]], [0, g, 0])); for (let i = 1; i + 1 < n; i++) m.I.push(...(g > 0 ? [q[0], q[i + 1], q[i]] : [q[0], q[i], q[i + 1]])); } return M; },
    // a body turned round an upright line through c = [x, y, z]: P = [radius, height] from the bottom up; where it bends by more than `crisp` degrees there is an edge. squash: narrower along z
    lathe(role, c, P, { seg = 40, crisp = 32, squash = 1, turns = 1 } = {}) {
      const m = of(role), n = P.length - 1, N = []; for (let i = 0; i < n; i++) { const d = [P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]], l = Math.hypot(...d) || 1; N.push([d[1] / l, -d[0] / l]); } const soft = (a, b) => a && b && a[0] * b[0] + a[1] * b[1] > Math.cos(crisp * Math.PI / 180), mix = (a, b) => { const s = [a[0] + b[0], a[1] + b[1]], l = Math.hypot(...s) || 1; return [s[0] / l, s[1] / l]; };
      const ring = (p, q) => Array.from({ length: seg + 1 }, (_, i) => { const t = i / seg * 2 * Math.PI * turns, x = Math.cos(t), z = Math.sin(t) * squash; return put(m, [c[0] + p[0] * x, c[1] + p[1], c[2] + p[0] * z], unit([q[0] * x, q[1], q[0] * Math.sin(t) / squash])); }); let last = null;
      for (let i = 0; i < n; i++) { const a = soft(N[i - 1], N[i]) ? last : ring(P[i], N[i]), b = ring(P[i + 1], soft(N[i], N[i + 1]) ? mix(N[i], N[i + 1]) : N[i]); for (let j = 0; j < seg; j++) { if (P[i][0] > 1e-6) m.I.push(a[j], b[j], a[j + 1]); if (P[i + 1][0] > 1e-6) m.I.push(b[j], b[j + 1], a[j + 1]); } last = b; } return M;
    },
    ball(role, c, r, { seg = 28, from = 0, to = 180, squash = 1 } = {}) { const k = Math.max(4, Math.round((to - from) / 180 * seg / 2)); return M.lathe(role, c, Array.from({ length: k + 1 }, (_, i) => { const a = (from + (to - from) * i / k - 90) * Math.PI / 180; return [Math.max(0, Math.cos(a) * r), Math.sin(a) * r * squash]; }), { seg, crisp: 60 }); },
    // a mesh with its own places in the picture (leaves): corners of 8 numbers. A normal of zero is worked out from the sides that meet there
    mesh(role, V, I) { const m = of(role), o = m.V.length / 8; m.raw = true; const N = new Float64Array(V.length / 8 * 3); let any = false; for (let i = 0; i < V.length; i += 8) if (!V[i + 3] && !V[i + 4] && !V[i + 5]) { any = true; break; } if (any) { for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i] * 8, I[i + 1] * 8, I[i + 2] * 8], n = cross([V[b] - V[a], V[b + 1] - V[a + 1], V[b + 2] - V[a + 2]], [V[c] - V[a], V[c + 1] - V[a + 1], V[c + 2] - V[a + 2]]); for (const q of [a, b, c]) for (let k = 0; k < 3; k++) N[q / 8 * 3 + k] += n[k]; } }
      for (let i = 0; i < V.length; i += 8) { const n = any && !V[i + 3] && !V[i + 4] && !V[i + 5] ? unit([N[i / 8 * 3], N[i / 8 * 3 + 1], N[i / 8 * 3 + 2]]) : [V[i + 3], V[i + 4], V[i + 5]]; m.V.push(V[i], V[i + 1], V[i + 2], ...n, V[i + 6], V[i + 7]); } for (const i of I) m.I.push(i + o); return M; },
    /** a leaf or a petal: grows from p to the side a (round, radians) and e (up); L long, W half its width; form(t): how wide it is along its length, 0 to 1; bend: by how much it falls to its tip, fold: how much its halves lift, roll: turned round its own line,
     * wave: ripples at the edge, cup: bent across like a spoon, n and k: how finely, side(t, s): another width of one half (cuts of a monstera) */
    leaf(role, p, { a = 0, e = 0.6, L = 0.2, W = 0.05, form = (t) => Math.sin(Math.PI * t ** 0.8), bend = 0.9, fold = 0.25, roll = 0, wave = 0, waves = 3, cup = 0, n = 9, k = 2, side = null, stem = 0, at = null } = {}) {
      const V = [], I = [], w = 2 * k + 1; let c = [...p]; const ca = Math.cos(a), sa = Math.sin(a), S0 = [-sa, 0, ca]; for (let i = 0; i <= n; i++) {
        const t = i / n, q = e - bend * t ** 1.3, d = [ca * Math.cos(q), Math.sin(q), sa * Math.cos(q)], up0 = [-ca * Math.sin(q), Math.cos(q), -sa * Math.sin(q)], cr = Math.cos(roll), sr = Math.sin(roll), s = S0.map((v, j) => v * cr + up0[j] * sr), up = up0.map((v, j) => v * cr - S0[j] * sr); if (i) c = c.map((v, j) => v + d[j] * L / n); if (i === 0 && stem) c = c.map((v, j) => v + d[j] * stem);
        for (let j = 0; j < w; j++) { const g = (j - k) / k, z = Math.sign(g), b = Math.abs(g), o = W * Math.max(0, form(t)) * (side ? side(t, z) : 1), x = o * g, y = o * (b * Math.sin(fold) + cup * b * b) + (wave ? Math.sin(t * waves * 6.283 + z * 1.7) * wave * W * b * b : 0); V.push(...c.map((v, m) => v + s[m] * x * Math.cos(fold) + up[m] * y), 0, 0, 0, 0.5 + g * 0.5, t); if (at && i === n && j === k) at.push(...c); }
        if (i) for (let j = 0; j < w - 1; j++) { const x = (i - 1) * w + j, y = i * w + j; I.push(x, y, x + 1, y, y + 1, x + 1); } } return M.mesh(role, V, I); },
    // a finished mesh from elsewhere (a handle of the model), moved by f(place) and g(normal)
    copy(role, src, f, g) { const m = of(role), o = m.V.length / 8; for (let i = 0; i < src.V.length; i += 8) m.V.push(...f([src.V[i], src.V[i + 1], src.V[i + 2]]), ...g([src.V[i + 3], src.V[i + 4], src.V[i + 5]]), src.V[i + 6], src.V[i + 7]); for (const i of src.I) m.I.push(i + o); return M; },
    // bits for the engine: look(role) says what each role is made of { pal, like, dens, ... }; dens: how many units of its picture there are to a metre
    bits(look) { const out = []; for (const p of parts.values()) { if (!p.I.length) continue; const l = look(p.role); if (!l) continue; const V = Float32Array.from(p.V), k = l.dens ?? 1, G = l.lay; if (!p.raw) for (let i = 0; i < V.length; i += 8) { const q = G && (Math.abs(V[i + 4]) > 0.7 ? G[1] : Math.abs(V[i + 3]) > Math.abs(V[i + 5]) ? G[0] ?? G[2] : G[2] ?? G[0]); if (q) { const [a, b] = Math.abs(V[i + 4]) > 0.7 ? [V[i], V[i + 2]] : Math.abs(V[i + 3]) > Math.abs(V[i + 5]) ? [V[i + 2], V[i + 1]] : [V[i], V[i + 1]]; V[i + 6] = q[0] * a + q[1] * b + q[4]; V[i + 7] = q[2] * a + q[3] * b + q[5]; } else { V[i + 6] *= k; V[i + 7] *= k; } } out.push({ ...l, V, I: Uint32Array.from(p.I), joint: p.joint, part: p.role }); } return out; },
  };
  return M;
}

/** how the picture of a material lies on the sides of a piece of the model: for sides that look along x, y and z what a metre across and a metre up them is in the picture, and where it starts. turn: angle of the piece */
export function layOf(draws, turn = 0) {
  const C = Math.cos(turn), S = Math.sin(turn), best = [null, null, null], most = [0, 0, 0]; for (const { V, I } of draws) for (let i = 0; i < I.length; i += 3) { const P = [0, 1, 2].map((k) => { const p = I[i + k] * 8; return [V[p] * C + V[p + 2] * S, V[p + 1], -V[p] * S + V[p + 2] * C, V[p + 6], V[p + 7]]; }), a = P[1].map((v, k) => v - P[0][k]), b = P[2].map((v, k) => v - P[0][k]), n = cross(a, b).map(Math.abs), l = Math.hypot(...n), x = n[0] > 0.9 * l ? 0 : n[1] > 0.9 * l ? 1 : n[2] > 0.9 * l ? 2 : -1; if (x < 0 || l <= most[x]) continue; const [h, v] = x === 0 ? [2, 1] : x === 1 ? [0, 2] : [0, 1], d = a[h] * b[v] - a[v] * b[h]; if (Math.abs(d) < 1e-9) continue; const g = [3, 4].map((k) => [(a[k] * b[v] - b[k] * a[v]) / d, (b[k] * a[h] - a[k] * b[h]) / d]); most[x] = l; best[x] = [...g[0], ...g[1], P[0][3] - g[0][0] * P[0][h] - g[0][1] * P[0][v], P[0][4] - g[1][0] * P[0][h] - g[1][1] * P[0][v]]; } return best;
}
/** how many units of its picture a material has to a metre, measured on a piece of the model */
export function density(d) {
  let a = 0, b = 0; const { V, I } = d; for (let i = 0; i < Math.min(I.length, 3000); i += 3) { const [p, q] = [I[i] * 8, I[i + 1] * 8]; a += Math.hypot(V[q + 6] - V[p + 6], V[q + 7] - V[p + 7]); b += Math.hypot(V[q] - V[p], V[q + 1] - V[p + 1], V[q + 2] - V[p + 2]); } return b > 1e-6 && a > 1e-6 ? a / b : 1;
}
