# Layer 4 plan: trees, grass and rocks (research only, nothing built)

Dec 19, 2026. Open Blend Eye layer 4: vegetation and rocks placed by rules. Waits for his yes, and for the
terrain layer (branch claude/track1-terrain) to finish, because every plant sits on that ground.

## 1. The "infinite grass" he saw
No Blender add-on called "Infinite Grass" turned up on GitHub. Two likely matches:
- **Infinigen** (princeton-vl/infinigen, BSD-3, ~7,600 stars): free procedural nature generator that runs on
  Blender. Has grass tufts, tussock grass, ferns, bushes, trees, boulders and rocks, and exports single objects
  to OBJ/FBX with procedural materials baked to textures. Needs its own Python 3.11 + Blender 4.2 setup (we have 5.3).
  Its trees are slow (70-170 s each); grass, bushes and rocks are quick.
- **UnityURP-InfiniteGrass** (MIT, ~470 stars): Unity only, not Blender. Grass made only around the camera,
  thinner with distance, no huge position list. Not usable directly, but its idea is how browser grass should work.
**My pick:** Infinigen for grass tufts, bushes and boulders; Sapling (improved fork, GPL, already proven in Open
Blend Eye) for trees, with Infinigen trees as a second option. The browser grass copies the InfiniteGrass idea.

## 2. What this layer really needs (from racing and open-world games)
1. **Rules, not objects.** Ghost Recon Wildlands places plants by slope, ground type and water flow, removes
   them from roads and rivers, and lets big trees seed medium trees, then bushes. We do the same per zone.
2. **Plants are gameplay.** In rally design, trees set sight lines: dense trees hide a corner (harder), a clear
   corner can be read (easier), clearings are landmarks. Never use trees as invisible walls. So each named corner
   (The Drop, the hairpins) gets a chosen "open" or "hidden" setting.
3. **A clear band by the road** (my proposal): 0-2 m from the edge bare or short dry grass; 2-6 m grass, small
   stones, low bushes, no trees; trees from about 6-8 m. Trunks near the road are solid for the car (new physics case).
4. **Plants of the place, dry winter** (field studies of the mid-hills and Phulchoki): chir pine on dry sunny
   slopes, Schima-Castanopsis broadleaf on lower hill slopes, oak and rhododendron higher up, Nepal alder by
   streams, bamboo clumps near villages, pipal or banyan trees in city squares. Winter grass is tan-green, not
   lush. Rocks: grey angular rock at road cuts, rounded grey boulders and pebbles at the river ford.
5. **Not a jungle, not toy-like:** 3-4 species with about 3 shape variants each, random size and turn, clumps
   with gaps rather than an even spread, a flared trunk base so trees don't float, dry tones from the references.

## 3. How it runs at 60 fps in a laptop browser
- **Trees:** one instanced mesh per species per area (one world-sized mesh breaks culling; splitting gave about
  3x fps in a three.js forest test). About 3 detail levels: common tree under ~10k triangles, halving each step,
  then a flat picture ("imposter") from about 150 m. Only near trees cast shadows.
- **Grass:** never single blades (a 3-million-blade test choked). Clumps of 3 crossed cards, made by the GPU only
  around the car, shrinking to nothing by about 60-80 m; past that the ground texture carries the grass colour.
- **Rocks:** 5-8 shapes, instanced, 2 detail levels. Pebbles mostly in the ground texture, a few real ones near the road.
- **Budget share** (inside the 60 fps target): about 100 draw calls and about 600k triangles on screen for this layer.

## 4. From Blender to the game
Blender makes each species (mesh, 3 detail levels, leaf cards, imposter picture) and exports glTF, compressed.
Placement is computed in Blender from the road line and the terrain bake, saved as a small position file per
chunk; the game draws them instanced. Grass ships only as a clump texture plus a density map, never millions of
blades. This also builds Open Blend Eye gap 1 (Blender to browser), which this layer needs anyway.

## 5. What the eyes check
- Nothing on the road or inside the clear band (exact test, added to the bundle).
- No floating or buried trunks or rocks (compare with terrain height).
- Each named corner is open or hidden as planned (sight-line check from the driving line).
- Repetition: same tree shape side by side, even spacing, same size.
- Density per zone matches the plan; dry palette matches the reference photos (photo eye).
- No visible pop when a tree swaps to its imposter (snapshots at the swap distances).
- Speed: draw calls and triangles at fixed spots along the lap.

## 6. Order (one at a time, each checked before the next)
4a trees (mountain zone first), 4b grass, 4c stones and pebbles. Installing Infinigen is the first step of 4a
and needs his yes.

Sources: github.com/princeton-vl/infinigen and its docs (exporting, individual assets); github.com/Youssef-Afella/UnityURP-InfiniteGrass;
80.lv "Vegetation generation in Ghost Recon Wildlands"; Game Developer "Racing level design: the rally case";
80.lv "Creating large open levels with vegetation"; three.js forum threads on 3M instanced grass and the
procedural instanced forest; cinevva "Open world browser" parts 19 (imposters) and 28 (grass); Microsoft/Simplygon
vegetation LOD article; nepjol.info mid-hills forest types study; BirdLife Phulchoki factsheet.
