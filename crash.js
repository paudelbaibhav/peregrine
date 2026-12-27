// Crashes: hits at the point of contact, the car tipping and rolling over, sliding on its side or roof, R to reset
// and the ghost after a reset. Plain maths, no Three.js, so the game and the physics tests share it.
// Plan, research and sources: CRASH_NOTES.md (game-map/crash/PLAN.md in the project files).
//
// His calls (Dec 20 call): real crash physics; the only punishment is the time you lose (no power cut, no handling
// damage); spins and flips come from the physics, never an animation; R puts the car back on the road and you can
// drive at once, blinking as a ghost for a moment so you can't hit another car (two players, multiplayer later).
//
// 1. Hits. A rigid body hitting something that does not move gets an impulse at the contact point,
//      j = -(1 + e) v_p.n / (1/m + (r x n)^2 / I)      (myphysicslab, Rigid Body Collisions)
//    so a hit on one corner turns the car and a square hit just stops it. e (how much bounces back) falls with the
//    speed of the hit: about 0.45 at an 18 km/h crash and 0.12 at 65 km/h in the crash tests analysed in
//    arXiv physics/0601168. Friction along the wall while scraping: 0.5 [estimate: no measured value found for a
//    car body on concrete; concrete barrier segments sliding on ground measured 0.2 to 0.9, Prochowski 2010].
//
// 2. Rolling over. NHTSA's static stability factor SSF = half track / cg height is the sideways g at which a car
//    tips (Federal Register, June 1 2000). The Sabre's is 0.783 / 0.52 = 1.51, its tyres give about 1 g, so it can
//    never roll just by cornering. "The vast majority of rollovers are tripped": something stops the sliding car
//    low down (a kerb, soft ground, a low barrier) while its centre of gravity carries on. Here the car's cross
//    section is a rigid outline (tyres, sills, shoulders, roof edges) that rolls on the ground about its lowest
//    point. Gravity and the sideways push of the tyres act on it; a hit below the cg starts a roll toward the thing
//    hit, a hit above it a roll away. When it lands on a new face (side, roof) the angular momentum about the new
//    corner is kept and the rest is lost (the rocking-block impact of Housner, 1963). Back on its wheels the
//    suspension takes the landing. Rolling end over end is not modelled (it needs far more than this track gives).
//
// 3. On its side or roof the tyres don't touch: the body slides on the ground (friction 0.5 [estimate]) until it
//    stops. Then R.

const G = 9.81;

// e (restitution) against the speed of the hit into the wall (m/s). Points from arXiv physics/0601168 (0.45 at
// 5 m/s, 0.12 at 18 m/s); held at 0.12 above that [estimate]. Below 1 m/s it fades to nothing so a car resting
// against a wall doesn't chatter [estimate].
export const RESTITUTION = [[0, 0], [0.3, 0], [1, 0.45], [5, 0.45], [18, 0.12], [1e9, 0.12]];
export function restitution(vn) {
  const T = RESTITUTION;
  for (let i = 1; i < T.length; i++) if (vn <= T[i][0]) { const [a, ea] = T[i - 1], [b, eb] = T[i]; return ea + (eb - ea) * (vn - a) / (b - a); }
  return T[T.length - 1][1];
}
export const CRASH = {
  wallFriction: 0.5,        // body against a wall or rail, while scraping [estimate, see above]
  bodyFriction: 0.5,        // body sliding on the ground on its side or roof [estimate, same range]
  // how high above the ground each kind of edge meets the car (m): the middle of where the force lands
  hitZ: { wall: null, rail: 0.6, barrier: 0.3, trunk: null },
  //   null = the middle of the stiff part of the car's side, from its sill up to half its height (bumper beam,
  //         sills, door beam): tall city walls, banners and trunks meet the whole side (about 0.52 m up on the Sabre,
  //         right at its centre of gravity) [estimate]. rail: a guardrail's beam is built to meet a car at 0.53 to
  //         0.71 m (NASEM report 28589: critical heights "just under 21 in. to almost 28 in."). barrier: the river's
  //         low 0.7 m barrier meets the wheel and bumper [estimate]. Stones: from how tall they stand.
  ghostSeconds: 2,          // after R (his range 1 to 3 s; 2 s his pick of my suggestion)
  resetBack: 10,            // m behind where the car was, along the lap
};

