// Draws what carlive.js works out: turns the parts of the car, lights its lamps, paints its two screens and fills its three
// mirrors with the road behind. Costs nothing it need not: the screens are painted a few times a second and only in first
// person, and one mirror is drawn a frame, in turns, and only when the driver's eye can see it.
import * as THREE from 'three';
import { PARTS, MIRRORS, createCabin, stepCabin, needleAngle } from './carlive.js';
import { SEAT } from './driverseat.js';

const DEG = Math.PI / 180;
// light the cabin gets of the sky's: the roof and the doors keep most of it out (the car's sky light is taken above the roof)
const INSIDE = { Sabre_Leather: 0.95, Sabre_CabinPlastic: 0.8, Sabre_Suede: 0.95, Sabre_Headliner: 0.8, Sabre_Carpet: 0.45, Sabre_Stitch: 1, Sabre_GearCap: 0.9, Driver: SEAT.sky };
const BOUNCE = new THREE.Color(1.12, 1.01, 0.87);     // light inside has been round the seats and the lining, so it is not the sky's blue any more
const LAMP = { Sabre_BrakeLight: 'brake', Sabre_ReverseLight: 'reverse', Sabre_TailLight: 'tail', Sabre_Indicator_L: 'left', Sabre_Indicator_R: 'right', Sabre_DRL: 'drl', Sabre_HeadBeam: 'head' };
export const GLOW = { brake: 7, reverse: 6, tail: 2.6, left: 6, right: 6, drl: 5, head: 9, dial: 1.1, needle: 2.4, screen: 1.0, off: 0.012 };

