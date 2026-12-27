// The story's plan (Dec 27, 2026: Kaji and Kriti, five parts): what comes after what, who the people are, and where on a drive which words are said. The words themselves are all in script.js; the drives in drives.js; the rules that play it in story.js.
//   a step is one of   { film: 'f_start' }                                        a film (story/films)
//                      { drive: 'eggs', first, then }                            a drive; first: said standing, before its page opens; then: said standing, when it is done
//                      { jobs: [...], need: 2 }                                  any two of these; the same list further down with a larger number goes on where it was left
//                      { call: 'call_idea' }                                     the telephone, while you drive
//                      { buy: true, jobs: [...] }                                another car: one that you buy, or any other of yours that you come in
import { SCRIPT } from './script.js';

// who they are: name, what they are to you, and whose drawing it is (story/faces/<id>.webp, tools/story/faces.py); without the third they have none
export const PEOPLE = {
  kaji: ['Kaji', 'your father', 1], kriti: ['Kriti', 'you', 1], hari: ['Hari', 'mechanic at the track', 1], riya: ['Riya', 'your friend', 1], phulmaya: ['Phulmaya', 'tea shop at the market', 1], bikram: ['Bikram', 'he paid for a race car once', 1],
  tara: ['Tara', 'racing driver', 1], prashant: ['Prashant', 'delivery app', 1], nirmala: ['Sister Nirmala', 'nurse', 1], pema: ['Pema', 'from across the bridge', 1], samundra: ['Samundra', 'TV station', 1], oldman: ['The milk farmer', 'by the fields', 1],
  maya: ['Maya'], purnika: ['Purnika'], siddharth: ['Siddharth'], karuna: ['Karuna'], radil: ['Radil'], usukta: ['Usukta'], utsav: ['Utsav'], sushil: ['Sushil'], speaker: ['Loudspeaker'], clerk: ['At the table'], cards: ['A card player'], neighbours: ['Neighbours'], friends: ['Friends'],
  boy: ['A boy'], mother: ['His mother'], teaboy: ['Tea boy'], radio: ['Radio'], oldwoman: ['An old woman'],
};
const WORK = ['samundra', 'siddharth', 'purnika', 'karuna', 'radil', 'usukta'], MORE = ['milk', 'curd', 'tea', 'bridge'], DIG = ['photo', 'bikram', 'pema'], QUIET = ['awake', 'garlands'];
export const PARTS = [
  { title: 'The bridge', who: ['kaji', 'kriti'], about: 'Number seven is eight seconds ahead when his telephone rings.', steps: [{ film: 'f_start' }, { film: 'f_call' }, { drive: 'kajirace' }, { film: 'f_bridge' }, { drive: 'kajihome' }, { film: 'f_hospital_drive' }, { film: 'f_hospital' }, { film: 'f_secret' }, { film: 'f_gift' }, { drive: 'firstdrive' }, { film: 'f_arrive' },
    { call: 'call_idea' }, { call: 'call_rules' }, { drive: 'eggs' }, { drive: 'momo' }, { jobs: WORK, need: 2 }, { call: 'call_tyres' }, { call: 'call_tyres2' }, { jobs: WORK, need: 4 }, { drive: 'tararide', then: 'talk_tararide' }] },
  { title: 'Saturdays', who: ['kriti', 'riya', 'tara'], about: 'On weekdays you drive slowly. On Saturdays you are somebody called Maya.', steps: [{ call: 'call_saturday' }, { drive: 'first', first: 'talk_gate' }, { call: 'call_food' }, { jobs: MORE, need: 1 }, { call: 'call_temple' }, { jobs: MORE, need: 2 }, { call: 'call_second' }, { buy: true, jobs: MORE }, { call: 'call_bought' },
    { drive: 'second' }, { jobs: MORE, need: 3 }, { drive: 'third', then: 'talk_corner' }, { call: 'call_garage' }, { drive: 'workshop', first: 'talk_seven' }] },
  { title: 'Number seven', who: ['hari', 'bikram', 'pema'], about: 'There is a number under the paint of your car, and nobody wants to talk about it.', steps: [{ call: 'call_ask' }, { jobs: DIG, need: 3 }, { call: 'call_job' }, { drive: 'tape', first: 'talk_tape' }, { drive: 'angry' }, { drive: 'nirmala' }] },
  { title: 'Home', who: ['kaji', 'kriti'], about: 'He has read the paper. He is waiting in the yard.', steps: [{ call: 'call_home' }, { drive: 'home', first: 'talk_fight' }, { call: 'call_quiet' }, { jobs: QUIET, need: 2 }, { drive: 'truth' }, { call: 'call_cup' }, { call: 'call_place' }, { drive: 'signin', first: 'talk_sign' }] },
  { title: 'This time, don\u2019t stop', who: ['kriti', 'kaji', 'tara'], about: 'The same road, the same bridge, the same number.', steps: [{ call: 'call_alone' }, { drive: 'one' }, { drive: 'two' }, { drive: 'three' }, { call: 'call_broken' }, { call: 'call_helmet' }, { drive: 'final' }, { film: 'f_end' }] },
];

