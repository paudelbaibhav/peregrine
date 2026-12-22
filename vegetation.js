// Layer 4: trees, drawn only round the car (his rule: make plants only where the player sees them).
//
// Each tree kind was made in Blender by Infinigen and cut down for the browser (tools/vegetation/bake_tree.py):
// a light trunk and leaf cards (about 9k triangles) for trees close by, and 8 pictures of the full tree from
// round about (an "imposter") for trees far away, drawn as one flat card turned to face the camera.
// Where trees stand comes from vegplace.js, cell by cell, only for cells near the car; which cells are worked out
// when, and which tree is drawn how, comes from vegstream.js (the Dec 20 loading fix).
//   0 .. NEAR m               full trees, instanced; those within SHADOW_R cast shadows; skipped out of view
//   crossing NEAR             card and full tree dissolve into each other over a third of a second (a screen dither), so nothing pops
//   NEAR .. FAR m             imposter cards, instanced, no shadows, thinning out over the last FAR_FADE metres
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { roadIndex, splatSampler, vistas } from './vegplace.js';
import { createStream, NEAR, FADE, FAR, ROCK_NEAR, ROCK_FAR, PEBBLE_R, SHADOW_R } from './vegstream.js';
import { BASE } from './trackmesh.js';
import { readPNG, inflateBrowser } from './pngread.js';
import { LOOK } from './light.js';
import { makeGrass } from './grass.js';
import { keepLeaves } from './leafcut.js';
import { Copies, showCopies, shadowCopies, meshCopies } from './cull.js';

export { NEAR, FADE, FAR, ROCK_NEAR, ROCK_FAR, PEBBLE_R };
const MAXN = { full: 2000, half: 6000, low: 9000, card: 9000, far: 24000 };   // (Dec 21: full trees out to 150 m, the jungle's undergrowth)   // (Dec 21: about twice the trees, and the jungle)     // per tree variant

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
      vec3 fl = vec3(sin(pgWindT * 9.0 + pgPh), 0.6 * sin(pgWindT * 11.0 + pgPh * 1.3), cos(pgWindT * 7.7 + pgPh * 0.7)) * 0.07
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

async function pixelsOf(url) {
  const r = await fetch(url);
  return (await readPNG(new Uint8Array(await r.arrayBuffer()), inflateBrowser)).px;   // rows from the south
}


// Leaves are thin: looking towards the sun, light comes through them, yellow-green, instead of the crown going
// dark and taking the blue of the sky (the tree eye caught backlit trees reading blue). Added after the lights.
const LEAF_THROUGH = 0.45;
const SUN_GLOW = LOOK.haze.sunGlow;   // hazeSunColor carries this factor; divided out to get the sun's own colour
function addLeafLight(sh) {
  // a card's back face keeps the card's own normal (three.js flips it for double-sided materials, which turned
  // every leaf card seen from behind dark)
  sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize(vNormal); nonPerturbedNormal = normal;   // both sides of a card lit alike (no flip for the back face)');
  // leaves are matte: looking toward the sun at a glancing angle, three.js' sky reflection turned the crowns white
  // like frost, so the mirror part of the sky light is dropped and the sun's sheen kept small
  sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>',
    '#include <lights_fragment_end>\n  reflectedLight.indirectSpecular *= 0.0; reflectedLight.directSpecular *= 0.3;');
  // the sun's direction and colour come from the haze uniforms (light.js), which every material here has
  sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
  #ifdef USE_FOG
  {
    vec3 pgRay = normalize(vHazeWorld - cameraPosition);
    float pgBack = pow(clamp(dot(pgRay, hazeSunDir), 0.0, 1.0), 3.0);
    outgoingLight += diffuseColor.rgb * vec3(1.0, 1.0, 0.75) * (hazeSunColor / ${SUN_GLOW.toFixed(3)}) * pgBack * ${LEAF_THROUGH.toFixed(2)} / 3.14159;
  }
  #endif
  #include <opaque_fragment>`);
}

