// The camera's places: V steps through them. Each view is a short list of numbers (VIEWS), so the next car brings its own
// (a `views` block in its file under cars/; what it leaves out is worked out from its size, viewsFor below).
//
//   chase    behind the car (the two lenses on C), as it has been since the start
//   cockpit  the driver's eye (cockpit.js)
//   hood     on the bonnet, just ahead of the windscreen: the bonnet nods in front of you, the camera is a little calmer
//   bumper   in the nose, low over the road: the car itself is not drawn, so nothing of any nose can be in the way; the most speed
//   far      further back and higher, with a longer lens: more of the road ahead, the car small in the land
//   side     low beside the rear wheel: the suspension, the dust and the wall going by. It changes to the other side of the
//            car by itself where a wall leaves no room
//
// In every view: hold Z or X to glance left or right, both to look behind; drag the mouse to look round the car (from the
// driver's seat: turn the head), the wheel goes closer and further. Let go and drive, and it goes back by itself.
//
// Four kinds of place: 'arm' (follows behind on a lagging arm), 'mount' (bolted to the body, moves as it does), 'seat', and
// the orbit you drag. Nothing here touches the driving. No Three.js, so test/cameras.mjs drives it in Node.
// Axes: `x east, y north, z up` for places on the map (z above sea level); the car's own frame is the model's: x forward,
// y up, z to the right (metres).
import { clearShare, landUnder, nextShare, offWalls, solidAt } from './camera.js';
import { cockpitView, COCKPIT } from './cockpit.js';
import { createFeel, stepFeel, FEEL } from './camfeel.js';
import { locate, groundAt, wallOf, underHill, CAR_HALF } from './track.js';

export const ORDER = ['chase', 'cockpit', 'hood', 'bumper', 'far', 'side'];
export const LENS = { classic: { back: 6.8, up: 2.3, fov: 0 }, long: { back: 5.4, up: 2.07, fov: -11 } };

// arm:   back, up (m from the car's middle), lat (m to the side), yawRate and posRate (how quickly it follows the car's
//        heading and place, 1/s: low = lazy, shows a slide), boom (share of the springy arm), aim: [ahead, up, side] (m)
// mount: eye (the car's frame), pitch (degrees down), steady (share of the body's nod and roll it does not follow), lead
//        (s: turns into the corner by this much of the car's turning), bare: the car is left out of the picture (its shadow stays)
// both:  fov (degrees added to camfeel.js' 60), widen (share of its widening with speed), shake, note (the word on screen)
export const VIEWS = {
  chase: { kind: 'arm', note: 'camera: chase', ...LENS.long, lat: 0, yawRate: 3, posRate: 6, boom: 1, aim: [0, 0.9, 0], widen: 1, shake: 1 },
  cockpit: { kind: 'seat', note: 'camera: first person', eye: COCKPIT.eye, pitch: COCKPIT.pitchDeg, fov: COCKPIT.fov - FEEL.fovRest, widen: 0, shake: 0 },
  hood: { kind: 'mount', note: 'camera: bonnet', pitch: 5, fov: -1, widen: 1, shake: 0.9, steady: 0.35, lead: 0.10 },
  bumper: { kind: 'mount', note: 'camera: bumper', pitch: 1, fov: 8, widen: 1.3, shake: 1.3, steady: 0.15, lead: 0.16, bare: true },
  far: { kind: 'arm', note: 'camera: far', back: 7.8, up: 3.0, lat: 0, yawRate: 2.4, posRate: 9, boom: 0.7, aim: [3.5, 0.9, 0], fov: -10, widen: 0.8, shake: 0.5 },
  side: { kind: 'arm', note: 'camera: beside the car', back: 3.55, up: 1.05, lat: 1.7, yawRate: 8, posRate: 30, boom: 0.35, aim: [12, 0.5, 0.4], fov: -4, widen: 1.2, shake: 1.4 },
};
export const LOOKING = {
  glance: 68, seat: 52, glanceRate: 11,              // degrees to the side on Z / X (seat: the driver's head), and how quickly (1/s)
  back: { arm: [5.2, 1.7], fov: -4 },                // looking behind from outside: from ahead of the nose, over the car
  tailPitch: 7,                                      // from a view on or in the car: from over the boot, the road behind
  drag: 0.28, head: [105, 34],                       // degrees a pixel; how far a head turns, and nods
  pitch: [2, 72], dist: [3.4, 9.5], lift: 0.7,       // the orbit: degrees above the horizon, m from the car, the height it turns about
  hold: 1.2, moving: 1.5, homeRate: 3.2,             // s after the mouse, m/s: then it goes home, this quickly
  lead: 7,                                           // degrees at most that a mounted camera turns into a corner
};
const HULL = 0.4, BALCONY = 1.9, STEEPEST = 32;                     // m kept from the bodywork; how steeply an arm may look down on the car (degrees)

