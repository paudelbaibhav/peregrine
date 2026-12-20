// Wheel spin blur, the numbers (plain maths, tested in Node; post.js draws it).
// Velocity-buffer motion blur smears a spinning wheel along straight lines, which looks wrong; racing games swap in
// pre-blurred wheels or render the wheel several times across the shutter. Here each pixel of a wheel is turned about
// the wheel's own axis through the angle the wheel really turns while the shutter is open, which is that second
// method done in one pass. The angle comes from the physics' spin rate: rolling, wheelspin (faster) or locked (none).
export function wheelBlurAngle(omega, shutter, maxAngle, on = true) {
  return on ? Math.min(maxAngle, Math.abs(omega) * shutter) : 0;
}
// r (a point relative to the wheel centre) turned by th about the unit axis a (Rodrigues), as the shader does
export function turn(r, a, th) {
  const c = Math.cos(th), s = Math.sin(th), d = a[0] * r[0] + a[1] * r[1] + a[2] * r[2];
  const x = [a[1] * r[2] - a[2] * r[1], a[2] * r[0] - a[0] * r[2], a[0] * r[1] - a[1] * r[0]];
  return [0, 1, 2].map((i) => r[i] * c + x[i] * s + a[i] * d * (1 - c));
}
