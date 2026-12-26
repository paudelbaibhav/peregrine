// The mini map: round, top right, turning with the car (the car's arrow always points up), a compass N on the
// rim, the road ahead lit up so the coming curves show. His choices on Dec 20 (call): "on right side top", "a round
// mini map", rotating with the car, "like GTA compass". No signs on it (his words: the map will carry missions
// later; the signs are on the real road, signs.js). N switches it on and off (kept between visits).
//
// How racing games do it (Forza Horizon, GTA V): heading-up by default, the player's arrow fixed, a little
// below the centre in a driving game so more road ahead fits; the route ahead drawn in a bright colour; the map
// zooms out with speed. Drawn on a plain 2D canvas (a few paths a frame, well under a millisecond), nothing in
// the 3D scene, so it costs the frame rate almost nothing.
//
// Plain maths first (Node tests use it), then the canvas part (browser only). Never touches the car or physics.
import { routeAhead } from './routes.js';
export const MAP = {
  size: 190,            // CSS pixels across
  carDown: 0.3,         // the car sits this share of the radius below the centre (more road ahead in view)
  near: 170,            // metres from the centre to the rim when stopped ...
  far: 380,             // ... and at most, at speed
  perMps: 6,            // metres of view added per m/s of speed
  zoomRate: 1.5,        // how quickly the zoom follows (per second)
  ahead: 600,           // metres of road ahead lit up
  every: 4,             // metres between the points of the drawn road
};

export function viewRange(speedMps) { return Math.min(MAP.far, MAP.near + Math.abs(speedMps) * MAP.perMps); }

// World (x east, y north, metres) to the map's pixels, for a car at (cx, cy) heading `yaw` (0 = east, left +).
// R = the map's radius in px, range = metres from the centre to the rim. The car is at (0, carDown*R) from the
// centre; ahead of the car is up (-y on the screen).
export function toMap(x, y, cx, cy, yaw, R, range) {
  const dx = x - cx, dy = y - cy, k = R / range;
  const fwd = dx * Math.cos(yaw) + dy * Math.sin(yaw);       // metres ahead of the car
  const left = -dx * Math.sin(yaw) + dy * Math.cos(yaw);     // metres to its left
  return { x: -left * k, y: -fwd * k + MAP.carDown * R };
}

// The same on a road past the lap (net.js): from its point `a`, the way the car faces
export function wayAhead(R, a, yaw, len = MAP.ahead, step = MAP.every) {
  const P = R.points, n = P.length, dir = Math.cos(yaw - P[a].heading) >= 0 ? 1 : -1, out = []; let walked = 0, j = a;
  while (walked <= len) { out.push({ x: P[j].x, y: P[j].y }); const k = j + dir * step; if (!R.closed && (k < 0 || k >= n)) break; const m = ((k % n) + n) % n; walked += Math.hypot(P[m].x - P[j].x, P[m].y - P[j].y); j = m; }
  return out;
}
// every road past the lap as a path of its own: [{ path, wide (metres), big }]
export function netPaths(net, every = MAP.every) {
  return net ? net.roads.map((R) => { const path = new Path2D(); for (let i = 0; i < R.points.length; i += every) (i ? path.lineTo(R.points[i].x, R.points[i].y) : path.moveTo(R.points[i].x, R.points[i].y)); if (R.closed) path.closePath(); else path.lineTo(R.points.at(-1).x, R.points.at(-1).y); return { path, wide: R.K.half * 2, big: R.kind === 'highway' }; }) : [];
}

// Where the compass N sits on the rim: the direction of north, turned like the map. Unit vector from the centre.
export function northOnRim(yaw) { return { x: -Math.cos(yaw), y: -Math.sin(yaw) }; }

// The road from distance s for `len` metres ahead, every `step` metres: [{x, y}] in world metres.
export function roadAhead(track, s, len = MAP.ahead, step = MAP.every) {
  const P = track.points, n = P.length, L = track.length;
  let i = P.findIndex((p, m) => p.s <= s && (m === n - 1 || P[m + 1].s > s));
  if (i < 0) i = 0;
  const out = [];
  let walked = 0, j = i;
  while (walked <= len) { out.push({ x: P[j].x, y: P[j].y }); const before = P[j].s; j = (j + step) % n; walked += ((P[j].s - before) % L + L) % L || step; }
  return out;
}

