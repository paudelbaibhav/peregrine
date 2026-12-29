// The browser side: draws the track and the car, reads the keys, runs physics.js on track.js, moves the camera.
// No physics lives here, and nothing that belongs to one world or one car: those are picked by world.js (worlds/) and car.js (cars/).
import * as THREE from 'three';
import { START, LEVEL, guard } from './level.js';      // which picture quality this computer gets: settled first, everything after it reads it
import { S as SCENE, PAINT_LITE } from './scenery.js';
import { pack, letGo } from './slim.js';
import './specaa.js';            // specular anti-aliasing on every standard material (Dec 21: the shimmer fix)
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CAR, SPEC, fetchCar, setCar } from './car.js';     // which car and setup this is (cars/): ?car= ?setup=
import { openMade, made, need, knownPlaces } from './engine/made.js';      // what is worked out ahead of time (tools/bake)
import { createNear } from './engine/near.js';                      // which pictures lie before the eye
import { library } from './engine/library.js';                     // the picture shelf
import { createCarShell } from './engine/carshell.js';            // the car's shape as one thing, for shadow, corner shade and mask
import { openBook, BOOK } from './engine/shaderbook.js';                // all the shaders, built side by side from the first moment
import { steadyFarShadow } from './engine/shadows.js';            // the sun's far shadow map, every second frame
import { breathe, due } from './engine/breath.js';                      // long work in pieces
import { openModel, openBytes } from './engine/shapes.js';                    // the big models, squeezed
import { createSquares, SQUARES } from './engine/squares.js';
import { keepStart, dropStart, carCover } from './ui/startpic.js';               // ... and the world in squares
import { createCar, step, gearLabel, modeLabel } from './physics.js';
import { WORLD } from './world.js';      // which world this is (worlds/): ?world=
import { makeTrack, trackStep, placeOnGrid, standAt, resetCar, laneOf, START_FINISH_AT } from './track.js';
import { atHome, isHome, baseWords, placeOf, putBack, up, createGarageDoor } from './home.js';      // where the game opens and Back to base leads
import { cgHeightAt, isGhost, ghostSteps, createWatch, stepWatch, CRASH } from './crash.js';
import { clearShare, addCameraBlocker } from './camera.js';
import { createCameras } from './cameras.js';
import { makePose, capture, blend } from './drawpose.js';
import { createPost, useAlphaToCoverage, seeThrough, SHELL_MASK_FRAG, POST, GRADES, setBlurMode } from './post.js';
import { FEEL } from './camfeel.js';
import { createLaps, setRun, stepLaps, startLaps, cancelLaps, holding, toFinish, revHeld, fmtLap, createWrongWay, stepWrongWay } from './laps.js';
import { makeRuns, medalOf } from './runs.js';
import { ROUTE, routeAhead } from './routes.js';
import { createRunBook } from './runbook.js';
import { createTape as createRunTape, clearTape, record } from './ghost.js';
import { createGhostCar, createFinish } from './ghostcar.js';
import { buildTrackMesh, BASE } from './trackmesh.js';
import { createLight, LOOK } from './light.js';
import { TIME } from './sun.js';
import { makeViews } from './views.js';
import { loadBakedTerrain } from './terrain.js';
import { loadEdgeKit } from './edgekitmat.js';
import { loadTea } from './tea.js';
import { teaAt, TEA } from './teafield.js';
import { loadVegetation, TREE_WIND } from './vegetation.js';
import { makeSolids } from './solids.js';
import { loadRoad } from './roadmat.js';
import { computeSigns, buildSignMeshes } from './signs.js';
import { createMiniMap } from './minimap.js';
import { loadHouses } from './housemat.js';
import { houseLookup, allHouses } from './houses.js';
import { loadWater } from './watermat.js';
import { wayOf } from './water.js';
import { waterRocks } from './waterway.js';
import { mountainRocks, createRollers } from './mountain.js';
import { loadRockWalls } from './rockwall.js';
import { loadEdgeTextures, kitUniforms, EK_GLSL } from './edgekitmat.js';
import { loadBridge } from './waterbridge.js';
import { createWaterFx, stepWaterFx, createLongFx, stepLongFx } from './waterfx.js';
import { createWind, updateWind, windAt } from './wind.js';
import { createEnvFx } from './envfx.js';
import { createAmbient } from './ambient.js';
import { placeProps, makePropHits } from './props.js';
import { createTape } from './replay.js';
import { createCrew } from './replaycam.js';
import { createShow, offerWords } from './replayshow.js';
import { createProps } from './propsmat.js';
import { createParticles } from './particles.js';
import { createMarks } from './marks.js';
import { createCarFx, stepCarFx } from './carfx.js';
import { makeSignals, readSignals } from './vfxsignals.js';
import { createCarLook } from './carlook.js';
import { createCarDamage } from './cardamage.js';
import { locate, groundAt, underHill } from './track.js';
import { buildWorldMap, blocksFromHouses, blocksFromHome, crownsFromTrees, shadeAt } from './worldmap.js';
import { createWorldLight, wlUniforms, WL } from './worldlight.js';
const hazeUniformsDebug = (n) => { wlUniforms.wlDebug.value = n; };
import { createSSAO } from './ssao.js';
import { createReflections, REFLECT } from './reflect.js';
import { CELL, FAR_LIMIT, cellTrees } from './vegplace.js';
import { openProvince, buildProvince } from './province/index.js';      // a piece of the real country (Dec 29)
import { buildFarWorld } from './farworld.js';
import { loadFarLand } from './himalaya.js';
import { createPresents } from './presents.js';
import { planFill, loadFill, fruitTables } from './fillmesh.js';
import { buildNaya } from './nayamesh.js';
import { loadRoadBoards } from './netsigns.js';
import { sideStones, planSide, mouthCut, tubesOf } from './netside.js';
import { rcBlocks } from './netmesh.js';
import { nayaPlan, blocksOf } from './naya.js';
import { loadPlants } from './plantkit.js';
import { riverPath } from './trackmesh.js';
import { createClouds, CLOUDS } from './clouds.js';
import { QUALITY, ORDER, makeAdapter, createPacer } from './quality.js';
import { installDirect, directGrade } from './direct.js';
import { createClimate } from './climate/index.js';
import { installLamps } from './climate/lamps.js';
import { installWet } from './climate/wet.js';
import { dayRows, readKept } from './climate/menu.js';
import { installSeason } from './climate/season.js';
import { createWatch as watchFrames, name as levelName } from './guard.js';
import { step as levelStep } from './device.js';
import { notice } from './ui/notice.js';
import { createBench, placeAt } from './bench.js';
import { createRecorder, watchSending, showReport, reportText, cleanChip, slowChip } from './recorder.js';
import { everythingOnce, onlyOnce, bitByBit, steadyShadows } from './warmup.js';
import { setDrawOrder } from './draworder.js';
import { joinCar } from './carjoin.js';
import { loadDriver } from './driverseat.js';
import { createCarView } from './carview.js';
import { placeLamps, lampUniforms } from './carlamps.js';
import { press as pressSwitch, HELD, SAYS } from './carlive.js';
import { splitMesh, watchShadows, skipEmpty, alongCopies, nearShadow, without, inShadow } from './cull.js';
import { makeSkyline, watchSkyline, hillsOf } from './skyline.js';
import { createSound } from './sound/sound.js';
import { loadStep } from './ui/loading.js';
import { loadTimes } from './engine/loadtimes.js';
import { createSettings } from './ui/settings.js';
import { fromKeys, together, createPad, createRumble, rumbleOf, IDLE, DRIVE_KEYS, PAD_KEYS, PAD_SWITCHES, PAD_HELD } from './ui/controls.js';
import { createMenu } from './ui/menu.js';
import { createOrbit, turnOrbit, orbitView, ORBIT } from './ui/orbit.js';
import { createDash } from './ui/dash.js';
import { createLapHud, lapWords, RESULT_FOR } from './ui/racehud.js';
import { createGarage, loadSetups, figures, figureBars, garageHtml, buyRows, buyHtml } from './ui/garage.js';
import { shop } from './shop.js';      // which cars are yours, and what the others cost
import { CARS } from './cars/index.js';
import { createShowroom, ROOM } from './ui/showroom.js';
import { createGuest } from './ui/guest.js';                       // the car that is looked at in the garage
import { paintCar, paintOf, keepPaint, lendPaint, unlendPaint, ownOfCar, firstOf, paintLook, known as isPaint, FIRST } from './paint.js';      // each car's own colour
import { paintRow, paintRows, paintHtml, mixTo, wirePaint } from './ui/paintshop.js';
import { createBigMap, mapHtml, runPlaces, roomFor, VIEW as VIEW_OF_MAP } from './ui/bigmap.js';
import { missionPlaces, TABS } from './ui/bigmap.js';
import { createHello } from './ui/hello.js'; import { byeHtml } from './ui/story.js';
import { makeMissions, createMissions, stepMissions, startMission, stopMission, onMission, endOf, inClass, held as countsDown, classOf, createWallet, rupees } from './missions.js';      // missions and money
import { missionsOf } from './missions/index.js'; import { DRIVES } from './story/drives.js'; import { createPlay } from './story/play.js'; import { numberOn } from './story/number.js'; import { createPassenger, RIDERS } from './passenger.js'; import { askedFor as storyAsked, newHere } from './story/first.js';      // the story
import { createMissionBoxes } from './missionboxes.js';
import { createFlow } from './province/flow.js';      // who drives and walks along a province's road
import { createTraffic, MODELS as TRAFFIC_CARS } from './traffic.js'; import { createTrafficCars } from './trafficcars.js';      // the other cars, in the missions
import { createWayfinder, createGuide } from './wayfind.js';
import { createFriends, behind, ROOM as ROOM_NAME } from './friends.js'; import { friendRows, mateRows, linkTo, copyText, createNames, watchTwins } from './ui/friends.js'; import { RACE_TITLE, raceRows, raceRow, raceMenu, raceWords, placesWords } from './ui/friendsrace.js';      // driving together
import { missionWords, missionHtml, payHtml, firstHtml, lockHtml, RESULT_FOR as PAID_FOR } from './ui/missionhud.js';
import { raceSpec } from './race.js';      // easy driving
import { applySetup } from './setup.js';
import { keepPick, picked } from './pick.js';

const PHYSICS_DT = 1 / 240;    // physics runs 240 times a second, whatever the screen's frame rate

// ---------- renderer, sky, light (light.js: the sun for Bhaktapur at the chosen time, the sky, the haze) ----------
const params = new URLSearchParams(location.search);
const ghostOf = () => (SHOT ? null : createGhostCar({ scene, track, spec: SPEC, base: BASE, url: CAR.look.ghost || null }));
const SHOT = params.get('view');           // snapshot mode: a fixed spot from views.js, no driving, no on-screen text
// step 13: the quality setting (quality.js): what is fixed at load comes from it; while driving only the resolution moves
let QNAME = LEVEL, QP = QUALITY[QNAME];
if (!SHOT) { guard.start(QNAME); setInterval(() => guard.beat(), 2000); }      // (the mark that a start leaves, and clears when the page is left: guard.js)
LOOK.shadow.mapSize = QP.shadow; REFLECT.carSize = QP.carRef; POST.msaa = QP.msaa; if (params.get('taa') === 'off') POST.taa.on = false; CLOUDS.size = [QP.clouds, QP.clouds / 4]; globalThis.PEREGRINE_TEX_1024 = QP.tex1024;
let adapter = makeAdapter(QP, { dpr: devicePixelRatio, w: innerWidth, h: innerHeight, on: !SHOT && params.get('adapt') !== 'off' });
// post-processing (post.js) draws into its own 4x MSAA picture, so the canvas needs none; ?post=off: the old way
const POST_ON = params.get('post') !== 'off' && !params.get('pass') && !QP.direct; if (QP.direct) installDirect(); installLamps(); installWet(); installSeason();      // (Lite: straight to the screen, direct.js)
const renderer = new THREE.WebGLRenderer({ antialias: !POST_ON, preserveDrawingBuffer: !!SHOT, powerPreference: 'high-performance' });      // (a laptop with two graphics chips: the stronger one, where the browser lets a page ask)
openBook(renderer);      // every shader of the game is asked for now, all together (engine/shaderbook.js)
// the graphics chip the browser really uses, by name
const CHIP = (() => { const gl = renderer.getContext(), d = gl.getExtension('WEBGL_debug_renderer_info'); return cleanChip(gl.getParameter(d ? d.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); })();
// the screen's picture is always whole; the scene inside it is drawn at the adaptive share of it (post.js res)
let screenRatio = SHOT ? 1 : adapter.base * QP.scale[1]; const setShare = (share) => { if (POST_ON) POST.res = Math.min(1, share / QP.scale[1]); else if (Math.abs(renderer.getPixelRatio() - adapter.base * share) > 1e-6) renderer.setPixelRatio(adapter.base * share); };
renderer.setPixelRatio(screenRatio);
renderer.setSize(innerWidth, innerHeight);
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 80000); // far enough for the Himalayas
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  if (QP.pixels && !SHOT) { adapter.fit(innerWidth, innerHeight); screenRatio = adapter.base * QP.scale[1]; renderer.setPixelRatio(POST_ON ? screenRatio : adapter.base * adapter.st.scale); }      // (a bigger window, no more pixels than the setting allows)
  renderer.setSize(innerWidth, innerHeight);
});
// What takes its time to come and asks for nothing of the world is sent for now, all at once; whoever needs it further down waits for it there
const comes = (p) => { p.catch(() => {}); return p; }, farLand = WORLD.files.far && params.get('terrain') !== 'grey' && params.get('far') !== 'old' ? comes(loadFarLand(WORLD.files.far, { renderer })) : null;
// a car's files: its body and, where it can be hurt, what is behind its skin
const hurtsOf = (c) => !!c.damage && !SHOT && params.get('damage') !== 'off';
const filesOf = (c, bytes = null) => ({ gltf: openModel(new GLTFLoader(), c.look.model, bytes), inner: hurtsOf(c) && c.damage.inner ? openModel(new GLTFLoader(), c.damage.inner).then((g) => g.scene, (e) => { console.warn('no inner parts', e); return null; }) : null });
const carComes = filesOf(CAR), driverSits = comes(loadDriver({ dir: CAR.look.driver, renderer, params })); comes(carComes.gltf);
const light = createLight(renderer, scene, params.get('hour') ? { time: { ...TIME, hour: +params.get('hour') } } : {});
// fair-weather cumulus and high cirrus, traced into a map of the sky (clouds.js); ?clouds=off
const ahead = await openMade({ world: WORLD.id, level: QNAME, params }), squares = ahead ? createSquares({ index: ahead }) : null;
const clouds = createClouds({ renderer, light, params });
const climate = light.flow ? createClimate({ renderer, scene, light, clouds, BASE, level: QNAME }) : null; window.__climate = climate; if (climate && SHOT) { const n = (k) => (params.get(k) != null ? { [k]: +params.get(k) } : {}); climate.still({ ...n('hour'), ...n('month'), ...n('day') }, params.get('sky') || 'clear'); }      // (a world with days and weather: climate/)
if (clouds && SHOT) clouds.still(true);     // snapshots: the clouds stand still, so two shots of a spot match

loadStep('land');
// ---------- track v1 in grey (track.js = the shape and the physics of the ground, trackmesh.js = its grey geometry) ----------
const prov = WORLD.province ? await openProvince({ files: WORLD.province, BASE, level: QNAME }) : null;      // (a world made of the real country: province/)
const track = makeTrack(prov ? { province: { land: prov.P, L: prov.L, homes: prov.homes } } : {}); track.madeAhead = true;
// when the game loads again by the player's own choice (another car, another picture quality) it goes on where the car stood (kept for this tab only)
const BACK_KEY = 'peregrine.back', backAt = (() => { if (SHOT) return null; try { const o = JSON.parse(sessionStorage.getItem(BACK_KEY)); sessionStorage.removeItem(BACK_KEY); return o && o.world === WORLD.id && Number.isFinite(o.s) ? o : null; } catch (e) { return null; } })();
const opensAt = SHOT ? track.points[0] : backAt ? (backAt.at && track.home ? backAt.at : backAt.spot || track.points[Math.min(track.points.length - 1, Math.max(0, Math.round(backAt.s)))]) : track.home ? track.home.stand : track.points[0];      // (the world round this spot is loaded first)
const squaresCome = squares ? comes(squares.first(opensAt.x, opensAt.y)) : null;
// layer 3: the land made in Blender (terrain/, from the Peregrine Terrain add-on); ?terrain=grey shows the old grey hills
const baked = prov ? { heightAt: prov.L.height, ground: track.ground, meta: { bounds: prov.bounds }, meshes: [], province: prov } : params.get('terrain') === 'grey' ? null : await loadBakedTerrain(WORLD.files.land, { renderer, still: squares, woods: WORLD.files.map && WORLD.files.map.replace(/map$/, ''), mouths: track.net ? mouthCut(track.net) : null });
await breathe(); const world = squares || prov ? { parts: [] } : buildTrackMesh(track, { land: !baked });          // (the grey hills only where they show)
if (baked) for (const m of baked.meshes) scene.add(m);
const heightAt = baked ? baked.heightAt : world.terrain.heightAt;
// step 3 of the whole-map plan: past the verge the car drives on the baked land itself (ground.js), not the road's lean
if (baked) track.ground = baked.ground;
// step 11 of the whole-map plan: the real hills of Helambu, villages on them, and the real Himalaya to the
// north (farworld.js, himalaya.js); ?far=old keeps the old sawtooth ridge
// steps 7-9 of the whole-map plan: farms, sheds, straw stacks, a tea shop, a mill, a bridge, a chorten and a mani wall
// past the edges (fill.js places them, fillmesh.js builds them); ?fill=off leaves them out. Planned now: no tree grows in them.
const fillPlan = baked && !prov && params.get('fill') !== 'off' ? planFill(track) : null;
// what stands beside the roads past the lap, and what the car hits there (netside.js, Dec 25)
if (track.net && baked) { track.side = planSide(track, fillPlan ? fillPlan.pieces : []); track.net.blocks = track.side.blocks; }
if (baked) loadStep('hills');
await breathe(); const farWorld = baked && farLand ? buildFarWorld({ meta: baked.meta, heightAt: baked.heightAt, BASE, ...await farLand }) : null;
if (farWorld) scene.add(farWorld.group);
// layer 4: trees (vegetation/, made by Infinigen in Blender), worked out and drawn only round the camera; ?trees=off hides them
// layer 6: the city's Newari houses (houses/, made in Blender), standing on the city's wall line; ?houses=off shows the old walls
loadStep('houses');
const houses = baked && !prov && params.get('road') !== 'grey' && params.get('houses') !== 'off' ? await loadHouses({ scene, track, heightAt: baked.heightAt, renderer, still: squares }) : null;
if (houses) addCameraBlocker(houses.solid);       // the chase camera stops short of a house (camera.js)
if (track.home) addCameraBlocker(track.home.solid);      // ... and of the home's walls, garage and gate (homestead.js)
window.__houses = houses;
// the water at the crossing (waterway.js): no tree or stone in the water, and the meadow round the pond kept open
await breathe(); const way = wayOf(track);
loadStep('trees');
const sideHolds = track.side ? track.side.holds : null;
const veg = baked && params.get('trees') !== 'off' ? await loadVegetation({ plants: prov && prov.plants, scene, camera, renderer, track, baked, known: knownPlaces(), pieces: fillPlan && fillPlan.pieces, inHouse: (() => { const h = houses ? houseLookup(allHouses(houses.plan)) : null, f = fillPlan ? fillPlan.lookup : null;
  return (x, y) => (h && h(x, y)) || (f && f(x, y)) || (sideHolds && (sideHolds(x, y) || track.net.wet(x, y))) || way.wet(x, y, 2) || way.meadow(x, y); })() }) : null;
window.__veg = veg;
// tree trunks and big stones are solid for the car (solids.js: the same placement the trees and stones are drawn from)
await breathe(); if (veg) { track.solids = makeSolids(veg.world, veg.seed); track.solids.ahead(opensAt.x, opensAt.y, 25); }
const greyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, side: THREE.DoubleSide });
const farMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
if (squares) scene.add(squares.use('start-line', { material: greyMat }));
// layer 5: the road's surfaces, lines, shoulders and edges (road.js, roadmat.js); ?road=grey shows the grey road and walls
const ROAD5 = baked && !prov && params.get('road') !== 'grey';
for (const p of world.parts) {
  if (baked && /^terrain/.test(p.name)) continue;      // the baked land replaces the grey hills
  if ((farWorld || !WORLD.files.far) && p.name === 'himalayas') continue;    // farworld.js draws the snow range
  if (ROAD5 && /^(road|verge-|wall-)/.test(p.name)) continue;   // layer 5 draws these (same shapes, same wall line)
  if (ROAD5 && p.name === 'water' && params.get('water') !== 'grey') continue;   // layer 7 draws the river (watermat.js)
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(p.col.map((g) => g * g), 3)); // shades are sRGB-ish greys
  // ground parts are wound facing down; turn them up so their normals point to the sky (the sun's shadow
  // test nudges each point along its normal, and a downward nudge put the road in its own shadow: stripes)
  const idx = p.idx.slice();
  if (/^(road|verge|terrain|water)/.test(p.name)) for (let k = 0; k < idx.length; k += 3) [idx[k + 1], idx[k + 2]] = [idx[k + 2], idx[k + 1]];
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, p.noFog ? farMat : greyMat);
  mesh.name = p.name;
  // hills, walls and rails cast sun shadows (the car too); the flat road and verges only catch them
  // (a flat surface shadowing itself at a low sun only makes stripes, 'shadow acne')
  mesh.receiveShadow = !p.noFog; mesh.castShadow = !p.noFog && !/^(road|verge|start|water)/.test(p.name);
  scene.add(mesh);
}
loadStep('road');
const road5 = ROAD5 ? await loadRoad({ scene, track, heightAt, houses: houses ? houses.plan.cover : null, renderer, still: squares }) : null;
// step 6 of the whole-map plan: boulder lines from his scanned boulders where the boundary plan puts boulders, the forest
// edge and the river's bank (edgekit.js, edgekitmat.js); ?kit=off leaves them out
loadStep('edges');
const edgeKit = ROAD5 && baked && params.get('kit') !== 'off' ? await loadEdgeKit({ scene, camera, track, renderer,
  wet: !track.river ? null : (() => { const M = way.M, f = way.frame.at(way.W.fall.u); return { a: [M.x, -M.y, 210, way.level - BASE], b: [f.x, -f.y, 30, way.reachTop - BASE + 1] }; })(),
  water: params.get('water') !== 'grey' ? way.waterOver : null,
  extra: (rocks, height) => [...(params.get('water') !== 'grey' ? waterRocks(track, rocks, height, way) : []), ...mountainRocks(track, rocks, height), ...sideStones(track, rocks)] }) : null;
// Dec 21: the mountain road's rock walls (rockwall.js), and the landslide's rolling stones
const rockWalls = ROAD5 && baked ? await loadRockWalls({ scene, track, THREE, loadEdgeTextures, EK_GLSL, kitUniforms, renderer, still: squares }) : null;
window.__rockWalls = rockWalls;
// on the climb after the river (mountain.js)
// (Dec 21, his call: no rolling boulders; ?rollers=on brings them back)
const rollers = edgeKit && track.ground && params.get('rollers') === 'on' ? createRollers({ track, height: track.ground.height, kit: edgeKit, BASE, THREE }) : null;
if (rollers) scene.add(rollers.mesh);
window.__road = road5;
loadStep('farms');
const fill = fillPlan ? await loadFill({ scene, renderer, plan: fillPlan, track, roadPlan: road5 ? road5.plan : null, houses, still: squares }) : null;
// the new city's buildings (naya.js, nayamesh.js, Dec 25), worked out here at the start: a few hundred kilobytes of code and nothing to load; ?city=off leaves them out
const naya = fill && track.net && params.get('city') !== 'off' ? await buildNaya({ scene, track, mat: fill.cityMaterial(), small: PAINT_LITE, breathe }) : null;
window.__fill = fill;
// step 10: shrubs, ferns and dry branches behind the natural edges (plantkit.js); ?plants=off
const plants = ROAD5 && baked && params.get('plants') !== 'off' ? await loadPlants({ renderer, scene, camera, track, avoid: (x, y) => (fillPlan && fillPlan.lookup(x, y)) || way.wet(x, y, 1.5), riverPts: riverPath(track).pts }) : null;
if (track.side) loadRoadBoards(THREE, scene, track.side.boards, PAINT_LITE);      // the boards beside the roads past the lap (netsigns.js)
// the tea gardens of the western hills (tea.js); ?tea=off
const tea = baked && WORLD.files.tea && params.get('tea') !== 'off' ? await loadTea({ scene, camera, renderer, heightAt, BASE, avoid: track.side ? (x, y) => track.side.blocks.nearAny(x, y, 0.9) : null, url: WORLD.files.tea }) : null; window.__tea = tea; if (tea) track.tea = { in: (x, y) => teaAt(tea.data, x, y), drag: TEA.drag };
// layer 7: the flowing river and the water on the road at the crossing (water.js, watermat.js); the spray from the
// tyres is now an effect (carfx.js, particles.js); ?water=grey shows the old grey ribbon
loadStep('river');
const water = ROAD5 && track.river && params.get('water') !== 'grey' ? await loadWater({ scene, track, heightAt, renderer, still: squares }) : null;
window.__water = water;
// the old wooden bridge at the crossing, half drowned (waterbridge.js): only looks, the car drives on the road as before
const bridge = water && params.get('bridge') === 'on' ? await loadBridge({ scene, track }) : null;   // (Dec 21: gone, his call; ?bridge=on shows it)
window.__bridge = bridge;
// curve signboards before the turns (signs.js), just outside the walls: nothing the car can hit; ?signs=off hides them
const land = prov ? await buildProvince(prov, { scene, renderer, track }) : null; window.__land = land; if (land && climate) { prov.ask('lamps', {}, -2e4, (l) => climate.lamps.put(l)); prov.pump(); }
await breathe(); const signs = prov ? [] : computeSigns(track);
if (params.get('signs') !== 'off') scene.add(buildSignMeshes(THREE, signs, BASE));
// a wide plain floor under everything, out to the horizon
const floor = new THREE.Mesh(new THREE.PlaneGeometry(120000, 120000), new THREE.MeshStandardMaterial({ color: 0x8a8a8a, roughness: 1 }));
floor.rotation.x = -Math.PI / 2; floor.position.y = -60; scene.add(floor); // (below the deepest river bed)

