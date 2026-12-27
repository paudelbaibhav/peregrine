// The boards beside the roads past the lap: where a road leads, before every junction; the tunnel's name over its mouths, and "headlights on" before it. Green with white letters, Nepali first and
// English under it, as on Nepal's new highways (the reference: photos of the Mugling to Pokhara road and of the Nagdhunga tunnel's mouth, Dec 25). Left of the way you drive, as Nepal does.
// Where they stand is plain maths (roadBoards: the tests and the solid things use it); all of them together are one shape with one picture.
import { TUNNEL, SHOULDER } from './net.js';
import { BASE } from './trackmesh.js';
export const BOARD = { w: 3.4, h: 1.7, foot: 2.1, cols: 5, px: [320, 160] };
const NAMES = { Rajmarg: ['राजबाटो', 'Rajbato'], 'Purano Sahar road': ['पुरानो सहर', 'Purano Sahar'], 'Karnali road': ['पुरानो सहर', 'Purano Sahar'], 'Purba road': ['नदी घाट', 'Nadi Ghat'], 'Nadi road': ['सहर बजार', 'Sahar Bazar'], 'Summit road': ['शिखर', 'Shikhar'],
  'Nagbeli road': ['नागवेली', 'Nagveli'], 'Chiya road': ['चियाली बारी', 'Chiyali Bari'], 'Chiya lane': ['झण्डा डाँडा', 'Jhanda Danda'], 'Danda road': ['डाँडा गाउँ', 'Danda Gaun'],
  'Karnali bridge': ['कर्णवी पुल', 'Karnavi Pul'], 'South bank west': ['पारि गाउँ', 'Pari Gaun'], 'Jungle road': ['जङ्गल', 'Jungle'], 'Jungle west': ['पश्चिम जङ्गल', 'Jungle West'], 'Jungle cut 1': ['मयूर बाटो', 'Mayur Bato'], 'Jungle cut 2': ['हरिण बाटो', 'Harin Bato'],
  'Bagar road': ['नदी बगर', 'Nadi Bagar'], 'Gaun lane': ['थारु गाउँ', 'Tharu Gaun'],
  'Jharana road': ['झरनी', 'Jharani'], 'Jhulunge road': ['झुलुन्ती पुल', 'Jhulunti Pul'], 'Khola road': ['खोला बाटो', 'Khola Bato'], 'Baluwa road': ['बालुरी खोल्सा', 'Baluri Kholsa'], 'Baluwa north': ['पुराना गुफा', 'Purana Gufa'], 'Baluwa cut': ['बालुरी खोल्सा', 'Baluri Kholsa'], 'Uttar road': ['उत्तर गाउँ', 'Uttar Gaun'], 'Khet lane': ['खेत गाउँ', 'Khet Gaun'], 'Pahad lane': ['पहाड गाउँ', 'Pahad Gaun'] };