// ---------------------------------------------------------------- the car's cross section
// Points of the outline, from the centre of gravity: [sideways (+ left), up], metres. From the car file (track,
// cg height, body width) and its published height and ground clearance (Sabre: 1,468 mm and 137 mm, SPECS.md).
export function outline(spec) {
  const t = spec.track / 2, h = spec.cgHeight, W = (spec.bodyHalf?.width ?? 0.87);
  const H = spec.height ?? 1.3, clear = spec.clearance ?? 0.13;
  const sill = clear + 0.16 - h, shoulder = 0.65 * H - h, roof = H - h, roofW = W * 0.7;
  // 0,1 tyres (right, left); then right/left sill, shoulder, roof edge
  return [[-t, -h], [t, -h], [-W, sill], [W, sill], [-W, shoulder], [W, shoulder], [-roofW, roof], [roofW, roof]];
}
// roll phi > 0: the top moves to the right. A point (y, z) turned by phi.
const turnY = (p, phi) => p[0] * Math.cos(phi) - p[1] * Math.sin(phi);
const turnZ = (p, phi) => p[0] * Math.sin(phi) + p[1] * Math.cos(phi);
// the lowest point of the outline at roll phi, and the centre of gravity's height above the ground
export function lowest(pts, phi) {
  let k = 0, zmin = Infinity;
  for (let i = 0; i < pts.length; i++) { const z = turnZ(pts[i], phi); if (z < zmin - 1e-9) { zmin = z; k = i; } }
  return { k, cgHeight: -zmin };
}
export const cgHeightAt = (spec, phi) => lowest(outline(spec), phi).cgHeight;
// how high above the ground a hit on this kind of edge lands on this car (m)
export function hitHeight(spec, kind) {
  const z = CRASH.hitZ[kind];
  if (z != null) return z;
  // between the sill and the door beam (half the car's height): the stiff part of the side [estimate]
  const o = outline(spec);
  return (spec.cgHeight + o[2][1] + 0.5 * (spec.height ?? 1.3)) / 2;
}
// roll inertia about the centre of gravity: the body's (ride.rollInertia) plus the four wheels at the track
export function rollInertia(spec) {
  const r = spec.ride || {}, t = spec.track / 2;
  return (r.rollInertia ?? spec.mass * 0.33) + 4 * (r.unsprung ?? 35) * t * t;
}

export function createTip() { return { phi: 0, w: 0, piv: -1, onBody: false }; }
// true while the car is on its wheels (or tipping on the tyres of one side)
export const onWheels = (car) => !car.tip || !car.tip.onBody;

// A sideways impulse J (N s, car frame, + pushes the car left) landing at height zc above the ground changes the
// roll: below the cg it rolls the car toward the thing hit, above it away. While on its tyres the car turns about
// the tyre that stays down, free to slide sideways but not to sink: effective inertia I + m t^2.
export function rollKick(car, J, zc) {
  car.tip ??= createTip();
  const spec = car.spec, m = spec.mass, t = spec.track / 2;
  car.tip.w += J * (spec.cgHeight - zc) / (rollInertia(spec) + m * t * t);
}

