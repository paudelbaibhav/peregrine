// The dry north (Dec 25), after photos of the Kali Gandaki between Jomsom and Kagbeni and of the Chhoser caves: behind the high hills no rain falls, so the land is ochre earth in bands, cut
// into ribs, with low thorny bushes and hardly a tree; and through it runs a very wide flat bed of grey sand and pebbles that a small stream wanders over.
// How dry a spot is stands in one sum, the same here, in the land's paint (DRY_PAINT) and in tools/world/plan.py (dryness).
import { WORLD } from './world.js';
const D = WORLD.dry || null, sm = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
// 0 in the green hills, 1 in the rain shadow
export function dryAt(x, y) { if (!D) return 0; const w = 34 * Math.sin(x * 0.011 + 1) + 22 * Math.sin(x * 0.023 + y * 0.017); return Math.max(sm(1300, 1430, y + w) * sm(-270, -120, x + w), sm(1570, 1720, x + w) * sm(520, 900, y + w)); }
// metres from the edge of the wide bed: below 0 inside it (a far value where it is nowhere near)
export function bedAt(x, y) { if (!D || y < 1480 || x > 1900) return 999; let best = 999; const B = D.bed; for (let i = 0; i + 1 < B.length; i++) { const a = B[i], b = B[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy))), d = Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy) - (a[3] + (b[3] - a[3]) * t); if (d < best) best = d; } return best; }
// the rock of the cuts and cliffs there (rockwall.js, both paints): the scans keep their light and dark, the colour turns to ochre with red and cream beds; no moss
const F = WORLD.falls, wet = (t) => t.replace('WET_AT', `vec2( ${F.at[0].toFixed(1)}, ${F.at[1].toFixed(1)} )`).replace('WET_TOP', (F.lip + 3 - WORLD.base).toFixed(1));
export const DRY_ROCK = !D || !F ? '' : wet(`
  { vec2 dq = vec2( vRwW.x, - vRwW.z ); float dw = 34.0 * sin( dq.x * 0.011 + 1.0 ) + 22.0 * sin( dq.x * 0.023 + dq.y * 0.017 ), dryK = max( smoothstep( 1300.0, 1430.0, dq.y + dw ) * smoothstep( -270.0, -120.0, dq.x + dw ), smoothstep( 1570.0, 1720.0, dq.x + dw ) * smoothstep( 520.0, 900.0, dq.y + dw ) );
    if ( dryK > 0.004 ) { float lum = dot( alb, vec3( 0.3, 0.6, 0.1 ) ), band = vRwW.y / 2.7 + 1.4 * ekNoise( vRwW * 0.045 ) + 0.3 * ekNoise( vRwW * 0.3 ), f = fract( band ), b0 = ekNoise( vec3( floor( band ) * 3.7, 2.0, 5.0 ) ), b1 = ekNoise( vec3( floor( band + 1.0 ) * 3.7, 2.0, 5.0 ) ), bb = mix( b0, b1, smoothstep( 0.6, 1.0, f ) ), streak = ekNoise( vec3( vRwW.x * 0.9, vRwW.y * 0.05, vRwW.z * 0.9 ) );
      vec3 hue = mix( mix( vec3( 1.62, 0.84, 0.42 ), vec3( 1.52, 0.93, 0.50 ), smoothstep( 0.25, 0.45, bb ) ), vec3( 1.34, 1.0, 0.64 ), smoothstep( 0.60, 0.80, bb ) );
      alb = mix( alb, hue * mix( 0.20 + 0.42 * lum, lum, 0.35 ) * ( 0.80 + 0.34 * streak ) * ( 0.94 + 0.16 * bb ), dryK );
      // round the falling water the rock is wet: dark, grey under the ochre, shining, with moss where drops keep landing
      vec2 fd = dq - WET_AT; float wetK = smoothstep( 44.0, 24.0, length( fd * vec2( 1.0, fd.y < 0.0 ? 0.45 : 1.0 ) ) + 9.0 * ( ekNoise( vRwW * 0.21 ) - 0.5 ) ) * step( vRwW.y, WET_TOP ), wm = smoothstep( 0.42, 0.72, ekNoise( vRwW * 0.5 ) + 0.25 * ( ekNoise( vRwW * 2.3 ) - 0.5 ) );
      alb = mix( alb, mix( vec3( 0.95, 0.86, 0.72 ), vec3( 0.86, 0.92, 0.94 ), streak ) * ( 0.035 + 0.30 * lum ), 0.88 * wetK ); alb = mix( alb, vec3( 0.060, 0.092, 0.022 ) * ( 0.5 + 2.6 * lum ), 0.75 * wetK * wm ); DRY_WET } }
  `);
