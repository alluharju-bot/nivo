import * as THREE from 'three';
import type { BodyMesh } from '../cad/protocol';
import type { AnimationClip, AnimationData } from '../model/animation';
import { evaluateAnimation } from '../model/animation';
import { evaluateCamera } from '../model/cameraAnimation';
import { defaultAppearance, emissionSettings } from '../model/materials';
import { bounds, type Project } from '../model/project';
import { bodyVisible } from '../model/transforms';
import { exportScene } from '../exchange/exportScene';
import { classifyAnimationFrames, type AnimationRenderSettings } from './animationRender';
import { studioOffsets, sunDefaults, sunDirection } from './lighting';
import { spotEmitterFrame } from './lights';
import { renderDefaults } from './scene';

export const DEFAULT_LOCAL_BRIDGE_URL = 'http://127.0.0.1:47291';

export type LocalBridgeHealth = {
  ok: boolean;
  version?: number;
  capabilities?: string[];
  blenderVersion?: string;
  backend?: string;
  device?: string;
  busy?: boolean;
  hdriAvailable?: boolean;
  error?: string;
};

export type LocalBridgeProgress = {
  stage: 'preparing' | 'rendering' | 'encoding' | 'done' | 'cancelled' | 'error';
  message?: string;
  frame?: number;
  totalFrames?: number;
  computedFrames?: number;
  reusedFrames?: number;
  lastFrameSeconds?: number;
  remainingSeconds?: number | null;
  elapsedSeconds?: number;
  previewVersion?: number;
  resultReady?: boolean;
  error?: string;
  diagnostics?: Record<string, unknown>;
};

