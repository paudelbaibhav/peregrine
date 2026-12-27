// The place behind the bench without anybody in it: backgrounds for the shots drawn in Blender (blender/bench.py). t 0: over the field behind the bench; 1: over the road in front of it
import { shots } from '../kit.mjs';
const A = 'Khet lane', A0 = 426;
export default async function (S) {
  const X = (f, l, h) => { const q = S.on(A, A0 + f, l); return [q.x, q.y, q.z + h]; };
  const film = shots([[0, () => ({ p: X(5.0, -5.2, 1.0), at: X(4.4, -16, 1.25), fov: 44 })], [1, () => ({ p: X(5.0, -8.2, 1.45), at: X(5.6, 6, 1.0), fov: 44 })]], 2);
  return { ...film, said: null, quiet: () => true, at: () => { S.drive(S.on('today', 1000, 0), 0); S.showCar(false); } };
}
