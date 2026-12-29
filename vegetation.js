// Layer 4: trees, drawn only round the car (his rule: make plants only where the player sees them).
//
// Each tree was grown for the browser (tools/vegetation/trees2, Dec 22: "make the trees look real close up"): a stem with limbs and
// twigs, and leafy branch ends, pictures of a hundred modelled leaves each, at three levels; and 8 pictures of the full tree
// from round about (an "imposter") for trees far away, drawn as one flat card turned to face the camera.
// Where trees stand comes from vegplace.js, cell by cell, only for cells near the car; which cells are worked out
// when, and which tree is drawn how, comes from vegstream.js (the Dec 20 loading fix).
//   0 .. NEAR m               full trees, instanced; those within SHADOW_R cast shadows; skipped out of view
//   crossing NEAR             card and full tree dissolve into each other over a third of a second (a screen dither), so nothing pops
//   NEAR .. FAR m             imposter cards, instanced, no shadows, thinning out over the last FAR_FADE metres
import { squeezePictures } from './engine/modelpics.js';
import { openModel } from './engine/shapes.js';
import { breathe } from './engine/breath.js';
import * as THREE from 'three';
import { WORLD } from './world.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { roadIndex, splatSampler, vistas } from './vegplace.js';
import { createStream, NEAR, FADE, FAR, ROCK_NEAR, ROCK_FAR, PEBBLE_R, SHADOW_R } from './vegstream.js';
import { BASE } from './trackmesh.js';
import { letSplatGo, splatPixels } from './terrain.js';
import { LOOK } from './light.js';
import { makeGrass } from './grass.js';
import { keepLeaves } from './leafcut.js';
import { packedPictures } from './texarray.js';
import { Copies, showCopies, shadowCopies, meshCopies, SECOND } from './cull.js';
import { S as SCENE } from './scenery.js';
import { small } from './smallfiles.js';

export { NEAR, FADE, FAR, ROCK_NEAR, ROCK_FAR, PEBBLE_R };
const MAXN = SCENE.trees.room;   // (Dec 21: full trees out to 150 m, the jungle's undergrowth)   // (Dec 21: about twice the trees, and the jungle)     // per tree variant

