// The cars there are, and their setups. A new car: docs/NEW_CAR.md; a new setup: docs/NEW_SETUP.md. One line each below.
// The first is the one the game starts with. hidden: true keeps it out of the player's sight (it opens with its name in the address);
// trial: true: not a finished car, only there to try something with, so the tests of a finished car's looks leave it out.
export const CARS = [
  { id: 'sabre', file: 'sabre_wrs.js', title: 'Sabre WRS', line: 'All-wheel-drive saloon, 271 hp, six gears by hand' },
  { id: 'roadster', file: 'mx5_nd2.js', title: 'Roadster', line: 'Rear-wheel-drive two-seater, 181 hp', hidden: true, trial: true },
];
// id 'stock' is every car as its own file has it, and needs no file
export const SETUPS = [
  { car: 'sabre', id: 'mountain', file: 'sabre_mountain.js' },
  { car: 'sabre', id: 'slide', file: 'sabre_slide.js' },
];
