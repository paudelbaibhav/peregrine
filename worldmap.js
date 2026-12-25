// The world seen from above, for the light (polish, lighting). Pure logic, no graphics: the game and the tests share it.
//
// One height map of everything that blocks the sky or the sun at the scale of a street or a hill: the land, plus every
// house and temple standing on it. Next to it, the height of the tree crowns over the land, and the colour of what
// you would see at each spot (land, road, walls, leaves). worldlight.js turns these into:
//   - far sun shadows (hills and houses past the range of the sun's shadow maps),
//   - sky blocking and bounce light ("world AO", as Far Cry and Assassin's Creed do it from a top-down height map),
//   - rough reflections of what stands around a spot (a street reflects its houses, not open sky).
//
// Grid: cells of MAP.step metres over the terrain's bounds, rows from the south (row 0 = minY), x east, y north.
// Heights are metres above BASE, so they are three.js' y directly.
import { allHouses } from './houses.js';

export const MAP = {
  step: 2,            // m, height map cell
  coarse: 4,          // m, colour map cell (and the light maps worldlight.js makes from it)
  eaves: 0.9,         // m the roofs reach past the walls (front and sides)
  roofMid: 1.6,       // m over the top of the walls: halfway up a pitched roof
  templeTop: 2.0,     // m over a temple's listed height, for its stacked roofs
  crown: 0.8,         // of a tree's crown width that blocks light (leaves are not a solid ball)
};

// Average colour (linear, 0..1) of each surface, measured from the game's own textures (Dec 20 2026: mean of each
// albedo texture, converted from sRGB). The light only needs a surface's average colour to know what it throws back.
export const ALBEDO = {
  grass: [0.167, 0.12, 0.025], soil: [0.144, 0.102, 0.061], rock: [0.087, 0.053, 0.019],
  gravel: [0.227, 0.19, 0.151], city: [0.178, 0.125, 0.09], wet: [0.10, 0.09, 0.08],
  road: { asphalt: [0.08, 0.077, 0.072], brick: [0.219, 0.099, 0.055], slabs: [0.118, 0.114, 0.105], gravel: [0.28, 0.233, 0.163], dirt: [0.23, 0.185, 0.13], sand: [0.36, 0.32, 0.25] },
  wall: { brick: [0.122, 0.043, 0.013], brick_old: [0.172, 0.057, 0.028], plaster: [0.393, 0.308, 0.186], plaster_rough: [0.315, 0.239, 0.145] },
  temple: [0.13, 0.06, 0.03],
  leaves: [0.05, 0.07, 0.025],
};

// world corners of a house (or temple) footprint, grown by the eaves: front left, front right, back right, back left
function grownFootprint(h, pad) {
  const tx = -h.ny, ty = h.nx, hw = h.width / 2 + pad, f0 = -pad, f1 = h.depth;
  return { tx, ty, hw, f0, f1 };
}

// Every opaque block as { x, y, nx, ny, width, depth, top (m above BASE), albedo }. houses: housemat's plan,
// kit: houses.json (variant heights). Temples are squares of 2 x half round their centre, as houses.js treats them.
export function blocksFromHouses(plan, kit, BASE) {
  const H = Object.fromEntries([...kit.variants, ...(kit.temples || [])].map((v) => [v.id, v.height]));
  const out = [];
  for (const h of allHouses(plan)) {
    out.push({ x: h.x, y: h.y, nx: h.nx, ny: h.ny, width: h.width, depth: h.depth, pad: MAP.eaves,
      top: h.base - BASE + (H[h.id] || 8) + MAP.roofMid, albedo: ALBEDO.wall[h.wall] || ALBEDO.wall.brick });
  }
  for (const t of plan.temples || []) {
    out.push({ x: t.x - t.nx * t.half, y: t.y - t.ny * t.half, nx: t.nx, ny: t.ny, width: 2 * t.half, depth: 2 * t.half, pad: 0.3,
      top: t.base - BASE + (H[t.id] || 10) + MAP.templeTop, albedo: ALBEDO.temple });
  }
  return out;
}

// ... and the first house with its garage (homestead.js), the same way
export function blocksFromHome(home, BASE) {
  if (!home) return []; const { vx, vy } = home.axes, up = home.z0 - BASE + home.plan.yard.up, one = ({ u0, u1, v0, v1 }, top, pad) => { const [x, y] = home.toWorld((u0 + u1) / 2, v0); return { x, y, nx: vx, ny: vy, width: u1 - u0, depth: v1 - v0, pad, top: up + top, albedo: ALBEDO.wall.brick }; };
  return [one(home.plan.house, 8.6, 0.8), one(home.plan.garage, 4.2, 0.3)];
}