// ---------- visual effects (game-map/vfx/PLAN.md): every car effect from the physics' own numbers per tyre
// (vfxsignals.js -> carfx.js), drawn by particles.js (smoke, dust, spray, sparks, flames, stones, bits) and marks.js
// (rubber, ruts, wet prints); the car's own look (carlook.js: the dark patch under it, flat tyre bottoms, dirt, wet,
// brake glow); the shared wind (wind.js) and the environment (envfx.js: prayer flags, pigeons, birds, leaves, rock
// slides). Only looks: the physics never reads any of it. ?fx=off leaves it all out.
const FX = params.get('fx') !== 'off' && !SHOT;
const wind = createWind();
await breathe(); const parts = FX ? createParticles({ BASE }) : null;
if (parts) scene.add(parts.bits);
await breathe(); const marks = FX ? createMarks({ scene, BASE }) : null;
// the ghost of the best lap and the light at a short run's finish (ghostcar.js); what can be timed: runs.js
const runs = makeRuns(WORLD, track.length, track);
const finder = SHOT ? null : createWayfinder(track), storyHere = !SHOT && WORLD.id === 'bhaktapur' && storyAsked !== 'off', missionList = SHOT ? [] : makeMissions([...await missionsOf(WORLD.id), ...(storyHere ? DRIVES : [])], track, finder), finish = SHOT ? null : createFinish({ scene, track, base: BASE, runs: [...runs, ...missionList.filter((m) => m.route).map((m) => ({ id: m.route.id, from: 0, len: m.route.len, route: m.route }))] }), missionBoxes = SHOT ? null : createMissionBoxes({ scene, track, base: BASE, list: missionList });
let ghostCar = ghostOf(), carLook = createCarLook(); const carFx = createCarFx(7), fxSig = makeSignals();
await breathe(); const envfx = FX ? createEnvFx({ scene, track, heightAt, BASE, houses, veg, wind, seed: 1, tables: fillPlan ? fruitTables(fillPlan.pieces) : [],
  puff: parts ? (x, y, z, o) => parts.spawn({ layer: 0, tex: 1, x, y, z, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0.3, size: o.size || 3, grow: o.grow || 0.8,
    life: o.life || 4, col: o.color || [0.6, 0.54, 0.46], alpha: o.opacity ?? 0.5, drag: 0.6, wind: 1 }) : null }) : null;
window.__fx = { parts, marks, carFx, fxSig, envfx, wind };
// ambient life (ambient.js, Dec 21): a small plane now and then, dust devils, butterflies, sun glare; ?ambient=off hides it
await breathe(); const ambient = SCENE.ambient && params.get('ambient') !== 'off' ? createAmbient({ scene, camera, track, heightAt, BASE, wind,
  puff: parts ? (x, y, z, o) => parts.spawn({ layer: 0, tex: 1, x, y, z, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0.3, size: o.size || 1, grow: 0.9,
    life: o.life || 3, col: [0.62, 0.55, 0.45], alpha: o.opacity ?? 0.35, drag: 0.4, buoy: 0.1, wind: 1 }) : null,
  sunDir: () => light.state?.dir || [0.3, 0.8, 0.3], sun: light.sun }) : null;
window.__ambient = ambient;
// the rolling boulders' dust (mountain.js): a puff where each lands, a thin trail while it rolls quick
const rollerPuff = parts ? (x, y, z, o) => parts.spawn({ layer: 0, tex: 1, x, y, z, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0.3, size: o.size || 1,
  grow: 1.1, life: 2.6, col: [0.58, 0.52, 0.44], alpha: 0.45, drag: 1.2, buoy: 0.05, wind: 1 }) : null;
// the street props (steps 4-5 of the city plan): pots, baskets, crates, firewood and fences in the front yards break
// when the car hits them (props.js, in the physics step); poles, cables, shop signs and washing (propsmat.js)
await breathe(); const propPlan = houses && params.get('props') !== 'off' ? made('props.plan', () => placeProps(track, houses.plan, houses.kit)) : null;
if (propPlan) { track.props = makePropHits(propPlan.items); track.posts = propPlan.poles.map((p) => ({ x: p.x, y: p.y, r: 0.12 })); }   // (posts: the poles, for the camera)
await breathe(); const props = propPlan ? createProps({ scene, houses, placed: propPlan, hits: track.props, BASE,
  spawnDust: parts ? (it, ev) => { for (let k = 0; k < 3; k++) parts.spawn({ layer: 0, tex: 1, x: it.x, y: it.y, z: it.z + 0.3, vx: ev.vx * 0.3, vy: ev.vy * 0.3, vz: 0.6,
    size: 1.0 + Math.random(), grow: 0.9, life: 2.5 + Math.random(), col: it.kind.startsWith('pot') ? [0.72, 0.52, 0.4] : [0.55, 0.5, 0.42], alpha: 0.45, drag: 0.8, wind: 1 }); } : null }) : null;
// the road's surface height under a point (marks lie on it, stones bounce on it)
let fxHint = -1;
const roadZ = (x, y) => { const l = locate(track, x, y, fxHint); fxHint = l.i; return groundAt(track, l).height; };
const fxOut = {
  spawn: (p) => { if (!parts) return; if ((p.gravity || p.layer === 2) && p.floor == null) p.floor = roadZ(p.x, p.y); parts.spawn(p); },
  mark: (i, piece) => { if (!marks) return; piece.z = roadZ(piece.x, piece.y); marks.add(i, piece); },
};
// river mist (his pick of the coordinator's, Dec 20): a few faint slow cards low over the river near the crossing
const mistSpots = water ? track.points.filter((p) => p.ford).filter((p, k) => k % 18 === 0) : [];
let mistT = 0;
// the waterfall's spray and mist, the bridge's spill (waterfx.js), spawned while the camera is near
const waterFx = water && FX ? createWaterFx(track, water.falls, way, water.data) : null, longFx = water && FX && water.long ? createLongFx(water.long.fx) : null;

// ---------- polish, lighting (worldlight.js, ssao.js, reflect.js): soft and far shadows, bounce light and sky blocking
// from a height map of the land, houses and tree crowns (worldmap.js), AO, reflections of the world; ?light=base turns
// it all off (the light layer alone, as before)
loadStep('light');
const POLISH = baked && params.get('light') !== 'base';
// big still things in tiles, so each view skips what it can't see (cull.js); ?cull=off draws them whole
// the world's squares round the car: everything within reach stands before the first picture
if (squares) { await squaresCome; while (squares.put(4e6)) await breathe(); squares.put(4e6); squares.added = steadyShadows; }
const shelf = SCENE.paint === 'lite' ? null : library(renderer); // (its pictures may come while the rest goes on: all of them are awaited before the first drawing)
const shelfFull = shelf ? comes((async () => { await shelf.ready(); while (shelf.flush(24e6)) await new Promise((r) => setTimeout(r)); })()) : null;
const near = shelf && squares ? createNear({ lib: shelf, squares, size: squares.size }) : null;
// every frame: what the world needs where the camera is and will be (engine/)
const alongs = tea ? [(x, y) => tea.step(x, y)] : []; const eye = { x: NaN, y: 0, vx: 0, vy: 0 }, tall = new THREE.Vector2();
function stream(dt) {
  const x = camera.position.x, y = -camera.position.z; if (land) land.step(x, y); if (squares) squares.step(x, y); if (baked && baked.wide) baked.wide.step(x, y); for (const f of alongs) f(x, y); if (!shelf) return;
  if (dt > 0 && dt < 0.2 && Math.abs(x - eye.x) < 120 * dt) { const k = Math.min(1, dt * 4); eye.vx += ((x - eye.x) / dt - eye.vx) * k; eye.vy += ((y - eye.y) / dt - eye.vy) * k; } else eye.vx = eye.vy = 0; eye.x = x; eye.y = y;
  if (near) near.update(dt, x, y, eye.vx, eye.vy, renderer.getDrawingBufferSize(tall).y * (POST_ON ? POST.res : 1), Math.tan(camera.fov * Math.PI / 360)); shelf.flush();
}
watchShadows(renderer); skipEmpty(renderer);
// what lies behind the houses round the eye is left out of the picture (skyline.js; ?skyline=off draws it all the same)
const skyline = params.get('skyline') === 'off' ? null : makeSkyline([...(houses ? blocksFromHouses(houses.plan, houses.kit, BASE).map((b) => ({ ...b, top: b.top - 1.5 })) : []), ...(land ? land.blocks() : []), ...(naya ? naya.plan.homes.filter((h) => h.kind !== 'plot' && h.kind !== 'frame').map((h) => ({ ...h, top: h.top - BASE - 1 })) : [])]), hiddenNow = skyline && watchSkyline({ THREE, renderer, camera, line: skyline, shadow: inShadow, hills: track.net && track.ground && baked ? hillsOf({ height: (x, y) => track.ground.height(x, y) - BASE, ...baked.meta.bounds, tubes: tubesOf(track.net).map(({ R, a, b }) => R.points.slice(a, b + 1).filter((p, i, L) => i % 8 === 0 || i === L.length - 1).map((p) => [p.x, p.y, p.h - BASE])) }) : null });
const farShade = SHOT || params.get('steady') === 'off' ? null : steadyFarShadow({ renderer, sun: light.sun, size: LOOK.shadow.mapSize, plain: SCENE.light.kind === 'lite' });
if (params.get('cull') !== 'off') {
  const TILE = { terrain: SCENE.land.tile, 'terrain-far': SCENE.land.farTile, 'road-layer5': SCENE.land.roadTile, 'wall-layer5': SCENE.land.roadTile, rockwall: SCENE.land.roadTile, rim: 9000 };
  if (SCENE.light.kind !== 'full' && params.get('pack') !== 'off') pack(scene);      // (?pack=off: for the picture tools, whose card cannot read half numbers)
  for (const o of [...scene.children, ...(farWorld ? farWorld.group.children : [])]) if (TILE[o.name] && o.isMesh && !o.userData.sets && (await breathe(), true)) for (const t of splitMesh(o, TILE[o.name])) t.frustumCulled = true;
  if (SCENE.houses.tile) for (const o of scene.children.filter((o) => /^fill-(?!windows|net)/.test(o.name) && o.isMesh)) splitMesh(o, SCENE.houses.tile);
  const posts = scene.children.find((o) => o.name === 'wall-posts'); if (posts) alongs.push(alongCopies(posts, SCENE.houses.posts, { scene, camera }));
}
// See-through sheets seen from both sides (glass, water): three.js draws the back, then the front, and looks its shader up again
// each time. A sheet has only one of the two at any pixel, so once is enough.
function oneGo(root) { root.traverse((o) => { for (const m of [].concat(o.material || [])) if (m.transparent && m.side === THREE.DoubleSide) m.forceSinglePass = true; }); }
oneGo(scene);
scene.matrixWorldAutoUpdate = false;
// what never moves keeps its place in the world: three.js worked every one out again, four times a frame
const STILL = /^(terrain|road|wall|rockwall|rim|himalaya|far|houses|tree|plants|edgekit|props|start|fill|kerb|water|verge|edge)/;
for (const top of [...scene.children, ...(farWorld ? farWorld.group.children : [])]) if (STILL.test(top.name)) top.traverse((o) => { o.updateMatrix(); o.matrixAutoUpdate = false; });
let worldLight = null, ssao = null, reflections = null, waterSees = null;
if (POLISH) {
  const t0 = performance.now();
  const B = baked.meta.bounds;
  await need('light.map'); if (land) await land.first(opensAt.x, opensAt.y); const map = land ? land.LM.map : made('light.map', () => {
  const trees = [];
  // every tree of the map (the same cell-by-cell placement the trees are drawn from), only in cells near the track:
  // nothing grows further than vegplace.js' FAR_LIMIT from the road
  const near = new Set(), R = Math.ceil((FAR_LIMIT + CELL) / CELL);
  for (const P of [track, ...(track.net ? track.net.roads : [])].map((T) => T.points)) for (let k = 0; k < P.length; k += 24) {
    const ci = Math.floor(P[k].x / CELL), cj = Math.floor(P[k].y / CELL);
    for (let i = ci - R; i <= ci + R; i++) for (let j = cj - R; j <= cj + R; j++) if ((i - ci) ** 2 + (j - cj) ** 2 <= R * R) near.add(i * 4096 + j);
  }
  if (veg) for (const key of near) { const i = Math.round(key / 4096), j = key - i * 4096; trees.push(...cellTrees(veg.world, i, j, veg.seed)); }
  return buildWorldMap({ bounds: B, BASE, heightAt: baked.heightAt, road: track.points,
    blocks: [...(houses ? blocksFromHouses(houses.plan, houses.kit, BASE) : []), ...blocksFromHome(track.home, BASE), ...(track.side ? rcBlocks(track.side.items, BASE) : []), ...(track.net && track.ground ? blocksOf(nayaPlan(track), BASE) : [])],
    crowns: veg ? crownsFromTrees(trees, veg.world.variants) : [], ground: veg ? veg.world.ground : null }); });
  await breathe(); worldLight = createWorldLight({ renderer, light, map, tunnels: track.net ? tubesOf(track.net).map(({ R, a, b }) => R.points.slice(a, b + 1).map((p) => [p.x, p.y])) : [], wood: baked && baked.wood }); if (land) land.LM.light = worldLight; await breathe();
  if (ambient) ambient.over = (x, y, z) => shadeAt(map, x, y, z - BASE);          // (no sun flare through houses and trees)
  if (QP.ssao || SCENE.light.kind === 'full') {
  ssao = createSSAO(renderer);
  ssao.setSkip(scene.children.filter((o) => o === light.sky || o.name === 'far-world' || /^tree-.*(leaves|far|card|trunk-low)|^tree-grass|^water-|^fx-|^envfx-|^fill-windows/.test(o.name)));
  ssao.setLight(scene.children.filter((o) => o.userData.corner));
  if (!QP.ssao || ['depth', 'ground', 'road', 'houses'].includes(params.get('pass'))) ssao.state.on = false;
  }
  if (water && !QP.carRef) water.material.defines.WL_GLOSS = '';          // (Lite: the river and the car mirror the sky alone, litelight.js)
  if (QP.carRef) {
  await breathe(); reflections = createReflections({ renderer, scene, light, track, base: BASE });
  reflections.setSkip(scene.children.filter((o) => /^tree-grass|^water-spray|^fx-|^envfx-/.test(o.name)));
  // the car's reflection: trees as flat cards, no undergrowth, the far land only where it shows (reflect.js)
  const named = (re) => scene.children.filter((o) => re.test(o.name)), fl = farWorld ? farWorld.group.children : [], range = fl.find((o) => o.name === 'himalaya');
  reflections.setCheap({ hide: named(/^tea-hedges|^tree-(?!rock|grass).*-((trunk|leaves)(-mid|-low)?|card)$|^tree-rock.*pebbles$|^plants-|^fill-windows-(?!mirror)/), show: named(/^tree-.*-mirror$|^fill-windows-mirror$/), far: fl.filter((o) => o !== range), range, ahead: range ? range.userData.az : null });
  if (water) {   // the river's reflection, captured at the middle of the crossing; with its trees when the car comes near (reflect.js updateWater)
    const ford = track.points.filter((p) => p.ford), mid = ford[Math.floor(ford.length / 2)] || track.points[0];
    await breathe(); reflections.attachWater(water.material, new THREE.Vector3(mid.x, mid.h - BASE + 1.2, -mid.y));      // (its first picture is taken below, once every shader is there)
    waterSees = new Set(scene.children);
  }
  }
  console.log(`polish lighting: world map ${map.nx} x ${map.ny}, ready in ${Math.round(performance.now() - t0)} ms`);
}
if (params.get('ldebug')) hazeUniformsDebug(+params.get('ldebug'));
window.__worldLight = worldLight; window.__ssao = ssao; window.__reflections = reflections;
// ---------- polish, post-processing (post.js): bloom, sun glare, motion blur, AgX, colour grade, vignette, grain ----------
await breathe(); const post = POST_ON ? createPost(renderer, { light }) : null; await breathe();
if (post && parts) post.setParticles(parts);
if (!QP.shafts) POST.shafts.on = false;
if (params.get('grade') != null) POST.grade = Math.max(0, Math.min(GRADES.length - 1, +params.get('grade')));
if (['long', 'short', 'off'].includes(params.get('blur'))) setBlurMode(params.get('blur'));
if (params.get('shake') != null) FEEL.shake = Math.max(0, +params.get('shake'));
// what the player chose last time (ui/settings.js); an address option still wins
const settings = createSettings(), kept = SHOT ? {} : settings.kept; if (climate && !SHOT) climate.pick(readKept(kept.sky));
if (kept.grade != null && kept.grade < GRADES.length && params.get('grade') == null) POST.grade = kept.grade;
if (QP.direct) directGrade(GRADES[POST.grade]);
if (kept.blur && params.get('blur') == null) setBlurMode(kept.blur);
if (kept.shafts != null && QP.shafts) POST.shafts.on = kept.shafts;
if (kept.smooth != null && params.get('taa') == null) POST.taa.on = kept.smooth;
const postNote = { text: '', t: 0 };
const FORCE_SPIN = params.get('wheelspin') != null ? +params.get('wheelspin') : null;
window.__post = post; window.__POST = POST; window.__FEEL = FEEL;

// ---------- keys ----------
// Every key the game uses has its browser action blocked (Space would scroll, Shift+keys select, ...).
// Only what is needed while driving has a key (Dec 23: "multiple keys on the keyboard that are randomly clicked"): every setting has its
// row in the menu's Settings instead, and any other key does nothing at all. ui/keys.js lists them for the player.
const GAME_KEYS = ['KeyR', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyQ', 'KeyE', 'KeyV', 'KeyZ', 'KeyX', 'Enter', 'ShiftLeft',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'Backspace', 'ShiftRight', 'NumpadEnter'];
// the car's own switches (carlive.js SWITCHES): each key does what one stalk or button does
const SWITCH_KEYS = { Comma: 'left', Period: 'right', Slash: 'hazard', KeyJ: 'horn', KeyI: 'lights', KeyY: 'beam' };
GAME_KEYS.push(...Object.keys(SWITCH_KEYS));
function carSwitch(name, down = true) { if (pressSwitch(carView.cabin, name, down) && down && SAYS[name]) { postNote.text = SAYS[name](carView.cabin); postNote.t = 1.6; } }
const ANSWER = ['Enter', 'NumpadEnter'];      // hears who calls, in the story
const held = new Set(), pad = createPad(() => (navigator.getGamepads ? navigator.getGamepads() : [])), rumble = createRumble();
let padNow = pad.read(), details = !!kept.details, shaking = kept.shaking !== false;
let bench = null;     // made below, before the first frame (bench.js)
let sound = null;     // made below, once the car stands on the track (sound/sound.js)
let menu = null;      // made below (ui/menu.js): the pause menu and the map
let startPic = 0;      // frames until the start is kept as the next start's loading picture (ui/startpic.js)
let ready = false, started = false;    // the loading text is gone: from now on the car listens
let miniMap = null;   // made below, once the track is drawn (minimap.js)
let washFor = 0;      // seconds the washer still sprays (the menu's row)
const pressedOnce = { up: false, down: false, reset: false };
const typed = (e) => !e.ctrlKey && !e.metaKey && !e.altKey && !!e.key && e.key.length === 1;      // (a stray letter must not open the browser's own search either)
addEventListener('keydown', (e) => {
  if (GAME_KEYS.includes(e.code) || typed(e) || (gameMode && (e.ctrlKey || e.metaKey || e.altKey))) e.preventDefault();
  if (e.repeat) { if (menu && menu.driving && e.code !== 'Space' && DRIVE_KEYS.includes(e.code)) held.add(e.code); return; }      // (a pedal already down when the drive starts counts; Space may just have picked the row)
  held.add(e.code);
  if (SWITCH_KEYS[e.code] && menu && menu.driving) carSwitch(SWITCH_KEYS[e.code]);
  if (e.code === 'KeyR') pressedOnce.reset = true;   // R: back on the road behind, as a ghost for 2 s (crash.js)
  if (tale && ANSWER.includes(e.code) && menu.driving) tale.answer();
  if (e.code === 'KeyQ') pressedOnce.up = true;
  if (e.code === 'KeyE') pressedOnce.down = true;
  if (e.code === 'KeyV') { postNote.text = cams.next(); postNote.t = 2; }          // the next camera view (cameras.js)
});
addEventListener('keyup', (e) => { held.delete(e.code); if (HELD.includes(SWITCH_KEYS[e.code])) carSwitch(SWITCH_KEYS[e.code], false); });
// Tabbing away hides key releases from the page, so let go of everything: no stuck W.
const releaseAll = () => { held.clear(); for (const k of HELD) carSwitch(k, false); };
addEventListener('blur', releaseAll);
document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });
addEventListener('contextmenu', (e) => e.preventDefault());

// Full screen (Settings, Camera and screen), and in Chrome and Edge the Keyboard Lock API, which lets the page catch
// keys the browser normally keeps for itself (Ctrl+W, Alt+Tab is still the computer's).
// Other browsers can't block those. Leaving: the same row, hold Esc (Chrome/Edge with the lock) or press Esc.
// A browser only lets a key or a click do this, so the next visit goes back to it with the press that starts the drive.
let gameMode = false, fullNo = false;
async function setFull(on) {
  try {
    if (!on) { await document.exitFullscreen(); return; }
    await document.documentElement.requestFullscreen(); fullNo = false;
    if (navigator.keyboard && navigator.keyboard.lock) await navigator.keyboard.lock();
  } catch (err) { console.warn('Full screen not available here:', err); fullNo = !gameMode; if (menu && menu.paused) menu.show(); }
}
document.addEventListener('fullscreenchange', () => {
  gameMode = !!document.fullscreenElement;
  if (gameMode) { if (menu && menu.paused) menu.show(); return; }           // (going in, a key that is down is still down)
  if (navigator.keyboard && navigator.keyboard.unlock) navigator.keyboard.unlock();
  releaseAll();
  if (menu && menu.driving) menu.open(); else if (menu && menu.paused) menu.show();      // (driving: the browser keeps this Esc for itself, and the player pressed Esc to stop)
});

function readInput() {
  const input = { ...(menu.driving && ready ? together(fromKeys(held), padNow) : IDLE),      // (ui/controls.js: the keys and the controller)
    shiftUp: pressedOnce.up, shiftDown: pressedOnce.down };
  pressedOnce.up = pressedOnce.down = false; // one press = one shift
  return input;
}

// ---------- the car ----------
const car = createCar(SPEC);
// what is drawn: the car between its last two physics steps (drawpose.js), so it never jumps a whole step on screen
const pose = makePose(), poseA = makePose(), poseB = makePose();
const VIEW = SHOT ? makeViews(track, heightAt)[SHOT] : null;
if (SHOT && !VIEW) console.error('No such view:', SHOT); if (VIEW) window.__view = { cam: VIEW, all: makeViews(track, heightAt), again: () => { shotFrames = 0; window.__shotReady = false; if (post) post.cut(); } };      // (tools: another view without loading again)
// ?look=x,y (metres east, north): for checking small things up close, put the snapshot camera 6 m from that spot at eye height, looking at it
if (VIEW && params.get('look')) { const [lx, ly] = params.get('look').split(',').map(Number), gz = heightAt(lx, ly) - BASE;
  VIEW.cam = { pos: [lx + 4.5, heightAt(lx + 4.5, ly - 3.5) - BASE + 1.6, -(ly - 3.5)], target: [lx, gz + 0.4, -ly], fov: 60 }; }
