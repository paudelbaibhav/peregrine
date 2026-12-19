// The browser side: draws the track and the car, reads the keys, runs physics.js on track.js, moves the camera.
// No physics lives here. The car's numbers live in cars/mx5_nd2.js.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MX5_ND2 } from './cars/mx5_nd2.js';
import { createCar, step, gearLabel, modeLabel } from './physics.js';
import { makeTrack, trackStep, placeOnGrid } from './track.js';
import { buildTrackMesh, BASE } from './trackmesh.js';

const SPEC = MX5_ND2;
const PHYSICS_DT = 1 / 240;    // physics runs 240 times a second, whatever the screen's frame rate

// ---------- renderer, sky, light ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
// layer 1 is grey shapes only: a plain light grey sky too
scene.background = new THREE.Color(0xc9ccd0);
scene.fog = new THREE.Fog(0xc9ccd0, 400, 3000);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.6;

const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 80000); // far enough for the Himalayas
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

scene.add(new THREE.HemisphereLight(0xffffff, 0x505050, 1.0));
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 80 });
scene.add(sun, sun.target);

// ---------- track v1 in grey (track.js = the shape and the physics of the ground, trackmesh.js = its grey geometry) ----------
const track = makeTrack();
const world = buildTrackMesh(track);
const greyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, side: THREE.DoubleSide });
const farMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide, fog: false });
for (const p of world.parts) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(p.col.map((g) => g * g), 3)); // shades are sRGB-ish greys
  geo.setIndex(p.idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, p.noFog ? farMat : greyMat);
  mesh.receiveShadow = !p.noFog; mesh.castShadow = p.name.startsWith('wall');
  scene.add(mesh);
}
// a wide plain floor under everything, out to the horizon
const floor = new THREE.Mesh(new THREE.PlaneGeometry(120000, 120000), new THREE.MeshStandardMaterial({ color: 0x8a8a8a, roughness: 1 }));
floor.rotation.x = -Math.PI / 2; floor.position.y = -60; scene.add(floor); // (below the deepest river bed)

// ---------- keys ----------
// Every key the game uses has its browser action blocked (Space would scroll, Shift+keys select, ...).
const GAME_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyQ', 'KeyE', 'KeyM', 'KeyF', 'ShiftLeft',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'Backspace'];
const held = new Set();
const pressedOnce = { up: false, down: false, mode: false };
addEventListener('keydown', (e) => {
  if (GAME_KEYS.includes(e.code) || (gameMode && (e.ctrlKey || e.metaKey || e.altKey))) e.preventDefault();
  if (e.repeat) return;
  held.add(e.code);
  if (e.code === 'KeyQ') pressedOnce.up = true;
  if (e.code === 'KeyE') pressedOnce.down = true;
  if (e.code === 'KeyM') pressedOnce.mode = true;
  if (e.code === 'KeyF') toggleGameMode();
});
addEventListener('keyup', (e) => held.delete(e.code));
// Tabbing away hides key releases from the page, so let go of everything: no stuck W.
const releaseAll = () => held.clear();
addEventListener('blur', releaseAll);
document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });
addEventListener('contextmenu', (e) => e.preventDefault());

// Game mode (F): fullscreen, and in Chrome and Edge the Keyboard Lock API, which lets the page catch
// keys the browser normally keeps for itself (Ctrl+W, Alt+Tab is still the computer's).
// Other browsers can't block those. Leaving: hold Esc (Chrome/Edge with the lock) or press Esc.
let gameMode = false;
async function toggleGameMode() {
  if (!document.fullscreenElement) {
    try {
      await document.documentElement.requestFullscreen();
      if (navigator.keyboard && navigator.keyboard.lock) await navigator.keyboard.lock();
    } catch (err) { console.warn('Game mode not available here:', err); }
  } else {
    await document.exitFullscreen();
  }
}
document.addEventListener('fullscreenchange', () => {
  gameMode = !!document.fullscreenElement;
  if (!gameMode && navigator.keyboard && navigator.keyboard.unlock) navigator.keyboard.unlock();
  releaseAll();
  const locked = !!(navigator.keyboard && navigator.keyboard.lock);
  document.getElementById('gamemode').textContent = gameMode
    ? (locked ? 'GAME MODE: browser keys blocked. Hold Esc to leave.' : 'GAME MODE (this browser can\'t block its own shortcuts). Esc to leave.')
    : 'F: game mode (fullscreen, browser keys blocked)';
});