export function createCarView({ car, spec, track, light, reflections, params, camera = null }) {
  const cabin = createCabin(), nodes = {}, lampMats = {}, glass = {}, screens = {}, dials = [], needles = [];
  const axisW = new THREE.Vector3(...PARTS.wheelAxis), axisD = new THREE.Vector3(...PARTS.dialAxis);
  // a driver in the seat moves the lever and the clutch, so hand and lever never come apart: set hands.lever
  // = { fore (-1..1), lane (-1..2) } and hands.clutch (0..1) each frame, or leave them null
  // (driverseat.js: move() reads this frame's cabin and sets them; pull: the handbrake; mirror(): how the mirrors see the driver)
  const hands = { lever: null, clutch: null, pull: null, move: null, mirror: null };
  // too small to see from outside: drawn only from the seat
  const SMALL = /^Sabre_(Stitch|Dial\w*|Needle|GearCap|Screen\w+)$/, small = [];
  let body = null, turn = 0, seen = [], live = false, lastMeters = '', sinceMap = 9, sinceMeters = 9;

  function attach(model) {
    body = model.getObjectByName('Car_Body');
    for (const n of ['Steer_Wheel', 'Gear_Lever', 'Gear_Boot', 'Handbrake', 'Pedal_Clutch', 'Pedal_Brake', 'Pedal_Throttle', 'Needle_Rpm', 'Needle_Speed']) nodes[n] = model.getObjectByName(n) || null;
    const done = new Set();
    model.traverse((o) => {
      if (!o.isMesh) return; const m = o.material, name = m.name || '';
      const mir = /^Sabre_Mirror_([LRC])$/.exec(name); if (mir) { mirror(mir[1], o); return; }
      if (SMALL.test(name)) { small.push(o); o.castShadow = false; }
      if (done.has(m)) return; done.add(m);
      if (LAMP[name]) { (lampMats[LAMP[name]] ??= []).push(m); }
      else if (/^Sabre_Dial/.test(name)) dials.push(m); else if (name === 'Sabre_Needle') needles.push(m);
      else if (name === 'Sabre_ScreenMeters') screens.meters = screen(m, 336, 352); else if (name === 'Sabre_ScreenCentre') screens.centre = screen(m, 480, 660);
      if (INSIDE[name]) { m.envMapIntensity = INSIDE[name]; m.color.multiply(BOUNCE); }
    });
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
  function drawMirrors(camera, on, now = true) {
    for (const g of Object.values(glass)) { const want = on && g.fresh ? g.pic : g.still; if (g.mesh.material !== want) g.mesh.material = want; if (!on) g.fresh = false; }
    if (!on || !now || !body || !reflections) return;
    fr.setFromProjectionMatrix(M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    seen = Object.keys(glass).filter((k) => { const g = glass[k]; box.center.copy(g.at).applyMatrix4(g.mesh.matrixWorld); box.radius = 0.09; return fr.intersectsSphere(box); });
    if (!seen.length) return;
    const g = glass[seen[turn++ % seen.length]], e = g.mesh.matrixWorld;
    P.copy(g.at).applyMatrix4(e); T.copy(g.look).transformDirection(e).add(P); UP.set(0, 1, 0).transformDirection(e);
    g.cam.position.copy(P); g.cam.updateMatrix(); g.cam.up.copy(UP); g.cam.lookAt(T);      // (lookAt looks from the place in its matrix: without this, from where the car was when this mirror was last drawn)
    g.cam.updateMatrix(); g.cam.updateMatrixWorld(true);
    for (const k in glass) glass[k].mesh.visible = false;
    if (hands.mirror) hands.mirror(true); reflections.behind(g.cam, g.rt); if (hands.mirror) hands.mirror(false);
    for (const k in glass) glass[k].mesh.visible = true;
    g.fresh = true;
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
    fuel(g) { g.strokeRect(-9, -11, 13, 22); g.fillRect(-6, -8, 7, 6); g.beginPath(); g.moveTo(4, -2); g.lineTo(9, -2); g.lineTo(9, 7); g.lineTo(13, 7); g.lineTo(13, -6); g.lineTo(8, -10); g.stroke(); },
  };
  const COLOR = { handbrake: '#ff2a22', battery: '#ff2a22', oil: '#ff2a22', belt: '#ff2a22', engine: '#ffae22', dsc: '#ffae22', fuel: '#ffae22' };
  function paintMeters() {
    const s = screens.meters; if (!s) return; const { g } = s, W = s.c.width, H = s.c.height, w = cabin.warn, sp = Math.round(cabin.speed), slip = w.slip && (cabin.t * 5) % 1 < 0.5;
    const key = [sp, car.gear, Math.round(cabin.fuel * 4), Math.round(cabin.engine), w.turn, slip, Math.floor(cabin.odo * 10), car.mode, ...Object.values(w)].join(); if (key === lastMeters) return; lastMeters = key;
    g.fillStyle = '#07080a'; g.fillRect(0, 0, W, H);
    for (const [x, d] of [[34, -1], [W - 34, 1]]) { g.fillStyle = w.turn ? '#2be36a' : '#15211a'; g.beginPath(); g.moveTo(x + 16 * d, 28); g.lineTo(x, 12); g.lineTo(x, 21); g.lineTo(x - 14 * d, 21); g.lineTo(x - 14 * d, 35); g.lineTo(x, 35); g.lineTo(x, 44); g.fill(); }
    text(g, car.mode === 'auto' ? 'AUTO' : car.mode === 'clutch' ? 'CLUTCH' : 'SPORT', W / 2, 30, 22, '#8d939c');
    text(g, label(car.gear), W / 2, 122, 148, '#ffffff', 'center', 700);
    text(g, String(sp), W / 2 + 6, 224, 54, '#ffffff', 'right'); text(g, 'km/h', W / 2 + 16, 232, 24, '#9aa0a8', 'left');
    const on = ['handbrake', 'belt', 'battery', 'oil', 'engine', 'dsc', 'fuel'];
    on.forEach((k, i) => { const lit = k === 'dsc' ? w.dsc || slip : w[k]; g.save(); g.translate(30 + i * 46, 276); g.lineWidth = 2.6; g.strokeStyle = g.fillStyle = lit ? COLOR[k] : '#1b1d21'; SIGN[k](g); g.restore(); });
    text(g, 'F', 18, 318, 20, '#9aa0a8'); bar(g, 34, 312, 112, 12, cabin.fuel / PARTS.tank, w.fuel ? '#ffae22' : '#e9ecef'); text(g, 'H', W - 18, 318, 20, '#9aa0a8'); bar(g, W - 146, 312, 112, 12, Math.max(0, (cabin.engine - 40) / 80), w.heat ? '#ff2a22' : '#e9ecef');
    text(g, `${cabin.odo.toFixed(1)} km`, W / 2, 340, 17, '#7f858d'); s.t.needsUpdate = true;
  }
  let road = null;
  function paintCentre() {
    const s = screens.centre; if (!s) return; const { g } = s, W = s.c.width, H = s.c.height;
    if (!road) { road = new Path2D(); track.points.forEach((p, i) => { if (i % 3 === 0) i ? road.lineTo(p.x, -p.y) : road.moveTo(p.x, -p.y); }); road.closePath(); }
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#0a0c10'; g.fillRect(0, 0, W, H);
    // the map: the way ahead is up
    g.save(); g.beginPath(); g.rect(0, 54, W, 376); g.clip(); g.fillStyle = '#10151b'; g.fillRect(0, 54, W, 376); g.translate(W / 2, 330); g.scale(0.85, 0.85); g.rotate(car.yaw - Math.PI / 2); g.translate(-car.x, car.y);
    g.lineJoin = 'round'; g.lineWidth = 17; g.strokeStyle = '#2b3642'; g.stroke(road); g.lineWidth = 10; g.strokeStyle = '#7fb4ff'; g.stroke(road); g.restore();
    g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(W / 2, 312); g.lineTo(W / 2 + 14, 348); g.lineTo(W / 2, 340); g.lineTo(W / 2 - 14, 348); g.fill();
    const now = new Date(); text(g, `${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}`, 24, 28, 30, '#ffffff', 'left'); text(g, `${cabin.outside}°C`, W - 24, 28, 26, '#c9ced5', 'right'); text(g, 'SABRE', W / 2, 28, 24, '#8d939c');
    // trip and engine
    const box = (x, w, a, b) => { g.fillStyle = '#151a20'; g.fillRect(x, 444, w, 88); text(g, a, x + w / 2, 478, 34, '#ffffff'); text(g, b, x + w / 2, 512, 18, '#8d939c'); };
    box(14, 144, cabin.trip.toFixed(1), 'km trip'); box(168, 144, String(Math.round(cabin.fuel)), 'litres left'); box(322, 144, String(Math.round(cabin.engine)), '°C engine');
    // the climate row
    g.fillStyle = '#12161b'; g.fillRect(0, 546, W, 114); for (const x of [78, W - 78]) { text(g, '21.0', x, 604, 40, '#ffffff'); text(g, '−', x - 60, 604, 34, '#5aa7ff'); text(g, '+', x + 60, 604, 34, '#ff6a5a'); }
    g.strokeStyle = '#c9ced5'; g.lineWidth = 3; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(W / 2, 604, 7 + i * 8, -0.6, 0.9); g.stroke(); g.beginPath(); g.arc(W / 2, 604, 7 + i * 8, 2.5, 4.05); g.stroke(); } s.t.needsUpdate = true;
  }

  // ------------------------------------------------------------------ once a frame
  const night = () => light && light.state && light.state.dir[1] < 0.12;
  function update(dt, { input, steer, crashed, inside }) {
    if (!body) return;
    stepCabin(cabin, car, spec, input || {}, { steer, crashed, night: night() }, dt); live = inside;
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
    for (const k in lampMats) for (const m of lampMats[k]) m.emissiveIntensity = GLOW.off + (GLOW[k] - GLOW.off) * cabin.lamps[k];
    for (const m of dials) m.emissiveIntensity = GLOW.dial; for (const m of needles) m.emissiveIntensity = GLOW.needle;
    for (const o of small) o.visible = inside; for (const k of ['Pedal_Clutch', 'Pedal_Brake', 'Pedal_Throttle']) if (N[k]) N[k].visible = inside;
    if (!inside) return;
    sinceMeters += dt; sinceMap += dt; if (sinceMeters > 0.07) { sinceMeters = 0; paintMeters(); } if (sinceMap > 0.2) { sinceMap = 0; paintCentre(); }
  }
  return { attach, update, drawMirrors, hands, cabin, nodes, glass, get inside() { return live; } };
}
