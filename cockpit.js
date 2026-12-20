// The first-person view (his ask, Dec 20: V switches between the chase camera and the driver's eye). The eye sits where
// a driver's eyes are in the Sabre: in the left (driver's) seat behind the steering wheel, about 70 cm above the seat
// cushion and a hand's width in front of the headrest, looking straight ahead a few degrees down at the road. It rides
// with the car's body on its springs (no made-up shake): what the body does, the driver's head does.
// Plain maths on the body's world matrix (no Three.js), so the tests can check it in Node.

// in the body's own frame (the model faces +X, y up, +z to the car's right): numbers read from sabre_wrs_v1.glb
// (seat cushion top 0.47 m, headrest front x -0.49 at 1.03-1.25 m, steering wheel at x 0.24, z -0.37, windscreen
// from x 0.08 at 1.39 m to x 0.73 at 0.94 m)
export const COCKPIT = { eye: [-0.24, 1.17, -0.37], pitchDeg: 4, fov: 70 };

// m: the body's world matrix as 16 numbers (column-major, as three.js keeps it). Returns the eye's world position
// and a point 10 m ahead of it along the body's own forward direction, tilted down by pitchDeg.
export function cockpitView(m, c = COCKPIT) {
  const [x, y, z] = c.eye;
  const pos = [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
  const f = [m[0], m[1], m[2]], u = [m[4], m[5], m[6]];
  const fl = Math.hypot(...f) || 1, ul = Math.hypot(...u) || 1;
  const p = c.pitchDeg * Math.PI / 180, cp = Math.cos(p), sp = Math.sin(p);
  const dir = [0, 1, 2].map((k) => (f[k] / fl) * cp - (u[k] / ul) * sp);
  return { pos, target: pos.map((v, k) => v + dir[k] * 10), up: u.map((v) => v / ul), fov: c.fov };
}
