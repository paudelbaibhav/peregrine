// The baked land as the car drives on it (step 3 of the whole-map plan: driving on the real land).
// Plain maths, no three.js, so the game and the physics bundle read the same ground.
// The heights are the Blender terrain bake (terrain/terrain.json + height_near.f32 / height_far.f32). The land is drawn
// as a grid of two triangles per cell (terrain.js gridMesh: a-b-c and b-d-c), so this reads the height on those same
// triangles, not a smooth blend: what the tyres touch is exactly the surface you see.
// Coordinates: x east, y north, heights in metres above sea level (BASE + the baked value), as trackmesh.js heightAt.
import { BASE } from './trackmesh.js';
import { WORLD } from './world.js';
import { addRelief, unpackHills, HILLS_FILE } from './hills.js';
import { unpackLand, landAt } from './landgrid.js';

export function makeGround(meta, near, far, hills = null) {
  const N = meta.near, F = meta.far;
  const inGrid = (G, x, y) => x >= G.minX && x <= G.minX + (G.nx - 1) * G.step && y >= G.minY && y <= G.minY + (G.ny - 1) * G.step;
  // height and slope (dh/dx, dh/dy) on the triangle under (x, y)
  const wide = F.low !== undefined;                                                     // (the wide land of landgrid.js: its cells are cut the way its triangles run)
  function tri(G, H, x, y) {
    const fx = Math.max(0, Math.min(G.nx - 1.000001, (x - G.minX) / G.step)), fy = Math.max(0, Math.min(G.ny - 1.000001, (y - G.minY) / G.step));
    if (wide && G === F) return landAt(G, H, fx, fy);
    const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, k = j * G.nx + i;
    const a = H[k], b = H[k + 1], c = H[k + G.nx], d = H[k + G.nx + 1];
    if (u + v <= 1) return { h: a + u * (b - a) + v * (c - a), gx: (b - a) / G.step, gy: (c - a) / G.step };
    return { h: d + (1 - u) * (c - d) + (1 - v) * (b - d), gx: (d - c) / G.step, gy: (d - b) / G.step };
  }
  const land = (x, y) => (inGrid(N, x, y) ? tri(N, near, x, y) : tri(F, far, x, y));
  // (Dec 22) and the hills' own relief on top (hills.js): zero wherever the car can go
  const at = hills ? (x, y) => addRelief(hills, x, y, land(x, y)) : land;
  return {
    hills, plain: (x, y) => BASE + land(x, y).h,      // plain: the land before its hills were carved (where the farms and houses were placed)
    height: (x, y) => BASE + at(x, y).h,
    // { h (m above sea level), gx, gy (rise per metre east and north) }
    sample: (x, y) => { const r = at(x, y); r.h += BASE; return r; },
  };
}

// Node only: load the bake from the terrain folder (the tests and tools use this; the game builds it from terrain.js).
// base: true reads the Blender bake as it came (before tools/edges/shape_land.mjs shaped the land behind the
// boundaries): the boundary plan is worked out from that, so shaping never feeds back into the plan.
// hills: false leaves out the carved hills (hills.js).
export async function loadGroundNode(dir = new URL(WORLD.files.land, import.meta.url).pathname, { base = false, hills = true } = {}) {
  const fs = await import('node:fs');
  if (!fs.existsSync(dir + 'terrain.json')) return null;
  const meta = JSON.parse(fs.readFileSync(dir + 'terrain.json'));
  const zlib = await import('node:zlib'), f32 = (f) => new Float32Array(fs.readFileSync(dir + f).buffer.slice(0));
  let relief = null;
  if (hills && !base && fs.existsSync(dir + HILLS_FILE)) { const { readPNG } = await import('./pngread.js');
    relief = unpackHills(await readPNG(new Uint8Array(fs.readFileSync(dir + HILLS_FILE)), async (b) => new Uint8Array(zlib.inflateSync(b))), meta.near); }
  return makeGround(meta, f32(base && meta.near.base ? meta.near.base : meta.near.file), meta.far.low === undefined ? f32(meta.far.file) : unpackLand(new Uint8Array(zlib.inflateSync(fs.readFileSync(dir + meta.far.file))), meta.far.low).H, relief);
}
