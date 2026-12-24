// Polish, part 1: lighting. Screen-space ambient occlusion: the small-scale darkening where things meet (the car on
// the road, a wall's foot, under the eaves, between stones) that the height-map light (worldlight.js) is too coarse for.
//
//   1. a depth-only pass of the solid world (leaves, grass, water and the sky left out: they don't block the sky
//      light at this scale, and cut-out cards would need their own shaders),
//   2. AO at half size: McGuire's "Alchemy" estimator (as in SAO), 12 samples on a spiral within RADIUS metres,
//      turned per pixel, normals from the depth itself,
//   3. a depth-aware blur across and down.
// The materials read the result (worldlight.js wlSSAO) and darken only the sky light and reflections with it: a sunlit
// corner stays sunlit, as in real light. That is why it isn't a pass over the finished picture.
import * as THREE from 'three';
import { wlUniforms } from './worldlight.js';
import { sceneSize } from './post.js';

export const AO = {
  radius: 1.1,          // m: how far round a point the AO looks
  intensity: 0.9,       // the estimator's sigma
  bias: 0.02,          // per metre of distance: ignores the slight bumps of a flat surface
  power: 1.25,          // contrast of the result
  fadeFrom: 50, fadeTo: 100,   // m from the camera: AO fades out (the height-map light covers the distance)
};

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
const AO_FRAG = `
uniform sampler2D tDepth; uniform mat4 invProj; uniform vec2 fullTexel; uniform float pxPerM;
uniform float radius, intensity, bias, power, fadeFrom, fadeTo;
varying vec2 vUv;
vec3 viewPos( vec2 uv ) {
  // from the middle of a depth pixel: this pass is half size, so its own pixels sit on the corners between four, and which
  // one was read changed from row to row (a flat road got a wrong slope there: a dark stripe across the bottom of the screen)
  uv = ( floor( uv / fullTexel + 0.01 ) + 0.5 ) * fullTexel;
  float d = texture( tDepth, uv ).r;
  vec4 c = invProj * vec4( uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0 );
  return c.xyz / c.w;
}
float ign( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
void main() {
  float d = texture( tDepth, vUv ).r;
  if ( d >= 1.0 ) { gl_FragColor = vec4( 1.0, 60000.0, 0.0, 1.0 ); return; }
  vec3 P = viewPos( vUv );
  float z = - P.z;
  // normal from the depth: of the two neighbours each way, the nearer in depth (no smearing across edges)
  vec3 px = viewPos( vUv + vec2( fullTexel.x, 0.0 ) ), nx = viewPos( vUv - vec2( fullTexel.x, 0.0 ) );
  vec3 py = viewPos( vUv + vec2( 0.0, fullTexel.y ) ), ny = viewPos( vUv - vec2( 0.0, fullTexel.y ) );
  vec3 dx = abs( px.z - P.z ) < abs( nx.z - P.z ) ? px - P : P - nx;
  vec3 dy = abs( py.z - P.z ) < abs( ny.z - P.z ) ? py - P : P - ny;
  vec3 N = normalize( cross( dx, dy ) );
  float rPx = radius * pxPerM / z;                     // the radius on screen, in pixels of the full image
  float fade = 1.0 - smoothstep( fadeFrom, fadeTo, z );
  if ( rPx < 1.0 || fade <= 0.0 ) { gl_FragColor = vec4( 1.0, z, 0.0, 1.0 ); return; }
  rPx = min( rPx, 90.0 );
  float phi = ign( gl_FragCoord.xy ) * 6.2831853, sum = 0.0;
  for ( int i = 0; i < 12; i ++ ) {
    float a = ( float( i ) + 0.5 ) / 12.0;
    float th = a * 7.0 * 6.2831853 + phi;
    vec2 off = vec2( cos( th ), sin( th ) ) * a * rPx * fullTexel;
    vec2 q = vUv + off;
    if ( q != clamp( q, 0.0, 1.0 ) ) continue;          // off the picture there is no depth to read
    vec3 v = viewPos( q ) - P;
    float vv = dot( v, v );
    if ( vv > radius * radius * 4.0 ) continue;          // far behind or in front: not a neighbour
    sum += max( 0.0, dot( v, N ) - bias * z ) / ( vv + 0.01 );
  }
  float ao = pow( max( 0.0, 1.0 - 2.0 * intensity / 12.0 * sum ), power );
  gl_FragColor = vec4( mix( 1.0, ao, fade ), z, 0.0, 1.0 );
}`;
const BLUR_FRAG = `
uniform sampler2D tAO; uniform vec2 dir; varying vec2 vUv;
void main() {
  vec2 c = texture( tAO, vUv ).rg;
  float sum = c.r, ws = 1.0;
  for ( int i = -3; i <= 3; i ++ ) {
    if ( i == 0 ) continue;
    vec2 s = texture( tAO, vUv + dir * float( i ) ).rg;
    float w = exp( - abs( s.g - c.g ) / ( 0.02 * c.g + 0.03 ) ) * ( 1.0 - abs( float( i ) ) / 4.0 );
    sum += s.r * w; ws += w;
  }
  gl_FragColor = vec4( sum / ws, c.g, 0.0, 1.0 );
}`;

