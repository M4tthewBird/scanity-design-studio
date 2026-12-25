// Live-lit room, the pilot: keeps the picture as sharp as the device can draw it in time, and its pace even. Knows nothing but the time between frames
// (and the time of the graphics card where the browser tells it), so it can be tried on a model of a phone without one.
const MOST = 34; // the slowest pace it may choose (ms): an even 30 frames a second is nicer than an uneven 45
// the usual time of a few frames: one or two slow ones among them happen on every device and mean nothing
const usual = (a) => { const s = [...a].sort((x, y) => x - y), n = Math.max(1, s.length - (s.length > 12 ? 3 : 1)); let t = 0; for (let i = 0; i < n; i++) t += s[i]; return t / n; };
// E: refresh = the display's own pace (ms), div = every how many of its steps a frame is drawn, scale between min and max = sharpness, auto, frame, gpu
export function pilot(E, phone) {
  const P = { base: 1, w: [], quick: 0, up: 0, roof: 9, until: 0, wait: 15000, step: null, probe: null, trial: 0, again: 12000, next: 0, calm: 0 };
  const pace = () => { const b = phone ? Math.max(1, Math.round(1000 / E.refresh / 60)) : 1; if (E.div === P.base || E.div < b) E.div = b; P.base = b; }; // a phone draws 60 a second, also on a 120 Hz display
  const slower = (now) => { E.div++; P.next = now + P.again; P.again = Math.min(P.again * 2, 240000); P.trial = 0; };
  P.pace = pace; P.tick = (ms, now) => {
    if (ms > 250) { P.w = []; return; } P.w.push(ms); if (E.frame < 60) { P.w = P.w.slice(-23); return; }
    const goal = E.refresh * E.div, n = P.w.length, hurry = n > 7 && n < 24 && now - P.quick > 400 && usual(P.w.slice(-8)) > goal * 1.45; if (n < 24 && !hurry) return;
    const s = P.w.slice(hurry ? -8 : 0).sort((a, b) => a - b), a = usual(s), even = s[s.length - 1 - (s.length >> 2)] < s[s.length >> 2] * 1.2; P.w = []; if (hurry) P.quick = now;
    if (!hurry && even && a / E.div < E.refresh * 0.93) { E.refresh = Math.max(4, a / E.div); pace(); P.probe = null; return; } // the display has sped up
    if (!E.auto) return; const late = a > goal * 1.045, spare = E.gpu ? E.gpu < goal * 0.55 : true;
    if (P.probe) { // the picture was made much smaller to find out who is slow
      const { scale, a: was } = P.probe; P.probe = null; if (a > was * 0.9) { E.scale = scale; if (even || E.div * E.refresh * 1.5 > MOST) { E.refresh = a / E.div; pace(); } else slower(now); } // not the size of the picture: the display's own pace (a power saver), or work that does not shrink with it
      else { E.scale = Math.min(scale * 0.9, E.scale * 1.12); P.roof = scale; P.until = now + P.wait; } P.up = 0; return;
    }
    if (late) {
      P.up = 0; P.calm = now;
      if (P.trial && now - P.trial < 4000) return slower(now); P.trial = 0; // the faster pace was too much again: back, and longer before the next try
      if (P.step && now - P.step.at < 2500) { E.scale = P.step.scale; P.roof = P.step.to; P.until = now + P.wait; P.wait = Math.min(P.wait * 2, 240000); P.step = null; return; } P.step = null; // so was the sharper picture
      if (E.gpu && E.gpu < goal * 0.6 && even) { E.refresh = a / E.div; pace(); return; }
      if (E.scale <= E.min * 1.02) { if (E.refresh * (E.div + 1) <= MOST) { slower(now); E.scale = Math.min(E.max, E.min * 1.25); } else if (even) { E.refresh = a / E.div; pace(); } return; }
      if (even) { P.probe = { scale: E.scale, a }; E.scale = E.min; return; }
      E.scale = Math.max(E.min, E.scale * Math.min(0.94, Math.max(0.7, Math.sqrt(goal * 0.9 / a)))); return;
    }
    if (now - P.calm > 90000) { P.wait = 15000; P.again = 12000; P.calm = now; } // long without trouble
    if (P.trial && now - P.trial > 4000) P.trial = 0; if (P.step && now - P.step.at > 2500) P.step = null;
    if (E.div > P.base && now > P.next && spare) { E.div--; P.trial = now; return; }
    if (E.scale < E.max && ++P.up > 3 && spare && (E.scale * 1.05 < P.roof || now > P.until)) { if (now > P.until) P.roof = 9; const to = Math.min(E.max, E.scale * 1.05); P.step = { scale: E.scale, to, at: now }; E.scale = to; P.up = 0; }
  };
  return P;
}