/** Probe whether a user's local Nivo GPU Accelerator bridge is running on 127.0.0.1. */
export async function detectLocalGpuBridge(
  baseUrl = DEFAULT_LOCAL_BRIDGE_URL,
  timeoutMs = 3000,
): Promise<LocalBridgeHealth | undefined> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${baseUrl}/health`, {
      signal: controller.signal,
      cache: 'no-store',
    });
    if (!response.ok) return undefined;
    return (await response.json()) as LocalBridgeHealth;
  } catch {
    return undefined;
  } finally {
    window.clearTimeout(timer);
  }
}

/** Frame binary bridge payload: [4B uint32BE jsonLength][UTF-8 job.json][raw scene.glb]. */
export function packBridgePayload(
  jobSpec: unknown,
  glbBuffer: ArrayBuffer,
): Uint8Array<ArrayBuffer> {
  const jsonBytes = new TextEncoder().encode(JSON.stringify(jobSpec));
  const glbBytes = new Uint8Array(glbBuffer);
  const out = new Uint8Array(new ArrayBuffer(4 + jsonBytes.byteLength + glbBytes.byteLength));
  new DataView(out.buffer).setUint32(0, jsonBytes.byteLength, false);
  out.set(jsonBytes, 4);
  out.set(glbBytes, 4 + jsonBytes.byteLength);
  return out;
}

/** Fast deterministic 64-bit hex fingerprint for the exported GLB scene so the
 * local GPU bridge can reuse cached geometry/textures across test renders and
 * animation runs when no geometry, material, or object track changed. */
export function computeSceneCacheKey(
  visibleBodies: Project['bodies'],
  meshesById: Map<string, BodyMesh>,
  assets: Project['assets'],
  clip: AnimationClip,
  groups: Project['groups'],
  motions: Project['motions'],
): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  const feed = (str: string) => {
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ (c + (i & 255)), 0x85ebca6b) >>> 0;
    }
  };
  feed('nivo-glb-v2|');
  for (const b of visibleBodies) {
    const m = meshesById.get(b.id);
    feed(
      `${b.id}|${b.origin.join(',')}|${b.color}|${b.material}|${b.feature.type}|` +
        `${b.feature.width},${b.feature.depth},${b.feature.height}|` +
        `${JSON.stringify(b.appearance ?? null)}|${JSON.stringify(b.faceMaterials ?? null)}|` +
        `${JSON.stringify(b.textureFrame ?? null)}|`,
    );
    if (m) {
      const vLen = m.vertices.length;
      const tLen = m.triangles.length;
      feed(
        `m:${vLen}:${tLen}:${m.vertices[0] ?? 0}:${m.vertices[Math.floor(vLen / 2)] ?? 0}:${m.vertices[vLen - 1] ?? 0}|`,
      );
    }
  }
  for (const [key, asset] of Object.entries(assets ?? {})) {
    feed(`a:${key}:${asset.dataUrl?.length ?? 0}|`);
  }
  if (clip.tracks.length) {
    feed(`tracks:${JSON.stringify(clip.tracks)}|`);
    feed(`groups:${JSON.stringify(groups)}|`);
    feed(`motions:${JSON.stringify(motions ?? null)}|`);
  }
  return `s_${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

/** Check whether the local GPU bridge already holds the GLB for this scene key. */
async function checkBridgeSceneCache(
  baseUrl: string,
  sceneHash: string,
  signal?: AbortSignal,
): Promise<boolean> {
  try {
    const resp = await fetch(`${baseUrl}/scenes/${encodeURIComponent(sceneHash)}`, {
      cache: 'no-store',
      signal,
    });
    if (!resp.ok) return false;
    const data = (await resp.json()) as { cached?: boolean };
    return !!data.cached;
  } catch {
    return false;
  }
}

/** Detect whether an interval [t0, t1] crosses an instant camera 'cut' jump. */
function crossesCameraCut(clip: AnimationClip, t0: number, t1: number): boolean {
  const keys = clip.camera?.keys;
  if (!keys || keys.length < 2) return false;
  const lo = Math.min(t0, t1);
  const hi = Math.max(t0, t1);
  for (let i = 0; i + 1 < keys.length; i++) {
    if ((keys[i].interpolation as string) !== 'cut') continue;
    const cutTime = keys[i + 1].time;
    if (cutTime > lo - 1e-6 && cutTime < hi + 1e-6) return true;
  }
  return false;
}

/** Build exact Cycles job specification matching Nivo's lights, HDRI, camera poses, and holds. */
export function buildLocalBridgeJobSpec(
  project: Project,
  meshes: BodyMesh[],
  data: AnimationData,
  clip: AnimationClip,
  settings: AnimationRenderSettings,
  plan: { frames: number; time: (index: number) => number },
  format: 'mp4' | 'png',
  name: string,
  testTime?: number,
  sceneHash?: string,
) {
  const meshesById = new Map(meshes.map((m) => [m.id, m]));
  const visibleBodies = project.bodies.filter(
    (b) => bodyVisible(b, project.groups) && (meshesById.get(b.id)?.triangles.length ?? 0) > 0,
  );
  const renderSettings = project.settings.render ?? renderDefaults;
  const box = bounds(visibleBodies);
  const a = new THREE.Vector3(...box.min),
    b = new THREE.Vector3(...box.max);
  const center = a.clone().add(b).multiplyScalar(0.5);
  const extent = Math.max(100, a.distanceTo(b));
  const envName = renderSettings.environment ?? 'studio';
  const bgColor = { studio: '#e8ece9', warm: '#eee3d2', dark: '#25313a' }[envName];
  const envIntensity = (envName === 'dark' ? 0.025 : 0.7) * (renderSettings.environmentPower ?? 1);
  const keyIntensity = (envName === 'dark' ? 0.03 : 3) * (renderSettings.lightPower ?? 1);
  const fillIntensity = (envName === 'dark' ? 0.02 : 1.3) * (renderSettings.lightPower ?? 1);
  const [keyOffset, fillOffset] = studioOffsets(
    renderSettings.lightRotation ?? 0,
    renderSettings.lightElevation,
  );
  const softness = renderSettings.studioSoftness ?? 1;
  const studioPanels = [
    {
      offset: keyOffset,
      size: 1.2,
      intensity: keyIntensity,
      color: envName === 'warm' ? '#ffe3b7' : '#fff6e9',
    },
    {
      offset: fillOffset,
      size: 1.6,
      intensity: fillIntensity,
      color: '#ccdfff',
    },
  ].map((p) => {
    const posMm = p.offset.clone().multiplyScalar(extent).add(center);
    const widthMm = extent * p.size * softness;
    const dist2 = posMm.distanceToSquared(center);
    const radiance = widthMm > 0 ? (p.intensity * dist2) / (widthMm * widthMm) : 0;
    return {
      position: posMm.clone().multiplyScalar(0.001).toArray(),
      target: center.clone().multiplyScalar(0.001).toArray(),
      width: widthMm * 0.001,
      height: widthMm * 0.001,
      color: p.color,
      intensity: radiance,
    };
  });

  const sunCfg = renderSettings.sun ?? sunDefaults;
  const sun = {
    enabled: !!sunCfg.enabled,
    direction: sunDirection(sunCfg.azimuth, sunCfg.elevation).toArray(),
    power: sunCfg.power,
    color: sunCfg.color,
    softness: sunCfg.softness,
  };

  // Extract model spotlights (surface LEDs are already exported as emissive meshes in GLB)
  const spotLights: {
    id: string;
    bodyId: string;
    position: number[];
    direction: number[];
    angleDeg: number;
    penumbra: number;
    color: string;
    intensity: number;
  }[] = [];
  for (const body of visibleBodies) {
    const emission = emissionSettings(
      body.appearance ?? defaultAppearance(body.material),
      body.color,
    );
    if (!emission.enabled || emission.intensity <= 0 || emission.type !== 'spot') continue;
    const meshData = meshesById.get(body.id);
    if (!meshData?.triangles.length) continue;
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(meshData.vertices, 3));
    geom.setIndex(meshData.triangles);
    try {
      const frame = spotEmitterFrame(body, geom, emission);
      spotLights.push({
        id: `spot-${body.id}`,
        bodyId: body.id,
        position: frame.position.clone().multiplyScalar(0.001).toArray(),
        direction: frame.direction.clone().normalize().toArray(),
        angleDeg: emission.angle,
        penumbra: 0.35,
        color: emission.color,
        intensity: emission.intensity,
      });
    } finally {
      geom.dispose();
    }
  }

  const spotBodyIds = new Set(spotLights.map((s) => s.bodyId));
  const frameCount = testTime !== undefined ? 1 : plan.frames;
  const summary = testTime !== undefined ? undefined : classifyAnimationFrames(data, clip, plan);
  let lastAnchor = 0;
  const frames = Array.from({ length: frameCount }, (_, i) => {
    const t = testTime !== undefined ? testTime : plan.time(i);
    const camera = evaluateCamera(clip.camera, t);
    if (!camera) throw new Error('Animaatio tarvitsee kamerareitin.');
    const kind = summary?.kinds[i] ?? 'still';
    const reuseOf = kind === 'reused' ? lastAnchor : null;
    if (kind !== 'reused') lastAnchor = i;
    const lightMatrices: Record<string, number[]> = {};
    if (spotBodyIds.size && reuseOf === null) {
      const { bodyMatrices } = evaluateAnimation(data, clip, t);
      for (const bid of spotBodyIds) {
        const m = bodyMatrices.get(bid);
        if (m) lightMatrices[bid] = Array.from(m.elements);
      }
    }
    const halfStep = 0.5 / Math.max(1, settings.fps);
    let prevCamera: { position: number[]; target: number[]; focalLength: number } | undefined;
    let nextCamera: { position: number[]; target: number[]; focalLength: number } | undefined;
    if (
      settings.motionBlur &&
      testTime === undefined &&
      kind === 'moving' &&
      !crossesCameraCut(clip, Math.max(0, t - halfStep), Math.min(clip.duration, t + halfStep))
    ) {
      const pCam = evaluateCamera(clip.camera, Math.max(0, t - halfStep));
      const nCam = evaluateCamera(clip.camera, Math.min(clip.duration, t + halfStep));
      if (pCam && nCam) {
        const moved =
          Math.hypot(
            nCam.position[0] - pCam.position[0],
            nCam.position[1] - pCam.position[1],
            nCam.position[2] - pCam.position[2],
          ) > 0.5 ||
          Math.hypot(
            nCam.target[0] - pCam.target[0],
            nCam.target[1] - pCam.target[1],
            nCam.target[2] - pCam.target[2],
          ) > 0.5;
        if (moved) {
          prevCamera = {
            position: pCam.position,
            target: pCam.target,
            focalLength: pCam.focalLength,
          };
          nextCamera = {
            position: nCam.position,
            target: nCam.target,
            focalLength: nCam.focalLength,
          };
        }
      }
    }
    return {
      index: i,
      time: t,
      reuseOf,
      camera: {
        position: camera.position,
        target: camera.target,
        focalLength: camera.focalLength,
      },
      prevCamera,
      nextCamera,
      lightMatrices: Object.keys(lightMatrices).length ? lightMatrices : undefined,
    };
  });

  return {
    version: 2,
    sceneHash,
    name,
    width: settings.width,
    height: settings.height,
    fps: settings.fps,
    samples: settings.samples,
    bounces: settings.bounces ?? 8,
    denoise: settings.denoise,
    archGlass: true,
    agxContrast: true,
    bloom: settings.bloom ?? true,
    fastGi: settings.fastGi ?? false,
    motionBlur: settings.motionBlur ?? false,
    dof: settings.dof ?? false,
    format,
    exposure: renderSettings.exposure ?? 1,
    look: renderSettings.look ?? 'standard',
    lighting: {
      backgroundColor: bgColor,
      environmentIntensity: envIntensity,
      lightRotation: renderSettings.lightRotation ?? 0,
      studioPanels,
      sun,
      spotLights,
      floor: {
        visible: renderSettings.ground ?? true,
        color: bgColor,
        position: [center.x * 0.001, center.y * 0.001, (box.min[2] - extent * 0.001) * 0.001],
        size: extent * 40 * 0.001,
      },
    },
    frames,
  };
}

