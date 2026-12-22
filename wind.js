// The shared wind (effects only, game-map/vfx/PLAN.md item 15): a steady valley breeze with slow gusts, plus every car
// as a moving source of air: a push outward as its nose passes, a pull into its wake, then a few dying swirls over about
// two car lengths (car wake studies: the strongest flow within 1-2 car widths, oscillating 1-2 widths behind).
// Flags, leaves, litter, dust and smoke all read this one wind, so everything in the city moves together.
// Only looks: the physics never reads it. The same sum runs on the CPU (windAt) and in shaders (WIND_GLSL).
//
// Coordinates: physics style (x east, y north, z up) for windAt; the shader uniforms are three.js style (x, y up, z = -north).
import * as THREE from 'three';
import { BASE } from './trackmesh.js';      // the scene's zero height, metres above the sea

export const WIND = {
  dir: 0.9,          // rad, where the breeze blows towards (0 = east, pi/2 = north): up-valley in the afternoon
  speed: 2.2,        // m/s, a light afternoon breeze
  gust: 0.45,        // share the gusts add or take away
  gustPeriod: 9,     // s, slow gusts
  carGust: 0.32,     // the air a passing car moves, as a share of its speed, right beside it
  maxCars: 4,        // the player now; rivals later (multiplayer)
};

// every car: { x, y, z, vx, vy (m/s, world), length, width }
export function createWind() {
  return { t: 0, cars: [] };
}

export const windUniforms = {
  uWindBase: { value: new THREE.Vector4(1, 0, 0, 0) },      // xyz: steady wind (three.js style, m/s), w: time (s)
  uCarPos: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, -1e5, 0, 0)) },   // xyz: car centre, w: speed (m/s)
  uCarDir: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(1, 0, 4.5, 1.8)) },  // xy: heading (x, -north), z: length, w: width
};

function base(t) {
  const g = 1 + WIND.gust * (0.6 * Math.sin(t * 2 * Math.PI / WIND.gustPeriod) + 0.4 * Math.sin(t * 2 * Math.PI / (WIND.gustPeriod * 0.37) + 1.3));
  return WIND.speed * Math.max(0.15, g);
}

export function updateWind(w, dt, cars) {
  w.t += dt;
  w.cars = cars.slice(0, WIND.maxCars);
  const s = base(w.t);
  windUniforms.uWindBase.value.set(Math.cos(WIND.dir) * s, 0, -Math.sin(WIND.dir) * s, w.t);
  for (let i = 0; i < WIND.maxCars; i++) {
    const c = w.cars[i];
    if (!c) { windUniforms.uCarPos.value[i].set(0, -1e5, 0, 0); continue; }
    const sp = Math.hypot(c.vx, c.vy), hx = sp > 0.1 ? c.vx / sp : 1, hy = sp > 0.1 ? c.vy / sp : 0;
    windUniforms.uCarPos.value[i].set(c.x, (c.z ?? 0) - BASE, -c.y, sp);   // (Dec 22: it was sent from sea level, 1,300 m over every flag, so none ever moved for the car)
    windUniforms.uCarDir.value[i].set(hx, -hy, c.length || 4.5, c.width || 1.8);
  }
}

// one car's air at a point, relative to the car (along = metres ahead of its centre, side = metres to its left):
// returns [forward, outward, up] in m/s per 1 m/s of car speed (multiply by speed)
export function carGustShape(along, side, length, width) {
  const half = length / 2, d = Math.abs(side) - width / 2;            // distance out from the car's flank
  const lat = Math.exp(-Math.max(0, d) / (0.9 * width)) * (d < -width / 2 ? 0 : 1);   // falls off over about a car width
  let fwd = 0, out = 0, up = 0;
  if (along > half) {                         // ahead of the nose: pushed forward and out
    const k = Math.exp(-(along - half) / (0.35 * length));
    fwd = 0.6 * k; out = 0.5 * k;
  } else if (along > -half) {                 // alongside: pushed out, a little lifted
    out = 0.25; up = 0.05;
  } else {                                    // the wake: dragged along after the car, pulled in, swirling, lifted
    const b = (-half - along) / length;       // car lengths behind the tail
    const k = Math.exp(-b / 0.9);
    fwd = 0.9 * k; out = -0.35 * k * Math.cos(b * 4.2); up = 0.25 * k * (1 + Math.sin(b * 6.0)) * 0.5;
  }
  return [fwd * lat, out * lat * Math.sign(side || 1), up * lat];
}

