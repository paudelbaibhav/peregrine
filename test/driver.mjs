// The driver at the wheel (driver.js): hands on the rim, on the lever and on the handbrake, feet on the pedals, through every
// turn, change, knock and reset. Runs on the model's own skeleton, no screen.
//   node test/driver.mjs        (part of node test/all.mjs)
import fs from 'node:fs';
import { register } from 'node:module';
const root = new URL('../', import.meta.url);
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { if (s === 'three') return { url: ${JSON.stringify(new URL('vendor/three/three.module.js', root).href)}, shortCircuit: true }; return n(s, c); }`));
const THREE = await import('three'), { Driver } = await import('../driver.js'), { gateOf, createCabin, stepCabin, PARTS } = await import('../carlive.js'), { SABRE_WRS } = await import('../cars/sabre_wrs.js');
const spec = JSON.parse(fs.readFileSync(new URL('driver/driver.json', root))), glb = fs.readFileSync(new URL('driver/driver.glb', root)), J = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)));
let bad = 0; const check = (n, ok, more = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${more !== '' ? ': ' + more : ''}`); if (!ok) bad++; };
const D = Math.PI / 180, dt = 1 / 60, mm = (x) => (x * 1000).toFixed(1) + ' mm';
function skeleton() {
  const N = J.nodes.map((x, i) => { const o = J.skins[0].joints.includes(i) ? new THREE.Bone() : new THREE.Object3D(); o.name = x.name; if (x.translation) o.position.fromArray(x.translation); if (x.rotation) o.quaternion.fromArray(x.rotation); if (x.scale) o.scale.fromArray(x.scale); return o; });
  J.nodes.forEach((x, i) => (x.children || []).forEach((c) => N[i].add(N[c]))); const s = new THREE.Group(); J.scenes[0].nodes.forEach((i) => s.add(N[i])); return s;
}
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const make = () => { const d = new Driver(skeleton(), spec); d.rnd = rnd; return d; }, at = (d, n) => d.bones[n].head.clone().applyMatrix4(d.bones[n].G);
{ const d = make(); d.update(0, { gear: 1 }); const m = Math.max(...d.list.map((r) => r.head.distanceTo(at(d, r.name)))); check('at rest the person sits as the model was made', m < 1e-3, mm(m)); }
{ // the sizes are the cabin's own
  const c = JSON.parse(fs.readFileSync(new URL('tools/car_sabre2/cabin.json', root))), far = (a, b) => Math.hypot(...a.map((v, i) => v - b[i])); const m = Math.max(far(c.wheel.centre, spec.wheel.centre), far(c.knob.centre, spec.knob.centre), far(c.knob.pivot, spec.knob.pivot), far(c.handbrake.pivot, spec.handbrake.pivot), ...['clutch', 'brake', 'throttle', 'footrest'].map((k) => far(c.pedals[k], spec.pedals[k])));
  check('the driver is made for this very cabin (tools/car_sabre2/cabin.json): build the driver again when it moves', m < 0.002, mm(m)); }
{ const d = make(); let m = 0; for (let i = 0; i < 240; i++) { d.update(dt, { gear: 1, wheel: Math.sin(i / 38) * 261 * D }); m = Math.max(m, d.miss()); } check('lock to lock: both arms reach what the hands hold', m < 0.012, mm(m)); }
{ // the flat bottom: where the hand's middle lies against the rim's own line, all the way round
  const d = make(), h = d.hold.R; let m = 0; for (let w = -260; w <= 260; w += 5) { d.wheelA = w * D; const G = d.onRim(0, 'R'), home = d.wheel.c.clone().addScaledVector(h.out, d.wheel.R).applyMatrix4(G), r = home.distanceTo(d.wheel.c); m = Math.max(m, Math.abs(r - d.rim(h.a - w * D)[0])); }
  const low = Math.min(...d.rimR), top = Math.max(...d.rimR); check('the hands follow the flat bottom of the wheel', m < 1e-4 && low > 0.12 && low < 0.152 && Math.abs(top - spec.wheel.R) < 0.002, `${mm(low)} at the flat, ${mm(top)} at the top`); }
{ const d = make(); d.update(dt, { gear: 1 }); let free = 0, re = 0, was = ''; for (let i = 0; i < 900; i++) { d.update(dt, { gear: 1 + Math.floor(i / 200), wheel: Math.sin(i / 40) * 4.5, handbrake: i % 300 > 250 }); if (d.hand.L.at !== 'wheel' && d.hand.R.at !== 'wheel') free++; if (d.hand.L.at === 'regrip' && was !== 'regrip') re++; was = d.hand.L.at; } check('one hand always holds the wheel, and the hands take new holds', free === 0 && re >= 4, `${free} frames without, ${re} new holds of the left hand`); }
{ // every change by hand: from any gear to any other the hand is on the knob while it moves
  let ok = true, worst = 0, longest = 0; for (const a of [-1, 0, 1, 2, 3, 4, 5, 6]) for (const b of [-1, 0, 1, 2, 3, 4, 5, 6]) { if (a === b) continue; const d = make(); d.update(dt, { gear: a }); let t = 0, p = { ...d.lever }, clutch = 0; const w = d.bones.wrist_R.head.clone().applyMatrix4(d.knobWrist);
    for (let i = 0; i < 90; i++) { d.update(dt, { gear: b }); const moved = Math.abs(d.lever.fore - p.fore) + Math.abs(d.lever.lane - p.lane) > 1e-6; p = { ...d.lever }; if (moved) { if (d.hand.R.at !== 'knob') ok = false; worst = Math.max(worst, at(d, 'wrist_R').distanceTo(w.clone().applyMatrix4(d.leverTurn()))); clutch = Math.max(clutch, d.clutchPedal); } if (d.hand.R.at !== 'wheel') t = i; }
    const g = gateOf(b); if (Math.abs(d.lever.fore - g.fore) + Math.abs(d.lever.lane - g.lane) > 1e-6 || d.hand.R.at !== 'wheel' || clutch < 0.5) ok = false; longest = Math.max(longest, t * dt); }
  check('all 56 gear changes: the hand moves the lever, the clutch is down, the hand comes back', ok && worst < 0.002, `${mm(worst)} off the knob, ${longest.toFixed(2)} s at most`); }
{ const d = make(); d.update(dt, { gear: 1 }); for (const g of [2, 3, 4, 5]) for (let i = 0; i < 9; i++) d.update(dt, { gear: g }); for (let i = 0; i < 90; i++) d.update(dt, { gear: 5 }); check('changes faster than a hand end in the right gear', d.to === 5 && d.hand.R.at === 'wheel'); }
{ // the handbrake
  const d = make(); d.update(dt, { gear: 2 }); let up = 0, off = 0; const w = d.bones.wrist_R.head.clone().applyMatrix4(d.brakeWrist); for (let i = 0; i < 40; i++) { d.update(dt, { gear: 2, handbrake: true, wheel: i / 20 }); if (d.pull > 0) { off = Math.max(off, d.hand.R.at === 'brake' ? 0 : 1); up = d.pull; } }
  const held = d.hand.R.at === 'brake' && d.hand.L.at === 'wheel', gap = d.arm.R.gap; for (let i = 0; i < 12; i++) d.update(dt, { gear: 3, handbrake: true, wheel: 2 }); const waits = d.to === 2; for (let i = 0; i < 90; i++) d.update(dt, { gear: 3, wheel: 2 });
  check('the handbrake is pulled by the right hand, the left one steers; a gear change waits for it', held && up === 1 && !off && waits && d.pull === 0 && d.to === 3 && d.hand.R.at === 'wheel' && gap < 0.01, mm(gap)); }
{ const d = make(); for (let i = 0; i < 30; i++) d.update(dt, { gear: 2, throttle: 1 }); const g = at(d, 'foot_R').z, on = d.onThrottle; for (let i = 0; i < 30; i++) d.update(dt, { gear: 2, brake: 1 }); const z = at(d, 'foot_R').z - g; check('the right foot goes from the throttle to the brake, and a pedal waits for it', Math.abs(z - (d.ped.brake.z - d.ped.throttle.z)) < 0.01 && on === 1 && d.onThrottle === 0 && d.onBrakePedal === 1, mm(z)); }
{ // a knock: into a wall at 12 m/s
  const d = make(), still = () => { for (let i = 0; i < 60; i++) d.update(dt, { gear: 3 }); }; still(); const h0 = at(d, 'head'); let fwd = 0, gap = 0; d.update(dt, { gear: 3, hit: [-12, 0] }); for (let i = 0; i < 25; i++) { d.update(dt, { gear: 3 }); fwd = Math.max(fwd, at(d, 'head').x - h0.x); gap = Math.max(gap, d.miss()); } still(); still(); const back = at(d, 'head').distanceTo(h0);
  check('a crash throws the driver into the belts and back, hands on the wheel', fwd > 0.03 && fwd < 0.3 && back < 0.02 && gap < 0.03, `head ${mm(fwd)} forward, arms ${mm(gap)}`); }
{ // the cabin and the driver together, as carview.js runs them, for 100 seconds of wild driving, at three frame rates
  let ok = true, gap = 0; for (const h of [1 / 30, 1 / 60, 1 / 144]) { const d = make(), c = createCabin(), car = { gear: 1, rpm: 3000, vx: 20, vy: 0, mode: 'auto', clutch: 0 }, input = {}; let to = 0, steer = 0;
    for (let i = 0; i < 33 / h; i++) { if (rnd() < 1.2 * h) to = (rnd() - 0.5) * 58 * D; steer += Math.max(-130 * D * h, Math.min(130 * D * h, to - steer)); if (rnd() < 0.7 * h) car.gear = 1 + Math.floor(rnd() * 6); if (rnd() < h) input.brake = rnd() < 0.4 ? 1 : 0; input.throttle = 1 - (input.brake || 0); if (rnd() < 0.6 * h) input.handbrake = rnd() < 0.3;
      stepCabin(c, car, SABRE_WRS, input, { steer }, h); d.update(h, { wheel: c.wheel, gear: car.gear, throttle: c.throttle, brake: c.brake, clutch: c.clutch, handbrake: input.handbrake, ax: Math.sin(i * h), ay: Math.cos(i * h * 0.7), hit: rnd() < 0.05 * h ? [-8 * rnd(), 6 * (rnd() - 0.5)] : null }); c.clutch = d.clutchPedal; c.brake *= d.onBrakePedal; c.throttle *= d.onThrottle;
      gap = Math.max(gap, d.miss()); ok &&= d.list.every((r) => isFinite(r.G.elements[12])); } }
  check('100 seconds of wild driving at 30, 60 and 144 frames a second: no broken number, the arms stay on', ok && gap < 0.05, `${mm(gap)} at worst`); }
{ const d = make(); for (let i = 0; i < 50; i++) d.update(dt, { gear: 4, wheel: 3, brake: 1, hit: [-3, 0] }); d.reset(); d.update(0, { gear: 1 }); check('after R the driver sits as at the start', d.hand.R.at === 'wheel' && d.to === 1 && at(d, 'wrist_R').distanceTo(d.bones.wrist_R.head) < 0.002); }
{ const m = J.meshes.map((x) => [x.name, x.primitives.reduce((a, p) => a + J.accessors[p.indices].count / 3, 0)]), t = Object.fromEntries(m); check('light enough: near, far and helmet', m.length === 3 && Math.max(...m.map((x) => x[1])) < 36000 && Math.min(...m.map((x) => x[1])) < 10500, m.map((x) => x.join(' ')).join(', ')); }
{ const t0 = performance.now(), d = make(); for (let i = 0; i < 5000; i++) d.update(dt, { gear: 1 + (i >> 6) % 6, wheel: Math.sin(i / 30) * 4 }); const ms = (performance.now() - t0) / 5000; check('quick to work out', ms < 1, ms.toFixed(3) + ' ms a frame'); }
process.exit(bad ? 1 : 0);
