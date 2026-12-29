// The controls and the screens round the game (Dec 22): the keyboard and the arrows, a controller, its shaking, what is remembered,
// the pause menu, the meter's scale, and the timed lap's gap, parts and wrong-way sign. Run: node test/controls.mjs
import fs from 'node:fs';
import { fromKeys, together, createPad, createRumble, rumbleOf, stick, trigger, PAD, PAD_KEYS, PAD_SWITCHES, PAD_HELD, IDLE } from '../ui/controls.js';
import { SWITCHES } from '../carlive.js';
import { createSettings, clean } from '../ui/settings.js';
import { createMenu, keysHtml } from '../ui/menu.js';
import { topOf, angleOf, DASH } from '../ui/dash.js';
import { STEPS } from '../ui/loading.js';
import { lapWords } from '../ui/racehud.js';
import { createLaps, startLaps, stepLaps, gapNow, sectorDone, packBest, unpackBest, createWrongWay, stepWrongWay, LAPS } from '../laps.js';
let fails = 0;
const check = (name, ok, detail) => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`); };

{ // 1. the keys
  const a = fromKeys(new Set(['KeyW', 'KeyA', 'Space'])), b = fromKeys(new Set(['ArrowUp', 'ArrowLeft', 'Space'])), c = fromKeys(new Set(['ArrowDown', 'KeyD', 'ArrowLeft']));
  check('W A S D and the arrows drive the same way', JSON.stringify(a) === JSON.stringify(b) && a.throttle === 1 && a.steer === 1 && c.brake === 1 && c.steer === 0, JSON.stringify(b));
}
const pad = (o = {}) => ({ index: 0, connected: true, axes: o.axes || [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: !!(o.on || []).includes(i), value: (o.v || {})[i] ?? ((o.on || []).includes(i) ? 1 : 0) })) });
{ // 2. the controller
  let now = pad(); const p = createPad(() => [null, now]); p.read();
  now = pad({ axes: [0.05, 0.08, 0, 0], v: { [PAD.RT]: 0.02 } }); const rest = p.read();
  check('a worn stick at rest steers nothing', rest.steer === 0 && rest.throttle === 0 && !rest.busy, `steer ${rest.steer}, throttle ${rest.throttle}`);
  now = pad({ axes: [0.5, 0, 0, 0], v: { [PAD.RT]: 0.6, [PAD.LT]: 0.2 } }); const half = p.read(); now = pad({ axes: [-1, 0, 0, 0], v: { [PAD.RT]: 1 } }); const full = p.read();
  check('triggers and stick are read as far as they are pressed', half.throttle > 0.5 && half.throttle < 0.65 && half.brake > 0.1 && half.steer < -0.15 && half.steer > -0.5 && full.steer === 1 && full.throttle === 1, `half ${half.steer.toFixed(2)} ${half.throttle.toFixed(2)}, full ${full.steer}`);
  let even = true; for (let x = -1; x < 1; x += 0.01) if (stick(x + 0.01) < stick(x) - 1e-9 || trigger(x + 0.01) < trigger(x) - 1e-9 || Math.abs(stick(x + 0.01) - stick(x)) > 0.05) even = false;
  check('the stick answers smoothly from the middle to the rim', even, 'never a jump, never backwards');
  now = pad({ on: [PAD.B] }); const one = p.read(), two = p.read();
  check('a button counts once per press', one.pressed.join() === String(PAD.B) && !two.pressed.length, `${one.pressed} then ${two.pressed.length} more`);
  now = null; const gone = p.read(), after = p.read();
  check('a controller that goes away lets go of everything, and says so once', gone.lost && !after.lost && !gone.on && gone.throttle === 0, 'the game pauses');
  const mix = together(fromKeys(new Set(['KeyD'])), { on: true, throttle: 0.4, brake: 0, steer: 1, handbrake: true, clutch: false });
  check('keys and controller work together', mix.steer === -1 && mix.throttle === 0.4 && mix.handbrake, JSON.stringify(mix));
}
{ // 3. the shaking
  const calm = rumbleOf({ speed: 20 }), wall = rumbleOf({ speed: 20, hit: 9 }), slide = rumbleOf({ speed: 20, slide: 6 }), stop = rumbleOf({ speed: 0, rough: 3 });
  check('the controller is still on a smooth road, and shakes with a slide and a hit', calm.strong === 0 && calm.weak === 0 && wall.strong === 1 && slide.weak > 0.2 && slide.weak < wall.weak && stop.strong === 0, `slide ${slide.weak.toFixed(2)}, hit ${wall.strong}`);
  const sent = [], fake = { vibrationActuator: { playEffect: (k, o) => { sent.push(o); return Promise.resolve(); } } }, r = createRumble();
  for (let i = 0; i < 60; i++) r(fake, slide, 1 / 60); const busy = sent.length; r(fake, slide, 1, false); const off = sent.at(-1); for (let i = 0; i < 60; i++) r(fake, calm, 1 / 60, false);
  check('it is sent ten times a second at most, and stops when it is switched off', busy >= 8 && busy <= 12 && off.strongMagnitude === 0 && sent.length === busy + 1, `${busy} in a second`);
  r({}, slide, 1); r(null, slide, 1);
}
{ // 4. what is remembered
  const mem = {}, store = () => ({ getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; } }), s = createSettings(store), now = { lens: 'long', blur: 'short', grade: 4, stability: true };
  s.watch(now); const none = JSON.stringify(s.kept); s.watch({ ...now, lens: 'classic' }); s.watch({ ...now, lens: 'classic', stability: false }); const again = createSettings(store).kept;
  check('only what the player changed is kept, for the next visit too', none === '{}' && again.lens === 'classic' && again.stability === false && !('grade' in again), JSON.stringify(again));
  check('broken or strange kept settings are left out', JSON.stringify(clean({ lens: 'fish', grade: 'x', blur: 'off', stability: 1, evil: 2 })) === '{"blur":"off"}', 'only known values');
  const car = clean({ wiper: 2, fog: true, dome: false, windows: true, full: true }), odd = clean({ wiper: 4, fog: 1, windows: 'down', full: 'yes' });
  check('the car\'s switches and full screen are remembered too', Object.keys(car).length === 5 && !Object.keys(odd).length, JSON.stringify(car));
  const bad = createSettings(() => { throw new Error('storage blocked'); }); bad.watch(now); bad.watch({ ...now, lens: 'classic' });
  check('it works with the page\'s storage blocked', bad.kept.lens === 'classic', 'kept until the page closes');
}
{ // 5. the menu
  const el = {  style: {}, className: '', innerHTML: '' }; let gears = 0, went = 0, paused = 0; const ways = [];
  const M = createMenu({ el, titles: { pause: 'Paused' }, hot: { KeyM: 'map' }, pages: { pause: () => [{ label: 'Drive on', go: () => M.drive() }, { label: 'Settings', page: 'set' }, { label: 'Lap', go: () => { went++; } }], map: () => [{ label: 'One', go: () => M.drive() }, { label: 'Two', now: true, go: () => { went += 100; } }], set: () => [{ label: 'Gears', value: () => String(gears), change: (by) => { gears += by; } }] },
    on: { pause: () => paused++, drive: (w) => ways.push(w), page: (p) => ways.push(p) } });
  const drives = M.driving && el.style.display === 'none' && [...'ABCDEFGHIJKLNOPQRSTUVWXYZ'].every((c) => !M.key('Key' + c)) && !M.key('Enter') && !M.key('Space'); check('it opens in the drive: no screen before it, and the menu takes no driving key', drives && !ways.length, '25 letters, Enter and Space');
  const m = [M.key('KeyM'), M.page, M.at]; M.key('KeyM', true); m.push(M.page); M.key('KeyM'); m.push(M.driving); M.open(); M.key('KeyM'); m.push(M.page); M.key('Escape'); m.push(M.page); M.key('KeyM'); M.key('KeyM'); m.push(M.driving); M.padStep({ pressed: [PAD.view] }, 0.016); m.push(M.driving); M.key('KeyM'); M.padStep({ pressed: [PAD.view] }, 0.016); m.push(M.driving);
  check('M opens the map from the road and leads back to it, from the pause too, and the view button closes it', m.join() === 'true,map,1,map,true,map,pause,true,true,true' && ways.filter((x) => x === 'map').length === 4, m.join(' ')); ways.length = 0; went = 0;
  M.open(); const F = [M.key('KeyF'), M.key('KeyL'), M.key('KeyO'), M.key('Digit0'), M.key('F11'), M.key('F5')]; M.drive(); ways.pop(); paused = 0;
  check('the menu keeps every key but the browser\'s own to itself', F.join() === 'true,true,true,true,false,false' && M.driving, 'a stray letter there changes nothing');
  const took = [M.key('Escape'), M.paused, M.key('KeyW'), M.at, M.key('KeyR')]; M.key('ArrowUp'); M.key('Enter'); M.key('ArrowRight'); M.key('ArrowRight'); M.key('ArrowLeft'); const inSet = [M.page, gears]; M.key('Escape'); const back = [M.page, M.at]; M.key('Escape');
  check('Esc stops the game, the menu takes the keys, and Esc leads back out', took[0] && took[1] && took[2] && took[3] === 2 && took[4] && inSet[0] === 'set' && inSet[1] === 1 && back[0] === 'pause' && back[1] === 1 && M.driving && paused === 1 && ways.join() === 'set,pause,menu', `${inSet}, ${back}, ${ways}`);
  M.open(); M.padStep({ pressed: [PAD.down], nav: { x: 0, y: 0 } }, 0.016); for (let i = 0; i < 6; i++) M.padStep({ pressed: [], nav: { x: 0, y: 1 } }, 0.016); const at = M.at; M.padStep({ pressed: [PAD.A], nav: { x: 0, y: 0 } }, 0.016); M.padStep({ pressed: [PAD.B] }, 0.016); const open = M.paused; M.padStep({ pressed: [PAD.menu] }, 0.016);
  check('the same with a controller: a held stick moves one row, then waits', at === 2 && went === 1 && !open , `row ${at}, picked ${went}`);
}
{ // 6. only driving has keys (Dec 23): the game's keys are exactly these, all on the menu's page, and every setting is a row of the menu
  const src = fs.readFileSync(new URL('../main.js', import.meta.url), 'utf8'), acts = [...src.matchAll(/e\.code === '(\w+)'/g)].map((m) => m[1]), look = [...src.matchAll(/held\.has\('(\w+)'\)/g)].map((m) => m[1]);
  const switches = [...src.match(/SWITCH_KEYS = \{([^}]*)\}/)[1].matchAll(/(\w+): '(\w+)'/g)].map((m) => [m[1], m[2]]), codes = [...new Set([...acts, ...look, ...switches.map((x) => x[0])])].sort(), page = keysHtml(), hot = [...src.match(/hot: bigMap \? \{(.*?)\} : \{\},/)[1].matchAll(/(Key\w+): /g)].map((m) => m[1]);
  const ALLOWED = ['Comma', 'KeyE', 'KeyI', 'KeyJ', 'KeyQ', 'KeyR', 'KeyV', 'KeyX', 'KeyY', 'KeyZ', 'Period', 'Slash'];
  check('no key but the driving ones, the map\'s and the book\'s does anything, and Enter only when somebody calls', codes.join() === ALLOWED.join() && hot.join() === 'KeyM,KeyB' && /<b>M</.test(page) && /<b>B</.test(page) && /ANSWER = \['Enter', 'NumpadEnter'\]/.test(src) && /<b>Enter, or just stop</.test(page), [...codes, ...hot].join(' '));
  check('Enter in the drive is for a friend\'s race alone, and on the page', /if \(!inRoom\(\) \|\| !menu\.driving \|\| mates\.race\.phase !== 'ask'\) return;/.test(src) && (src.match(/Enter\$/g) || []).length === 1 && page.includes('Join a friend') && /<b>Enter</.test(page), 'nothing without a room and a question');
  const name = (c) => c.replace('Key', '').replace('Comma', ',').replace('Period', '\\.').replace('Slash', '/'), shown = (c) => new RegExp(`<b>([^<]*[ ,])?${name(c)}[ ,<]`).test(page), missing = codes.filter((c) => !shown(c));
  check('every key is on the menu\'s page', !missing.length, missing.join() || `${codes.length} keys beside the pedals and the wheel`);
  const old = ['C', 'N', 'F', 'U', '0', 'L', 'P', ';', '1, 2, 3', 'T', 'G', 'H', 'K', 'O'].filter((k) => page.includes(`<b>${k}<`) || page.includes(`<b>${k},`));
  check('no key that is gone is still named there', !old.length, old.join() || 'none');
  const pages = src.slice(src.indexOf('    settings: () => ['), src.indexOf('Copy the drive report')), rows = ['Easy driving', 'Gears', 'Stability control', 'Controller shaking', 'Camera', 'Camera lens', 'Mini map', 'Full screen', 'Colours', 'Motion blur', 'Smoothing', 'Light shafts', 'Picture quality', 'Sound', 'Volume', 'Wipers', 'Wash the windscreen', 'Hazard lights', 'Fog lamps', 'Cabin light', 'Windows', 'Frame rate and details', 'Test lap'];
  const lost = rows.filter((r) => !new RegExp(`label: '${r}'`).test(pages)), leads = [...pages.matchAll(/page: '(\w+)'/g)].map((m) => m[1]), dead = leads.filter((p) => !src.includes(`    ${p}: () => [`));
  check('every setting that had a key has its row, and every section opens', !lost.length && leads.length === 8 && !dead.length, [...lost, ...dead].join() || `${rows.length} rows in ${leads.length} sections`);
  check('every controller button does what a driving key does, or works a switch of the car', [...Object.values(PAD_KEYS), ...Object.values(PAD_HELD)].every((k) => k === 'Escape' || codes.includes(k) || hot.includes(k)) && Object.values(PAD_SWITCHES).every((n) => SWITCHES[n]) && !Object.keys(PAD_SWITCHES).some((b) => b in PAD_KEYS || b in PAD_HELD), [...Object.values(PAD_KEYS), ...Object.values(PAD_SWITCHES)].join());
}
{ // 7. the meter
  check('the meter\'s scale ends just past this car\'s limiter', topOf(6700) === 7000 && topOf(7500) === 8000 && topOf(6900) === 8000 && angleOf(0, 7000) === DASH.from && angleOf(9e9, 7000) === DASH.from + DASH.sweep, `${topOf(6700)} and ${topOf(7500)}`);
  const v = Object.values(STEPS).map((s) => s[1]); check('the loading bar only goes forward', v.every((x, i) => !i || x > v[i - 1]) && v.at(-1) === 1, v.join(' '));
}
{ // 8. the timed lap against the best one
  const L = 4450, S = 150, DT = 1 / 240, lp = createLaps(L, S), go = () => { startLaps(lp); while (stepLaps(lp, S, DT) !== 'go'); }, drive = (v, m) => { let u = lp.u || 0, end = u + m, r = null; while (u < end) { u += v * DT; r = stepLaps(lp, (S + u) % L, DT) || r; } return r; };
  go(); const first = drive(40, L + 1), r1 = lp.result; go(); drive(44, 1000); const g = gapNow(lp), none = sectorDone(lp); drive(44, 600); const s1 = sectorDone(lp); drive(30, 1400); const s2 = sectorDone(lp), g2 = gapNow(lp);
  check('a first lap has no gap, its parts add up to its time', first === 'lap' && r1.delta === null && r1.sectors.length === LAPS.sectors && Math.abs(r1.sectors.reduce((a, b) => a + b) - r1.time) < 1e-9, r1.sectors.map((x) => x.toFixed(2)).join(' + '));
  check('the gap to the best lap is right while driving', Math.abs(g - (990 / 44 - 990 / 40)) < 0.12 && g2 > 0 && !none, `${g.toFixed(2)} s after 1,000 m at 44 against 40 m/s, then ${g2.toFixed(2)} s`);
  check('each part of the lap shows its time and gap as it ends', s1 && s1.k === 1 && s1.gap < 0 && s2 && s2.k === 2 && s2.gap > 0, `part 1 ${s1 && s1.gap.toFixed(2)}, part 2 ${s2 && s2.gap.toFixed(2)}`);
  const b = createLaps(L, S); unpackBest(b, packBest(lp)); const old = createLaps(L, S); unpackBest(old, '134.25'); const junk = createLaps(L, S); unpackBest(junk, '{"best":-3'); unpackBest(junk, null);
  check('the best lap is kept with its trace, and one kept by the older game still counts', b.best === lp.best && b.bestTrace.length === LAPS.marks && old.best === 134.25 && old.bestTrace === null && junk.best === null, `${b.best.toFixed(3)} s, ${b.bestTrace.length} marks`);
  check('the words on the screen: clock, gap, result', /Part 2/.test(lapWords(lp, {})) && /Wrong way/.test(lapWords(lp, { wrong: true })) && /New best lap/.test(lapWords({ mode: false }, { result: { time: 100, best: 101, delta: -1, top: 40, sectors: [1, 2, 3], was: null } })) && lapWords({ mode: false }) === '' && lapWords({ mode: false, best: 101 }).replace(/<[^>]*>/g, '') === 'Best1:41.000', 'and only the best lap while driving freely');
}
{ // 9. the wrong way
  const w = createWrongWay(), loc = { tx: 1, ty: 0 }, car = (yaw, vx) => ({ yaw, vx, vy: 0 }), run = (c, s) => { let on = false; for (let t = 0; t < s; t += 0.01) on = stepWrongWay(w, loc, c, 0.01); return on; };
  const right = run(car(0, 20), 3), back = run(car(0, -5), 3), turned = run(car(Math.PI, 0), 3), short = run(car(Math.PI, 10), 0.8); run(car(0, 9), 1); const wrong = run(car(Math.PI, 10), 2), clear = run(car(0, 10), 0.6);
  check('the wrong-way sign: only when driving nose first against the lap for a moment', !right && !back && !turned && !short && wrong && !clear, 'not when backing up, turning round or standing');
}
{ // 10. the garage
  const { createGarage, figures, figureLines, figureBars, loadSetups, shelf, SHELF } = await import('../ui/garage.js'), { CARS } = await import('../cars/index.js'), { SPEC } = await import('../car.js'), { applySetup } = await import('../setup.js'), { WORLDS } = await import('../worlds/index.js'), sets = await loadSetups();
  const now = { car: 'sabre', setup: 'stock', world: 'bhaktapur' }, g = createGarage(now, sets), row = (n) => g.rows(() => {}).find((r) => r.label === n);
  const done = CARS.filter((c) => !c.hidden), one = [!!row('Car') === done.length > 1, !!row('World') === WORLDS.length > 1, g.rows().at(-1).label === 'Drive on' && g.rows().at(-1).now, g.cars.map((c) => c.id).join() === done.map((c) => c.id).join(), done.every((c) => c.side && !c.numbersOnly && !c.trial)]; row('Setup').change(1); const two = g.pick.setup, ch = g.changed; g.reset();
  check('the garage shows rows only where there is a choice, and no car without a body', one.every(Boolean) && two !== 'stock' && ch && !g.changed && g.world.title === 'Bhaktarpur' && g.car.title === 'Sabre WRS', `stock, then ${two}`);
  if (row('Car')) {
    row('Setup').change(1); const seenAll = new Set(); for (let k = 0; k < g.cars.length; k++) { row('Car').change(1); seenAll.add(g.pick.car); if (g.pick.car !== 'sabre' && !g.setup) seenAll.add('no setup'); } const back = g.pick.car === 'sabre' && seenAll.size === g.cars.length; row('Car').change(1); const other = g.pick.car, load = g.rows().at(-1).label, stock = !sets[other] && g.pick.setup === 'stock'; g.reset();
    check('turning through the cars shows each one and comes round again; another car starts in its own stock trim', back && load === 'Drive it' && (stock || !!sets[other]), `${[...seenAll].join(', ')}; ${other}: ${load}`);
  }
  { g.choose('talwar'); const a = g.pick.car, b = g.rows().at(-1).label; g.choose('nothing'); const c = g.pick.car; g.rows().at(-1).change(-1); const d = g.pick.car; g.reset(); check('a card picks its car, and the arrows on the big button turn to the next one', a === 'talwar' && b === 'Drive it' && c === 'talwar' && d === 'sabre', `${a}, back to ${d}`);
    // the car on the ring that is not driven (ui/guest.js), with clocks and files of our own
    const { createGuest } = await import('../ui/guest.js'), log = [], T = []; let slow = {}; const warn = console.warn; console.warn = () => {}; const tick = async () => { for (let i = 0; i < 8; i++) await null; }, rested = async () => { for (const f of T.splice(0)) if (f) f(); await tick(); };
    const G = createGuest({ open: (id, signal) => new Promise((yes, no) => { log.push('open ' + id); signal.addEventListener('abort', () => { log.push('stop ' + id); no(new Error('stopped')); }); if (id === 'broken') no(new Error('404')); else if (slow[id]) slow[id] = () => yes(id); else yes(id); }), dress: async (id, f, wanted) => (wanted() ? { name: f } : null), drop: (c) => log.push('drop ' + c.name), later: (f) => T.push(f), never: (k) => { T[k - 1] = null; } });
    for (const id of ['a', 'b', 'c', 'd']) G.look(id); const quick = log.length; await rested(); const only = log.join() === 'open d' && G.car.name === 'd' && !G.coming; G.look(null); const own = !G.car && !G.coming; G.look('d'); const kept = G.car && G.car.name === 'd' && log.length === 1;
    G.look('a'); const between = !G.car && G.coming; await rested(); const swap = log.join() === 'open d,open a,drop d' && G.car.name === 'a'; slow = { b: true }; G.look('b'); await rested(); G.look('c'); await rested(); const gone = log.join().endsWith('open b,stop b,open c,drop a') && G.car.name === 'c';
    G.look('broken'); await rested(); const bad = G.failed && !G.coming && !G.car; G.look('c'); const again = !!G.car && !G.failed; G.clear(); const end = log.at(-1) === 'drop c' && !G.car && !G.want; slow = { e: true }; G.look('e'); await rested(); G.clear(); await tick(); const left = log.at(-1) === 'stop e' && !G.coming; console.warn = warn;
    check('a car is fetched only when you rest on it, one at a time, and at most one is kept beside your own', quick === 0 && only && own && kept && between && swap && gone, log.join(', ')); check('a car that does not come says so and the next one still does; leaving the garage keeps none', bad && again && end && left); }
  const many = Array.from({ length: 21 }, (_, k) => ({ id: 'c' + k })), strips = many.map((c) => shelf(many, c.id)); check('with twenty-one cars the shelf still fits: a few round the picked one, which is always in the middle', strips.every((x, k) => x.length === SHELF && x[SHELF >> 1].id === 'c' + k && new Set(x).size === SHELF) && shelf(many.slice(0, 3), 'c1').length === 3, `${SHELF} of 21`);
  const quick = figureBars({ power: 1479, weight: 1995, to100: 2.4, top: 420, stop: 31 }), slow = figureBars({ power: 181, weight: 1050, to100: 7, top: 216, stop: 38 }); check('the bars have room for every car, from 181 to 1,479 hp', quick.every((b, k) => b[2] < 1 && b[2] > slow[k][2] + 0.1) && slow.every((b) => b[2] > 0.15), quick.map((b, k) => `${b[0]} ${slow[k][2].toFixed(2)} to ${b[2].toFixed(2)}`).join(', '));
  const f = figures(SPEC), t = sets.sabre.map((s) => figures(applySetup(SPEC, s.setup))), P = SPEC.published;
  check('the garage\'s figures are what the car really does', Math.abs(f.to100 - P.zeroTo100s) < 0.6 && Math.abs(f.stop - P.brake100m) < 3 && f.top > 200 && t.every((x) => x.to100 > 3 && x.top > 150), figureLines(f).map((x) => x.join(' ')).join(', '));
}
{ // 10b. the room it stands in (ui/showroom.js), and what the player reads
  const { ROOM, lightAt, roomShape } = await import('../ui/room.js'), { carArt } = await import('../ui/art.js'), { CARS } = await import('../cars/index.js');
  const S = roomShape(), floor = lightAt([0, 0, 0], [0, 1, 0]), corner = lightAt([-10, 0, 14], [0, 1, 0]), wall = [0.2, 1.5, 3.3].map((y) => lightAt([3, y, ROOM.wall], [0, 0, 1]));
  check('the garage is lit by its own strips: brightest where the car stands and under the strip, dark in the corners', floor > corner * 2 && wall[2] > wall[1] && wall[1] > wall[0] && S.lit.every((x) => Number.isFinite(x) && x >= 0) && S.pos.length / 3 < 6000 && Math.max(...S.idx) < S.pos.length / 3, `floor ${floor.toFixed(1)}, corner ${corner.toFixed(1)}, wall ${wall.map((x) => x.toFixed(1)).join(' ')}; ${S.pos.length / 3} corners`);
  const far = ROOM.dist[1] < ROOM.front - 1 && ROOM.high > ROOM.dist[1] * Math.sin(ROOM.pitch[1] * Math.PI / 180) * 0.5 && ROOM.ring > 2.35; check('the camera stays inside it', far, `${ROOM.dist[1]} m at most`);
  // one open world (Dec 24): the player never reads the old modes' names. Every text in quotes of what puts words on the screen, and the page
  const files = ['main.js', 'index.html', 'ui/bigmap.js', 'ui/controls.js', 'ui/garage.js', 'ui/hello.js', 'ui/keys.js', 'ui/friends.js', 'ui/menu.js', 'ui/racehud.js', 'runs.js', 'replayshow.js', 'bench.js', 'cars/index.js', 'worlds/index.js'], said = []; for (const f of files) { const t = fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8').replace(/^\s*(\/\/|import ).*$/gm, '').replace(/ \/\/ .*$/gm, ''); for (const [, , x] of t.matchAll(/(['"`])((?:\\.|(?!\1)[^\\\n])*)\1/g)) if (/\b(Race|Simulation|Career|Free play)\b/.test(x)) said.push(`${f}: ${x.slice(0, 40)}`); }
  check('nothing the player reads says Race, Simulation or Career; every finished car has its outline', !said.length && CARS.filter((c) => !c.trial).every((c) => /class="body"/.test(carArt(c.side))), said.join('; ') || `${files.length} files`);
}
{ // 11. the camera round the car
  const { createOrbit, turnOrbit, orbitView, ORBIT } = await import('../ui/orbit.js'), car = { x: 100, y: 50, z: 1300, yaw: 0.7 }, away = (v) => Math.hypot(v.pos.x - car.x, v.pos.y - car.y, v.pos.z - car.z - ORBIT.up);
  const o = createOrbit({ yaw: 0, pitch: 0 }), front = orbitView(o, car, 0.016), ahead = [(front.pos.x - car.x) * Math.cos(car.yaw) + (front.pos.y - car.y) * Math.sin(car.yaw)];
  for (let i = 0; i < 400; i++) turnOrbit(o, { y: 5, zoom: 0.1, lens: 0.1 }); const top = { ...o }; for (let i = 0; i < 800; i++) turnOrbit(o, { y: -5, zoom: -0.1, lens: -0.1 });
  check('the camera goes round the car, never under the road nor out of sight of it', ahead[0] > 6 && top.pitch === ORBIT.high && top.dist === ORBIT.far && o.pitch === ORBIT.low && o.dist === ORBIT.near && o.fov === ORBIT.fov[0], `${o.pitch} to ${top.pitch} degrees up, ${o.dist} to ${top.dist} m`);
  const b = createOrbit(), wall = orbitView(b, car, 0.016, () => 0.5), then = orbitView(b, car, 0.016, () => 1), aside = orbitView(createOrbit({ yaw: 180, aside: 0.3 }), car, 0.016), rx = Math.sin(car.yaw), ry = -Math.cos(car.yaw);
  check('a wall in the way brings it in at once, and it goes back out gently', Math.abs(away(wall) - 3.2) < 0.01 && away(then) > 3.2 && away(then) < 3.6, `${away(wall).toFixed(1)} m, then ${away(then).toFixed(2)} m`);
  { const f = createOrbit({ aside: 0.3, fit: { long: 4.72, wide: 1.83, share: 0.46 } }), asp = 1424 / 695; let left = 9, right = -9; for (let y = 0; y < 360; y += 5) { f.yaw = y; const v = orbitView(f, car, 0.016, () => 1, asp), a = car.yaw, lx = v.look.x - v.pos.x, ly = v.look.y - v.pos.y, l = Math.hypot(lx, ly);
      for (const [u, w] of [[2.36, 0.915], [2.36, -0.915], [-2.36, 0.915], [-2.36, -0.915]]) { const X = car.x + u * Math.cos(a) - w * Math.sin(a) - v.pos.x, Y = car.y + u * Math.sin(a) + w * Math.cos(a) - v.pos.y, at = ((X * ly - Y * lx) / (X * lx + Y * ly)) / Math.tan(f.fov * Math.PI / 360) / asp; left = Math.min(left, at); right = Math.max(right, at); } }
    check('the whole car fits beside the menu, whichever side it shows', left > -0.26 && right < 1, `from ${((left + 1) * 50).toFixed(0)}% to ${((right + 1) * 50).toFixed(0)}% of the picture's width`); }
  check('in the garage the car stands to the right of the menu', (aside.look.x - car.x) * rx + (aside.look.y - car.y) * ry < -0.5, 'seen from behind, the camera looks past its left side');
}
void IDLE; process.exit(fails ? 1 : 0);