// (in a room the others see where you stand: to the very spot, on any road)
const spotOf = () => (inRoom() ? { spot: { x: car.x, y: car.y, yaw: car.yaw, hint: (roadState || trackState).hint } } : {});
function keepPlace() { try { sessionStorage.setItem(BACK_KEY, JSON.stringify({ world: WORLD.id, ...placeOf(track, roadState || trackState, car), ...spotOf() })); } catch (e) { /* storage blocked: the base, then */ } }
// at the base (home.js: the yard of the house; or, for a snapshot, at the view's spot on the lap)
const trackState = VIEW && VIEW.carS != null ? placeOnGrid(track, car, START_FINISH_AT - VIEW.carS) : backAt == null ? atHome(track, car) : putBack(track, car, backAt, START_FINISH_AT);
capture(car, pose); capture(car, poseA);
// ---------- time laps (laps.js): one picked on the map takes the car to its start line and starts the clock; after it you drive freely
const laps = createLaps(track.length, START_FINISH_AT);
// what can be timed (runs.js): the whole lap, City, River, Mountain; the best time and the ghost of each, kept for this car with this setup (runbook.js)
// Laps with easy driving are kept in a book of their own: they are quicker, and must not take the place of the real ones
const booksOf = () => { const key = `${WORLD.id === 'bhaktapur' ? 'track1' : WORLD.id}.${SPEC.name || 'car'}${CAR.setupId === 'stock' ? '' : '.' + CAR.setupId}`; return [createRunBook({ runs, key }), createRunBook({ runs, key: key + '.easy' })]; }; let books = booksOf(), book = books[kept.easy === false ? 0 : 1];
let run = runs.find((r) => r.id === kept.run) || runs[0], justDone = 0; setRun(laps, run, book.kept(run.id));       // justDone: s left of the half minute after a run in which the menu offers it again first
// the missions (missions.js): gold boxes on the road, and the wallet. Whatever puts the car somewhere else or makes it another one ends the mission that runs
const missions = createMissions({ list: missionList, L: track.length, start: START_FINISH_AT }), wallet = createWallet();
// the classes that are open (shop.js); openClass: that one, or the highest below it that is
let tale = null;      // the story (story/play.js), made below, once the pages it opens are there; null: a world without one
const openClass = (c) => (shop.opens(c) ? c : c === 'C' && shop.opens('B') ? 'B' : 'A'), titleOf = (id) => CARS.find((c) => c.id === id).title; missions.cls = openClass(settings.get('klass', 'A'));
let peek = null; const clsNow = () => peek || missions.cls;      // peek: a class that is not open yet, while it is only looked at
let paid = null, offered = false, lastDone = 'run', carFor = null;      // paid: the result that shows { result, was, show: s }; offered: a mission's page opens after this frame; lastDone: what 'Start again' means; carFor: the mission another car is picked for
const missionMe = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, s: 0, half: null }, classNow = () => classOf(CAR.stock || SPEC), heldNow = () => holding(laps) || countsDown(missions) || racing('held');
const runTape = createRunTape(); if (ghostCar) ghostCar.on = kept.ghost !== false;
let lapGo = 0, lapResult = null; const wrongWay = createWrongWay();
if (kept.gearbox) car.mode = kept.gearbox;
car.dscOff = kept.stability === false || !!(SPEC.setup && SPEC.setup.stability === false);
// ---------- two ways to drive: the real physics, or easy, like a driving game (race.js). One setting with one value for the whole game
// (Settings, Gameplay, Easy driving). It starts on
let RACE_SPEC = raceSpec(SPEC), easy = kept.easy !== false;
const specNow = () => (easy ? RACE_SPEC : SPEC); car.spec = specNow();
// the car drives on where it stands, the other way. A timed run ends: half of it easy is no run
function setEasy(on, keep = true) {      // keep: false for the time of a race with friends, whose way of driving is the race's
  if (on !== easy) { stopMission(missions); paid = null; }
  easy = on; if (keep) settings.set('easy', on); if (book !== books[on ? 1 : 0]) { cancelLaps(laps); lapResult = null; justDone = 0; book = books[on ? 1 : 0]; setRun(laps, run, book.kept(run.id)); }
  if (car.spec !== specNow()) { car.spec = specNow(); delete car.race; if (tape) tape.cut(); }
}
// extra snapshot passes for the light eye (tools/light_eye.py): distance to every pixel, and the same view without sun
const depthMat = new THREE.ShaderMaterial({ // distance from the camera in metres, log scale, packed into 24 bits
  vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: 'varying vec3 vW; void main(){ float t = clamp(log(1.0 + length(vW - cameraPosition)) / log(1.0 + 80000.0), 0.0, 0.99999);' +
    ' float v = floor(t * 16777215.0); gl_FragColor = vec4(floor(v / 65536.0) / 255.0, mod(floor(v / 256.0), 256.0) / 255.0, mod(v, 256.0) / 255.0, 1.0); }',
  side: THREE.DoubleSide,
});
const groundMask = { on: new THREE.MeshBasicMaterial({ color: 0xffffff }), off: new THREE.MeshBasicMaterial({ color: 0x000000 }) };
function setPass(pass) {           // '' normal, 'nosun' the sun switched off, 'depth' distances (the sky stays white), 'ground' the land white, all else black
  light.setTime({});               // (puts the sun's strength back)
  // trees' leaf cards and far cards need their own cut-out shaders, which the depth and ground passes replace:
  // leave the trees out of those two passes (the eyes measure the light and the land there, not the trees)
  const mask = pass === 'ground' || pass === 'road' || pass === 'houses';
  scene.traverse((o) => { if (/^tree-/.test(o.name)) o.visible = !(pass === 'depth' || mask); });
  scene.traverse((o) => { if (/^water-/.test(o.name)) o.visible = !(pass === 'depth' || mask); });   // see-through water: left out of the eyes' masks
  if (pass === 'nosun') light.sun.intensity = 0;
  scene.overrideMaterial = pass === 'depth' ? depthMat : null;
  if (mask) {   // the land (tools/ground_eye.py), the road (tools/road/road_eye.py) or the houses (tools/houses/house_eye.py) white, all else black
    const want = pass === 'ground' ? /^terrain/ : pass === 'road' ? /^road-layer5$/ : /^houses-/;
    scene.traverse((o) => { if (o.isMesh && o !== light.sky) o.material = want.test(o.name) ? groundMask.on : groundMask.off; });
    light.sky.visible = false; scene.background = new THREE.Color(0, 0, 0); renderer.toneMapping = THREE.NoToneMapping;
    return;
  }
  light.sky.visible = pass !== 'depth';
  scene.background = pass === 'depth' ? new THREE.Color(1, 1, 1) : null;
  renderer.toneMapping = pass === 'depth' ? THREE.NoToneMapping : THREE.AgXToneMapping;
}
if (params.get('pass')) setPass(params.get('pass'));
window.__setPass = setPass;
let model = null, body = null, coverFor = 0, shell = null, worldHere, allHere; const allThere = new Promise((yes) => { allHere = yes; }), worldThere = new Promise((yes) => { worldHere = yes; });
let carView = createCarView({ car, spec: SPEC, track, light, reflections, params, camera });
function asLeft(k) { const C = carView.cabin; C.wiper = k.wiper || 0; C.fog = !!k.fog; C.dome = !!k.dome; C.down = !!k.windows; C.wound = C.down ? 1 : 0; } asLeft(kept);      // the switches that are settings, as they were left
const wheels = {}; // FL, FR, RL, RR -> { steer, spin }

loadStep('car');
// what a crash bends and breaks (cardamage.js), and what is behind the skin then; ?damage=off: the car stays whole
let damage = null;
// what belongs to the car that is driven and to nothing else: gone when another one takes its place (takeCar)
let own = null;
// what every car's paints and parts need, whether it is driven or only looked at (the garage): before joinCar, and after it
function rawCar(root) {
  // drawn solid without blending: the same shader then serves the ghost after R as well (half the car's shaders were copies for it)
  root.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (!m.transparent) m.blending = THREE.NoBlending; });
  // the body throws its shadow with both its sides: with the far ones alone (three.js' way) light leaked onto the bumper's slats and edges from within
  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (/Paint|BlackPlastic|GlossBlack|Carpet/.test(o.material.name)) o.material.shadowSide = THREE.DoubleSide; } });
}
function joinedCar(root, attach) {
  oneGo(root); root.traverse((o) => { if (o.isMesh) nearShadow(o); });
  if (reflections && !['ground', 'road', 'houses'].includes(params.get('pass'))) attach(root);
  if (!reflections) root.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (m.isMeshStandardMaterial) m.defines.WL_GLOSS = ''; });
  if (SCENE.car.shadow === 'body') root.traverse((o) => { if (!o.isMesh || !o.castShadow) return; if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); if (o.geometry.boundingSphere.radius < 0.2) o.castShadow = false; });      // (Lite: what is smaller than a hand's span throws no shadow of its own)
}
// puts the car together from its files: files: filesOf, seated: the person at the wheel (driverseat.js) or null
async function dress(files, driverComes) {
  const gltf = await files.gltf; await allThere; const hurts = hurtsOf(CAR), seat = await driverComes, inner = await files.inner, other = ghostCar && await ghostCar.ready; if (other && post) post.attachGhost(other);
  own = { seat, base: ssao ? ssao.skip.slice() : [] };
  const root = gltf.scene;      // (it becomes `model` when it is whole: the frames that run meanwhile know nothing of it)
  rawCar(root); paintCar(root, paintOf(CAR.id)); await joinCar(root); await breathe();                    // 222 pieces -> about 60 (carjoin.js)
  damage = null; if (hurts) damage = await createCarDamage({ car, spec: SPEC, list: CAR.damage, model: root, inner, scene, track, state: trackState, base: BASE, edge: QP.dents, spawn: (p) => { if (FX) parts.spawn(p); } });
  if (damage && tape) damage.noted = (kind, more) => tape.note(kind, more);
  await breathe(); model = root;
  for (const tag of ['FL', 'FR', 'RL', 'RR']) {
    wheels[tag] = { steer: model.getObjectByName(`Wheel_${tag}_Steer`), spin: model.getObjectByName(`Wheel_${tag}_Spin`) };
  }
  body = model.getObjectByName('Car_Body');
  if (seat) { seat.material.blending = seat.shade.material.blending = THREE.NoBlending; model.getObjectByName('Car_Body').add(seat.root); Object.assign(carView.hands, { move: seat.move, mirror: seat.mirror }); }
  joinedCar(model, reflections && reflections.attachCar);
  await breathe(); carView.attach(model); await breathe();             // what moves and glows in it: wheel, lever, pedals, meters, lamps, mirrors (carview.js)
  if (post) post.attachCar(model);   // the car mask: motion blur keeps the car sharp
  if (seat) { seat.shade.layers.disable(5); if (ssao) ssao.addSkip([seat.shade]); }   // (it only throws a shadow)
  if (ssao) { const glass = []; model.traverse((o) => { if (seeThrough(o)) glass.push(o); }); ssao.addSkip(glass); }   // (the corner shading looks through it too)
  if (damage) { if (ssao) ssao.addSkip(damage.plain); if (reflections) reflections.setPieces(damage.plain); }      // (nor does it need the wreck's loose parts and insides; and the car's paint shows the world, not its own pieces on the road)
  if (FX) carLook.attach(model);      // the patch under the car, flat tyre bottoms, dirt, wet, brake glow
  if (['ground', 'road', 'houses'].includes(params.get('pass'))) model.traverse((o) => { if (o.isMesh) o.material = groundMask.off; });
  await breathe(); carView.update(0, { input: {}, steer: 0, crashed: false, inside: false });      // (seen from outside: the smallest things in the cabin are put away)
  if (params.get('shell') !== 'off' && !params.get('pass')) { shell = createCarShell({ renderer, model, skip: ssao ? ssao.skip : [], wheelOf: post ? post.wheelOf : undefined, maskFrag: SHELL_MASK_FRAG, shadow: light.sun.shadow }); if (shell && ssao) ssao.setShell(shell); }
  await breathe();
  if (room) model.traverse((o) => { if (o.isMesh && /_Paint$/.test(o.material.name)) room.uniforms.uPaint.value.copy(o.material.color); });
}
// its shaders are built before it shows (solid, then as a ghost), and its shapes and pictures go to the graphics card a few at a time
async function wake() {
  if (!renderer.compileAsync) return; await compileFor(model); ghostLook(true); const p = compileFor(model); ghostLook(false); await p; await worldThere; await breathe(); steadyShadows(model); await firstDraws(model);
}
// (the first frames, which build the rest, stay behind the loading picture)
lendPaint(CAR.id, params.get('paint'));      // (?paint=: for this car, as long as the page is open)
dress(carComes, driverSits).then(async () => { await wake().catch((e) => console.warn(e)); if (!VIEW || VIEW.carS != null || VIEW.carAt) scene.add(model); coverFor = SHOT && !params.has('warm') ? 3 : 5; }).catch((err) => {
  console.error(err); Promise.reject(/fetch/i.test(String(err)) ? new Error(`Failed to fetch ${CAR.look.model}`) : err);      // (index.html tries again, and says so if it stays away)
});
// Another car (the garage): only the car is taken apart and put together again. The world stands as it is, and the drive goes on where the old car stood.
let changing = false, carAt = 0, levelAt = null;      // when the change of car, or of picture quality, began
async function takeCar(pick, bytes = null) {
  carAt = performance.now();
  drawFrame(); const cover = carCover(renderer.domElement, pick.title); menu.drive(); changing = true; ready = false; if (sound && sound.ctx) sound.ctx.suspend();
  const next = await fetchCar(pick.car, pick.setup), files = filesOf(next, bytes); await files.gltf; await cover.shown;
  const old = { model, damage, carView, ghostCar, seat: own.seat }, at = { ...placeOf(track, roadState || trackState, car), ...spotOf() }, set = now(), refill = (o, by) => { for (const k of Object.keys(o)) delete o[k]; return Object.assign(o, by); };
  if (damage) damage.repair(); scene.remove(model); if (damage) for (const g of damage.plain) g.removeFromParent(); if (ssao) { ssao.setShell(null); ssao.setSkip(own.base); } model = body = shell = null; damage = null;
  // from here on everybody reads the new car's numbers (car.js)
  setCar(next); RACE_SPEC = raceSpec(SPEC); refill(car, createCar(SPEC)); car.mode = set.gearbox; car.dscOff = !set.stability || !!(SPEC.setup && SPEC.setup.stability === false); car.spec = specNow();
  refill(trackState, putBack(track, car, at, START_FINISH_AT, true)); capture(car, poseA); capture(car, poseB); capture(car, pose); acc = 0; refill(crashWatch, createWatch()); refill(carFx, createCarFx(7)); refill(fxSig, makeSignals());
  stopMission(missions); paid = null; cancelLaps(laps); lapResult = null; justDone = lapGo = 0; books = booksOf(); book = books[easy ? 1 : 0]; setRun(laps, run, book.kept(run.id)); clearTape(runTape); if (tape) tape.clear();
  ghostMats.length = 0; ghostShown = false; bodyY0 = null; leanX = leanZ = zuWas = 0; fxInput = null; frameHit = shakeHit = fxHit = fxSolid = 0; if (marks) for (let k = 0; k < 4; k++) marks.break(k);
  if (rider) rider.leave(true); if (old.ghostCar) old.ghostCar.dispose(); ghostCar = ghostOf(); if (ghostCar) ghostCar.on = set.ghost; carLook = createCarLook(); carView = createCarView({ car, spec: SPEC, track, light, reflections, params, camera }); asLeft(set); cams = camsOf(set.view); cams.lens = set.lens; window.__cams = cams;
  if (sound) sound.change(SPEC); if (room) room.fit(sizeOf()); garage = createGarage({ car: CAR.id, setup: CAR.setupId, world: WORLD.id }, setups, shop);
  await dress(files, loadDriver({ dir: CAR.look.driver, renderer, params })); await wake();
  letGoCar(old); scene.add(model); cams.snap(pose); placeModel(1); if (post) post.cut(); newCar = true; coverFor = 5; changing = false; if (sound && sound.ctx) sound.ctx.resume();
}
// what the old car had on the graphics card
function letGoCar({ model, damage, carView, seat }) {
  const mats = new Set(), pics = new Set(); for (const root of [model, ...(damage ? damage.plain : [])]) root.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); for (const m of [].concat(o.material || [])) mats.add(m); if (o.customDepthMaterial && o.customDepthMaterial.isShaderMaterial) mats.add(o.customDepthMaterial); });
  for (const m of mats) { for (const t of Object.values(m)) if (t && t.isTexture && !t.isRenderTargetTexture) pics.add(t); m.dispose(); } for (const t of pics) t.dispose(); carView.dispose(); if (seat && seat.dispose) seat.dispose();
}

// The car that is looked at in the garage (ui/guest.js): its own model with the game's own paints, lamps and glass, on the same ring, and none of what only driving needs
// (no crash, no shell, no driver, nothing that moves). The car that is driven waits unseen meanwhile, and nothing about it changes.
// as(car, f): f at once, with everybody reading that car's numbers (car.js)
function as(other, f) { const own = CAR; setCar(other); try { return f(); } finally { setCar(own); } }
const cars = new Map([[CAR.id, CAR]]), carOf = async (id) => { if (!cars.has(id)) cars.set(id, await fetchCar(id, 'stock')); return cars.get(id); };      // (their numbers only: a few kB each)
// its pictures and shapes go to the graphics card a few at a time: into a picture of one point that nobody sees
const errand = new THREE.Scene(), point = new THREE.WebGLRenderTarget(1, 1), pointCam = new THREE.OrthographicCamera(); errand.matrixWorldAutoUpdate = false; errand.overrideMaterial = new THREE.MeshBasicMaterial({ colorWrite: false });
async function sendCar(root) {
  const pics = new Set(), all = []; root.traverse((o) => { if (!o.isMesh) return; all.push(o); for (const m of [].concat(o.material)) for (const t of Object.values(m)) if (t && t.isTexture && !t.isRenderTargetTexture && t.image) pics.add(t); });
  for (const t of pics) { renderer.initTexture(t); if (due()) await breathe(); }
  for (let i = 0; i < all.length;) {
    const part = []; let n = 0; while (i < all.length && n < 40000) { const o = all[i++]; n += o.geometry.attributes.position.count; part.push(o); } const was = part.map((o) => [o.frustumCulled, o.visible, o.layers.mask, o.onBeforeRender]), prev = renderer.getRenderTarget(), sh = renderer.shadowMap.autoUpdate;
    for (const o of part) { o.frustumCulled = false; o.visible = true; o.layers.set(0); o.onBeforeRender = () => {}; } errand.children = part; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(point);
    try { renderer.render(errand, pointCam); } finally { renderer.setRenderTarget(prev); renderer.shadowMap.autoUpdate = sh; errand.children = []; part.forEach((o, k) => { [o.frustumCulled, o.visible, o.layers.mask, o.onBeforeRender] = was[k]; }); }
    await breathe();
  }
}
const guest = SHOT ? null : createGuest({
  async open(id, signal) { const next = await carOf(id); if (inGarage()) menu.show(); return { next, bytes: await openBytes(next.look.model, signal) }; },
  async dress(id, { next, bytes }, wanted) {
    const root = (await openModel(new GLTFLoader(), next.look.model, bytes)).scene; if (!wanted()) return null;
    rawCar(root); await joinCar(root); if (!wanted()) return null; joinedCar(root, reflections && reflections.lend); await breathe();
    const g = { id, root, bytes, look: null, view: null, glass: [], lamps: null, size: null, mid: 0, paint: null }; root.name = 'garage-guest'; root.visible = false;
    as(next, () => {
      const c = createCar(SPEC); g.mid = (c.a - c.b) / 2; g.size = sizeOf(); g.look = createCarLook({ parked: true }); g.view = createCarView({ car: c, spec: SPEC, track, light, reflections: null, params, parked: true }); g.view.attach(root);
      g.view.cabin.lamps.head = ROOM.head; g.view.update(0, { input: {}, steer: ROOM.steer, crashed: false, inside: false }); g.lamps = lampUniforms.clAt.value.map((v) => v.clone());
    });
    await breathe(); as(next, () => { g.look.attach(root); }); indoors(root, true); if (post) { post.attachCar(root); post.leadCar(model); }
    root.traverse((o) => { if (seeThrough(o)) g.glass.push(o); if (o.isMesh && /_Paint$/.test(o.material.name)) g.paint = o.material.color; });
    for (const tag of ['FL', 'FR']) root.getObjectByName(`Wheel_${tag}_Steer`).rotation.y = ROOM.steer;
    steadyShadows(root); if (renderer.compileAsync) await compileFor(root); if (wanted()) await sendCar(root);
    if (!wanted()) { letGoGuest(g); return null; } return g;
  },
  drop: (g) => letGoGuest(g), changed: () => showGuest(),
});
function letGoGuest(g) { if (g === standing) standGuest(null); g.root.removeFromParent(); const pics = new Set(); g.root.traverse((o) => { for (const m of [].concat(o.material || [])) for (const t of Object.values(m)) if (t && t.isTexture && t.image && t.image.close) pics.add(t.image); }); letGoCar({ model: g.root, damage: null, carView: g.view, seat: null }); for (const p of pics) p.close(); }
// who stands on the ring: standing: the guest, else the driven car, or nobody while the next one is on its way
let standing = null, ownLamps = null, ownSkip = null;
function standGuest(g) {
  if (g === standing) return; const S = lampUniforms.clAt.value; if (!standing) { ownLamps = S.map((v) => v.clone()); ownSkip = ssao ? ssao.skip : null; }
  if (standing) scene.remove(standing.root); standing = g; if (g) { scene.add(g.root); g.root.visible = true; } S.forEach((v, i) => v.copy((g ? g.lamps : ownLamps)[i]));
  if (ssao) { ssao.setShell(g ? null : shell); ssao.setSkip(g ? [...own.base, ...g.glass] : ownSkip); } if (post) post.leadCar(g ? g.root : model);
}
function showGuest() {
  if (!roadState) return; const g = guest.car, was = standing, wasOwn = model.visible; if (g) paintCar(g.root, paintOf(g.id)); standGuest(g); model.visible = !guest.want;
  const size = g ? g.size : sizeOf(); if (g || !guest.want) { room.fit(size); if (g ? g.paint : ownPaint()) room.uniforms.uPaint.value.copy(g ? g.paint : ownPaint()); if (orbit && orbit.fit) Object.assign(orbit.fit, { long: 2 * size.long + 0.2, wide: 2 * size.wide }); }
  room.stands(!!g || !guest.want); if (post && (was !== standing || wasOwn !== model.visible)) post.cut(); if (inGarage()) menu.show(); still = 14;
}
// The tyres and brake discs take the sky's light by where they stand (carlook.js gives each a paint of its own), so in the garage the open sky over the summit lit
// them pale blue: in here they get as little of it as the room has. On the road nothing changes
function indoors(root, on) {
  if (!reflections || !root) return; root.traverse((o) => { if (!o.isMesh) return; for (const m of [].concat(o.material)) if (m.isMeshStandardMaterial && m.envMap && !(m.defines && 'WL_OWN_ENV' in m.defines)) { m.userData.sky ??= m.envMapIntensity; m.envMapIntensity = on ? m.userData.sky * ROOM.sky : m.userData.sky; } });
}
const lookAt = () => guest.look(garage.pick.car === CAR.id ? null : garage.pick.car);
// its paint (paint.js, ui/paintshop.js): on the car that is looked at, at once, and kept for it, whether it is then driven or not
const inGarage = (p = menu.page) => p === 'garage' || p === 'paint' || p === 'buy', looked = () => (garage.pick.car === CAR.id ? model : guest.car && guest.car.root), firstPaint = () => (looked() && firstOf(looked())) || '';
function putPaint(p) {
  const id = garage.pick.car, root = looked(); keepPaint(id, p); if (id === CAR.id) dropStart(); if (root) { paintCar(root, paintOf(id)); if (guest.car ? guest.car.paint : ownPaint()) room.uniforms.uPaint.value.copy(guest.car ? guest.car.paint : ownPaint()); }
  still = 14; menu.show();
}
const ownPaint = () => { let c = null; model.traverse((o) => { if (o.isMesh && /_Paint$/.test(o.material.name)) c = o.material.color; }); return c; };
const CLEAN = createCarFx(7);
function placeGuest() {
  const g = standing; if (!g) return; g.root.position.set(pose.x + Math.cos(pose.yaw) * g.mid, pose.z - BASE, -(pose.y + Math.sin(pose.yaw) * g.mid)); g.root.rotation.y = pose.yaw; g.look.update(g.root, CLEAN.body, CLEAN.disc); placeLamps(g.root, g.view.cabin.lamps);
}

