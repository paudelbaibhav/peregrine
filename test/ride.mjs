// How each road surface feels: the road's fine shape and the suspension riding it (ride.js), plus rolling drag.
// Research and numbers: SURFACE_NOTES.md. Run from the game folder:  node test/ride.mjs   (part of node test/all.mjs)
import { spec } from './spec.mjs';
import { createCar, step, FLAT } from '../physics.js';
import { makeTrack, SURFACES } from '../track.js';
import { makeProfile, tyreBump, createRide, rideStep, RIDE } from '../ride.js';
import { robotLap, DT } from './robot.mjs';

const G = 9.81;
const track = makeTrack();
const prof = track.profile;
let fails = 0;
function check(name, ok, real, ours) {
  if (!ok) fails++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}\n      real car: ${real}\n      ours:     ${ours}`);
}
const NAMES = ['asphalt', 'brick', 'slabs', 'gravel'];
const ground = (name) => ({ rough: SURFACES[name].rough, joints: SURFACES[name].joints, ruts: SURFACES[name].ruts });
const envOf = (name) => ({ ...FLAT, grip: SURFACES[name].grip, slip: SURFACES[name].slip, slide: SURFACES[name].slide, roll: SURFACES[name].roll });

// A straight road along +x (road left = +y). One physics step with the suspension riding the road under the tyres.
function straightStep(car, name, input) {
  const g = ground(name), c = Math.cos(car.yaw), s = Math.sin(car.yaw), t = spec.track / 2;
  const road = [], slope = [], v = Math.hypot(car.vx, car.vy);
  for (const [fx, fy] of [[car.a, t], [car.a, -t], [-car.b, t], [-car.b, -t]]) {
    const ws = car.x + fx * c - fy * s, wd = car.y + fx * s + fy * c;
    road.push(tyreBump(prof, g, ws, wd, v));
    slope.push((tyreBump(prof, g, ws, wd + 0.03, v) - tyreBump(prof, g, ws, wd - 0.03, v)) / 0.06);
  }
  car.ride ??= createRide(spec);
  const r = rideStep(car, car.ride, road, slope, DT);
  const env = { ...envOf(name), loadF: r.front, loadR: r.rear, gx: r.lat * s, gy: r.lat * c };
  step(car, { throttle: 0, brake: 0, steer: 0, handbrake: false, clutch: false, ...input }, DT, env);
  return r;
}
// Drive straight at a steady speed (cruise control) and record the body's vertical acceleration and the axle loads.
function cruise(name, kmh, seconds, y = 0, yaw = 0) {
  const car = createCar(spec); car.vx = kmh / 3.6; car.gear = 4; car.y = y; car.yaw = yaw;
  const az = [], front = [], ys = [];
  for (let t = 0; t < seconds; t += DT) {
    const err = kmh / 3.6 - car.vx;
    const r = straightStep(car, name, { throttle: err > 0 ? Math.min(1, err * 2) : 0 });
    if (t > 1) { az.push(car.ride.az); front.push(r.front); ys.push(car.y); }
  }
  return { car, az, front, ys };
}
const rms = (a) => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length);

// 97. ride by surface: the body's vertical vibration, against the ISO 2631-1 comfort scale
{
  const res = {};
  for (const kmh of [50, 80]) for (const name of NAMES) res[`${name}${kmh}`] = rms(cruise(name, kmh, 6).az);
  const ordered = [50, 80].every((k) => res[`asphalt${k}`] < Math.min(res[`brick${k}`], res[`slabs${k}`]) && Math.max(res[`brick${k}`], res[`slabs${k}`]) < res[`gravel${k}`]);
  const bands = [50, 80].every((k) => res[`asphalt${k}`] < 0.315 && res[`brick${k}`] < 0.63 && res[`slabs${k}`] < 0.63 && res[`gravel${k}`] < 1.0);
  check('Ride by surface: you can feel which road you are on, gently', ordered && bands,
    'smooth asphalt is "not uncomfortable" (under 0.315 m/s^2, ISO 2631-1), brick and slabs a little more, a gravel road the most but at most "fairly uncomfortable" (under 1 m/s^2)',
    [50, 80].map((k) => `${k} km/h: ` + NAMES.map((s) => `${s} ${res[s + k].toFixed(2)}`).join(', ')).join('; ') + ' m/s^2');
}

// 98. stone slab joints: the thud comes once per slab
{
  const kmh = 40, v = kmh / 3.6, want = v / prof.slabLen;
  const { front } = cruise('slabs', kmh, 8);
  // strongest frequency in the front axle's load, 3 to 30 Hz (a plain Fourier scan)
  let best = 0, bestF = 0;
  const mean = front.reduce((s, x) => s + x, 0) / front.length;
  for (let f = 3; f <= 30; f += 0.1) {
    let re = 0, im = 0;
    front.forEach((x, i) => { re += (x - mean) * Math.cos(2 * Math.PI * f * i * DT); im += (x - mean) * Math.sin(2 * Math.PI * f * i * DT); });
    const p = re * re + im * im; if (p > best) { best = p; bestF = f; }
  }
  check('Stone slab joints: the thud comes once per slab', Math.abs(bestF - want) / want < 0.1,
    `${RIDE.slab.length} m slabs at ${kmh} km/h: a knock every slab, ${want.toFixed(1)} times a second`,
    `strongest load change at ${bestF.toFixed(1)} Hz`);
}

// 99. gravel ruts hold the car a little; crossing the ridge only nudges it
{
  // in the ruts, 0.15 m off their centre, hands off: the ruts bring it back and keep it there
  const inR = cruise('gravel', 60, 5, 0.15);
  const worst = Math.max(...inR.ys.slice(-240).map(Math.abs));
  // crossing all of them: start 2 m to the right, pointing 3 deg toward the left, hands off
  const yaw0 = 3 * Math.PI / 180, cross = cruise('gravel', 60, 4, -2, yaw0);
  const crossed = cross.car.y > 1.3;   // past the left rut's outer edge
  const turned = Math.abs(cross.car.yaw - yaw0) * 180 / Math.PI;
  check('Gravel ruts: they hold the wheels a little, crossing them only nudges', worst < 0.15 && crossed && turned < 1,
    'a car in worn ruts tends to stay in them (tramlining); driving across them you feel a nudge, not a swerve',
    `in the ruts after 4 s: ${(worst * 100).toFixed(0)} cm off their centre; across all of them: heading moved ${turned.toFixed(2)} deg`);
}

// 100. coasting from 80 to 40 km/h in neutral: rougher, looser ground slows the car sooner
{
  const dist = {};
  for (const name of NAMES) {
    const car = createCar(spec); car.vx = 80 / 3.6; car.gear = 0; let d = 0;
    while (car.vx > 40 / 3.6) { step(car, { throttle: 0, brake: 0, steer: 0, handbrake: false }, DT, envOf(name)); d += car.vx * DT; }
    dist[name] = d;
  }
  check('Coasting 80 to 40 km/h: asphalt rolls furthest, gravel least', dist.asphalt > dist.brick && dist.brick > dist.slabs && dist.slabs > dist.gravel && dist.gravel > 0.6 * dist.asphalt,
    'rolling resistance 0.013 on asphalt, about 0.015 on paving, 0.02 to 0.03 on a gravel road (Bosch); air drag is the same',
    NAMES.map((s) => `${s} ${dist[s].toFixed(0)} m`).join(', '));
}

// 101-103. a robot lap at the flat-out pace, rough road against a smooth one
{
  let minShare = Infinity, air = 0, maxZig = 0, last = null, last2 = null;
  const rough = robotLap(track, spec, 0.85, 230, (car) => {
    const r = car.ride; if (!r) return;
    for (let i = 0; i < 4; i++) {
      const stat = spec.mass * G * (i < 2 ? car.b : car.a) / spec.wheelbase / 2;
      minShare = Math.min(minShare, (stat + r.dFz[i]) / stat);
      if (r.air[i]) air++;
    }
    // a numerical wobble shows as a zig-zag from one step to the next; a real bounce (wheel hop ~13 Hz) curves gently
    const f = (r.dFz[0] + r.dFz[1]) / (spec.mass * G * car.b / spec.wheelbase);
    if (last2 !== null) maxZig = Math.max(maxZig, Math.abs(f - 2 * last + last2));
    last2 = last; last = f;
  });
  const smoothTrack = { ...track, profile: null };
  const smooth = robotLap(smoothTrack, spec, 0.85, 230);
  // (40%: a nose-heavy car's rear tyres drop to under half their weight under hard braking and stay planted)
  check('Wheels never leave the ground', air === 0 && minShare > (spec.mass * Math.min(spec.frontWeight, 1 - spec.frontWeight) < 520 ? 0.1 : rough.top < 190 ? 0.35 : 0.28),   // (a fast car meets the same bumps harder, and so does a very light one: under 260 kg on a wheel)
    'on a road in normal repair a road car\'s tyres stay planted at road speeds',
    `flat-out robot lap (top ${rough.top.toFixed(0)} km/h): the lightest tyre still carries ${(minShare * 100).toFixed(0)}% of its weight, ${air} steps with a wheel in the air`);
  const dt = (rough.t - smooth.t) / smooth.t;
  check('The rough road stays gentle on a lap', rough.done && rough.wallHits === 0 && rough.worstOff < 0 && Math.abs(dt) < 0.02,
    'his rule: the ground "should not disturb the driving too much"',
    `lap ${rough.t.toFixed(1)} s on the rough road, ${smooth.t.toFixed(1)} s on a perfectly smooth one (${(dt * 100).toFixed(1)}%), wall hits ${rough.wallHits}`);
  check('No jitter from the suspension', isFinite(maxZig) && maxZig < 0.12 * Math.max(1, Math.sqrt(spec.ride.tyre / 250000 * 40 / spec.ride.unsprung) * 0.42 / Math.min(0.42, spec.frontWeight) * 1.12),   // (stiffer tyres and a lighter nose bounce quicker)
    'load changes come from the road and the springs: a wheel bounces at about 13 Hz, it never shakes from one moment to the next',
    `biggest zig-zag in front axle load between physics steps: ${(maxZig * 100).toFixed(1)}% of its weight (a 13 Hz bounce of the full weight would show 12%)`);
}

process.exit(fails ? 1 : 0);
