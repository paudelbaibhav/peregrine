# The places and their names

Dec 27, 2026. His words: "we should change the name of our map cities as well, because like Karnali, Rajmarg, and those things are like real names, so we cannot use it. We are referencing it and not directly using it."
Every place a player reads about has a made-up name that only sounds like the valley. Each new one was looked for on the web first; none turned up as a known place (a look, not a legal check). Ids, saves, money and best times are as they were.

| Was | Is now | In Nepali | What it is |
|---|---|---|---|
| Bhaktapur, Nepal | **Bhaktarpur** | भक्तारपुर | the world, on the first screen and the map |
| Naya Sahar | **Nayasari** | नयासरी | the new city, its track, its streets (Nayasari marg) |
| Karnali | **Karnavi** | कर्णवी | the big river, the tall bridge (Karnavi Pul), its roads, its track |
| Rajmarg | **Rajbato** | राजबाटो | the highway round the land |
| Nagbeli | **Nagveli** | नागवेली | the hill of twelve hairpins, its road and track |
| Chiya Bari, Chiya road, Chiya lane | **Chiyali Bari**, Chiyali road, Chiyali lane | चियाली बारी | the tea gardens |
| Surung | **Suranti** | सुरन्ती | the track through the long tunnel |
| Baluwa Kholsa, Baluwa road, north, cut | **Baluri Kholsa**, Baluri road, north, cut | बालुरी खोल्सा | the sand canyon |
| Jharana | **Jharani** | झरनी | the waterfall, its road and track |
| Jhulunge Pul, Jhulunge road | **Jhulunti Pul**, Jhulunti road | झुलुन्ती पुल | the hanging bridge |
| Tudal road | **Tulari road** | | a street of the new city |
| Phewa blue | **Lake blue** | | a paint colour |
| Tilicho turquoise | **Glacier turquoise** | | a paint colour |
| Raising the Himalaya | **Raising the mountains** | | while the game loads |

Shop and house boards: Bhaktapur Sweets is **Bhaktarpur Sweets**, Manakamana Fancy **Manpasand Fancy**, Trishuli Travels **Yatri Travels**, Hiunchuli Trade Centre **Hiun Trade Centre**, Dhaulagiri Tower **Neelgagan Tower**, Naya Sahar Mall and Plaza **Nayasari Mall** and **Plaza**.

The names a driver gets in a room with friends: the nineteen that were real lakes, rivers, towns and peaks are animals, birds, trees and weather now (Chituwa, Baaz, Bijuli, Badal, Hiun, Kasturi, Mayur, Putali, Junkiri, Arna, Ghoral, Kafal, Lokharke, Bagh, Kalij, Simal, Dhukur, Garud, Chyakhura).

Kept, because they are ordinary words and no names: Old city (Purano Sahar), Summit (Shikhar), Jungle, Galli (alley), Bazar marg, Mandir road (temple), Purba and Pashchim road (east, west), Nadi (river), Khola (stream), Khet lane (field), Danda (hill), Gaun (village). The credits still name the Himalaya: the makers of the height data ask for that sentence.

## Still said aloud with the old name

Four of the grandfather's recordings, until the voices are made anew after the story is rewritten. The words on the screen are the new ones already.

| Recording | What is heard |
|---|---|
| `nayasahar` | नयाँ सहर (Naya Sahar) |
| `karnali` | कर्णाली पुल (the Karnali bridge) |
| `nagbeli` | नागबेली (Nagbeli) |
| `baluwa` | बालुवा खोल्सा (Baluwa Kholsa) |

`surung`, `jharana`, `jhulunge` and `chiyabari` say only the ordinary words for a tunnel, a waterfall, a hanging bridge and a tea garden.

## Where they stand

What is shown for a road: `called` in `worlds/bhaktapur/world.js` (the road's own name in `roads.js` is what the files find it by, and stays). The tracks: `routes` there. The boards beside the roads: `netsigns.js`. The shops: `propsmat.js`, `nayamesh.js`. `node test/names.mjs` fails when an old name comes back where a player could read it.
