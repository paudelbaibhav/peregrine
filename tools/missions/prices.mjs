// What the cars cost (shop.js) in missions: how many it takes to save for each, and how long, driven well. Everybody starts in class A and buys the first car of the next class as soon as the money is there.
// The minutes: the time that pays best, the way to the next box and half a minute for pages and turning round (WAY, a guess).
//   node tools/missions/prices.mjs
import { CARS_AT } from '../../shop.js'; import { RULE, CLASSES, inClass, rupees } from '../../missions.js'; import { missionsOf } from '../../missions/index.js'; import { WORLD } from '../../world.js'; import { CARS } from '../../cars/index.js';
const WAY = 60, list = await missionsOf(WORLD.id), mean = (c, f) => { const l = list.filter((m) => inClass(m, c)); return l.reduce((s, m) => s + f(m), 0) / l.length; }, pay = (c) => mean(c, (m) => RULE.pay[c] * m.pay), mins = (c) => mean(c, (m) => m.times[c][0] + WAY) / 60;
for (const c of CLASSES) console.log(`Class ${c}: a mission pays ${rupees(pay(c))} at best, ${rupees(pay(c) * RULE.share[1])} for the middle time, and takes ${mins(c).toFixed(1)} minutes`);
for (const [id, [c, rs]] of Object.entries(CARS_AT)) if (rs) { const first = Object.values(CARS_AT).filter((x) => x[0] === c).sort((a, b) => a[1] - b[1])[0][1] === rs && c !== 'A', from = first ? CLASSES[CLASSES.indexOf(c) - 1] : c, n = rs / pay(from);
  console.log(`${CARS.find((x) => x.id === id).title.padEnd(16)} ${c} ${rupees(rs).padStart(13)}: ${Math.ceil(n)} missions of class ${from}, ${Math.round(Math.ceil(n) * mins(from))} minutes (${Math.ceil(n / RULE.share[1])} at the middle pay)`); }
