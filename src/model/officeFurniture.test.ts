import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { bounds, freshProject, parseProject } from './project';
import { insertOfficeModel, officeCatalog, setDeskHeight } from './officeFurniture';

const read = (id: string) =>
  parseProject(
    gunzipSync(readFileSync(resolve('public/interiors/office', id + '.nivo.gz'))).toString('utf8'),
  );

describe('office furniture library', () => {
  it.each(officeCatalog)('$name opens as a self-contained Nivo model', (item) => {
    const model = read(item.id);
    expect(model.name).toBe(item.name);
    expect(model.bodies.length).toBeGreaterThan(0);
    expect(bounds(model.bodies).min).toEqual([0, 0, 0]);
    for (const body of model.bodies) {
      expect(body.feature.type).toBe('mesh');
      for (const id of [body.appearance?.assetId, ...Object.values(body.appearance?.maps ?? {})]) {
        if (id) expect(model.assets?.[id]).toBeDefined();
      }
    }
  });
  it('places independent chairs with shared upholstery and full detail', () => {
    const model = read('vector-chair');
    const first = insertOfficeModel(freshProject(), model, [0, 0, 0]);
    const second = insertOfficeModel(first.project, model, [800, 0, 0]);
    expect(second.group.id).not.toBe(first.group.id);
    expect(bounds(second.bodies).min).toEqual([800, 0, 0]);
    expect(Object.keys(second.project.assets!)).toEqual(Object.keys(model.assets!));
    expect(
      model.bodies.reduce(
        (sum, b) => sum + (b.feature.type === 'mesh' ? b.feature.triangles.length / 3 : 0),
        0,
      ),
    ).toBe(51164);
  });
  it('lowers the desk without moving its feet or scaling its top', () => {
    const source = read('standing-desk');
    for (const height of [720, 740, 900, 1100]) {
      const desk = setDeskHeight(source, height);
      expect(bounds(desk.bodies).max[2]).toBeCloseTo(height, 1);
      expect(bounds(desk.bodies).min[2]).toBe(0);
      for (const role of ['base', 'middle', 'top']) {
        const part = desk.bodies.find((b) => b.parametricRole === role)!;
        const original = source.bodies.find((b) => b.parametricRole === role)!;
        expect(part.feature).toBe(original.feature);
        const travel = role === 'top' ? 1 : role === 'middle' ? 0.5 : 0;
        expect(part.origin[2]).toBeCloseTo(original.origin[2] + (height - 1100) * travel);
      }
    }
  });
});
