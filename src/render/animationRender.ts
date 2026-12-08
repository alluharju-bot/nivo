import { Matrix4, PerspectiveCamera, Vector3 } from 'three';
import type { AnimationClip, AnimationData } from '../model/animation';
import { evaluateAnimation } from '../model/animation';
import { evaluateCamera } from '../model/cameraAnimation';
import { setCameraLens } from './cameraLens';
import type { RenderSnapshot } from './snapshot';
import type { RenderJobProgress } from './traceJob';

/** Progress is an absolute frame position. A saved frame may still have the
 * previous sampling report; never count that frame twice at the save boundary. */
export function animationRenderPosition(
  completed: number,
  total: number,
  progress?: RenderJobProgress,
) {
  const current = progress
    ? (progress.frame ?? 0) +
      (progress.phase === 'preparing'
        ? 0
        : Math.min(1, progress.samples / Math.max(1, progress.target)))
    : 0;
  return Math.min(total, Math.max(completed, current));
}

export const animationResolutions = [
  { name: 'HD', width: 1280, height: 720 },
  { name: 'Full HD', width: 1920, height: 1080 },
  { name: '2K DCI', width: 2048, height: 1080 },
  { name: 'QHD', width: 2560, height: 1440 },
  { name: '4K UHD', width: 3840, height: 2160 },
] as const;
export type AnimationRenderEngine = 'gpu' | 'trace' | 'pbr';
export type GpuDenoiserMode = 'oidn-accurate' | 'oidn-fast' | 'optix';
export type AnimationRenderSettings = {
  engine?: AnimationRenderEngine;
  width: number;
  height: number;
  fps: number;
  start: number;
  end: number;
  samples: number;
  motionSamples?: number;
  denoise: boolean;
  bounces?: number;
  temporal?: boolean;
  renderScale?: number;
  filterGlossy?: number;
  supersample?: 1 | 1.5 | 2;
  /** Local GPU v2/v3 quality & speed options */
  bloom?: boolean;
  fastGi?: boolean;
  motionBlur?: boolean;
  dof?: boolean;
  denoiser?: GpuDenoiserMode;
  bevelMm?: number;
  physicalSky?: boolean;
  verticalShift?: boolean;
};

/** Compute even internal trace dimensions when tracing lighting at reduced scale. */
export function scaledTraceSize(width: number, height: number, scale = 1) {
  if (!Number.isFinite(scale) || scale >= 0.999) return { width, height };
  const clamped = Math.max(0.5, Math.min(1, scale));
  return {
    width: Math.max(64, Math.min(width, Math.round((width * clamped) / 2) * 2)),
    height: Math.max(64, Math.min(height, Math.round((height * clamped) / 2) * 2)),
  };
}

export type AnimationFrameKind = 'moving' | 'still' | 'reused';
export type AnimationFrameSummary = {
  kinds: AnimationFrameKind[];
  moving: number;
  still: number;
  reused: number;
};

/** Classify every planned frame so the UI can preview workload and the renderer
 * can allocate higher sample counts to reused still holds than moving frames. */
export function classifyAnimationFrames(
  data: AnimationData,
  clip: AnimationClip,
  plan: { frames: number; time: (index: number) => number },
): AnimationFrameSummary {
  const kinds: AnimationFrameKind[] = [];
  if (!clip.camera?.keys.length || plan.frames <= 0) {
    return { kinds, moving: 0, still: 0, reused: 0 };
  }
  const sameVec = (a: readonly number[], b: readonly number[]) =>
    a.length === b.length && a.every((v, i) => v === b[i]);
  const sameMatrices = (a: Map<string, Matrix4>, b: Map<string, Matrix4>) => {
    if (a.size !== b.size) return false;
    for (const [id, m] of a) {
      const other = b.get(id);
      if (!other || !m.equals(other)) return false;
    }
    return true;
  };
  const poses = Array.from({ length: plan.frames }, (_, i) => {
    const t = plan.time(i);
    return {
      camera: evaluateCamera(clip.camera, t),
      bodies: evaluateAnimation(data, clip, t).bodyMatrices,
    };
  });
  const equalPose = (i: number, j: number) => {
    const a = poses[i],
      b = poses[j];
    if (!a.camera || !b.camera) return false;
    return (
      a.camera.focalLength === b.camera.focalLength &&
      sameVec(a.camera.position, b.camera.position) &&
      sameVec(a.camera.target, b.camera.target) &&
      sameMatrices(a.bodies, b.bodies)
    );
  };
  let moving = 0,
    still = 0,
    reused = 0;
  for (let i = 0; i < plan.frames; i++) {
    if (i > 0 && equalPose(i, i - 1)) {
      kinds.push('reused');
      reused++;
    } else if (plan.frames === 1 || (i + 1 < plan.frames && equalPose(i, i + 1))) {
      kinds.push('still');
      still++;
    } else {
      kinds.push('moving');
      moving++;
    }
  }
  return { kinds, moving, still, reused };
}