// Tree crowns as { x, y, r, top (m above the ground) }, from vegplace.js' trees and the tree kinds (trees.json fields).
export function crownsFromTrees(trees, variants) {
  const out = [];
  for (const t of trees) {
    const k = variants[t.kind] && variants[t.kind][t.v];
    if (!k || t.hill) continue;          // (the hills' low scrub shades its own foot, not the slope round it: Dec 22)
    const sc = t.scale * (k.scale || 1);
    out.push({ x: t.x, y: t.y, r: (k.side || 6) / 2 * sc * MAP.crown, top: (k.height || 8) * sc });
  }
  return out;
}

// Builds the maps.
//   bounds {minX, maxX, minY, maxY}; BASE; heightAt(x, y) m above sea level;
//   blocks (blocksFromHouses), crowns (crownsFromTrees), road: track points [{x, y, width, surface}],
//   ground(x, y) -> { grass, soil, rock, gravel, city, wet } weights or null.
// Returns { minX, minY, step, nx, ny, height: Float32Array (m above BASE), crown: Uint8Array (crown top over the land,
// quarter metres), coarse, cnx, cny, albedo: Uint8Array RGBA (sqrt of linear colour, a = 255 on a wall/roof) }.
export function buildWorldMap({ bounds, BASE, heightAt, blocks = [], crowns = [], road = [], ground = null }) {
  const step = MAP.step, minX = bounds.minX, minY = bounds.minY, cs = MAP.coarse, f = Math.round(cs / step);
  const cnx = Math.ceil((bounds.maxX - minX) / cs), cny = Math.ceil((bounds.maxY - minY) / cs);
  const nx = cnx * f, ny = cny * f;           // (both maps cover exactly the same ground)
  const height = new Float32Array(nx * ny), crown = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++) {
    const y = minY + (j + 0.5) * step;
    for (let i = 0; i < nx; i++) height[j * nx + i] = heightAt(minX + (i + 0.5) * step, y) - BASE;
  }
  const land = height.slice();   // the land alone (for the tree crowns' height over it)

  // the colour map: land by its ground mix, then the road, then houses on top
  const col = new Float32Array(cnx * cny * 3), wall = new Uint8Array(cnx * cny);
  for (let j = 0; j < cny; j++) for (let i = 0; i < cnx; i++) {
    const g = ground ? ground(minX + (i + 0.5) * cs, minY + (j + 0.5) * cs) : null;
    let r = 0, gg = 0, b = 0, w = 0;
    if (g) for (const k of ['grass', 'soil', 'rock', 'gravel', 'city', 'wet']) {
      const a = ALBEDO[k], v = g[k] || 0; r += a[0] * v; gg += a[1] * v; b += a[2] * v; w += v;
    }
    const k = (j * cnx + i) * 3;
    if (w > 0.01) { col[k] = r / w; col[k + 1] = gg / w; col[k + 2] = b / w; } else { col.set(ALBEDO.soil, k); }
  }
  for (const p of road) {   // the road surface, its full width, at every track point (1 m apart)
    const a = ALBEDO.road[p.surface] || ALBEDO.road.asphalt, hw = (p.width || 8) / 2;
    const tx = -Math.sin(p.heading || 0), ty = Math.cos(p.heading || 0);
    for (let u = -hw; u <= hw; u += cs / 2) {
      const i = Math.floor((p.x + tx * u - minX) / cs), j = Math.floor((p.y + ty * u - minY) / cs);
      if (i >= 0 && j >= 0 && i < cnx && j < cny) col.set(a, (j * cnx + i) * 3);
    }
  }

  // houses and temples: raise the height map to their roofs, paint their walls into the colour map
  for (const B of blocks) {
    const { tx, ty, hw, f0, f1 } = grownFootprint(B, B.pad);
    const xs = [], ys = [];
    for (const [su, sf] of [[-1, f0], [1, f0], [1, f1], [-1, f1]]) { xs.push(B.x + tx * su * hw + B.nx * sf); ys.push(B.y + ty * su * hw + B.ny * sf); }
    const inside = (x, y) => { const dx = x - B.x, dy = y - B.y, t = dx * B.nx + dy * B.ny, u = dx * tx + dy * ty; return t >= f0 && t <= f1 && Math.abs(u) <= hw; };
    for (let j = Math.max(0, Math.floor((Math.min(...ys) - minY) / step)); j <= Math.min(ny - 1, Math.floor((Math.max(...ys) - minY) / step)); j++)
      for (let i = Math.max(0, Math.floor((Math.min(...xs) - minX) / step)); i <= Math.min(nx - 1, Math.floor((Math.max(...xs) - minX) / step)); i++)
        if (inside(minX + (i + 0.5) * step, minY + (j + 0.5) * step)) height[j * nx + i] = Math.max(height[j * nx + i], B.top);
    for (let j = Math.max(0, Math.floor((Math.min(...ys) - minY) / cs)); j <= Math.min(cny - 1, Math.floor((Math.max(...ys) - minY) / cs)); j++)
      for (let i = Math.max(0, Math.floor((Math.min(...xs) - minX) / cs)); i <= Math.min(cnx - 1, Math.floor((Math.max(...xs) - minX) / cs)); i++)
        if (inside(minX + (i + 0.5) * cs, minY + (j + 0.5) * cs)) { col.set(B.albedo, (j * cnx + i) * 3); wall[j * cnx + i] = 255; }
  }

  // tree crowns: a dome over each trunk, its top in quarter metres over the land (0..63 m)
  for (const c of crowns) {
    const i0 = Math.floor((c.x - c.r - minX) / step), i1 = Math.floor((c.x + c.r - minX) / step);
    const j0 = Math.floor((c.y - c.r - minY) / step), j1 = Math.floor((c.y + c.r - minY) / step);
    for (let j = Math.max(0, j0); j <= Math.min(ny - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(nx - 1, i1); i++) {
      const dx = minX + (i + 0.5) * step - c.x, dy = minY + (j + 0.5) * step - c.y, d2 = (dx * dx + dy * dy) / (c.r * c.r);
      if (d2 > 1) continue;
      const k = j * nx + i;
      if (height[k] > land[k] + 0.5) continue;                       // (a house stands here)
      const top = c.top * (0.75 + 0.25 * Math.sqrt(1 - d2));
      crown[k] = Math.max(crown[k], Math.min(255, Math.round(top * 4)));
    }
  }

  // colour map as bytes: sqrt of the linear colour keeps the dark surfaces (most of them) precise
  const albedo = new Uint8Array(cnx * cny * 4);
  for (let k = 0; k < cnx * cny; k++) {
    for (let c = 0; c < 3; c++) albedo[k * 4 + c] = Math.round(Math.sqrt(Math.max(0, col[k * 3 + c])) * 255);
    albedo[k * 4 + 3] = wall[k];
  }
  for (let k = 0; k < height.length; k++) height[k] = Math.round(height[k] * 32) / 32;      // (to 3 cm: nothing sees finer, and it packs to a third for the download)
  return { minX, minY, step, nx, ny, height, crown, coarse: cs, cnx, cny, albedo };
}

