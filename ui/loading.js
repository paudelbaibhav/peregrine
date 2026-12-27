// The loading screen's bar: what is being made now, and how far along it is. The shares are rough (measured once, on one
// machine), so the bar shows the order and that something moves, not a time.
import { loadTimes } from '../engine/loadtimes.js';

export const STEPS = { land: ['Shaping the land', 0.03], hills: ['Raising the mountains', 0.14], houses: ['Building the city', 0.22], trees: ['Planting the trees', 0.34], road: ['Laying the road', 0.55],
  edges: ['Setting the stones and walls', 0.62], farms: ['Adding farms and tea shops', 0.69], river: ['Filling the river', 0.76], light: ['Letting the sun in', 0.82], car: ['Starting the car', 0.9], done: ['Ready', 1] };
let at = 0;
loadTimes.step('opening');
export function loadStep(k) {
  const s = STEPS[k]; if (!s || s[1] < at) return; at = s[1]; if (k !== 'done') loadTimes.step(k);
  const bar = document.getElementById('loadbar'), text = document.getElementById('loadtext'); if (bar) bar.style.transform = `scaleX(${at})`; if (text) text.textContent = s[0];
}
