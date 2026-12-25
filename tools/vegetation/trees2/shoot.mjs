// Photographs the branch ends of sprays.py: colour, with the shade the leaves throw on each other, and which way each bit faces.
// The light that finds its way between leaves has gone through leaves: deep shade is green, not grey.
//   GLENV=<folder with gl> xvfb-run -a node shoot.mjs jobs.json
import { setup, ROOT } from '../../headless/env.mjs'; import fs from 'node:fs';
setup({ query: '', w: 64, h: 64 }); const THREE = await import(ROOT + '/vendor/three/three.module.js'), jobs = JSON.parse(fs.readFileSync(process.argv[2]));
const r = new THREE.WebGLRenderer({ antialias: false }), D = 512, DIRS = +(process.env.DIRS || 40); r.setClearColor(0, 0); r.autoClear = false;
const bin = (f, T) => { const b = fs.readFileSync(f); return new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qs = new THREE.Scene(), qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; qs.add(quad);
const RAW = (o) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, toneMapped: false, ...o });
for (const j of jobs) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(bin(j.f + '.v', Float32Array), 3)); g.setAttribute('col', new THREE.BufferAttribute(bin(j.f + '.c', Float32Array), 3)); g.setIndex(new THREE.BufferAttribute(bin(j.f + '.i', Uint32Array), 1)); g.computeVertexNormals(); g.computeBoundingSphere();
  const top = j.view === 'top', N = j.px, h = j.half, cam = new THREE.OrthographicCamera(-h, h, h, -h, 0.1, 20), at = top ? new THREE.Vector3(j.mid, h * 0.97, 0) : new THREE.Vector3(0, h * 0.97, j.mid), out = top ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
  cam.position.copy(at).addScaledVector(out, 10); cam.up.set(0, 1, 0); cam.lookAt(at); cam.updateMatrixWorld();
  const B = g.boundingSphere, R = B.radius, sun = new THREE.OrthographicCamera(-R, R, R, -R, 0.1, 4 * R), dep = new THREE.WebGLRenderTarget(D, D, { type: THREE.FloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const F = (n) => new THREE.WebGLRenderTarget(n, n, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), one = F(N), sum = F(N), scene = new THREE.Scene(), mesh = new THREE.Mesh(g); mesh.frustumCulled = false; scene.add(mesh);
  const md = RAW({ vertexShader: 'varying float z; void main(){ vec4 p = modelViewMatrix * vec4( position, 1.0 ); z = -p.z; gl_Position = projectionMatrix * p; }', fragmentShader: 'varying float z; void main(){ gl_FragColor = vec4( z, 0.0, 0.0, 1.0 ); }' });
  const U = { d: { value: dep.texture }, V: { value: new THREE.Matrix4() }, P: { value: new THREE.Matrix4() }, L: { value: new THREE.Vector3() } };
  const mv = RAW({ uniforms: U, vertexShader: 'uniform mat4 V, P; varying vec4 q; varying float z; varying vec3 n; void main(){ vec4 w = V * vec4( position, 1.0 ); z = -w.z; q = P * w; n = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: `uniform sampler2D d; uniform vec3 L; varying vec4 q; varying float z; varying vec3 n; void main(){ vec2 u = q.xy * 0.5 + 0.5; float s = 0.0; for ( int a = 0; a < 2; a ++ ) for ( int b = 0; b < 2; b ++ ) { float t = texture2D( d, u + ( vec2( a, b ) - 0.5 ) / ${D}.0 ).r; s += t < 0.01 || z < t + ${(R * 0.012).toFixed(5)} ? 0.25 : 0.0; } gl_FragColor = vec4( s, s * abs( dot( normalize( n ), L ) ), 1.0, 1.0 ); }` });
  const add = RAW({ uniforms: { t: { value: one.texture }, k: { value: 1 } }, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }', fragmentShader: 'uniform sampler2D t; uniform float k; varying vec2 u; void main(){ gl_FragColor = texture2D( t, u ) * k; }' });
  r.setRenderTarget(sum); r.clear(); let W = 0;
  for (let k = 0; k < DIRS; k++) {      // from all over the side the picture is taken from, more from straight above
    const c = Math.sqrt(1 - (k + 0.5) / DIRS), s = Math.sqrt(1 - c * c), a = k * 2.39996, e1 = new THREE.Vector3(0, 1, 0), e2 = new THREE.Vector3().crossVectors(e1, out), l = new THREE.Vector3().addScaledVector(out, c).addScaledVector(e1, s * Math.cos(a)).addScaledVector(e2, s * Math.sin(a));
    sun.position.copy(B.center).addScaledVector(l, 2 * R); sun.up.set(0.13, 0.31, 0.7); sun.lookAt(B.center); sun.updateMatrixWorld(); U.V.value.copy(sun.matrixWorldInverse); U.P.value.copy(sun.projectionMatrix); U.L.value.copy(l);
    mesh.material = md; r.setRenderTarget(dep); r.clear(); r.render(scene, sun); mesh.material = mv; r.setRenderTarget(one); r.clear(); r.render(scene, cam); quad.material = add; r.setRenderTarget(sum); r.render(qs, qc); W++; }
  const mc = RAW({ uniforms: { t: { value: sum.texture }, W: { value: W } }, vertexShader: 'attribute vec3 col; varying vec3 c; void main(){ c = col; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: `uniform sampler2D t; uniform float W; varying vec3 c; void main(){ float o = texelFetch( t, ivec2( gl_FragCoord.xy ), 0 ).r / W; o = smoothstep( 0.02, 0.92, o ); vec3 k = c * mix( vec3( 0.20, 0.27, 0.13 ), vec3( 1.10 ), o ); if ( ! gl_FrontFacing ) k *= vec3( 1.12, 1.08, 1.16 ); gl_FragColor = vec4( pow( clamp( k, 0.0, 1.0 ), vec3( 1.0 / 2.2 ) ), 1.0 ); }` });
  const mn = RAW({ vertexShader: 'varying vec3 n; void main(){ n = normalMatrix * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }', fragmentShader: 'varying vec3 n; void main(){ vec3 m = normalize( n ); if ( m.z < 0.0 ) m = -m; gl_FragColor = vec4( m * 0.5 + 0.5, 1.0 ); }' });
  const pic = new THREE.WebGLRenderTarget(N, N), px = new Uint8Array(N * N * 4); for (const [m, w] of [[mc, 'col'], [mn, 'nrm']]) { mesh.material = m; r.setRenderTarget(pic); r.clear(); r.render(scene, cam); r.readRenderTargetPixels(pic, 0, 0, N, N, px); fs.writeFileSync(`${j.f}_${w}.raw`, px); }
  for (const x of [dep, one, sum, pic, g]) x.dispose(); let a = 0; for (let i = 3; i < px.length; i += 4) a += px[i] > 0; console.log(j.f.split('/').pop(), 'covers', (100 * a / N / N).toFixed(0) + ' %');
}
process.exit(0);
