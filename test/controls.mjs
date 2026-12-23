// The controls and the screens round the game (Dec 22): the keyboard and the arrows, a controller, its shaking, what is remembered,
// the pause menu, the meter's scale, and the timed lap's gap, parts and wrong-way sign. Run: node test/controls.mjs
import fs from 'node:fs';
import { fromKeys, together, createPad, createRumble, rumbleOf, stick, trigger, PAD, PAD_KEYS, PAD_HELD, IDLE } from '../ui/controls.js';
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
  const bad = createSettings(() => { throw new Error('storage blocked'); }); bad.watch(now); bad.watch({ ...now, lens: 'classic' });
  check('it works with the page\'s storage blocked', bad.kept.lens === 'classic', 'kept until the page closes');
}
{ // 5. the menu
  const el = {  style: {}, className: '', innerHTML: '' }; let gears = 0, went = 0, paused = 0; const ways = [];
  const M = createMenu({ el, titles: { pause: 'Paused' }, pages: { pause: () => [{ label: 'Drive on', go: () => M.drive() }, { label: 'Settings', page: 'set' }, { label: 'Lap', go: () => { went++; } }], set: () => [{ label: 'Gears', value: () => String(gears), change: (by) => { gears += by; } }] },
    on: { pause: () => paused++, drive: (w) => ways.push(w) } });
  M.start(); const s0 = [M.driving, /any key/.test(el.innerHTML)], pass = M.key('KeyW');
  check('any driving key on the start screen drives at once, and still counts as pressed', !s0[0] && s0[1] && M.driving && pass === false && el.style.display === 'none', `the key ${pass ? 'was swallowed' : 'reaches the car'}`);
  const took = [M.key('Escape'), M.paused, M.key('KeyW'), M.at, M.key('KeyR')]; M.key('ArrowUp'); M.key('Enter'); M.key('ArrowRight'); M.key('ArrowRight'); M.key('ArrowLeft'); const inSet = [M.page, gears]; M.key('Escape'); const back = [M.page, M.at]; M.key('Escape');
  check('Esc stops the game, the menu takes the keys, and Esc leads back out', took[0] && took[1] && took[2] && took[3] === 2 && took[4] && inSet[0] === 'set' && inSet[1] === 1 && back[0] === 'pause' && back[1] === 1 && M.driving && paused === 1 && ways.join() === 'start,menu', `${inSet}, ${back}, ${ways}`);
  M.open(); M.padStep({ pressed: [PAD.down], nav: { x: 0, y: 0 } }, 0.016); for (let i = 0; i < 6; i++) M.padStep({ pressed: [], nav: { x: 0, y: 1 } }, 0.016); const at = M.at; M.padStep({ pressed: [PAD.A], nav: { x: 0, y: 0 } }, 0.016); M.padStep({ pressed: [PAD.B] }, 0.016); const open = M.paused; M.padStep({ pressed: [PAD.menu] }, 0.016);
  check('the same with a controller: a held stick moves one row, then waits', at === 2 && went === 1 && !open , `row ${at}, picked ${went}`);
}
{ // 6. every key the game knows is on the menu's page, and every button's key is one of them
  const src = fs.readFileSync(new URL('../main.js', import.meta.url), 'utf8'), codes = [...src.matchAll(/e\.code === '((?:Key|Digit)[A-Z0-9]|Enter|Minus|Equal)'/g)].map((m) => m[1]), page = keysHtml();
  const name = (c) => c.replace(/Key|Digit/, '').replace('Minus', '−').replace('Equal', '=').replace('Comma', ',').replace('Period', '\\.').replace('Slash', '/'), shown = (c) => new RegExp(`<b>([^<]*[ ,])?${name(c)}[ ,<]`).test(page), IN_MENU = ['KeyB', 'KeyG', 'KeyH', 'KeyK', 'KeyM', 'KeyT', 'KeyO'];
  const missing = [...new Set(codes)].filter((c) => !IN_MENU.includes(c) && !shown(c));
  check('every key is on the menu\'s page or is a row of its settings', codes.length > 10 && !missing.length, missing.join() || `${new Set(codes).size} keys`);
  check('every controller button does what a key does', [...Object.values(PAD_KEYS), ...Object.values(PAD_HELD)].every((k) => codes.includes(k) || k === 'Escape' || shown(k)), Object.values(PAD_KEYS).join());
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
  const { createGarage, figures, figureLines, loadSetups } = await import('../ui/garage.js'), { SPEC } = await import('../car.js'), { applySetup } = await import('../setup.js'), sets = await loadSetups();
  const now = { car: 'sabre', setup: 'stock', world: 'bhaktapur' }, g = createGarage(now, sets), row = (n) => g.rows(() => {}).find((r) => r.label === n);
  const one = [row('Car').change === null, row('World').change === null, /Drive on/.test(g.rows()[0].label)]; row('Setup').change(1); const two = g.pick.setup, ch = g.changed; g.reset();
  check('the garage picks car, setup and world, and one car or one world is simply shown', one.every(Boolean) && two !== 'stock' && ch && !g.changed && row('World').value() === 'Bhaktapur', `stock, then ${two}`);
  const f = figures(SPEC), t = sets.sabre.map((s) => figures(applySetup(SPEC, s.setup))), P = SPEC.published;
  check('the garage\'s figures are what the car really does', Math.abs(f.to100 - P.zeroTo100s) < 0.6 && Math.abs(f.stop - P.brake100m) < 3 && f.top > 200 && t.every((x) => x.to100 > 3 && x.top > 150), figureLines(f).map((x) => x.join(' ')).join(', '));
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
