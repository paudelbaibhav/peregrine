// Step 10 of the whole-map plan: plants behind the edges, so a boundary never ends on bare ground. Shrubs behind every
// natural boundary (boulder lines, the forest edge, river banks, the tops of rock faces, outcrops and terraces, the goat
// pens), ferns thick along the forest edge and on the shaded (north-facing) tops of cuts, dry branches lying at the
// forest's foot. All of it stands past the boundary line, where the car never goes (so nothing to drive through), out
// of the farm pieces, the river and the Himalaya view. His Poly Haven scans (fill/plants, tools/fill/make_plant_kit.py),
// their own textures and cut-out leaves, a near and a far version each, instanced round the camera.
//   ?plants=off   none
import { createSpots } from './engine/spots.js';
import { openModel } from './engine/shapes.js';
import { BASE } from './trackmesh.js';
import { inVista, vistas } from './vegplace.js';
import { S as SCENE } from './scenery.js';
import { small } from './smallfiles.js';
import { made } from './engine/made.js';

export const PLANT_RULES = {
  // per boundary kind: [plant, every m along the line, nearest and farthest m past it, scale range]
  kinds: {
    boulders: [['shrub', 7, 1.5, 6, [0.7, 1.2]]],
    forest: [['fern', 2.6, 0.6, 5, [0.8, 1.4]], ['shrub', 9, 2, 7, [0.8, 1.3]], ['branches', 14, 0.4, 2.5, [0.8, 1.3]]],
    riverbank: [['shrub', 8, 2, 6, [0.7, 1.1]], ['fern', 6, 1, 4, [0.7, 1.1]]],
    rock: [['shrub', 9, 1.5, 4, [0.6, 1.0]]], outcrop: [['shrub', 8, 1.5, 5, [0.6, 1.1]]],
    terrace: [['shrub', 11, 1.2, 3, [0.6, 1.0]]], pen: [['shrub', 10, 1.5, 4, [0.6, 1.0]]],
  },
  shadedFern: 0.35,     // on a cut's top facing north (the slope's down side to the north), ferns this much as thick again
  near: SCENE.plants.near, far: SCENE.plants.far, every: 6,     // m: near version within, far version within, rebuild every
};

