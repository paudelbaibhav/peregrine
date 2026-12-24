// Crash damage in the game: carries what the physics touched (track.js writes it down, state.hits) to the car's bent body (damageview.js),
// throws the glass, the splinters and the steam, and makes the car whole again. DAMAGE_NOTES.md. The physics never reads any of it.
import * as THREE from 'three';
import { createDamageView, VIEW } from './damageview.js';
import { contactOf, shorter, createLean, touchLean, stepLean } from './damage.js';
import { locate, groundAt } from './track.js';
import { lampUniforms } from './carlamps.js';

export const FXD = { glass: 26, lamp: 12, bits: 34, steamFrom: 0.28, steamFor: 40, steam: 16, soft: 1.0 };     // pieces a pane, a lamp and a metre of crush throw; steam: the crush (m) that opens the radiator, seconds, puffs a second

export async function createCarDamage({ car, spec, list, model, inner, scene, track, state, base, spawn = () => {}, edge }) {
  const g3 = [0, 0, 0]; let hint = -1;
  const height = (x, z) => { const l = locate(track, x, -z, hint < 0 ? state.hint ?? -1 : hint); hint = l.i; return groundAt(track, l).height - base; };
  const view = await createDamageView({ spec, list, model, scene, inner, edge, ground: (x, z) => { const h = height(x, z); g3[0] = h; g3[1] = (height(x + 0.5, z) - h) * 2; g3[2] = (height(x, z + 0.5) - h) * 2; return g3; } });
  const body = model.getObjectByName('Car_Body') || model, p = new THREE.Vector3(), d = new THREE.Vector3(), q = new THREE.Quaternion(), was = [0, 0], a = [0, 0, 0], g = [0, -9.81, 0], v3 = [0, 0, 0], rand = Math.random; let steam = 0, puff = 0, fresh = true, waiting = [], hitNow = 0; const heard = [];

  // ---------------- in the physics loop, after every step: a hit now, a scrape when the frame is drawn
  let slid = null, slidFor = 0, met = null; const lean = createLean();
  // for the replay (replay.js): `bent`: every hit and scrape the body shows, in order, as the tape noted it (noted: main.js); watching: it is bent by the tape, not by the physics
  let bent = [], watching = false, hurry = false, noted = () => null, late = [];
  const keep = (kind, rec) => { const e = noted(kind, rec) || { kind, ...rec }; bent.push(e); return e; }, deep = (h) => (h && -h.n[0] * h.depth > FXD.steamFrom ? Math.min(1, h.depth) : 0), stands = () => { body.updateWorldMatrix(true, false); return { m: body.matrixWorld.toArray(), v: v3.slice() }; };
  view.onRub = (q, sum) => { if (!watching) keep('rub', { q: { ...q }, sum }); };
  function step(dt) {
    const H = state.hits; if (H && H.length) for (const r of H) { const c = contactOf(car, r); if (r.kind !== 'ground' && !(car.tip && Math.abs(car.tip.phi) > 0.3)) { const vn = Math.max(r.vn, met ? met.vn : 0); met = { c, nx: r.nx, ny: r.ny, vn }; } if (watching) continue; if (c.energy > 0) waiting.push(c); if (c.slide) { slid = c; slidFor += dt; } }
    if (!watching && car.tip && car.tip.onBody && Math.hypot(car.vx, car.vy) > 1) { slid = contactOf(car, { kind: 'ground', vn: 0, energy: 0 }); slidFor += dt; }
  }
  // ---------------- before the car is put in its place for the picture: a crushed car stands where its bent body meets the wall, not where its whole one would (damage.js)
  function place(dt, pose) {
    if (met) { touchLean(lean, met.nx, met.ny, shorter(view.D, met.c), met.vn, pose.x, pose.y); met = null; } const v = Math.hypot(car.vx, car.vy); stepLean(lean, v * dt, dt, pose.x, pose.y);
    if (car.tip && car.tip.onBody) lean.x = lean.y = 0; pose.x += lean.x; pose.y += lean.y;
  }
  // ---------------- once a frame, with the car standing where it is drawn
  function frame(dt, eye) {
    // hits of one frame that push the same way are one hit
    if (waiting.length) { waiting.sort((x, y) => y.energy - x.energy); const one = waiting.shift(); waiting = waiting.filter((w) => { if (w.kind === one.kind && w.n[0] * one.n[0] + w.n[1] * one.n[1] + w.n[2] * one.n[2] > 0.85) { one.energy += w.energy; return false; } return true; }); const t = VIEW.now(); const e = keep('hit', { c: one, at: stands() }); e.deep = deep(view.hit(one)); hitNow = VIEW.now() - t > 2.5 ? -1 : 0.5; }
    while (late.length) again(late.shift(), 0);
    if (slid) { view.scrape(slid, slidFor); slid = null; slidFor = 0; }
    const c = Math.cos(car.yaw), s = Math.sin(car.yaw), vx = car.vx * c - car.vy * s, vy = car.vx * s + car.vy * c, lim = (x) => Math.max(-45, Math.min(45, x)), k = 1 / Math.max(dt, 1e-3), ax = fresh ? 0 : lim((vx - was[0]) * k), ay = fresh ? 0 : lim((vy - was[1]) * k), v = Math.hypot(vx, vy); was[0] = vx; was[1] = vy; fresh = false;
    a[0] = ax * c + ay * s; a[1] = (rand() - 0.5) * Math.min(v, 35) * 1.6; a[2] = ax * s - ay * c;      // (forward, up with the road's shaking, right)
    body.getWorldQuaternion(q).invert(); p.set(0, -9.81, 0).applyQuaternion(q); g[0] = p.x; g[1] = p.y; g[2] = p.z; v3[0] = vx; v3[1] = 0; v3[2] = -vy;
    const E = view.update({ dt, a, g, v: v3, eye, budget: hitNow || (hurry && (hurry = view.busy()) ? 9 : undefined) }); hitNow = 0;      // (working out the hit is this frame's share: after a slow one the bending starts with the next frame)
    if (E) { body.updateWorldMatrix(true, false); for (const e of E) { throwBits(e, vx, vy); tell(e); } }
    { const w = view.whole; lampUniforms.clWhole.value.set(w.headL, w.headR, w.tailL, w.tailR); }
    if (steam > 0) { steam -= dt; puff += dt * FXD.steam * Math.min(1, steam / 12); body.updateWorldMatrix(true, false); while (puff > 1) { puff--; at([1.35 + rand() * 0.45, 0.72 + rand() * 0.2, (rand() - 0.5) * 0.9]); spawn({ layer: 0, tex: 0, x: p.x, y: -p.z, z: p.y + base, vx: vx * 0.5 + (rand() - 0.5) * 0.5, vy: vy * 0.5 + (rand() - 0.5) * 0.5, vz: 0.9 + rand() * 0.8, size: 0.16 + rand() * 0.14, grow: 0.75, life: 1.6 + rand() * 1.6, col: [0.93, 0.94, 0.96], alpha: 0.22, drag: 1.1, buoy: 0.5, wind: 1 }); } }
  }
  const at = (l) => p.set(l[0], l[1], l[2]).applyMatrix4(body.matrixWorld), out = (n) => d.set(n[0], n[1], n[2]).transformDirection(body.matrixWorld);
  function throwBits(e, vx, vy) {
    if (e.type === 'crush') { if (-e.n[0] * e.depth > FXD.steamFrom) steam = Math.max(steam, FXD.steamFor * Math.min(1, e.depth)); return; }
    if (!e.at || e.type === 'hang' || e.type === 'rest') return; const glass = e.type === 'glass' || e.type === 'lamp' || e.type === 'screen', n = Math.round(e.type === 'glass' ? FXD.glass * Math.min(1.6, e.size) : e.type === 'lamp' ? FXD.lamp : 6), wide = (e.size || 0.3) * 0.7;
    out(e.n); const dx = d.x, dy = -d.z; for (let k = 0; k < n; k++) {
      const o = e.type === 'glass' ? [(rand() - 0.5) * wide, (rand() - 0.5) * 0.35, 0] : [(rand() - 0.5) * 0.25, (rand() - 0.5) * 0.2, (rand() - 0.5) * 0.25]; at([e.at[0] + o[0], e.at[1] + o[1], e.at[2] + o[2]]); const t = 0.06 + rand() * 0.1;
      spawn({ layer: 2, x: p.x, y: -p.z, z: p.y + base, vx: vx * 0.8 + dx * rand() * 1.5 + (rand() - 0.5) * 2.4, vy: vy * 0.8 + dy * rand() * 1.5 + (rand() - 0.5) * 2.4, vz: rand() * 2, size: glass ? 0.010 + rand() * 0.018 : 0.025 + rand() * 0.05, life: 12 + rand() * 10, col: glass ? [0.72, 0.82, 0.84] : [t, t, t], gravity: 1, bounce: 0.2, glass, floor: state.z != null ? state.z + 0.01 : undefined });
    }
  }
  // for the ears (sound/signals.js takes them out every frame): what bent, broke, came off, swung or landed, how hard, and where in the world
  const what = { glass: 'glass', lamp: 'lamp', screen: 'screen', hang: 'hang', part: 'part', knock: 'knock', land: 'land' };
  function tell(e) {
    if (heard.length > 40) heard.shift(); if (e.type === 'crush') { heard.push({ what: 'crush', depth: e.depth }); return; } if (!what[e.type]) return;
    if (e.world) p.set(e.world[0], e.world[1], e.world[2]); else at(e.at || [0, 0.6, 0]);
    heard.push({ what: what[e.type], size: e.size, v: e.v, metal: e.name && list.parts[e.name] && list.parts[e.name].back === 'metal' ? 1 : 0, x: p.x, y: -p.z });
  }
  function repair() { waiting.length = 0; heard.length = 0; met = null; lean.x = lean.y = 0; lean.since = 9; slid = null; slidFor = 0; steam = 0; fresh = true; bent = []; late.length = 0; return view.repair(); }
  // ---------------- the replay: one of the tape's hits or scrapes, on this car. past: how long ago it was (s); 0: it happens now, with all it throws
  function again(e, past) {
    bent.push(e); if (e.kind === 'rub') return view.rubAgain(e.q, e.sum, past > 0);
    if (!past) { view.hit(e.c); hitNow = -1; return; }
    const loose = new Set(Object.values(view.loose).filter((L) => L.group.visible && L.fly)); view.hit(e.c, e.at);
    for (const L of Object.values(view.loose)) if (L.group.visible && !(L.fly && loose.has(L))) view.settle(L, L.fly ? Math.min(6, past) : 1.5); view.events.length = 0;
  }
  // the body as it was with these hits (tape.hits(n)); now: that moment, in steps. What it already shows of them stays, so going on in time costs only what is new
  function setTo(list, now) {
    waiting.length = late.length = heard.length = 0; if (!(bent.length <= list.length && bent.every((b, i) => b === list[i]))) repair();
    for (const e of list.slice(bent.length)) again(e, Math.max(0.02, (now - (e.n ?? now)) / 240)); met = null; lean.x = lean.y = 0; lean.since = 9; fresh = true; hurry = true;
    steam = 0; for (const e of list) if (e.deep) steam = Math.max(steam, FXD.steamFor * e.deep - (now - (e.n ?? now)) / 240);
  }
  const plain = [...Object.values(view.loose).map((L) => L.group), ...Object.values(view.behind).flat(), ...(view.back ? [view.back.mesh] : [])];
  return { view, step, place, lean, frame, repair, plain, heard, get steaming() { return steam > 0; },
    setTo, finish() { while (view.busy()) view.update({ dt: 0, budget: 100 }); view.events.length = 0; }, now(e) { late.push(e); }, get bent() { return bent; }, set noted(f) { noted = f; }, get watching() { return watching; }, set watching(on) { watching = on; waiting.length = late.length = 0; slid = null; slidFor = 0; } };
}
