// What the month does to the fields, the leaves and the dust: a handful of numbers every shader of the land reads (almanac.js seasonOf)
import * as THREE from 'three';
import { hazeUniforms } from '../light.js';
import { CLIMATE } from '../sky.js';
export const SEASON = { pgCrop: { value: new THREE.Vector4(1, 0.7, 0, 0) }, pgWheat: { value: new THREE.Vector4(0, 0, 0, 0) }, pgLand: { value: new THREE.Vector4(0, 0, 0, 0) } };
//   pgCrop   the rice: how high, how ripe; water on the plots; stubble        pgWheat   the wheat: how high, how golden; mustard in flower; plots ploughed bare
//   pgLand   dry grass, dust on everything, leaves gone, young light leaves
if (CLIMATE) Object.assign(hazeUniforms, SEASON);
export function setSeason(s) { SEASON.pgCrop.value.set(s.rice, s.ripe, s.water, s.stubble); SEASON.pgWheat.value.set(s.wheat, s.gold, s.mustard, 0); SEASON.pgLand.value.set(s.dry, s.dust, s.thin, s.fresh); }
