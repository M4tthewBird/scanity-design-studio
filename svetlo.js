// Live-lit room, the engine (WebGPU).
import { BOXES, RASTER, COMPOSE, KEEP, PROBE, TRACE, TEMPORAL, ATROUS, COMPOSITE, TAA, GLOW, SHOW } from './shadery.js?v=17';
import { build, solid } from './kolize.js?v=8';
import { mapper, ZONED } from './mapa.js?v=1';
import { pilot } from './tempo.js?v=5';

const B = GPUBufferUsage, X = GPUTextureUsage;
const NEAR = 0.04;
const vec = (a) => a.map((v) => (Number.isInteger(v) ? v + '.' : String(v))).join(',');
const halton = (i, b) => { let f = 1, r = 0; while (i) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };

/** a camera in the numbers the graphics card draws by. tan: half its height at one metre, as: width / height, off: where its axis goes through the picture (-1..1),
 *  level: upright lines stay upright however it looks up or down, as with a shift lens */
export function eye({ cam, yaw, pitch, tan, as, off = [0, 0], level = false }) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cx = level ? 1 : Math.cos(pitch), sx = level ? 0 : Math.sin(pitch), F = [-sy * cx, sx, -cy * cx], R = [cy, 0, -sy], P = [sy * sx, cx, cy * sx], ox = off[0], oy = off[1] - (level ? Math.tan(pitch) / tan : 0);
  const dot = (a) => -(a[0] * cam[0] + a[1] * cam[1] + a[2] * cam[2]), r = R.map((v, i) => v / (tan * as) + F[i] * ox), u = P.map((v, i) => v / tan + F[i] * oy);
  return { vp: [r[0], u[0], 0, F[0], r[1], u[1], 0, F[1], r[2], u[2], 0, F[2], dot(r), dot(u), NEAR, dot(F)], cam: [...cam], R: R.map((v) => v * tan * as), U: P.map((v) => v * tan), F: F.map((v, i) => v - R[i] * tan * as * ox - P[i] * tan * oy), axis: F };
}
/** a room that has been measured anew: everything in it k times as large */
function enlarge(L, k) { const by = (a) => a.map((v) => v * k), R = L.room; L.vox *= k; L.dmax *= k; for (const b of L.blocks) b.lo = by(b.lo); for (const l of R.lights) for (const q of ['c', 'u', 'v']) l[q] = by(l[q]); R.inner = R.inner.map(by); R.floor *= k; R.pst *= k; if (R.rooms) { R.rooms.at = by(R.rooms.at); R.rooms.step *= k; } for (const o of R.outside ?? []) { o.at = by(o.at); o.ground *= k; o.far = by(o.far); } R.views = R.views.map(([t, a, b]) => [t, by(a), by(b)]); }

