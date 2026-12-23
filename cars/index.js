// The cars there are, and their setups. A new car: docs/NEW_CAR.md; a new setup: docs/NEW_SETUP.md. One line each below.
// The first is the one the game starts with. hidden: true keeps it out of the player's sight (it opens with its name in the address);
// side: its outline for its card in the menu and the garage, made from its model by tools/ui/side_shape.py (without one the card shows only its name).
// trial: true: not a finished car, only there to try something with, so the tests of a finished car's looks leave it out.
// numbersOnly: true: a car that has its driving numbers and no body yet; only the physics tests can drive it.
export const CARS = [
  { id: 'sabre', file: 'sabre_wrs.js', title: 'Sabre WRS', line: 'All-wheel-drive saloon, 271 hp, six gears by hand',
    side: {body: 'M30 119L32 116L36 114L38 112L39 75L39 70L41 69L61 69L73 67L148 42L150 40L151 37L153 36L170 36L188 34L206 33L245 34L268 36L286 40L293 42L319 55L364 77L370 78L378 82L382 82L405 84L442 88L445 89L450 94L466 97L482 103L489 108L491 109L493 114L496 117L496 153L497 155L497 157L496 158L495 160L490 162L442 162L439 161L438 158L431 156L407 148L402 148L372 158L369 159L368 162L366 164L360 164L355 166L184 166L178 164L172 164L170 162L170 158L162 155L150 152L105 152L101 154L101 157L98 159L78 154L38 154L36 152L34 150L31 143L30 138L30 120Z', glass: 'M146 66L147 64L150 62L164 55L166 56L170 58L171 55L172 52L182 49L198 46L210 44L225 44L228 45L229 47L234 74L234 76L233 78L230 78L185 75L178 74L173 70L170 72L166 73L150 69L146 68L146 66ZM244 46L245 45L248 44L262 45L274 47L288 50L303 56L308 59L316 63L322 68L327 69L340 75L350 81L352 84L352 85L351 86L347 86L326 85L323 84L320 82L319 82L316 84L311 84L253 80L250 78L249 76L244 49Z', wheels: [[136, 147, 33], [404, 147, 33]], box: [540, 180]} },
  { id: 'roadster', file: 'mx5_nd2.js', title: 'Roadster', line: 'Rear-wheel-drive two-seater, 181 hp', hidden: true, trial: true },
  // The twenty racing cars (docs/CARS.md). Each has its driving numbers; one is taken out of hiding when its body, cabin, sound and damage are complete.
  { id: 'talwar', file: 'talwar_v10.js', title: 'Talwar V10', line: 'All-wheel-drive V10 supercar, 600 hp, 7 gears',
    side: {body: 'M49 88L50 87L53 86L81 86L99 85L119 82L124 80L130 79L135 78L141 77L147 75L151 75L157 73L162 72L168 71L174 71L179 69L211 64L224 64L247 64L270 66L286 70L315 80L323 81L330 86L367 99L374 99L377 100L396 100L407 101L414 103L428 108L443 114L474 127L480 131L483 135L486 139L488 146L490 158L492 162L492 164L492 165L491 166L486 168L439 167L436 166L435 162L433 163L431 163L404 148L399 148L377 159L370 163L366 163L366 166L363 168L178 168L174 167L166 166L165 158L142 146L138 146L133 148L133 166L131 166L130 150L108 161L108 166L107 166L99 167L72 165L63 162L62 161L61 160L60 150L57 144L55 138L55 96L53 94L50 92L49 89Z', glass: 'M192 80L193 79L196 78L208 76L211 78L213 81L213 83L212 85L208 85L196 83L193 82L192 81ZM219 79L220 77L224 76L242 76L250 77L264 77L282 80L300 86L311 90L315 92L315 93L313 94L307 94L296 93L224 87L222 86L220 84L219 81Z', wheels: [[139, 145, 35], [401, 147, 33]], box: [540, 180]} },
  { id: 'falcata', file: 'falcata_v8.js', title: 'Falcata V8', line: 'Rear-drive turbo V8 supercar, 660 hp, 7 gears',
    side: {"body": "M43 91L44 89L47 88L59 88L93 84L114 83L119 82L123 81L130 79L134 78L141 76L146 76L152 73L172 68L208 60L232 58L251 59L266 60L289 65L319 77L321 77L324 74L328 75L332 78L333 82L334 83L363 95L369 95L374 96L398 96L416 98L434 101L450 107L463 114L478 125L487 131L490 134L492 137L496 146L497 150L497 160L499 161L500 163L500 163L498 166L494 168L443 168L439 166L438 162L436 162L434 162L405 147L401 147L372 162L366 162L366 166L363 168L176 168L172 166L166 166L166 160L140 146L136 146L132 148L132 166L130 166L130 149L106 162L103 162L101 161L101 166L100 166L97 166L92 165L82 166L66 163L54 160L50 157L50 150L46 142L44 133L44 97L43 94Z", "glass": "M189 78L192 76L198 74L205 72L210 72L212 72L214 74L216 80L216 82L214 83L211 83L194 81L190 80L189 79ZM221 73L222 72L223 72L234 72L243 71L251 72L262 72L268 74L273 74L288 77L302 82L316 87L322 90L322 91L320 92L304 91L229 85L225 84L223 82L221 76Z", "wheels": [[138, 145, 35], [403, 146, 34]], "box": [540, 180]} },
  { id: 'degen', file: 'degen_6r.js', title: 'Degen 6R', line: 'Rear-engined flat six, revs to 9,000, 505 hp, 7 gears', hidden: true, trial: true, numbersOnly: true },
  { id: 'nodachi', file: 'nodachi_t6.js', title: 'Nodachi T6', line: 'Big all-wheel-drive turbo coupe, 560 hp, 6 gears', hidden: true, trial: true, numbersOnly: true },
  { id: 'tanto', file: 'tanto_s6.js', title: 'Tanto S6', line: '1990s turbo straight six, 325 hp, 6 gears', hidden: true, trial: true, numbersOnly: true },
  { id: 'bowie', file: 'bowie_v8.js', title: 'Bowie V8', line: 'American V8 coupe, 525 hp, 6 gears', hidden: true, trial: true, numbersOnly: true },
  { id: 'claymore', file: 'claymore_v12.js', title: 'Claymore V12', line: '1990s V12, you sit in the middle, 620 hp, 6 gears', hidden: true, trial: true, numbersOnly: true },
  { id: 'flamberge', file: 'flamberge_16.js', title: 'Flamberge 16', line: 'Sixteen cylinders, four turbos, 420 km/h, 1480 hp, 7 gears', hidden: true, trial: true, numbersOnly: true },
  { id: 'khukuri', file: 'khukuri_rally.js', title: 'Khukuri 4x4', line: 'Little rally car, 205 hp, 5 gears', hidden: true, trial: true, numbersOnly: true },
  { id: 'kunai', file: 'kunai_s4.js', title: 'Kunai S4', line: 'Light turbo coupe that loves to slide, 245 hp, 6 gears', hidden: true, trial: true, numbersOnly: true },
  { id: 'glaive', file: 'glaive_v8.js', title: 'Glaive V8', line: '1960s endurance racer, 485 hp, 4 gears', hidden: true, trial: true, numbersOnly: true },
  { id: 'kaiken', file: 'kaiken_s3.js', title: 'Kaiken S3', line: 'Short modern turbo coupe, 335 hp, 8 gears', hidden: true, trial: true, numbersOnly: true },
  { id: 'zweihander', file: 'zweihander_v12.js', title: 'Zweihander V12', line: 'Big all-wheel-drive V12, 690 hp, 7 gears', hidden: true, trial: true, numbersOnly: true },
  { id: 'spadone', file: 'spadone_v12.js', title: 'Spadone V12', line: 'Front-engined V12 grand tourer, 790 hp, 7 gears', hidden: true, trial: true, numbersOnly: true },
  { id: 'naginata', file: 'naginata_v10.js', title: 'Naginata V10', line: 'Front-engined V10 that screams, 550 hp, 6 gears', hidden: true, trial: true, numbersOnly: true },
  { id: 'halberd', file: 'halberd_v6.js', title: 'Halberd V6', line: 'Turbo V6 racer for the road, 650 hp, 7 gears', hidden: true, trial: true, numbersOnly: true },
  { id: 'dirk', file: 'dirk_v8.js', title: 'Dirk V8', line: 'Light carbon turbo V8, 710 hp, 7 gears', hidden: true, trial: true, numbersOnly: true },
  { id: 'kodachi', file: 'kodachi_r6.js', title: 'Kodachi R6', line: '1990s all-wheel-drive turbo six, 325 hp, 6 gears', hidden: true, trial: true, numbersOnly: true },
  { id: 'bodkin', file: 'bodkin_s.js', title: 'Bodkin S', line: 'Tiny, very light track car, 255 hp, 6 gears', hidden: true, trial: true, numbersOnly: true },
  { id: 'broadsword', file: 'broadsword_v8.js', title: 'Broadsword V8', line: 'Front-engined turbo V8, 505 hp, 8 gears', hidden: true, trial: true, numbersOnly: true },
];
// id 'stock' is every car as its own file has it, and needs no file
export const SETUPS = [
  { car: 'sabre', id: 'mountain', file: 'sabre_mountain.js' },
  { car: 'sabre', id: 'slide', file: 'sabre_slide.js' },
];