// The model faces +X. Physics' ground (x, y-left) maps to Three's (x, -z).
// On the track the car sits on the road surface and tilts with it (hills, banking).
const upN = new THREE.Vector3(), fwd = new THREE.Vector3(), side = new THREE.Vector3(), basis = new THREE.Matrix4(), tilt = new THREE.Quaternion();
let leanZ = 0, leanX = 0, bodyY0 = null, roadState = null;      // (roadState: while the car stands in the garage, showCar: where it was on the road)
// the ghost after R (crash.js): the whole car see-through, pulsing 4 times a second between a quarter and half
// seen, then back to solid. A see-through material needs shaders of its own (three.js draws its back, then its front):
// they are built with the car's others before it shows (below), so the first reset has nothing to build.
const ghostMats = [];
let ghostShown = false;
function ghostLook(on) {
  if (!on && !ghostShown) return;
  const turned = on !== ghostShown;
  if (!ghostMats.length) model.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (!ghostMats.includes(m) && !/^Sabre_(Dial|Screen|GearCap)/.test(m.name)) ghostMats.push(m); });   // (the meters stay readable)
  const a = 0.25 + 0.25 * (0.5 + 0.5 * Math.cos(performance.now() / 1000 * 2 * Math.PI * 4));
  for (const m of ghostMats) {
    m.userData.solid ??= { transparent: m.transparent, opacity: m.opacity, depthWrite: m.depthWrite, blending: m.blending };
    const g = m.userData.solid;
    if (on) { m.transparent = true; if (g.blending === THREE.NoBlending) m.blending = THREE.NormalBlending; m.opacity = g.opacity * a; m.depthWrite = false; }
    else { m.transparent = g.transparent; m.blending = g.blending; m.opacity = g.opacity; m.depthWrite = g.depthWrite; }
    if (turned) m.needsUpdate = true;       // pick the right shaders again (built already, so only a look-up)
  }
  ghostShown = on;
}
const rollQ = new THREE.Quaternion(), tilt0 = new THREE.Quaternion(), xAxis = new THREE.Vector3(1, 0, 0), rollOff = new THREE.Vector3(), cgL = new THREE.Vector3();
// where the shade under the car lies (climate/glow.js): on the road, as long as it stands on it
const underCarAt = () => { const h = pose.z - (trackState.ground.height ?? pose.z); return !model || roadState || Math.abs(pose.roll || 0) > 0.3 || h > 0.6 ? null : { x: pose.x, y: pose.y, z: pose.z - h - BASE, yaw: pose.yaw, pitch: Math.atan2(fwd.y, Math.hypot(fwd.x, fwd.z)), long: SPEC.bodyHalf.length, wide: SPEC.bodyHalf.width }; };
function placeModel(dt) {
  if (!model) return;
  const g = trackState.ground, loc = trackState.loc;
  // the ground's slope in the world, then the surface normal and the car's heading laid on the surface
  const hx = g.slopeAlong * loc.tx - g.slopeSide * loc.ty, hy = g.slopeAlong * loc.ty + g.slopeSide * loc.tx;
  upN.set(-hx, 1, hy).normalize();
  const c = Math.cos(pose.yaw), s = Math.sin(pose.yaw);
  fwd.set(c, hx * c + hy * s, -s); fwd.addScaledVector(upN, -fwd.dot(upN)).normalize();
  side.crossVectors(fwd, upN);
  tilt.setFromRotationMatrix(basis.makeBasis(fwd, upN, side));
  // rolled over (crash.js): the car turns about its long axis through its centre of gravity, lifted so its lowest
  // corner sits on the ground (the physics keeps the cg's place on the ground and its height from the car's outline)
  const rolled = Math.abs(pose.roll || 0) > 1e-4;
  if (rolled) { tilt0.copy(tilt); tilt.multiply(rollQ.setFromAxisAngle(xAxis, pose.roll)); }
  model.quaternion.slerp(tilt, rolled || roadState ? 1 : Math.min(1, dt * 12));
  // The suspension riding the road's fine shape (ride.js, in the physics): the body heaves, pitches and rolls on
  // its springs and each wheel follows the road under it. No made-up shake: this is the physics' own motion.
  const ride = pose.ride;
  if (bodyY0 == null) bodyY0 = body.position.y;
  // the model's centre is halfway between the axles; the physics' (and the drawn pose's) x, y is the centre of gravity
  const mid = (car.a - car.b) / 2;
  model.position.set(pose.x + Math.cos(pose.yaw) * mid, pose.z - BASE, -(pose.y + Math.sin(pose.yaw) * mid));
  if (rolled) {   // turn about the cg (mid behind the model's centre, cgHeight up), then lift to the outline's height
    const h = SPEC.cgHeight;
    cgL.set(-mid, h, 0); rollOff.copy(cgL).applyQuaternion(rollQ);
    rollOff.subVectors(cgL, rollOff).applyQuaternion(tilt0);
    model.position.add(rollOff).addScaledVector(upN, cgHeightAt(SPEC, pose.roll) - h);
  }
  // the dark patch under the car lies on the road, also when the car is on its side or roof (it hung in the air over the wheels)
  const under = carLook.patchMesh(); if (under && (rolled || under.userData.rolled)) {
    under.userData.rolled = rolled; if (rolled) { under.quaternion.copy(rollQ).invert(); under.position.set(0, 0.012 - cgHeightAt(SPEC, pose.roll), 0).applyQuaternion(under.quaternion); under.position.y += SPEC.cgHeight; } else { under.quaternion.identity(); under.position.set(0, 0.012, 0); }
  }
  ghostLook(isGhost(car) && !roadState);

  // the body dips under braking and leans out in corners (weight transfer you can see), plus the ride's motion
  leanZ += (pose.ax * 0.004 - leanZ) * Math.min(1, dt * 8);
  leanX += (pose.ay * 0.004 - leanX) * Math.min(1, dt * 8);
  body.rotation.z = leanZ + (ride ? ride.th : 0);
  body.rotation.x = leanX + (ride ? ride.ph : 0);
  body.position.y = bodyY0 + (ride ? ride.z : 0);
  const roll = roadState ? 0 : car.vx / SPEC.wheelRadius;       // free-rolling wheel speed, rad/s (none in the garage, where the car that is driven waits outside)
  const ratio = (car.gear === -1 ? -SPEC.reverse : SPEC.gears[Math.max(0, car.gear - 1)]) * SPEC.finalDrive;
  const spinning = roadState ? 0 : car.rpm * 2 * Math.PI / 60 / ratio;
  const rear = car.rearLocked ? 0 : car.wheelSpin ? spinning : roll;
  const front = SPEC.drive === 'awd' && (car.frontSpin || car.innerSpin) ? spinning : roll;
  ['FL', 'FR', 'RL', 'RR'].forEach((tag, i) => {
    const w = wheels[tag];
    if (w.y0 == null) w.y0 = w.steer.position.y;
    w.steer.position.y = w.y0 + (ride ? ride.zu[i] : 0);
    if (tag[0] === 'F') w.steer.rotation.y = pose.steer;
    w.spin.rotation.z -= (tag[0] === 'F' ? front : rear) * dt;
    if (post) post.setWheelSpin(i, FORCE_SPIN ?? (tag[0] === 'F' ? front : rear));   // wheel spin blur (post.js); ?wheelspin=rad/s to check it in a snapshot
  });
}

// ---------- the camera (cameras.js): V steps through the views, Z / X glance (both: behind), the
// mouse looks round the car. The chosen view is remembered (ui/settings.js); ?cam=hood starts with that one, ?lens=classic with the other lens ----------
const camsOf = (start) => createCameras({ spec: SPEC, look: CAR.look, track, heightAt, water: water ? way.waterOver : null, start }); let cams = camsOf(params.get('cam') || kept.view);
if (params.get('lens') === 'classic' || (kept.lens === 'classic' && params.get('lens') == null)) cams.lens = 'classic';
window.__cams = cams; window.__skyline = skyline;
{ const el = renderer.domElement; let at = null;
  const up = () => { at = null; cams.hold(false); };
  el.addEventListener('pointerdown', (e) => { if (SHOT) return; at = [e.clientX, e.clientY]; if (el.setPointerCapture) el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', (e) => { if (!at) return; cams.drag(e.clientX - at[0], e.clientY - at[1]); cams.hold(true); at = [e.clientX, e.clientY]; });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, up);
  el.addEventListener('wheel', (e) => { e.preventDefault(); if (!SHOT) cams.drag(0, 0, Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.0022)); }, { passive: false }); }
let frameHit = 0;            // the hardest hit since the last frame (m/s): a wall, a tree or a stone
// paused: the world stands still and only the look round moves (dt is then the real time since the last picture)
function moveCamera(dt, paused = false) {
  const seen = tale && tale.shot(); if (seen) return sceneCamera(seen);
  const film = show && show.on && menu.page === 'replay' ? show.shot() : null; if (film && film.kind === 'road') return roadside(film, dt);
  const zu = pose.ride ? (pose.ride.zu[0] + pose.ride.zu[1] + pose.ride.zu[2] + pose.ride.zu[3]) / 4 : 0;
  if (body) body.updateWorldMatrix(true, false);
  cams.keys.left = held.has('KeyZ'); cams.keys.right = held.has('KeyX'); cams.setStick(padNow.on ? padNow.look.x : 0, padNow.on ? padNow.look.y : 0); cams.hitWall(frameHit); frameHit = 0;
  const v = cams.step({ pose, car, ride: zu, body: body ? body.matrixWorld.elements : null, base: BASE, lean: body ? [body.rotation.x, body.rotation.z] : null, hint: trackState.hint, paused, forced: film ? film.kind : bench && bench.on ? 'chase' : null }, dt);
  if (damage && !cams.carSeen) { v.pos[0] -= damage.lean.x; v.pos[2] += damage.lean.y; v.target[0] -= damage.lean.x; v.target[2] += damage.lean.y; }      // (in the nose: it stays outside the wall that the crushed nose stands against)
  camera.position.set(...v.pos); camera.up.set(...v.up); camera.lookAt(...v.target); camera.up.set(0, 1, 0);
  camera.translateX(v.shake[0]); camera.translateY(v.shake[1]); camera.rotateZ(v.shake[2]);
  if (Math.abs(camera.fov - v.fov) > 1e-3 || camera.near !== v.near) { camera.fov = v.fov; camera.near = v.near; camera.updateProjectionMatrix(); }
  if (v.cut && post) post.cut();
}

// a scene of the story: the car stands, and the camera goes round it (story/play.js SHOTS), in the car's own directions; on its other side where a wall or the ground is in the way
let sceneCut = -1;
function sceneCamera(q) {
  const c = Math.cos(pose.yaw), s = Math.sin(pose.yaw), at = ([f, l, u]) => ({ x: pose.x + c * f - s * l, y: pose.y + s * f + c * l, z: pose.z + u }), look = at(q.at); let from = at(q.p), k = clearShare(track, heightAt, look, from, trackState.hint);
  if (k < 0.75) { const o = at([q.p[0], -q.p[1], q.p[2]]), j = clearShare(track, heightAt, look, o, trackState.hint); if (j > k) { from = o; k = j; } } if (k < 1) from = { x: look.x + (from.x - look.x) * k, y: look.y + (from.y - look.y) * k, z: look.z + (from.z - look.z) * k }; cams.clear(from, pose, trackState.hint);
  cams.inside = false; cams.carSeen = true; frameHit = 0; camera.position.set(from.x, from.z - BASE, -from.y); camera.up.set(0, 1, 0); camera.lookAt(look.x, look.z - BASE, -look.y); camera.near = 0.12; camera.fov = q.fov; camera.updateProjectionMatrix(); if (q.cut < sceneCut && post) post.cut(); sceneCut = q.cut;
}
// a camera of the replay's crew, on the roadside (replaycam.js)
function roadside(shot, dt) {
  const v = show.crew.look(shot, pose, dt, camera.aspect); cams.inside = false; cams.carSeen = true; frameHit = 0;
  camera.position.set(v.pos.x, v.pos.z - BASE, -v.pos.y); camera.up.set(0, 1, 0); camera.lookAt(v.target.x, v.target.z - BASE, -v.target.y); camera.near = 0.2; camera.fov = v.fov; camera.updateProjectionMatrix(); if (v.cut && post) post.cut();
}

// ---------- readout ----------
const SURFACE_NAMES = { asphalt: 'asphalt', brick: 'brick paving', slabs: 'stone slabs', gravel: 'gravel', dirt: 'earth track', sand: 'sand', verge: 'off the road (loose verge)' };
const SECTION_NAMES = Object.fromEntries(WORLD.sections.map((x) => [x.name, x.label || x.name]));
const $ = (id) => document.getElementById(id);
const hello = SHOT ? null : createHello($('hello'), WORLD.place.name, storyHere), dash = SHOT ? null : createDash(), lapPaint = createLapHud($('laps')), placesPaint = createLapHud($('places')); let toast = null, words = null;
const say = (id, text, was) => { if (text !== was) { $(id).textContent = text; $(id).style.display = text ? 'block' : 'none'; } return text; };
function hud(quiet) {        // quiet: nothing on the picture (the start screen, the photo stop)
  const inside = cams.inside, W = carView.cabin.warn;
  if (dash) dash.draw({ rpm: car.rpm, redline: SPEC.redline, gear: gearLabel(car), kmh: Math.round(Math.abs(car.vx) * 3.6), shift: car.mode !== 'auto' && car.gear > 0 && car.gear < SPEC.gears.length && car.rpm > SPEC.redline - 500,
    lamps: { handbrake: W.handbrake, off: car.dscOff && !car.spec.race, stability: car.dscActive, traction: car.tcsActive, left: W.left ?? W.turn, right: W.right ?? W.turn, beam: W.beam } }, !quiet && !inside);
  if (miniMap) miniMap.canvas.style.visibility = quiet ? 'hidden' : '';
  // one short line, only when there is something to say
  toast = say('toast', quiet ? '' : postNote.t > 0 ? postNote.text : crashWatch.crashed && !isGhost(car) ? (padNow.on ? 'Y: back on the road' : 'R: back on the road') : car.stalled ? (padNow.on ? 'Stalled: hold the left bumper' : 'Stalled: hold Shift to start it again') : car.noteTimer > 0 ? car.note : '', toast);
  if (!details || quiet) { words = say('details', '', words); return; }
  const flags = [];
  if (car.wheelSpin) flags.push('wheelspin');
  if (car.frontSpin) flags.push('front wheelspin');
  if (car.innerSpin) flags.push('inside wheel spinning');
  if (car.rearLocked) flags.push('handbrake: rear locked');
  if (car.shiftTimer > 0) flags.push('shifting');
  if (car.mode === 'clutch' && car.clutch > 0.05) flags.push(`clutch ${Math.round(car.clutch * 100)}%`);
  if (car.dscActive) flags.push('stability control');
  if (car.tcsActive) flags.push('traction control');
  if (trackState.hitWall > 1) flags.push('wall');
  if (isGhost(car)) flags.push('ghost');
  if (trackState.ground && trackState.ground.water > 0.001) flags.push(`in water, ${(trackState.ground.water * 1000).toFixed(0)} mm`);
  words = say('details', [fpsText, `${modeLabel(car).toLowerCase()}${car.spec.race ? ', easy driving' : car.dscOff ? ', stability control off' : ''}, ${Math.round(car.rpm / 50) * 50} rpm`, `${SECTION_NAMES[trackState.section] || ''}, ${SURFACE_NAMES[trackState.surface] || ''}`, flags.join(', ')].join('\n'), words);
}

// ---------- mini map (minimap.js): round, top right, turns with the car; the menu shows or hides it ----------
miniMap = SHOT || params.get('map') === 'off' ? null : createMiniMap(track, START_FINISH_AT);

// ---------- frame-rate counter (the menu shows it): frames drawn per second, and the slowest frame in that second ----------
// the frame limit (quality.js createPacer), and what the frames teach about this computer (guard.js)
const limitOf = (v) => (v === 'auto' ? QP.fps || 0 : v === 'off' ? 0 : +v), pacer = createPacer(SHOT ? 0 : params.get('fps') != null ? +params.get('fps') : limitOf(kept.limit || 'auto')); let lesson = watchFrames(), limit = kept.limit || 'auto';
function startAgain() { keepPlace(); const q = new URLSearchParams(location.search); if (!q.has('q')) return location.reload(); q.delete('q'); location.search = q.toString(); }      // (without the level in the address, or it would win again)
// Medium, High and Ultra show the same world with the same shaders. What sets them apart is how finely it is drawn: the points on the screen, the sun's far shadows, the sky's
// clouds, the car's own picture of the street, the sun's shafts and the places for sharp pictures. So from one of them to another the game goes on where it is (Dec 26;
// it used to load again from the start). How finely a sheet folds in a crash comes with the next car. To Low and Lite and back it loads again: they show another world.
// pick: what the player chose, 'auto' or a level; afresh: with it what a slow drive had taught is forgotten. -> true: done, false: it has to load again
const ALIKE = ['medium', 'high', 'ultra'];
function takeLevel(pick, afresh = true) {
  if (SHOT || !ready || changing || (bench && bench.on)) return false; let to = pick, by = 'hand', why = ['your own choice'];
  if (afresh) guard.choose(pick, START.chip); if (pick === 'auto') { guard.close(); const d = guard.decide(START.judged); to = d.level; by = d.by; why = d.why; guard.start(QNAME); guard.driving(); }
  if (to !== QNAME && !(ALIKE.includes(to) && ALIKE.includes(QNAME))) return false; const t0 = performance.now();
  if (to !== QNAME) {
    if (QP.shafts) kept.shafts = POST.shafts.on; QNAME = to; QP = QUALITY[to]; POST.shafts.on = QP.shafts && kept.shafts !== false; guard.start(to); guard.driving();
    adapter = makeAdapter(QP, { dpr: devicePixelRatio, w: innerWidth, h: innerHeight, on: params.get('adapt') !== 'off' }); adapter.aim(pacer.target); screenRatio = adapter.base * QP.scale[1]; renderer.setPixelRatio(screenRatio); setShare(adapter.st.scale);
    LOOK.shadow.mapSize = QP.shadow; if (farShade) farShade.resize(QP.shadow); CLOUDS.size = [QP.clouds, QP.clouds / 4]; if (clouds) clouds.resize(CLOUDS.size);
    REFLECT.carSize = QP.carRef; if (reflections) reflections.resize(QP.carRef, [scene, model, guest && guest.car && guest.car.root]); if (shelf) shelf.refit(); if (post) post.cut(); recorder.rest();
    levelAt = [t0, 4];
  }
  Object.assign(START, { pick, by, why, level: to }); PICKED = wantQ = pick; lesson = watchFrames(); recorder.record.info = null; const q = new URLSearchParams(location.search); if (q.has('q')) { q.delete('q'); history.replaceState(null, '', location.pathname + (q.size ? '?' + q : '')); } return true;
}
function teach(ms) {
  if (coverFor > 0 || !menu || !menu.driving || document.hidden) return lesson.rest();
  const told = lesson.tick(ms, adapter.share, pacer.target); if (!told) return;
  if (told === 'well') return guard.ran(START.chip, QNAME, 30); if (told === 'room') return guard.room(START.chip, QNAME);
  if (QNAME === ORDER[0]) return; const to = levelStep(QNAME, -1), byHand = START.by === 'hand' || START.by === 'address', go = () => { if (byHand) guard.choose(to, START.chip); else guard.slow(START.chip, QNAME); if (!takeLevel(byHand ? to : 'auto', false)) startAgain(); };
  if (!byHand) guard.slow(START.chip, QNAME);      // (Auto starts lower next time, whatever is pressed now)
  notice(`${levelName(QNAME)} is too much for this computer`, `The game runs slowly although it already draws as small as it can. ${levelName(to)} shows less beside the road and runs easier; the road, the car and the driving are the same.`, [[`Load it again on ${levelName(to)}`, go], ['Keep driving', null]], told === 'crawl' && !byHand ? { seconds: 12, go } : {});
}
let fpsText = '-- fps';
const fpsMeter = { frames: 0, since: performance.now(), worst: 0 };
function countFrame(now, dtMs) {
  if (!SHOT && !(bench && bench.on)) { pacer.seen(dtMs, adapter.share); adapter.aim(pacer.target); setShare(adapter.tick(dtMs)); if (!(twins && twins.there)) teach(dtMs); }
  fpsMeter.frames++; fpsMeter.worst = Math.max(fpsMeter.worst, dtMs);
  const span = now - fpsMeter.since;
  if (span < 500) return;
  fpsText = `${Math.round(fpsMeter.frames * 1000 / span)} fps${pacer.st.fps ? ` (at most ${pacer.st.fps})` : ''} · slowest ${Math.round(fpsMeter.worst)} ms · ${QNAME}${START.by === 'auto' ? ' (auto)' : ''} · ${Math.round(adapter.st.scale * 100)}% res · ${CHIP}`;
  fpsMeter.frames = 0; fpsMeter.since = now; fpsMeter.worst = 0;
}

// ---------- one frame's drawing: AO first (it needs this frame's depth), then the picture, then the car's reflection
let lastDraw = performance.now(), drawn = 0, shadeNow = 0, warming = false, newCar = false;      // newCar: another car has just been put together: only it is drawn for the first time, the world is as it was
// behind the loading text: everything there is, drawn once in every kind of picture the game makes (warmup.js), in two frames: from the
// driver's seat, with its screens and mirrors and the car as the ghost it is after R; then as usual, both with one photo of every kind for the car's reflection. Then three plain frames, the first of which takes them all
function warmFrame() {
  const seat = coverFor === 5, was = renderer.getPixelRatio(); warming = true; if (QP.direct) renderer.setPixelRatio(0.12);      // (Lite: everything there is, on a picture the size of a stamp: the shaders and shapes are what counts)
  try {
    if (seat) { steadyShadows(scene); carView.update(0.1, { input: {}, steer: 0, crashed: false, inside: true }); ghostLook(true); }
    const draw = () => { drawFrame(); if (seat) carView.drawMirrors(camera, true, true, true); };
    if (newCar) onlyOnce(scene, model, draw); else everythingOnce([scene, ...(parts ? [parts.scene] : [])], draw);
    if (seat) { ghostLook(false); carView.update(0.1, { input: {}, steer: 0, crashed: false, inside: cams.inside }); }
  } catch (e) { console.warn('warming up:', e); }
  warming = false; if (QP.direct) renderer.setPixelRatio(was);
}
function drawFrame() {
  if (!coverFor && !ready && !VIEW && !SHOT) return;      // (nothing to see yet: the loading picture is over it)
  if (coverFor > 3 && !warming) return warmFrame();
  const t = performance.now(), dt = SHOT ? 10 : Math.min(0.25, (t - lastDraw) / 1000); lastDraw = t;
  if (worldLight && renderer.toneMapping !== THREE.NoToneMapping) shadeNow = worldLight.adapt(camera, dt) / WL.adaptEV;      // (how shaded it is here, 0 to 1: the automatic lights go by it)
  if (!warming && !roadState) stream(dt);
  scene.userData.eye = camera.position; scene.updateMatrixWorld();                  // once for all the frame's views (scene.matrixWorldAutoUpdate is off)
  if (shell) shell.step();
  if (post) post.jitter(camera);              // the temporal smoothing's sub-pixel shift, for the AO pass and the picture alike
  without(!orbit && !VIEW && !cams.carSeen ? model : null, () => {      // (from the bumper the car itself is not in the picture)
    if (ssao) { const om = scene.overrideMaterial; ssao.render(scene, camera); scene.overrideMaterial = om; }
    if (post) { if (SHOT) post.cutBlur(); post.render(scene, camera, dt); }
    else renderer.render(scene, camera);
  });
  if (!post) {
    if (parts) { parts.setTarget({ depth: null, width: 1, height: 1, softOn: false }); renderer.autoClear = false; renderer.render(parts.scene, camera); renderer.autoClear = true; }
  }
  // from the driver's seat two frames in three draw a mirror and the third may photograph a piece of the street for the car's
  // reflection, never both in one frame; the reflection itself is painted anew in every frame
  const seat = !orbit && (cams.inside || !!(VIEW && VIEW.inside)) && !!model && model.parent === scene, third = drawn++ % 3 === 0;
  if (reflections && !roadState) { if ((orbit || seat || cams.carSeen || third) && (warming || drawn % SCENE.car.paint === 0)) reflections.updateCar(!seat || third, warming); reflections.updateWater(camera); }
  carView.drawMirrors(camera, seat, !third);
  if (levelAt && !--levelAt[1]) { loadTimes.note(`to ${levelName(QNAME)} without loading`, performance.now() - levelAt[0]); levelAt = null; }
  if (startPic > 0 && !--startPic) { const gl = renderer.getContext(); keepStart(renderer.domElement, `${CAR.id} ${QNAME}`, gl, () => { renderer.setRenderTarget(null); renderer.state.bindFramebuffer(gl.READ_FRAMEBUFFER, null); }); }
  if (coverFor > 0 && --coverFor === 0) { loadStep('done'); if (SCENE.light.kind !== 'full') letGo(scene); document.getElementById('loading').remove(); try { sessionStorage.removeItem('peregrine.load'); } catch (e) { /* storage blocked */ } if (!SHOT && !(bench && bench.on) && params.get('bench') !== '1' && menu.driving && backAt == null && !started) hello.show(); if (tale && !started && !(bench && bench.on) && params.get('bench') !== '1') tale.begin();      // (not after another car or picture quality: you were driving already)
    if (!started) loadTimes.done({ level: levelName(QNAME), threads: navigator.hardwareConcurrency, book: BOOK && BOOK.st }); else if (newCar) loadTimes.note(`${SPEC.name || CAR.id} in place of the car before`, performance.now() - carAt);
    ready = started = true; newCar = false; if (backAt == null && !SHOT && isHome(track, trackState, car)) startPic = 4; if (shelf) shelf.refining = true;      // (the rest of the pictures in full, now that the drive goes on)
    if (!SHOT) guard.driving();
    if (!SHOT && (recorder.before || START.fell)) showReport('Last time the game stopped by itself', `${!START.fell ? '' : START.fell.from === START.fell.to ? 'It was on its lightest setting already: close other programs and browser tabs before you drive. ' : `So it starts on ${levelName(START.fell.to)} now, which asks much less of this computer. `}Copy the report and send it: it says where and what was going on.`, recorder.before ? reportText(recorder.before) : `stopped while loading on ${START.fell.from}, ${CHIP}`,
      START.fell && START.fell.from !== START.fell.to ? [[`Go back to ${levelName(START.fell.from)}`, () => { guard.choose(START.pick === 'auto' ? START.fell.from : START.pick, START.chip); startAgain(); }]] : []); }
}

// ---------- R (crash.js, track.js resetCar): back on the road 10 m behind, standing, upright, a ghost for 2 s.
// Drive at once. In a timed lap it never goes back over the start line (that would restart the clock).
const crashWatch = createWatch();
// what the driver does, step by step, so that it can be watched again (replay.js); `show`: watching it (below, replayshow.js)
// the other cars (traffic.js; ?traffic=off): they come with a mission and drive on once it is over. Their files are fetched once the game is on the road
const flow = prov && params.get('traffic') !== 'off' ? createFlow({ track, prov, level: QNAME }) : null, traffic = flow || (SHOT || !track.net || params.get('traffic') === 'off' ? null : createTraffic({ track })), trafficCars = traffic && !flow && createTrafficCars({ scene, camera, base: BASE, post, models: Object.keys(TRAFFIC_CARS) });
// who sits beside you while a job takes somebody along (passenger.js)
let riderFor = 0; const rider = SHOT || params.get('rider') === 'off' ? null : createPassenger();
function riderStep(dt) {
  if (!rider || !model || changing || (show && show.on)) return; const m = !inRoom() && onMission(missions) ? missions.now : null, name = m && RIDERS[m.id];
  if (name) { if (riderFor !== missions.runs) { riderFor = missions.runs; rider.sit(name, CAR.look, body, async (g) => { for (const o of g.children[0].children) if (post) post.attachGhost(o); ghostMats.length = 0; if (renderer.compileAsync) await compileFor(g); }); } } else if (rider.who) rider.leave(inRoom()); rider.step(dt, car);
}
// a province's road: people and vehicles are there whenever you drive freely or on a job; in a race against the clock nobody else drives; in a room with friends nobody
function flowStep(dt, back) {
  if (!(show && show.on)) { if (inRoom()) { if (flow.on) { flow.stop(); flow.clear(); } } else { flow.wake(); flow.race = !!laps.mode && !(bench && bench.on); flow.quiet = !!(bench && bench.on); if (flow.quiet) flow.step(car, null, Math.min(0.05, dt)); } }
  flow.settle(dt); land.drawn.go(flow, { x: camera.position.x, y: -camera.position.z }, back);
}
let trafficWay = null, trafficFor = null; if (trafficCars && reflections) reflections.leave(trafficCars.root);
function trafficStep() {      // once a picture
  if (!trafficCars || (show && show.on) || inRoom()) return; if (started && !trafficCars.asked) { trafficCars.asked = true; trafficCars.loadAll(); }
  const m = !laps.mode && !(bench && bench.on) && onMission(missions) && !missions.now.route ? missions.now : null; let way = m && guide && guide.way;
  if (!m) { if (traffic.on) { traffic.stop(); trafficFor = trafficWay = null; tape.cut(); } if (traffic.cars.length && (laps.mode || (bench && bench.on))) { traffic.clear(); tape.cut(); } return; }
  // a mission with stops: the traffic is on its whole way, not only up to the next box, until you leave it
  if (m && m.stops.length && m.way) { if (trafficFor !== missions.runs) { m.way.reset(); way = m.way; } else if (trafficWay === m.way) { m.way.at(car.x, car.y, car.z); if (m.way.off < ROUTE.lost) way = m.way; } }
  if (!way || !trafficCars.here.length || way === trafficWay) return; if (trafficFor === missions.runs) traffic.reroute(way, car); else traffic.start(way, missions.cls, car, { salt: (trafficSalt += 17) + performance.now() % 997, models: trafficCars.here, not: CAR.id, parked: m.cars ? { box: m.to[missions.cls], cars: m.cars } : null }); trafficFor = missions.runs; trafficWay = way; tape.cut();
}
let trafficSalt = 1, flowAt = '';
const tape = SHOT ? null : createTape({ car, state: trackState, watch: crashWatch, props: track.props, traffic }); let show = null; if (props && tape) props.onBack = (id) => tape.note('pot', { id });
// ---------- driving together (friends.js, FRIENDS_NOTES.md): up to eight in this world, joined by a link (?room=). Alone none of this does anything.
// Racing each other: friends/race.js; here only what it does to this car, `ownEasy` your own way of driving meanwhile.
// In a room the missions, the time laps, the traffic and the replay rest: the world is the same for everybody, and time never stands still in it
const SEAT = 'peregrine.room', inRoom = () => !!mates && mates.on, asCar = new Map(), mateFx = [], twins = SHOT ? null : watchTwins(), nameAt = new THREE.Vector3();
let ownEasy = null, toGrid = false, raceSet = { run: kept.friendsrun || 'nagbeli', laps: kept.friendslaps || 1, rule: kept.friendsrule || 'class' }; function racing(what) { return !!mates && !!mates.race && mates.race[what]; }
let mateCars = null, mateNames = null, askedRoom = SHOT ? null : params.get('room'); const setupOf = async (id, setup) => { const k = `${id}.${setup}`; if (!asCar.has(k)) asCar.set(k, (await fetchCar(id, setup)).spec); return asCar.get(k); };
const mates = SHOT || !track.net ? null : createFriends({ track, car, state: trackState, cars: CARS.map((c) => c.id), paints: isPaint, specOf: async (id, setup, soft) => { const s = await setupOf(id, setup).catch(() => setupOf(id, 'stock')); return soft ? raceSpec(s) : s; },
  mine: () => ({ car: CAR.id, setup: CAR.setupId, easy, paint: paintOf(CAR.id) }), signs: () => { const W = carView.cabin.warn; return { horn: carView.cabin.pressed.horn > 0.5, lights: carView.cabin.lamps.head > 0.5, blink: (W.left ? 1 : 0) + (W.right ? 2 : 0) }; },
  url: () => `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/room?code=${mates.code}`, say: (t) => { postNote.text = t; postNote.t = 4; },
  dress(slot, id) {
    if (!mateCars) { mateCars = createTrafficCars({ scene, camera, base: BASE, post, name: 'friends', most: 8, models: Array.from({ length: 7 }, (_, i) => `p${i}`) }); if (reflections) reflections.leave(mateCars.root); mateNames = createNames((x, y, z, o) => { nameAt.set(x, z - BASE, -y); o.d = nameAt.distanceTo(camera.position); nameAt.project(camera); o.front = nameAt.z < 1; o.x = (nameAt.x + 1) / 2 * innerWidth; o.y = (1 - nameAt.y) / 2 * innerHeight; }); }
    mateCars.load(`p${slot}`, `${id}_friend`);
  },
  race: { runs, clsOf: (id) => (id === CAR.id ? classNow() : shop.classOf(id)),
    put(at, soft) { menu.drive(); if (soft !== easy) { ownEasy = easy; setEasy(soft, false); } toGrid = true; freshCar((c) => standAt(track, c, at)); toGrid = false; lapGo = 0; wrongWay.t = 0; carView.cabin.crash = 0; if (sound) sound.chime('aboard'); }, back() { if (ownEasy != null && easy !== ownEasy) setEasy(ownEasy, false); ownEasy = null; } },
  changed() { if (menu && menu.paused && ['friends', 'map', 'race', 'pause'].includes(menu.page)) menu.keep(() => {}); } });
if (mates) mates.race.onask = () => { if (sound) sound.chime('aboard'); };
function enterRoom(code = null) {
  if (!mates) return; stopMission(missions); missions.goal = null; paid = null; offered = false; cancelLaps(laps); lapResult = null; justDone = lapGo = 0; if (traffic) { traffic.stop(); traffic.clear(); trafficFor = trafficWay = null; } tape.clear(); tape.on = false;
  if (code ? !mates.join(code) : !mates.start()) { tape.on = true; return; } let was = null; try { was = sessionStorage.getItem(SEAT); sessionStorage.setItem(SEAT, mates.code); } catch (e) { /* storage blocked */ } if (was === mates.code) mates.met(); roomInAddress();      // (loaded again in the middle of it: you stay where you are)
}
function roomInAddress() { const q = new URLSearchParams(location.search); if (inRoom()) q.set('room', mates.code); else q.delete('room'); try { history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '')); } catch (e) { /* not allowed */ } }
function leaveRoom() { mates.leave(); roomLeft(); }
function roomLeft() { roomOn = false; try { sessionStorage.removeItem(SEAT); } catch (e) { /* storage blocked */ } roomInAddress(); tape.clear(); tape.on = true; if (mateCars) mateCars.update(null, 0); if (mateNames) mateNames.draw([], false); placesPaint(''); }
// (somebody who still stands at the base: beside them in the yard, where nobody is)
function yardSpot(d) {
  const H = track.home && track.home.stand; if (!H || Math.hypot(d.x - H.x, d.y - H.y) > 40) return null; const taken = [d, ...mates.list().filter((p) => p.at).map((p) => p.at)];
  for (const k of [-1, 1, -2, 2, -3, 3]) { const S = { ...H, x: H.x - Math.sin(H.yaw) * 3.4 * k, y: H.y + Math.cos(H.yaw) * 3.4 * k }; if (groundAt(track, locate(track, S.x, S.y, H.hint ?? -1)).home > 0.5 && !taken.some((q) => Math.hypot(q.x - S.x, q.y - S.y) < 3)) return S; } return null;
}
// to somebody: on the road behind them, a ghost for the first two seconds
function goToMate(p) { const f = p.p ? p.p.f : p.f; if (!f) return; const d = f.drawn(), S = yardSpot(d) || behind(track, locate(track, d.x, d.y, f.hint), d.yaw); menu.drive(); freshCar((c) => standAt(track, c, S)); car.ghost = ghostSteps(PHYSICS_DT); }
let roomOn = false;
// once a picture of the drive, before its steps
function matesFrame(now, dt) {
  if (askedRoom != null && ready) { const c = askedRoom; askedRoom = null; if (ROOM_NAME.test(c)) enterRoom(c); } if (roomOn && !inRoom()) roomLeft(); if (!inRoom()) return; roomOn = true;
  mates.frame(now, acc, dt); const to = mates.first(); if (to) goToMate(to);
}
function matesPicture(dt, back, dark) {
  if (!inRoom() || !mateCars) return; const L = mates.pictures(dt); for (const C of L) {
    if (C.said !== C.hi) { C.said = C.hi; const l = paintLook(C.hi.paint); C.paint = new THREE.Color(l ? l.hex : FIRST[C.hi.car] || '#888888'); C.hex = '#' + C.paint.getHexString(); C.flake = l ? Math.min(1, l.metal * 1.6) : 0.5; C.plate = C.slot; mateCars.plate(C.slot, C.name); }
    if (C.z != null && FX) mateSmoke(C, dt);
  }
  mateCars.update({ cars: L }, dt, { back, dark, me: { yaw: pose.yaw, v: Math.abs(car.vx) } }); mateNames.draw(L, menu.driving);
}
// the smoke, dust, spray and tyre marks of the others, as your own (carfx.js), while they are near
function mateSmoke(C, dt) {
  const F = mateFx[C.slot] ??= { fx: createCarFx(11 + C.slot), sig: makeSignals(), out: { spawn: fxOut.spawn, mark: (i, piece) => { if (!marks) return; piece.z = roadZ(piece.x, piece.y); marks.add(4 + 4 * C.slot + i, piece); } } }, G = C.ground, f = mates.list().find((p) => p.n === C.n);
  if (!f || !f.p.f || C.show < 0.9 || C.road !== 'on' || Math.hypot(C.x - pose.x, C.y - pose.y) > 140) { F.fx.lastMark.fill(null); if (marks && F.near) for (let i = 0; i < 4; i++) marks.break(4 + 4 * C.slot + i); F.near = false; return; } F.near = true;
  const c = f.p.f.car, K = f.p.f.news.keys, d = f.at, S = c.spec, cy = Math.cos(d.yaw), sy = Math.sin(d.yaw); readSignals(F.sig, { ...c, x: d.x, y: d.y, z: C.z, yaw: d.yaw }, S, K, G.grip ?? 1);
  stepCarFx(F.fx, F.sig, { surface: Math.abs(C.at.d) > G.width / 2 ? (G.home > 0.5 ? 'brick' : 'verge') : G.surface, water: G.water || 0, edgeGap: G.width ? G.width / 2 - Math.abs(C.at.d) - S.track / 2 : null, car: c, spec: S, input: K, hitWall: 0, hitSolid: 0, scrape: null, exhaust: [], back: { x: -cy, y: -sy }, launch: false }, dt, F.out);
}
// the wide land ends somewhere, and its rivers are deep: past either the car is put back on the nearest road, with a word why
const LAND_END = 24, DEEP = 0.85; let sunk = 0;
function landGuard(dt) {
  if (SHOT || show || !baked) return false; const B = baked.meta.bounds, w = track.net && track.net.rivers && track.net.rivers.at(car.x, car.y), out = car.x < B.minX + LAND_END || car.x > B.maxX - LAND_END || car.y < B.minY + LAND_END || car.y > B.maxY - LAND_END;
  sunk = w && w.level - car.z > DEEP ? sunk + dt : 0; if (!out && sunk < 1.4) return false; sunk = 0;
  postNote.text = out ? 'The land ends here: back on the road' : 'Too deep: back on the road'; postNote.t = 3; return true;
}
function resetHere() {
  let sTarget = null;
  if (laps.mode && !run.route) {
    const u = (((trackState.loc.s - laps.sLine) % laps.L) + laps.L) % laps.L;
    if (u < CRASH.resetBack) sTarget = laps.sLine + 0.5;
  }
  resetCar(track, car, trackState, PHYSICS_DT, sTarget);
  capture(car, poseA); capture(car, poseB); capture(car, pose); acc = 0;
  cams.snap(pose);                                               // camera straight behind, no blur across the jump
  crashWatch.slow = 0; crashWatch.sinceHit = 99; crashWatch.crashed = false; if (damage) damage.repair();      // (and it is whole again)
  if (tape) { tape.note('repair'); tape.cut(); }
}