// A flat card that turns round its own upright axis to face the camera and shows the picture of the tree
// taken from the side the camera is on (8 pictures, one every 45 degrees).
function imposterMaterial(tex, views, tint = [1, 1, 1], k) {
  const m = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, roughness: 0.9, metalness: 0, side: THREE.DoubleSide });
  m.color.setRGB(...tint);
  m.onBeforeCompile = (sh) => {
    THREE.Material.prototype.onBeforeCompile.call(m, sh);     // keeps the haze (light.js) on these cards
    addLeafLight(sh);
    keepLeaves(sh, k);
    addDither(sh, true);
    sh.uniforms.pgViews = { value: views };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float pgViews;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
  vec3 pgC = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vec3 pgToCam = cameraPosition - pgC; vec2 t = normalize(pgToCam.xz + 1e-5);
  vec3 c0 = (instanceMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz; float pgScale = length(c0);
  float pgYaw = atan(-c0.z, c0.x);
  float a = atan(t.x, t.y) - pgYaw;
  float idx = mod(floor(a / (6.2831853 / pgViews) + 0.5), pgViews);
  #ifdef USE_MAP
  vMapUv = vec2((idx + uv.x) / pgViews, uv.y);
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

export async function loadVegetation({ scene, camera, track, baked, inHouse = null, dir = './vegetation/' }) {
  let man;
  try { const r = await fetch(dir + 'trees.json'); if (!r.ok) return null; man = await r.json(); } catch { return null; }
  const S = baked.meta.splat;
  const [pa, pb] = await Promise.all(S.files.map((f) => pixelsOf('./terrain/' + f)));
  const world = { heightAt: baked.heightAt, road: roadIndex(track), track, ground: splatSampler(baked.meta, pa, pb, baked.ground), vistas: vistas(track), variants: {}, inHouse };
  // layer 4b: grass round the camera (grass.js); ?grass=off hides it
  let grass = null;
  if (new URLSearchParams(globalThis.location?.search || '').get('grass') !== 'off') {
    const near = new Float32Array(await (await fetch('./terrain/' + baked.meta.near.file)).arrayBuffer());
    grass = await makeGrass({ scene, camera, heightAt: (x, y) => baked.heightAt(x, y) - BASE, meta: baked.meta, near, splatA: pa, splatB: pb, maps: baked.material && baked.material.userData.uniforms, road: world.road, ground: baked.ground, cover: world.ground, dir });
  }
  const loader = new GLTFLoader(), texLoader = new THREE.TextureLoader();
  // every tree file at once (they used to load one after another), kept in the list's order
  const rocksOn = new URLSearchParams(globalThis.location?.search || '').get('rocks') !== 'off';   // ?rocks=off: no stones (the stone eye compares)
  const [treeFiles, rman] = await Promise.all([
    Promise.all(man.variants.map((v) => Promise.all([loader.loadAsync(dir + (v.lod || v.glb)), texLoader.loadAsync(dir + v.imposter)]))),
    rocksOn ? fetch(dir + 'rocks.json').then((r) => (r.ok ? r.json() : null)).catch(() => null) : null,
  ]);
  const rockFiles = rman ? Promise.all(rman.variants.map((v) => loader.loadAsync(dir + v.glb))) : null;   // the stones load while the trees are set up
  const kinds = [], bufs = [];
  man.variants.forEach((v, g) => {
    const [gltf, imp] = treeFiles[g];
    imp.colorSpace = THREE.SRGBColorSpace; imp.anisotropy = 4;
    // three detail levels (tools/vegetation/bake_lods.mjs), one material per part; the first two cast shadows (within vegstream.js SHADOW_R)
    const band = (n, shadow, label) => ({ n, shadow, label, mat: new THREE.InstancedBufferAttribute(new Float32Array(16 * n), 16),
      col: new THREE.InstancedBufferAttribute(new Float32Array(3 * n), 3), fade: new THREE.InstancedBufferAttribute(new Float32Array(2 * n), 2), meshes: [], plain: [], box: new THREE.Box3() });
    const bands = { full: band(MAXN.full, true, ''), half: band(MAXN.half, true, '-mid'), low: band(MAXN.low, false, '-low') }, list = Object.values(bands), crown = new THREE.Vector3();
    const parts = []; gltf.scene.traverse((o) => { if (o.isMesh) parts.push(o); }); parts.sort((a, b) => (a.name < b.name ? -1 : 1));      // (level 0 first: its crown's middle serves them all)
    parts.forEach((o) => {
      const level = +(/_(\d)$/.exec(o.name) || [0, 0])[1];
      const leaf = /leaves/.test(o.name) || o.material.alphaTest > 0 || o.material.transparent;
      const m = o.material;
      if (leaf) {
        // (Dec 22: the tree files mark their leaves see-through, so three.js' loader turned their depth off, and every
        // cloud, drawn later, landed on top of the leaves: the "clouds in front of trees")
        m.alphaTest = 0.5; m.transparent = false; m.depthWrite = true; m.side = THREE.DoubleSide; m.color.setRGB(...(v.tint || [1, 1, 1]));
        m.onBeforeCompile = (sh) => { THREE.Material.prototype.onBeforeCompile.call(m, sh); addLeafLight(sh); keepLeaves(sh, v.leafK); sh.vertexShader = '#define PG_LEAF\n' + sh.vertexShader; addDither(sh, false); };
        m.customProgramCacheKey = () => 'pg-leaf-dither';
      } else {
        m.onBeforeCompile = (sh) => { THREE.Material.prototype.onBeforeCompile.call(m, sh); addDither(sh, false); };
        m.customProgramCacheKey = () => 'pg-trunk-dither';
      }
      m.roughness = 0.85; m.metalness = 0;
      o.updateWorldMatrix(true, false);
      const geo = o.geometry.clone().applyMatrix4(o.matrixWorld);
      if (leaf) {
        // leaf cards lit as one round crown: each card's normal points out from the crown's middle (a common
        // trick for card foliage), so the sun side is bright and the far side darker instead of every card flat
        if (level === 0) { geo.computeBoundingBox(); geo.boundingBox.getCenter(crown); } const c = crown;
        const P = geo.attributes.position, N = geo.attributes.normal, t = new THREE.Vector3();
        for (let i = 0; i < P.count; i++) { t.set(P.getX(i) - c.x, (P.getY(i) - c.y) * 0.8 + 0.3, P.getZ(i) - c.z).normalize(); N.setXYZ(i, t.x, t.y, t.z); }
        N.needsUpdate = true;
      }
      { const b = list[level];
        const im = new THREE.InstancedMesh(withFade(geo, b.n, b.fade), m, b.n);
        im.instanceMatrix = b.mat; if (leaf) im.instanceColor = b.col;   // all parts of a tree share one matrix (one upload)
        im.userData.leaf = leaf; im.count = 0; im.castShadow = false; im.receiveShadow = true;
        geo.computeBoundingBox(); b.box.union(geo.boundingBox); b.plain.push([geo, m, leaf]);
        im.name = 'tree-' + v.id + (leaf ? '-leaves' : '-trunk') + b.label;
        scene.add(im); b.meshes.push(im);
      }
    });
    // each view gets the copies in it (cull.js). A tree throws its shadow from a lighter level than it shows: fewer, larger
    // leaf cards hide as much of the sun (bake_lods.mjs), and a shadow is soft. The first two levels throw the same shadow, so
    // it doesn't change as a tree comes near; the second map, far off, takes the lightest
    list.forEach((b, l) => {
      b.copies = new Copies({ mat: b.mat.array, col: b.col.array, fade: b.fade.array, ball: b.box.getBoundingSphere(new THREE.Sphere()), room: 0.8 });
      showCopies(b.copies, b.meshes);
      const leaves = (p) => p[2], own = b.plain.filter((p) => !leaves(p)), light = list[Math.max(1, l)].plain.filter(leaves);     // (a trunk near by throws its own)
      if (b.shadow) shadowCopies(b.copies, [...light, ...own], { far: list[2].plain, second: 20, reach: SHADOW_R, scene, camera, name: 'tree-' + v.id + '-shadow' });
    });
    const card = new THREE.PlaneGeometry(v.side, v.side); card.translate(0, v.centerZ, 0);
    const cardMat = imposterMaterial(imp, v.views, v.tint, v.cardK);
    const makeCards = (n, name) => {
      const im = new THREE.InstancedMesh(withFade(card, n), cardMat, n);
      im.setColorAt(0, new THREE.Color(1, 1, 1));
      im.count = 0; im.frustumCulled = false; im.castShadow = false; im.receiveShadow = false; im.name = name;
      scene.add(im); return im;
    };
    const far = makeCards(MAXN.far, 'tree-' + v.id + '-far'), dcard = makeCards(MAXN.card, 'tree-' + v.id + '-card'), mirror = makeCards(MAXN.card, 'tree-' + v.id + '-mirror');
    mirror.visible = false;      // (seen in the car's reflection alone: reflect.js)
    const view = (im, max) => ({ mat: im.instanceMatrix.array, col: im.instanceColor.array, fade: im.geometry.attributes.pgFade.array, max, count: 0, im });
    const bview = (b) => ({ mat: b.mat.array, col: b.col.array, fade: b.fade.array, max: b.n, count: 0, band: b });
    bufs.push({ far: view(far, MAXN.far), card: view(dcard, MAXN.card), mirror: view(mirror, MAXN.card), full: bview(bands.full), half: bview(bands.half), low: bview(bands.low) });
    const k = { ...v, parts: bands.full.meshes, mid: bands.half.meshes, low: bands.low.meshes, far, cards: [far, dcard], mirror };
    (world.variants[v.kind] ||= []).push(k); kinds.push(k);
  });

  // layer 4c: stones (rocks.json, Infinigen boulders cut down by tools/vegetation/bake_rock.py). Each rock file
  // holds a ~500-triangle stone and a ~100-triangle one; the light one serves far stones and the pebbles.
  const rockKinds = [];
  const rockGltfs = rockFiles ? await rockFiles : [];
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
    rockKinds.push({ ...v, near: make(meshes.big, 800, true, 'near'), far: make(meshes.small, 2500, false, 'far'),
      pebbles: make(meshes.small, 4000, false, 'pebbles', 0.7) });   // pebbles darker still: small bright specks read as litter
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
      if (st.rebuilt) for (const V of [B.far, B.mirror]) { const im = V.im; im.count = V.count; used(im.instanceMatrix, im.count); used(im.instanceColor, im.count); used(im.geometry.attributes.pgFade, im.count); }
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
        if (d < ROCK_NEAR) { if (k.near.count < 800) put(k.near, t, sink); } else if (k.far.count < 2500) put(k.far, t, sink);
      }
      for (const Lp of stream.cells('pebbles').values()) for (const t of Lp) {
        if (Math.hypot(t.x - x, t.y - y) > PEBBLE_R) continue;
        const k = rockKinds[t.v]; if (k.pebbles.count < 4000) put(k.pebbles, t, 0.2 * t.scale * (k.size ? k.size[2] : 1.5));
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
  return { update, stats, world, kinds, grass, stream, seed: man.seed || 1 };
}
