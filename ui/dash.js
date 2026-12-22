// The meter in the corner: engine speed round the rim with the red part of this car, the gear in the middle, the speed under it,
// and a few lamps that light only when they mean something. A plain 2D canvas like the mini map (well under a millisecond), redrawn
// only when something on it moved. Not shown in first person: there the car's own meters are in front of the driver.
export const DASH = { size: 196, from: 0.75 * Math.PI, sweep: 1.5 * Math.PI };
// the scale's end: whole thousands, the first at or above the limiter with a little to spare
export const topOf = (redline) => Math.ceil((redline + 200) / 1000) * 1000;
export const angleOf = (rpm, top) => DASH.from + DASH.sweep * Math.max(0, Math.min(1, rpm / top));
const FONT = 'system-ui, "Segoe UI", Roboto, "Helvetica Neue", sans-serif';

// v: { rpm, redline, gear (text), kmh, mode ('auto'...), shift (time to change up), lamps: { handbrake, stability, traction, off, left, right, beam } }
export function drawDash(g, v, S = DASH.size) {
  const c = S / 2, R = c - 12, top = topOf(v.redline), a = angleOf(v.rpm, top), red = angleOf(v.redline - 500, top), end = DASH.from + DASH.sweep;
  g.clearRect(0, 0, S, S); g.lineCap = 'butt'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const back = g.createRadialGradient(c, c, R * 0.2, c, c, c); back.addColorStop(0, 'rgba(14,16,19,.62)'); back.addColorStop(0.82, 'rgba(14,16,19,.5)'); back.addColorStop(1, 'rgba(14,16,19,0)');
  g.fillStyle = back; g.beginPath(); g.arc(c, c, c, 0, 7); g.fill();
  const arc = (from, to, w, col, r = R) => { if (to <= from) return; g.beginPath(); g.arc(c, c, r, from, to); g.lineWidth = w; g.strokeStyle = col; g.stroke(); };
  arc(DASH.from, red, 7, 'rgba(255,255,255,.2)'); arc(red, end, 7, 'rgba(255,84,70,.55)');
  arc(DASH.from, Math.min(a, red), 7, '#fff'); arc(red, a, 7, '#ff5446');
  g.font = `600 11px ${FONT}`;
  for (let k = 0; k <= top / 1000; k++) {
    const t = angleOf(k * 1000, top), hot = k * 1000 >= v.redline - 500, x = Math.cos(t), y = Math.sin(t);
    g.beginPath(); g.moveTo(c + x * (R - 5), c + y * (R - 5)); g.lineTo(c + x * (R - 11), c + y * (R - 11)); g.lineWidth = 1.5; g.strokeStyle = hot ? '#ff8d83' : 'rgba(255,255,255,.75)'; g.stroke();
    g.fillStyle = hot ? '#ff8d83' : 'rgba(255,255,255,.8)'; g.fillText(String(k), c + x * (R - 21), c + y * (R - 21) + 4);
  }
  g.fillStyle = v.shift ? '#ff5446' : '#fff'; g.font = `700 50px ${FONT}`; g.fillText(v.gear, c, c + 9);
  g.fillStyle = '#fff'; g.font = `700 27px ${FONT}`; g.fillText(String(v.kmh), c, c + 45);
  g.fillStyle = 'rgba(255,255,255,.7)'; g.font = `500 11px ${FONT}`; g.fillText('km/h', c, c + 60);
  const L = v.lamps || {};
  // the lamps: a slide being caught (or the help switched off), the handbrake, the signals, the headlights
  g.lineWidth = 2; g.lineCap = 'round'; g.lineJoin = 'round';
  const at = (x, y, col, f) => { g.save(); g.translate(x, y); g.strokeStyle = g.fillStyle = col; f(); g.restore(); };
  const slip = () => { g.beginPath(); g.moveTo(-7, 6); g.bezierCurveTo(-12, 0, 0, -1, -5, -7); g.moveTo(3, 6); g.bezierCurveTo(-2, 0, 10, -1, 5, -7); g.stroke(); };
  if (L.off) at(c - 13, c + 76, '#ffb43c', () => { slip(); g.beginPath(); g.moveTo(-11, -8); g.lineTo(10, 8); g.stroke(); }); else if (L.stability || L.traction) at(c - 13, c + 76, '#ffb43c', slip);
  if (L.handbrake) at(c + 13, c + 76, '#ff5446', () => { g.beginPath(); g.arc(0, 0, 7, 0, 7); g.stroke(); g.fillRect(-1, -4, 2, 5); g.fillRect(-1, 2.4, 2, 2); });
  const tri = (d) => () => { g.beginPath(); g.moveTo(9 * d, 0); g.lineTo(0, -7); g.lineTo(0, -3); g.lineTo(-7 * d, -3); g.lineTo(-7 * d, 3); g.lineTo(0, 3); g.lineTo(0, 7); g.closePath(); g.fill(); };
  if (L.left) at(c - 34, c - 40, '#35d06a', tri(-1)); if (L.right) at(c + 34, c - 40, '#35d06a', tri(1));
  if (L.beam) at(c, c - 44, '#6ab4ff', () => { g.beginPath(); g.arc(1, 0, 6, -1.57, 1.57); g.closePath(); g.stroke(); for (const y of [-4, 0, 4]) { g.beginPath(); g.moveTo(-3, y); g.lineTo(-10, y); g.stroke(); } });
}

export function createDash() {
  const dpr = Math.min(devicePixelRatio || 1, 2), S = DASH.size, canvas = document.createElement('canvas');
  canvas.id = 'dash'; canvas.width = canvas.height = Math.round(S * dpr); document.body.appendChild(canvas);
  const g = canvas.getContext('2d'); let last = '', shown = true;
  return { canvas,
    draw(v, on = true) {
      if (on !== shown) { shown = on; canvas.style.display = on ? '' : 'none'; }
      if (!on) return; const key = [Math.round(v.rpm / 25), v.gear, v.kmh, v.shift, ...Object.values(v.lamps || {}).map((x) => (x ? 1 : 0))].join(); if (key === last) return; last = key;
      g.setTransform(dpr, 0, 0, dpr, 0, 0); drawDash(g, v);
    } };
}
