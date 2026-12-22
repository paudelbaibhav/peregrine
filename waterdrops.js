// Water drops on the car: real forces on every drop, no painted fade (his ask, Dec 20 23:23: "give the water droplet
// actual physics"). Sources and numbers: game-map/vfx/RESEARCH-water-drops.md.
//
// Each drop is a spherical cap sitting on the glass or the paint. Four things act on it:
//   holding   the surface holds it back (contact-angle hysteresis, Furmidge 1962; ElSherbini & Jacobi 2006):
//             F = k * gamma * w * (cos(receding) - cos(advancing)), w = the drop's width. It only moves when the
//             other forces together beat this.
//   gravity   down the slope: m * g * sin(slope). Big drops run down a parked car's windscreen, small ones stay
//             (Hooshanginejad & Lee, Phys. Rev. Fluids 7, 033601, 2022).
//   air       the airflow over the glass pushes it: 0.5 * rho * Cd * A * U^2, A = the drop's cross-section. The drop
//             sits low in the boundary layer, so it feels only part of the passing air (calibrated so that water drops
//             come off a flat plate at the air speeds measured by Simon & White: 125 uL below 9.9 m/s, 200 uL below
//             7.9 m/s). The air over a windscreen is slow at its base and fast at the roof edge, so drops near the top
//             go first and the bottom keeps its drops (why wipers park there).
//   the car   braking throws drops forward, cornering throws them to the outside (the seat's g-forces, -m * a).
// Moving: sliding speed set by the water's own viscosity (Kim, Lee & Kang 2002: a few cm/s to tens of cm/s).
// Two drops that touch merge (volume kept): merged drops get heavy and run as streams.
// Drying: a sitting drop evaporates at Hu & Larson's rate (2002), dm/dt = pi a D c_sat (1 - RH) (0.27 th^2 + 1.30),
// several times faster in moving air (Ranz-Marshall: 1 + 0.3 Re^0.5 Sc^1/3).
// Plain maths (no three.js) so the bundle can check it in Node.

export const DROPS = {
  rhoAir: 1.2, rhoWater: 1000, g: 9.81, gamma: 0.072, mu: 1.0e-3, nuAir: 1.5e-5,
  kHold: 1.0,           // Furmidge factor (ElSherbini & Jacobi measured 1.0-1.6 for real drop shapes)
  cd: 1.0,              // a low cap in a shear flow (Milne & Amirfazli 2009 report Cd of order 1)
  inLayer: 0.6,         // share of the passing air speed a drop feels low in the boundary layer (Simon & White fit)
  viscous: 120,         // sliding drag = viscous * mu * a * speed (fits Kim, Lee & Kang's sliding speeds)
  maxSlide: 3,          // m/s
  D: 2.6e-5,            // water vapour diffusivity in air, m^2/s
  cSat: 0.030,          // saturated vapour density at about 29 C (sunlit glass and paint), kg/m^3
  humidity: 0.6,
  minVol: 0.15e-9,      // m^3 (0.15 uL): smaller than this is a dry spot, gone
  // road glass with a film of road grime (clean glass is lower; rain-repellent coatings are much higher)
  glass: { eq: 47, adv: 60, rec: 35 },
  // waxed clear coat (beading paint)
  paint: { eq: 80, adv: 95, rec: 65 },
};

const RAD = Math.PI / 180;

// the cap's shape for a volume (m^3) and a contact angle: base radius a, height h, cross-section to the air, mass
export function dropShape(vol, surf) {
  const th = surf.eq * RAD, c = Math.cos(th), s = Math.sin(th);
  const k = (2 - 3 * c + c * c * c) / (s * s * s);
  const a = Math.cbrt(3 * vol / (Math.PI * k));
  const R = a / s;
  return { a, h: R * (1 - c), area: R * R * (th - s * c), mass: vol * DROPS.rhoWater, th };
}