// ---------- a drive's start: a fresh car, stopped, facing along the track; put(car): where (so far behind the start line, or at the base) ----------
function freshCar(put) {
  if (bench && bench.on) bench.toggle(); lapResult = null; cancelLaps(laps); if (racing('way') && !toGrid) mates.race.leave('You are out of the race');
  const keep = { mode: car.mode, dscOff: car.dscOff };
  Object.assign(car, createCar(specNow()), keep);
  Object.assign(trackState, put(car));
  capture(car, poseA); capture(car, poseB); capture(car, pose); acc = 0;
  cams.snap(pose);                                               // camera straight behind, no blur across the jump
  crashWatch.slow = 0; crashWatch.sinceHit = 99; crashWatch.crashed = false; if (damage) damage.repair();
  if (tape) { tape.note('repair'); tape.cut(); }
}
// ---------- a timed run (runs.js): the car on its start line, 3, 2, 1 and the clock. From anywhere, also in the middle of another one: this is 'Start again' too ----------
// how far along what is timed the car is: metres round the lap, or along a track's own way
const runAt = () => (run.route ? (laps.mode ? run.route.at(car.x, car.y, car.z) : 0) : trackState.loc.s);
function pickRun(id) { if (id === run.id) return; run = runs.find((r) => r.id === id) || runs[0]; settings.set('run', run.id); setRun(laps, run, book.kept(run.id)); }
function startRun() {
  stopMission(missions); paid = null; lastDone = 'run';
  if (run.route) run.route.reset(); freshCar((c) => (run.route ? standAt(track, c, run.route.start) : placeOnGrid(track, c, START_FINISH_AT - Math.round(run.from)))); justDone = 0;
  startLaps(laps); lapGo = 0; clearTape(runTape); book.ghost(run.id);      // (its ghost is read from the store now, not in the middle of the drive)
}
const AGAIN_FOR = 30;
function lapDone() {           // the run ends, the car drives on; the pause menu starts another
  if (tape) tape.note('lap', { time: laps.result.time, best: laps.newBest, name: run.id === 'lap' ? '' : run.title });
  lapResult = laps.result; lapResult.show = RESULT_FOR; justDone = AGAIN_FOR; book.done(laps, runTape);
}
// ---------- a mission: the car in its box (a lap: on the start line), 3, 2, 1 and the clock. From anywhere: this is 'Start again' too
function startOn(m, how = (tale && tale.takes(m)) || { cls: missions.cls }) {
  if (typeof how === 'string') how = { cls: how }; if (tale && m.tale) how = tale.takes(m) || how; const { cls, patient = false } = how, back = patient ? missions.back || missions.cls : null; lastHow = how; cancelLaps(laps); lapResult = null; justDone = lapGo = 0; paid = null; offered = false; lastDone = 'mission'; lastMission = m; if (!patient) settings.set('klass', cls); const at = m.start || m.box;
  freshCar((c) => (at.hint != null ? standAt(track, c, at) : placeOnGrid(track, c, START_FINISH_AT - at.s, at.d))); startMission(missions, m, { carClass: classNow(), ...how, cls, easy, patient, back }); if (sound && !m.start && !m.auto) sound.chime('aboard');
}
let lastMission = null, lastHow = null;
// one step of it, after the car's own (missions.js)
function missionStep() {
  if (inRoom() || laps.mode || (bench && bench.on)) return null; Object.assign(missionMe, { x: car.x, y: car.y, z: car.z, yaw: car.yaw, speed: Math.hypot(car.vx, car.vy), s: trackState.loc.s, half: SPEC.bodyHalf }); const e = stepMissions(missions, missionMe, PHYSICS_DT);
  if (e === 'offer') offered = true; else if (e === 'stop') { if (sound) sound.chime('aboard'); } else if (e === 'done' || e === 'late') {
    const r = missions.result; if (r.mission.auto) { tale.done(r.mission.id, r); paid = null; justDone = 0; return e; } const had = wallet.rs, was = wallet.add(r), can = shop.reached(had, wallet.rs); paid = { result: r, was, can: can ? titleOf(can) : '', show: PAID_FOR, bye: tale ? tale.done(r.mission.id, r) : '' }; justDone = AGAIN_FOR; if (sound) sound.chime(r.pay ? 'paid' : 'late'); if (tape && r.pay) tape.note('lap', { time: r.time, best: false, name: r.mission.title });
  }
  return e;
}
// 'Start again', under a result
const againNow = () => (lastDone === 'mission' && lastMission ? startOn(lastMission, lastHow) : timeLap(run.id));
// the ghost of the best time and the light at a short run's finish, at the moment that is drawn (between the last two physics steps)
function drawGhost(dt, quiet) {
  if (!ghostCar) return; const on = laps.running && !quiet && !(bench && bench.on), left = on ? toFinish(laps) : null;
  if (tale) taleFrame(dt, quiet || !!(bench && bench.on)); if (on) ghostCar.update(book.ghost(run.id), Math.max(0, laps.t - PHYSICS_DT + acc), pose, camera.position, renderer.toneMappingExposure, dt); else if (ghostCar.seen) ghostCar.hide();
  { const M = missions.now && missions.now.route; const W = !quiet && racing('way'); finish.update(W ? W.id : M && !quiet ? M.id : on ? run.id : null, W ? W.len - W.u : M ? M.len - M.u : left, renderer.toneMappingExposure); } missionBoxes.update(missions, pose, renderer.toneMappingExposure, quiet || inRoom() || !!(tale && tale.scene) || laps.mode || !!(bench && bench.on));
}
let lapSeen = 0;
// the gold boxes on the small map: all of them while you drive freely, the one you are led to at its rim; in a mission only the end of it
const missionSpots = missionList.map((m) => ({ m, logo: m.id, x: m.box.x, y: m.box.y, goal: false })), endSpot = [{ logo: null, x: 0, y: 0, goal: true }]; let spotsFor = '', spotsHere = missionSpots;
function spotsNow() {
  if (inRoom() || laps.mode || (bench && bench.on)) return null; if (!onMission(missions)) { const f = missions.cls + (tale ? tale.turn : ''); if (spotsFor !== f) { spotsFor = f; spotsHere = missionSpots.filter((q) => missions.shows(q.m)); } for (const q of spotsHere) q.goal = q.m === missions.goal; return spotsHere; }
  const e = endOf(missions); if (!e) return null; endSpot[0].logo = missions.now.id; endSpot[0].x = e.x; endSpot[0].y = e.y; return endSpot;
}
// the way that is shown: to the box you picked, or to the next one of the mission that runs. By the shortest road, made anew when you leave it (wayfind.js)
const guide = finder && createGuide(finder), guideMe = { x: 0, y: 0, z: 0, R: track, i: 0 };
function guideStep(dt) {
  const to = !guide || laps.mode || (bench && bench.on) || (missions.now && missions.now.route) ? null : onMission(missions) ? endOf(missions) : missions.goal && missions.goal.box;
  Object.assign(guideMe, { x: car.x, y: car.y, z: car.z, R: trackState.road || track, i: trackState.road ? trackState.at.a : trackState.loc.i }); if (guide) { guide.lead(to || null, guideMe, dt); missions.left = to ? guide.left(guideMe) : null; }
}
const shownWay = () => (missions.now && missions.now.route) || (guide && guide.way);
function lapHud(dt, quiet) {
  const t = performance.now(), real = quiet ? 0 : Math.min(1, (t - lapSeen) / 1000); lapSeen = t;      // (the player's own seconds: a frame counts for 0.1 s at most, so on a slow computer the result stood far too long)
  justDone = Math.max(0, justDone - real); lapGo -= dt; if (lapResult && (lapResult.show -= real) < 0) lapResult = null;
  if (laps.running) laps.top = Math.max(laps.top, Math.abs(car.vx));
  if (paid && (paid.show -= real) < 0) paid = null;
  guideStep(dt); if (inRoom()) return raceHud(dt, quiet); const M = missions.phase === 'run' && missions.now.route, R = laps.running ? run.route : M || null, lost = !!R && R.off > ROUTE.lost, wrong = (laps.running || M) && !lost && (R || !trackState.loc.away) && stepWrongWay(wrongWay, R ? R.way() : trackState.loc, car, dt), again = padNow.on ? 'Menu, then A' : 'Esc, then Enter';
  const words = quiet || (bench && bench.on) || laps.mode || lapResult || (justDone > 0 && lastDone === 'run') ? '' : missionWords(missions, { s: trackState.loc.s, me: car, go: lapGo, result: paid && paid.result, was: paid && paid.was, can: paid ? paid.can : '', bye: paid ? paid.bye : '', money: wallet.rs, again, aim: tale ? tale.aim : '', turn: shownWay() && !lost ? shownWay().next() : null, sign: M ? (lost ? 'Back to the way' : wrong ? 'Wrong way' : '') : '' });
  lapPaint(words || (quiet || (bench && bench.on) || !(laps.mode || lapResult || (justDone > 0 && lastDone === 'run'))) ? words : lapWords(laps, { go: lapGo, wrong, lost, turn: R && !lost ? R.next() : null, result: lapResult, run, again }));
}

// a race with friends: the question, the clock with your place, the result (ui/friendsrace.js)
function raceHud(dt, quiet) {
  const W = racing('way'), wrong = W && mates.race.phase === 'run' && !mates.race.lost && stepWrongWay(wrongWay, W.way(), car, dt); lapPaint(quiet ? '' : raceWords(mates, { go: lapGo, wrong, titleOf, key: padNow.on ? 'Menu, then A' : 'Enter' })); placesPaint(quiet ? '' : placesWords(mates));
}
const raceAct = { ask() { const run = runs.find((r) => r.id === raceSet.run) || runs[0]; mates.race.ask({ run, laps: run.id === 'lap' ? raceSet.laps : 1, rule: raceSet.rule }); menu.drive(); }, start() { if (!mates.race.start()) menu.keep(() => {}); }, join() { mates.race.join(); menu.drive(); }, leave() { mates.race.leave(); menu.keep(() => {}); }, garage() { menu.to('garage'); } };
// Enter in the drive, or a click on the words: join, or go to the start line
function raceKey() { if (!inRoom() || !menu.driving || mates.race.phase !== 'ask') return; if (mates.race.mine) mates.race.start(); else if (!mates.race.in) mates.race.join(); }
addEventListener('keydown', (e) => { if (!e.repeat && /Enter$/.test(e.code)) raceKey(); });

