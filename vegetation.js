// Layer 4: trees, drawn only round the car (his rule: make plants only where the player sees them).
//
// Each tree kind was made in Blender by Infinigen and cut down for the browser (tools/vegetation/bake_tree.py):
// a light trunk and leaf cards (about 9k triangles) for trees close by, and 8 pictures of the full tree from
// round about (an "imposter") for trees far away, drawn as one flat card turned to face the camera.
// Where trees stand comes from vegplace.js, cell by cell, only for cells near the car.
//   near:  0 .. NEAR m   full trees, instanced, casting shadows
//   far:   NEAR .. FAR m imposter cards, instanced, no shadows
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CELL, roadIndex, splatSampler, cellTrees, vistas, cellRocks, cellPebbles } from './vegplace.js';
import { BASE } from './trackmesh.js';
import { readPNG, inflateBrowser } from './pngread.js';
import { LOOK } from './light.js';
import { makeGrass } from './grass.js';

export const NEAR = 90, FAR = 650;
export const ROCK_NEAR = 120, ROCK_FAR = 400, PEBBLE_R = 60;   // m: full stones, light stones, pebbles
const MAXN = { near: 1500, far: 6000 };     // per tree variant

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
function imposterMaterial(tex, views, tint = [1, 1, 1]) {
  const m = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, roughness: 0.9, metalness: 0, side: THREE.DoubleSide });
  m.color.setRGB(...tint);
  m.onBeforeCompile = (sh) => {
    THREE.Material.prototype.onBeforeCompile.call(m, sh);     // keeps the haze (light.js) on these cards
    addLeafLight(sh);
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
  vec3 pgW = pgC + pgRight * position.x * pgScale + vec3(0.0, position.y * pgScale, 0.0);
  vec4 mvPosition = viewMatrix * vec4(pgW, 1.0);
  gl_Position = projectionMatrix * mvPosition;`)
      .replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>
  transformedNormal = normalize((viewMatrix * vec4(normalize(vec3(cameraPosition.x - (modelMatrix * instanceMatrix * vec4(0.,0.,0.,1.)).x, 0.0, cameraPosition.z - (modelMatrix * instanceMatrix * vec4(0.,0.,0.,1.)).z)) * 0.6 + vec3(0.0, 0.8, 0.0), 0.0)).xyz);`);
  };
  m.customProgramCacheKey = () => 'pg-imposter';
  return m;
}