// ------------------------------------------------------------------------------------------- browser part
// startAt: metres along the lap of the start/finish line.
export function createMiniMap(track, startAt) {
  const dpr = Math.min(devicePixelRatio || 1, 2), S = MAP.size, R = S / 2;
  const canvas = document.createElement('canvas');
  canvas.id = 'minimap'; canvas.width = canvas.height = Math.round(S * dpr);
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  const P = track.points, n = P.length;
  // the whole loop as one path in world metres, made once
  const loop = new Path2D();
  for (let i = 0; i < n; i += MAP.every) (i ? loop.lineTo(P[i].x, P[i].y) : loop.moveTo(P[i].x, P[i].y));
  loop.closePath();
  const width = P.reduce((t, p) => t + p.width, 0) / n;      // the road's average width, metres
  const start = P[Math.min(n - 1, Math.round(startAt))];

  const others = netPaths(track.net);

  let on = true, range = MAP.near;
  try { on = localStorage.getItem('peregrine.minimap') !== 'off'; } catch { /* storage blocked */ }
  canvas.style.display = on ? '' : 'none';

  // more: { ghost: { x, y } the best lap's car, finish: metres round the lap of a short run's end, spots: [{ x, y, goal }] the missions' gold boxes (goal: the one to drive to, held at the rim while it is further off), people: the other players } or nothing
  function draw(car, s, dt, more = null) {
    if (!on) return;
    range += (viewRange(car.vx) - range) * Math.min(1, dt * MAP.zoomRate);
    const k = R / range, cx = car.x, cy = car.y, yaw = car.yaw;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, S, S);
    // the disc
    ctx.save();
    ctx.beginPath(); ctx.arc(R, R, R - 2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(18, 26, 34, 0.62)'; ctx.fill();
    ctx.clip();
    // world -> map: centre, car below the centre, turn so the car's heading is up, metres to pixels, north up
    const world = () => {
      ctx.translate(R, R + MAP.carDown * R);
      ctx.rotate(yaw - Math.PI / 2);
      ctx.scale(k, -k);
      ctx.translate(-cx, -cy);
    };
    ctx.save(); world();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (const o of others) { ctx.strokeStyle = 'rgba(0, 0, 0, 0.5)'; ctx.lineWidth = Math.max(o.wide, (o.big ? 8 : 6) / k) + 3 / k; ctx.stroke(o.path); }
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)'; ctx.lineWidth = Math.max(width, 7 / k) + 3 / k; ctx.stroke(loop);
    ctx.strokeStyle = 'rgba(215, 220, 226, 0.95)'; ctx.lineWidth = Math.max(width, 7 / k); ctx.stroke(loop);
    for (const o of others) { ctx.strokeStyle = o.big ? 'rgba(244, 205, 120, 0.95)' : 'rgba(215, 220, 226, 0.95)'; ctx.lineWidth = Math.max(o.wide, (o.big ? 8 : 6) / k); ctx.stroke(o.path); }
    // the road ahead, lit up
    const on2 = more && more.at, way = more && more.route, ahead = way ? routeAhead(way, 900) : on2 ? wayAhead(on2.road, on2.a, yaw) : roadAhead(track, s);
    ctx.beginPath(); ahead.forEach((p, m) => (m ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.strokeStyle = '#3fb6ff'; ctx.lineWidth = Math.max(width * 0.45, 3.2 / k); ctx.stroke();
    // the start/finish line: a short white bar across the road; on a short run its own finish instead
    const end = way ? way.points.at(-1) : more && more.finish != null ? P[Math.min(n - 1, Math.round(more.finish))] : start, turned = end.yaw ?? end.heading, hx = Math.cos(turned), hy = Math.sin(turned), half = Math.max(width, 7 / k) * 0.75;
    ctx.beginPath(); ctx.moveTo(end.x + hy * half, end.y - hx * half); ctx.lineTo(end.x - hy * half, end.y + hx * half);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5 / k; ctx.stroke();
    if (more && more.ghost) { ctx.beginPath(); ctx.arc(more.ghost.x, more.ghost.y, 4.5 / k, 0, Math.PI * 2); ctx.fillStyle = '#bfe4ff'; ctx.fill(); ctx.lineWidth = 1.5 / k; ctx.strokeStyle = '#0b1a2a'; ctx.stroke(); }      // the ghost: a pale dot
    ctx.restore();
    for (const q of (more && more.spots) || []) {      // gold squares; the goal bigger, and never off the map
      const m = toMap(q.x, q.y, cx, cy, yaw, R, range), d = Math.hypot(m.x, m.y), most = R - 13, f = q.goal && d > most ? most / d : 1, h = q.goal ? 6.5 : 4.5;
      ctx.fillStyle = '#ffc04d'; ctx.strokeStyle = '#17130a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.rect(R + m.x * f - h, R + m.y * f - h, 2 * h, 2 * h); ctx.fill(); ctx.stroke();
    }
    for (const q of (more && more.people) || []) {      // the other players (friends.js): a dot in their car's paint, held at the rim while they are further off
      if (q.z == null) continue; const m = toMap(q.x, q.y, cx, cy, yaw, R, range), d = Math.hypot(m.x, m.y), most = R - 11, f = d > most ? most / d : 1; ctx.beginPath(); ctx.arc(R + m.x * f, R + m.y * f, f < 1 ? 5 : 6, 0, Math.PI * 2); ctx.fillStyle = q.hex || '#fff'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.beginPath(); ctx.arc(R + m.x * f, R + m.y * f, f < 1 ? 6.5 : 7.5, 0, Math.PI * 2); ctx.lineWidth = 1; ctx.strokeStyle = '#0b1a2a'; ctx.stroke();
    }
    // the car: an arrow pointing up, a little below the centre
    const ay = R + MAP.carDown * R;
    ctx.beginPath(); ctx.moveTo(R, ay - 9); ctx.lineTo(R + 6.5, ay + 7); ctx.lineTo(R, ay + 3.5); ctx.lineTo(R - 6.5, ay + 7); ctx.closePath();
    ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = '#0b1a2a'; ctx.stroke();
    ctx.restore();
    // the rim and the compass N on it, moving round as the car turns
    ctx.beginPath(); ctx.arc(R, R, R - 2, 0, Math.PI * 2);
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)'; ctx.stroke();
    const nd = northOnRim(yaw), nx = R + nd.x * (R - 4), ny = R + nd.y * (R - 4);
    ctx.beginPath(); ctx.arc(nx, ny, 9, 0, Math.PI * 2); ctx.fillStyle = '#16202a'; ctx.fill();
    ctx.lineWidth = 1.5; ctx.strokeStyle = '#fff'; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = '700 11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('N', nx, ny + 0.5);
  }

  function toggle() {
    on = !on;
    canvas.style.display = on ? '' : 'none';
    try { localStorage.setItem('peregrine.minimap', on ? 'on' : 'off'); } catch { /* storage blocked */ }
    return on;
  }
  return { draw, toggle, get on() { return on; }, canvas };
}
