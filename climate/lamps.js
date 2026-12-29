// The street lamps after dark (Dec 29). There are 949 of them along the road; three.js would want each as a light of its own and work every one out for every pixel. Here a spot asks only
// for the nearest three and takes two, and which those are stands in a small corner of the air's own picture (sky.js AIR_TEX: no material gets another picture by it): 128 x 128 cells of 8 m round
// the camera, three points each. From there on it is a real light: it falls off with distance, comes at the angle it comes at, shines on wet blacktop as a long streak, and a house stands in its way.
import * as THREE from 'three';
import { hazeUniforms } from '../light.js';
import { AIR_H, CLIMATE } from '../sky.js';
import { S as SCENE } from '../scenery.js';

export const LAMP = { cell: 8, n: 128, power: 520, glow: 720, white: [1.0, 0.93, 0.82], warm: [1.0, 0.62, 0.27], warmShare: 0.16, dead: 0.02 };
const U = { pgLampAt: { value: new THREE.Vector4(0, 0, 0, 0) } };      // the west and north edge of the cells (scene x, z), how strong the lamps burn, how many of the shops are open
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
      vec4 pgL[ 3 ]; vec3 pgG = vec3( 0.0 ); vec2 pgO = pgLampAt.xy + ( vec2( pgC ) + 0.5 ) * ${f1(LAMP.cell)};
      // the weakest of the three is left out, one fades as it is about to become the weakest, and the others carry its light: no edge on the road where the choice changes, no dark spot between lamps
      for ( int k = 0; k < 3; k ++ ) { pgL[ k ] = texelFetch( airTex, pgC + ivec2( k * ${n}, 576 ), 0 ); vec2 a = pgO + pgL[ k ].xy - vHazeWorld.xz; float p = pgL[ k ].w; pgG[ k ] = ( p > 20.0 ? p - 20.0 : p ) / ( dot( a, a ) + 60.0 ); }
      
      // a lit street is a lamp itself: road, walls and haze send its light on to every side, up to the roofs, and the open shops theirs over the footpath before them
      { float s = 0.0; for ( int k = 0; k < 3; k ++ ) { vec2 a = pgO + pgL[ k ].xy - vHazeWorld.xz; float p = pgL[ k ].w, d2 = dot( a, a ), w = max( 0.0, 1.0 - d2 / 8100.0 ); s += ( p > 20.0 ? p - 20.0 : p ) / ( d2 + 900.0 ) * w * w; }
        if ( s > 0.0 ) {
          float up = max( 0.0, vHazeWorld.y - pgL[ 0 ].z + ( pgL[ 0 ].w > 4.0 && pgL[ 0 ].w < 20.0 ? 17.6 : 9.95 ) ); vec3 pgN = transformNormalByInverseViewMatrix( geometryNormal, viewMatrix ), e = vec3( 1.0, 0.86, 0.68 ) * ( ${f1(LAMP.glow)} * min( s, 0.0024 ) * exp( - up / 20.0 ) * ( 0.8 - 0.3 * pgN.y ) );
          #if defined( WL_DECL ) && ${LITE ? 0 : 1}
            float at = textureLod( wlAlbedo, wlUV( vHazeWorld.xz ), 0.0 ).a; if ( at > 0.02 && up < 5.0 ) { vec2 c = floor( vHazeWorld.xz / 7.0 ); e += vec3( 1.0, 0.88, 0.70 ) * ( 1.3 * smoothstep( 0.02, 0.6, at ) * smoothstep( 5.0, 1.0, up ) * pgLampAt.w * smoothstep( 0.0, 0.0010, s ) * ( 0.3 + fract( sin( dot( c, vec2( 12.99, 78.23 ) ) ) * 437.58 ) ) ); }
          #endif
          RE_IndirectDiffuse( e * pgLampAt.z, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
        }
      }
      float pgLeast = min( pgG.x, min( pgG.y, pgG.z ) ); vec3 pgF = smoothstep( vec3( 0.0 ), vec3( 0.3 ), 1.0 - pgLeast / max( pgG, vec3( 1e-6 ) ) ) + 1e-3; pgF *= ( pgG.x + pgG.y + pgG.z ) / max( dot( pgF, pgG ), 1e-9 );
      for ( int k = 0; k < 3; k ++ ) {
        vec3 q = pgL[ k ].xzy; float kind = pgL[ k ].w, much = pgF[ k ]; if ( kind <= 0.0 || much < 0.01 ) continue;
        bool warm = kind > 20.0; float power = ( warm ? kind - 20.0 : kind ) * much;
        vec3 L = vec3( pgO.x + q.x, q.y, pgO.y + q.z ) - vHazeWorld; float d2 = dot( L, L ), d = sqrt( d2 ), c = L.y / d, reach = kind > 4.0 && ! warm ? 80.0 : 46.0, w = 1.0 - pow( d / reach, 4.0 ); if ( w <= 0.0 || c < 0.06 ) continue;
        float lit = power * ${f1(LAMP.power)} * smoothstep( 0.06, 0.72, c ) * ( 1.0 - 0.3 * c ) * w * w / max( d2, 4.0 );
        #ifdef WL_DECL
        { float s = 1.0; for ( int i = 0; i < ${LITE ? 1 : 3}; i ++ ) { vec3 p = vHazeWorld + L * ( ${LITE ? '0.35' : '0.22 + 0.24 * float( i )'} ); s *= smoothstep( 1.2, - 0.6, wlH( p.xz ) - p.y ); } lit *= s; }
        #endif
        #if defined( PG_FACING ) || defined( USE_ALPHATEST )
          lit *= 0.55;      // (leaves hang one behind the other, each in the shade of the next)
        #endif
        if ( lit < 1e-4 ) continue;
        directLight.color = ( warm ? ${rgb(LAMP.warm)} : ${rgb(LAMP.white)} ) * lit * pgLampAt.z; directLight.direction = normalize( ( viewMatrix * vec4( L, 0.0 ) ).xyz ); directLight.visible = true;
        RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
        #if defined( RE_IndirectDiffuse )      // what the lit road and walls throw back: the side that turns away from the lamp is not black
          RE_IndirectDiffuse( directLight.color * ( 0.09 - 0.05 * dot( directLight.direction, geometryNormal ) ), geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
        #endif
      }
    }
  }
