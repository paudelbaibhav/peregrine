// The replay's film crew: cameras on the roadside, one after the other, each where it can see the car come, pass and go. Plain maths, no Three.js: test/replay.mjs.
//
// The way the car went is known, so every place is tried out before it is used: is it off the road and out of the car's way, not in a wall, a trunk or a pot, and how
// long can it see the car from there, with every wall, hill, house and trunk in between? The best one gets the shot. Where nothing on the roadside sees enough (a tight
// street, a rock corner), the picture rides along with the car for a few seconds. A crash gets its camera first, and the rest of the film is cut round it.
// Same tape, same film: jumping about in time never changes which camera you get. Axes as in cameras.js: x east, y north, z up.
import { wallOf, locate, groundAt, underHill } from './track.js';
import { landUnder, solidAt } from './camera.js';

export const FILM = {
  long: [2.4, 6.5],         // s a roadside shot lasts, at the least and at the most
  piece: 20,                // s of the film that are planned in one go
  ride: 3.4, rides: ['side', 'far', 'hood', 'bumper'],      // s along with the car, and which views (cameras.js), in turn
  come: [1.7, 2.7, 3.9], still: [7, 12, -8], stand: 3,      // s until the car passes a new camera; m along the road from a car that stands (slower than `stand` m/s)
  up: [0.6, 1.6, 3.4],      // m above the ground: in the grass, at the shoulder, on a step ladder
  off: 2.3, wall: 0.7,      // m outside the road's edge, and kept from a wall
  clear: 2.7,               // m between the camera and the way the car's middle takes: nobody gets run over
  see: 90, beat: 0.4,       // m: further than this it is a dot; s between two looks
  crash: [2.2, 3.5], spots: [9, 14, -9, 6, -14],            // s before and after a crash that one camera stays for; m along the road from it
  size: 0.30, fov: [13, 56], zoom: 2.2, pan: 9,             // share of the picture's width that the car fills, degrees, and how quickly the zoom and the hand follow (1/s)
};
const mix = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), S = 240;

