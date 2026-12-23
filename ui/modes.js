// What can be played, as the cards of the start screen: Play shows GAMES, and a game shows its own list (Race: Career, and what Career holds). One line here is one card.
// What an entry does when its drive starts is startMode in main.js, under the same id; its own rows in the pause menu are pauseRows there; its picture is ui/art.js.
//   off: a card that is shown but can't be picked; tag: a word in its corner
export const GAMES = [
  { id: 'sim', title: 'Simulation', line: 'The road as you like it: drive freely or against the clock.', art: 'car', page: 'sim' },
  { id: 'race', title: 'Race', line: 'Career. Free play for now, the rest comes later.', art: 'flag', page: 'race' },
];
// Simulation: the first is the one a new player starts on
export const SIM = [
  { id: 'free', title: 'Free drive', line: 'The whole road, no clock.', art: 'road' },
  { id: 'lap', title: 'Time lap', line: 'The whole lap or a short run, against your best and three medals.', art: 'lap' },
];
// Race: Career, and in it Free play for now (Dec 23: "this one for just checking the car mechanism"). name: what it is called outside its own cards;
// race: under the Race card (`racing` in main.js). How the car drives is a setting for the whole game, not the card's (Settings, Gameplay, Easy driving)
export const RACES = [{ id: 'career', title: 'Career', line: 'Free play for now. The rest comes later.', art: 'flag', page: 'career' }];
export const CAREER = [{ id: 'play', title: 'Free play', name: 'Race, free play', line: 'The whole road, no clock. Try how the car drives.', art: 'road', race: true }];
export const MODES = [...SIM, ...CAREER];
export const modeOf = (id) => { const m = MODES.find((x) => x.id === id) || SIM[0]; return m.name ? { ...m, title: m.name } : m; };
// the screens that lead to it from the title, for coming back to its garage
export const pathOf = (id) => (modeOf(id).race ? ['play', 'race', 'career'] : ['play', 'sim']);
