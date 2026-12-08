import * as THREE from 'three';

export type ModelMaterial = THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;

export interface BatchPart {
  id: string;
  shape: string;
  style: string;
  origin: [number, number, number];
  mesh: THREE.Mesh<THREE.BufferGeometry, ModelMaterial[]>;
  outline: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
}
interface SharedGeometry {
  surface: THREE.BufferGeometry;
  edges: THREE.BufferAttribute;
}
interface InstanceBatch {
  parts: BatchPart[];
  surface: THREE.InstancedMesh;
  edges: THREE.LineSegments<THREE.InstancedBufferGeometry, THREE.LineBasicMaterial>;
  offsets: THREE.InstancedBufferAttribute;
  visibility: boolean[];
  capacity: number;
}
interface MergedBatch {
  signature: string;
  parts: BatchPart[];
  instanceIds: number[];
  surface: THREE.BatchedMesh;
  edges?: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  edgeBase?: Float32Array;
  edgeRanges: { start: number; count: number }[];
  visibility: boolean[];
  edgeVisibility: boolean[];
}

const IDENTITY_MATRIX = new THREE.Matrix4();

function canBatchUnique(part: BatchPart): boolean {
  const geom = part.mesh.geometry;
  // Keep a dense unique surface independently cullable and switchable during navigation.
  if (geom.userData.navigationIndices) return false;
  const pos = geom.getAttribute('position');
  const norm = geom.getAttribute('normal');
  const uv = geom.getAttribute('uv');
  const idx = geom.getIndex();
  return Boolean(pos && pos.count > 0 && norm && uv && idx && idx.count > 0);
}

