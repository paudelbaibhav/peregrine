// The garage: which car, how it is set up, and where to drive. The lists are cars/index.js and worlds/index.js, so whatever is added there (and not
// hidden) is here by itself. The figures beside the car come from the game's own physics, driven here for a moment, not from a brochure.
// Plain logic; the car itself stands in the world, in its light, with the camera going round it (main.js). test/controls.mjs
import { CARS, SETUPS } from '../cars/index.js';
import { WORLDS } from '../worlds/index.js';
import { createCar, step, FLAT } from '../physics.js';

// what this car does, driven: full throttle from a standstill, then full brakes from 100 km/h. About 20 ms.
export function figures(spec) {
  const DT = 1 / 240, c = createCar(spec), hp = Math.max(...spec.torqueCurve.map(([r, t]) => t * r * 2 * Math.PI / 60)) / 735.5; let t = 0, to100 = null, was = 0;
  for (; t < 60; t += DT) { step(c, { throttle: 1, brake: 0, steer: 0 }, DT, FLAT); if (to100 === null && c.vx >= 100 / 3.6) to100 = t; if (t % 4 < DT) { if (t > 20 && c.vx - was < 0.15) break; was = c.vx; } }
  const top = c.vx * 3.6, b = createCar(spec); b.vx = 100 / 3.6; b.gear = Math.min(3, spec.gears.length); let far = 0; for (let k = 0; k < 2400 && b.vx > 0.05; k++) { step(b, { throttle: 0, brake: 1, steer: 0 }, DT, FLAT); far += b.vx * DT; }
  return { power: Math.round(hp), weight: Math.round(spec.mass - 75), to100, top: Math.round(top), stop: far };
}
// as lines for the page; beside stock where a setup changed it
export function figureLines(now, stock = null) {
  const d = (a, b, n) => (stock && a.toFixed(n) !== b.toFixed(n) ? `, stock ${b.toFixed(n)}` : '');
  return [['Power', `${now.power} hp`], ['Weight', `${now.weight.toLocaleString('en-US')} kg`], ['0 to 100 km/h', `${now.to100 === null ? 'never' : now.to100.toFixed(1)} s${stock && stock.to100 && now.to100 ? d(now.to100, stock.to100, 1) : ''}`],
    ['Top speed', `${now.top} km/h${stock ? d(now.top, stock.top, 0) : ''}`], ['100 to 0 km/h', `${now.stop.toFixed(0)} m${stock ? d(now.stop, stock.stop, 0) : ''}`]];
}

export const seen = (list, keep) => list.filter((x) => !x.hidden || x.id === keep);
// pick: { car, setup, world } as it will be; now: as the game runs. setups: car id -> [{ id, title, line }] with their files read
export function createGarage(now, setups) {
  const pick = { ...now }, cars = seen(CARS, now.car), worlds = seen(WORLDS, now.world), tunes = () => [{ id: 'stock', title: 'Stock', line: 'As it left the factory' }, ...(setups[pick.car] || [])];
  const turn = (list, id, by) => list[(Math.max(0, list.findIndex((x) => x.id === id)) + by + list.length) % list.length].id, of = (list, id) => list.find((x) => x.id === id) || list[0];
  return {
    pick, get changed() { return ['car', 'setup', 'world'].some((k) => pick[k] !== now[k]); }, reset() { Object.assign(pick, now); },
    rows(drive) {
      const car = of(cars, pick.car), tune = of(tunes(), pick.setup), world = of(worlds, pick.world), row = (label, list, x, by) => ({ label, value: () => x.title, change: list.length > 1 ? by : null, note: x.line });
      return [{ label: this.changed ? 'Drive it' : 'Drive on', go: drive, note: this.changed ? 'The game loads again with your choice' : '' },
        row('Car', cars, car, (by) => { pick.car = turn(cars, pick.car, by); if (!tunes().some((t) => t.id === pick.setup)) pick.setup = 'stock'; }),
        row('Setup', tunes(), tune, (by) => { pick.setup = turn(tunes(), pick.setup, by); }), row('World', worlds, world, (by) => { pick.world = turn(worlds, pick.world, by); })];
    },
  };
}
export const loadSetups = async () => { const out = {}; for (const s of SETUPS) { const m = (await import(`../cars/setups/${s.file}`)).default; (out[s.car] ||= []).push({ id: s.id, hidden: s.hidden, title: m.title, line: m.line, setup: m }); } return out; };
export const SETUP_LIST = SETUPS;
