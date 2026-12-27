// The roadside, an hour later: children hear it first, then the dust, then it is past. It is number seven, and it is in front.
import { speech, shots, held, between, busy, walk, phone, rope, strings, pole, lookTo, POSES, mix, ease, key, wob, clamp } from '../kit.mjs';
const R = 'Baluwa road', M0 = 742;
export default async function (S) {
  S.paint('gurans'); S.number('7'); const P = (f, l = 0, turn = 0) => { const q = S.on(R, M0 + f, l); return { ...q, yaw: q.yaw + turn * Math.PI / 180 }; }, X = (f, l, h) => { const q = P(f, l); return [q.x, q.y, q.z + h]; };
  const said = speech({ f_call_1: 1.6, f_call_2: 4.3, f_call_3: 11.4 }), V = 31, PASS = 9.0;      // the car goes past the people at 9 s
  const where = (t) => (t < 14.4 ? (t - PASS) * V : (t - 14.4) * V + 170), slide = (t) => key(t, [[0, 0], [7.2, .17, .7], [8.6, -.10, .7], [9.6, .05, .5], [10.3, 0, .5]]);
  const carAt = (t) => { const f = where(t), l = key(t, [[0, 1.2], [6.6, -1.4, 1.4], [8.4, .9, 1.4]]); return P(f, l, slide(t) * 57.3); };
  const folk = [['girl1', -9, 6.3, 'watch'], ['man2', -7.6, 6.6, 'film'], ['uncle', -6.2, 6.4, 'watch'], ['girl2', 3.2, 6.3, 'film2'], ['man1', 4.6, 6.6, 'watch'], ['auntie', 5.8, 6.4, 'nuts'], ['man3', 7.2, 6.8, 'point'], ['oldwoman', 8.6, 6.5, 'watch'], ['man2', 12, 6.6, 'clap'], ['girl1', 13.4, 6.4, 'watch'], ['man1', -12, 6.5, 'phone'], ['uncle', 2, -6.6, 'watch'], ['man3', 3.4, -6.9, 'film'], ['girl2', 4.6, -6.6, 'clap'], ['auntie', -3, -6.8, 'watch'], ['man1', -4.4, -6.5, 'point']];
  const film = shots([
    [0, (t, u, k) => held(t, { ...between({ p: X(-5.4, 3.7, 1.25), at: X(-.6, 5.75, 1.16), fov: 27 }, { p: X(-4.6, 3.9, 1.2), at: X(-.5, 5.75, 1.14), fov: 24 }, k), focus: X(-.5, 5.62, 1.1), f: .022, soft: .012 }, .8, 1)],
    [4.0, (t, u, k) => held(t, { ...between({ p: X(3.0, 8.7, 1.55), at: X(-1.2, 5.6, 1.0), fov: 32 }, { p: X(3.2, 8.5, 1.5), at: X(-.9, 5.7, 1.0), fov: 29 }, k), focus: X(.4, 6.1, 1.1), f: .018, soft: .012 }, .8, 2)],
    // it comes: low, through a long lens
    [6.7, (t, u, k) => held(t, { ...between({ p: X(12, 4.6, .55), at: [...X(-42, 0, .9)], fov: 11 }, { p: X(12, 4.6, .55), at: [...X(-20, .2, .9)], fov: 12.5 }, k), f: .02, focus: X(where(t), 0, .7), soft: .008 }, 1.1, 3)],
    [8.35, (t, u) => { const c = carAt(t), q = clamp((where(t) + 8) / 36, 0, 1); return held(t, { p: X(-1.5, 7.9, 1.7), at: [c.x, c.y, c.z + .7 + q * .2], fov: 40 - 14 * q, roll: -1.5 * Math.sin(Math.PI * clamp((t - 8.7) / .9, 0, 1)) }, 1.4 + 3 * Math.exp(-((t - 9.05) ** 2) * 8), 4); }],
    [11.0, (t, u, k) => held(t, { ...between({ p: X(-1.3, 3.9, 1.5), at: X(2.0, 6.4, 1.42), fov: 27 }, { p: X(-1.0, 3.9, 1.5), at: X(2.0, 6.4, 1.45), fov: 25 }, k), focus: X(1.9, 6.4, 1.5), f: .024, soft: .013 }, .7, 5)],
    // and away, over everybody's heads
    [14.4, (t, u, k) => { const c = carAt(t); return held(t, { p: X(where(t) - 7.2, 1.2 - .5 * k, 2.0 + 1.2 * k), at: [c.x, c.y, c.z + .8], fov: 44 }, .8, 6); }],
  ], 17.6);
  const at = (t) => {
    const me = carAt(t), a = slide(t); S.drive(me, V, -a * 1.3 + .02 * wob(t * 2, 1), { slip: -V * Math.sin(a) * .8, ax: 1, ay: -a * 30, gear: 4, rpm: 6200 }); S.showCar(t > 4); S.showDriver(true);
    const pts = []; for (let f = -14; f <= 16; f += 2.8) pts.push(P(f, 5.35)); rope(S, 'rope', pts); const pt2 = []; for (let f = -7; f <= 8; f += 2.8) pt2.push(P(f, -5.7)); rope(S, 'rope2', pt2); pole(S, 'sp1', P(-10, 8.2), 4.0); pole(S, 'sp2', P(10, 8.4), 4.2); strings(S, 'str', X(-10, 8.2, 3.9), X(10, 8.4, 4.1), 34);
    const car = [me.x, me.y, me.z + .8], far = X(-60, 0, 1.2), goal = t < 5.5 ? far : car, glad = key(t, [[0, 0], [1.4, .2, .6], [8.2, 1, .9], [12.2, .25, 1.4]]), hide = key(t, [[0, 0], [9.15, 1, .35], [11.6, 0, 1.1]]);
    folk.forEach(([who, f, l, act], i) => { if (t > 14.4) return; const q = P(f, l, l > 0 ? -92 + 12 * Math.sin(i * 2.2) : 90); busy(S, 'c' + i, who, q, act, t, goal, glad * (1 - hide)); if (hide > .05 && !['film', 'film2'].includes(act)) S.put('c' + i, who, q, mix(POSES.easy, { ...POSES.easy, bend: 14, twist: i % 2 ? 22 : -20, hR: [.20, -.02, 1.52], eR: [.3, -1, -.4], tR: 30, look: [i % 2 ? 35 : -35, 22, 0] }, hide), { t }); });
    if (t < 14.4) {
      // the boy, on tiptoe at the rope; his mother pulls him back
      const from = P(-.55, 5.62, 150), to = P(.42, 6.25, 170), k = ease((t - 5.0) / 1.0), b = { ...P(-.55 + .97 * k, 5.62 + .63 * k, 158 - 60 * ease((t - 7) / .8)) }, up = key(t, [[0, ['easy', { hips: [0, 0, .945] }]], [1.3, ['point', { hR: [.50, -.12, 1.50] }], .4], [4.9, ['easy', { hL: [.12, .30, 1.15] }], .5], [8.3, 'up', .5], [9.2, ['easy', { hR: [.18, -.02, 1.55], hL: [.18, .04, 1.52], eL: [.3, 1, -.4], eR: [.3, -1, -.4], bend: 16 }], .3], [11.0, 'up1', .8]]), jump = .06 * Math.abs(Math.sin(t * 7.5)) * clamp(key(t, [[0, 1], [4.8, 0, .4], [8.3, 1, .3], [9.2, 0, .3]]), 0, 1);
      S.put('boy', 'boy', { ...b, z: b.z + jump }, { ...up, look: key(t, [[0, lookTo(b, far, .7)], [4.6, [30, -18, 0], .4], [6.2, lookTo(b, car, .7), .6]]) }, { t, talk: said.talk('boy', t), calm: 1.5 });
      const m = P(.95, 6.45, 196 - 90 * ease((t - 6.8) / .9)); S.put('mother', 'mother', m, { ...key(t, [[0, 'easy2'], [3.6, ['easy', { hR: [.52, -.02, .98], hL: [.46, .16, 1.02], bend: 16, eR: [-.2, -1, -.4] }], .8], [5.0, ['easy', { hR: [.26, .04, .96], hL: [.26, .22, .98], bend: 8 }], .9], [9.2, ['easy', { hR: [.20, .0, 1.56], hL: [.24, .20, .95], bend: 15, eR: [.3, -1, -.4] }], .35], [11.4, ['easy', { hL: [.24, .20, .95] }], .8]]), look: key(t, [[0, lookTo(m, far, .92)], [3.7, lookTo(m, [b.x, b.y, b.z + 1.1], .92), .5], [6.9, lookTo(m, car, .92), .6]]) }, { t, talk: said.talk('mother', t) });
      const s = P(1.95, 6.35, -96), u = P(2.95, 6.55, -110), eye = (q) => [q.x, q.y, q.z + 1.65]; S.put('sushil', 'sushil', s, { ...key(t, [[0, 'easy'], [8.6, 'up1', .6], [9.2, ['easy', { hR: [.20, -.02, 1.55], eR: [.3, -1, -.4], bend: 14, twist: -20 }], .3], [10.7, ['easy2', { hR: [.42, -.14, 1.32], tR: 50, eR: [-.2, -1, -.7], side: 4 }], .6], [12.9, ['up1', { hL: [.10, .24, 1.0] }], .5]]), look: key(t, [[0, lookTo(s, goal)], [9.6, lookTo(s, car), .4], [11.2, lookTo(s, eye(u)), .4], [12.8, lookTo(s, car), .4]]) }, { t, talk: said.talk('sushil', t) });
      S.put('utsav', 'utsav', u, { ...key(t, [[0, 'crossed'], [9.2, ['crossed', { twist: 24, bend: 12 }], .3], [11.0, 'crossed', .7]]), look: key(t, [[0, lookTo(u, goal)], [11.5, lookTo(u, eye(s)), .4]]) }, { t });
    }
  };
  return { ...film, at, said };
}
