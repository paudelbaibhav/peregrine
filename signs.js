// Curve warning signboards: one by the road before each turn, and the same picture on the mini map.
// His ask on Dec 20 (call): "add the signboard as well", shown on the round mini map too.
//
// The look follows Nepal's road signs (they use the Indian IRC:67 set): a white triangle with a red border and a
// black symbol, on a post on the LEFT of the road (Nepal drives on the left), a set distance before the bend:
//   bend    a curved arrow        (left or right bend)
//   sharp   a right-angle arrow   (a tight bend, radius about 30 m or less)
//   hairpin a U arrow             (a turn of 135 degrees or more)
//   double  an S arrow            (two bends close together; the first way is the one shown)
// Advance distance: ~45 m in the city (slow streets), ~90 m elsewhere (IRC:67 asks 50 m urban, 90-120 m rural).
//
// The signs stand just outside the wall/rail line, so the car can never touch them: no physics changes, and the
// chase camera already treats everything past the wall as solid.
// Plain data and canvas drawing; Three.js is passed in, so the tests can import this file in Node.

const SIGN = { cityAdvance: 45, advance: 90, minAfterPrev: 15, minBeforeTurn: 12, doubleGap: 90, outside: 0.7 };

// Where each sign goes: [{ turn, kind, dir (+1 left, -1 right), s, i, x, y, h, heading }]
export function computeSigns(track) {
  const P = track.points, n = P.length, L = track.length;
  // each named turn: where it starts and ends, which way, how tight, how far round
  const turns = track.turns.map((t) => {
    let j = t.i, turned = 0, rMin = Infinity;
    while (P[(j + 1) % n].turn === t.name && j - t.i < n) { j++; turned += P[j % n].k * P[j % n].ds; rMin = Math.min(rMin, P[j % n].radius); }
    const end = P[j % n].s;
    return { name: t.name, i: t.i, s: t.s, end, dir: Math.sign(turned), angle: Math.abs(turned) * 180 / Math.PI, rMin };
  });
  const dist = (a, b) => ((b - a) % L + L) % L;          // metres forward from a to b round the loop
  const signs = [], covered = new Set();
  for (let k = 0; k < turns.length; k++) {
    const t = turns[k], prev = turns[(k - 1 + turns.length) % turns.length], next = turns[(k + 1) % turns.length];
    // the second of two close, opposite bends is covered by the first one's S sign
    if (covered.has(k)) continue;
    let kind = t.angle >= 135 ? 'hairpin' : t.rMin <= 32 ? 'sharp' : 'bend';
    // a hairpin keeps its own sign (it matters most); the bend after it gets its own sign too
    if (kind !== 'hairpin' && next.dir === -t.dir && dist(t.end, next.s) < SIGN.doubleGap) { kind = 'double'; covered.add((k + 1) % turns.length); }
    const adv = P[t.i].section === 'city' ? SIGN.cityAdvance : SIGN.advance;
    // not before the last turn has ended, never right on top of this one
    const room = dist(prev.end, t.s);
    const back = Math.max(SIGN.minBeforeTurn, Math.min(adv, room - SIGN.minAfterPrev));
    const s = (t.s - back + L) % L;
    const i = P.findIndex((p, m) => p.s <= s && (m === n - 1 || P[m + 1].s > s));
    const p = P[i];
    const d = p.wall + SIGN.outside;                      // metres LEFT of the centre line, past the wall
    const x = p.x - Math.sin(p.heading) * d, y = p.y + Math.cos(p.heading) * d;
    signs.push({ turn: t.name, kind, dir: t.dir, s, i, x, y, h: p.h - d * Math.tan(p.bank), heading: p.heading });
  }
  return signs;
}

