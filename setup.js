// A setup ("tune"): the same car with some of its numbers moved, as a workshop would. It says how many times the car's own number
// (times) or gives a number of its own (set), and only for what is listed here and only as far as listed: past that the car would be
// another car, or no car. Plain logic, tested in test/template.mjs. The guide: docs/NEW_SETUP.md.
export const TIMES = {
  power: [0.8, 1.3],                                            // the whole torque curve
  'ride.springF': [0.6, 1.6], 'ride.springR': [0.6, 1.6], 'ride.damperF': [0.6, 1.8], 'ride.damperR': [0.6, 1.8],
  cgHeight: [0.9, 1.1], mass: [0.88, 1.06],
  finalDrive: [0.85, 1.2], gear1: [0.85, 1.2], gear2: [0.85, 1.2], gear3: [0.85, 1.2], gear4: [0.85, 1.2], gear5: [0.85, 1.2], gear6: [0.85, 1.2], shiftTime: [0.5, 1.5],
  brakeMaxG: [0.85, 1.15], gripStatic: [0.88, 1.1], gripSliding: [0.88, 1.1], peakSlipDeg: [0.8, 1.35],
  maxSteerDeg: [0.9, 1.35], dragArea: [0.85, 1.2], viscousTransfer: [0, 1.6],
};
export const SET = { brakeFront: [0.5, 0.8], frontDriveShare: [0.2, 0.7], axleDiffs: ['open', 'locked'], stability: [true, false] };

export function checkSetup(s, spec) {
  const bad = []; if (!s || typeof s !== 'object') return ['the file has no default export'];
  if (!s.title) bad.push('"title" is missing');
  for (const k of Object.keys(s)) if (!['title', 'line', 'times', 'set'].includes(k)) bad.push(`"${k}" is not a part of a setup (title, line, times, set)`);
  for (const [k, v] of Object.entries(s.times || {})) {
    const r = TIMES[k]; if (!r) { bad.push(`times: "${k}" can't be tuned. There are: ${Object.keys(TIMES).join(', ')}`); continue; }
    if (!(v >= r[0] && v <= r[1])) bad.push(`times: ${k} is ${v}, it can go from ${r[0]} to ${r[1]}`);
    const g = /^gear(\d)$/.exec(k); if (g && !spec.gears[g[1] - 1]) bad.push(`times: this car has no gear ${g[1]}`);
  }
  for (const [k, v] of Object.entries(s.set || {})) {
    const r = SET[k]; if (!r) { bad.push(`set: "${k}" can't be tuned. There are: ${Object.keys(SET).join(', ')}`); continue; }
    if (typeof r[0] === 'number' ? !(v >= r[0] && v <= r[1]) : !r.includes(v)) bad.push(`set: ${k} is ${v}, it can be ${typeof r[0] === 'number' ? `from ${r[0]} to ${r[1]}` : r.join(' or ')}`);
    if (k === 'frontDriveShare' && spec.drive !== 'awd') bad.push('set: frontDriveShare is only for a car that drives all four wheels');
  }
  return bad;
}

// the car with the setup in it: a copy, the car's own numbers stay as they are
export function applySetup(spec, s) {
  if (!s) return spec; const bad = checkSetup(s, spec); if (bad.length) throw new Error(`The setup "${s.title || '?'}" can't be used:\n  ${bad.join('\n  ')}`);
  const o = structuredClone(spec);
  for (const [k, v] of Object.entries(s.times || {})) {
    const g = /^gear(\d)$/.exec(k);
    if (k === 'power') o.torqueCurve = o.torqueCurve.map(([r, t]) => [r, t * v]); else if (g) o.gears[g[1] - 1] *= v; else if (k.startsWith('ride.')) o.ride[k.slice(5)] *= v; else if (o[k] != null) o[k] *= v;
  }
  for (const [k, v] of Object.entries(s.set || {})) if (k !== 'stability') o[k] = v;
  o.gears.forEach((r, i) => { if (i && r >= o.gears[i - 1]) throw new Error(`The setup "${s.title}": gear ${i + 1} is no longer longer than gear ${i}`); });
  o.setup = { title: s.title, line: s.line || '', stability: s.set && s.set.stability };
  delete o.published;                                       // (what was measured was the car as it leaves the factory)
  return o;
}
