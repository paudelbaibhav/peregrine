// Wheel spin blur (wheelblur.js, drawn in post.js): each wheel smeared round its own axis by the angle it really turns
// while the shutter is open. Run: node test/wheelblur.mjs   (CAR=cars/... picks the car, as the bundle does)
import { wheelBlurAngle, turn } from '../wheelblur.js';
const carFile = process.env.CAR || 'cars/mx5_nd2.js';
const mod = await import('../' + carFile), SPEC = Object.values(mod).find((v) => v && v.wheelRadius);
let fails = 0;
function result(name, ok, real, ours) {
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}\n      real game: ${real}\n      ours:     ${ours}`);
}
const LONG = 1 / 50, SHORT = 1 / 120, MAX = 2.5, deg = (r) => (r * 180 / Math.PI).toFixed(0);
const roll = (kmh) => kmh / 3.6 / SPEC.wheelRadius;

// 1. parked or creeping: the wheel is sharp; at speed it is smeared, more with the long shutter
{
  const a5 = wheelBlurAngle(roll(5), LONG, MAX), a60 = wheelBlurAngle(roll(60), LONG, MAX), s60 = wheelBlurAngle(roll(60), SHORT, MAX);
  result('wheel sharp when creeping, smeared at speed, less with the short shutter', a5 < 0.1 && a60 > 0.8 && s60 < a60,
    'blur = how far the wheel turns while the shutter is open', `5 km/h ${deg(a5)} deg, 60 km/h ${deg(a60)} deg (short ${deg(s60)} deg)`);
}
// 2. the spin rate decides, not the car's speed: wheelspin smears more, a locked wheel not at all
{
  const v = 40, rolling = wheelBlurAngle(roll(v), LONG, MAX), spinning = wheelBlurAngle(roll(v) * 2, LONG, MAX), locked = wheelBlurAngle(0, LONG, MAX);
  result('wheelspin smears more than rolling, a locked wheel stays sharp while the car slides', spinning > rolling && locked === 0,
    'a locked wheel in a slide is sharp; a spinning one is a blur', `rolling ${deg(rolling)} deg, wheelspin ${deg(spinning)} deg, locked ${locked}`);
}
// 3. capped (past about 140 deg every spoke is already one smooth disc) and off with blur off
{
  const top = wheelBlurAngle(roll(220), LONG, MAX), off = wheelBlurAngle(roll(220), LONG, MAX, false);
  result('capped at speed, none with motion blur off', top === MAX && off === 0, 'B off turns the wheel blur off too', `220 km/h ${deg(top)} deg, off ${off}`);
}
// 4. the turn keeps each point on its circle, in the wheel's plane (a point on the tyre stays on the tyre)
{
  const a = [0, 0, 1], r = [0.31, 0.05, 0.08], q = turn(r, a, 1.1);
  const rad = (v) => Math.hypot(v[0], v[1]);
  result('turning a point keeps it on the same circle and in the same plane', Math.abs(rad(q) - rad(r)) < 1e-12 && Math.abs(q[2] - r[2]) < 1e-12,
    'rotation about the axle', `radius ${rad(r).toFixed(4)} -> ${rad(q).toFixed(4)} m, offset along axle ${r[2]} -> ${q[2].toFixed(4)}`);
}
process.exit(fails ? 1 : 0);