export function createSSAO(renderer) {
  const size = new THREE.Vector2();
  const depthRT = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: true, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) });
  const rt = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, format: THREE.RGFormat, depthBuffer: false,
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const aoRT = rt(), blurRT = rt();
  const aoMat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: AO_FRAG, depthTest: false, depthWrite: false,
    uniforms: { tDepth: { value: depthRT.depthTexture }, invProj: { value: new THREE.Matrix4() }, fullTexel: { value: new THREE.Vector2() },
      pxPerM: { value: 1 }, ...Object.fromEntries(Object.entries(AO).map(([k, v]) => [k, { value: v }])) } });
  const blurMat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: BLUR_FRAG, depthTest: false, depthWrite: false,
    uniforms: { tAO: { value: null }, dir: { value: new THREE.Vector2() } } });
  aoMat.onBeforeCompile = blurMat.onBeforeCompile = () => {};
  aoMat.customProgramCacheKey = () => 'wl-ao'; blurMat.customProgramCacheKey = () => 'wl-blur';
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), aoMat); quad.frustumCulled = false;
  const qScene = new THREE.Scene(); qScene.add(quad);
  const qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
  let skip = [], light = [], shell = null;      // (shell: the car as one shape, engine/carshell.js)
  const shortInv = new THREE.Matrix4();
  const state = { on: true };

  function resize() {
    sceneSize(renderer, size);
    if (depthRT.width === size.x && depthRT.height === size.y) return;
    depthRT.setSize(size.x, size.y);
    const hw = Math.max(1, Math.ceil(size.x / 2)), hh = Math.max(1, Math.ceil(size.y / 2));
    aoRT.setSize(hw, hh); blurRT.setSize(hw, hh);
    wlUniforms.wlScreen.value.set(1 / size.x, 1 / size.y);
    wlUniforms.wlAOTexel.value.set(1 / hw, 1 / hh);
  }

  // before the frame's main render: depth of the solid world, AO, blur
  function render(scene, camera) {
    if (!state.on) { wlUniforms.wlAOOn.value = 0; return; }
    resize();
    const prev = renderer.getRenderTarget(), bg = scene.background, sh = renderer.shadowMap.autoUpdate, tm = renderer.toneMapping;
    const hidden = skip.filter((o) => o.visible); for (const o of hidden) o.visible = false;
    for (const o of light) { const g = o.geometry; o.geometry = o.userData.corner; o.userData.corner = g; }      // (a lighter model for this view, if it has one)
    if (shell) { shell.hide(true); camera.layers.enable(8); }
    scene.overrideMaterial = depthOnly; scene.background = null; renderer.shadowMap.autoUpdate = false;
    // (Dec 22) the AO is gone at fadeTo, so this view ends there: what stands further off was drawn a second time for nothing
    // (only the two numbers that hold the far plane are changed, so the pixels stay where the main picture has them)
    const M = camera.projectionMatrix.elements, m10 = M[10], m14 = M[14], n = camera.near, f = AO.fadeTo + 4;
    M[10] = -(f + n) / (f - n); M[14] = -2 * f * n / (f - n); shortInv.copy(camera.projectionMatrix).invert();
    renderer.setRenderTarget(depthRT); renderer.clear(); renderer.render(scene, camera);
    M[10] = m10; M[14] = m14; if (shell) { shell.hide(false); camera.layers.disable(8); }
    scene.overrideMaterial = null; scene.background = bg; renderer.shadowMap.autoUpdate = sh;
    for (const o of light) { const g = o.geometry; o.geometry = o.userData.corner; o.userData.corner = g; }
    for (const o of hidden) o.visible = true;
    renderer.toneMapping = THREE.NoToneMapping;
    const u = aoMat.uniforms;
    u.invProj.value.copy(shortInv);
    u.fullTexel.value.set(1 / size.x, 1 / size.y);
    u.pxPerM.value = camera.projectionMatrix.elements[5] * 0.5 * size.y;
    for (const k of Object.keys(AO)) u[k].value = AO[k];
    quad.material = aoMat; renderer.setRenderTarget(aoRT); renderer.render(qScene, qCam);
    quad.material = blurMat;
    blurMat.uniforms.tAO.value = aoRT.texture; blurMat.uniforms.dir.value.set(1 / aoRT.width, 0);
    renderer.setRenderTarget(blurRT); renderer.render(qScene, qCam);
    blurMat.uniforms.tAO.value = blurRT.texture; blurMat.uniforms.dir.value.set(0, 1 / aoRT.height);
    renderer.setRenderTarget(aoRT); renderer.render(qScene, qCam);
    renderer.setRenderTarget(prev); renderer.toneMapping = tm;
    wlUniforms.wlAO.value = aoRT.texture; wlUniforms.wlAOOn.value = 1;
  }
  return { render, state, setShell(s) { shell = s; }, get skip() { return skip; }, setSkip(list) { skip = list; }, setLight(list) { light = list; }, addSkip(list) { skip = [...skip, ...list]; }, depthRT, aoRT };
}
