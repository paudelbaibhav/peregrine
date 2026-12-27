// The old city, that afternoon: everybody waits, somebody's engine comes round the corner, and it is hers.
import { speech, shots, held, between, busy, walk, phone, cup, strings, lookTo, POSES, mix, ease, key, wob, clamp } from '../kit.mjs';
const R = 'today', M0 = 4000;
export default async function (S) {
  S.paint('tilicho'); S.number(null); const P = (f, l = 0, turn = 0) => { const q = S.on(R, M0 + f, l); return { ...q, yaw: q.yaw + turn * Math.PI / 180 }; }, X = (f, l, h) => { const q = P(f, l); return [q.x, q.y, q.z + h]; };
  const said = speech({ f_arrive_1: 3.4, f_arrive_2: 9.0, f_arrive_3: 11.0, f_arrive_4: 13.7 }), STOP = 5.6;
  const f0 = (t) => (t < STOP - 2.6 ? -13 - (STOP - 2.6 - t) * 13 : -13 + 13 * Math.min(2.6, t - STOP + 2.6) - .5 * 5 * Math.min(2.6, t - STOP + 2.6) ** 2 - 0), carAt = (t) => P(f0(t) + 13 - 16.9, key(t, [[0, .2], [2.6, 1.3, 2.4]]), 4 * Math.sin(Math.PI * clamp((t - 3) / 2.6, 0, 1)));
  const end = f0(9) + 13 - 16.9, G = [['riya', end + 4.6, 3.7, 'phone'], ['man2', end + 5.7, 4.3, 'chat'], ['girl2', end + 6.5, 3.8, 'chat'], ['man1', end + 7.6, 4.5, 'film'], ['girl1', end + 8.3, 3.9, 'cup']];
  const film = shots([
    [0, (t, u, k) => held(t, { ...between({ p: X(end + 11.4, 2.0, 1.45), at: X(end + 5.2, 3.7, 1.35), fov: 30 }, { p: X(end + 10.6, 1.6, 1.45), at: X(end + 4, 3.0, 1.25), fov: 34 }, k), focus: X(end + 6, 3.9, 1.4), f: .016, soft: .011, expo: 1.55 }, .7, 1)],
    [4.0, (t, u, k) => held(t, { ...between({ p: X(end + 7.0, -.9, .75), at: X(end - 6, .8, .9), fov: 32 }, { p: X(end + 6.4, -1.2, .85), at: X(end, 1.6, .95), fov: 36 }, k), expo: 1.55 }, 1.0, 2)],
    [8.2, (t, u, k) => held(t, { ...between({ p: X(end + 3.9, -1.9, 1.5), at: X(end + .8, 2.1, 1.25), fov: 34 }, { p: X(end + 3.2, -2.3, 1.5), at: X(end + .4, 2.1, 1.25), fov: 31 }, k), focus: X(end + .6, 2.4, 1.4), f: .016, soft: .011, expo: 1.55 }, .7, 3)],
    [13.2, (t, u, k) => held(t, { ...between({ p: X(end - 1.3, 1.25, 1.55), at: X(end + 1.5, 3.1, 1.42), fov: 27 }, { p: X(end - 1.1, 1.35, 1.55), at: X(end + 1.5, 3.1, 1.44), fov: 24 }, k), focus: X(end + 1.4, 3.05, 1.5), f: .022, soft: .012, expo: 1.55 }, .6, 4)],
    [17.0, (t, u, k) => held(t, { ...between({ p: X(end + 5.5, -2.6, 2.6), at: X(end - .5, 2.2, 1.4), fov: 38 }, { p: X(end + 7.5, -3.2, 5.4), at: X(end - 4, 1.8, 2.4), fov: 42 }, k), expo: 1.55 }, .3, 5)],
  ], 20.6);
  const at = (t) => {
    const me = carAt(t), v = t < STOP - 2.6 ? 13 : t < STOP ? 13 - 5 * (t - STOP + 2.6) : 0; S.drive(me, v, 0, { ax: t > 3 && t < STOP ? -5 : 0, brake: t > 3 && t < 8 ? .7 : 0, gear: 2, rpm: v ? 3600 : 950 }); S.showDriver(false); if (t < 8.2) { S.seat('kriti', 'kriti', -1, { ...POSES.wheel, look: t > 5.4 ? [40, 0, 0] : [6, 0, 0] }, { t, dx: -.03 }); }
    const c = [me.x, me.y, me.z + 1], glad = key(t, [[0, 0], [2.6, 1, .8], [7.6, .15, 1.2], [17, .8, 1]]), rp = t < 8.2 ? P(end + 4.6, 3.7, -100) : null;
    G.forEach(([who, f, l, act], i) => { if (!i) return; const near = ease((t - 6.2) / 2.0), q = P(f - near * (i < 3 ? 2.6 : 1.4), l - near * .5, -120 + 12 * i); busy(S, 'g' + i, who, q, near > .2 && act === 'chat' ? 'point' : act, t, t < 2 ? X(f + (i % 2 ? 1 : -1), l, 1.55) : c, glad); });
    const eye = (q) => [q.x, q.y, q.z + 1.5], K = P(end + .1, 2.55, 100), Rr = P(end + 1.45, 3.05, -150);
    if (t < 8.2) busy(S, 'riya', 'riya', rp, t < 2.4 ? 'phone' : 'watch', t, t < 2.2 ? X(end + 9, 1, 1.4) : c, t > 2.8 ? glad : 0);
    else {
      const a = walk(S, 'riya', 'riya', P(end + 3.6, 2.4), Rr, t, 8.0, .95, ['easy', { hR: [.30, -.26, .98], tR: -20 }][1] ? { ...POSES.easy, hR: [.30, -.30, .98], tR: -20 } : null, 'easy', { talk: said.talk('riya', t), look: (q) => key(t, [[0, lookTo(q, X(end + 1.2, 1.4, .9), .93)], [9.8, lookTo(q, eye(K), .93), .5]]) }); if (t > 10.6) S.put('riya', 'riya', a, { ...key(t, [[0, 'easy'], [13.5, ['hips', { side: -3 }], .5], [14.6, ['hips', { hR: [.42, -.16, 1.22], tR: 60, eR: [-.2, -1, -.7] }], .5], [16.8, ['easy', { hR: [.10, -.05, 1.45], eR: [.1, -1, -.6] }], .7]]), look: lookTo(a, eye(K), .93) }, { t, talk: said.talk('riya', t) });
      S.put('kriti', 'kriti', K, { ...key(t, [[0, ['easy', { hL: [.02, .52, 1.24], eL: [-.3, 1, -.3] }]], [10.8, ['easy2', { hR: [.32, -.22, 1.14], tR: 70, eR: [-.4, -1, -.7], hL: [.02, .52, 1.24] }], .5], [13.2, ['easy', { hL: [.02, .52, 1.24] }], .6], [16.2, ['easy', { hL: [.20, .36, 1.12], hR: [.20, -.36, 1.12], tL: 80, tR: 80, eL: [-.5, 1, -.5], eR: [-.5, -1, -.5] }], .5], [17.6, 'easy', .8]]), look: key(t, [[0, lookTo(K, eye(Rr), .94)], [17.4, [40, 0, 0], .8]]) }, { t, talk: said.talk('kriti', t) });
    }
    [['auntie', end - 9, 4.4, 'watch'], ['uncle', end - 10.2, 4.6, 'chat'], ['man3', end - 13, -4.4, 'chat'], ['oldwoman', end - 14, -4.5, 'chat'], ['mother', end + 13, 4.4, 'watch'], ['boy', end + 12, 4.1, 'wave'], ['man3', end + 16, -4.3, 'phone'], ['uncle', end + 3, -4.6, 'watch'], ['auntie', end + 1.8, -4.5, 'chat']].forEach(([who, f, l, act], i) => busy(S, 'b' + i, who, P(f, l, l > 0 ? -80 : 80), act, t, act === 'chat' ? X(f + (i % 2 ? -1 : 1), l, 1.5) : c, 0));
    strings(S, 's1', X(end + 14, 5.4, 5.6), X(end + 12, -5.4, 5.8), 26); strings(S, 's2', X(end - 8, 5.4, 5.6), X(end - 6, -5.4, 5.4), 26);
  };
  return { ...film, at, said };
}
