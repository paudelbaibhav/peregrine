// The car's effects: what each tyre, the body, the brakes and the exhaust throw into the world each frame, all from the
// physics' own numbers (vfxsignals.js). Plain maths, no Three.js (tested in Node): it calls fx.spawn() for a particle
// (particles.js draws them) and fx.mark() for a piece of tyre mark (marks.js). Effects only: the physics never reads
// any of this. Research and sources: game-map/vfx/PLAN.md and SOURCES-car.md.
//
//   tyre smoke  rubber smokes when the tread is HOT, not just when it slides (Forza Horizon 5, Assetto Corsa's
//               tyre-heat smoke): tread heat = slide power in, air out (time constant about 6 s, the drifting paper).
//               Only on hard surfaces (asphalt, brick, slabs); on gravel and off the road it is dust instead.
//   tyre marks  dark rubber where a tyre slides on a hard surface (darker with more slide power), light ruts where a
//               loaded tyre rolls on gravel or off the road (stronger when sliding), wet prints after the river
//               (darker the wetter the tyre; the tyre dries with distance rolled).
//   dust        tan clouds from ground speed + slide on gravel and loose verge; stones thrown back from the driven
//               tyres at the tread's slide speed (more slide = more stones, so climbing throws more by itself).
//   water       spray from each tyre by the water it pushes aside (width x depth x speed, as spray.js did), sheets
//               off the front at speed, drops falling back, rings on the water where the wheels go.
//   wet & dirt  the body gets wet in the river (dries over 1-3 minutes, shine first), dusty on gravel and verge
//               (mostly low down, round the arches and at the back), washed by the water.
//   brakes      each disc heats by the brake work (brake force x wheel speed) and cools with speed; it glows above
//               about 525 C (iron's "red just visible"), brighter past 700 C.
//   sparks      body against a wall, rail, trunk or stone: bright streaks from the scrape point, more with the hit.
//   crash bits  a hard hit throws a few plastic and glass bits that settle and go.
//   exhaust     a mild road car: small pops and a flick of flame when the throttle shuts from high revs (overrun),
//               a faint puff on a hard blip.

import { createPanel, createScreen, stepPanel, stepScreen, panelCover } from './waterdrops.js';
export const CARFX = {
  // tread heat (C): slide power in (W) x heat, out by air; smoke from smokeOn to smokeFull
  air: 25, treadTau: 5.5, treadHeat: 2.1e-3, smokeOn: 120, smokeFull: 260,
  smokePerSec: 70,            // puffs a second per tyre at full smoke
  smokeLife: 3.2, smokeSize: 0.55, smokeGrow: 0.9,
  // marks
  markStep: 0.2,              // m between mark pieces
  rubberFrom: 1.2, rubberFull: 9,   // m/s of slide: faint to full black
  rutLoad: 2500,              // N: a tyre this loaded leaves a faint rut just rolling on gravel
  wetHalf: 25,                // m rolled: a wet tyre's print halves
  // dust and stones
  dustPerSec: 26, dustLife: 3.8, dustSize: 0.9, dustGrow: 1.1,
  stonePerSec: 40, stoneLife: 1.1,
  // water: the ford's water on the road is a few millimetres deep (track.js points[].water, up to about 7 mm), and a
  // tyre through even a thin sheet throws plenty: the water it pushes aside per second is width x depth x speed
  wetFrom: 0.0005,            // m: more than half a millimetre of water counts as wet
  sprayPerCubicMetre: 7000,   // small drops per cubic metre pushed aside (each drop stands for many)
  sheetPerCubicMetre: 1600,    // soft white sheets of spray per cubic metre
  // at speed through deeper water (the old bridge's 6-12 mm): the front tyres throw a bow of water up and out beside
  // the car, the rears a rooster tail off the tread behind (both from the same water pushed aside, only past bowFrom)
  bowFrom: 6, bowPerCubicMetre: 700, tailPerCubicMetre: 1800,
  sprayLife: 0.7,
  // body
  wetDry: 90,                 // s for the body to dry (half way about a third of this)
  dropsLowRate: 40,           // splash drops a second landing on the low panels in the ford (waterdrops.js moves and dries them)
  dropsHighRate: 25,          // on the upper doors after a fast run
  dropsScreenRate: 30,        // on the windscreen once the bow wave reaches it
  dirtRate: 0.012,            // dirt a second at full dust
  dirtOffHalf: 40,            // s: on a hard road at speed the airflow and the shaking take half the dust off in this time
  // brakes (a 315 mm vented iron disc, ~8.5 kg front, 6.5 kg rear on a 1,550 kg car; a lighter car has lighter discs,
  // scaled by its mass) [estimates, SOURCES-car.md section 7]
  discMass: [8.5, 8.5, 6.5, 6.5], discRefMass: 1550, discC: 480, discArea: 0.17, coolBase: 25, coolPerMs: 6,
  glowFrom: 500, glowFull: 800,
  // sparks and bits
  sparkPerHit: 14, bitsFrom: 7,     // m/s into the wall for crash bits
  // exhaust (mild road tune)
  popFromRpm: 4500, popChance: 0.35,
  // driving straight (RESEARCH-straight-and-water.md): road dust lifted by the wake (grows with speed^1.5 and the
  // road's dust), faint dust tracks where the tyres roll through dusty patches, short chirps on full-throttle upshifts
  // (Edmunds' WRX test: "the tires chirped on the 1-2 and 2-3 upshifts"), faint ABS marks under hard braking
  wakeDustPerSec: 9, wakeDustRef: 25, wakeAlpha: 0.06,
  chirpTime: 0.22, chirpStrength: 0.3, absMark: 0.14, launchChirp: 0.35,
  printStrength: 0.35,
};

