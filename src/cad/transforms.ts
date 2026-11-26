import { transformRevolution } from './revolution';
import { transformCutProfiles } from './cutProfiles';
import { Quaternion, Vector3 } from 'three';
import { bodySchema, type Body, type Vec3 } from '../model/project';
import { add, sub, unit } from '../model/geometry';
import {
  mirrorAxisIndex,
  mirrorPoint,
  mirrorVector,
  requireMovable,
  rotatePoint,
  type MirrorAxis,
} from '../model/transforms';
import { bodyFromShape, createShape } from './kernel';
import { shapeVertexReferences } from './vertexReferences';
import { rotateMesh } from './rotateMesh';
import type { TransformCache } from './buildCache';
import { transformQuantityBasis } from '../model/quantityBasis';
import { transformSurfaceLevels } from './surfaceLevelTransforms';

/** Rotate the exact BRep, preserving the identity of every attached vertex. */
export function rotateBodies(
  bodies: Body[],
  pivot: Vec3,
  axis: Vec3,
  angle: number,
  cache?: TransformCache,
): Body[] {
  requireMovable(bodies);
  if (
    !Number.isFinite(angle) ||
    Math.abs(angle) > 360000 ||
    ![...pivot, ...axis].every(Number.isFinite) ||
    Math.hypot(...axis) < 1e-9
  )
    throw new Error('Tarkista kiertopiste, akseli ja kulma.');
  if (Math.abs(angle % 360) < 1e-9) return bodies;
  const direction = unit(axis);
  return bodies.map((body) => {
    const shape = cache?.shape(body) ?? createShape(body);
    const rotated = shape.clone().rotate(angle, pivot, direction);
    try {
      const next = bodyFromShape(body, rotated, []);
      const previous = cache?.get(body);
      const references = [
        ...(previous
          ? previous.mesh.verticesCAD.map((v) => ({ key: v.anchor.key, point: v.point }))
          : shapeVertexReferences(body, shape)),
        ...Object.entries(body.vertexRefs ?? {}).map(([key, local]) => ({
          key,
          point: add(body.origin, local),
        })),
      ];
      const result = bodySchema.parse({
        ...next,
        faceMaterials: body.faceMaterials,
        curve: body.curve
          ? {
              ...body.curve,
              points: body.curve.points.map((p) =>
                sub(rotatePoint(add(body.origin, p), pivot, direction, angle), next.origin),
              ),
            }
          : undefined,
        curveSnaps: body.curveSnaps,
        component: body.component
          ? {
              id: body.component.id,
              offset: sub(
                rotatePoint(add(body.origin, body.component.offset), pivot, direction, angle),
                next.origin,
              ),
              rotation: new Quaternion()
                .setFromAxisAngle(new Vector3(...direction), (angle * Math.PI) / 180)
                .multiply(new Quaternion(...body.component.rotation))
                .normalize()
                .toArray(),
            }
          : undefined,
        textureFrame: {
          offset: sub(
            rotatePoint(
              add(body.origin, body.textureFrame?.offset ?? [0, 0, 0]),
              pivot,
              direction,
              angle,
            ),
            next.origin,
          ),
          rotation: new Quaternion()
            .setFromAxisAngle(new Vector3(...direction), (angle * Math.PI) / 180)
            .multiply(new Quaternion(...(body.textureFrame?.rotation ?? [0, 0, 0, 1])))
            .normalize()
            .toArray(),
        },
        edgeTreatment: body.edgeTreatment
          ? {
              ...body.edgeTreatment,
              offset: sub(
                rotatePoint(add(body.origin, body.edgeTreatment.offset), pivot, direction, angle),
                next.origin,
              ),
              rotation: new Quaternion()
                .setFromAxisAngle(new Vector3(...direction), (angle * Math.PI) / 180)
                .multiply(new Quaternion(...body.edgeTreatment.rotation))
                .normalize()
                .toArray(),
            }
          : undefined,
        vertexRefs: Object.fromEntries(
          references.map(({ key, point }) => [
            key,
            sub(rotatePoint(point, pivot, direction, angle), next.origin),
          ]),
        ),
      });
      const q = new Quaternion().setFromAxisAngle(
        new Vector3(...direction),
        (angle * Math.PI) / 180,
      );
      const levels = body.feature.type === 'brep' ? body.feature.surfaceLevels : undefined;
      if (levels)
        transformSurfaceLevels(
          body,
          result,
          (s) => s.rotate(angle, pivot, direction),
          new Vector3(...levels.normal).applyQuaternion(q).toArray() as Vec3,
        );
      transformRevolution(
        body,
        result,
        (s) => s.rotate(angle, pivot, direction),
        (p) => rotatePoint(p, pivot, direction, angle),
        (v) => new Vector3(...v).applyQuaternion(q).toArray() as Vec3,
      );
      transformCutProfiles(body, result, (s) => s.rotate(angle, pivot, direction));
      result.quantityBasis = transformQuantityBasis(
        body,
        result,
        (v) => new Vector3(...v).applyQuaternion(q).toArray() as Vec3,
      );
      // Drawing stations use arc-length coordinates. Read their serialized
      // geometry on commit so station keys are identical after a fresh load.
      if (!previous?.mesh.curveStations)
        cache?.prepare(
          result,
          rotated,
          previous ? rotateMesh(previous.mesh, result, pivot, direction, angle) : undefined,
        );
      return result;
    } finally {
      rotated.delete();
      shape.delete();
    }
  });
}

