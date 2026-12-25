// The still picture, the tree of boxes: triangles sorted so that a ray finds the one it meets after a few dozen questions instead of a million.
// Runs in a worker. Every box is split where the two halves cost a ray the least (sixteen places along each side are tried).
const BINS = 16, LEAF = 4;

/** P: corners of the triangles, 9 numbers each. -> { nodes: 16 numbers a node (both its children: box, box; w = where they are), order, root }
 *  a child is a number of a node, or with the highest bit set: how many triangles less one (3 bits), and the first of them */
export function tree(P) {
  const n = P.length / 9, B = new Float32Array(n * 6), order = new Uint32Array(n); for (let i = 0; i < n; i++) { order[i] = i; for (let k = 0; k < 3; k++) { const a = P[i * 9 + k], b = P[i * 9 + 3 + k], c = P[i * 9 + 6 + k]; B[i * 6 + k] = Math.min(a, b, c); B[i * 6 + 3 + k] = Math.max(a, b, c); } }
  const F = new Float32Array(Math.max(1, n) * 16), U = new Uint32Array(F.buffer); let used = 0; if (!n) return { nodes: F.slice(0, 0), order, root: 0xffffffff };
  const box = (s, e) => { const b = [1e30, 1e30, 1e30, -1e30, -1e30, -1e30]; for (let i = s; i < e; i++) { const o = order[i] * 6; for (let k = 0; k < 3; k++) { if (B[o + k] < b[k]) b[k] = B[o + k]; if (B[o + 3 + k] > b[3 + k]) b[3 + k] = B[o + 3 + k]; } } return b; }, half = (b) => { const x = b[3] - b[0], y = b[4] - b[1], z = b[5] - b[2]; return x < 0 ? 0 : x * y + y * z + z * x; };
  const cnt = new Uint32Array(BINS), bb = new Float32Array(BINS * 6), la = new Float32Array(BINS), lc = new Uint32Array(BINS);
  function split(s, e, b) { // -> where the second half starts; null: better left together
    const c = [1e30, 1e30, 1e30, -1e30, -1e30, -1e30]; for (let i = s; i < e; i++) { const o = order[i] * 6; for (let k = 0; k < 3; k++) { const v = B[o + k] + B[o + 3 + k]; if (v < c[k]) c[k] = v; if (v > c[3 + k]) c[3 + k] = v; } } let best = 1e30, ax = -1, at = 0;
    for (let k = 0; k < 3; k++) {
      const w = c[3 + k] - c[k]; if (w < 1e-7) continue; const q = BINS / w * 0.99999; cnt.fill(0); for (let i = 0; i < BINS; i++) { bb[i * 6] = bb[i * 6 + 1] = bb[i * 6 + 2] = 1e30; bb[i * 6 + 3] = bb[i * 6 + 4] = bb[i * 6 + 5] = -1e30; }
      for (let i = s; i < e; i++) { const o = order[i] * 6, j = Math.min(BINS - 1, ((B[o + k] + B[o + 3 + k] - c[k]) * q) | 0), g = j * 6; cnt[j]++; if (B[o] < bb[g]) bb[g] = B[o]; if (B[o + 1] < bb[g + 1]) bb[g + 1] = B[o + 1]; if (B[o + 2] < bb[g + 2]) bb[g + 2] = B[o + 2]; if (B[o + 3] > bb[g + 3]) bb[g + 3] = B[o + 3]; if (B[o + 4] > bb[g + 4]) bb[g + 4] = B[o + 4]; if (B[o + 5] > bb[g + 5]) bb[g + 5] = B[o + 5]; }
      let r = [1e30, 1e30, 1e30, -1e30, -1e30, -1e30], m = 0; const grow = (j) => { const g = j * 6; for (let i = 0; i < 3; i++) { if (bb[g + i] < r[i]) r[i] = bb[g + i]; if (bb[g + 3 + i] > r[3 + i]) r[3 + i] = bb[g + 3 + i]; } m += cnt[j]; };
      for (let j = 0; j < BINS - 1; j++) { grow(j); la[j] = m ? half(r) : 0; lc[j] = m; } r = [1e30, 1e30, 1e30, -1e30, -1e30, -1e30]; m = 0; for (let j = BINS - 1; j > 0; j--) { grow(j); if (!m || !lc[j - 1]) continue; const v = la[j - 1] * lc[j - 1] + half(r) * m; if (v < best) { best = v; ax = k; at = c[k] + j / q; } }
    }
    if (ax < 0) return e - s > LEAF ? (s + e) >> 1 : null; const all = half(b); if (e - s <= LEAF && best / all + 1.2 >= e - s) return null; let i = s, j = e - 1; while (i <= j) { const o = order[i] * 6; if (B[o + ax] + B[o + 3 + ax] < at) i++; else { const t = order[i]; order[i] = order[j]; order[j--] = t; } } return i > s && i < e ? i : (s + e) >> 1;
  }
  const leaf = (s, e) => (0x80000000 | ((e - s - 1) << 28) | s) >>> 0, todo = [], put = (b, s, e, node, side) => { const o = node * 16 + side * 8; for (let k = 0; k < 3; k++) { F[o + k] = b[k]; F[o + 4 + k] = b[3 + k]; } const m = split(s, e, b); if (m === null) { U[o + 3] = leaf(s, e); return; } const i = used++; U[o + 3] = i; todo.push([i, s, m, e]); };
  // the root has one child only when everything fits in one leaf
  const all = box(0, n), m = split(0, n, all); if (m === null) { used = 1; put(all, 0, n, 0, 0); for (let k = 0; k < 3; k++) { F[8 + k] = 1e30; F[12 + k] = -1e30; } U[11] = leaf(0, 1); return { nodes: F.slice(0, 16), order, root: 0 }; }
  used = 1; todo.push([0, 0, m, n]); while (todo.length) { const [i, s, h, e] = todo.pop(); put(box(s, h), s, h, i, 0); put(box(h, e), h, e, i, 1); } return { nodes: F.slice(0, used * 16), order, root: 0 };
}

