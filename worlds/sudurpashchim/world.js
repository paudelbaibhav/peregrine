// The far west of Nepal as it is (Dec 29): the first piece, from the middle of Dhangadhi to the crossing at Attariya, 15 km of the real road with the real houses, streets, rivers and forest beside it.
// Nothing here is drawn by hand: land.bin and homes.bin come from open maps (tools/province), and province/ builds what stands on them while you drive. The names of places are the real ones; the shops' are made up.
export default {
  name: 'Sudurpashchim', place: { name: 'Dhangadhi, Sudurpashchim', lat: 28.75, lon: 80.58, tz: 5.75 },
  time: { year: 2026, month: 10, day: 9, hour: 14.6 },      // after the rains: the rice turns gold, the air is clear
  climate: { kind: 'clear' },      // days, nights and weather (climate/). The hour above in this weather is the light of every race against the clock
  base: 170,
  province: { land: './worlds/sudurpashchim/land.bin', homes: './worlds/sudurpashchim/homes.bin', far: './worlds/sudurpashchim/far.bin', runs: { north: 'Dhangadhi to Attariya', south: 'Attariya to Dhangadhi' } },
  files: { land: null, map: './worlds/sudurpashchim/map' },
  sections: [{ name: 'city', label: 'Dhangadhi', from: 0, to: 0 }],
  layout: [], heights: [[0, 170]],
  start: 24,
  // for the test lap (bench.js): the names of the parts, and the part it drives: the last 6 km of the way round, which is the center of Dhangadhi
  spots: [[0, 'Dhangadhi, east'], [3000, 'Main chowk'], [3800, 'Dhangadhi, north'], [6500, 'wide road north'], [14900, 'Attariya'], [16700, 'wide road south'], [25200, 'Dhangadhi, north'], [27900, 'Main chowk'], [28900, 'Dhangadhi, east']], testLap: [25700, 31700],
  medals: { lap: [1080, 965, 860], north: [560, 500, 445], south: [520, 465, 415] },      // s; a guess from the test driver's times, until it has been driven
  names: [['Dhangadhi', { x: 420, y: -6400 }, 0, 1], ['Attariya', { x: -1041, y: 5321 }, 0, 1], ['Geta', { x: -700, y: 2350 }, 0, 1], ['Dhangadhi Airport', { x: 900, y: -1250 }, 0, 2], ['Mohana Bridge', { x: -1290, y: -7940 }, 0, 2], ['Manahara Khola', { x: -1405, y: 2560 }, 0, 3], ['Mohana River', { x: -2100, y: -3400 }, 0, 2], ['Malakheti', { x: -3560, y: 7050 }, 0, 2], ['Main Road', { x: 1700, y: -6890 }, 0, 3], ['Mahakali Highway', { x: -900, y: 6900 }, 0, 3], ['Mahendra Highway', { x: -2300, y: 5250 }, 0, 3], ['Kailali Nala', { x: 2720, y: -7090 }, 0, 3]],      // (metres east and north; 1 always there, 2 and 3 as one zooms in)
};