// The sign's picture on a 2D canvas context, centred at (cx, cy), `size` = triangle side in pixels.
export function drawSignArt(ctx, kind, dir, cx, cy, size) {
  const h = size * Math.sqrt(3) / 2, top = cy - h * 0.6, bot = cy + h * 0.4;
  const tri = () => { ctx.beginPath(); ctx.moveTo(cx, top); ctx.lineTo(cx + size / 2, bot); ctx.lineTo(cx - size / 2, bot); ctx.closePath(); };
  ctx.save();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  tri(); ctx.fillStyle = '#fff'; ctx.fill();
  ctx.lineWidth = size * 0.11; ctx.strokeStyle = '#d0202a'; ctx.stroke();
  // the symbol, drawn for a LEFT turn and mirrored for a right one
  ctx.translate(cx, cy + h * 0.08); ctx.scale(dir > 0 ? 1 : -1, 1);
  const u = size * 0.1;                                    // symbol unit
  ctx.strokeStyle = '#111'; ctx.fillStyle = '#111'; ctx.lineWidth = u * 0.9;
  const head = (x, y, ang) => {                            // arrow head at (x, y), pointing along ang
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(ang) * u * 1.3, y + Math.sin(ang) * u * 1.3);
    ctx.lineTo(x + Math.cos(ang + 2.3) * u * 1.1, y + Math.sin(ang + 2.3) * u * 1.1);
    ctx.lineTo(x + Math.cos(ang - 2.3) * u * 1.1, y + Math.sin(ang - 2.3) * u * 1.1);
    ctx.closePath(); ctx.fill();
  };
  ctx.beginPath();
  if (kind === 'bend') {
    ctx.moveTo(u * 0.8, u * 2.4); ctx.lineTo(u * 0.8, u * 0.4); ctx.quadraticCurveTo(u * 0.8, -u * 1.3, -u * 0.6, -u * 1.6);
    ctx.stroke(); head(-u * 0.7, -u * 1.65, Math.PI + 0.25);
  } else if (kind === 'sharp') {
    ctx.moveTo(u * 0.9, u * 2.4); ctx.lineTo(u * 0.9, -u * 1.2); ctx.lineTo(-u * 0.9, -u * 1.2);
    ctx.stroke(); head(-u * 1.1, -u * 1.2, Math.PI);
  } else if (kind === 'hairpin') {
    ctx.moveTo(u * 1.0, u * 2.4); ctx.lineTo(u * 1.0, -u * 0.6); ctx.arc(0, -u * 0.6, u * 1.0, 0, Math.PI, true); ctx.lineTo(-u * 1.0, u * 1.0);
    ctx.stroke(); head(-u * 1.0, u * 1.2, Math.PI / 2);
  } else {                                                 // double: left, then right
    ctx.moveTo(u * 0.4, u * 2.4); ctx.bezierCurveTo(u * 0.4, u * 1.0, -u * 1.2, u * 0.8, -u * 1.0, -u * 0.2);
    ctx.bezierCurveTo(-u * 0.8, -u * 1.0, u * 0.6, -u * 0.8, u * 0.5, -u * 1.7);
    ctx.stroke(); head(u * 0.5, -u * 1.85, -Math.PI / 2);
  }
  ctx.restore();
}

// The signs in the 3D world: a grey post and a triangular board facing the coming car. One canvas texture per
// picture (8 at most), two draw calls per sign; 15 signs on the loop.
export function buildSignMeshes(THREE, signs, base = 0) {
  const group = new THREE.Group(); group.name = 'signs';
  const textures = {};
  const tex = (kind, dir) => {
    const key = kind + dir;
    if (textures[key]) return textures[key];
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d');
    drawSignArt(g, kind, dir, 128, 140, 236);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return (textures[key] = t);
  };
  const postGeo = new THREE.CylinderGeometry(0.04, 0.04, 5.2, 8);
  const postMat = new THREE.MeshStandardMaterial({ color: 0x8a8d90, roughness: 0.6, metalness: 0.6 });
  // the board: the picture's triangle (drawn at side 236 px, centre (128, 140) on 256 px = 1.1 m), grown by its
  // border's outer half, so the board's outline is the red border itself
  const m = 1.1 / 256, side = 236 + 26 * Math.sqrt(3);
  const tri = [[128, 140 - (236 * Math.sqrt(3) / 2) * 0.6 - 13 * 2], [128 + side / 2, 140 + (236 * Math.sqrt(3) / 2) * 0.4 + 13], [128 - side / 2, 140 + (236 * Math.sqrt(3) / 2) * 0.4 + 13]];
  const boardGeo = new THREE.BufferGeometry();
  boardGeo.setAttribute('position', new THREE.Float32BufferAttribute(tri.flatMap(([px, py]) => [(px - 128) * m, (128 - py) * m, 0]), 3));
  boardGeo.setAttribute('uv', new THREE.Float32BufferAttribute(tri.flatMap(([px, py]) => [px / 256, 1 - py / 256]), 2));
  boardGeo.computeVertexNormals();
  const backMat = new THREE.MeshStandardMaterial({ color: 0x9a9da0, roughness: 0.7, metalness: 0.4, side: THREE.BackSide });
  for (const sg of signs) {
    const post = new THREE.Mesh(postGeo, postMat);
    post.position.set(sg.x, sg.h - base - 0.2, -sg.y);       // 2.4 m above the road, 2.8 m into the bank below
    post.castShadow = true; post.receiveShadow = true;
    group.add(post);
    const face = new THREE.Mesh(boardGeo, new THREE.MeshStandardMaterial({ map: tex(sg.kind, sg.dir), roughness: 0.45, alphaTest: 0.5 }));
    // the board faces back down the road, toward the car coming at it (a plane faces +z; turned to (-cos h, 0, sin h))
    face.position.set(sg.x, sg.h - base + 2.35, -sg.y);
    face.rotation.y = sg.heading - Math.PI / 2;
    face.castShadow = true; face.receiveShadow = true;
    face.name = `sign-${sg.turn}`;
    const back = new THREE.Mesh(boardGeo, backMat);
    back.position.copy(face.position); back.rotation.copy(face.rotation); back.castShadow = true;
    group.add(face, back);
  }
  return group;
}
