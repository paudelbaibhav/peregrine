// Lit windows, open shops and glowing boards after dark (Dec 29), worked into the houses' own paint: every pane already has a room behind it (nayamesh.js cyRoom), so at night some of them only get their lamp.
// Which ones is each house's own matter and stays so: a window goes out when the evening has gone past its hour, and comes on again before dawn.
import { hazeUniforms } from '../light.js';
import { CLIMATE } from '../sky.js';
import * as THREE from 'three';
const U = { cyNight: { value: new THREE.Vector4(0, 0, 0, 0) } };      // how dark it is outside, the share of windows with a lamp on, the share of shops still open, the share of boards that glow
if (CLIMATE) Object.assign(hazeUniforms, U);
const soft = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// h: the hour; dark: 0 by day, 1 at night
export function lightsAt(h, dark) { const eve = soft(17, 18.6, h) * (1 - soft(20.6, 23.6, h)), dawn = soft(4.2, 5.6, h) * (1 - soft(6.4, 7.4, h)), shops = soft(16.8, 17.6, h) * (1 - soft(19.4, 21.8, h)); return [dark, 0.035 + 0.42 * eve + 0.20 * dawn, 0.02 + 0.86 * shops + 0.10 * dawn, 0.10 + 0.52 * shops]; }
export function setLights(v) { U.cyNight.value.set(...v); }

const END = '      // a band of another colour round each window';
export const LIT = (map) => { if (!CLIMATE) return map; if (!map.includes(END)) throw new Error('windows: the paint of the walls has changed (nayamesh.js)');
  return map.replace(END, `      if ( cyNight.x > 0.01 && A > 0.003 ) {
        float late = cyH( cell * 2.3 + sd * 71.0 + 11.0 ), cool = step( 0.42, cyH( cell * 3.1 + sd * 13.0 ) ); vec3 lamp = mix( vec3( 1.0, 0.70, 0.40 ), vec3( 0.92, 1.0, 1.06 ), cool );
        float on = shop > 0.5 ? step( 0.30, r ) * step( late, cyNight.z ) * 2.3 : step( late, cyNight.y ) * ( curt > 0.5 && curt < 1.5 ? 1.5 : 3.0 );
        if ( on > 0.0 ) { vec3 inside = mix( col * 0.42 / max( 0.42, max( col.r, max( col.g, col.b ) ) ), vec3( 0.12, 0.115, 0.10 ), 0.6 * far_ ); cyGlow += inside * lamp * on * cyNight.x * A * G * ( 1.0 - cyMetal * 0.6 ); }
        else if ( shop > 0.5 ) { cyGlow *= 1.0 - cyNight.x; col = mix( col, col * 0.4, cyNight.x * step( 0.30, r ) ); }
        cyGlow *= mix( 1.0, 0.9, cyNight.x );
      }
${END}`); };
export const LIT_COMMON = CLIMATE ? '\nuniform vec4 cyNight;' : '';

// the shops' boards: some have a tube over or behind them
export function litBoards(m) { if (!CLIMATE) return m; m.onBeforeCompile = (sh) => { THREE.Material.prototype.onBeforeCompile.call(m, sh); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 cyNight;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  if ( cyNight.x > 0.01 ) { vec2 pgB = floor( vMapUv * vec2( 4.0, 16.0 ) ); float pgH = fract( sin( dot( pgB, vec2( 12.99, 78.23 ) ) ) * 437.58 ); if ( pgH < cyNight.w ) totalEmissiveRadiance += diffuseColor.rgb * cyNight.x * ( pgH * 7.0 - floor( pgH * 7.0 ) < 0.5 ? 1.5 : 0.7 ); }`); }; m.customProgramCacheKey = () => 'pv-boards-lit'; return m; }