function readInput() {
  const input = {
    throttle: held.has('KeyW') ? 1 : 0,
    brake: held.has('KeyS') ? 1 : 0,
    steer: (held.has('KeyA') ? 1 : 0) - (held.has('KeyD') ? 1 : 0),
    handbrake: held.has('Space'),
    clutch: held.has('ShiftLeft'),
    shiftUp: pressedOnce.up, shiftDown: pressedOnce.down, toggleMode: pressedOnce.mode,
  };
  pressedOnce.up = pressedOnce.down = pressedOnce.mode = false; // one press = one shift
  return input;
}

// ---------- the car ----------
const car = createCar(SPEC);
const trackState = placeOnGrid(track, car, 20); // 20 m behind the start/finish line
let model = null, body = null;
const wheels = {}; // FL, FR, RL, RR -> { steer, spin }

new GLTFLoader().load('./car_v3.glb', (gltf) => {
  model = gltf.scene;
  model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  body = model.getObjectByName('Car_Body');
  for (const tag of ['FL', 'FR', 'RL', 'RR']) {
    wheels[tag] = { steer: model.getObjectByName(`Wheel_${tag}_Steer`), spin: model.getObjectByName(`Wheel_${tag}_Spin`) };
  }
  scene.add(model);
  document.getElementById('loading').remove();
}, undefined, (err) => {
  document.getElementById('loading').textContent = 'Could not load car_v3.glb. Open this page through a local web server (see README.md).';
  console.error(err);
});

// The model faces +X. Physics' ground (x, y-left) maps to Three's (x, -z).
// On the track the car sits on the road surface and tilts with it (hills, banking).
const upN = new THREE.Vector3(), fwd = new THREE.Vector3(), side = new THREE.Vector3(), basis = new THREE.Matrix4(), tilt = new THREE.Quaternion();
let shakeT = 0;
function placeModel(dt) {
  if (!model) return;
  const g = trackState.ground, loc = trackState.loc;
  // the ground's slope in the world, then the surface normal and the car's heading laid on the surface
  const hx = g.slopeAlong * loc.tx - g.slopeSide * loc.ty, hy = g.slopeAlong * loc.ty + g.slopeSide * loc.tx;
  upN.set(-hx, 1, hy).normalize();
  const c = Math.cos(car.yaw), s = Math.sin(car.yaw);
  fwd.set(c, hx * c + hy * s, -s); fwd.addScaledVector(upN, -fwd.dot(upN)).normalize();
  side.crossVectors(fwd, upN);
  tilt.setFromRotationMatrix(basis.makeBasis(fwd, upN, side));
  model.quaternion.slerp(tilt, Math.min(1, dt * 12));
  // stone setts: a faint buzz through the body at speed (looks only, physics feels it as grip ripple)
  shakeT += dt;
  const buzz = trackState.surface === 'stone' ? 0.004 * Math.min(1, Math.abs(car.vx) / 20) * Math.sin(shakeT * 70) * Math.sin(shakeT * 23) : 0;
  model.position.set(car.x, car.z - BASE + buzz, -car.y);
  // Visual only: the body dips under braking and leans out in corners (weight transfer you can see).
  body.rotation.z += (car.ax * 0.004 - body.rotation.z) * Math.min(1, dt * 8);
  body.rotation.x += (car.ay * 0.004 - body.rotation.x) * Math.min(1, dt * 8);
  const roll = car.vx / SPEC.wheelRadius;                       // free-rolling wheel speed, rad/s
  const ratio = (car.gear === -1 ? -SPEC.reverse : SPEC.gears[Math.max(0, car.gear - 1)]) * SPEC.finalDrive;
  const rear = car.rearLocked ? 0 : car.wheelSpin ? car.rpm * 2 * Math.PI / 60 / ratio : roll;
  for (const tag of ['FL', 'FR', 'RL', 'RR']) {
    const w = wheels[tag];
    if (tag[0] === 'F') w.steer.rotation.y = car.steer;
    w.spin.rotation.z -= (tag[0] === 'F' ? roll : rear) * dt;
  }
}

