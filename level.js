// Which picture quality this start gets, settled before anything heavy is asked for (every module that draws less at a lower level reads scenery.js,
// and scenery.js reads this). It opens a small drawing surface of its own to ask the graphics chip's name, lets device.js judge the
// computer and guard.js add what earlier drives taught, and lets go of that surface again. Where there is no page (the tests, the tools) it is High.
//   ?q=lite|low|medium|high|ultra: for this visit      Settings, Picture quality: Auto, or one of them by hand
import { judge, look, testDraw, chipOf } from './device.js';
import { createGuard } from './guard.js';

const noStore = { getItem: () => null, setItem() {} };
const storeOf = (k) => { try { return globalThis[k] || noStore; } catch { return noStore; } };      // (a private window may refuse even to be asked)
export const guard = createGuard({ store: storeOf('localStorage'), tabStore: storeOf('sessionStorage') });

function settle() {
  const G = globalThis, plain = { level: 'high', by: 'none', pick: 'auto', why: [], fell: null, chip: '', facts: {} };
  if (!G.document || !G.document.createElement || !G.location) return plain;
  const params = new URLSearchParams(G.location.search || ''), asked = params.get('q');
  let facts = { squeezed: false, threads: undefined }, gl = null;
  try {
    const c = G.document.createElement('canvas'); c.width = c.height = 16;
    gl = c.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });      // (as the game asks: a laptop with two chips answers with the one it will get)
    if (gl) { facts = look(gl, G); if (!chipOf(facts.chip).level && guard.pick() === 'auto' && !asked) facts.power = testDraw(gl); }
  } catch { /* judged by nothing: the safe side */ }
  try { gl && gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* it goes by itself */ }
  const judged = judge(facts), d = guard.decide(judged, asked);
  return { ...d, chip: judged.chip.name, judged, facts };
}
export const START = settle();
export const LEVEL = START.level;
