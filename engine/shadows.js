// The sun's two shadow maps (three.js' SunLight: a near one of the first metres, a far one to the end of their reach). The near one is drawn in every
// frame, as before. The far one, in which a point is a hand wide, is drawn in every second frame: what stands does not move, and the map of the frame before still
// covers all that the camera sees now, which is worked out each time; where it does not (a quick look round, a cut, another lens) both are drawn.
import * as THREE from 'three';

const ROOM = 1.02;      // the far map reaches this much further on every side than the view needs, so that it still covers the next frame's
export function steadyFarShadow({ renderer, sun, size, plain = false }) {
  const S = sun.shadow, update = S.updateMatrices, st = { drawn: 0, kept: 0, on: true }, V = new THREE.Vector3(), Q = new THREE.Quaternion(), old = { cam: S._cameras[1].clone(), mat: new THREE.Matrix4(), fr: new THREE.Frustum(), view: new THREE.Vector4(), dir: new THREE.Vector3(9, 9, 9), have: false };
  // three.js gives the shadow map a colour picture that nothing reads, 34 MB of it: a quarter of that is the least it takes
  const mapOf = () => { const w = size * 2, map = new THREE.WebGLRenderTarget(w, size, { format: THREE.RedFormat, type: THREE.UnsignedByteType, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  map.depthTexture = new THREE.DepthTexture(w, size, THREE.UnsignedIntType); Object.assign(map.depthTexture, { name: '.shadowMap', format: THREE.DepthFormat, compareFunction: plain ? THREE.LessEqualCompare : null }); map.depthTexture.minFilter = map.depthTexture.magFilter = plain ? THREE.LinearFilter : THREE.NearestFilter; return map; };
  let map = mapOf(); const letGo = (m) => { if (m.depthTexture) m.depthTexture.dispose(); m.dispose(); };
  // (three.js makes its own map again when the kind of shadow has changed since its last frame: let it notice the kind first, with a light that has nothing to draw)
  renderer.shadowMap.render([{ shadow: { autoUpdate: false, needsUpdate: false } }], new THREE.Scene(), new THREE.PerspectiveCamera());
  if (renderer.capabilities.reversedDepthBuffer !== true) { if (S.map) letGo(S.map); S.map = map; }
  let skip = false, turn = 0, forced = true;
  // does the map of the last time still hold everything that the far part of this view may read? The far part is a slice of the view, eight corners
  function covers(cam) {
    if (!old.have || forced || sun.position.distanceToSquared(old.dir) > 1e-10) return false; const [from, to] = [S._cascadeData[1].x, S._cascadeData[1].y];
    for (const x of [-1, 1]) for (const y of [-1, 1]) { V.set(x, y, 0.5).applyMatrix4(cam.projectionMatrixInverse); V.divideScalar(-V.z);
      for (const d of [from, to]) { const c = V.clone().multiplyScalar(d).applyMatrix4(cam.matrixWorld).applyMatrix4(old.cam.matrixWorldInverse), r = old.cam.right * 0.9995; if (Math.abs(c.x) > r || Math.abs(c.y) > r || -c.z < old.cam.near || -c.z > old.cam.far) return false; } }
    return true;
  }
  S.updateMatrices = function (light, cam) {
    update.call(this, light, cam); const c = this._cameras[1];
    // a little wider, and set on its own grid of points again (or its shadows would shimmer as the camera moves)
    c.left *= ROOM; c.right *= ROOM; c.top *= ROOM; c.bottom *= ROOM; c.far += 12; const inset = this._viewports[1], tx = 2 * c.right / (this.mapSize.x * inset.z), ty = 2 * c.top / (this.mapSize.y * inset.w);
    c.position.applyQuaternion(Q.copy(c.quaternion).invert()); c.position.x = Math.round(c.position.x / tx) * tx; c.position.y = Math.round(c.position.y / ty) * ty; c.position.applyQuaternion(c.quaternion);
    c.updateProjectionMatrix(); c.updateMatrixWorld(); this._updateMatrix(c, this._matrices[1], this._frustums[1], inset);
    if (skip) skip = covers(cam);
    if (skip) { c.copy(old.cam, false); c.projectionMatrixInverse.copy(old.cam.projectionMatrixInverse); this._matrices[1].copy(old.mat); this._frustums[1].copy(old.fr); this._viewports[1].copy(old.view); }
    else { old.cam.copy(c, false); old.mat.copy(this._matrices[1]); old.fr.copy(this._frustums[1]); old.view.copy(this._viewports[1]); old.dir.copy(sun.position); old.have = true; }
  };
  const count = S.getViewportCount.bind(S), draw = renderer.shadowMap.render; let inside = false;
  S.getViewportCount = () => (inside && skip ? 1 : count());
  renderer.shadowMap.render = function (lights, scene, cam) {
    if (!this.enabled || (this.autoUpdate === false && this.needsUpdate === false) || !lights.length) return draw.call(this, lights, scene, cam);
    skip = st.on && S.map === map && turn++ % 2 === 1; if (skip && S._cascadeData[1].y === 0) skip = false; inside = true; map.scissorTest = false;
    // the clearing must leave the far half alone, and it comes before anything is known of this view: so look first
    if (skip) { S.updateMatrices(sun, cam); if (skip) { map.scissor.set(0, 0, size, size); map.scissorTest = true; } }
    try { return draw.call(this, lights, scene, cam); } finally { inside = false; map.scissorTest = false; if (skip) st.kept++; else st.drawn++; skip = false; forced = false; }
  };
  return { st, again() { forced = true; },
    // another picture quality: a finer or coarser map in the old one's place
    resize(to) { if (to === size) return; size = to; S.mapSize.set(to, to); const mine = S.map === map, was = map; map = mapOf(); if (mine) S.map = map; letGo(was); old.have = false; forced = true; } };
}
