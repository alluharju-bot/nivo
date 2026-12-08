import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import type { BodyMesh } from './protocol';

// Placements share the index array. Weak keys follow the lifetime of the CAD cache.
const previews = new WeakMap<number[], Uint32Array | null>();
export async function withNavigationIndices(mesh: BodyMesh): Promise<BodyMesh> {
  const count = mesh.triangles.length;
  if (count < 3 * 4000 || !MeshoptSimplifier.supported) return mesh;
  let indices = previews.get(mesh.triangles);
  if (indices === undefined) {
    try {
      await MeshoptSimplifier.ready;
      const targetTriangles = Math.floor((count / 3) * 0.2);
      const [reduced] = MeshoptSimplifier.simplify(
        Uint32Array.from(mesh.triangles),
        Float32Array.from(mesh.vertices),
        3,
        targetTriangles * 3,
        0.002,
        ['LockBorder'],
      );
      indices = reduced.length > 0 && reduced.length < count * 0.8 ? reduced : null;
    } catch {
      // The exact mesh remains usable if the optional WASM preview is unavailable.
      indices = null;
    }
    previews.set(mesh.triangles, indices);
  }
  return indices ? { ...mesh, navigationIndices: indices } : mesh;
}
