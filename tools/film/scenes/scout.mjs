// a look round: globalThis.SCOUT = [{ p, at, fov, f, focus, car, do }], one for each second
export default (S) => ({ length: 1000, shot: (t) => Math.floor(t), at(t) { const q = globalThis.SCOUT[Math.floor(t)]; S.drive(q.car || S.off(S.road('today', 2700), 0, 0), 0); if (q.do) q.do(S, t); S.showCar(q.show !== false); }, cam: (t) => globalThis.SCOUT[Math.floor(t)] });