// ---------- visual effects, once a frame (from the drawn car, so they sit where the car is drawn) ----------
const exhaustNodes = [];
const fxV = new THREE.Vector3();
function updateEffects(dt) {
  const t0 = performance.now();
  const cy = Math.cos(pose.yaw), sy = Math.sin(pose.yaw);
  const vxW = car.vx * cy - car.vy * sy, vyW = car.vx * sy + car.vy * cy;
  updateWind(wind, dt, [{ x: pose.x, y: pose.y, z: pose.z, vx: vxW, vy: vyW, length: 2 * SPEC.bodyHalf.length, width: 2 * SPEC.bodyHalf.width }]);
  if (!FX) return;
  const g = trackState.ground || {};
  readSignals(fxSig, { ...car, x: pose.x, y: pose.y, z: pose.z, yaw: pose.yaw }, SPEC, fxInput || {}, g.grip ?? 1);
  // where the body scrapes: the corner towards the wall, or the nose on a trunk or stone
  let scrape = null;
  if (fxHit > 0.3 && trackState.loc) {
    const side = Math.sign(trackState.loc.d) || 1, nx = -trackState.loc.ty * side, ny = trackState.loc.tx * side;
    scrape = { x: pose.x + nx * SPEC.bodyHalf.width, y: pose.y + ny * SPEC.bodyHalf.width, z: pose.z, vx: vxW, vy: vyW };
  } else if (fxSolid > 0.3) scrape = { x: pose.x + cy * SPEC.bodyHalf.length, y: pose.y + sy * SPEC.bodyHalf.length, z: pose.z, vx: vxW, vy: vyW };
  if (model && !exhaustNodes.length) model.traverse((o) => { if (/Exhaust/.test(o.name) && o.isMesh) exhaustNodes.push(o); });
  const exhaust = exhaustNodes.map((o) => { o.getWorldPosition(fxV); return { x: fxV.x, y: -fxV.z, z: fxV.y + BASE, vx: vxW, vy: vyW }; });
  const edgeGap = trackState.loc && g.width ? g.width / 2 - Math.abs(trackState.loc.d) - SPEC.track / 2 : null;   // the outer tyre's distance from the road edge
  stepCarFx(carFx, fxSig, { surface: trackState.surface, water: Math.max(g.water || 0, climate ? climate.film(pose.x, pose.y) : 0), rain: climate ? climate.S.w.rain : 0, edgeGap, car, spec: SPEC, input: fxInput, hitWall: fxHit, hitSolid: fxSolid,
    scrape, exhaust, back: { x: -cy, y: -sy }, launch: fxLaunch }, dt, fxOut);
  fxHit = 0; fxSolid = 0; fxLaunch = false;
  // river mist: a few faint cards drifting low over the water near the crossing, renewed as they fade
  mistT -= dt;
  if (mistT <= 0 && mistSpots.length) {
    mistT = 0.5;
    const q = mistSpots[Math.floor(Math.random() * mistSpots.length)];
    if (Math.hypot(q.x - pose.x, q.y - pose.y) < 260) parts.spawn({ layer: 0, tex: 0, x: q.x + (Math.random() - 0.5) * 40, y: q.y + (Math.random() - 0.5) * 40,
      z: q.h + 0.4 + Math.random() * 0.8, vx: 0, vy: 0, vz: 0, size: 6 + Math.random() * 6, grow: 0.15, life: 14 + Math.random() * 8,
      col: [0.9, 0.92, 0.95], alpha: 0.07, drag: 0.15, wind: 1 });
  }
  if (water) { const sp = Math.hypot(vxW, vyW); if ((g.water || 0) > 0.002 && sp > 1) water.car(pose.x, pose.y, sp); else water.car(); }   // its wake (riverfoam.js)
  if (waterFx) stepWaterFx(waterFx, dt, { x: camera.position.x, y: -camera.position.z }, (p) => parts.spawn(p)); if (longFx) stepLongFx(longFx, dt, { x: camera.position.x, y: -camera.position.z }, (p) => parts.spawn(p));
  parts.update(dt, (x, y, z) => windAt(wind, x, y, z), camera, light);
  marks.update(dt);
  carLook.update(model, carFx.body, carFx.disc, 0, carFx.screen);
  track.under = underHill(trackState.at);
  if (envfx) envfx.update(dt, 0, camera, { x: pose.x, y: pose.y, z: pose.z, vx: vxW, vy: vyW, speed: Math.abs(car.vx), yaw: pose.yaw });
  if (ambient) ambient.update(dt, { x: pose.x, y: pose.y });
  fxCost = fxCost * 0.95 + (performance.now() - t0) * 0.05;
}
let fxCost = 0;
window.__fxCost = () => fxCost;
// (for the picture tools: seconds of mist and spray at once, since a picture there takes longer than the mist needs to rise)
window.__mist = (n) => { const at = { x: camera.position.x, y: -camera.position.z }, put = (p) => parts.spawn(p); for (let k = 0; k < n * 20 && parts; k++) { if (longFx) stepLongFx(longFx, 0.05, at, put); if (waterFx) stepWaterFx(waterFx, 0.05, at, put); parts.update(0.05, (x, y, z) => windAt(wind, x, y, z), camera, light); } };

// ---------- sound (sound/, SOUND_NOTES.md): the engine, the tyres, hits and the world, made while you drive; ?sound=off ----------
const earDir = new THREE.Vector3(), NOTHING = [];
await breathe(); sound = SHOT || params.get('sound') === 'off' ? null : createSound({ car, spec: SPEC, track, state: trackState, way: track.river ? way : null, params, land: { pieces: fillPlan && fillPlan.pieces, houses, washing: propPlan && propPlan.washing, poles: propPlan && propPlan.poles, river: water && water.data }, note: (t) => { postNote.text = t; postNote.t = 2; },
  world() {
    const p = camera.position, x = p.x, y = -p.z, z = p.y + BASE, w = windAt(wind, x, y, z), sim = envfx ? envfx.sim : {};
    camera.getWorldDirection(earDir);
    return { cam: { x, y, z, yaw: Math.atan2(-earDir.z, earDir.x) }, inside: cams.inside, wind: Math.min(9, Math.hypot(w[0], w[1])), pigeons: sim.wings, strings: sim.strings, cabin: carView.cabin,
      fx: { birds: sim.allBirds, events: sim.events, fruit: sim.fruit && sim.fruit.free, kicked: sim.counts && sim.counts.kicked, trees: sim.nearTrees, devils: ambient && ambient.devils.list },
      planes: ambient && ambient.state.on ? [ambient.state] : null, traffic: inRoom() ? mates.shown : traffic && traffic.cars, onRails: !!(bench && bench.on), watching: !!(show && show.on), away: show && show.on && show.shot().kind === 'road' ? show.away(pose.x - x, pose.y - y, pose.z - z, Math.atan2(-earDir.z, earDir.x)) : null, broke: damage ? damage.heard : NOTHING, steam: damage && damage.steaming ? 1 : 0 };
  } });
window.__sound = sound;

// ---------- the pause menu (Esc), the map (M) and what is kept (ui/) ----------
const key = (type, code) => dispatchEvent(new KeyboardEvent(type, { code, bubbles: true, cancelable: true })), press = (code) => { key('keydown', code); key('keyup', code); }, padHeld = {};
const now = () => ({ view: cams.id, lens: cams.lens, blur: POST.blur.mode, grade: POST.grade, shafts: QP.shafts ? POST.shafts.on : kept.shafts ?? true, smooth: POST.taa.on, limit, gearbox: car.mode, stability: !car.dscOff, details, shaking, ghost: !ghostCar || ghostCar.on,
  wiper: carView.cabin.wiper, fog: carView.cabin.fog, dome: carView.cabin.dome, windows: carView.cabin.down });
function keepSettings() { settings.watch(now()); }
keepSettings();
let PICKED = START.by === 'address' ? QNAME : START.pick;
let still = 0, wantQ = PICKED;                       // still: pictures left to draw while time stands (the smoothing needs a few)
const cycle = (list, v, by) => list[(list.indexOf(v) + by + list.length) % list.length], onOff = (v) => (v ? 'On' : 'Off');
const WIPERS = ['Off', 'Now and then', 'Slow', 'Fast'], flip = (name) => () => { pressSwitch(carView.cabin, name); };
// Change car (ui/garage.js): car, setup and world; what is picked is kept, and the game loads again with it
await breathe(); const toCamera = Math.atan2(...((d) => [-d[2], d[0]])(climate ? climate.fine() : light.state.dir)) + 50 * Math.PI / 180, sizeOf = () => ({ long: SPEC.bodyHalf.length, wide: SPEC.bodyHalf.width, high: SPEC.height || 1.4 }), room = SHOT ? null : createShowroom({ car: sizeOf() });
if (room) { const g = createCar(SPEC); placeOnGrid(track, g, START_FINISH_AT - (WORLD.garage ? WORLD.garage[0] : 0)); room.place(g.x, g.z - BASE, -g.y, toCamera); scene.add(room.mesh); }
const setups = SHOT ? {} : await loadSetups(), known = {}; let garage = createGarage({ car: CAR.id, setup: CAR.setupId, world: WORLD.id }, setups, shop);
// driving freely is the game; a time lap is picked on the map and ends in driving freely again (Dec 24: one open world, no choice before it)
function driveFreely() { stopMission(missions); paid = null; cancelLaps(laps); lapResult = null; justDone = 0; menu.drive(); }
function backToBase() { menu.drive(); stopMission(missions); paid = null; freshCar((c) => atHome(track, c)); justDone = 0; }      // (from anywhere, also out of a time lap: that one ends)
function timeLap(id) { pickRun(id); menu.drive(); startRun(); }
const figuresOf = (id) => { const c = cars.get(garage.pick.car); if (!c) return null; const s = (setups[c.id] || []).find((x) => x.id === id); return (known[`${c.id}.${id}`] ??= figures(s ? applySetup(c.stock, s.setup) : c.stock)); };      // (null: another car whose numbers are not here yet)
function leaveGarage() {
  const m = carFor; carFor = null; if (!garage.changed) { menu.drive(); if (m) offerAny(m); return; }
  if (!garage.sale) bringCar(garage.pick, guest.car && guest.car.id === garage.pick.car ? guest.car.bytes : null, m);
}
// what is picked comes to where you stand; seen: its file, if it is here already; m: the mission it was picked for
function bringCar(p, seen = null, m = null) {
  shop.drove(p.car); dropStart(); const here = p.world === WORLD.id, pick = { ...p, title: titleOf(p.car) }; if (here) keepPlace();
  const q = new URLSearchParams(location.search); for (const k of ['car', 'setup', 'world']) q.delete(k); if (!keepPick(p)) for (const k of ['car', 'setup', 'world']) q.set(k, p[k]);
  const to = q.toString() ? '?' + q : '', again = () => { if (to === location.search) location.reload(); else location.search = to; }; if (!here) return again();
  return takeCar(pick, seen).then(() => { if (m) offerAny(m); try { sessionStorage.removeItem(BACK_KEY); if (to !== location.search) history.replaceState(null, '', location.pathname + to); } catch (e) { /* not allowed: only the address stays as it was */ } }, (e) => { console.error('the car could not be changed in place, the game loads again with it:', e); again(); });
}
// ---------- buying a car (shop.js; the pages: ui/garage.js). First the question, then the money goes, once
let asked = 0, bought = null;      // asked: when the question came up (the press that opened it must not answer it too); bought: { id, words, at } while you still stand in the garage with it
function askBuy() { asked = performance.now(); menu.to('buy'); }
function payCar() {
  if (performance.now() - asked < 350) return; const id = garage.pick.car, was = ['B', 'C'].filter((c) => shop.opens(c)), done = shop.buy(id, wallet); if (done === 'bought') {
    const opens = ['B', 'C'].filter((c) => shop.opens(c) && !was.includes(c)); if (opens.length) { peek = null; settings.set('klass', shop.classOf(id)); if (!onMission(missions)) missions.cls = shop.classOf(id); }
    bought = { id, at: performance.now(), words: `It is yours${opens.length ? `, and the class ${opens.join(' and ')} missions are open` : ''}` }; if (sound) sound.chime('paid', true);
  } menu.back();
}
const toEarn = () => { carFor = null; setTab(tale && tale.alone ? 'story' : missions.cls); menu.to('map'); };
// from a mission whose class is not open yet: the garage, with the first car on the ring that opens it. m: the mission to come back to
function seeCars(cls, m = null) { menu.to('garage'); carFor = m; const id = shop.cheapest(cls); if (id) menu.keep(() => garage.choose(id)); }
// Settings, Gameplay, Every car open: for trying. Off again: a car that isn't yours goes when you leave the page, and the one of your own you drove last comes
let tried = false;
function endTrying() {
  if (!tried || shop.all) return; tried = false; peek = null; if (!shop.opens(missions.cls)) { stopMission(missions); missions.cls = openClass(missions.cls); } if (shop.open(CAR.id)) return;
  const p = { car: shop.own, setup: 'stock', world: WORLD.id }; keepPick(p); Promise.resolve().then(() => bringCar(p));
}
shop.drove(CAR.id);
// a car picked in an older version, or while every car was open, is for sale now: one of your own came instead (car.js), and that is said once
if (!SHOT && !params.get('car') && picked.car && picked.car !== CAR.id && CARS.some((c) => c.id === picked.car)) { keepPick({ car: CAR.id, setup: CAR.setupId, world: WORLD.id }); postNote.text = `The ${titleOf(picked.car)} is for sale now. You drive your own ${CAR.title}`; postNote.t = 12; }
// ---------- the story (story/play.js): what it needs of the game. It opens the gold boxes a few at a time, and its pages are pages of the menu
const taleMe = { v: 0, pose, eye: camera.position, exposure: 1 }, taleClock = { mode: false }, worn = { paint: undefined, number: '', model: null };
// how the story's car looks (story/play.js look): a colour that is only lent, and a number on its doors and its roof (story/number.js)
function dressCar({ paint, number, faint }) {
  if (!model || changing) return; if (worn.paint !== paint || worn.model !== model) { if (paint) lendPaint(CAR.id, paint); else if (worn.paint) unlendPaint('khukuri'); if (paint || worn.paint) paintCar(model, paintOf(CAR.id)); worn.paint = paint; }
  const n = number ? `${number}${faint ? ' faint' : ''}` : ''; if (worn.number !== n || worn.model !== model) { if (n || worn.number) numberOn(model, number, faint ? { strength: 0.42, disc: null, colour: '#04282a' } : {}); worn.number = n; } worn.model = model;
}
if (storyHere && missionList.length) {
  tale = createPlay({ missions, list: missionList, wallet, shop, el: $('tale'), film: $('film'), menu: () => menu, sound: () => sound, inRoom, car, hit: () => shakeHit, where: () => trackState.loc.s, clock: () => Object.assign(taleClock, { mode: laps.mode || !!(bench && bench.on) }),
    carId: () => CAR.id, carTitle: () => CAR.title, carClass: classNow, easy: () => easy, titleOf, pad: () => padNow.on, note(t, s) { postNote.text = t; postNote.t = s; }, dress: dressCar, ownPaint: ownOfCar, paint(id, p) { keepPaint(id, p); if (id === CAR.id) { worn.paint = null; paintCar(model, paintOf(id)); } },
    start: (m) => startOn(m), lead(m, now) { missions.goal = m; if (now) missions.armed = true; }, free: driveFreely, clear() { paid = null; justDone = 0; }, change(m) { carFor = m; menu.to('garage'); }, garage() { menu.to('garage'); }, home: backToBase, again() { if (missions.goal && !missions.shows(missions.goal)) missions.goal = null; if (menu && menu.page === 'map') showTab(); },
    need: (id) => (id === CAR.id ? Promise.resolve() : bringCar({ car: id, setup: 'stock', world: WORLD.id })),
    // the car stands where a drive begins, or beside the road where it ends
    stand(m, end = false) { const W = end && m.route && m.route.points.at(-3), E = end && m.to ? m.to.A : null, d = W && (W.R === track ? 2.4 : laneOf(W.R)), b = E || (W ? { x: W.x - Math.sin(W.yaw) * d, y: W.y + Math.cos(W.yaw) * d, yaw: W.yaw, hint: (W.R === track ? 0 : W.R.base) + W.i } : m.start || m.box); freshCar((c) => (b.hint != null ? standAt(track, c, b) : placeOnGrid(track, c, START_FINISH_AT - b.s, b.d))); still = 14; },
    async ghostCar(id) { const c = id === CAR.id ? CAR : await fetchCar(id, 'stock'), g = createGhostCar({ scene, track, spec: c.stock || c.spec, base: BASE, url: c.look.ghost || null }), m = await g.ready; if (m && post) post.attachGhost(m); return g; } });
  missions.shows = tale.shows; missions.asks = tale.asks; if (newHere) keepPick({ car: CAR.id, setup: CAR.setupId, world: WORLD.id });
}
// what the people you helped have put into your yard (presents.js)
const presents = tale && track.home && fill && fill.material ? createPresents({ scene, track, material: fill.material, base: BASE, story: tale.story, note(t, s) { postNote.text = t; postNote.t = s; } }) : null; if (presents) presents.update();
function taleFrame(dt, quiet) { if (presents && !quiet) presents.update(camera.position); taleMe.v = Math.hypot(car.vx, car.vy); taleMe.exposure = renderer.toneMappingExposure; tale.frame(dt, taleMe, quiet); }
// the big map (ui/bigmap.js): a page of the menu with a picture of its own under it. One row for each time lap: its length, your best, its medals
// It shows one list at a time (TABS): the missions of a class, or the time laps
const lapRuns = runs.filter((r) => !r.route), trackRuns = runs.filter((r) => r.route), allTabs = TABS.filter((t) => t.kind === 'lap' || (t.kind === 'track' ? trackRuns.length : t.kind === 'story' ? storyHere : missionList.length)), tabs = () => allTabs.filter((t) => (t.kind === 'story' ? tale && tale.on : t.kind !== 'mission' || !(tale && tale.alone))), isLaps = (id) => id === 'laps' || id === 'tracks';
const mapLists = {}, classPlaces = (cls) => (mapLists[cls] ||= missionPlaces(missionList.filter((m) => inClass(m, cls)), cls, track.points, track.length)), taleJobs = {};
// (while the story runs its own list is the only one with missions: no tab of a class, nothing in its list)
const openIn = (cls) => (tale && tale.alone ? [] : missionList.filter((m) => inClass(m, cls))), placesNow = (id) => (id === 'story' ? tale.openJobs().map((m) => (taleJobs[m.id] ||= missionPlaces([m], 'A', track.points, track.length)[0])) : isLaps(id) ? (mapLists[id] ||= runPlaces(id === 'laps' ? lapRuns : trackRuns, track.points, track.length)) : tale && tale.alone ? NOBODY : classPlaces(id)), NOBODY = [];
const tabNow = () => (tale && tale.on && (settings.get('maplist', 'story') === 'story' || (tale.alone && settings.get('maplist') === 'missions')) ? 'story' : settings.get('maplist') === 'tracks' && trackRuns.length ? 'tracks' : settings.get('maplist') === 'laps' || !missionList.length ? 'laps' : clsNow());
const bigMap = SHOT ? null : createBigMap({ points: track.points, names: WORLD.names, net: track.net, land: WORLD.files.map, places: classPlaces('A') }); if (bigMap) bigMap.warm();
// (a class that is not open yet can be looked at, on the map and in a gold box, but the one you play stays: peek)
// the first row of the list is under the cursor when the map opens: no way is drawn to it (Dec 27, "something every time is pointing at it"), only to one you moved to, clicked, or are on the way to
const mapSeen = { tab: null, at: 0, led: false }; function ledOnMap(rows, at) { const t = tabNow(); if (mapSeen.tab !== t) Object.assign(mapSeen, { tab: t, at, led: false }); else if (at !== mapSeen.at) Object.assign(mapSeen, { at, led: true }); return mapSeen.led || !!(rows[at] && rows[at].now); }
const showTab = () => (inRoom() ? bigMap.show(NOBODY) : bigMap.show(placesNow(tabNow()), !isLaps(tabNow()) && tabNow() !== 'story' && !shop.opens(tabNow())));
function setTab(id) {
  if (isLaps(id) || id === 'story') { settings.set('maplist', id); peek = null; } else { settings.set('maplist', 'missions'); if (shop.opens(id)) { if (onMission(missions) && id !== missions.cls) stopMission(missions); peek = null; settings.set('klass', id); missions.cls = id; if (missions.goal && !inClass(missions.goal, id)) missions.goal = null; } else peek = id; }
  showTab();
}
const turnTab = (by) => { const L = tabs(); setTab(L[(L.findIndex((t) => t.id === tabNow()) + by + L.length) % L.length].id); };
// a mission on the map: picked, the small map leads you to its gold box, and there you stop in it
const lockOf = (cls) => { if (shop.opens(cls)) return ''; const id = shop.cheapest(cls); return lockHtml(cls, id ? rupees(shop.price(id)) : ''); };
const missionRow = (m, i) => { const cls = clsNow(), best = wallet.best(m.id, cls, easy), lock = lockOf(cls); return { label: m.title, now: missions.goal === m, change: turnTab, go: () => { if (lock) return seeCars(cls); driveFreely(); missions.goal = m; missions.armed = true; }, place: { kind: 'mission', n: i + 1, logo: m.id, best: best ? rupees(best.rs) : null, won: -1, shut: !!lock, about: `${lock}${payHtml(m, cls, { easy, carClass: classNow(), best })}<p>${m.line}.</p>${!lock && wallet.never(m.id, cls) ? firstHtml : ''}` } }; };
const classRows = () => openIn(clsNow()).map(missionRow);
// the story's own list: what it asks for
const storyRows = () => { const L = tale.openJobs().map((m) => ({ label: m.title, now: missions.goal === m, change: turnTab, go: () => tale.toBox(m), place: { kind: 'mission', n: 1, logo: m.id, best: null, won: -1, about: `<p>${m.line}.</p>${byeHtml(tale.asked(m)[0])}` } }));
  return L.length ? L : [{ label: tale.story.ended ? 'The story is over' : 'Nothing to drive to just now', change: turnTab, go: () => menu.drive(), note: tale.story.ended ? 'Every job is open now. Its races can be driven again from the book (B).' : tale.stay ? 'The story waits in the book (B)' : 'Drive on: somebody will call' }]; };
