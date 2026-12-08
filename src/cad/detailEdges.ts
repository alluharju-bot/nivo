import { shapeEdges, shapeFaces } from './topology';
import { getOC, type AnyShape, type Edge } from 'replicad';
import { isPlanarFace } from './planarity';
import { dot } from '../model/geometry';
import type { Vec3 } from '../model/project';

/** A closed sketch wire is one selectable rim only if it is smooth at every join. */
function isSmoothRim(edges: Edge[]) {
  if (edges.length < 2) return false;
  const kinds = edges.map((e) => e.geomType);
  if (
    !kinds.some((k) => k === 'CIRCLE' || k === 'ELLIPSE') ||
    !kinds.every((k) => k === 'LINE' || k === 'CIRCLE' || k === 'ELLIPSE')
  )
    return false;
  const joins = new Map<string, Vec3[]>();
  for (const edge of edges) {
    if (getOC().BRep_Tool.Degenerated(edge.wrapped)) return false;
    for (const end of [0, 1]) {
      const point = edge.pointAt(end),
        tangent = edge.tangentAt(end);
      try {
        const key = point
          .toTuple()
          .map((n) => Math.round(n * 1e5))
          .join(',');
        const directions = joins.get(key) ?? [];
        const [x, y, z] = tangent.toTuple();
        directions.push(end ? [-x, -y, -z] : [x, y, z]);
        joins.set(key, directions);
      } finally {
        point.delete();
        tangent.delete();
      }
    }
  }
  return [...joins.values()].every(
    (pair) => pair.length === 2 && dot(pair[0], pair[1]) < -1 + 1e-7,
  );
}

/** Keep real creases, excluding a cylinder's seam and smooth surface junctions.
 * Indices always refer to the original CAD edge array, including after serialization.
 */
export function detailEdgeIndices(
  shape: AnyShape,
  edges: Edge[],
  rims?: Map<number, number>,
): Set<number> {
  const oc = getOC();
  const byHash = new Map<number, { edge: Edge; index: number; owners: number[] }[]>();
  for (const [index, edge] of edges.entries()) {
    const hash = edge.hashCode;
    const entry = { edge, index, owners: [] as number[] };
    const bucket = byHash.get(hash);
    if (bucket) bucket.push(entry);
    else byHash.set(hash, [entry]);
  }
  const faces = shapeFaces(shape);
  const loops: number[][] = [];
  const entryFor = (edge: Edge) => byHash.get(edge.hashCode)?.find((e) => e.edge.isSame(edge));
  try {
    for (const [index, face] of faces.entries()) {
      const boundary = shapeEdges(face);
      try {
        for (const edge of boundary) {
          const entry = entryFor(edge);
          if (entry && !entry.owners.includes(index)) entry.owners.push(index);
        }
        if (
          rims &&
          boundary.length > 1 &&
          boundary.some((e) => e.geomType === 'CIRCLE' || e.geomType === 'ELLIPSE') &&
          isPlanarFace(face)
        ) {
          const wires = face.wires;
          try {
            for (const wire of wires) {
              const parts = shapeEdges(wire);
              try {
                if (isSmoothRim(parts)) loops.push(parts.map((edge) => entryFor(edge)!.index));
              } finally {
                parts.forEach((e) => e.delete());
              }
            }
          } finally {
            wires.forEach((w) => w.delete());
          }
        }
      } finally {
        boundary.forEach((edge) => edge.delete());
      }
    }
    const chosen = new Set<number>();
    for (const bucket of byHash.values())
      for (const { edge, index, owners } of bucket) {
        if (owners.length !== 2 || oc.BRep_Tool.Degenerated(edge.wrapped)) continue;
        const [a, b] = owners.map((i) => faces[i]);
        try {
          if (
            oc.BRepLib.ContinuityOfFaces(edge.wrapped, a.wrapped, b.wrapped, 1e-6) !==
            oc.GeomAbs_Shape.GeomAbs_C0
          )
            continue;
        } catch {
          // If continuity cannot be established, let the exact fillet kernel decide.
        }
        chosen.add(index);
      }
    for (const loop of loops) {
      if (loop.every((i) => chosen.has(i))) {
        for (const i of loop) rims?.set(i, loop[0]);
      }
    }
    return chosen;
  } finally {
    faces.forEach((face) => face.delete());
  }
}
