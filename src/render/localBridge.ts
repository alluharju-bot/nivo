import * as THREE from 'three';
import type { BodyMesh } from '../cad/protocol';
import type { AnimationClip, AnimationData } from '../model/animation';
import { evaluateAnimation } from '../model/animation';
import { evaluateCamera } from '../model/cameraAnimation';
import { defaultAppearance, emissionSettings } from '../model/materials';
import { bounds, type Body, type Project } from '../model/project';
import type { RenderView } from '../model/renderViews';
import { bodyVisible } from '../model/transforms';
import { exportScene } from '../exchange/exportScene';
import {
  classifyAnimationFrames,
  type AnimationRenderSettings,
  type GpuDenoiserMode,
} from './animationRender';
import { partEmitterGroups } from './faceMaterials';
import { studioOffsets, sunDefaults, sunDirection } from './lighting';
import { createTraceLights, resolvePointLights, spotEmitterFrame } from './lights';
import { renderDefaults, type RenderSettings } from './scene';

export const DEFAULT_LOCAL_BRIDGE_URL = 'http://127.0.0.1:47291';
const STORAGE_URL_KEY = 'nivo.gpuBridgeUrl';
const STORAGE_TOKEN_KEY = 'nivo.gpuBridgeToken';

export type LocalBridgeConfig = {
  url: string;
  token: string;
};

export function normalizeBridgeUrl(raw?: string): string {
  const trimmed = (raw ?? '').trim().replace(/\/+$/, '');
  if (!trimmed) return DEFAULT_LOCAL_BRIDGE_URL;
  if (!/^https?:\/\//i.test(trimmed)) return `http://${trimmed}`;
  return trimmed;
}

export function getLocalBridgeConfig(): LocalBridgeConfig {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return {
        url: normalizeBridgeUrl(window.localStorage.getItem(STORAGE_URL_KEY) || ''),
        token: (window.localStorage.getItem(STORAGE_TOKEN_KEY) || '').trim(),
      };
    }
  } catch {}
  return { url: DEFAULT_LOCAL_BRIDGE_URL, token: '' };
}

export function setLocalBridgeConfig(config: Partial<LocalBridgeConfig>): LocalBridgeConfig {
  const current = getLocalBridgeConfig();
  const next: LocalBridgeConfig = {
    url: config.url !== undefined ? normalizeBridgeUrl(config.url) : current.url,
    token: config.token !== undefined ? config.token.trim() : current.token,
  };
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (next.url === DEFAULT_LOCAL_BRIDGE_URL) window.localStorage.removeItem(STORAGE_URL_KEY);
      else window.localStorage.setItem(STORAGE_URL_KEY, next.url);
      if (!next.token) window.localStorage.removeItem(STORAGE_TOKEN_KEY);
      else window.localStorage.setItem(STORAGE_TOKEN_KEY, next.token);
    }
  } catch {}
  return next;
}