// dusty patches on the paving: a fixed pattern over the map (about one road stretch in five), plus the road's edges
// where dust gathers (roadmat.js draws dust blown in at the edges). Same everywhere every lap.
function cellHash(i, j) { const h = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return h - Math.floor(h); }
export function dustPatch(x, y) {
  const c = 14, fx = x / c, fy = y / c, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j;
  const s = (t) => t * t * (3 - 2 * t);
  const a = cellHash(i, j), b = cellHash(i + 1, j), cc = cellHash(i, j + 1), d = cellHash(i + 1, j + 1);
  const n = a + (b - a) * s(u) + (cc - a) * s(v) + (a - b - cc + d) * s(u) * s(v);
  return Math.max(0, Math.min(1, (n - 0.62) / 0.15));
}

// what each surface shows (a new surface is one new line)
export const SURF_FX = {
  // roadDust: how much loose dust lies on the surface (RESEARCH-straight-and-water.md: every road has some, lifted by
  // the car's wake more the faster it goes; quiet, old paving carries far more than a swept asphalt road)
  asphalt: { smoke: 1.0, rubber: 1.0, dust: 0, stones: 0, rut: 0, sparks: 1, dirt: 0, roadDust: 0.15 },
  brick:   { smoke: 0.8, rubber: 0.7, dust: 0, stones: 0, rut: 0, sparks: 1, dirt: 0, roadDust: 0.6 },
  slabs:   { smoke: 0.8, rubber: 0.75, dust: 0, stones: 0, rut: 0, sparks: 1, dirt: 0, roadDust: 0.5 },
  gravel:  { smoke: 0, rubber: 0, dust: 1.2, stones: 1.0, rut: 1.0, sparks: 0, dirt: 1.0, dustCol: [0.62, 0.55, 0.46] },
  dirt:    { smoke: 0, rubber: 0, dust: 1.5, stones: 0.5, rut: 0.9, sparks: 0, dirt: 1.1, dustCol: [0.60, 0.53, 0.43] },
  sand:    { smoke: 0, rubber: 0, dust: 1.4, stones: 0.15, rut: 1.0, sparks: 0, dirt: 0.8, dustCol: [0.72, 0.66, 0.55] },
  verge:   { smoke: 0, rubber: 0, dust: 1.3, stones: 0.7, rut: 1.0, sparks: 0, dirt: 1.3, dustCol: [0.55, 0.47, 0.36] },
};
const surfFx = (k) => SURF_FX[k] || SURF_FX.asphalt;

