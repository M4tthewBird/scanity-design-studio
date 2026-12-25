// Design studio, lamps: each of them can be switched, made stronger or weaker, warmer, colder or coloured by itself. A lamp of the model takes its light with it
// when it is moved; a lamp from the catalogue shines with as many lumens as it is sold with. What has been set is D.lamps[id] = { on, k, T, hex }:
// on: true, false, or nothing (it goes with the lamps of the room), k: strength, T: warmth in kelvins, hex: a colour instead of a warmth.
import { warmth, kelvin } from './svitidla.js?v=1';

const LUMEN = 0.02, lum = (c) => 0.21 * c[0] + 0.72 * c[1] + 0.07 * c[2], even = (c) => { const l = lum(c) || 1; return c.map((v) => Math.max(0.004, v / l)); }, linear = (h) => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2);
/** the colour of light somebody has asked for, as bright as white; null: the one it came with */
const wanted = (r) => (r?.hex ? even(linear(r.hex).map((v) => Math.max(v, 0.015))) : r?.T ? even(warmth(r.T)) : null);

export function lampsOf({ E, things, model, state, turn2, out }) {
  const L = E.room.lights, own = [], glows = (t) => t.draws.some((d) => !d.glass && (d.emi0 ?? d.emi).some((v) => v > 0.05) && !(d.flags & 8)), base = L.map((l) => ({ c: [...l.c], u: [...l.u], v: [...l.v], n: [...l.n] }));
  // whose light it is: the thing it is in or right beside, best one that glows
  L.forEach((l, i) => { if (l.g === 'sky' || l.g === 'day') return; const c = l.c, near = model.filter((t) => !t.shell && !t.blind).map((t) => ({ t, d: Math.hypot(...c.map((v, k) => Math.max(0, t.lo[k] - v, v - t.hi[k]))), s: Math.hypot(...t.hi.map((v, k) => v - t.lo[k])), g: glows(t) })).filter((q) => q.d < (q.g ? 0.35 : 0.12) && q.s < 3.2).sort((a, b) => b.g - a.g || a.d - b.d || a.s - b.s)[0]; own[i] = near?.t ?? null; });
  const mine = (t) => own.flatMap((o, i) => (o === t ? [L[i]] : [])), count = base.length; let key = '';
  /** can it be switched, and does it give light to the room or only glow (a screen)? */
  const has = (t) => { if (!t) return null; if (t.info?.type) return t.info.lamps?.length ? 'light' : t.info.type === '_copy' && glows(t) ? 'glow' : null; const o = t.of ? things.get(t.of) ?? t : t; return mine(o).length ? 'light' : glows(o) && !/window|okno|blind|led_state/i.test(o.cls) ? 'glow' : null; };
  /** the light of a lamp of the model stands and turns with it */
  function follow(t) { own.forEach((o, i) => { if (o !== t) return; const b = base[i], l = L[i], p = out(t, b.c[0], b.c[2]), v = (a) => { const q = turn2(t, a[0], a[2]); return [q[0], a[1], q[1]]; }; l.c = [p[0], b.c[1] + t.y, p[1]]; l.u = v(b.u); l.v = v(b.v); l.n = v(b.n); }); }
  function lay() {
    const D = state(), R = D.lamps; for (const t of new Set(own.filter(Boolean))) { follow(t); const r = R[t.id], c = wanted(r); for (const l of mine(t)) { l.mode = D.gone[t.id] ? 'off' : r?.on === undefined ? undefined : r.on ? 'on' : 'off'; l.dim = r?.k ?? 1; l.tint = c ? c.map((v, k) => v / even(l.col)[k]) : null; } }
    for (const t of model) { const r = R[t.id]; if (!r && !t.lampOn) continue; t.lampOn = !!r; E.shine(t, { on: r?.on ?? null, dim: r?.k ?? 1, col: wanted(r) }); }
    const N = []; for (const id in D.made) { const t = things.get(id); if (!t?.info?.lamps) continue; const r = R[id], c = wanted(r); E.shine(t, { on: r?.on ?? null, dim: r?.k ?? 1, col: c ?? even(warmth(t.info.lamps[0].K)), room: true });
      for (const l of t.info.lamps) { const v = (a) => { const q = turn2(t, a[0], a[2]); return [q[0], a[1], q[1]]; }, p = out(t, l.c[0], l.c[2]), A = l.g === 'ball' ? Math.PI * l.r ** 2 * 4 : 4 * Math.hypot(...l.u) * Math.hypot(...l.v), e = l.lm * LUMEN / (Math.PI * A), w = even(warmth(l.K)); N.push({ g: l.g, c: [p[0], l.c[1] + t.y, p[1]], u: l.g === 'ball' ? [l.r, 0, 0] : v(l.u), v: l.g === 'ball' ? [0, 0, l.r] : v(l.v), n: v(l.n ?? [0, -1, 0]), col: w.map((x) => x * e * (l.g === 'spot' ? 1.4 : 1)), mode: r?.on === undefined ? undefined : r.on ? 'on' : 'off', dim: r?.k ?? 1, tint: c ? c.map((x, k) => x / w[k]) : null }); } }
    const now = JSON.stringify(N.map((l) => [l.g, ...l.c, ...l.u, ...l.v, ...l.n, ...l.col].map((v) => (typeof v === 'number' ? +v.toFixed(3) : v)))); if (now !== key) { key = now; if (N.length || L.length > count) E.lamps(N); } else L.slice(count).forEach((l, i) => Object.assign(l, { mode: N[i]?.mode, dim: N[i]?.dim, tint: N[i]?.tint })); E.wake?.(); E.change(12);
  }
  /** while a lamp is carried its light goes along at once */
  function carry(list) { let some = false; for (const t of list) { if (mine(t).length) { follow(t); some = true; } if (t.info?.lamps) { let k = count; for (const id in state().made) { const q = things.get(id); if (!q?.info?.lamps) continue; if (q !== t) { k += q.info.lamps.length; continue; } for (const l of t.info.lamps) { const o = L[k++], v = (a) => { const p = turn2(t, a[0], a[2]); return [p[0], a[1], p[1]]; }, p = out(t, l.c[0], l.c[2]); if (!o) break; o.c = [p[0], l.c[1] + t.y, p[1]]; if (l.g !== 'ball') { o.u = v(l.u); o.v = v(l.v); } o.n = v(l.n ?? [0, -1, 0]); some = true; } break; } } } if (some) key = ''; return some; }
  /** the light of a lamp of the model in the words of the catalogue, for a copy of it */
  const copyOf = (t) => own.flatMap((o, i) => { if (o !== t) return []; const b = base[i], l = L[i], A = 4 * Math.hypot(...b.u) * Math.hypot(...b.v); return [{ g: l.g === 'bar' ? 'lamp' : l.g, c: b.c, u: b.u, v: b.v, n: b.n, lm: lum(l.col) * Math.PI * A / LUMEN / (l.g === 'spot' ? 1.4 : 1), K: kelvin(l.col) }]; });
  /** what a lamp is set to: { on: true, false or null, k, T, hex, light } */
  function about(t) { const light = has(t); if (!light) return null; const id = t.of ?? t.id, r = state().lamps[id] ?? {}, l = t.info?.lamps ? null : mine(things.get(id) ?? t)[0]; return { id, light: light === 'light', on: r.on ?? null, now: r.on ?? (E.S.lamps > 0.05 || !!l?.stay), k: r.k ?? 1, hex: r.hex ?? null, T: r.T ?? (t.info?.lamps ? t.info.lamps[0].K : l ? kelvin(l.col) : 4000), lm: t.info?.lamps?.reduce((s, q) => s + q.lm, 0) }; }
  return { lay, follow, carry, copyOf, about, has, owner: (i) => own[i], owned: (t) => mine(t).length > 0, any: () => own.some(Boolean) };
}
