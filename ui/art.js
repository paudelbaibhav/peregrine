// The pictures on the menu's cards, as lines the page draws itself (SVG): sharp at every size, nothing to download, and true: the road is the world's own
// lap, the car is the outline of its own model (tools/ui/side_shape.py). Colours come from ui.css.
const n = (x) => x.toFixed(1).replace(/\.0$/, '');
// points: [{ x, y }] round the lap, metres (north up); start: which of them is the line; part: only so many metres from it are the run (0: all of it); w, h: the picture
export function roadArt(points, start = 0, { lap = false, part = 0, w = 300, h = 150, pad = 16 } = {}) {
  const every = Math.max(1, Math.round(points.length / 260)), P = points.filter((p, i) => i % every === 0); if (P.length < 3) return '';
  const xs = P.map((p) => p.x), ys = P.map((p) => p.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), tall = y1 - y0 > x1 - x0;      // (a tall road lies on its side: the card is wide)
  const a = tall ? y1 - y0 : x1 - x0, b = tall ? x1 - x0 : y1 - y0, k = Math.min((w - 2 * pad) / a, (h - 2 * pad) / b), at = (p) => { const u = tall ? p.y - y0 : p.x - x0, v = tall ? p.x - x0 : y1 - p.y; return [(w - a * k) / 2 + u * k, (h - b * k) / 2 + v * k]; };
  const d = 'M' + P.map((p) => at(p).map(n).join(' ')).join('L') + 'Z', i = ((start % points.length) + points.length) % points.length, s = at(points[i]), q = at(points[(i + 6) % points.length]), l = Math.hypot(q[0] - s[0], q[1] - s[1]) || 1, nx = -(q[1] - s[1]) / l * 9, ny = (q[0] - s[0]) / l * 9;
  const along = []; for (let m = 0; m < part; m += every) along.push(points[(i + m) % points.length]);      // (a short run: its part of the road)
  return `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true"><path class="bed" d="${d}"/><path class="${part ? 'rest' : lap ? 'gold' : 'way'}" d="${d}"/>${part ? `<path class="gold" d="M${along.map((p) => at(p).map(n).join(' ')).join('L')}"/>` : ''}${lap ? `<path class="mark" d="M${n(s[0] - nx)} ${n(s[1] - ny)}L${n(s[0] + nx)} ${n(s[1] + ny)}"/>` : `<circle class="dot" cx="${n(s[0])}" cy="${n(s[1])}" r="5"/>`}</svg>`;
}
export function carArt(side) {
  if (!side) return ''; const [w, h] = side.box;
  return `<svg viewBox="0 0 ${w} ${h + 6}" aria-hidden="true"><path class="body" d="${side.body}"/><path class="pane" d="${side.glass}"/>${side.wheels.map(([x, y, r]) => `<circle class="tyre" cx="${x}" cy="${y}" r="${r}"/><circle class="rim" cx="${x}" cy="${y}" r="${n(r * 0.62)}"/>`).join('')}<path class="floor" d="M4 ${h + 1}H${w - 4}"/></svg>`;
}
export const flagArt = () => { let d = ''; for (let i = 0; i < 12; i++) for (let j = 0; j < 6; j++) if ((i + j) % 2 === 0) d += `M${i * 25} ${j * 25}h25v25h-25z`; return `<svg viewBox="0 0 300 150" aria-hidden="true"><path class="check" d="${d}"/></svg>`; };