// a small seeded random source, so the same drive gives the same effects
export function rng(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

export function createCarFx(seed = 7) {
  return {
    rand: rng(seed),
    tread: [CARFX.air, CARFX.air, CARFX.air, CARFX.air],
    disc: [CARFX.air, CARFX.air, CARFX.air, CARFX.air],
    wet: [0, 0, 0, 0],            // each tyre's wetness 0-1
    owed: { smoke: [0, 0, 0, 0], dust: [0, 0, 0, 0], stone: [0, 0, 0, 0], spray: [0, 0, 0, 0] },
    lastMark: [null, null, null, null],   // where each tyre's last mark piece was put
    body: { wet: 0, dirtLow: 0, dirtArch: 0, dirtRear: 0, dirtCol: [0.58, 0.5, 0.4], dropsLow: 0, dropsHigh: 0, shiftLow: 0, shiftHigh: 0 },
    panels: { low: createPanel(), high: createPanel() },   // real water drops on the body sides (waterdrops.js)
    screen: createScreen(),                                 // and on the windscreen
    prevThrottle: 0, prevRpm: 0, popT: 0,
    counts: { smoke: 0, dust: 0, stones: 0, spray: 0, sparks: 0, bits: 0, pops: 0, marks: 0 },
  };
}

const glowOf = (T) => Math.max(0, Math.min(1, (T - CARFX.glowFrom) / (CARFX.glowFull - CARFX.glowFrom)));
export { glowOf };

// st: createCarFx(); sig: readSignals() for this frame; ctx: { surface ('asphalt', ...), water (m deep), car, spec,
//   input, hitWall (m/s into a wall), hitSolid, wallSide ({x,y} scrape point or null), exhaust: [{x,y,z}] world,
//   back: unit vector pointing out of the tail (world) }; fx: { spawn(p), mark(i, piece) }
export function stepCarFx(st, sig, ctx, dt, fx) {
  if (dt <= 0) return st;
  const S = surfFx(ctx.surface), rand = st.rand, water = ctx.water || 0, car = ctx.car, spec = ctx.spec;
  const kTread = 1 - Math.exp(-dt / CARFX.treadTau);
  for (const w of sig.wheels) {
    const i = w.i;
    // ---- tread heat: slide power in, air out
    const Teq = CARFX.air + w.power * CARFX.treadHeat * CARFX.treadTau;
    st.tread[i] += (Teq - st.tread[i]) * kTread;
    if (water > CARFX.wetFrom) st.tread[i] += (CARFX.air - st.tread[i]) * Math.min(1, dt * 2);    // water cools fast
    // ---- wetness: soaked in the river, dries by distance rolled
    const rolled = Math.hypot(w.vx, w.vy) * dt;
    if (water > CARFX.wetFrom) st.wet[i] = 1; else st.wet[i] *= Math.pow(0.5, rolled / CARFX.wetHalf);
    if (st.wet[i] < 0.02) st.wet[i] = 0;
    // ---- smoke (hot rubber on a hard surface)
    const hot = Math.max(0, Math.min(1, (st.tread[i] - CARFX.smokeOn) / (CARFX.smokeFull - CARFX.smokeOn)));
    const smokeRate = S.smoke * hot * Math.min(1, w.slide / 4) * CARFX.smokePerSec * (1 - 0.7 * st.wet[i]) * (water > CARFX.wetFrom ? 0 : 1);
    st.owed.smoke[i] += smokeRate * dt;
    while (st.owed.smoke[i] >= 1) {
      st.owed.smoke[i] -= 1;
      const back = rand() * 0.5, up = 0.05 + rand() * 0.25, arch = rand() < 0.3;   // some from inside the arch
      fx.spawn({ layer: 0, tex: 0, x: w.x - w.hx * (arch ? 0 : 0.2 + back), y: w.y - w.hy * (arch ? 0 : 0.2 + back), z: w.z + (arch ? 0.4 : 0.15) + up,
        vx: w.vx * (0.25 + 0.3 * rand()) + (rand() - 0.5) * 1.2, vy: w.vy * (0.25 + 0.3 * rand()) + (rand() - 0.5) * 1.2, vz: 0.4 + rand() * 0.6,
        size: CARFX.smokeSize * (0.7 + 0.6 * rand()), grow: CARFX.smokeGrow * (0.7 + 0.6 * rand()), life: CARFX.smokeLife * (0.6 + 0.8 * rand()),
        col: [0.82, 0.82, 0.84], alpha: 0.55 * (0.5 + 0.5 * hot), drag: 1.6, buoy: 0.35, wind: 1 });
      st.counts.smoke++;
    }
    // ---- road dust lifted by the wake on paving (very faint, low, behind the car)
    if (S.roadDust && water <= CARFX.wetFrom && !w.front) {
      const ground = Math.hypot(w.vx, w.vy), edge = ctx.edgeGap != null ? Math.max(0, 1 - ctx.edgeGap / 1.2) : 0;
      const dusty = Math.min(1, S.roadDust + 0.8 * edge + 0.5 * dustPatch(w.x, w.y));
      st.owed.wake = st.owed.wake || [0, 0, 0, 0];
      st.owed.wake[i] += CARFX.wakeDustPerSec * dusty * Math.pow(Math.min(2, ground / CARFX.wakeDustRef), 1.5) * dt;
      while (st.owed.wake[i] >= 1) {
        st.owed.wake[i] -= 1;
        const col = [0.66, 0.6, 0.52], v = 0.92 + 0.16 * rand();
        fx.spawn({ layer: 0, tex: 1, x: w.x - w.hx * (0.5 + rand()), y: w.y - w.hy * (0.5 + rand()), z: w.z + 0.08 + rand() * 0.15,
          vx: w.vx * (0.3 + 0.3 * rand()) + (rand() - 0.5), vy: w.vy * (0.3 + 0.3 * rand()) + (rand() - 0.5), vz: 0.15 + rand() * 0.35,
          size: 0.7 + rand() * 0.6, grow: 0.9 + rand() * 0.5, life: 1.8 + rand() * 1.4, col: [col[0] * v, col[1] * v, col[2] * v],
          alpha: CARFX.wakeAlpha * (0.6 + 0.8 * rand()), drag: 1.4, buoy: 0.05, wind: 1, wake: 1 });
        st.counts.wake = (st.counts.wake || 0) + 1;
      }
    }
    // ---- dust and stones (gravel, verge)
    if (S.dust > 0 && water <= CARFX.wetFrom) {
      const ground = Math.hypot(w.vx, w.vy);
      const dustRate = S.dust * CARFX.dustPerSec * Math.min(1, (ground / 25) * 0.6 + w.slide / 6) * (ground > 1.5 || w.slide > 1 ? 1 : 0);
      st.owed.dust[i] += dustRate * dt;
      while (st.owed.dust[i] >= 1) {
        st.owed.dust[i] -= 1;
        const col = S.dustCol || [0.6, 0.53, 0.44], v = 0.9 + 0.2 * rand();
        fx.spawn({ layer: 0, tex: 1, x: w.x - w.hx * 0.3, y: w.y - w.hy * 0.3, z: w.z + 0.15 + rand() * 0.2,
          vx: w.vx * (0.2 + 0.3 * rand()) + (rand() - 0.5) * 1.5, vy: w.vy * (0.2 + 0.3 * rand()) + (rand() - 0.5) * 1.5, vz: 0.3 + rand() * 0.7,
          size: CARFX.dustSize * (0.7 + 0.6 * rand()), grow: CARFX.dustGrow * (0.7 + 0.6 * rand()), life: CARFX.dustLife * (0.6 + 0.8 * rand()),
          col: [col[0] * v, col[1] * v, col[2] * v], alpha: 0.42, drag: 1.2, buoy: 0.08, wind: 1 });
        st.counts.dust++;
      }
      // stones thrown back from a driven tyre by its slide (the tread faster than the ground)
      const fling = Math.max(0, w.spin - (w.vx * w.hx + w.vy * w.hy));
      const stoneRate = S.stones * CARFX.stonePerSec * Math.min(1, (w.slideLong + 0.3 * w.slideLat) / 5);
      st.owed.stone[i] += stoneRate * dt;
      while (st.owed.stone[i] >= 1) {
        st.owed.stone[i] -= 1;
        const sp = Math.min(14, 2 + fling * 0.6 + w.slide * 0.3), up = 0.35 + rand() * 0.5;
        const g = 0.45 + 0.2 * rand();
        fx.spawn({ layer: 2, x: w.x - w.hx * 0.35, y: w.y - w.hy * 0.35, z: w.z + 0.05,
          vx: w.vx - w.hx * sp * (1 - up) + (rand() - 0.5) * 1.5, vy: w.vy - w.hy * sp * (1 - up) + (rand() - 0.5) * 1.5, vz: sp * up,
          size: 0.008 + rand() * 0.016, life: CARFX.stoneLife * (0.6 + 0.8 * rand()), col: [g * 1.6, g * 1.55, g * 1.5], gravity: 1, bounce: 0.3, stone: 1 });
        st.counts.stones++;
      }
    }
    // ---- water: spray by the water pushed aside, drops falling back, sheets of white spray, rings
    if (water > CARFX.wetFrom) {
      const ground = Math.hypot(w.vx, w.vy), width = (spec.tyreWidth || 0.245);
      const pushed = width * Math.min(water, spec.wheelRadius) * (ground + w.slide) * dt * (w.front ? 1 : 0.85);   // m^3 this frame
      st.owed.spray[i] += pushed * CARFX.sprayPerCubicMetre;
      st.owed.sheet = st.owed.sheet || [0, 0, 0, 0];
      st.owed.sheet[i] += pushed * CARFX.sheetPerCubicMetre;
      const sideOf = () => (w.left ? 1 : -1);
      // a splash is a thin sheet that tears into strands and then into many small drops in milliseconds, with fine mist
      // off the top of the tyre (RESEARCH-straight-and-water.md): so three thin layers, not round blobs
      while (st.owed.spray[i] >= 1) {   // drops: tiny streaks stretched along their flight, falling back
        st.owed.spray[i] -= 1;
        const out = sideOf() * (0.6 + rand() * 2.0), sp = 0.4 + ground * (0.12 + 0.2 * rand());
        const sx = -w.hy * out, sy = w.hx * out;   // out to the tyre's side
        fx.spawn({ layer: 1, tex: 2, x: w.x + (rand() - 0.5) * 0.3, y: w.y + (rand() - 0.5) * 0.3, z: w.z + 0.03 + rand() * 0.25,
          vx: w.vx * (0.3 + 0.4 * rand()) + sx, vy: w.vy * (0.3 + 0.4 * rand()) + sy, vz: 0.8 + sp * (0.5 + 0.6 * rand()),
          size: 0.016 + rand() * 0.02, life: CARFX.sprayLife * (0.6 + 0.8 * rand()), col: [0.92, 0.95, 1.0], alpha: 0.9,
          gravity: 1, killBelow: w.z - 0.02, stretch: 1 });
        st.counts.spray++;
      }
      while (st.owed.sheet[i] >= 1) {   // the sheet: a torn, mostly see-through fan flung up and out, gone in a moment
        st.owed.sheet[i] -= 1;
        const out = sideOf() * (0.8 + rand() * 1.6), sx = -w.hy * out, sy = w.hx * out;
        fx.spawn({ layer: 0, tex: 6, x: w.x - w.hx * 0.15, y: w.y - w.hy * 0.15, z: w.z + 0.12 + rand() * 0.15,
          vx: w.vx * (0.35 + 0.3 * rand()) + sx, vy: w.vy * (0.35 + 0.3 * rand()) + sy, vz: 1.0 + ground * 0.1 * rand(),
          size: 0.3 + rand() * 0.25, grow: 0.8 + ground * 0.05, life: 0.5 + rand() * 0.4, col: [0.95, 0.97, 1.0], alpha: 0.75,
          drag: 1.2, gravity: 0.6, stretch: 1, water: 1 });
        if (rand() < 0.6) fx.spawn({ layer: 0, tex: 7, x: w.x - w.hx * 0.3, y: w.y - w.hy * 0.3, z: w.z + 0.35 + rand() * 0.3,   // fine mist
          vx: w.vx * 0.3 + sx * 0.4, vy: w.vy * 0.3 + sy * 0.4, vz: 0.4, size: 0.5 + rand() * 0.4, grow: 0.9, life: 0.9 + rand() * 0.6,
          col: [0.96, 0.97, 1.0], alpha: 0.2, drag: 2.2, wind: 1, water: 1 });
        st.counts.spray++;
      }
      // the bow and the rooster tail: big torn sheets rising beside the front wheels, a fan of drops thrown up off the rear
      // tread (water leaving the tread rises at a share of the wheel's speed), only at speed
      if (ground > CARFX.bowFrom) {
        const fast = Math.min(1, (ground - CARFX.bowFrom) / 12);
        st.owed.bow = st.owed.bow || [0, 0, 0, 0];
        st.owed.bow[i] += pushed * (w.front ? CARFX.bowPerCubicMetre : CARFX.tailPerCubicMetre) * fast;
        while (st.owed.bow[i] >= 1) {
          st.owed.bow[i] -= 1;
          if (w.front) {
            const out = sideOf() * (1.5 + ground * (0.12 + 0.12 * rand())), sx = -w.hy * out, sy = w.hx * out;
            fx.spawn({ layer: 0, tex: 6, x: w.x + w.hx * 0.25, y: w.y + w.hy * 0.25, z: w.z + 0.1,
              vx: w.vx * (0.45 + 0.25 * rand()) + sx, vy: w.vy * (0.45 + 0.25 * rand()) + sy, vz: 1.6 + ground * (0.1 + 0.12 * rand()),
              size: 0.7 + rand() * 0.8, grow: 1.6 + ground * 0.05, life: 0.6 + rand() * 0.5, col: [0.95, 0.97, 1.0], alpha: 0.6,
              drag: 1.1, gravity: 0.7, stretch: 1, water: 1 });
          } else {
            const up = ground * (0.18 + 0.2 * rand()), side = (rand() - 0.5) * 2.5;
            fx.spawn({ layer: 1, tex: 2, x: w.x - w.hx * 0.3, y: w.y - w.hy * 0.3, z: w.z + 0.2 + rand() * 0.3,
              vx: w.vx * (0.15 + 0.2 * rand()) - w.hy * side, vy: w.vy * (0.15 + 0.2 * rand()) + w.hx * side, vz: up,
              size: 0.018 + rand() * 0.025, life: 1.1, col: [0.92, 0.95, 1.0], alpha: 0.85, gravity: 1, killBelow: w.z - 0.02, stretch: 1 });
            if (rand() < 0.25) fx.spawn({ layer: 0, tex: 7, x: w.x - w.hx * 0.6, y: w.y - w.hy * 0.6, z: w.z + 0.5, vx: w.vx * 0.3, vy: w.vy * 0.3, vz: 0.6,
              size: 0.8 + rand() * 0.6, grow: 1.1, life: 1.2, col: [0.96, 0.97, 1.0], alpha: 0.18, drag: 2.0, wind: 1, water: 1 });
          }
          st.counts.spray++;
        }
      }
      if (rand() < dt * 8 * Math.min(1, ground / 3)) fx.spawn({ layer: 0, tex: 3, flat: 1, x: w.x, y: w.y, z: w.z + water + 0.01,
        vx: 0, vy: 0, vz: 0, size: 0.4, grow: 1.6, life: 1.6, col: [0.95, 0.97, 1.0], alpha: 0.22, drag: 0 });
    }
    // ---- marks: one piece every markStep metres of the contact point's travel
    const last = st.lastMark[i];
    const moved = last ? Math.hypot(w.x - last.x, w.y - last.y) : Infinity;
    let kind = -1, strength = 0;
    if (water <= CARFX.wetFrom) {
      const driven = w.front ? spec.drive !== 'rwd' : spec.drive !== 'fwd';
      const chirp = st.chirpT > 0 && driven ? CARFX.chirpStrength * Math.min(1, st.chirpT / CARFX.chirpTime * 2) : 0;
      const abs = ctx.input && ctx.input.brake > 0.7 && car.gear !== -1 && sig.speed > 8 ? CARFX.absMark * ctx.input.brake : 0;
      if (S.rubber > 0 && w.slide > CARFX.rubberFrom) {
        kind = 0; strength = S.rubber * Math.min(1, (w.slide - CARFX.rubberFrom) / (CARFX.rubberFull - CARFX.rubberFrom)) * (1 - 0.5 * st.wet[i]);
      } else if (S.rut > 0 && (w.load > CARFX.rutLoad || w.slide > 0.5)) {
        kind = 1; strength = S.rut * Math.min(1, 0.25 + w.slide / 5);
      } else if (S.rubber > 0 && (chirp > 0 || abs > 0)) {
        kind = 0; strength = S.rubber * Math.max(chirp, abs);          // a short faint scuff
      } else if (S.roadDust && Math.hypot(w.vx, w.vy) > 1) {
        const p = dustPatch(w.x, w.y);
        if (p > 0.05) { kind = 3; strength = CARFX.printStrength * p; }   // tyre tracks through a dusty patch
      }
      if (st.wet[i] > 0.05 && (kind < 0 || kind === 3)) {      // wet print (a rubber mark on a wet tyre stays rubber)
        if (kind < 0 || kind === 3) { kind = 2; strength = st.wet[i]; }
      }
    }
    if (kind < 0 || strength < 0.03) { st.lastMark[i] = null; continue; }
    if (moved >= CARFX.markStep) {
      fx.mark(i, { x: w.x, y: w.y, z: w.z, hx: w.hx, hy: w.hy, width: (spec.tyreWidth || 0.245) * (0.9 + 0.2 * Math.min(1, w.load / 5000)),
        strength, kind, join: !!last && moved < Math.max(1.5, 2.5 * Math.hypot(w.vx, w.vy) * dt) });   // (as far as the tyre goes in this frame, however long the frame: at 20 fps no mark ever joined)
      st.lastMark[i] = { x: w.x, y: w.y };
      st.counts.marks++;
    }
  }
  // ---- the body: wet in the river, dusty off the tarmac, washed by water
  const B = st.body;
  // the river washes the body: the spray rinses the low panels, faster the deeper and the quicker you go (more water
  // thrown at the body); water drops are left on the paint and dry off over a minute or two, quicker at speed as the
  // air blows them off, and the wet sheen dries shine first (Lagarde, SOURCES-car.md section 4)
  const splash = { low: 0, high: 0, screen: 0 };
  if (water > CARFX.wetFrom) {
    B.wet = Math.min(1, B.wet + dt * (0.6 + water * 4));
    const thrown = Math.min(2, water / 0.006) * Math.min(2, sig.speed / 8);       // 1 = the ford's 6 mm at 30 km/h
    const wash = Math.min(1, dt * 0.45 * thrown);
    splash.low = CARFX.dropsLowRate * Math.min(1, thrown + 0.2);
    splash.high = CARFX.dropsHighRate * Math.max(0, thrown - 0.6);   // a fast run splashes the doors and up
    splash.screen = CARFX.dropsScreenRate * Math.max(0, thrown - 0.3);   // the bow wave reaches the windscreen at speed
    B.dirtLow *= 1 - wash; B.dirtArch *= 1 - wash; B.dirtRear *= 1 - wash * 0.5;
  } else {
    B.wet = Math.max(0, B.wet - dt / CARFX.wetDry);
  }
  if (ctx.rain > 0) { const k = ctx.rain * (0.5 + 0.5 * st.rand()); B.wet = Math.min(1, B.wet + dt * ctx.rain * 0.08); splash.low += 26 * k; splash.high += 34 * k; splash.screen += 60 * k * (1 + sig.speed / 25); }      // (rain, in a world with weather: climate/)
  {   // the drops themselves: held by the surface, pushed by the air and the car's g-forces, run down, merge, dry
    const dc = { v: ctx.car ? ctx.car.vx : sig.speed, ax: ctx.car ? ctx.car.ax || 0 : 0, ay: ctx.car ? ctx.car.ay || 0 : 0 };
    stepPanel(st.panels.low, 'low', dc, dt, splash.low, st.rand); stepPanel(st.panels.high, 'high', dc, dt, splash.high, st.rand);
    stepScreen(st.screen, dc, dt, splash.screen, st.rand);
    B.dropsLow = panelCover(st.panels.low, 'low'); B.dropsHigh = panelCover(st.panels.high, 'high');
    B.shiftLow = st.panels.low.shift; B.shiftHigh = st.panels.high.shift;
  }
  if (S.dirt === 0 && water <= CARFX.wetFrom) {   // a hard road: the dust blows and shakes off, faster at speed
    const off = 1 - Math.pow(0.5, dt * Math.min(1, sig.speed / 22) / CARFX.dirtOffHalf);
    B.dirtLow *= 1 - off; B.dirtArch *= 1 - off * 0.8; B.dirtRear *= 1 - off * 0.7;
  }
  if (S.dirt > 0 && water <= CARFX.wetFrom) {
    const dust = S.dirt * Math.min(1, sig.speed / 20 + sig.wheels.reduce((m, w) => Math.max(m, w.slide), 0) / 6);
    B.dirtLow = Math.min(1, B.dirtLow + dust * CARFX.dirtRate * dt);
    B.dirtArch = Math.min(1, B.dirtArch + dust * CARFX.dirtRate * 1.6 * dt);
    B.dirtRear = Math.min(1, B.dirtRear + dust * CARFX.dirtRate * 1.2 * dt);
    if (S.dustCol) for (let k = 0; k < 3; k++) B.dirtCol[k] += (S.dustCol[k] - B.dirtCol[k]) * Math.min(1, dt * 0.2);
  }
  // ---- brakes: each disc's heat from its brake work, cooled faster at speed
  const brake = ctx.input ? ctx.input.brake : 0, reverse = car.gear === -1;
  const pedal = reverse ? (ctx.input ? ctx.input.throttle : 0) : brake;
  const Fb = pedal * (spec.brakeMaxG || 1.1) * spec.mass * 9.81;
  const share = [spec.brakeFront / 2, spec.brakeFront / 2, (1 - spec.brakeFront) / 2, (1 - spec.brakeFront) / 2];
  for (let i = 0; i < 4; i++) {
    const w = sig.wheels[i], v = Math.abs(w.vx * w.hx + w.vy * w.hy);
    const P = Fb * share[i] * v * (v > 0.3 ? 1 : 0);                     // W into the disc (and pads)
    const h = CARFX.coolBase + CARFX.coolPerMs * sig.speed;
    const T = st.disc[i];
    const out = h * CARFX.discArea * (T - CARFX.air) + 5.67e-8 * 0.6 * CARFX.discArea * ((T + 273) ** 4 - (CARFX.air + 273) ** 4);
    st.disc[i] = Math.max(CARFX.air, T + (P * 0.92 - out) * dt / (CARFX.discMass[i] * spec.mass / CARFX.discRefMass * CARFX.discC));
  }
  // ---- sparks: the body scraping a wall, a rail, a trunk or a stone
  const hit = Math.max(ctx.hitWall || 0, ctx.hitSolid || 0);
  if (hit > 0.3 && ctx.scrape) {
    const n = Math.min(40, Math.round(CARFX.sparkPerHit * Math.min(3, hit / 2 + sig.speed / 30)));
    for (let k = 0; k < n; k++) {
      const sp = 2 + sig.speed * (0.3 + 0.5 * rand());
      const vx0 = ctx.scrape.vx ?? 0, vy0 = ctx.scrape.vy ?? 0;
      fx.spawn({ layer: 1, tex: 4, x: ctx.scrape.x, y: ctx.scrape.y, z: ctx.scrape.z + 0.25 + rand() * 0.35,
        vx: vx0 * 0.7 + (rand() - 0.5) * sp, vy: vy0 * 0.7 + (rand() - 0.5) * sp, vz: rand() * sp * 0.4,
        size: 0.02 + rand() * 0.02, life: 0.15 + rand() * 0.45, col: [9, 5.5, 2.2], alpha: 1, gravity: 1, bounce: 0.25, stretch: 1, hot: 1 });
      st.counts.sparks++;
    }
    if (hit > CARFX.bitsFrom) {
      const nb = Math.min(10, Math.round((hit - CARFX.bitsFrom) * 1.5 + 2));
      for (let k = 0; k < nb; k++) {
        const glass = rand() < 0.35, g = glass ? 0.75 : 0.08 + rand() * 0.1;
        fx.spawn({ layer: 2, x: ctx.scrape.x, y: ctx.scrape.y, z: ctx.scrape.z + 0.4 + rand() * 0.4,
          vx: (ctx.scrape.vx ?? 0) * 0.5 + (rand() - 0.5) * 6, vy: (ctx.scrape.vy ?? 0) * 0.5 + (rand() - 0.5) * 6, vz: 1 + rand() * 3,
          size: glass ? 0.012 + rand() * 0.02 : 0.02 + rand() * 0.035, life: 10 + rand() * 8, col: glass ? [0.7, 0.8, 0.85] : [g, g, g], gravity: 1, bounce: 0.2, glass });
        st.counts.bits++;
      }
    }
  }
  // ---- exhaust: overrun pops when the throttle shuts at high revs (mild road tune), a faint puff on a hard blip
  const thr = ctx.input ? ctx.input.throttle : 0;
  st.popT = Math.max(0, st.popT - dt);
  const shut = st.prevThrottle > 0.6 && thr < 0.2 && (car.rpm || 0) > CARFX.popFromRpm;
  if (shut) st.popT = 0.6;
  if (st.popT > 0 && ctx.exhaust && rand() < dt * 12 * CARFX.popChance) {
    for (const e of ctx.exhaust) {
      if (rand() < 0.5) continue;
      fx.spawn({ layer: 1, tex: 5, x: e.x, y: e.y, z: e.z, vx: ctx.back.x * 3 + (e.vx || 0), vy: ctx.back.y * 3 + (e.vy || 0), vz: 0.2,
        size: 0.09 + rand() * 0.06, grow: 0.5, life: 0.05 + rand() * 0.05, col: [8, 3.2, 0.9], alpha: 1, hot: 1 });
      st.counts.pops++;
    }
  }
  if (ctx.exhaust && thr > 0.8 && st.prevThrottle < 0.3 && sig.speed < 15) {
    for (const e of ctx.exhaust) fx.spawn({ layer: 0, tex: 0, x: e.x, y: e.y, z: e.z, vx: ctx.back.x * 2 + (e.vx || 0), vy: ctx.back.y * 2 + (e.vy || 0), vz: 0.2,
      size: 0.12, grow: 0.5, life: 0.9, col: [0.55, 0.55, 0.56], alpha: 0.18, drag: 2, buoy: 0.2, wind: 1 });
  }
  // a launch from high revs (held at the start line, throttle down, clutch dropped at about 5,000 rpm as in Edmunds'
  // WRX test): a short chirp from the driven tyres and a small puff of smoke on a hard surface, dust on loose ground
  if (ctx.launch) {
    st.chirpT = CARFX.launchChirp;
    for (const w of sig.wheels) {
      const driven = w.front ? spec.drive !== 'rwd' : spec.drive !== 'fwd';
      if (!driven) continue;
      for (let k = 0; k < 4; k++) fx.spawn({ layer: 0, tex: S.smoke > 0 ? 0 : 1, x: w.x - w.hx * 0.2, y: w.y - w.hy * 0.2, z: w.z + 0.15,
        vx: (rand() - 0.5) * 1.2, vy: (rand() - 0.5) * 1.2, vz: 0.4 + rand() * 0.4, size: 0.35, grow: 0.8, life: 1.4 + rand(),
        col: S.smoke > 0 ? [0.82, 0.82, 0.84] : (S.dustCol || [0.6, 0.53, 0.44]), alpha: 0.3, drag: 1.6, buoy: 0.3, wind: 1 });
    }
  }
  // a full-throttle upshift in the low gears: the tyres chirp (all four on an AWD car)
  st.chirpT = Math.max(0, (st.chirpT || 0) - dt);
  if (st.prevGear != null && car.gear > st.prevGear && car.gear <= 3 && thr > 0.9 && sig.speed < 30) st.chirpT = CARFX.chirpTime;
  st.prevGear = car.gear;
  st.prevThrottle = thr; st.prevRpm = car.rpm || 0;
  return st;
}
