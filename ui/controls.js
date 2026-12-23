// What the player holds, as the physics' input: the keyboard (W A S D or the arrows) and a game controller, together.
// Plain logic, no page: test/controls.mjs drives it. A controller's buttons that do something once (change up, back on the
// road, camera ...) are sent as the key that does the same (PAD_KEYS), so whatever a key does, its button does too; the wipers
// have a button but no key (PAD_SWITCHES).
export const KEYS = { throttle: ['KeyW', 'ArrowUp'], brake: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  handbrake: ['Space'], clutch: ['ShiftLeft', 'ShiftRight'] };
export const DRIVE_KEYS = Object.values(KEYS).flat();
const any = (held, list) => list.some((k) => held.has(k));
export const fromKeys = (held) => ({ throttle: any(held, KEYS.throttle) ? 1 : 0, brake: any(held, KEYS.brake) ? 1 : 0,
  steer: (any(held, KEYS.left) ? 1 : 0) - (any(held, KEYS.right) ? 1 : 0), handbrake: any(held, KEYS.handbrake), clutch: any(held, KEYS.clutch) });

// ---------- the controller, by the browsers' standard layout (Xbox names; PlayStation: A cross, B circle, X square, Y triangle)
export const PAD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, view: 8, menu: 9, LS: 10, RS: 11, up: 12, down: 13, left: 14, right: 15 };
// the key each button stands for while driving; the triggers, the left stick, A (handbrake) and LB (clutch) are read as they are
export const PAD_KEYS = { [PAD.B]: 'KeyQ', [PAD.X]: 'KeyE', [PAD.Y]: 'KeyR', [PAD.RB]: 'KeyV', [PAD.menu]: 'Escape',
  [PAD.left]: 'Comma', [PAD.right]: 'Period', [PAD.up]: 'KeyI', [PAD.view]: 'Slash', [PAD.RS]: 'KeyY' };
export const PAD_SWITCHES = { [PAD.down]: 'wiper' };  // a button for a switch of the car that has no key (carlive.js SWITCHES)
export const PAD_HELD = { [PAD.LS]: 'KeyJ' };      // held as long as the button is: the horn
export const PAD_TUNE = { dead: 0.12, curve: 1.5, trigger: 0.04, sticky: 0.35 };   // sticky: how far a stick goes before it counts as a press in a menu
// a stick: nothing inside the dead zone, then fine near the middle and full at the rim
export const stick = (x, T = PAD_TUNE) => { const a = Math.abs(x); return a <= T.dead ? 0 : Math.sign(x) * Math.min(1, (a - T.dead) / (0.97 - T.dead)) ** T.curve; };
export const trigger = (x, T = PAD_TUNE) => (x <= T.trigger ? 0 : Math.min(1, (x - T.trigger) / (0.97 - T.trigger)));

// list(): the page's controllers (navigator.getGamepads). read() once a frame: the driving part, and `pressed`: the buttons that
// went down since the last read. The controller in use is the last one touched.
export function createPad(list) {
  const was = new Map(); let id = null;
  const val = (b) => (b ? (typeof b === 'object' ? (b.pressed ? Math.max(b.value, 0.5) : b.value) : b) : 0), down = (b) => !!b && (typeof b === 'object' ? b.pressed || b.value > 0.5 : b > 0.5);
  function read() {
    let pads = []; try { pads = [...(list() || [])].filter((p) => p && p.connected !== false && p.buttons.length >= 10); } catch { /* a page that may not read them */ }
    const pressed = [];
    for (const p of pads) {
      const b = p.buttons.map(down), old = was.get(p.index) || b, touched = b.some((v, i) => v && !old[i]) || p.axes.some((v) => Math.abs(v) > 0.5);
      if (touched || id === null) { if (id !== p.index) { id = p.index; } }
      if (p.index === id) b.forEach((v, i) => { if (v && !old[i]) pressed.push(i); });
      was.set(p.index, b);
    }
    const p = pads.find((q) => q.index === id);
    if (!p) { const lost = id !== null; id = null; was.clear(); return { on: false, lost, pressed: [], down: [], throttle: 0, brake: 0, steer: 0, handbrake: false, clutch: false, look: { x: 0, y: 0 }, busy: false }; }
    const ax = (i) => p.axes[i] || 0, b = p.buttons, steer = -stick(ax(0)) || 0, throttle = trigger(val(b[PAD.RT])), brake = trigger(val(b[PAD.LT]));
    return { on: true, lost: false, pad: p, pressed, down: b.map(down), throttle, brake, steer, handbrake: down(b[PAD.A]), clutch: down(b[PAD.LB]), look: { x: stick(ax(2)), y: stick(ax(3)) },
      nav: { x: ax(0), y: ax(1) }, busy: throttle > 0 || brake > 0 || steer !== 0 || pressed.length > 0 };
  }
  return { read };
}
// both at once: the harder pedal counts, and a steering key wins over the stick
export const together = (k, p) => (!p || !p.on ? k : { throttle: Math.max(k.throttle, p.throttle), brake: Math.max(k.brake, p.brake), steer: k.steer || p.steer,
  handbrake: k.handbrake || p.handbrake, clutch: k.clutch || p.clutch });
export const IDLE = Object.freeze({ throttle: 0, brake: 0, steer: 0, handbrake: false, clutch: false });

// ---------- the shaking in the hands, from what the car really does: strong = the heavy motor (left), weak = the light one (right), 0..1
// s: { speed (m/s), slide (how fast the tyres slide, m/s), spin, locked, abs, rough (the wheels' up-and-down speed, m/s), limiter, hit (m/s, this frame) }
export function rumbleOf(s) {
  const c = (x) => Math.max(0, Math.min(1, x)), go = c((s.speed || 0) / 3);
  const road = c((s.rough || 0) / 1.1) * go, slide = c(((s.slide || 0) - 1) / 8);
  return { strong: c(0.32 * road + 0.3 * slide + (s.locked ? 0.25 * go : 0) + c((s.hit || 0) / 9)),
    weak: c(0.3 * road + 0.45 * slide + (s.spin ? 0.3 : 0) + (s.abs ? 0.4 : 0) + (s.limiter ? 0.25 : 0) + c((s.hit || 0) / 12)) };
}
// sends it on, ten times a second; a hit goes at once
export function createRumble() {
  let since = 9, was = 0;
  return (pad, r, dt, on = true) => {
    since += dt; const m = pad && pad.vibrationActuator; if (!m || !m.playEffect) return false;
    const top = on ? Math.max(r.strong, r.weak) : 0; if (since < 0.1 && top < was + 0.3) return false;
    if (top < 0.02 && was < 0.02) return false;
    since = 0; was = top;
    try { const p = m.playEffect('dual-rumble', { startDelay: 0, duration: top ? 160 : 1, strongMagnitude: on ? r.strong : 0, weakMagnitude: on ? r.weak : 0 }); if (p && p.catch) p.catch(() => {}); } catch { /* no motor */ }
    return true;
  };
}
