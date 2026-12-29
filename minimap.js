// The mini map: round, top right, turning with the car (the car's arrow always points up), a compass N on the
// rim. His choices on Dec 20 (call): "on right side top", "a round
// mini map", rotating with the car, "like GTA compass". No signs on it (his words: the map will carry missions
// later; the signs are on the real road, signs.js). N switches it on and off (kept between visits).
//
// How racing games do it (Forza Horizon, GTA V): heading-up by default, the player's arrow fixed, a little
// below the centre in a driving game so more road ahead fits; the route ahead drawn in a bright colour; the map
// zooms out with speed. (Dec 27: "the old blue line that follows the user's next path ... remove that": the road ahead is no longer lit. The way to a
// job you picked, or along the one that runs, is drawn in the gold the big map draws it in.) Drawn on a plain 2D canvas (a few paths a frame, well under a millisecond), nothing in
// the 3D scene, so it costs the frame rate almost nothing.
//
// Plain maths first (Node tests use it), then the canvas part (browser only). Never touches the car or physics.
import { routeAhead } from './routes.js';
import { createPinLogos } from './ui/missionlogos.js';
export const MAP = {
  size: 190,            // CSS pixels across
  carDown: 0.3,         // the car sits this share of the radius below the centre (more road ahead in view)
  near: 170,            // metres from the centre to the rim when stopped ...
  far: 380,             // ... and at most, at speed
  perMps: 6,            // metres of view added per m/s of speed
  zoomRate: 1.5,        // how quickly the zoom follows (per second)
  spot: 11, goal: 14, square: 4.5,      // px: how big (half) a mission's logo is, the one of where you are led, and the gold square of one that has none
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

// every road past the lap as a path of its own: [{ path, wide (metres), big }]
export function netPaths(net, every = MAP.every) {
  return net ? net.roads.map((R) => { const path = new Path2D(); for (let i = 0; i < R.points.length; i += every) (i ? path.lineTo(R.points[i].x, R.points[i].y) : path.moveTo(R.points[i].x, R.points[i].y)); if (R.closed) path.closePath(); else path.lineTo(R.points.at(-1).x, R.points.at(-1).y); return { path, wide: R.K.half * 2, big: R.kind === 'highway' }; }) : [];
}

// Where the compass N sits on the rim: the direction of north, turned like the map. Unit vector from the centre.
export function northOnRim(yaw) { return { x: -Math.cos(yaw), y: -Math.sin(yaw) }; }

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

  const others = netPaths(track.net), logos = createPinLogos(() => {});

  let on = true, range = MAP.near;
  try { on = localStorage.getItem('peregrine.minimap') !== 'off'; } catch { /* storage blocked */ }
  canvas.style.display = on ? '' : 'none';

  // more: { ghost: { x, y } the best lap's car, finish: metres round the lap of a short run's end, spots: [{ x, y, logo, goal }] the missions (logo: whose, ui/missionlogos.js; goal: the one to drive to), route: the way you are led, people: the other players } or nothing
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
    if (track.province) { const near = track.province.paths(cx, cy, range * 1.7); for (const [c, w] of [['rgba(0, 0, 0, 0.42)', 3], ['rgba(172, 180, 188, 0.9)', 0]]) for (const o of near) { ctx.strokeStyle = c; ctx.lineWidth = Math.max(o.wide, (o.big ? 6 : 2.6) / k) + w / k; ctx.stroke(o.path); } }      // (the streets of a province: those near enough to show)
    for (const o of others) { ctx.strokeStyle = 'rgba(0, 0, 0, 0.5)'; ctx.lineWidth = Math.max(o.wide, (o.big ? 8 : 6) / k) + 3 / k; ctx.stroke(o.path); }
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)'; ctx.lineWidth = Math.max(width, 7 / k) + 3 / k; ctx.stroke(loop);
    ctx.strokeStyle = 'rgba(215, 220, 226, 0.95)'; ctx.lineWidth = Math.max(width, 7 / k); ctx.stroke(loop);
    for (const o of others) { ctx.strokeStyle = 'rgba(215, 220, 226, 0.95)'; ctx.lineWidth = Math.max(o.wide, (o.big ? 8 : 6) / k); ctx.stroke(o.path); }
    // the way you are led (to a job, along one, over a track): in gold, as on the big map
    const way = more && more.route; if (way) { ctx.beginPath(); routeAhead(way, 900).forEach((p, m) => (m ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.strokeStyle = '#ffb02e'; ctx.lineWidth = Math.max(width * 0.45, 3.2 / k); ctx.stroke(); }
    // the start/finish line: a short white bar across the road; on a short run its own finish instead
    const end = way ? way.points.at(-1) : more && more.finish != null ? P[Math.min(n - 1, Math.round(more.finish))] : start, turned = end.yaw ?? end.heading, hx = Math.cos(turned), hy = Math.sin(turned), half = Math.max(width, 7 / k) * 0.75;
    ctx.beginPath(); ctx.moveTo(end.x + hy * half, end.y - hx * half); ctx.lineTo(end.x - hy * half, end.y + hx * half);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5 / k; ctx.stroke();
    if (more && more.ghost) { ctx.beginPath(); ctx.arc(more.ghost.x, more.ghost.y, 4.5 / k, 0, Math.PI * 2); ctx.fillStyle = '#bfe4ff'; ctx.fill(); ctx.lineWidth = 1.5 / k; ctx.strokeStyle = '#0b1a2a'; ctx.stroke(); }      // the ghost: a pale dot
    ctx.restore();
    // the missions, each with its own logo, upright (Dec 27: "I don't see the icon on minimap"); the one you are led to is bigger, has a gold ring, lies on top and never leaves the map
    for (const lit of [false, true]) for (const q of (more && more.spots) || []) {
      if (!!q.goal !== lit) continue; const m = toMap(q.x, q.y, cx, cy, yaw, R, range), d = Math.hypot(m.x, m.y), h = lit ? MAP.goal : MAP.spot, most = R - h - 5, f = lit && d > most ? most / d : 1, x = R + m.x * f, y = R + m.y * f, badge = f * d < R + h && q.logo && logos.get(q.logo, 2 * h * dpr);
      if (badge) { ctx.beginPath(); ctx.arc(x, y, h + 1, 0, Math.PI * 2); ctx.fillStyle = lit ? '#ffc04d' : '#17130a'; ctx.fill(); const e = lit ? 1.5 : 0; ctx.drawImage(badge, x - h + e, y - h + e, 2 * (h - e), 2 * (h - e)); }
      else { const g = MAP.square; ctx.fillStyle = '#ffc04d'; ctx.strokeStyle = '#17130a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.rect(x - g, y - g, 2 * g, 2 * g); ctx.fill(); ctx.stroke(); }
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
