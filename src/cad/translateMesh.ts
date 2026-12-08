import type { BodyMesh } from './protocol';
import type { Vec3, VertexAnchor } from '../model/project';

/** Repeated CAD parts share topology. Positions and anchor ownership remain per-part. */
export function translateMesh(mesh: BodyMesh, id: string, delta: Vec3): BodyMesh {
  const atOrigin = delta.every((n) => n === 0);
  if (mesh.id === id && atOrigin) return mesh;
  const point = (p: Vec3) => p.map((n, i) => n + delta[i]) as Vec3;
  const positions = (values: number[]) =>
    atOrigin ? values : values.map((n, i) => n + delta[i % 3]);
  const anchor = (a: VertexAnchor) => ({ ...a, bodyId: id });
  return {
    ...mesh,
    id,
    vertices: positions(mesh.vertices),
    edges: positions(mesh.edges),
    faces: mesh.faces.map((face) => ({
      ...face,
      center: point(face.center),
      cylinder: face.cylinder && { ...face.cylinder, origin: point(face.cylinder.origin) },
    })),
    verticesCAD: mesh.verticesCAD.map((v) => ({ point: point(v.point), anchor: anchor(v.anchor) })),
    midpointsCAD: mesh.midpointsCAD.map(point),
    edgesCAD: mesh.edgesCAD.map((edge) => ({
      ...edge,
      circle: edge.circle ? { ...edge.circle, center: point(edge.circle.center) } : undefined,
      start: point(edge.start),
      end: point(edge.end),
      from: anchor(edge.from),
      to: anchor(edge.to),
    })),
    curveEdges: mesh.curveEdges?.map((edge) => ({
      ...edge,
      circle: edge.circle ? { ...edge.circle, center: point(edge.circle.center) } : undefined,
      start: point(edge.start),
      end: point(edge.end),
      from: anchor(edge.from),
      to: anchor(edge.to),
    })),
    boundaries: mesh.boundaries.map((boundary) => ({
      ...boundary,
      lines: positions(boundary.lines),
    })),
    sourceDetailEdges: mesh.sourceDetailEdges?.map((edge) => ({
      ...edge,
      lines: positions(edge.lines),
    })),
    detailEdges: mesh.detailEdges?.map((edge) => ({ ...edge, lines: positions(edge.lines) })),
  };
}