// One step of the roll. ay: the car's sideways acceleration from tyres (or body friction), car frame, + left.
// Returns the sideways shift of the centre of gravity (m, + left) from turning about a corner held by the ground.
export function stepTip(car, dt) {
  const tip = (car.tip ??= createTip());
  const spec = car.spec, m = spec.mass, pts = outline(spec), Ic = rollInertia(spec);
  const F = -m * (car.ay || 0);   // the push on the centre of gravity, in the car's (accelerating) frame
  if (tip.phi === 0 && tip.w === 0) {
    // on all four wheels: tips only if the push beats the weight about one side's tyres (it never does by
    // cornering: SSF 1.51 g against about 1 g of grip)
    const q = (p) => m * G * turnY(p, 0) + F * turnZ(p, 0);   // generalised force about tyre p
    if (q(pts[0]) > 0) tip.w = 1e-6; else if (q(pts[1]) < 0) tip.w = -1e-6; else return 0;
  }
  // the corner the car turns about: the lowest point, picked on the side it is turning toward
  let { k } = lowest(pts, tip.phi + Math.sign(tip.w || tip.phi) * 1e-4);
  if (tip.piv >= 0 && k !== tip.piv) {
    // landing on a new corner: keep the angular momentum about it, lose the rest (Housner 1963)
    const a = pts[tip.piv], b = pts[k], was = tip.w;
    tip.w *= (Ic + m * (a[0] * b[0] + a[1] * b[1])) / (Ic + m * (b[0] * b[0] + b[1] * b[1]));
    // what the landing did to the body, for its looks (damage.js): how fast the corner came down, and the energy that went into it
    if (k > 1) tip.land = { phi: tip.phi, vn: Math.abs(was) * Math.hypot(b[0] - a[0], b[1] - a[1]), energy: Math.max(0, 0.5 * ((Ic + m * (a[0] * a[0] + a[1] * a[1])) * was * was - (Ic + m * (b[0] * b[0] + b[1] * b[1])) * tip.w * tip.w)) };
  }
  tip.piv = k;
  const p = pts[k], Ip = Ic + m * (p[0] * p[0] + p[1] * p[1]);
  const Py = turnY(p, tip.phi), Pz = turnZ(p, tip.phi);
  const Q = m * G * Py + F * Pz;
  tip.w += Q / Ip * dt;
  const before = tip.phi;
  let phi = before + tip.w * dt;
  // back down on its wheels: the suspension takes the landing (no bounce onto the other side)
  if (Math.abs(before) < Math.PI / 2 && before !== 0 && Math.sign(phi) !== Math.sign(before)) { phi = 0; tip.w = 0; tip.piv = -1; }
  if (Math.abs(phi) < 1e-7 && Math.abs(tip.w) < 1e-4) { phi = 0; tip.w = 0; tip.piv = -1; }
  if (phi > Math.PI) phi -= 2 * Math.PI; else if (phi <= -Math.PI) phi += 2 * Math.PI;
  tip.phi = phi;
  // the tyres carry the car while a tyre is the lowest point; past that it lies on its body
  tip.onBody = phi !== 0 && lowest(pts, phi).k > 1;
  // resting on a face: stop the last tiny rocking
  if (tip.onBody && Math.abs(tip.w) < 0.02 && Math.abs(Q) / Ip < 0.5) tip.w = 0;
  const dphi = phi === 0 ? -before : tip.w * dt;
  return phi === 0 && before === 0 ? 0 : Pz * dphi;
}

// On its side or roof: the body slides on the ground until it stops. Gravity on a slope still pulls (gx, gy).
export function slideBody(car, env, dt) {
  const mu = CRASH.bodyFriction, v = Math.hypot(car.vx, car.vy), m = car.spec.mass;
  const gx = env.gx || 0, gy = env.gy || 0;
  let ax = 0, ay = 0;
  if (v > 0.05) { ax = -mu * G * car.vx / v; ay = -mu * G * car.vy / v; }
  else if (Math.hypot(gx, gy) <= mu * G) { car.vx = 0; car.vy = 0; }   // friction holds it on the slope
  car.ax = ax; car.ay = ay;
  const nvx = car.vx + (ax + gx + car.r * car.vy) * dt, nvy = car.vy + (ay + gy - car.r * car.vx) * dt;
  // friction stops the slide; it never pushes the car back the other way
  if (v > 0.05 && nvx * car.vx + nvy * car.vy < 0 && Math.hypot(gx, gy) <= mu * G) { car.vx = 0; car.vy = 0; } else { car.vx = nvx; car.vy = nvy; }
  // turning slows: friction spread over the body's length [estimate: its torque arm is half the half-length]
  const arm = 0.5 * (car.spec.bodyHalf?.length ?? 1.95), alpha = mu * G * m * arm / car.Iz;
  car.r = Math.abs(car.r) <= alpha * dt ? 0 : car.r - Math.sign(car.r) * alpha * dt;
  car.steer = 0; car.wheelSpin = false; car.frontSpin = false; car.innerSpin = false; car.rearLocked = false;
  car.dscActive = false; car.tcsActive = false;
  car.rpm = car.spec.idleRpm;
  const c = Math.cos(car.yaw), s = Math.sin(car.yaw);
  car.x += (car.vx * c - car.vy * s) * dt;
  car.y += (car.vx * s + car.vy * c) * dt;
  car.yaw += car.r * dt;
}

