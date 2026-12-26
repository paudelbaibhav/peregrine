// The far land from real height files (Dec 22, the far-scenery round), baked into far/ from Copernicus GLO-30:
//   the Himalaya (tools/far/bake_himalaya.py): 7.5 to 105 km away, 421,000 triangles and pictures of 5120 x 1536. What stands
//     to the north is the range as it is seen from Helambu, the valley under it: Langtang Lirung, Dorje Lakpa and the Jugal peaks.
//   the hills (tools/far/bake_hills.py): a ring from the edge of the baked land to 30 km, built in farworld.js
// Both get their colour and their slopes from a picture; the light, the haze and the sky light are the same as on everything else.
//   credit for the height files: far/hima.json, shown in the game's help panel
import { openBytes } from './engine/shapes.js';
import * as THREE from 'three';
import { S as SCENE } from './scenery.js';
import { small } from './smallfiles.js';
import { work, keyOf, inWorkers, letGo } from './texarray.js';

const texture = (url, renderer, srgb) => new THREE.TextureLoader().loadAsync(small(url)).then((t) => {
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); return t;
});
// The same pictures squeezed for the graphics card, away from the page (bcworker.js): 47 MB there instead of 161. The two brightnesses, how much sun and how much
// sky a slope sees, share one picture. Without squeezing (some phones), or if it fails: the pictures as they are
async function squeezed(url, name, renderer, sky) {
  const ex = renderer.extensions; if (!inWorkers() || !['WEBGL_compressed_texture_s3tc', 'WEBGL_compressed_texture_s3tc_srgb', 'EXT_texture_compression_rgtc'].every((n) => ex.has(n))) return null;
  const at = (n) => new URL(small(`${url}${name}_${n}.webp`), location.href).href, job = async (what, urls, format, from, light) => { const keys = await Promise.all(urls.map((u) => keyOf(u, `sheet-${format}-${what}`)));      // (what: two different ones are made from the shape's picture. Until Dec 26 both had one name in the store, and from the second start on the hills had the slope's numbers for how much sun they get)
    return work({ what: 'sheet', urls, format, from, light, key: keys.every(Boolean) ? keys.join('+') : null }); };
  if (/\/small\/512\//.test(at('color'))) return null;      // (the smallest copies are 342 and 230 high, and a squeezed picture's sides must divide by 4; they are small enough as they are)
  try {
    const [c, s, b] = await Promise.all([job('color', [at('color')], 'bc1', null, true), job('shape', [at('shape')], 'bc5', [[0, 0], [0, 1]]), job('seen', sky ? [at('shape'), at('sky')] : [at('shape')], 'bc5', sky ? [[0, 2], [1, 0]] : [[0, 2], [0, 2]])]);
    const [color, shape, seen] = [[c, THREE.RGB_S3TC_DXT1_Format], [s, THREE.RED_GREEN_RGTC2_Format], [b, THREE.RED_GREEN_RGTC2_Format]].map(([r, format]) => {
      if (r.w % 4 || r.h % 4) throw new Error('a side is not a multiple of 4'); const t = new THREE.CompressedTexture(r.mips.map((data, l) => ({ data, width: Math.max(1, r.w >> l), height: Math.max(1, r.h >> l) })), r.w, r.h, format);
      t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true; return letGo(t); });
    color.colorSpace = THREE.SRGBColorSpace; return { color, shape, seen };
  } catch (e) { console.warn('the far land: squeezing failed, its pictures go to the card as they are', e); return null; }
}
async function pictures(url, name, renderer, sky) {
  const q = await squeezed(url, name, renderer, sky); if (q) return q;
  const [color, shape, s] = await Promise.all([texture(`${url}${name}_color.webp`, renderer, true), texture(`${url}${name}_shape.webp`, renderer), sky ? texture(`${url}${name}_sky.webp`, renderer) : null]); return { color, shape, sky: s };
}
export async function loadFarLand(url, { renderer }) {
  const light = SCENE.far.snow !== 'far/hima.bin', get = (n) => fetch((light && n.startsWith('hima.') ? './small/far/' : url) + n).then((r) => { if (!r.ok) throw new Error('missing ' + url + n); return r; });
  const [info, buffer, hills, heights, range, ring] = await Promise.all([get('hima.json').then((r) => r.json()), light ? get('hima.bin').then((r) => r.arrayBuffer()) : openBytes(url + 'hima.bin'),
    get('hills.json').then((r) => r.json()), get('hills.bin').then((r) => r.arrayBuffer()), pictures(url, 'hima', renderer, true), pictures(url, 'hills', renderer, false)]);
  for (const t of Object.values(ring)) if (t) t.wrapS = THREE.RepeatWrapping;       // (the ring closes on itself)
  return { himalaya: makeHimalaya(buffer, info, range), hills: { ...hills, heights: new Int16Array(heights), material: farMaterial({ ...ring, sun: hills.sun, land: true }) } };
}

// colour from one picture; from the other the ground's slope (east, south) and how much the sun reaches it past the land round it
// clear: how much of the air's haze it gets (1 all of it, as measured; less is the crisp air of a morning after rain, seen
// only on the far land, so the near scenery keeps its look and the farthest land still fades into the sky's own colour)
export const CLEAR = { value: new THREE.Vector2(0.66, 0.5) };      // the hills (2 to 9 km), the range (past 18 km)
// seen: r how much sun, g how much sky, in a picture of their own (else in shape's blue, and in sky)
// The hills from 1 to 9 km away wore one soft picture, some 30 m to a dot, and stood there like felt (Dec 25). From the picture's own greens and the world's metres they now get what makes a middle
// hill of Nepal: dark woods in the folds with crowns that catch the sun, open terraced slopes with their steps along the contour, gullies running down; each part fades to its mean where it
// would be finer than a pixel. No picture more.
const HILL_NOISE = `
float hh( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float hv( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( hh( i ), hh( i + vec2( 1, 0 ) ), f.x ), mix( hh( i + vec2( 0, 1 ) ), hh( i + vec2( 1, 1 ) ), f.x ), f.y ); }`, HILL_LAND = `
  { vec3 hw = vHazeWorld; vec2 hp = hw.xz; float dist = length( hw - cameraPosition ), px = dist * 0.0012, lum = dot( diffuseColor.rgb, vec3( 0.3, 0.6, 0.1 ) ), snow = smoothstep( 0.30, 0.50, lum ), on = ( 1.0 - snow ) * smoothstep( 14000.0, 7000.0, dist );
    if ( on > 0.01 ) { vec2 sh = texture2D( hShape, vMapUv ).rg * 2.0 - 1.0; float slope = length( sh ), big = hv( hp / 310.0 ), mid = hv( hp / 96.0 + 7.0 ), small_ = hv( hp / 31.0 + 3.0 );
      float shade = clamp( dot( normalize( vec2( sh.x, sh.y ) + 1e-4 ), vec2( 0.45, -0.9 ) ), -1.0, 1.0 ), cover = smoothstep( 0.48, 0.56, 0.42 * big + 0.34 * mid + 0.24 * small_ + 0.10 * shade + 0.16 * ( slope - 0.35 ) );
      float fine = smoothstep( 9.0, 3.0, px ); vec2 q = vec2( hp.x * 0.83 + hp.y * 0.56, hp.y * 0.83 - hp.x * 0.56 ) / 9.0 + 0.8 * vec2( mid, small_ ), q2 = hp / 17.0 + small_; float ca = 0.62 * hv( q ) + 0.38 * hv( q2 ), cb = 0.62 * hv( q + vec2( - 0.30, 0.38 ) ) + 0.38 * hv( q2 + vec2( - 0.20, 0.26 ) ), crown = mix( 0.80, clamp( 0.80 + 1.7 * ( ca - cb ) + 0.9 * ( ca - 0.5 ), 0.25, 1.6 ), fine ), clump = mix( 0.72, 1.22, hv( hp / 44.0 + 19.0 ) );
      vec3 wood = mix( vec3( 0.030, 0.050, 0.022 ), vec3( 0.062, 0.084, 0.034 ), hv( hp / 180.0 + 31.0 ) ) * crown * clump * mix( 0.9, 1.6, clamp( lum * 5.0, 0.0, 1.0 ) );
      float step_ = hw.y / 6.0 + 0.7 * hv( hp / 60.0 ), sw = max( 0.0012, fwidth( step_ ) ), terr = ( 1.0 - smoothstep( 0.12, 0.12 + 1.5 * sw, abs( fract( step_ ) - 0.5 ) ) ) * smoothstep( 0.55, 0.18, sw ), plot = hh( floor( vec2( step_, dot( hp, vec2( - sh.y, sh.x ) / max( slope, 0.05 ) ) / 38.0 ) ) );
      vec3 open_ = diffuseColor.rgb * mix( vec3( 1.28, 1.12, 0.78 ), vec3( 0.95, 1.10, 0.80 ), step( 0.45, plot ) * 0.8 ) * mix( 1.0, mix( 0.80, 1.22, plot ), smoothstep( 0.6, 0.2, sw ) ) * ( 1.0 - 0.42 * terr * smoothstep( 0.62, 0.30, slope ) );
      float gully = pow( 1.0 - abs( 2.0 * hv( hp / 120.0 + 2.0 * mid ) - 1.0 ), 6.0 ) * smoothstep( 0.15, 0.5, slope );
      diffuseColor.rgb = mix( diffuseColor.rgb, mix( open_, wood, cover ) * ( 1.0 - 0.35 * gully ), on ); } }`;
export function farMaterial({ color, shape, sky = null, seen = null, sun, atSky = false, land = false }) {
  const m = new THREE.MeshStandardMaterial({ map: color, roughness: 1, metalness: 0, depthWrite: !atSky });
  // the baked sun shadows belong to the game's own time of day; at another time they fade out
  const [az, el] = sun.map((d) => d * Math.PI / 180), U = { hShape: { value: shape }, hSky: { value: seen || sky }, hClear: CLEAR, hSunAt: { value: new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)) } };
  m.onBeforeCompile = (sh) => {
    THREE.Material.prototype.onBeforeCompile.call(m, sh);     // the haze (light.js)
    Object.assign(sh.uniforms, U);
    if (atSky) sh.vertexShader = sh.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\n  gl_Position.z = gl_Position.w;');
    const L = THREE.ShaderChunk.lights_fragment_begin, at = 'getSunLightInfo( sunLight, directLight );';
    if (!L.includes(at)) throw new Error('himalaya: three.js sun light chunk changed');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n#define FAR_SOFT 0.5      // a touch soft: finer than a pixel, snow against rock shimmered\nuniform sampler2D hShape, hSky; uniform vec3 hSunAt; uniform vec2 hClear;' + (land ? HILL_NOISE : ''))
      .replace('#include <normal_fragment_begin>', `
  vec3 hs = texture2D( hShape, vMapUv, FAR_SOFT ).rgb;${seen ? ' vec2 hSeen = texture2D( hSky, vMapUv, FAR_SOFT ).rg; hs.b = hSeen.r;' : ''} vec2 hn = hs.rg * 2.0 - 1.0;
  vec3 normal = normalize( ( viewMatrix * vec4( hn.x, sqrt( max( 0.02, 1.0 - dot( hn, hn ) ) ), hn.y, 0.0 ) ).xyz ), nonPerturbedNormal = normal;`)
      .replace('#include <normal_fragment_maps>', '')
      .replace('#include <map_fragment>', 'diffuseColor *= texture2D( map, vMapUv, FAR_SOFT );' + (land ? HILL_LAND : ''))
      .replace('#include <lights_fragment_begin>', L.replace(at, at + '\n  directLight.color *= mix( 1.0, hs.b, smoothstep( 0.90, 0.985, dot( hazeSunDir, hSunAt ) ) );'))
      .replace('#include <tonemapping_fragment>', THREE.ShaderChunk.tonemapping_fragment.replace('gl_FragColor.rgb = applyHaze( gl_FragColor.rgb );', `
  { vec3 ray = vHazeWorld - cameraPosition; float far = length( ray ); ray /= far;
    vec3 through = pow( hazeThrough( ray, far ), vec3( mix( mix( 1.0, hClear.x, smoothstep( 2000.0, 9000.0, far ) ), hClear.y, smoothstep( 9000.0, 18000.0, far ) ) ) );
    gl_FragColor.rgb = gl_FragColor.rgb * through + hazeLight( ray ) * ( 1.0 - through ); }`))
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>' + (sky ? '\n  reflectedLight.indirectDiffuse *= texture2D( hSky, vMapUv ).r;' : seen && atSky ? '\n  reflectedLight.indirectDiffuse *= hSeen.g;' : ''));
  };
  m.customProgramCacheKey = () => 'far-land' + (sky ? 's' : '') + (seen ? 'q' : '') + (atSky ? 'a' : '') + (land ? 'l' : '');
  return m;
}

export function decodeHimalaya(buffer, info) {
  const n = info.points;
  return { pos: new Float32Array(buffer, 0, n * 3), uv: new Uint16Array(buffer, n * 12, n * 2), idx: new Uint32Array(buffer, n * 16, info.triangles * 3) };
}
// Drawn after the sky and at the sky's own depth: always behind the near world, never cut by the camera's far limit, and
// with no depth of its own to fight over (its triangles are stored far to near, so near land covers far land).
export function makeHimalaya(buffer, info, { color, shape, sky, seen }) {
  const { pos, uv, idx } = decodeHimalaya(buffer, info), geo = new THREE.BufferGeometry(), up = new Int8Array(pos.length);
  for (let k = 1; k < up.length; k += 3) up[k] = 127;        // (the picture holds the real slopes)
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(up, 3, true));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
  const mesh = new THREE.Mesh(geo, farMaterial({ color, shape, sky, seen, sun: info.sun, atSky: true }));
  mesh.name = 'himalaya'; mesh.userData.az = info.az; mesh.frustumCulled = false; mesh.renderOrder = 901; mesh.matrixAutoUpdate = false;
  return mesh;
}
