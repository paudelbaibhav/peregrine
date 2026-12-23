// The person at the wheel. One skeleton, built in Blender in the driving pose (hands at quarter to three), moved here by the
// car's own numbers: the steering wheel turns the hands, a gear change takes the right hand to the lever and the left foot to the
// clutch, the right foot goes between brake and throttle, and the body leans with the forces. Nothing is a recording.
//
// Axes: the car's own (x forward, y up, z right), metres. Every bone has a "move" G: what has to be done to it from the driving
// pose, seen in the car. A bone without a job of its own follows its parent.
import * as THREE from 'three';
import { PARTS, gateOf, leverPath } from './carlive.js';          // where each gear is in the gate, and the lever's way there

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, D = Math.PI / 180;
const toward = (x, to, d) => (x < to ? Math.min(to, x + d) : Math.max(to, x - d));
const _q = new THREE.Quaternion(), _m = new THREE.Matrix4();
/** a turn about a point */
const turn = (axis, angle, at) => new THREE.Matrix4().makeRotationAxis(axis, angle).setPosition(0, 0, 0).premultiply(_m.makeTranslation(at.x, at.y, at.z)).multiply(new THREE.Matrix4().makeTranslation(-at.x, -at.y, -at.z));
const rotOf = (m) => new THREE.Matrix4().extractRotation(m);
const frame = (u, n) => { const a = u.clone().normalize(), b = n.clone().addScaledVector(a, -n.dot(a)).normalize(); return new THREE.Matrix4().makeBasis(a, b, V().crossVectors(a, b)); };

