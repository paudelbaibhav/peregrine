// The car joined into few pieces (carjoin.js): the same triangles in the same places, facing the same way, for both cars' models;
// wheels still turn on their own; and big meshes cut into tiles (cull.js) keep every triangle once.
import fs from 'node:fs';
import { register } from 'node:module';
const root = new URL('../', import.meta.url);
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) {
  if (s === 'three') return { url: ${JSON.stringify(new URL('vendor/three/three.module.js', root).href)}, shortCircuit: true };
  if (s.startsWith('three/addons/')) return { url: ${JSON.stringify(new URL('vendor/three/addons/', root).href)} + s.slice(13), shortCircuit: true };
  return n(s, c); }`));
const THREE = await import('three'), { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
const { joinCar } = await import('../carjoin.js'), { splitMesh, meshCopies, watchShadows } = await import('../cull.js');
const { seeThrough } = await import('../post.js');
let bad = 0; const check = (n, ok, more = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${more ? ': ' + more : ''}`); if (!ok) bad++; };
globalThis.self ??= globalThis;
// what a model looks like: per material the triangles, their area, and the sum of position x face direction (moves if any triangle moves or flips)
function sums(model) {
  model.updateMatrixWorld(true); const out = new Map(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), ab = new THREE.Vector3(), n = new THREE.Vector3(), vn = new THREE.Vector3(), NM = new THREE.Matrix3();
  model.traverse((o) => { if (!o.isMesh) return; const g = o.geometry, P = g.attributes.position, N = g.attributes.normal, cnt = g.index ? g.index.count : P.count, at = (i) => (g.index ? g.index.getX(i) : i), k = o.material.name, s = out.get(k) || out.set(k, { tris: 0, area: 0, m: [0, 0, 0], shade: 0 }).get(k); NM.getNormalMatrix(o.matrixWorld);
    for (let i = 0; i < cnt; i += 3) { a.fromBufferAttribute(P, at(i)).applyMatrix4(o.matrixWorld); b.fromBufferAttribute(P, at(i + 1)).applyMatrix4(o.matrixWorld); c.fromBufferAttribute(P, at(i + 2)).applyMatrix4(o.matrixWorld);
      n.crossVectors(ab.subVectors(b, a), c.clone().sub(a)); s.tris++; s.area += n.length() / 2; s.m[0] += n.x * a.y + n.y * a.z; s.m[1] += n.y * a.x + n.z * a.y; s.m[2] += n.z * a.x + n.x * a.x; vn.fromBufferAttribute(N, at(i)).applyMatrix3(NM).normalize(); s.shade += n.dot(vn); } });
  return out;
}
const near = (x, y, s) => Math.abs(x - y) <= 1e-4 * (1 + Math.abs(s));
// (Node cannot open the pictures inside a model: they are taken out of the file first; the meshes stay as they are)
function bare(b) {
  const n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), strip = (o) => { for (const k of Object.keys(o || {})) if (/Texture$/.test(k)) delete o[k]; else if (typeof o[k] === 'object') strip(o[k]); };
  if (!j.images) return b; for (const m of j.materials) strip(m); delete j.images; delete j.textures; delete j.samplers;
  let t = Buffer.from(JSON.stringify(j)); t = Buffer.concat([t, Buffer.alloc((4 - (t.length % 4)) % 4, 32)]); const rest = b.subarray(20 + n), h = Buffer.alloc(20); h.write('glTF', 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(20 + t.length + rest.length, 8); h.writeUInt32LE(t.length, 12); h.write('JSON', 16); return Buffer.concat([h, t, rest]);
}
for (const file of ['sabre_wrs_v2.glb', 'car_v3.glb']) {
  if (!fs.existsSync(new URL(file, root))) continue;
  const buf = bare(fs.readFileSync(new URL(file, root))), load = () => new Promise((ok, no) => new GLTFLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '', (g) => ok(g.scene), no));
  let one, two; try { one = await load(); two = await load(); } catch (e) { console.log(`${file} needs a browser to read (${e.message}): skipped`); continue; }
  const r = await joinCar(two), A = sums(one), B = sums(two); let n = 0; two.traverse((o) => { if (o.isMesh) n++; }); let n0 = 0; one.traverse((o) => { if (o.isMesh) n0++; });
  let off = ''; for (const [k, a] of A) { const b = B.get(k); if (!b || a.tris !== b.tris || !near(a.area, b.area, a.area) || a.m.some((v, i) => !near(v, b.m[i], a.area * 3)) || !near(a.shade, b.shade, a.area)) off += k + ' '; }
  check(`${file}: joined, every material keeps its triangles, places, directions and shading`, !off && A.size === B.size, off || `${n0} pieces became ${n}, ${[...A.values()].reduce((s, a) => s + a.tris, 0)} triangles`);
  check(`${file}: far fewer pieces to draw`, n <= Math.min(n0, 112), String(n));
  if (file.startsWith('sabre')) { let g = 0, solid = 0; two.traverse((o) => { if (o.isMesh && /Glass|Lens/.test(o.material.name) && !/Mirror/.test(o.material.name)) seeThrough(o) ? g++ : solid++; else if (o.isMesh && seeThrough(o)) solid++; });
    check(`${file}: glass and lenses, and only they, are looked through (post.js car mask, ssao.js)`, g > 0 && solid === 0, `${g} pieces`); }
  if (file.startsWith('sabre')) { const names = ['Steer_Wheel', 'Gear_Lever', 'Gear_Boot', 'Handbrake', 'Pedal_Clutch', 'Pedal_Brake', 'Pedal_Throttle', 'Needle_Rpm', 'Needle_Speed', 'Needle_Temp', 'Needle_Fuel', 'Horn_Pad', 'Stalk_L', 'Stalk_R', 'Button_Hazard', 'Button_Dome', 'Button_Window', 'Sabre_Wiper_L', 'Sabre_Wiper_R'], own = names.filter((k) => { const q = two.getObjectByName(k); return q && q.getObjectByProperty('isMesh', true) && q.getWorldPosition(new THREE.Vector3()).lengthSq() > 0.01; });
    check(`${file}: the steering wheel, the lever, the pedals, the needles, the switches and the wipers stay on their own, each at its turning point`, own.length === names.length, names.filter((k) => !own.includes(k)).join(' ') || own.join(' ')); }
  if (file.startsWith('sabre')) { const top = ['L', 'R'].map((k) => new THREE.Box3().setFromObject(one.getObjectByName('Sabre_Wiper_' + k)).max.y), band = one.getObjectByName('Cabin_Frit_Windscreen');
    check(`${file}: the wipers rest low at the foot of the glass, behind its dark band, which is there from the seat too`, Math.max(...top) < 1.035 && !!band, `${top.map((y) => y.toFixed(3)).join(' and ')} m high at most`); }
  const w = ['FL', 'FR', 'RL', 'RR'].every((t) => { const q = two.getObjectByName(`Wheel_${t}_Spin`); return !q || q.getObjectByProperty('isMesh', true); }), body = two.getObjectByName('Car_Body');
  check(`${file}: each wheel keeps its own node and meshes, the body its node`, w && !!body);
}
{ // tiles
  const g = new THREE.PlaneGeometry(1000, 700, 60, 40); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial()); m.name = 'land'; m.position.set(30, 2, -40); const top = new THREE.Group(); top.add(m);
  const other = new THREE.Group(); other.add(m.clone()); const T = splitMesh(m, 200), A = sums(other).get(''), B = sums(top).get('');
  check('a mesh cut into tiles keeps every triangle once, in its place', A.tris === B.tris && near(A.area, B.area, A.area) && A.m.every((v, i) => near(v, B.m[i], A.area * 1000)), `${T.length} tiles`);
  check('a tile knows its own size, and is named like the whole', T.every((t) => t.geometry.boundingSphere.radius < 200 && t.name === 'land' && t.geometry.attributes.position === g.attributes.position));
}
{ // copies, view by view: each view gets exactly the copies whose sphere it touches, and each shadow map its own
  const g = new THREE.BoxGeometry(2, 6, 2); g.computeBoundingSphere(); const n = 3000, im = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial(), n), M = new THREE.Matrix4(), scene = new THREE.Scene(), at = []; im.name = 'post'; im.castShadow = true; scene.add(im);
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) { const p = new THREE.Vector3((rnd() - 0.5) * 900, rnd() * 20, (rnd() - 0.5) * 900), k = 0.5 + rnd() * 2; at.push([p, k]); im.setMatrixAt(i, M.makeScale(k, k, k).setPosition(p)); }
  const cam = new THREE.PerspectiveCamera(60, 2, 0.1, 500), frustum = (c) => { c.updateMatrixWorld(); return new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)); };
  const C = meshCopies(im, { scene, camera: cam }), want = (f, min = 0) => new Set(at.map(([p, k], i) => (f.intersectsSphere(new THREE.Sphere(p, g.boundingSphere.radius * k)) && Math.hypot(p.x - cam.position.x, p.z - cam.position.z) >= min ? i : -1)).filter((i) => i >= 0));
  const got = (m) => { const a = new Set(); for (let j = 0; j < m.count; j++) { const e = m.instanceMatrix.array, i = at.findIndex(([p]) => Math.fround(p.x) === e[16 * j + 12] && Math.fround(p.z) === e[16 * j + 14]); a.add(i); } return a; }, same = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));
  let ok = true, seen = 0; for (let t = 0; t < 12; t++) { cam.position.set((rnd() - 0.5) * 400, 5, (rnd() - 0.5) * 400); cam.rotation.set(0, rnd() * 6.28, 0); const f = frustum(cam), w = want(f); im.intersectsFrustum(f); seen += w.size; if (!same(got(im), w)) ok = false; }
  check('each view draws exactly the copies it can see', ok && C.count === n, `${seen} of ${12 * n} in 12 views`);
  const r = { shadowMap: { render: null } }, sun = (half, x) => { const c = new THREE.OrthographicCamera(-half, half, half, -half, 1, 900); c.position.set(x, 400, 0); c.lookAt(x, 0, 0); return frustum(c); }, a = sun(60, cam.position.x), b = sun(300, cam.position.x + 100), sh = scene.children.filter((o) => o.name === 'post-shadow'); let parts = [];
  r.shadowMap.render = () => { for (const f of [a, b]) parts.push(sh.map((o) => (o.intersectsFrustum(f) ? got(o) : null)), im.intersectsFrustum(f)); }; watchShadows(r); r.shadowMap.render();
  check('the two shadow maps get their own copies, the picture\'s mesh stays out of them', parts[0][0] && !parts[0][1] && !parts[2][0] && parts[2][1] && parts[1] === false && parts[3] === false && same(parts[0][0], want(a)) && same(parts[2][1], want(b, 45)) && sh.every((o) => !o.intersectsFrustum(a)), `${parts[0][0]?.size} and ${parts[2][1]?.size}`);
}
process.exit(bad ? 1 : 0);