// The light-from-the-sky integral the shader uses, in plain JS so a test can check it. For one direction round the
// compass (a slice of the sky), the part of the light a surface with normal n catches from elevations a..b:
//   integral over theta of max(0, n . w(theta)) cos(theta), w = cos(theta) d + sin(theta) up,
// with A = n . d and B = n . up. Summed over all slices (times 2 pi / slices) the whole open sky gives pi for n = up.
export function sliceIntegral(a, b, A, B) {
  const al = Math.atan2(B, A), H = Math.PI / 2;
  const lo = Math.max(a, al - H, -H), hi = Math.min(b, al + H, H);
  if (hi <= lo) return 0;
  return A * ((hi - lo) * 0.5 + (Math.sin(2 * hi) - Math.sin(2 * lo)) * 0.25) + B * 0.5 * (Math.sin(hi) ** 2 - Math.sin(lo) ** 2);
}

// how much of the light a point stops, 0..1: all of it in a house, part of it in a tree's crown (leaves have gaps; a trunk's height is
// open). z over BASE, as in the map. For the sun's flare (ambient.js), which must not shine through a street of houses.
export function shadeAt(map, x, y, z) {
  const i = Math.floor((x - map.minX) / map.step), j = Math.floor((y - map.minY) / map.step); if (i < 0 || j < 0 || i >= map.nx || j >= map.ny) return 0;
  const k = j * map.nx + i, h = map.height[k], c = map.crown[k] / 4; return z < h ? 1 : c > 1 && z < h + c && z > h + 0.35 * c ? 0.3 : 0;
}