export function holdForce(shape, surf) {
  return DROPS.kHold * DROPS.gamma * 2 * shape.a * (Math.cos(surf.rec * RAD) - Math.cos(surf.adv * RAD));
}

// env: { along, across } accelerations on the drop in the surface's own directions (m/s^2: gravity and the car's
// g-forces); air: speed of the passing air along +along (m/s). Returns the force (N) and whether the drop moves.
export function dropForces(vol, surf, env, air) {
  const sh = dropShape(vol, surf);
  const U = DROPS.inLayer * air;
  const fa = sh.mass * env.along + 0.5 * DROPS.rhoAir * DROPS.cd * sh.area * U * Math.abs(U);
  const fc = sh.mass * env.across;
  const hold = holdForce(sh, surf);
  const f = Math.hypot(fa, fc);
  return { fa, fc, f, hold, moves: f > hold, shape: sh };
}

// one drop: { s, u, vol, vs, vu } (s along, u across, metres on the surface). Moves, dries.
export function stepDrop(d, surf, env, air, dt) {
  const F = dropForces(d.vol, surf, env, air);
  if (F.moves) {
    const sp = Math.min(DROPS.maxSlide, (F.f - F.hold) / (DROPS.viscous * DROPS.mu * F.shape.a));
    d.vs = sp * F.fa / F.f; d.vu = sp * F.fc / F.f;
    d.s += d.vs * dt; d.u += d.vu * dt;
  } else { d.vs = 0; d.vu = 0; }
  // drying (Hu & Larson), faster in moving air (Ranz-Marshall)
  const a = F.shape.a, U = DROPS.inLayer * Math.abs(air);
  const re = U * 2 * a / DROPS.nuAir;
  const vent = 1 + 0.3 * Math.sqrt(re) * Math.cbrt(0.6);
  const dm = Math.PI * a * DROPS.D * DROPS.cSat * (1 - DROPS.humidity) * (0.27 * F.shape.th * F.shape.th + 1.30) * vent;
  d.vol -= dm / DROPS.rhoWater * dt;
  return F;
}

// drops that touch become one (volume and position by volume)
export function mergeDrops(list, surf) {
  let merged = 0;
  for (let i = 0; i < list.length; i++) {
    const A = list[i]; if (A.vol <= 0) continue;
    const ra = dropShape(A.vol, surf).a;
    for (let j = i + 1; j < list.length; j++) {
      const B = list[j]; if (B.vol <= 0) continue;
      const rb = dropShape(B.vol, surf).a;
      const ds = A.s - B.s, du = A.u - B.u;
      if (ds * ds + du * du < (ra + rb) * (ra + rb) * 0.8) {
        const V = A.vol + B.vol;
        A.s = (A.s * A.vol + B.s * B.vol) / V; A.u = (A.u * A.vol + B.u * B.vol) / V; A.vol = V;
        B.vol = 0; merged++;
      }
    }
  }
  return merged;
}

const rnd = (r) => (r ? r() : Math.random());
// splash drops: mostly small, a few big (a rough log-normal), in uL
const splashVol = (r, big) => Math.exp(Math.log(big ? 6 : 3) + 0.9 * (rnd(r) + rnd(r) + rnd(r) - 1.5)) * 1e-9;

// ---- the windscreen. Numbers from sabre_wrs_v2.glb: the glass runs from x 1.00 (y 0.965) at its base to x 0.12
// (y 1.40) at the roof, so 0.98 m long at 26.3 deg from level, about 1.2 m wide.
export const SCREEN = { length: 0.98, slope: 26.3, base: [1.0, 0.965, 0], top: [0.12, 1.40, 0], halfBase: 0.58, halfTop: 0.52, maxDrops: 160,
  airBase: 0.45, airTop: 1.05 };   // passing air over the glass as a share of road speed: slow at the base, fast at the roof edge

export function createScreen() { return { drops: [], merged: 0, gone: { top: 0, bottom: 0, side: 0, dry: 0 } }; }

