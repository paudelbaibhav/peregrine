// Draws what carlive.js works out: turns the parts of the car, lights its lamps, paints its two screens and fills its three
// mirrors with the road behind. Costs nothing it need not: the screens are painted a few times a second and only in first
// person, and one mirror is drawn a frame, in turns, and only when the driver's eye can see it.
import * as THREE from 'three';
import { CAR } from './car.js';
import { placeLamps } from './carlamps.js';
import { PARTS, MIRRORS, createCabin, stepCabin, needleAngle } from './carlive.js';
import { SEAT } from './driverseat.js';

const DEG = Math.PI / 180;
// light the cabin gets of the sky's: the roof and the doors keep most of it out (the car's sky light is taken above the roof)
const INSIDE = { Sabre_Leather: 1.9, Sabre_CabinPlastic: 1.7, Sabre_Suede: 2.0, Sabre_SuedeDark: 2.1, Sabre_Carbon: 1.7, Sabre_Headliner: 1.35, Sabre_Carpet: 1.3, Sabre_Stitch: 1.7, Sabre_GearCap: 1.4, Driver: SEAT.sky * 1.7 };
const BOUNCE = new THREE.Color(1.16, 1.01, 0.82);     // light inside has been round the seats and the lining, so it is not the sky's blue any more
const LAMP = { Sabre_BrakeLight: 'brake', Sabre_ReverseLight: 'reverse', Sabre_TailLight: 'tail', Sabre_Indicator_L: 'left', Sabre_Indicator_R: 'right', Sabre_DRL: 'drl', Sabre_HeadBeam: 'head', Sabre_FogBeam: 'fog', Sabre_DomeLight: 'dome', Sabre_HazardLight: 'sign' };
export const GLOW = { brake: 7, reverse: 6, tail: 2.6, left: 6, right: 6, drl: 5, head: 9, high: 26, fog: 7, dome: 5, sign: 3, dial: 1.1, needle: 2.4, screen: 1.0, off: 0.012 };