/** Build a compact GLB for the local Cycles GPU bridge: deduplicates
 * roughnessMap/metalnessMap merges on dielectric materials (metalness === 0)
 * and encodes opaque color/normal/roughness textures as JPEG so large rooms
 * export in ~2 seconds (~10–25 MB) instead of 350+ MB of duplicate PNGs. */
async function exportBridgeGlb(
  bodies: Project['bodies'],
  meshes: BodyMesh[],
  assets: Project['assets'],
  options: {
    signal?: AbortSignal;
    animation?: AnimationData;
    groups?: Project['groups'];
    motions?: Project['motions'];
  },
): Promise<ArrayBuffer> {
  const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
  const scene = await exportScene(bodies, meshes, assets, {
    ...options,
    maxTextureSize: 2048,
  });
  try {
    options.signal?.throwIfAborted();
    scene.root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (!(mat instanceof THREE.MeshStandardMaterial)) continue;
        // For dielectric materials (metalness === 0), glTF multiplies blue channel by 0,
        // so aliasing metalnessMap = roughnessMap avoids GLTFExporter creating a brand-new
        // uncached canvas PNG per material while keeping PBR output 100% identical.
        if (!mat.metalnessMap && mat.roughnessMap && mat.metalness === 0) {
          mat.metalnessMap = mat.roughnessMap;
        }
        const opaque = !mat.transparent && !mat.alphaMap && mat.alphaTest === 0;
        if (mat.map && opaque) mat.map.userData.mimeType = 'image/jpeg';
        if (mat.normalMap) mat.normalMap.userData.mimeType = 'image/jpeg';
        if (mat.roughnessMap && mat.metalnessMap === mat.roughnessMap) {
          mat.roughnessMap.userData.mimeType = 'image/jpeg';
        }
      }
    });
    const buffer = (await new GLTFExporter().parseAsync(scene.root, {
      binary: true,
      animations: scene.animations,
      maxTextureSize: 2048,
    })) as ArrayBuffer;
    options.signal?.throwIfAborted();
    return buffer;
  } finally {
    scene.release();
  }
}

