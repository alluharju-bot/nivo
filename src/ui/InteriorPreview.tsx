import { useEffect, useMemo, useRef } from 'react';
import { BoxGeometry } from 'three';
import { Maximize } from 'lucide-react';
import { bounds, type Body, type Project } from '../model/project';
import type { BodyMesh } from '../cad/protocol';
import { meshBody } from '../exchange/mesh';
import { createRenderScene, renderDefaults } from '../render/scene';
function previewMeshes(bodies: Body[]): BodyMesh[] {
  return bodies.map((body) => {
    const f = body.feature;
    if (f.type === 'mesh') return meshBody(body);
    const geometry = new BoxGeometry(f.width, f.depth, f.height);
    geometry.translate(
      ...(body.origin.map((v, i) => v + [f.width, f.depth, f.height][i] / 2) as [
        number,
        number,
        number,
      ]),
    );
    const mesh: BodyMesh = {
      id: body.id,
      vertices: Array.from(geometry.attributes.position.array),
      normals: Array.from(geometry.attributes.normal.array),
      triangles: Array.from(geometry.index!.array),
      volume: f.width * f.depth * f.height,
      edges: [],
      faces: [],
      verticesCAD: [],
      midpointsCAD: [],
      edgesCAD: [],
      boundaries: [],
    };
    geometry.dispose();
    return mesh;
  });
}

export function InteriorPreview({
  bodies,
  assets,
}: {
  bodies: Body[];
  assets?: Project['assets'];
}) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<ReturnType<typeof createRenderScene>>(undefined);
  const meshes = useMemo(() => previewMeshes(bodies), [bodies]);
  const boundsKey = JSON.stringify(bounds(bodies));
  const latest = useRef({
    bodies,
    assets,
    meshes,
    settings: renderDefaults,
    onPick: () => {},
    onTexture: () => {},
  });
  latest.current = { ...latest.current, bodies, meshes, assets };

  useEffect(() => {
    try {
      api.current = createRenderScene(host.current!, () => latest.current);
      api.current.sync();
    } catch {}
    return () => {
      api.current?.dispose();
      api.current = undefined;
    };
  }, []);
  useEffect(() => {
    api.current?.sync();
  }, [meshes, assets]);
  useEffect(() => {
    api.current?.fit();
  }, [boundsKey]);

  return (
    <div className="cabinet-preview">
      <div ref={host} className="cabinet-canvas" />
      <button type="button" className="button outlined" onClick={() => api.current?.fit()}>
        <Maximize size={16} /> Sovita näkymään
      </button>
    </div>
  );
}
