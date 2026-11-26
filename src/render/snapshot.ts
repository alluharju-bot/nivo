import * as THREE from 'three';
import { omitPreviewLights } from './lights';
import { isTraceEnvironment } from './environment';
import { bindPreviewShadowsOnce } from './materials';
import type { TraceMaterial } from './lighting';
import type { ImageLookSettings } from './imageLook';

export type RenderSnapshot = {
  scene: THREE.Scene;
  camera: THREE.Camera;
  aspect: number;
  exposure: number;
  toneMapping: THREE.ToneMapping;
  shadows?: boolean;
  look?: ImageLookSettings;
  dispose: () => void;
};
export type SnapshotMode = 'trace' | 'raster';

/** Own the copied resources so a model edit or leaving Render cannot alter an in-flight image. */
export function captureRenderScene(
  scene: THREE.Scene,
  camera: THREE.Camera,
  aspect: number,
  exposure: number,
  toneMapping: THREE.ToneMapping = THREE.ACESFilmicToneMapping,
  look?: ImageLookSettings,
  mode: SnapshotMode = 'trace',
): RenderSnapshot {
  scene.updateMatrixWorld(true);
  camera.updateMatrixWorld(true);
  const snapshot = scene.clone(),
    resources = new Set<{ dispose: () => void }>();
  if (mode === 'trace') omitPreviewLights(snapshot);
  else {
    const traceOnly: THREE.Object3D[] = [];
    const lightTargets: { parent: THREE.Object3D; target: THREE.Object3D }[] = [];
    snapshot.traverse((object) => {
      if (object.userData.traceOnly) {
        traceOnly.push(object);
        return;
      }
      // Three's SpotLight/DirectionalLight.clone() creates a detached target whose
      // matrixWorld stays stuck at the origin unless attached to the cloned parent.
      if (
        (object instanceof THREE.SpotLight || object instanceof THREE.DirectionalLight) &&
        !object.target.parent
      ) {
        lightTargets.push({ parent: object.parent ?? snapshot, target: object.target });
      }
    });
    traceOnly.forEach((object) => object.removeFromParent());
    lightTargets.forEach(({ parent, target }) => parent.add(target));
    snapshot.updateMatrixWorld(true);
  }
  const textures = new Map<THREE.Texture, THREE.Texture>();
  const copyTexture = (original: THREE.Texture) => {
    let texture = textures.get(original);
    if (!texture) {
      texture = original.clone();
      texture.needsUpdate = true;
      textures.set(original, texture);
      resources.add(texture);
    }
    return texture;
  };
  const omitted: THREE.Object3D[] = [];
  snapshot.traverse((object) => {
    if ((object as THREE.Sprite).isSprite || !(object as THREE.Mesh).isMesh) {
      if ((object as THREE.Sprite).isSprite) omitted.push(object);
      return;
    }
    const mesh = object as THREE.Mesh;
    mesh.geometry = mesh.geometry.clone();
    resources.add(mesh.geometry);
    const copyMaterial = (source: THREE.Material) => {
      const material = source.clone();
      // Three's copy() does not copy the path tracer's material extension or onBeforeCompile.
      if (
        source instanceof THREE.MeshStandardMaterial &&
        material instanceof THREE.MeshStandardMaterial
      ) {
        if ((source as TraceMaterial).castShadow !== undefined)
          (material as TraceMaterial).castShadow = (source as TraceMaterial).castShadow;
        // Re-apply r186 duplicate shadow-sampler workaround so rooms with multiple
        // shadowed lights + PBR maps never overflow WebGL's 16 fragment texture units.
        if (mode === 'raster') bindPreviewShadowsOnce(material);
      }
      resources.add(material);
      for (const [key, value] of Object.entries(material))
        if (value instanceof THREE.Texture)
          (material as unknown as Record<string, unknown>)[key] = copyTexture(value);
      return material;
    };
    mesh.material = Array.isArray(mesh.material)
      ? mesh.material.map(copyMaterial)
      : copyMaterial(mesh.material);
  });
  omitted.forEach((object) => object.removeFromParent());
  // Own the HDRI too; the job generates a fallback when only a raster PMREM exists.
  snapshot.environment = isTraceEnvironment(scene.environment)
    ? copyTexture(scene.environment)
    : null;
  if (snapshot.background instanceof THREE.Texture)
    snapshot.background = copyTexture(snapshot.background);
  let disposed = false;
  return {
    scene: snapshot,
    camera: camera.clone(),
    aspect,
    exposure,
    toneMapping,
    shadows: true,
    look: look ? { look: look.look, lookStrength: look.lookStrength } : undefined,
    dispose: () => {
      if (disposed) return;
      disposed = true;
      resources.forEach((resource) => resource.dispose());
      snapshot.clear();
    },
  };
}
