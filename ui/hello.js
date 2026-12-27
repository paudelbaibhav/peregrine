// What stands over the road when the game opens: its name, where you are, and the three things you need to know. The car is yours at once; the words go as you drive off.
const row = (list) => list.map(([k, w]) => `<b>${k}</b><span>${w}</span>`).join('');
export const helloHtml = (place, pad = false, story = false) => `<h1>Peregrine</h1><p class="where">${place}</p><p class="how">${row(pad ? [['Triggers, left stick', 'drive'], ['View', 'map and missions'], ['Menu', 'pause and settings']] : [['W A S D', 'or the arrows: drive'], ['M', 'map and missions'], ...(story ? [['B', 'your story']] : []), ['Esc', 'pause and settings']])}</p>`;
export const HELLO = { from: 3, rest: 2 };      // m/s that count as driving off, and the seconds the words stay after that
export function createHello(el, place, story = false) {
  let left = null, pad = null;      // left: seconds until they go, once the car moves; null: not shown
  const H = {
    get on() { return left !== null; },
    show() { left = HELLO.rest; el.className = 'on'; },
    hide() { if (left === null) return; left = null; el.className = ''; },      // (a menu was opened: whoever comes back from it has begun)
    step(dt, speed, onPad) { if (left === null) return; if (pad !== onPad) { pad = onPad; el.innerHTML = helloHtml(place, pad, story); } if (speed > HELLO.from || left < HELLO.rest) { left -= dt; if (left <= 0) H.hide(); } },
  };
  return H;
}