const nameOf = (R) => NAMES[R.name] || [R.title || R.name, ''];
// -> [{ x, y, z (the ground at its foot), yaw (the way its face looks), w, h, up (its lower edge over the ground), kind: 'way' | 'tunnel' | 'lamps' | 'gate', text: [nepali, english], arrow: 'left' | 'right' | 'ahead' | 'both' | null, posts }]
export function roadBoards(net) {
  const out = [], put = (R, i, dir, more) => {      // dir: the way of the traffic it is for (+1: along the road's points)
    const n = R.points.length; i = R.closed ? ((i % n) + n) % n : Math.max(6, Math.min(n - 7, i)); let q = R.points[i]; for (let k = 0; k < 90 && (q.tunnel || q.deck || q.flare > 0.6); k += 6) { i = R.closed ? (((i - dir * 6) % n) + n) % n : Math.max(6, Math.min(n - 7, i - dir * 6)); q = R.points[i]; }
    if (q.tunnel || q.deck) return; const d = dir * (q.half + SHOULDER + 1.0 + BOARD.w / 2), x = q.x - Math.sin(q.heading) * d, y = q.y + Math.cos(q.heading) * d;
    if (net.roadGap(x, y) < BOARD.w / 2 + 0.5) return; out.push({ x, y, z: q.h - dir * (q.half + SHOULDER) * Math.tan(q.bank), yaw: q.heading + (dir > 0 ? Math.PI : 0), w: BOARD.w, h: BOARD.h, up: BOARD.foot, posts: true, ...more });
  };
  for (const R of net.roads) {
    if (R.kind === 'alley') continue;      // (no board stands in the old city's alleys: there is no room for one)
    for (const m of R.mouths) {
      const M = m.to, on = net.roads.includes(M), into = m.end ? -1 : 1;      // into: along R, away from the junction
      if (on) for (const dir of [1, -1]) put(M, m.at - dir * (M.kind === 'highway' ? 120 : 75), dir, { kind: 'way', text: nameOf(R), arrow: m.side * dir > 0 ? 'left' : 'right' });
      put(R, m.i + into * (on ? 62 : 48), -into, { kind: 'way', text: on ? nameOf(M) : nameOf(R), arrow: on ? 'both' : 'ahead' });
      if (!on) put(R, m.i + into * 13, into, { kind: 'way', text: nameOf(net.roads[0]), arrow: 'ahead' });      // from the lap: this way to the highway
    }
    const P = R.points, n = P.length; for (let i = 0; i < n; i++) if (P[i].tunnel && !P[(i - 1 + n) % n].tunnel) { let j = i; while (P[(j + 1) % n].tunnel) j++; const m = Math.round((j - i) * R.length / n / 10) * 10;
      for (const [k, dir] of [[i, 1], [j, -1]]) { const q = P[k], o = dir * -0.35; out.push({ x: q.x + Math.cos(q.heading) * o, y: q.y + Math.sin(q.heading) * o, z: q.h, yaw: q.heading + (dir > 0 ? Math.PI : 0), w: 8.4, h: 1.5, up: TUNNEL.rise + 1.0, posts: false, kind: 'tunnel', text: ['सुरुङ', `Tunnel ${m} m`], arrow: null }); put(R, k - dir * 70, dir, { kind: 'lamps', text: ['बत्ती बाल्नुहोस्', 'Headlights on'], arrow: null }); } }
  }
  return out;
}
const FONT = '"Noto Sans Devanagari", "Nirmala UI", "Kohinoor Devanagari", "Mangal", system-ui, sans-serif';
// a gate's board: raised pale letters on dark red (the way the name is written on the beam), a thin gold line round it
function paintGate(ctx, b, x, y, w, h) { const real = h * b.w / b.h; ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.translate(x, y); ctx.scale(w / real, 1); ctx.fillStyle = '#5d1710'; ctx.fillRect(0, 0, real, h); ctx.strokeStyle = '#d9a441'; ctx.lineWidth = h * 0.035; ctx.strokeRect(h * 0.07, h * 0.07, real - h * 0.14, h - h * 0.14);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; const put = (t, cx, size, bold) => { ctx.font = `${bold} ${size}px ${FONT}`; ctx.fillStyle = '#1d0603'; ctx.fillText(t, cx + h * 0.015, h * 0.545); ctx.fillStyle = '#f6ecd6'; ctx.fillText(t, cx, h * 0.53); }; put(b.text[0], real * 0.3, h * 0.56, 800); put(b.text[1], real * 0.71, h * 0.4, 700); ctx.restore(); }
function paint(ctx, b, x, y, w, h) {
  if (b.kind === 'gate') return paintGate(ctx, b, x, y, w, h); const yellow = b.kind === 'lamps', real = h * b.w / b.h; ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.translate(x, y); ctx.scale(w / real, 1); x = 0; y = 0; w = real;      // (drawn at the board's own proportions)
  ctx.fillStyle = yellow ? '#f0b41c' : '#0d6b3f'; ctx.fillRect(x, y, w, h); ctx.strokeStyle = yellow ? '#16140c' : '#f3f5f2'; ctx.lineWidth = h * 0.03; ctx.strokeRect(x + h * 0.045, y + h * 0.045, w - h * 0.09, h - h * 0.09);
  const ink = ctx.fillStyle = yellow ? '#16140c' : '#f6f8f5', a = b.arrow, side = a === 'left' || a === 'both' ? -1 : 1, room = a ? w * 0.27 : 0, cx = x + w / 2 - (a ? side * room / 2 : 0), fit = (t, size, bold) => { let s = size; do { ctx.font = `${bold} ${s}px ${FONT}`; s -= 2; } while (ctx.measureText(t).width > w - room - h * 0.3 && s > 12); };
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; if (b.kind === 'tunnel') { fit(b.text.join('   '), h * 0.42, 700); ctx.fillText(b.text.join('   '), cx, y + h * 0.53); } else { fit(b.text[0], h * 0.36, 700); ctx.fillText(b.text[0], cx, y + h * 0.36); fit(b.text[1], h * 0.23, 600); ctx.fillText(b.text[1], cx, y + h * 0.72); }
  if (a) { const ax = x + w / 2 + side * (w / 2 - room / 2 - h * 0.05), ay = y + h / 2, r = h * 0.2; ctx.strokeStyle = ink; ctx.lineWidth = h * 0.085; ctx.lineCap = 'butt'; const arrow = (dx, dy) => { ctx.beginPath(); ctx.moveTo(ax - dx * r, ay - dy * r); ctx.lineTo(ax + dx * r * 0.5, ay + dy * r * 0.5); ctx.stroke(); ctx.beginPath(); ctx.moveTo(ax + dx * r * 1.25, ay + dy * r * 1.25); ctx.lineTo(ax + dx * r * 0.2 - dy * r * 0.85, ay + dy * r * 0.2 + dx * r * 0.85); ctx.lineTo(ax + dx * r * 0.2 + dy * r * 0.85, ay + dy * r * 0.2 - dx * r * 0.85); ctx.closePath(); ctx.fill(); };
    if (a === 'left') arrow(-1, 0); else if (a === 'right') arrow(1, 0); else if (a === 'ahead') arrow(0, -1); else { arrow(-1, 0); arrow(1, 0); } }
  ctx.restore();
}
// half: half-size pictures (Lite)
export function loadRoadBoards(THREE, scene, boards, half = false) {
  if (!boards.length) return null; const kinds = new Map(), key = (b) => [b.kind, ...b.text, b.arrow].join('|'); for (const b of boards) if (!kinds.has(key(b))) kinds.set(key(b), { b, n: kinds.size });
  const C = BOARD.cols, rows = Math.ceil((kinds.size + 1) / C), k = half ? 0.6 : 1, cw = Math.round(BOARD.px[0] * k), ch = Math.round(BOARD.px[1] * k), canvas = document.createElement('canvas'); canvas.width = cw * C; canvas.height = ch * rows; const ctx = canvas.getContext('2d'); ctx.fillStyle = '#6d7174'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (const { b, n } of kinds.values()) paint(ctx, b, (n % C) * cw, Math.floor(n / C) * ch, cw, ch);
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; const pos = [], nrm = [], uv = [], grey = [(kinds.size % C + 0.5) / C, 1 - (Math.floor(kinds.size / C) + 0.5) / rows];
  for (const b of boards) {
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw), n = kinds.get(key(b)).n, u0 = (n % C) / C, v1 = 1 - Math.floor(n / C) / rows, at = (f, r, z) => [b.x + c * f + s * r, z - BASE, -(b.y + s * f - c * r)], face = (P, N, T) => { for (const q of [0, 1, 2, 0, 2, 3]) { pos.push(...P[q]); nrm.push(...N); uv.push(...(T ? T[q] : grey)); } };      // f: out of its face, r: to the right as you stand before it... (left of the way it looks)
    const box = (f0, f1, r0, r1, z0, z1, T) => { const N = [c, 0, -s], X = [-s, 0, -c]; face([at(f1, r1, z0), at(f1, r0, z0), at(f1, r0, z1), at(f1, r1, z1)], N, T); face([at(f0, r0, z0), at(f0, r1, z0), at(f0, r1, z1), at(f0, r0, z1)], N.map((q) => -q)); face([at(f0, r1, z0), at(f1, r1, z0), at(f1, r1, z1), at(f0, r1, z1)], X.map((q) => -q)); face([at(f1, r0, z0), at(f0, r0, z0), at(f0, r0, z1), at(f1, r0, z1)], X); face([at(f1, r1, z1), at(f1, r0, z1), at(f0, r0, z1), at(f0, r1, z1)], [0, 1, 0]); };
    const z0 = b.z + b.up, e = 0.004; box(-0.05, 0.03, -b.w / 2, b.w / 2, z0, z0 + b.h, [[u0 + e, v1 - 1 / rows + e], [u0 + 1 / C - e, v1 - 1 / rows + e], [u0 + 1 / C - e, v1 - e], [u0 + e, v1 - e]]);
    if (b.posts) for (const r of [-0.32, 0.32]) box(-0.17, -0.05, r * b.w - 0.06, r * b.w + 0.06, b.z - 1.4, z0 + b.h * 0.9);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, roughness: 0.55, metalness: 0 })); m.name = 'sign-boards'; m.castShadow = true; m.receiveShadow = true; scene.add(m); return m;
}
