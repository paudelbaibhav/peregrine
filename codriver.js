// The co-driver: which words belong to each corner, and when to say them. Plain numbers, no browser: test/codriver.mjs drives laps with it.
// The voice itself is sound/codriver.js (in the audio thread), its recordings are sound/files/codriver/. The physics never reads any of this.
//
// Baibhav (Dec 23, picking from "What Simulation still misses"): a voice that says "hairpin right" before you see it. The known fault of co-drivers in games is
// that they are late, so the words are timed backwards from the corner: they must be over, and a moment thought about, before the last metre where a normal
// driver would start to brake. That metre moves back with the square of the speed, so the faster the car, the earlier the call.
//
// Plain words instead of a rally's numbers (nobody has to learn that "3" means medium). What a word means, by the corner's tightest radius:
//   hairpin   turns 135 degrees or more (as its sign, signs.js)       sharp    32 m or less, about 55 km/h
//   medium    up to 65 m, about 80 km/h                               easy     wider
// and what goes with it: "long" (80 m or more), "tightens" (its second half is much tighter), "over crest", "onto gravel" (the road turns loose in it),
// "into ..." (the next corner follows at once, so both are said in one breath). The river gets its own word: "water ahead".

export const CALL = {
  sharp: 32, medium: 65, hairpin: 135, long: 80, tightens: 0.72, crest: -0.0016,       // m, m, degrees, m, share of the first half's radius, 1/m (how the road bends over the top)
  link: 45,                 // m from one corner's end to the next one's start: said together
  think: 1.2,               // s between the last word and the first braking
  brake: 6.5, corner: 0.8,  // m/s^2 an ordinary driver brakes with (the car can do 9.5), and the share of the grip they corner with
  least: 45, most: 280,     // m before the corner, at the least and at the most
  late: 0.45,               // s before the corner: later than this it is not worth saying any more
  slow: 3, jump: 12,        // m/s: standing or creeping it is quiet; m: put somewhere else (R, the start line): what lies ahead is said again
  gap: 0.05,                // s between two recordings of one breath
};

// Every call of one lap: [{ s, end (m), kind, dir, words: [...], speed (m/s, how fast it is driven), name }], in the order they come. A corner said with the
// one before it keeps its own words too (after R between the two it is said alone); `link` is the way it sounds after the other.
export function makeCalls(track, C = CALL) {
  const P = track.points, n = P.length, L = track.length, out = [], dist = (a, b) => ((b - a) % L + L) % L, loose = (p) => p.surface === 'gravel';
  for (const t of track.turns) {
    let j = t.i, turned = 0, all = Infinity; const R = [];
    while (P[(j + 1) % n].turn === t.name && j - t.i < n) { j++; const p = P[j % n]; turned += p.k * p.ds; R.push(p.radius); all = Math.min(all, p.radius); }
    const half = R.length >> 1, r1 = Math.min(...R.slice(0, half)), r2 = Math.min(...R.slice(half)), long = dist(t.s, P[j % n].s), angle = Math.abs(turned) * 180 / Math.PI;
    const kind = angle >= C.hairpin ? 'hairpin' : all <= C.sharp ? 'sharp' : all <= C.medium ? 'medium' : 'easy', way = turned > 0 ? 'left' : 'right', words = [];
    words.push(long >= C.long && (kind === 'medium' || kind === 'easy') ? `long-${kind}-${way}` : `${kind}-${way}`);
    if (kind !== 'hairpin' && r2 < C.tightens * r1 && long > 40) words.push('tightens');
    let bend = 0; for (let k = -10; k < 30; k++) bend += P[(t.i + k + n) % n].vcurv / 40; if (bend < C.crest) words.push('over-crest');
    if (loose(P[(j + 5) % n]) && !loose(P[(t.i - 20 + n) % n])) words.push('onto-gravel');
    out.push({ s: t.s, end: P[j % n].s, kind, dir: Math.sign(turned), radius: all, words, link: `into-${kind}-${way}`, speed: Math.sqrt(C.corner * 9.81 * P[t.i].grip * all), name: t.name });
  }
  // what is no corner: water over the road, and gravel that starts on a straight
  const near = (s, a, b) => out.some((c) => c.kind !== 'water' && (dist(c.s, s) < b || dist(s, c.s) < a));
  for (let i = 0; i < n; i++) {
    const p = P[i], q = P[(i - 1 + n) % n];
    if (p.water > 0.005 && !(q.water > 0.005)) out.push({ s: p.s, end: p.s + 10, kind: 'water', dir: 0, words: ['water'], speed: 18, name: 'the river' });
    else if (loose(p) && !loose(q) && !near(p.s, 60, 60)) out.push({ s: p.s, end: p.s + 5, kind: 'gravel', dir: 0, words: ['gravel'], speed: 28, name: 'gravel' });
  }
  return out.sort((a, b) => a.s - b.s);
}

// seconds: how long each recording is ({ name: s }), so the words end in time whoever speaks them.
// step(s, v, dt): the car's place on the lap and its speed along the road, once a frame -> the recordings to play now, or null
export function createCoDriver(track, seconds = {}, C = CALL) {
  const calls = makeCalls(track, C), L = track.length, said = new Array(calls.length).fill(false), ahead = (s, c) => ((c.s - s) % L + L) % L;
  const lasts = (w) => (seconds[w] ?? 0.8) + C.gap, st = { calls, talking: 0, was: null, last: null, count: 0, hush() { st.talking = 0; } };
  const linked = (i) => { const a = calls[i], j = (i + 1) % calls.length, b = calls[j]; return a.dir && b.dir && ahead(a.end, b) < C.link ? j : -1; };
  st.wordsOf = (i) => { const j = linked(i); return j < 0 ? calls[i].words : [...calls[i].words, calls[j].link]; };
  // how far before the corner the first word has to come at this speed (m)
  st.lead = (i, v) => { const c = calls[i], t = st.wordsOf(i).reduce((a, w) => a + lasts(w), 0) + C.think; return Math.max(C.least, Math.min(C.most, v * t + Math.max(0, v * v - c.speed * c.speed) / (2 * C.brake))); };
  st.step = (s, v, dt) => {
    st.talking = Math.max(0, st.talking - dt);
    if (st.was != null) { const d = ((s - st.was) % L + L * 1.5) % L - L / 2; if (Math.abs(d) > C.jump + Math.abs(v) * dt * 2) said.fill(false); }
    st.was = s; for (let i = 0; i < calls.length; i++) if (said[i] && ahead(s, calls[i]) > L / 2) said[i] = false;      // (behind now: said again next lap)
    if (v < C.slow || st.talking > 0) return null;
    let next = -1, d = C.most; for (let i = 0; i < calls.length; i++) { const a = ahead(s, calls[i]); if (!said[i] && a < d) { d = a; next = i; } }
    if (next < 0 || d > st.lead(next, v)) return null;
    const words = st.wordsOf(next), j = linked(next); said[next] = true; if (d < v * C.late) return null; if (j >= 0) said[j] = true;
    st.talking = words.reduce((a, w) => a + lasts(w), 0); st.last = { i: next, s, d, v, words, name: calls[next].name }; st.count++; return words;
  };
  return st;
}
