// Live-lit room, the map of distances made anew: when something in the room changes, the graphics card lays the part of the map round it again
// from the triangles of what stands there now. First every triangle is drawn into the cells it touches (a cell keeps the nearest point of a surface),
// then the nearest points spread along the three directions one after another, and what comes out goes into the map of the still room, or into
// the block of a piece that is about to be moved.
const TILE = 5; // one item of work: a triangle and a cube of so many cells
const TRI = 10; // numbers a triangle takes: three corners, counted in cells from the corner of the region, and its material
export const ZONED = 1024; // added to a material that is laid differently on parts of a wall
const REACH = 26; // how far the map sees, in cells

const HEAD = `
struct Q { rn:vec4i, u0:vec4i, un:vec4i, k:vec4f, row:vec4u };
@group(0) @binding(0) var<uniform> q:Q;
fn at(v:vec3i)->i32{ return v.x+q.rn.x*(v.y+q.rn.y*v.z); }
fn off(s:u32)->vec3f{ return vec3f(f32(s&127u),f32((s>>7u)&127u),f32((s>>14u)&127u))/63.5-1; }`;

// zones: parts of walls with another material: a line along the wall (start, direction), from-to along it, from-to in height, which material is replaced by which
const DRAW = `${HEAD}
struct Zn { a:vec4f, b:vec4f, c:vec4f };
@group(0) @binding(1) var<storage,read> tri:array<u32>;
@group(0) @binding(2) var<storage,read> item:array<vec2u>;
@group(0) @binding(3) var<storage,read_write> best:array<atomic<u32>>;
@group(0) @binding(4) var<storage,read_write> seed:array<u32>;
@group(0) @binding(5) var<storage,read> zone:array<Zn>;
fn corner(i:u32)->vec3f{ return bitcast<vec3f>(vec3u(tri[i],tri[i+1],tri[i+2])); }
fn nearest(p:vec3f,a:vec3f,b:vec3f,c:vec3f)->vec3f{
  let ab=b-a; let ac=c-a; let ap=p-a; let d1=dot(ab,ap); let d2=dot(ac,ap); if(d1<=0&&d2<=0){ return a; }
  let bp=p-b; let d3=dot(ab,bp); let d4=dot(ac,bp); if(d3>=0&&d4<=d3){ return b; }
  let vc=d1*d4-d3*d2; if(vc<=0&&d1>=0&&d3<=0){ return a+ab*(d1/max(d1-d3,1e-12)); }
  let cp=p-c; let d5=dot(ab,cp); let d6=dot(ac,cp); if(d6>=0&&d5<=d6){ return c; }
  let vb=d5*d2-d1*d6; if(vb<=0&&d2>=0&&d6<=0){ return a+ac*(d2/max(d2-d6,1e-12)); }
  let va=d3*d6-d5*d4; if(va<=0&&(d4-d3)>=0&&(d5-d6)>=0){ return b+(c-b)*((d4-d3)/max((d4-d3)+(d5-d6),1e-12)); }
  let s=1/(va+vb+vc); return a+ab*(vb*s)+ac*(vc*s); }
fn material(m:u32,p:vec3f)->u32{ if(m<${ZONED}u){ return m; } let g=m-${ZONED}u; let w=p*q.k.y+vec3f(q.k.zw,bitcast<f32>(q.row.w)); var o=g; for(var i=0u;i<q.row.z;i++){ let z=zone[i]; if(u32(z.c.z)!=g){ continue; } let d=w.xz-z.a.xy; let s=dot(d,z.a.zw); if(s>=z.b.x&&s<=z.b.y&&w.y>=z.b.z&&w.y<=z.b.w&&abs(d.x*z.a.w-d.y*z.a.z)<z.c.x){ o=u32(z.c.w); } } return o; }
fn work(i:u32,last:bool){ if(i>=u32(q.rn.w)){ return; } let it=item[i]; let t=it.x*${TRI}u; let a=corner(t); let b=corner(t+3); let c=corner(t+6);
  let o=vec3i(i32(it.y&1023u),i32((it.y>>10u)&1023u),i32(it.y>>20u)); let e=min(min(o+${TILE - 1},vec3i(floor(max(a,max(b,c))+.5))),q.rn.xyz-1);
  for(var z=o.z;z<=e.z;z++){ for(var y=o.y;y<=e.y;y++){ for(var x=o.x;x<=e.x;x++){ let v=vec3i(x,y,z); let p=vec3f(v)+.5; let n=nearest(p,a,b,c); let d=length(n-p); if(d>=1){ continue; } let k=at(v); let s=u32((1-d)*1.6e7)+1u;
    if(!last){ atomicMax(&best[k],s); } else if(s+40000u>=atomicLoad(&best[k])){ let r=vec3u(clamp((n-p+1)*63.5+.5,vec3f(0),vec3f(127))); seed[k]=r.x|(r.y<<7u)|(r.z<<14u)|(material(tri[t+9],n)<<21u)|0x80000000u; } } } } }
@compute @workgroup_size(64) fn one(@builtin(global_invocation_id) g:vec3u){ work(g.x,false); }
@compute @workgroup_size(64) fn two(@builtin(global_invocation_id) g:vec3u){ work(g.x,true); }`;

