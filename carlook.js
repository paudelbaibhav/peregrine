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

export const LOOK = { lowAO: 0.6, patch: 0.68, spot: 0.88, sag: 0.016, bulge: 0.35, dirt: 0.9, wetDark: 0.3, wetGloss: 0.65, glow: 9 };

function patchTexture(W = 128, H = 256, wheel = { x: 1.336, z: 0.78 }, size = { x: 5.0, z: 2.3 }) {
  // the car seen from below: long axis down the texture. Dark core under the floor, soft falloff past the sills,
  // a darker oval under each tyre (the contact)
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), img = g.createImageData(W, H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = ((j + 0.5) / H - 0.5) * size.x, z = ((i + 0.5) / W - 0.5) * size.z;     // metres, car frame
    const bx = Math.max(0, Math.abs(x) - 1.75), bz = Math.max(0, Math.abs(z) - 0.62);
    const floor = Math.exp(-((bx / 0.45) ** 2) - ((bz / 0.22) ** 2));
    let spot = 0;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const dx = (x - sx * wheel.x) / 0.2, dz = (z - sz * wheel.z) / 0.15;
      spot = Math.max(spot, Math.exp(-(dx * dx + dz * dz)));
    }
    const dark = Math.min(1, floor * LOOK.patch + spot * LOOK.spot);
    const v = Math.round(255 * (1 - dark)), k = (j * W + i) * 4;
    img.data[k] = img.data[k + 1] = img.data[k + 2] = v; img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace;
  return t;
}

const NOISE = /* glsl */`
float clHash( vec3 p ) { return fract( sin( dot( p, vec3( 12.9898, 78.233, 37.719 ) ) ) * 43758.5453 ); }
float clNoise( vec3 p ) {
  vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( clHash( i ), clHash( i + vec3( 1, 0, 0 ) ), f.x ), mix( clHash( i + vec3( 0, 1, 0 ) ), clHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
              mix( mix( clHash( i + vec3( 0, 0, 1 ) ), clHash( i + vec3( 1, 0, 1 ) ), f.x ), mix( clHash( i + vec3( 0, 1, 1 ) ), clHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}`;

export function createCarLook() {
  const U = {   // shared by every car material
    uCarInv: { value: new THREE.Matrix4() },
    uDirt: { value: new THREE.Vector4(0, 0, 0, 0) },        // low, arch, rear, wet
    uDirtCol: { value: new THREE.Color(0.58, 0.5, 0.4) },
    uDrops: { value: new THREE.Vector2(0, 0) },              // water drops left on the paint: low panels, upper body
  };
  const discs = [];
  let patch = null;
  function patchMaterial(m, kind, extra = {}) {
    const before = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      (before && before !== THREE.Material.prototype.onBeforeCompile ? before : THREE.Material.prototype.onBeforeCompile).call(m, sh, r);
      Object.assign(sh.uniforms, U, extra);
      sh.vertexShader = 'uniform mat4 uCarInv;\nvarying vec3 vCarP;\n' + (kind === 'tyre' ? 'uniform vec3 uWheelC; uniform float uWheelR, uSag, uBulge;\n' : '') + sh.vertexShader;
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
      sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + flat)
        .replace('#include <project_vertex>', '#include <project_vertex>\n vCarP = ( uCarInv * modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
      sh.fragmentShader = 'uniform vec4 uDirt; uniform vec3 uDirtCol; uniform vec2 uDrops;\nvarying vec3 vCarP;\n' + (kind === 'disc' ? 'uniform float uGlow;\n' : '') + NOISE + '\n' + sh.fragmentShader;
      const dirt = kind === 'disc' ? '' : `
        ${kind === 'body' ? `diffuseColor.rgb *= mix( ${LOOK.lowAO.toFixed(2)}, 1.0, smoothstep( 0.14, 0.5, vCarP.y ) );   // less sky reaches the low panels (the baked grey gradient car artists add)` : ''}
        {
          float low = 1.0 - smoothstep( 0.22, ${kind === 'tyre' || kind === 'rim' ? '0.9' : '0.78'}, vCarP.y );
          float arch = 0.0;
          for ( int i = 0; i < 4; i ++ ) {
            vec3 w = vec3( i < 2 ? 1.336 : - 1.336, 0.33, ( i == 0 || i == 2 ) ? 0.78 : - 0.78 );
            arch = max( arch, 1.0 - smoothstep( 0.32, 0.75, length( vCarP.xy - w.xy ) ) );
          }
          float rear = smoothstep( - 1.5, - 2.35, vCarP.x ) * ( 1.0 - smoothstep( 0.4, 1.1, vCarP.y ) );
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
            vec3 q = vCarP * 55.0, cell = floor( q ), f = fract( q );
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
        `#include <roughnessmap_fragment>\n roughnessFactor = mix( roughnessFactor, 0.95, vDirtD ); roughnessFactor *= 1.0 - ${LOOK.wetGloss.toFixed(2)} * vWetW; roughnessFactor = mix( roughnessFactor, 0.03, step( 0.01, vDropD ) );`);
      if (kind === 'disc') sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>\n totalEmissiveRadiance += mix( vec3( 1.0, 0.05, 0.0 ), vec3( 1.0, 0.32, 0.04 ), uGlow ) * uGlow * uGlow * ${LOOK.glow.toFixed(1)};`);
    };
    m.customProgramCacheKey = () => 'carlook-' + kind;
    m.needsUpdate = true;
  }
  // model: the car (main.js); faces +X, wheel bottoms at y = 0
  function attach(model) {
    const done = new Map();
    model.traverse((o) => {
      if (!o.isMesh) return;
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
      } else if (/Paint|BlackPlastic|Liner|Rim|GlossBlack|Plate/.test(name)) {
        if (!done.has(o.material)) { patchMaterial(o.material, /Rim/.test(name) ? 'rim' : 'body'); done.set(o.material, true); }
      }
    });
    // the patch under the car, lying on the road with the car (it tilts with the ground like the model's root)
    const geo = new THREE.PlaneGeometry(2.3, 5.0); geo.rotateX(-Math.PI / 2); geo.rotateY(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ map: patchTexture(), transparent: true, depthWrite: false, toneMapped: false, fog: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    patch = new THREE.Mesh(geo, mat);
    patch.name = 'fx-ground-patch'; patch.position.y = 0.012; patch.renderOrder = -2;
    model.add(patch);
    return patch;
  }
  // body: carfx body state; disc: carfx disc temperatures; model: to read its world matrix; air: height of the car above the road (m)
  function update(model, body, discT, air = 0) {
    if (!model) return;
    model.updateMatrixWorld();
    U.uCarInv.value.copy(model.matrixWorld).invert();
    U.uDirt.value.set(body.dirtLow, body.dirtArch, body.dirtRear, body.wet);
    U.uDirtCol.value.setRGB(body.dirtCol[0], body.dirtCol[1], body.dirtCol[2]);
    U.uDrops.value.set(body.dropsLow || 0, body.dropsHigh || 0);
    for (let i = 0; i < 4; i++) if (discs[i]) discs[i].value = glowOf(discT[i]);
    if (patch) patch.visible = air < 0.5;
  }
  return { attach, update, discs, patchMesh: () => patch };
}
