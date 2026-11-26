import { expect, it } from 'vitest';
import * as THREE from 'three';
import { captureRenderScene } from './snapshot';

it('owns render resources independently of subsequent model, material and camera changes', () => {
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(38, 2);
  const material = new THREE.MeshPhysicalMaterial({ color: 'red', map: new THREE.Texture() });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 3), material);
  scene.add(mesh, new THREE.Sprite());
  camera.position.set(2, 3, 4);
  const snapshot = captureRenderScene(scene, camera, 2, 1);
  const copy = snapshot.scene.children[0] as THREE.Mesh<
    THREE.BufferGeometry,
    THREE.MeshPhysicalMaterial
  >;
  mesh.position.set(100, 200, 300);
  material.color.set('blue');
  material.map!.offset.x = 99;
  camera.position.set(5, 6, 7);
  expect(copy.position.toArray()).toEqual([0, 0, 0]);
  expect(copy.material.color.getHexString()).toBe('ff0000');
  expect(copy.material.map!.offset.x).toBe(0);
  expect(copy.geometry).not.toBe(mesh.geometry);
  expect(snapshot.camera.position.toArray()).toEqual([2, 3, 4]);
  expect(snapshot.scene.children).toHaveLength(1);
  snapshot.dispose();
  snapshot.dispose();
  expect(scene.children).toHaveLength(2);
  expect(mesh.geometry.attributes.position.count).toBe(24);
  mesh.geometry.dispose();
  material.map!.dispose();
  material.dispose();
});

it('preserves preview lights, light targets and shadow sampler guard for raster exports', () => {
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(38, 2);
  const previewLight = new THREE.DirectionalLight('#ffffff', 2);
  previewLight.userData.previewOnly = true;
  previewLight.target.position.set(10, 20, 30);
  const traceGroup = new THREE.Group();
  traceGroup.visible = false;
  traceGroup.userData.traceOnly = true;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshPhysicalMaterial());
  scene.add(previewLight, previewLight.target, traceGroup, mesh);
  const raster = captureRenderScene(
    scene,
    camera,
    2,
    1,
    THREE.ACESFilmicToneMapping,
    undefined,
    'raster',
  );
  const clonedLight = raster.scene.children.find(
    (o): o is THREE.DirectionalLight => o instanceof THREE.DirectionalLight,
  );
  expect(clonedLight?.userData.previewOnly).toBe(true);
  expect(clonedLight?.target.parent).toBe(raster.scene);
  expect(clonedLight?.target.position.toArray()).toEqual([10, 20, 30]);
  expect(raster.scene.children.some((o) => o.userData.traceOnly)).toBe(false);
  const clonedMesh = raster.scene.children.find((o): o is THREE.Mesh => o instanceof THREE.Mesh);
  const uniforms = { spotShadowMap: { needsUpdate: true } };
  (clonedMesh?.material as THREE.MeshPhysicalMaterial).onBeforeCompile(
    { uniforms } as unknown as THREE.WebGLProgramParametersWithUniforms,
    {} as THREE.WebGLRenderer,
  );
  expect(uniforms.spotShadowMap.needsUpdate).toBe(false);
  raster.dispose();
  const trace = captureRenderScene(
    scene,
    camera,
    2,
    1,
    THREE.ACESFilmicToneMapping,
    undefined,
    'trace',
  );
  expect(trace.scene.children.some((o) => o.userData.previewOnly)).toBe(false);
  const clonedTrace = trace.scene.children.find((o) => o.userData.traceOnly);
  expect(clonedTrace?.visible).toBe(true);
  trace.dispose();
  mesh.geometry.dispose();
  (mesh.material as THREE.Material).dispose();
});