export async function start({ canvas, dir, ver = '', phone, say, fail, onFrame, scale = 1 }) {
  if (!navigator.gpu) fail('Tento prohlížeč neumí WebGPU. Zkus aktuální Chrome nebo Edge na počítači.');
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
  if (!adapter) fail('Grafická karta není dostupná.');
  const safari = /AppleWebKit/.test(navigator.userAgent) && !/Chrome|Chromium|Edg/.test(navigator.userAgent), TIMES = !safari && adapter.features.has('timestamp-query'), most = (k) => Math.min(adapter.limits[k], 1073741824), requiredLimits = { maxStorageBufferBindingSize: most('maxStorageBufferBindingSize'), maxBufferSize: most('maxBufferSize') }, requiredFeatures = TIMES ? ['timestamp-query'] : [], dev = await adapter.requestDevice({ requiredFeatures, requiredLimits }).catch(() => adapter.requestDevice({ requiredFeatures })), Q = dev.queue; // a large still picture needs large lists
  dev.addEventListener('uncapturederror', (e) => console.error('GPU', e.error.message));
  dev.lost.then((i) => { if (i.reason !== 'destroyed') fail('Grafická karta přestala odpovídat. Načti stránku znovu.'); });
  const ctx = canvas.getContext('webgpu'), FMT = navigator.gpu.getPreferredCanvasFormat();
  ctx.configure({ device: dev, format: FMT, alphaMode: 'opaque' });
  const buf = (size, usage, data) => { const b = dev.createBuffer({ size: Math.ceil(size / 4) * 4, usage: usage | B.COPY_DST }); if (data) Q.writeBuffer(b, 0, data); return b; };

  // ---------- data ----------
  say('Načítám model…', 0.05);
  const part = {}, mb = (v) => (v / 1048576).toFixed(0);
  const get = async (f) => { // counts the bytes on the way, then unpacks
    const r = await fetch(dir + f + ver); if (!r.ok) fail(f + ': HTTP ' + r.status); const p = part[f] = [0, +r.headers.get('content-length') || 0], rd = r.body.getReader(), c = [];
    for (;;) { const { done, value } = await rd.read(); if (done) break; c.push(value); p[0] += value.length; let a = 0, b = 0; for (const q of Object.values(part)) { a += q[0]; b += Math.max(q[0], q[1]); } say(`Stahuji ${mb(a)} z ${mb(b)} MB…`, 0.05 + 0.5 * a / Math.max(b, 1)); }
    let s = new Blob(c), h = c.length ? new Uint8Array(await s.slice(0, 2).arrayBuffer()) : []; if (h[0] === 0x1f && h[1] === 0x8b) s = new Response(s.stream().pipeThrough(new DecompressionStream('gzip'))); return s.arrayBuffer();
  };
  let [L, glb, gz] = await Promise.all([get('live.json'), get('model.glb.gz'), get('volume.bin.gz')]); L = JSON.parse(new TextDecoder().decode(L)); if (scale !== 1) enlarge(L, scale); const R0 = L.room, bytes = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
  say('Připravuji místnost…', 0.58);
  let raw = new Uint8Array(gz);
  const dv = new DataView(glb), jl = dv.getUint32(12, true), G = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, jl))), BIN = 28 + jl;
  const acc = (i) => {
    const a = G.accessors[i], v = G.bufferViews[a.bufferView], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], A = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[a.componentType];
    const o = BIN + (v.byteOffset || 0) + (a.byteOffset || 0); return new A(glb.slice(o, o + a.count * n * A.BYTES_PER_ELEMENT));
  };
  // palette: colour + roughness, emission + share of the colour that bounces, pattern, second colour
  const MANY = 1000, PF = new Float32Array(MANY * 16), palBuf = buf(PF.byteLength, B.STORAGE);
  // nothing real sends back more light than fresh paint: a sheet as white as 1.0 would never let the light in its folds die out, and glow beside the walls
  const tame = (c) => Math.min(1, 0.86 / Math.max(...c.slice(0, 3), 1e-3)), isMirror = (n) => /^(?!.*(frame|r[aá]m|edge|border|lamp|light|back|case|holder)).*(mirror|zrcad)/i.test((n || '').replace(/^wb__.*?__/, '')); for (const p of L.palette) if (isMirror(p.name)) { p.col = [0.8, 0.8, 0.8]; p.emis = [0, 0, 0]; } // a mirror gives back the light of the room, it has none of its own
  // k: how much a material has to be put right to look as on the photos of the room (found when the room was made ready)
  const own = L.palette.map((p) => p.col), coat = L.palette.map(() => [1, 1, 1]), mixIn = (i, k) => { const c = own[i].map((v, q) => v * (k?.[q] ?? 1)), t = tame(c); L.palette[i].col = c.map((v) => v * t); coat[i] = [0, 1, 2].map((q) => (k?.[q] ?? 1) * t); PF.set(L.palette[i].col, i * 16); };
  L.palette.forEach((p, i) => { PF.set([...p.col, p.rg, ...p.emis, 1], i * 16); mixIn(i, p.k); });
  const pieces = []; // one box a piece: what is off screen or behind something else is not drawn
  const V = [], draws = [], parts = [], mirrors = []; let nv = 0, ni = 0;
  // the things of the model by their label: what they are drawn with, where they stand and whether they are there at all. Each has a matrix of its own, so every one of them can be moved
  const BLIND = /blind|zaluz|žaluz|rolet|curtain|zaves|závěs|shutter/i, things = new Map();
  const thingOf = (nd) => { const x = nd.extras || {}, id = x.label || nd.name; let t = things.get(id); if (!t) things.set(id, t = { id, title: L.titles[id] || x.title || '', cls: x.class || '', shell: x.class === 'shell', at: things.size + 1, draws: [], pieces: [], lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9], x: 0, y: 0, z: 0, rot: 0, gone: false, g: null, mv: 0 }); t.mv ||= x.mv || 0; t.blind = !t.shell && BLIND.test(t.cls + ' ' + id); return t; };
  // the glass of a mirror: its largest flat side that looks into the room -> [its triangles, the other ones, the plane]
  const plate = (P, ix) => {
    const T = [], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], R = L.blocks.at(-1); let best = null;
    for (let i = 0; i < ix.length; i += 3) { const p = [0, 1, 2].map((k) => P.subarray(ix[i + k] * 8, ix[i + k] * 8 + 3)), a = [0, 1, 2].map((k) => p[1][k] - p[0][k]), b = [0, 1, 2].map((k) => p[2][k] - p[0][k]), n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = Math.hypot(...n); if (l > 1e-9) T.push({ i, a: l / 2, n: n.map((v) => v / l), c: [0, 1, 2].map((k) => (p[0][k] + p[1][k] + p[2][k]) / 3) }); }
    for (const t of T.sort((a, b) => b.a - a.a).slice(0, 12)) for (const s of [1, -1]) {
      const n = t.n.map((v) => v * s), d = -dot(n, t.c), on = T.filter((q) => Math.abs(dot(q.n, n)) > 0.995 && Math.abs(dot(q.c, n) + d) < 0.004), area = on.reduce((v, q) => v + q.a, 0);
      const h = t.c.map((v, k) => Math.floor((v + n[k] * 0.12 - R.lo[k]) / L.vox)), free = h.every((v, k) => v >= 0 && v < R.n[k]) ? raw[R.off + h[0] + R.n[0] * (h[1] + R.n[1] * h[2])] + 1 : 0; if (area > 0.03 && (!best || area * free > best.v)) best = { v: area * free, n, d, on: new Set(on.map((q) => q.i)) };
    }
    if (!best) return null; const a = [], b = []; for (let i = 0; i < ix.length; i += 3) (best.on.has(i) ? a : b).push(ix[i], ix[i + 1], ix[i + 2]); return [Uint32Array.from(a), Uint32Array.from(b), best];
  };
  for (const nd of G.nodes) {
    const x = nd.extras || {}; if (nd.mesh === undefined || /^venku/.test(x.label || '')) continue;
    const t = nd.translation || [0, 0, 0], q = nd.rotation || [0, 0, 0, 1], s = nd.scale || [1, 1, 1];
    const rot = (a, b, c) => {
      const [x1, y1, z1, w1] = q, ix = w1 * a + y1 * c - z1 * b, iy = w1 * b + z1 * a - x1 * c, iz = w1 * c + x1 * b - y1 * a, iw = -x1 * a - y1 * b - z1 * c;
      return [ix * w1 - iw * x1 - iy * z1 + iz * y1, iy * w1 - iw * y1 - iz * x1 + ix * z1, iz * w1 - iw * z1 - ix * y1 + iy * x1];
    };
    const th = thingOf(nd), pc = { lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9], th, at: th.at, seen: true, on: true }; pieces.push(pc); th.pieces.push(pc);
    for (const p of G.meshes[nd.mesh].primitives) {
      const P = acc(p.attributes.POSITION), N = acc(p.attributes.NORMAL), T0 = p.attributes.TEXCOORD_0 !== undefined ? acc(p.attributes.TEXCOORD_0) : null, n = P.length / 3, out = new Float32Array(n * 8); let ix = acc(p.indices);
      const own = G.materials[p.material] || {}, glossy = !x.glass && isMirror(own.name), m = glossy ? { name: own.name, extras: { rg: 0.1, mt: 1 }, pbrMetallicRoughness: { baseColorFactor: [0.8, 0.8, 0.8, 1] } } : own, bm = m.pbrMetallicRoughness || {}, tx = bm.baseColorTexture ?? m.emissiveTexture, any = tx ?? m.normalTexture ?? bm.metallicRoughnessTexture, us = any?.extensions?.KHR_texture_transform?.scale ?? [1, 1];
      for (let i = 0; i < n; i++) {
        const a = rot(P[i * 3] * s[0], P[i * 3 + 1] * s[1], P[i * 3 + 2] * s[2]), b = rot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]);
        out.set([(a[0] + t[0]) * scale, (a[1] + t[1]) * scale, (a[2] + t[2]) * scale, b[0], b[1], b[2], T0 ? T0[i * 2] * us[0] : 0, T0 ? T0[i * 2 + 1] * us[1] : 0], i * 8);
      }
      for (let i = 0; i < out.length; i += 8) for (let k = 0; k < 3; k++) { pc.lo[k] = Math.min(pc.lo[k], out[i + k]); pc.hi[k] = Math.max(pc.hi[k], out[i + k]); }
      const es = m.extensions?.KHR_materials_emissive_strength?.emissiveStrength ?? 1, cut = glossy && plate(out, ix);
      if (cut) { // its edges and back stay an ordinary shiny metal
        const P2 = out.slice(), box = [[1e9, 1e9, 1e9], [-1e9, -1e9, -1e9]]; for (const i of cut[0]) for (let k = 0; k < 3; k++) { box[0][k] = Math.min(box[0][k], P2[i * 8 + k]); box[1][k] = Math.max(box[1][k], P2[i * 8 + k]); }
        mirrors.push({ n: cut[2].n, d: cut[2].d, box, pc, at: th.at }); draws.push({ pc, th, at: th.at, glass: false, label: x.label, rel: [-1, -1], rk: 1, pit: 0.5, rw: 1, img: -1, count: cut[0].length, base: nv, V: P2, I: cut[0], col: [0.93, 0.94, 0.93, 1], rg: 0, mt: 1, sp: 0.5, emi: [0, 0, 0], pal: L.mat[m.name] ?? 0, flags: 64 });
        V.push(P2); parts.push({ label: th.id, shell: false, V: P2, I: cut[0] }); nv += n; ni += cut[0].length; ix = cut[1]; if (!ix.length) continue;
      }
      draws.push({
        pc, th, at: th.at, glass: !!x.glass, label: x.label, rel: x.glass || !T0 ? [-1, -1] : [m.normalTexture, bm.metallicRoughnessTexture].map((t) => (t ? G.textures[t.index].source : -1)), rk: m.normalTexture?.scale ?? 1, pit: m.extras?.pit ?? 0.5, rw: ((m.normalTexture ?? bm.metallicRoughnessTexture)?.extensions?.KHR_texture_transform?.scale?.[0] ?? us[0]) / us[0], img: tx ? G.textures[tx.index].source : -1, count: ix.length, base: nv, V: out, I: Uint32Array.from(ix), col: bm.baseColorFactor || [1, 1, 1, 1],
        rg: x.glass ? (bm.baseColorFactor?.[3] ?? 0.2) : m.extras?.rg ?? 0.8, mt: m.extras?.mt ?? 0, sp: m.extras?.sp ?? 0.5, emi: (m.emissiveFactor || [0, 0, 0]).map((v) => v * es), pal: L.mat[m.name] ?? 0, flags: (bm.baseColorTexture ? 1 : 0) | (m.emissiveTexture ? 2 : 0) | (x.class === 'shell' ? 4 : 0) | (x.glow || m.extras?.glow ? 8 : 0) | (m.extras?.lamp === 1 ? 16 : m.extras?.lamp === 3 ? 32 : 0),
      });
      V.push(out); parts.push({ label: th.id, shell: x.class === 'shell', V: out, I: draws.at(-1).I }); nv += n; ni += ix.length;
    }
    for (let k = 0; k < 3; k++) { th.lo[k] = Math.min(th.lo[k], pc.lo[k]); th.hi[k] = Math.max(th.hi[k], pc.hi[k]); }
  }
  for (const t of things.values()) t.piv = t.lo.map((v, k) => (v + t.hi[k]) / 2);
  for (const d of draws) { // panes of the windows: thin glass with an opening in the middle of it
    if (!d.glass) continue; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < d.V.length; i += 8) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], d.V[i + k]); hi[k] = Math.max(hi[k], d.V[i + k]); }
    if (R0.lights.some((l) => l.g === 'sky' && l.c.every((v, k) => v > lo[k] - 0.2 && v < hi[k] + 0.2) && l.n.every((v, k) => Math.abs(v) < 0.7 || hi[k] - lo[k] < 0.15))) d.rg = -d.rg;
  }
  for (const w of R0.lights.filter((l) => l.g === 'sky')) { // windows of one wall are one plane
    const h = [0, 1, 2].map((k) => Math.abs(w.u[k]) + Math.abs(w.v[k])), box = [w.c.map((v, k) => v - h[k]), w.c.map((v, k) => v + h[k])], d = -w.n.reduce((s, v, k) => s + v * w.c[k], 0), o = mirrors.find((q) => q.pane && q.n.every((v, k) => Math.abs(v - w.n[k]) < 0.01) && Math.abs(q.d - d) < 0.02);
    if (o) { o.of.push(w); for (let k = 0; k < 3; k++) { o.box[0][k] = Math.min(o.box[0][k], box[0][k]); o.box[1][k] = Math.max(o.box[1][k], box[1][k]); } } else if (draws.some((q) => q.glass && q.rg < 0)) mirrors.push({ n: w.n, d, box, pane: true, of: [w] });
  }
  // in the order they are drawn: by picture, then by place in the room, so that things seen together stand next to each other and go out in one command
  const place = (p) => { let k = 0; const q = [0, 2].map((i) => Math.min(15, Math.max(0, Math.floor(((p.lo[i] + p.hi[i]) / 2 - R0.inner[i][0]) / (R0.inner[i][1] - R0.inner[i][0]) * 16)))); for (let i = 0; i < 4; i++) k |= ((q[0] >> i) & 1) << (2 * i) | ((q[1] >> i) & 1) << (2 * i + 1); return k; };
  pieces.forEach((p, i) => { p.i = i; p.place = place(p); }); for (const d of draws) d.look = `${d.img}|${d.rel}`; draws.sort((a, b) => a.glass - b.glass || a.img - b.img || a.rel[0] - b.rel[0] || a.rel[1] - b.rel[1] || a.pc.place - b.pc.place); draws.forEach((d, i) => { d.i = i; d.th.draws.push(d); });
  const vb = buf(nv * 32, B.VERTEX), ib = buf(ni * 4, B.INDEX), nb = buf(nv * 4, B.VERTEX); // nb: which of the list every point belongs to
  { let o = 0; for (const a of V) { Q.writeBuffer(vb, o, a); o += a.byteLength; } o = 0; const id = new Uint32Array(nv); draws.forEach((d, i) => { const a = d.I.map((v) => v + d.base); Q.writeBuffer(ib, o * 4, a); d.first = o; o += a.length; id.fill(i, d.base, d.base + d.V.length / 8); }); Q.writeBuffer(nb, 0, id); }
  const RECS = Math.min(65000, draws.length + 4000), DA = new ArrayBuffer(RECS * 64), DF = new Float32Array(DA), DU = new Uint32Array(DA), all = draws.slice(); // all: every record of what is drawn, by its number; those of new things come behind the ones of the model
  const coats = () => all.forEach((d, i) => { if (d && !d.glass && !(d.flags & 64)) DF.set((coat[d.pal] ?? [1, 1, 1]).map((v, q) => v * d.col[q]), i * 16); });
  const record = (d, i) => { DF.set([d.col[0], d.col[1], d.col[2], d.rg, ...d.emi, d.mt], i * 16); DU.set([d.pal, d.at, d.sel ? 1 : 0, d.flags], i * 16 + 8); DF[i * 16 + 12] = d.sp; DF[i * 16 + 13] = d.rel[0] < 0 ? 0 : d.rk; DF[i * 16 + 14] = (d.rel[1] < 0 ? 0 : 1) + Math.min(0.99, d.pit); DF[i * 16 + 15] = d.rw; };
  draws.forEach(record); coats();
  const drawBuf = buf(DA.byteLength, B.STORAGE, DA), MOVERS = L.blocks.length - 1, OBJS = things.size + 2500, objF = new Float32Array(OBJS * 16), objBuf = buf(objF.byteLength, B.STORAGE); for (let i = 0; i < OBJS; i++) for (let k = 0; k < 4; k++) objF[i * 16 + k * 5] = 1; Q.writeBuffer(objBuf, 0, objF);

  say('Připravuji materiály…', 0.65);
  const smp = dev.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat', maxAnisotropy: 8 }), lin = dev.createSampler({ magFilter: 'linear', minFilter: 'linear' });
  const FR = GPUShaderStage.FRAGMENT, CO = GPUShaderStage.COMPUTE, VX = GPUShaderStage.VERTEX;
  const texL = dev.createBindGroupLayout({ entries: [{ binding: 0, visibility: FR, texture: {} }, { binding: 1, visibility: FR, sampler: {} }, { binding: 2, visibility: FR, texture: {} }] });
  const mipMod = dev.createShaderModule({ code: '@group(0) @binding(0) var t:texture_2d<f32>;@group(0) @binding(1) var s:sampler;struct V{@builtin(position) p:vec4f,@location(0) u:vec2f};@vertex fn vs(@builtin(vertex_index) i:u32)->V{let q=vec2f(f32(i&1u)*2,f32(i>>1u)*2);return V(vec4f(q.x*2-1,1-q.y*2,0,1),q);}@fragment fn fs(v:V)->@location(0) vec4f{return textureSample(t,s,v.u);}' });
  const mipPipe = dev.createRenderPipeline({ layout: 'auto', vertex: { module: mipMod, entryPoint: 'vs' }, fragment: { module: mipMod, entryPoint: 'fs', targets: [{ format: 'rgba8unorm-srgb' }] } });
  const upload = async (blob) => {
    const bmp = await createImageBitmap(blob, { colorSpaceConversion: 'none' }), U = X.TEXTURE_BINDING | X.COPY_DST | X.RENDER_ATTACHMENT; let w = bmp.width, h = bmp.height;
    const src = dev.createTexture({ size: [w, h], format: 'rgba8unorm-srgb', usage: U }); Q.copyExternalImageToTexture({ source: bmp }, { texture: src }, [w, h]); bmp.close();
    const blit = (e, from, to) => { const p = e.beginRenderPass({ colorAttachments: [{ view: to, loadOp: 'clear', storeOp: 'store' }] }); p.setPipeline(mipPipe); p.setBindGroup(0, dev.createBindGroup({ layout: mipPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: from }, { binding: 1, resource: lin }] })); p.draw(3); p.end(); };
    const e = dev.createCommandEncoder(); let from = src; const used = [src];
    const most = phone ? (Math.max(w, h) > 2048 ? 2048 : 1024) : 4096;
    while (Math.max(w, h) > most) { w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); const t = dev.createTexture({ size: [w, h], format: 'rgba8unorm-srgb', usage: U }); blit(e, from.createView(), t.createView()); from = t; used.push(t); }
    const lv = 1 + Math.floor(Math.log2(Math.max(w, h))), t = dev.createTexture({ size: [w, h], format: 'rgba8unorm-srgb', mipLevelCount: lv, usage: U });
    const at = (i) => t.createView({ baseMipLevel: i, mipLevelCount: 1 }); blit(e, from.createView(), at(0)); for (let i = 1; i < lv; i++) blit(e, at(i - 1), at(i));
    Q.submit([e.finish()]); Q.onSubmittedWorkDone().then(() => used.forEach((x) => x.destroy())); return t;
  };
  // the lean of a surface, its roughness and how deep each place lies go together into one picture. The depth is not downloaded: it is worked out from
  // how the surface leans towards a place from all sides, only from the fine grain: wide folds would show as spots that repeat over a floor
  const file = (i) => { const im = G.images[i], v = G.bufferViews[im.bufferView]; return new Blob([new Uint8Array(glb, BIN + (v.byteOffset || 0), v.byteLength)], { type: im.mimeType }); };
  const relMod = dev.createShaderModule({ code: '@group(0) @binding(0) var a:texture_2d<f32>;@group(0) @binding(1) var b:texture_2d<f32>;@group(0) @binding(2) var s:sampler;struct V{@builtin(position) p:vec4f,@location(0) u:vec2f};@vertex fn vs(@builtin(vertex_index) i:u32)->V{let q=vec2f(f32(i&1u)*2,f32(i>>1u)*2);return V(vec4f(q.x*2-1,1-q.y*2,0,1),q);}@fragment fn fs(v:V)->@location(0) vec4f{return vec4f(textureSample(a,s,v.u).xy,textureSample(b,s,v.u).y,1);}@fragment fn down(v:V)->@location(0) vec4f{return textureSample(a,s,v.u);}@fragment fn deep(v:V)->@location(0) vec4f{let q=textureSampleLevel(a,r,v.u,0.);let z=vec2f(textureDimensions(a));var h=0.;for(var i=0;i<4;i++){let e=exp2(f32(i))/z;let l=f32(i);let dx=textureSampleLevel(a,r,v.u+vec2f(e.x,0),l).x-textureSampleLevel(a,r,v.u-vec2f(e.x,0),l).x;let dy=textureSampleLevel(a,r,v.u+vec2f(0,e.y),l).y-textureSampleLevel(a,r,v.u-vec2f(0,e.y),l).y;h+=(dx-dy)*(1.25-.2*l);}return vec4f(q.xyz,clamp(.5+h*.25,0,1));}@group(0) @binding(3) var r:sampler;' });
  const relL = dev.createBindGroupLayout({ entries: [{ binding: 0, visibility: FR, texture: {} }, { binding: 1, visibility: FR, texture: {} }, { binding: 2, visibility: FR, sampler: {} }, { binding: 3, visibility: FR, sampler: {} }] }), relP = ['fs', 'down', 'deep'].map((entryPoint) => dev.createRenderPipeline({ layout: dev.createPipelineLayout({ bindGroupLayouts: [relL] }), vertex: { module: relMod, entryPoint: 'vs' }, fragment: { module: relMod, entryPoint, targets: [{ format: 'rgba8unorm' }] } }));
  const flat = dev.createTexture({ size: [1, 1], format: 'rgba8unorm', usage: X.TEXTURE_BINDING | X.COPY_DST }); Q.writeTexture({ texture: flat }, new Uint8Array([128, 128, 128, 128]), {}, [1, 1]);
  const reliefOf = async ([nor, rgh]) => {
    const raw = async (i) => { if (i < 0) return flat; const bmp = await createImageBitmap(file(i), { colorSpaceConversion: 'none' }), t = dev.createTexture({ size: [bmp.width, bmp.height], format: 'rgba8unorm', usage: X.TEXTURE_BINDING | X.COPY_DST | X.RENDER_ATTACHMENT }); Q.copyExternalImageToTexture({ source: bmp }, { texture: t }, [bmp.width, bmp.height]); bmp.close(); return t; };
    const a = await raw(nor), b = await raw(rgh), big = nor < 0 ? b : a, lim = phone ? 512 : 1024; let w = big.width, h = big.height; while (Math.max(w, h) > lim) { w >>= 1; h >>= 1; } w = Math.max(1, w); h = Math.max(1, h);
    const lv = 1 + Math.floor(Math.log2(Math.max(w, h))), e = dev.createCommandEncoder(), at = (t, i) => t.createView({ baseMipLevel: i, mipLevelCount: 1 });
    const chain = (first, one, two) => { const t = dev.createTexture({ size: [w, h], format: 'rgba8unorm', mipLevelCount: lv, usage: X.TEXTURE_BINDING | X.RENDER_ATTACHMENT }); for (let i = 0; i < lv; i++) { const p = e.beginRenderPass({ colorAttachments: [{ view: at(t, i), loadOp: 'clear', storeOp: 'store' }] }); p.setPipeline(relP[i ? 1 : first]); p.setBindGroup(0, dev.createBindGroup({ layout: relL, entries: [{ binding: 0, resource: i ? at(t, i - 1) : one.createView() }, { binding: 1, resource: i ? flat.createView() : two.createView() }, { binding: 2, resource: lin }, { binding: 3, resource: smp }] })); p.draw(3); p.end(); } return t; };
    const m = chain(0, a, b), t = chain(2, m, flat); Q.submit([e.finish()]); Q.onSubmittedWorkDone().then(() => { for (const x of [a, b, m]) if (x !== flat) x.destroy(); }); return t;
  };
  const used = new Set(draws.map((d) => d.img)), images = []; for (let i = 0; i < (G.images || []).length; i++) { images.push(used.has(i) ? await upload(file(i)) : null); if (images.length % 8 === 0) say('Připravuji materiály…', 0.65 + 0.25 * images.length / G.images.length); }
  const bnT = dev.createTexture({ size: [64, 64], format: 'rgba8unorm', usage: X.TEXTURE_BINDING | X.COPY_DST }); Q.writeTexture({ texture: bnT }, await fetch('assets/sum.bin').then((x) => x.arrayBuffer()), { bytesPerRow: 256 }, [64, 64]);
  const reliefs = new Map(); for (const d of draws) { const k = String(d.rel); if (!reliefs.has(k)) reliefs.set(k, k === '-1,-1' ? flat : await reliefOf(d.rel)); }
  const wood = await upload(await fetch('assets/drevo.jpg').then((x) => x.blob())); glb = gz = null;
  // what is seen from the windows: a picture for every wall that has them
  const seenOut = (R0.outside || []).slice(0, 4), VWH = phone ? [1024, 640] : [2048, 1280], viewT = dev.createTexture({ size: seenOut.length ? [...VWH, seenOut.length] : [1, 1, 1], format: 'rgba8unorm', usage: X.TEXTURE_BINDING | X.COPY_DST | X.RENDER_ATTACHMENT }), viewF = new Float32Array(108 * 4), viewB = buf(viewF.byteLength, B.UNIFORM);
  await Promise.all(seenOut.map(async (v, i) => { const r = await fetch(dir + v.file + ver); if (!r.ok) return; const bmp = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', resizeWidth: VWH[0], resizeHeight: VWH[1], resizeQuality: 'high' }); Q.copyExternalImageToTexture({ source: bmp }, { texture: viewT, origin: [0, 0, i] }, VWH); bmp.close(); viewF.set([...v.at, v.ground, ...v.out, -1, ...v.far], i * 108); for (const w of v.windows) R0.lights[w].view = i + 1; }));
  const blank = dev.createTexture({ size: [1, 1], format: 'rgba8unorm-srgb', usage: X.TEXTURE_BINDING | X.COPY_DST });
  Q.writeTexture({ texture: blank }, new Uint8Array([255, 255, 255, 255]), {}, [1, 1]);
  const texBG = new Map(); for (const d of draws) if (!texBG.has(d.look)) texBG.set(d.look, dev.createBindGroup({ layout: texL, entries: [{ binding: 0, resource: (images[d.img] ?? blank).createView() }, { binding: 1, resource: smp }, { binding: 2, resource: reliefs.get(String(d.rel)).createView() }] }));

  // ---------- distance map: the still room + movable pieces laid into it whenever one moves ----------
  const room = L.blocks.at(-1), size3 = (n) => n[0] * n[1] * n[2], tex3 = (size, format) => dev.createTexture({ size, dimension: '3d', format, usage: X.TEXTURE_BINDING | X.COPY_DST | X.COPY_SRC });
  let N3 = room.n, stD = tex3(N3, 'r8unorm'), stI = tex3(N3, 'r16uint'), near = raw.slice(room.off, room.off + size3(N3)); // near: kept for walking, how far the nearest thing is
  Q.writeTexture({ texture: stD }, near, { bytesPerRow: N3[0], rowsPerImage: N3[1] }, N3); Q.writeTexture({ texture: stI }, Uint16Array.from(raw.subarray(room.off + size3(N3), room.off + 2 * size3(N3))), { bytesPerRow: N3[0] * 2, rowsPerImage: N3[1] }, N3);
  // what moves every frame has a block of the map of its own: the furniture the model came with, and one more place for whatever somebody picks up
  const movers = L.blocks.slice(0, -1).map((b, i) => ({ ...b, piv: b.n.map((n, k) => b.lo[k] + n * L.vox / 2), x: 0, y: 0, z: 0, rot: 0, i: i + 1, on: true, near: raw.slice(b.off, b.off + size3(b.n)), th: [...things.values()].filter((t) => t.mv === i + 1) })), hand = { i: MOVERS + 1, on: false, n: [0, 0, 0], lo: [0, 0, 0], piv: [0, 0, 0], x: 0, y: 0, z: 0, rot: 0, th: [], o: 0 }, groups = [...movers, hand];
  const NM = groups.length, CAP = phone ? 4e5 : 9e5, mvBuf = buf(NM * 64 + 16, B.UNIFORM); const blocks = new Uint32Array(Math.max(4, movers.reduce((s, m) => s + size3(m.n), 0)));
  for (const m of movers) { const c = size3(m.n); m.o = hand.o; m.base = new Map(m.th.map((t) => [t, { x: 0, y: 0, z: 0, rot: 0 }])); for (const t of m.th) t.g = m; // o: where the piece starts in the shared list
    for (let i = 0; i < c; i++) blocks[m.o + i] = raw[m.off + i] | (raw[m.off + c + i] << 8); hand.o += c; }
  let mvVox = buf(blocks.byteLength, B.STORAGE | B.COPY_SRC, blocks); raw = null;
  // parts of walls with another material
  const ZONES = 64, zoneF = new Float32Array(ZONES * 12), zoneB = buf(zoneF.byteLength, B.STORAGE); let zonesN = 0;

  // ---------- pipelines ----------
  const mod = (code, label) => { const m = dev.createShaderModule({ code, label }); m.getCompilationInfo().then((i) => i.messages.filter((x) => x.type === 'error').slice(0, 4).forEach((x) => console.error('WGSL', label, x.lineNum + ':' + x.linePos, x.message))); return m; };
  const kind = {
    u: { buffer: {} }, r: { buffer: { type: 'read-only-storage' } }, w: { buffer: { type: 'storage' } }, t: { texture: {} }, i3: { texture: { sampleType: 'uint', viewDimension: '3d' } }, iu: { texture: { sampleType: 'uint' } }, ta: { texture: { viewDimension: '2d-array' } }, t3: { texture: { viewDimension: '3d' } }, d: { texture: { sampleType: 'depth' } }, s: { sampler: {} },
    o: { storageTexture: { format: 'rgba16float' } }, o3: { storageTexture: { format: 'rgba16float', viewDimension: '3d' } },
  };
  const layout = (list, vis) => dev.createBindGroupLayout({ entries: list.split(' ').map((k, i) => ({ binding: i, visibility: vis, ...kind[k] })) });
  const group = (l, res) => dev.createBindGroup({ layout: l, entries: res.map((r, i) => ({ binding: i, resource: r instanceof GPUBuffer ? { buffer: r } : r instanceof GPUTexture ? r.createView() : r })) });
  const uni = buf(704, B.UNIFORM), UF = new Float32Array(112); let NL = Math.max(1, R0.lights.length), ltBuf = buf(NL * 80, B.UNIFORM), LF = new Float32Array(NL * 20);
  // the points soft light is kept in: a grid over the inside; those outside the room stay out of it
  const grid = { lo: R0.inner.map((v) => v[0]), n: R0.pn, step: R0.pst, in: (() => { const m = bytes(R0.mask); return Uint8Array.from({ length: size3(R0.pn) }, (_, i) => (m[i >> 3] >> (i & 7)) & 1); })() };
  const sky = new Float32Array(bytes(L.sky.data).buffer), SW = L.sky.w, SH = L.sky.h, half = new Uint16Array(SW * SH * 8), F16 = (v) => { const f = new Float32Array([Math.min(v, 6e4)]), i = new Uint32Array(f.buffer)[0], e = (i >>> 23) & 255; return e < 113 ? 0 : ((e - 112) << 10) | ((i >>> 13) & 1023); };
  for (let i = 0; i < SW * SH * 2; i++) { for (let k = 0; k < 3; k++) half[i * 4 + k] = F16(sky[i * 3 + k]); half[i * 4 + 3] = 15360; }
  const skT = dev.createTexture({ size: [SW, SH * 2], format: 'rgba16float', usage: X.TEXTURE_BINDING | X.COPY_DST }); Q.writeTexture({ texture: skT }, half, { bytesPerRow: SW * 8 }, [SW, SH * 2]);
  // light kept on surfaces: cells of about 10 cm over the whole room
  let nc, CELLS, keptB, seenB, lcT, wayT, prb, PROBES, sdfT, idT, ROW, ROW2, layD, layI, pBuf;
  const float3 = (size) => dev.createTexture({ size, dimension: '3d', format: 'rgba16float', usage: X.TEXTURE_BINDING | X.STORAGE_BINDING }), only = (size, usage) => dev.createBuffer({ size, usage });
  const inside = () => { const a = new Float32Array(PROBES * 16); for (let i = 0; i < PROBES; i++) a[i * 16 + 12] = grid.in[i] ? 0 : -1; Q.writeBuffer(prb, 0, a); };
  function spaces() { // textures and buffers for the present size of the map
    for (const q of [sdfT, idT, layD, layI, keptB, seenB, lcT, wayT, prb, pBuf]) q?.destroy(); sdfT = tex3(N3, 'r8unorm'); idT = tex3(N3, 'r16uint'); ROW = Math.ceil(N3[0] / 256) * 64; ROW2 = Math.ceil(N3[0] * 2 / 256) * 64; layD = only(ROW * 4 * N3[1] * N3[2], B.STORAGE | B.COPY_SRC); layI = only(ROW2 * 4 * N3[1] * N3[2], B.STORAGE | B.COPY_SRC);
    nc = N3.map((n) => Math.ceil(n / 4)); CELLS = size3(nc); keptB = buf(CELLS * 32, B.STORAGE); seenB = buf(CELLS * 16, B.STORAGE | B.COPY_SRC); lcT = float3(nc); PROBES = size3(grid.n); wayT = float3(grid.n); prb = buf(PROBES * 64, B.STORAGE | B.COPY_SRC); pBuf = only(PROBES * 64, B.COPY_DST | B.MAP_READ); inside();
    return { nc: nc.join(','), cells: CELLS, row: ROW, row2: ROW2, ny: N3[1], fresh: phone ? 1 : 2, pack: !phone, nb: phone ? 5 : 9, vox: L.vox.toFixed(6), dmax: L.dmax.toFixed(6), pst: grid.step.toFixed(6), nl: NL, nm: NM, ns: R0.lights.filter((l) => l.g === 'sky').length, lo: vec(room.lo), n: vec(N3), plo: vec(grid.lo), pn: grid.n.join(','), lift: (R0.lift || 0).toFixed(4), vaz: ((R0.outside?.[0].az ?? 80) * Math.PI / 180).toFixed(6), vel: ((R0.outside?.[0].el ?? 50) * Math.PI / 180).toFixed(6) };
  }
  const lay = {
    ras: layout('u r r r t s t3 s ta ta r', VX | FR), com: layout('u t3 s r r u i3 t t t3 r', CO | FR), prob: layout('u t3 s r w u i3 t t t3 r', CO), way: layout('o3', CO), kin: layout('u t3 s r r u i3 t t w', CO), keep: layout('w o3', CO), comp: layout('t3 r u w w i3', CO), trace: layout('t t d o o t d t', CO),
    temp: layout('t t d t t t t t d o o', CO), atr: layout('t t d t t o o u', CO), cps: layout('t t d t t t t iu ta u t t3', FR), taa: layout('t t d t t', FR), show: layout('u t s t t iu', FR), glow: layout('t s u t', FR), box: layout('u r', VX), plane: layout('u', VX | FR), refl: dev.createBindGroupLayout({ entries: [{ binding: 1, visibility: FR, texture: {} }] }),
  };
  const pl = (...l) => dev.createPipelineLayout({ bindGroupLayouts: l }), cp = (code, label, ...l) => dev.createComputePipeline({ layout: pl(...l), compute: { module: mod(code, label), entryPoint: 'main' } });
  const full = (code, label, fmt, ...l) => { const m = mod(code, label); return dev.createRenderPipeline({ layout: pl(...l), vertex: { module: m, entryPoint: 'vs' }, fragment: { module: m, entryPoint: 'fs', targets: [{ format: fmt }] } }); };
  const NF = phone ? 'rgb10a2unorm' : 'rgba16float', deep = { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'greater' };
  const fixed = { show: full(SHOW, 'show', FMT, lay.show), glow: ['first', 'down', 'up'].map((entryPoint) => { const m = mod(GLOW, 'glow'); return dev.createRenderPipeline({ layout: pl(lay.glow), vertex: { module: m, entryPoint: 'vs' }, fragment: { module: m, entryPoint, targets: [{ format: 'rgba16float' }] } }); }) };
  function programs(RC) { // the steps of a frame; the size of the map is written in them
  const rm = mod(RASTER(RC), 'raster'), vtx = { module: rm, entryPoint: 'vs', buffers: [{ arrayStride: 32, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32x2' }] }, { arrayStride: 4, attributes: [{ shaderLocation: 3, offset: 0, format: 'uint32' }] }] };
  return {
    ...fixed, ras: dev.createRenderPipeline({ layout: pl(lay.ras, texL), vertex: vtx, fragment: { module: rm, entryPoint: 'fs', targets: [{ format: 'rgba8unorm' }, { format: NF }, { format: 'rgba8unorm' }, { format: 'r32uint' }, { format: 'rg8unorm' }] }, depthStencil: deep }),
    ...Object.fromEntries([['mir', 1], ['pan', 4]].map(([k, count]) => [k, mirrors.some((m) => !!m.pane === (k === 'pan')) ? dev.createRenderPipeline({ layout: pl(lay.ras, texL, lay.plane), vertex: { ...vtx, entryPoint: 'vsm' }, fragment: { module: rm, entryPoint: 'fsm', targets: [{ format: 'rgba16float' }] }, depthStencil: deep, multisample: { count } }) : null])),
    glass: dev.createRenderPipeline({ layout: pl(lay.ras, texL, lay.refl), vertex: vtx, fragment: { module: rm, entryPoint: 'glass', targets: [{ format: 'rgba16float', blend: { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } } }] }, depthStencil: { format: 'depth32float', depthWriteEnabled: false, depthCompare: 'greater' } }),
    comp: cp(COMPOSE(RC), 'compose', lay.comp), prob: cp(PROBE(RC), 'probe', lay.prob, lay.way), keep: cp(KEEP(RC), 'keep', lay.kin, lay.keep), trace: cp(TRACE(RC), 'trace', lay.com, lay.trace), temp: cp(TEMPORAL(RC), 'temporal', lay.com, lay.temp), atr: cp(ATROUS(RC), 'atrous', lay.com, lay.atr),
    cps: full(COMPOSITE(RC), 'composite', 'rgba16float', lay.com, lay.cps), taa: full(TAA(RC), 'taa', 'rgba16float', lay.com, lay.taa),
  }; }
  let RC = spaces(), PIPE = programs(RC);
  const planeB = mirrors.map(() => buf(32, B.UNIFORM)), gPlane = planeB.map((b) => group(lay.plane, [b])), inPlane = new Uint8Array(pieces.length + 600);
  const NP = pieces.length + 600, boxF = new Float32Array(NP * 8), boxBuf = buf(boxF.byteLength, B.STORAGE), gBox = group(lay.box, [uni, boxBuf]);
  const boxPipe = dev.createRenderPipeline({ layout: pl(lay.box), vertex: { module: mod(BOXES, 'boxes'), entryPoint: 'vs' }, depthStencil: { format: 'depth32float', depthWriteEnabled: false, depthCompare: 'greater' } });
  const qs = dev.createQuerySet({ type: 'occlusion', count: NP }), qBuf = dev.createBuffer({ size: NP * 8, usage: B.QUERY_RESOLVE | B.COPY_SRC }), qRead = [0, 1, 2].map(() => ({ b: dev.createBuffer({ size: NP * 8, usage: B.COPY_DST | B.MAP_READ }), busy: false }));
  // materials of the catalogue: loaded when somebody picks them, each into a free layer of two pictures (colour; relief and roughness)
  const PBR = await fetch('pbr/seznam.json').then((r) => r.json()), SIZE = phone ? 512 : 1024, SLOTS = phone ? 8 : 16, slot = [], arr = (f, n, s) => dev.createTexture({ size: [s, s, n], format: f, mipLevelCount: s === 1 ? 1 : 1 + Math.log2(s), usage: X.TEXTURE_BINDING | X.COPY_DST | X.RENDER_ATTACHMENT });
  let mats = [arr('rgba8unorm-srgb', 1, 1), arr('rgba8unorm', 1, 1)], gRas; const bindRas = () => { gRas = group(lay.ras, [uni, drawBuf, palBuf, objBuf, wood, smp, lcT, lin, ...mats.map((t) => t.createView({ dimension: '2d-array' })), zoneB]); }; bindRas();
  const paint = async (name, inUse) => { // -> its layer, or -1 when all of them are taken
    let i = slot.findIndex((s) => s?.name === name); if (i >= 0) return slot[i].ready;
    if (mats[0].width === 1) { mats = [arr('rgba8unorm-srgb', SLOTS, SIZE), arr('rgba8unorm', SLOTS, SIZE)]; bindRas(); }
    i = Array.from({ length: SLOTS }, (_, k) => k).find((k) => !slot[k] || !inUse.has(slot[k].name)); if (i === undefined) return -1; const s = slot[i] = { name };
    return s.ready = Promise.all(['', '_n'].map(async (e, t) => {
      const r = await fetch(`pbr/${name}${e}.jpg`); if (!r.ok) throw new Error(name); const b = await r.blob();
      for (let l = 0, w = SIZE; w >= 1; l++, w >>= 1) { const p = await createImageBitmap(b, { colorSpaceConversion: 'none', resizeWidth: w, resizeHeight: w, resizeQuality: 'high' }); Q.copyExternalImageToTexture({ source: p }, { texture: mats[t], mipLevel: l, origin: [0, 0, i] }, [w, w]); p.close(); }
    })).then(() => i, (e) => { slot[i] = undefined; throw e; });
  };
  let gCom, gProb, gKin, gKeep, gWay, gComp; const bindAll = () => { gCom = group(lay.com, [uni, sdfT, lin, palBuf, prb, ltBuf, idT, bnT, skT, lcT, seenB]); gProb = group(lay.prob, [uni, sdfT, lin, palBuf, prb, ltBuf, idT, bnT, skT, lcT, seenB]); gKin = group(lay.kin, [uni, sdfT, lin, palBuf, prb, ltBuf, idT, bnT, skT, seenB]); gKeep = group(lay.keep, [keptB, lcT]); gWay = group(lay.way, [wayT]); gComp = group(lay.comp, [stD, mvVox, mvBuf, layD, layI, stI]); }; bindAll();
  const glowB = buf(16, B.UNIFORM), STEPS = [1, 3, 9, 3].map((k, i) => buf(16, B.UNIFORM, new Float32Array([k, i * 2, k > 3 ? 70 : 120, k > 3 ? 70 : 120]))); // width, turn, frames after which a place counts as settled

  // ---------- state ----------
  const E = { fov: null, lens: null, S: { sky: 1, lamps: 1, stay: 1, level: 1, sun: 0, az: 12, el: 28, exp: 1, tint: [1, 1, 1], sunTint: [1, 0.85, 0.68], day: 1 }, room: R0, ready: !!R0.ref, cam: [0, 1.6, 0], yaw: 0, pitch: 0, scale: phone ? 0.6 : 0.8, min: phone ? 0.42 : 0.5, max: phone ? 0.8 : 1, auto: true, half: 2, refresh: 1000 / 60, div: 1, gpu: 0, time: {}, sharp: phone ? 0.2 : 0.15, camera: 1, line: 0, eye: 1, wb: [1, 1, 1], light: 0, mean: null, titles: L.titles, cull: true, drawn: 0, pieces: pieces.length, palette: L.palette, movers, PF, frame: 0, fps: 0, W: 0, H: 0 };
  let first, T = null, boost = 0, settling = 0, jump = 0, power = 0, stillN = 0, stillT = 0, prev = null, moved = true, pickReq = null, tPrev = performance.now();
  E.change = (n = 40) => { boost = Math.max(boost, n); settling = 130; }; // light bounces on for a while after a change
  E.things = things; E.anew = () => { jump = 24; settling = 200; stillN = 0; }; // after a large change the light in the whole room is worked out anew at once
  E.pbr = PBR; E.paint = paint; E.real = (c) => c.map((v) => v * tame(c));
  E.savePalette = () => { stillN = 0; Q.writeBuffer(palBuf, 0, PF); };
  // for the tool that compares the page with photos: other colours of materials, and which material every point of the picture shows
  E.clear = draws.filter((d) => d.glass).map((d) => [d.pc.lo, d.pc.hi]);
  E.tune = (k) => { L.palette.forEach((_, i) => mixIn(i, k[i])); coats(); Q.writeBuffer(drawBuf, 0, DA); E.savePalette(); E.change(40); };
  E.shows = async () => { const row = Math.ceil(E.W / 64) * 256, b = dev.createBuffer({ size: row * E.H, usage: B.COPY_DST | B.MAP_READ }), e = dev.createCommandEncoder(); e.copyTextureToBuffer({ texture: T.id }, { buffer: b, bytesPerRow: row }, [E.W, E.H]); Q.submit([e.finish()]); await b.mapAsync(GPUMapMode.READ); const a = new Uint32Array(b.getMappedRange()), o = new Int16Array(E.W * E.H); for (let y = 0; y < E.H; y++) for (let x = 0; x < E.W; x++) { const v = a[y * row / 4 + x]; o[y * E.W + x] = v ? all[(v & 0xffff) - 1].pal : -1; } b.destroy(); return o; };
  // the lights: windows with the sky behind them, glowing blinds, lamps, light bars of machines
  const lights = R0.lights, lumOf = (c) => 0.21 * c[0] + 0.72 * c[1] + 0.07 * c[2]; let up = 0, upN = 0; for (let y = 0; y < SH * 0.55; y++) for (let x = 0; x < SW; x++) { up += lumOf([0, 1, 2].map((k) => sky[(y * SW + x) * 3 + k])); upN++; } up = Math.max(up / upN, 1e-3);
  const area = (l) => (l.g === 'ball' ? Math.PI * l.u[0] ** 2 : 4 * Math.hypot(...l.u) * Math.hypot(...l.v)), floorA = (R0.inner[0][1] - R0.inner[0][0]) * (R0.inner[2][1] - R0.inner[2][0]), day = Math.max(0, ...lights.filter((l) => l.g === 'day').map((l) => lumOf(l.col))), open = lights.filter((l) => l.g === 'sky').reduce((s, l) => s + area(l), 0);
  // how the light of this room goes through the day: open windows follow the sky, glowing blinds are brought to a usual daylight
  E.day = { max: open || !day ? 1 : Math.min(8, Math.max(1, 1.3 / day)), night: open || !day ? 0.0022 : Math.min(0.05, 0.008 / day), lamps: open > floorA * 0.08 ? 0 : 1, sun: up * 2.6, ...R0.day }; if (E.day.gain) { E.day.max *= E.day.gain; E.day.sun *= E.day.gain; } // a flat: its daylight is brought to the strength of the lamps that stay on in rooms without a window
  // the moon: it stands where it looks into the room through the largest windows, a little from the side
  { const by = {}; for (const l of lights) if (l.g === 'sky' && Math.abs(l.n[1]) < 0.5) { const k = l.n.map((v) => Math.round(v * 10)).join(); (by[k] ??= { n: l.n, a: 0 }).a += area(l); } const w = Object.values(by).sort((a, b) => b.a - a.a)[0]; E.moon = w && { az: Math.atan2(-w.n[2], -w.n[0]) * 180 / Math.PI + 26, el: 34 }; }
  function setLights() {
    let now = 0; const S = E.S, ce = Math.cos(S.el * Math.PI / 180), sx = ce * Math.cos(S.az * Math.PI / 180), sz = ce * Math.sin(S.az * Math.PI / 180); lights.forEach((l, i) => {
      const face = l.g === 'day' ? S.sun * 5.5 / Math.max(lumOf(l.col), 1e-3) * Math.max(0, -(sx * l.n[0] + sz * l.n[2])) : 0, k = l.g === 'day' ? [0, 1, 2].map((q) => S.sky * S.tint[q] + face * S.sunTint[q]) : l.g === 'sky' ? [1, 1, 1] : [0, 1, 2].map((q) => (l.mode === 'off' ? 0 : l.mode === 'on' ? S.level : l.g === 'bar' ? 1 : l.stay ? S.stay : S.lamps) * (l.dim ?? 1) * (l.tint?.[q] ?? 1)), col = l.col.map((v, q) => v * k[q]);
      LF.set([...l.c, { sky: 0, day: 1, lamp: 2, bar: 2, spot: 3, ball: 4 }[l.g], ...l.u, area(l), ...l.v, l.view || 0, ...l.n, 0, ...col, lumOf(col) * (l.g === 'sky' ? S.sky * up : 1)], i * 20); if (l.g === 'day') E.glow = col; now += area(l) * LF[i * 20 + 19];
    }); Q.writeBuffer(ltBuf, 0, LF);
    now *= 1 + S.sun; if (power && Math.abs(Math.log((now + 1e-6) / (power + 1e-6))) > 0.02) jump = 24; else if (jump > 0) jump--; power = now; // a lamp was switched: the light in the whole room is worked out anew at once
  }
  // the eye: how bright the room is on average sets the brightness of the picture, as in a real eye or a camera. In a flat it gets used to the room it is in
  const RP = R0.rooms; let rmap = RP && bytes(RP.map); const roomAt = (x, z) => { if (!RP) return 0; const i = Math.floor((x - RP.at[0]) / RP.step), j = Math.floor((-z - RP.at[1]) / RP.step); return i < 0 || j < 0 || i >= RP.n[0] || j >= RP.n[1] ? -1 : rmap[i + RP.n[0] * j] - 1; };
  const NR = RP ? RP.names.length : 1; let ofRoom, here = 0, pBusy = false; const belong = () => { ofRoom = Int16Array.from({ length: PROBES }, (_, i) => roomAt(grid.lo[0] + (i % grid.n[0]) * grid.step, grid.lo[2] + Math.floor(i / (grid.n[0] * grid.n[1])) * grid.step)); }; belong();
  function meter(e) { if (pBusy || E.frame % 12) return false; e.copyBufferToBuffer(prb, 0, pBuf, 0, PROBES * 64); return pBusy = true; }
  function metered() { const b = pBuf; b.mapAsync(GPUMapMode.READ).then(() => { const a = new Float32Array(b.getMappedRange()); let n = 0; const c = [0, 0, 0], q = Array.from({ length: NR }, () => [0, 0, 0, 0]); for (let i = 0; i < PROBES; i++) if (a[i * 16 + 12] > 0.5) { const r = q[ofRoom[i]]; for (let k = 0; k < 3; k++) { const v = a[i * 16 + 3 + k * 4]; c[k] += v; if (r) r[k] += v; } if (r) r[3]++; n++; } b.unmap(); pBusy = false; if (n) { const old = E.light; E.mean = c.map((v) => v / n); E.light = lumOf(E.mean); E.rooms = q.map((r) => { const m = r[3] ? r.slice(0, 3).map((v) => v / r[3]) : E.mean; return { light: lumOf(m), mean: m }; }); if (E.light < old * 0.93) settling = Math.max(settling, 420); } }, () => { pBusy = false; }); } // in the dark the last bounces of the old light take longer to die out
  const region = (m) => { const c = m.n.map((n) => n * L.vox / 2), d = Math.hypot(c[0], c[2]) + L.dmax + 0.02; return [[m.piv[0] + m.x - d, m.piv[1] + m.y - c[1] - L.dmax - 0.02, m.piv[2] + m.z - d], [m.piv[0] + m.x + d, m.piv[1] + m.y + c[1] + L.dmax + 0.02, m.piv[2] + m.z + d]]; };
  let zone = null, was = null, dirty = null, dirtyT = 0; // zone: the part of the map that has to be laid again; dirty: the part of the still room in which something has changed
  const mul = (a, b) => { const o = new Float32Array(16); for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) o[i * 4 + k] = a[k] * b[i * 4] + a[4 + k] * b[i * 4 + 1] + a[8 + k] * b[i * 4 + 2] + a[12 + k] * b[i * 4 + 3]; return o; };
  // the matrix of a thing (turned round its middle, then moved) and the boxes round its pieces. A part of it may move by itself: a door on its hinge (joint)
  const pose = (t) => {
    const c = Math.cos(t.rot), s = Math.sin(t.rot), [px, , pz] = t.piv, M = [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, px + t.x - c * px - s * pz, t.y, pz + t.z + s * px - c * pz, 1];
    objF.set(M, t.at * 16); Q.writeBuffer(objBuf, t.at * 64, objF, t.at * 16, 16); for (const j of t.joints ?? []) { objF.set(mul(M, j.M), j.at * 16); Q.writeBuffer(objBuf, j.at * 64, objF, j.at * 16, 16); }
    t.min = [1e9, 1e9, 1e9]; t.max = [-1e9, -1e9, -1e9];
    for (const p of t.pieces) { // a little larger than the piece, so that one coming out from behind something is ready in time
      const m = objF.subarray(p.at * 16, p.at * 16 + 16), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let q = 0; q < 8; q++) { const x = q & 1 ? p.hi[0] : p.lo[0], y = q & 2 ? p.hi[1] : p.lo[1], z = q & 4 ? p.hi[2] : p.lo[2]; for (let k = 0; k < 3; k++) { const w = m[k] * x + m[4 + k] * y + m[8 + k] * z + m[12 + k]; lo[k] = Math.min(lo[k], w); hi[k] = Math.max(hi[k], w); } }
      for (let k = 0; k < 3; k++) { t.min[k] = Math.min(t.min[k], lo[k]); t.max[k] = Math.max(t.max[k], hi[k]); } p.seen = true; boxF.set([...lo.map((v) => v - 0.1), 0, ...hi.map((v) => v + 0.1), 0], p.i * 8); Q.writeBuffer(boxBuf, p.i * 32, boxF, p.i * 8, 8);
    } stillN = 0;
  };
  E.pose = pose; for (const t of things.values()) pose(t);
  // a group carries its things along
  const carry = (g) => { const c = Math.cos(g.rot), s = Math.sin(g.rot); for (const [t, b] of g.base) { const x = t.piv[0] + b.x - g.piv[0], z = t.piv[2] + b.z - g.piv[2]; t.x = g.piv[0] + g.x + c * x + s * z - t.piv[0]; t.z = g.piv[2] + g.z - s * x + c * z - t.piv[2]; t.y = b.y + g.y; t.rot = b.rot + g.rot; pose(t); } };
  E.place = () => { // every group where it has been moved to, and the part of the map that has to be laid again because of it
    const a = new Float32Array(NM * 16 + 4); groups.forEach((m, i) => a.set(m.on ? [...m.lo, 0, ...m.n, m.o, ...m.piv, Math.cos(m.rot), m.x, m.y, m.z, Math.sin(m.rot)] : [1e6, 1e6, 1e6, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0], i * 16));
    const now = groups.map((m) => ({ key: m.th.length ? [m.x, m.y, m.z, m.rot, m.n].join() : '', box: m.on ? region(m) : null })); let lo = [0, 0, 0], hi = [...N3];
    if (was) { lo = [1e9, 1e9, 1e9]; hi = [-1e9, -1e9, -1e9]; now.forEach((q, i) => { if (q.key === was[i].key) return; const m = groups[i]; if (m.th.length) { if (!m.on) m.th.forEach(E.touch); carry(m); if (!m.on) m.th.forEach(E.touch); } for (const p of [q.box, was[i].box]) if (p) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], (p[0][k] - room.lo[k]) / L.vox); hi[k] = Math.max(hi[k], (p[1][k] - room.lo[k]) / L.vox); } }); if (zone && moved) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], zone[0][k]); hi[k] = Math.max(hi[k], zone[1][k]); } }
    was = now; zone = [lo.map((v) => Math.max(0, Math.floor(v / 4) * 4)), hi.map((v, k) => Math.min(N3[k], Math.ceil(v)))]; a.set(zone[0], NM * 16); Q.writeBuffer(mvBuf, 0, a); moved = zone[1].every((v, k) => v > zone[0][k]);
  };
  // the triangles of what lies still in a part of the room (or of a few things), corners in metres; blinds and glass are not in the map
  const still3 = (list, all3) => (lo, hi, add) => {
    const v = L.vox, [x0, y0, z0] = lo.map((q) => q - v), [x1, y1, z1] = hi.map((q) => q + v);
    for (const t of list) {
      if (t.gone || t.blind || (!all3 && t.g?.on) || t.min[0] > x1 || t.max[0] < x0 || t.min[1] > y1 || t.max[1] < y0 || t.min[2] > z1 || t.max[2] < z0) continue;
      for (const d of t.draws) { if (d.glass) continue; const { V: P, I } = d, m = objF.subarray(d.at * 16, d.at * 16 + 16), [a, b, , , e, f, g, , i, , k] = m, h = m[2], j = m[9], tx = m[12], ty = m[13], tz = m[14], pal = d.pal | (d.flags & 128 ? ZONED : 0);
        for (let q = 0; q < I.length; q += 3) { const p = I[q] * 8, r = I[q + 1] * 8, s = I[q + 2] * 8;
          const ay = b * P[p] + f * P[p + 1] + j * P[p + 2] + ty, by = b * P[r] + f * P[r + 1] + j * P[r + 2] + ty, cy = b * P[s] + f * P[s + 1] + j * P[s + 2] + ty; if ((ay < y0 && by < y0 && cy < y0) || (ay > y1 && by > y1 && cy > y1)) continue;
          const ax = a * P[p] + e * P[p + 1] + i * P[p + 2] + tx, bx = a * P[r] + e * P[r + 1] + i * P[r + 2] + tx, cx = a * P[s] + e * P[s + 1] + i * P[s + 2] + tx; if ((ax < x0 && bx < x0 && cx < x0) || (ax > x1 && bx > x1 && cx > x1)) continue;
          const az = h * P[p] + g * P[p + 1] + k * P[p + 2] + tz, bz = h * P[r] + g * P[r + 1] + k * P[r + 2] + tz, cz = h * P[s] + g * P[s + 1] + k * P[s + 2] + tz; if ((az < z0 && bz < z0 && cz < z0) || (az > z1 && bz > z1 && cz > z1)) continue; add(ax, ay, az, bx, by, bz, cx, cy, cz, pal); } }
    } };
  const map = mapper(dev, { vox: L.vox, dmax: L.dmax, most: phone ? 1.6e6 : 5e6, zones: { count: () => zonesN, buffer: () => zoneB } });
  E.redo = (lo, hi) => { if (!dirty) dirty = [[...lo], [...hi]]; else for (let k = 0; k < 3; k++) { dirty[0][k] = Math.min(dirty[0][k], lo[k]); dirty[1][k] = Math.max(dirty[1][k], hi[k]); } stillN = 0; };
  E.touch = (t) => { if (!t.blind && t.min[0] < 1e8) E.redo(t.min, t.max); };
  function redraw() { // the still room again where something has changed
    const a = dirty[0].map((v, k) => Math.max(0, Math.floor((v - room.lo[k]) / L.vox) - map.REACH)), b = dirty[1].map((v, k) => Math.min(N3[k], Math.ceil((v - room.lo[k]) / L.vox) + map.REACH)); dirty = null; if (a.some((v, k) => v >= b[k])) return;
    const n = N3, copy = near; map.room({ a, b, n, lo: room.lo, each: still3([...things.values()]), dist: stD, ids: stI, read: (d, o, u, row) => { if (copy !== near) return; for (let z = 0; z < u[2]; z++) for (let y = 0; y < u[1]; y++) near.set(d.subarray(row * (y + u[1] * z), row * (y + u[1] * z) + u[0]), o[0] + n[0] * (o[1] + y + n[1] * (o[2] + z))); } });
    zone = zone && moved ? [zone[0].map((v, k) => Math.min(v, Math.floor(a[k] / 4) * 4)), zone[1].map((v, k) => Math.max(v, b[k]))] : [a.map((v) => Math.floor(v / 4) * 4), b]; Q.writeBuffer(mvBuf, NM * 64, new Float32Array(zone[0])); moved = true;
  }
  // picks things up: from now on they move together every frame, and the map of the still room goes on without them
  E.lift = (list, piv) => {
    for (const t of list) if (t.g) E.still(t.g); const lo = [0, 1, 2].map((k) => Math.min(...list.map((t) => t.min[k])) - 4 * L.vox), hi = [0, 1, 2].map((k) => Math.max(...list.map((t) => t.max[k])) + 4 * L.vox), n = lo.map((v, k) => Math.ceil((hi[k] - v) / L.vox)), g = hand;
    Object.assign(g, { lo, n, piv: piv ?? lo.map((v, k) => (v + hi[k]) / 2), x: 0, y: 0, z: 0, rot: 0, th: [...list], base: new Map(list.map((t) => [t, { x: t.x, y: t.y, z: t.z, rot: t.rot }])), near: null, on: size3(n) <= CAP });
    if (g.on) { if (mvVox.size < (g.o + CAP) * 4) { const b = dev.createBuffer({ size: (g.o + CAP) * 4, usage: B.STORAGE | B.COPY_DST | B.COPY_SRC }), e = dev.createCommandEncoder(); e.copyBufferToBuffer(mvVox, 0, b, 0, mvVox.size); Q.submit([e.finish()]); mvVox.destroy(); mvVox = b; bindAll(); } g.on = map.block({ n, lo, each: still3(list, true), to: mvVox, o: g.o }); }
    for (const t of list) { E.touch(t); t.g = g; } E.place(); return g;
  };
  // and puts them down again: they are a part of the still room where they stand now
  E.still = (g) => { if (!g.th.length || !g.th.some((t) => t.g === g)) return; carry(g); g.on = false; for (const t of g.th) { t.g = null; E.touch(t); } g.th = []; E.place(); };

  // ---------- things made and changed while editing ----------
  const fresh = [], own2 = { v: 0, i: 0, vm: 0, im: 0 }, back = { rec: [], at: [], piece: [] }, PLAIN = '-1|-1,-1'; let nextAt = things.size + 1; // fresh: what is drawn besides the model; back: numbers given back
  if (!texBG.has(PLAIN)) texBG.set(PLAIN, dev.createBindGroup({ layout: texL, entries: [{ binding: 0, resource: blank.createView() }, { binding: 1, resource: smp }, { binding: 2, resource: flat.createView() }] }));
  const write = (d) => { record(d, d.i); if (!d.glass && !(d.flags & 64)) DF.set((coat[d.pal] ?? [1, 1, 1]).map((v, q) => v * d.col[q]), d.i * 16); Q.writeBuffer(drawBuf, d.i * 64, DA, d.i * 64, 64); };
  const lay2 = (d) => { const n = d.V.length / 8; d.base = own2.v; d.first = own2.i; d.count = d.I.length; Q.writeBuffer(own2.vb, d.base * 32, d.V); Q.writeBuffer(own2.ib, d.first * 4, d.I.map((v) => v + d.base)); Q.writeBuffer(own2.nb, d.base * 4, new Uint32Array(n).fill(d.i)); own2.v += n; own2.i += d.I.length; };
  const fit = (nv, ni) => { if (own2.v + nv <= own2.vm && own2.i + ni <= own2.im) return; const v = fresh.reduce((s, d) => s + d.V.length / 8, nv), i = fresh.reduce((s, d) => s + d.I.length, ni); for (const k of ['vb', 'ib', 'nb']) own2[k]?.destroy(); own2.vm = Math.max(40000, Math.ceil(v * 1.6)); own2.im = Math.max(120000, Math.ceil(i * 1.6)); own2.vb = buf(own2.vm * 32, B.VERTEX); own2.ib = buf(own2.im * 4, B.INDEX); own2.nb = buf(own2.vm * 4, B.VERTEX); own2.v = own2.i = 0; fresh.forEach(lay2); };
  const bound = (p) => { p.lo = [1e9, 1e9, 1e9]; p.hi = [-1e9, -1e9, -1e9]; for (const d of p.th.draws) if (d.pc === p) for (let i = 0; i < d.V.length; i += 8) for (let k = 0; k < 3; k++) { const v = d.V[i + k]; if (v < p.lo[k]) p.lo[k] = v; if (v > p.hi[k]) p.hi[k] = v; } };
  // bits: [{ V: 8 numbers a corner, I, pal, like: something of the model whose pictures it takes, joint: name of the part it moves with, ... }]
  E.build = ({ id, title = '', cls = '', bits, piv, cases = null, info = null }) => {
    const t = { id, title, cls, info, cases, made: true, shell: false, blind: false, gone: false, g: null, mv: 0, at: back.at.pop() ?? nextAt++, draws: [], pieces: [], joints: [], x: 0, y: 0, z: 0, rot: 0 }, parts = new Map();
    fit(bits.reduce((s, b) => s + b.V.length / 8, 0), bits.reduce((s, b) => s + b.I.length, 0));
    for (const b of bits) {
      let p = parts.get(b.joint); if (!p) { const j = b.joint === undefined ? null : { name: b.joint, at: back.at.pop() ?? nextAt++, M: new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]) }; if (j) t.joints.push(j); p = { th: t, at: j ? j.at : t.at, i: back.piece.pop() ?? pieces.length, seen: true, on: true }; pieces[p.i] = p; t.pieces.push(p); parts.set(b.joint, p); }
      const l = b.like, d = { pc: p, th: t, at: p.at, glass: !!b.glass, label: id, rel: l?.rel ?? [-1, -1], rk: l?.rk ?? 1, pit: l?.pit ?? 0.5, rw: l?.rw ?? 1, img: l?.img ?? -1, look: l?.look ?? PLAIN, V: b.V, I: b.I, col: b.col ?? l?.col ?? [1, 1, 1, 1], rg: b.rg ?? l?.rg ?? 0.5, mt: b.mt ?? l?.mt ?? 0, sp: b.sp ?? l?.sp ?? 0.5, emi: b.emi ?? l?.emi ?? [0, 0, 0], pal: b.pal ?? 0, flags: b.flags ?? (l ? l.flags & ~196 : 0), i: back.rec.pop() ?? all.length, part: b.part };
      all[d.i] = d; t.draws.push(d); fresh.push(d); lay2(d); write(d);
    }
    t.pieces.forEach(bound); t.lo = [0, 1, 2].map((k) => Math.min(...t.pieces.map((p) => p.lo[k]))); t.hi = [0, 1, 2].map((k) => Math.max(...t.pieces.map((p) => p.hi[k]))); t.piv = piv ?? t.lo.map((v, k) => (v + t.hi[k]) / 2); things.set(id, t); pose(t); E.touch(t); return t;
  };
  E.remove = (t) => { if (t.g) E.still(t.g); E.touch(t); t.gone = true; things.delete(t.id); for (const d of t.draws) { back.rec.push(d.i); all[d.i] = null; fresh.splice(fresh.indexOf(d), 1); } for (const p of t.pieces) back.piece.push(p.i); back.at.push(t.at, ...t.joints.map((j) => j.at)); };
  E.show = (t, on) => { if (t.gone === !on) return; if (t.g) E.still(t.g); E.touch(t); t.gone = !on; stillN = 0; };
  // changes the shape of a thing: f gets a copy of its corners as they came with the model; null gives it back its own shape
  E.reshape = (t, f) => { if (t.g) E.still(t.g); E.touch(t); for (const d of t.draws) { d.V0 ??= d.V; if (!f && d.V === d.V0) continue; d.V = f ? d.V0.slice() : d.V0; f?.(d.V, d); Q.writeBuffer(t.made ? own2.vb : vb, d.base * 32, d.V); } t.pieces.forEach(bound); pose(t); E.touch(t); };
  E.repaint = (t) => { t.draws.forEach(write); E.touch(t); stillN = 0; }; // other materials on a thing
  E.joint = (t, name, M) => { const j = t.joints.find((q) => q.name === name); if (j) j.M = M; }; // where a part of it stands; pose(t) lays it
  // what shines on a thing (a bulb, a shade, a screen): on = true, false or null (as it came; room: with the lamps of the room), dim: over what it had, col: the colour of its light, as bright as white
  E.shine = (t, { on = null, dim = 1, col = null, room = false } = {}) => { for (const d of t.draws) { d.emi0 ??= d.emi; d.fl0 ??= d.flags; if (!d.emi0.some((v) => v > 0.02) || d.fl0 & 8) continue; const l = lumOf(d.emi0); d.flags = (d.flags & ~48) | (on === null ? (room ? 16 : d.fl0 & 48) : 0); d.emi = on === false ? [0, 0, 0] : d.emi0.map((v, k) => (col ? l * col[k] : v) * dim ** 0.6); write(d); } stillN = 0; };
  // a picture made while editing: rgba = its colours, rel = lean of the surface, roughness and depth, both w x h. What comes back is worn by bits as `like`
  E.picture = (key, { w, h, rgba, rel, rg = 0.5, col = [0.5, 0.5, 0.5] }) => {
    if (!texBG.has(key)) {
      const lv = 1 + Math.floor(Math.log2(Math.max(w, h))), use = X.TEXTURE_BINDING | X.COPY_DST | X.RENDER_ATTACHMENT, e = dev.createCommandEncoder(), at = (t, i) => t.createView({ baseMipLevel: i, mipLevelCount: 1 }), C = dev.createTexture({ size: [w, h], format: 'rgba8unorm-srgb', mipLevelCount: lv, usage: use }), N = dev.createTexture({ size: [w, h], format: 'rgba8unorm', mipLevelCount: lv, usage: use });
      Q.writeTexture({ texture: C }, rgba, { bytesPerRow: w * 4 }, [w, h]); Q.writeTexture({ texture: N }, rel, { bytesPerRow: w * 4 }, [w, h]);
      for (let i = 1; i < lv; i++) { let p = e.beginRenderPass({ colorAttachments: [{ view: at(C, i), loadOp: 'clear', storeOp: 'store' }] }); p.setPipeline(mipPipe); p.setBindGroup(0, dev.createBindGroup({ layout: mipPipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: at(C, i - 1) }, { binding: 1, resource: lin }] })); p.draw(3); p.end(); p = e.beginRenderPass({ colorAttachments: [{ view: at(N, i), loadOp: 'clear', storeOp: 'store' }] }); p.setPipeline(relP[1]); p.setBindGroup(0, dev.createBindGroup({ layout: relL, entries: [{ binding: 0, resource: at(N, i - 1) }, { binding: 1, resource: flat.createView() }, { binding: 2, resource: lin }, { binding: 3, resource: smp }] })); p.draw(3); p.end(); }
      Q.submit([e.finish()]); texBG.set(key, dev.createBindGroup({ layout: texL, entries: [{ binding: 0, resource: C.createView() }, { binding: 1, resource: smp }, { binding: 2, resource: N.createView() }] })); pictures.set(key, { colour: C, relief: N, pal: E.material({ name: key, col, rg, pictured: true }) });
    } return { img: key, rel: [0, 0], rk: 1, pit: 0.5, rw: 1, look: key, col: [1, 1, 1, 1], rg, mt: 0, sp: 0.5, emi: [0, 0, 0], flags: 1, pal: pictures.get(key).pal };
  }; const pictures = new Map();
  let marked = []; E.mark = (list) => { for (const t of marked) for (const d of t.draws) if (all[d.i] === d) { d.sel = false; Q.writeBuffer(drawBuf, d.i * 64 + 40, new Uint32Array([0])); } marked = list; for (const t of list) for (const d of t.draws) { d.sel = true; Q.writeBuffer(drawBuf, d.i * 64 + 40, new Uint32Array([1])); } E.line = list.length ? 1 : 0; stillN = 0; };
  // materials made while editing: a copy of another one, or a plain colour
  const spareP = []; for (let i = MANY - 1; i >= L.palette.length; i--) spareP.push(i);
  E.material = ({ like, name = '', col = [0.8, 0.8, 0.8], rg = 0.5, mt = 0, emis = [0, 0, 0], pictured = false } = {}) => { const i = spareP.pop(); if (i === undefined) throw new Error('Tolik materiálů se do paměti nevejde.'); const f = like === undefined ? null : L.palette[like]; own[i] = f ? own[like] : col; coat[i] = f ? coat[like] : [1, 1, 1]; L.palette[i] = f ? { ...f, name: name || f.name, of: like } : { name, col: E.real(col), emis, rg, mt, ...(pictured && { pictured }) }; PF.fill(0, i * 16, i * 16 + 16); PF.set([...L.palette[i].col, L.palette[i].rg, ...L.palette[i].emis, 1], i * 16); if (!f && !pictured) PF.set([1, 1, 0, mt], i * 16 + 8); Q.writeBuffer(palBuf, i * 64, PF, i * 16, 16); return i; }; // a plain one is drawn in its own colour, a copy with the pictures of the model
  E.free = (i) => { if (i >= 0 && !spareP.includes(i)) spareP.push(i); };
  // parts of walls with a material of their own: { x, z: where the wall starts, dx, dz: its direction, s0, s1, y0, y1, off: how far off the wall, o: where its pattern starts along the wall, from, to: materials }
  E.zones = (list) => {
    const box = (z) => { const e = [z.s0, z.s1].map((s) => [z.x + z.dx * s, z.z + z.dz * s]); E.redo([Math.min(e[0][0], e[1][0]) - z.off, z.y0, Math.min(e[0][1], e[1][1]) - z.off], [Math.max(e[0][0], e[1][0]) + z.off, z.y1, Math.max(e[0][1], e[1][1]) + z.off]); };
    (E.zoned ?? []).forEach(box); E.zoned = list = list.slice(0, ZONES); zonesN = list.length; list.forEach((z, i) => zoneF.set([z.x, z.z, z.dx, z.dz, z.s0, z.s1, z.y0, z.y1, z.off, z.o ?? z.s0, z.from, z.to], i * 12)); Q.writeBuffer(zoneB, 0, zoneF); const from = new Set(list.map((z) => z.from));
    for (const d of all) if (d && !!(d.flags & 128) !== from.has(d.pal)) { d.flags ^= 128; write(d); } list.forEach(box);
  };
  // the room itself has changed: its inside (a test for a point), its bounds, the plan of its rooms
  E.shape = ({ inner, map, within }) => { if (inner) R0.inner.splice(0, 3, ...inner); if (map && RP) { Object.assign(RP, map); rmap = map.cells; } if (within) { for (let i = 0; i < PROBES; i++) grid.in[i] = within(grid.lo[0] + (i % grid.n[0]) * grid.step, grid.lo[1] + (Math.floor(i / grid.n[0]) % grid.n[1]) * grid.step, grid.lo[2] + Math.floor(i / (grid.n[0] * grid.n[1])) * grid.step) ? 1 : 0; inside(); } belong(); };
  // the map has to reach from lo to hi (metres); made larger when it does not. false: that would be too much
  E.grow = (lo, hi) => {
    const v = L.vox, a = lo.map((q, k) => Math.max(0, Math.ceil((room.lo[k] - q) / v / 8) * 8)), b = hi.map((q, k) => Math.max(0, Math.ceil((q - room.lo[k] - N3[k] * v) / v / 8) * 8)); if (![...a, ...b].some(Boolean)) return true; const n = N3.map((q, k) => q + a[k] + b[k]); if (size3(n) > (phone ? 16e6 : 32e6) || n.some((q) => q > 960)) return false;
    const D = tex3(n, 'r8unorm'), M = tex3(n, 'r16uint'), nn = new Uint8Array(size3(n)).fill(255), e = dev.createCommandEncoder(); for (let z = 0; z < N3[2]; z++) for (let y = 0; y < N3[1]; y++) nn.set(near.subarray(N3[0] * (y + N3[1] * z), N3[0] * (y + 1 + N3[1] * z)), a[0] + n[0] * (a[1] + y + n[1] * (a[2] + z)));
    Q.writeTexture({ texture: D }, nn, { bytesPerRow: n[0], rowsPerImage: n[1] }, n); for (const [f, t] of [[stD, D], [stI, M]]) e.copyTextureToTexture({ texture: f }, { texture: t, origin: a }, N3); Q.submit([e.finish()]); stD.destroy(); stI.destroy(); stD = D; stI = M; near = nn; room.lo = room.lo.map((q, k) => q - a[k] * v); N3 = n;
    const g = grid.step, ga = lo.map((q, k) => Math.max(0, Math.ceil((grid.lo[k] - q) / g))), gb = hi.map((q, k) => Math.max(0, Math.ceil((q - grid.lo[k] - (grid.n[k] - 1) * g) / g))), gn = grid.n.map((q, k) => q + ga[k] + gb[k]), gi = new Uint8Array(size3(gn)); for (let i = 0; i < grid.in.length; i++) { const x = i % grid.n[0], y = Math.floor(i / grid.n[0]) % grid.n[1], z = Math.floor(i / (grid.n[0] * grid.n[1])); gi[x + ga[0] + gn[0] * (y + ga[1] + gn[1] * (z + ga[2]))] = grid.in[i]; }
    Object.assign(grid, { lo: grid.lo.map((q, k) => q - ga[k] * g), n: gn, in: gi }); RC = spaces(); PIPE = programs(RC); bindAll(); bindRas(); belong(); if (T) T.max = -1; was = null; pBusy = false; E.place(); E.anew(); return true;
  };
  // the windows have gone somewhere else with their walls: what they mirror at night and what is seen from them goes along
  const stood = R0.lights.map((l) => [...l.c]); E.windows = () => {
    for (const m of mirrors) if (m.of) { const w = m.of[0]; m.d = -m.n.reduce((s, v, k) => s + v * w.c[k], 0); m.box = [[1e9, 1e9, 1e9], [-1e9, -1e9, -1e9]]; for (const l of m.of) for (let k = 0; k < 3; k++) { const h = Math.abs(l.u[k]) + Math.abs(l.v[k]); m.box[0][k] = Math.min(m.box[0][k], l.c[k] - h); m.box[1][k] = Math.max(m.box[1][k], l.c[k] + h); } }
    seenOut.forEach((v, i) => { const L = v.windows.map((w) => R0.lights[w].c.map((q, k) => q - stood[w][k])); if (L.length) for (let k = 0; k < 3; k++) viewF[i * 108 + k] = v.at[k] + L.reduce((s, q) => s + q[k], 0) / L.length; }); if (seenOut.length) Q.writeBuffer(viewB, 0, viewF); power = 0;
  };
  // lamps added while editing, like those of the model: { g: 'lamp', c, u, v, n, col }
  const ownLights = R0.lights.length; E.lamps = (list) => {
    R0.lights.length = ownLights; R0.lights.push(...list.slice(0, 60 - ownLights)); if (R0.lights.length > NL) { NL = Math.min(60, R0.lights.length + 3); ltBuf.destroy(); ltBuf = buf(NL * 80, B.UNIFORM); LF = new Float32Array(NL * 20); RC = spaces(); PIPE = programs(RC); bindAll(); bindRas(); if (T) T.max = -1; was = null; pBusy = false; E.place(); } E.anew();
  };
  // a ray from the eye through a point of the screen, what it meets, and where a point of the room is on the screen
  E.ray = (x, y) => { const ex = x / innerWidth * 2 - 1, ey = 1 - y / innerHeight * 2, d = [0, 1, 2].map((i) => prev.F[i] + prev.R[i] * ex + prev.U[i] * ey), l = Math.hypot(...d); return d.map((v) => v / l); };
  E.screen = (p) => { if (!prev) return null; const v = prev.vp, w = v[3] * p[0] + v[7] * p[1] + v[11] * p[2] + v[15]; if (w < NEAR) return null; return [((v[0] * p[0] + v[4] * p[1] + v[8] * p[2] + v[12]) / w + 1) / 2 * innerWidth, (1 - (v[1] * p[0] + v[5] * p[1] + v[9] * p[2] + v[13]) / w) / 2 * innerHeight, w]; };
  E.meet = (o, d, want = null, far = 60) => {
    let best = null; for (const t of things.values()) {
      if (t.gone || (want && !want(t))) continue; let a = 0, b = far; for (let k = 0; k < 3 && a <= b; k++) { const q = 1 / d[k], u = (t.min[k] - o[k]) * q, v = (t.max[k] - o[k]) * q; a = Math.max(a, Math.min(u, v)); b = Math.min(b, Math.max(u, v)); } if (a > b) continue;
      for (const w of t.draws) { const m = objF.subarray(w.at * 16, w.at * 16 + 16), px = o[0] - m[12], py = o[1] - m[13], pz = o[2] - m[14], O = [0, 4, 8].map((k) => m[k] * px + m[k + 1] * py + m[k + 2] * pz), D = [0, 4, 8].map((k) => m[k] * d[0] + m[k + 1] * d[1] + m[k + 2] * d[2]), { V: P, I } = w;
        for (let q = 0; q < I.length; q += 3) { const e = I[q] * 8, f = I[q + 1] * 8, g = I[q + 2] * 8, ax = P[f] - P[e], ay = P[f + 1] - P[e + 1], az = P[f + 2] - P[e + 2], bx = P[g] - P[e], by = P[g + 1] - P[e + 1], bz = P[g + 2] - P[e + 2], hx = D[1] * bz - D[2] * by, hy = D[2] * bx - D[0] * bz, hz = D[0] * by - D[1] * bx, det = ax * hx + ay * hy + az * hz; if (Math.abs(det) < 1e-12) continue;
          const sx = O[0] - P[e], sy = O[1] - P[e + 1], sz = O[2] - P[e + 2], u = (sx * hx + sy * hy + sz * hz) / det; if (u < 0 || u > 1) continue; const qx = sy * az - sz * ay, qy = sz * ax - sx * az, qz = sx * ay - sy * ax, v = (D[0] * qx + D[1] * qy + D[2] * qz) / det; if (v < 0 || u + v > 1) continue; const l = (bx * qx + by * qy + bz * qz) / det; if (l > 1e-4 && l < far) { far = l; best = { t: l, th: t, draw: w, N: [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx], m }; } } }
    }
    if (!best) return null; const { N, m } = best, n = [0, 1, 2].map((k) => m[k] * N[0] + m[4 + k] * N[1] + m[8 + k] * N[2]), l = Math.hypot(...n) || 1, s = n[0] * d[0] + n[1] * d[1] + n[2] * d[2] > 0 ? -1 / l : 1 / l; best.n = n.map((v) => v * s); best.p = o.map((v, k) => v + d[k] * best.t); return best;
  };
  E.pick = (x, y) => new Promise((done) => { pickReq = { x, y, done }; });
  // where the mouse ray meets a level h above the floor
  E.floorAt = (x, y, h) => {
    const ex = x / innerWidth * 2 - 1, ey = 1 - y / innerHeight * 2, d = [0, 1, 2].map((i) => prev.F[i] + prev.R[i] * ex + prev.U[i] * ey); if (d[1] > -0.02) return null; // looking up: no floor there
   
    const t = (h - E.cam[1]) / d[1]; return [E.cam[0] + d[0] * t, E.cam[2] + d[2] * t];
  };

  // the furniture is solid: made aside from the shapes of the model while the room is already on the screen
  E.cases = (list) => new Promise((ok) => {
    const task = { parts: list, floor: R0.floor, grid: { lo: grid.lo, n: grid.n, step: grid.step, in: grid.in } };
    try { const w = new Worker(new URL('./kolize.js?v=8', import.meta.url), { type: 'module' }); w.onmessage = (e) => { w.terminate(); ok(e.data); }; w.onerror = (e) => { console.error('kolize', e.message); w.terminate(); ok(null); }; w.postMessage(task); } catch { ok(build(task)); }
  });
  E.solid = E.cases(parts).then((b) => { parts.length = V.length = 0; return b && solid(b, { things, grid, inner: R0.inner }); });
  E.wake = () => { stillN = 0; }; E.roomAt = roomAt; E.grid = grid;
  // free space round a place, for walking: distance to the nearest thing between the knees and the head
  const at3 = (a, n, x, y, z) => (x < 0 || y < 0 || z < 0 || x >= n[0] || y >= n[1] || z >= n[2] ? 255 : a[Math.floor(x) + n[0] * (Math.floor(y) + n[1] * Math.floor(z))]) / 255 * L.dmax;
  E.space = (x, z) => {
    let d = 9; for (const h of [0.35, 0.8, 1.35]) { const y = R0.floor + h; d = Math.min(d, at3(near, N3, (x - room.lo[0]) / L.vox, (y - room.lo[1]) / L.vox, (z - room.lo[2]) / L.vox));
      movers.forEach((m) => { if (!m.on) return; const c = Math.cos(m.rot), s = Math.sin(m.rot), qx = x - m.piv[0] - m.x, qz = z - m.piv[2] - m.z; d = Math.min(d, at3(m.near, m.n, (c * qx - s * qz + m.piv[0] - m.lo[0]) / L.vox, (y - m.lo[1]) / L.vox, (s * qx + c * qz + m.piv[2] - m.lo[2]) / L.vox)); }); }
    return d;
  };

  // ---------- pictures between the steps; the drawn part of them may shrink and grow from frame to frame ----------
  let size = '', sizeT = 0; // a new size of the window: the pictures are laid out again only when it has stopped changing (the bar of a phone's browser slides in and out)
  function resize() {
    const cap = phone ? 2.8e6 : 4.2e6, s = Math.min(devicePixelRatio || 1, phone ? 3 : 1.5, Math.sqrt(cap / (innerWidth * innerHeight))); let cw = Math.max(16, Math.round(innerWidth * s)), ch = Math.max(16, Math.round(innerHeight * s));
    if (size !== cw + 'x' + ch) { size = cw + 'x' + ch; sizeT = performance.now(); } if (T && performance.now() - sizeT < 250) { cw = canvas.width; ch = canvas.height; }
    if (!T || canvas.width !== cw || canvas.height !== ch || T.max !== E.max) {
      canvas.width = cw; canvas.height = ch; if (T) for (const t of Object.values(T).flat()) if (t instanceof GPUTexture) t.destroy();
      const w = Math.ceil(cw * E.max), h = Math.ceil(ch * E.max), mk = (format, u, a = w, b = h) => dev.createTexture({ size: [a, b], format, usage: X.TEXTURE_BINDING | u }), hw = phone ? Math.ceil(w / 2) : w, hh = phone ? Math.ceil(h / 2) : h, R = X.RENDER_ATTACHMENT, S = X.STORAGE_BINDING, two = (f, u, a, b) => [mk(f, u, a, b), mk(f, u, a, b)], F = 'rgba16float';
      // mir: what mirrors show; pan: what windows show after dusk, half the size and with smoothed edges
      T = { max: E.max, w, h, alb: mk('rgba8unorm', R), nrm: two(NF, R), emi: mk('rgba8unorm', R), id: mk('r32uint', R | X.COPY_SRC), det: mk('rg8unorm', R), dep: two('depth32float', R), nD: mk(F, S, hw, hh), nS: mk(F, S, hw, hh), hD: two(F, S), hS: two(F, S), aD: two(F, S), aS: two(F, S), hdr: mk(F, R), taa: two(F, R, cw, ch), ...Object.fromEntries([['mir', 1, 1], ['pan', 0.5, 4]].flatMap(([k, z, sampleCount]) => { const s = PIPE[k] ? [Math.ceil(w * z), Math.ceil(h * z)] : [1, 1], many = (format) => dev.createTexture({ size: s, format, sampleCount, usage: R }); return [[k, mk(F, R, ...s)], [k + 'D', many('depth32float')], ...(sampleCount > 1 ? [[k + 'M', many(F)]] : [])]; })) }; T.gRefl = dev.createBindGroup({ layout: lay.refl, entries: [{ binding: 1, resource: T.pan.createView() }] });
      const small = [4, 8, 16, 32, 64].map((k) => [Math.max(1, Math.ceil(cw / k)), Math.max(1, Math.ceil(ch / k))]); T.dn = small.map(([a, b]) => mk(F, R, a, b)); T.up = small.slice(0, -1).map(([a, b]) => mk(F, R, a, b));
      const step = (from, buffer, under, to, i) => ({ g: group(lay.glow, [from, lin, buffer, under]), to: to.createView(), pipe: PIPE.glow[i] }), below = [...T.dn.slice(1).map((t, i) => step(T.dn[i], glowB, T.dn[i], t, 1)), ...T.up.map((_, i) => 3 - i).map((i) => step(i === 3 ? T.dn[4] : T.up[i + 1], glowB, T.dn[i], T.up[i], 2))];
      T.g = [0, 1].map((p) => {
        const o = 1 - p, gb = [T.alb, T.nrm[p], T.dep[p]];
        return {
          trace: group(lay.trace, [...gb, T.nD, T.nS, T.taa[o], T.dep[o], T.det]), temp: group(lay.temp, [...gb, T.nD, T.nS, T.hD[o], T.hS[o], T.nrm[o], T.dep[o], T.hD[p], T.hS[p]]),
          atr: STEPS.map((b, i) => group(lay.atr, [...gb, i ? T.aD[(i - 1) & 1] : T.hD[p], i ? T.aS[(i - 1) & 1] : T.hS[p], T.aD[i & 1], T.aS[i & 1], b])),
          cps: group(lay.cps, [...gb, T.aD[(STEPS.length - 1) & 1], T.aS[(STEPS.length - 1) & 1], T.emi, T.det, T.id, viewT.createView({ dimension: '2d-array' }), viewB, T.mir, wayT]), taa: group(lay.taa, [...gb, T.hdr, T.taa[o]]), show: group(lay.show, [uni, T.taa[p], lin, T.up[0], T.up[2], T.id]), glow: [step(T.taa[p], glowB, T.taa[p], T.dn[0], 0), ...below],
        };
      });
      E.frame = 0; stillN = 0; prev = null;
    }
    E.scale = Math.min(E.max, Math.max(E.min, E.scale)); E.W = Math.min(T.w, Math.max(16, Math.round(cw * E.scale / 2) * 2)); E.H = Math.min(T.h, Math.max(16, Math.round(ch * E.scale / 2) * 2));
  }
  const tempo = pilot(E, phone); // keeps the picture as sharp as the device can draw it in time (tempo.js)
  // how long the steps take on the graphics card
  const tq = TIMES ? dev.createQuerySet({ type: 'timestamp', count: 32 }) : null, tb = TIMES ? dev.createBuffer({ size: 256, usage: B.QUERY_RESOLVE | B.COPY_SRC }) : null, tr = TIMES ? dev.createBuffer({ size: 256, usage: B.COPY_DST | B.MAP_READ }) : null; let tn = [], tBusy = false, tOn = false;
  const timed = (label, d = {}) => { if (!tOn || tn.length > 15) return { label, ...d }; const i = tn.length * 2; tn.push(label); return { label, ...d, timestampWrites: { querySet: tq, beginningOfPassWriteIndex: i, endOfPassWriteIndex: i + 1 } }; };
  function clocked() { const n = tn; tBusy = true; tr.mapAsync(GPUMapMode.READ).then(() => { const t = new BigInt64Array(tr.getMappedRange()), at = (i) => Number(t[i] - t[0]) / 1e6; const all = at(n.length * 2 - 1); if (all > 0 && all < 500) { E.gpu += (all - E.gpu) * (E.gpu ? 0.2 : 1); n.forEach((l, i) => { const v = at(i * 2 + 1) - at(i * 2); if (v >= 0) E.time[l] = (E.time[l] ?? v) * 0.8 + v * 0.2; }); } tr.unmap(); tBusy = false; }); }

  // how bright every room is by day, and its tint, as on the photos of it (measured when the room was made ready: tone); at a doorway one goes over into the other
  function base(ms) {
    const at = roomAt(E.cam[0], E.cam[2]); if (at >= 0) here = at; const t = R0.tone?.[here], b = t?.exp ?? R0.exp ?? first ?? R0.exposure ?? 1, w = t?.wb ?? [1, 1, 1], s = E.base && E.ready ? Math.min(1, ms / 420) : 1;
    E.base = E.base ? E.base * (b / E.base) ** s : b; E.cast = E.cast ? E.cast.map((v, i) => v + (w[i] - v) * s) : w; return Math.abs(b / E.base - 1) < 0.005;
  }
  let lap = 0, work = true, still = 0; // while nothing changes, the light on surfaces is worked on in every other frame, twice as much of it: starting that step costs more than its rays
  function uniforms() {
    work = jump > 0 || settling > 0 || boost > 0 || E.frame % 2 === 0; if (work) lap++; still = jump > 0 || settling > 0 || boost > 0 ? 0 : still + 1;
    const { cam, S, W, H, frame } = E, tg = E.tan = Math.tan((E.fov ?? (innerWidth < innerHeight ? 80 : 70)) * Math.PI / 360), k = frame % 64 + 1;
    const c = { ...eye({ cam, yaw: E.yaw, pitch: E.pitch, tan: tg, as: canvas.width / canvas.height, ...E.lens }), W, H, j: [(halton(k, 2) - 0.5) * 2 / W, (halton(k, 3) - 0.5) * 2 / H] }, { vp, F } = c; if (!prev) prev = c;
    const same = prev.vp.every((v, i) => Math.abs(v - vp[i]) < 1e-7), az = S.az * Math.PI / 180, el = S.el * Math.PI / 180; stillN = same && settling <= 0 ? stillN + 1 : 0;
    UF.set(vp, 0); UF.set(prev.vp, 16);
    const near = E.rooms?.[here]?.light || E.light || 0.25, dim = Math.min(1, Math.max(0.04, near / 0.25)), wide = Math.max(1, E.eye); // in the dark the eye opens and noise shows more
    E.dusk = Math.min(1, Math.max(0, (0.25 - S.sky / E.day.max) / 0.2)); E.panes = E.ready ? E.dusk * Math.min(1, Math.max(0, Math.max(0, ...(E.rooms ?? []).map((r) => r.light)) / 0.012 - 0.3)) : 0; // after dusk the lit room shows in the windows
    UF.set([...cam, E.panes, ...c.R, wide, ...c.U, dim, ...F, 0, ...prev.cam, stillN > 1 ? 1 : 0, ...prev.R, E.rods = E.ready ? 1 - Math.min(1, Math.max(0, Math.log(near / 0.004) / 2.5)) : 0, ...prev.U, lap, ...prev.F, E.dusk], 32); UF[47] = E.camera;
    const settle = boost > 0 ? 9 : 0, h2 = E.half === 2 ? 1.6 : 1;
    UF.set([W, H, ...c.j, frame, settle ? settle * h2 : settling > 0 ? 22 : same ? 400 : 40 * h2 * Math.min(2.5, Math.sqrt(wide)), settle ? 6 * h2 : settling > 0 ? 14 : same ? 200 : 9 * h2, jump > 0 ? 0.6 : settling > 0 ? (settling > 135 ? 0.35 : 0.12) : 0.0006], 64);
    UF.set([Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az), 0.012, ...S.sunTint.map((v) => v * E.day.sun * S.sun), E.sharp, S.sky, S.stay, S.exp * E.eye * E.base, R0.contrast || 0, NEAR, (E.light || 0.25) * 3.3, ...prev.j], 72);
    const stride = jump > 0 ? 1 : settling > 0 ? (phone ? 2 : 1) : phone ? 2 : still > 300 ? 2 : 1; E.stride = stride; E.cells = jump > 0 ? (phone ? 2 : 1) : settling > 0 ? (phone ? 6 : 3) : phone ? 8 : (E.refresh > 12 ? 2 : 3) * (still > 300 ? 2 : 1); UF.set([stride, E.half, lights.length, frame % 4, ...(E.glow || [0, 0, 0]).map((v) => v * 0.45), S.lamps, ...S.tint, Math.min(1.2, S.sky), ...E.wb.map((v, i) => v * E.cast[i] * (E.gain?.[i] ?? 1)), Math.log2(E.scale) - 0.7, prev.W, prev.H, jump > 0 ? 3 : settling > 135 ? 2 : settling > 0 ? 1 : 0, E.cells, E.line, zonesN, 1.7 * canvas.width / innerWidth, 0], 88); setLights();
    if (seenOut.length) { const k = E.base; if (Math.abs(viewF[7] / k - 1) > 1e-4) { for (let i = 0; i < 4; i++) viewF[i * 108 + 7] = k; Q.writeBuffer(viewB, 0, viewF); } }
    Q.writeBuffer(uni, 0, UF); prev = c;
  }
  // which pieces are in the picture: inside the view, and not found hidden by the last count
  let camWas = null;
  function choose() { // every frame for every piece: nothing is made here that would have to be thrown away
    const v = prev.vp, c = E.cam, jump = camWas && Math.hypot(c[0] - camWas[0], c[1] - camWas[1], c[2] - camWas[2]) > 0.25; camWas ??= [0, 0, 0]; camWas[0] = c[0]; camWas[1] = c[1]; camWas[2] = c[2]; E.drawn = 0;
    for (let i = 0; i < pieces.length; i++) {
      const p = pieces[i], b = i * 8; if (p.th.gone) { p.on = p.view = false; continue; } let a = 0, l = 0, t = 0, d = 0, n = 0; p.near = c[0] > boxF[b] - 0.05 && c[0] < boxF[b + 4] + 0.05 && c[1] > boxF[b + 1] - 0.05 && c[1] < boxF[b + 5] + 0.05 && c[2] > boxF[b + 2] - 0.05 && c[2] < boxF[b + 6] + 0.05;
      for (let q = 0; q < 8; q++) { const x = boxF[b + (q & 1 ? 4 : 0)], y = boxF[b + (q & 2 ? 5 : 1)], z = boxF[b + (q & 4 ? 6 : 2)], cx = v[0] * x + v[4] * y + v[8] * z + v[12], cy = v[1] * x + v[5] * y + v[9] * z + v[13], w = v[3] * x + v[7] * y + v[11] * z + v[15]; if (cx > w) a++; if (cx < -w) l++; if (cy > w) t++; if (cy < -w) d++; if (w < NEAR) n++; }
      p.view = p.near || (a < 8 && l < 8 && t < 8 && d < 8 && n < 8); if (!p.view || jump) p.seen = true; p.on = !E.cull || (p.view && (p.seen || p.near)); if (p.on) E.drawn++;
    }
  }
  function countHidden(e, view) {
    const r = qRead.find((q) => !q.busy); if (!r || !E.cull || E.frame % (phone ? 6 : 3)) return null; const p = e.beginRenderPass(timed('hidden', { colorAttachments: [], depthStencilAttachment: { view, depthReadOnly: true }, occlusionQuerySet: qs })); p.setViewport(0, 0, E.W, E.H, 0, 1); p.setPipeline(boxPipe); p.setBindGroup(0, gBox);
    r.list = []; pieces.forEach((c, i) => { if (!c.view || c.near) return; r.list.push(i); p.beginOcclusionQuery(i); // counts visible points of the box
      p.draw(36, 1, 0, i); p.endOcclusionQuery(); }); p.end(); e.resolveQuerySet(qs, 0, NP, qBuf, 0); e.copyBufferToBuffer(qBuf, 0, r.b, 0, NP * 8); r.busy = true; return r;
  }
  const quad = (e, label, view, part, pipe, ...g) => { const p = e.beginRenderPass(timed(label, { colorAttachments: [{ view, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }] })); if (part) p.setViewport(0, 0, E.W, E.H, 0, 1); p.setPipeline(pipe); g.forEach((x, i) => p.setBindGroup(i, x)); p.draw(3); p.end(); };
  // which mirrors (after dusk also windows) are in the picture, and where: [mirror, its rectangle in points of the picture]
  function facing() {
    const l = []; if (!mirrors.length) return l; const v = prev.vp, c = E.cam;
    mirrors.forEach((m, i) => {
      if (m.pane ? E.panes <= 0 : !m.pc.on) return; let { n, d, box: [lo, hi] } = m; if (m.at) { const M = objF.subarray(m.at * 16, m.at * 16 + 16), at = (a, w) => [0, 1, 2].map((k) => M[k] * a[0] + M[4 + k] * a[1] + M[8 + k] * a[2] + M[12 + k] * w), p = at(n.map((x) => -x * d), 1); n = at(n, 0); d = -(n[0] * p[0] + n[1] * p[1] + n[2] * p[2]); const q = Array.from({ length: 8 }, (_, k) => at([k & 1 ? hi[0] : lo[0], k & 2 ? hi[1] : lo[1], k & 4 ? hi[2] : lo[2]], 1)); lo = [0, 1, 2].map((k) => Math.min(...q.map((x) => x[k]))); hi = [0, 1, 2].map((k) => Math.max(...q.map((x) => x[k]))); }
      const far = n[0] * c[0] + n[1] * c[1] + n[2] * c[2] + d; if (far < 0.02) return; let x0 = 1, x1 = -1, y0 = 1, y1 = -1, all = false;
      for (let k = 0; k < 8; k++) { const x = k & 1 ? hi[0] : lo[0], y = k & 2 ? hi[1] : lo[1], z = k & 4 ? hi[2] : lo[2], w = v[3] * x + v[7] * y + v[11] * z + v[15]; if (w < NEAR) { all = true; break; } const cx = (v[0] * x + v[4] * y + v[8] * z + v[12]) / w, cy = (v[1] * x + v[5] * y + v[9] * z + v[13]) / w; x0 = Math.min(x0, cx); x1 = Math.max(x1, cx); y0 = Math.min(y0, cy); y1 = Math.max(y1, cy); }
      if (all) { x0 = y0 = -1; x1 = y1 = 1; } x0 = Math.max(-1, x0); y0 = Math.max(-1, y0); x1 = Math.min(1, x1); y1 = Math.min(1, y1); const px = Math.floor((x0 * 0.5 + 0.5) * E.W), py = Math.floor((0.5 - y1 * 0.5) * E.H), pw = Math.min(E.W, Math.ceil((x1 * 0.5 + 0.5) * E.W) + 1) - px, ph = Math.min(E.H, Math.ceil((0.5 - y0 * 0.5) * E.H) + 1) - py;
      if (pw < 2 || ph < 2) return; l.push(m.pane ? { i, n, d, to: 'pan', w: E.W / 2, h: E.H / 2, px: px >> 1, py: py >> 1, pw: (pw >> 1) + 1, ph: (ph >> 1) + 1, x0, x1, y0, y1 } : { i, n, d, to: 'mir', w: E.W, h: E.H, px, py, pw, ph, x0, x1, y0, y1 }); Q.writeBuffer(planeB[i], 0, new Float32Array([...n, d, ...c.map((q, k) => q - 2 * far * n[k]), 0]));
    }); return l;
  }
  function throughMirror({ n, d, x0, x1, y0, y1 }) { // the pieces that can be seen in it
    const v = prev.vp; for (let i = 0; i < pieces.length; i++) {
      const b = i * 8; if (pieces[i].th.gone) { inPlane[i] = 0; continue; } let a = 0, l = 0, t = 0, o = 0, w0 = 0, back = 0;
      for (let q = 0; q < 8; q++) { let x = boxF[b + (q & 1 ? 4 : 0)], y = boxF[b + (q & 2 ? 5 : 1)], z = boxF[b + (q & 4 ? 6 : 2)]; const s = n[0] * x + n[1] * y + n[2] * z + d; if (s < 0) back++; x -= 2 * s * n[0]; y -= 2 * s * n[1]; z -= 2 * s * n[2]; const cx = v[0] * x + v[4] * y + v[8] * z + v[12], cy = v[1] * x + v[5] * y + v[9] * z + v[13], w = v[3] * x + v[7] * y + v[11] * z + v[15]; if (cx > x1 * w) a++; if (cx < x0 * w) l++; if (cy > y1 * w) t++; if (cy < y0 * w) o++; if (w < NEAR) w0++; }
      inPlane[i] = a < 8 && l < 8 && t < 8 && o < 8 && w0 < 8 && back < 8 ? 1 : 0; } }
  const drawAll = (p, glass, only, g0 = gRas) => {
    p.setBindGroup(0, g0); p.setVertexBuffer(0, vb); p.setVertexBuffer(1, nb); p.setIndexBuffer(ib, 'uint32'); let im = null, a = 0, b = 0, hole = false; const out = () => { if (b > a) p.drawIndexed(b - a, 1, a); };
    for (const d of draws) { // neighbours with the same picture in one command, over small hidden things in between: drawing those costs less than another command. What has been taken away is never drawn along
      if (d.th.gone) { hole = true; continue; } if (d.glass !== glass || !(only ? only[d.pc.i] : d.pc.on)) continue; const other = d.look !== im; if (other || hole || d.first - b > 3000) { out(); a = d.first; hole = false; } if (other) p.setBindGroup(1, texBG.get(im = d.look)); b = d.first + d.count; }
    out(); if (!fresh.length) return; let bound = false;
    for (const d of fresh) { if (d.glass !== glass || !(only ? only[d.pc.i] : d.pc.on)) continue; if (!bound) { p.setVertexBuffer(0, own2.vb); p.setVertexBuffer(1, own2.nb); p.setIndexBuffer(own2.ib, 'uint32'); bound = true; } if (d.look !== im) p.setBindGroup(1, texBG.get(im = d.look)); p.drawIndexed(d.count, 1, d.first); }
  };
  // another paint or cupboard is not another time of day: the picture keeps its brightness and its white, so that a colour looks as it was chosen.
  // What the room was like in the light of the photos is put right by how much the change has made it darker or tinted. first0: the room as it came
  let kept = null, first0 = null, early = false; const copyR = (l) => l.map((r) => ({ light: r.light, mean: [...r.mean] })); E.hold = (asWas = false) => { if (!E.ready || !E.rooms || !R0.refs) { early = true; return; } /* changed before the room was measured: it has been measured as changed */ first0 ??= copyR(R0.refs); kept ??= { was: copyR(E.rooms), power }; kept.asWas = asWas && !early; kept.till = E.frame + 150; };
  function release() { if (kept.power && Math.abs(Math.log((power + 1e-6) / (kept.power + 1e-6))) > 0.02) { kept = null; return; } if (E.frame < kept.till || settling > 20 || pBusy) return; R0.refs = kept.asWas ? copyR(first0) : R0.refs.map((r, i) => { const a = kept.was[i], b = E.rooms[i]; if (!a?.light || !b?.light) return r; return { light: r.light * b.light / a.light, mean: r.mean.map((v, k) => v * b.mean[k] / Math.max(a.mean[k], 1e-6)) }; }); kept = null; }
  let turn = 0, was0 = 1, still0 = 0;
  function tick(now) {
    requestAnimationFrame(tick); if (E.paused || E.busy) { tPrev = now; return; } if (++turn % E.div) return; // paused: another tab of the app is in front; busy: the still picture has the graphics card for itself
    const ms = Math.max(1, now - tPrev); E.fps += (1000 / ms - E.fps) * 0.05; tPrev = now; onFrame(Math.min(0.05, ms / 1000)); if (!E.rest) tempo.tick(ms, now); resize(); const steady = base(ms); uniforms(); E.after?.(); // what lies over the picture is laid by the view of this very frame
    if (!E.ready && E.light && !R0.calibrated && R0.exp === undefined) first = 0.28 / E.light; // nothing known about the brightness: a usual one
    if (!E.ready && E.light && E.frame > 90) { // the room has filled with its own light: that is the measure for day and night
      still0 = Math.abs(E.light / was0 - 1) < 0.006 ? still0 + 1 : 0; if (E.light !== was0) was0 = E.light; else still0--;
      if (still0 > 1 || E.frame > 420) { R0.ref = E.light; R0.hue = E.mean.map((v) => v / E.light); R0.refs = E.rooms; if (!R0.calibrated && R0.exp === undefined) R0.exp = 0.28 / E.light; E.ready = true; }
    }
    if (kept) release(); const mine = R0.refs && E.rooms?.[here], less = mine ? R0.refs[here].light / mine.light : R0.ref / E.light;
    const want = kept ? E.eye : E.light && E.ready ? (less < 1 ? Math.max(0.3, less ** 0.86) : less < 100 ? less ** 0.72 : 27.5 * (less / 100) ** 0.45) : 1, even = Math.abs(want / E.eye - 1) < 0.02, calm = even && steady; if (!even) E.eye *= (want / E.eye) ** Math.min(1, ms / (E.frame < 90 ? 60 : 420));
    if (E.mean && E.ready && !kept) { const m = mine ?? E, h = mine ? R0.refs[here] : null; E.wb = E.wb.map((v, i) => v + (Math.min(1.2, Math.max(0.84, ((h ? h.mean[i] / h.light : R0.hue[i]) / (m.mean[i] / m.light)) ** (0.55 - 0.4 * (E.rods || 0)))) - v) * Math.min(1, ms / 420)); } // light of one strong colour stays coloured, and the moon stays cold // white stays nearly white under warm lamps
    stillT = stillN ? stillT + ms : 0; E.rest = stillN > 240 && stillT > (phone ? 4000 : 20000) && !pickReq && !moved && !dirty && calm && E.ready; if (E.rest) { E.div = Math.max(1, E.div); return; }
    choose();
    const p = E.frame & 1, g = T.g[p], e = dev.createCommandEncoder(), wx = Math.ceil(E.W / 8), wy = Math.ceil(E.H / 8), lx = Math.ceil(E.W / E.half / 8), ly = Math.ceil(E.H / E.half / 8);
    tn = []; tOn = TIMES && !tBusy; const view = (t) => t.v1 ??= t.createView(), dep = view(T.dep[p]); if (dirty && now - dirtyT > (phone ? 110 : 0)) { dirtyT = now; redraw(); }
    if (moved) {
      const [a, b] = zone, d = b.map((v, k) => v - a[k]), c = e.beginComputePass(); c.setPipeline(PIPE.comp); c.setBindGroup(0, gComp); c.dispatchWorkgroups(Math.ceil(d[0] / 8), Math.ceil(d[1] / 4), Math.ceil(d[2] / 4)); c.end();
      for (const [from, to, row, size] of [[layD, sdfT, ROW, 1], [layI, idT, ROW2, 2]]) e.copyBufferToTexture({ buffer: from, offset: a[0] * size + row * 4 * (a[1] + N3[1] * a[2]), bytesPerRow: row * 4, rowsPerImage: N3[1] }, { texture: to, origin: a }, d); moved = false;
    }
    if (work) {
      let c = e.beginComputePass(timed('keep')); c.setPipeline(PIPE.keep); c.setBindGroup(0, gKin); c.setBindGroup(1, gKeep); c.dispatchWorkgroups(Math.ceil(CELLS / E.cells / 64)); c.end(); c = e.beginComputePass(timed('soft'));
      c.setPipeline(PIPE.prob); c.setBindGroup(0, gProb); c.setBindGroup(1, gWay); c.dispatchWorkgroups(Math.ceil(PROBES / E.stride / 64)); c.end();
    }
    {
      const at = (t) => ({ view: view(t), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] });
      const r = e.beginRenderPass(timed('draw', { colorAttachments: [at(T.alb), at(T.nrm[p]), at(T.emi), at(T.id), at(T.det)], depthStencilAttachment: { view: dep, depthLoadOp: 'clear', depthStoreOp: 'store', depthClearValue: 0 } }));
      r.setViewport(0, 0, E.W, E.H, 0, 1); r.setPipeline(PIPE.ras); drawAll(r, false); r.end();
    }
    const seen = countHidden(e, dep);
    facing().forEach((m, k, all) => {
      throughMirror(m); const r = e.beginRenderPass(timed('mirror', { colorAttachments: [{ ...(T[m.to + 'M'] ? { view: view(T[m.to + 'M']), resolveTarget: view(T[m.to]) } : { view: view(T[m.to]) }), loadOp: all.findIndex((q) => q.to === m.to) < k ? 'load' : 'clear', storeOp: T[m.to + 'M'] && !all.some((q, j) => j > k && q.to === m.to) ? 'discard' : 'store', clearValue: [0, 0, 0, 0] }], depthStencilAttachment: { view: view(T[m.to + 'D']), depthLoadOp: 'clear', depthStoreOp: 'discard', depthClearValue: 0 } }));
      r.setViewport(0, 0, m.w, m.h, 0, 1); r.setScissorRect(m.px, m.py, Math.min(m.pw, T[m.to].width - m.px), Math.min(m.ph, T[m.to].height - m.py)); r.setPipeline(PIPE[m.to]); r.setBindGroup(2, gPlane[m.i]); drawAll(r, false, inPlane); r.end();
    });
    { const c = e.beginComputePass(timed('rays')); c.setBindGroup(0, gCom); c.setPipeline(PIPE.trace); c.setBindGroup(1, g.trace); c.dispatchWorkgroups(lx, ly); c.end(); }
    { const c = e.beginComputePass(timed('time')); c.setBindGroup(0, gCom); c.setPipeline(PIPE.temp); c.setBindGroup(1, g.temp); c.dispatchWorkgroups(wx, wy); c.end(); }
    { const c = e.beginComputePass(timed('noise')); c.setBindGroup(0, gCom); c.setPipeline(PIPE.atr); for (const a of g.atr) { c.setBindGroup(1, a); c.dispatchWorkgroups(wx, wy); } c.end(); }
    quad(e, 'mix', view(T.hdr), true, PIPE.cps, gCom, g.cps);
    if (draws.some((d) => d.glass && d.pc.on) || fresh.some((d) => d.glass && d.pc.on)) {
      const r = e.beginRenderPass(timed('glass', { colorAttachments: [{ view: view(T.hdr), loadOp: 'load', storeOp: 'store' }], depthStencilAttachment: { view: dep, depthReadOnly: true } }));
      r.setViewport(0, 0, E.W, E.H, 0, 1); r.setPipeline(PIPE.glass); r.setBindGroup(2, T.gRefl); drawAll(r, true); r.end();
    }
    quad(e, 'grow', view(T.taa[p]), false, PIPE.taa, gCom, g.taa);
    if (E.camera) { Q.writeBuffer(glowB, 0, new Float32Array([14 / Math.max(UF[82], 1e-3), 0.62, 0, 0])); g.glow.forEach((s, i) => quad(e, i ? 'small' + i : 'glow', s.to, false, s.pipe, s.g)); }
    const out = ctx.getCurrentTexture(); quad(e, 'show', out.createView(), false, PIPE.show, g.show);
    if (tOn) { e.resolveQuerySet(tq, 0, tn.length * 2, tb, 0); e.copyBufferToBuffer(tb, 0, tr, 0, 256); }
    let rb = null; const q = pickReq;
    if (q) {
      rb = dev.createBuffer({ size: 256, usage: B.COPY_DST | B.MAP_READ }); pickReq = null; const at = (v, n, m) => Math.min(m - 1, Math.max(0, Math.floor(v / n * m)));
      e.copyTextureToBuffer({ texture: T.id, origin: [at(q.x, innerWidth, E.W), at(q.y, innerHeight, E.H)] }, { buffer: rb, bytesPerRow: 256 }, [1, 1]);
    }
    const lit = meter(e); Q.submit([e.finish()]); if (E.snap) { const f = E.snap; E.snap = null; canvas.toBlob(f, 'image/jpeg', 0.94); } if (lit) metered(); if (tOn) clocked();
    if (seen) seen.b.mapAsync(GPUMapMode.READ).then(() => { const n = new Uint32Array(seen.b.getMappedRange()); for (const i of seen.list) if (pieces[i].view) pieces[i].seen = (n[i * 2] | n[i * 2 + 1]) !== 0; seen.b.unmap(); seen.busy = false; });
    if (rb) rb.mapAsync(GPUMapMode.READ).then(() => { const v = new Uint32Array(rb.getMappedRange())[0]; rb.destroy(); const d = v ? all[(v & 0xffff) - 1] : null; q.done(d ? { draw: d, th: d.th, pal: d.pal } : null); });
    E.frame++; if (boost > 0) boost--; else if (settling > 0) settling--;
  }
  // what the still picture (paprsky.js) works with: the card, the lists of things, lights and materials as they are now, and the last steps of a frame
  E.kit = () => ({ dev, Q, buf, group, layout, pl, mod, RC, UF, NL, NEAR, canvas, ctx, FMT, lin, smp, wood, mats, blank, images, pictures, skT, viewT, viewB, ltBuf, palBuf, drawBuf, objBuf, objF, zoneB, seenB, all, things, pieces, lay, texL, drawAll, glowPipes: PIPE.glow, showPipe: PIPE.show, lights, windows: seenOut.length, phone, last: T?.taa[(E.frame + 1) & 1],
    raster: (formats) => { const m = mod(RASTER(RC), 'still'); return dev.createRenderPipeline({ layout: pl(lay.ras, texL), vertex: { module: m, entryPoint: 'vs', buffers: [{ arrayStride: 32, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32x2' }] }, { arrayStride: 4, attributes: [{ shaderLocation: 3, offset: 0, format: 'uint32' }] }] }, fragment: { module: m, entryPoint: 'fs', targets: formats.map((format) => ({ format })) }, depthStencil: deep }); },
    rasters: (uniform) => group(lay.ras, [uniform, drawBuf, palBuf, objBuf, wood, smp, lcT, lin, ...mats.map((t) => t.createView({ dimension: '2d-array' })), zoneB]) });
  E.gpuDone = () => Q.onSubmittedWorkDone(); E.run = async () => { // first the speed of the display, while nothing is drawn yet
    const t = []; await new Promise((ok) => { const f = (n) => { t.push(n); t.length < 26 ? requestAnimationFrame(f) : ok(); }; requestAnimationFrame(f); setTimeout(ok, 1200); });
    const d = t.slice(1).map((v, i) => v - t[i]).sort((a, b) => a - b); if (d.length > 8) E.refresh = Math.min(34, Math.max(4, d[d.length >> 1])); tempo.pace();
    E.savePalette(); E.place(); tPrev = performance.now(); requestAnimationFrame(tick);
  };
  return E;
}
