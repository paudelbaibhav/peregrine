// A very small world, to prove the template (docs/NEW_WORLD.md) and to copy from: one loop of about a kilometre over gentle hills. No
// city, no river, no mountain road, no far land. Hidden from players: ?world=meadow opens it.
import { EDGE_PLAN } from './plan.js';

export default {
  name: 'Meadow', place: { name: 'A meadow above the valley', lat: 27.7, lon: 85.5, tz: 5.75 },
  time: { year: 2026, month: 11, day: 20, hour: 10.5 },      // a clear morning
  base: 1500,
  files: { land: './worlds/meadow/land/', plan: './worlds/meadow/plan.js' },
  plan: EDGE_PLAN,
  sections: [{ name: 'river', label: 'Meadow', from: 0, to: 0 }],      // one kind of land all the way round
  layout: [
    ['S', 180, 'asphalt'],
    ['A', 60, 90, 'asphalt', 'M1 Pines'],
    ['S', 70, 'asphalt'],
    ['A', 45, 70, 'gravel', 'M2 Track'],
    ['S', 30, 'gravel'],
    ['A', 50, -50, 'gravel', 'M3 Dip'],
    ['S', 30, 'asphalt'],
    ['A', 55, 115, 'asphalt', 'M4 Brow'],
    ['S', 120, 'asphalt'],
    ['A', 60, 'CLOSE', 'asphalt', 'M5 Home'],
    ['S', 60, 'asphalt'],
  ],
  adjust: [2, 8],
  start: 60,
  heights: [[0, 1500], [250, 1500], [520, 1507], [700, 1511], [900, 1503], [1000, 1500], [99999, 1500]],
};