// ---------------------------------------------------------------- the hit itself
// The car (a rigid body) touches something that doesn't move at arm (ax, ay) from its centre of gravity (world),
// with normal (nx, ny) pointing from the thing into the car (world). e: restitution, mu: friction.
// Returns the closing speed (m/s, 0 if moving apart) and the impulse (world), applied to the car.
export function contact(car, ax, ay, nx, ny, e, mu) {
  const m = car.spec.mass, Iz = car.Iz, c = Math.cos(car.yaw), s = Math.sin(car.yaw);
  let vx = car.vx * c - car.vy * s, vy = car.vx * s + car.vy * c, w = car.r;
  const pvx = vx - w * ay, pvy = vy + w * ax, vn = pvx * nx + pvy * ny;
  if (vn >= 0) return { vn: 0, jx: 0, jy: 0 };
  const an = ax * ny - ay * nx;
  const jn = -(1 + (typeof e === 'function' ? e(-vn) : e)) * vn / (1 / m + an * an / Iz);
  // friction along the surface, up to mu x the push, never reversing the slide
  let tx = pvx - vn * nx, ty = pvy - vn * ny; const tl = Math.hypot(tx, ty);
  let jt = 0;
  if (tl > 1e-6) { tx /= tl; ty /= tl; const at = ax * ty - ay * tx; jt = Math.min(mu * jn, tl / (1 / m + at * at / Iz)); }
  const jx = jn * nx - jt * tx, jy = jn * ny - jt * ty;
  vx += jx / m; vy += jy / m; w += (ax * jy - ay * jx) / Iz;
  car.vx = vx * c + vy * s; car.vy = -vx * s + vy * c; car.r = w;
  return { vn: -vn, jx, jy, vt: jt ? [tx * tl, ty * tl] : null };      // (vt: how it slides along the thing, world)
}
// the sideways part (car frame, + left) of a world impulse
export const sideways = (car, jx, jy) => -jx * Math.sin(car.yaw) + jy * Math.cos(car.yaw);