// the page that opens when the car stops in a gold box
let offer = null, linkSaid = '';
function offerMission(m) { offer = m; if (rider) rider.soon(RIDERS[m.id]); peek = null; menu.open('mission', 'itself'); }
const offerAny = (m) => (rider && rider.soon(RIDERS[m.id]), tale && tale.asks(m) ? tale.offer(m) : offerMission(m));      // (one that the story asks for has a page of its own)
const runRow = (r, i) => { const best = r.id === run.id ? laps.best : book.best(r.id); return { label: r.title, now: r.id === run.id, ...(allTabs.length > 1 ? { change: turnTab } : {}), go: () => timeLap(r.id), place: { kind: r.route ? 'track' : 'lap', n: i + 1, km: r.line, line: r.about, best, won: medalOf(r, best), medals: r.medals } }; };
await breathe(); menu = createMenu({ el: $('menu'), free: { film: '', replay: 'The replay', photo: 'Drag or arrows: look round   Wheel: closer   Q, E: lens   Enter: save the picture   Esc: back' }, credits: $('credits').innerHTML, hot: bigMap ? { KeyM: 'map', ...(storyHere ? { KeyB: 'book' } : {}) } : {},
  titles: { ...(tale ? { begin: 'The story', job: 'A job', book: 'The story', films: 'The films', anew: 'The whole story again?' } : {}), pause: 'Paused', replays: 'Replay', friends: 'Play with friends', race: RACE_TITLE, settings: 'Settings', gameplay: 'Gameplay', driving: 'Driving', camera: 'Camera and screen', day: 'Day and weather', picture: 'Picture', sound: 'Sound', car: 'The car', checks: 'Checks' },
  looks: { ...(tale ? tale.looks : {}), mission: (rows, at, foot, pad) => missionHtml(offer, clsNow(), rows, at, { lock: lockOf(clsNow()), easy, car: CAR.title, carClass: classNow(), first: wallet.never(offer.id, clsNow()), best: wallet.best(offer.id, clsNow(), easy), money: wallet.rs, foot: foot() }),
    garage: (rows, at, foot, pad) => { const f = figuresOf(garage.pick.setup);
    return garageHtml(garage, rows, at, { shop, rs: wallet.rs, bars: f && figureBars(f, garage.pick.setup === 'stock' ? null : figuresOf('stock')), weight: f ? `${f.weight.toLocaleString('en-US')} kg${missionList.length ? `, class ${classOf(cars.get(garage.pick.car).stock)}` : ''}` : '', foot: foot(garage.cars.length > 1 ? { more: `<b>${pad ? 'D-pad' : '← →'}</b> next car` } : {}), ring: guest.failed ? 'This car could not be shown' : guest.coming ? 'On its way' : '' }); },
    buy: (rows, at, foot) => buyHtml(garage.car, shop.price(garage.pick.car), wallet.rs, rows, at, { opens: ['B', 'C'].filter((c) => !shop.opens(c) && c <= shop.classOf(garage.pick.car)), foot: foot() }),
    paint: (rows, at, foot, pad) => paintHtml(garage.pick.car, garage.car.title, rows, at, { first: firstPaint(), foot: foot({ more: `<b>${pad ? 'D-pad' : '← →'}</b> change` }), ring: guest.failed ? 'This car could not be shown' : guest.coming ? 'On its way' : '' }),
    map: (rows, at, foot, pad) => { bigMap.pick(at, ledOnMap(rows, at)); return mapHtml(rows, at, { where: `${WORLD.place.name}${inRoom() ? `. ${mates.size === 1 ? 'Nobody else is here yet' : `${mates.size} players here`}` : missionList.length ? `. You have ${rupees(wallet.rs)}` : ''}`, tab: allTabs.length > 1 && !inRoom() ? tabNow() : '', tabs: tabs(), shut: ['B', 'C'].filter((c) => !shop.opens(c)), foot: foot({ back: true, pick: rows[at] && rows[at].place ? (rows[at].place.shut ? 'see the cars' : rows[at].place.kind === 'mission' && !rows[at].place.page ? 'show me the way' : 'start') : 'choose', more: `${allTabs.length > 1 && !inRoom() ? `<b>${pad ? 'D-pad' : '← →'}</b> other list` : ''}${pad ? '<b>Right stick, triggers</b> look round, zoom' : '<b>Wheel, drag</b> zoom, look round'}` }) }); } },
  pages: { ...(tale ? tale.pages : {}),
    pause: () => [
      { label: 'Drive on', go: () => menu.drive(), now: !justDone },
      ...(inRoom() ? raceMenu(mates, raceAct, titleOf) : []),
      ...(onMission(missions) || (justDone > 0 && lastDone === 'mission' && lastMission && !(tale && tale.alone && !(lastHow && lastHow.patient))) ? [{ label: 'Start again', go: () => { menu.drive(); startOn(lastMission, lastHow); }, now: justDone > 0, note: `${lastMission.title}${lastHow && lastHow.patient ? '' : `, class ${missions.cls}`}, from its start, at once` }] : []),
      ...(onMission(missions) ? [{ label: 'Stop the mission', go: driveFreely, note: 'You drive on freely from here' }] : []),
      ...(laps.mode || (justDone > 0 && lastDone === 'run') ? [{ label: 'Start again', go: () => timeLap(run.id), now: justDone > 0, note: `${run.id === 'lap' ? 'The lap' : run.title} from its start line, at once${laps.best != null ? `. Your best is ${fmtLap(laps.best)}` : ''}` }] : []),
      ...(laps.mode ? [{ label: 'Stop the time lap', go: driveFreely, note: 'You drive on freely from here' }] : []),
      ...(bigMap ? [{ label: 'Map', page: 'map', note: inRoom() ? 'Where you are, and where the others drive' : missionList.length ? `Where you are, the missions and the time laps. You have ${rupees(wallet.rs)}` : 'Where you are, and the time laps' }] : []),
      ...(tale && !inRoom() ? [{ label: 'The story', page: 'book', note: tale.on ? 'What it asks for now, the films, and the people' : 'It begins here' }] : []),
      ...(mates ? [{ label: 'Play with friends', page: 'friends', note: inRoom() ? `You are in a room, ${mates.size === 1 ? 'alone so far' : `${mates.size} players`}` : 'Drive in the same world with up to 7 others, joined by a link' }] : []),
      { label: 'Back on the road', go: () => { menu.drive(); pressedOnce.reset = true; }, note: 'A few metres back, on its wheels and whole' },
      { label: 'Back to base', go: backToBase, note: `${baseWords(track)}${laps.mode ? '. The time lap ends' : onMission(missions) ? '. The mission ends' : ''}` },
      ...(show && !inRoom() && tape.offers().length ? [{ label: 'Watch the replay', page: 'replays', note: 'Your last lap, a crash or the whole drive, filmed from the roadside' }] : []),
      { label: 'Change car', page: 'garage', note: `${CAR.title}. Another car, another setup or another colour` },
      { label: 'Photo', page: 'photo', note: 'Look round the car and save a picture' },
      { label: 'Settings', page: 'settings', note: 'Driving, camera, picture, sound and the car' }, { label: 'Keys and controller', page: 'keys' }, { label: 'Credits', page: 'credits' }],
    mission: () => [
      lockOf(clsNow()) ? { label: 'See the cars', go: () => seeCars(clsNow(), offer), now: true, big: true, note: 'What you can buy for this class' } : { label: 'Start', go: () => { menu.drive(); startOn(offer); }, now: true, big: true, note: '3, 2, 1, and the clock runs. Crashes cost nothing' },
      { label: 'Class', value: () => clsNow(), change: (by) => { const C = ['A', 'B', 'C'].filter((c) => inClass(offer, c)); setTab(C[(C.indexOf(clsNow()) + by + C.length) % C.length]); }, note: 'The same work with less time, and more pay' },
      { label: 'Change car', go: () => { carFor = offer; menu.to('garage'); }, note: `You drive the ${CAR.title}, class ${classNow()}` },
      { label: 'Not now', go: () => menu.drive(), note: 'You drive on freely' }],
    race: () => { const M = { car: CAR.id, cls: classNow(), easy }, asked = raceRow(mates, raceAct, titleOf); return asked.length ? asked : raceRows(mates, raceSet, runs, M, raceAct, titleOf, (o) => { Object.assign(raceSet, o); settings.set('friendsrun', raceSet.run); settings.set('friendslaps', raceSet.laps); settings.set('friendsrule', raceSet.rule); }); },
    friends: () => friendRows(mates, { race: () => raceMenu(mates, raceAct, titleOf), start: () => { enterRoom(); menu.show(); }, leave: () => { leaveRoom(); menu.keep(() => {}); }, go: goToMate, copy: async () => { const u = linkTo(mates.code); if (await copyText(u)) { linkSaid = 'The link is copied'; menu.show(); setTimeout(() => { linkSaid = ''; if (menu.page === 'friends') menu.show(); }, 2500); } else notice('The link to this room', u, [['Close', () => {}]]); },
      second: () => { open(linkTo(mates.code, location, { q: 'lite' }), '_blank', `popup,noopener,width=${Math.min(960, Math.round(screen.availWidth / 2))},height=${Math.min(720, screen.availHeight - 80)},left=${Math.round(screen.availWidth / 2)},top=40`); } }, titleOf).map((r) => (r.label === 'Copy the link' && linkSaid ? { ...r, value: () => linkSaid } : r)),
    map: () => (inRoom() ? [...mateRows(mates, { go: goToMate }, titleOf), { label: 'The room', page: 'friends', note: 'The link to send, your name, and out of it again' }] : [...(isLaps(tabNow()) ? (tabNow() === 'laps' ? lapRuns : trackRuns).map(runRow) : tabNow() === 'story' ? storyRows() : classRows()), ...(onMission(missions) ? [{ label: 'Stop the mission', go: driveFreely, note: 'You drive on freely from where you are.' }] : missions.goal ? [{ label: 'No more way to it', go: () => { missions.goal = null; menu.show(); bigMap.pick(menu.at); }, note: 'The small map stops leading you' }] : []), ...(laps.mode ? [{ label: 'Stop the time lap', go: driveFreely, note: 'You drive on freely from where you are.' }] : [])]),
    replays: () => tape.offers().map((o) => offerWords(o, fmtLap)).map((w, i) => ({ label: w.label, value: () => w.value, note: w.note, go: () => { if (show.open(tape.offers()[i].id)) menu.to('replay'); } })),
    garage: () => { const l = garage.rows(leaveGarage, { rs: wallet.rs, buy: askBuy, earn: missionList.length ? toEarn : null }); if (bought && bought.id === garage.pick.car) { const r = l.at(-1), go = r.go; r.note = bought.words; r.go = () => { if (performance.now() - bought.at > 350) go(); }; } l.splice(l[0].label === 'Car' ? 1 : 0, 0, paintRow(garage.pick.car, putPaint)); return l; },
    buy: () => buyRows(payCar, () => menu.back()),
    paint: () => paintRows(garage.pick.car, putPaint, () => menu.back(), firstPaint()),
    // one section for each kind of setting: what has no key any more is here (ui/keys.js)
    settings: () => [
      { label: 'Gameplay', page: 'gameplay', note: tale ? 'The story, easy driving or the real physics, and every car open for trying' : 'Easy driving or the real physics, and every car open for trying' },
      { label: 'Driving', page: 'driving', note: 'Gears, stability control, controller shaking' },
      { label: 'Camera and screen', page: 'camera', note: 'Camera, lens, ghost car, mini map, full screen' },
      ...(climate ? [{ label: 'Day and weather', page: 'day', note: 'The real clock and season of Dhangadhi, or an hour and a sky you pick' }] : []),
      { label: 'Picture', page: 'picture', note: 'Colours, motion blur, smoothing, light shafts, quality' },
      { label: 'Sound', page: 'sound', note: 'On or off, and how loud' },
      { label: 'The car', page: 'car', note: 'Wipers, fog lamps, cabin light, windows' },
      { label: 'Checks', page: 'checks', note: 'Frame rate, the test lap, the drive report' }],
    gameplay: () => [ ...(tale ? tale.settings() : []),
      { label: 'Easy driving', value: () => onOff(easy), change: () => setEasy(!easy),
        note: `${easy ? 'Grips, turns and drifts like a driving game. Off: the real physics' : 'The real physics. On: like a driving game'}. For the whole game; best laps are kept apart` },
      { label: 'Every car open', value: () => onOff(shop.all), change: () => { shop.all = !shop.all; tried = true; },
        note: shop.all ? 'For trying: every car and every class of missions. Off: only the cars you own' : 'For trying: drive any car and play any class without buying. Your cars and your money stay as they are' }],
    driving: () => [
      { label: 'Gears', value: () => ({ auto: 'Automatic', manual: 'Manual', clutch: 'Manual and clutch' }[car.mode]), change: (by) => { car.mode = cycle(['auto', 'manual', 'clutch'], car.mode, by); car.stalled = false; } },
      { label: 'Stability control', value: () => onOff(!car.dscOff), change: () => { car.dscOff = !car.dscOff; }, note: easy ? 'For the real physics. Easy driving does not use it' : 'Off lets the car slide: for drifting' },
      { label: 'Controller shaking', value: () => onOff(shaking), change: () => { shaking = !shaking; } }],
    camera: () => [
      { label: 'Camera', value: () => { const n = cams.views[cams.id].note.replace('camera: ', ''); return n[0].toUpperCase() + n.slice(1); }, change: (by) => { cams.next(by); } },
      { label: 'Camera lens', value: () => (cams.lens === 'long' ? 'Long' : 'Classic'), change: () => { cams.lens = cams.lens === 'long' ? 'classic' : 'long'; } },
      ...(ghostCar ? [{ label: 'Ghost car', value: () => onOff(ghostCar.on), change: () => { ghostCar.on = !ghostCar.on; }, note: 'Your best lap, driving with you in a timed run. It cannot be hit' }] : []),
      { label: 'Mini map', value: () => onOff(miniMap && miniMap.on), change: () => { if (miniMap) miniMap.toggle(); } },
      { label: 'Full screen', value: () => onOff(gameMode), change: () => { settings.set('full', !gameMode); setFull(!gameMode); }, note: fullNo ? 'The browser did not allow it. Try with the mouse or the Enter key' : 'Turned on here, it is on again next time' }],
    picture: () => [
      { label: 'Colours', value: () => { const n = GRADES[POST.grade].name.replace(/ \(.*/, ''); return n[0].toUpperCase() + n.slice(1); }, change: (by) => { POST.grade = (POST.grade + by + GRADES.length) % GRADES.length; if (QP.direct) directGrade(GRADES[POST.grade]); } },
      ...(QP.direct ? [] : [{ label: 'Motion blur', value: () => ({ short: 'Short', long: 'Long', off: 'Off' }[POST.blur.mode]), change: (by) => setBlurMode(cycle(['off', 'short', 'long'], POST.blur.mode, by)) },
      { label: 'Smoothing', value: () => onOff(POST.taa.on), change: () => { POST.taa.on = !POST.taa.on; if (post) post.cut(); }, note: 'Calms edges and fine patterns that flicker' },
      { label: 'Light shafts', value: () => onOff(POST.shafts.on), change: () => { POST.shafts.on = !POST.shafts.on; } }]),        // (Lite has none of the three: no picture to work on, quality.js `direct`)
      { label: 'Picture quality', value: () => (wantQ === 'auto' ? (PICKED === 'auto' ? `Auto (${levelName(QNAME)})` : 'Auto') : levelName(wantQ)), change: (by) => { wantQ = cycle(['auto', ...ORDER], wantQ, by); }, note: wantQ !== PICKED ? (ALIKE.includes(wantQ) && ALIKE.includes(QNAME) ? 'It changes when you leave this menu' : 'The game loads again when you leave this menu') : wantQ === 'auto' || START.by === 'crash' ? `Chosen for this computer: ${START.why.join(', ')}` : 'Lower it if the game does not run smoothly. Auto lets the game choose' },
      ...(START.pick === 'auto' && (START.by === 'crash' || /too slow|room to spare/.test(START.why.join())) ? [{ label: 'Check this computer again', go: () => { guard.choose('auto', START.chip); startAgain(); }, note: 'Forgets what earlier drives taught and looks at the computer afresh' }] : []),
      { label: 'Frame limit', value: () => (limit === 'auto' ? `Auto (${pacer.st.fps || 'none'})` : limit === 'off' ? 'Off' : limit), change: (by) => { limit = cycle(['auto', '30', '60', 'off'], limit, by); pacer.set(limitOf(limit)); }, note: '30 leaves a small computer time for everything else' }],
    day: () => [...dayRows(climate, (o) => settings.set('sky', o))],
    sound: () => [
      { label: 'Sound', value: () => onOff(sound && !sound.muted), change: () => { if (sound) sound.mute(); } },
      { label: 'Volume', value: () => (sound ? `${Math.round(sound.volume * 100)}%` : ''), change: (by) => { if (sound) sound.louder(by * 0.1); } },
      { label: 'Co-driver', value: () => onOff(sound && sound.coDriver), change: () => { if (sound) sound.coDriver = !sound.coDriver; }, note: 'Calls every corner before you get there' }],
    car: () => [
      { label: 'Wipers', value: () => WIPERS[carView.cabin.wiper], change: (by) => { carView.cabin.wiper = (carView.cabin.wiper + by + 4) % 4; } },
      { label: 'Wash the windscreen', go: () => { menu.drive(); carSwitch('washer'); washFor = 0.8; }, note: 'Drives on, sprays and wipes' },
      { label: 'Hazard lights', value: () => onOff(carView.cabin.hazard), change: flip('hazard') },
      { label: 'Fog lamps', value: () => onOff(carView.cabin.fog), change: flip('fog') },
      { label: 'Cabin light', value: () => onOff(carView.cabin.dome), change: flip('dome') },
      { label: 'Windows', value: () => (carView.cabin.down ? 'Down' : 'Up'), change: flip('window') }],
    checks: () => [
      { label: 'Frame rate and details', value: () => onOff(details), change: () => { details = !details; } },
      ...(inRoom() ? [] : [{ label: 'Test lap', go: () => { if (!bench) return; driveFreely(); bench.toggle(); }, note: WORLD.testLap ? 'The car drives through the city by itself for some minutes and measures the game. Esc stops it' : 'The car drives round once by itself and measures the game. Esc stops it' }]),
      { label: 'Copy the drive report', value: () => `${recorder.record.count} ${recorder.record.count === 1 ? 'freeze' : 'freezes'}`, go: () => showReport('The drive so far', 'Copy it and send it: every freeze with its place and cause.', recorder.text()), note: `Drawn by ${CHIP || 'a graphics chip the browser does not name'}${slowChip(CHIP) ? '. That is the slower chip of a laptop: in Windows, Settings, Display, Graphics, set this browser to High performance' : ''}` }],
  },
  on: {
    pause() { if (hello) hello.hide(); if (bench && bench.on) bench.toggle(); releaseAll(); still = 14; if (sound && sound.ctx) sound.ctx.suspend(); hud(true); lapHud(0, true); rumble(padNow.pad, IDLE_SHAKE, 1, false); },
    change() { still = 14; keepSettings(); if (menu.page === 'garage') lookAt(); },
    page(p, was) {
      if (tale && (was === 'film' || was === 'job')) tale.closed(was);
      if (show && show.on) { if (p !== 'replay' && p !== 'photo') show.close(); else show.show(p === 'replay'); }
      if (was === 'gameplay') endTrying(); if (!inGarage(p)) bought = null;
      if (p === 'mission') carFor = null; if (p !== 'map') mapSeen.tab = null; if (p === 'map') { showTab(); bigMap.open(pose); } else if (bigMap) bigMap.close();
      if (p === 'garage' && was !== 'paint' && was !== 'buy') garage.reset(); showCar(inGarage(p)); if (!(inGarage(p) && inGarage(was) && orbit)) orbit = inGarage(p) ? createOrbit({ yaw: ORBIT.first, pitch: 7, aside: 0.3, auto: ORBIT.turn, fit: { long: 2 * SPEC.bodyHalf.length + 0.2, wide: 2 * SPEC.bodyHalf.width, share: 0.46, turns: true } }) : p === 'photo' ? createOrbit() : null;
      orbitKeys.clear(); still = 14; if (post) post.cut();
    },
    free(code, repeat) { if (menu.page === 'film') return repeat ? null : tale.filmKey(code); if (menu.page === 'replay') return show.key(code, repeat); if (code === 'Enter' || code === 'NumpadEnter' || code === 'Space') savePhoto = true; else orbitKeys.add(code); },
    drive(from, was) { if (tale) tale.closed(was); peek = bought = null; mapSeen.tab = null; endTrying(); if (show && show.on) show.close(); if (bigMap) bigMap.close(); if (tape) tape.cut(); orbit = null; showCar(false); keepSettings(); if (sound && sound.ctx) sound.ctx.resume(); if (post) post.cut(); if (wantQ !== PICKED && !takeLevel(wantQ)) startAgain(); },
  } });
$('menu').addEventListener('click', (e) => { const c = menu.page === 'garage' && e.target.closest && e.target.closest('[data-car]'); if (c) menu.keep(() => garage.choose(c.dataset.car)); const t = menu.page === 'map' && e.target.closest && e.target.closest('[data-tab]'); if (t) menu.keep(() => setTab(t.dataset.tab)); });      // (a card along the foot of the garage: that car)
wirePaint($('menu'), { on: () => menu.page === 'paint', put: putPaint, mix: (part, share) => putPaint(mixTo(garage.pick.car, part, share, firstPaint())) });
let fullAsked = false;
addEventListener('keydown', (e) => {                // before every other listener of the page: a key the menu took goes no further
  if (!ready) return; if (!fullAsked && e.code !== 'Escape') { fullAsked = true; if (settings.get('full') && !gameMode) setFull(true); }      // (full screen as it was left: a browser allows it only with a key or a click)
  if (!menu.driving && !gameMode && (e.ctrlKey || e.metaKey || e.altKey)) return e.stopImmediatePropagation();      // (Ctrl+R in a menu is the browser's)
  if (menu.key(e.code, e.repeat)) { e.preventDefault(); e.stopImmediatePropagation(); if (sound && !sound.ctx) sound.wake(); }      // (the first key may start the sound: browsers allow none before it)
}, true);
document.addEventListener('visibilitychange', () => { if (document.hidden && ready && menu.driving && !(bench && bench.on)) menu.open(); if (document.hidden && show && show.playing) show.play(false); });
addEventListener('resize', () => { still = 14; if (bigMap) bigMap.resize(); });
$('laps').addEventListener('click', (e) => { if (e.target.closest && e.target.closest('.again') && menu.driving) { e.target.blur(); if (e.target.dataset.race) raceKey(); else againNow(); } });      // ('start again' under a result, for the mouse)
function pausedFrame(dt) {                          // time stands still: the last picture stays, drawn again only when something on it changed
  if (sound && sound.ctx && sound.ctx.state === 'running') sound.ctx.suspend();
  acc = 0; if (inRoom()) matesIdle(dt); if (menu.page === 'map') return mapFrame(dt); if (orbit) return orbitFrame(dt);
  if (climate && menu.page === 'day') { climate.update(dt, { camera, own: underCarAt(), inside: cams.inside, traffic: flow && flow.cars }); light.update(camera); if (clouds) clouds.update(camera, performance.now() / 1000); still = Math.max(still, 1); }      // (the sky changes while one picks it)
  if (tale) tale.idle(dt); if (still > 0) { if (menu.page === 'film' && still === 8 && veg) veg.update(pose.x, pose.y, true); still--; moveCamera(dt, true); drawFrame(); }      // (behind a film the road of the drive after it is laid out)
}
// the others drive on meanwhile: their distances in the list, their cars on the map
let listAt = 0;
function matesIdle(dt) {
  mates.idle(); if (menu.page === 'map' && bigMap) bigMap.people(mates.pictures(dt)); listAt += dt; if (listAt > 1 && (menu.page === 'friends' || menu.page === 'map')) { listAt = 0; menu.keep(() => {}); }
}
// the big map: only it is drawn. The mouse: the wheel zooms, dragging moves it, a pin is its row in the list (over it: picked, a click: started); the controller: right stick and triggers
function mapFrame(dt) {
  const L = padNow.look, z = padNow.throttle - padNow.brake; if (L.x || L.y) bigMap.pan(-L.x * 900 * dt, -L.y * 900 * dt); if (z) { const r = roomFor(innerWidth, innerHeight); bigMap.zoom(r.x + r.w / 2, r.y + r.h / 2, Math.exp(z * 1.6 * dt)); }
  bigMap.frame(dt);
}
if (bigMap) { const el = $('menu'); let drag = null; const over = (e) => !(e.target.closest && e.target.closest('.side')), on = () => menu.page === 'map';
  el.addEventListener('pointerdown', (e) => { if (on() && over(e)) drag = { x: e.clientX, y: e.clientY, far: 0 }; });
  addEventListener('pointermove', (e) => { if (!on()) { drag = null; return; } if (drag) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.far += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY; if (drag.far > 5) bigMap.pan(dx, dy); return; } const i = over(e) ? bigMap.pinAt(e.clientX, e.clientY) : -1; el.style.cursor = i >= 0 ? 'pointer' : ''; if (i >= 0) menu.point(i, 0, false); });
  addEventListener('pointerup', (e) => { const d = drag; drag = null; if (!d || d.far > 5 || !on()) return; const i = bigMap.pinAt(e.clientX, e.clientY); if (i >= 0) { el.style.cursor = ''; menu.point(i, 0, true); } });
  el.addEventListener('wheel', (e) => { if (on() && over(e)) { bigMap.zoom(e.clientX, e.clientY, Math.exp(-Math.max(-150, Math.min(150, e.deltaY)) * VIEW_OF_MAP.wheel)); e.preventDefault(); } }, { passive: false }); }
// round the standing car (ui/orbit.js): the garage, and the photo stop, where the world stands still
let orbit = null, savePhoto = false; const orbitKeys = new Set(), orbitFrom = { x: 0, y: 0, z: 0, yaw: 0 };
addEventListener('keyup', (e) => orbitKeys.delete(e.code));
{ const el = $('menu'); let drag = null;
  el.addEventListener('pointerdown', (e) => { if (orbit && !(e.target.closest && e.target.closest('button'))) drag = [e.clientX, e.clientY]; });
  addEventListener('pointermove', (e) => { if (!drag || !orbit) return; orbit.auto = 0; turnOrbit(orbit, { x: (e.clientX - drag[0]) * ORBIT.drag, y: (e.clientY - drag[1]) * ORBIT.drag }); drag = [e.clientX, e.clientY]; });
  addEventListener('pointerup', () => { drag = null; });
  el.addEventListener('wheel', (e) => { if (orbit) { turnOrbit(orbit, { zoom: e.deltaY * 0.001 }); e.preventDefault(); } }, { passive: false }); }