/** Upload scene + job to the local GPU bridge, stream live progress/preview, and return final Blob. */
export async function runLocalGpuRender(
  project: Project,
  meshes: BodyMesh[],
  data: AnimationData,
  clip: AnimationClip,
  settings: AnimationRenderSettings,
  plan: { frames: number; time: (index: number) => number },
  format: 'mp4' | 'png',
  safeName: string,
  signal: AbortSignal,
  onProgress: (progress: LocalBridgeProgress) => void,
  onPreviewCanvas?: (canvas: HTMLCanvasElement, frame: number) => void,
  testTime?: number,
  baseUrl = DEFAULT_LOCAL_BRIDGE_URL,
): Promise<{ blob: Blob; filename: string; mime: string; diagnostics?: Record<string, unknown> }> {
  signal.throwIfAborted();
  // Match createRenderScene: only render visible bodies that have triangle geometry.
  const meshesById = new Map(meshes.map((m) => [m.id, m]));
  const visibleBodies = project.bodies.filter(
    (b) => bodyVisible(b, project.groups) && (meshesById.get(b.id)?.triangles.length ?? 0) > 0,
  );
  const sceneHash = computeSceneCacheKey(
    visibleBodies,
    meshesById,
    project.assets,
    clip,
    project.groups,
    project.motions,
  );
  const hasCachedGlb = await checkBridgeSceneCache(baseUrl, sceneHash, signal);
  signal.throwIfAborted();

  let glbBuffer: ArrayBuffer = new ArrayBuffer(0);
  if (hasCachedGlb) {
    onProgress({
      stage: 'preparing',
      message: 'Käytetään GPU-välimuistissa olevaa 3D-mallia (pikakäynnistys)',
    });
  } else {
    onProgress({
      stage: 'preparing',
      message: 'Pakataan 3D-mallia ja materiaaleja GPU-kiihdyttimelle',
    });
    glbBuffer = await exportBridgeGlb(visibleBodies, meshes, project.assets, {
      signal,
      animation: clip.tracks.length ? { ...data, clips: [clip] } : undefined,
      groups: project.groups,
      motions: clip.tracks.length ? project.motions : undefined,
    });
    signal.throwIfAborted();
  }

  const jobSpec = buildLocalBridgeJobSpec(
    project,
    meshes,
    data,
    clip,
    settings,
    plan,
    format,
    safeName,
    testTime,
    sceneHash,
  );

  const submitJob = async (glb: ArrayBuffer) => {
    // Zero-copy Blob framing avoids doubling RAM on large multi-hundred-part rooms.
    const jsonBytes = new TextEncoder().encode(JSON.stringify(jobSpec));
    const header = new Uint8Array(4);
    new DataView(header.buffer).setUint32(0, jsonBytes.byteLength, false);
    const payload = new Blob([header, jsonBytes, glb], { type: 'application/octet-stream' });
    return fetch(`${baseUrl}/jobs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: payload,
      signal,
    });
  };

  onProgress({
    stage: 'preparing',
    message:
      glbBuffer.byteLength > 0
        ? 'Lähetetään mallia paikalliselle näytönohjaimelle'
        : 'Käynnistetään GPU-renderöintiä välimuistista',
  });
  let startResp = await submitJob(glbBuffer);
  if (startResp.status === 409 && glbBuffer.byteLength === 0) {
    const err = (await startResp.json().catch(() => ({}))) as { error?: string };
    if (err.error === 'GLB_CACHE_MISS') {
      onProgress({
        stage: 'preparing',
        message: 'Pakataan 3D-mallia ja materiaaleja GPU-kiihdyttimelle',
      });
      glbBuffer = await exportBridgeGlb(visibleBodies, meshes, project.assets, {
        signal,
        animation: clip.tracks.length ? { ...data, clips: [clip] } : undefined,
        groups: project.groups,
        motions: clip.tracks.length ? project.motions : undefined,
      });
      signal.throwIfAborted();
      startResp = await submitJob(glbBuffer);
    } else {
      throw new Error(err.error || 'Toinen GPU-renderöinti on jo käynnissä.');
    }
  }
  if (!startResp.ok) {
    const err = (await startResp.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Paikallinen GPU-kiihdytin hylkäsi työn.');
  }
  const { id } = (await startResp.json()) as { id: string };

  const previewCanvas = document.createElement('canvas');
  let lastPreviewVersion = -1;
  const loadPreview = async (version: number, frame: number) => {
    if (!onPreviewCanvas || version <= lastPreviewVersion) return;
    lastPreviewVersion = version;
    try {
      const resp = await fetch(`${baseUrl}/jobs/${id}/preview?v=${version}`, {
        cache: 'no-store',
        signal,
      });
      if (!resp.ok) return;
      const bitmap = await createImageBitmap(await resp.blob());
      previewCanvas.width = bitmap.width;
      previewCanvas.height = bitmap.height;
      previewCanvas.getContext('2d')?.drawImage(bitmap, 0, 0);
      bitmap.close();
      onPreviewCanvas(previewCanvas, frame);
    } catch {}
  };

  let doneDiagnostics: Record<string, unknown> | undefined;
  await new Promise<void>((resolve, reject) => {
    const events = new EventSource(`${baseUrl}/jobs/${id}/events`);
    const onAbort = () => {
      events.close();
      void fetch(`${baseUrl}/jobs/${id}/cancel`, { method: 'POST' }).catch(() => {});
      reject(new DOMException('Renderöinti keskeytettiin.', 'AbortError'));
    };
    if (signal.aborted) {
      onAbort();
      return;
    }
    signal.addEventListener('abort', onAbort, { once: true });

    events.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data) as LocalBridgeProgress;
        onProgress(msg);
        if (msg.previewVersion && msg.previewVersion > lastPreviewVersion) {
          void loadPreview(msg.previewVersion, Math.max(0, (msg.frame ?? 1) - 1));
        }
        if (msg.stage === 'done' && msg.resultReady) {
          doneDiagnostics = msg.diagnostics;
          signal.removeEventListener('abort', onAbort);
          events.close();
          resolve();
        } else if (msg.stage === 'error') {
          signal.removeEventListener('abort', onAbort);
          events.close();
          reject(new Error(msg.error || msg.message || 'GPU-renderöinti epäonnistui.'));
        } else if (msg.stage === 'cancelled') {
          signal.removeEventListener('abort', onAbort);
          events.close();
          reject(new DOMException('Renderöinti keskeytettiin.', 'AbortError'));
        }
      } catch {}
    };
    events.onerror = () => {
      if (signal.aborted) return;
      signal.removeEventListener('abort', onAbort);
      events.close();
      reject(new Error('Yhteys paikalliseen GPU-kiihdyttimeen katkesi.'));
    };
  });

  signal.throwIfAborted();
  onProgress({ stage: 'encoding', message: 'Ladataan valmista tiedostoa selaimelle' });
  const resultResp = await fetch(`${baseUrl}/jobs/${id}/result`, { signal });
  if (!resultResp.ok) throw new Error('Valmiin tiedoston nouto epäonnistui.');
  const blob = await resultResp.blob();
  const mime = resultResp.headers.get('Content-Type') || 'application/octet-stream';
  const defaultExt = testTime !== undefined ? 'png' : format === 'mp4' ? 'mp4' : 'zip';
  const filename =
    testTime !== undefined
      ? `${safeName}-${testTime.toFixed(2)}s.png`
      : format === 'mp4'
        ? `${safeName}.mp4`
        : `${safeName}-png.${defaultExt}`;
  return { blob, filename, mime, diagnostics: doneDiagnostics };
}
