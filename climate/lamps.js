// The street lamps after dark (Dec 29). There are 949 of them along the road; three.js would want each as a light of its own and work every one out for every pixel. Here a spot asks only
// for the two that stand nearest, and what those are stands in a small corner of the air's own picture (sky.js AIR_TEX: no material gets another picture by it): 128 x 128 cells of 8 m round
// the camera, two points each. From there on it is a real light: it falls off with distance, comes at the angle it comes at, shines on wet blacktop as a long streak, and a house stands in its way.
import * as THREE from 'three';
import { hazeUniforms } from '../light.js';
import { AIR_H, CLIMATE } from '../sky.js';
import { S as SCENE } from '../scenery.js';

export const LAMP = { cell: 8, n: 128, power: 520, white: [1.0, 0.93, 0.82], warm: [1.0, 0.62, 0.27], warmShare: 0.16, dead: 0.055 };
const U = { pgLampAt: { value: new THREE.Vector4(0, 0, 0, 0) } };      // the west and north edge of the cells (scene x, z), how strong the lamps burn
const LITE = SCENE.light.kind === 'lite', f1 = (x) => Number(x).toFixed(3), rgb = (c) => `vec3( ${c.map(f1).join(', ')} )`;

export function installLamps() {
  if (!CLIMATE) return; Object.assign(hazeUniforms, U); const C = THREE.ShaderChunk, n = LAMP.n;
  C.fog_pars_fragment = C.fog_pars_fragment.replace(/#endif\s*$/, `
  uniform vec4 pgLampAt;
#endif`);
  // after the sun: the two lamps, each through the same surface as the sun's own light
  const at = '#if defined( RE_IndirectDiffuse )'; if (!C.lights_fragment_begin.includes(at)) throw new Error('lamps: three.js lights chunk changed');
  C.lights_fragment_begin = C.lights_fragment_begin.replace(at, `
#if defined( USE_FOG ) && defined( RE_Direct ) && ! defined( PG_NO_LAMPS )
  if ( pgLampAt.z > 0.001 ) {
    ivec2 pgC = ivec2( floor( ( vHazeWorld.xz - pgLampAt.xy ) / ${f1(LAMP.cell)} ) );
    if ( pgC.x >= 0 && pgC.y >= 0 && pgC.x < ${n} && pgC.y < ${n} ) {
      vec4 pgA = texelFetch( airTex, pgC + ivec2( 0, 576 ), 0 ), pgB = texelFetch( airTex, pgC + ivec2( ${n}, 576 ), 0 );
      vec2 pgO = pgLampAt.xy + ( vec2( pgC ) + 0.5 ) * ${f1(LAMP.cell)};
      for ( int k = 0; k < 2; k ++ ) {
        vec3 q = k == 0 ? vec3( pgA.xy, pgB.xy ).xzy : vec3( pgA.zw, pgB.zw ).xzy; float kind = k == 0 ? pgB.y : pgB.w; if ( kind <= 0.0 ) continue;
        bool warm = kind > 20.0; float power = warm ? kind - 20.0 : kind;
        vec3 L = vec3( pgO.x + q.x, q.y, pgO.y + q.z ) - vHazeWorld; float d2 = dot( L, L ), d = sqrt( d2 ), c = L.y / d, reach = power > 4.0 ? 80.0 : 46.0, w = 1.0 - pow( d / reach, 4.0 ); if ( w <= 0.0 || c < 0.06 ) continue;
        float lit = power * ${f1(LAMP.power)} * smoothstep( 0.06, 0.34, c ) * ( 1.45 - 0.75 * c ) * w * w / max( d2, 4.0 );
        #ifdef WL_DECL
        { float s = 1.0; for ( int i = 0; i < ${LITE ? 1 : 3}; i ++ ) { vec3 p = vHazeWorld + L * ( ${LITE ? '0.35' : '0.22 + 0.24 * float( i )'} ); s *= smoothstep( 1.2, - 0.6, wlH( p.xz ) - p.y ); } lit *= s; }
        #endif
        if ( lit < 1e-4 ) continue;
        directLight.color = ( warm ? ${rgb(LAMP.warm)} : ${rgb(LAMP.white)} ) * lit * pgLampAt.z; directLight.direction = normalize( ( viewMatrix * vec4( L, 0.0 ) ).xyz ); directLight.visible = true;
        RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
      }
    }
  }
#endif
` + at);
}

// list: six numbers for each lamp (province/street.js allLamps). Keeps the cells round the camera; `heads` are those near enough to be seen burning
export function createLamps({ air, BASE }) {
  const n = LAMP.n, C = LAMP.cell, data = new Float32Array(n * 2 * n * 4), tex = new THREE.DataTexture(data, n * 2, n, THREE.RGBAFormat, THREE.FloatType); tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true; air.airUniforms.tLamps.value = tex;
  let all = [], at = [NaN, NaN], on = 0; const best = new Float32Array(n * n * 2), near = [];
  function put(list) { all = []; for (let k = 0; k < list.length; k += 6) { const h = list[k + 5], mast = list[k + 4] > 4; if (!mast && h < LAMP.dead) continue; const warm = !mast && (h * 7.13) % 1 < LAMP.warmShare; const one = list[k + 4] < 1.5 ? 2.18 : 0; all.push({ lx: list[k] + Math.cos(list[k + 3]) * one, ly: list[k + 1] + Math.sin(list[k + 3]) * one, x: list[k], y: list[k + 1], z: list[k + 2] - BASE, a: list[k + 3], heads: list[k + 4], warm, power: mast ? 5.2 : list[k + 4] > 1 ? 1 : 0.62, reach: mast ? 80 : 46, late: 0.5 * ((h * 3.7) % 1) }); } at = [NaN, NaN]; }
  function build(cx, cy) {      // cx, cy: the middle, m east and north. The scene's z runs south
    at = [cx, cy]; const x0 = cx - n * C / 2, z0 = -cy - n * C / 2; data.fill(0); best.fill(0); near.length = 0;
    for (const l of all) { const lx = l.lx - x0, lz = -l.ly - z0, r = l.reach + C; if (lx < -r || lz < -r || lx > n * C + r || lz > n * C + r) continue; near.push(l); const kind = l.power + (l.warm ? 20 : 0);
      for (let j = Math.max(0, Math.floor((lz - r) / C)); j <= Math.min(n - 1, Math.floor((lz + r) / C)); j++) for (let i = Math.max(0, Math.floor((lx - r) / C)); i <= Math.min(n - 1, Math.floor((lx + r) / C)); i++) { const dx = lx - (i + 0.5) * C, dz = lz - (j + 0.5) * C, d2 = dx * dx + dz * dz; if (d2 > r * r) continue; const g = l.power / (d2 + 60), b = (j * n + i) * 2, p = (j * 2 * n + i) * 4, q = p + n * 4; let s;
        if (g > best[b]) { best[b + 1] = best[b]; data[p + 2] = data[p]; data[p + 3] = data[p + 1]; data[q + 2] = data[q]; data[q + 3] = data[q + 1]; s = 0; best[b] = g; } else if (g > best[b + 1]) { s = 2; best[b + 1] = g; } else continue; data[p + s] = dx; data[p + s + 1] = dz; data[q + s] = l.z; data[q + s + 1] = kind; } }
    tex.needsUpdate = true; U.pgLampAt.value.x = x0; U.pgLampAt.value.y = z0; air.paint();
  }
  return { put, near, get on() { return on; }, count: () => all.length,
    // every frame: burning k (0 to 1), the camera at x, y
    step(k, x, y) { on = k; U.pgLampAt.value.z = all.length ? k : 0; if (all.length && (k > 0 || at[0] !== at[0]) && !(Math.abs(x - at[0]) < 80 && Math.abs(y - at[1]) < 80)) build(Math.round(x / 64) * 64, Math.round(y / 64) * 64); } };
}
