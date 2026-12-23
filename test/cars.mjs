// The checklist every finished car must pass, made from everything that once went wrong on the Sabre (docs/CAR_CHECKLIST.md has each line, why it is there, and what
// only eyes and ears can check). Everything is measured on the model that is really drawn, against the car's own file.
//   node test/cars.mjs [id]        (every car in cars/index.js that has a body; part of node test/all.mjs)
import fs from 'node:fs'; import { spawnSync } from 'node:child_process';
import { CARS } from '../cars/index.js'; import { specOf } from '../car.js';
const root = new URL('../', import.meta.url); let bad = 0;
const only = process.argv[2] && !/\.js$/.test(process.argv[2]) ? process.argv[2] : null, DEG = Math.PI / 180;
const DRIVER = JSON.parse(fs.readFileSync(new URL('driver/driver.json', root)));

// ---------------------------------------------------------------- reading a model: every node with its place, its materials and its points
export function readModel(path) {
  const b = fs.readFileSync(new URL(path, root)), n = b.readUInt32LE(12), J = JSON.parse(b.subarray(20, 20 + n)), o = 28 + n, nodes = {}, pictures = (J.images || []).reduce((s, i) => s + (i.bufferView != null ? J.bufferViews[i.bufferView].byteLength : 0), 0);
  const read = (i) => { const a = J.accessors[i], v = J.bufferViews[a.bufferView], s = o + (v.byteOffset || 0) + (a.byteOffset || 0), k = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], out = new Float64Array(a.count * k), z = { 5126: 4, 5125: 4, 5123: 2, 5121: 1, 5122: 2, 5120: 1 }[a.componentType], st = v.byteStride || z * k;
    for (let q = 0; q < a.count; q++) for (let c = 0; c < k; c++) { const p = s + q * st + c * z; out[q * k + c] = a.componentType === 5126 ? b.readFloatLE(p) : a.componentType === 5125 ? b.readUInt32LE(p) : a.componentType === 5123 ? b.readUInt16LE(p) : b[p]; } return out; };
  const walk = (i, up) => { const q = J.nodes[i], t = q.translation || [0, 0, 0], at = up.map((v, k) => v + t[k]), N = nodes[q.name] = { name: q.name, at, parts: [] };
    if (q.mesh != null) for (const p of J.meshes[q.mesh].primitives) { const P = read(p.attributes.POSITION), I = p.indices != null ? read(p.indices) : Float64Array.from({ length: P.length / 3 }, (_, k) => k), M = read(p.attributes.NORMAL); for (let k = 0; k < P.length; k++) P[k] += at[k % 3]; N.parts.push({ mat: p.material != null ? J.materials[p.material].name : '', P, N: M, I }); }
    for (const c of q.children || []) walk(c, at); };
  for (const i of J.scenes[J.scene || 0].nodes) walk(i, [0, 0, 0]);
  return { nodes, J, pictures, bytes: b.length };
}
const box = (parts) => { const lo = [9, 9, 9], hi = [-9, -9, -9]; for (const p of parts) for (let k = 0; k < p.P.length; k++) { lo[k % 3] = Math.min(lo[k % 3], p.P[k]); hi[k % 3] = Math.max(hi[k % 3], p.P[k]); } return { lo, hi, mid: lo.map((v, k) => (v + hi[k]) / 2) }; };
const gap = (p, b) => Math.hypot(...p.map((v, k) => Math.max(b.lo[k] - v, 0, v - b.hi[k])));
const dist = (a, b) => Math.hypot(...a.map((v, k) => v - b[k])), f = (x, d = 3) => x.toFixed(d), pt = (p) => p.map((v) => f(v, 2)).join(', ');
// a point of the driver's block, in the car (carlive.js seated); driver.json counts y to the left and z up
const seated = ([x0, y0, z0], s) => { if (!s) return [x0, y0, z0]; const a = (s.tilt || 0) * DEG, x = x0 + 0.20, y = y0 - 0.55, [u, v, w] = s.at || [0, 0, 0]; return [-0.20 + x * Math.cos(a) - y * Math.sin(a) + u, 0.55 + x * Math.sin(a) + y * Math.cos(a) + v, z0 + w]; };
const turned = ([x, y, z], s) => { const a = ((s && s.tilt) || 0) * DEG; return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z]; }, game = ([x, y, z]) => [x, z, -y];
const MAKERS = /lambo|hurac|gallardo|ferrari|porsche|\baudi\b|mercedes|\bbmw\b|mclaren|bugatti|pagani|koenigsegg|toyota|supra|lexus|\bford\b|mustang|nissan|skyline|\bgt-?r\b|lotus|elise|exige|aston|martin|vantage|jaguar|subaru|\bwrx\b|mitsubishi|lancer|honda|\bnsx\b|chevrolet|corvette|camaro|dodge|viper|alpine|renault|peugeot|maserati|koenig|tesla|mazda|miata|pirelli|michelin|bridgestone|brembo|bbs\b|recaro/i;

