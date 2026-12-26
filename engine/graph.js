// Plans that point at each other, made ready for the engine's own file (pack.js), which keeps plain values only. A plan here is a list of things (houses, walls,
// posts), each with the same few words and numbers, and some of them point at another thing (the house next door) or at a road of the net, which the game makes
// anew at every start. Things with the same words go into one table, a column a word, numbers as numbers: small in the file and quick to put together again.
//   fold(value, known)    known: Map of the things that are not to be kept, each with the word it goes by: Map { road object => 'highway' }
//   unfold(kept, named)   named(word) -> that thing as it is now. The value again, to the last bit, with the same things in it as often as before
const plainArray = (v) => Array.isArray(v) && v.length > 4 && v.every((x) => typeof x === 'number');

export function fold(value, known = new Map()) {
  const tables = [], shapes = new Map(), ids = new Map(), lists = [], rows = [];
  const place = (o) => {      // an object: a row of its table (first the place, then what is in it: it may point at itself)
    const keys = Object.keys(o), name = keys.join('\n'); let t = shapes.get(name); if (t === undefined) { shapes.set(name, (t = tables.length)); tables.push({ keys, rows: [] }); }
    const r = rows.length; rows.push(null); const at = { $: t, r: tables[t].rows.length }; tables[t].rows.push(null); ids.set(o, at); tables[t].rows[at.r] = keys.map((k) => put(o[k], k)); return at;
  };
  function put(v, where) {
    if (v === null || typeof v !== 'object') { if (typeof v === 'function') throw new Error(`"${where}" is a function: a plan keeps plain things only`); return v; }
    if (known.has(v)) return { $: 'known', v: known.get(v) }; if (ids.has(v)) return ids.get(v);
    if (ArrayBuffer.isView(v)) return { $: 'raw', v };
    if (Array.isArray(v)) { const at = { $: 'list', i: lists.length }; ids.set(v, at); lists.push(null); lists[at.i] = plainArray(v) && Object.keys(v).length === v.length ? Float64Array.from(v) : v.map((x) => put(x, where)); return at; }
    if (Object.getPrototypeOf(v) !== Object.prototype) throw new Error(`"${where}" is a ${v.constructor && v.constructor.name}: a plan keeps plain things only`); return place(v);
  }
  const root = put(value, 'the plan'), T = tables.map((t) => ({ keys: t.keys, n: t.rows.length, cols: t.keys.map((_, c) => { const col = t.rows.map((r) => r[c]); return col.length > 4 && col.every((x) => typeof x === 'number') ? { num: Float64Array.from(col) } : col.length && col.every((x) => x === col[0] && (x === null || typeof x !== 'object')) ? { all: col[0] } : { any: col }; }) }));
  // a list of things of one table: only their numbers
  const L = lists.map((l) => { if (ArrayBuffer.isView(l)) return l; const t = l.length > 2 && l[0] && typeof l[0].$ === 'number' ? l[0].$ : -1; return t >= 0 && l.every((x) => x && x.$ === t) ? { t, r: Uint32Array.from(l, (x) => x.r) } : { v: l }; });
  return { tables: T, lists: L, root };
}

export function unfold(kept, named = () => { throw new Error('a plan points at something nobody knows'); }) {
  const things = kept.tables.map((t) => Array.from({ length: t.n }, () => ({}))), lists = kept.lists.map(() => []);
  const get = (v) => (v === null || typeof v !== 'object' ? v : typeof v.$ === 'number' ? things[v.$][v.r] : v.$ === 'list' ? lists[v.i] : v.$ === 'known' ? named(v.v) : v.v);
  kept.tables.forEach((t, k) => { const T = things[k]; t.keys.forEach((key, c) => { const { num, any, all } = t.cols[c]; if (num) for (let i = 0; i < T.length; i++) T[i][key] = num[i]; else if (any) for (let i = 0; i < T.length; i++) T[i][key] = get(any[i]); else for (let i = 0; i < T.length; i++) T[i][key] = all; }); });
  kept.lists.forEach((l, k) => { const out = lists[k]; if (ArrayBuffer.isView(l)) for (let i = 0; i < l.length; i++) out.push(l[i]); else if (l.r) { const T = things[l.t]; for (let i = 0; i < l.r.length; i++) out.push(T[l.r[i]]); } else for (const v of l.v) out.push(get(v)); });
  return get(kept.root);
}
