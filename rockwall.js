// Dec 21 (his look at the mountain road: "unnatural and pointy... be smart, the best natural"): the rock walls above
// the mountain road are no longer a profile swept along the road (a flat grey slab with a flat top and square ends).
// Each wall is its own mesh, a fine grid over the face and on round over its top into the slope behind:
//   - the face leans back and bulges as weathered rock does, rounding over at the top into the hillside (no lip, no
//     flat plate), the hill's own land carrying on above it (tools/edges/shape_land.mjs);
//   - it is pushed back into the hill by layered noise: beds of rock (strata) a metre or so thick that stand out and
//     step back, vertical joints and cracks, and broken blocks, so no two metres look alike; never toward the road
//     (the car meets the same line as before, track.js; the rock stands 15 cm to 1.5 m behind it);
//   - each wall rises out of the ground at its ends over its last metres and runs a few metres past them under the land;
//   - painted from the three sides in world space with his cliff and rock scans (edges/tex), the beds alternating,
//     darker in the cracks, moss on ledges and shaded faces, dry grass on the rounded top.
// Plain geometry here (Node can run it); the material needs three.js.
import { MOUNTAIN } from './edges.js';
import { BASE } from './trackmesh.js';
import { S as SCENE, PAINT_LITE } from './scenery.js';
import { cliffColumns } from './cliffs.js';
import { DRY_ROCK } from './drynorth.js';

const NET_STEP = 2.2;      // (the network's cuts are 6 km long: a coarser grid than the lap's 800 m)
export const ROCKWALL = { step: 0.5 * SCENE.land.rockwall, rowH: 0.45 * SCENE.land.rockwall, foot: -0.9, capRows: 7, capReach: 9.0, push: 1.25, nearFoot: 0.15, run: 4 };

