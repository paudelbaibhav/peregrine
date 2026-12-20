// Polish, part 2: camera feel. How the chase camera moves with what the car really does. Plain maths, no Three.js,
// so the tests check it in Node. Everything comes from real values (speed, accelerations, the road under the tyres,
// rpm, wall hits); nothing random, and nothing touches the driving.
//   - FOV: 60 deg at rest, widening to 67 deg toward top speed. Honest note: no real camera zooms out with speed;
//     racing games do it because a small screen loses the side vision that tells you speed. It follows real speed only.
//   - boom: the camera on a springy arm: it trails back a little when you accelerate, closes in when you brake, swings
//     out in corners, from the car's own accelerations (a 2.2 Hz spring, damped, at most 0.6 m).
//   - shake: (a) the road: the tyres' up-and-down from ride.js, high-passed (gravel and slabs buzz, asphalt stays
//     calm); (b) the engine near the redline (a millimetre or two); (c) wind above 150 km/h; (d) a jolt on a wall hit,
//     sized by the hit. All small; FEEL.shake scales them (0 = off).
export const FEEL = {
  fovRest: 60, fovTop: 67, fovFrom: 30 / 3.6, fovTo: 210 / 3.6, fovRate: 1.2,
  boomLong: 0.06, boomLat: 0.05, boomMax: 0.6, boomHz: 2.2, boomDamp: 0.75,
  shake: 1,
  roadGain: 0.4, roadHz: 3, roadMax: 0.02,
  engineAmp: 0.0015, engineFrom: 0.85,
  windFrom: 150 / 3.6, windTo: 230 / 3.6, windAmp: 0.012, windRoll: 0.0025,
  hitGain: 0.006, hitMax: 0.09, hitHz: 9, hitDecay: 7,
};

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
// smooth wobble from a few sines that never line up (the same every run: no randomness)
const wob = (t, f, s = 0) => (Math.sin(t * f * 6.2832 + s) + 0.6 * Math.sin(t * f * 2.3 * 6.2832 + 1.7 + s) + 0.35 * Math.sin(t * f * 4.7 * 6.2832 + 4.1 + s)) / 1.95;

export function createFeel() {
  return { t: 0, fov: FEEL.fovRest, lp: null, long: 0, lat: 0, vLong: 0, vLat: 0, hitE: 0, hitT: 0 };
}

// s: from createFeel. c: { v (m/s), ax, ay (m/s^2, car frame: ax forward, ay left), rpm, redline, zu (mean tyre
// height offset, m), hit (wall-hit speed this frame, m/s) }. Returns the camera's targets for this frame.
export function stepFeel(s, c, dt) {
  dt = Math.min(dt, 0.1);
  s.t += dt;
  const v = Math.abs(c.v || 0);
  // FOV toward its speed target, eased (about a second)
  const fovT = FEEL.fovRest + (FEEL.fovTop - FEEL.fovRest) * smooth((v - FEEL.fovFrom) / (FEEL.fovTo - FEEL.fovFrom));
  s.fov += (fovT - s.fov) * Math.min(1, dt * FEEL.fovRate);
  // boom: a damped spring toward the offset the car's accelerations ask for
  const w = 2 * Math.PI * FEEL.boomHz, k = w * w, damp = 2 * FEEL.boomDamp * w;
  const tLong = clamp(-(c.ax || 0) * FEEL.boomLong, -FEEL.boomMax, FEEL.boomMax);   // accelerating: further back
  const tLat = clamp(-(c.ay || 0) * FEEL.boomLat, -FEEL.boomMax, FEEL.boomMax);     // to the outside of the corner
  const n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n;
  for (let i = 0; i < n; i++) {
    s.vLong += (k * (tLong - s.long) - damp * s.vLong) * h; s.long += s.vLong * h;
    s.vLat += (k * (tLat - s.lat) - damp * s.vLat) * h; s.lat += s.vLat * h;
  }
  // shake
  const g = FEEL.shake;
  const zu = c.zu || 0;
  if (s.lp == null) s.lp = zu;
  s.lp += (zu - s.lp) * Math.min(1, dt * 2 * Math.PI * FEEL.roadHz);
  const road = clamp((zu - s.lp) * FEEL.roadGain, -FEEL.roadMax, FEEL.roadMax);
  const eng = FEEL.engineAmp * smooth(((c.rpm || 0) / (c.redline || 1) - FEEL.engineFrom) / (1 - FEEL.engineFrom));
  const wind = smooth((v - FEEL.windFrom) / (FEEL.windTo - FEEL.windFrom));
  if ((c.hit || 0) > 1) { s.hitE = Math.max(s.hitE, Math.min(FEEL.hitMax, c.hit * FEEL.hitGain)); s.hitT = 0; }
  s.hitT += dt;
  const hit = s.hitE * Math.exp(-FEEL.hitDecay * s.hitT) * Math.sin(2 * Math.PI * FEEL.hitHz * s.hitT);
  if (s.hitE * Math.exp(-FEEL.hitDecay * s.hitT) < 1e-4) s.hitE = 0;
  const x = g * (eng * wob(s.t, 23, 2) + FEEL.windAmp * wind * wind * wob(s.t, 2.6, 5) + hit * 0.6);
  const y = g * (road + eng * wob(s.t, 29) + FEEL.windAmp * wind * wind * 0.6 * wob(s.t, 3.1, 1) + hit);
  const roll = g * (FEEL.windRoll * wind * wind * wob(s.t, 1.9, 3) + hit * 0.4);
  return { fov: s.fov, long: s.long, lat: s.lat, x, y, roll };
}
