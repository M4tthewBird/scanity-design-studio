// Level 2 of a room: its photoreal picture (a Gaussian splat), walked through like the live-lit one and standing exactly in its place.
// A light page of its own: it draws with WebGL 2, so it also runs where the live light does not.
import './embed/scanity-model.js';
const $ = (id) => document.getElementById(id), Q = new URLSearchParams(location.search), touch = matchMedia('(pointer: coarse)').matches || Q.has('mobil');
const say = (t, k) => { $('ltxt').textContent = t; $('bar').style.width = Math.round(k * 100) + '%'; };
const fail = (t) => { $('start').hidden = false; $('start').classList.add('err'); $('ltxt').textContent = t; throw new Error(t); };
const chip = (t, on, f) => { const b = document.createElement('button'); b.className = 'chip'; b.type = 'button'; b.textContent = t; b.setAttribute('aria-pressed', on); b.onclick = f; return b; };
const LIST = await fetch('data/seznam.json', { cache: 'no-cache' }).then((r) => r.json()), want = decodeURIComponent(location.hash.slice(1)), entry = LIST.find((r) => r.id === want && r.splat) || LIST.find((r) => r.splat);
if (!entry) fail('Tahle místnost Level 2 zatím nemá.');
const { id } = entry, ver = entry.v ? '?v=' + entry.v : '', dir = `data/${id}/`; $('lname').textContent = entry.name; document.title = `${entry.name}, Level 2 | Scanity`; addEventListener('hashchange', () => location.reload());

// ---------- the room: where one can walk ----------
const load = async (f) => { const r = await fetch(dir + f + ver); if (!r.ok) fail(`${f}: HTTP ${r.status}`); const b = await r.arrayBuffer(), h = new Uint8Array(b, 0, 2); return h[0] === 0x1f && h[1] === 0x8b ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b; };
say('Připravuji…', 0.02);
const [L, near] = await Promise.all([load('live.json').then((b) => JSON.parse(new TextDecoder().decode(b))), load('volume.bin.gz').then((b) => new Uint8Array(b))]), room = L.room, FLOOR = room.floor, IN = room.inner;
const space = (x, z) => { // free space round a place between the knees and the head
  let d = 9; for (const h of [0.35, 0.8, 1.35]) for (const b of L.blocks) { const i = Math.floor((x - b.lo[0]) / L.vox), j = Math.floor((FLOOR + h - b.lo[1]) / L.vox), k = Math.floor((z - b.lo[2]) / L.vox); if (i >= 0 && j >= 0 && k >= 0 && i < b.n[0] && j < b.n[1] && k < b.n[2]) d = Math.min(d, near[b.off + i + b.n[0] * (j + b.n[1] * k)] / 255 * L.dmax); }
  return d;
};

// ---------- the eye ----------
const cam = [0, 1.6, 0], keys = {}, pad = { x: 0, y: 0 }; let yaw = 0, pitch = 0;
function look(p, t) { cam.splice(0, 3, p[0], p[2], -p[1]); const d = [t[0] - p[0], t[2] - p[2], -(t[1] - p[1])]; yaw = Math.atan2(-d[0], -d[2]); pitch = Math.atan2(d[1], Math.hypot(d[0], d[2])); }
function views(i) { if (i >= 0) look(room.views[i][1], room.views[i][2]); $('views').replaceChildren(...room.views.map((v, n) => chip(v[0], n === i, () => views(n)))); }
function walk(dt) {
  const on = (a, b) => (keys[a] || keys[b] ? 1 : 0), f = on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown') - pad.y, s = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft') + pad.x, v = (keys.ShiftLeft ? 3.2 : 1.6) * dt, sy = Math.sin(yaw), cy = Math.cos(yaw);
  if (f || s) { // walls and furniture push the walker away, so one slides along them and never sticks
    let x = cam[0] + (-sy * f + cy * s) * v, z = cam[2] + (-cy * f - sy * s) * v; const was = space(cam[0], cam[2]);
    for (let i = 0; i < 4; i++) { const d = space(x, z); if (d >= 0.2) break; const h = 0.03, gx = space(x + h, z) - space(x - h, z), gz = space(x, z + h) - space(x, z - h), l = Math.hypot(gx, gz); if (l < 1e-4) break; const p = Math.min(0.2 - d, v + 0.01); x += gx / l * p; z += gz / l * p; }
    if (space(x, z) > 0.1 || space(x, z) >= was) { cam[0] = x; cam[2] = z; }
  }
  cam[1] += (on('KeyE') - on('KeyQ')) * dt; const lim = (i, a, b) => { cam[i] = Math.min(b, Math.max(a, cam[i])); }; lim(0, IN[0][0], IN[0][1]); lim(2, IN[2][0], IN[2][1]); lim(1, FLOOR + 0.4, IN[1][1] - 0.05);
}
addEventListener('keydown', (e) => { if (!e.ctrlKey && !e.metaKey) keys[e.code] = true; }); addEventListener('keyup', (e) => { keys[e.code] = false; }); addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
{
  const hand = $('hand'); let held = null;
  hand.addEventListener('pointerdown', (e) => { if (held) return; held = { id: e.pointerId, x: e.clientX, y: e.clientY }; hand.setPointerCapture(e.pointerId); });
  hand.addEventListener('pointermove', (e) => { if (e.pointerId !== held?.id) return; const k = touch ? 0.0052 : 0.0032; yaw += (e.clientX - held.x) * k; pitch = Math.max(-1.45, Math.min(1.45, pitch + (e.clientY - held.y) * k)); held.x = e.clientX; held.y = e.clientY; });
  const off = (e) => { if (e.pointerId === held?.id) held = null; }; hand.addEventListener('pointerup', off); hand.addEventListener('pointercancel', off);
  const p = $('pad'), r = 44; let finger = null; p.hidden = !touch;
  const to = (e) => { const b = p.getBoundingClientRect(); let x = (e.clientX - b.left - b.width / 2) / r, y = (e.clientY - b.top - b.height / 2) / r; const l = Math.max(1, Math.hypot(x, y)); pad.x = x / l; pad.y = y / l; $('knob').style.translate = `${pad.x * r}px ${pad.y * r}px`; };
  p.addEventListener('pointerdown', (e) => { finger = e.pointerId; p.setPointerCapture(finger); to(e); }); p.addEventListener('pointermove', (e) => { if (e.pointerId === finger) to(e); });
  const up = () => { finger = null; pad.x = pad.y = 0; $('knob').style.translate = '0 0'; }; p.addEventListener('pointerup', up); p.addEventListener('pointercancel', up);
}