// ---------------------------------------------------------------- ghost after a reset (sync-ready)
// The ghost is counted in physics steps, not frames, so every machine ends it on the same step.
export const ghostSteps = (dt) => Math.round(CRASH.ghostSeconds / dt);
export const isGhost = (car) => (car.ghost || 0) > 0;
// two cars collide only if neither is a ghost (walls, trees and stones always stop a ghost)
export const carsCollide = (a, b) => !isGhost(a) && !isGhost(b) && boxesOverlap(a, b);
// one step: the ghost runs out, but not while it still overlaps another car (others: the other cars)
export function stepGhost(car, others = []) {
  if (!car.ghost) return;
  if (car.ghost > 1) { car.ghost--; return; }
  for (const o of others) if (o !== car && boxesOverlap(car, o)) return;   // stays a ghost until clear
  car.ghost = 0;
}
// two cars that touch (Dec 25, the traffic). Where: the way out from b to a, how deep, and the middle of where they meet (world), or null
const bodyOf = (c) => { const H = c.spec.bodyHalf ?? { length: 1.95, width: 0.87 }, ah = ((c.a || 0) - (c.b || 0)) / 2 + (H.centre ?? 0), co = Math.cos(c.yaw), s = Math.sin(c.yaw); return { x: c.x + co * ah, y: c.y + s * ah, c: co, s, l: H.length, w: H.width }; };
export function carsTouch(a, b) {
  const A = bodyOf(a), B = bodyOf(b), dx = A.x - B.x, dy = A.y - B.y; let pen = Infinity, nx = 0, ny = 0;
  for (const X of [A, B]) for (const [ux, uy] of [[X.c, X.s], [-X.s, X.c]]) { const r = (Q) => Q.l * Math.abs(Q.c * ux + Q.s * uy) + Q.w * Math.abs(-Q.s * ux + Q.c * uy), d = dx * ux + dy * uy, p = r(A) + r(B) - Math.abs(d); if (p <= 0) return null; if (p < pen) { pen = p; const k = Math.sign(d) || 1; nx = ux * k; ny = uy * k; } }
  let sum = 0, x = 0, y = 0; for (const [P, Q] of [[A, B], [B, A]]) for (const i of [-1, 1]) for (const j of [-1, 1]) { const px = P.x + P.c * P.l * i - P.s * P.w * j, py = P.y + P.s * P.l * i + P.c * P.w * j, ex = px - Q.x, ey = py - Q.y, l = Q.l - Math.abs(ex * Q.c + ey * Q.s), w = Q.w - Math.abs(-ex * Q.s + ey * Q.c); if (l > 0 && w > 0) { const k = Math.min(l, w) + 1e-4; sum += k; x += px * k; y += py * k; } }
  if (sum > 0) { x /= sum; y /= sum; } else { x = (A.x + B.x) / 2; y = (A.y + B.y) / 2; }
  return { nx, ny, depth: pen, x, y };
}
// ... and the impulse between them, two bodies free to move: j = -(1 + e) v.n / (1/m1 + 1/m2 + (r1 x n)^2 / I1 + (r2 x n)^2 / I2) (myphysicslab), with friction up to mu of it. Applied to both.
// -> { vn: how fast they closed (m/s), jx, jy: the push on a (world), vt }
export function carsHit(a, b, t, e = restitution, mu = CRASH.wallFriction) {
  const V = (c) => { const co = Math.cos(c.yaw), s = Math.sin(c.yaw); return [c.vx * co - c.vy * s, c.vx * s + c.vy * co]; }, [ax, ay] = V(a), [bx, by] = V(b), ra = [t.x - a.x, t.y - a.y], rb = [t.x - b.x, t.y - b.y];
  const rx = ax - a.r * ra[1] - bx + b.r * rb[1], ry = ay + a.r * ra[0] - by - b.r * rb[0], vn = rx * t.nx + ry * t.ny; if (vn >= 0) return { vn: 0, jx: 0, jy: 0 };
  const inv = (ux, uy) => { const p = ra[0] * uy - ra[1] * ux, q = rb[0] * uy - rb[1] * ux; return 1 / a.spec.mass + 1 / b.spec.mass + p * p / a.Iz + q * q / b.Iz; }, jn = -(1 + (typeof e === 'function' ? e(-vn) : e)) * vn / inv(t.nx, t.ny);
  let tx = rx - vn * t.nx, ty = ry - vn * t.ny; const tl = Math.hypot(tx, ty); let jt = 0; if (tl > 1e-6) { tx /= tl; ty /= tl; jt = Math.min(mu * jn, tl / inv(tx, ty)); }
  const jx = jn * t.nx - jt * tx, jy = jn * t.ny - jt * ty, put = (c, k, r, v) => { const X = v[0] + k * jx / c.spec.mass, Y = v[1] + k * jy / c.spec.mass, co = Math.cos(c.yaw), s = Math.sin(c.yaw); c.vx = X * co + Y * s; c.vy = -X * s + Y * co; c.r += k * (r[0] * jy - r[1] * jx) / c.Iz; };
  put(a, 1, ra, [ax, ay]); put(b, -1, rb, [bx, by]); return { vn: -vn, jx, jy, vt: jt ? [tx * tl, ty * tl] : null };
}
// do two cars' body boxes overlap? (separating axes, flat on the ground)
export function boxesOverlap(a, b) {
  const box = (c) => {
    const H = c.spec.bodyHalf ?? { length: 1.95, width: 0.87 }, ah = (c.a - c.b) / 2 + (H.centre ?? 0);
    const co = Math.cos(c.yaw), s = Math.sin(c.yaw);
    return { x: c.x + co * ah, y: c.y + s * ah, ax: [[co, s], [-s, co]], h: [H.length, H.width] };
  };
  const A = box(a), B = box(b), dx = B.x - A.x, dy = B.y - A.y;
  for (const [X, other] of [[A, B], [B, A]]) for (let i = 0; i < 2; i++) {
    const [ux, uy] = X.ax[i];
    const rX = X.h[i], rO = other.h[0] * Math.abs(other.ax[0][0] * ux + other.ax[0][1] * uy) + other.h[1] * Math.abs(other.ax[1][0] * ux + other.ax[1][1] * uy);
    if (Math.abs(dx * ux + dy * uy) > rX + rO) return false;
  }
  return true;
}

// ---------------------------------------------------------------- is the car crashed? (for the "R to reset" hint)
// Never a penalty: only a hint on the screen. Crashed = on its side or roof; or stuck for 3 s (under 1 m/s, off
// the road or facing the wrong way); or a hard hit (over 4 m/s into something) left it nearly stopped.
// (in your own yard a car may stand as it likes)
export function createWatch() { return { slow: 0, sinceHit: 99, crashed: false }; }
export function stepWatch(wt, car, st, dt) {
  const v = Math.hypot(car.vx, car.vy), hit = Math.max(st.hitWall || 0, st.hitSolid || 0);
  wt.sinceHit = hit > 4 ? 0 : wt.sinceHit + dt;
  const g = st.ground, off = g ? Math.abs(st.d) > g.width / 2 : false;
  const wrongWay = st.loc ? Math.cos(car.yaw - Math.atan2(st.loc.ty, st.loc.tx)) < 0 : false;
  wt.slow = v < 1 ? wt.slow + dt : 0;
  const rolled = car.tip && Math.abs(car.tip.phi) > 1.2;
  wt.crashed = rolled || (wt.slow > 3 && (off || wrongWay) && !(g && g.home > 0.5)) || (wt.sinceHit < 3 && v < 2);
  return wt.crashed;
}
