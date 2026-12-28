// Scene 1, the start of the Ghumti Cup: a crowd, tea, two men with betting papers, a soft brake, unpaid tyres, a telephone, and number seven goes.
import { speech, shots, held, between, busy, walk, phone, cup, paper, tray, clip, wear, holdHelmet, helmet, banner, pole, rope, horn, table, stall, strings, word, flagged, lookTo, POSES, mix, ease, key, wob, clamp, chair } from '../kit.mjs';
const R = 'Summit road', M0 = 200;
export default async function (S) {
  await S.loadOthers(['sabre', 'khukuri', 'kunai', 'kaiken', 'kodachi', 'tanto']); S.paint('gurans'); S.number('7');
  const P = (f, l = 0, turn = 0) => { const q = S.on(R, M0 + f, l); return { ...q, yaw: q.yaw + turn * Math.PI / 180 }; }, X = (f, l, h) => { const q = P(f, l); return [q.x, q.y, q.z + h]; };
  const said = speech({ f_start_1: 7.2, f_start_2: 8.3, f_start_3: 9.7, f_start_4: 12.9, f_start_5: 14.6, f_start_6: 17.6, f_start_7: 20.4, f_start_8: 22.5, f_start_9: 26.0, f_start_10: 31.4, f_start_11: 34.6, f_start_12: 36.4, f_start_13: 42.0 }), talk = (w, t) => ({ talk: said.talk(w, t), t });
  // the crowd: [who, along, across (left +), turned, what they do]
  const crowd = [['man1', 3, 6.1, 'watch'], ['girl1', 4.1, 6.4, 'film'], ['man2', 5.2, 6.0, 'chat'], ['uncle', 6.1, 6.6, 'chat'], ['auntie', 7.3, 6.2, 'nuts'], ['boy', 8.2, 5.8, 'wave'], ['girl2', 9.1, 6.3, 'film2'], ['man3', 10.4, 6.1, 'clap'], ['man1', 11.6, 6.5, 'point'], ['girl1', -1.2, 6.8, 'chat'], ['man3', -2.2, 6.5, 'chat'], ['uncle', -5.6, 6.9, 'cup'], ['man2', -6.6, 7.2, 'watch'], ['auntie', -9.5, 6.4, 'watch'], ['boy', -10.3, 5.9, 'point'], ['girl2', -11.2, 6.6, 'chat'],
    ['man2', 2.2, -5.9, 'watch'], ['auntie', 3.4, -6.3, 'chat'], ['girl2', 4.3, -6.0, 'chat'], ['man1', 5.6, -6.2, 'film2'], ['uncle', 6.8, -5.8, 'watch'], ['girl1', 7.9, -6.4, 'wave'], ['man3', 9.0, -6.0, 'phone'], ['man2', 10.4, -6.3, 'clap'], ['oldwoman', -8.6, -6.1, 'watch'], ['man1', -10, -6.5, 'film'], ['girl2', 14.5, 6.2, 'watch'], ['man3', 15.8, 6.4, 'film'], ['uncle', 13.2, -6.1, 'point'], ['auntie', 14.6, -6.3, 'clap']];
  const paints = ['#2f5fa8', '#d8a12a', '#e9e6dc', '#3a7d44', '#1d1f24', '#c4562a'], gone = 2.2;      // number six leaves at 2.2 s
  const run = (t) => { t = Math.max(0, t); return .5 * 5.6 * t * t; };      // m after t s of a hard start
  const set = () => {
    const A = P(6.5, 6.9), B = P(6.5, -6.6); pole(S, 'gateL', A, 5.0, .07, '#c9c5ba'); pole(S, 'gateR', B, 5.0, .07, '#c9c5ba');
    banner(S, 'gate', [A.x, A.y, A.z], [B.x, B.y, B.z], 1.15, 4.35, (x, w, h) => { x.fillStyle = '#b3271f'; x.fillRect(0, 0, w, h); x.fillStyle = '#e9e4d6'; x.fillRect(0, h * .06, w, h * .05); x.fillRect(0, h * .89, w, h * .05); word(x, w * .92, h, '\u0918\u0941\u092e\u094d\u0924\u0940 \u0915\u092a', h * .52, h * .50, '#f4efe2'); word(x, w * .22, h, '\u0938\u0941\u0930\u0941', h * .34, h * .5, '#f0c24a'); word(x, w * 1.76, h, 'START', h * .30, h * .5, '#f0c24a'); });
    for (const [a, b, l] of [[-13, 2, 5.3], [9.5, 19, 5.3], [-12, -3.4, -5.1], [1.2, 18, -5.1]]) { const pts = []; for (let f = a; f <= b + .1; f += (b - a) / Math.max(2, Math.round((b - a) / 2.6))) pts.push(P(f, l)); rope(S, `rope${a}${l}`, pts); }
    stall(S, 'tea', P(-4.2, 8.9, 180)); horn(S, 'horn', P(1.5, 7.4, -120), 3.9); table(S, 'desk', P(4.2, -7.4, 90), 1.5, .7); strings(S, 'str1', X(6.5, 6.9, 4.9), X(-6, 9.8, 4.2), 22); strings(S, 'str2', X(6.5, -6.6, 4.9), X(-8, -7.4, 4.0), 22); pole(S, 'sp1', P(-6, 9.8), 4.3); pole(S, 'sp2', P(-8, -7.4), 4.1); chair(S, 'ch1', P(4.0, -8.3, 90)); chair(S, 'ch2', P(5.0, -8.2, 80), '#2f5f8a');
  };
  const carAt = (t) => P(t < 41 ? -1.2 : t < 47.2 ? -1.2 + 5.4 * ease((t - 41.8) / 4.6) : 4.2 + run(t - 50.0), 0);
  const film = shots([
    // down from above, over the crowd, as number six goes
    [0, (t, u, k) => held(t, between({ p: X(-13, 3.2, 6.8), at: X(9, -.5, 1.2), fov: 38 }, { p: X(-8.2, 4.1, 2.5), at: X(12, -.6, 1.1), fov: 34 }, k), .3)],
    // the two with their papers; the race is a blur behind them
    [6.6, (t, u, k) => held(t, { ...between({ p: X(1.9, 3.25, 1.60), at: X(-.85, 6.25, 1.44), fov: 25 }, { p: X(1.35, 3.0, 1.58), at: X(-.75, 6.2, 1.45), fov: 24 }, k), focus: X(-.75, 6.2, 1.5), f: .024, soft: .011, expo: 1.35 }, .7, 3)],
    // Hari at the wheel, Kaji over him
    [16.9, (t, u, k) => held(t, { ...between({ p: X(2.9, 3.3, 1.02), at: X(.35, .95, 1.02), fov: 31 }, { p: X(2.7, 3.05, 1.12), at: X(.35, 1.0, 1.12), fov: 28 }, k), focus: t < 20.0 || t > 22.3 ? X(1.62, 1.35, 1.1) : X(.55, 1.62, 1.6), f: .020, soft: .011 }, .7, 5)],
    // the man who paid for the tyres
    [25.2, (t, u, k) => held(t, { ...between({ p: X(-3.6, 3.4, 1.58), at: X(-.6, 1.55, 1.42), fov: 27 }, { p: X(-3.1, 3.75, 1.60), at: X(-.6, 1.6, 1.45), fov: 24 }, k), focus: X(-.5, 1.75, 1.6), f: .022, soft: .012 }, .6, 7)],
    // alone with the telephone
    [33.2, (t, u, k) => held(t, { ...between({ p: X(-7.4, .9, 1.55), at: X(-2.6, 2.35, 1.46), fov: 19 }, { p: X(-6.9, 1.0, 1.55), at: X(-2.6, 2.4, 1.50), fov: 16.5 }, k), focus: X(-2.6, 2.42, 1.6), f: .045, soft: .017 }, .5, 9)],
    [41.4, (t, u, k) => held(t, { ...between({ p: X(-1.6, 5.0, 2.3), at: X(1.5, 7.4, 3.72), fov: 30 }, { p: X(-1.5, 4.95, 2.3), at: X(1.4, 7.3, 3.66), fov: 28 }, k), focus: X(1.5, 7.4, 3.72), f: .030 }, .4, 11)],
    // the number, the door, the road ahead
    [44.0, (t, u, k) => held(t, { ...between({ p: X(6.9, 2.9, .62), at: X(3.2, .4, .74), fov: 30 }, { p: X(7.9, 2.6, .50), at: X(4.4, .3, .72), fov: 27 }, k), focus: X(t < 46 ? 1.6 : 2.6, .5, .7), f: .018 }, .4, 13)],
    [47.6, (t, u, k) => held(t, between({ p: X(17.5, 2.2, .42), at: X(5, .1, .85), fov: 24 }, { p: X(17.5, 2.25, .46), at: X(6, .1, .95), fov: 25 }, k), .5, 15)],
    [51.4, (t, u, k) => held(t, between({ p: X(8.4, 4.4, 1.9), at: X(20, .4, .8), fov: 36 }, { p: X(8.8, 4.3, 1.95), at: X(48, -1.5, 1.4), fov: 25 }, k), .9, 17)],
  ], 55.5);
  const at = (t) => {
    set(); const me = carAt(t), v = (t > 50 ? 5.6 * (t - 50) : t > 41.8 && t < 46.4 ? 1.6 : 0); S.drive(me, Math.min(v, 33), 0, { ax: t > 50 && t < 54 ? 5 : 0, gear: v > 14 ? 2 : 1, rpm: t > 48.2 ? 5600 : 1100, brake: t < 49.9 ? .3 : 0 }); S.showDriver(t > 43.2);
    // the others: six leaves, eight and nine wait behind
    if (t < 9) S.rival(0, P(4.2 + run(t - gone), 0), { v: Math.min(30, 5.6 * Math.max(0, t - gone)), paint: paints[0], pitch: t > gone && t < gone + 3 ? .02 : 0, spin: 40 * Math.max(0, t - gone) }); for (let i = 1; i < 6; i++) S.rival(i, P(-1.2 - 7.2 * i, i % 2 ? .25 : -.2), { paint: paints[i] });
    const goal = t < 9 ? X(4.2 + run(t - gone), 0, .8) : t > 46.5 ? [me.x, me.y, me.z + .8] : X(2, 0, 1), glad = t < 9 ? key(t, [[0, .15], [1.8, 1, .6], [5.8, .1, 1.5]]) : t > 47 ? key(t, [[47, .1], [49.4, 1, .8]]) : 0;
    crowd.forEach(([who, f, l, act], i) => { if (t > 6.6 && t < 47.6 && Math.abs(f) > 12) return; const q = P(f, l, l > 0 ? -90 + 14 * Math.sin(i * 2.7) : 90 + 14 * Math.sin(i * 1.9)), other = act === 'chat' ? X(f + (i % 2 ? 1 : -1), l + .1, 1.55) : [goal[0], goal[1], goal[2] + .2]; busy(S, 'c' + i, who, q, act, t, other, glad); });
    // tea goes round
    const teaFrom = P(-6.8, 4.55), teaTo = P(3.4, 4.35); if (t < 16.9) { const near = t > 13.4; walk(S, 'teaboy', 'teaboy', near ? P(-3.8, 4.2) : teaFrom, near ? P(-.25, 4.35, 75) : teaTo, t, near ? 13.4 : .5, near ? 1.5 : 1.1, 'tray', 'tray', { talk: said.talk('teaboy', t), look: (a) => (near ? lookTo(a, X(-.4, 6, 1.5), .8) : [0, 6, 0]) }); tray(S, 'teaboy'); }
    // the two at the rope
    const A = P(-1.35, 6.15, -62), B = P(-.25, 6.35, -118), eyeA = X(-1.35, 6.15, 1.6), eyeB = X(-.25, 6.35, 1.6), boyAt = X(-.3, 4.4, 1.25), road = X(4 + run(Math.min(t, 9) - gone), 0, .8);
    S.put('utsav', 'utsav', A, { ...key(t, [[0, 'paper'], [2.0, ['stand', { hR: [.10, -.24, 1.0] }], .8], [6.9, 'paper', .7], [9.6, ['paper', { hR: [.30, -.20, 1.30], tR: 60 }], .5], [12.5, 'paper', .6], [15.0, ['easy', { hL: [.20, .10, 1.02], hR: [.13, -.17, 1.0] }], .7]]), look: key(t, [[0, lookTo(A, road)], [6.6, lookTo(A, eyeB), .1], [8.6, [10, 26, 0], .5], [9.6, lookTo(A, eyeB), .5], [14.9, lookTo(A, boyAt), .4], [41, lookTo(A, goal)]]) }, talk('utsav', t)); paper(S, 'utsav');
    S.put('sushil', 'sushil', B, { ...key(t, [[0, 'easy2'], [6.6, 'paper', .1], [8.2, ['paper', { hR: [.32, -.05, 1.26] }], .5], [12.8, ['easy2', { hR: [.30, -.24, 1.22], tR: 80, eR: [-.4, -1, -.7], side: 5, twist: 6 }], .6], [14.9, ['easy2', { twist: -10 }], .6]]), look: key(t, [[0, lookTo(B, road)], [6.6, [-8, 25, 0], .1], [8.1, lookTo(B, eyeA), .4], [11.4, [-30, 5, 0], .7], [12.8, lookTo(B, eyeA), .4], [14.8, lookTo(B, boyAt), .4], [41, lookTo(B, goal)]]) }, talk('sushil', t)); paper(S, 'sushil');
    // Kaji and Hari at the front wheel, then Bikram, then the telephone
    const hK = P(.55, 1.62, 172), hH = P(1.62, 1.35, -160), eyeH = [hH.x, hH.y, hH.z + (t < 21.8 ? 1.0 : 1.6)], seat = P(-.75, 1.75, 40);
    if (t < 25.19) S.put('hari', 'hari', hH, { ...key(t, [[0, 'kneel'], [20.9, 'easy', 1.1], [22.4, ['hips', { side: -3 }], .7]]), look: key(t, [[0, [18, 30, 0]], [17.5, lookTo({ ...hH, z: hH.z - .55 }, [hK.x, hK.y, hK.z + 1.55]), .5], [20.6, lookTo(hH, [hK.x, hK.y, hK.z + 1.55]), .6]]) }, talk('hari', t)); else if (t < 41) S.put('hari', 'hari', P(4.1, .95, 178), { ...POSES.lean, hL: [.40, .2, .98] }, { t });
    if (t < 25.19) { S.put('kaji', 'kaji', hK, { ...key(t, [[0, ['easy', { hL: [.10, .24, 1.0] }]], [20.2, ['easy', { hR: [.24, -.16, 1.18], tR: 40, hL: [.10, .24, 1.0] }], .6], [22.3, ['easy2', { hL: [.10, .24, 1.0] }], .6]]), look: key(t, [[0, lookTo(hK, [hH.x, hH.y, hH.z + .95])], [21.0, lookTo(hK, [hH.x, hH.y, hH.z + 1.55]), .9]]) }, talk('kaji', t)); holdHelmet(S, 'kaji'); }
    else if (t < 33.19) {
      const k = P(-.5, 1.75, 118), b = P(-1.35, 2.75, -48); S.put('kaji', 'kaji', k, { ...key(t, [[0, ['easy', { hL: [.10, .24, 1.0] }]], [31.2, ['easy2', { hL: [.10, .24, 1.0] }], .6]]), look: key(t, [[0, lookTo(k, [b.x, b.y, b.z + 1.7])], [28.4, [38, 8, 0], .6], [29.8, lookTo(k, [b.x, b.y, b.z + 1.65]), .5], [31.2, [20, 16, 2], .5], [32.2, lookTo(k, [b.x, b.y, b.z + 1.7]), .5]]) }, talk('kaji', t)); holdHelmet(S, 'kaji');
      S.put('bikram', 'bikram', b, { ...key(t, [[0, ['easy2', { hL: [.10, .20, 1.0] }]], [26.0, ['easy2', { hR: [.30, -.18, 1.20], tR: 70, eR: [-.4, -1, -.7] }], .5], [27.7, ['easy2', { hR: [.10, -.50, 1.40], tR: 30, twist: -14 }], .6], [29.5, ['easy', { hR: [.47, .02, 1.36], tR: -40, eR: [0, -1, -.5], bend: 7 }], .8]]), look: key(t, [[0, lookTo(b, [k.x, k.y, k.z + 1.6])], [27.7, [-68, 2, 0], .5], [29.1, lookTo(b, [k.x, k.y, k.z + 1.6]), .5]]) }, talk('bikram', t));
      const m = P(4.4, 4.0, -128); S.put('guest', 'man3', m, { ...POSES.paper, look: [6, 16, 0] }, { t }); clip(S, 'guest');
    } else if (t < 41.4) {
      const k = P(-2.6, 2.42, 172); S.put('kaji', 'kaji', k, { ...key(t, [[0, 'phone'], [36.0, ['phone', { bend: 5, look: [-6, 14, -7] }], .8], [38.0, ['phone', { hL: [.18, .10, 1.10], tL: 60 }], .7], [40.7, ['easy', { hR: [.22, -.12, 1.12], tR: 60 }], .5]]), look: key(t, [[0, [16, 6, -7]], [34.5, [4, 13, -8], 1], [36.3, [-10, 4, -6], .8], [38.8, [8, 10, -6], .8], [40.6, [2, 28, 0], .5]]) }, talk('kaji', t)); phone(S, 'kaji', t < 40.7);
    }
    if (t > 43.9 && t < 50.3) S.put('hari', 'hari', P(3.0 - 1.2 + 1.4, 1.75, -100), { ...key(t, [[0, ['lean', { hR: [.42, -.1, 1.1] }]], [46.0, 'easy', .8]]) }, { t });
    if (t > 46.5) { const f = P(8.3, 3.1, 192); S.put('flag', 'man2', f, { ...key(t, [[0, ['up1', { hR: [.34, -.30, 1.70] }]], [48.6, ['up1', { hR: [.10, -.30, 1.92] }], .5], [49.75, ['easy', { hR: [.42, -.20, .80], twist: 16 }], .28], [51.5, 'easy', 1]]), look: lookTo(f, [me.x, me.y, me.z + 1]) }, { t }); flagged(S, 'flag'); }
    S.put('clerk', 'uncle', P(4.2, -8.2, 80), { ...POSES.sit, look: [0, 26, 0] }, { t });
  };
  return { ...film, at, said, motors: [{ file: 'sabre_wrs', from: 0, to: 11, at: (t) => S.at(P(4.2 + run(t - gone))), v: (t) => Math.min(42, 5.6 * Math.max(0, t - gone)), rpm: (t) => (t < gone ? 1200 + 3800 * Math.max(0, Math.sin(t * 5)) * (t > .4 ? 1 : 0) : 0), gas: (t) => (t < gone ? .5 : 1), gain: .8 }] };
}