export async function loadVegetation({ scene, track, baked, dir = './vegetation/' }) {
  let man;
  try { const r = await fetch(dir + 'trees.json'); if (!r.ok) return null; man = await r.json(); } catch { return null; }
  const S = baked.meta.splat;
  const [pa, pb] = await Promise.all(S.files.map((f) => pixelsOf('./terrain/' + f)));
  const world = { heightAt: baked.heightAt, road: roadIndex(track), ground: splatSampler(baked.meta, pa, pb), vistas: vistas(track), variants: {} };
  // layer 4b: grass round the camera (grass.js); ?grass=off hides it
  let grass = null;
  if (new URLSearchParams(globalThis.location?.search || '').get('grass') !== 'off') {
    const near = new Float32Array(await (await fetch('./terrain/' + baked.meta.near.file)).arrayBuffer());
    grass = await makeGrass({ scene, meta: baked.meta, near, splatA: pa, splatB: pb, road: world.road, dir });
  }
  const loader = new GLTFLoader(), texLoader = new THREE.TextureLoader();
  const kinds = [];
  for (const v of man.variants) {
    const [gltf, imp] = await Promise.all([loader.loadAsync(dir + v.glb), texLoader.loadAsync(dir + v.imposter)]);
    imp.colorSpace = THREE.SRGBColorSpace; imp.anisotropy = 4;
    const parts = [];
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      const leaf = /leaves/.test(o.name) || o.material.alphaTest > 0 || o.material.transparent;
      const m = o.material;
      if (leaf) {
        m.alphaTest = 0.5; m.transparent = false; m.side = THREE.DoubleSide; m.color.setRGB(...(v.tint || [1, 1, 1]));
        m.onBeforeCompile = (sh) => { THREE.Material.prototype.onBeforeCompile.call(m, sh); addLeafLight(sh); };
        m.customProgramCacheKey = () => 'pg-leaf';
      }
      m.roughness = 0.85; m.metalness = 0;
      o.updateWorldMatrix(true, false);
      const geo = o.geometry.clone().applyMatrix4(o.matrixWorld);
      if (leaf) {
        // leaf cards lit as one round crown: each card's normal points out from the crown's middle (a common
        // trick for card foliage), so the sun side is bright and the far side darker instead of every card flat
        geo.computeBoundingBox(); const c = new THREE.Vector3(); geo.boundingBox.getCenter(c);
        const P = geo.attributes.position, N = geo.attributes.normal, t = new THREE.Vector3();
        for (let i = 0; i < P.count; i++) { t.set(P.getX(i) - c.x, (P.getY(i) - c.y) * 0.8 + 0.3, P.getZ(i) - c.z).normalize(); N.setXYZ(i, t.x, t.y, t.z); }
        N.needsUpdate = true;
      }
      const im = new THREE.InstancedMesh(geo, m, MAXN.near);
      im.userData.leaf = leaf; if (leaf) im.setColorAt(0, new THREE.Color(1, 1, 1));
      im.count = 0; im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; im.name = 'tree-' + v.id + (leaf ? '-leaves' : '-trunk');
      scene.add(im); parts.push(im);
    });
    const card = new THREE.PlaneGeometry(v.side, v.side); card.translate(0, v.centerZ, 0);
    const far = new THREE.InstancedMesh(card, imposterMaterial(imp, v.views, v.tint), MAXN.far);
    far.setColorAt(0, new THREE.Color(1, 1, 1));
    far.count = 0; far.frustumCulled = false; far.castShadow = false; far.receiveShadow = false; far.name = 'tree-' + v.id + '-far';
    scene.add(far);
    const k = { ...v, parts, far };
    (world.variants[v.kind] ||= []).push(k); kinds.push(k);
  }

  // layer 4c: stones (rocks.json, Infinigen boulders cut down by tools/vegetation/bake_rock.py). Each rock file
  // holds a ~500-triangle stone and a ~100-triangle one; the light one serves far stones and the pebbles.
  const rockKinds = [];
  let rman = null;
  if (new URLSearchParams(globalThis.location?.search || '').get('rocks') !== 'off')   // ?rocks=off: no stones (the stone eye compares)
    try { const r = await fetch(dir + 'rocks.json'); if (r.ok) rman = await r.json(); } catch { rman = null; }
  for (const v of (rman ? rman.variants : [])) {
    const gltf = await loader.loadAsync(dir + v.glb);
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
      im.frustumCulled = false; im.name = 'tree-rock-' + v.id + '-' + label; scene.add(im); return im;
    };
    rockKinds.push({ ...v, near: make(meshes.big, 800, true, 'near'), far: make(meshes.small, 2500, false, 'far'),
      pebbles: make(meshes.small, 4000, false, 'pebbles', 0.7) });   // pebbles darker still: small bright specks read as litter
  }
  world.rocks = rockKinds;
  const STILL = new URLSearchParams(globalThis.location?.search || '').has('view');   // snapshots: no wind, so two shots of a spot match
  const rcache = new Map(), pcache = new Map(), EU = new THREE.Euler();

  // cells near the car, cached so a cell is worked out once while it stays in range
  const cache = new Map();
  let lastCell = null;
  const COL = new THREE.Color(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), SC = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  function update(x, y, force = false) {
    if (grass) grass.update(STILL ? 0 : performance.now() / 1000);
    const ci = Math.floor(x / CELL), cj = Math.floor(y / CELL), key = ci + ',' + cj;
    if (!force && key === lastCell) return; lastCell = key;
    const R = Math.ceil(FAR / CELL) + 1, keep = new Set();
    for (const k of kinds) { for (const p of k.parts) p.count = 0; k.far.count = 0; }
    let nNear = 0, nFar = 0;
    for (let i = ci - R; i <= ci + R; i++) for (let j = cj - R; j <= cj + R; j++) {
      const dx = (i + 0.5) * CELL - x, dy = (j + 0.5) * CELL - y, dc = Math.hypot(dx, dy);
      if (dc > FAR + CELL) continue;
      const kk = i + ',' + j; keep.add(kk);
      let L = cache.get(kk); if (!L) { L = cellTrees(world, i, j, man.seed || 1); cache.set(kk, L); }
      for (const t of L) {
        const d = Math.hypot(t.x - x, t.y - y); if (d > FAR) continue;
        const k = world.variants[t.kind][t.v];
        Q.setFromAxisAngle(UP, t.yaw); P.set(t.x, t.z - BASE - 0.1, -t.y); SC.setScalar(t.scale * (k.scale || 1));
        M.compose(P, Q, SC);
        // each tree a little different in leaf colour (age, light, dust), fixed by its place
        const vr = ((Math.sin(t.x * 12.9898 + t.y * 78.233) * 43758.5453) % 1 + 1) % 1;
        COL.setRGB(0.82 + 0.3 * vr, 0.86 + 0.22 * vr, 0.8 + 0.3 * ((vr * 7.3) % 1));
        if (d < NEAR) { if (k.parts[0].count < MAXN.near) { for (const p of k.parts) { p.setMatrixAt(p.count, M); if (p.userData.leaf) p.setColorAt(p.count, COL); p.count++; } nNear++; } }
        else if (k.far.count < MAXN.far) { k.far.setMatrixAt(k.far.count, M); k.far.setColorAt(k.far.count, COL); k.far.count++; nFar++; }
      }
    }
    for (const kk of cache.keys()) if (!keep.has(kk)) cache.delete(kk);
    // stones and pebbles, the same way
    if (rockKinds.length) {
      for (const k of rockKinds) { k.near.count = 0; k.far.count = 0; k.pebbles.count = 0; }
      const RR = Math.ceil(ROCK_FAR / CELL) + 1, rkeep = new Set(), pkeep = new Set();
      const put = (im, t, sink) => {
        EU.set(t.tilt, t.yaw, t.tilt * 0.6); Q.setFromEuler(EU);
        P.set(t.x, t.z - BASE - sink, -t.y); SC.setScalar(t.scale); M.compose(P, Q, SC);
        const vr = ((Math.sin(t.x * 91.17 + t.y * 47.71) * 43758.5453) % 1 + 1) % 1;   // each stone a little lighter or darker
        COL.setRGB(0.8 + 0.35 * vr, 0.8 + 0.33 * vr, 0.8 + 0.3 * vr);
        im.setMatrixAt(im.count, M); im.setColorAt(im.count, COL); im.count++;
      };
      for (let i = ci - RR; i <= ci + RR; i++) for (let j = cj - RR; j <= cj + RR; j++) {
        const dc = Math.hypot((i + 0.5) * CELL - x, (j + 0.5) * CELL - y);
        if (dc > ROCK_FAR + CELL) continue;
        const kk = i + ',' + j; rkeep.add(kk);
        let L = rcache.get(kk); if (!L) { L = cellRocks(world, i, j, man.seed || 1); rcache.set(kk, L); }
        for (const t of L) {
          const d = Math.hypot(t.x - x, t.y - y); if (d > ROCK_FAR) continue;
          const k = rockKinds[t.v], sink = 0.12 * t.scale * (k.size ? k.size[2] : 1.5);   // bury the stone's foot a little, so it sits in the ground
          if (d < ROCK_NEAR) { if (k.near.count < 800) put(k.near, t, sink); } else if (k.far.count < 2500) put(k.far, t, sink);
        }
        if (dc > PEBBLE_R + CELL) continue;
        pkeep.add(kk);
        let Lp = pcache.get(kk); if (!Lp) { Lp = cellPebbles(world, i, j, man.seed || 1); pcache.set(kk, Lp); }
        for (const t of Lp) {
          if (Math.hypot(t.x - x, t.y - y) > PEBBLE_R) continue;
          const k = rockKinds[t.v]; if (k.pebbles.count < 4000) put(k.pebbles, t, 0.2 * t.scale * (k.size ? k.size[2] : 1.5));
        }
      }
      for (const kk of rcache.keys()) if (!rkeep.has(kk)) rcache.delete(kk);
      for (const kk of pcache.keys()) if (!pkeep.has(kk)) pcache.delete(kk);
      let nr = 0, np = 0;
      for (const k of rockKinds) for (const im of [k.near, k.far, k.pebbles]) {
        im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true;
        if (im === k.pebbles) np += im.count; else nr += im.count;
      }
      stats.rocks = nr; stats.pebbles = np;
    }
    for (const k of kinds) { for (const p of k.parts) { p.instanceMatrix.needsUpdate = true; if (p.instanceColor) p.instanceColor.needsUpdate = true; }
      k.far.instanceMatrix.needsUpdate = true; k.far.instanceColor.needsUpdate = true; }
    stats.near = nNear; stats.far = nFar;
  }
  const stats = { near: 0, far: 0 };
  return { update, stats, world, kinds, grass, seed: man.seed || 1 };
}
