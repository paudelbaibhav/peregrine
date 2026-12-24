// Change car, in the pause menu: which car, how it is set up, and where to drive (a home with a garage of its own comes later). The car the page is on stands
// in the room before it is picked (ui/guest.js). The lists are cars/index.js and worlds/index.js, so whatever is added there (and not
// hidden) is here by itself: with a second car its row to turn through them comes, and its card. The figures come from the game's own physics, driven here
// for a moment, not from a brochure. Plain logic and its page; the car itself stands in a room of its own (ui/showroom.js, main.js). test/controls.mjs
import { CARS, SETUPS } from '../cars/index.js';
import { WORLDS } from '../worlds/index.js';
import { createCar, step, FLAT } from '../physics.js';
import { esc, rowsHtml } from './menu.js';
import { carArt } from './art.js';
import { cardColour } from '../paint.js';
import { rupees } from '../missions.js';

// what this car does, driven: full throttle from a standstill, then full brakes from 100 km/h. About 20 ms.
export function figures(spec) {
  const DT = 1 / 240, c = createCar(spec), hp = Math.max(...spec.torqueCurve.map(([r, t]) => t * r * 2 * Math.PI / 60)) / 745.7; let t = 0, to100 = null, was = 0;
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

// the same as bars, 0 to 1, longer is better (drawn so that a 180 hp roadster and a 1,500 hp car both have room; power by its root, or every road car would be a stub): [name, words, how long, how long in stock trim or null]
export function figureBars(now, stock = null) {
  const c = (x) => Math.max(0.04, Math.min(1, x)), F = { power: (f) => Math.sqrt(f.power / 1550), to100: (f) => (f.to100 === null ? 0 : (12 - f.to100) / 10), top: (f) => f.top / 440, stop: (f) => (60 - f.stop) / 34 }, w = Object.fromEntries(figureLines(now)), names = { power: 'Power', to100: '0 to 100 km/h', top: 'Top speed', stop: '100 to 0 km/h' };
  return Object.keys(F).map((k) => [names[k], w[names[k]], c(F[k](now)), stock ? c(F[k](stock)) : null]);
}

// the cards along the foot of the page: all of them while they fit, else those round the picked one, as on a shelf that turns with it
export const SHELF = 5;
export function shelf(cars, id) { const n = cars.length, at = Math.max(0, cars.findIndex((c) => c.id === id)); return n <= SHELF + 1 ? cars : Array.from({ length: SHELF }, (_, k) => cars[(at + k - (SHELF >> 1) + n) % n]); }
export const seen = (list, keep) => list.filter((x) => !x.hidden || x.id === keep);
// pick: { car, setup, world } as it will be; now: as the game runs. setups: car id -> [{ id, title, line }] with their files read
// rows(drive, words): only what there is a choice in, and the button that drives, last, with the cursor on it
// shop (shop.js): a car that is for sale stands here like the others, and its button buys it (buy) or says how much is still to earn and leads to the missions (earn); rs: your money
export function createGarage(now, setups, shop = null) {
  const pick = { ...now }, cars = shop ? shop.sort(seen(CARS, now.car)) : seen(CARS, now.car), worlds = seen(WORLDS, now.world), tunes = () => [{ id: 'stock', title: 'Stock', line: 'As it left the factory' }, ...(setups[pick.car] || [])];
  const turn = (list, id, by) => list[(Math.max(0, list.findIndex((x) => x.id === id)) + by + list.length) % list.length].id, of = (list, id) => list.find((x) => x.id === id) || list[0];
  return {
    pick, cars, get car() { return of(cars, pick.car); }, get setup() { return of(tunes(), pick.setup); }, get world() { return of(worlds, pick.world); },
    choose(id) { if (!cars.some((c) => c.id === id)) return; pick.car = id; if (!tunes().some((t) => t.id === pick.setup)) pick.setup = 'stock'; },
    get sale() { return !!shop && !shop.open(pick.car) && pick.car !== now.car; },      // (the car that is driven is never taken away here)
    get changed() { return ['car', 'setup', 'world'].some((k) => pick[k] !== now[k]); }, reset() { Object.assign(pick, now); },
    rows(drive, { label = 'Drive on', note = '', rs = 0, buy = null, earn = null } = {}) {
      const row = (label, list, x, by) => (list.length > 1 ? [{ label, value: () => x.title, change: by, note: x.line }] : []);
      const next = (by) => this.choose(turn(cars, pick.car, by));
      return [...row('Car', cars, this.car, next),
        ...row('Setup', tunes(), this.setup, (by) => { pick.setup = turn(tunes(), pick.setup, by); }), ...row('World', worlds, this.world, (by) => { pick.world = turn(worlds, pick.world, by); }),
        this.sale ? { ...(rs < shop.price(pick.car) ? { label: `Earn ${rupees(shop.price(pick.car) - rs)} more`, go: earn, note: 'Missions pay it. This shows them on the map' } : { label: 'Buy it', go: buy, note: `It leaves you ${rupees(rs - shop.price(pick.car))}` }), change: next, now: true, big: true }
        : { label: this.changed ? 'Drive it' : label, go: drive, ...(cars.length > 1 ? { change: next } : {}), now: true, big: true, note: this.changed ? (pick.world === now.world ? 'It comes to where you stand, and you drive on from there' : 'The game loads again with your choice') : note }];
    },
  };
}
// the page over the room. bars: figureBars, or null while the picked car's numbers are not here yet; ring: words where the car will stand, while it does not
// shop, rs: as above; then the page says what the car costs or that it is yours, and every card that is not yours has its price
export function garageHtml(garage, rows, at, { bars = null, weight = '', foot = '', ring = '', shop = null, rs = 0 } = {}) {
  const car = garage.car, r = rows[at], pct = (x) => `${Math.round(x * 100)}%`, mine = (c) => !shop || shop.owns(c.id) || !shop.price(c.id);
  return `<div class="spec"><h2>${esc(car.title)}</h2><p class="line">${esc(car.line)}${weight ? `, ${esc(weight)}` : ''}</p>${shop ? `<p class="deal">${mine(car) ? '<b>Yours</b>' : `<b class="price">${rupees(shop.price(car.id))}</b>${shop.all ? '<span>open for trying</span>' : ''}`}<span>You have ${rupees(rs)}</span></p>` : ''}${bars ? `<div class="bars">${bars.map(([n, w, x, was]) => `<div><span>${esc(n)}</span><b>${esc(w)}</b><i><u style="width:${pct(x)}"></u>${was === null || Math.abs(was - x) < 0.004 ? '' : `<s style="left:${pct(was)}"></s>`}</i></div>`).join('')}</div>${bars.some((b) => b[3] !== null && Math.abs(b[3] - b[2]) >= 0.004) ? '<p class="stock">The white mark is the stock car</p>' : ''}` : ''}
${rowsHtml(rows, at)}<p class="note">${r && r.note ? esc(r.note) : ''}</p>${foot}</div>
${ring ? `<p class="ring">${esc(ring)}</p>` : ''}<div class="bay${garage.cars.length > SHELF + 1 ? ' many' : ''}">${shelf(garage.cars, car.id).map((c) => `<div data-car="${esc(c.id)}" class="slot${c.id === car.id ? ' at' : ''}">${carArt(c.side, cardColour(c.id))}<b>${esc(c.title)}</b>${mine(c) ? '' : `<em>${rupees(shop.price(c.id))}</em>`}</div>`).join('')}${garage.cars.length > SHELF + 1 ? `<small>${garage.cars.indexOf(car) + 1} of ${garage.cars.length}${shop ? `, ${shop.count} yours` : ''}</small>` : ''}</div>`;
}
// the question before the money goes: over the same room, with the car still on the ring. opens: the classes of missions that come with it
export const buyRows = (yes, no) => [{ label: 'Not now', go: no }, { label: 'Pay and take it', go: yes, now: true, big: true }];
export function buyHtml(car, price, rs, rows, at, { opens = [], foot = '' } = {}) {
  return `<div class="spec"><h2>${esc(car.title)}</h2><p class="line">Buy it with your mission money?</p><div class="sums"><p><span>You have</span><b>${rupees(rs)}</b></p><p><span>It costs</span><b>${rupees(price)}</b></p><p><span>That leaves</span><b>${rupees(rs - price)}</b></p></div>${opens.length ? `<p class="opens">It opens the class ${opens.join(' and ')} missions</p>` : ''}
${rowsHtml(rows, at)}${foot}</div>`;
}
export const loadSetups = async () => { const out = {}; for (const s of SETUPS) { const m = (await import(`../cars/setups/${s.file}`)).default; (out[s.car] ||= []).push({ id: s.id, hidden: s.hidden, title: m.title, line: m.line, setup: m }); } return out; };
export const SETUP_LIST = SETUPS;