// ---------- what is said on a drive. road: [where, scene, from, to]: at that share of the way (0: while 3, 2, 1 counts) these lines of a scene, one after the other; without from and to: all of it
//   ask: on its page; bye: under the pay, and `sad`, the other one, when it went badly (story/play.js says when); won, lost: a race. [scene, line]
const S = (id, road, more = {}) => ({ ask: SCRIPT['ask_' + id] ? ['ask_' + id, 1] : null, road: road || (SCRIPT['ride_' + id] ? [[0.08, 'ride_' + id]] : []), bye: SCRIPT['bye_' + id] ? ['bye_' + id, 1] : null, ...more });
export const SAID = {
  kajirace: S('', [[0.05, 'ride_kaji', 1, 3], [0.27, 'ride_kaji', 4, 4], [0.4, 'ride_kaji', 5, 10]]), kajihome: S('', [[0.12, 'ride_home']]), firstdrive: S('', [[0.12, 'call_showoff']]),
  eggs: S('eggs', [[0.08, 'ride_eggs', 1, 2], [0.4, 'ride_eggs', 3, 5]], { sad: ['bye_eggs', 2] }), momo: S('momo', [], { ask: ['ask_momo', 1], more: ['ask_momo', 2], sad: ['bye_momo', 2] }), samundra: S('samundra'), siddharth: S('siddharth', [[0.18, 'ride_siddharth', 1, 2], [0.55, 'ride_siddharth', 3, 4]]), purnika: S('purnika', [[0.12, 'ride_purnika', 1, 2], [0.6, 'ride_purnika', 3, 3]]),
  karuna: S('karuna', [[0.2, 'ride_karuna']]), radil: S('radil', [[0.25, 'ride_radil']]), usukta: S('usukta', [[0.25, 'ride_usukta']]), tararide: S('tararide', [], { more: ['ask_tararide', 2, 3] }),
  first: S('', [[0, 'race_first', 1, 1], [0.3, 'race_first', 2, 2]], { won: ['race_first', 3], lost: ['race_first', 4] }), milk: S('milk', [[0.3, 'ride_milk']]), curd: S('curd', [[0.3, 'ride_curd']]), tea: S('tea', [[0.35, 'ride_tea']]), bridge: S('first', [[0.3, 'ride_first']]),
  second: S('', [[0, 'race_second', 1, 1], [0.12, 'race_second', 2, 2]], { won: ['race_second', 3], lost: ['race_second', 4] }), third: S('', [[0, 'race_third', 1, 1], [0.52, 'race_third', 2, 2]], { lost: ['race_second', 4] }),
  photo: S('photo', [[0.06, 'ride_photo']]), bikram: S('bikram', [[0.06, 'ride_bikram', 1, 3], [0.42, 'ride_bikram', 4, 7]]), pema: S('pema', [[0.05, 'ride_pema']]), angry: S('', [[0.15, 'race_angry', 1, 1]], { won: ['race_angry', 2], lost: ['race_first', 4] }), nirmala: S('nirmala', [[0.05, 'ride_nirmala']]),
  awake: S('awake', [[0.35, 'ride_awake']]), garlands: S('garlands', [[0.2, 'ride_garlands']]), truth: S('truth', [[0.04, 'ride_truth']]),
  one: S('', [[0, 'race_one', 1, 1]], { won: ['race_one', 2], lost: ['race_one', 3] }), two: S('', [[0, 'race_two', 1, 2]], { won: ['race_two', 3], lost: ['race_first', 4] }), three: S('', [[0, 'race_three', 1, 4]], { lost: ['race_one', 3] }),
  final: S('', [[0.012, 'ride_final', 1, 4], [0.3, 'ride_final', 5, 8], [0.74, 'ride_final', 9, 9], [0.9, 'ride_final', 10, 11]], { won: ['race_final', 1], lost: ['race_final', 2] }),
};
// a line of the script -> { who, ne, en, id: its recording }
export const lineOf = (scene, n) => { const l = SCRIPT[scene] && SCRIPT[scene][n - 1]; return l ? { who: l[0], ne: l[1], en: l[2], id: `${scene}_${n}` } : null; };
export const linesOf = (scene, from = 1, to = null) => { const L = SCRIPT[scene] || [], out = []; for (let n = from; n <= (to ?? L.length); n++) out.push(lineOf(scene, n)); return out.filter(Boolean); };
export const nameOf = (who) => (PEOPLE[who] ? PEOPLE[who][0] : who), roleOf = (who) => (PEOPLE[who] && PEOPLE[who][1]) || '', hasFace = (who) => !!(PEOPLE[who] && PEOPLE[who][2]);