export function screenAir(s, v) { const k = SCREEN.airBase + (SCREEN.airTop - SCREEN.airBase) * Math.max(0, Math.min(1, s / SCREEN.length)); return Math.max(0, v) * k; }

// car: { v (forward m/s), ax, ay (the car's accelerations, ay to the left) }; splash: drops per second hitting the glass
export function stepScreen(sc, car, dt, splash = 0, rand) {
  const sl = SCREEN.slope * RAD;
  // up the glass points back and up; the seat's forces: braking (ax < 0) pushes drops down the glass
  const env = { along: -DROPS.g * Math.sin(sl) + (car.ax || 0) * Math.cos(sl), across: car.ay || 0 };
  let n = splash * dt;
  while (n > 0 && sc.drops.length < SCREEN.maxDrops) {
    if (n < 1 && rnd(rand) > n) break;
    n -= 1;
    sc.drops.push({ s: SCREEN.length * Math.pow(rnd(rand), 1.6), u: (rnd(rand) * 2 - 1) * SCREEN.halfBase, vol: splashVol(rand, true), vs: 0, vu: 0 });
  }
  for (const d of sc.drops) stepDrop(d, DROPS.glass, env, screenAir(d.s, car.v || 0), dt);
  sc.merged += mergeDrops(sc.drops, DROPS.glass);
  sc.drops = sc.drops.filter((d) => {
    if (d.vol < DROPS.minVol) { if (d.vol > 0) sc.gone.dry++; return false; }
    if (d.s > SCREEN.length) { sc.gone.top++; return false; }
    if (d.s < 0) { sc.gone.bottom++; return false; }
    const hw = SCREEN.halfBase + (SCREEN.halfTop - SCREEN.halfBase) * d.s / SCREEN.length;
    if (Math.abs(d.u) > hw) { sc.gone.side++; return false; }
    return true;
  });
  return sc;
}

// ---- the body sides: upright painted panels. Along = backwards (the air's way), across = down. The low band
// (sills and lower doors, behind the wheels' spray) sits in slow air near the road; the upper doors in the full flow.
export const PANELS = {
  low: { length: 4.4, height: 0.35, air: 0.5, maxDrops: 60 },
  high: { length: 3.2, height: 0.45, air: 0.85, maxDrops: 60 },
};

export function createPanel() { return { drops: [], shift: 0 }; }

export function stepPanel(p, kind, car, dt, splash = 0, rand) {
  const P = PANELS[kind];
  const env = { along: car.ax || 0, across: DROPS.g };   // forward accel pushes drops back; gravity pulls them down
  let n = splash * dt;
  while (n > 0 && p.drops.length < P.maxDrops) {
    if (n < 1 && rnd(rand) > n) break;
    n -= 1;
    p.drops.push({ s: rnd(rand) * P.length, u: rnd(rand) * P.height, vol: splashVol(rand, false), vs: 0, vu: 0 });
  }
  let moved = 0, m = 0;
  for (const d of p.drops) { stepDrop(d, DROPS.paint, env, Math.max(0, car.v || 0) * P.air, dt); if (d.vs) { moved += d.vs; m++; } }
  mergeDrops(p.drops, DROPS.paint);
  p.drops = p.drops.filter((d) => d.vol >= DROPS.minVol && d.s <= P.length && d.u <= P.height && d.s >= 0);
  if (m) p.shift += moved / Math.max(1, p.drops.length + m) * dt;   // how far the beads have slid back, on average
  return p;
}

// how much of a panel is beaded (0-1) for the paint shader: the drops' footprints (each drop here stands for many: 60 drops cover a panel)
export function panelCover(p, kind) {
  const P = PANELS[kind];
  let area = 0;
  for (const d of p.drops) { const a = dropShape(d.vol, DROPS.paint).a; area += Math.PI * a * a; }
  return Math.min(1, area / (P.length * P.height * 0.00025));
}
