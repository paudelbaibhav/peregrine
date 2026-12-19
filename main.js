// The browser side: draws the ground and the car, reads the keys, runs physics.js, moves the camera.
// No physics lives here. The car's numbers live in cars/mx5_nd2.js.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MX5_ND2 } from './cars/mx5_nd2.js';
import { createCar, step, gearLabel, modeLabel } from './physics.js';
import { makeRoad } from './road.js';

const SPEC = MX5_ND2;
let camYawInit = 0;          // swap this for another real car later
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
scene.background = new THREE.Color(0x9fb8cf);
scene.fog = new THREE.Fog(0x9fb8cf, 150, 900);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.6;

const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 2000);
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

scene.add(new THREE.HemisphereLight(0xdfefff, 0x4a4a40, 0.9));
const sun = new THREE.DirectionalLight(0xfff2dd, 2.4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 80 });
scene.add(sun, sun.target);

// ---------- flat test ground: dry grass, with a faint line every 10 m so speed is easy to read ----------
function groundTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#6b7a4e'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) { // speckle
    const v = Math.random() * 30 - 15; g.fillStyle = `rgb(${107 + v},${122 + v},${78 + v})`;
    g.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
  }
  g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 3; g.strokeRect(0, 0, 512, 512);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(600, 600);                 // 6000 m / 600 = one tile every 10 m
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const ground = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000),
  new THREE.MeshStandardMaterial({ map: groundTexture(), roughness: 0.95 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// ---------- the loop road (road.js): asphalt strip, white edge lines, dashed centre line ----------
const road = makeRoad();
function strip(offsetA, offsetB, height, every = 1, dash = null) {
  // a flat ribbon following the road between two sideways offsets (m, left +)
  const P = road.points, pos = [], idx = [];
  for (let i = 0; i <= P.length; i += every) {
    const p = P[i % P.length];
    const nx = -Math.sin(p.heading), ny = Math.cos(p.heading); // left of the road
    for (const o of [offsetA, offsetB]) pos.push(p.x + nx * o, height, -(p.y + ny * o));
  }
  for (let k = 0; k < pos.length / 3 / 2 - 1; k++) {
    if (dash && (k % dash[1]) >= dash[0]) continue;
    const a = k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}
function asphaltTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'); g.fillStyle = '#3b3d40'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5000; i++) { const v = 50 + Math.random() * 30; g.fillStyle = `rgb(${v},${v},${v + 2})`; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
const asphalt = new THREE.MeshStandardMaterial({ map: asphaltTexture(), roughness: 0.9, side: THREE.DoubleSide });
asphalt.map.repeat.set(1, 1);
const W = road.width / 2;
const roadMesh = new THREE.Mesh(strip(-W, W, 0.02), asphalt); roadMesh.receiveShadow = true;
// UVs from world position so the asphalt grain doesn't stretch
{ const pos = roadMesh.geometry.attributes.position, uv = []; for (let i = 0; i < pos.count; i++) uv.push(pos.getX(i) / 4, pos.getZ(i) / 4); roadMesh.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); }
const paint = new THREE.MeshStandardMaterial({ color: 0xeeeeea, roughness: 0.6, side: THREE.DoubleSide });
scene.add(roadMesh,
  new THREE.Mesh(strip(W - 0.55, W - 0.35, 0.03), paint),
  new THREE.Mesh(strip(-W + 0.35, -W + 0.55, 0.03), paint),
  new THREE.Mesh(strip(-0.08, 0.08, 0.03, 1, [2, 5]), paint));   // dashes: 4 m painted, 6 m gap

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
car.x = road.points[0].x; car.y = road.points[0].y; car.yaw = road.points[0].heading; // start on the road
camYawInit = car.yaw;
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
function placeModel(dt) {
  if (!model) return;
  model.position.set(car.x, 0, -car.y);
  model.rotation.y = car.yaw;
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
let camYaw = camYawInit;
const camPos = new THREE.Vector3(car.x - 7 * Math.cos(camYaw), 2.5, -car.y + 7 * Math.sin(camYaw));
function moveCamera(dt) {
  camYaw += (car.yaw - camYaw) * Math.min(1, dt * 3);
  const target = new THREE.Vector3(car.x, 0, -car.y);
  const behind = new THREE.Vector3(-Math.cos(camYaw), 0, Math.sin(camYaw)).multiplyScalar(6.8);
  const want = target.clone().add(behind).setY(2.3);
  camPos.lerp(want, Math.min(1, dt * 6));
  camera.position.copy(camPos);
  camera.lookAt(target.x, 0.9, target.z);
  sun.position.set(target.x + 20, 30, target.z + 10);
  sun.target.position.copy(target);
}

// ---------- readout ----------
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
  $('flags').textContent = flags.join(' · ');
}

// ---------- main loop ----------
let last = performance.now(), acc = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  acc += dt;
  let input = readInput();
  while (acc >= PHYSICS_DT) {
    step(car, input, PHYSICS_DT);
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
