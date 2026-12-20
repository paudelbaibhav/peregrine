// The road's fine shape under each tyre, and the car's suspension riding over it.
// Plain JavaScript with no Three.js, so it runs in Node for tests. Plan and research: SURFACE_NOTES.md.
//
// Why: with a perfectly smooth road every surface drove alike below the grip limit. A real road is never smooth:
// asphalt is a little rough, brick a little more, stone slabs have joints, gravel is rougher still and has ruts.
// Each tyre rides over that, the springs and dampers pass part of it to the body, and the tyre's load goes up and
// down. The load change is what the tyres feel (a lighter tyre grips less, a little squirm on gravel), and the
// body's motion is what you see. Nothing here is a made-up shake: it is the road and the suspension.
//
// Road roughness follows ISO 8608 (road profiles): the height spectrum Gd(n) = Gd(n0) * (n0 / n)^2,
// n = cycles per metre, n0 = 0.1. Gd(n0), in 1e-6 m^3: class A (very good) 16, B (good) 64, C (average) 256.
// Wavelengths from 4 m down to 0.17 m: longer ones are the track's own hills, shorter ones the tyre swallows.

const G = 9.81;
const N0 = 0.1;

// A tiny seeded random generator, so the road is the same every lap, every run and in every test.
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function hash2(a, b) {   // -1..1 for a whole-number cell (a, b)
  let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return ((h >>> 0) / 4294967296) * 2 - 1;
}
const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

// Ride shape constants. Joints and ruts are the parts that ISO 8608's random spectrum doesn't cover.
export const RIDE = {
  bandLo: 0.25, bandHi: 6, waves: 28,  // spatial frequencies, cycles per metre
  slab: { length: 0.8, width: 0.6, tilt: 0.0015, joint: 0.002, jointHalf: 0.08 },   // m: slab size, +/- height of each slab, joint dip and its half width (after the tyre's footprint)
  rut: { at: 0.8, width: 0.7, depth: 0.015 },   // m: gravel ruts, centre either side of the road's centre, width, depth
  patch: 0.15,                          // m: the tyre's footprint length; the road under it is averaged
  hz: 50,                               // at speed, the road is also averaged over the distance covered in 1/hz s
};

// Build the road's random shape for a loop of `length` metres. Every wave fits the loop a whole number of times,
// so there is no step at the start/finish line.
export function makeProfile(length, seed = 7) {
  const r = rng(seed), { bandLo: n1, bandHi: n2, waves: N } = RIDE;
  const w = [];
  for (let i = 0; i < N; i++) {
    const nRaw = n1 * Math.pow(n2 / n1, (i + 0.5) / N);
    const dn = nRaw * Math.log(n2 / n1) / N;
    const n = Math.round(nRaw * length) / length;
    // amplitude for Gd(n0) = 1 m^3; the surface's own Gd scales it (sqrt, as it is a power spectrum)
    const amp = Math.sqrt(2 * (N0 / n) ** 2 * dn);
    // skew: the same wave crosses the road at a slant, so left and right tyres see different bumps
    w.push({ k: 2 * Math.PI * n, amp, phase: r() * 2 * Math.PI, skew: (r() - 0.5) * 1.2 });
  }
  const slabLen = length / Math.round(length / RIDE.slab.length);   // a whole number of slabs round the loop
  return { waves: w, slabLen, length };
}

// Random roughness for Gd(n0) = 1 m^3 at (s along, d across); scale by sqrt(Gd).
// win: the length the tyre averages over (m). Averaging a wave over a length is exact: it scales by sinc.
function rough(prof, s, d, win = 0) {
  let h = 0;
  for (const w of prof.waves) {
    const x = w.k * win / 2;
    h += (x > 1e-6 ? Math.sin(x) / x : 1) * w.amp * Math.cos(w.k * (s + w.skew * d) + w.phase);
  }
  return h;
}

// Stone slabs: each slab sits a little high or low, the edges ease over the tyre's footprint, and the joint
// between two slabs is a small dip. The tyre meets one every slab length: the rhythm you feel in the alley.
function slabs(prof, s, d) {
  const { width, tilt, joint, jointHalf } = RIDE.slab, L = prof.slabLen, e = jointHalf / L;
  const N = Math.round(prof.length / L), u = s / L, kk = Math.floor(u), f = u - kk, k = ((kk % N) + N) % N;
  const v = d / width + 1000, j = Math.floor(v), g = v - j, eg = jointHalf / width;
  // height of slab (k, j), eased into its neighbour across each edge
  const along = (jj) => {
    const c = hash2(k, jj);
    if (f > 1 - e) return c + (hash2(k + 1, jj) - c) * smooth((f - 1) / (2 * e) + 0.5);
    if (f < e) return c + (c - hash2(k - 1, jj)) * (smooth(f / (2 * e) + 0.5) - 1);
    return c;
  };
  let h = along(j);
  if (g > 1 - eg) h += (along(j + 1) - h) * smooth((g - 1) / (2 * eg) + 0.5);
  else if (g < eg) h += (h - along(j - 1)) * (smooth(g / (2 * eg) + 0.5) - 1);
  const ds = Math.min(f, 1 - f) * L, dd = Math.min(g, 1 - g) * width;
  const dip = (x) => (x < jointHalf ? 0.5 * (1 + Math.cos(Math.PI * x / jointHalf)) : 0);
  return tilt * h - joint * Math.max(dip(ds), dip(dd));
}