function bridgeAuthHeaders(token?: string): Record<string, string> {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function withBridgeToken(url: string, token?: string): string {
  if (!token) return url;
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}token=${encodeURIComponent(token)}`;
}

async function bridgeConnectionHelp(baseUrl: string): Promise<string> {
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    return 'Tarkista GPU-sillan osoite kohdasta Etä-GPU / mobiiliyhteys.';
  }
  const loopback = /^(localhost|127\.[\d.]+|\[::1\])$/i.test(url.hostname);
  const permissionHelp =
    'Salli Nivon sivusto-oikeuksissa yhteys paikalliseen laitteeseen tai lähiverkkoon ja tarkista GPU-yhteys uudelleen.';
  let permissionGranted = false;
  for (const name of [loopback ? 'loopback-network' : 'local-network', 'local-network-access']) {
    try {
      const { state } = await navigator.permissions.query({ name: name as PermissionName });
      if (state === 'denied') return 'Selain estää paikallisen verkkoyhteyden. ' + permissionHelp;
      permissionGranted = state === 'granted';
      break;
    } catch {
      // Older browsers may support only the combined permission, or neither name.
    }
  }
  const serviceHelp = loopback
    ? 'Tarkista, että npm run render:gpu on käynnissä tällä koneella.'
    : 'Tarkista GPU-palvelimen osoite ja yhteys siihen.';
  return `Yhteysosoite on ${url.origin}. ${serviceHelp} ${permissionGranted ? 'Tarkista GPU-yhteys uudelleen.' : permissionHelp}`;
}

async function bridgeTransfer<T>(
  transfer: () => Promise<T>,
  stage: string,
  baseUrl: string,
  signal: AbortSignal,
): Promise<T> {
  try {
    return await transfer();
  } catch (error) {
    signal.throwIfAborted();
    if (
      !(error instanceof TypeError) &&
      !(error instanceof DOMException && error.name === 'NetworkError')
    )
      throw error;
    throw new Error(`${stage} ${await bridgeConnectionHelp(baseUrl)}`, { cause: error });
  }
}

export type LocalBridgeHealth = {
  ok: boolean;
  version?: number;
  capabilities?: string[];
  maxUploadBytes?: number;
  canFinish?: boolean;
  authRequired?: boolean;
  lanMode?: boolean;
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

export type BridgeAreaLightSpec = {
  id: string;
  bodyId: string;
  shape: 'RECTANGLE' | 'DISK';
  position: number[];
  direction: number[];
  up: number[];
  width: number;
  height: number;
  color: string;
  intensity: number;
};

export type BridgeSpotLightSpec = {
  id: string;
  bodyId: string;
  position: number[];
  direction: number[];
  angleDeg: number;
  penumbra: number;
  color: string;
  intensity: number;
};

/** Probe whether a user's local (or LAN-configured) Nivo GPU Accelerator bridge is running. */
export async function detectLocalGpuBridge(
  baseUrl?: string,
  timeoutMs = 15000,
  token?: string,
): Promise<LocalBridgeHealth> {
  const cfg = getLocalBridgeConfig();
  const targetUrl = normalizeBridgeUrl(baseUrl ?? cfg.url);
  const authToken = token ?? cfg.token;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${targetUrl}/health`, {
      signal: controller.signal,
      cache: 'no-store',
      headers: bridgeAuthHeaders(authToken),
    });
    if (response.status === 401) {
      return {
        ok: false,
        authRequired: true,
        error: 'Parituskoodi (token) puuttuu tai on virheellinen.',
      };
    }
    if (!response.ok)
      return {
        ok: false,
        error: `GPU-palvelin vastasi HTTP-virheellä ${response.status}. Tarkista GPU-sillan osoite.`,
      };
    const info = await response.json().catch(() => null);
    if (typeof info?.ok !== 'boolean')
      return {
        ok: false,
        error: 'Osoitteesta ei saatu Nivon GPU-palvelimen tilatietoja. Tarkista GPU-sillan osoite.',
      };
    return info as LocalBridgeHealth;
  } catch {
    const reason = controller.signal.aborted
      ? 'GPU-yhteyden tarkistus aikakatkaistiin.'
      : 'GPU-palvelimeen ei saatu yhteyttä.';
    return { ok: false, error: `${reason} ${await bridgeConnectionHelp(targetUrl)}` };
  } finally {
    clearTimeout(timer);
  }
}