/** everything the graphics card walks through in one list of fours: the nodes, then the triangles (a corner and two sides; w = whose it is and for whom, which picture), then what they look like
 *  (leans of the corners, places in the picture). sets: [{ P, N: leans packed by two, T: places in the picture, D: numbers of what it belongs to, L: layers of pictures }], a tree for each */
export function pack(sets) {
  const T = sets.map((s) => tree(s.P)), tris = sets.reduce((a, s) => a + s.D.length, 0), nodes = T.reduce((a, t) => a + t.nodes.length / 16, 0), out = new Float32Array((nodes * 4 + tris * 6) * 4), U = new Uint32Array(out.buffer), tri0 = nodes * 4, att0 = tri0 + tris * 3, roots = []; let node = 0, first = 0;
  T.forEach((t, q) => {
    const s = sets[q], F = t.nodes, G = new Uint32Array(F.buffer, F.byteOffset, F.length), m = s.D.length; out.set(F, node * 16); for (let i = 0; i < F.length; i += 8) { const v = G[i + 3], o = node * 16 + i + 3; U[o] = v & 0x80000000 ? (v + first) >>> 0 : v + node; } roots.push(m ? node + t.root : 0xffffffff);
    for (let i = 0; i < m; i++) { const k = t.order[i], p = k * 9, o = (tri0 + (first + i) * 3) * 4, a = (att0 + (first + i) * 3) * 4, P = s.P; for (let c = 0; c < 3; c++) { out[o + c] = P[p + c]; out[o + 4 + c] = P[p + 3 + c] - P[p + c]; out[o + 8 + c] = P[p + 6 + c] - P[p + c]; U[a + c] = s.N[k * 3 + c]; } U[o + 3] = s.D[k]; U[o + 7] = s.L[k]; for (let c = 0; c < 6; c++) out[a + 4 + c] = s.T[k * 6 + c]; }
    node += F.length / 16; first += m;
  }); return { geo: out, tri0, att0, roots, nodes, tris };
}
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) self.onmessage = (e) => { const r = pack(e.data); self.postMessage(r, [r.geo.buffer]); };
