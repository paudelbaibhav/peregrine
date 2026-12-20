// Spray from the tyres in water (part of the river layer, PLAN.md section 2.3). Each tyre throws up as much water as
// it pushes out of its way (tyre width x depth x speed, m^3/s), so there is a little at a crawl and a sheet of spray
// at racing speed. The drops fly from the tyre, fall under gravity and are gone when they land.
// Only looks: the physics never reads this.
import * as THREE from 'three';
import { waterAt } from './track.js';
import { BASE } from './trackmesh.js';

export const SPRAY = { max: 1600, perCubicMetre: 9000, life: 0.9, size: 0.09, rearShare: 0.5 };

function dropTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d'), r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.5, 'rgba(255,255,255,0.5)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 32, 32);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createSpray(scene) {
  const S = SPRAY, pos = new Float32Array(S.max * 3), col = new Float32Array(S.max * 3);
  const vel = new Float32Array(S.max * 3), age = new Float32Array(S.max).fill(1e9), floor = new Float32Array(S.max);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({ size: S.size, map: dropTexture(), vertexColors: true, transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  const points = new THREE.Points(geo, mat);
  points.name = 'water-spray'; points.frustumCulled = false; points.renderOrder = 3;
  scene.add(points);
  let next = 0, owed = [0, 0, 0, 0];
  const tyres = (car) => { const a = car.a, b = car.b, t = car.spec.track / 2; return [[a, t], [a, -t], [-b, t], [-b, -t]]; };
  function update(track, car, state, dt) {
    // move and fade what is already flying
    for (let k = 0; k < S.max; k++) {
      if (age[k] > S.life) continue;
      age[k] += dt;
      vel[k * 3 + 1] -= 9.81 * dt;
      pos[k * 3] += vel[k * 3] * dt; pos[k * 3 + 1] += vel[k * 3 + 1] * dt; pos[k * 3 + 2] += vel[k * 3 + 2] * dt;
      const f = age[k] > S.life || pos[k * 3 + 1] < floor[k] ? 0 : 0.32 * (1 - age[k] / S.life);
      if (f === 0) age[k] = 1e9;
      col[k * 3] = col[k * 3 + 1] = col[k * 3 + 2] = f;
    }
    // new drops from each tyre in water
    const loc = state.loc, v = Math.hypot(car.vx, car.vy);
    if (loc && v > 0.5) {
      const c = Math.cos(car.yaw), s = Math.sin(car.yaw), vwx = car.vx * c - car.vy * s, vwy = car.vx * s + car.vy * c;
      tyres(car).forEach(([fx, fy], w) => {
        const dx = fx * c - fy * s, dy = fx * s + fy * c;
        const h = waterAt(track, loc, dx * loc.tx + dy * loc.ty);
        if (!(h > 0.0008)) { owed[w] = 0; return; }
        owed[w] += car.spec.tyreWidth * h * v * (w < 2 ? 1 : S.rearShare) * S.perCubicMetre * dt;
        const side = Math.sign(fy);
        while (owed[w] >= 1) {
          owed[w] -= 1;
          const k = next; next = (next + 1) % S.max;
          const out = (0.1 + 0.25 * Math.random()) * v * side, up = 0.8 + (0.12 + 0.2 * Math.random()) * v, back = -(0.15 + 0.25 * Math.random()) * v;
          // physics' ground (x, y-left) -> Three (x, -z); car frame: forward (c, s), left (-s, c)
          const wx = car.x + dx, wy = car.y + dy, z = car.z - BASE;
          pos[k * 3] = wx; pos[k * 3 + 1] = z + 0.05; pos[k * 3 + 2] = -wy;
          const ex = vwx * 0.6 + back * c - out * s, ey = vwy * 0.6 + back * s + out * c;
          vel[k * 3] = ex; vel[k * 3 + 1] = up; vel[k * 3 + 2] = -ey;
          floor[k] = z - 0.02; age[k] = Math.random() * 0.1;
        }
      });
    }
    geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
  }
  return { points, update };
}
