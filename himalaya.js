// The far land from real height files (Dec 22, the far-scenery round), baked into far/ from Copernicus GLO-30:
//   the Himalaya (tools/far/bake_himalaya.py): 7.5 to 105 km away, 421,000 triangles and pictures of 5120 x 1536. What stands
//     to the north is the range as it is seen from Helambu, the valley under it: Langtang Lirung, Dorje Lakpa and the Jugal peaks.
//   the hills (tools/far/bake_hills.py): a ring from the edge of the baked land to 30 km, built in farworld.js
// Both get their colour and their slopes from a picture; the light, the haze and the sky light are the same as on everything else.
//   credit for the height files: far/hima.json, shown in the game's help panel
import * as THREE from 'three';
import { S as SCENE } from './scenery.js';
import { small } from './smallfiles.js';

const texture = (url, renderer, srgb) => new THREE.TextureLoader().loadAsync(small(url)).then((t) => {
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); return t;
});
export async function loadFarLand(url, { renderer }) {
  const light = SCENE.far.snow !== 'far/hima.bin', get = (n) => fetch((light && n.startsWith('hima.') ? './small/far/' : url) + n).then((r) => { if (!r.ok) throw new Error('missing ' + url + n); return r; });
  const [info, buffer, hills, heights, color, shape, sky, hColor, hShape] = await Promise.all([get('hima.json').then((r) => r.json()), get('hima.bin').then((r) => r.arrayBuffer()),
    get('hills.json').then((r) => r.json()), get('hills.bin').then((r) => r.arrayBuffer()), texture(url + 'hima_color.webp', renderer, true), texture(url + 'hima_shape.webp', renderer),
    texture(url + 'hima_sky.webp', renderer), texture(url + 'hills_color.webp', renderer, true), texture(url + 'hills_shape.webp', renderer)]);
  hColor.wrapS = hShape.wrapS = THREE.RepeatWrapping;       // (the ring closes on itself)
  return { himalaya: makeHimalaya(buffer, info, { color, shape, sky }), hills: { ...hills, heights: new Int16Array(heights), material: farMaterial({ color: hColor, shape: hShape, sun: hills.sun }) } };
}

// colour from one picture; from the other the ground's slope (east, south) and how much the sun reaches it past the land round it
// clear: how much of the air's haze it gets (1 all of it, as measured; less is the crisp air of a morning after rain, seen
// only on the far land, so the near scenery keeps its look and the farthest land still fades into the sky's own colour)
export const CLEAR = { value: new THREE.Vector2(0.66, 0.5) };      // the hills (2 to 9 km), the range (past 18 km)
export function farMaterial({ color, shape, sky = null, sun, atSky = false }) {
  const m = new THREE.MeshStandardMaterial({ map: color, roughness: 1, metalness: 0, depthWrite: !atSky });
  // the baked sun shadows belong to the game's own time of day; at another time they fade out
  const [az, el] = sun.map((d) => d * Math.PI / 180), U = { hShape: { value: shape }, hSky: { value: sky }, hClear: CLEAR, hSunAt: { value: new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)) } };
  m.onBeforeCompile = (sh) => {
    THREE.Material.prototype.onBeforeCompile.call(m, sh);     // the haze (light.js)
    Object.assign(sh.uniforms, U);
    if (atSky) sh.vertexShader = sh.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\n  gl_Position.z = gl_Position.w;');
    const L = THREE.ShaderChunk.lights_fragment_begin, at = 'getSunLightInfo( sunLight, directLight );';
    if (!L.includes(at)) throw new Error('himalaya: three.js sun light chunk changed');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n#define FAR_SOFT 0.5      // a touch soft: finer than a pixel, snow against rock shimmered\nuniform sampler2D hShape, hSky; uniform vec3 hSunAt; uniform vec2 hClear;')
      .replace('#include <normal_fragment_begin>', `
  vec3 hs = texture2D( hShape, vMapUv, FAR_SOFT ).rgb; vec2 hn = hs.rg * 2.0 - 1.0;
  vec3 normal = normalize( ( viewMatrix * vec4( hn.x, sqrt( max( 0.02, 1.0 - dot( hn, hn ) ) ), hn.y, 0.0 ) ).xyz ), nonPerturbedNormal = normal;`)
      .replace('#include <normal_fragment_maps>', '')
      .replace('#include <map_fragment>', 'diffuseColor *= texture2D( map, vMapUv, FAR_SOFT );')
      .replace('#include <lights_fragment_begin>', L.replace(at, at + '\n  directLight.color *= mix( 1.0, hs.b, smoothstep( 0.90, 0.985, dot( hazeSunDir, hSunAt ) ) );'))
      .replace('#include <tonemapping_fragment>', THREE.ShaderChunk.tonemapping_fragment.replace('gl_FragColor.rgb = applyHaze( gl_FragColor.rgb );', `
  { vec3 ray = vHazeWorld - cameraPosition; float far = length( ray ); ray /= far;
    vec3 through = pow( hazeThrough( ray, far ), vec3( mix( mix( 1.0, hClear.x, smoothstep( 2000.0, 9000.0, far ) ), hClear.y, smoothstep( 9000.0, 18000.0, far ) ) ) );
    gl_FragColor.rgb = gl_FragColor.rgb * through + hazeLight( ray ) * ( 1.0 - through ); }`))
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>' + (sky ? '\n  reflectedLight.indirectDiffuse *= texture2D( hSky, vMapUv ).r;' : ''));
  };
  m.customProgramCacheKey = () => 'far-land' + (sky ? 's' : '') + (atSky ? 'a' : '');
  return m;
}

export function decodeHimalaya(buffer, info) {
  const n = info.points;
  return { pos: new Float32Array(buffer, 0, n * 3), uv: new Uint16Array(buffer, n * 12, n * 2), idx: new Uint32Array(buffer, n * 16, info.triangles * 3) };
}
// Drawn after the sky and at the sky's own depth: always behind the near world, never cut by the camera's far limit, and
// with no depth of its own to fight over (its triangles are stored far to near, so near land covers far land).
export function makeHimalaya(buffer, info, { color, shape, sky }) {
  const { pos, uv, idx } = decodeHimalaya(buffer, info), geo = new THREE.BufferGeometry(), up = new Int8Array(pos.length);
  for (let k = 1; k < up.length; k += 3) up[k] = 127;        // (the picture holds the real slopes)
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(up, 3, true));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
  const mesh = new THREE.Mesh(geo, farMaterial({ color, shape, sky, sun: info.sun, atSky: true }));
  mesh.name = 'himalaya'; mesh.userData.az = info.az; mesh.frustumCulled = false; mesh.renderOrder = 901; mesh.matrixAutoUpdate = false;
  return mesh;
}