// times and limits, in seconds and radians
export const HANDS = {
  reach: 0.17, back: 0.20, linger: 0.30, lever: 0.16,      // to the lever, back to the wheel, rests on it after a change, one throw of the lever
  regrip: 0.20, up: 48 * D, down: 40 * D,                  // a hand follows the rim this far over the top, or down towards the knee, then takes a new hold
  hold: -32 * D, homeAt: 9 * D, pull: 0.12,                            // where the new hold is; back to quarter to three when the wheel is this straight; the handbrake's way up
  rest: 0.45, tired: 30 * D, lock: 15 * D,                 // the wheel held still this long: a hand further than this from quarter to three goes back there (lock: with the wheel turned more than 90 degrees)
};
// How a hand sits on the rim, by how far it has gone round it (over: + over the top, - towards the knee), and where the elbow goes with it.
// A glove that stays square on the rim folds the wrist and pulls the arm straight; a real one lets the rim roll in the palm on the way
// up, so the wrist drops towards the driver, and lies a little across it on the way down. [roll about the rim, across it, elbow about the arm]
export const grip = (over) => (over > 0 ? [-1.1 * over * over / (over + 15 * D), 0, -0.5 * over] : [0, 0.2 * over, -0.5 * over]);
const SHOULDER = 0.65;      // the share of the upper arm's turn that the shoulder leaves to the sleeve below it
export class Driver {
  /** root: the loaded driver.glb's scene (or anything holding its bones); spec: driver.json */
  constructor(root, spec) {
    this.root = root; this.spec = spec; this.bones = {};
    root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert();
    root.traverse((o) => { if (o.isBone) this.bones[o.name] = o; });
    this.list = []; const seen = (b, parent) => { const r = { name: b.name, bone: b, parent, rest: inv.clone().multiply(b.matrixWorld), G: new THREE.Matrix4(), W: new THREE.Matrix4() }; r.head = V().setFromMatrixPosition(r.rest); this.list.push(r); this.bones[b.name] = r; for (const c of b.children) if (c.isBone) seen(c, r); };
    for (const b of Object.values(this.bones)) if (b.isBone && !b.parent.isBone) { this.base = inv.clone().multiply(b.parent.matrixWorld); seen(b, null); }
    for (const r of this.list) { r.bone.matrixAutoUpdate = false; }
    const w = spec.wheel, c3 = (a) => V(a[0], a[2], -a[1]);                          // driver.json's cabin sizes are in Blender's axes
    this.wheel = { c: c3(w.centre), axis: c3(w.axis).normalize(), R: w.R };
    this.ped = Object.fromEntries(Object.entries(spec.pedals).map(([k, a]) => [k, c3(a)]));
    // finger shapes for the gear knob, as turns joint by joint (the left hand never leaves the wheel for it)
    const M = (a) => new THREE.Matrix4().fromArray(a), curl = (shape) => Object.fromEntries(Object.entries(shape).map(([n, a]) => { const p = this.bones[n].parent, P = shape[p.name] ? M(shape[p.name]) : new THREE.Matrix4(); return [n, new THREE.Quaternion().setFromRotationMatrix(P.invert().multiply(M(a)))]; }));
    this.knobWrist = M(spec.knob_wrist_R); this.curl = curl(spec.knob_shape_R); this.brakeWrist = M(spec.brake_wrist_R); this.curlB = curl(spec.brake_shape_R);
    this.pivot = c3(spec.knob.pivot); this.pivotB = c3(spec.handbrake.pivot); this.rimTable(w.R, w.flat, spec.home * D);
    // the axis each finger opens about: square to the finger, taken from its own bend in the grip
    this.open = {};
    for (const s of 'LR') for (let f = 1; f <= 5; f++) { const a = this.bones[`finger${f}1_${s}`].head, b = this.bones[`finger${f}2_${s}`].head, c = this.bones[`finger${f}3_${s}`].head; const ax = V().crossVectors(b.clone().sub(a), c.clone().sub(b)).normalize(); for (let k = 1; k <= 3; k++) this.open[`finger${f}${k}_${s}`] = [ax, -(f === 1 ? [12, 14, 10] : [30, 42, 14])[k - 1] * D]; }
    this.arm = {}; this.leg = {};
    for (const s of 'LR') { this.arm[s] = this.limb(`upperarm01_${s}`, `lowerarm01_${s}`, `wrist_${s}`); this.leg[s] = this.limb(`upperleg01_${s}`, `lowerleg01_${s}`, `foot_${s}`); }
    this.rnd = Math.random; this.reset();
  }
  limb(a, b, c) { const S = this.bones[a].head, E = this.bones[b].head, W = this.bones[c].head, u = W.clone().sub(S).normalize(), e = E.clone().sub(S); return { a, b, c, S, E, W, L1: E.distanceTo(S), L2: W.distanceTo(E), pole: e.addScaledVector(u, -e.dot(u)).normalize() }; }
  // the rim is round with a flat bottom (inside.py _rim_d), and the flat turns with the wheel: how far from the middle its line
  // is, and how much it slants, for every degree round it (0 = the driver's right hand side, 90 = the top)
  rimTable(R, flat, home) {
    const F = (r, a) => { const p = r - R, q = -r * Math.sin(a) - flat, k = 0.055, h = clamp(0.5 + 0.5 * (p - q) / k, 0, 1); return q * (1 - h) + p * h + k * h * (1 - h); };
    this.rimR = Array.from({ length: 360 }, (_, i) => { let a = 0.05, b = R + 0.05; for (let n = 0; n < 26; n++) { const m = (a + b) / 2; if (F(m, i * D) > 0) b = m; else a = m; } return a; });
    const up = V(0, 1, 0).addScaledVector(this.wheel.axis, -this.wheel.axis.y).normalize(), right = V().crossVectors(up, this.wheel.axis).normalize(), at = (a) => right.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a));
    this.hold = { R: { a: home, out: at(home) }, L: { a: Math.PI - home, out: at(Math.PI - home) } };
  }
  rim(a) { const x = ((a / D) % 360 + 360) % 360, i = Math.floor(x), f = x - i, r = (k) => this.rimR[(i + k + 360) % 360], q = r(0) + (r(1) - r(0)) * f; return [q, -Math.atan2((r(2) - r(-1)) / (3 * D), q)]; }
  reset() {
    this.hand = { L: { at: 'wheel', a: 0, t: 1, open: 0 }, R: { at: 'wheel', a: 0, t: 1, open: 0 } }; this.gear = null; this.from = 0; this.to = 0; this.throwT = 1; this.idle = 0; this.time = 0; this.pull = 0; this.lever = gateOf(0);
    this.clutch = 0; this.foot = 0; this.lean = V(); this.leanV = V(); this.whip = V(); this.whipV = V(); this.look = 0; this.glance = 0; this.glanceIn = 5; this.glanceFor = 0; this.wheelA = 0; this.still = 0; this.queue = [];
  }

  /** where hand k is (its move G) when it holds the rim, turned by a from its home, with the wheel itself turned by w */
  onRim(a, k = 'R', w = this.wheelA) {
    const h = this.hold[k], sg = k === 'R' ? 1 : -1, [roll, across] = grip(a * sg), at = this.wheel.c.clone().addScaledVector(h.out, this.wheel.R), G = this.onTube(a, k, w);
    return G.multiply(turn(V().crossVectors(this.wheel.axis, h.out), roll, at)).multiply(turn(h.out, across * sg, at));
  }
  /** the same, square on the rim as in the model's own pose */
  onTube(a, k, w) {
    const h = this.hold[k], [r, slant] = this.rim(h.a + a - w), G = turn(this.wheel.axis, a, this.wheel.c), at = this.wheel.c.clone().addScaledVector(h.out, r);
    if (Math.abs(slant) > 1e-4) G.multiply(turn(this.wheel.axis, slant, at)); const d = h.out, m = r - this.wheel.R; return G.multiply(_m.makeTranslation(d.x * m, d.y * m, d.z * m));
  }
  leverTurn() { const e = _q.setFromEuler(new THREE.Euler(this.lever.lane * PARTS.lever.across * D, 0, -this.lever.fore * PARTS.lever.travel * D)); const m = new THREE.Matrix4().makeRotationFromQuaternion(e), p = this.pivot.clone().applyMatrix4(m); return m.setPosition(this.pivot.clone().sub(p)); }
  onKnob() { return this.leverTurn().multiply(this.knobWrist); }
  onBrake() { return turn(V(0, 0, 1), this.pull * PARTS.handbrake * D, this.pivotB).multiply(this.brakeWrist); }

  /**
   * s: { wheel: angle of the steering wheel (rad, + = to the left), gear, throttle, brake, clutch: 0..1, handbrake: on or off,
   *      ax, ay: g (forward, to the left), hit: [forward, left] change of speed in a knock, m/s }
   * After it: this.lever (lane and fore, carlive.js), this.pull (the handbrake) and this.clutchPedal, all 0..1 or -1..1: the cabin's
   * parts take them, so they move with the hand and the foot.
   */
  update(dt, s) {
    dt = Math.min(dt, 0.05); this.time += dt; const H = HANDS, w = s.wheel || 0, R = this.hand.R, L = this.hand.L; const dw = w - this.wheelA; this.wheelA = w;
    // ---- gears and handbrake: every change is done by hand
    if (this.gear === null) { this.gear = s.gear || 0; this.to = this.from = this.gear; this.place(1); }
    // (a car with paddles behind its wheel: the hands stay on it, the fingers of the one that pulls open for a moment)
    if ((s.gear || 0) !== this.gear) { if (PARTS.paddles) { this.flick = (s.gear || 0) > this.gear ? 'R' : 'L'; this.flickT = 1; } else this.queue = [s.gear || 0]; this.gear = s.gear || 0; }
    if (this.flickT > 0) this.flickT = Math.max(0, this.flickT - dt / 0.22);
    const go = (at) => { R.G0 = R.G ? R.G.clone() : this.onRim(R.a); R.k0 = R.knob || 0; R.b0 = R.brake || 0; R.e0 = R.elbow || 0; R.at = at; R.t = 0; this.idle = 0; }, home = () => { go('toWheel'); R.a1 = this.freeHold('R', w); };
    const throwing = R.at === 'knob' && this.throwT < 1;
    const other = L.at === 'wheel' || R.at !== 'wheel';                    // (never both hands off the wheel)
    if (s.handbrake && other && !throwing && R.at !== 'brake' && R.at !== 'toBrake') go('toBrake');
    else if (!s.handbrake && other && this.queue.length && (R.at === 'wheel' || R.at === 'regrip' || R.at === 'toWheel' || (R.at === 'brake' && this.pull < 0.02))) go('toKnob');
    if (R.at === 'toKnob' || R.at === 'toBrake') { R.t += dt / H.reach; if (R.t >= 1) { R.at = R.at === 'toKnob' ? 'knob' : 'brake'; R.t = 1; this.idle = 0; } }
    if (R.at === 'knob') {
      if (this.throwT >= 1 && this.queue.length) { this.from = this.to; this.to = this.queue.shift(); this.throwT = 0; }
      if (this.throwT < 1) { this.throwT = Math.min(1, this.throwT + dt / H.lever); this.place(this.throwT); this.idle = 0; } else if ((this.idle += dt) > H.linger || Math.abs(dw) > 0.6 * dt + 0.02) home();
    }
    this.pull = toward(this.pull, R.at === 'brake' && s.handbrake ? 1 : 0, dt / H.pull); if (R.at === 'brake' && !s.handbrake && this.pull <= 0 && (this.idle += dt) > 0.05) home();
    if (R.at === 'toWheel') { R.t += dt / H.back; if (R.t >= 1) { R.at = 'wheel'; R.a = R.a1; R.t = 1; } }
    // ---- wheel: hands turn with the rim, and take a new hold one at a time
    const v = dt > 0 ? dw / dt : 0; this.still = Math.abs(v) < 0.35 ? this.still + dt : 0; const straight = Math.abs(w + v * 0.08) < 20 * D;      // (the wheel is on its way to straight ahead)
    for (const k of 'LR') {
      const h = this.hand[k], o = this.hand[k === 'L' ? 'R' : 'L'], sg = k === 'R' ? 1 : -1;
      if (h.at === 'wheel') {
        h.a += dw; const over = h.a * sg, free = o.at === 'wheel' && !(k === 'R' && (s.handbrake || this.queue.length)), far = over > H.up || over < -H.down, home = Math.abs(w) < H.homeAt && Math.abs(h.a - w) > 0.12 && Math.abs(dw) < 1.2 * dt + 0.004, tired = this.still > H.rest && Math.abs(over) > (Math.abs(w) > Math.PI / 2 ? H.lock : H.tired) && Math.abs(h.a) >= Math.abs(o.a);
        if ((far || home || tired) && free) { h.at = 'regrip'; h.t = 0; h.G0 = this.onRim(h.a, k); h.e0 = h.elbow || 0; h.along = home || (far && straight); h.a1 = h.along ? w : tired ? 0 : Math.sign(h.a) * H.hold * clamp(Math.abs(v) / 2, .3, 1); h.w1 = w; } else if (far) h.a = clamp(over, -H.down, H.up) * sg;   // the other hand is busy: the rim slides through the glove
      } else if (h.at === 'regrip') { h.a1 = clamp((h.a1 + dw * (h.along ? 1 : h.t * h.t)) * sg, -H.down, H.up) * sg; h.t += dt / H.regrip; if (h.t >= 1) { h.at = 'wheel'; h.a = h.a1; h.t = 1; } }
    }
    // ---- body: leans with the forces, looks into the bend, breathes
    // a mass on springs: the belts hold the chest, the neck holds the head and gives more. A knock throws both
    const hit = s.hit || [0, 0], tx = clamp(s.ax || 0, -1.6, 1.6), tz = clamp(s.ay || 0, -1.6, 1.6), n = Math.max(1, Math.ceil(dt / 0.006)), q = dt / n;
    this.leanV.x += hit[0] * 7; this.leanV.z += hit[1] * 7; this.whipV.x += hit[0] * 16; this.whipV.z += hit[1] * 16;
    for (let i = 0; i < n; i++) for (const c of ['x', 'z']) { const t = c === 'x' ? tx : tz; this.leanV[c] += (90 * (t - this.lean[c]) - 13 * this.leanV[c]) * q; this.lean[c] = clamp(this.lean[c] + this.leanV[c] * q, -7, 7); this.whipV[c] += (-210 * this.whip[c] - 13 * this.whipV[c]) * q; this.whip[c] = clamp(this.whip[c] + this.whipV[c] * q, -10, 10); }
    // the eyes: into the bend, to the mirror when reversing, and now and then a look to one side, never on a beat
    if ((this.glanceIn -= dt) < 0) { this.glanceIn = 6 + 14 * this.rnd(); this.glanceFor = 0.5 + 0.5 * this.rnd(); this.glance = this.rnd() < 0.5 ? -0.42 : 0.36; } this.glanceFor -= dt;
    const eyes = this.gear < 0 ? -0.5 : Math.abs(w) < 0.4 && this.glanceFor > 0 ? this.glance : clamp(w * 0.10, -0.24, 0.24); this.look += (eyes - this.look) * (1 - Math.exp(-dt * 6));
    for (const r of this.list) r.G.identity();
    const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), sp = (n, ...t) => { const r = this.bones[n]; r.own = t; };
    const roll = this.lean.z * 2.6 * D, nod = this.lean.x * 1.5 * D, hr = this.whip.z * 2.4 * D, hn = this.whip.x * 2.8 * D, air = Math.sin(this.time * 1.55) * 0.35 * D;     // pushed to the outside of the bend, back when it pulls
    sp('spine04', [X, roll * .4], [Z, nod * .35]); sp('spine02', [X, roll * .35], [Z, nod * .35 + air]); sp('spine01', [X, roll * .25], [Z, nod * .3]); sp('neck02', [X, -roll * .55 + hr * .5], [Y, this.look * .45], [Z, -nod * .6 - air + hn * .5]); sp('head', [X, -roll * .75 + hr * .5], [Y, this.look * .55], [Z, -nod * .8 + hn * .5]);
    for (const n in this.bones) if (/^clavicle/.test(n)) this.bones[n].own = null;
    this.follow();
    // ---- arms
    for (const k of 'LR') {
      const h = this.hand[k], sg = k === 'R' ? 1 : -1, bow = (a) => grip(a * sg)[2] * sg; let G, open = 0, knob = 0, brake = 0, elbow = 0; const lever = h.at === 'toKnob' || h.at === 'toBrake';
      if (h.at === 'wheel') { G = this.onRim(h.a, k); elbow = bow(h.a); if (this.flickT > 0 && this.flick === k) open = 0.32 * Math.sin(Math.PI * this.flickT); }
      else if (h.at === 'knob') { G = this.onKnob(); knob = 1; } else if (h.at === 'brake') { G = this.onBrake(); brake = 1; }
      else {
        const e = ease(h.t), A = h.G0, B = h.at === 'toKnob' ? this.onKnob() : h.at === 'toBrake' ? this.onBrake() : this.onRim(h.a1, k), arc = Math.sin(Math.PI * clamp(h.t, 0, 1)); G = this.between(A, B, e, this.bones[`wrist_${k}`].head); elbow = (h.e0 || 0) * (1 - e) + (lever ? 0 : bow(h.a1)) * e;
        const out = lever ? h.t : 1 - h.t, lift = h.at === 'regrip' ? this.wheel.axis.clone().multiplyScalar(.045 * arc).addScaledVector(Z, (k === 'R' ? 1 : -1) * .030 * arc) : this.wheel.axis.clone().multiplyScalar(.035 * Math.sin(Math.PI * Math.min(1, out * 1.6))).addScaledVector(Y, .030 * arc).addScaledVector(Z, .035 * Math.sin(Math.PI * clamp(out * 1.3, 0, 1)));
        G.premultiply(_m.makeTranslation(lift.x, lift.y, lift.z)); open = Math.min(1, arc * 1.25);
        if (h.at !== 'regrip') { const inn = ease((h.t - .35) / .65), gone = 1 - ease(h.t / .65); knob = Math.max(h.at === 'toKnob' ? inn : 0, (h.k0 || 0) * gone); brake = Math.max(h.at === 'toBrake' ? inn : 0, (h.b0 || 0) * gone); const sum = knob + brake; if (sum > 1) { knob /= sum; brake /= sum; } }
      }
      h.G = G; h.knob = knob; h.brake = brake; h.elbow = elbow; this.reach(this.arm[k], G, k, true, elbow); this.fingers(k, G, open * (1 - (knob + brake) * .6), knob, brake);
    }
    // ---- feet
    const shiftFoot = R.at === 'toKnob' || (R.at === 'knob' && this.throwT < 1) ? 1 : 0, cl = PARTS.paddles ? 0 : Math.max(s.clutch || 0, shiftFoot); this.clutch = toward(this.clutch, cl > .02 ? 1 : 0, dt / .13); this.clutchPedal = clamp(this.clutch * 1.8 - .8, 0, 1) * Math.max(s.clutch || 0, shiftFoot);
    this.foot = toward(this.foot, (s.brake || 0) > .02 ? 1 : 0, dt / .13); const p = this.ped, right = p.brake.clone().sub(p.throttle).multiplyScalar(ease(this.foot)), left = p.clutch.clone().sub(p.footrest).multiplyScalar(ease(this.clutch));
    right.y += .022 * Math.sin(Math.PI * this.foot); right.x -= .02 * Math.sin(Math.PI * this.foot); left.y += .02 * Math.sin(Math.PI * this.clutch); left.x -= .022 * Math.sin(Math.PI * this.clutch);
    this.onBrakePedal = clamp(this.foot * 1.8 - .8, 0, 1); this.onThrottle = clamp(1 - this.foot * 1.8, 0, 1);      // (a pedal goes down when the foot is there)
    const push = this.foot > .5 ? (s.brake || 0) * this.foot : (s.throttle || 0) * (1 - this.foot);
    this.step('R', right, this.foot > .5 ? push * 6 * D : push * 13 * D, this.foot > .5 ? push * .030 : 0); this.step('L', left, this.clutchPedal * 9 * D, this.clutchPedal * .075);
    // ---- write it to the skeleton
    for (const r of this.list) { r.W.multiplyMatrices(r.G, r.rest); r.bone.matrix.copy(_m.copy(r.parent ? r.parent.W : this.base).invert().multiply(r.W)); r.bone.matrixWorldNeedsUpdate = true; }
  }
  place(t) { const p = leverPath(this.from, this.to, t); this.lever = t >= 1 ? gateOf(this.to) : p; }
  freeHold(k, w) { return Math.abs(w) < HANDS.homeAt * 2 ? w : clamp(w, -HANDS.tired, HANDS.tired); }
  between(A, B, t, at) { const a = at.clone().applyMatrix4(A), b = at.clone().applyMatrix4(B), q = _q.setFromRotationMatrix(rotOf(A)).clone().slerp(new THREE.Quaternion().setFromRotationMatrix(rotOf(B)), t), p = a.lerp(b, t), m = new THREE.Matrix4().makeRotationFromQuaternion(q), h = at.clone().applyMatrix4(m); return m.setPosition(p.sub(h)); }
  /** bones without a job follow their parent; those with one turn about their own joint as well */
  follow(from = null) { for (const r of this.list) { if (from && !this.under(r, from)) continue; r.G.copy(r.parent ? r.parent.G : _m.identity()); if (r.own) for (const [ax, an] of r.own) r.G.multiply(turn(ax, an, r.head)); } }
  under(r, name) { for (let p = r; p; p = p.parent) if (p.name === name) return p !== r || true; return false; }
  setBelow(name, G) { for (const r of this.list) if (this.under(r, name)) r.G.copy(G); }
  /** two bones and an end: shoulder, elbow, hand (or hip, knee, foot). G is where the end has to go. */
  reach(l, G, k, arm, elbow = 0) {
    const W = l.W.clone().applyMatrix4(G); let S = l.S.clone().applyMatrix4(this.bones[l.a].parent.G); const L = l.L1 + l.L2;
    if (arm) { // too far for the arm: the shoulder blade helps
      const n = `clavicle_${k}`, c = this.bones[n], far = S.distanceTo(W) - .972 * L; if (far > 0) { const at = c.head.clone().applyMatrix4(c.G), bone = S.clone().sub(at), ax = V().crossVectors(bone, W.clone().sub(S)).normalize(), an = Math.min(.34, far / bone.length() * 1.15); const T = turn(ax, an, at).multiply(c.G); this.setBelow(n, T); S = l.S.clone().applyMatrix4(this.bones[l.a].parent.G); }
    }
    const d = W.clone().sub(S), far = Math.min(d.length(), L * .9985), u = d.normalize(), x = (l.L1 ** 2 + far ** 2 - l.L2 ** 2) / (2 * far), y = Math.sqrt(Math.max(1e-8, l.L1 ** 2 - x * x));
    const body = this.bones[l.a].parent.G, pole = l.pole.clone().applyMatrix4(rotOf(body)); if (arm) { const side = k === 'R' ? 1 : -1; pole.multiplyScalar(1).add(V(-.10, -.25, side * .18)).normalize(); const base = l.pole.clone().applyMatrix4(rotOf(body)); pole.lerp(base, clamp(1 - W.distanceTo(l.W) / .12, 0, 1)); }
    if (elbow) pole.addScaledVector(u, -pole.dot(u)).applyAxisAngle(u, elbow);
    const q = pole.addScaledVector(u, -pole.dot(u)).normalize(), E = S.clone().addScaledVector(u, x).addScaledVector(q, y), W1 = S.clone().addScaledVector(u, far);
    const u0 = l.E.clone().sub(l.S), v0 = l.W.clone().sub(l.E), n0 = V().crossVectors(u0, v0), u1 = E.clone().sub(S), v1 = W1.clone().sub(E), n1 = V().crossVectors(u1, v1);
    const put = (a0, a1, from, to) => { const R_ = frame(a1, n1).multiply(frame(a0, n0).transpose()), h = from.clone().applyMatrix4(R_); return R_.setPosition(to.clone().sub(h)); };
    const A = put(u0, u1, l.S, S), B = put(v0, v1, l.E, E); this.setBelow(l.a, A); this.setBelow(l.b, B);
    // the hand's own turn, shared along the forearm the way the two bones in it do
    const ax = v1.normalize(), rel = _q.setFromRotationMatrix(rotOf(G).multiply(rotOf(B).transpose())); let tw = 2 * Math.atan2(rel.x * ax.x + rel.y * ax.y + rel.z * ax.z, rel.w); if (tw > Math.PI) tw -= 2 * Math.PI; if (tw < -Math.PI) tw += 2 * Math.PI;
    if (arm) { // the upper arm's own turn starts at the shoulder and grows towards the elbow, so the sleeve twists along its length and not all at the seam
      const u2 = u1.clone().normalize(), r2 = _q.setFromRotationMatrix(rotOf(A).multiply(rotOf(body).transpose())), roll = 2 * Math.atan2(r2.x * u2.x + r2.y * u2.y + r2.z * u2.z, r2.w); this.bones[l.a].G.copy(turn(u2, -SHOULDER * Math.atan2(Math.sin(roll), Math.cos(roll)), S).multiply(A)); }
    if (arm) { this.setBelow(l.b, turn(ax, tw * .25, E).multiply(B)); this.setBelow(`lowerarm02_${k}`, turn(ax, tw * .75, E).multiply(B)); }
    this.setBelow(l.c, G); l.elbow = E; l.gap = W.distanceTo(W1); l.twist = tw;
  }
  fingers(k, G, open, knob, brake) {
    for (let f = 1; f <= 5; f++) for (let j = 1; j <= 3; j++) { const n = `finger${f}${j}_${k}`, r = this.bones[n], P = j === 1 ? G : r.parent.G; r.G.copy(P);
      if (knob + brake > 0 && k === 'R') { const q = new THREE.Quaternion().slerp(this.curl[n], knob).multiply(new THREE.Quaternion().slerp(this.curlB[n], brake)), m = new THREE.Matrix4().makeRotationFromQuaternion(q), h = r.head.clone().applyMatrix4(m); r.G.multiply(m.setPosition(r.head.clone().sub(h))); }
      if (open > 0) { const [ax, an] = this.open[n]; r.G.multiply(turn(ax, an * open, r.head)); } }
  }
  step(k, off, pitch, slide) { const l = this.leg[k], heel = l.W.clone().add(V(-.035, -.045, 0)), G = turn(V(0, 0, 1), -pitch, heel); G.premultiply(new THREE.Matrix4().makeTranslation(off.x + slide, off.y - slide * .25, off.z)); this.reach(l, G, k, false); }
  /** the farthest a hand or foot is from where it should be (tests) */
  miss() { return Math.max(this.arm.L.gap, this.arm.R.gap, this.leg.L.gap, this.leg.R.gap); }
}
