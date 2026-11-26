import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import init from 'replicad-opencascadejs';
import { setOC, measureVolume } from 'replicad';
import { makeBody, freshProject, parseProject, dimensionValue, type Guide } from '../model/project';
import { addOverallDimensions } from '../model/dimensions';
import { mirrorBodies, rotateBodies } from './transforms';
import { createShape, meshBody } from './kernel';
import { resolveAnchor, guidePoints } from '../model/guides';
import {
  applyMirror,
  applyRotation,
  mirrorMatrix,
  mirrorPoint,
  moveToOrigin,
  rotatePoint,
  bodyVisible,
} from '../model/transforms';
import { meshBody as importedMeshBody, transformMesh } from '../exchange/mesh';
import { Vector3 } from 'three';
import { textureFrameMatrix } from '../render/materials';
import { defaultAppearance } from '../model/materials';

beforeAll(
  async () =>
    setOC(
      await init({
        wasmBinary: readFileSync(new URL(import.meta.resolve('replicad-opencascadejs/wasm'))),
      }),
    ),
  30000,
);
describe('rigid transforms and object organization', () => {
  it('keeps overall dimensions bound to the current world bounds after a CAD rotation', () => {
    const a = makeBody(200, 100, 20),
      b = makeBody(200, 100, 20, [300, 0, 0]);
    const p = addOverallDimensions(
      { ...freshProject(), bodies: [a, b] },
      { kind: 'parts', ids: [a.id, b.id] },
      ['x', 'y'],
    );
    const rotation = {
      ids: [a.id, b.id],
      pivot: [0, 0, 0] as [number, number, number],
      axis: [0, 0, 1] as [number, number, number],
      angle: 90,
    };
    const rotated = applyRotation(
      p,
      rotateBodies(p.bodies, rotation.pivot, rotation.axis, rotation.angle),
      rotation,
    );
    expect(rotated.dimensions).toEqual(p.dimensions);
    expect(dimensionValue(rotated, rotated.dimensions[0])).toBeCloseTo(100, 6);
    expect(dimensionValue(rotated, rotated.dimensions[1])).toBeCloseTo(500, 6);
  });
  it('keeps the texture fixed to the same material point through arbitrary and repeated rotations', () => {
    const body = {
      ...makeBody(100, 60, 20, [50, 80, 10]),
      appearance: defaultAppearance('oak'),
    };
    const local = new Vector3(31, 17, 8),
      pivot: [number, number, number] = [12, 8, -9],
      axis: [number, number, number] = [1, 2, 3];
    const world = local.clone().applyMatrix4(textureFrameMatrix(body));
    const first = rotateBodies([body], pivot, axis, 37)[0];
    const expected = new Vector3(...rotatePoint(world.toArray(), pivot, axis, 37));
    expect(local.clone().applyMatrix4(textureFrameMatrix(first)).distanceTo(expected)).toBeLessThan(
      1e-7,
    );
    const second = rotateBodies([first], [0, 0, 0], [0, 1, 0], -63)[0];
    const expectedAgain = new Vector3(
      ...rotatePoint(expected.toArray(), [0, 0, 0], [0, 1, 0], -63),
    );
    expect(
      local.clone().applyMatrix4(textureFrameMatrix(second)).distanceTo(expectedAgain),
    ).toBeLessThan(1e-7);
    expect(second.appearance).toEqual(body.appearance);
    expect(
      parseProject(JSON.stringify({ ...freshProject(), bodies: [second] })).bodies[0].textureFrame,
    ).toEqual(second.textureFrame);
  });
  it('rotates exact geometry about an edge, retaining volume, vertex/guide identities and reverse rotation', () => {
    const body = makeBody(100, 60, 20, [50, 80, 10]);
    const shape = createShape(body),
      mesh = meshBody(body, shape);
    shape.delete();
    const rotation = {
      ids: [body.id],
      pivot: [50, 80, 10] as [number, number, number],
      axis: [0, 0, 1] as [number, number, number],
      angle: 90,
    };
    const rotated = rotateBodies([body], rotation.pivot, rotation.axis, rotation.angle)[0];
    expect(rotated.origin[0]).toBeCloseTo(-10, 6);
    expect(rotated.origin[1]).toBeCloseTo(80, 6);
    expect(rotated.feature.width).toBeCloseTo(60, 6);
    expect(rotated.feature.depth).toBeCloseTo(100, 6);
    for (const vertex of mesh.verticesCAD) {
      const expected = rotatePoint(vertex.point, rotation.pivot, rotation.axis, 90);
      resolveAnchor([rotated], vertex.anchor)!.forEach((n, i) =>
        expect(n).toBeCloseTo(expected[i], 6),
      );
    }
    const edge = mesh.edgesCAD[0];
    const guide: Guide = {
      id: 'attached',
      mode: 'guide',
      anchor: { edge: { from: edge.from, to: edge.to, t: 0.3 } },
      plane: 'XY',
      length: 50,
      angle: 0,
      direction: [1, 0, 0],
      offset: [0, 12, 0],
    };
    const originalPoints = guidePoints([body], guide)!;
    const project = applyRotation(
      { ...freshProject(), bodies: [body], guides: [guide] },
      [rotated],
      rotation,
    );
    guidePoints(project.bodies, project.guides[0])!.forEach((p, i) =>
      p.forEach((n, axis) =>
        expect(n).toBeCloseTo(
          rotatePoint(originalPoints[i], rotation.pivot, rotation.axis, 90)[axis],
          6,
        ),
      ),
    );
    const restored = rotateBodies([rotated], rotation.pivot, rotation.axis, -90)[0];
    restored.origin.forEach((n, i) => expect(n).toBeCloseTo(body.origin[i], 6));
    const result = createShape(restored);
    expect(measureVolume(result.asShape3D())).toBeCloseTo(120000, 5);
    result.delete();
    expect(parseProject(JSON.stringify(project)).bodies[0]).toEqual(rotated);
  });
  it('rotates multiple bodies around a common arbitrary axis and rejects a held member atomically', () => {
    const a = makeBody(20, 30, 40, [100, 20, -50]),
      b = makeBody(20, 30, 40, [300, 70, 20]);
    const rotated = rotateBodies([a, b], [12, 8, 3], [1, 1, 1], -32.5);
    for (const body of rotated) {
      const shape = createShape(body);
      expect(measureVolume(shape.asShape3D())).toBeCloseTo(24000, 5);
      shape.delete();
    }
    expect(() => rotateBodies([a, { ...b, locked: true }], [0, 0, 0], [0, 0, 1], 90)).toThrow(
      /kiinnitetty/,
    );
    expect(a.origin).toEqual([100, 20, -50]);
  });
  it('moves a selection to the origin without changing relative positions and honors locking', () => {
    const a = makeBody(100, 60, 20, [200, 300, 40]),
      b = makeBody(50, 50, 50, [400, 500, 40]);
    const project = { ...freshProject(), bodies: [a, b] };
    const lower = moveToOrigin(project, [a.id, b.id], 'min');
    expect(lower.bodies.map((b) => b.origin)).toEqual([
      [0, 0, 0],
      [200, 200, 0],
    ]);
    const center = moveToOrigin(project, [a.id], 'center');
    expect(center.bodies[0].origin).toEqual([-50, -30, -10]);
    expect(center.bodies[1]).toEqual(b);
    expect(() =>
      moveToOrigin({ ...project, bodies: [{ ...a, locked: true }, b] }, [a.id, b.id], 'min'),
    ).toThrow(/kiinnitetty/);
  });
  it('migrates legacy files and round-trips named groups, held/hidden bodies and subtle axes', () => {
    const legacy = {
      ...freshProject(),
      version: 4,
      bodies: [makeBody()],
      settings: { guideXray: false },
    };
    const migrated = parseProject(JSON.stringify(legacy));
    expect(migrated.version).toBe(9);
    expect(migrated.groups).toEqual([]);
    expect(migrated.settings.axisStyle).toBe('subtle');
    expect(migrated.settings.axisLabels).toBe(false);
    const project = {
      ...migrated,
      groups: [{ id: 'walls', name: 'Seinät', hidden: true }],
      bodies: [{ ...migrated.bodies[0], groupId: 'walls', locked: true }],
    };
    const roundtrip = parseProject(JSON.stringify(project));
    expect(roundtrip).toEqual(project);
    expect(bodyVisible(roundtrip.bodies[0], roundtrip.groups)).toBe(false);
    expect(() => parseProject(JSON.stringify({ ...project, groups: [] }))).toThrow();
  });

  it('mirrors CAD solids, asymmetric B-Reps, and imported meshes across X/Y/Z with outward normals and positive volume', () => {
    // 1. Asymmetric multi-body group mirrored along X across its combined center
    const left = makeBody(100, 60, 20, [0, 0, 0]);
    const right = makeBody(40, 60, 20, [160, 0, 0]);
    const pivot: [number, number, number] = [100, 30, 10];
    const mirroredPair = mirrorBodies([left, right], pivot, 'x');
    expect(mirroredPair[0].origin[0]).toBeCloseTo(100, 6);
    expect(mirroredPair[1].origin[0]).toBeCloseTo(0, 6);
    // Double mirror restores original geometry exactly
    const restoredPair = mirrorBodies(mirroredPair, pivot, 'x');
    expect(restoredPair[0].origin[0]).toBeCloseTo(0, 6);
    expect(restoredPair[1].origin[0]).toBeCloseTo(160, 6);

    // 2. Asymmetric rotated B-Rep mirrored across Y preserves exact volume & outward normals
    const rotated = rotateBodies(
      [makeBody(100, 40, 20, [10, 20, 0])],
      [10, 20, 0],
      [0, 0, 1],
      30,
    )[0];
    const beforeShape = createShape(rotated);
    const beforeMesh = meshBody(rotated, beforeShape);
    beforeShape.delete();
    const mirroredBrep = mirrorBodies([rotated], [50, 50, 10], 'y')[0];
    const afterShape = createShape(mirroredBrep);
    expect(measureVolume(afterShape.asShape3D())).toBeCloseTo(80000, 4);
    const afterMesh = meshBody(mirroredBrep, afterShape);
    afterShape.delete();
    expect(afterMesh.volume).toBeCloseTo(80000, 3);
    for (const v of beforeMesh.verticesCAD) {
      const expected = mirrorPoint(v.point, [50, 50, 10], 'y');
      resolveAnchor([mirroredBrep], v.anchor)!.forEach((n, i) =>
        expect(n).toBeCloseTo(expected[i], 5),
      );
    }

    // 3. Imported triangle mesh preserves positive signed volume (outward winding!) after reflection
    const tetra: ReturnType<typeof makeBody> = {
      ...makeBody(10, 10, 10, [0, 0, 0]),
      feature: {
        type: 'mesh',
        solid: true,
        width: 10,
        depth: 10,
        height: 10,
        vertices: [0, 0, 0, 10, 0, 0, 0, 10, 0, 0, 0, 10],
        // Outward-facing CCW triangles
        triangles: [0, 2, 1, 0, 1, 3, 1, 2, 3, 2, 0, 3],
      },
    };
    const mirroredMeshBody = transformMesh(tetra, mirrorMatrix([5, 5, 5], 'x'));
    const computedMesh = importedMeshBody(mirroredMeshBody);
    // Signed volume check directly on triangles to confirm triangle winding was flipped outward!
    let signedVol = 0;
    const va = new Vector3(),
      vb = new Vector3(),
      vc = new Vector3();
    for (let i = 0; i < computedMesh.triangles.length; i += 3) {
      va.fromArray(computedMesh.vertices, computedMesh.triangles[i] * 3);
      vb.fromArray(computedMesh.vertices, computedMesh.triangles[i + 1] * 3);
      vc.fromArray(computedMesh.vertices, computedMesh.triangles[i + 2] * 3);
      signedVol += va.dot(vb.clone().cross(vc)) / 6;
    }
    expect(signedVol).toBeGreaterThan(160);
    expect(signedVol).toBeCloseTo(1000 / 6, 3);

    // 4. applyMirror updates project bodies & rejects locked bodies
    const proj = applyMirror(
      { ...freshProject(), bodies: [left, right] },
      mirroredPair,
      pivot,
      'x',
    );
    expect(proj.bodies[0].origin[0]).toBeCloseTo(100, 6);
    expect(() => mirrorBodies([{ ...left, locked: true }], pivot, 'x')).toThrow(/kiinnitetty/);
  });
});
