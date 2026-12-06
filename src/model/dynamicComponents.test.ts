import { describe, expect, it } from 'vitest';
import { bounds, freshProject, parseProject, type Vec3 } from './project';
import { decorPresets } from './interiorDecor';
import { meshClosure } from '../exchange/mesh';
import { cabinetDefaults, insertCabinet } from './cabinet';
import { doorDefaults, insertDoor } from './openings';
import { insertInteriorElement, interiorCatalog } from './interiorElements';
import { findParametricGroup, updateParametricGroup } from './dynamicComponents';

describe('dynamic parametric components', () => {
  it.each(decorPresets)(
    'places, saves and resizes $name with its individual finishes',
    (preset) => {
      const origin: Vec3 = [-150, 300, 740];
      const inserted = insertInteriorElement(freshProject(), {
        ...preset.defaults,
        orientation: 'y',
        origin,
      });
      const saved = parseProject(JSON.stringify(inserted.project));
      const members = saved.bodies.filter((b) => b.groupId === inserted.group.id);
      const envelope = bounds(members);
      const { width, depth, height } = preset.defaults;
      for (const [axis, extent] of [depth, width, height].entries()) {
        expect(envelope.min[axis]).toBeCloseTo(origin[axis], 3);
        expect(envelope.max[axis]).toBeCloseTo(origin[axis] + extent, 3);
      }
      for (const { feature, name } of members) {
        if (feature.type === 'mesh') {
          expect(meshClosure(feature.vertices, feature.triangles).closed, name).toBe(true);
        }
      }
      members[0].color = '#123456';
      const resized = updateParametricGroup(saved, inserted.group.id, { width: width * 1.25 });
      expect(bounds(resized.bodies).max[1]).toBeCloseTo(origin[1] + width * 1.25, 3);
      expect(resized.bodies.map((b) => b.color)).toEqual(members.map((b) => b.color));
    },
  );

  it('resizes a cabinet while keeping 18 mm board thickness and preserving user colors', () => {
    const base = freshProject();
    const created = insertCabinet(base, {
      ...cabinetDefaults,
      width: 600,
      depth: 580,
      height: 720,
      thickness: 18,
      doors: 'double',
    });
    // User paints cabinet sides dark oak
    const painted = {
      ...created.project,
      bodies: created.project.bodies.map((b) =>
        b.parametricRole === 'side' ? { ...b, color: '#5b3a29', material: 'wood' as const } : b,
      ),
    };
    const found = findParametricGroup(painted, [created.bodies[0].id]);
    expect(found?.id).toBe(created.group.id);

    const resized = updateParametricGroup(painted, created.group.id, {
      width: 1000,
      height: 900,
      shelves: 2,
    });
    const sides = resized.bodies.filter((b) => b.parametricRole === 'side');
    expect(sides).toHaveLength(2);
    // Board thickness stays 18 mm even though cabinet width grew from 600 -> 1000 mm!
    expect(sides[0].feature.width).toBe(18);
    expect(sides[0].feature.height).toBe(900);
    expect(sides[0].color).toBe('#5b3a29');
    expect(resized.bodies.filter((b) => b.parametricRole === 'shelf')).toHaveLength(2);
  });

  it('resizes a door package and updates its attached hinge motion pivot', () => {
    const base = freshProject();
    const created = insertDoor(base, { ...doorDefaults, width: 900, hingeSide: 'right' });
    const oldPivotX = created.project.motions![0].pivot[0];
    const resized = updateParametricGroup(created.project, created.group.id, { width: 1100 });
    expect(resized.project.motions).toHaveLength(1);
    const newPivotX = resized.project.motions![0].pivot[0];
    expect(newPivotX).toBeGreaterThan(oldPivotX);
    // Frame jamb width stays 42 mm when door widens from 900 -> 1100 mm
    const leftJamb = resized.bodies.find((b) => b.name === 'Karmi vasen');
    expect(leftJamb?.feature.width).toBe(42);
  });

  it('builds and dynamically resizes every interior element in the catalog', () => {
    for (const preset of interiorCatalog) {
      const base = freshProject();
      const inserted = insertInteriorElement(base, {
        ...preset.defaults,
        orientation: 'x',
        origin: [100, 200, 0],
      });
      expect(inserted.bodies.length).toBeGreaterThan(0);
      expect(inserted.group.parametric?.kind).toBe('interior');
      const resized = updateParametricGroup(inserted.project, inserted.group.id, {
        width: preset.defaults.width + 100,
      });
      expect(resized.bodies.length).toBeGreaterThan(0);
    }
    // Verify pendant lamp includes a real emissive LED source for Cycles/WebGL
    const lamp = insertInteriorElement(freshProject(), {
      ...interiorCatalog.find((p) => p.kind === 'pendant-lamp')!.defaults,
      orientation: 'x',
      origin: [0, 0, 1800],
    });
    const led = lamp.bodies.find((b) => b.parametricRole === 'light');
    expect(led?.appearance?.emission?.enabled).toBe(true);
  });
});
