import { BufferAttribute, BufferGeometry, Mesh } from 'three';

const proxies = new WeakMap<BufferGeometry, BufferGeometry>();
function navigationProxy(source: BufferGeometry, indices: Uint32Array) {
  let proxy = proxies.get(source);
  if (!proxy) {
    proxy = new BufferGeometry();
    proxy.attributes = { ...source.attributes };
    proxy.setIndex(new BufferAttribute(indices, 1));
    proxy.addGroup(0, indices.length, 0);
    proxy.boundingSphere = source.boundingSphere;
    proxy.boundingBox = source.boundingBox;
    proxies.set(source, proxy);
    const owned = proxy;
    const release = () => {
      // Only the index belongs to the proxy. The original owns the vertex buffers.
      owned.attributes = {};
      owned.dispose();
      proxies.delete(source);
      source.removeEventListener('dispose', release);
    };
    source.addEventListener('dispose', release);
  }
  return proxy;
}

export function createNavigationGeometry(redraw: () => void) {
  let surfaces: { mesh: Mesh; full: BufferGeometry; reduced: BufferGeometry }[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  function finish() {
    clearTimeout(timer);
    timer = undefined;
  }
  return {
    sync(triangleCount: number, meshes: Mesh[]) {
      surfaces = [];
      if (triangleCount < 200_000) return;
      for (const mesh of meshes) {
        const full = mesh.geometry;
        const indices = full.userData.navigationIndices as Uint32Array | undefined;
        // Face paints and selected face ranges refer to exact triangle offsets.
        if (!indices || full.groups.length > 1 || mesh.userData.batched) continue;
        const group = full.groups[0];
        if (
          group &&
          (group.start !== 0 || group.count !== full.index?.count || group.materialIndex !== 0)
        )
          continue;
        surfaces.push({ mesh, full, reduced: navigationProxy(full, indices) });
      }
    },
    cameraChanged() {
      if (!surfaces.length) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        finish();
        redraw();
      }, 180);
    },
    render(draw: () => void) {
      if (timer === undefined || !surfaces.length) return draw();
      // Picking, annotations, captures and exports always see the full geometry.
      for (const { mesh, reduced } of surfaces) mesh.geometry = reduced;
      try {
        draw();
      } finally {
        for (const { mesh, full } of surfaces) mesh.geometry = full;
      }
    },
    finish,
  };
}