// where the nearest point is, passed on: a cell keeps the number of the cell that has it
const SPREAD = `${HEAD}
@group(0) @binding(1) var<storage,read> seed:array<u32>;
@group(0) @binding(2) var<storage,read> fro:array<u32>;
@group(0) @binding(3) var<storage,read_write> to:array<u32>;
fn pack(v:vec3i)->u32{ return u32(v.x)|(u32(v.y)<<10u)|(u32(v.z)<<20u)|0x80000000u; }
@compute @workgroup_size(8,4,4) fn x(@builtin(global_invocation_id) g:vec3u){ let v=vec3i(g)+vec3i(q.u0.x,0,0); if(v.x>=q.u0.x+q.un.x||v.y>=q.rn.y||v.z>=q.rn.z){ return; } let c=at(v); var b=1e9; var w=0u;
  for(var d=0;d<=${REACH};d++){ if(d>1&&f32((d-1)*(d-1))>b){ break; } for(var s=-1;s<=1;s+=2){ let x=v.x+d*s; if(x<0||x>=q.rn.x){ continue; } let e=seed[c+d*s]; if(e==0u){ continue; } let o=off(e)+vec3f(f32(d*s),0,0); let l=dot(o,o); if(l<b){ b=l; w=pack(vec3i(x,v.yz)); } } } to[c]=w; }
fn far(v:vec3i,w:u32)->f32{ let s=vec3i(i32(w&1023u),i32((w>>10u)&1023u),i32((w>>20u)&1023u)); let o=vec3f(s-v)+off(seed[at(s)]); return dot(o,o); }
@compute @workgroup_size(8,4,4) fn y(@builtin(global_invocation_id) g:vec3u){ let v=vec3i(g)+vec3i(q.u0.xy,0); if(v.x>=q.u0.x+q.un.x||v.y>=q.u0.y+q.un.y||v.z>=q.rn.z){ return; } let c=at(v); var b=1e9; var w=0u;
  for(var d=0;d<=${REACH};d++){ if(d>1&&f32((d-1)*(d-1))>b){ break; } for(var s=-1;s<=1;s+=2){ let y=v.y+d*s; if(y<0||y>=q.rn.y){ continue; } let e=fro[c+d*s*q.rn.x]; if(e==0u){ continue; } let l=far(v,e); if(l<b){ b=l; w=e; } } } to[c]=w; }`;