export function createCrew({ track, heightAt = null }) {
  const P = track.points, N = P.length, L = track.length, idx = (s) => ((Math.round(s / L * N) % N) + N) % N;
  // is the straight line between two places free? A look every metre is enough: walls, houses and hills are thicker, trunks are asked for by themselves
  let looks = 0;
  function sees(a, b, hint) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.hypot(dx, dy, dz), n = Math.ceil(d / 1.1); looks++;
    for (let k = 1; k < n; k++) {
      const f = k / n, x = a.x + dx * f, y = a.y + dy * f, z = a.z + dz * f; if (d * (1 - f) < 1.6) break;
      if (solidAt(track, heightAt, x, y, z + 0.35, hint)) return false;      // (0.35: solidAt keeps 0.4 m from the ground, a look may pass lower)
      if (track.solids) for (const o of track.solids(x, y, 0.25)) if (!(track.net && underHill(locate(track, x, y, hint))) && (o.top == null || z < (heightAt ? heightAt(o.x, o.y) : z) + o.top)) return false;
    }
    return true;
  }
  // a camera beside the road, `u` m along the lap from s: on that side, that high. null: no room there
  // w: a point of the car's way, u: metres on from it (on whatever road the car was there)
  function spot(w, u, side, up) {
    const R = w.at && w.at.road, s = w.s + u; let i, p, half, room;
    if (R) { const n = R.points.length, a = Math.round(w.at.a + u); if (!R.closed && (a < 1 || a > n - 2)) return null; const k = ((a % n) + n) % n; p = R.points[k]; i = R.base + k; half = p.half; room = p.tunnel ? half - 1 : p.deck ? half : half + FILM.off; } else { i = idx(((s % L) + L) % L); p = P[i]; half = p.width / 2; room = wallOf(p, side) - FILM.wall; }
    const d = side * Math.min(room, half + FILM.off); if (room < half - 1.5) return null;
    const x = p.x - Math.sin(p.heading) * d, y = p.y + Math.cos(p.heading) * d, l = locate(track, x, y, i), g = groundAt(track, l), z = Math.max(g.height, heightAt ? landUnder(track, heightAt, x, y, l) : g.height) + up;
    if (solidAt(track, heightAt, x, y, z, i) || (track.solids && !underHill(l) && track.solids(x, y, 0.9).length)) return null;
    if (track.props && track.props.tops) for (const o of track.props.tops(x, y)) if (Math.hypot(o.x - x, o.y - y) < o.r + 0.8 && z < o.top + 0.4) return null;
    for (const o of track.posts || []) if (Math.abs(o.x - x) < 0.6 && Math.abs(o.y - y) < 0.6) return null;
    return { x, y, z, i, side, up };
  }
  const near = (c, W, a, b) => { let d = Infinity; for (let k = a; k <= b && k < W.length; k++) d = Math.min(d, Math.hypot(W[k].x - c.x, W[k].y - c.y)); return d; };
  const car = (w) => ({ x: w.x, y: w.y, z: w.z + 0.75 });

  // the film of one stretch without a jump: W the way (replay.js way()), C the crashes in it. A generator: it does a little, then lets the game draw
  function* stretch(W, C, end) {
    const out = [], fixed = [], sec = (k) => Math.round(k * S / 24), K = W.length - 1; if (K < 1) return out; if (track.net) { let h = -1; for (const w of W) { w.at = locate(track, w.x, w.y, h); h = w.at.i; } } let last = null, ride = 0;
    // the crashes first
    for (const c of C) {
      const at = clamp(Math.round((c.n - W[0].n) / 24), 0, K), a = Math.max(fixed.length ? fixed[fixed.length - 1].kb : 0, at - sec(FILM.crash[0])), b = Math.min(K, Math.round((c.last - W[0].n) / 24) + sec(FILM.crash[1])); if (b - a < sec(1)) continue;
      let best = null, bs = -Infinity;
      for (const u of FILM.spots) for (const side of [1, -1]) for (const up of [0.9, 1.7, 3.2]) {
        const q = spot(W[at], u, side, up); yield; if (!q || near(q, W, a, b) < FILM.clear + 0.6) continue; let ok = 0, n = 0, miss = 0;
        for (let k = a; k <= b; k += 4) { n++; const w = W[k], imp = Math.abs(k - at) <= 6 ? 3 : 1; if (Math.hypot(w.x - q.x, w.y - q.y) < 70 && sees(q, car(w), q.i)) ok += imp; else { miss += imp; if (miss > 5) break; } n += imp - 1; yield; }
        const d = Math.hypot(W[at].x - q.x, W[at].y - q.y), front = Math.cos(Math.atan2(q.y - W[at].y, q.x - W[at].x) - W[Math.max(0, at - 3)].yaw), v = miss > 5 ? -1 : ok / n * 6 - Math.abs(d - 10) * 0.08 + front * 0.6 + (up === 1.7 ? 0.2 : 0);
        if (v > bs) { bs = v; best = q; }
      }
      if (best && bs > 3.6) fixed.push({ ka: a, kb: b, kind: 'road', ...best, crash: true });
    }
    // then everything between them
    let k = 0, f = 0;
    const put = (ka, kb, shot) => out.push({ a: W[0].n + ka * 24, b: W[0].n + kb * 24, ...shot, ka, kb });
    while (k < K) {
      const F = fixed[f]; if (F && k >= F.ka) { put(k, F.kb, F); k = F.kb; last = F; f++; continue; }
      const until = F ? F.ka : K, left = until - k; let best = null, bs = -Infinity;
      if (left >= sec(1.2)) {
        const stands = W[k].v < FILM.stand && W[Math.min(K, k + 20)].v < FILM.stand, tries = stands ? FILM.still.map((u) => [W[k], u]) : FILM.come.map((t) => [W[Math.min(K, k + sec(t))], 0]);
        for (const [w0, u] of tries) for (const side of [1, -1]) for (const up of FILM.up) {
          if (last && last.kind === 'road' && last.up === up && last.side === side) continue;                        // (never the same picture twice running)
          const q = spot(w0, u, side, up); yield; if (!q) continue; const most = Math.min(until, k + sec(stands ? 9 : FILM.long[1])); let e = k, min = Infinity, far = 0;
          for (let j = k; j <= most; j += sec(FILM.beat)) { const w = W[j], d = Math.hypot(w.x - q.x, w.y - q.y); if (d > FILM.see || (j > k + 5 && d > 55 && d > far) || d < FILM.clear || !sees(q, car(w), q.i)) break; far = d; min = Math.min(min, d); e = j; yield; }
          if (e >= most - 4) e = most; if (near(q, W, k, e) < FILM.clear) continue;
          const v = (e - k) / 10 + (min < 12 ? 1.2 : 0) + (last && last.side !== side ? 0.4 : 0) + (last && last.up !== up ? 0.5 : 0); if (e - k >= Math.min(left, sec(FILM.long[0])) && v > bs) { bs = v; best = { ...q, kind: 'road', ke: e }; }
        }
      }
      if (best) { let e = best.ke; if (until - e < sec(1.2) && until - k <= sec(FILM.long[1] + 1.5)) e = until; put(k, e, best); k = e; last = best; }
      else { let e = Math.min(until, k + sec(FILM.ride)); if (until - e < sec(1.2)) e = until; const kind = FILM.rides[ride++ % FILM.rides.length]; if (last && last.kind !== 'road' && out.length && left < sec(1.2)) { out[out.length - 1].b = W[0].n + e * 24; } else put(k, e, { kind }); last = { kind }; k = e; }
      yield;
    }
    if (out.length) out[out.length - 1].b = end; return out;
  }
  // the whole film from a to b, worked out in pieces of FILM.piece seconds, each by itself: film.at(n) gives the shot for a moment, or null while the crew is
  // still on its way there (film.work(ms) goes on with it, the piece that is wanted first)
  function film(tape, a, b) {
    const way = tape.way(a, b), crashes = tape.events('crash', a, b), parts = []; let cur = [];
    const add = (W, end) => {      // (never cut in two while a crash's own camera stands)
      const free = (k) => crashes.every((c) => W[k].n < c.n - (FILM.crash[0] + 1) * S || W[k].n > c.last + (FILM.crash[1] + 1) * S), L = FILM.piece * 10; let from = 0;
      for (let k = L; k < W.length - L / 2; k++) if (k - from >= L && free(k)) { parts.push({ W: W.slice(from, k + 1), end: W[k].n }); from = k; }
      parts.push({ W: W.slice(from), end });
    };
    for (const w of way) { if (w.jump && cur.length) { add(cur, w.n); cur = []; } cur.push(w); } if (cur.length) add(cur, b);
    let want = 0; const now = () => performance.now();
    function next(p) {
      if (!p.gen) p.gen = stretch(p.W, crashes.filter((c) => c.n >= p.W[0].n && c.n < p.end), p.end);
      const r = p.gen.next(); if (!r.done) return; const from = p === parts[0] ? a : p.W[0].n; p.shots = r.value.length ? r.value : [{ kind: 'far', b: p.end }]; p.shots[0].a = from;
    }
    const of = (n) => { let i = 0; while (i + 1 < parts.length && parts[i + 1].W[0].n <= n) i++; return i; };
    const F = { parts, get ready() { return parts.every((p) => p.shots); }, get shots() { return parts.flatMap((p) => p.shots || []); },
      work(ms) { const t = now(); while (now() - t < ms) { let p = null; for (let k = 0; k < parts.length && !p; k++) { const q = parts[(want + k) % parts.length]; if (!q.shots) p = q; } if (!p) return true; next(p); } return false; },
      at(n, wait = false) { if (!parts.length) return null; want = of(n); const p = parts[want]; if (!p.shots) { if (!wait) return null; while (!p.shots) next(p); } let s = p.shots[0]; for (const q of p.shots) if (q.a <= n) s = q; else break; return s; } };
    return F;
  }

  // the picture from a roadside camera, once a frame: it follows the car like a hand on a long lens. aim: where the car is drawn (x, y, z), aspect of the picture
  const eye = { shot: null, x: 0, y: 0, z: 0, fov: 40, t: 0 };
  function look(shot, aim, dt, aspect) {
    const fresh = eye.shot !== shot, d = Math.max(1, Math.hypot(aim.x - shot.x, aim.y - shot.y, aim.z + 0.6 - shot.z)), want = clamp(2 * Math.atan(4.4 / (2 * FILM.size * Math.max(1, aspect) * d)) * 180 / Math.PI, ...FILM.fov);
    if (fresh) { eye.shot = shot; eye.x = aim.x; eye.y = aim.y; eye.z = aim.z + 0.6; eye.fov = want; }
    const k = 1 - Math.exp(-dt * FILM.pan); eye.x += (aim.x - eye.x) * k; eye.y += (aim.y - eye.y) * k; eye.z += (aim.z + 0.6 - eye.z) * k; eye.fov += (want - eye.fov) * (1 - Math.exp(-dt * FILM.zoom)); eye.t += dt;
    // (never so far behind that the car leaves the picture)
    const most = 0.22 * d * Math.tan(eye.fov * Math.PI / 360) * 2 * Math.max(1, aspect) * 0.5, ex = aim.x - eye.x, ey = aim.y - eye.y, e = Math.hypot(ex, ey); if (e > most) { eye.x += ex * (1 - most / e); eye.y += ey * (1 - most / e); }
    const w = 0.0022 * d * eye.fov / 40, t = eye.t; return { pos: { x: shot.x, y: shot.y, z: shot.z }, target: { x: eye.x + w * Math.sin(t * 1.3), y: eye.y + w * Math.sin(t * 1.1 + 2), z: eye.z + w * 0.7 * Math.sin(t * 1.7 + 1) }, fov: eye.fov, cut: fresh };
  }
  return { film, look, sees, spot, forget() { eye.shot = null; }, get looks() { return looks; } };
}