function buildMergedBatch(list: BatchPart[], signature: string): MergedBatch {
  const first = list[0];
  let totalVertices = 0;
  let totalIndices = 0;
  let totalEdgeFloats = 0;
  for (const part of list) {
    totalVertices += part.mesh.geometry.getAttribute('position').count;
    totalIndices += part.mesh.geometry.getIndex()!.count;
    const edgePos = part.outline.geometry.getAttribute('position');
    if (edgePos) totalEdgeFloats += edgePos.count * 3;
  }

  const surfaceMat = first.mesh.material[0].clone();
  surfaceMat.visible = true;
  const surface = new THREE.BatchedMesh(
    list.length,
    Math.max(3, totalVertices),
    Math.max(3, totalIndices),
    surfaceMat,
  );
  surface.perObjectFrustumCulled = true;
  surface.sortObjects = Boolean(surfaceMat.transparent);
  surface.visible = first.mesh.userData.modelDisplay !== 'wireframe';
  surface.castShadow = first.mesh.castShadow;

  const instanceIds: number[] = [];
  for (const part of list) {
    const geomId = surface.addGeometry(part.mesh.geometry);
    const instId = surface.addInstance(geomId);
    surface.setMatrixAt(instId, IDENTITY_MATRIX);
    surface.setVisibleAt(instId, part.mesh.visible);
    instanceIds.push(instId);
  }
  surface.computeBoundingBox();
  surface.computeBoundingSphere();

  let edges: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial> | undefined;
  let edgeBase: Float32Array | undefined;
  const edgeRanges: { start: number; count: number }[] = [];
  if (totalEdgeFloats > 0) {
    edgeBase = new Float32Array(totalEdgeFloats);
    const edgeLive = new Float32Array(totalEdgeFloats);
    let offset = 0;
    for (const part of list) {
      const attr = part.outline.geometry.getAttribute('position');
      const count = attr ? attr.count * 3 : 0;
      edgeRanges.push({ start: offset, count });
      if (attr && count > 0) {
        const src = attr.array as ArrayLike<number>;
        for (let i = 0; i < count; i++) edgeBase[offset + i] = src[i];
        if (part.outline.visible) {
          edgeLive.set(edgeBase.subarray(offset, offset + count), offset);
        }
        offset += count;
      }
    }
    const edgeGeom = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(edgeLive, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    edgeGeom.setAttribute('position', posAttr);
    const edgeMat = first.outline.material.clone();
    edgeMat.visible = true;
    edges = new THREE.LineSegments(edgeGeom, edgeMat);
    edges.frustumCulled = false;
  } else {
    for (let i = 0; i < list.length; i++) edgeRanges.push({ start: 0, count: 0 });
  }

  return {
    signature,
    parts: list,
    instanceIds,
    surface,
    edges,
    edgeBase,
    edgeRanges,
    visibility: list.map((p) => p.mesh.visible),
    edgeVisibility: list.map((p) => p.outline.visible),
  };
}

/** Render repeated parts via InstancedMesh AND unique same-material parts via
 * Three.js BatchedMesh + merged LineSegments; individual meshes remain exact picking proxies. */
export function createBodyBatches(scene: THREE.Object3D, allowTransparent = false) {
  const group = new THREE.Group();
  scene.add(group);
  const shapes = new Map<string, SharedGeometry>();
  let batches = new Map<string, InstanceBatch>();
  let mergedBatches = new Map<string, MergedBatch>();
  let previous: BatchPart[] = [];
  const matrix = new THREE.Matrix4();

  const releaseInstance = (batch: InstanceBatch) => {
    group.remove(batch.surface, batch.edges);
    batch.surface.dispose();
    (batch.surface.material as THREE.Material).dispose();
    batch.edges.geometry.dispose();
    batch.edges.material.dispose();
  };

  const releaseMerged = (batch: MergedBatch) => {
    group.remove(batch.surface);
    batch.surface.dispose();
    (batch.surface.material as THREE.Material).dispose();
    if (batch.edges) {
      group.remove(batch.edges);
      batch.edges.geometry.dispose();
      batch.edges.material.dispose();
    }
  };

  const updateVisibility = () => {
    for (const batch of batches.values()) {
      let changed = false;
      batch.parts.forEach((part, index) => {
        const visible = part.mesh.visible;
        if (visible === batch.visibility[index]) return;
        batch.visibility[index] = visible;
        matrix.makeScale(visible ? 1 : 0, visible ? 1 : 0, visible ? 1 : 0);
        matrix.setPosition(...part.origin);
        batch.surface.setMatrixAt(index, matrix);
        batch.offsets.setXYZW(index, ...part.origin, part.outline.visible ? 1 : 0);
        changed = true;
      });
      if (changed) {
        batch.surface.instanceMatrix.needsUpdate = true;
        batch.offsets.needsUpdate = true;
      }
    }

    for (const batch of mergedBatches.values()) {
      let edgeDirty = false;
      const edgeAttr = batch.edges?.geometry.getAttribute('position') as
        THREE.BufferAttribute | undefined;
      const edgeArray = edgeAttr?.array as Float32Array | undefined;
      for (let i = 0; i < batch.parts.length; i++) {
        const part = batch.parts[i];
        const meshVis = part.mesh.visible;
        if (meshVis !== batch.visibility[i]) {
          batch.visibility[i] = meshVis;
          batch.surface.setVisibleAt(batch.instanceIds[i], meshVis);
        }
        const edgeVis = part.outline.visible;
        if (edgeVis !== batch.edgeVisibility[i] && edgeArray && batch.edgeBase) {
          batch.edgeVisibility[i] = edgeVis;
          const { start, count } = batch.edgeRanges[i];
          if (count > 0) {
            if (edgeVis) edgeArray.set(batch.edgeBase.subarray(start, start + count), start);
            else edgeArray.fill(0, start, start + count);
            edgeDirty = true;
          }
        }
      }
      if (edgeDirty && edgeAttr) edgeAttr.needsUpdate = true;
    }
  };

  return {
    group,
    updateVisibility,
    refreshColors() {
      for (const batch of batches.values()) {
        const material = batch.surface.material as ModelMaterial;
        material.color.copy(batch.parts[0].mesh.material[0].color);
      }
      for (const batch of mergedBatches.values()) {
        const material = batch.surface.material as ModelMaterial;
        material.color.copy(batch.parts[0].mesh.material[0].color);
      }
    },
    sync(parts: BatchPart[]) {
      for (const part of previous) {
        part.mesh.material.forEach((material) => {
          material.visible = part.mesh.userData.modelDisplay !== 'wireframe';
        });
        part.outline.material.visible = true;
        part.mesh.userData.batched = false;
      }
      previous = parts;
      const candidates = new Map<string, BatchPart[]>();
      for (const part of parts) {
        const material = part.mesh.material[0];
        if (
          // Coplanar sketches retain their individual creation order, including
          // after selection changes. Solid parts continue to share draw calls.
          part.mesh.userData.surfacePriority ||
          part.mesh.material.length !== 1 ||
          (material.transparent && !allowTransparent) ||
          part.outline.material instanceof THREE.LineDashedMaterial
        )
          continue;
        const key = part.shape + '|' + part.style;
        const list = candidates.get(key) ?? [];
        list.push(part);
        candidates.set(key, list);
      }

      // 1. Exact duplicate shapes -> InstancedMesh (minimum GPU memory)
      const next = new Map<string, InstanceBatch>();
      const usedShapes = new Set<string>();
      const uniqueByStyle = new Map<string, BatchPart[]>();
      for (const [key, list] of candidates) {
        if (list.length < 2) {
          const single = list[0];
          if (canBatchUnique(single)) {
            const bucket = uniqueByStyle.get(single.style) ?? [];
            bucket.push(single);
            uniqueByStyle.set(single.style, bucket);
          }
          continue;
        }
        const first = list[0];
        usedShapes.add(first.shape);
        let shape = shapes.get(first.shape);
        if (!shape) {
          const surface = first.mesh.geometry.clone();
          surface.translate(...(first.origin.map((n) => -n) as [number, number, number]));
          const localEdges = first.outline.geometry.clone();
          localEdges.translate(...(first.origin.map((n) => -n) as [number, number, number]));
          shape = { surface, edges: localEdges.getAttribute('position') as THREE.BufferAttribute };
          localEdges.dispose();
          shapes.set(first.shape, shape);
        }
        let batch = batches.get(key);
        if (batch && batch.capacity < list.length) {
          releaseInstance(batch);
          batch = undefined;
        }
        if (!batch) {
          const capacity = Math.pow(2, Math.ceil(Math.log2(list.length)));
          const surface = new THREE.InstancedMesh(
            shape.surface,
            first.mesh.material[0].clone(),
            capacity,
          );
          surface.frustumCulled = false;
          const offsets = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
          offsets.setUsage(THREE.DynamicDrawUsage);
          const geometry = new THREE.InstancedBufferGeometry();
          geometry.setAttribute('position', new THREE.BufferAttribute(shape.edges.array, 3));
          geometry.setAttribute('instanceOffset', offsets);
          const material = first.outline.material.clone();
          material.onBeforeCompile = (shader) => {
            shader.vertexShader = 'attribute vec4 instanceOffset;\n' + shader.vertexShader;
            shader.vertexShader = shader.vertexShader.replace(
              '#include <begin_vertex>',
              'vec3 transformed = vec3(position) + instanceOffset.xyz;',
            );
            shader.vertexShader = shader.vertexShader.replace(
              '#include <project_vertex>',
              '#include <project_vertex>\nif (instanceOffset.w < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);',
            );
          };
          material.customProgramCacheKey = () => 'nivo-instance-edges-v1';
          const edges = new THREE.LineSegments(geometry, material);
          edges.frustumCulled = false;
          batch = { parts: list, surface, edges, offsets, visibility: [], capacity };
          group.add(surface, edges);
        }
        // Source material may have changed while the visual signature stayed the same.
        (batch.surface.material as THREE.Material).copy(first.mesh.material[0]);
        (batch.surface.material as THREE.Material).visible = true;
        batch.surface.visible = first.mesh.userData.modelDisplay !== 'wireframe';
        batch.surface.castShadow = first.mesh.castShadow;
        batch.surface.count = list.length;
        batch.edges.geometry.instanceCount = list.length;
        batch.parts = list;
        batch.visibility = [];
        for (const part of list) {
          part.mesh.material[0].visible = false;
          part.outline.material.visible = false;
          part.mesh.userData.batched = true;
        }
        next.set(key, batch);
      }
      for (const [key, batch] of batches) if (!next.has(key)) releaseInstance(batch);
      batches = next;
      for (const [key, shape] of shapes)
        if (!usedShapes.has(key)) {
          shape.surface.dispose();
          shapes.delete(key);
        }

      // 2. Unique same-material parts -> BatchedMesh + merged LineSegments (cuts thousands of draw calls to dozens)
      const nextMerged = new Map<string, MergedBatch>();
      for (const [styleKey, list] of uniqueByStyle) {
        if (list.length < 2) continue;
        // Include geometry UUIDs so any edited part triggers a clean bucket rebuild while unchanged buckets stay cached.
        const signature = list.map((p) => `${p.id}:${p.mesh.geometry.uuid}`).join(',');
        let merged = mergedBatches.get(styleKey);
        if (merged && merged.signature === signature) {
          merged.parts = list;
          (merged.surface.material as THREE.Material).copy(list[0].mesh.material[0]);
          (merged.surface.material as THREE.Material).visible = true;
          merged.surface.visible = list[0].mesh.userData.modelDisplay !== 'wireframe';
          merged.surface.castShadow = list[0].mesh.castShadow;
          if (merged.edges) {
            merged.edges.material.copy(list[0].outline.material);
            merged.edges.material.visible = true;
          }
        } else {
          if (merged) releaseMerged(merged);
          merged = buildMergedBatch(list, signature);
          group.add(merged.surface);
          if (merged.edges) group.add(merged.edges);
        }
        for (const part of list) {
          part.mesh.material[0].visible = false;
          part.outline.material.visible = false;
          part.mesh.userData.batched = true;
        }
        nextMerged.set(styleKey, merged);
      }
      for (const [key, batch] of mergedBatches) if (!nextMerged.has(key)) releaseMerged(batch);
      mergedBatches = nextMerged;

      updateVisibility();
      return batches.size + mergedBatches.size;
    },
    stats() {
      let instancedParts = 0;
      for (const b of batches.values()) instancedParts += b.parts.length;
      let mergedParts = 0;
      for (const b of mergedBatches.values()) mergedParts += b.parts.length;
      return {
        instanceBatches: batches.size,
        mergedBatches: mergedBatches.size,
        instancedParts,
        mergedParts,
      };
    },
    dispose() {
      batches.forEach(releaseInstance);
      mergedBatches.forEach(releaseMerged);
      shapes.forEach((shape) => shape.surface.dispose());
      batches.clear();
      mergedBatches.clear();
      shapes.clear();
      previous = [];
      scene.remove(group);
    },
  };
}
