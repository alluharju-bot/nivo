import { Matrix4, Vector3 } from 'three';
import { transformAnimationModel } from './animationProject';
import { isPointDimension } from './project';
import { dimensionBodyIds } from './dimensions';
import { bounds, type Body, type BodyGroup, type Project, type Vec3 } from './project';
import { add, sub, scale, dot, unit } from './geometry';
import { guideVector } from './guides';
import { groupAncestors, bodyLocked } from './groups';

export type MirrorAxis = 'x' | 'y' | 'z';
export const mirrorAxisIndex = (axis: MirrorAxis) => (axis === 'x' ? 0 : axis === 'y' ? 1 : 2);
export const mirrorVector = (vector: Vec3, axis: MirrorAxis): Vec3 => {
  const idx = mirrorAxisIndex(axis);
  return vector.map((n, i) => (i === idx ? -n : n)) as Vec3;
};
export const mirrorPoint = (point: Vec3, pivot: Vec3, axis: MirrorAxis): Vec3 => {
  const idx = mirrorAxisIndex(axis);
  return point.map((n, i) => (i === idx ? 2 * pivot[i] - n : n)) as Vec3;
};
export const mirrorMatrix = (pivot: Vec3, axis: MirrorAxis) => {
  const idx = mirrorAxisIndex(axis);
  const s: Vec3 = [idx === 0 ? -1 : 1, idx === 1 ? -1 : 1, idx === 2 ? -1 : 1];
  return new Matrix4()
    .makeTranslation(...pivot)
    .multiply(new Matrix4().makeScale(...s))
    .multiply(new Matrix4().makeTranslation(-pivot[0], -pivot[1], -pivot[2]));
};

export function applyMirror(
  project: Project,
  results: Body[],
  pivot: Vec3,
  axis: MirrorAxis,
): Project {
  const moved = new Set(results.map((b) => b.id));
  return {
    ...project,
    animation: transformAnimationModel(
      project.animation,
      results.map((b) => b.id),
      mirrorMatrix(pivot, axis),
    ),
    bodies: project.bodies.map((b) => results.find((r) => r.id === b.id) ?? b),
    dimensions: project.dimensions.map((d) =>
      isPointDimension(d) &&
      dimensionBodyIds(d).length > 0 &&
      dimensionBodyIds(d).every((id) => moved.has(id))
        ? {
            ...d,
            offset: mirrorVector(d.offset, axis),
            normal: mirrorVector(d.normal, axis),
            fallback: d.fallback.map((p) => mirrorPoint(p, pivot, axis)) as [Vec3, Vec3],
          }
        : d,
    ),
    guides: project.guides.map((g) => {
      const anchor = 'edge' in g.anchor ? g.anchor.edge.from : g.anchor;
      if (!('bodyId' in anchor) || !moved.has(anchor.bodyId)) return g;
      return {
        ...g,
        direction: mirrorVector(guideVector(g), axis),
        offset: g.offset ? mirrorVector(g.offset, axis) : undefined,
      };
    }),
  };
}

export interface Rotation {
  ids: string[];
  pivot: Vec3;
  axis: Vec3;
  angle: number;
  /** Original (unrotated) point whose direction snaps to the target. */
  grip?: Vec3;
  copy?: boolean;
  picking?: 'point' | 'edge' | 'grip';
}
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export function rotationAngle(value: string) {
  const clean = value.trim().replace(/°$/, '').trim().replace(',', '.');
  if (
    !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(clean) ||
    !Number.isFinite(Number(clean)) ||
    Math.abs(Number(clean)) > 360000
  )
    throw new Error('Anna kiertokulma asteina, esimerkiksi 90 tai −22,5.');
  return Number(clean);
}
export function rotateVector(vector: Vec3, axis: Vec3, angle: number): Vec3 {
  const n = unit(axis),
    radians = (angle * Math.PI) / 180,
    c = Math.cos(radians),
    s = Math.sin(radians);
  return add(add(scale(vector, c), scale(cross(n, vector), s)), scale(n, dot(n, vector) * (1 - c)));
}
export const rotatePoint = (point: Vec3, pivot: Vec3, axis: Vec3, angle: number): Vec3 =>
  add(pivot, rotateVector(sub(point, pivot), axis, angle));
export const bodiesCenter = (bodies: Body[]): Vec3 => {
  const { min, max } = bounds(bodies);
  return scale(add(min, max), 0.5);
};
export const rotationRadius = (bodies: Body[]) => {
  const { min, max } = bounds(bodies);
  // Screen-space sizing supplies the usable minimum; a 40 mm world minimum
  // made the controls enormous beside small precision parts.
  return Math.max(1e-3, Math.hypot(...sub(max, min)) * 0.65);
};
export const bodyVisible = (body: Body, groups: BodyGroup[]) =>
  !body.hidden && !groupAncestors(groups, body.groupId).some((g) => g.hidden);
export function requireMovable(bodies: Body[], groups: BodyGroup[] = []) {
  if (!bodies.length) throw new Error('Valitse ensin kappale.');
  if (bodies.some((b) => bodyLocked(b, groups)))
    throw new Error(
      'Valinnassa on paikalleen kiinnitetty osa. Vapauta se G-näppäimellä tai lukkopainikkeesta.',
    );
}
export function moveToOrigin(
  project: Project,
  ids: string[],
  reference: 'min' | 'center',
): Project {
  const chosen = project.bodies.filter((b) => ids.includes(b.id));
  requireMovable(chosen, project.groups);
  const anchor = reference === 'center' ? bodiesCenter(chosen) : bounds(chosen).min;
  return {
    ...project,
    animation: transformAnimationModel(
      project.animation,
      ids,
      new Matrix4().makeTranslation(...(anchor.map((n) => -n) as Vec3)),
    ),
    bodies: project.bodies.map((b) =>
      ids.includes(b.id) ? { ...b, origin: sub(b.origin, anchor) } : b,
    ),
  };
}
export function applyRotation(project: Project, results: Body[], rotation: Rotation): Project {
  const moved = new Set(results.map((b) => b.id));
  return {
    ...project,
    animation: transformAnimationModel(
      project.animation,
      results.map((b) => b.id),
      new Matrix4()
        .makeTranslation(...rotation.pivot)
        .multiply(
          new Matrix4().makeRotationAxis(
            new Vector3(...rotation.axis).normalize(),
            (rotation.angle * Math.PI) / 180,
          ),
        )
        .multiply(new Matrix4().makeTranslation(...(rotation.pivot.map((n) => -n) as Vec3))),
    ),
    bodies: project.bodies.map((b) => results.find((r) => r.id === b.id) ?? b),
    dimensions: project.dimensions.map((d) =>
      isPointDimension(d) &&
      dimensionBodyIds(d).length > 0 &&
      dimensionBodyIds(d).every((id) => moved.has(id))
        ? {
            ...d,
            offset: rotateVector(d.offset, rotation.axis, rotation.angle),
            normal: rotateVector(d.normal, rotation.axis, rotation.angle),
            fallback: d.fallback.map((p) =>
              rotatePoint(p, rotation.pivot, rotation.axis, rotation.angle),
            ) as [Vec3, Vec3],
          }
        : d,
    ),
    guides: project.guides.map((g) => {
      const anchor = 'edge' in g.anchor ? g.anchor.edge.from : g.anchor;
      if (!('bodyId' in anchor) || !moved.has(anchor.bodyId)) return g;
      return {
        ...g,
        direction: rotateVector(guideVector(g), rotation.axis, rotation.angle),
        offset: g.offset ? rotateVector(g.offset, rotation.axis, rotation.angle) : undefined,
      };
    }),
  };
}
