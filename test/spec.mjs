// Which car the tests drive. Default: the MX-5. Another car: CAR=cars/other.js node test/all.mjs
// (or node test/all.mjs cars/other.js). The car file must export one spec object.
import path from 'path';
import { pathToFileURL } from 'url';
const file = process.env.CAR || 'cars/mx5_nd2.js';
const mod = await import(pathToFileURL(path.resolve(file)).href);
export const spec = Object.values(mod).find((v) => v && typeof v === 'object' && v.gears);
if (!spec) throw new Error(`No car spec found in ${file}`);