// the land's paint: the pictures of earth, grass and stones keep their light and dark, the colour turns to ochre, in bands on the slopes; in the bed the earth is grey sand
export const DRY_PAINT = !D ? '' : `
  { float dw = 34.0 * sin( pgW.x * 0.011 + 1.0 ) + 22.0 * sin( pgW.x * 0.023 + pgW.y * 0.017 ), dryK = max( smoothstep( 1300.0, 1430.0, pgW.y + dw ) * smoothstep( -270.0, -120.0, pgW.x + dw ), smoothstep( 1570.0, 1720.0, pgW.x + dw ) * smoothstep( 520.0, 900.0, pgW.y + dw ) );
    if ( dryK > 0.004 ) {
      float lum = dot( alb, vec3( 0.3, 0.6, 0.1 ) ), n0 = pgNoise( pgW * 0.021 + 3.0 ), n1_ = pgNoise( pgW * 0.23 - 7.0 ), n2_ = pgNoise( pgW * 1.9 + 11.0 ), kx = pgW.x * 0.001, hz = vPgWorld.y + ${WORLD.base.toFixed(1)}, lev = ${D.fit.reduceRight((o, c) => (o ? `( ${c.toFixed(3)} + kx * ${o} )` : `( ${c.toFixed(3)} )`), '')}, slope_ = 1.0 - clamp( normalize( vPgUp ).y, 0.0, 1.0 );
      float band = hz / 5.2 + 0.9 * n0 + 0.25 * n1_, b0 = pgNoise( vec2( floor( band ), 4.0 ) * 3.7 ), b1 = pgNoise( vec2( floor( band ) + 1.0, 4.0 ) * 3.7 ), bb = mix( b0, b1, smoothstep( 0.55, 1.0, fract( band ) ) );
      vec3 earth = mix( vec3( 1.30, 0.98, 0.62 ), mix( vec3( 1.46, 0.90, 0.56 ), vec3( 1.16, 1.02, 0.80 ), smoothstep( 0.42, 0.62, bb ) ), smoothstep( 0.10, 0.32, slope_ ) * 0.85 ) * mix( 0.92, 1.12, bb );
      float bed = ( 1.0 - smoothstep( 1.6, 4.0, hz - lev ) ) * step( 1480.0, pgW.y ) * step( pgW.x, 1720.0 ), sand = mix( 0.62, 1.0, smoothstep( 0.1, 0.9, 1.0 - sa.a + 0.35 * ( n1_ - 0.5 ) ) ), peb = smoothstep( 0.46, 0.66, 0.55 * pgNoise( pgW * 0.085 + 31.0 ) + 0.30 * n1_ + 0.22 * n2_ ), pb = pgNoise( pgW * 7.3 + 5.0 ), pc = pgNoise( pgW * 17.0 - 3.0 );
      vec3 grey = mix( vec3( 1.05, 1.0, 0.92 ), vec3( 1.12, 1.0, 0.83 ), n0 ) * lum, sandC = mix( vec3( 0.235, 0.212, 0.180 ), vec3( 0.335, 0.300, 0.248 ), 0.6 * n0 + 0.4 * n1_ ) * ( 0.82 + 0.36 * n2_ );
      float lift = clamp( 0.17 / max( lum, 0.05 ), 0.85, 1.9 ); sandC *= mix( 1.0, 0.62 + 0.62 * smoothstep( 0.30, 0.72, 0.6 * pb + 0.4 * pc ), peb ); earth *= mix( 1.0, 0.70 + 0.52 * smoothstep( 0.32, 0.70, 0.55 * pb + 0.45 * pc ), 0.8 * peb );      // (pebbles and washed gravel in drifts, soft at their edges)
      vec3 dryC = mix( earth * lum * mix( 1.0, lift, 0.75 ), mix( grey * mix( 1.0, lift, 0.4 ), sandC, 0.92 * sand ), bed ); alb = mix( alb, dryC, dryK ); } }
  `;