// ---------- the panel, and the way back to Level 1: one stays standing in the same place ----------
const PLACE = 'scanity-misto', go = (url) => { sessionStorage.setItem(PLACE, JSON.stringify({ id, cam, yaw, pitch })); location.href = url; };
$('rooms').replaceChildren(...LIST.map((r) => chip(r.name, r.id === id, () => { if (r.id !== id) location.href = `./${location.search}#${r.id}`; })));
$('levels').replaceChildren(chip('Level 1 · Živé světlo', false, () => go(`./${location.search}#${id}`)), chip('Level 2 · Gaussian', true, () => {}));
const fold = (c) => { $('panel').classList.toggle('closed', c); $('fold').setAttribute('aria-expanded', !c); }; $('fold').onclick = () => fold(!$('panel').classList.contains('closed')); fold(touch);
views(0); try { const p = JSON.parse(sessionStorage.getItem(PLACE)); if (p?.id === id) { cam.splice(0, 3, ...p.cam); ({ yaw, pitch } = p); views(-1); } } catch {} sessionStorage.removeItem(PLACE);

// ---------- the picture ----------
const fov = () => (innerWidth < innerHeight ? 80 : 70), most = () => Math.min(devicePixelRatio || 1, 2, Math.sqrt((touch ? 3e6 : 6e6) / (innerWidth * innerHeight))); // as sharp as the screen, within reason
const el = document.createElement('scanity-model'); el.className = 'scan'; el.setAttribute('loading', 'manual'); el.setAttribute('src', dir + 'gaussian.sog' + ver);
el.transform = { rotation: [[-1, 0, 0], [0, 0, -1], [0, -1, 0]] }; el.orbit.fov = fov(); el.orbit.idleDelay = 1e12; el.settings = { background: { color: [0.2, 0.21, 0.23] } };
let ratio = Math.min(most(), touch ? 1.2 : 1.5), shown = 0, calm = 0, last = '', t0 = 0, here = false; const slow = []; el.maxPixelRatio = ratio;
function sharp(r) { const d = el._app.graphicsDevice; if (Math.abs(r - shown) < 0.02) return; shown = r; d.maxPixelRatio = r; el._app.resizeCanvas(Math.max(1, el.clientWidth), Math.max(1, el.clientHeight)); }
el._update = (dt) => { // this page's eye instead of the component's own
  const c = el._camera; if (!c) return; const now = performance.now(), ms = now - t0; t0 = now; walk(Math.min(0.05, dt));
  const k = [...cam, yaw, pitch, innerWidth, innerHeight].map((v) => v.toFixed(4)).join(); if (k !== last) calm = 0; else calm++; last = k;
  if (!calm && ms < 200) { // while moving: as sharp as the device manages in time
    slow.push(ms); if (slow.length >= 40) { const m = slow.sort((a, b) => a - b)[28]; slow.length = 0; if (m > 24) ratio = Math.max(0.7, ratio * 0.86); else if (m < 18.5) ratio = Math.min(most(), ratio * 1.08); }
  }
  sharp(calm > 14 ? most() : Math.min(ratio, most())); // standing still: the sharpest
  c.setPosition(...cam); c.setEulerAngles(pitch * 180 / Math.PI, yaw * 180 / Math.PI, 0); c.camera.fov = fov();
  if (here && calm > 90) el.setActive(false); // nothing moves: nothing is drawn (while the scan is still coming, drawing goes on: stopped before it came, the page stayed grey until the first move)
};
setInterval(() => { if (el._active === false && ([...cam, yaw, pitch, innerWidth, innerHeight].map((v) => v.toFixed(4)).join() !== last || pad.x || pad.y || Object.values(keys).some(Boolean))) { calm = 0; t0 = performance.now(); el.setActive(true); } }, 30);
document.body.prepend(el); const mb = (v) => (v / 1048576).toFixed(0); el.addEventListener('progress', (e) => say(`Stahuji ${mb(e.detail * entry.splat)} z ${mb(entry.splat)} MB…`, 0.05 + 0.9 * e.detail));
await el.load().catch((e) => fail('Level 2 se nepodařilo spustit: ' + e.message)); el._app.systems.gsplat.on('frame:request', () => el.redraw()); here = true; calm = 0; say('', 1); $('start').hidden = true;
window.level2 = { cam, el, views, get yaw() { return yaw; }, set yaw(v) { yaw = v; }, get pitch() { return pitch; }, set pitch(v) { pitch = v; }, get ratio() { return shown; } };