const LAST = (block) => `${HEAD}
@group(0) @binding(1) var<storage,read> seed:array<u32>;
@group(0) @binding(2) var<storage,read> fro:array<u32>;
@group(0) @binding(3) var<storage,read_write> oD:array<u32>;
${block ? '' : '@group(0) @binding(4) var<storage,read_write> oI:array<u32>;'}
fn far(v:vec3i,w:u32)->f32{ let s=vec3i(i32(w&1023u),i32((w>>10u)&1023u),i32((w>>20u)&1023u)); let o=vec3f(s-v)+off(seed[at(s)]); return dot(o,o); }
fn one(v:vec3i)->vec2u{ let c=at(v); var b=1e9; var w=0u; let l=q.rn.x*q.rn.y;
  for(var d=0;d<=${REACH};d++){ if(d>1&&f32((d-1)*(d-1))>b){ break; } for(var s=-1;s<=1;s+=2){ let z=v.z+d*s; if(z<0||z>=q.rn.z){ continue; } let e=fro[c+d*s*l]; if(e==0u){ continue; } let f=far(v,e); if(f<b){ b=f; w=e; } } }
  if(w==0u){ return vec2u(255u,0u); } let s=vec3i(i32(w&1023u),i32((w>>10u)&1023u),i32((w>>20u)&1023u)); return vec2u(min(255u,u32(sqrt(b)*q.k.x+.5)),(seed[at(s)]>>21u)&1023u); }
${block ? `@compute @workgroup_size(8,4,4) fn main(@builtin(global_invocation_id) g:vec3u){ let v=vec3i(g); if(any(v>=q.un.xyz)){ return; } let r=one(v); oD[q.row.x+u32(at(v))]=r.x|(r.y<<8u); }`
    : `@compute @workgroup_size(2,4,4) fn main(@builtin(global_invocation_id) g:vec3u){ let v=vec3i(i32(g.x)*4,vec2i(g.yz)); if(any(v>=q.un.xyz)){ return; } var a=0u; var c=vec2u(0); for(var i=0;i<4;i++){ if(v.x+i>=q.un.x){ break; } let r=one(v+vec3i(i,0,0)+q.u0.xyz); a|=r.x<<(8u*u32(i)); c[i>>1u]|=r.y<<(16u*(u32(i)&1u)); }
  let row=g.y+u32(q.un.y)*g.z; oD[g.x+q.row.x*row]=a; oI[g.x*2u+q.row.y*row]=c.x; oI[g.x*2u+1u+q.row.y*row]=c.y; }`}`;

