// The missions' logos: one round badge for each job, in four colours (laps red, people orange, goods green, parking blue). ui/logos/<mission's id>.svg is the whole badge, for the page
// and the result; <id>_pin.svg is the same without its inner ring, for a pin on the map and a row in its list. Our own drawings. A mission with no logo yet keeps its number: draw
// the two files, add its id here.
const DRAWN = new Set(['lap', 'passenger', 'parking', 'safariguests', 'villagetemple', 'late', 'bazaarparking', 'citylap', 'karnalilap', 'kingcurd', 'milkround', 'tealeaves', 'marigold', 'sharedjeep', 'groomscar', 'towerguests',
  'mechanic', 'caveparking', 'appleharvest', 'grandtour', 'behindfalls', 'doctor', 'alleyparking', 'highwaylap',
  'kajirace', 'kajihome', 'firstdrive', 'eggs', 'momo', 'samundra', 'siddharth', 'purnika', 'karuna', 'radil', 'usukta', 'tararide', 'first', 'milk', 'curd', 'tea', 'garlands', 'bridge', 'second', 'third', 'workshop', 'photo', 'bikram', 'pema', 'tape', 'angry', 'nirmala', 'home', 'awake', 'truth', 'signin', 'one', 'two', 'three', 'final']);      // (the story's own drives: plum)
// (Dec 27: shown from two sheets of pictures, ui/pins.webp and ui/badges.webp, made from the drawings by tools/ui/logos.mjs. As drawings each kind of line and curve in them made the browser build a small program for the
// graphics card first, a dozen of them, and the map's list waited for that.)
export const LOGOS = [...DRAWN], SHEET = { cols: 8, rows: Math.ceil(LOGOS.length / 8) }, sheetFile = (small = false) => `ui/${small ? 'pins' : 'badges'}.webp`;
export const hasLogo = (id) => DRAWN.has(id), logoFile = (id, small = false) => `ui/logos/${id}${small ? '_pin' : ''}.svg`, spotOf = (id) => { const i = LOGOS.indexOf(id); return [i % SHEET.cols, Math.floor(i / SHEET.cols)]; };
export const logoHtml = (id, small = false) => { if (!hasLogo(id)) return ''; const [x, y] = spotOf(id); return `<i class="logo${small ? ' pins' : ''}" data-logo="${id}" style="background-position:${+(100 * x / (SHEET.cols - 1)).toFixed(3)}% ${+(100 * y / (SHEET.rows - 1)).toFixed(3)}%"></i>`; };

// for the map's plain 2D canvas: each badge is drawn once at the size a pin needs and kept, so that dragging the map costs no more than it did with numbers. came: called when they have arrived
let sheet = null; const waiting = new Set();
export function createPinLogos(came) {
  const drawn = new Map(), warm = () => { if (!sheet) { sheet = { im: new Image(), here: false }; sheet.im.onload = () => { sheet.here = true; for (const f of waiting) f(); waiting.clear(); }; sheet.im.src = sheetFile(true); const big = (sheet.big = new Image()); big.src = sheetFile(); } if (!sheet.here) waiting.add(came); return sheet; };
  return {
    // the sheets, before they are needed
    warm,
    // the badge as a picture of px by px points of the screen, or null as long as it is on its way
    get(id, px) {
      if (!hasLogo(id)) return null; const q = warm();
      if (!q.here) return null; const size = Math.round(px), key = `${id} ${size}`; let c = drawn.get(key);
      if (!c) { c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d', { willReadFrequently: true }), [x, y] = spotOf(id), w = q.im.width / SHEET.cols, h = q.im.height / SHEET.rows; g.imageSmoothingQuality = 'high'; g.drawImage(q.im, x * w, y * h, w, h, 0, 0, size, size); drawn.set(key, c); }
      return c;
    },
  };
}