// the views of one car: its own numbers over these, and what neither gives from its size and (look: LOOK in its file) its windscreen:
// the bonnet's camera stands just ahead of the glass's foot, so the blades never sweep through the picture
export function viewsFor(spec, look = null) {
  const H = spec.bodyHalf || CAR_HALF, mid = H.centre || 0, tall = spec.height || 1.45, own = spec.views || {}, V = {}, foot = look && look.screen && look.screen.base;
  const made = {
    hood: { eye: foot ? [foot[0] + 0.07, foot[1] + 0.225, 0] : [mid + H.length * 0.46, tall * 0.83, 0] },
    bumper: { eye: [mid + H.length - 0.3, tall * 0.46, 0] },
    side: { lat: H.width + 0.8, back: H.length + 1.3 },
  };
  for (const id of ORDER) V[id] = { id, ...VIEWS[id], ...made[id], ...own[id] };
  V.tail = { eye: [mid - H.length + 0.26, tall * 0.885, 0], ...own.tail };
  return V;
}

const DEG = Math.PI / 180, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;
const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// spec: the car, look: how it is shown (its windscreen's place). track, heightAt(x, y): the land. water(x, y): the river's surface there, or null. keep: { get, set } for the choice.
export function createCameras({ spec, look = null, track, heightAt, water = null, keep = null, start = null }) {
  const V = viewsFor(spec, look), H = { centre: 0, ...(spec.bodyHalf || CAR_HALF) }, tall = spec.height || 1.45;
  const feel = createFeel(), has = (id) => ORDER.includes(id);
  let saved = null; try { saved = keep && keep.get(); } catch (e) { /* storage blocked */ }
  const c = {
    id: has(start) ? start : has(saved) ? saved : 'chase', lens: 'long', yaw: 0, pos: null, share: 1, cut: true, inside: false, carSeen: true,
    look: { yaw: 0, pitch: 0, dist: 0, on: false, idle: 0, held: false, going: false, w: 0 }, glance: 0, back: false, lead: 0, sideNow: 1, sideWant: 1, hit: 0,
    keys: { left: false, right: false }, stick: { x: 0, y: 0 },
  };
  let was = '';

  // ---------------------------------------------------------------- what the keys, the mouse and a controller call
  // step through the views (1 on, -1 back); the word for the screen
  c.next = (way = 1) => c.set(ORDER[(ORDER.indexOf(c.id) + way + ORDER.length) % ORDER.length]);
  c.set = (id) => { if (!has(id)) return null; c.id = id; home(); c.share = 1; c.cut = true; try { keep && keep.set(id); } catch (e) { /* storage blocked */ } return V[id].note; };
  // the mouse or a finger: dx, dy in pixels; close: more than 1 goes further away
  c.drag = (dx, dy, close = 1) => {
    const L = c.look, seat = V[c.id].kind === 'seat', v = V[c.id];
    if (!L.on) { L.on = true; L.yaw = 0; L.w = seat || v.kind === 'mount' ? 1 : 0; c.lookShare = 1; if (v.kind === 'mount') c.cut = true; const b = v.kind === 'arm' ? armOf(v) : { back: LENS.long.back, up: LENS.long.up }; L.pitch = seat ? 0 : Math.atan2(b.up - LOOKING.lift, b.back) / DEG; L.dist = Math.hypot(b.back, b.up - LOOKING.lift, v.lat || 0); }
    L.idle = 0; L.going = false; L.yaw -= dx * LOOKING.drag;
    if (seat) { L.yaw = clamp(L.yaw, -LOOKING.head[0], LOOKING.head[0]); L.pitch = clamp(L.pitch - dy * LOOKING.drag, -LOOKING.head[1], LOOKING.head[1]); }
    else { L.pitch = clamp(L.pitch + dy * LOOKING.drag, ...LOOKING.pitch); L.dist = clamp(L.dist * close, ...LOOKING.dist); }
  };
  c.hold = (on) => { c.look.held = on; c.look.idle = 0; };          // the mouse button is down (it doesn't go home meanwhile)
  // a controller's right stick, -1 to 1 (x right, y down): driving it glances, and looks behind when pulled down; standing or
  // paused it turns round the car
  c.setStick = (x, y) => { c.stick.x = Math.abs(x) > 0.18 ? x : 0; c.stick.y = Math.abs(y) > 0.18 ? y : 0; };
  c.hitWall = (v) => { c.hit = Math.max(c.hit, v); };
  // the car was put somewhere else (R, the start line): straight behind it, no blur across the jump
  c.snap = (pose) => { c.yaw = pose.yaw; c.pos = null; c.share = 1; c.sideWant = c.sideNow = 1; home(); c.cut = true; };
  const home = () => { Object.assign(c.look, { on: false, yaw: 0, pitch: 0, idle: 0, going: false }); };
  const armOf = (v) => (v.id === 'chase' ? { ...v, ...LENS[c.lens] } : v);

  // ---------------------------------------------------------------- keeping it out of things
  const floorAt = (x, y, hint) => {                                   // the ground or the water under a point (m above the sea)
    const l = locate(track, x, y, hint), g = groundAt(track, l); let h = landUnder(track, heightAt, x, y, l);
    if (Math.abs(l.d) < wallOf(g, Math.sign(l.d) || 1)) h = Math.max(h, g.height);
    const w = water && water(x, y); return w != null ? Math.max(h, w) : h;
  };
  function offTrunks(p, hint = -1) {      // (none in a tunnel: its trees stand on the hill)
    if (track.net && underHill(locate(track, p.x, p.y, hint))) return p;                                             // out to the side of a tree's trunk, a big stone or a pole
    for (const o of [...(track.solids ? track.solids(p.x, p.y, 1) : []), ...(track.posts || []).filter((o) => Math.abs(o.x - p.x) < 1 && Math.abs(o.y - p.y) < 1)]) {
      if (o.top != null && p.z > (heightAt ? heightAt(o.x, o.y) : p.z) + o.top + 0.3) continue;
      const dx = p.x - o.x, dy = p.y - o.y, d = Math.hypot(dx, dy), r = o.r + 0.4; if (d < r) { const k = d > 1e-3 ? r / d : 0; p.x = k ? o.x + dx * k : o.x + r; p.y = k ? o.y + dy * k : o.y; }
    }
    return p;
  }
  function overPots(p) {                                              // over the pots, crates and fences of the city's front yards
    let z = p.z; for (const o of track.props && track.props.tops ? track.props.tops(p.x, p.y) : []) { const deep = o.r + 0.7 - Math.hypot(p.x - o.x, p.y - o.y); if (deep > 0 && p.z < o.top + 0.35) z = Math.max(z, mix(p.z, o.top + 0.35, smooth(deep / 0.35))); }
    p.z = z;
  }
  // above the roof when something pushes it into the car (a wall right behind the tail)
  function offCar(p, pose, hull = HULL) {
    const cs = Math.cos(pose.yaw), sn = Math.sin(pose.yaw), dx = p.x - pose.x, dy = p.y - pose.y, u = dx * cs + dy * sn - middle, w = -dx * sn + dy * cs;
    const deep = Math.min(H.length + 0.17 + hull - Math.abs(u), H.width + 0.09 + hull - Math.abs(w)); if (deep <= 0) return p;
    const roof = pose.z + (Math.abs(pose.roll || 0) > 0.2 ? Math.max(tall, 2 * H.width) : tall) + 0.32; if (p.z < roof) p.z = mix(p.z, roof, smooth(deep / hull)); return p;
  }
  const middle = ((spec.wheelbase || 2.6) * (0.5 - (spec.frontWeight || 0.5))) + H.centre;   // from the centre of gravity (the pose) to the body's middle
  // from `eye` out to `spot`, stopping short of a wall, a hill or a house; share: what it may use of the way (kept by the caller)
  // roomy: keeps two metres from the city's fronts above head height, where shop roofs and balconies stand out over the street
  function reach(eye, spot, share, dt, hint, roomy = true) {
    spot = offWalls(track, spot, hint);
    if (roomy) {
      const l = locate(track, spot.x, spot.y, hint), g = groundAt(track, l), over = Math.abs(l.d) - (wallOf(g, Math.sign(l.d) || 1) - BALCONY);
      if (g.section === 'city' && spot.z > g.height + 1.2 && over > 0) { const k = Math.min(over, Math.abs(l.d)) * Math.sign(l.d) * smooth((spot.z - g.height - 1.2) / 0.6); spot = { x: spot.x + l.ty * k, y: spot.y - l.tx * k, z: spot.z }; }
    }
    const s = nextShare(share, clearShare(track, heightAt, eye, spot, hint), dt);
    return [{ x: mix(eye.x, spot.x, s), y: mix(eye.y, spot.y, s), z: mix(eye.z, spot.z, s) }, s];
  }
  function clean(p, pose, hint, hull = HULL) {
    offTrunks(p, hint); overPots(p); offCar(p, pose, hull); const f = floorAt(p.x, p.y, hint) + 0.42; if (p.z < f) p.z = f;
    for (let k = 0; k < 12 && solidAt(track, heightAt, p.x, p.y, p.z, hint); k++) { p.x = mix(p.x, pose.x, 0.18); p.y = mix(p.y, pose.y, 0.18); offCar(p, pose); }   // (pushed off a trunk into a wall: back over the car)
    return p;
  }

  // ---------------------------------------------------------------- one frame
  // f: { pose (the drawn car), car, ride: mean tyre height, body: its world matrix (16 numbers, three.js axes), base: BASE,
  //      lean: [the body's own roll, pitch (rad)], hint, paused, forced (a view's name) }
  // -> { pos, target, up (three.js axes), fov, near, shake: [x, y, roll], cut }
  c.step = (f, dt) => {
    const { pose, car, hint } = f, B = f.base || 0, id = f.forced || c.id, v = V[id], L = c.look, speed = Math.hypot(car.vx || 0, car.vy || 0);
    const s = f.paused ? c.last || { fov: FEEL.fovRest, long: 0, lat: 0, x: 0, y: 0, roll: 0 } : (c.last = stepFeel(feel, { v: car.vx, ax: car.ax, ay: car.ay, rpm: car.rpm, redline: spec.redline, zu: f.ride || 0, hit: c.hit }, dt)); c.hit = 0;
    const still = f.paused || speed < LOOKING.moving, K = c.stick;
    if (!f.forced && still && (K.x || K.y)) c.drag(K.x * dt * 420, K.y * dt * 260);            // the stick, standing: round the car
    if (f.forced && L.on) home();
    if (L.on) {
      L.idle += dt; if (!L.held && !still && L.idle > LOOKING.hold) L.going = true;               // driving on: it goes home
      if (L.going && v.kind === 'mount') { home(); c.cut = true; }
      else if (L.going) {
        const e = Math.min(1, dt * LOOKING.homeRate), b = v.kind === 'arm' ? armOf(v) : null; L.yaw = turn(L.yaw * DEG) / DEG * (1 - e); L.pitch = mix(L.pitch, b ? Math.atan2(b.up - LOOKING.lift, b.back) / DEG : 0, e); if (b) L.dist = mix(L.dist, b.back, e);
        if (!b && Math.abs(L.yaw) + Math.abs(L.pitch) < 0.5) home(); if (b && Math.abs(L.yaw) < 30 && (L.w -= dt * 1.8) <= 0) home();
      } else L.w = Math.min(1, L.w + dt * 5);                                                      // (and eases out of the view it came from)
    }
    // a glance to the side, or behind
    const kb = c.keys, stickBack = !still && K.y > 0.6 && Math.abs(K.x) < 0.7, back = !f.forced && !L.on && ((kb.left && kb.right) || stickBack), want = f.forced || L.on || back ? 0 : clamp((kb.left ? 1 : 0) - (kb.right ? 1 : 0) - (still ? 0 : K.x), -1, 1);
    if (back !== c.back) { c.back = back; c.cut = true; c.glance = 0; c.backShare = 1; c.overBoot = false; }
    c.glance += (want - c.glance) * Math.min(1, dt * LOOKING.glanceRate); if (!want && Math.abs(c.glance) < 0.004) c.glance = 0;
    // the chase arm's own heading and place are kept up in every view, so coming back to it is smooth
    const A = armOf(v.kind === 'arm' ? v : V.chase), stepping = !f.paused, up0 = pose.z + (pose.ride ? pose.ride.z : 0);   // (the camera rides with the body)
    if (f.paused && c.lens !== c.lensWas) c.pos = null; c.lensWas = c.lens;            // (the lens changed in the pause menu: show it at once)
    if (was !== A.id) { if (v.kind === 'arm' || !c.pos) { c.yaw = pose.yaw; c.pos = null; } was = A.id; }
    if (stepping) c.yaw += turn(pose.yaw - c.yaw) * Math.min(1, dt * A.yawRate);
    const arm = armSpot(A, s, pose, up0, hint, dt); if (!c.pos) c.pos = { ...arm };
    if (stepping) { const k = Math.min(1, dt * A.posRate); c.pos.x += (arm.x - c.pos.x) * k; c.pos.y += (arm.y - c.pos.y) * k; c.pos.z += (arm.z - c.pos.z) * k; }

    const eye = { x: pose.x, y: pose.y, z: up0 + 1.2 }, out = { up: [0, 1, 0], near: 0.1, shake: [0, 0, 0], fov: s.fov, cut: c.cut }; c.cut = false; c.inside = false; c.carSeen = true;
    const three = (p) => [p.x, p.z - B, -p.y], shaken = (k) => { out.shake = [s.x * k, s.y * k, s.roll * k]; };
    const onCar = v.kind !== 'arm' && f.body;

    if (L.on && (v.kind !== 'seat' || !f.body)) {                                   // round the car, by hand
      const a = c.yaw + L.yaw * DEG, e = L.pitch * DEG, pv = { x: pose.x, y: pose.y, z: up0 + LOOKING.lift };
      const spot = { x: pv.x - Math.cos(a) * Math.cos(e) * L.dist, y: pv.y - Math.sin(a) * Math.cos(e) * L.dist, z: pv.z + Math.sin(e) * L.dist };
      spot.z = Math.max(spot.z, floorAt(spot.x, spot.y, hint) + 0.45); offTrunks(spot, hint);
      const [p, sh] = reach(eye, spot, c.lookShare, dt, hint); c.lookShare = sh; clean(p, pose, hint); out.fov = FEEL.fovRest + LENS.long.fov;
      const k = smooth(L.w), aim = aimAt(p, { ...pv, z: pv.z + 0.05 }, a, 80);
      if (k < 1) { const h = armView(A, s, pose, up0, eye, hint, dt, 0); for (const q of ['x', 'y', 'z']) { p[q] = mix(h.p[q], p[q], k); aim[q] = mix(h.aim[q], aim[q], k); } out.fov = mix(h.fov, out.fov, k); clean(p, pose, hint); }
      out.pos = three(p); out.target = three(aim); return out;
    }
    if (c.back) {
      const overBoot = () => mounted(out, f, { eye: V.tail.eye, pitch: LOOKING.tailPitch, steady: 0.3 }, 180, s, 0.6, FEEL.fovRest + 2); if (onCar || (c.overBoot && f.body)) return overBoot();
      const [b, u] = LOOKING.back.arm, a = c.yaw + Math.PI, spot = { x: pose.x - Math.cos(a) * b, y: pose.y - Math.sin(a) * b, z: up0 + u }; spot.z = Math.max(spot.z, floorAt(spot.x, spot.y, hint) + 0.6); offTrunks(spot, hint);
      const [p, sh] = reach(eye, spot, c.backShare, dt, hint); c.backShare = sh; clean(p, pose, hint);
      // the nose is against a wall: no room for a camera ahead of it, so from over the boot, until the keys are let go
      if (f.body && Math.hypot(p.x - pose.x, p.y - pose.y) < H.length + 1.6) { c.overBoot = out.cut = true; return overBoot(); }
      out.pos = three(p); out.target = three(aimAt(p, { ...eye, z: up0 + 0.9 }, a)); shaken(A.shake); out.fov = s.fov + LOOKING.back.fov; return out;
    }
    if (onCar) {
      if (v.kind === 'seat') {
        c.inside = true; out.fov = FEEL.fovRest + v.fov;
        const w = cockpitView(f.body, { eye: v.eye, pitchDeg: v.pitch, fov: out.fov }), yaw = L.on ? L.yaw : c.glance * LOOKING.seat; out.pos = w.pos; out.up = w.up; out.target = w.target;
        if (yaw || L.on) out.target = headTurn(f.body, w.pos, yaw, v.pitch - (L.on ? L.pitch : 0)); return out;
      }
      // into the corner, by how quickly the car turns
      if (stepping) c.lead += (clamp((car.r || 0) * v.lead / DEG, -LOOKING.lead, LOOKING.lead) - c.lead) * Math.min(1, dt * 4);
      const g = c.glance; c.carSeen = !v.bare;                          // (main.js leaves the car out of the picture)
      return mounted(out, f, v, g * LOOKING.glance + c.lead * (1 - Math.abs(g)), s, v.shake, FEEL.fovRest + v.fov + (s.fov - FEEL.fovRest) * v.widen);
    }
    // behind the car (or beside it) on the arm; a glance swings the arm round the car
    const h = armView(A, s, pose, up0, eye, hint, dt, c.glance); out.pos = three(h.p); out.target = three(h.aim); out.fov = h.fov; shaken(A.shake); return out;
  };

  // the picture from the arm: p where the camera is, aim where it looks. glance: -1 (right) to 1 (left)
  function armView(A, s, pose, up0, eye, hint, dt, glance) {
    const spot = { ...c.pos }, a = c.yaw + glance * LOOKING.glance * DEG;
    if (glance) { const t = a - c.yaw, dx = spot.x - pose.x, dy = spot.y - pose.y, q = mix(1, Math.min(1, 4.6 / Math.hypot(dx, dy)), Math.abs(glance)); spot.x = pose.x + (dx * Math.cos(t) - dy * Math.sin(t)) * q; spot.y = pose.y + (dx * Math.sin(t) + dy * Math.cos(t)) * q; }
    if (A.id !== 'chase' || glance) spot.z = Math.max(spot.z, floorAt(spot.x, spot.y, hint) + 0.6);
    offTrunks(spot, hint);
    const [p, sh] = reach(eye, spot, c.share, dt, hint, A.id !== 'chase' || !!glance); c.share = sh; clean(p, pose, hint);
    const [ahead, high, beside] = A.aim, g = 1 - Math.abs(glance), lat = A.lat * smoothSide(c.sideNow) * beside;
    const aim = { x: pose.x + (Math.cos(a) * ahead - Math.sin(a) * lat) * g, y: pose.y + (Math.sin(a) * ahead + Math.cos(a) * lat) * g, z: up0 + high + climb(ahead * g, hint, a, pose) };
    return { p, aim: aimAt(p, aim, a), fov: FEEL.fovRest + A.fov + (s.fov - FEEL.fovRest) * A.widen };
  }

  // where the arm wants the camera
  function armSpot(A, s, pose, up0, hint, dt) {
    const cs = Math.cos(c.yaw), sn = Math.sin(c.yaw), back = A.back - s.long * A.boom;
    if (A.lat) {   // the side with room for it: change over only when this one is too narrow and the other isn't
      const l = locate(track, pose.x, pose.y, hint), g = groundAt(track, l), way = Math.cos(c.yaw - Math.atan2(l.ty, l.tx)) >= 0 ? 1 : -1;
      const room = (k) => (k * way > 0 ? wallOf(g, 1) - l.d : wallOf(g, -1) + l.d) - A.lat - 0.4;
      if (room(c.sideWant) < 0.25 && room(-c.sideWant) > 0.9) c.sideWant = -c.sideWant;
      c.sideNow += clamp(c.sideWant - c.sideNow, -dt * 1.9, dt * 1.9);
    }
    const lat = (A.lat ? smoothSide(c.sideNow) * A.lat : 0) + s.lat * A.boom, far = A.lat ? back + (1 - Math.abs(smoothSide(c.sideNow))) * 0.5 : back;   // (a little further back while it crosses behind)
    const p = { x: pose.x - cs * far - sn * lat, y: pose.y - sn * far + cs * lat, z: up0 + A.up };
    p.z = Math.max(p.z, landUnder(track, heightAt, p.x, p.y, locate(track, p.x, p.y, hint)) + (A.id === 'chase' ? 1.0 : 0.7)); return p;   // never sinks into a hill behind the car
  }
  const smoothSide = (x) => Math.sign(x) * smooth(Math.abs(x));
  // looking far ahead: the road there may be higher or lower than here
  function climb(d, hint, a, pose) { if (d < 1) return 0; const l = locate(track, pose.x, pose.y, hint), g = groundAt(track, l), k = Math.cos(a - Math.atan2(l.ty, l.tx)); return clamp(g.slopeAlong * d * k, -d * 0.25, d * 0.25); }
  // where to look: at `q`, but never steeper down than STEEPEST (pushed in over the roof it looks over the car, not at its own feet)
  function aimAt(p, q, a, most = STEEPEST) {
    const h = Math.hypot(q.x - p.x, q.y - p.y), need = Math.max(0.05, (p.z - q.z) / Math.tan(most * DEG)); if (h >= need) return { ...q };
    return { x: p.x + Math.cos(a) * need, y: p.y + Math.sin(a) * need, z: q.z };
  }
  // a direction in the car's frame, turned `yaw` degrees to the left and `down` degrees down, from the body's matrix
  function headTurn(m, pos, yaw, down) {
    const cy = Math.cos(yaw * DEG), sy = Math.sin(yaw * DEG), cp = Math.cos(down * DEG), sp = Math.sin(down * DEG), d = [cy * cp, -sp, -sy * cp];
    return [0, 1, 2].map((k) => pos[k] + (m[k] * d[0] + m[4 + k] * d[1] + m[8 + k] * d[2]) * 10);
  }
  // bolted to the body: its place from the body itself, so it never drifts into the bodywork; its aim a little calmer
  function mounted(out, f, v, yaw, s, shake, fov) {
    const m = f.body, [x, y, z] = v.eye, calm = v.steady || 0, [roll, pitch] = f.lean || [0, 0];
    out.pos = [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
    const back = Math.cos(yaw * DEG); out.target = headTurn(m, out.pos, yaw, v.pitch + pitch * calm / DEG * back);
    const r = roll * calm, uy = Math.cos(r), uz = -Math.sin(r); out.up = [0, 1, 2].map((k) => m[4 + k] * uy + m[8 + k] * uz);
    out.shake = [s.x * shake * 0.5, s.y * shake, s.roll * shake]; out.fov = fov; return out;
  }
  c.clear = (p, pose, hint) => clean(p, pose, hint, 0.15);            // (p, pose, hint): moves a point out of the car, a trunk, the ground, the water or a wall: for the photo stop
  c.views = V; return c;
}