#endif
` + at);
}

// list: six numbers for each lamp (province/street.js allLamps). Keeps the cells round the camera; `heads` are those near enough to be seen burning
export function createLamps({ air, BASE }) {
  const n = LAMP.n, C = LAMP.cell, data = new Float32Array(n * 3 * n * 4), tex = new THREE.DataTexture(data, n * 3, n, THREE.RGBAFormat, THREE.FloatType); tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true; air.airUniforms.tLamps.value = tex;
  let all = [], at = [NaN, NaN], on = 0; const best = new Float32Array(n * n * 3), near = [];
  function put(list) { all = []; for (let k = 0; k < list.length; k += 6) { const h = list[k + 5], mast = list[k + 4] > 4; if (!mast && h < LAMP.dead) continue; const warm = !mast && (h * 7.13) % 1 < LAMP.warmShare; const one = list[k + 4] < 1.5 ? 2.18 : 0; all.push({ lx: list[k] + Math.cos(list[k + 3]) * one, ly: list[k + 1] + Math.sin(list[k + 3]) * one, x: list[k], y: list[k + 1], z: list[k + 2] - BASE, a: list[k + 3], heads: list[k + 4], warm, power: mast ? 5.2 : list[k + 4] > 1 ? 1 : 0.62, reach: mast ? 80 : 46, late: 0.5 * ((h * 3.7) % 1) }); } at = [NaN, NaN]; }
  function build(cx, cy) {      // cx, cy: the middle, m east and north. The scene's z runs south
    at = [cx, cy]; const x0 = cx - n * C / 2, z0 = -cy - n * C / 2; data.fill(0); best.fill(0); near.length = 0;
    for (const l of all) { const lx = l.lx - x0, lz = -l.ly - z0, r = Math.max(l.reach, 90) + C; if (lx < -r || lz < -r || lx > n * C + r || lz > n * C + r) continue; near.push(l); const kind = l.power + (l.warm ? 20 : 0);
      for (let j = Math.max(0, Math.floor((lz - r) / C)); j <= Math.min(n - 1, Math.floor((lz + r) / C)); j++) for (let i = Math.max(0, Math.floor((lx - r) / C)); i <= Math.min(n - 1, Math.floor((lx + r) / C)); i++) { const dx = lx - (i + 0.5) * C, dz = lz - (j + 0.5) * C, d2 = dx * dx + dz * dz; if (d2 > r * r) continue; const g = l.power / (d2 + 60), b = (j * n + i) * 3; let k = g > best[b] ? 0 : g > best[b + 1] ? 1 : g > best[b + 2] ? 2 : 3; if (k > 2) continue; for (let m = 2; m > k; m--) { best[b + m] = best[b + m - 1]; const to = (j * 3 * n + m * n + i) * 4, from = to - n * 4; data.copyWithin(to, from, from + 4); } best[b + k] = g; const p = (j * 3 * n + k * n + i) * 4; data[p] = dx; data[p + 1] = dz; data[p + 2] = l.z; data[p + 3] = kind; } }
    tex.needsUpdate = true; U.pgLampAt.value.x = x0; U.pgLampAt.value.y = z0; air.paint();
  }
  return { put, near, get on() { return on; }, count: () => all.length,
    // every frame: burning k (0 to 1), the camera at x, y
    step(k, x, y, open = 0) { on = k; U.pgLampAt.value.w = open; U.pgLampAt.value.z = all.length ? k : 0; if (all.length && (k > 0 || at[0] !== at[0]) && !(Math.abs(x - at[0]) < 80 && Math.abs(y - at[1]) < 80)) build(Math.round(x / 64) * 64, Math.round(y / 64) * 64); } };
}
