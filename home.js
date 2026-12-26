// The base: where the game opens, and where 'Back to base' in the pause menu leads (Dec 24: "I want to go back reset on a spawn point ... if we make a house
// ... a respawn to my base"). THE ONE PLACE for it. Since the house stands (Dec 24, homestead.js) that is its yard, the car looking out over it; in a world
// without a house it is the start line, as before.
import { placeOnGrid, standAt, PAST_GATE } from './track.js';

export const HOME = { behind: 20 };      // m behind the start line, in the middle of the road, facing along it (a world without a house)
export const baseWords = (track) => (track.home ? 'Your house on the hills. Drive into its garage and stop there to change cars' : 'The start line, where the game opens');
// stands the car there, still and on its wheels; returns where that is (track.js placeOnGrid)
export const atHome = (track, car) => (track.home ? standAt(track, car, track.home.stand) : placeOnGrid(track, car, HOME.behind));
// is that where it stands?
export const isHome = (track, state, car) => (track.home ? Math.hypot(car.x - track.home.stand.x, car.y - track.home.stand.y) < 1 : Math.abs(state.loc.s - (track.startIndex + 20 - HOME.behind)) < 1);
// is the car up at the house (in the yard, the garage or on the drive), not down on the road?
export const up = (track, state, car) => !!track.home && Math.abs(state.d ?? state.loc.d) > PAST_GATE && track.home.holds(car.x, car.y);

// Where a car stands, to come back to it: after another car or picture quality was picked. { s } on the road, { s, at } up at the house
export const placeOf = (track, state, car) => ({ s: Math.round(state.loc.s), ...(up(track, state, car) ? { at: { x: car.x, y: car.y, yaw: car.yaw } } : {}) });
// ... and back there. fresh: another car: up at the house it waits in the yard where the game opens, never half in a wall because it is longer
export function putBack(track, car, place, start, fresh = false) {
  const a = place.at; if (track.home && a && [a.x, a.y, a.yaw].every(Number.isFinite) && track.home.holds(a.x, a.y)) return fresh ? atHome(track, car) : standAt(track, car, a);
  const b = place.spot; if (b && [b.x, b.y, b.yaw].every(Number.isFinite)) return standAt(track, car, b);      // (driving together: the very spot, main.js)
  return placeOnGrid(track, car, start - place.s);
}

// The garage at the house: true once each time a car comes to rest inside it, and not again before it has been outside
export function createGarageDoor(track) {
  let seen = null; return (car) => { if (!track.home) return false; const inside = track.home.inGarage(car.x, car.y); if (seen === null) seen = inside; if (!inside) { seen = false; return false; }
    if (seen || Math.hypot(car.vx, car.vy) > 0.35) return false; seen = true; return true; };
}