export async function checkBridgeUploadSize(bytes: number, baseUrl: string, token: string) {
  const mib = 1024 ** 2;
  // Every existing bridge accepts up to 512 MiB. Only larger jobs need to negotiate.
  if (bytes <= 512 * mib) return;
  const bridge = await detectLocalGpuBridge(baseUrl, undefined, token);
  if (!bridge.ok) throw new Error(bridge.error || 'Tarkista GPU-yhteys ja yritä uudelleen.');
  const size = Math.ceil(bytes / mib);
  const limit = bridge.maxUploadBytes;
  if (typeof limit !== 'number' || !Number.isSafeInteger(limit) || limit <= 0)
    throw new Error(
      `Mallipaketti on ${size} MiB. Käynnissä olevan GPU-palvelun raja on 512 MiB. Päivitä Nivo GPU-koneella ja käynnistä palvelu uudelleen komennolla npm run render:gpu.`,
    );
  if (bytes > limit)
    throw new Error(
      `Mallipaketti on ${size} MiB. GPU-palvelun raja on ${Math.floor(limit / mib)} MiB. Pienennä mallia tai tekstuureja ja yritä uudelleen.`,
    );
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
 * local GPU bridge can reuse cached geometry/textures across test renders,
 * still renders, and animation runs when no geometry, material, or object track changed. */
export function computeSceneCacheKey(
  visibleBodies: Project['bodies'],
  meshesById: Map<string, BodyMesh>,
  assets: Project['assets'],
  clip?: AnimationClip,
  groups?: Project['groups'],
  motions?: Project['motions'],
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
  feed('nivo-glb-v3|');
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
  if (clip?.tracks.length) {
    feed(`tracks:${JSON.stringify(clip.tracks)}|`);
    feed(`groups:${JSON.stringify(groups ?? null)}|`);
    feed(`motions:${JSON.stringify(motions ?? null)}|`);
  }
  return `s_${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

/** Check whether the local GPU bridge already holds the GLB for this scene key. */
async function checkBridgeSceneCache(
  baseUrl: string,
  sceneHash: string,
  token?: string,
  signal?: AbortSignal,
): Promise<boolean> {
  try {
    const resp = await fetch(`${baseUrl}/scenes/${encodeURIComponent(sceneHash)}`, {
      cache: 'no-store',
      headers: bridgeAuthHeaders(token),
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

/** Extract exact Nivo studio lighting, sun, spotlights (including painted faces),
 * and analytic surface LED AREA/DISK lights for Cycles. */
export function buildBridgeLighting(
  visibleBodies: Body[],
  meshesById: Map<string, BodyMesh>,
  renderSettings: RenderSettings,
) {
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

  const spotLights: BridgeSpotLightSpec[] = [];
  const areaLights: BridgeAreaLightSpec[] = [];
  const analyticEmitterBodyIds: string[] = [];

  for (const body of visibleBodies) {
    const meshData = meshesById.get(body.id);
    if (!meshData?.triangles.length) continue;
    const fullGeom = new THREE.BufferGeometry();
    fullGeom.setAttribute('position', new THREE.Float32BufferAttribute(meshData.vertices, 3));
    fullGeom.setAttribute('normal', new THREE.Float32BufferAttribute(meshData.normals, 3));
    fullGeom.setIndex(meshData.triangles);

    try {
      const emitterGroups = partEmitterGroups(fullGeom, body, meshData);
      if (!emitterGroups.length) continue;

      let surfaceRangeCount = 0;
      let analyticSurfaceRangeCount = 0;
      let spotIdx = 0;
      let areaIdx = 0;

      for (const range of emitterGroups) {
        const emission = emissionSettings(
          range.source.appearance ?? defaultAppearance(range.source.material),
          range.source.color,
        );
        if (!emission.enabled || emission.intensity <= 0) continue;

        const emitter = new THREE.BufferGeometry();
        const verts = new Float32Array(range.indices.length * 3);
        const norms = new Float32Array(range.indices.length * 3);
        for (let i = 0; i < range.indices.length; i++) {
          const vi = range.indices[i] * 3;
          verts[i * 3] = meshData.vertices[vi];
          verts[i * 3 + 1] = meshData.vertices[vi + 1];
          verts[i * 3 + 2] = meshData.vertices[vi + 2];
          norms[i * 3] = meshData.normals[vi];
          norms[i * 3 + 1] = meshData.normals[vi + 1];
          norms[i * 3 + 2] = meshData.normals[vi + 2];
        }
        emitter.setAttribute('position', new THREE.BufferAttribute(verts, 3));
        emitter.setAttribute('normal', new THREE.BufferAttribute(norms, 3));

        try {
          if (emission.type === 'spot') {
            const frame = spotEmitterFrame(range.source, emitter, emission);
            spotLights.push({
              id: `spot-${body.id}-${spotIdx++}`,
              bodyId: body.id,
              position: frame.position.clone().multiplyScalar(0.001).toArray(),
              direction: frame.direction.clone().normalize().toArray(),
              angleDeg: emission.angle,
              penumbra: 0.35,
              color: emission.color,
              intensity: emission.intensity,
            });
          } else {
            surfaceRangeCount++;
            const traceGroup = createTraceLights(range.source, emitter);
            if (traceGroup.children.length > 0) {
              analyticSurfaceRangeCount++;
              for (const child of traceGroup.children) {
                if (!(child instanceof THREE.RectAreaLight)) continue;
                const isCircular = Boolean((child as { isCircular?: boolean }).isCircular);
                const dir = new THREE.Vector3(0, 0, -1)
                  .applyQuaternion(child.quaternion)
                  .normalize();
                const up = new THREE.Vector3(0, 1, 0).applyQuaternion(child.quaternion).normalize();
                areaLights.push({
                  id: `area-${body.id}-${areaIdx++}`,
                  bodyId: body.id,
                  shape: isCircular ? 'DISK' : 'RECTANGLE',
                  position: child.position.clone().multiplyScalar(0.001).toArray(),
                  direction: dir.toArray(),
                  up: up.toArray(),
                  width: Math.max(0.002, child.width * 0.001),
                  height: Math.max(0.002, child.height * 0.001),
                  color: emission.color,
                  intensity: emission.intensity,
                });
              }
            }
          }
        } finally {
          emitter.dispose();
        }
      }

      // Only suppress diffuse mesh emission if ALL surface emitter ranges on this body
      // were promoted to analytic Cycles AREA/DISK lights.
      if (surfaceRangeCount > 0 && analyticSurfaceRangeCount === surfaceRangeCount) {
        analyticEmitterBodyIds.push(body.id);
      }
    } finally {
      fullGeom.dispose();
    }
  }

  return {
    backgroundColor: bgColor,
    environmentIntensity: envIntensity,
    lightRotation: renderSettings.lightRotation ?? 0,
    shadows: renderSettings.shadows ?? true,
    studioPanels,
    sun,
    pointLights: resolvePointLights(renderSettings.pointLights ?? [], visibleBodies)
      .filter((light) => light.power > 0)
      .map((light) => ({
        bodyId: light.fixtureId,
        position: new THREE.Vector3(...light.position).multiplyScalar(0.001).toArray(),
        color: light.color,
        intensity: light.power,
      })),
    spotLights,
    areaLights,
    analyticEmitterBodyIds,
    floor: {
      visible: renderSettings.ground ?? true,
      color: bgColor,
      position: [center.x * 0.001, center.y * 0.001, (box.min[2] - extent * 0.001) * 0.001],
      size: extent * 40 * 0.001,
    },
  };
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
  const lighting = buildBridgeLighting(visibleBodies, meshesById, renderSettings);

  const dynamicLightBodyIds = new Set([
    ...lighting.pointLights.flatMap((point) => (point.bodyId ? [point.bodyId] : [])),
    ...lighting.spotLights.map((s) => s.bodyId),
    ...lighting.areaLights.map((a) => a.bodyId),
  ]);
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
    if (dynamicLightBodyIds.size && reuseOf === null) {
      const { bodyMatrices } = evaluateAnimation(data, clip, t);
      for (const bid of dynamicLightBodyIds) {
        const m = bodyMatrices.get(bid);
        if (m) lightMatrices[bid] = Array.from(m.elements);
      }
    }
    const halfStep = 0.5 / settings.fps;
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
    const frameSamples =
      kind === 'moving' && settings.motionSamples && settings.motionSamples !== settings.samples
        ? settings.motionSamples
        : undefined;
    return {
      index: i,
      time: t,
      reuseOf,
      moving: kind === 'moving',
      samples: frameSamples,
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
    version: 3,
    sceneHash,
    name,
    width: settings.width,
    height: settings.height,
    fps: settings.fps,
    samples: settings.samples,
    bounces: settings.bounces ?? 8,
    denoise: settings.denoise,
    denoiser: settings.denoiser ?? 'oidn-accurate',
    animatedSeed: false,
    archGlass: true,
    agxContrast: true,
    bloom: settings.bloom ?? true,
    fastGi: settings.fastGi ?? false,
    motionBlur: settings.motionBlur ?? false,
    dof: settings.dof ?? false,
    bevelMm: settings.bevelMm ?? 0,
    physicalSky: settings.physicalSky ?? false,
    verticalShift: settings.verticalShift ?? false,
    format: testTime === undefined ? format : 'png',
    exposure: renderSettings.exposure ?? 1,
    look: renderSettings.look ?? 'standard',
    lookStrength: renderSettings.lookStrength ?? 0.5,
    lighting,
    frames,
  };
}

export type LocalGpuStillOptions = {
  bodies: Body[];
  meshes: BodyMesh[];
  assets?: Project['assets'];
  settings: RenderSettings;
  views: {
    name?: string;
    position: [number, number, number];
    target: [number, number, number];
    focalLength: number;
  }[];
  width: number;
  height: number;
  samples: number;
  bounces?: number;
  denoise?: boolean;
  denoiser?: GpuDenoiserMode;
  bloom?: boolean;
  fastGi?: boolean;
  dof?: boolean;
  bevelMm?: number;
  physicalSky?: boolean;
  verticalShift?: boolean;
  name: string;
};

/** Build a Cycles v3 job spec for one or more high-resolution still views from RenderStage. */
export function buildLocalBridgeStillJobSpec(options: LocalGpuStillOptions, sceneHash?: string) {
  const meshesById = new Map(options.meshes.map((m) => [m.id, m]));
  const visibleBodies = options.bodies.filter(
    (b) => (meshesById.get(b.id)?.triangles.length ?? 0) > 0,
  );
  const lighting = buildBridgeLighting(visibleBodies, meshesById, options.settings);
  const usedNames = new Set<string>();
  const frames = options.views.map((view, idx) => {
    const rawSlug = (view.name || `view-${idx + 1}`)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9äöå_-]+/gi, '-')
      .replace(/^-+|-+$/g, '');
    let fname = `${String(idx + 1).padStart(2, '0')}-${rawSlug || 'kuva'}.png`;
    while (usedNames.has(fname))
      fname = `${String(idx + 1).padStart(2, '0')}-${idx}-${rawSlug || 'kuva'}.png`;
    usedNames.add(fname);
    return {
      index: idx,
      time: 0,
      reuseOf: null as number | null,
      moving: false,
      filename: options.views.length > 1 ? fname : undefined,
      camera: {
        position: [...view.position],
        target: [...view.target],
        focalLength: view.focalLength,
      },
    };
  });

  return {
    version: 3,
    sceneHash,
    name: options.name,
    width: options.width,
    height: options.height,
    fps: 24,
    samples: options.samples,
    bounces: options.bounces ?? 8,
    denoise: options.denoise ?? true,
    denoiser: options.denoiser ?? 'oidn-accurate',
    animatedSeed: false,
    archGlass: true,
    agxContrast: true,
    bloom: options.bloom ?? true,
    fastGi: options.fastGi ?? false,
    motionBlur: false,
    dof: options.dof ?? false,
    bevelMm: options.bevelMm ?? 1.0,
    physicalSky: options.physicalSky ?? true,
    verticalShift: options.verticalShift ?? false,
    format: 'png' as const,
    exposure: options.settings.exposure ?? 1,
    look: options.settings.look ?? 'standard',
    lookStrength: options.settings.lookStrength ?? 0.5,
    lighting,
    frames,
  };
}

/** Build a compact GLB for the local Cycles GPU bridge: deduplicates
 * roughnessMap/metalnessMap merges on dielectric materials (metalness === 0)
 * and JPEG-encodes ONLY opaque diffuse/color textures while keeping tangent-space
 * normal maps and roughness maps lossless PNG so glossy reflections stay crisp. */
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
        // JPEG-compress only opaque color maps; keep normal & roughness maps lossless PNG
        // so 8x8 DCT blocks never distort reflections or wood/metal micro-detail.
        if (mat.map && opaque) mat.map.userData.mimeType = 'image/jpeg';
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

/** Shared transport helper: uploads (or reuses cached) GLB, streams SSE progress & preview, returns result Blob. */
async function executeBridgeJob(params: {
  visibleBodies: Body[];
  meshes: BodyMesh[];
  assets?: Project['assets'];
  sceneHash: string;
  jobSpec: Record<string, unknown>;
  exportOptions?: {
    animation?: AnimationData;
    groups?: Project['groups'];
    motions?: Project['motions'];
  };
  defaultFilename: string;
  signal: AbortSignal;
  onProgress: (progress: LocalBridgeProgress) => void;
  onPreviewCanvas?: (canvas: HTMLCanvasElement, frame: number) => void;
  baseUrl?: string;
  token?: string;
  onFinishReady?: (finish: () => Promise<void>) => void;
}): Promise<{
  blob: Blob;
  filename: string;
  mime: string;
  framesWritten?: number;
  diagnostics?: Record<string, unknown>;
}> {
  const {
    visibleBodies,
    meshes,
    assets,
    sceneHash,
    jobSpec,
    exportOptions,
    defaultFilename,
    signal,
    onProgress,
    onPreviewCanvas,
  } = params;
  const cfg = getLocalBridgeConfig();
  const baseUrl = normalizeBridgeUrl(params.baseUrl ?? cfg.url);
  const token = params.token ?? cfg.token;
  const prepareScene = async () => {
    try {
      return await exportBridgeGlb(visibleBodies, meshes, assets, { signal, ...exportOptions });
    } catch (error) {
      signal.throwIfAborted();
      if (error instanceof TypeError && /fetch|network|load failed/i.test(error.message))
        throw new Error(
          'Mallin pakkaaminen keskeytyi, koska selain ei saanut ladattua renderöintiin tarvittavaa tiedostoa. Tarkista verkkoyhteys, päivitä Nivo ja yritä uudelleen.',
          { cause: error },
        );
      throw error;
    }
  };

  signal.throwIfAborted();
  const hasCachedGlb = await checkBridgeSceneCache(baseUrl, sceneHash, token, signal);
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
    glbBuffer = await prepareScene();
    signal.throwIfAborted();
  }

  const submitJob = async (glb: ArrayBuffer) => {
    // Zero-copy Blob framing avoids doubling RAM on large multi-hundred-part rooms.
    const jsonBytes = new TextEncoder().encode(JSON.stringify(jobSpec));
    const header = new Uint8Array(4);
    new DataView(header.buffer).setUint32(0, jsonBytes.byteLength, false);
    await checkBridgeUploadSize(
      header.byteLength + jsonBytes.byteLength + glb.byteLength,
      baseUrl,
      token,
    );
    signal.throwIfAborted();
    const payload = new Blob([header, jsonBytes, glb], { type: 'application/octet-stream' });
    return bridgeTransfer(
      () =>
        fetch(`${baseUrl}/jobs`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/octet-stream',
            ...bridgeAuthHeaders(token),
          },
          body: payload,
          signal,
        }),
      'Renderöintityön lähetys GPU-palvelimelle epäonnistui.',
      baseUrl,
      signal,
    );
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
      glbBuffer = await prepareScene();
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
  const { id, canFinish } = (await startResp.json()) as { id: string; canFinish?: boolean };
  if (canFinish)
    params.onFinishReady?.(async () => {
      const response = await fetch(`${baseUrl}/jobs/${id}/finish`, {
        method: 'POST',
        headers: bridgeAuthHeaders(token),
        signal,
      });
      if (!response.ok) throw new Error('GPU-työn viimeistelypyyntö epäonnistui.');
    });

  const previewCanvas = document.createElement('canvas');
  let lastPreviewVersion = -1;
  const loadPreview = async (version: number, frame: number) => {
    if (!onPreviewCanvas || version <= lastPreviewVersion) return;
    lastPreviewVersion = version;
    try {
      const resp = await fetch(
        withBridgeToken(`${baseUrl}/jobs/${id}/preview?v=${version}`, token),
        {
          cache: 'no-store',
          headers: bridgeAuthHeaders(token),
          signal,
        },
      );
      if (!resp.ok) return;
      const bitmap = await createImageBitmap(await resp.blob());
      previewCanvas.width = bitmap.width;
      previewCanvas.height = bitmap.height;
      previewCanvas.getContext('2d')?.drawImage(bitmap, 0, 0);
      bitmap.close();
      onPreviewCanvas(previewCanvas, frame);
    } catch {}
  };

  let framesWritten: number | undefined;
  let doneDiagnostics: Record<string, unknown> | undefined;
  await new Promise<void>((resolve, reject) => {
    const events = new EventSource(withBridgeToken(`${baseUrl}/jobs/${id}/events`, token));
    const onAbort = () => {
      events.close();
      void fetch(`${baseUrl}/jobs/${id}/cancel`, {
        method: 'POST',
        headers: bridgeAuthHeaders(token),
      }).catch(() => {});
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
          framesWritten = msg.frame;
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
      void bridgeConnectionHelp(baseUrl).then((help) =>
        reject(new Error(`GPU-renderöinnin seuranta katkesi. ${help}`)),
      );
    };
  });

  signal.throwIfAborted();
  onProgress({ stage: 'encoding', message: 'Ladataan valmista tiedostoa selaimelle' });
  const { blob, mime } = await bridgeTransfer(
    async () => {
      const resultResp = await fetch(withBridgeToken(`${baseUrl}/jobs/${id}/result`, token), {
        headers: bridgeAuthHeaders(token),
        signal,
      });
      if (!resultResp.ok)
        throw new Error(`Valmiin tiedoston nouto epäonnistui (HTTP ${resultResp.status}).`);
      return {
        blob: await resultResp.blob(),
        mime: resultResp.headers.get('Content-Type') || 'application/octet-stream',
      };
    },
    'Renderöinti valmistui, mutta tiedoston lataus GPU-palvelimelta epäonnistui.',
    baseUrl,
    signal,
  );
  const filename =
    mime === 'video/mp4'
      ? defaultFilename.replace(/-png\.zip$/, '.mp4')
      : mime === 'image/png'
        ? defaultFilename.replace(/(?:-png\.zip|\.mp4)$/, '.png')
        : defaultFilename;
  return { blob, filename, mime, framesWritten, diagnostics: doneDiagnostics };
}

/** Upload scene + animation job to the local GPU bridge, stream live progress/preview, and return final Blob. */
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
  baseUrl?: string,
  onFinishReady?: (finish: () => Promise<void>) => void,
): Promise<{
  blob: Blob;
  filename: string;
  mime: string;
  framesWritten?: number;
  diagnostics?: Record<string, unknown>;
}> {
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
  const defaultFilename =
    testTime !== undefined
      ? `${safeName}-${testTime.toFixed(2)}s.png`
      : format === 'mp4'
        ? `${safeName}.mp4`
        : `${safeName}-png.zip`;

  return executeBridgeJob({
    visibleBodies,
    meshes,
    assets: project.assets,
    sceneHash,
    jobSpec,
    exportOptions: {
      animation: clip.tracks.length ? { ...data, clips: [clip] } : undefined,
      groups: project.groups,
      motions: clip.tracks.length ? project.motions : undefined,
    },
    defaultFilename,
    signal,
    onProgress,
    onPreviewCanvas,
    onFinishReady,
    baseUrl,
  });
}

/** Render one still image (PNG) or batch of saved RenderViews (ZIP of PNGs) on the local/LAN RTX GPU bridge. */
export async function runLocalGpuStillRender(
  options: LocalGpuStillOptions,
  signal: AbortSignal,
  onProgress: (progress: LocalBridgeProgress) => void,
  onPreviewCanvas?: (canvas: HTMLCanvasElement, frame: number) => void,
  baseUrl?: string,
): Promise<{
  blob: Blob;
  filename: string;
  mime: string;
  framesWritten?: number;
  diagnostics?: Record<string, unknown>;
}> {
  const meshesById = new Map(options.meshes.map((m) => [m.id, m]));
  const visibleBodies = options.bodies.filter(
    (b) => (meshesById.get(b.id)?.triangles.length ?? 0) > 0,
  );
  const sceneHash = computeSceneCacheKey(visibleBodies, meshesById, options.assets);
  const jobSpec = buildLocalBridgeStillJobSpec(options, sceneHash);
  const defaultFilename =
    options.views.length > 1 ? `${options.name}-kuvakulmat.zip` : `${options.name}-rtx.png`;

  return executeBridgeJob({
    visibleBodies,
    meshes: options.meshes,
    assets: options.assets,
    sceneHash,
    jobSpec,
    defaultFilename,
    signal,
    onProgress,
    onPreviewCanvas,
    baseUrl,
  });
}

export type { RenderView };