// ---------- chase camera: lags behind the car's heading, so a slide shows the car sideways ----------
let camYaw = car.yaw;
const camPos = new THREE.Vector3(car.x - 7 * Math.cos(camYaw), car.z - BASE + 2.5, -car.y + 7 * Math.sin(camYaw));
function moveCamera(dt) {
  camYaw += (car.yaw - camYaw) * Math.min(1, dt * 3);
  const target = new THREE.Vector3(car.x, car.z - BASE, -car.y);
  const behind = new THREE.Vector3(-Math.cos(camYaw), 0, Math.sin(camYaw)).multiplyScalar(6.8);
  const want = target.clone().add(behind);
  want.y = target.y + 2.3;
  // never let the camera sink into a hill behind the car
  want.y = Math.max(want.y, world.terrain.heightAt(want.x, -want.z) - BASE + 1.0);
  camPos.lerp(want, Math.min(1, dt * 6));
  camera.position.copy(camPos);
  camera.lookAt(target.x, target.y + 0.9, target.z);
  sun.position.set(target.x + 20, target.y + 30, target.z + 10);
  sun.target.position.copy(target);
}

// ---------- readout ----------
const SURFACE_NAMES = { asphalt: 'asphalt', stone: 'stone paving', gravel: 'gravel', verge: 'off the road (loose verge)' };
const SECTION_NAMES = { city: 'City', river: 'River crossing', mountain: 'Mountain' };
const $ = (id) => document.getElementById(id);
function hud() {
  $('speed').innerHTML = `${Math.round(Math.abs(car.vx) * 3.6)}<small>km/h</small>`;
  $('gear').textContent = gearLabel(car);
  $('mode').textContent = modeLabel(car);
  $('rpmfill').style.width = `${Math.min(100, car.rpm / SPEC.redline * 100)}%`;
  $('rpmfill').style.background = car.rpm > SPEC.redline - 500 ? '#ff5a5a' : '#fff';
  $('rpmtext').textContent = `${Math.round(car.rpm / 50) * 50} rpm`;
  const flags = [];
  if (car.noteTimer > 0) flags.push(car.note);
  if (car.wheelSpin) flags.push('wheelspin');
  if (car.rearLocked) flags.push('handbrake: rear locked');
  if (car.shiftTimer > 0) flags.push('shifting');
  if (car.mode === 'clutch' && car.clutch > 0.05) flags.push(`clutch ${Math.round(car.clutch * 100)}%`);
  if (car.stalled) flags.push('STALLED');
  if (car.dscActive) flags.push('stability control');
  if (trackState.hitWall > 1) flags.push('wall');
  $('flags').textContent = flags.join(' · ');
  $('ground').textContent = `${SURFACE_NAMES[trackState.surface] || ''} · ${SECTION_NAMES[trackState.section] || ''}`;
}

// ---------- main loop ----------
let last = performance.now(), acc = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  acc += dt;
  let input = readInput();
  while (acc >= PHYSICS_DT) {
    trackStep(track, car, input, PHYSICS_DT, trackState);
    input = { ...input, shiftUp: false, shiftDown: false, toggleMode: false }; // presses count once
    acc -= PHYSICS_DT;
  }
  placeModel(dt);
  moveCamera(dt);
  hud();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// for testing from the console / a headless browser
window.__car = car;
window.__track = trackState;
