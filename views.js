// Fixed spots along the loop for snapshots, so every layer is looked at from the same places and two
// snapshots of the same spot can be compared. The game opens one with ?view=NAME (see tools/shoot.mjs).
// Coordinates are Three.js style (x = east, y = up, z = -north), heights relative to BASE.
import { WORLD } from './world.js';
import { START_FINISH_AT } from './track.js';
import { BASE } from './trackmesh.js';
import { sunDirection } from './sun.js';
import { makeFillPlan } from './fill.js';
import { riverPath } from './trackmesh.js';
import { makeWaterway } from './waterway.js';

export function makeViews(track, heightAt) {
  const P = track.points, n = P.length;
  const at = (s) => P[((Math.round(s) % n) + n) % n];
  // a point on the road (or d metres to its left), on the road's surface
  const pointAt = (s, d = 0) => {
    const q = at(s), x = q.x - Math.sin(q.heading) * d, y = q.y + Math.cos(q.heading) * d;
    return [x, q.h - d * Math.tan(q.bank) - BASE, -y];
  };
  // the game's chase camera: 6.8 m behind the car, 2.3 m up, looking at it
  const chase = (s, back = 6.8, up = 2.3, fov = 60) => {
    const q = at(s), c = Math.cos(q.heading), sn = Math.sin(q.heading), car = pointAt(s);
    const pos = [car[0] - c * back, car[1] + up, car[2] + sn * back];
    pos[1] = Math.max(pos[1], heightAt(pos[0], -pos[2]) - BASE + 1);
    return { carS: Math.round(s), cam: { pos, target: [car[0], car[1] + 0.9, car[2]], fov } };
  };
  const T = Object.fromEntries(track.turns.map((t) => [t.name.split(' ')[0], t.s]));
  const ford = P.filter((p) => p.ford);
  const mid = ford[Math.floor(ford.length / 2)];
  // the spots below are the first world's own; any other world is looked at from twelve places spread round its lap
  if (WORLD.id !== 'bhaktapur') return Object.fromEntries(Array.from({ length: 12 }, (_, k) => [`${String(k + 1).padStart(2, '0')}_lap`, chase(START_FINISH_AT + k * track.length / 12)]));
  return {
    '01_start_straight': chase(120),
    '02_city_temple_square': chase(T.T18 - 25),
    '03_river_ford': chase(T.T4 + 50),
    '03b_ford_from_the_bank': (() => { const pos = pointAt(mid.s - 70, -45); pos[1] += 9;
      pos[1] = Math.max(pos[1], heightAt(pos[0], -pos[2]) - BASE + 3);   // the baked land rose here: keep the camera 3 m above it, not inside the hill
      return { carS: Math.round(mid.s - 15), cam: { pos, target: pointAt(mid.s), fov: 55 } }; })(),
    // the water over the road at the crossing, from the chase camera (his shimmer screenshot, Dec 21)
    '03c_ford_water': chase(mid.s - 20),
    // the pond from the climb above it (Dec 21: his "I can't see the big pond"): from the driver's height at s 1700, looking at it
    '38_pond_look': (() => { const w = makeWaterway(track), c = w.frame.at(121), pos = pointAt(1700, 0); pos[1] += 1.3;
      return { carS: 1690, cam: { pos, target: [c.x, w.pondLevel - BASE, -c.y], fov: 60 } }; })(),
    // the crossing from above (Dec 21: the river and the road water as one, no strip between them)
    '37_crossing_top': (() => { const c = pointAt(mid.s); return { carS: Math.round(mid.s - 60), cam: { pos: [c[0] + 0.5, c[1] + 95, c[2] + 18], target: c, fov: 60 } }; })(),
    // the mountain road's cut faces and banks (his "random triangle" mounds, Dec 21): a long cut, a short one, a bank
    // past the city gate (Dec 21): the market behind the fence, the ditches, the jungle
    // the waterfall from the road (Dec 21: now on the right, 44 m off), and the pond on the left from the climb
    '32_falls_from_road': (() => { const w = makeWaterway(track), a = w.frame.at(w.W.fall.u), pos = pointAt(mid.s - 12, 0); pos[1] += 1.4;
      return { carS: Math.round(mid.s - 40), cam: { pos, target: [a.x, w.lipLevel - BASE - 3, -a.y], fov: 60 } }; })(),
    '33_pond_from_climb': chase(1640),
    '31_gate_close': chase(612), '27_market': chase(705), '28_ditches': chase(835), '29_jungle': chase(1010), '30_gate_from_mountain': chase(3700),
    '24_mountain_cut': chase(1590), '34_summit': chase(2620), '35_descent': chase(3260), '36_rollers': chase(1755), '25_short_cut': chase(3100), '26_outcrop_bank': chase(1990),
    '04_ridge_crest_climb': chase(T.T6 - 50),
    '05_switchbacks': (() => { const pos = pointAt(T.T7 - 60, -40); pos[1] += 35;
      return { carS: Math.round(T.T7 + 40), cam: { pos, target: pointAt(T.T8 + 5), fov: 60 } }; })(),
    '06_the_drop': chase(T.T11 - 30),
    '07_valley_hairpin': chase(T.T14 - 60),
    '08_overview': { carS: null, cam: { pos: [250, 1150, 700], target: [250, 0, -450], fov: 55 } },
    // new for layer 2: looking at the Himalayas, and straight towards the low sun
    // new for layer 2: from the highest point of the loop, looking north to the Himalayas
    '09_himalaya_view': (() => { const top = P.reduce((a, b) => (b.h > a.h ? b : a)); const pos = pointAt(top.s, 2); pos[1] += 3;
      return { carS: Math.round(top.s), cam: { pos, target: [pos[0], pos[1] + 25, pos[2] - 1000], fov: 50 } }; })(),
    // new for layer 5: the narrow alley paved with stone slabs, and close beside a mountain crash rail
    '11_alley': chase(T.T16 + 20),
    '12_rail_close': (() => { const s0 = T.T13 + 60, pos = pointAt(s0, -3.5); pos[1] += 1.4;
      return { carS: Math.round(s0 + 25), cam: { pos, target: pointAt(s0 + 30, -7.5), fov: 60 } }; })(),
    // new for layer 6: the houses. Down the main street, a close look at the fronts, the city from above, and the
    // thinning-out where the mountain road comes in (T15) and where the city ends (T1 Gate)
    '13_main_street': chase(330),
    // post-processing: the stretch heading most toward the sun, camera tilted up so the sun sits in the top of the
    // picture (sun glare, bloom). At 2:15 PM the sun is 31 deg up, above a level chase camera's view.
    '19_into_the_sun': (() => { const d = sunDirection(), az = Math.atan2(-d[2], d[0]), el = Math.asin(d[1]);
      let best = P[0], bd = 9; for (const q of P) { const e = Math.abs(Math.atan2(Math.sin(q.heading - az), Math.cos(q.heading - az))); if (e < bd) { bd = e; best = q; } }
      const v = chase(best.s), pos = v.cam.pos, look = el - 0.33;
      return { carS: v.carS, cam: { pos, target: [pos[0] + Math.cos(az) * Math.cos(look) * 100, pos[1] + Math.sin(look) * 100, pos[2] - Math.sin(az) * Math.cos(look) * 100], fov: 60 } }; })(),
    '14_house_fronts': (() => { const s0 = 260, pos = pointAt(s0, -2.5); pos[1] += 1.5;
      return { carS: Math.round(s0 - 12), cam: { pos, target: pointAt(s0 + 14, 6.5), fov: 60 } }; })(),
    // a house wall from 2-3 m, at a slant: what the 2048 textures, brick depth and anti-repeat change (Dec 21)
    '14b_wall_close': (() => { const s0 = 262, w = at(s0).wallL || at(s0).wall || 6.5, pos = pointAt(s0 - 3, w - 2.2); pos[1] += 1.6;
      const tg = pointAt(s0 + 1, w + 0.2); tg[1] += 2.2;
      return { carS: Math.round(s0 - 20), cam: { pos, target: tg, fov: 50 } }; })(),
    // a deep front yard on the left, from the road: its pots, fence and the houses set back (Dec 21, steps 2-4)
    '14c_front_yard': (() => { let s0 = 300;
      for (let i = 0; i < n; i++) { if (P[i].section !== 'city' || P[i].s < 150) continue; let ok = true; for (let k = 0; k < 24; k++) if (!(P[(i + k) % n].yardL >= 2.5)) { ok = false; break; } if (ok) { s0 = P[i].s + 6; break; } }
      const w = at(s0).wall, pos = pointAt(s0 - 9, 0.5); pos[1] += 1.4; const tg = pointAt(s0 + 2, w + 1.6); tg[1] += 1.2;
      return { carS: Math.round(s0 - 30), cam: { pos, target: tg, fov: 58 } }; })(),
    '15_city_from_above': (() => { const pos = pointAt(250, -70); pos[1] += 45;
      return { carS: 250, cam: { pos, target: pointAt(380, 8), fov: 55 } }; })(),
    '16_city_gate_in': chase(T.T15 - 40),
    '17_gate_out': chase(T.T1 - 70),
    '18_temple': (() => { const s0 = T.T18 + 18, pos = pointAt(s0 - 6, -4); pos[1] += 1.6;
      return { carS: Math.round(s0 - 14), cam: { pos, target: pointAt(s0 + 6, 16), fov: 62 } }; })(),
    // new for layer 3: straight down on open ground beside the road (does a ground texture repeat in a grid?)
    '10_ground_from_above': (() => { const p = pointAt(140, -160); const g = heightAt(p[0], -p[2]) - BASE;
      return { carS: null, cam: { pos: [p[0], g + 45, p[2]], target: [p[0] + 0.01, g, p[2] - 0.5], fov: 60 } }; })(),
    // new for steps 7-9 of the whole-map plan: a farm, the suspension bridge and the chorten, seen from the road
    '20_farm': fillView('farmhouse'), '21_bridge': fillView('bridge', 2.5), '22_chorten': fillView('chorten'), '23_tea_shop': fillView('teashop'),
    ...homeViews(),
  };
  // the first house (homestead.js), Dec 24: from where the car waits, from the road, up the drive, and round it. [eye u, v, height over the yard], [looked at], angle
  function homeViews() {
    const h = track.home; if (!h) return {}; const base = h.z0 - BASE + h.plan.yard.up, at3 = ([u, v, z]) => { const [x, y] = h.toWorld(u, v); return [x, base + z, -y]; };
    const V = { '30_home': [[17.6, 48.6, 2.3], [2, 61, 1.9], 62], '31_home_gate': [[10, 1.5, -0.3], [1.5, 40, 1.4], 60], '32_home_front': [[4.5, 46.5, 2.2], [-3.5, 63, 3.9], 66], '33_home_garage': [[-3, 51, 1.7], [-17, 54, 1.5], 62], '34_home_above': [[34, 22, 26], [0, 54, 0], 55], '35_home_back': [[-24, 88, 6], [-3, 64, 2], 60], '36_home_east': [[20, 70, 3.4], [-2, 62, 3], 62], '37_home_door': [[-0.5, 57.6, 1.6], [-3.2, 62, 1.9], 60], '38_home_mountains': [[12, 47, 2.4], [9, 80, 3.2], 60], '39_home_far': [[95, -4, 1.5], [0, 50, 1], 40], '40_home_drive': [[0.6, 17, -0.2], [5, 46, 1.6], 62], '41_home_in_garage': [[-20, 51, 2.2], [-13, 54, 1.2], 70], '42_home_place': [[13, 57.5, 2.2], [18.6, 62.6, 0], 55] };
    return Object.fromEntries(Object.entries(V).map(([k, [eye, look, fov]]) => [k, { carS: null, carAt: h.stand, cam: { pos: at3(eye), target: at3(look), fov } }]));
  }

  // from the road's edge nearest a piece, eye height, looking at it (needs the baked land; else the start straight)
  function fillView(kind, up = 1.7) {
    const pc = track.ground ? (fillPlan ??= makeFillPlan(track, track.ground.height, riverPath(track))).find((p) => p.kind === kind) : null;
    if (!pc) return chase(120);
    let qi = 0; P.forEach((q, i) => { if (Math.hypot(q.x - pc.x, q.y - pc.y) < Math.hypot(P[qi].x - pc.x, P[qi].y - pc.y)) qi = i; });
    const q = P[qi], dx = pc.x - q.x, dy = pc.y - q.y, d = Math.hypot(dx, dy), back = kind === 'bridge' ? 25 : 18;
    const x = pc.x - (dx / d) * (pc.r + back), y = pc.y - (dy / d) * (pc.r + back);
    const pos = [x, track.ground.height(x, y) - BASE + up, -y];
    const tz = kind === 'bridge' ? pc.level - BASE + 3 : pc.top - BASE + 3;
    return { carS: null, cam: { pos, target: [pc.x, tz, -pc.y], fov: 60 } };
  }
}
let fillPlan = null;