const list = CARS.filter((c) => !c.numbersOnly && !c.trial && (!only || c.id === only)), sounds = {};
for (const entry of list) {
  const mod = await import('../cars/' + entry.file), spec = specOf(mod), L = mod.LOOK, D = mod.DAMAGE, G = readModel(L.model), N = G.nodes, names = Object.keys(N), all = names.map((k) => N[k]);
  const check = (n, ok, more) => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${entry.title}: ${n}: ${more}`); }, C = L.cabin, paddles = !!C.paddles;
  const mats = new Set(all.flatMap((q) => q.parts.map((p) => p.mat))), of = (re) => all.flatMap((q) => q.parts.filter((p) => re.test(p.mat))), H = spec.bodyHalf, mid = H.centre || 0;

  { // 1. everything the game moves, lights or writes on has its name
    const want = ['Car', 'Car_Body', 'Steer_Wheel', 'Horn_Pad', 'Handbrake', 'Pedal_Brake', 'Pedal_Throttle', 'Needle_Rpm', 'Needle_Speed', 'Needle_Temp', 'Needle_Fuel', 'Stalk_L', 'Stalk_R', 'Button_Hazard', 'Button_Dome', 'Button_Window', 'Sabre_Wiper_L', 'Sabre_Wiper_R', 'Sabre_Glass_Front_L', 'Sabre_Glass_Front_R', 'Sabre_Glass_Windscreen', 'Sabre_Frit_Windscreen',
      ...(paddles ? [] : ['Gear_Lever', 'Gear_Boot', 'Pedal_Clutch']), ...['FL', 'FR', 'RL', 'RR'].flatMap((k) => [`Wheel_${k}`, `Wheel_${k}_Steer`, `Wheel_${k}_Spin`, `Sabre_Rim_${k}`, `Sabre_Tyre_${k}`, `Sabre_Caliper_${k}`])];
    const mw = ['Paint', 'Glass', 'HeadBeam', 'FogBeam', 'DRL', 'Indicator_L', 'Indicator_R', 'TailLight', 'BrakeLight', 'ReverseLight', 'HazardLight', 'DomeLight', 'Mirror_L', 'Mirror_R', 'Mirror_C', 'ScreenMeters', 'ScreenCentre', 'DialRpm', 'DialSpeed', 'Needle', 'Tyre'].map((k) => 'Sabre_' + k);
    const miss = [...want.filter((k) => !N[k]), ...mw.filter((k) => !mats.has(k))]; check('every part that moves, lights up or is written on is there', !miss.length, miss.length ? 'missing: ' + miss.join(', ') : `${want.length} parts, ${mw.length} finishes`);
    check(paddles ? 'paddles, so no lever and no clutch pedal' : 'a lever by hand and a clutch pedal', paddles ? !N.Gear_Lever && !N.Pedal_Clutch && !!N.Cabin_Paddles : true, paddles ? 'Cabin_Paddles' : 'yes');
  }
  { // 2. our own names only, anywhere a player or a curious one can look
    const said = [entry.title, entry.line, spec.name, ...(L.badge || []), ...names, ...mats, ...(G.J.images || []).map((i) => i.name || ''), G.J.asset.generator || ''], hit = said.filter((s) => MAKERS.test(s || '')); check('no maker, model or badge that exists', !hit.length, hit.join(', ') || `${said.length} names read`);
  }
  { // 3. what it may cost (docs/UPGRADE_MAP.md, section 2)
    const tris = all.reduce((s, q) => s + q.parts.reduce((t, p) => t + p.I.length / 3, 0), 0), outside = all.reduce((s, q) => s + (/^Sabre_/.test(q.name) ? new Set(q.parts.map((p) => p.mat)).size : 0), 0);
    check('within its budget', tris <= 340000 && G.pictures <= 10e6 && G.bytes <= 12e6, `${Math.round(tris / 1000)}k triangles of 335k, ${f(G.pictures / 1e6, 1)} MB of pictures, ${f(G.bytes / 1e6, 1)} MB to load, ${outside} finishes outside`);
  }
  const shell = box(all.filter((q) => /^Sabre_(?!Mirror|Repeater|Wiper)/.test(q.name)).flatMap((q) => q.parts)), wheel = (k) => { const b = box(N['Sabre_Tyre_' + k].parts); return { at: N['Wheel_' + k].at, r: (b.hi[1] - b.lo[1]) / 2, foot: b.lo[1], out: Math.max(-b.lo[2], b.hi[2]) }; }, W = Object.fromEntries(['FL', 'FR', 'RL', 'RR'].map((k) => [k, wheel(k)]));
  { // 4. as long, wide and high as its own numbers say, on wheels that stand on the ground where the physics has them
    const long = shell.hi[0] - shell.lo[0], c = (shell.hi[0] + shell.lo[0]) / 2, wide = shell.hi[2]; check('its body fills the box that hits walls', Math.abs(long / 2 - H.length) < 0.09 && Math.abs(wide - H.width) < 0.04 && Math.abs(c - mid) < 0.05, `${f(long, 2)} m long (box ${f(2 * H.length, 2)}), ${f(2 * wide, 2)} wide (box ${f(2 * H.width, 2)}), middle ${f(c, 2)} (box ${f(mid, 2)})`);
    if (spec.height) check('as high as it says', Math.abs(shell.hi[1] - spec.height) < 0.03, `${f(shell.hi[1])} m of ${f(spec.height)}`);
    const base = W.FL.at[0] - W.RL.at[0]; check('its axles are where the physics has them', Math.abs(base - spec.wheelbase) < 0.012 && Math.abs(W.FL.at[0] + W.RL.at[0]) < 0.012, `wheelbase ${f(base)} of ${f(spec.wheelbase)}`);
    check('all four tyres touch the ground, none hangs or sinks', Object.values(W).every((w) => Math.abs(w.foot) < 0.006), Object.entries(W).map(([k, w]) => `${k} ${f(w.foot * 1000, 1)} mm`).join(', '));
    check('no tyre stands out of the body', Object.values(W).every((w) => w.out < shell.hi[2] + 0.004), `tyres to ${f(Math.max(W.FL.out, W.RL.out))}, body to ${f(shell.hi[2])}`); check('the dirt and the shadows know the wheels', Math.abs(L.wheel.x - W.FL.at[0]) < 0.02 && Math.abs(L.wheel.z - Math.abs(W.FL.at[2])) < 0.03 && Math.abs(L.wheel.r - W.FL.r) < 0.02, `x ${L.wheel.x}, z ${L.wheel.z}, r ${L.wheel.r}`);
  }
  if (L.driver) { // 5. the hands, the feet and the eyes meet what they should: one block, moved as one (carlive.js seated)
    const s = L.seat, D3 = DRIVER, far = [], near = (what, a, b, d) => { const e = dist(a, b); if (e > d) far.push(`${what} is ${f(e * 100, 1)} cm off (${pt(a)}, for the driver ${pt(b)})`); };
    near('the steering wheel', N.Steer_Wheel.at, seated(game(D3.wheel.centre), s), 0.006); near('the handbrake', N.Handbrake.at, seated(game(D3.handbrake.pivot), s), 0.006); const closest = (q, p) => { let b = [9, 9, 9], e = 9; for (const m of q.parts) for (let k = 0; k < m.P.length; k += 3) { const v = [m.P[k], m.P[k + 1], m.P[k + 2]], d = dist(v, p); if (d < e) { e = d; b = v; } } return b; };
    for (const [k, n] of [['Pedal_Brake', 'brake'], ['Pedal_Throttle', 'throttle'], ...(paddles ? [] : [['Pedal_Clutch', 'clutch']])]) { const p = seated(game(D3.pedals[n]), s); near('the ' + n + ' pedal', closest(N[k], p), p, 0.03); }
    if (N.Gear_Lever) near('the gear lever', N.Gear_Lever.at, seated(game(D3.knob.pivot), s), 0.006); const ax = turned(game(D3.wheel.axis), s); if (dist(C.wheelAxis, ax) > 0.004) far.push(`the wheel turns about ${pt(C.wheelAxis)}, for the driver ${pt(ax)}`);
    const rim = box(N.Steer_Wheel.parts), across = (rim.hi[2] - rim.lo[2]) / 2; if (Math.abs(across - D3.wheel.R - D3.wheel.tube) > 0.008) far.push(`the rim is ${f(across)} m across for hands on ${f(D3.wheel.R + D3.wheel.tube)}`);
    check('the driver\'s hands and feet are on the wheel, the pedals and the lever', !far.length, far.join('; ') || 'all within a few millimetres');
    const eye = seated(D3.eye, s), v = (spec.views && spec.views.cockpit && spec.views.cockpit.eye) || [-0.24, 1.17, -0.37]; check('the view from the seat is where the driver\'s eyes are', dist(v, eye) < 0.06, `${pt(v)} for eyes at ${pt(eye)}`);
  }
  // the body as heights from above and half widths from the side, in 2 cm squares: what is inside must stay inside
  const top = new Map(), side = new Map(), put = (M, k, v) => { if (!(M.get(k) >= v)) M.set(k, v); }, key = (a, b) => Math.round(a / 0.02) * 1000 + Math.round(b / 0.02);
  for (const q of all) if (/^Sabre_(?!Mirror|Repeater|Wiper|WheelWells|Floor|SeamBacks|Exhaust|Fin|Spoiler)/.test(q.name) && !/_In$/.test(q.name)) for (const p of q.parts) for (let t = 0; t < p.I.length; t += 3) { const v = [0, 1, 2].map((k) => { const i = p.I[t + k] * 3; return [p.P[i], p.P[i + 1], p.P[i + 2]]; }), n = Math.min(40, 1 + Math.ceil(Math.max(dist(v[0], v[1]), dist(v[1], v[2]), dist(v[2], v[0])) / 0.013)); for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const a = i / n, b = j / n, c = 1 - a - b, P = v[0].map((_, k) => v[0][k] * a + v[1][k] * b + v[2][k] * c); put(top, key(P[0], P[2]), P[1]); put(side, key(P[0], P[1]), Math.abs(P[2])); } }
  const around = (M, a, b) => { let m = -9; for (const i of [-0.02, 0, 0.02]) for (const j of [-0.02, 0, 0.02]) { const v = M.get(key(a + i, b + j)); if (v > m) m = v; } return m; };
  { // 6. nothing of the cabin comes out through the body; the driver's head has room
    const out = {}, where = {}; for (const q of all) if (!/^(Sabre_|Wheel_|Car)/.test(q.name)) for (const p of q.parts) for (let k = 0; k < p.P.length; k += 3) { const [x, y, z] = [p.P[k], p.P[k + 1], p.P[k + 2]], t = around(top, x, z), w = around(side, x, y), e = Math.max(t > -1 ? y - t : 0, w > -1 ? Math.abs(z) - w : 0); if (e > 0.004 && e > (out[q.name] || 0)) { out[q.name] = e; where[q.name] = pt([x, y, z]); } }
    check('nothing of the cabin comes out through the body', !Object.keys(out).length, Object.entries(out).map(([k, v]) => `${k} ${f(v * 1000, 0)} mm at ${where[k]}`).join(', ') || 'measured on every point');
    // between the driver and the door there is air: nothing of the door's upper half reaches further in than two thirds of the way from the middle to its own wall
    const deep = []; for (const k of ['Door_FL', 'Door_FR']) if (N[k]) { let wall = 0, reach = 9; const P = N[k].parts.flatMap((p) => Array.from({ length: p.P.length / 3 }, (_, i) => [p.P[i * 3], p.P[i * 3 + 1], Math.abs(p.P[i * 3 + 2])])); for (const q of P) wall = Math.max(wall, q[2]); for (const q of P) if (q[1] > 0.70) reach = Math.min(reach, q[2]); deep.push([k, reach, wall]); }
    check('no loose shelf grows out of a door', deep.length === 2 && deep.every(([, r, w]) => r > 0.67 * w), deep.map(([k, r, w]) => `${k} reaches in to ${f(r, 2)} m, its wall at ${f(w, 2)}`).join(', '));
    if (L.driver) { const man = readModel(L.driver + 'driver.glb').nodes, tight = []; let room = 9; for (const q of Object.values(man)) if (/Helmet/.test(q.name)) for (const p of q.parts) for (let k = 0; k < p.P.length; k += 9) { const v = seated([p.P[k], p.P[k + 1], p.P[k + 2]], L.seat), t = around(top, v[0], v[2]); if (t > -1) room = Math.min(room, t - v[1]); } if (room < 0.02) tight.push('the helmet'); check('the driver fits under the roof', !tight.length && room < 9, `${f(room * 100, 1)} cm over the helmet`); }
  }
  { // 7. lamps that light the world from where they are, not from the last car's
    const l = L.lamps, B = (re) => box(of(re)), miss = [], near = (what, p, re, d) => { const parts = of(re).filter((q) => box([q]).mid[2] > -0.05 || !p[2]); const e = Math.min(...parts.map((q) => gap(p, box([q])))); if (!(e < d)) miss.push(`${what} is ${f(e * 100, 0)} cm from its lamp`); };
    near('the headlight', l.head.at, /HeadBeam/, 0.16); near('the red light', l.rear.at, /TailLight|BrakeLight/, 0.12); near('the turn light', l.front.at, /Indicator_R/, 0.14); near('the cabin light', l.dome.at, /DomeLight/, 0.10); const r = B(/TailLight/), h = B(/HeadBeam/); if (Math.abs(l.rear.behind - shell.lo[0]) > 0.12) miss.push(`the red light starts ${f(Math.abs(l.rear.behind - shell.lo[0]) * 100, 0)} cm from the tail`); if (!(h.mid[0] > 0 && r.mid[0] < 0)) miss.push('head and tail are the wrong way round');
    check('its lamps light the world from where they are', !miss.length, miss.join('; ') || 'head, tail, turn, cabin');
  }
  { // 8. dials that reach what the car can do, needles that turn on their own dials
    const v = spec.published && (spec.published.topSpeedKmh || 0), okD = C.dials.rpm >= spec.redline && C.dials.speed >= v * 1.02, off = [['Needle_Rpm', 'Meter_Rpm'], ['Needle_Speed', 'Meter_Speed']].map(([a, b]) => (N[b] ? dist(N[a].at, box(N[b].parts).mid) : 0)), n = N.Meter_Rpm && N.Meter_Rpm.parts[0].N, ax = n ? [n[0], n[1], n[2]] : C.dialAxis;
    check('its dials reach its red line and its top speed', okD, `${C.dials.rpm} rpm for ${spec.redline}, ${C.dials.speed} km/h for ${v || 'an unpublished top speed'}`); check('each needle turns about the middle of its dial, square to it', off.every((e) => e < 0.004) && dist(ax, C.dialAxis) < 0.01, off.map((e) => f(e * 1000, 1) + ' mm').join(', '));
  }
  const glass = ['Sabre_Glass_Windscreen', 'Sabre_Frit_Windscreen'].flatMap((k) => (N[k] ? N[k].parts : [])), sl = L.screen.slope * DEG, up = [Math.sin(sl), Math.cos(sl), 0], along = [-Math.cos(sl), Math.sin(sl), 0];
  const onGlass = (o) => { let best = null; for (const p of glass) for (let t = 0; t < p.I.length; t += 3) { const [a, b, c] = [0, 1, 2].map((k) => p.I[t + k] * 3), u = [p.P[b] - p.P[a], p.P[b + 1] - p.P[a + 1], p.P[b + 2] - p.P[a + 2]], w = [p.P[c] - p.P[a], p.P[c + 1] - p.P[a + 1], p.P[c + 2] - p.P[a + 2]], d = up.map((q) => -q), h = [d[1] * w[2] - d[2] * w[1], d[2] * w[0] - d[0] * w[2], d[0] * w[1] - d[1] * w[0]], e = u[0] * h[0] + u[1] * h[1] + u[2] * h[2]; if (Math.abs(e) < 1e-12) continue; const s = [o[0] - p.P[a], o[1] - p.P[a + 1], o[2] - p.P[a + 2]], x = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / e; if (x < -1e-6 || x > 1 + 1e-6) continue; const q = [s[1] * u[2] - s[2] * u[1], s[2] * u[0] - s[0] * u[2], s[0] * u[1] - s[1] * u[0]], y = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / e; if (y < -1e-6 || x + y > 1 + 1e-6) continue; const r = (w[0] * q[0] + w[1] * q[1] + w[2] * q[2]) / e; if (best === null || r < best) best = r; } return best; };
  { // 9. rain and wipers lie on this car's glass
    const S = L.screen, far = [['foot', S.base], ['top', S.top]].map(([k, p]) => { const t = onGlass([p[0] + along[0] * (k === 'foot' ? 0.03 : -0.03) + up[0] * 0.3, p[1] + along[1] * (k === 'foot' ? 0.03 : -0.03) + up[1] * 0.3, 0]); return [k, t === null ? 9 : Math.abs(t - 0.3)]; });
    check('the drops know where the windscreen is', far.every(([, e]) => e < 0.05), far.map(([k, e]) => `${k} ${f(e * 100, 1)} cm`).join(', '));
    const off = []; let seen = 0; for (const k of ['L', 'R']) { const q = N['Sabre_Wiper_' + k], o = q.at; let tip = null, reach = 0, w0 = 0; for (const p of q.parts) for (let i = 0; i < p.P.length; i += 3) { const d = [p.P[i] - o[0], p.P[i + 1] - o[1], p.P[i + 2] - o[2]], a = d[2], w = d[0] * along[0] + d[1] * along[1], r = Math.hypot(a, w); if (r > reach) { reach = r; tip = [a, w]; } } const a0 = Math.atan2(tip[1], tip[0]); let left = 0; const lost = [];
      for (let i = 0; i <= 12; i++) { const a = a0 + C.wipers[k] * DEG * i / 12, a_ = Math.cos(a) * (reach - 0.03), w = Math.sin(a) * (reach - 0.03), t = onGlass([o[0] + along[0] * w + up[0] * 0.25, o[1] + along[1] * w + up[1] * 0.25, o[2] + a_]); seen++; if (t === null) { left++; lost.push(Math.round(C.wipers[k] * i / 12)); } } if (left) off.push(`${k}: ${left} of 13 places, at ${lost.join(', ')} degrees`); }
    check('the wipers stay on the glass through their whole sweep', !off.length, off.join('; ') || `${seen} places, ${C.wipers.L} and ${C.wipers.R} degrees`);
  }
  { // 10. mirrors: three glasses that face the driver
    const wrong = ['L', 'R', 'C'].filter((k) => { const p = of(new RegExp(`Mirror_${k}$`))[0]; if (!p) return true; let nx = 0; for (let i = 0; i < p.N.length; i += 3) nx += p.N[i]; return !(nx < 0); }); check('three mirrors that face back', !wrong.length, wrong.join(', ') || 'left, right, inside');
  }
  { // 11. a crash: a list of its own that knows every piece outside, and what is behind the skin
    const P = D ? Object.entries(D.parts) : [], none = P.filter(([, p]) => !names.some((k) => p.nodes.test(k))).map(([k]) => k), painted = all.filter((q) => /^Sabre_(Hood|Trunk|Bumper|Door|Mirror_|Headlamp|Taillamp|Sills)/.test(q.name) && q.parts.length && !/_In$/.test(q.name)).filter((q) => !P.some(([, p]) => p.nodes.test(q.name))).map((q) => q.name), inner = D && fs.existsSync(new URL(D.inner, root)) ? Object.keys(readModel(D.inner).nodes) : [];
    check('a crash knows all its parts', !!D && !none.length && !painted.length, [none.length && `no such piece: ${none.join(', ')}`, painted.length && `not in the list: ${painted.join(', ')}`].filter(Boolean).join('; ') || `${P.length} parts`); const want = ['In_Front', 'In_Rear', 'In_Side', ...P.filter(([k]) => /^(bonnet|boot|door)/.test(k)).map(([k]) => 'In_Part_' + k)], gone = want.filter((k) => !inner.includes(k)); check('there is something behind its skin', !gone.length, gone.join(', ') || want.join(', '));
  }
  { // 12. the garage, the ghost, the sound
    check('a card for the garage: its outline, a line about it', !!(entry.side && entry.side.body && entry.line && entry.line.length < 70) || entry.id === 'sabre', entry.line); check('a ghost of its own', !!L.ghost && fs.existsSync(new URL(L.ghost, root)) && fs.statSync(new URL(L.ghost, root)).size > 5e4, L.ghost || 'none');
    const s = JSON.stringify(spec.sound || null); check('a sound of its own', s !== 'null' && !sounds[s], sounds[s] ? `the same as ${sounds[s]}` : `${spec.sound && spec.sound.cylinders.length} cylinders`); sounds[s] = entry.title;
  }
}
{ // 13. only the chosen car is loaded: no page and no code names another car's files, and cars/index.js itself names no model
  const src = ['index.html', ...fs.readdirSync(root).filter((k) => /\.js$/.test(k)), ...fs.readdirSync(new URL('ui/', root)).filter((k) => /\.js$/.test(k)).map((k) => 'ui/' + k)], hit = []; for (const k of src) { const t = fs.readFileSync(new URL(k, root), 'utf8').replace(/<!--[\s\S]*?-->|\/\*[\s\S]*?\*\/|(^|\s)\/\/.*$/gm, ''); for (const c of CARS) if (t.includes(c.file) || c.id !== 'sabre' && new RegExp(`${c.file.replace('.js', '')}\\w*\\.(glb|bin)`).test(t)) hit.push(`${k} names ${c.file}`); }
  const idx = fs.readFileSync(new URL('cars/index.js', root), 'utf8'); if (/\.glb|\.bin/.test(idx)) hit.push('cars/index.js names a model'); const ok = !hit.length; if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  only the chosen car is loaded: ${hit.join('; ') || `${src.length} files name no car's model`}`);
  // whole numbers from a car's file must keep their point in a shader (a dome box that ended in 1.0 once stopped the whole picture)
  const t = fs.readFileSync(new URL('carlamps.js', root), 'utf8'), m = /n = \((x\) => .*?);\s*\/\//.exec(t), n = m && Function('return (' + m[1])(), good = n && n(1) === '1.0' && n(-1) === '- 1.0' && n(0.5) === '0.5'; if (!good) bad++; console.log(`${good ? 'PASS' : 'FAIL'}  a whole number in a car's file still makes a sound shader: ${n ? [n(1), n(-1), n(0.5)].join(', ') : 'not found'}`);
}
process.exit(bad ? 1 : 0);