// The garage: a room of its own (ui/showroom.js), at the world's sunny spot (WORLD.garage). The car that is being driven stays where it is: this only shows it here,
// level and standing, and nothing else of the world is drawn meanwhile. The camera stands with the sun behind its left shoulder, and the car turns
let sunWas = 0, headWas = 0, outside = [];
function showCar(on) {
  if (on === !!roadState || !room || !model) return;
  if (on) {
    roadState = { ...trackState }; const show = createCar(SPEC); Object.assign(trackState, placeOnGrid(track, show, START_FINISH_AT - (WORLD.garage ? WORLD.garage[0] : 0))); trackState.ground = { ...trackState.ground, slopeAlong: 0, slopeSide: 0 }; capture(show, pose); pose.steer = ROOM.steer;
    outside = scene.children.filter((o) => o.visible && o !== light.sun && o !== model && o !== room.mesh); for (const o of outside) o.visible = false; if (parts) parts.scene.visible = false;
    if (climate) climate.room(true, camera.position); indoors(model, true); room.mesh.visible = true; sunWas = light.sun.intensity; light.sun.intensity = sunWas * (reflections ? ROOM.sun : ROOM.sunLite); if (!reflections) scene.environmentIntensity *= ROOM.skyLite; headWas = carView.cabin.lamps.head; leanZ = leanX = 0; placeModel(1); if (reflections) { scene.updateMatrixWorld(); reflections.studio(model.position); }
  } else {
    guest.clear(); room.stands(true); indoors(model, false);
    for (const k of Object.keys(trackState)) delete trackState[k]; Object.assign(trackState, roadState); roadState = null; capture(car, pose);
    for (const o of outside) o.visible = true; outside = []; if (parts) parts.scene.visible = true; room.mesh.visible = false; light.sun.intensity = sunWas; if (!reflections) scene.environmentIntensity /= ROOM.skyLite; carView.cabin.lamps.head = headWas; if (climate) climate.room(false, camera.position); placeModel(1); if (veg) veg.update(pose.x, pose.y, true);
  }
  if (post) post.cut();
}
function orbitFrame(dt) {
  const h = (...k) => (k.some((c) => orbitKeys.has(c)) ? 1 : 0), live = inGarage(), L = padNow.look, z = padNow.throttle - padNow.brake;
  if (L.x || L.y) orbit.auto = 0;
  turnOrbit(orbit, { x: (h('ArrowLeft', 'KeyA') - h('ArrowRight', 'KeyD') - L.x) * ORBIT.key * dt, y: (h('ArrowUp', 'KeyW') - h('ArrowDown', 'KeyS') - L.y) * ORBIT.key * dt, zoom: -z * dt, lens: (h('KeyE') - h('KeyQ')) * dt * 0.9 });
  if (orbit.moved) { orbit.moved = false; still = 14; } if (live) still = 1; if (still <= 0 && !savePhoto) return; still--;
  if (roadState) {      // the car turns under the lamps, the camera keeps its side
    orbit.pitch = Math.max(ROOM.pitch[0], Math.min(ROOM.pitch[1], orbit.pitch)); if (!orbit.fit) orbit.dist = Math.max(ROOM.dist[0], Math.min(ROOM.dist[1], orbit.dist)); if (orbit.auto) orbit.yaw = (orbit.yaw + orbit.auto * dt) % 360;
    pose.yaw = toCamera - orbit.yaw * Math.PI / 180; pose.steer = ROOM.steer; placeModel(dt); room.turn(pose.yaw, toCamera); const l = carView.cabin.lamps; l.head = Math.min(ROOM.head, l.head + dt * 1.5);
  }
  Object.assign(orbitFrom, { x: pose.x, y: pose.y, z: pose.z, yaw: pose.yaw });
  const v = orbitView(orbit, orbitFrom, roadState ? 0 : dt, roadState ? () => 1 : (a, b) => clearShare(track, heightAt, a, b, trackState.hint), camera.aspect);
  if (!roadState) cams.clear(v.pos, pose, trackState.hint); camera.near = 0.1; camera.position.set(v.pos.x, v.pos.z - BASE, -v.pos.y); camera.up.set(0, 1, 0); camera.lookAt(v.look.x, v.look.z - BASE, -v.look.y); camera.fov = v.fov; camera.updateProjectionMatrix();
  carView.update(0, { input: {}, steer: pose.steer, crashed: false, inside: false }); placeGuest();
  if (!roadState) { if (veg) veg.update(camera.position.x, -camera.position.z, false, camera); if (houses) houses.update(camera); if (edgeKit) edgeKit.update(camera.position.x, camera.position.z); if (plants) plants.update(camera.position.x, camera.position.z); if (props) props.update(0, null, camera); }
  light.update(camera); drawFrame();
  if (savePhoto) { savePhoto = false; renderer.domElement.toBlob((b) => { if (!b) return; const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `peregrine-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }, 'image/png'); }
}
// the controller shakes with the car (ui/controls.js)
const IDLE_SHAKE = { strong: 0, weak: 0 };
let shakeHit = 0, zuWas = 0;
function shake(dt) {
  const zu = pose.ride ? pose.ride.zu[0] : 0, rough = Math.abs(zu - zuWas) / Math.max(dt, 1e-3); zuWas = zu;
  if (padNow.on) rumble(padNow.pad, menu.driving ? rumbleOf({ speed: Math.hypot(car.vx, car.vy), slide: Math.max(...fxSig.wheels.map((w) => w.slide || 0)), spin: car.wheelSpin || car.frontSpin, locked: car.rearLocked, abs: fxInput && fxInput.brake > 0.7 && Math.abs(car.vx) > 8,
    rough, limiter: car.rpm > SPEC.redline - 60, hit: shakeHit }) : IDLE_SHAKE, dt, shaking);
  shakeHit = 0;
}
// the graphics card was reset (a driver update, the laptop waking up): what was painted once at the start is gone, so load again
// (Dec 23: it loaded again by itself at once, so nobody could tell what had happened: now it says so, with a report to copy)
let gone = false;
renderer.domElement.addEventListener('webglcontextlost', (e) => {
  e.preventDefault(); gone = true; guard.lost(); recorder.stop('the graphics card gave up (WebGL context lost)'); if (sound && sound.ctx) sound.ctx.suspend();
  showReport('The graphics card stopped the game', 'Copy the report and send it: it says where and what was going on. Then load the game again.', recorder.text(),
    [['Load again', () => location.reload()], ...(QNAME === ORDER[0] ? [] : [[`Load again on ${levelName(levelStep(QNAME, -1))}`, () => { guard.choose(levelStep(QNAME, -1), START.chip); guard.forget(); startAgain(); }]])]);
});
const sent = SHOT ? () => 0 : watchSending(renderer.getContext());
// ---------- the drive's recorder (recorder.js): every freeze with its cause, and what stopped the game if it stops
const recorder = createRecorder({ store: SHOT ? null : (() => { try { return localStorage; } catch (e) { return null; } })(),
  where: () => ({ at: Math.round(trackState.loc ? trackState.loc.s : 0), place: trackState.road ? trackState.road.title : placeAt(trackState.loc ? trackState.loc.s : 0, track.length), kmh: Math.round(Math.hypot(car.vx, car.vy) * 3.6), view: bench && bench.on ? 'benchmark lap' : `${cams.id}${car.spec.race ? ', easy' : ''}` }),
  info: () => ({ chip: CHIP, quality: QNAME, drawn: `${Math.round(innerWidth * screenRatio * (POST_ON ? POST.res : 1))} x ${Math.round(innerHeight * screenRatio * (POST_ON ? POST.res : 1))}`, browser: navigator.userAgent.replace(/^Mozilla\/5.0 /, ''), threads: navigator.hardwareConcurrency, memory: navigator.deviceMemory }),
  made: () => ({ shaders: renderer.info.programs.length, pictures: renderer.info.memory.textures, shapes: renderer.info.memory.geometries, size: POST.res, sent: sent() }), loads: () => loadTimes.text() });
window.__recorder = recorder;
addEventListener('pagehide', () => { if (inRoom()) keepPlace(); recorder.close(); guard.close(); });
addEventListener('pageshow', () => { recorder.open(); guard.open(); });
document.addEventListener('visibilitychange', () => guard.hidden(document.hidden));
// a fault in the game's own code: written down, and the next frame is drawn all the same (one fault used to end the game for good, picture and all)
let faults = 0, workWas = 0;
function fault(err) {
  console.error(err); if (++faults === 1) recorder.stop(`a fault in the game: ${err && err.stack ? String(err.stack).split('\n').slice(0, 3).join(' | ') : err}`);
  if (faults === 60) showReport('Something in the game keeps failing', 'Copy the report and send it, then load the game again.', recorder.text(), [['Load again', () => location.reload()]]);
}

// ---------- main loop ----------
function frame(now) {
  if (gone) return; if (changing) { last = now; requestAnimationFrame(frame); return; } if (!pacer.due(now)) { requestAnimationFrame(frame); return; }      // (a frame limit: not yet)
  const t = performance.now(); if (coverFor > 0 || menu.paused || document.hidden) recorder.rest(); if (!SHOT) recorder.frame(now - last, workWas);
  try { oneFrame(now); } catch (err) { fault(err); requestAnimationFrame(frame); }
  workWas = performance.now() - t;
}
let last = performance.now(), acc = 0, shotFrames = 0, fxHit = 0, fxSolid = 0, fxInput = null, fxLaunch = false;
// the garage at the house: driven in and standing still, 'Change car' opens (once for each time in; not while a lap is timed)
const atDoor = createGarageDoor(track);
const HANDS_OFF = { throttle: 0, brake: 0, steer: 0, handbrake: true };      // (held on the grid: what the others drive your car on with)
// one step of the physics, and what looks and sounds go by afterwards
function driveStep(input) {
  trackStep(track, car, input, PHYSICS_DT, trackState); if (inRoom()) mates.step(input); else if (traffic) traffic.step(car, trackState, PHYSICS_DT);
  stepWatch(crashWatch, car, trackState, PHYSICS_DT); if (damage) damage.step(PHYSICS_DT);
  if (sound) sound.step(PHYSICS_DT);
  frameHit = Math.max(frameHit, trackState.hitWall || 0, trackState.hitSolid || 0);
  shakeHit = Math.max(shakeHit, trackState.hitWall || 0, trackState.hitSolid || 0);
  fxHit = Math.max(fxHit, trackState.hitWall || 0); fxSolid = Math.max(fxSolid, trackState.hitSolid || 0);
}
function oneFrame(now) {
  const dt = Math.min(0.1, (now - last) / 1000), late = inRoom() ? Math.max(0, Math.min(0.4, (now - last) / 1000) - dt) : 0;      // (late: in a room a picture that took long is caught up with, or your car would fall back behind where the others see it)
  if (!VIEW) countFrame(now, now - last);
  if (bench) bench.frameStart(now - last);
  last = now;
  if (VIEW) {                                   // snapshot: everything still, camera at the view's spot
    capture(car, pose);
    placeModel(1);
    carView.update(0.1, { input: VIEW.input, steer: pose.steer, crashed: false, inside: !!VIEW.inside });   // (VIEW.inside: the driver's eye, with the mirrors and screens)
    camera.position.set(...VIEW.cam.pos); camera.fov = VIEW.cam.fov; camera.updateProjectionMatrix();
    camera.lookAt(...VIEW.cam.target);
    if (land && !land.settled(camera.position.x, -camera.position.z)) { shotFrames = 0; requestAnimationFrame(frame); return; }      // (a province comes in pieces: the picture waits for them)
    if (flow) { const [x, , z] = VIEW.cam.pos; if (flowAt !== x + ',' + z) { flowAt = x + ',' + z; flow.at(x, -z, Math.atan2(-(VIEW.cam.target[2] - z), VIEW.cam.target[0] - x)); } flow.settle(9); land.drawn.go(flow, { x, y: -z }); }
    if (veg) veg.update(camera.position.x, -camera.position.z, false, camera);
    if (houses) houses.update(camera);
    if (fill) fill.update(camera); if (naya) naya.update(camera);
    if (edgeKit) edgeKit.update(camera.position.x, camera.position.z);
    if (rollers) rollers.update(0.4, camera.position, rollerPuff);
    if (plants) plants.update(camera.position.x, camera.position.z);
    if (props) props.update(0, null, camera);
    if (water) water.update(100);
    light.update(camera); if (climate) climate.update(0, { camera, traffic: flow && flow.cars, own: underCarAt() }); if (clouds) clouds.update(camera, 100);
    drawFrame();
    if (model && ++shotFrames === (POST.taa.on ? 12 : 4)) window.__shotReady = true;   // (12: the smoothing settles)
    requestAnimationFrame(frame);
    return;
  }
  padNow = pad.read();
  const wasDriving = menu.driving; menu.usePad(padNow.on);
  if (show && show.on && menu.page === 'replay') { show.usePad(padNow.on); for (const b of padNow.pressed) show.pad(b); padNow.pressed = padNow.pressed.filter((b) => b === 1 || b === 9); }      // (its own buttons; B and the menu button lead out, as everywhere)
  menu.padStep(padNow, dt);
  if (show && show.on && menu.page === 'replay') { watchFrame(dt, now); requestAnimationFrame(frame); return; }
  if (menu.paused || (orbit && !menu.driving)) { pausedFrame(dt); requestAnimationFrame(frame); return; }
  if (padNow.lost && menu.driving) menu.open();                                          // the controller went away: wait for the player
  if (wasDriving && menu.driving) for (const b of padNow.pressed) { if (tale && tale.holds && b < 8) { if (b === 0) tale.answer(); } else if (PAD_KEYS[b]) press(PAD_KEYS[b]); else if (PAD_SWITCHES[b]) carSwitch(PAD_SWITCHES[b]); }  // a button does what its key does, or works a switch of the car
  if (washFor > 0 && (washFor -= dt) <= 0) carSwitch('washer', false);
  for (const [b, code] of Object.entries(PAD_HELD)) { const on = menu.driving && padNow.on && padNow.down[b]; if (on !== !!padHeld[b]) { padHeld[b] = on; key(on ? 'keydown' : 'keyup', code); } }
  keepSettings();
  acc += dt + late; if (mates) matesFrame(now, dt);
  if (pressedOnce.reset) { pressedOnce.reset = false; if (!heldNow() && !(tale && tale.holds)) resetHere(); }
  if ((track.net || prov) && landGuard(dt)) resetHere();
  let input = readInput(); if (tale && tale.holds) input = { ...IDLE, throttle: 0, steer: 0, brake: Math.hypot(car.vx, car.vy) > 0.6 ? 1 : 0, handbrake: true, shiftUp: false, shiftDown: false };
  fxInput = input;
  if (bench && bench.drive(dt)) acc = 0;        // the benchmark lap: the car on rails, no physics
  while (acc >= PHYSICS_DT) {
    capture(car, poseA);                        // the step before the newest one
    if (tape) tape.step(input, heldNow());
    if (heldNow()) {                        // 3, 2, 1: the car stays on the line (no physics step)
      // held at the line the engine revs freely with the throttle, as in neutral (physics.js' own free-rev), and bounces
      // off the limiter at the redline (RESEARCH-donuts-and-launch.md: the WRX "slams into the 6100-rpm limiter")
      const hot = revHeld(car, SPEC, input.throttle, PHYSICS_DT); if (racing('held')) { mates.step(HANDS_OFF, true); if (mates.race.step(PHYSICS_DT) === 'go') { lapGo = 1; if (hot) fxLaunch = true; } acc -= PHYSICS_DT; continue; }
      if (traffic) traffic.step(car, null, PHYSICS_DT);
      if (countsDown(missions) ? missionStep() === 'go' : stepLaps(laps, runAt(), PHYSICS_DT) === 'go') {
        if (tape) tape.note('go');
        lapGo = 1; if (laps.mode) record(runTape, car);
        if (hot) fxLaunch = true;               // a high-rev launch: the tyres chirp and puff (carfx.js)
      }
      acc -= PHYSICS_DT; continue;
    }
    driveStep(input); if (tape) tape.after();
    if (laps.running) record(runTape, car);
    if (stepLaps(laps, runAt(), PHYSICS_DT) === 'lap') lapDone(); missionStep(); if (inRoom() && mates.race.step(PHYSICS_DT) === 'done' && sound) sound.chime('paid');
    input = { ...input, shiftUp: false, shiftDown: false }; // presses count once
    acc -= PHYSICS_DT;
  }
  if (atDoor(car) && menu.driving && !laps.mode && !racing('way') && !onMission(missions) && !(bench && bench.on)) { menu.open('garage'); requestAnimationFrame(frame); return; }      // (no drive picture after it: that puts the car and the world back into the room)
  if (offered) { offered = false; if (missions.near && menu.driving) offerAny(missions.near); }
  drivePicture(dt, now, acc / PHYSICS_DT);
  if (bench) bench.frameEnd();
  requestAnimationFrame(frame);
}
// the picture and the sound of the drive after its steps; part: how much of the next one is over
const dimNow = () => (light.flow ? light.dark : light.state.dir[1] < 0.12);      // (is it dark enough for lamps?)
function drivePicture(dt, now, part) {
  const quiet = !menu.driving;
  blend(poseA, capture(car, poseB), part, pose);   // the car at this frame's exact moment
  if (damage) damage.place(dt, pose);
  placeModel(dt); if (damage) damage.frame(dt, camera.position);
  moveCamera(dt); drawGhost(dt, !menu.driving); if (flow) flowStep(dt, (1 - part) * PHYSICS_DT); else if (traffic) { trafficStep(); if (traffic.cars.length) traffic.settle(dt); trafficCars.update(traffic, dt, { back: (1 - part) * PHYSICS_DT, dark: Math.max(dimNow() ? 1 : 0, 0.8 * shadeNow), me: { yaw: pose.yaw, v: Math.abs(car.vx) } }); }
  if (mates) matesPicture(dt, (1 - part) * PHYSICS_DT, Math.max(dimNow() ? 1 : 0, 0.8 * shadeNow));
  riderStep(dt); if (climate) climate.wipe(carView.cabin, dt); carView.update(dt, { input: fxInput, steer: pose.steer, crashed: crashWatch.crashed, inside: cams.inside, shade: shadeNow, screen: carFx.screen });
  if (veg) { track.solids.ahead(pose.x, pose.y); veg.update(camera.position.x, -camera.position.z, false, camera); }
  TREE_WIND.pgWindT.value = now / 1000;
  if (houses) houses.update(camera);
  if (fill) fill.update(camera); if (naya) naya.update(camera);
  if (edgeKit) edgeKit.update(camera.position.x, camera.position.z);
  if (rollers) rollers.update(dt, camera.position, rollerPuff);
  if (plants) plants.update(camera.position.x, camera.position.z);
  if (props) props.update(dt, pose, camera);
  if (water) water.update(now / 1000, camera.position);
  updateEffects(dt);
  if (sound && !(show && show.on && !show.playing)) sound.frame(fxInput, dt); if (climate) climate.sound(sound, { inside: cams.inside, speed: Math.abs(car.vx) });
  if (!show || !show.on) shake(dt);
  light.update(camera); if (climate) { climate.race(!!laps.mode || !!(bench && bench.on) || !!racing('way')); climate.update(dt, { camera, own: underCarAt(), inside: cams.inside && !orbit, traffic: flow && flow.cars, back: (1 - part) * PHYSICS_DT }); } if (clouds) clouds.update(camera, now / 1000);
  postNote.t -= dt; if (hello) hello.step(dt, quiet ? 0 : Math.abs(car.vx), padNow.on);
  hud(quiet);
  lapHud(dt, quiet);
  if (miniMap && !quiet) miniMap.draw(car, trackState.loc.s, dt, { ghost: ghostCar && ghostCar.seen ? ghostCar.at : tale ? tale.ghostAt : null, finish: laps.mode && !laps.loop && !run.route ? (run.from + run.len) % track.length : null, route: racing('way') || (laps.mode ? run.route : shownWay()), spots: spotsNow(), people: inRoom() ? mates.shown : null });
  drawFrame();
}
// ---------- the replay (replay.js the tape, replaycam.js the cameras, replayshow.js the film and its bar): a page of the pause menu, in every mode ----------
function watchFrame(dt, now) {
  if (menu.page !== 'replay') return; const f = show.frame(dt); fxInput = show.player.input;
  if (sound && sound.ctx && !document.hidden) { if (show.playing && sound.ctx.state === 'suspended') sound.ctx.resume(); else if (!show.playing && sound.ctx.state === 'running') sound.ctx.suspend(); }
  if (f.draw) drivePicture(Math.max(f.dt, 1e-4), now, f.acc);
}
show = SHOT ? null : createShow({ tape, crew: createCrew({ track, heightAt }), el: $('replay'), game: {
  before() { capture(car, poseA); },
  step(input, countdown, unseen) { if (countdown) { revHeld(car, SPEC, input.throttle, PHYSICS_DT); if (traffic) traffic.step(car, null, PHYSICS_DT); } else if (unseen) { trackStep(track, car, input, PHYSICS_DT, trackState); if (traffic) traffic.step(car, trackState, PHYSICS_DT); stepWatch(crashWatch, car, trackState, PHYSICS_DT); } else driveStep(input); },
  event(e) { if (e.kind === 'pot') { if (props) props.back(e.id); else track.props.restore(e.id); } else if (!damage) return; else if (e.kind === 'repair') damage.repair(); else if (e.kind === 'hit' || e.kind === 'rub') damage.now(e); },
  damage(hits, n) { if (damage) damage.setTo(hits, n); },
  // the car is somewhere else: the camera cuts, no tyre mark is drawn across the gap; far: the player jumped, so the road is clean again and the smoke is gone
  jumped(far) {
    capture(car, poseA); capture(car, poseB); capture(car, pose); cams.snap(pose); placeModel(1); if (post) post.cut(); frameHit = shakeHit = fxHit = fxSolid = 0; if (marks) for (let k = 0; k < 4; k++) marks.break(k); carFx.lastMark.fill(null);
    if (!far) return; if (marks) marks.put(null); if (parts) for (const L of [parts.core.soft, parts.core.bright, parts.core.bits]) L.p.length = 0; if (props) props.sync();
  },
  keep() {
    const was = { marks: marks && marks.take(), bent: damage && damage.bent.slice(), broken: props && props.broken, body: { ...carFx.body }, tread: carFx.tread.slice(), disc: carFx.disc.slice(), wet: carFx.wet.slice(), n: tape.n };
    if (damage) damage.watching = true; if (props) props.hold = true;
    return () => {
      if (damage) { damage.watching = false; damage.setTo(was.bent, was.n); } if (props) { props.sync(was.broken); props.hold = false; } if (marks) { marks.put(was.marks); for (let k = 0; k < 4; k++) marks.break(k); }
      Object.assign(carFx.body, was.body); for (const k of ['tread', 'disc', 'wet']) carFx[k].splice(0, 4, ...was[k]); if (parts) for (const L of [parts.core.soft, parts.core.bright, parts.core.bits]) L.p.length = 0;
      capture(car, poseA); capture(car, poseB); capture(car, pose); acc = 0; cams.snap(pose); frameHit = shakeHit = fxHit = fxSolid = 0; placeModel(1); if (damage) damage.finish(); if (veg) veg.update(pose.x, pose.y, true); drivePicture(1e-4, last, 0); if (post) post.cut(); still = 14;
    };
  },
  sound(on) { if (!sound || !sound.ctx) return; if (on) sound.ctx.resume(); else sound.ctx.suspend(); }, photo() { menu.to('photo'); }, leave() { menu.back(); },
} });
window.__show = show; window.__tape = tape;
// the benchmark lap (bench.js): from the menu (Settings, Checks), or ?bench=1 to start it with the page
bench = SHOT || !post ? null : createBench({ renderer, scene, post, ssao, reflections, clouds, points: track.points, length: track.length,
  place(q, speed) {
    Object.assign(trackState, placeOnGrid(track, car, START_FINISH_AT - q.i));
    car.x = q.x; car.y = q.y; car.z += q.up; car.yaw = q.heading; car.vx = speed; car.vy = 0; car.ax = car.ay = 0; car.steer = 0;
    capture(car, poseA); capture(car, poseB);
  },
  resize(share) { renderer.setPixelRatio(share ? adapter.base * share : screenRatio); setShare(share ? QP.scale[1] : adapter.st.scale); post.cut(); if (!share) { car.vx = 0; acc = 0; } },
  info: () => ({ quality: QNAME, smoothing: POST.taa.on, car: SPEC.name || CAR.look.model }), freezes: () => recorder.record.freezes, slowChip,
});
if (bench && params.get('bench') === '1') { const go = () => (model ? setTimeout(() => bench.toggle(), 2500) : setTimeout(go, 200)); go(); }
// build every shader (trees, cards, stones, grass) before the first frame, so the first wood the car meets doesn't freeze it
setDrawOrder(scene);                   // near and solid things first, what they hide after them (draworder.js)
if (post || QP.direct) useAlphaToCoverage(scene);   // leaves, grass, signs: cut-out edges smoothed by the picture's MSAA
// for the picture post.js draws into: a shader made for the bare screen has the tone mapping built in, and was never used
// (every thing's shapes and pictures go to the graphics card a few at a time, warmup.js)
async function firstDraws(only = null) {
  if (SHOT && !params.has('warm')) return;
  await bitByBit(scene, () => { scene.updateMatrixWorld(); const prev = renderer.getRenderTarget(); if (post) renderer.setRenderTarget(post.hdr); renderer.render(scene, camera); renderer.setRenderTarget(prev); }, { only, stop: () => gone });
}
async function compileFor(what) {
  const all = []; for (const o of what === scene ? scene.children.slice() : [what]) { const was = renderer.getRenderTarget(); if (post) renderer.setRenderTarget(post.hdr); all.push(renderer.compileAsync(o, camera, scene).catch(() => {})); renderer.setRenderTarget(was); await breathe(); }      // (one thing after another: the page goes on in between)
  await Promise.all(all);
}
allHere();
const sharpCome = near ? comes((async () => {      // the pictures that lie round the start, in full (engine/near.js)
  await shelfFull; const spots = VIEW ? [[VIEW.cam.pos[0], -VIEW.cam.pos[2]]] : [0, 3, 6].map((d) => [pose.x - d * Math.cos(pose.yaw), pose.y - d * Math.sin(pose.yaw)]);
  await shelf.open(...near.open(spots, renderer.getDrawingBufferSize(tall).y * (POST_ON ? POST.res : 1), Math.tan((VIEW ? VIEW.cam.fov : camera.fov) * Math.PI / 360)), async () => { await breathe(); await new Promise((r) => setTimeout(r, 4)); });
})()) : shelfFull;
if (veg) await veg.first(pose.x, pose.y);
if (renderer.compileAsync) await compileFor(scene);
await sharpCome; if (waterSees) await reflections.firstWater(waterSees);
if (!VIEW) { steadyShadows(scene); await firstDraws(); } worldHere();
requestAnimationFrame(frame);

// for testing from the console / a headless browser
window.__car = car; window.__trackPoints = track.points;
window.__track = trackState; window.__mates = mates; window.__net = track.net; window.__goTo = (at) => freshCar((c) => standAt(track, c, at));      // (at: { x, y, yaw, hint }: tools/friends/two.mjs)
window.__light = light; window.__renderer = renderer;
window.__miniMap = miniMap;
