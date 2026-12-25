// The missions of Bhaktapur (missions.js plays them).
//   box: the gold box on the road where one starts: metres round the lap (s), metres left of the road's middle (d), or home: [u, v] in the yard of the house (homestead.js); its length and width; the car starts there, or at `start`
//   to: where it ends, one box for all or one for each class; none: a whole lap
//   on the roads past the lap a box is { on: the road's name, m: metres along it }: the car stands in the left lane, facing the way that is driven. stops: boxes on the way (pass: drive through). loop: a lap over other roads, like a track's (routes.js)
//   pay: its share of what its class pays at most (missions.js RULE)
//   times: [best pay, middle, least] in seconds for each class, with easy driving, from made-up beginners at the keys in every car (tools/missions/times.mjs), and what the traffic costs them (the same with BUSY=1). THE ONE PLACE to change them
//   cars: others that stand parked by the space: [metres between its end and them (minus: behind it), degrees they are turned, metres further left], in every class at its own ends (traffic.js)
//   words: line (what it is), said (while 3, 2, 1 counts), where (on the way), near (close to its end), done (over the pay)
export default [
  { id: 'lap', kind: 'lap', title: 'Timed lap', line: 'Once round the whole road, from the start line', where: 'To the line', near: 'To the line', done: 'Lap done', box: { s: 126, d: 2.3, long: 9, wide: 4.2 }, start: { s: 150, d: 0 },
    pay: 1, times: { A: [172, 185, 205], B: [159, 168, 178], C: [152, 159, 167] } },
  { id: 'passenger', kind: 'drop', title: 'Passenger', line: 'Take a passenger from the market up to your house', said: 'Your passenger is in', where: 'To your house', near: 'Stop in the gold box', done: 'Passenger set down', box: { s: 700, d: 3, long: 9, wide: 4.4 },
    to: { home: [-3, 56.2], long: 9, wide: 5.4 }, pay: 0.7, times: { A: [87, 97, 113], B: [80, 86, 93], C: [75, 79, 83] } },
  { id: 'parking', kind: 'park', title: 'Parking', line: 'From the summit down to the old city, into the marked space', where: 'To the space', near: 'Park inside the lines', done: 'Parked', box: { s: 2762, d: 3, long: 9, wide: 4.4 },
    to: [{ s: 3795, d: 6.35, long: 8.6, wide: 3.4 }, { s: 3795, d: 6.5, long: 7.2, wide: 3.1 }, { s: 3795, d: 6.6, long: 6.2, wide: 2.8 }], pay: 0.6, times: { A: [61, 71, 90], B: [59, 66, 77], C: [56, 62, 70] } },
  { id: 'safariguests', kind: 'drop', title: 'Safari guests', line: 'Bring two guests from the city\u2019s edge to their mud house by the jungle', said: 'Your guests are in', where: 'To the Tharu village', near: 'Stop in the gold box', done: 'Guests set down',
    box: { on: 'Mandir road', m: 300 }, to: { on: 'Gaun lane', m: 700 }, pay: 0.7, times: { A: [82, 90, 106], B: [75, 81, 89], C: [73, 77, 82] } },
  { id: 'villagetemple', kind: 'drop', title: 'Village to temple', line: 'From the mud houses up to the old city\u2019s temples, over the tall Karnali bridge', said: 'She has never seen the big bridge', where: 'To the temples', near: 'Stop in the gold box', done: 'Passenger set down',
    box: { on: 'Gaun lane', m: 330 }, stops: [{ on: 'Karnali bridge', m: 300, d: 0, long: 5, wide: 9, pass: true, where: 'Over the Karnali bridge', near: 'Drive through' }], to: { on: 'today', m: 4180 }, pay: 0.9, times: { A: [124, 139, 166], B: [118, 126, 138], C: [117, 123, 131] } },
  { id: 'late', kind: 'drop', title: 'Late for work', line: 'Down the highway and through the long tunnel, to an office in the new city', said: 'The meeting starts any minute', where: 'To the office', near: 'Stop in the gold box', done: 'There in time',
    box: { on: 'Rajmarg', m: 5900 }, to: { on: 'Naya Sahar marg', m: 1200 }, pay: 0.8, times: { A: [98, 109, 130], B: [90, 96, 105], C: [87, 91, 97] } },
  { id: 'bazaarparking', kind: 'park', title: 'Bazaar parking', line: 'From the highway to the bazaar, into the marked space at the kerb', where: 'To the space', near: 'Park inside the lines', done: 'Parked',
    box: { on: 'Rajmarg', m: 800 }, to: [{ on: 'Bazar marg', m: 760, d: 3.05, long: 8.6, wide: 2.9 }, { on: 'Bazar marg', m: 760, d: 3.1, long: 7.2, wide: 2.8 }, { on: 'Bazar marg', m: 760, d: 3.2, long: 6.2, wide: 2.7 }], cars: [[0.7, 1.5, 0], [6.4, -1, 0.05], [-0.7, -1, 0.05], [-6.2, 2, 0]], pay: 0.6, times: { A: [70, 77, 91], B: [63, 68, 75], C: [60, 64, 68] } },
  { id: 'citylap', kind: 'lap', title: 'New city lap', line: 'Once round the new city, over the flyover, past the shops and back under it', where: 'Follow the way', near: 'Follow the way', done: 'Lap done',
    box: { on: 'Naya Sahar marg', m: 40 }, loop: { via: ['Tudal road', 'Bazar marg', 'Mandir road', 'Purano Sahar road', 'Pashchim road north'], to: ['Naya Sahar marg', 520] }, pay: 0.85, times: { A: [111, 124, 147], B: [98, 106, 117], C: [91, 96, 104] } },
  { id: 'karnalilap', kind: 'lap', title: 'Karnali lap', line: 'Round the river: over the tall bridge, along the far bank and back through the steel one', where: 'Follow the way', near: 'Follow the way', done: 'Lap done',
    box: { on: 'Rajmarg', m: 330 }, loop: { via: ['Karnali bridge'], to: ['Rajmarg', 352] }, pay: 1.05, times: { A: [134, 152, 182], B: [119, 128, 142], C: [112, 119, 128] } },
];
