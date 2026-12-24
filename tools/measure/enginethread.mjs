// the engine's worker (engine/worker.js) on a thread of its own, for env.mjs: the page's own work is then measured without it, as in a browser
import { parentPort, workerData } from 'node:worker_threads'; import fs from 'node:fs'; import path from 'node:path';
globalThis.fetch = async (u) => { try { return new Response(fs.readFileSync(path.resolve(workerData, String(u).replace(/^file:\/\//, '').replace(/^http:\/\/localhost\//, '').split('?')[0]))); } catch { return new Response('', { status: 404 }); } };
const { openHere } = await import(workerData + '/engine/files.js'), { buffersOf } = await import(workerData + '/engine/pack.js');
parentPort.on('message', async ({ id, url, as, more }) => { try { const r = await openHere(url, as, more); parentPort.postMessage({ id, ...r }, [...buffersOf(r.value)]); } catch (e) { parentPort.postMessage({ id, error: String(e && e.message || e) }); } });
