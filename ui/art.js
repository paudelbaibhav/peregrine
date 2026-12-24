// The cars on the cards of Change car, as lines the page draws itself (SVG): sharp at every size, nothing to download, and true: the outline of the
// car's own model (tools/ui/side_shape.py). Colours come from ui.css;
// body: the car's own paint (paint.js), as '#rrggbb'.
const n = (x) => x.toFixed(1).replace(/\.0$/, '');
export function carArt(side, body = '') {
  if (!side) return ''; const [w, h] = side.box;
  return `<svg viewBox="0 0 ${w} ${h + 6}" aria-hidden="true"><path class="body"${body ? ` style="fill:${body}"` : ''} d="${side.body}"/><path class="pane" d="${side.glass}"/>${side.wheels.map(([x, y, r]) => `<circle class="tyre" cx="${x}" cy="${y}" r="${r}"/><circle class="rim" cx="${x}" cy="${y}" r="${n(r * 0.62)}"/>`).join('')}<path class="floor" d="M4 ${h + 1}H${w - 4}"/></svg>`;
}
