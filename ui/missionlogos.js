// The missions' logos: one round badge for each job, in four colours (laps red, people orange, goods green, parking blue). ui/logos/<mission's id>.svg is the whole badge, for the page
// and the result; <id>_pin.svg is the same without its inner ring, for a pin on the map and a row in its list. Our own drawings. A mission with no logo yet keeps its number: draw
// the two files, add its id here.
const DRAWN = new Set(['lap', 'passenger', 'parking', 'safariguests', 'villagetemple', 'late', 'bazaarparking', 'citylap', 'karnalilap', 'kingcurd', 'milkround', 'tealeaves', 'marigold', 'sharedjeep', 'groomscar', 'towerguests',
  'mechanic', 'caveparking', 'appleharvest', 'grandtour', 'behindfalls', 'doctor', 'alleyparking', 'highwaylap',
  'signit', 'bikramseat', 'lastguest', 'fourminutes', 'kanchasaw', 'aamahome', 'lastpage', 'page']);      // (the story's own drives, and the pages of the book: plum)
export const hasLogo = (id) => DRAWN.has(id), logoFile = (id, small = false) => `ui/logos/${id}${small ? '_pin' : ''}.svg`;
export const logoHtml = (id, small = false) => (hasLogo(id) ? `<img class="logo" src="${logoFile(id, small)}" alt="" decoding="sync" draggable="false">` : '');

// for the map's plain 2D canvas: each badge is drawn once at the size a pin needs and kept, so that dragging the map costs no more than it did with numbers. came: called when one has arrived
export function createPinLogos(came) {
  const kept = new Map(), drawn = new Map();
  return {
    // the badge as a picture of px by px points of the screen, or null as long as it is on its way
    get(id, px) {
      if (!hasLogo(id)) return null; let q = kept.get(id);
      if (!q) { kept.set(id, q = { im: new Image(), here: false }); q.im.onload = () => { q.here = true; came(); }; q.im.src = logoFile(id, true); }
      if (!q.here) return null; const size = Math.round(px), key = `${id} ${size}`; let c = drawn.get(key);
      if (!c) { c = document.createElement('canvas'); c.width = c.height = size; c.getContext('2d').drawImage(q.im, 0, 0, size, size); drawn.set(key, c); }
      return c;
    },
  };
}
