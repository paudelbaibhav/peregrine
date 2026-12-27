// The first world: Bhaktapur, the river, the mountain road and the Himalaya. One loop of 4.45 km, 20 turns, driven anticlockwise:
// city (stone) -> river crossing (gravel ford) -> mountain (asphalt, climbs ~90 m) -> back to the city.
// Everything that is this place and no other stands in this file, in metres round the lap; how a road, an edge, a wood or a river
// is drawn is in the game's own files. A new world is a folder like this one: docs/NEW_WORLD.md.
import { EDGE_PLAN } from '../../edges/plan.js';
import { NET_ROADS, RIVERS, WILD, CLIFFS, FALLS, DRY } from './roads.js';

export default {
  name: 'Bhaktarpur', place: { name: 'Bhaktarpur', lat: 27.672, lon: 85.428, tz: 5.75 },
  // the time the world is lit at (chosen by a sweep of times, LIGHT_NOTES.md): 2:15 PM, the sun 31 degrees up in the south-west
  time: { year: 2026, month: 11, day: 20, hour: 14.25 },
  base: 1300,                                      // m above the sea that is 0 in the scene (the city's height)
  // the baked files. plan: what stands at each metre of the edge (tools/edges/make_edge_plan.mjs writes it)
  files: { land: './terrain/', far: './far/', river: './water/river.bin', plan: './edges/plan.js', map: './worlds/bhaktapur/map', tea: './worlds/bhaktapur/tea.bin' },      // map: the big map's picture (tools/worlds/make_map.mjs)
  plan: EDGE_PLAN,
  // the parts of the lap, by the kind of land they are: 'city', 'river' (valley, farms, forest) or 'mountain'. Everything looks at these.
  sections: [
    { name: 'city', label: 'City', from: 3720, to: 640 },
    { name: 'river', label: 'River crossing', from: 640, to: 1500 },
    { name: 'mountain', label: 'Mountain', from: 1500, to: 3720 },
  ],
  // the medal times: [bronze, silver, gold] in seconds, from a standing start. 'lap' is the whole lap, the others are the sections above.
  // THE ONE PLACE to change them. TARGETS
  medals: { lap: [220, 205, 192], city: [69, 63, 58], river: [45, 42, 39.5], mountain: [107, 100, 93.5],
    nagbeli: [255, 233, 215], chiyabari: [138, 127, 117], surung: [185, 169, 155],
    karnali: [178, 166, 154], safari: [215, 201, 188],
    baluwa: [178, 164, 150], jharana: [206, 187, 166], jhulunge: [240, 219, 198],
    galli: [178, 158, 141], nayasahar: [168, 149, 133] },

  // What the player reads (Dec 27: "Karnali, Rajmarg, those are like real names, so we cannot use it. We are referencing it and not directly using it"): every place has a made-up name that only sounds like
  // the valley. A road's own name (roads.js) is what the files find it by and stays; here is what is shown for it. The ids of the tracks stay too, or best times would be lost. The whole table: docs/PLACE_NAMES.md
  called: { Rajmarg: 'Rajbato', Karnali: 'Karnavi', 'Karnali road': 'Karnavi road', 'Karnali bridge': 'Karnavi bridge', 'Nagbeli road': 'Nagveli road', 'Chiya road': 'Chiyali road', 'Chiya lane': 'Chiyali lane', 'Jharana road': 'Jharani road',
    'Jhulunge road': 'Jhulunti road', 'Baluwa road': 'Baluri road', 'Baluwa north': 'Baluri north', 'Baluwa cut': 'Baluri cut', 'Naya Sahar marg': 'Nayasari marg', 'Tudal road': 'Tulari road', 'Tudal road south': 'Tulari road south' },

  // the tracks of the wide land (routes.js): from [road, m along it], over which roads, to [road, m]. 'today' is the lap. sign: what its gate says; their medal times stand above, by id
  routes: [
    { id: 'nagbeli', title: 'Nagveli', sign: '\u0928\u093e\u0917\u0935\u0947\u0932\u0940', about: 'Twelve hairpins up one hill, over the top, and down to the highway.', from: ['today', 3400], via: ['Nagbeli road'], to: ['Rajmarg', 5000], gate: ['Nagbeli road', 46] },
    { id: 'chiyabari', title: 'Chiyali Bari', sign: '\u091a\u093f\u092f\u093e\u0932\u0940 \u092c\u093e\u0930\u0940', about: 'Through the tea gardens, past the hill with the flag, and along the ridge over the tunnel.', from: ['Chiya road', 40], via: ['Danda road'], to: ['Nagbeli road', 3780], gate: ['Chiya road', 70] },
    { id: 'surung', title: 'Suranti', sign: '\u0938\u0941\u0930\u0928\u094d\u0924\u0940', about: 'Out of the old city, down the highway through the long tunnel, then up to the summit.', from: ['today', 4150], via: ['Purano Sahar road', 'Rajmarg', 'Summit road'], to: ['today', 3150], gate: ['Purano Sahar road', 60] },
    { id: 'karnali', title: 'Karnavi Pul', sign: '\u0915\u0930\u094d\u0923\u0935\u0940 \u092a\u0941\u0932', about: 'One fast lap of the river: over the tall Karnavi bridge, along the far bank, and back through the steel one.', from: ['Rajmarg', 330], via: ['Karnali bridge'], to: ['Rajmarg', 352], gate: ['Rajmarg', 262] },
    { id: 'safari', title: 'Jungle Safari', sign: '\u091c\u0919\u094d\u0917\u0932 \u0938\u092b\u093e\u0930\u0940', about: 'Earth and sand: through the sal forest, past the watch tower in the high grass, and along the river.', from: ['South bank west', 900], via: ['Jungle west', 'Jungle road', 'Jungle cut 2', 'Karnali bridge', ['Bagar road', 1020]], to: ['Karnali bridge', 2385], gate: ['Jungle west', 900] },
    { id: 'baluwa', title: 'Baluri Kholsa', sign: '\u092c\u093e\u0932\u0941\u0930\u0940 \u0916\u094b\u0932\u094d\u0938\u093e', about: 'Down from the summit and out over the wide grey river bed, close under the cliff with the old caves.', from: ['Summit road', 30], via: ['Rajmarg', 'Baluwa road', 'Baluwa north', 'Baluwa road'], to: ['Rajmarg', 3200], gate: ['Baluwa road', 70] },
    { id: 'jharana', title: 'Jharani', sign: '\u091d\u0930\u0928\u0940', about: 'Up from the river along the edge of the gorge, behind the falling water, and into the dry north to the village of mud houses.', from: ['Jharana road', 3150], via: ['Rajmarg'], to: ['Baluwa road', 1540], gate: ['Jharana road', 3096] },
    { id: 'jhulunge', title: 'Jhulunti Pul', sign: '\u091d\u0941\u0932\u0941\u0928\u094d\u0924\u0940 \u092a\u0941\u0932', about: 'Out from the old city, over the hanging bridge, then down the gorge and back under it.', from: ['Nadi road', 240], via: ['Rajmarg', 'Jhulunge road', 'Jharana road', 'Khola road'], to: ['Jharana road', 3130], gate: ['Jhulunge road', 70] },
    { id: 'galli', title: 'Galli', sign: '\u0917\u0932\u094d\u0932\u0940', about: 'Through every brick alley of the old city, round the house where one alley splits in two, to the far side.', from: ['today', 6], via: ['Galli 4', 'Galli 9', 'Galli 3', 'Galli 6', 'Galli 1', 'Galli 3', 'Galli 4', ['Galli 8', 80], 'Galli 4', 'Galli 5', 'Galli 7', 'Galli 1', ['Galli 2', 0], 'Galli 1'], to: ['today', 320], gate: ['Galli 4', 16] },
    { id: 'nayasahar', title: 'Nayasari', sign: '\u0928\u092f\u093e\u0938\u0930\u0940', about: 'A lap of the new city on wide asphalt: over the flyover, round by the bazaar, and back under it.', from: ['Naya Sahar marg', 40], via: ['Tudal road', 'Bazar marg', 'Mandir road', 'Purano Sahar road', 'Pashchim road north'], to: ['Naya Sahar marg', 520], gate: ['Naya Sahar marg', 60] },
  ],

  // ---------------------------------------------------------------- the lap (track.js)
  // ['S', length m, surface]  a straight        ['A', radius m, angle deg (+left), surface, turn name]  an arc
  // (the same as game-map/track/track_design.py, which drew it first)
  layout: [
    ['S', 600, 'stone'],                          // start/finish straight (city ring road)
    ['A', 22, 90, 'stone', 'T1 Gate'],
    ['S', 160, 'asphalt'],
    ['A', 160, -30, 'asphalt', 'T2 Valley kink'],
    ['S', 90, 'asphalt'],
    ['A', 80, 40, 'gravel', 'T3 Gravel left'],     // asphalt turns to gravel in this corner
    ['S', 130, 'gravel'],
    ['A', 40, -70, 'gravel', 'T4 Ford entry'],
    ['S', 230, 'gravel'],                          // the ford: river crossing
    ['A', 30, 120, 'gravel', 'T5 Far bank'],
    ['S', 90, 'asphalt'],
    ['A', 130, 25, 'asphalt', 'T6 Ridge crest'],
    ['A', 130, -25, 'asphalt', null],
    ['S', 170, 'asphalt'],
    ['A', 18, -160, 'asphalt', 'T7 Switchback 1'],
    ['S', 230, 'asphalt'],
    ['A', 18, 170, 'asphalt', 'T8 Switchback 2'],
    ['S', 160, 'asphalt'],
    ['A', 120, 20, 'asphalt', 'T9 Summit kink'],
    ['S', 330, 'asphalt'],                         // summit straight (length solved so the loop closes)
    ['A', 55, 45, 'asphalt', 'T10 Summit left'],
    ['S', 90, 'asphalt'],
    ['A', 38, -45, 'asphalt', 'T11 The Drop'],
    ['A', 32, 60, 'asphalt', 'T12 The Drop'],
    ['S', 200, 'asphalt'],
    ['A', 150, -40, 'asphalt', 'T13 Long sweeper'],
    ['S', 160, 'asphalt'],
    ['A', 17, 160, 'asphalt', 'T14 Valley hairpin'],
    ['S', 70, 'asphalt'],
    ['A', 30, -90, 'stone', 'T15 City gate'],
    ['S', 200, 'stone'],                           // (length solved)
    ['A', 60, 45, 'stone', 'T16 The Alley'],
    ['S', 70, 'stone'],
    ['A', 60, -45, 'stone', 'T17 The Alley'],
    ['S', 80, 'stone'],
    ['A', 30, 70, 'stone', 'T18 Temple square'],
    ['A', 30, -70, 'stone', 'T19 Temple square'],
    ['S', 90, 'stone'],
    ['A', 55, 'CLOSE', 'stone', 'T20 Last corner'], // angle solved so the loop turns exactly 360
    ['S', 100, 'stone'],
  ],
  adjust: [19, 30],                                // the two straights whose lengths are solved to close the loop
  ford: 8,                                         // the straight that crosses the river (null: no river on the lap)
  start: 150,                                      // the start and finish line, metres along the first straight
  // height (m above the sea) by distance round the lap: city 1,300, river ~1,270, summit ~1,360
  heights: [[0, 1300], [640, 1300], [900, 1286], [1156, 1272], [1300, 1269], [1435, 1271],
    [1590, 1286], [1720, 1308], [1872, 1318], [2152, 1338], [2365, 1355], [2600, 1360],
    [2941, 1358], [3074, 1353], [3104, 1349], [3160, 1341], [3338, 1330], [3603, 1311],
    [3720, 1302], [3850, 1300], [99999, 1300]],
  alley: ['T16 The Alley', 'T17 The Alley'],       // the narrow alley of the city: stone slabs from the first turn to 70 m past the start of the second
  square: ['T18 Temple square', 'T19 Temple square'],   // turns with a temple on their inside (houses.js)
  noYards: ['T16 The Alley', 'T17 The Alley', 'T18 Temple square', 'T19 Temple square'],   // turns where the houses stand right at the road
  hairpins: ['T7 Switchback 1', 'T8 Switchback 2', 'T14 Valley hairpin'],   // a stone parapet on the outside

  // ---------------------------------------------------------------- what stands at the edges (edges.js)
  // set by hand (his drive, Dec 21). Leaving by the gate: a wooden fence close to the road with the market behind it, then deep
  // ditches (khalto) behind the fence on both sides, then the jungle right up to the road (its first trunks are the barrier) until
  // the river. Coming in from the mountain: the same fence and market before the city gate. A rail over a real drop stays a rail.
  setpieces: [
    { from: 641, to: 762, kind: 'fence', gap: 3.0, market: true },
    { from: 762, to: 905, kind: 'fence', gap: 2.7, ditch: true },
    { from: 905, to: 1178, kind: 'forest', gap: [2.6, 4.2], noStones: true },
    { from: 3598, to: 3721, kind: 'fence', gap: 3.0, market: true },
  ],
  stretches: { switchbacks: [1870, 2203], ridgeDrop: [1675, 1774], summit: [2406, 2922] },
  // the mountain road: a rock wall uphill, a rail or a parapet downhill. openLeft: where the left side looks down on the pond, so it
  // stays open rails ([rails, no rock])
  mountain: { from: 1505, to: 3590, openLeft: [[1575, 1865], [1580, 1860]] },
  puddles: [1120, 1300, 1405, 1540],               // two stretches with puddles in the road, before and after the crossing

  // ---------------------------------------------------------------- the river (waterway.js, track.js)
  river: {
    dir: -1,                                                 // +1: the old way (falls inside the loop); -1: flipped (falls to the right)
    Q: 52,                                                   // m^3/s: high water (his "fast, high-flowing river")
    upper: { slope: 0.016, from: -235, half: 7.5, depth: 1.4, ramp: 75 },   // the stream on its shelf; springs at `from`, the shelf rising over `ramp` m
    fall: { u: -44, drop: 10, width: 17 },                    // the lip (u), its height over the pool, the sheet's width
    pool: { u: -35, r: 12, depth: 3.4 },                     // the plunge pool: centre, radius, depth in the middle
    reach: { half: 12, depth: 1.9, rise: 0.05 },             // from the pool to the bridge; surface `rise` over the bridge
    spill: 0.45,                                             // m down from the deck's river to the channel below it
    down: { slope: 0.006, half: 9, depth: 1.5 },
    pond: { u0: 60, u1: 182, half: 31, depth: 3.0, field: 18, fade: 20, from: 46 },
    outlet: { u1: 197 },
    bank: 0.25,                                              // land rise per metre beyond a channel's edge
    keepPool: [3.5, 10],                                      // m off a road's boundary where the pool's shaping fades in (the rest: 22-40)
  },
  // the water on the road at the crossing (what it is and why 6 mm: track.js)
  roadWater: { depth: 0.006, refSlope: 0.023, minSlope: 0.006, maxDepth: 0.0066,
    from: -14, to: 90, fadeLow: 8, fadeHigh: 12 },

  // ---------------------------------------------------------------- trees (vegplace.js)
  jungle: { from: 690, full: 905, thin: 1120, to: 1230 },   // young trees from `from`, full jungle from `full`, thinning from `thin`, gone by `to`
  views: [1672, 1702, 1732, 1762, 1792, 1822],     // points on the climb that look down on the pond: no tree in between

  // ---------------------------------------------------------------- farms and houses past the edges (fill.js)
  chautari: [2560, 1540],                          // the porters' rest platforms with a big tree: on the pass and on the climb
  noFarms: [[620, 1190]],                          // the village houses and then the jungle hold this stretch

  // where the car stands for the garage: metres round the lap, and which way the camera looks at it first (degrees from east, 90 = north).
  // The summit, with the Himalaya behind it
  garage: [2620, 78],

  // the first house (Dec 24): its gate on the summit straight, on the right, the Himalaya behind it (homestead.js: everything of it)
  home: { at: 2682.8, side: -1 },
  // every road past the lap: the highway round the land and the roads that join it (net.js; written by tools/world/make_net.py)
  roads: NET_ROADS, rivers: RIVERS, wild: WILD, cliffs: CLIFFS, falls: FALLS, dry: DRY,

  // the names on the big map: [words, metres round the lap (or [a road past the lap, the share of its length]), metres to the left of the road there (- : to the right), 1 always there, 2 and 3 as one zooms in]
  names: [['Your house', 2683, -104, 1], ['Old city', 4060, 118, 1], ['Nayasari', ['Naya Sahar marg', 0.5], -70, 1], ['Jungle', 960, 165, 1], ['Summit', 2830, 66, 2], ['River crossing', 1300, -128, 2], ['Switchbacks', 2230, -78, 2], ['Market', 690, -92, 3], ['The Drop', 3110, 120, 3]],

  // names for the benchmark lap's places (the last one that starts at or before the car)
  spots: [[0, 'city'], [601, 'gate and market'], [850, 'jungle'], [1130, 'river crossing'], [1450, 'climb'], [2364, 'summit'],
    [3056, 'descent'], [3701, 'old city']],
};
