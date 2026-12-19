// Load the GLB in Node with Three.js (no screen) and check directions the game relies on.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import fs from 'fs';
const buf = fs.readFileSync(process.argv[2]);
const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
new GLTFLoader().parse(ab, '', (gltf) => {
  const m = gltf.scene; m.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(m);
  console.log('bbox min', box.min.toArray().map(v=>v.toFixed(2)), 'max', box.max.toArray().map(v=>v.toFixed(2)));
  const wp = (n) => m.getObjectByName(n).getWorldPosition(new THREE.Vector3()).toArray().map(v=>v.toFixed(2));
  for (const t of ['FL','FR','RL','RR']) console.log(t, wp('Wheel_'+t), 'steer node', !!m.getObjectByName(`Wheel_${t}_Steer`), 'spin', !!m.getObjectByName(`Wheel_${t}_Spin`));
  console.log('Car_Body', !!m.getObjectByName('Car_Body'));
  // nose position: the frontmost lens
  const head = m.getObjectByName('Car_Lens_head'); if (head) console.log('headlamp centre', new THREE.Box3().setFromObject(head).getCenter(new THREE.Vector3()).toArray().map(v=>v.toFixed(2)));
  // steering: rotate FL steer by +0.3 -> a point ahead of the wheel should move toward the car's left (-Z)
  const st = m.getObjectByName('Wheel_FL_Steer'); const probe = new THREE.Object3D(); probe.position.set(1,0,0); st.add(probe);
  st.rotation.y = 0.3; m.updateMatrixWorld(true);
  const p = probe.getWorldPosition(new THREE.Vector3()), c = st.getWorldPosition(new THREE.Vector3());
  console.log('steer +0.3: ahead point dz =', (p.z - c.z).toFixed(3), '(negative = turns left, correct)');
  // spin: rotate spin by -0.3 about z; the top of the wheel should move forward (+X) when rolling forward
  const sp = m.getObjectByName('Wheel_FL_Spin'); st.rotation.y = 0; const top = new THREE.Object3D(); top.position.set(0,0.3,0); sp.add(top);
  m.updateMatrixWorld(true); const t0 = top.getWorldPosition(new THREE.Vector3());
  sp.rotation.z -= 0.3; m.updateMatrixWorld(true); const t1 = top.getWorldPosition(new THREE.Vector3());
  console.log('spin -0.3: wheel top dx =', (t1.x - t0.x).toFixed(3), '(positive = rolls forward, correct)');
  // body pitch: rotation.z negative (braking) should lower the nose
  const body = m.getObjectByName('Car_Body'); const nose = new THREE.Object3D(); nose.position.set(2,0.5,0); body.add(nose);
  m.updateMatrixWorld(true); const n0 = nose.getWorldPosition(new THREE.Vector3()).y; body.rotation.z = -0.05; m.updateMatrixWorld(true);
  console.log('braking pitch: nose dy =', (nose.getWorldPosition(new THREE.Vector3()).y - n0).toFixed(3), '(negative = dips, correct)');
  body.rotation.z = 0; const right = new THREE.Object3D(); right.position.set(0,0.5,0.8); body.add(right); m.updateMatrixWorld(true);
  const r0 = right.getWorldPosition(new THREE.Vector3()).y; body.rotation.x = 0.05; m.updateMatrixWorld(true);
  console.log('left-turn roll: right side dy =', (right.getWorldPosition(new THREE.Vector3()).y - r0).toFixed(3), '(negative = leans to the right/outside, correct)');
  // yaw: model.rotation.y = +0.5 should point the nose toward physics' left = Three -Z
  m.rotation.y = 0.5; m.updateMatrixWorld(true); const f = new THREE.Vector3(1,0,0).applyQuaternion(m.quaternion);
  console.log('yaw +0.5 forward =', f.toArray().map(v=>v.toFixed(2)), '(z negative = left, matches physics x,y -> x,-z)');
}, (e) => console.error('ERR', e));