const mirrorPlanes = { x: 'YZ', y: 'XZ', z: 'XY' } as const;

/** Mirror exact BRep geometry across the axis plane passing through pivot,
 * preserving outward face orientation, volume, face materials, and vertex anchors. */
export function mirrorBodies(
  bodies: Body[],
  pivot: Vec3,
  axis: MirrorAxis,
  cache?: TransformCache,
): Body[] {
  requireMovable(bodies);
  if (!pivot.every(Number.isFinite) || !['x', 'y', 'z'].includes(axis))
    throw new Error('Tarkista peilauspiste ja akseli.');
  const plane = mirrorPlanes[axis];
  const idx = mirrorAxisIndex(axis);
  return bodies.map((body) => {
    if (
      body.feature.type === 'rectangle-extrusion' &&
      !body.faceMaterials &&
      !body.edgeTreatment &&
      !body.curve
    ) {
      const size: Vec3 = [body.feature.width, body.feature.depth, body.feature.height];
      const nextOrigin = [...body.origin] as Vec3;
      nextOrigin[idx] = 2 * pivot[idx] - (body.origin[idx] + size[idx]);
      const local = (p: Vec3) => sub(mirrorPoint(add(body.origin, p), pivot, axis), nextOrigin);
      const result = bodySchema.parse({
        ...body,
        origin: nextOrigin,
        component: body.component
          ? { ...body.component, offset: local(body.component.offset) }
          : undefined,
        textureFrame: {
          rotation: body.textureFrame?.rotation ?? [0, 0, 0, 1],
          offset: local(body.textureFrame?.offset ?? [0, 0, 0]),
        },
        vertexRefs: body.vertexRefs
          ? Object.fromEntries(Object.entries(body.vertexRefs).map(([key, p]) => [key, local(p)]))
          : undefined,
      });
      result.quantityBasis = transformQuantityBasis(body, result, (v) => mirrorVector(v, axis));
      return result;
    }

    const shape = cache?.shape(body) ?? createShape(body);
    const mirrored = shape.clone().mirror(plane, pivot);
    try {
      const next = bodyFromShape(body, mirrored, []);
      const previous = cache?.get(body);
      const references = [
        ...(previous
          ? previous.mesh.verticesCAD.map((v) => ({ key: v.anchor.key, point: v.point }))
          : shapeVertexReferences(body, shape)),
        ...Object.entries(body.vertexRefs ?? {}).map(([key, local]) => ({
          key,
          point: add(body.origin, local),
        })),
      ];
      const local = (point: Vec3) => sub(mirrorPoint(point, pivot, axis), next.origin);
      const result = bodySchema.parse({
        ...next,
        faceMaterials: body.faceMaterials,
        curve: body.curve
          ? {
              ...body.curve,
              points: body.curve.points.map((p) => local(add(body.origin, p))),
            }
          : undefined,
        curveSnaps: body.curveSnaps,
        component: body.component
          ? {
              ...body.component,
              offset: local(add(body.origin, body.component.offset)),
            }
          : undefined,
        textureFrame: {
          rotation: body.textureFrame?.rotation ?? [0, 0, 0, 1],
          offset: local(add(body.origin, body.textureFrame?.offset ?? [0, 0, 0])),
        },
        vertexRefs: Object.fromEntries(references.map(({ key, point }) => [key, local(point)])),
      });
      const levels = body.feature.type === 'brep' ? body.feature.surfaceLevels : undefined;
      if (levels)
        transformSurfaceLevels(
          body,
          result,
          (s) => s.mirror(plane, pivot),
          mirrorVector(levels.normal, axis),
        );
      transformRevolution(
        body,
        result,
        (s) => s.mirror(plane, pivot),
        (p) => mirrorPoint(p, pivot, axis),
        (v) => mirrorVector(v, axis),
      );
      transformCutProfiles(body, result, (s) => s.mirror(plane, pivot));
      result.quantityBasis = transformQuantityBasis(body, result, (v) => mirrorVector(v, axis));
      if (!previous?.mesh.curveStations) cache?.prepare(result, mirrored);
      return result;
    } finally {
      mirrored.delete();
      shape.delete();
    }
  });
}
