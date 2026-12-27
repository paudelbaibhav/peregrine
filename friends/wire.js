// What goes over the line between two players (Dec 26), twenty times a second while somebody is near: the car as the physics has it, and the keys that are held. With both, the other computer drives the same
// physics on to this very moment (friend.js). About 60 bytes. Everything that comes in is a stranger's word: it is read by its length, and what no car could do is thrown away.
// The first words between two players (`hi`: which car, which paint, which name) are text and go through readHi.
import { isName } from './names.js';
export const V = 2;      // of this language: two games that don't speak the same one say so and leave each other alone
export const LIMITS = { speed: 160, turn: 30, land: 20000, push: 60000, hits: 10, big: 300 };      // m/s, rad/s, m, N s
const RACE = ['u', 'way', 'out', 'off', 'space', 'tap', 'held'];      // what race.js keeps of a car
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clip = (x, a, b) => Math.max(a, Math.min(b, Math.round(x)));
// [name, kind, what 1 stands for]
const CAR = [['x', 'f'], ['y', 'f'], ['yaw', 'h', 1e-4], ['vx', 'h', 0.005], ['vy', 'h', 0.005], ['r', 'h', 1e-3], ['ax', 'h', 0.01], ['ay', 'h', 0.01], ['steer', 'h', 1e-4], ['rpm', 'H', 1], ['shiftTimer', 'B', 0.01], ['pedalMemory', 'B', 0.004], ['clutch', 'B', 0.004], ['gear', 'b', 1]], MODES = ['auto', 'manual', 'clutch'];

// time: s on the room's clock (link.js), sent as tenths of a millisecond, which begin again after five days
const LAP = 2 ** 32, ticksOf = (t) => Math.round(t * 1e4) % LAP;
export const nearest = (q, now) => { const n = now * 1e4; let d = (q - n) % LAP; if (d > LAP / 2) d -= LAP; else if (d < -LAP / 2) d += LAP; return (n + d) / 1e4; };

// car: physics.js' own; t: s; keys: what is held; more: { hint: the point of the road it is at, m: how far along a race (race.js; none: NaN), every: s until the next news, ghost, away, lights, horn, blink (0, 1 left, 2 right, 3 both) }; hits: [{ to, t, jx, jy, x, y }]
export function pack(car, t, keys, more = {}, hits = []) {
  const D = new DataView(new ArrayBuffer(260)); let o = 0; const put = (kind, v) => { if (kind === 'f') { D.setFloat32(o, v); o += 4; } else if (kind === 'h') { D.setInt16(o, clip(v, -32767, 32767)); o += 2; } else if (kind === 'H') { D.setUint16(o, clip(v, 0, 65535)); o += 2; } else if (kind === 'B') D.setUint8(o++, clip(v, 0, 255)); else D.setInt8(o++, clip(v, -127, 127)); };
  put('B', V); D.setUint32(o, ticksOf(t)); o += 4; for (const [k, kind, u] of CAR) put(kind, kind === 'f' ? car[k] : (k === 'yaw' ? wrap(car.yaw) : car[k] || 0) / u);
  D.setUint32(o, Math.max(0, more.hint || 0)); o += 4; put('f', more.m ?? NaN); put('B', (more.every || 0) * 100);
  put('B', (more.ghost ? 1 : 0) | (more.away ? 2 : 0) | (more.lights ? 4 : 0) | (more.horn ? 8 : 0) | (more.blink || 0) << 4 | (car.race ? 64 : 0) | (car.dscOff ? 128 : 0));
  put('B', (keys.handbrake ? 1 : 0) | (keys.clutch ? 2 : 0) | (Math.max(0, MODES.indexOf(car.mode)) << 2)); put('B', (keys.throttle || 0) * 255); put('B', (keys.brake || 0) * 255); put('b', (keys.steer || 0) * 127);
  put('h', (car.tip ? car.tip.phi : 0) * 1e4); put('h', (car.tip ? car.tip.w : 0) * 1e3); if (car.race) for (const k of RACE) put('h', (Number(car.race[k]) || 0) * 1e3);
  const H = hits.slice(0, LIMITS.hits); put('B', H.length); for (const h of H) { put('B', h.to); put('B', (t - h.t) * 500); put('h', h.jx / 2); put('h', h.jy / 2); put('h', h.x * 1e3); put('h', h.y * 1e3); }
  return new Uint8Array(D.buffer, 0, o);
}
// -> the same again, or null when it is not what a car could be. now: s on the room's clock
export function unpack(u8, now) {
  try {
    if (u8.length > LIMITS.big || u8[0] !== V) return null; const D = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); let o = 1; const get = (kind) => { let v; if (kind === 'f') { v = D.getFloat32(o); o += 4; } else if (kind === 'h') { v = D.getInt16(o); o += 2; } else if (kind === 'H') { v = D.getUint16(o); o += 2; } else if (kind === 'B') v = D.getUint8(o++); else v = D.getInt8(o++); return v; };
    const m = { t: nearest(D.getUint32(o), now) }; o += 4; for (const [k, kind, u] of CAR) { const v = get(kind); m[k] = kind === 'f' ? v : v * u; }
    m.hint = D.getUint32(o); o += 4; m.m = get('f'); m.every = get('B') / 100; const f = get('B'), g = get('B'); m.ghost = !!(f & 1); m.away = !!(f & 2); m.lights = !!(f & 4); m.horn = !!(f & 8); m.blink = f >> 4 & 3; m.dscOff = !!(f & 128); m.mode = MODES[g >> 2 & 3] || 'auto';
    m.keys = { handbrake: !!(g & 1), clutch: !!(g & 2), throttle: get('B') / 255, brake: get('B') / 255, steer: get('b') / 127 }; m.phi = get('h') / 1e4; m.w = get('h') / 1e3;
    if (f & 64) { m.race = {}; for (const k of RACE) m.race[k] = get('h') / 1e3; }
    m.hits = []; for (let n = Math.min(LIMITS.hits, get('B')); n--;) { const to = get('B'), t = m.t - get('B') / 500; m.hits.push({ to, t, jx: get('h') * 2, jy: get('h') * 2, x: get('h') / 1e3, y: get('h') / 1e3 }); }
    const L = LIMITS; if (o !== u8.length || !(Math.abs(m.x) < L.land && Math.abs(m.y) < L.land) || !(Math.hypot(m.vx, m.vy) < L.speed) || Math.abs(m.r) > L.turn || m.gear < -1 || m.gear > 9 || Math.abs(m.phi) > 3.2) return null;
    m.hits = m.hits.filter((h) => Math.hypot(h.jx, h.jy) < L.push && Math.hypot(h.x, h.y) < 6); return m;
  } catch { return null; }      // (cut short)
}

// who somebody is: { v, name, car, setup, easy, paint }. cars: the ids there are; paints(p): is this a paint. -> clean, { v } alone when it speaks another language, or null
export function readHi(text, cars, paints) {
  try {
    if (text.length > LIMITS.big) return null; const o = JSON.parse(text).hi; if (!o || typeof o !== 'object') return null; if (o.v !== V) return { v: Number(o.v) || 0 };
    if (!isName(o.name) || !cars.includes(o.car)) return null; return { v: V, name: o.name, car: o.car, setup: typeof o.setup === 'string' && /^[a-z]{1,12}$/.test(o.setup) ? o.setup : 'stock', easy: !!o.easy, paint: typeof o.paint === 'string' && paints(o.paint) ? o.paint : null };
  } catch { return null; }
}
export const sayHi = (o) => JSON.stringify({ hi: { v: V, ...o } });