// parked: only to be looked at from outside (the garage's guest): its wipers never move, so the glass is not felt out
export function createCarView({ car, spec, track, light, reflections, params, camera = null, parked = false }) {
  const cabin = createCabin(), nodes = {}, lampMats = {}, glass = {}, screens = {}, dials = [], needles = [];
  const axisW = new THREE.Vector3(...PARTS.wheelAxis), axisD = new THREE.Vector3(...PARTS.dialAxis);
  // a driver in the seat moves the lever and the clutch, so hand and lever never come apart: set hands.lever
  // = { fore (-1..1), lane (-1..2) } and hands.clutch (0..1) each frame, or leave them null
  // (driverseat.js: move() reads this frame's cabin and sets them; pull: the handbrake; mirror(): how the mirrors see the driver)
  const hands = { lever: null, clutch: null, pull: null, move: null, mirror: null };
  // too small to see from outside: drawn only from the seat
  const SMALL = /^Sabre_(Stitch|Dial\w*|Needle|GearCap|HazardLight|DomeLight|Screen\w+)$/, small = [];
  let root = null, body = null, turn = 1, seen = [], live = false, lastMeters = '', sinceMap = 9, sinceMeters = 9;

  function attach(model) {
    root = model; body = model.getObjectByName('Car_Body');
    for (const n of ['Steer_Wheel', 'Gear_Lever', 'Gear_Boot', 'Handbrake', 'Pedal_Clutch', 'Pedal_Brake', 'Pedal_Throttle', 'Needle_Rpm', 'Needle_Speed', 'Needle_Temp', 'Needle_Fuel', 'Horn_Pad', 'Stalk_L', 'Stalk_R', 'Button_Hazard', 'Button_Dome', 'Button_Window', 'Sabre_Glass_Front_L', 'Sabre_Glass_Front_R']) nodes[n] = model.getObjectByName(n) || null;
    for (const n of ['Horn_Pad', 'Button_Hazard', 'Button_Dome', 'Sabre_Glass_Front_L', 'Sabre_Glass_Front_R']) if (nodes[n]) nodes[n].userData.home = nodes[n].position.clone();
    if (!parked) feelGlass(model); const done = new Set();
    model.traverse((o) => {
      if (!o.isMesh) return; const m = o.material, name = m.name || '';
      const mir = /^Sabre_Mirror_([LRC])$/.exec(name); if (mir) { mirror(mir[1], o); return; }
      if (SMALL.test(name)) { small.push(o); o.castShadow = false; }
      if (done.has(m)) return; done.add(m);
      if (LAMP[name]) { (lampMats[LAMP[name]] ??= []).push(m); }
      else if (/^Sabre_Dial/.test(name)) dials.push(m); else if (name === 'Sabre_Needle') needles.push(m);
      else if (name === 'Sabre_ScreenMeters') screens.meters = screen(m, 336, 352); else if (name === 'Sabre_ScreenCentre') { screens.centre = screen(m, 480, 660); backCamera(o); }
      if (INSIDE[name]) { m.envMapIntensity = INSIDE[name]; m.color.multiply(BOUNCE); }
    });
  }

  // ------------------------------------------------------------------ the wipers
  // The glass is curved, so a stiff blade would lift off it or cut into it as it turns. Once, the glass is felt out with rays, as a
  // height over a flat plane through the pivot; then every point of arm and blade keeps its own distance along the blade, beside it and
  // over the glass, at every angle.
  const wipers = [];
  function feelGlass(model) {
    model.updateMatrixWorld(true); const panes = ['Sabre_Glass_Windscreen', 'Sabre_Frit_Windscreen'].map((n) => model.getObjectByName(n)).filter(Boolean), toCar = model.matrixWorld.clone().invert(), ray = new THREE.Raycaster(); if (!panes.length) return;
    const probes = []; for (const p of panes) p.traverse((o) => { if (o.isMesh) { const m = new THREE.Mesh(o.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); m.matrixWorld.multiplyMatrices(toCar, o.matrixWorld); m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; probes.push(m); } });
    for (const k of ['L', 'R']) {
      const node = model.getObjectByName('Sabre_Wiper_' + k); let mesh = null; if (node) node.traverse((o) => { if (o.isMesh) mesh = o; }); if (!mesh) continue;
      const sl = CAR.look.screen.slope * DEG, n = new THREE.Vector3(Math.sin(sl), Math.cos(sl), 0), er = new THREE.Vector3(0, 0, 1), ew = new THREE.Vector3().crossVectors(er, n); if (ew.y < 0) ew.negate();      // along the parked blade (to the car's right), and up the glass
      const o0 = new THREE.Vector3().setFromMatrixPosition(node.matrixWorld).applyMatrix4(toCar), NU = 27, NW = 17, at = (i, j) => [-0.72 + i * 0.056, -0.06 + j * 0.05], H = new Float32Array(NU * NW).fill(NaN), q = new THREE.Vector3();
      for (let i = 0; i < NU; i++) for (let j = 0; j < NW; j++) { const [u, w] = at(i, j); q.copy(o0).addScaledVector(er, u).addScaledVector(ew, w).addScaledVector(n, 0.3); ray.set(q, n.clone().negate()); ray.far = 0.6; const hit = ray.intersectObjects(probes, false)[0]; if (hit) H[j * NU + i] = 0.3 - hit.distance; }
      for (let pass = 0; pass < NU + NW; pass++) { let left = 0; const N = H.slice(); for (let i = 0; i < NU; i++) for (let j = 0; j < NW; j++) if (Number.isNaN(H[j * NU + i])) { let a = 0, c = 0; for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const v = H[(j + y) * NU + i + x]; if (i + x >= 0 && i + x < NU && j + y >= 0 && j + y < NW && !Number.isNaN(v)) { a += v; c++; } } if (c) N[j * NU + i] = a / c; else left++; } H.set(N); if (!left) break; }
      const height = (u, w) => { const x = Math.max(0, Math.min(NU - 1.001, (u + 0.72) / 0.056)), y = Math.max(0, Math.min(NW - 1.001, (w + 0.06) / 0.05)), i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j; return (H[j * NU + i] * (1 - a) + H[j * NU + i + 1] * a) * (1 - b) + (H[(j + 1) * NU + i] * (1 - a) + H[(j + 1) * NU + i + 1] * a) * b; };
      const inv = mesh.matrixWorld.clone().invert().multiply(model.matrixWorld), fwd = toCar.clone().multiply(mesh.matrixWorld), g = mesh.geometry, P = g.attributes.position, N = g.attributes.normal, c = P.count, R = new Float32Array(c * 6), d = new THREE.Vector3(); let reach = 0;
      for (let i = 0; i < c; i++) { q.fromBufferAttribute(P, i).applyMatrix4(fwd).sub(o0); d.fromBufferAttribute(N, i).transformDirection(fwd); const u = q.dot(er), w = q.dot(ew); reach = Math.max(reach, u); R.set([u, w, q.dot(n) - height(u, w), d.dot(er), d.dot(ew), d.dot(n)], i * 6); }
      P.setUsage(THREE.DynamicDrawUsage); N.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false;
      wipers.push({ mesh, R, height, o0, er, ew, n, inv, reach, sweep: PARTS.wipers[k] * DEG, now: 0 });
    }
    for (const m of probes) m.material.dispose();
  }
  function layWipers() {
    for (const W of wipers) {
      const a = cabin.wipe * W.sweep; if (a === W.now) continue; const s = Math.sin(a), c = Math.cos(a), P = W.mesh.geometry.attributes.position, N = W.mesh.geometry.attributes.normal, R = W.R, q = new THREE.Vector3();
      for (let i = 0; i < P.count; i++) {
        const u = R[i * 6], w = R[i * 6 + 1], u2 = u * c - w * s, w2 = u * s + w * c;
        q.copy(W.o0).addScaledVector(W.er, u2).addScaledVector(W.ew, w2).addScaledVector(W.n, W.height(u2, w2) + R[i * 6 + 2]).applyMatrix4(W.inv); P.setXYZ(i, q.x, q.y, q.z);
        const x = R[i * 6 + 3], y = R[i * 6 + 4]; q.set(0, 0, 0).addScaledVector(W.er, x * c - y * s).addScaledVector(W.ew, x * s + y * c).addScaledVector(W.n, R[i * 6 + 5]).transformDirection(W.inv); N.setXYZ(i, q.x, q.y, q.z);
      }
      P.needsUpdate = N.needsUpdate = true; W.from = W.now; W.now = a;
    }
  }
  // the drops the blades pass go (waterdrops.js: s up the glass from its foot, u across, to the car's right); the washer throws new ones on
  const SC = CAR.look.screen, foot = new THREE.Vector3(...SC.base);
  function wipeDrops(screen, dt) {
    if (!screen) return; cabin.wet = Math.min(1, screen.drops.length / 40);
    if (cabin.washer) for (let k = 0; k < 3; k++) if (screen.drops.length < 150) screen.drops.push({ s: 0.25 + 0.6 * Math.random(), u: (Math.random() < 0.5 ? -0.28 : 0.24) + (Math.random() - 0.5) * 0.44, vol: (2 + 5 * Math.random()) * 1e-9, vs: 0, vu: 0 });
    if (cabin.wipe <= 0 || !screen.drops.length) return; const up = new THREE.Vector3(), d = new THREE.Vector3();
    for (const W of wipers) { if (W.from == null || W.from === W.now) continue; const lo = Math.min(W.from, W.now) - 0.03, hi = Math.max(W.from, W.now) + 0.03; up.copy(foot).sub(W.o0); screen.drops = screen.drops.filter((p) => { d.copy(up).addScaledVector(W.ew, p.s).addScaledVector(W.er, p.u); const u = d.dot(W.er), w = d.dot(W.ew), r = Math.hypot(u, w), a = Math.atan2(w, u); return !(r > 0.05 && r < W.reach && a > lo && a < hi); }); }
  }

  // ------------------------------------------------------------------ mirrors
  function mirror(k, mesh) {
    const w = MIRRORS[k], rt = new THREE.WebGLRenderTarget(w.size[0], w.size[1], { type: THREE.HalfFloatType, samples: 4 }); rt.texture.repeat.set(1, -1); rt.texture.offset.set(0, 1);   // (the model's pictures count from the top)
    const cam = new THREE.PerspectiveCamera(1, 1, 0.05, 2500), g = mesh.geometry; g.computeBoundingBox(); const at = g.boundingBox.getCenter(new THREE.Vector3());
    const size = g.boundingBox.getSize(new THREE.Vector3()), wide = k === 'C' ? 4.0 : Math.max(size.z, size.x) / size.y * 0.88;
    cam.aspect = wide; cam.fov = 2 * Math.atan(Math.tan(w.fov * DEG / 2) / wide) / DEG; cam.updateProjectionMatrix(); cam.matrixAutoUpdate = false;
    const pic = new THREE.MeshBasicMaterial({ map: rt.texture, fog: false, color: 0xe6eaec }); pic.name = 'mirror-' + k; pic.userData.keepEnv = true;
    glass[k] = { mesh, cam, rt, at, look: new THREE.Vector3(...w.look), pic, still: mesh.material, fresh: false };
  }
  const P = new THREE.Vector3(), T = new THREE.Vector3(), UP = new THREE.Vector3(), M = new THREE.Matrix4(), box = new THREE.Sphere(), fr = new THREE.Frustum();
  // one mirror a frame. draw(cam, target): the scene without what a small picture cannot show (reflect.js behind)
  function drawMirrors(camera, on, now = true, all = false) {      // (all: every one of them at once, while the game loads)
    for (const g of Object.values(glass)) { const want = on && g.fresh ? g.pic : g.still; if (g.mesh.material !== want) g.mesh.material = want; if (!on) g.fresh = false; }
    const reversing = on && !!back && cabin.lamps.reverse > 0.5; if (back) { if (!reversing) back.fresh = false; back.face.visible = reversing && back.fresh; }
    if (!on || !now || !body || !reflections) return;
    fr.setFromProjectionMatrix(M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    seen = Object.keys(glass).filter((k) => { const g = glass[k]; box.center.copy(g.at).applyMatrix4(g.mesh.matrixWorld); box.radius = 0.09; return fr.intersectsSphere(box); });
    if (all) { if (back) { drawBack(); back.fresh = false; } for (const k in glass) { drawOne(glass[k]); glass[k].fresh = false; } return; }
    if (reversing && (turn % 2 === 0 || !seen.length)) { turn++; drawBack(); return; }
    if (!seen.length) return;
    drawOne(glass[seen[turn++ % seen.length]]);
  }
  function drawOne(g) {
    const e = g.mesh.matrixWorld;
    P.copy(g.at).applyMatrix4(e); T.copy(g.look).transformDirection(e).add(P); UP.set(0, 1, 0).transformDirection(e);
    g.cam.position.copy(P); g.cam.updateMatrix(); g.cam.up.copy(UP); g.cam.lookAt(T);      // (lookAt looks from the place in its matrix: without this, from where the car was when this mirror was last drawn)
    g.cam.updateMatrix(); g.cam.updateMatrixWorld(true);
    for (const k in glass) glass[k].mesh.visible = false;
    if (hands.mirror) hands.mirror(true); reflections.behind(g.cam, g.rt); if (hands.mirror) hands.mirror(false);
    for (const k in glass) glass[k].mesh.visible = true;
    g.fresh = true;
  }

  // the reversing camera: in reverse the centre screen shows the road behind, from over the bumper, turned as a mirror turns it, with the
  // lines that say how near: red half a metre, amber 1.5, green 3
  let back = null;
  function backCamera(mesh) {
    const g = mesh.geometry; g.computeBoundingBox(); const at = g.boundingBox.getCenter(new THREE.Vector3()), sz = g.boundingBox.getSize(new THREE.Vector3()), n = new THREE.Vector3().fromBufferAttribute(g.attributes.normal, 0), r = new THREE.Vector3(0, 0, 1), up = new THREE.Vector3().crossVectors(n, r); if (up.y < 0) up.negate();
    const w = sz.z * 0.98, tall = Math.hypot(sz.x, sz.y), h = tall * 0.60, W = 384, H = Math.round(384 * h / w), rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 }); rt.texture.repeat.set(-1, 1); rt.texture.offset.set(1, 0);
    const cam = new THREE.PerspectiveCamera(74, w / h, 0.05, 2500); cam.matrixAutoUpdate = false; cam.updateProjectionMatrix(); const flat = (map, color) => { const m = new THREE.MeshBasicMaterial({ map, color, fog: false }); m.name = 'mirror-back'; m.userData.keepEnv = true; return m; };
    const face = new THREE.Group(), white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true; face.matrixAutoUpdate = false; face.matrix.makeBasis(r, up, n).setPosition(at.clone().addScaledVector(up, tall * 0.115).addScaledVector(n, 0.0006)); face.add(new THREE.Mesh(new THREE.PlaneGeometry(w, h), flat(rt.texture, 0xf2f2f2))); face.visible = false;
    // where a spot on the ground d metres behind the bumper and y to the side falls on the picture
    const eye = CAR.look.back.eye, side = CAR.look.back.half, tilt = 27 * DEG, f = 1 / Math.tan(cam.fov * DEG / 2), spot = (d, y) => { const x = d, z = -eye[1], depth = x * Math.cos(tilt) - z * Math.sin(tilt), v = z * Math.cos(tilt) + x * Math.sin(tilt); return [f / cam.aspect * y / depth * w / 2, f * v / depth * h / 2]; };
    const line = (a, b, c, t) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), m = new THREE.Mesh(new THREE.PlaneGeometry(L, t), flat(white, c)); m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.0004); m.rotation.z = Math.atan2(b[1] - a[1], b[0] - a[0]); face.add(m); };
    for (const [d0, d1, c] of [[0.42, 0.8, 0xe02a1e], [0.8, 1.7, 0xf0a820], [1.7, 3.2, 0x35c862]]) { for (const y of [-side, side]) line(spot(d0, y), spot(d1, y), c, 0.0013); line(spot(d0 === 0.42 ? 0.5 : d1, -side), spot(d0 === 0.42 ? 0.5 : d1, side), c, 0.0013); }
    mesh.add(face); back = { face, cam, rt, fresh: false, at: new THREE.Vector3(eye[0], eye[1], 0), look: new THREE.Vector3(-Math.cos(tilt), -Math.sin(tilt), 0) };
  }
  function drawBack() {
    const e = body.matrixWorld; P.copy(back.at).applyMatrix4(e); T.copy(back.look).transformDirection(e).add(P); UP.set(0, 1, 0).transformDirection(e); back.cam.position.copy(P); back.cam.updateMatrix(); back.cam.up.copy(UP); back.cam.lookAt(T); back.cam.updateMatrix(); back.cam.updateMatrixWorld(true);
    reflections.behind(back.cam, back.rt); back.fresh = true;
  }

  // ------------------------------------------------------------------ screens
  function screen(m, w, h) {
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 4;
    m.emissiveMap = t; m.emissive.set(0xffffff); m.emissiveIntensity = GLOW.screen; m.needsUpdate = true; return { c, g: c.getContext('2d'), t, m };
  }
  const font = (g, px, w = 600) => { g.font = `${w} ${px}px "Barlow", "Helvetica Neue", Arial, sans-serif`; };
  const text = (g, s, x, y, px, col, al = 'center', w = 600) => { font(g, px, w); g.fillStyle = col; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(s, x, y); };
  const bar = (g, x, y, w, h, k, col) => { const n = 12; for (let i = 0; i < n; i++) { g.fillStyle = i < Math.round(k * n) ? col : '#25272c'; g.fillRect(x + i * w / n, y, w / n - 3, h); } };
  const label = (gear) => gear === -1 ? 'R' : gear === 0 ? 'N' : String(gear);
  // the little warning signs, each drawn in a 34 px box
  const SIGN = {
    handbrake(g) { g.beginPath(); g.arc(0, 0, 9.5, 0, 7); g.stroke(); g.beginPath(); g.arc(0, 0, 14, 2.3, 4); g.stroke(); g.beginPath(); g.arc(0, 0, 14, -0.86, 0.86); g.stroke(); g.fillRect(-1.6, -5.5, 3.2, 7); g.fillRect(-1.6, 3, 3.2, 3.2); },
    battery(g) { g.strokeRect(-12, -6, 24, 15); g.fillRect(-9, -11, 6, 4); g.fillRect(3, -11, 6, 4); g.fillRect(-9, 0, 6, 2.4); g.fillRect(3, 0, 6, 2.4); g.fillRect(4.8, -2, 2.4, 6.4); },
    oil(g) { g.beginPath(); g.moveTo(-13, -3); g.lineTo(-7, -1); g.lineTo(-7, 8); g.lineTo(7, 8); g.lineTo(14, -4); g.lineTo(7, -1); g.lineTo(-7, -1); g.stroke(); g.fillRect(-2, -7, 4, 6); g.beginPath(); g.arc(15, 5, 2.4, 0, 7); g.fill(); },
    engine(g) { g.beginPath(); g.moveTo(-10, -6); g.lineTo(5, -6); g.lineTo(9, -2); g.lineTo(13, -2); g.lineTo(13, 8); g.lineTo(-4, 8); g.lineTo(-10, 3); g.closePath(); g.stroke(); g.fillRect(-5, -11, 9, 2.6); g.fillRect(-1.6, -9, 2.6, 3); g.fillRect(-14, -4, 2.6, 8); },
    dsc(g) { g.beginPath(); g.arc(-4, -6, 5, 0, 7); g.stroke(); g.fillRect(-11, -2, 22, 5); g.beginPath(); g.moveTo(-8, 6); g.bezierCurveTo(-14, 10, -2, 11, -8, 15); g.moveTo(7, 6); g.bezierCurveTo(1, 10, 13, 11, 7, 15); g.stroke(); },
    belt(g) { g.beginPath(); g.arc(0, -9, 4.6, 0, 7); g.fill(); g.beginPath(); g.moveTo(-8, 13); g.lineTo(-8, 1); g.quadraticCurveTo(0, -6, 8, 1); g.lineTo(8, 13); g.moveTo(-7, 0); g.lineTo(8, 12); g.stroke(); },
    low(g) { g.beginPath(); g.arc(1, 0, 9, -1.57, 1.57); g.closePath(); g.stroke(); for (const y of [-7, 0, 7]) { g.beginPath(); g.moveTo(-3, y); g.lineTo(-13, y + 5); g.stroke(); } },
    beam(g) { g.beginPath(); g.arc(1, 0, 9, -1.57, 1.57); g.closePath(); g.stroke(); for (const y of [-7, 0, 7]) { g.beginPath(); g.moveTo(-3, y); g.lineTo(-14, y); g.stroke(); } },
    fog(g) { g.beginPath(); g.arc(2, 0, 9, -1.57, 1.57); g.closePath(); g.stroke(); for (const y of [-7, 0, 7]) { g.beginPath(); g.moveTo(-2, y); g.lineTo(-13, y + 4); g.stroke(); } g.beginPath(); g.moveTo(-8, -10); g.quadraticCurveTo(-4, -4, -8, 1); g.quadraticCurveTo(-12, 6, -8, 12); g.stroke(); },
    fuel(g) { g.strokeRect(-9, -11, 13, 22); g.fillRect(-6, -8, 7, 6); g.beginPath(); g.moveTo(4, -2); g.lineTo(9, -2); g.lineTo(9, 7); g.lineTo(13, 7); g.lineTo(13, -6); g.lineTo(8, -10); g.stroke(); },
  };
  const COLOR = { handbrake: '#ff2a22', battery: '#ff2a22', oil: '#ff2a22', belt: '#ff2a22', engine: '#ffae22', dsc: '#ffae22', fuel: '#ffae22', low: '#2be36a', fog: '#2be36a', beam: '#4a9bff' };
  // the display between the two dials, laid out as the real one: distance on top, then the gear and the speed, the warning signs below
  function paintMeters() {
    const s = screens.meters; if (!s) return; const { g } = s, W = s.c.width, H = s.c.height, w = cabin.warn, sp = Math.round(cabin.speed), slip = w.slip && (cabin.t * 5) % 1 < 0.5, range = Math.max(0, Math.round((cabin.fuel - 1) / 9.5 * 100 / 10) * 10);
    const key = [sp, car.gear, range, slip, Math.floor(cabin.odo * 10), car.mode, ...Object.values(w)].join(); if (key === lastMeters) return; lastMeters = key;
    g.fillStyle = '#07080a'; g.fillRect(0, 0, W, H);
    for (const [x, d, on] of [[34, -1, w.left], [W - 34, 1, w.right]]) { g.fillStyle = on ? '#2be36a' : '#15211a'; g.beginPath(); g.moveTo(x + 16 * d, 28); g.lineTo(x, 12); g.lineTo(x, 21); g.lineTo(x - 14 * d, 21); g.lineTo(x - 14 * d, 35); g.lineTo(x, 35); g.lineTo(x, 44); g.fill(); }
    const signs = (list, y, x0, gap) => list.forEach((k, i) => { const lit = k === 'dsc' ? w.dsc || slip : w[k]; g.save(); g.translate(x0 + i * gap, y); g.lineWidth = 2.6; g.strokeStyle = g.fillStyle = lit ? COLOR[k] : '#1b1d21'; SIGN[k](g); g.restore(); });
    signs(['low', 'beam', 'fog'], 28, W / 2 - 46, 46);
    g.fillStyle = '#2a2d33'; g.fillRect(12, 56, W - 24, 1.5); g.fillRect(12, 244, W - 24, 1.5); g.fillRect(12, 304, W - 24, 1.5);
    text(g, 'TRIP', 14, 76, 17, '#8d939c', 'left'); text(g, `${cabin.trip.toFixed(1)} km`, W - 14, 76, 21, '#dfe2e6', 'right'); text(g, 'RANGE', 14, 104, 17, '#8d939c', 'left'); text(g, `${range} km`, W - 14, 104, 21, w.fuel ? '#ffae22' : '#dfe2e6', 'right');
    text(g, label(car.gear), 78, 182, 112, '#ffffff', 'center', 700); text(g, car.mode === 'auto' ? 'AUTO' : car.mode === 'clutch' ? 'CLUTCH' : 'MANUAL', 78, 132, 15, '#8d939c');
    text(g, String(sp), W - 14, 176, 76, '#ffffff', 'right', 700); text(g, 'km/h', W - 14, 222, 20, '#9aa0a8', 'right');
    signs(['handbrake', 'belt', 'battery', 'oil', 'engine', 'dsc', 'fuel'], 274, 30, 46);
    text(g, `${Math.floor(cabin.odo)} km`, 14, 329, 20, '#9aa0a8', 'left'); text(g, `${cabin.outside}°C`, W - 14, 329, 20, '#9aa0a8', 'right'); s.t.needsUpdate = true;
  }
  let road = null;
  // the centre screen, laid out as the real one: outside air, clock and what plays along the top; the map in its light day colours, dark at
  // night; the row of pages; the climate. All of it drawn here; the map is the road the car is on
  const DAY = { land: '#e9e4da', field: '#dfe6cf', edge: '#d49a63', road: '#f6b26b', name: '#6d675d', pill: '#ffffff', ink: '#33363b', water: '#a9cbe6' }, DARK = { land: '#1a2028', field: '#1d2a26', edge: '#0f141a', road: '#7fb4ff', name: '#8d97a5', pill: '#2a313b', ink: '#e8ebef', water: '#22384c' };
  let fords = null; const pill = (g, x, y, w, h, s, C) => { g.fillStyle = C.pill; g.beginPath(); g.roundRect(x, y, w, h, h / 2); g.fill(); text(g, s, x + w / 2, y + h / 2 + 1, 17, C.ink); };
  function paintCentre() {
    const s = screens.centre; if (!s) return; const { g } = s, W = s.c.width, H = s.c.height, C = cabin.dark ? DARK : DAY;
    if (!road) { road = new Path2D(); track.points.forEach((p, i) => { if (i % 3 === 0) i ? road.lineTo(p.x, -p.y) : road.moveTo(p.x, -p.y); }); road.closePath(); fords = track.points.filter((p, i) => p.ford && i % 6 === 0); }
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#05070a'; g.fillRect(0, 0, W, H);
    // top: air, clock, a tune of ours
    const now = new Date(); text(g, 'OUTSIDE', 18, 18, 13, '#8d939c', 'left'); text(g, `${cabin.outside}°C`, 18, 44, 28, '#ffffff', 'left'); text(g, `${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}`, W / 2, 32, 40, '#ffffff', 'center', 700);
    text(g, CAR.look.badge[0], W - 18, 20, 17, '#c9ced5', 'right'); text(g, CAR.look.badge[1], W - 18, 44, 22, '#e0343c', 'right', 700);
    g.fillStyle = '#10141a'; g.fillRect(0, 66, W, 60); g.fillStyle = '#e0343c'; g.fillRect(16, 74, 44, 44); g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(32, 86); g.lineTo(48, 96); g.lineTo(32, 106); g.fill(); text(g, 'Himalaya Radio 98.2', 74, 88, 20, '#ffffff', 'left'); text(g, 'Folk songs from the hills', 74, 110, 15, '#8d939c', 'left'); text(g, '›', W - 24, 94, 34, '#8d939c');
    // the map: the way ahead is up
    const y0 = 126, y1 = 482; g.save(); g.beginPath(); g.rect(0, y0, W, y1 - y0); g.clip(); g.fillStyle = C.land; g.fillRect(0, y0, W, y1 - y0);
    g.save(); g.translate(W / 2, 384); g.scale(0.92, 0.92); g.rotate(car.yaw - Math.PI / 2); g.translate(-car.x, car.y);
    const gx = Math.floor(car.x / 120) * 120, gy = Math.floor(-car.y / 120) * 120; g.fillStyle = C.field; for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) { const a = gx + i * 120, b = gy + j * 120, k = Math.abs(Math.sin(a * 12.9898 + b * 78.233) * 43758.5453) % 1; if (k > 0.45) g.fillRect(a + k * 30, b + 14, 60 + k * 50, 84); }
    g.lineJoin = 'round'; g.lineWidth = 19; g.strokeStyle = C.edge; g.stroke(road); g.lineWidth = 13; g.strokeStyle = C.road; g.stroke(road); g.fillStyle = C.water; for (const p of fords) { g.beginPath(); g.arc(p.x, -p.y, 9, 0, 7); g.fill(); } g.restore();
    g.fillStyle = '#1f7ae0'; g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.beginPath(); g.moveTo(W / 2, 362); g.lineTo(W / 2 + 17, 404); g.lineTo(W / 2, 394); g.lineTo(W / 2 - 17, 404); g.closePath(); g.fill(); g.stroke();
    pill(g, 14, y0 + 14, 104, 34, 'Search', C); pill(g, 14, y1 - 48, 84, 34, 'Menu', C); pill(g, W - 60, y0 + 14, 46, 34, 'N', C); pill(g, W - 60, y1 - 90, 46, 34, '+', C); pill(g, W - 60, y1 - 48, 46, 34, '−', C); g.restore();
    // the row of pages, blue as the real one's: car, stop-hold, home, phone, driver
    const gr = g.createLinearGradient(0, y1, 0, y1 + 58); gr.addColorStop(0, '#16325c'); gr.addColorStop(1, '#0a1730'); g.fillStyle = gr; g.fillRect(0, y1, W, 58); g.strokeStyle = g.fillStyle = '#dfe8f5'; g.lineWidth = 2.6; const cy = y1 + 29;
    g.beginPath(); g.roundRect(28, cy - 7, 44, 14, 5); g.moveTo(38, cy - 7); g.lineTo(43, cy - 15); g.lineTo(58, cy - 15); g.lineTo(63, cy - 7); g.stroke(); for (const x of [39, 61]) { g.beginPath(); g.arc(x, cy + 8, 4.5, 0, 7); g.fill(); }
    text(g, 'AVH', 140, cy, 19, '#dfe8f5'); g.strokeRect(118, cy - 14, 44, 28); g.beginPath(); g.moveTo(W / 2 - 17, cy + 1); g.lineTo(W / 2, cy - 14); g.lineTo(W / 2 + 17, cy + 1); g.moveTo(W / 2 - 12, cy - 2); g.lineTo(W / 2 - 12, cy + 13); g.lineTo(W / 2 + 12, cy + 13); g.lineTo(W / 2 + 12, cy - 2); g.stroke();
    g.beginPath(); g.roundRect(330, cy - 15, 18, 30, 4); g.stroke(); g.beginPath(); g.arc(424, cy - 6, 7, 0, 7); g.fill(); g.beginPath(); g.arc(424, cy + 16, 14, Math.PI, 0); g.fill();
    // the climate: a temperature on each side, the fan between them, seat heaters below
    g.fillStyle = '#0c0f14'; g.fillRect(0, y1 + 58, W, H - y1 - 58); for (const x of [74, W - 74]) text(g, '21.0', x, 578, 40, '#ffffff', 'center', 700); text(g, 'A/C', W / 2, 566, 18, '#35d06a'); text(g, 'AUTO', W / 2, 590, 16, '#8d939c');
    for (let i = 0; i < 7; i++) { g.fillStyle = i < 3 ? '#5aa7ff' : '#262b33'; g.fillRect(W / 2 - 62 + i * 18, 642 - i * 3, 13, 6 + i * 3); } g.strokeStyle = '#8d939c'; g.lineWidth = 3; for (const x of [58, W - 58]) for (let k = -1; k < 2; k++) { g.beginPath(); g.moveTo(x + k * 11, 646); g.quadraticCurveTo(x + k * 11 - 7, 639, x + k * 11, 632); g.quadraticCurveTo(x + k * 11 + 7, 625, x + k * 11, 618); g.stroke(); }
    s.t.needsUpdate = true;
  }

  // ------------------------------------------------------------------ once a frame
  const stalk = { signal: 0, beam: 0, wiper: 0, washer: 0 }, k14 = (dt) => 1 - Math.exp(-14 * dt);
  const night = () => light && light.state && (light.flow ? !!light.dark : light.state.dir[1] < 0.12);
  function update(dt, { input, steer, crashed, inside, shade = 0, screen = null }) {
    if (!body) return;
    stepCabin(cabin, car, spec, input || {}, { steer, crashed, night: night(), shade }, dt); live = inside;
    if (hands.move) hands.move(cabin, dt, { car, input: input || {}, inside, camera, hands });
    const N = nodes, L = PARTS.lever; if (hands.lever) { cabin.fore = hands.lever.fore; cabin.lane = hands.lever.lane; } if (hands.clutch != null) cabin.clutch = hands.clutch; if (hands.pull != null) cabin.hand = hands.pull;
    if (N.Steer_Wheel) N.Steer_Wheel.quaternion.setFromAxisAngle(axisW, cabin.wheel);
    if (N.Gear_Lever) N.Gear_Lever.rotation.set(cabin.lane * L.across * DEG, 0, -cabin.fore * L.travel * DEG);
    if (N.Gear_Boot) N.Gear_Boot.rotation.set(cabin.lane * L.across * 0.5 * DEG, 0, -cabin.fore * L.travel * 0.5 * DEG);
    if (N.Handbrake) N.Handbrake.rotation.z = cabin.hand * PARTS.handbrake * DEG;
    if (N.Pedal_Clutch) N.Pedal_Clutch.rotation.z = cabin.clutch * PARTS.pedals.Clutch * DEG;
    if (N.Pedal_Brake) N.Pedal_Brake.rotation.z = cabin.brake * PARTS.pedals.Brake * DEG;
    if (N.Pedal_Throttle) N.Pedal_Throttle.rotation.z = -cabin.throttle * PARTS.pedals.Throttle * DEG;
    if (N.Needle_Rpm) N.Needle_Rpm.quaternion.setFromAxisAngle(axisD, needleAngle(cabin.rpm, PARTS.dials.rpm));
    if (N.Needle_Speed) N.Needle_Speed.quaternion.setFromAxisAngle(axisD, needleAngle(cabin.speed, PARTS.dials.speed));
    const small_ = PARTS.small; for (const [n, v] of [['Needle_Temp', (cabin.engine - 50) / 80], ['Needle_Fuel', cabin.fuel / PARTS.tank]]) if (N[n]) N[n].quaternion.setFromAxisAngle(axisD, needleAngle(cabin.start > 0 ? cabin.rpm / PARTS.dials.rpm : v, 1, small_));
    // the switches: the horn's pad goes in, the stalks swing, buttons dip and come back
    if (N.Horn_Pad) N.Horn_Pad.position.copy(N.Horn_Pad.userData.home).addScaledVector(axisW, -0.0035 * cabin.pressed.horn);
    if (N.Button_Hazard) N.Button_Hazard.position.copy(N.Button_Hazard.userData.home).addScaledVector(axisD, -0.0025 * (cabin.hazard ? Math.max(0.5, cabin.pressed.hazard) : cabin.pressed.hazard)); if (N.Button_Dome) N.Button_Dome.position.y = N.Button_Dome.userData.home.y + 0.002 * cabin.pressed.dome;
    if (N.Button_Window) N.Button_Window.rotation.z = (cabin.down ? -1 : 1) * 0.10 * cabin.pressed.window;
    const S = PARTS.stalks; stalk.signal += (cabin.signal * S.signal - stalk.signal) * k14(dt); stalk.beam += (cabin.beam * S.beam - stalk.beam) * k14(dt); stalk.wiper += (cabin.wiper * S.wiper - stalk.wiper) * k14(dt); stalk.washer += ((cabin.washer ? S.washer : 0) - stalk.washer) * k14(dt);
    if (N.Stalk_L) N.Stalk_L.rotation.set(stalk.signal * DEG, -stalk.beam * DEG, 0); if (N.Stalk_R) N.Stalk_R.rotation.set(stalk.wiper * DEG, -stalk.washer * DEG, 0);
    layWipers(); wipeDrops(screen, dt);
    for (const [n, side] of [['Sabre_Glass_Front_L', -1], ['Sabre_Glass_Front_R', 1]]) if (N[n]) { const h = N[n].userData.home, d = cabin.wound * PARTS.window.drop; N[n].position.set(h.x, h.y - d, h.z + side * d * 0.10); N[n].visible = cabin.wound < 0.98; }
    if (root) { root.updateWorldMatrix(true, false); placeLamps(root, cabin.lamps); }
    for (const k in lampMats) for (const m of lampMats[k]) m.emissiveIntensity = GLOW.off + (GLOW[k] - GLOW.off) * cabin.lamps[k] + (k === 'head' ? GLOW.high * cabin.lamps.high : 0);
    for (const m of dials) m.emissiveIntensity = GLOW.dial; for (const m of needles) m.emissiveIntensity = GLOW.needle;
    for (const o of small) o.visible = inside; for (const k in N) if (N[k] && /^(Pedal|Needle|Button|Stalk)_|^Handbrake$/.test(k)) N[k].visible = inside;
    if (!inside) return;
    sinceMeters += dt; sinceMap += dt; if (sinceMeters > 0.07) { sinceMeters = 0; paintMeters(); } if (sinceMap > 0.2) { sinceMap = 0; paintCentre(); }
  }
  // when another car takes its place
  function dispose() { for (const g of Object.values(glass)) { if (g.rt) g.rt.dispose(); if (g.pic) g.pic.dispose(); } for (const s of Object.values(screens)) if (s && s.t) s.t.dispose(); if (back) back.rt.dispose(); }
  return { attach, update, dispose, drawMirrors, hands, cabin, nodes, glass, get inside() { return live; } };
}
