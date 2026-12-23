// Where Low and Lite get their smaller pictures and shapes (scenery.js pictures.dir; made by tools/small/make_small.py): the game asks for a file by
// its full path as always, and gets the address of its small copy if this level has one. Every other level, and every file without a copy, as it was.
import { S } from './scenery.js';
import { HAVE } from './small/index.js';

const ROOT = new URL('.', import.meta.url).href;
export function small(url) {
  const dir = S.pictures.dir; if (!dir) return url;
  const full = new URL(url, ROOT).href; if (!full.startsWith(ROOT)) return url;
  const at = full.slice(ROOT.length), size = dir.slice(6);                  // 'small/512/' -> '512/'
  return HAVE.has(size + at) ? './' + dir + at : url;
}
