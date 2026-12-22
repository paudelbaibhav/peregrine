// What is drawn after what (Dec 22, the optimization round). The picture is the same in any order, because every solid
// thing keeps its depth. The work is not: a pixel that something nearer already covers is skipped before its lighting is
// worked out. three.js sorts solid things by material first (fewer switches), which put the land, the dearest surface in
// the game, before the road and the houses that hide it: in the city it was lit 1.7 times a pixel and seen in 0.1 % of
// the picture. So: what is near and solid first, then what it hides, the land and the cut-out leaves behind it last.
//   measured with the pixel counter (docs/OUTLINE.md section 6)
// See-through things (water, marks, smoke) have their own list, drawn after all of this; the sky and the Himalaya come
// after the solid world by their own numbers (900, 901).
const ORDER = [
  // [what, by name (the whole name of the mesh, or of the group it stands in)], first to last
  [/^tree-(?!rock|grass).*-trunk$/, 2], [/^tree-(?!rock).*-leaves$/, 3], [/^tree-grass-0\.32$/, 4],       // the trees and the grass close by
  [/^tree-rock/, 5], [/^plants-/, 5], [/^tree-(?!rock).*-trunk-mid$/, 6], [/^tree-(?!rock).*-leaves-mid$/, 7],
  [/^tree-(?!rock).*-trunk-low$/, 8], [/^tree-(?!rock).*-leaves-low$/, 9], [/^terrain/, 10], [/^tree-grass-/, 11],
  [/^tree-(?!rock).*-(card|mirror)$/, 12], [/^tree-(?!rock).*-far$/, 13],
  [/^(far-world|rim|far-villages)$/, 14],
];
export function orderOf(name) { for (const [re, n] of ORDER) if (re.test(name)) return n; return 0; }
// once, when everything stands in the scene. Only solid things that have no number of their own.
export function setDrawOrder(scene) {
  let n = 0;
  for (const top of scene.children) top.traverse((o) => {
    if (!o.isMesh || o.renderOrder !== 0 || [].concat(o.material).some((m) => m.transparent)) return;
    const k = orderOf(o.name) || orderOf(top.name); if (k) { o.renderOrder = k; n++; }
  });
  return n;
}
