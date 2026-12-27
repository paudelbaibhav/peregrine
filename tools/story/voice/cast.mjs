// Who speaks with which of Google's ready voices, and which two share one recording (one request takes two speakers). Writes ask.json, which the GitHub job speaks (.github/workflows/story-voices.yml).
//   node tools/story/voice/cast.mjs <takes to speak now, by commas, or -> <takes in takes/ to listen to again>
// The style is his pick of Dec 27, "Call 1 is best": quiet, ordinary, no overacting; a few words of style for each line, never long directions; "!" becomes "।" so that no voice jumps.
import fs from 'node:fs'; import { SCRIPT, CROWD } from '../../../story/script.js';
export const VOICES = {
  kaji: ['Umbriel', 'quiet, casual'], maya: ['Achernar', 'quiet, casual'], kriti: ['Leda', 'casual, natural'], hari: ['Iapetus', 'casual, on a race radio'], riya: ['Aoede', 'casual, lively'], bikram: ['Algenib', 'low, casual'], phulmaya: ['Gacrux', 'casual'], speaker: ['Rasalgethi', 'a loudspeaker, plain'],
  utsav: ['Sadachbia', 'casual'], sushil: ['Schedar', 'casual'], tara: ['Kore', 'calm, casual'], prashant: ['Achird', 'friendly, busy, casual'], nirmala: ['Vindemiatrix', 'quiet, soft'], purnika: ['Sulafat', 'casual'], samundra: ['Zubenelgenubi', 'casual'], siddharth: ['Enceladus', 'sleepy'], karuna: ['Despina', 'casual'], pema: ['Pulcherrima', 'an old woman, slow'], usukta: ['Erinome', 'casual, dry'], radil: ['Puck', 'casual'],
};
// small parts, spoken by somebody of the cast in another way
export const AS = { boy: ['riya', 'a small boy, calling out'], teaboy: ['riya', 'a small boy, busy'], mother: ['purnika', 'a mother, calling out'], radio: ['speaker'], clerk: ['speaker'], cards: ['sushil'], oldman: ['utsav'], oldwoman: ['pema'], neighbours: ['purnika'], friends: ['purnika'] };
export const TAKES = { t1: ['kaji', 'maya'], t2: ['kriti', 'hari'], t3: ['riya', 'bikram'], t4: ['phulmaya', 'speaker'], t5: ['utsav', 'sushil'], t6: ['tara', 'kaji'], t7: ['nirmala', 'purnika'], t8: ['prashant', 'pema'], t9: ['karuna', 'samundra'], t10: ['usukta', 'siddharth'], t11: ['radil', 'maya'], t12: ['kaji', 'maya'] };
// only these lines of somebody in a take: what an earlier take of theirs left out
export const ONLY = { t6: { kaji: ['ride_final_9', 'ride_final_10', 'ride_final_11', 'f_end_5', 'f_end_6'] }, t11: { maya: ['ride_home_2'] }, t12: { kaji: ['ride_final_4', 'ride_final_8', 'ride_final_9', 'ride_final_10', 'ride_final_11', 'f_end_5', 'f_end_6'], maya: ['ride_home_2'] } };
const plain = (t) => t.replace(/\?!/g, '?').replace(/!/g, '।').replace(/।।/g, '।').replace(/[\u201c\u201d]/g, '').replace(/म:म:/g, 'मःमः');
export function takeOf(name) {
  const two = TAKES[name], L = []; for (const [k, lines] of Object.entries(SCRIPT)) lines.forEach(([who, ne, , how], i) => { const [by, as] = AS[who] || [who]; const own = (ONLY[name] || {})[by]; if (two.includes(by) && (!own || own.includes(`${k}_${i + 1}`))) L.push({ id: `${k}_${i + 1}`, who: by, style: name === 't12' && by === 'kaji' ? 'low, deep, quiet, casual' : how || as || VOICES[by][1], text: plain(ne) }); });
  CROWD.forEach(([who, ne, how], i) => { if (two.includes(who)) L.push({ id: `crowd_${i + 1}`, who, style: how, text: plain(ne) }); }); return { voices: Object.fromEntries(two.map((w) => [w, VOICES[w][0]])), turns: L };
}
if (process.argv[1].endsWith('cast.mjs')) { const [now, hear] = [2, 3].map((k) => (process.argv[k] || '').split(',').filter((x) => x && x !== '-')), out = { models: ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts', 'gemini-3.1-flash-tts-preview'], now, hear, takes: Object.fromEntries(now.map((n) => [n, takeOf(n)])) }; fs.writeFileSync(new URL('./ask.json', import.meta.url), JSON.stringify(out, null, 1)); for (const n of now) console.log(n, out.takes[n].turns.length, 'lines', out.takes[n].turns.reduce((s, t) => s + t.text.length, 0), 'letters'); }
