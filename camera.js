// Chase camera that never ends up inside a wall, a hill or (later) a house. Plain maths, no Three.js, so the
// tests can check it in Node. Coordinates are the physics ones: x east, y north (left of east), z height in
// metres above sea level (the same z as car.z and heightAt).
//
// How racing games do it: look along the line from the car to where the camera wants to be. If something solid
// is in the way, put the camera just in front of it, toward the car. When the way is clear again, ease it back
// out (quick to come in, slow to go out, so it never pops through a wall and never jumps back).
import { locate, groundAt, wallOf, wallHOf } from './track.js';
import { TUNNEL } from './net.js';

// Anything else solid (the houses layer can add its boxes here): blocker(x, y, z) -> true if that point is inside it.
export const cameraBlockers = [];
export function addCameraBlocker(fn) { cameraBlockers.push(fn); }

export const CAM = { step: 0.25, margin: 0.4, wallTop: 0.3, aboveGround: 0.4, inRate: 20, outRate: 2.5 };

// the ground a camera stands over at a spot: the land, but in a tunnel its road (the hill is overhead there). loc: the spot on its road (locate)
const inTube = (loc) => !!(loc.road && !loc.off && loc.road.points[loc.a] && loc.road.points[loc.a].tunnel);
export const landUnder = (track, heightAt, x, y, loc) => (inTube(loc) ? groundAt(track, loc).height : heightAt ? heightAt(x, y) : -Infinity);
// Is this point inside something solid? hint: a track point index near it (speeds up the search).
export function solidAt(track, heightAt, x, y, z, hint) {
  const loc = locate(track, x, y, hint), g = groundAt(track, loc);
  if (inTube(loc)) {                                                             // in a tunnel: its floor, its walls and its vault
    const h = z - g.height, a = Math.abs(loc.d), r = TUNNEL.wall, v = Math.max(0, h - TUNNEL.side) / (TUNNEL.rise - TUNNEL.side + 0.01);
    return h < CAM.aboveGround || h > TUNNEL.rise - 0.45 || a > r * Math.sqrt(Math.max(0, 1 - v * v)) - 0.45;
  }
  if (heightAt && z < heightAt(x, y) + CAM.aboveGround) return true;           // in the hillside or the ground
  const sd = Math.sign(loc.d) || 1;
  if (Math.abs(loc.d) >= wallOf(g, sd) - 0.05 && z < g.height + wallHOf(g, sd) + CAM.wallTop) return true;   // in or behind a wall below its top
  for (const b of cameraBlockers) if (b(x, y, z)) return true;
  return false;
}

// First: if the camera spot is behind a wall (below its top), slide it along the road's cross-line to just inside
// the wall, as racing games do: the camera then runs along the wall behind the car rather than diving at it.
export function offWalls(track, spot, hint = -1) {
  const loc = locate(track, spot.x, spot.y, hint), g = groundAt(track, loc);
  const lim = wallOf(g, Math.sign(loc.d) || 1) - CAM.margin;
  if (Math.abs(loc.d) <= lim || spot.z >= g.height + wallHOf(g, Math.sign(loc.d) || 1) + CAM.wallTop) return spot;
  const nx = -loc.ty, ny = loc.tx, move = (Math.abs(loc.d) - lim) * Math.sign(loc.d);   // left of the road = +
  return { x: spot.x - nx * move, y: spot.y - ny * move, z: spot.z };
}

// How far along the line from `from` to `to` ({x, y, z}) the camera can go: 0..1 (1 = all the way).
export function clearShare(track, heightAt, from, to, hint = -1) {
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z, len = Math.hypot(dx, dy, dz);
  if (len < 1e-6) return 1;
  const steps = Math.ceil(len / CAM.step);
  for (let k = 1; k <= steps; k++) {
    const f = k / steps;
    if (solidAt(track, heightAt, from.x + dx * f, from.y + dy * f, from.z + dz * f, hint)) {
      return Math.max(0, (f * len - CAM.step - CAM.margin) / len);              // just in front of it
    }
  }
  return 1;
}

// One frame: share is the camera's current share of its full distance (start at 1). Returns the new share:
// it comes in at once to what is clear, and goes back out slowly.
export function nextShare(share, clear, dt) {
  if (clear < share) return clear;                                               // never stay inside: snap in
  return share + (clear - share) * Math.min(1, dt * CAM.outRate);
}
