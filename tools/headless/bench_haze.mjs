// the haze's short formula against a full march through the same air (sky.js), and the seam at the horizon
import { setup, ROOT } from './env.mjs';
setup({ w: 64, h: 64 });
const THREE = await import(ROOT + '/vendor/three/three.module.js');
const L = await import(ROOT + '/light.js'), S = await import(ROOT + '/sky.js');
const r = new THREE.WebGLRenderer(); const scene = new THREE.Scene(), light = L.createLight(r, scene);
const src = (await import('node:fs')).readFileSync(ROOT + '/sky.js', 'utf8');
const m = await import('data:text/javascript,' + encodeURIComponent(src.replace(/import \* as THREE from 'three';/, `import * as THREE from 'file://${ROOT}/vendor/three/three.module.js';`) + '\nexport { AIR_GLSL, MARCH };'));
const mat = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', depthTest: false,
  uniforms: { ...L.hazeUniforms, tTrans: { value: light.air.tables.trans.texture }, tMulti: { value: light.air.tables.multi.texture }, sunDir: light.air.sunDir, D: { value: new THREE.Vector3() }, dist: { value: 1 }, mode: { value: 0 }, gain: light.air.gain },
  fragmentShader: m.AIR_GLSL() + m.MARCH + m.HAZE_GLSL() + 'uniform vec3 D; uniform float dist, mode, gain; void main(){ vec3 T,L; if(mode<2.){ L=march(1420.,D,dist,128,T)*gain; } else { T=hazeThrough(D,dist); L=hazeLight(D)*(1.-T);} gl_FragColor=vec4(mod(mode,2.)<.5?L:T,1.); }' });
const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); q.frustumCulled = false; const s = new THREE.Scene(); s.add(q); const c = new THREE.PerspectiveCamera(); c.position.set(0, 120, 0); c.updateMatrixWorld();
const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.FloatType }), b = new Float32Array(4);
const run = (mode) => { mat.uniforms.mode.value = mode; r.setRenderTarget(rt); r.render(s, c); r.readRenderTargetPixels(rt, 0, 0, 1, 1, b); return [b[0], b[1], b[2]].map((x) => x.toFixed(3)).join('/'); };
for (const az of [0, 60, 200]) for (const [el, d] of [[1, 3000], [2, 10000], [3, 25000], [4, 66000], [2, 95000], [0.3, 95000]]) { const a = az * Math.PI / 180, e = el * Math.PI / 180;
  mat.uniforms.D.value.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); mat.uniforms.dist.value = d;
  console.log(`az ${az} el ${el} ${d / 1000} km  light: march ${run(0)}  formula ${run(2)}   through: march ${run(1)}  formula ${run(3)}`); }
process.exit(0);
