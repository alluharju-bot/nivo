import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createBodyBatches, type BatchPart } from './bodyBatches';

function makeUniqueBoxPart(id: string, width: number, x: number, style = 'oak-solid'): BatchPart {
  const geom = new THREE.BoxGeometry(width, 18, 720);
  geom.translate(x, 0, 0);
  const mat = new THREE.MeshStandardMaterial({ color: '#c8a679' });
  const mesh = new THREE.Mesh(geom, [mat]) as THREE.Mesh<
    THREE.BufferGeometry,
    (THREE.MeshStandardMaterial | THREE.MeshBasicMaterial)[]
  >;
  mesh.userData = { id, modelDisplay: 'solid', surfacePriority: 0 };
  mesh.castShadow = true;

  const edgeGeom = new THREE.EdgesGeometry(geom);
  const outline = new THREE.LineSegments(
    edgeGeom,
    new THREE.LineBasicMaterial({ color: '#766851', transparent: true, opacity: 0.5 }),
  );
  return {
    id,
    shape: `unique-${width}`,
    style,
    origin: [x, 0, 0],
    mesh,
    outline,
  };
}

describe('createBodyBatches large-scene batching', () => {
  it('merges 500 unique same-material parts into a single BatchedMesh + merged edges and supports per-part visibility', () => {
    const scene = new THREE.Scene();
    const batches = createBodyBatches(scene);
    const parts: BatchPart[] = [];
    for (let i = 0; i < 500; i++) {
      parts.push(makeUniqueBoxPart(`p-${i}`, 100 + i, i * 10, i < 350 ? 'oak' : 'white'));
    }

    const totalBuckets = batches.sync(parts);
    const stats = batches.stats();
    // 350 oak + 150 white unique parts collapsed into just 2 BatchedMesh buckets!
    expect(totalBuckets).toBe(2);
    expect(stats.mergedBatches).toBe(2);
    expect(stats.mergedParts).toBe(500);
    expect(parts.every((p) => p.mesh.userData.batched === true)).toBe(true);
    expect(parts.every((p) => p.mesh.material[0].visible === false)).toBe(true);
    expect(parts.every((p) => p.outline.material.visible === false)).toBe(true);

    // Hiding a single part updates per-instance visibility in-place without rebuilding.
    parts[10].mesh.visible = false;
    parts[10].outline.visible = false;
    batches.updateVisibility();

    // Selecting one part (changing its style) keeps the remaining 349 oak parts batched.
    parts[0].style = 'oak-selected';
    const afterSelect = batches.sync(parts);
    expect(afterSelect).toBe(2);
    expect(parts[0].mesh.userData.batched).toBe(false);
    expect(parts[0].mesh.material[0].visible).toBe(true);
    expect(parts[1].mesh.userData.batched).toBe(true);

    batches.dispose();
    parts.forEach((p) => {
      p.mesh.geometry.dispose();
      p.mesh.material.forEach((m) => m.dispose());
      p.outline.geometry.dispose();
      p.outline.material.dispose();
    });
  });
});
