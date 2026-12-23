// Step 11 of the whole-map plan, redone on Dec 22 from real heights: the far world. The baked land is only about 3 x 3 km;
// past it the valley is closed in by the hills that really stand in Helambu, a valley under the Langtang and
// Jugal ranges (tools/far/place.json), with villages on the gentler ground, and the high Himalaya stands close to the north. The heights and the pictures are baked from the Copernicus GLO-30 files (himalaya.js, tools/far/).
//   ?far=old  keeps the old sawtooth ridge and no hills
import * as THREE from 'three';
import { S as SCENE } from './scenery.js';

export const FAR = {
  rimOut: 30000,          // the hills reach 30 km out (the range starts at 27)
  rimBlend: 1400,         // metres over which the baked land's edge turns into the real land
  villages: 60, villageHouses: 26,
};

function hash2(i, j) { let h = (i * 374761393 + j * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// the hills: a ring of rows round the baked land, from its edge out to 30 km, on the baked heights
function buildRim(meta, heightAt, BASE, hills) {
  const b = meta.bounds, cx = (b.minX + b.maxX) / 2, cy = (b.minY + b.maxY) / 2;
  const NA = hills.around, NR = hills.rings, POW = hills.pow, OUT = hills.out;
  const H = new Float32Array(NA * NR), XY = new Float32Array(NA * NR * 2), S = new Float32Array(NA * NR), R0 = new Float32Array(NA);
  for (let a = 0; a < NA; a++) {
    const th = (a / NA) * Math.PI * 2, ux = Math.cos(th), uy = Math.sin(th);
    // where the ray from the middle leaves the baked land (one far cell inside it, so the land covers the seam)
    const r0 = Math.min((b.maxX - cx) / Math.max(Math.abs(ux), 1e-9), (b.maxY - cy) / Math.max(Math.abs(uy), 1e-9)) - 18; R0[a] = r0;
    const edge = heightAt(cx + ux * r0, cy + uy * r0) - BASE - 1.5;
    for (let k = 0; k < NR; k++) {
      const s = OUT * Math.pow(k / (NR - 1), POW), v = a * NR + k;
      H[v] = edge + (hills.heights[v] * hills.unit - edge) * smooth(0, FAR.rimBlend, s);
      XY[v * 2] = cx + ux * (r0 + s); XY[v * 2 + 1] = cy + uy * (r0 + s); S[v] = s;
    }
  }
  // (one more column than there are bearings: the picture's last edge meets its first)
  const n = (NA + 1) * NR, pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), up = new Int8Array(n * 3), idx = [];
  // where the range's own mesh stands (himalaya.js) the ring stops just past the place it starts
  const gone = (a, k) => { if (!hills.cut) return false; const [r, b0, b1] = hills.cut, v = (a % NA) * NR + k, b = Math.atan2(XY[v * 2] - cx, XY[v * 2 + 1] - cy) * 180 / Math.PI; return R0[a % NA] + S[v] > r && b > b0 && b < b1; };
  const by = SCENE.far.rim;                                  // (Low and Lite: every second or third point of the ring; the same points otherwise)
  for (let a = 0; a <= NA; a++) for (let k = 0; k < NR; k++) {
    const v = (a % NA) * NR + k, w = a * NR + k;
    pos[w * 3] = XY[v * 2]; pos[w * 3 + 1] = H[v]; pos[w * 3 + 2] = -XY[v * 2 + 1]; uv[w * 2] = a / NA; uv[w * 2 + 1] = k / (NR - 1); up[w * 3 + 1] = 127;
    if (by === 1) { if (a < NA && k < NR - 1 && !(gone(a, k) && gone(a + 1, k))) idx.push(w, w + 1, w + NR, w + NR, w + 1, w + NR + 1); }
    else if (a % by === 0 && k % by === 0 && a < NA && k < NR - 1) { const a2 = Math.min(NA, a + by), k2 = Math.min(NR - 1, k + by), x = a2 * NR; if (!(gone(a, k) && gone(a2, k))) idx.push(w, a * NR + k2, x + k, x + k, a * NR + k2, x + k2); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(up, 3, true));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
  // the mesh's own surface at a world point (bilinear in the ring's rows: what you see, not the height file)
  function surface(x, y) {
    const af = ((Math.atan2(y - cy, x - cx) / (Math.PI * 2)) * NA + NA) % NA, a0 = Math.floor(af), a1 = (a0 + 1) % NA, fa = af - a0;
    const at = (a) => {
      const s = Math.max(0, Math.hypot(x - cx, y - cy) - R0[a]), kf = Math.min(NR - 1.001, (NR - 1) * Math.pow(s / OUT, 1 / POW));
      const k = Math.floor(kf), t = kf - k; return H[a * NR + k] * (1 - t) + H[a * NR + k + 1] * t;
    };
    return at(a0) * (1 - fa) + at(a1) * fa;
  }
  return { geo, H, XY, S, NA, NR, cx, cy, surface };
}

// villages: whitewashed and ochre houses with tin and tile roofs in clusters on the gentle slopes of the rim, 1-9 km out
function buildVillages(rim) {
  const { H, XY, S, NA, NR } = rim, spots = [];
  let tries = 0;
  for (let c = 0; c < FAR.villages && tries < 12000; tries++) {
    const a = Math.floor(hash2(tries, 7) * NA), k = Math.floor(hash2(tries, 9) * NR), v = a * NR + k;
    if (S[v] < 900 || S[v] > 9000) continue;
    const kp = a * NR + Math.min(NR - 1, k + 1), dr = Math.hypot(XY[kp * 2] - XY[v * 2], XY[kp * 2 + 1] - XY[v * 2 + 1]) || 1;
    if (Math.abs(H[kp] - H[v]) / dr > 0.28) continue;               // gentle ground only (terraced spurs)
    spots.push(v); c++;
  }
  const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, 0.5, 0);
  const n = spots.length * FAR.villageHouses, mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.9 }), n);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), colr = new THREE.Color();
  const WALLS = [[0.62, 0.6, 0.55], [0.55, 0.42, 0.25], [0.5, 0.3, 0.2], [0.62, 0.55, 0.45]];
  let u = 0;
  for (const [ci, v] of spots.entries()) {
    const x0 = XY[v * 2], y0 = XY[v * 2 + 1];
    for (let h = 0; h < FAR.villageHouses; h++) {
      const r = 220 * Math.sqrt(hash2(ci * 97 + h, 3)), t = hash2(ci * 97 + h, 5) * Math.PI * 2;
      const x = x0 + r * Math.cos(t), y = y0 + r * Math.sin(t);
      // stand each house on the rim's surface: nearest ring vertex height is close enough at this distance
      const w = 7 + 5 * hash2(ci, h), d = 5 + 3 * hash2(h, ci), tall = 5 + 4 * hash2(ci + h, 11);
      e.set(0, hash2(ci, h + 50) * Math.PI, 0); q.setFromEuler(e);
      m.compose(new THREE.Vector3(x, rim.surface(x, y) - 2, -y), q, new THREE.Vector3(w, tall + 2, d));
      mesh.setMatrixAt(u, m);
      const wc = WALLS[Math.floor(hash2(ci * 5, h) * WALLS.length)];
      mesh.setColorAt(u, colr.setRGB(wc[0], wc[1], wc[2]));
      u++;
    }
  }
  mesh.count = u; mesh.frustumCulled = false;
  return mesh;
}

// heightAt: the baked land's height (above the sea) at x east, y north; BASE: the world's zero
export function buildFarWorld({ meta, heightAt, BASE, hills, himalaya }) {
  const group = new THREE.Group(); group.name = 'far-world';
  const rim = buildRim(meta, heightAt, BASE, hills);
  const rimMesh = new THREE.Mesh(rim.geo, hills.material); rimMesh.name = 'rim'; rimMesh.frustumCulled = false;
  const villages = buildVillages(rim); villages.name = 'far-villages';
  group.add(rimMesh, villages); 
  // (the range is laid out from the same middle as the ring, so the two are one land where they meet)
  if (himalaya) { himalaya.position.set(rim.cx, 0, -rim.cy); himalaya.updateMatrix(); group.add(himalaya); }
  return { group, rim };
}
