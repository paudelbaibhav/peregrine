// What can be played, as the cards of the start screen: Play shows GAMES, and a game shows its own list. One line here is one card.
// What an entry does when its drive starts is startMode in main.js, under the same id; its own rows in the pause menu are pauseRows there; its picture is ui/art.js.
//   off: a card that is shown but can't be picked; tag: a word in its corner
export const GAMES = [
  { id: 'sim', title: 'Simulation', line: 'Real physics. The car grips, slides and breaks like a real one.', art: 'car', page: 'sim' },
  { id: 'race', title: 'Race', line: 'Not ready yet.', art: 'flag', off: true, tag: 'Later' },
];
// Simulation: the first is the one a new player starts on
export const SIM = [
  { id: 'free', title: 'Free drive', line: 'The whole road, no clock.', art: 'road' },
  { id: 'lap', title: 'Time lap', line: 'The whole lap or a short run, against your best and three medals.', art: 'lap' },
];
export const modeOf = (id) => SIM.find((m) => m.id === id) || SIM[0];