// the wind at a point (physics coords), m/s: [east, north, up]
export function windAt(w, x, y, z = 0) {
  const s = base(w.t);
  let wx = Math.cos(WIND.dir) * s, wy = Math.sin(WIND.dir) * s, wz = 0;
  for (const c of w.cars) {
    const sp = Math.hypot(c.vx, c.vy);
    if (sp < 0.5) continue;
    const hx = c.vx / sp, hy = c.vy / sp, px = x - c.x, py = y - c.y;
    const along = px * hx + py * hy, side = -px * hy + py * hx;      // side: + to the car's left
    if (Math.abs(along) > 4 * (c.length || 4.5) || Math.abs(side) > 6 * (c.width || 1.8) || Math.abs(z - (c.z ?? z)) > 6) continue;
    const [f, o, u] = carGustShape(along, side, c.length || 4.5, c.width || 1.8);
    const k = WIND.carGust * sp;
    wx += (f * hx - o * hy) * k; wy += (f * hy + o * hx) * k; wz += u * k;
  }
  return [wx, wy, wz];
}

// GLSL: the same sum in three.js world coords. Needs the three uniforms above (add windUniforms to the material).
export const WIND_GLSL = /* glsl */`
#define WIND_CAR_GUST ${WIND.carGust.toFixed(3)}
uniform vec4 uWindBase; uniform vec4 uCarPos[ 4 ]; uniform vec4 uCarDir[ 4 ];
vec3 carGustShape( float along, float side, float len, float wid ) {
  float half_ = len * 0.5, d = abs( side ) - wid * 0.5;
  float lat = exp( - max( 0.0, d ) / ( 0.9 * wid ) ) * ( d < - wid * 0.5 ? 0.0 : 1.0 );
  float fwd = 0.0, outw = 0.0, up = 0.0;
  if ( along > half_ ) { float k = exp( - ( along - half_ ) / ( 0.35 * len ) ); fwd = 0.6 * k; outw = 0.5 * k; }
  else if ( along > - half_ ) { outw = 0.25; up = 0.05; }
  else { float b = ( - half_ - along ) / len; float k = exp( - b / 0.9 ); fwd = 0.9 * k; outw = - 0.35 * k * cos( b * 4.2 ); up = 0.25 * k * ( 1.0 + sin( b * 6.0 ) ) * 0.5; }
  return vec3( fwd, outw * sign( side + 1e-4 ), up ) * lat;
}
// wind velocity (m/s, world) at a world point
vec3 windAtW( vec3 p ) {
  vec3 w = uWindBase.xyz;
  for ( int i = 0; i < 4; i ++ ) {
    vec4 c = uCarPos[ i ], dd = uCarDir[ i ];
    if ( c.w < 0.5 ) continue;
    vec2 h = dd.xy, q = p.xz - c.xz;
    float along = dot( q, h ), side = h.y * q.x - h.x * q.y;          // side: + to the car's left
    if ( abs( along ) > 4.0 * dd.z || abs( side ) > 6.0 * dd.w || abs( p.y - c.y ) > 6.0 ) continue;
    vec3 g = carGustShape( along, side, dd.z, dd.w ) * ( WIND_CAR_GUST * c.w );
    w.xz += h * g.x + vec2( h.y, - h.x ) * g.y;                       // forward, and out to the car's left/right
    w.y += g.z;
  }
  return w;
}
`;
