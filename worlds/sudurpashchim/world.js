// The far west of Nepal as it is (Dec 29): the first piece, from the middle of Dhangadhi to the crossing at Attariya, 15 km of the real road with the real houses, streets, rivers and forest beside it.
// Nothing here is drawn by hand: land.bin and homes.bin come from open maps (tools/province), and province/ builds what stands on them while you drive. The names of places are the real ones; the shops' are made up.
export default {
  name: 'Sudurpashchim', place: { name: 'Dhangadhi, Sudurpashchim', lat: 28.75, lon: 80.58, tz: 5.75 },
  time: { year: 2026, month: 10, day: 9, hour: 14.6 },      // after the rains: the rice turns gold, the air is clear
  base: 170,
  province: { land: './worlds/sudurpashchim/land.bin', homes: './worlds/sudurpashchim/homes.bin', runs: { north: 'Dhangadhi to Attariya', south: 'Attariya to Dhangadhi' } },
  files: { land: null },
  sections: [{ name: 'city', label: 'Dhangadhi', from: 0, to: 0 }],
  layout: [], heights: [[0, 170]],
  start: 24,
};