// Gravel ruts: two tyre tracks worn into the middle of the road, a soft ridge between them.
function ruts(d) {
  const { at, width, depth } = RIDE.rut;
  const x = Math.abs(Math.abs(d) - at);
  return x < width / 2 ? -depth * Math.cos(Math.PI * x / width) ** 2 : 0;
}

// Fine road height (m) at (s, d), for a ground spot g that carries the blended surface numbers
// rough (Gd(n0) in 1e-6 m^3), joints (0..1, slabs) and ruts (0..1, gravel).
export function bumpAt(prof, g, s, d) { return tyreBump(prof, g, s, d, 0, 0); }
// What the tyre feels at speed v (m/s): the road averaged over its footprint (a tyre can't drop into a dip shorter
// than itself) and over the distance it covers in 1/50 s. The physics runs 240 times a second; bumps that come
// faster than about 25 a second are buzz you hear, not motion the springs pass on, so they are left to the sound.
export function tyreBump(prof, g, s, d, v = 0, patch = RIDE.patch) {
  const win = Math.max(patch, v / RIDE.hz);
  let h = 0;
  if (g.rough > 0) h += Math.sqrt(g.rough * 1e-6) * rough(prof, s, d, win);
  if (g.joints > 0) {
    let j = 0;
    if (win < 0.02) j = slabs(prof, s, d);
    else { for (let i = 0; i < 5; i++) j += slabs(prof, s + win * (i / 4 - 0.5), d); j /= 5; }
    h += g.joints * j;
  }
  if (g.ruts > 0) h += g.ruts * ruts(d);
  return h;
}

// ---------------------------------------------------------------- the suspension
// Four corners. The body heaves, pitches and rolls on four springs and dampers; each wheel (unsprung mass) sits
// on its tyre, a stiff spring. Everything here is the change from standing still on a smooth road: the weight
// itself, crests and braking are already in physics.js. Order of corners: FL, FR, RL, RR.
export function createRide(spec) {
  return { z: 0, vz: 0, th: 0, vth: 0, ph: 0, vph: 0, zu: [0, 0, 0, 0], vu: [0, 0, 0, 0], dFz: [0, 0, 0, 0], air: [false, false, false, false], init: false };
}

// One step. road: the four tyres' fine road heights (m). Returns the change in load on each axle (as a share of its
// static load) and the push sideways from the road's cross slope under the tyres (m/s^2, to the road's left).
export function rideStep(car, ride, road, slope, dt) {
  const spec = car.spec, R = spec.ride, m = spec.mass;
  const ms = m - 4 * R.unsprung, Iy = R.pitchInertia, Ix = R.rollInertia;
  const a = car.a, b = car.b, t = spec.track / 2;
  const X = [a, a, -b, -b], Y = [t, -t, t, -t];
  const k = [R.springF, R.springF, R.springR, R.springR], c = [R.damperF, R.damperF, R.damperR, R.damperR];
  const static_ = [m * G * b / spec.wheelbase / 2, m * G * b / spec.wheelbase / 2, m * G * a / spec.wheelbase / 2, m * G * a / spec.wheelbase / 2];
  if (!ride.init) {   // start settled on the road under the tyres
    for (let i = 0; i < 4; i++) ride.zu[i] = road[i];
    ride.z = road.reduce((s, h) => s + h, 0) / 4; ride.init = true;
  }
  const sub = 2, h = dt / sub;
  for (let it = 0; it < sub; it++) {
    let Fz = 0, My = 0, Mx = 0;
    for (let i = 0; i < 4; i++) {
      const zb = ride.z + X[i] * ride.th + Y[i] * ride.ph, vb = ride.vz + X[i] * ride.vth + Y[i] * ride.vph;
      const fs = k[i] * (ride.zu[i] - zb) + c[i] * (ride.vu[i] - vb);           // spring and damper, up on the body
      // tyre: pushes up only (a tyre can't pull the road); total load = static + change, never below zero
      let ft = R.tyre * (road[i] - ride.zu[i]) - R.tyreDamp * ride.vu[i];
      ride.air[i] = ft < -static_[i];
      if (ride.air[i]) ft = -static_[i];
      ride.vu[i] += (ft - fs) / R.unsprung * h;
      ride.zu[i] += ride.vu[i] * h;
      ride.dFz[i] = ft;
      Fz += fs; My += X[i] * fs; Mx += Y[i] * fs;
    }
    ride.vz += Fz / ms * h; ride.vth += My / Iy * h; ride.vph += Mx / Ix * h;
    ride.z += ride.vz * h; ride.th += ride.vth * h; ride.ph += ride.vph * h;
  }
  ride.az = 0;   // (kept for the tests: body vertical acceleration, from the last sub-step's forces)
  {
    let Fz = 0;
    for (let i = 0; i < 4; i++) {
      const zb = ride.z + X[i] * ride.th + Y[i] * ride.ph, vb = ride.vz + X[i] * ride.vth + Y[i] * ride.vph;
      Fz += k[i] * (ride.zu[i] - zb) + c[i] * (ride.vu[i] - vb);
    }
    ride.az = Fz / ms;
  }
  const front = (ride.dFz[0] + ride.dFz[1]) / (static_[0] + static_[1]);
  const rear = (ride.dFz[2] + ride.dFz[3]) / (static_[2] + static_[3]);
  // a tyre on a spot where the road slopes sideways is pushed down the slope by its own load
  let lat = 0;
  for (let i = 0; i < 4; i++) lat -= (static_[i] + ride.dFz[i]) * slope[i];
  return { front: 1 + front, rear: 1 + rear, lat: lat / m };
}