export function mapper(dev, { vox, dmax, most, zones }) {
  const B = GPUBufferUsage, Q = dev.queue, k = 255 * vox / dmax, C = GPUShaderStage.COMPUTE;
  const layout = (list) => dev.createBindGroupLayout({ entries: [...list].map((c, binding) => ({ binding, visibility: C, buffer: { type: { u: 'uniform', r: 'read-only-storage', w: 'storage' }[c] } })) });
  const lay = { draw: layout('urrwwr'), spread: layout('urrw'), last: layout('urrww'), block: layout('urrw') };
  const mod = (code, label) => { const m = dev.createShaderModule({ code, label }); m.getCompilationInfo().then((i) => i.messages.filter((x) => x.type === 'error').slice(0, 4).forEach((x) => console.error('WGSL', label, x.lineNum + ':' + x.linePos, x.message))); return m; };
  const pipe = (l, module, entryPoint) => dev.createComputePipeline({ layout: dev.createPipelineLayout({ bindGroupLayouts: [l] }), compute: { module, entryPoint } });
  const mDraw = mod(DRAW, 'map draw'), mSpread = mod(SPREAD, 'map spread');
  const P = { one: pipe(lay.draw, mDraw, 'one'), two: pipe(lay.draw, mDraw, 'two'), x: pipe(lay.spread, mSpread, 'x'), y: pipe(lay.spread, mSpread, 'y'), last: pipe(lay.last, mod(LAST(false), 'map last'), 'main'), block: pipe(lay.block, mod(LAST(true), 'map block'), 'main') };
  const store = (size) => dev.createBuffer({ size: Math.max(16, Math.ceil(size / 4) * 4), usage: B.STORAGE | B.COPY_DST | B.COPY_SRC });
  const R = {}; // the work buffers are made when the first change comes, as large as it needs
  let tb = null, ib = null, T = new ArrayBuffer(TRI * 4 * 4096), F = new Float32Array(T), W = new Uint32Array(T), I = new Uint32Array(8192), nt = 0, ni = 0;
  const need = (size, ...names) => { for (const n of names) if (!R[n] || R[n].size < size) { R[n]?.destroy(); R[n] = store(Math.min(size * 1.4, Math.max(size, most * 4))); } };
  const more = () => { const t = new ArrayBuffer(T.byteLength * 2); new Uint8Array(t).set(new Uint8Array(T)); T = t; F = new Float32Array(T); W = new Uint32Array(T); }, moreI = () => { const t = new Uint32Array(I.length * 2); t.set(I); I = t; };

  // a triangle in cells of the region; big ones are cut into cubes, and those the triangle does not come near are left out
  function triangle(n, ax, ay, az, bx, by, bz, cx, cy, cz, pal) {
    const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 1.5)), y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 1.5)), z0 = Math.max(0, Math.ceil(Math.min(az, bz, cz) - 1.5));
    const x1 = Math.min(n[0] - 1, Math.floor(Math.max(ax, bx, cx) + 0.5)), y1 = Math.min(n[1] - 1, Math.floor(Math.max(ay, by, cy) + 0.5)), z1 = Math.min(n[2] - 1, Math.floor(Math.max(az, bz, cz) + 0.5));
    if (x0 > x1 || y0 > y1 || z0 > z1) return;
    if ((nt + 1) * TRI > F.length) more();
    const o = nt * TRI; F[o] = ax; F[o + 1] = ay; F[o + 2] = az; F[o + 3] = bx; F[o + 4] = by; F[o + 5] = bz; F[o + 6] = cx; F[o + 7] = cy; F[o + 8] = cz; W[o + 9] = pal;
    const add = (x, y, z) => { if (ni * 2 + 2 > I.length) moreI(); I[ni * 2] = nt; I[ni * 2 + 1] = x | (y << 10) | (z << 20); ni++; };
    if (x1 - x0 < TILE && y1 - y0 < TILE && z1 - z0 < TILE) add(x0, y0, z0);
    else {
      const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      const h = TILE / 2, far = h * Math.sqrt(3) + 1; const side = (px, py, pz, qx, qy, qz, X, Y, Z) => { const ex = qx - px, ey = qy - py, ez = qz - pz, mx = ey * nz - ez * ny, my = ez * nx - ex * nz, mz = ex * ny - ey * nx, m = Math.hypot(mx, my, mz) || 1; return ((X - px) * mx + (Y - py) * my + (Z - pz) * mz) / m; }; // how far outside an edge
      for (let z = z0; z <= z1; z += TILE) for (let y = y0; y <= y1; y += TILE) for (let x = x0; x <= x1; x += TILE) {
        const X = x + h, Y = y + h, Z = z + h; if (Math.abs((X - ax) * nx + (Y - ay) * ny + (Z - az) * nz) > far) continue;
        if (side(ax, ay, az, bx, by, bz, X, Y, Z) > far || side(bx, by, bz, cx, cy, cz, X, Y, Z) > far || side(cx, cy, cz, ax, ay, az, X, Y, Z) > far) continue; add(x, y, z);
      }
    }
    nt++;
  }
  const uniform = (rn, u0, un, row, lo) => { const b = dev.createBuffer({ size: 80, usage: B.UNIFORM | B.COPY_DST }), a = new ArrayBuffer(80), i = new Int32Array(a), f = new Float32Array(a), u = new Uint32Array(a); i.set([...rn, ni], 0); i.set([...u0, 0], 4); i.set([...un, 0], 8); f.set([k, vox, lo[0], lo[1]], 12); u.set([row[0], row[1], zones.count(), 0], 16); f[19] = lo[2]; Q.writeBuffer(b, 0, a); return b; };
  const group = (l, ...res) => dev.createBindGroup({ layout: l, entries: res.map((buffer, binding) => ({ binding, resource: { buffer } })) });
  const send = () => {
    if (!tb || tb.size < nt * TRI * 4) { tb?.destroy(); tb = store(Math.max(4096, nt * 1.5) * TRI * 4); } if (!ib || ib.size < ni * 8) { ib?.destroy(); ib = store(Math.max(4096, ni * 1.5) * 8); }
    if (nt) Q.writeBuffer(tb, 0, T, 0, nt * TRI * 4); if (ni) Q.writeBuffer(ib, 0, I, 0, ni * 2);
  };
  // the three steps for a region of rn cells whose part un from u0 on is wanted
  function steps(e, rn, u0, un, U, last, ...to) {
    const size = rn[0] * rn[1] * rn[2] * 4; need(size, 'best', 'seed', 'a', 'b'); for (const b of [R.best, R.seed]) e.clearBuffer(b, 0, size);
    const c = e.beginComputePass({ label: 'map' }), g = (a, b, d) => { c.setPipeline(a); c.setBindGroup(0, b); c.dispatchWorkgroups(...d); }, up = (n, s) => Math.ceil(n / s), draw = group(lay.draw, U, tb, ib, R.best, R.seed, zones.buffer());
    if (ni) { g(P.one, draw, [up(ni, 64)]); g(P.two, draw, [up(ni, 64)]); }
    g(P.x, group(lay.spread, U, R.seed, R.b, R.a), [up(un[0], 8), up(rn[1], 4), up(rn[2], 4)]); g(P.y, group(lay.spread, U, R.seed, R.a, R.b), [up(un[0], 8), up(un[1], 4), up(rn[2], 4)]);
    if (last === P.block) g(last, group(lay.block, U, R.seed, R.b, ...to), [up(un[0], 8), up(un[1], 4), up(un[2], 4)]); else g(last, group(lay.last, U, R.seed, R.b, R.d, R.i), [up(un[0], 8), up(un[1], 4), up(un[2], 4)]); c.end();
  }
  return {
    REACH, most,
    // a part of the still room: a..b in cells of the map (n: its size, lo: its corner in metres). each(add): calls add for every triangle there, corners in metres
    room({ a, b, n, lo, each, dist, ids, read }) {
      const cut = (a, b) => { // a region too large for the work buffers is done in parts
        const r0 = a.map((v) => Math.max(0, v - REACH)), r1 = b.map((v, i) => Math.min(n[i], v + REACH)), rn = r1.map((v, i) => v - r0[i]);
        if (rn[0] * rn[1] * rn[2] > most) { const i = [0, 1, 2].reduce((p, q) => (b[q] - a[q] > b[p] - a[p] ? q : p), 0), m = a[i] + ((b[i] - a[i]) >> 1), x = b.slice(), y = a.slice(); x[i] = y[i] = m; if (m === a[i]) return; cut(a, x); cut(y, b); return; }
        nt = ni = 0; const o = r0.map((v, i) => lo[i] + v * vox), s = 1 / vox; each(o, r1.map((v, i) => lo[i] + v * vox), (ax, ay, az, bx, by, bz, cx, cy, cz, pal) => triangle(rn, (ax - o[0]) * s, (ay - o[1]) * s, (az - o[2]) * s, (bx - o[0]) * s, (by - o[1]) * s, (bz - o[2]) * s, (cx - o[0]) * s, (cy - o[1]) * s, (cz - o[2]) * s, pal));
        const un = b.map((v, i) => v - a[i]), row = [Math.ceil(un[0] / 256) * 64, Math.ceil(un[0] * 2 / 256) * 64], enc = dev.createCommandEncoder(); send(); need(row[0] * 4 * un[1] * un[2], 'd'); need(row[1] * 4 * un[1] * un[2], 'i'); // each part is sent off by itself: they share their buffers
        const U = uniform(rn, a.map((v, i) => v - r0[i]), un, row, o); steps(enc, rn, a.map((v, i) => v - r0[i]), un, U, P.last);
        enc.copyBufferToTexture({ buffer: R.d, bytesPerRow: row[0] * 4, rowsPerImage: un[1] }, { texture: dist, origin: a }, un); enc.copyBufferToTexture({ buffer: R.i, bytesPerRow: row[1] * 4, rowsPerImage: un[1] }, { texture: ids, origin: a }, un);
        const back = read && dev.createBuffer({ size: row[0] * 4 * un[1] * un[2], usage: B.COPY_DST | B.MAP_READ }); if (back) enc.copyBufferToBuffer(R.d, 0, back, 0, back.size); Q.submit([enc.finish()]); U.destroy();
        if (back) back.mapAsync(GPUMapMode.READ).then(() => { read(new Uint8Array(back.getMappedRange()), a, un, row[0] * 4); back.destroy(); }, () => {});
      };
      cut(a, b);
    },
    // the block of a piece: n cells from the corner lo, written into `to` from place o on
    block({ n, lo, each, to, o }) {
      if (n[0] * n[1] * n[2] > most) return false; nt = ni = 0; const s = 1 / vox; each(lo, n.map((v, i) => lo[i] + v * vox), (ax, ay, az, bx, by, bz, cx, cy, cz, pal) => triangle(n, (ax - lo[0]) * s, (ay - lo[1]) * s, (az - lo[2]) * s, (bx - lo[0]) * s, (by - lo[1]) * s, (bz - lo[2]) * s, (cx - lo[0]) * s, (cy - lo[1]) * s, (cz - lo[2]) * s, pal));
      const e = dev.createCommandEncoder(); send(); const U = uniform(n, [0, 0, 0], n, [o, 0], lo); steps(e, n, [0, 0, 0], n, U, P.block, to); Q.submit([e.finish()]); U.destroy(); return true;
    },
    stats: () => ({ triangles: nt, items: ni }),
  };
}