// The dissolve between two levels of a tree: each instance carries pgFade = (from, to) and keeps the pixels where a fixed
// screen pattern lies between them: the finer level 0 to f, the coarser one f to 1 (a far card 0 to less than 1, which thins
// it out). The two together cover each pixel once, so a tree never doubles up or blinks while it changes over.
const DITHER = 'float pgDither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));';
// Dec 21 (his ask for wind in the trees): every tree sways in the valley breeze, the crown more than the foot (bend
// grows with the square of the height), slow sway plus quicker gusts, each tree on its own phase; leaves flutter on
// top. The far cards sway with them. One shared clock (TREE_WIND, set from the game's loop).
export const TREE_WIND = { pgWindT: { value: 0 }, pgWindDir: { value: new THREE.Vector2(0.8, -0.6) } };
const SWAY = `
uniform float pgWindT; uniform vec2 pgWindDir;
vec2 pgSway(vec3 root, float h, float leaf) {
  float ph = dot(root.xz, vec2(0.071, 0.053));
  float gust = 0.6 + 0.4 * sin(pgWindT * 0.23 + root.x * 0.011 + root.z * 0.007);
  float b = (sin(pgWindT * 0.9 + ph) * 0.65 + sin(pgWindT * 2.1 + ph * 1.7) * 0.25 + 0.35) * gust;
  // the same travelling gust bands as the grass (grass.js), so a gust you see cross the field reaches the trees
  { vec2 gw = root.xz; float gph = dot(gw, vec2(0.8, 0.6)) * 0.018 - pgWindT * 0.09 + 1.7 * sin(dot(gw, vec2(-0.6, 0.8)) * 0.011 + pgWindT * 0.03);
    b += 0.9 * pow(0.5 + 0.5 * sin(gph * 6.2831853), 7.0); }
  float k = clamp(h / 12.0, 0.0, 1.5); k *= k;
  return pgWindDir * b * k * 0.32;
}`;
function addDither(sh, card) {
  Object.assign(sh.uniforms, TREE_WIND);
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + SWAY);
  if (!card) sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  #ifdef USE_INSTANCING
  { vec3 pgRoot = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz; float pgS = length((instanceMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
    vec2 sw = pgSway(pgRoot, transformed.y * pgS, 0.0) / max(pgS, 0.2);
    #ifdef PG_LEAF
    // leaves: each card flutters on its own (phase from where it hangs), branches nod slower, more at the crown's rim
    { float pgPh = dot(transformed, vec3(3.1, 2.3, 2.7)) + dot(pgRoot.xz, vec2(0.37, 0.53));
      float pgRim = clamp(length(transformed.xz) * pgS / 3.0, 0.3, 1.4), pgUp = clamp(transformed.y * pgS / 5.0, 0.2, 1.0);
      vec3 fl = vec3(sin(pgWindT * 9.0 + pgPh), 0.6 * sin(pgWindT * 11.0 + pgPh * 1.3), cos(pgWindT * 7.7 + pgPh * 0.7)) * 0.03
              + vec3(sin(pgWindT * 2.6 + pgPh * 0.21), 0.0, cos(pgWindT * 2.2 + pgPh * 0.17)) * 0.12;
      transformed += fl * pgRim * pgUp / max(pgS, 0.2); }
    #endif
    transformed.xz += sw; }
  #endif`);
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec2 pgFade;\nvarying vec2 vPgFade;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vPgFade = pgFade;');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec2 vPgFade;')
    .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
  { ${DITHER}
    if (pgDither < vPgFade.x || pgDither >= vPgFade.y) discard; }`);
}
// an instanced mesh's own per-instance pgFade, sharing the source geometry's vertex data (one copy on the GPU)
function withFade(src, n, fade) {
  const g = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(src.attributes)) g.setAttribute(k, a);
  if (src.index) g.setIndex(src.index);
  g.setAttribute('pgFade', fade || new THREE.InstancedBufferAttribute(new Float32Array(2 * n), 2));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  return g;
}
// upload only the part of an instance buffer in use (the buffers are sized for the busiest spot)
function used(attr, count) { attr.clearUpdateRanges(); attr.addUpdateRange(0, Math.max(1, count) * attr.itemSize); attr.needsUpdate = true; }



// How leaves take light (Dec 22, "make the trees look real close up"). Each leafy branch end is a picture of real, modelled leaves
// with a second picture of which way every one of them faces (tools/vegetation/trees2), so each catches the light on its own:
//   the side of a leaf you see is lit straight, or, with the sun behind it, glows yellow-green with the light that comes through.
//   Both are inside the sun's own sum, so a leaf in another's shadow doesn't glow (before, every leaf toward the sun did);
//   _AO is how much open sky that spot of the crown sees through all its other leaves (grow.py): the inside is dark, the rim light;
//   the crown's round shape stays under it (the bent normal of grow.py), so a tree still has a sunny and a shady side.
// (whole: a far card is a whole tree, and little light comes through a whole crown, none through its stem: wood is redder than it is green)
const LEAF = { through: 0.34, round: 0.9, gloss: 0.20, inner: 0.45, whole: '( 1.05 * smoothstep( 0.0, 0.14, 1.0 - material.diffuseColor.r / max( material.diffuseColor.g, 1e-4 ) ) )' };
const LEAF_PARS = /* glsl */`
varying float vPgAO; vec3 pgSide = vec3( 0.0, 0.0, 1.0 ); float pgOpen = 1.0; float pgMany = 0.0;     // (pgMany: this point of the picture is many leaves, facing both ways: a branch end far off must not light up or go dark as one big leaf)
void pgLeafDirect( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  float side = dot( pgSide, directLight.direction );
  IncidentLight l = directLight; l.color *= mix( 1.0, smoothstep( 0.0, 0.55, pgOpen ), ${LEAF.inner.toFixed(2)} );
  vec3 through = l.color * mix( smoothstep( -0.15, 0.85, -side ), 0.38, pgMany ) * ( 1.0 + 0.9 * pow( saturate( - dot( geometryViewDir, l.direction ) ), 4.0 ) );
  #ifdef PG_CARD
  through = l.color * mix( smoothstep( -0.15, 0.85, -side ), 0.40, 0.8 ) * ( 1.0 + 2.2 * smoothstep( 0.0, 0.9, - dot( geometryViewDir, l.direction ) ) );      // (a far card is thousands of leaves: against the sun its whole crown glows, not single clumps of it)
  #endif
  l.color *= mix( mix( 0.38, 1.0, smoothstep( -0.35, 0.25, side ) ), 0.86, pgMany );
  RE_Direct_Physical( l, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  reflectedLight.directDiffuse += through * material.diffuseColor * PG_GLOW * leafThrough * RECIPROCAL_PI * PG_WHOLE;      // (leafThrough: little of it for needles, which are thick)
}
#undef RE_Direct
#define RE_Direct pgLeafDirect`;
const AO_PARS = 'attribute float _ao;\nvarying float vPgAO;';
function addLeafLight(sh, card = false, through = LEAF.through) {
  sh.uniforms.leafThrough = { value: through }; sh.fragmentShader = 'uniform float leafThrough;\n' + sh.fragmentShader;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + (card ? 'varying float vPgAO;' : AO_PARS)).replace('#include <begin_vertex>', `#include <begin_vertex>\n  vPgAO = ${card ? '0.65' : '_ao'};`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n#define PG_WHOLE ' + (card ? LEAF.whole : '1.0') + '\n#define PG_GLOW ' + (card ? 'vec3( 1.32, 1.24, 0.60 )' : 'vec3( 1.06, 1.12, 0.42 )') + '\n' + LEAF_PARS);
  // T, B: the picture's own right and up on this card; Ng: the card's side toward the eye
  sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', `
  float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
  vec3 normal = normalize( vNormal ), nonPerturbedNormal = normal;
  {
    vec3 q0 = dFdx( - vViewPosition ), q1 = dFdy( - vViewPosition ), Ng = normalize( cross( q0, q1 ) ); vec2 s0 = dFdx( vNormalMapUv ), s1 = dFdy( vNormalMapUv );
    vec3 a = cross( q1, Ng ), b = cross( Ng, q0 ), T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y; float k = 1.0 / sqrt( max( max( dot( T, T ), dot( B, B ) ), 1e-20 ) );
    vec3 m; m.xy = texture2D( normalMap, vNormalMapUv ).xy * 2.0 - 1.0; m.z = sqrt( max( 0.0, 1.0 - dot( m.xy, m.xy ) ) );
    vec3 lean = ( T * m.x + B * m.y ) * k * ${card ? '1.0' : 'faceDirection'};
    pgSide = normalize( lean + Ng * max( m.z, 0.15 ) ); pgOpen = vPgAO;
    { vec2 px = vec2( textureSize( normalMap, 0 ) ), g0 = s0 * px, g1 = s1 * px; pgMany = smoothstep( 0.4, 2.6, 0.5 * log2( max( max( dot( g0, g0 ), dot( g1, g1 ) ), 1e-6 ) ) ) * ${card ? '0.0' : '1.0'}; }
    normal = normalize( normal * ${LEAF.round.toFixed(2)} + lean ); nonPerturbedNormal = normal;
  }`).replace('#include <normal_fragment_maps>', '');
  // the sun reaches less of the leaves deep in the crown than the rough shadow model lets through; a far card holds its crown's own shade as one figure,
  // measured against the level before it, so a tree keeps its brightness when it turns into a card
  // matte seen flat, a little waxy where the light glances; no sky mirror (it turned the crowns white like frost)
  sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  reflectedLight.indirectSpecular *= 0.12 * pgOpen; reflectedLight.directSpecular *= ${card ? '0.0' : LEAF.gloss.toFixed(2) + ' * ( 1.0 - 0.88 * pgMany )'} * pgOpen; reflectedLight.indirectDiffuse *= 0.52 + 0.72 * pgOpen; reflectedLight.directDiffuse *= ${card ? '0.78' : '0.45 + 0.75 * smoothstep( 0.08, 0.55, pgOpen )'};`);
}
// Bark: two pictures made to repeat (trees2/bark.py), the crown's shade (_AO), and what grows on it: moss low down and on the
// north side, pale lichen in patches, the earth that rain splashes on its foot; every tree a little lighter or darker than the next.
function addBark(sh) {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + AO_PARS + '\nvarying vec3 vPgAt; varying vec3 vPgOut; varying float vPgTone;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
  vPgAO = _ao; vPgAt = position; vPgOut = objectNormal; vPgTone = 1.0;
  #ifdef USE_INSTANCING
  { mat3 r = mat3( instanceMatrix ); float s = length( r[0] ); vPgAt = position * s + instanceMatrix[3].xyz * 0.37; vPgAt.y = position.y * s; vPgOut = r * objectNormal / s; vPgTone = 0.82 + 0.36 * fract( sin( dot( instanceMatrix[3].xz, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
  #endif`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying float vPgAO; varying vec3 vPgAt; varying vec3 vPgOut; varying float vPgTone;
float pgH( vec3 p ) { return fract( sin( dot( p, vec3( 17.1, 113.5, 41.7 ) ) ) * 43758.5453 ); }
float pgN( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( mix( pgH( i ), pgH( i + vec3( 1, 0, 0 ) ), f.x ), mix( pgH( i + vec3( 0, 1, 0 ) ), pgH( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( pgH( i + vec3( 0, 0, 1 ) ), pgH( i + vec3( 1, 0, 1 ) ), f.x ), mix( pgH( i + vec3( 0, 1, 1 ) ), pgH( i + vec3( 1 ) ), f.x ), f.y ), f.z ); }`)
    .replace('#include <map_fragment>', `#include <map_fragment>
  { float n = pgN( vPgAt * 3.1 ) * 0.65 + pgN( vPgAt * 11.0 ) * 0.35, lum = dot( diffuseColor.rgb, vec3( 0.3, 0.6, 0.1 ) );
    diffuseColor.rgb *= vPgTone;
    float moss = smoothstep( 0.42, 0.62, n + 0.20 * clamp( - vPgOut.z, 0.0, 1.0 ) + 0.14 * exp( - max( vPgAt.y, 0.0 ) * 1.6 ) - 0.20 ) * 0.62, foot = exp( - max( vPgAt.y, 0.0 ) * 2.6 ) * ( 0.35 + 0.65 * n );
    float lichen = smoothstep( 0.62, 0.74, pgN( vPgAt * 6.3 + 7.0 ) * 0.7 + pgN( vPgAt * 23.0 ) * 0.3 ) * 0.32;
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.24, 0.25, 0.20 ) * ( 0.5 + 2.4 * lum ), lichen );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.082, 0.100, 0.038 ) * ( 0.5 + 4.5 * lum ), moss );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.200, 0.142, 0.090 ) * ( 0.55 + 2.2 * lum ), 0.6 * foot ); }`)
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  reflectedLight.indirectDiffuse *= 0.6 + 0.6 * vPgAO; reflectedLight.indirectSpecular *= 0.3 * vPgAO; reflectedLight.directDiffuse *= 0.6 + 0.4 * vPgAO; reflectedLight.directSpecular *= 0.6 * vPgAO;`)
    .replace('#include <normal_fragment_maps>', `{ vec3 mapN; mapN.xy = ( texture2D( normalMap, vNormalMapUv ).xy * 2.0 - 1.0 ) * normalScale; mapN.z = sqrt( max( 0.05, 1.0 - dot( mapN.xy, mapN.xy ) ) ); normal = normalize( tbn * mapN ); }`);
}

