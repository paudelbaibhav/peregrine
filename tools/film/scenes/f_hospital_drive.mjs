// To the hospital: through the old city, then the open road. She teases him; he drives with one hand.
import { speech, shots, held, between, busy, walk, strings, pole, word, lookTo, POSES, mix, ease, key, wob, clamp, THREE } from '../kit.mjs';
const A = 'today', A0 = 3990, B = 'Jharana road', B0 = 1330, C = 'Naya Sahar marg', C0 = 300;
export default async function (S) {
  S.paint('gurans'); S.number('7'); const said = speech({ f_hospital_drive_1: 1.4, f_hospital_drive_2: 6.0, f_hospital_drive_3: 11.6, f_hospital_drive_4: 14.9, f_hospital_drive_5: 17.2, f_hospital_drive_6: 21.0, f_hospital_drive_7: 24.4, f_hospital_drive_8: 26.6 });
  const car = (t) => { if (t < 5.4) return S.on(A, A0 + 8 + t * 11.5, key(t, [[0, .3], [1.6, -1.1, 1.2], [3.6, .7, 1.3]])); if (t < 26.2) { const q = S.on(B, B0 + (t - 5.4) * 23, -1.5 + .5 * Math.sin(t * .5)); return { ...q, yaw: q.yaw + .012 * Math.sin(t * .9) }; } const u = Math.min(5, t - 26.2), q = S.on(C, C0 + 6 + 15 * u - 1.5 * u * u, -1.4 + 3.6 * ease((u - .6) / 3.4)), w = (u - .6) / 3.4; return { ...q, yaw: q.yaw + (w > 0 && w < 1 ? .16 * Math.sin(Math.PI * w) ** 2 : 0) }; };
  const P = (f, l = 0, turn = 0) => { const q = S.on(A, A0 + f, l); return { ...q, yaw: q.yaw + turn * Math.PI / 180 }; }, X = (f, l, h) => { const q = P(f, l); return [q.x, q.y, q.z + h]; }, Q = (f, l, turn = 0) => { const q = S.on(C, C0 + f, l); return { ...q, yaw: q.yaw + turn * Math.PI / 180 }; };
  const rel = (t, f, l, h) => S.at(S.off(car(t), f, l, h));
  const film = shots([
    [0, (t, u, k) => held(t, { ...between({ p: X(72, .9, 1.25), at: X(20, 0, 1.1), fov: 13 }, { p: X(72, .7, 1.25), at: X(52, 0, 1.0), fov: 17 }, k), expo: 1.7 }, 1.2, 1)],
    [5.4, (t, u, k) => held(t, { p: rel(t, 1.45 - .1 * k, -.05, 1.24), at: rel(t, -.3, .02, .96), fov: 44, near: .05, expo: 1.25 }, .8, 2)],
    [11.0, (t, u, k) => held(t, { p: rel(t, .40, .12, 1.06), at: rel(t, -.36, -.40, .98), fov: 42 - 3 * k, near: .05, focus: rel(t, -.3, -.4, 1), f: .012, soft: .012, expo: 1.35 }, .7, 3)],
    [14.3, (t, u, k) => held(t, { p: rel(t, .1 - .04 * k, 2.3, 1.16), at: rel(t, -.14, .3, 1.04), fov: 25, near: .05, focus: rel(t, -.2, .37, 1), f: .02, soft: .012, expo: 1.3 }, .9, 4)],
    [16.6, (t, u, k) => held(t, { p: rel(t, .38, .02, 1.04), at: rel(t, -.36, -.38, 1.0), fov: 37 - 3 * k, near: .05, focus: rel(t, -.3, -.4, 1), f: .012, soft: .012, expo: 1.35 }, .6, 5)],
    [20.4, (t, u, k) => held(t, { p: rel(t, -1.05, -.02, 1.16), at: rel(t, 1.2, -.02, .92), fov: 50, near: .05, expo: 1.3 }, .7, 6)],
    [23.6, (t, u, k) => held(t, { p: rel(t, .40, .14, 1.02), at: rel(t, -.36, -.40, 1.0), fov: 33, near: .05, focus: rel(t, -.3, -.4, 1), f: .012, soft: .012, expo: 1.35 }, .5, 7)],
    [26.2, (t, u, k) => { const q = Q(-1.5, .4), q2 = Q(3, .2), c = car(t); return held(t, { ...between({ p: [q.x, q.y, q.z + 1.1], at: [c.x, c.y, c.z + .9], fov: 40 }, { p: [q2.x, q2.y, q2.z + 1.5], at: [c.x, c.y, c.z + 1.8], fov: 23 }, k) }, .8, 8); }],
  ], 31.4);
  const folk = [['auntie', 14, 2.6], ['man1', 18, -2.4], ['girl1', 24, 2.2], ['uncle', 27, -2.8], ['man2', 33, 1.8], ['oldwoman', 38, -3.0], ['girl2', 42, 2.4], ['man3', 47, -2.2], ['boy', 52, 2.6], ['auntie', 57, -2.8]];
  const at = (t) => {
    const me = car(t), v = t < 5.4 ? 11.5 : t < 26.2 ? 23 : Math.max(0, 15 - 3 * (t - 26.2)); S.drive(me, v, .05 * Math.sin(t * 1.3), { ax: t > 26.2 && v > 0 ? -3 : .5, ay: v > 0 ? .8 * Math.sin(t * .8) : 0, gear: v > 20 ? 4 : v > 9 ? 3 : 1, rpm: t < 26.2 ? 4300 : 1000 + v * 180, brake: t > 26.4 ? .6 : 0 }); S.showDriver(false);
    const wheelTurn = 3 * Math.sin(t * 1.3), hold = ease((t - 21.6) / .9) * (1 - ease((t - 25.4) / .8)), out = t < 5.4 ? 1 : 0;
    const kp = { ...POSES.wheel, hr: 0, side: 1.5 * Math.sin(t * .8), hL: out ? [.34, .62, .86 + .05 * Math.sin(t * 9)] : [.42, .17, .74 + .02 * Math.sin(t * 1.3)], hR: mix([.42, -.17, .74 - .02 * Math.sin(t * 1.3)], [.22, -.44, .50], hold), look: key(t, [[0, [10, -2, 6]], [5.4, [0, 2, 0], .1], [7.0, [-46, 12, -6], .5], [8.1, [0, 0, 0], .45], [8.9, [-46, 12, -6], .45], [9.9, [0, 0, 0], .5], [13.0, [-20, 6, 0], .5], [14.0, [0, 2, 0], .5], [15.4, [-24, 8, 0], .5], [16.3, [0, 0, 0], .5], [20.4, [-10, 4, 0], .5], [21.0, [-40, 12, -5], .5], [22.6, [0, 0, 0], .6], [27, [-30, 8, 0], .5]]) };
    S.seat('kaji', 'kaji', -1, kp, { t, talk: said.talk('kaji', t), dy: -.045, dx: -.04 });
    const pain = Math.max(0, Math.sin((t - 8.6) * .75)) ** 6, mp = { ...POSES.lie, bend: 12 + 9 * pain, hL: mix([.20, .12, .58], [.22, .44, .50], hold), hR: [.24, -.07, .62 + .015 * Math.sin(t * 2.1)], look: key(t, [[0, [10, -8, 12]], [6.6, [34, 2, 12], .8], [9.0, [6, 24, 8], .8], [11.3, [48, 4, 14], .8], [16.6, [50, 2, 15], .7], [18.4, [56, 0, 18], .8], [20.2, [16, -2, 14], .9], [23.4, [52, 4, 16], .9], [25.6, [6, 14, 10], 1]]) };
    S.seat('maya', 'maya', 1, mp, { t, talk: said.talk('maya', t) * .7, dx: -.05 });
    if (t < 5.4) {
      folk.forEach(([who, f, l], i) => { const near = f - (8 + t * 11.5), go = ease((22 - near) / 14), side = Math.sign(l), q = P(f, l + side * 2.4 * go, side * (110 - 200 * go)), run = go > .02 && go < .98; busyWalk(i, who, q, go, run, t, [me.x, me.y, me.z + 1]); });
      strings(S, 's1', X(30, 5.4, 5.6), X(30, -5.4, 5.6), 26); strings(S, 's2', X(46, 5.4, 5.3), X(46, -5.4, 5.7), 26);
    }
    if (t >= 26.2) {
      const g = Q(46, 5.8); S.thing('sign', () => { const o = new THREE.Group(), m = S.plain('#8a9096', .5); for (const z of [-.8, .8]) { const p = S.tube(.05, 3.4, m); p.position.set(0, 1.7, z); o.add(p); } const T = S.canvas(1024, 512, (x, w, h) => { x.fillStyle = '#f0efe9'; x.fillRect(0, 0, w, h); x.fillStyle = '#c0282a'; x.fillRect(70, 196, 190, 60); x.fillRect(135, 131, 60, 190); word(x, w * 1.30, h, '\u0905\u0938\u094d\u092a\u0924\u093e\u0932', 170, h * .36, '#c0282a'); word(x, w * 1.30, h, 'HOSPITAL', 104, h * .72, '#1f3f66'); }); const f = S.box(.06, 1.2, 2.3, S.plain('#ffffff', .5, { map: T })); f.position.y = 2.9; o.add(f); return o; }, { ...g, yaw: g.yaw + Math.PI });
      [['nurse', 47.5, 5.4, 160], ['man1', 44, 6.2, 150], ['auntie', 40, 6.4, 175], ['uncle', 24, 6.2, -80], ['girl2', 25.3, 6.4, -100], ['man2', 33, -6.4, 90]].forEach(([who, f, l, turn], i) => busy(S, 'h' + i, who, Q(f, l, turn), i > 2 ? 'chat' : 'watch', t, i > 2 ? null : [me.x, me.y, me.z + 1])); walk(S, 'h0', 'nurse', Q(47.5, 5.4), Q(44.8, 3.9), t, 29.2, 1.7);
    }
  };
  // somebody in the way: they look round, and jump aside
  function busyWalk(i, who, q, go, run, t, target) { const k = 'w' + i, o = S.person(k, who); S.put(k, who, q, run ? { ...POSES.easy, bend: 10, hL: [.16, .34, 1.25], hR: [.20, -.34, 1.28], fL: [.18 * Math.sin(t * 12), .12, .09 + .05 * Math.max(0, Math.cos(t * 12)), 0, 0], fR: [-.18 * Math.sin(t * 12), -.12, .09 + .05 * Math.max(0, -Math.cos(t * 12)), 0, 0], look: lookTo(q, target, o.size) } : { ...POSES[go > .5 ? 'hips' : 'easy'], look: go > .5 ? lookTo(q, target, o.size) : [8, 6, 0] }, { t }); }
  return { ...film, at, said, corner: .6 };
}