// value noise in 3D (deterministic), 0..1
function h3(i, j, k) { let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ Math.imul(k | 0, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function n3(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = x - i, v = y - j, w = z - k;
  const su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v), sw = w * w * (3 - 2 * w);
  const L = (a, b, t) => a + (b - a) * t;
  return L(L(L(h3(i, j, k), h3(i + 1, j, k), su), L(h3(i, j + 1, k), h3(i + 1, j + 1, k), su), sv),
           L(L(h3(i, j, k + 1), h3(i + 1, j, k + 1), su), L(h3(i, j + 1, k + 1), h3(i + 1, j + 1, k + 1), su), sv), sw);
}
const fbm = (x, y, z) => 0.5 * n3(x, y, z) + 0.28 * n3(x * 2.03 + 11, y * 2.03, z * 2.03) + 0.14 * n3(x * 4.1, y * 4.1 + 7, z * 4.1) + 0.08 * n3(x * 8.3, y * 8.3, z * 8.3 + 3);
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// which points' wall is drawn here (instead of road.js' swept profile): rock on the mountain road
export const isRockWall = (q, side) => q.section === 'mountain' && q.s >= MOUNTAIN.from && q.s < MOUNTAIN.to && (side > 0 ? q.edgeL : q.edgeR) === 'rock' && !(side > 0 ? q.openL : q.openR);

// how far the rock surface stands behind the wall line at a world point on the face (m, >= 0), up = m above the foot
function recess(x, y, z, up, h) {
  const u = Math.max(0, Math.min(1, up / Math.max(h, 1)));
  const amp = ROCKWALL.nearFoot + ROCKWALL.push * sm(0.08, 0.45, u);
  const warp = fbm(x * 0.05, y * 0.05, z * 0.05);
  const beds = (z * 0.72 + warp * 2.2) % 1;                          // the rock's beds: each steps back at its base
  const bed = sm(0.0, 0.18, beds < 0 ? beds + 1 : beds) * 0.35;
  const joint = Math.pow(1 - Math.abs(n3(x * 0.32, y * 0.32, z * 0.06) * 2 - 1), 10);   // vertical joints
  const block = fbm(x * 0.22, y * 0.22, z * 0.3);
  return ROCKWALL.nearFoot * 0.5 + amp * (0.55 * block + bed) + 0.7 * joint * sm(0.05, 0.3, u);
}

// The meshes for every rock wall on the mountain road. ground(x, y): the land (m above the sea).
// Returns { pos, nrm (filled by the caller), idx, wet } in three.js world space.
export function buildRockWalls(track, ground) {
  const P = track.points, n = P.length, out = { pos: [], idx: [] };
  for (const side of [1, -1]) {
    // runs of rock wall on this side
    const runs = []; let a = -1;
    for (let i = 0; i <= n; i++) { const on = i < n && isRockWall(P[i], side); if (on && a < 0) a = i; if (!on && a >= 0) { runs.push([a, i - 1]); a = -1; } }
    for (const [i0, i1] of runs) {
      // stations every `step` m, from a few metres before the run to a few after (there the wall sinks into the land)
      const st = [];
      for (let s = i0 - ROCKWALL.run; s <= i1 + ROCKWALL.run; s += ROCKWALL.step) {
        const k = Math.floor(s), f = s - k, A = P[(k + n) % n], B = P[(k + 1 + n) % n];
        const ha = (side > 0 ? A.wallHL : A.wallHR) ?? 3, hb = (side > 0 ? B.wallHL : B.wallHR) ?? 3;
        const wa = side > 0 ? A.wallL : A.wallR, wb = side > 0 ? B.wallL : B.wallR;
        const hd = A.heading + Math.atan2(Math.sin(B.heading - A.heading), Math.cos(B.heading - A.heading)) * f;
        const inside = Math.min(s - i0, i1 - s);                                   // m into the run (negative: past its end)
        const sink = sm(-ROCKWALL.run, 1.5, inside);
        st.push({ x: A.x + (B.x - A.x) * f, y: A.y + (B.y - A.y) * f, hd, w: wa + (wb - wa) * f + (1 - sink) * 0.8, h: Math.max(0.3, (ha + (hb - ha) * f) * sink) });
      }
      wall(st, side);
    }
  }
  // the cuts of the roads past the lap (netside.js rockCut), the same rock
  for (const r of (track.side && track.side.rocks) || []) { const Q = r.R.points, m = Q.length, st = []; for (let s = r.a - ROCKWALL.run; s <= r.b + ROCKWALL.run; s += ROCKWALL.step * NET_STEP) {
    const k = Math.floor(s), f = s - k, at = (i) => Q[r.R.closed ? ((i % m) + m) % m : Math.max(0, Math.min(m - 1, i))], A = at(k), B = at(k + 1), c = Math.max(r.a, Math.min(r.b, s)) - r.a, g = Math.floor(c), e = c - g, v = (L) => L[g] + ((L[g + 1] ?? L[g]) - L[g]) * e, sink = sm(-ROCKWALL.run, 1.5, Math.min(s - r.a, r.b - s));
    st.push({ x: A.x + (B.x - A.x) * f, y: A.y + (B.y - A.y) * f, hd: A.heading + Math.atan2(Math.sin(B.heading - A.heading), Math.cos(B.heading - A.heading)) * f, w: v(r.out) + (1 - sink) * 0.9, h: Math.max(0.3, v(r.h) * sink) }); }
    wall(st, r.side); }
  // the cliffs of the dry north and the gorge (cliffs.js): columns of points, one face between each two
  if (track.net && track.ground) for (const cols of cliffColumns(track, ROCKWALL.step / 0.5)) { const base = out.pos.length / 3, m = cols[0].length; for (const c of cols) for (const p of c) out.pos.push(p[0], p[2] - BASE, -p[1]); for (let c = 0; c + 1 < cols.length; c++) for (let r = 0; r + 1 < m; r++) { const a = base + c * m + r, b = a + m; out.idx.push(a, b, a + 1, a + 1, b, b + 1); } }
  return out;
  function wall(st, side) {
      const rows = [];
      for (const S of st) {
        const nx = -Math.sin(S.hd) * side, ny = Math.cos(S.hd) * side;            // away from the road
        const fx = S.x + nx * S.w, fy = S.y + ny * S.w, foot = ground(fx, fy);
        const h = S.h, row = [];
        // the face: from under the land up to the top, leaning back and bulging (u: 0 foot .. 1 top)
        const nFace = Math.max(6, Math.ceil((h - ROCKWALL.foot) / ROCKWALL.rowH));
        const lean = (u) => h * (0.03 + 0.12 * u + 0.16 * u * u * u);
        const prof = [];
        for (let r = 0; r <= nFace; r++) { const up = ROCKWALL.foot + (h - ROCKWALL.foot) * r / nFace, u = Math.max(0, up / h); prof.push([lean(u), up, true]); }
        // over the top: rounding back into the hillside, then tucked under the land
        const o0 = lean(1);
        for (let r = 1; r <= ROCKWALL.capRows; r++) {
          const t = r / ROCKWALL.capRows, o = o0 + ROCKWALL.capReach * t;
          let up = h + 0.45 * h ** 0.5 * Math.sin(t * Math.PI * 0.5) * (1 - 0.35 * t);
          if (r === ROCKWALL.capRows) up = Math.min(up, ground(fx + nx * o, fy + ny * o) - foot - 0.4);
          prof.push([o, up, false]);
        }
        for (const [o, up, face] of prof) {
          let x = fx + nx * o, y = fy + ny * o, z = foot + up;
          if (face) { const d = recess(x, y, z, up, h); x += nx * d; y += ny * d; }
          else { z += (fbm(x * 0.15, y * 0.15, 3.1) - 0.5) * 0.9; }
          row.push(out.pos.length / 3);
          out.pos.push(x, z - BASE, -y);
        }
        rows.push(row);
      }
      // join the rows (they can differ in length where the wall's height changes: join the common rows from the top)
      for (let r = 0; r < rows.length - 1; r++) {
        const A = rows[r], B = rows[r + 1];
        const m = Math.min(A.length, B.length), ea = A.length - m, eb = B.length - m;
        for (let c = 0; c < m - 1; c++) {
          const a0 = A[ea + c], a1 = A[ea + c + 1], b0 = B[eb + c], b1 = B[eb + c + 1];
          if (side < 0) out.idx.push(a0, a1, b0, a1, b1, b0); else out.idx.push(a0, b0, a1, a1, b0, b1);
        }
        // the extra rows at the foot of the taller one: fan them to the shorter one's foot
        const [L, eL, sh] = ea > eb ? [A, ea, B[eb]] : [B, eb, A[ea]];
        for (let c = 0; c < eL; c++) { const p0 = L[c], p1 = L[c + 1];
          if ((ea > eb) !== (side > 0)) out.idx.push(p0, p1, sh); else out.idx.push(p0, sh, p1); }
      }
  }
}

// The material: his cliff and rock scans painted from the three sides (edges/tex via EK_GLSL), the two alternating by
// bed, darker in the hollows and cracks, moss on ledges and faces turned from the sun, dry grass on the rounded top.
export function rockWallMaterial(THREE, tex, EK_GLSL, kitUniforms, lite = null) {
  const uniforms = kitUniforms(tex);
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  m.onBeforeCompile = (shader) => {
    THREE.Material.prototype.onBeforeCompile.call(m, shader);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRwW; varying vec3 vRwN;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vRwW = (modelMatrix * vec4(transformed, 1.0)).xyz; vRwN = normalize(mat3(modelMatrix) * objectNormal);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vRwW; varying vec3 vRwN;
float rwRough; vec3 rwN;
${EK_GLSL}`)
      .replace('#include <map_fragment>', (lite ? lite.replace('  diffuseColor.rgb *= alb', DRY_ROCK.replace('DRY_WET', 'c.ao = 1.0;') + '  diffuseColor.rgb *= alb') : 0) || `
  vec3 Nw = normalize(vRwN);
  float bedN = ekNoise(vRwW * vec3(0.05, 0.6, 0.05));
  float cliffW = smoothstep(0.35, 0.65, bedN);                                   // the beds: cliff scan or rock scan
  EkOut c = ekTri(1.0, vRwW, Nw, 1.7), r = ekTri(0.0, vRwW, Nw, 4.1), mo = ekTri(3.0, vRwW, Nw, 2.3), gr = ekTri(6.0, vRwW, Nw, 0.7);
  vec3 alb = mix(r.alb, c.alb, cliffW); float rough = mix(r.rough, c.rough, cliffW); vec3 nn = normalize(mix(r.n, c.n, cliffW)); float ao = mix(r.ao, c.ao, cliffW);
  // a little warmer or greyer bed by bed, as layered gneiss and schist go
  alb *= mix(vec3(1.06, 1.0, 0.92), vec3(0.9, 0.93, 0.97), ekNoise(vRwW * vec3(0.02, 0.35, 0.02)));
  float ledge = smoothstep(0.55, 0.85, Nw.y), shade = smoothstep(0.3, -0.5, dot(Nw, normalize(vec3(-0.3, 0.2, 1.0))));
  float moss = clamp(0.6 * ledge + 0.35 * shade + 0.35 * ekNoise(vRwW * 0.6) - 0.4, 0.0, 1.0);
  alb = mix(alb, mo.alb, moss); rough = mix(rough, mo.rough, moss);
  float top = smoothstep(0.72, 0.9, Nw.y) * smoothstep(0.35, 0.6, ekNoise(vRwW * 0.25 + 3.0));   // dry grass where it rounds over
  alb = mix(alb, gr.alb, top); rough = mix(rough, gr.rough, top); nn = normalize(mix(nn, gr.n, top));
  alb *= mix(1.0, ao, 0.85);
  /*dry*/
  diffuseColor.rgb *= alb;
  rwRough = clamp(rough, 0.45, 1.0); rwN = nn;`.replace('/*dry*/', DRY_ROCK.replace('DRY_WET', 'rough = mix( rough, 0.28, wetK * ( 1.0 - 0.6 * wm ) );')))
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rwRough;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  normal = normalize((viewMatrix * vec4(rwN, 0.0)).xyz);`);
  };
  m.customProgramCacheKey = () => (lite ? 'peregrine-rockwall-lite' : 'peregrine-rockwall-2');
  return m;
}

export async function loadRockWalls({ scene, track, THREE, loadEdgeTextures, EK_GLSL, kitUniforms, renderer, still = null }) {
  if (!track.ground) return null;
  const tex = await loadEdgeTextures(renderer);
  if (!tex) return null;
  const mat = rockWallMaterial(THREE, tex, EK_GLSL, kitUniforms, PAINT_LITE ? (await import('./litepaint.js')).rockWallLite : null);
  if (still) { const mesh = still.use('rockwall', { material: mat }); scene.add(mesh); return { mesh }; }      // (built ahead: engine/squares.js)
  const G = buildRockWalls(track, track.ground.height);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(G.pos, 3));
  g.setIndex(G.idx); g.computeVertexNormals(); g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = 'rockwall'; mesh.castShadow = true; mesh.receiveShadow = true;
  scene.add(mesh);
  return { mesh, triangles: G.idx.length / 3 };
}
