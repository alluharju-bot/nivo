import { afterEach, expect, it, vi } from 'vitest';
import {
  BufferGeometry,
  Float32BufferAttribute,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
} from 'three';
import { createNavigationGeometry } from './navigationGeometry';

afterEach(() => vi.useRealTimers());
it('uses reduced indices only inside a moving dense viewport frame and preserves exact picking and material groups', () => {
  vi.useFakeTimers();
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    'position',
    new Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.addGroup(0, 6, 0);
  geometry.userData.navigationIndices = Uint32Array.of(0, 1, 2);
  const surface = new Mesh(geometry, [new MeshBasicMaterial()]);
  const instances = new InstancedMesh(geometry, new MeshBasicMaterial(), 2);
  const redraw = vi.fn(),
    navigation = createNavigationGeometry(redraw);
  navigation.sync(150_000, [surface, instances]);
  navigation.cameraChanged();
  navigation.render(() => expect(surface.geometry).toBe(geometry));
  navigation.sync(500_000, [surface, instances]);
  navigation.cameraChanged();
  expect(() =>
    navigation.render(() => {
      expect(surface.geometry.index!.count).toBe(3);
      expect(instances.geometry).toBe(surface.geometry);
      expect(surface.geometry.attributes.position).toBe(geometry.attributes.position);
      throw new Error('test frame');
    }),
  ).toThrow('test frame');
  expect(surface.geometry).toBe(geometry);
  expect(instances.geometry).toBe(geometry);
  vi.advanceTimersByTime(200);
  expect(redraw).toHaveBeenCalledOnce();
  navigation.render(() => expect(surface.geometry.index!.count).toBe(6));
  geometry.clearGroups();
  geometry.addGroup(0, 3, 0);
  geometry.addGroup(3, 3, 1);
  navigation.sync(500_000, [surface]);
  navigation.cameraChanged();
  navigation.render(() => expect(surface.geometry).toBe(geometry));
  geometry.dispose();
  expect(geometry.attributes.position.count).toBe(4);
});