export function animationRenderPlan(settings: AnimationRenderSettings, duration: number) {
  const { width, height, fps, start, end, samples } = settings;
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 64 ||
    height < 64 ||
    width > 4096 ||
    height > 4096 ||
    width * height > 12_000_000 ||
    width % 2 ||
    height % 2
  )
    throw new Error('Valitse tuettu, parillinen kuvakoko (enintään 4K).');
  // Blender encodes playback as a rational with a numerator up to 32767 and a base up to 1e6.
  if (!Number.isFinite(fps) || fps < 0.000001 || fps > 32767)
    throw new Error('Kuvataajuus ei kelpaa. Anna esimerkiksi 10 tai 12,5 fps.');
  if (
    ![start, end, duration].every(Number.isFinite) ||
    start < 0 ||
    end <= start ||
    end > duration ||
    duration > 3600
  )
    throw new Error('Valitse klipin sisällä oleva aikaväli.');
  if (settings.engine !== undefined && !['gpu', 'trace', 'pbr'].includes(settings.engine))
    throw new Error('Tuntematon renderöintitapa.');
  if (!Number.isInteger(samples) || samples < 1 || samples > 65536)
    throw new Error('Näytemäärän tulee olla 1–65536.');
  if (
    settings.motionSamples !== undefined &&
    (!Number.isInteger(settings.motionSamples) ||
      settings.motionSamples < 1 ||
      settings.motionSamples > 65536)
  )
    throw new Error('Liikkeen näytemäärän tulee olla 1–65536.');
  if (
    settings.bounces !== undefined &&
    (!Number.isInteger(settings.bounces) || settings.bounces < 1 || settings.bounces > 16)
  )
    throw new Error('Valon kimmokkeiden määrän tulee olla 1–16.');
  if (
    settings.renderScale !== undefined &&
    (!Number.isFinite(settings.renderScale) ||
      settings.renderScale < 0.5 ||
      settings.renderScale > 1)
  )
    throw new Error('Valaistuksen tarkkuuden tulee olla 50–100 %.');
  if (
    settings.filterGlossy !== undefined &&
    (!Number.isFinite(settings.filterGlossy) ||
      settings.filterGlossy < 0 ||
      settings.filterGlossy > 1)
  )
    throw new Error('Kiillon suodatusarvon tulee olla 0–1.');
  if (settings.supersample !== undefined && ![1, 1.5, 2].includes(settings.supersample))
    throw new Error('Valitse tuettu PBR-reunanpehmennys (1×, 1,5× tai 2×).');
  const frames = Math.max(1, Math.ceil((end - start) * fps - 1e-8));
  if (frames > 216000)
    throw new Error(
      'Valitse enintään 216 000 ruutua. Lyhennä aikaväliä tai pienennä kuvataajuutta.',
    );
  return { frames, time: (index: number) => start + index / fps, duration: frames / fps };
}

/** Apply absolute poses to a private snapshot; never accumulate transforms.
 * Traversing also handles the material groups created by prepareTraceMaterials. */
export function poseAnimationFrame(
  snapshot: RenderSnapshot,
  data: AnimationData,
  clip: AnimationClip,
  time: number,
) {
  const pose = evaluateCamera(clip.camera, time);
  if (!pose || !(snapshot.camera instanceof PerspectiveCamera))
    throw new Error('Animaatio tarvitsee kamerareitin.');
  const camera = snapshot.camera;
  camera.aspect = snapshot.aspect;
  camera.position.set(...pose.position);
  camera.up.set(0, 0, 1);
  setCameraLens(camera, pose.focalLength);
  camera.lookAt(new Vector3(...pose.target));
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  const { bodyMatrices } = evaluateAnimation(data, clip, time),
    identity = new Matrix4();
  let changed = false;
  snapshot.scene.traverse((object) => {
    if (!object.userData.bodyId) return;
    const matrix = bodyMatrices.get(object.userData.bodyId) ?? identity;
    if (!object.matrix.equals(matrix)) {
      object.matrixAutoUpdate = false;
      object.matrix.copy(matrix);
      object.matrixWorldNeedsUpdate = true;
      changed = true;
    }
  });
  snapshot.scene.updateMatrixWorld(true);
  return changed;
}