const hash = (a, b) => { let h = Math.imul(a * 2654435761 + b * 40503 + 7, 2246822519) >>> 0; h = (h ^ (h >>> 13)) >>> 0; h = Math.imul(h, 3266489917) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// track: with ground and the edge plan; height(x,y); avoid(x,y): true inside a farm piece. Returns [{ plant, x, y, z, yaw, s }]
export function placePlants(track, height, avoid = null, riverPts = []) {
  const P = track.points, n = P.length, V = vistas(track), out = [];
  // spatial hash of the centre line, each point with the larger of its two boundary offsets
  const CELL = 40, grid = new Map(), key = (a, b) => a * 100003 + b;
  P.forEach((q, k) => { const kk = key(Math.floor(q.x / CELL), Math.floor(q.y / CELL)); if (!grid.has(kk)) grid.set(kk, []); grid.get(kk).push(k); });
  const pastAll = (x, y) => { const a = Math.floor(x / CELL), b = Math.floor(y / CELL);
    for (let u = a - 1; u <= a + 1; u++) for (let v = b - 1; v <= b + 1; v++) for (const k of grid.get(key(u, v)) || []) { const r = P[k]; if (Math.hypot(r.x - x, r.y - y) < Math.max(r.wallL ?? r.wall, r.wallR ?? r.wall) + 0.6) return false; }
    return true; };
  const nearRiver = (x, y) => { for (const p of riverPts) if (Math.abs(p.x - x) < 14 && Math.hypot(p.x - x, p.y - y) < 14) return true; return false; };
  for (const side of [1, -1]) {
    const carry = {};   // metres to the next plant of each kind, along the line
    for (let i = 0; i < n; i++) {
      const q = P[i], kind = side > 0 ? q.edgeL : q.edgeR, rules = PLANT_RULES.kinds[kind];
      if (!rules || (side > 0 ? q.openL : q.openR)) { for (const k in carry) carry[k] = 0; continue; }
      const wall = side > 0 ? q.wallL : q.wallR, nx = -Math.sin(q.heading) * side, ny = Math.cos(q.heading) * side;
      for (const [plant, every, dmin, dmax, [s0, s1]] of rules) {
        const key = plant + every;
        carry[key] = (carry[key] ?? hash(i, side) * every) - 1;
        if (carry[key] > 0) continue;
        carry[key] += every * (0.6 + 0.8 * hash(i * 3 + 1, side + 5));
        const d = wall + dmin + (dmax - dmin) * hash(i, 17 + side), along = (hash(i, 23) - 0.5) * 0.8;
        const x = q.x + nx * d + Math.cos(q.heading) * along, y = q.y + ny * d + Math.sin(q.heading) * along;
        if ((avoid && avoid(x, y)) || (track.home && track.home.covers(x, y, 1.2)) || inVista(V, x, y) || nearRiver(x, y)) continue;
        // never on the near side of another part of the road (a switchback's next leg): past its boundary too
        if (!pastAll(x, y) || (track.net && track.net.roadGap(x, y) < 3)) continue;
        const s = s0 + (s1 - s0) * hash(i, 31 + side);
        // the shrub scan is a long low bush (2.6 m by 0.4 m tall): it runs along the line, like the scrub that grows there
        const yaw = plant === 'shrub' ? q.heading + (hash(i, 41 + side) - 0.5) * 0.7 : hash(i, 41 + side) * Math.PI * 2;
        out.push({ plant, x, y, z: height(x, y) - (plant === 'branches' ? 0.05 : 0.08), yaw, s: plant === 'shrub' ? s * 1.7 : s, i, side });
        // ferns crowd on the shaded tops of cuts (the land past the line falling away to the north)
        if (plant === 'fern' || kind === 'rock') {
          const e = 2, gy = (height(x, y + e) - height(x, y - e)) / (2 * e);
          if (gy > 0.15 && hash(i, 53) < PLANT_RULES.shadedFern && pastAll(x + 1.1, y - 0.7)) out.push({ plant: 'fern', x: x + 1.1, y: y - 0.7, z: height(x + 1.1, y - 0.7) - 0.08, yaw: hash(i, 59) * 6.28, s: s * 0.9, i, side });
        }
      }
    }
  }
  return out;
}

// browser: load the plants and draw them instanced, near and far versions round the camera
export async function loadPlants({ renderer = null, scene, camera, track, avoid = null, riverPts = [], dir = './fill/plants/' }) {
  const THREE = await import('three');
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const { squeezePictures } = await import('./engine/modelpics.js'), { leafMaterial } = await import('./leafcut.js'), { meshCopies } = await import('./cull.js');
  let kit;
  try { kit = (await (await fetch(dir + 'plants.json')).json()).plants; } catch { return null; }
  const height = track.ground && track.ground.height;
  if (!height) return null;
  const items = made('plants.items', () => placePlants(track, height, avoid, riverPts).filter((p) => kit[p.plant]));
  const loader = new GLTFLoader(), models = {}, spots = createSpots(items, (p) => [p.x, p.y]);
  for (const name of Object.keys(kit)) {
    const g = await openModel(loader, small(`${dir}${name}.glb`)); if (renderer) { const L = []; g.scene.traverse((o) => { if (o.isMesh) L.push(o.material); }); await squeezePictures(renderer, L, small(`${dir}${name}.glb`)); }
    models[name] = {};
    g.scene.traverse((o) => {
      if (!o.isMesh) return;
      const lod = o.name.endsWith('far') ? 'far' : 'near', count = spots.most(PLANT_RULES.far, (p) => p.plant === name);
      const m = o.material; m.side = THREE.DoubleSide; if (m.transparent || m.alphaTest > 0 || m.map) { m.alphaTest = Math.max(m.alphaTest, 0.45); m.transparent = false; m.depthWrite = true; if (m.map) leafMaterial(m); }
      const im = new THREE.InstancedMesh(o.geometry, m, Math.max(1, count));
      im.count = 0; im.castShadow = lod === 'near'; im.receiveShadow = true; im.name = `plants-${name}-${lod}`;
      scene.add(im); models[name][lod] = im;
    });
    // only the copies in view (cull.js); the shadow from the lighter model
    for (const lod of Object.keys(models[name])) models[name][lod] = [models[name][lod], lod];
    const light = models[name].far ? models[name].far[0].geometry : null;
    for (const lod of Object.keys(models[name])) models[name][lod] = meshCopies(models[name][lod][0], { scene, camera, shadow: light, soft: true });
  }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), T = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const mats = items.map((p) => { Q.setFromAxisAngle(UP, p.yaw); S.setScalar(p.s); T.set(p.x, p.z - BASE, -p.y); return M.compose(T, Q, S).clone(); });
  let lx = Infinity, lz = Infinity;
  function update(cx, cz) {
    if (Math.hypot(cx - lx, cz - lz) < PLANT_RULES.every) return;
    lx = cx; lz = cz;
    for (const n in models) for (const l in models[n]) models[n][l].count = 0;
    spots.near(cx, -cz, PLANT_RULES.far).forEach((k) => {
      const p = items[k], d = Math.hypot(p.x - cx, -p.y - cz), lod = d < PLANT_RULES.near ? 'near' : d < PLANT_RULES.far ? 'far' : null;
      const im = lod && models[p.plant][lod]; if (!im) return;
      im.add(mats[k]);
    });
    for (const n in models) for (const l in models[n]) models[n][l].changed();
  }
  return { update, items };
}
