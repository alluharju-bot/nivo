import { beforeAll, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import init from 'replicad-opencascadejs';
import { setOC, draw, measureArea, type Sketch } from 'replicad';
import { makeBody, makeProfileBody } from '../model/project';
import { sketchFrame } from '../model/sketch';
import { createShape, bodyFromShape, meshBody, shapeIsValid } from './kernel';
import { detailEdges } from './details';
import { booleanBodies } from './operations';

beforeAll(
  async () =>
    setOC(
      await init({
        wasmBinary: readFileSync(new URL(import.meta.resolve('replicad-opencascadejs/wasm'))),
      }),
    ),
  30000,
);
function capsule() {
  const sketch = draw([-10, -25])
    .lineTo([-10, 25])
    .threePointsArcTo([10, 25], [0, 35])
    .lineTo([10, -25])
    .threePointsArcTo([-10, -25], [0, -35])
    .close()
    .sketchOnPlane('XY') as Sketch;
  const shape = sketch.extrude(20);
  try {
    return bodyFromShape(makeBody(), shape, []);
  } finally {
    shape.delete();
  }
}
const bodies = {
  cylinder: () => makeProfileBody({ kind: 'circle', radius: 40 }, sketchFrame([0, 0, 0]), 20),
  ellipse: () =>
    makeProfileBody({ kind: 'ellipse', radiusX: 40, radiusY: 20 }, sketchFrame([0, 0, 0]), 20),
  capsule,
  capsuleHole: () => booleanBodies([makeBody(100, 100, 20, [-50, -50, 0])], [capsule()], 'cut')[0],
  curvedWallOpening: () => {
    const outer = makeProfileBody({ kind: 'circle', radius: 40 }, sketchFrame([0, 0, 0]), 100);
    const inner = makeProfileBody({ kind: 'circle', radius: 35 }, sketchFrame([0, 0, -1]), 102);
    const tube = booleanBodies([outer], [inner], 'cut')[0];
    const sketch = draw([-5, -15])
      .lineTo([-5, 15])
      .threePointsArcTo([5, 15], [0, 20])
      .lineTo([5, -15])
      .threePointsArcTo([-5, -15], [0, -20])
      .close()
      .sketchOnPlane('XZ') as Sketch;
    const shape = sketch.extrude(100).translate([0, 50, 50]);
    try {
      return booleanBodies([tube], [bodyFromShape(makeBody(), shape, [])], 'cut')[0];
    } finally {
      shape.delete();
    }
  },
};
for (const [name, create] of Object.entries(bodies)) {
  it.each(['fillet', 'chamfer'] as const)(
    `${name}: all eligible curved and straight edges accept %s`,
    (operation) => {
      const body = create();
      const shape = createShape(body);
      const mesh = meshBody(body, shape);
      shape.delete();
      const result = detailEdges(
        body,
        mesh.detailEdges!.map((e) => e.index),
        operation,
        1,
      );
      expect(result.mesh.volume).toBeGreaterThan(0);
      expect(result.mesh.volume).not.toBeCloseTo(mesh.volume, 3);
      const restored = createShape(result.body);
      try {
        expect(shapeIsValid(restored)).toBe(true);
      } finally {
        restored.delete();
      }
    },
  );
}

it.each([20, -20])(
  'chamfers the whole underside of a tilted ellipse extruded %i mm',
  (distance) => {
    const frame = sketchFrame([120, 45, 70], [0, 0.6, 0.8]);
    const body = makeProfileBody({ kind: 'ellipse', radiusX: 24, radiusY: 52 }, frame, distance);
    const shape = createShape(body);
    try {
      const mesh = meshBody(body, shape);
      const edges = mesh.detailEdges!;
      const level = (e: (typeof edges)[number]) => e.lines[1] * 0.6 + e.lines[2] * 0.8;
      const picked = [...edges].sort((a, b) => level(a) - level(b))[0];
      const rim = edges
        .filter((e) => (picked.rim === undefined ? e.index === picked.index : e.rim === picked.rim))
        .map((e) => e.index);
      expect(rim).toEqual(
        edges.filter((e) => Math.abs(level(e) - level(picked)) < 1e-5).map((e) => e.index),
      );
      expect(rim.length).toBeLessThan(edges.length);
      const brep = bodyFromShape(body, shape, []);
      expect(meshBody(brep, shape).detailEdges!.map((e) => e.rim)).toEqual(edges.map((e) => e.rim));
      const result = detailEdges(body, rim, 'chamfer', 2);
      expect(result.mesh.sourceDetailEdges!.map((e) => e.rim)).toEqual(edges.map((e) => e.rim));
      const finished = createShape(result.body);
      const faces = finished.faces;
      try {
        expect(shapeIsValid(finished)).toBe(true);
        const caps = result.mesh.faces
          .filter((f) => f.planar)
          .sort((a, b) => a.center[2] - b.center[2]);
        expect(caps).toHaveLength(2);
        const topArea = Math.PI * 24 * 52;
        expect(measureArea(faces[caps[1].index])).toBeCloseTo(topArea, 3);
        expect(measureArea(faces[caps[0].index])).toBeLessThan(topArea - 100);
      } finally {
        faces.forEach((f) => f.delete());
        finished.delete();
      }
    } finally {
      shape.delete();
    }
  },
);

it('offers circular rims, but never the seam down the smooth side of a cylinder', () => {
  const body = bodies.cylinder(),
    shape = createShape(body),
    edges = shape.edges;
  try {
    const mesh = meshBody(body, shape);
    expect(mesh.detailEdges!.length).toBeGreaterThan(0);
    expect(mesh.detailEdges!.every((e) => edges[e.index].geomType === 'CIRCLE')).toBe(true);
    const seam = edges.findIndex((e) => e.geomType === 'LINE');
    expect(seam).toBeGreaterThanOrEqual(0);
    expect(() => detailEdges(body, [seam], 'fillet', 1)).toThrow('Sileän pinnan');
  } finally {
    edges.forEach((e) => e.delete());
    shape.delete();
  }
});

it('chamfers the lower rim of a full-size oval tabletop', () => {
  const body = makeProfileBody(
    { kind: 'ellipse', radiusX: 900, radiusY: 450 },
    sketchFrame([900, 450, 0]),
    32,
  );
  const shape = createShape(body);
  try {
    const mesh = meshBody(body, shape);
    const rim = mesh.detailEdges!.filter((e) => Math.abs(e.lines[2]) < 1e-5).map((e) => e.index);
    const result = detailEdges(body, rim, 'chamfer', 8);
    expect(result.mesh.volume).toBeLessThan(mesh.volume);
    expect(result.body.edgeTreatment?.indices).toEqual(rim);
  } finally {
    shape.delete();
  }
});

it('does not offer the tangent joins between a capsule’s flat and semicircular sides', () => {
  const body = capsule(),
    shape = createShape(body);
  try {
    const edges = meshBody(body, shape).detailEdges!;
    expect(edges).toHaveLength(8);
    for (const z of [0, 20]) {
      const cap = edges.filter((e) => Math.abs(e.lines[2] - z) < 1e-6);
      expect(cap).toHaveLength(4);
      expect(cap[0].rim).toBeDefined();
      expect(edges.filter((e) => e.rim === cap[0].rim)).toEqual(cap);
    }
    expect(
      edges.every((e) =>
        [0, 20].some((z) => e.lines.every((v, i) => i % 3 !== 2 || Math.abs(v - z) < 1e-6)),
      ),
    ).toBe(true);
  } finally {
    shape.delete();
  }
});

it('combines edges selected on differently rotated linked copies into one atomic definition edit', async () => {
  const { edgeDetailRequests } = await import('../model/edgeSelections');
  const { asComponent } = await import('../model/components');
  const { rotateBodies } = await import('./transforms');
  const source = asComponent(makeBody(200, 80, 20));
  const copy = rotateBodies(
    [{ ...source, id: 'copy', origin: [400, 0, 0] }],
    [400, 0, 0],
    [1, 2, 3],
    37,
  )[0];
  const bodies = [source, copy];
  const meshes = bodies.map((body) => {
    const shape = createShape(body);
    try {
      return meshBody(body, shape);
    } finally {
      shape.delete();
    }
  });
  const requests = edgeDetailRequests(bodies, meshes, [
    { bodyId: source.id, indices: [meshes[0].detailEdges![0].index] },
    { bodyId: copy.id, indices: [meshes[1].detailEdges![1].index] },
  ]);
  expect(requests.error).toBeUndefined();
  expect(requests.requests).toHaveLength(1);
  expect(requests.requests[0].indices).toHaveLength(2);
  const result = detailEdges(source, requests.requests[0].indices, 'fillet', 2);
  expect(result.mesh.volume).toBeGreaterThan(0);
});
