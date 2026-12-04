import { describe, expect, it } from 'vitest';
import { freshProject } from './project';
import {
  doorDefaults,
  doorPlan,
  insertDoor,
  insertWindow,
  openingCutterBody,
  windowDefaults,
  windowPlan,
} from './openings';

describe('door and window frame opening packages', () => {
  it('builds a full door package with frame, trim, leaf, handle, and hinge motion', () => {
    const base = freshProject();
    const res = insertDoor(base, { ...doorDefaults, width: 900, height: 2100, style: 'glazed' });
    expect(res.group.parametric?.kind).toBe('door');
    expect(res.bodies.some((b) => b.parametricRole === 'frame')).toBe(true);
    expect(res.bodies.some((b) => b.parametricRole === 'trim')).toBe(true);
    expect(res.bodies.some((b) => b.parametricRole === 'leaf')).toBe(true);
    expect(res.bodies.some((b) => b.parametricRole === 'glass')).toBe(true);
    expect(res.bodies.some((b) => b.parametricRole === 'handle')).toBe(true);
    expect(res.project.motions).toHaveLength(1);
    expect(res.project.motions![0].kind).toBe('hinge');
    expect(res.project.motions![0].movingIds.length).toBeGreaterThanOrEqual(5);
  });

  it('builds a multi-pane window with sashes, glass, mullions, and sill', () => {
    const base = freshProject();
    const res = insertWindow(base, {
      ...windowDefaults,
      width: 1500,
      height: 1400,
      panes: 3,
      mullions: true,
      showSill: true,
    });
    expect(res.group.parametric?.kind).toBe('window');
    const glassParts = res.bodies.filter((b) => b.parametricRole === 'glass');
    expect(glassParts).toHaveLength(3);
    expect(glassParts[0].material).toBe('glass');
    expect(res.bodies.some((b) => b.parametricRole === 'sill')).toBe(true);
  });

  it('generates an oversized wall cutter prism matching opening orientation', () => {
    const cutterX = openingCutterBody({
      width: 900,
      height: 2100,
      wallThickness: 120,
      orientation: 'x',
      origin: [500, 0, 0],
    });
    expect(cutterX.feature.width).toBe(900);
    expect(cutterX.feature.depth).toBeGreaterThan(120);
    expect(cutterX.feature.height).toBe(2100);

    const cutterY = openingCutterBody({
      width: 900,
      height: 2100,
      wallThickness: 120,
      orientation: 'y',
      origin: [0, 500, 0],
    });
    expect(cutterY.feature.depth).toBe(900);
    expect(cutterY.feature.width).toBeGreaterThan(120);
  });

  it('validates impossible door and window dimensions', () => {
    expect(() => doorPlan({ ...doorDefaults, width: 100 })).toThrow();
    expect(() => windowPlan({ ...windowDefaults, width: 200, panes: 3 })).toThrow();
  });
});
