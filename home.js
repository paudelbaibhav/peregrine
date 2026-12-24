// The base: where the game opens, and where 'Back to base' in the pause menu leads (Dec 24: "I want to go back reset on a spawn point ... if we make a house
// ... a respawn to my base"). THE ONE PLACE for it: when the house stands, this puts the car in front of it and says so, and nothing else changes.
import { placeOnGrid } from './track.js';

export const HOME = { behind: 20, words: 'The start line, where the game opens' };      // m behind the start line, in the middle of the road, facing along it
// stands the car there, still and on its wheels; returns where that is (track.js placeOnGrid)
export const atHome = (track, car) => placeOnGrid(track, car, HOME.behind);
