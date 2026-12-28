// (run inside film.mjs, DIR mode) who does what in a film: every person's joints, everything that moves and the old camera, 24 times a second, without a picture. For Blender (blender/scene.py), where the people get their real bodies.
// JOB: { scene, out, from, to }
const THREE = S.THREE, out = JOB.out || '/tmp/set'; fs.mkdirSync(out, { recursive: true }); const sc = await F.load(JOB.scene), a = Math.round((JOB.from || 0) * 24), b = Math.round((JOB.to || sc.length) * 24), n = b - a;
let root = g.model; while (root.parent) root = root.parent; const people = {}, moves = new Map(), cams = [], M = new THREE.Matrix4(); const flat = (m) => Array.from(m.elements);
for (let i = 0; i < n; i++) {
  const t = (a + i) / 24; await F.step(t, false); root.updateMatrixWorld(true); const v = sc.cam(t, S); cams.push({ p: v.p, at: v.at, fov: v.fov || 35, roll: v.roll || 0, focus: Array.isArray(v.focus) ? v.focus : null, shot: sc.shot(t), inside: !!sc.inside });
  root.traverseVisible((o) => {
    if (o.name === 'film-person') { const [key, who] = S.whois(o), q = (people[key + '|' + who] ||= { key, who, size: o.scale.x, on: [], root: [], bones: [], inCar: o.parent === g.model }); q.on.push(i); q.root.push(...flat(o.matrixWorld)); for (const c of o.children) if (c.isBone) q.bones.push(c.position.x, c.position.y, c.position.z, c.quaternion.x, c.quaternion.y, c.quaternion.z, c.quaternion.w); return; }
    if (!o.isMesh || o.isSkinnedMesh) return; const add = (k, m) => { let q = moves.get(k); if (!q) moves.set(k, q = { first: m, i0: i, on: [], m: [], moved: false, name: o.name || o.parent?.name || '' }); if (!q.moved) { let d = 0; for (let j = 0; j < 16; j++) d = Math.max(d, Math.abs(m[j] - q.first[j])); if (d > 2e-4) q.moved = true; } q.on.push(i); q.m.push(m); };
    if (o.isInstancedMesh) { if (!/traffic/.test(o.name)) return; for (let k = 0; k < o.count; k++) { o.getMatrixAt(k, M); add(S.idOf(o) + '#' + k, flat(M.premultiply(o.matrixWorld))); } } else add(S.idOf(o), flat(o.matrixWorld));
  });
  if (i % 8 === 0) await new Promise((r) => setTimeout(r, 0));
}
const bin = []; let off = 0; const put = (x) => { const f = new Float32Array(x), at = off; bin.push(Buffer.from(f.buffer)); off += f.length; return at; }; const P = Object.values(people).map((q) => ({ ...q, root: put(q.root), bones: put(q.bones) })), MV = {}; for (const [k, q] of moves) if (q.moved || q.on.length < n) MV[k] = { name: q.name, on: q.on.length === n ? null : [q.on[0], q.on.length], m: q.moved ? put(q.m.flat()) : null, n: q.on.length };
fs.writeFileSync(`${out}/${JOB.scene}.act.bin`, Buffer.concat(bin)); fs.writeFileSync(`${out}/${JOB.scene}.act.json`, JSON.stringify({ from: a / 24, n, base: S.BASE, cams, people: P, moves: MV, said: sc.said ? sc.said.L.map((l) => [l.id, l.at, l.who]) : [], starts: sc.starts, length: sc.length })); log(n, 'steps', P.map((q) => q.key + ':' + q.who + ' ' + q.on.length).join(', '), Object.keys(MV).length, 'moving', (off * 4 / 1e6).toFixed(1) + ' MB');
