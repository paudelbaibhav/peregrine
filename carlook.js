// What the car's own look does with the effects (game-map/vfx/PLAN.md section 2 and items 8-10):
//   grounding  a dark patch under the car where the sky light can't reach, darker under each tyre (games fake this
//              with a baked patch: "how 99% of games do shadows under cars"; ACC draws a contact shadow under every car),
//              the lowest body panels a little darker (less sky reaches them), and each tyre's bottom flattened where it
//              meets the road with a slight sidewall bulge, as a loaded tyre sits (exaggerated a little to read).
//   dirt       dust builds up low on the body, round the arches and at the back, broken up by a noise pattern; on
//              gravel and off the road, washed by the river (carfx.js keeps the amounts).
//   wet        after the river the lower body is darker and glossier, drying over a minute or two.
//   brakes     each disc glows dull red above about 500 C, brighter towards 800 C (iron's glow colours).
// Only looks; nothing here touches the physics.
import * as THREE from 'three';
import { glowOf } from './carfx.js';
import { SCREEN, dropShape, DROPS } from './waterdrops.js';
import { CAR, onCar } from './car.js';
import { tonesOf } from './paint.js';
import { damageU, DAMAGE_VERT, DAMAGE_PARS, DAMAGE_COLOUR, DAMAGE_ROUGH, DAMAGE_METAL, DAMAGE_COAT, CRACK_PARS, CRACK_COLOUR, CRACK_ROUGH, CRACK_NORMAL } from './damagelook.js';     // scraped, folded and cracked (damageview.js)

let W, REAR, PATCH; onCar(() => { W = CAR.look.wheel; REAR = CAR.look.rear; PATCH = CAR.look.patch; });     // the car's own measures (its file in cars/)

export const LOOK = { lowAO: 0.6, patch: 0.68, spot: 0.88, sag: 0.016, bulge: 0.35, dirt: 0.9, wetDark: 0.3, wetGloss: 0.65, glow: 9,
  flake: [0.0005, 0.0035, 850, 0.30] };   // seen fully / not at all (metres a pixel), flakes a metre, tilt

function patchTexture(NW = 128, H = 256, wheel = CAR.look.wheel, size = PATCH, inner = PATCH.inner || [PATCH.x / 2 - 0.75, PATCH.z / 2 - 0.53]) {
  // the car seen from below: long axis down the texture. Dark core under the floor, soft falloff past the sills,
  // a darker oval under each tyre (the contact)
  const c = document.createElement('canvas'); c.width = NW; c.height = H;
  const g = c.getContext('2d'), img = g.createImageData(NW, H);
  for (let j = 0; j < H; j++) for (let i = 0; i < NW; i++) {
    const x = ((j + 0.5) / H - 0.5) * size.x, z = ((i + 0.5) / NW - 0.5) * size.z;     // metres, car frame
    const bx = Math.max(0, Math.abs(x) - inner[0]), bz = Math.max(0, Math.abs(z) - inner[1]);
    const floor = Math.exp(-((bx / 0.45) ** 2) - ((bz / 0.22) ** 2));
    let spot = 0;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const dx = (x - sx * wheel.x) / 0.2, dz = (z - sz * wheel.z) / 0.15;
      spot = Math.max(spot, Math.exp(-(dx * dx + dz * dz)));
    }
    const dark = Math.min(1, floor * LOOK.patch + spot * LOOK.spot);
    const v = Math.round(255 * (1 - dark)), k = (j * NW + i) * 4;
    img.data[k] = img.data[k + 1] = img.data[k + 2] = v; img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace;
  return t;
}

// what the weather reaches, and the cabin's cloth and leather, which share the shader but stay dry and clean
const OUTSIDE = /Paint|BlackPlastic|Liner|Rim|GlossBlack|Plate|Kit/, INSIDE = /Leather|CabinPlastic|Suede|Headliner|Carpet/;

const NOISE = /* glsl */`
float clHash( vec3 p ) { return fract( sin( dot( p, vec3( 12.9898, 78.233, 37.719 ) ) ) * 43758.5453 ); }
float clNoise( vec3 p ) {
  vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( clHash( i ), clHash( i + vec3( 1, 0, 0 ) ), f.x ), mix( clHash( i + vec3( 0, 1, 0 ) ), clHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
              mix( mix( clHash( i + vec3( 0, 0, 1 ) ), clHash( i + vec3( 1, 0, 1 ) ), f.x ), mix( clHash( i + vec3( 0, 1, 1 ) ), clHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}`;

