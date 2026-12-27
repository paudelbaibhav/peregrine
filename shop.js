// The cars you own, and what the others cost (Dec 24: "They start with a few basic cars. They buy the others with money from missions"; the yes to the plan: "Yes, build it").
// THE ONE PLACE for a price: CARS_AT. A new car in cars/index.js needs a line here (test/shop.mjs says so). The money itself is in the wallet (missions.js); the pages are ui/garage.js.
// Plain logic (tested in Node). car.js asks it which car the game may open with, so it reads nothing of the game but this list.

// id: [class, price in Rs]. 0: yours from the start. The class is the car's own power by the rule in missions.js (classOf): written down here because a car's file is only fetched
// when it is looked at; test/shop.mjs holds the two together. How long each takes to earn: node tools/missions/prices.mjs
export const CARS_AT = {
  sabre: ['A', 0], khukuri: ['A', 0], kunai: ['A', 0], bodkin: ['A', 40000], tanto: ['A', 50000], kodachi: ['A', 60000], kaiken: ['A', 75000],
  bowie: ['B', 90000], broadsword: ['B', 120000], glaive: ['B', 150000], nodachi: ['B', 190000], degen: ['B', 230000], naginata: ['B', 270000],
  talwar: ['C', 300000], halberd: ['C', 450000], falcata: ['C', 550000], zweihander: ['C', 650000], dirk: ['C', 800000], claymore: ['C', 1000000], spadone: ['C', 1200000], flamberge: ['C', 2000000],
};
const RANK = 'ABC', KEY = 'peregrine.cars';

// Kept in the browser, apart from the wallet ('peregrine.cars': { cars: [ids that were bought], all: every car open for trying, last: the car of your own you drove last }), so that an older version of the
// game, which rewrites the wallet in its own way, loses none of them. Two pages of the game open at once share it.
export function createShop({ store = () => localStorage, list = CARS_AT } = {}) {
  let W = { cars: [], all: false, last: null };
  const read = () => { try { const o = JSON.parse(store().getItem(KEY)); if (o && typeof o === 'object') W = { cars: Array.isArray(o.cars) ? [...new Set(o.cars.filter((x) => typeof x === 'string'))] : [], all: o.all === true, last: typeof o.last === 'string' ? o.last : null }; } catch { /* storage blocked, or not ours: what this page knows stands */ } return W; };
  const save = () => { try { store().setItem(KEY, JSON.stringify(W)); } catch { /* storage blocked: it lasts until the page is closed */ } };
  read(); const ids = Object.keys(list), owns = (id) => !!list[id] && (list[id][1] === 0 || W.cars.includes(id));
  const S = {
    owns, price: (id) => (list[id] ? list[id][1] : 0), classOf: (id) => (list[id] ? list[id][0] : null), get count() { return ids.filter(owns).length; }, free: ids.filter((id) => list[id][1] === 0).length,
    // may this car be driven? (one that is not in the list is a car for trying, reached by the address alone)
    open: (id) => W.all || !list[id] || owns(id),
    // is a class of missions open? A from the start, B and C with a car of that class; a car above it opens it too
    opens: (cls) => W.all || cls === 'A' || ids.some((id) => owns(id) && RANK.indexOf(list[id][0]) >= RANK.indexOf(cls)),
    // the cheapest car of a class that you could buy; null: they are all yours
    cheapest: (cls) => ids.filter((id) => list[id][0] === cls && !owns(id)).sort((a, b) => list[a][1] - list[b][1])[0] || null,
    // the dearest car that the money reaches now and did not before
    reached: (before, now) => (W.all ? null : ids.filter((id) => !owns(id) && list[id][1] > before && list[id][1] <= now).sort((a, b) => list[b][1] - list[a][1])[0] || null),
    // in the order they stand in the garage: yours from the start, then by their price
    sort: (cars) => cars.map((c, i) => [c, i]).sort(([a, i], [b, j]) => S.price(a.id) - S.price(b.id) || i - j).map(([c]) => c),
    // -> 'bought', or why not: 'yours' (twice is never paid), 'short' (of money), 'none' (not for sale)
    buy(id, wallet) {
      read(); if (!list[id]) return 'none'; if (owns(id)) return 'yours'; if (!wallet.pay(list[id][1])) return 'short'; W.cars.push(id); save(); return 'bought';
    },
    // one that is given, for nothing (the story: story/play.js). -> was it new
    give(id) { read(); if (!list[id] || owns(id)) return false; W.cars.push(id); save(); return true; },
    // the switch in Settings, Gameplay: every car and class open, for trying. What you bought and your money stay as they are
    get all() { return W.all; }, set all(on) { read(); W.all = !!on; save(); },
    // the car of your own you drove last: the one you get back when a car that is not yours goes
    drove(id) { if (!owns(id) || W.last === id) return; read(); W.last = id; save(); },
    get own() { return owns(W.last) ? W.last : ids.find(owns); },
  };
  return S;
}
export const shop = createShop();
