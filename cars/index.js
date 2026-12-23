// The cars there are, and their setups. A new car: docs/NEW_CAR.md; a new setup: docs/NEW_SETUP.md. One line each below.
// The first is the one the game starts with. hidden: true keeps it out of the player's sight (it opens with its name in the address);
// side: its outline for its card in the menu and the garage, made from its model by tools/ui/side_shape.py (without one the card shows only its name).
// trial: true: not a finished car, only there to try something with, so the tests of a finished car's looks leave it out.
export const CARS = [
  { id: 'sabre', file: 'sabre_wrs.js', title: 'Sabre WRS', line: 'All-wheel-drive saloon, 271 hp, six gears by hand',
    side: {body: 'M30 119L32 116L36 114L38 112L39 75L39 70L41 69L61 69L73 67L148 42L150 40L151 37L153 36L170 36L188 34L206 33L245 34L268 36L286 40L293 42L319 55L364 77L370 78L378 82L382 82L405 84L442 88L445 89L450 94L466 97L482 103L489 108L491 109L493 114L496 117L496 153L497 155L497 157L496 158L495 160L490 162L442 162L439 161L438 158L431 156L407 148L402 148L372 158L369 159L368 162L366 164L360 164L355 166L184 166L178 164L172 164L170 162L170 158L162 155L150 152L105 152L101 154L101 157L98 159L78 154L38 154L36 152L34 150L31 143L30 138L30 120Z', glass: 'M146 66L147 64L150 62L164 55L166 56L170 58L171 55L172 52L182 49L198 46L210 44L225 44L228 45L229 47L234 74L234 76L233 78L230 78L185 75L178 74L173 70L170 72L166 73L150 69L146 68L146 66ZM244 46L245 45L248 44L262 45L274 47L288 50L303 56L308 59L316 63L322 68L327 69L340 75L350 81L352 84L352 85L351 86L347 86L326 85L323 84L320 82L319 82L316 84L311 84L253 80L250 78L249 76L244 49Z', wheels: [[136, 147, 33], [404, 147, 33]], box: [540, 180]} },
  { id: 'roadster', file: 'mx5_nd2.js', title: 'Roadster', line: 'Rear-wheel-drive two-seater, 181 hp', hidden: true, trial: true },
];
// id 'stock' is every car as its own file has it, and needs no file
export const SETUPS = [
  { car: 'sabre', id: 'mountain', file: 'sabre_mountain.js' },
  { car: 'sabre', id: 'slide', file: 'sabre_slide.js' },
];