// parked: only to be looked at (the garage's guest): no rain on its windscreen
export function createCarLook({ parked = false } = {}) {
  const U = {   // shared by every car material
    uCarInv: { value: new THREE.Matrix4() },
    uBodyInv: { value: new THREE.Matrix4() },                 // (the dirt stays on its panel when the body leans on its springs)
    uDirt: { value: new THREE.Vector4(0, 0, 0, 0) },        // low, arch, rear, wet
    uDirtCol: { value: new THREE.Color(0.58, 0.5, 0.4) },
    uDrops: { value: new THREE.Vector2(0, 0) },              // water drops left on the paint: low panels, upper body
    uOutside: { value: 1 },                                  // 0 for the cabin: the same shader without the weather
    uWheelAt: { value: new THREE.Vector3(W.x, W.r, W.z) }, uRearAt: { value: new THREE.Vector2(...REAR) },      // this car's wheels (along, up, across), and where its tail begins
    uDropShift: { value: new THREE.Vector2(0, 0) },          // how far the beads have been blown back (m): low, upper
  };
  const discs = [];
  let patch = null, bodyNode = null;
  // look: 'paint' is a body panel with flakes in it; for the dirt, the wet and the drops it is a body like the others
  function patchMaterial(m, look, extra = {}) {
    const kind = look === 'paint' ? 'body' : look;
    const before = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      (before && before !== THREE.Material.prototype.onBeforeCompile ? before : THREE.Material.prototype.onBeforeCompile).call(m, sh, r);
      Object.assign(sh.uniforms, U, extra);
      sh.vertexShader = 'uniform mat4 uCarInv, uBodyInv;\nvarying vec3 vCarP;\n' + (kind === 'tyre' ? 'uniform vec3 uWheelC; uniform float uWheelR, uSag, uBulge;\n' : '') + sh.vertexShader;
      let flat = '';
      if (kind === 'tyre') flat = `
        {   // flatten the bottom where the tyre meets the road, bulge the sidewall a little (world space)
          vec4 wp = modelMatrix * vec4( transformed, 1.0 );
          vec3 wc = ( modelMatrix * vec4( uWheelC, 1.0 ) ).xyz;
          float floorY = wc.y - ( uWheelR - uSag );
          if ( wp.y < floorY ) {
            float push = floorY - wp.y;
            vec3 axle = normalize( ( modelMatrix * vec4( 0.0, 0.0, 1.0, 0.0 ) ).xyz );
            float side = dot( wp.xyz - wc, axle );
            wp.y = floorY;
            wp.xyz += axle * sign( side ) * push * uBulge;
            transformed = ( inverse( modelMatrix ) * wp ).xyz;
          }
        }`;
      if (kind === 'body') sh.vertexShader = DAMAGE_VERT.pars + sh.vertexShader;
      sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + flat)
        .replace('#include <project_vertex>', '#include <project_vertex>' + (kind === 'body' ? DAMAGE_VERT.main : '') + '\n vCarP = ( ' + (kind === 'body' ? 'uBodyInv' : 'uCarInv') + ' * modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
      sh.fragmentShader = 'uniform vec4 uDirt; uniform float uOutside; uniform vec3 uDirtCol; uniform vec2 uDrops, uDropShift; uniform vec3 uWheelAt; uniform vec2 uRearAt;\nvarying vec3 vCarP;\n' + (kind === 'disc' ? 'uniform float uGlow;\n' : '') + (kind === 'body' ? DAMAGE_PARS : '') + (look === 'paint' ? 'uniform vec3 uFacing, uEdge;\n' : '') + NOISE + '\n' + sh.fragmentShader;
      const dirt = kind === 'disc' ? '' : (kind === 'body' ? DAMAGE_COLOUR : '') + `
        ${kind === 'body' ? `diffuseColor.rgb *= mix( ${LOOK.lowAO.toFixed(2)}, 1.0, smoothstep( 0.14, 0.5, vCarP.y ) );   // less sky reaches the low panels (the baked grey gradient car artists add)` : ''}
        if ( uOutside > 0.5 ) {
          float low = 1.0 - smoothstep( 0.22, ${kind === 'tyre' ? '0.9' : '0.78'}, vCarP.y );
          float arch = 0.0;
          for ( int i = 0; i < 4; i ++ ) {
            vec3 w = vec3( i < 2 ? uWheelAt.x : - uWheelAt.x, uWheelAt.y, ( i == 0 || i == 2 ) ? uWheelAt.z : - uWheelAt.z );
            arch = max( arch, 1.0 - smoothstep( 0.32, 0.75, length( vCarP.xy - w.xy ) ) );
          }
          float rear = smoothstep( - uRearAt.x, - uRearAt.y, vCarP.x ) * ( 1.0 - smoothstep( 0.4, 1.1, vCarP.y ) );
          float n = clNoise( vCarP * 7.0 ) * 0.6 + clNoise( vCarP * 23.0 ) * 0.4;
          float d = clamp( low * uDirt.x + arch * uDirt.y + rear * uDirt.z, 0.0, 1.0 );
          d = smoothstep( 0.0, 1.0, d * ( 0.55 + 0.9 * n ) ) * ${LOOK.dirt.toFixed(2)};
          diffuseColor.rgb = mix( diffuseColor.rgb, uDirtCol, d );
          float wet = uDirt.w * ( 1.0 - smoothstep( 0.35, 1.0, vCarP.y ) ) * ( 1.0 - d );
          diffuseColor.rgb *= 1.0 - ${LOOK.wetDark.toFixed(2)} * wet;
          vDirtD = d; vWetW = wet;
          // water drops beading on the paint: one drop per little cell (car space, so they stay put on the panels), each
          // with its own size and its own moment to dry, so they vanish one by one as the amount falls
          float dropAmt = ${kind === 'body' ? 'uDrops.x * ( 1.0 - smoothstep( 0.45, 1.0, vCarP.y ) ) + uDrops.y * ( 1.0 - smoothstep( 1.1, 1.45, vCarP.y ) )' : '0.0'};
          if ( dropAmt > 0.001 ) {
            float lowW = 1.0 - smoothstep( 0.45, 1.0, vCarP.y );   // beads blown back by the air slide along the panel
            vec3 q = ( vCarP + vec3( mix( uDropShift.y, uDropShift.x, lowW ), 0.0, 0.0 ) ) * 55.0, cell = floor( q ), f = fract( q );
            vec3 c = vec3( clHash( cell ), clHash( cell + 17.3 ), clHash( cell + 41.9 ) );
            float r = 0.12 + 0.3 * clHash( cell + 7.7 );
            float dd = length( f - ( 0.25 + 0.5 * c ) ) / r;
            float on = step( clHash( cell + 3.1 ), dropAmt ) * ( 1.0 - smoothstep( 0.75, 1.0, dd ) );
            vDropD = on * ( 1.0 - dd * dd );
            diffuseColor.rgb *= 1.0 - 0.18 * on;                     // a drop darkens the paint under it a touch
          }
        }`;
      sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'float vDirtD = 0.0, vWetW = 0.0, vDropD = 0.0;\nvoid main() {')
        .replace('#include <map_fragment>', '#include <map_fragment>' + dirt);
      if (kind !== 'disc') sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>${kind === 'body' ? DAMAGE_ROUGH : ''}\n roughnessFactor = mix( roughnessFactor, 0.95, vDirtD ); roughnessFactor *= 1.0 - ${LOOK.wetGloss.toFixed(2)} * vWetW; roughnessFactor = mix( roughnessFactor, 0.03, step( 0.01, vDropD ) );`);
      if (kind === 'body') sh.fragmentShader = sh.fragmentShader.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>' + DAMAGE_METAL).replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>' + DAMAGE_COAT);
      if (kind === 'disc') sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>\n totalEmissiveRadiance += mix( vec3( 1.0, 0.05, 0.0 ), vec3( 1.0, 0.32, 0.04 ), uGlow ) * uGlow * uGlow * ${LOOK.glow.toFixed(1)};`);
      // metallic paint: tiny flakes under the clear coat, each tilted its own way, so close up the colour sparkles and far off it is
      // smooth; and the colour deepens where the panel turns away from the eye (by how much: paint.js tonesOf). The clear coat above keeps its own smooth shine.
      if (look === 'paint') sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          float seen = 1.0 - smoothstep( ${LOOK.flake[0]}, ${LOOK.flake[1]}, length( fwidth( vCarP ) ) );
          if ( seen > 0.0 ) { vec3 c = floor( vCarP * ${LOOK.flake[2].toFixed(1)} ); normal = normalize( normal + ( vec3( clHash( c ), clHash( c + 19.7 ), clHash( c + 47.1 ) ) - 0.5 ) * ${LOOK.flake[3].toFixed(2)} * seen * ( 1.0 - vDirtD ) ); }
          float turned = 1.0 - clamp( dot( nonPerturbedNormal, normalize( vViewPosition ) ), 0.0, 1.0 );
          diffuseColor.rgb *= mix( vec3( 1.0 ), mix( uFacing, uEdge, turned * turned ), 1.0 - vDirtD );
        }`);
    };
    m.customProgramCacheKey = () => 'carlook-' + look;
    m.needsUpdate = true;
  }
  const plain = (m) => m.isMeshStandardMaterial && !m.isMeshPhysicalMaterial && !m.map && !m.normalMap && !m.roughnessMap && !m.metalnessMap && !m.emissiveMap && !m.aoMap && !m.alphaMap && !(m.alphaTest > 0);
  // the car's glass: as it is, with a web of cracks in the windscreen when something hit it (damagelook.js)
  function patchGlass(m) {
    const before = m.onBeforeCompile, own = { uCracked: { value: m.userData.cracks ? 1 : 0 } };
    m.onBeforeCompile = (sh, r) => {
      (before && before !== THREE.Material.prototype.onBeforeCompile ? before : THREE.Material.prototype.onBeforeCompile).call(m, sh, r); Object.assign(sh.uniforms, damageU, own, { uBodyInv: U.uBodyInv });
      sh.vertexShader = 'uniform mat4 uBodyInv; varying vec3 vCarP; attribute vec4 aDamage; varying float vGlassIn;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vGlassIn = aDamage.z; vCarP = ( uBodyInv * modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
      sh.fragmentShader = CRACK_PARS + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>' + CRACK_COLOUR).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>' + CRACK_ROUGH).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + CRACK_NORMAL);
    };
    m.customProgramCacheKey = () => 'carlook-glass'; m.needsUpdate = true;
  }
  // ---- drops on the windscreen (waterdrops.js moves them; here they are drawn). The drop physics works on the glass
  // as a flat strip (s up the glass from its base, u across); the real glass is curved, so a grid of points on it is
  // found once by casting rays at the windscreen mesh, and each drop sits on the glass at its (s, u).
  let screenFx = null;
  function buildScreen(glass) {
    const geo = glass.geometry; geo.computeBoundingBox();
    const tmp = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    const base = new THREE.Vector3(...SCREEN.base), top = new THREE.Vector3(...SCREEN.top);
    const t = top.clone().sub(base).normalize(), n = new THREE.Vector3(t.y, -t.x, 0);   // out of the glass: forward and up
    const NS = 12, NU = 13, pts = [], nrm = [], ray = new THREE.Raycaster();
    for (let i = 0; i <= NS; i++) for (let j = 0; j <= NU; j++) {
      const s = i / NS * SCREEN.length, u = (j / NU * 2 - 1) * 0.6;
      const o = base.clone().addScaledVector(t, s).add(new THREE.Vector3(0, 0, u)).addScaledVector(n, 0.4);
      ray.set(o, n.clone().negate()); ray.far = 0.8;
      const hit = ray.intersectObject(tmp, false)[0];
      if (hit) { pts.push(hit.point.clone()); nrm.push(hit.face.normal.clone().multiplyScalar(hit.face.normal.dot(n) < 0 ? -1 : 1)); }
      else { pts.push(null); nrm.push(null); }
    }
    // rays that missed (past the glass's edges): borrow the nearest hit in the same row (then the nearest row), keeping
    // their own place across
    const at = (i, j) => i * (NU + 1) + j;
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i <= NS; i++) for (let j = 0; j <= NU; j++) {
      if (pts[at(i, j)]) continue;
      let best = -1, bd = 1e9;
      for (let jj = 0; jj <= NU; jj++) if (pts[at(i, jj)] && Math.abs(jj - j) < bd) { bd = Math.abs(jj - j); best = at(i, jj); }
      if (best < 0 && pass === 1) for (let ii = 0; ii <= NS; ii++) if (pts[at(ii, j)] && Math.abs(ii - i) < bd) { bd = Math.abs(ii - i); best = at(ii, j); }
      if (best >= 0) { const q = pts[best].clone(); q.z = (j / NU * 2 - 1) * 0.6; if (pass === 1) q.addScaledVector(t, (i - Math.floor(best / (NU + 1))) * SCREEN.length / NS); pts[at(i, j)] = q; nrm[at(i, j)] = nrm[best].clone(); }
    }
    for (let k = 0; k < pts.length; k++) if (!pts[k]) { pts[k] = base.clone(); nrm[k] = n.clone(); }
    const qg = new THREE.PlaneGeometry(1, 1);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
      uniforms: { uSun: { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() } },
      vertexShader: /* glsl */`
        varying vec2 vUv; varying vec3 vN; varying vec3 vView;
        void main() {
          vUv = uv * 2.0 - 1.0;
          vec4 wp = modelMatrix * instanceMatrix * vec4( position, 1.0 );
          vN = normalize( mat3( modelMatrix ) * mat3( instanceMatrix ) * vec3( 0.0, 0.0, 1.0 ) );
          vView = normalize( cameraPosition - wp.xyz );
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uSun; varying vec2 vUv; varying vec3 vN; varying vec3 vView;
        void main() {
          float r = length( vUv );
          if ( r > 1.0 ) discard;
          // a water lens: the dome's normal, a bright sun glint, a dark rim where the drop bends the view the most,
          // a lighter centre (the sky seen through it, upside down)
          vec3 side = normalize( cross( vN, vec3( 0.0, 1.0, 0.0 ) ) + 1e-4 ), up = cross( side, vN );
          vec3 dn = normalize( vN * sqrt( max( 0.0, 1.0 - r * r ) ) + ( side * vUv.x + up * vUv.y ) * 0.9 );
          float glint = pow( max( 0.0, dot( reflect( - vView, dn ), uSun ) ), 60.0 );
          float rim = smoothstep( 0.55, 0.95, r );
          float fres = pow( 1.0 - abs( dot( dn, vView ) ), 3.0 );
          vec3 col = mix( vec3( 0.75, 0.8, 0.85 ), vec3( 0.04 ), rim ) + glint * 6.0 + fres * 0.4;
          float a = ( 0.22 + 0.55 * rim + glint ) * ( 1.0 - smoothstep( 0.9, 1.0, r ) );
          gl_FragColor = vec4( col, clamp( a, 0.0, 1.0 ) );
        }`,
    });
    const mesh = new THREE.InstancedMesh(qg, mat, SCREEN.maxDrops);
    mesh.name = 'fx-screen-drops'; mesh.frustumCulled = false; mesh.renderOrder = 10; mesh.count = 0;
    mesh.layers.mask = glass.layers.mask;
    glass.add(mesh);
    screenFx = { mesh, pts, nrm, NS, NU };
  }
  const _p = new THREE.Vector3(), _n = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _sc = new THREE.Vector3(), _z = new THREE.Vector3(0, 0, 1);
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _xs = new THREE.Vector3(), _ys = new THREE.Vector3(), _rot = new THREE.Matrix4();
  function drawScreen(screen) {
    const { mesh, pts, nrm, NS, NU } = screenFx;
    let k = 0;
    for (const d of screen.drops) {
      if (k >= SCREEN.maxDrops) break;
      const fs = Math.max(0, Math.min(NS - 1e-4, d.s / SCREEN.length * NS)), fu = Math.max(0, Math.min(NU - 1e-4, (d.u / 0.6 + 1) / 2 * NU));
      const i = Math.floor(fs), j = Math.floor(fu), ts = fs - i, tu = fu - j, at = (a, b) => a * (NU + 1) + b;
      _a.copy(pts[at(i, j)]).lerp(pts[at(i, j + 1)], tu); _b.copy(pts[at(i + 1, j)]).lerp(pts[at(i + 1, j + 1)], tu); _p.copy(_a).lerp(_b, ts);
      _c.copy(nrm[at(i, j)]).lerp(nrm[at(i, j + 1)], tu); _d.copy(nrm[at(i + 1, j)]).lerp(nrm[at(i + 1, j + 1)], tu); _n.copy(_c).lerp(_d, ts).normalize();
      _p.addScaledVector(_n, 0.002);
      const sh = dropShape(d.vol, DROPS.glass), w = 2 * sh.a, sp = Math.hypot(d.vs, d.vu);
      // the drop's own frame on the glass: y up the glass, z out of it; a moving drop stretches along its path
      _ys.copy(pts[at(i + 1, j)]).sub(pts[at(i, j)]); _ys.addScaledVector(_n, -_ys.dot(_n)).normalize();
      _xs.crossVectors(_ys, _n);
      const ang = sp > 0.01 ? Math.atan2(d.vu, d.vs) : 0, ca = Math.cos(ang), sa = Math.sin(ang);
      _a.copy(_ys).multiplyScalar(ca).addScaledVector(_xs, -sa);     // along the path
      _b.crossVectors(_a, _n);
      _rot.makeBasis(_b, _a, _n); _q.setFromRotationMatrix(_rot);
      _sc.set(w, w * (1 + Math.min(2.5, sp * 6)), 1);
      _m.compose(_p, _q, _sc);
      mesh.setMatrixAt(k++, _m);
    }
    mesh.count = k; mesh.instanceMatrix.needsUpdate = true;
  }
  // model: the car (main.js); faces +X, wheel bottoms at y = 0
  function attach(model) {
    const done = new Map(); bodyNode = model.getObjectByName('Car_Body') || model;
    model.traverse((o) => {
      if (!o.isMesh) return;
      if (o.name === 'Sabre_Glass_Windscreen' && !screenFx && !parked) buildScreen(o);
      const mats = [].concat(o.material), name = (mats[0] && mats[0].name) || '';
      let wheel = -1;
      for (let p = o; p; p = p.parent) { const m = /^Wheel_(FL|FR|RL|RR)$/.exec(p.name); if (m) { wheel = ['FL', 'FR', 'RL', 'RR'].indexOf(m[1]); break; } }
      if (/Tyre/.test(name)) {         // each tyre its own material: its own centre for the flattening
        o.geometry.computeBoundingBox();
        const bb = o.geometry.boundingBox, cen = bb.getCenter(new THREE.Vector3()), size = bb.getSize(new THREE.Vector3());
        const m = o.material.clone();
        patchMaterial(m, 'tyre', { uWheelC: { value: cen }, uWheelR: { value: Math.max(size.x, size.y, size.z) / 2 }, uSag: { value: LOOK.sag }, uBulge: { value: LOOK.bulge } });
        o.material = m;
      } else if (/Disc/.test(name) && wheel >= 0) {
        const m = o.material.clone(), g = { value: 0 };
        patchMaterial(m, 'disc', { uGlow: g });
        o.material = m; discs[wheel] = g;
      } else if (OUTSIDE.test(name) || INSIDE.test(name)) {
        if (!done.has(o.material)) { patchMaterial(o.material, /Paint/.test(name) ? 'paint' : 'body', INSIDE.test(name) ? { uOutside: { value: 0 } } : /Paint/.test(name) ? tonesOf(o.material) : {}); done.set(o.material, true); }
      } else if (/_Glass$/.test(name) || plain(o.material)) { if (!done.has(o.material)) { patchGlass(o.material); done.set(o.material, true); }      // (the lamps' lenses, mirrors and small bits share the glass' shader, as they always did: one for all)
      }
    });
    // the patch under the car, lying on the road with the car (it tilts with the ground like the model's root)
    const geo = new THREE.PlaneGeometry(PATCH.z, PATCH.x); geo.rotateX(-Math.PI / 2); geo.rotateY(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ map: patchTexture(), transparent: true, depthWrite: false, toneMapped: false, fog: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    patch = new THREE.Mesh(geo, mat);
    patch.name = 'fx-ground-patch'; patch.position.y = 0.012; patch.renderOrder = -2;
    model.add(patch);
    return patch;
  }
  // body: carfx body state; disc: carfx disc temperatures; model: to read its world matrix; air: height of the car above the road (m)
  function update(model, body, discT, air = 0, screen = null) {
    if (!model) return;
    model.updateMatrixWorld();
    U.uCarInv.value.copy(model.matrixWorld).invert(); U.uBodyInv.value.copy((bodyNode || model).matrixWorld).invert();
    U.uDirt.value.set(body.dirtLow, body.dirtArch, body.dirtRear, body.wet);
    U.uDirtCol.value.setRGB(body.dirtCol[0], body.dirtCol[1], body.dirtCol[2]);
    U.uDrops.value.set(body.dropsLow || 0, body.dropsHigh || 0);
    U.uDropShift.value.set(body.shiftLow || 0, body.shiftHigh || 0);
    if (screen && screenFx) drawScreen(screen);
    for (let i = 0; i < 4; i++) if (discs[i]) discs[i].value = glowOf(discT[i]);
    if (patch) patch.visible = air < 0.5;
  }
  return { attach, update, discs, patchMesh: () => patch };
}