// A flat card that turns round its own upright axis to face the camera and shows the picture of the tree
// taken from the side the camera is on (8 pictures, one every 45 degrees).
function imposterMaterial([tex, nrm], views, tint = [1, 1, 1], k, row = 0, rows = 8, through) {
  const m = new THREE.MeshStandardMaterial({ map: tex, normalMap: nrm, alphaTest: 0.5, roughness: 0.6, metalness: 0, side: THREE.DoubleSide });
  m.color.setRGB(...tint);
  m.onBeforeCompile = (sh) => {
    THREE.Material.prototype.onBeforeCompile.call(m, sh);     // keeps the haze (light.js) on these cards
    addLeafLight(sh, true, through);
    keepLeaves(sh, k, 0.8, 0.2); sh.fragmentShader = '#define PG_CARD\n' + sh.fragmentShader;
    addDither(sh, true);
    sh.uniforms.pgViews = { value: views }; sh.uniforms.pgRow = { value: new THREE.Vector2(1 - (row + 1) / rows, 1 / rows) };
    // (a small copy of the picture must not read the row above or below: that far off, one point of it is as tall as the gap)
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n  if ( fract( vMapUv.y * ${rows.toFixed(1)} ) > 0.97 ) discard;`);      // (or the foot of the tree above hangs as a dash over this one's top)
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float pgViews; uniform vec2 pgRow;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
  vec3 pgC = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vec3 pgToCam = cameraPosition - pgC; vec2 t = normalize(pgToCam.xz + 1e-5);
  vec3 c0 = (instanceMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz; float pgScale = length(c0);
  float pgYaw = atan(-c0.z, c0.x);
  float a = atan(t.x, t.y) - pgYaw;
  float idx = mod(floor(a / (6.2831853 / pgViews) + 0.5), pgViews);
  #ifdef USE_MAP
  vMapUv = vec2((idx + uv.x) / pgViews, pgRow.x + pgRow.y * uv.y);
  #endif
  #ifdef USE_NORMALMAP
  vNormalMapUv = vMapUv;
  #endif`)
      .replace('#include <beginnormal_vertex>', `vec3 objectNormal = vec3(0.0, 1.0, 0.0);`)
      .replace('#include <project_vertex>', `
  vec3 pgRight = vec3(t.y, 0.0, -t.x);
  float pgScaleY = length((instanceMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);   // (species forms: taller or wider than the model)
  vec3 pgW = pgC + pgRight * position.x * pgScale + vec3(0.0, position.y * pgScaleY, 0.0);
  { vec2 sw = pgSway(pgC, position.y * pgScaleY, 0.0); pgW.xz += sw; }
  vec4 mvPosition = viewMatrix * vec4(pgW, 1.0);
  gl_Position = projectionMatrix * mvPosition;`)
      .replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>
  transformedNormal = normalize((viewMatrix * vec4(normalize(vec3(cameraPosition.x - (modelMatrix * instanceMatrix * vec4(0.,0.,0.,1.)).x, 0.0, cameraPosition.z - (modelMatrix * instanceMatrix * vec4(0.,0.,0.,1.)).z)) * 0.6 + vec3(0.0, 0.8, 0.0), 0.0)).xyz);`);
  };
  m.customProgramCacheKey = () => 'pg-imposter-dither';
  return m;
}

export async function loadVegetation({ plants = null, scene, camera, renderer = null, track, baked, inHouse = null, known = null, pieces = null, dir = './vegetation/' }) {
  let man;
  try { const r = await fetch(dir + 'trees.json'); if (!r.ok) return null; man = await r.json(); } catch { return null; }
  const S = baked.meta.splat;
  const [pa, pb] = plants ? [] : await Promise.all(S.files.map((f) => splatPixels(WORLD.files.land + f))); letSplatGo();
  const world = plants ? { heightAt: baked.heightAt, road: () => ({ edge: Infinity, section: null, p: null }), track, ground: () => null, vistas: [], variants: {}, inHouse, known: null, pieces: null, province: plants } : { heightAt: baked.heightAt, road: roadIndex(track), track, ground: splatSampler(baked.meta, pa, pb, baked.ground), vistas: vistas(track), variants: {}, inHouse, known, pieces };
  // layer 4b: grass round the camera (grass.js); ?grass=off hides it
  let grass = null;
  if (!plants && new URLSearchParams(globalThis.location?.search || '').get('grass') !== 'off') {
    const near = new Float32Array(await (await fetch(WORLD.files.land + baked.meta.near.file)).arrayBuffer());
    grass = await makeGrass({ renderer, scene, camera, heightAt: (x, y) => baked.heightAt(x, y) - BASE, meta: baked.meta, near, wide: baked.farGrid || null, splatA: pa, splatB: pb, maps: baked.material && baked.material.userData.uniforms, road: world.road, home: track.home, ground: baked.ground, cover: world.ground, dir });
  }
  const loader = new GLTFLoader();
  // every tree file at once (they used to load one after another), kept in the list's order
  const rocksOn = !plants && new URLSearchParams(globalThis.location?.search || '').get('rocks') !== 'off';   // ?rocks=off: no stones (the stone eye compares)
  const own = SCENE.pictures.trees, PIC = own ? Object.fromEntries(Object.entries(man.pictures).map(([n, p]) => [n, { ...p, size: own[n.split('_')[0]] }])) : man.pictures, pics = Object.keys(PIC);     // (all trees share four pairs of pictures: leaves, two barks, the far cards)
  const [treeFiles, tex, rman] = await Promise.all([
    Promise.all(man.variants.map((v) => openModel(loader, dir + v.glb))),
    packedPictures(pics.flatMap((n) => [{ url: `${dir}${n}_col.webp`, colour: true, ...PIC[n], cut: PIC[n].cut ? `${dir}${n}_cut.webp` : null }, { url: `${dir}${n}_nrm.webp`, ...PIC[n], cut: null }]), renderer, 'trees').then((L) => Object.fromEntries(pics.map((n, i) => [n, [L[2 * i], L[2 * i + 1]]]))),
    rocksOn ? fetch(dir + 'rocks.json').then((r) => (r.ok ? r.json() : null)).catch(() => null) : null,
  ]);
  const rockFiles = rman ? Promise.all(rman.variants.map((v) => openModel(loader, small(dir + v.glb)))) : null;   // the stones load while the trees are set up
  const kinds = [], bufs = [];
  for (const [g, v] of man.variants.entries()) { await breathe();
    const gltf = treeFiles[g], tint = v.tint || [1, 1, 1];
    // three detail levels (tools/vegetation/trees2/grow.py), one material per part; the first two cast shadows (within vegstream.js SHADOW_R)
    const band = (n, shadow, label) => ({ n, shadow, label, mat: new THREE.InstancedBufferAttribute(new Float32Array(16 * n), 16),
      col: new THREE.InstancedBufferAttribute(new Float32Array(3 * n), 3), fade: new THREE.InstancedBufferAttribute(new Float32Array(2 * n), 2), meshes: [], plain: [], box: new THREE.Box3() });
    const bands = { full: band(MAXN.full, true, ''), half: band(MAXN.half, true, '-mid'), low: band(MAXN.low, MAXN.half < 2, '-low') }, list = Object.values(bands), crown = new THREE.Vector3();
    const parts = []; gltf.scene.traverse((o) => { if (o.isMesh) parts.push(o); }); parts.sort((a, b) => (a.name < b.name ? -1 : 1));
    const shade = parts.splice(parts.findIndex((o) => /shade/.test(o.name)), 1)[0].geometry;      // the few leafy ends that throw the shadow (grow.py): one card each, flipped as below
    { const U = shade.attributes.uv; for (let i = 0; i < U.count; i++) U.setY(i, 1 - U.getY(i)); }
    const leafMat = new THREE.MeshStandardMaterial({ name: v.id + '_leaves', map: tex.leaves[0], normalMap: tex.leaves[1], alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.55, metalness: 0 }); leafMat.color.setRGB(...tint);
    leafMat.onBeforeCompile = (sh) => { THREE.Material.prototype.onBeforeCompile.call(leafMat, sh); addLeafLight(sh, false, v.through); keepLeaves(sh, v.leafK, 1, 1, v.grain, v.kind === 'bush' ? undefined : [0.25, v.farK ?? 0.04]); sh.fragmentShader = '#define PG_FACING\n' + sh.fragmentShader; sh.vertexShader = '#define PG_LEAF\n' + sh.vertexShader; addDither(sh, false); };
    leafMat.customProgramCacheKey = () => 'pg-leaf-dither';
    const bark = tex['bark_' + v.bark], barkMat = new THREE.MeshStandardMaterial({ name: v.id + '_bark', map: bark[0], normalMap: bark[1], roughness: 0.9, metalness: 0 }); barkMat.color.setRGB(...(v.barkTint || [1, 1, 1]));
    barkMat.onBeforeCompile = (sh) => { THREE.Material.prototype.onBeforeCompile.call(barkMat, sh); addBark(sh); addDither(sh, false); sh.fragmentShader = '#define PG_BARK\n' + sh.fragmentShader; };
    barkMat.customProgramCacheKey = () => 'pg-trunk-dither';
    parts.forEach((o) => {
      const level = +(/_(\d)$/.exec(o.name) || [0, 0])[1], leaf = /leaves/.test(o.name), m = leaf ? leafMat : barkMat, geo = o.geometry;
      const U = geo.attributes.uv; for (let i = 0; i < U.count; i++) U.setY(i, 1 - U.getY(i));       // (packed pictures run upward)
      { const b = list[level];
        const im = new THREE.InstancedMesh(withFade(geo, b.n, b.fade), m, b.n);
        im.instanceMatrix = b.mat; if (leaf) im.instanceColor = b.col;   // all parts of a tree share one matrix (one upload)
        im.userData.leaf = leaf; im.count = 0; im.castShadow = false; im.receiveShadow = true;
        geo.computeBoundingBox(); b.box.union(geo.boundingBox); b.plain.push([geo, m, leaf]);
        im.name = 'tree-' + v.id + (leaf ? '-leaves' : '-trunk') + b.label;
        scene.add(im); b.meshes.push(im);
      }
    });
    // each view gets the copies in it (cull.js). A tree throws its shadow from a model of its own, the same at every level, so the
    // shadow doesn't change as a tree comes near: a few leafy ends that stop as much sun as a whole crown should, with gaps for
    // the spots of light on the road; the stem from the level shown, or the lightest one in the second map, far off
    list.forEach((b, l) => {
      b.copies = new Copies({ mat: b.mat.array, col: b.col.array, fade: b.fade.array, ball: b.box.getBoundingSphere(new THREE.Sphere()), room: 0.8 });
      showCopies(b.copies, b.meshes);
      const stem = (L) => L.plain.filter((p) => !p[2]), leaves = [shade, leafMat];
      // for the corner shade (ssao.js), which looks 1.1 m round a point and is gone at 100 m, the lightest stem will do from the second level on: that view drew 0.3 M more
      if (l === 1) { const light = stem(list[2])[0]; for (const m of b.meshes) if (!m.userData.leaf && light) m.userData.corner = withFade(light[0], b.n); }
      if (b.shadow) shadowCopies(b.copies, [leaves, ...stem(list[Math.max(1, l)])], { far: [leaves, ...stem(list[2])], second: Math.min(20, SECOND), reach: SHADOW_R, scene, camera, name: 'tree-' + v.id + '-shadow' });
    });
    const card = new THREE.PlaneGeometry(v.side, v.side);  card.translate(0, v.centerZ, 0);
    const cardMat = imposterMaterial(tex.cards, v.views, tint.map((x, i) => x * (v.kind === 'pine' ? [0.96, 0.91, 0.74] : [0.97, 0.87, 0.92])[i]), v.cardK, g, 8, v.through);
    const makeCards = (n, name) => {
      const im = new THREE.InstancedMesh(withFade(card, n), cardMat, n);
      im.setColorAt(0, new THREE.Color(1, 1, 1));
      im.count = 0; im.frustumCulled = false; im.castShadow = false; im.receiveShadow = false; im.name = name;
      scene.add(im); return im;
    };
    const far = makeCards(MAXN.far, 'tree-' + v.id + '-far'), dcard = makeCards(MAXN.card, 'tree-' + v.id + '-card'), mirror = makeCards(MAXN.card, 'tree-' + v.id + '-mirror');
    const far2 = makeCards(MAXN.far, 'tree-' + v.id + '-far'), mirror2 = makeCards(MAXN.card, 'tree-' + v.id + '-mirror');      // (one shows while the other is filled: vegstream.js)
    mirror.visible = mirror2.visible = false;      // (seen in the car's reflection alone: reflect.js)
    const view = (im, max) => ({ mat: im.instanceMatrix.array, col: im.instanceColor.array, fade: im.geometry.attributes.pgFade.array, max, count: 0, sent: 0, im });
    const bview = (b) => ({ mat: b.mat.array, col: b.col.array, fade: b.fade.array, max: b.n, count: 0, band: b });
    bufs.push({ far: view(far, MAXN.far), card: view(dcard, MAXN.card), mirror: view(mirror, MAXN.card), far2: view(far2, MAXN.far), mirror2: view(mirror2, MAXN.card), full: bview(bands.full), half: bview(bands.half), low: bview(bands.low) });
    const k = { ...v, parts: bands.full.meshes, mid: bands.half.meshes, low: bands.low.meshes, far, cards: [far, far2, dcard], mirror };
    (world.variants[v.kind] ||= []).push(k); kinds.push(k);
  }

  // layer 4c: stones (rocks.json, Infinigen boulders cut down by tools/vegetation/bake_rock.py). Each rock file
  // holds a ~500-triangle stone and a ~100-triangle one; the light one serves far stones and the pebbles.
  const rockKinds = [];
  const rockGltfs = rockFiles ? await rockFiles : [];
  if (renderer) await Promise.all(rockGltfs.map((g, i) => { const L = []; g.scene.traverse((o) => { if (o.isMesh) L.push(o.material); }); return squeezePictures(renderer, L, small(dir + rman.variants[i].glb)); }));
  for (const [ri, v] of (rman ? rman.variants : []).entries()) {
    const gltf = rockGltfs[ri];
    const meshes = {};
    gltf.scene.traverse((o) => { if (o.isMesh) { o.updateWorldMatrix(true, false); meshes[/pebble/.test(o.name) ? 'small' : 'big'] = o; } });
    const make = (o, n, shadow, label, shade = 1) => {
      const m = o.material.clone(); m.roughness = 0.9; m.metalness = 0;
      // Infinigen's rock colours are random (often red sandstone): keep 30 % of the colour, grey the rest, then pull it
      // to the valley's grey-brown gneiss with the rock's tint (make_rock_list.py works the tint out the same way)
      const tint = new THREE.Vector3(...(v.tint || [1, 1, 1])).multiplyScalar(0.8 * shade);   // a shade darker than the bake's average: lit by the sun they read pale
      m.onBeforeCompile = (sh) => {
        THREE.Material.prototype.onBeforeCompile.call(m, sh);
        sh.uniforms.pgRockTint = { value: tint };
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 pgRockTint;')
          .replace('#include <map_fragment>', `#include <map_fragment>
  { float l = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)); diffuseColor.rgb = mix(vec3(l), diffuseColor.rgb, 0.3) * pgRockTint; }`);
      };
      m.customProgramCacheKey = () => 'pg-rock';   // (the tint is a uniform, so all stones share one program)
      if (new URLSearchParams(globalThis.location?.search || '').get('rockdebug')) { m.emissive.setRGB(1, 0, 0); m.emissiveIntensity = 3; }   // ?rockdebug=1: stones glow red
      const im = new THREE.InstancedMesh(o.geometry.clone().applyMatrix4(o.matrixWorld), m, n);
      im.setColorAt(0, new THREE.Color(1, 1, 1)); im.count = 0; im.castShadow = shadow; im.receiveShadow = true;
      im.name = 'tree-rock-' + v.id + '-' + label; scene.add(im);
      return meshCopies(im, { scene, camera, shadow: shadow ? meshes.small.geometry.clone().applyMatrix4(meshes.small.matrixWorld) : null });
    };
    rockKinds.push({ ...v, near: make(meshes.big, SCENE.stones.room[0], true, 'near'), far: make(meshes.small, SCENE.stones.room[1], false, 'far'),
      pebbles: make(meshes.small, SCENE.stones.room[2], false, 'pebbles', 0.7) });   // pebbles darker still: small bright specks read as litter
  }
  world.rocks = rockKinds;
  const STILL = new URLSearchParams(globalThis.location?.search || '').has('view');   // snapshots: no wind, so two shots of a spot match
  const EU = new THREE.Euler();
  const stream = createStream({ world, seed: man.seed || 1, variants: man.variants, base: BASE, bufs, rocks: rockKinds.length > 0 });

  // is a sphere (plan x, y; height h in the scene; radius r) in the camera's view
  const frustum = new THREE.Frustum(), PV = new THREE.Matrix4(), SPH = new THREE.Sphere();
  const inView = (x, y, h, r) => { SPH.center.set(x, h, -y); SPH.radius = r; return frustum.intersectsSphere(SPH); };
  // the sun (light.js), for where tree shadows fall
  let sunLight = null; scene.traverse((o) => { if ((o.isSunLight || o.isDirectionalLight) && o.castShadow) sunLight = o; });
  const SUN = { dx: 0, dy: 0, len: 0 }, SD = new THREE.Vector3();
  function sunNow() {
    if (!sunLight) return null;
    SD.copy(sunLight.position); if (sunLight.target) SD.sub(sunLight.target.position); SD.normalize();   // towards the sun (scene axes: x east, z south)
    const g = Math.hypot(SD.x, SD.z); if (SD.y <= 0.05) return null;
    SUN.dx = -SD.x / g; SUN.dy = SD.z / g; SUN.len = Math.min(3, g / SD.y); return SUN;   // shadows fall away from the sun
  }

  const COL = new THREE.Color(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), SC = new THREE.Vector3();
  // (x, y): the camera in plan metres (east, north). camera: for skipping trees out of view (left out: draw all).
  // dt: seconds since the last frame (left out: the real time; the bench passes its own)
  let lastT = null;
  function update(x, y, force = false, camera = null, dtGiven = null) {
    const t = performance.now(), dt = dtGiven ?? (lastT == null ? 1 / 60 : (t - lastT) / 1000); lastT = t;
    if (grass) grass.update(STILL ? 0 : performance.now() / 1000);
    if (camera) { camera.updateMatrixWorld(); PV.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(PV); }
    const st = stream.frame(x, y, { force, inView: camera ? inView : null, sun: camera ? sunNow() : null, dt });
    for (const B of bufs) {
      // the set being filled goes to the graphics card as it grows, a little a frame, and shows only when it is whole
      for (const V of [B.far, B.mirror, B.far2, B.mirror2]) { const im = V.im; if (V.count < V.sent) V.sent = 0; if (V.count > V.sent) { for (const a of [im.instanceMatrix, im.instanceColor, im.geometry.attributes.pgFade]) { a.addUpdateRange(V.sent * a.itemSize, (V.count - V.sent) * a.itemSize); a.needsUpdate = true; } V.sent = V.count; } }
      B.far.im.count = B.far.count; B.mirror.im.count = B.mirror.count; B.far2.im.count = B.mirror2.im.count = 0;
      { const im = B.card.im; im.count = B.card.count; used(im.instanceMatrix, im.count); used(im.instanceColor, im.count); used(im.geometry.attributes.pgFade, im.count); }
      for (const V of [B.full, B.half, B.low]) {
        V.band.copies.changed(V.count);
      }
    }
    stats.near = st.near; stats.far = st.far + st.cards; stats.queued = st.queued; stats.culled = st.culled;
    // stones and pebbles: refilled when the camera enters a new cell or new stone cells are ready (only the part in use is uploaded)
    if (rockKinds.length && st.rocksDirty) {
      for (const k of rockKinds) { k.near.count = 0; k.far.count = 0; k.pebbles.count = 0; }
      const put = (im, t, sink) => {
        EU.set(t.tilt, t.yaw, t.tilt * 0.6); Q.setFromEuler(EU);
        P.set(t.x, t.z - BASE - sink, -t.y); SC.setScalar(t.scale); M.compose(P, Q, SC);
        const vr = ((Math.sin(t.x * 91.17 + t.y * 47.71) * 43758.5453) % 1 + 1) % 1;   // each stone a little lighter or darker
        COL.setRGB(0.8 + 0.35 * vr, 0.8 + 0.33 * vr, 0.8 + 0.3 * vr);
        im.add(M, COL);
      };
      for (const L of stream.cells('rocks').values()) for (const t of L) {
        const d = Math.hypot(t.x - x, t.y - y); if (d > ROCK_FAR) continue;
        const k = rockKinds[t.v], sink = 0.12 * t.scale * (k.size ? k.size[2] : 1.5);   // bury the stone's foot a little, so it sits in the ground
        if (d < ROCK_NEAR) { if (k.near.count < SCENE.stones.room[0]) put(k.near, t, sink); } else if (k.far.count < SCENE.stones.room[1]) put(k.far, t, sink);
      }
      for (const Lp of stream.cells('pebbles').values()) for (const t of Lp) {
        if (Math.hypot(t.x - x, t.y - y) > PEBBLE_R) continue;
        const k = rockKinds[t.v]; if (k.pebbles.count < SCENE.stones.room[2]) put(k.pebbles, t, 0.2 * t.scale * (k.size ? k.size[2] : 1.5));
      }
      let nr = 0, np = 0;
      for (const k of rockKinds) for (const im of [k.near, k.far, k.pebbles]) {
        im.changed();
        if (im === k.pebbles) np += im.count; else nr += im.count;
      }
      stats.rocks = nr; stats.pebbles = np;
    }
  }
  const stats = { near: 0, far: 0 };
  return { update, first: (x, y) => stream.first(x, y), stats, world, kinds, grass, stream, seed: man.seed || 1 };
}
