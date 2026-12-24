// The missions of Bhaktapur (missions.js plays them).
//   box: the gold box on the road where one starts: metres round the lap (s), metres left of the road's middle (d), or home: [u, v] in the yard of the house (homestead.js); its length and width; the car starts there, or at `start`
//   to: where it ends, one box for all or one for each class; none: a whole lap
//   pay: its share of what its class pays at most (missions.js RULE)
//   times: [best pay, middle, least] in seconds for each class, with easy driving, from made-up beginners at the keys in every car (tools/missions/times.mjs). THE ONE PLACE to change them
//   words: line (what it is), said (while 3, 2, 1 counts), where (on the way), near (close to its end), done (over the pay)
export default [
  { id: 'lap', kind: 'lap', title: 'Timed lap', line: 'Once round the whole road, from the start line', where: 'To the line', near: 'To the line', done: 'Lap done', box: { s: 126, d: 2.3, long: 9, wide: 4.2 }, start: { s: 150, d: 0 },
    pay: 1, times: { A: [172, 185, 205], B: [159, 167, 176], C: [148, 154, 160] } },
  { id: 'passenger', kind: 'drop', title: 'Passenger', line: 'Take a passenger from the market up to your house', said: 'Your passenger is in', where: 'To your house', near: 'Stop in the gold box', done: 'Passenger set down', box: { s: 700, d: 3, long: 9, wide: 4.4 },
    to: { home: [-3, 56.2], long: 9, wide: 5.4 }, pay: 0.7, times: { A: [84, 94, 110], B: [77, 83, 90], C: [72, 76, 80] } },
  { id: 'parking', kind: 'park', title: 'Parking', line: 'From the summit down to the old city, into the marked space', where: 'To the space', near: 'Park inside the lines', done: 'Parked', box: { s: 2762, d: 3, long: 9, wide: 4.4 },
    to: [{ s: 3795, d: 6.35, long: 8.6, wide: 3.4 }, { s: 3795, d: 6.5, long: 7.2, wide: 3.1 }, { s: 3795, d: 6.6, long: 6.2, wide: 2.8 }], pay: 0.6, times: { A: [56, 66, 85], B: [52, 59, 70], C: [47, 52, 60] } },
];
