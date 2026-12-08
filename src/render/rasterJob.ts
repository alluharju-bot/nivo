import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import type { RenderSnapshot } from './snapshot';
import { imageLook } from './imageLook';
import { prepareWithin } from './tracePreparation';
import { yieldRenderWork } from './renderYield';
import { stillFrameTracker } from './stillFrame';
import {
  yieldRenderUI,
  type RenderFramePreview,
  type RenderFrameTiming,
  type RenderJobProgress,
} from './traceJob';
import { bindPreviewShadowsOnce } from './materials';
import { screenVertex } from './traceDenoise';

export type RasterJobOptions = {
  width: number;
  reuseStillFrames?: boolean;
  supersample?: 1 | 1.5 | 2;
  shouldFinish?: () => boolean;
  skipFrames?: ReadonlySet<number>;
};

/** Fast GPU PBR animation renderer using the scene's shadowed preview lighting,
 * HDRI/PMREM environment and optional supersampling. Renders Full HD frames in
 * milliseconds while sharing the exact same animation clock and MP4/PNG output. */
export async function renderRasterFrames(
  snapshot: RenderSnapshot,
  options: RasterJobOptions,
  signal: AbortSignal,
  onProgress: (progress: RenderJobProgress) => void,
  frames: number,
  applyFrame: (index: number) => boolean,
  saveFrame: (canvas: HTMLCanvasElement, index: number) => Promise<void>,
  onPreview?: (canvas: HTMLCanvasElement, preview: RenderFramePreview) => void,
): Promise<void> {
  let renderer: THREE.WebGLRenderer | undefined;
  let fallbackEnv: THREE.WebGLRenderTarget | undefined;
  let supersampleTarget: THREE.WebGLRenderTarget | undefined;
  let blitQuad: FullScreenQuad | undefined;
  let blitMaterial: THREE.ShaderMaterial | undefined;
  const { width } = options;
  const height = Math.max(1, Math.round(width / snapshot.aspect));
  const started = performance.now();
  const look = imageLook(snapshot.look);
  let sceneUpdates = 0,
    cameraUpdates = 0,
    reusedFrames = 0,
    sceneUpdateMs = 0;
  const recentFrames: RenderFrameTiming[] = [];
  let frame = 0;
  let frameRendered = false;
  const check = () => {
    if (signal.aborted) throw new DOMException('Renderöinti keskeytettiin.', 'AbortError');
  };
  const report = (phase: RenderJobProgress['phase'], detail?: string) =>
    onProgress({
      phase,
      detail,
      samples: frameRendered ? 1 : 0,
      target: 1,
      elapsed: (performance.now() - started) / 1000,
      width,
      height,
      frame,
      frames,
      diagnostics: {
        backend: 'WebGL2-Raster',
        temporal: { enabled: false, bytes: 0, accumulatedFrames: 0 },
        width,
        height,
        targetSamples: 1,
        bounces: 0,
        sceneUpdates,
        cameraUpdates,
        reusedFrames,
        sceneUpdateMs,
        textureBytes: 0,
        gpuTimer: false,
        timing: {
          elapsedMs: performance.now() - started,
          firstFrameMs: recentFrames[0]?.samplingMs,
          stages: [],
          compilations: [],
          errors: [],
        },
        recentFrames: [...recentFrames],
      },
    });
  try {
    check();
    if (
      !Number.isInteger(width) ||
      width < 64 ||
      width > 4096 ||
      !Number.isInteger(frames) ||
      frames < 1 ||
      frames > 216000 ||
      !Number.isFinite(height) ||
      height > 4096 ||
      width * height > 12_000_000
    )
      throw new Error('Kuvan koko tai ruutumäärä on liian suuri.');
    report('preparing', 'Valmistellaan nopeaa PBR-renderöintiä');
    await yieldRenderUI(signal);
    check();
    renderer = new THREE.WebGLRenderer({
      preserveDrawingBuffer: true,
      antialias: true,
      powerPreference: 'high-performance',
    });
    if (Math.max(width, height) > renderer.capabilities.maxTextureSize)
      throw new Error('Näytönohjain ei tue valittua kuvakokoa.');
    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    renderer.toneMapping = snapshot.toneMapping;
    renderer.toneMappingExposure = snapshot.exposure;
    renderer.shadowMap.enabled = snapshot.shadows ?? true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;

    const sceneBox = new THREE.Box3().setFromObject(snapshot.scene);
    const sceneSize = sceneBox.isEmpty() ? 1000 : sceneBox.getSize(new THREE.Vector3()).length();
    const rasterNear = Math.max(0.5, Math.min(10, sceneSize * 0.0005));
    const rasterFar = Math.max(5000, sceneSize * 20);
    const tuneRasterCamera = () => {
      if (snapshot.camera instanceof THREE.PerspectiveCamera) {
        snapshot.camera.near = rasterNear;
        snapshot.camera.far = Math.max(rasterFar, snapshot.camera.position.length() * 4);
        snapshot.camera.updateProjectionMatrix();
      }
    };
    tuneRasterCamera();

    if (!snapshot.scene.environment) {
      const room = new RoomEnvironment();
      const pmrem = new THREE.PMREMGenerator(renderer);
      fallbackEnv = pmrem.fromScene(room, 0.04);
      snapshot.scene.environment = fallbackEnv.texture;
      room.dispose();
      pmrem.dispose();
    } else {
      // Populate Three r186's PMREM cache before any material draw. Otherwise a
      // nested environment conversion can restore a stale texture-unit cursor and
      // leave too few bindings for rooms with shadowed lights and PBR maps.
      const probeGeometry = new THREE.PlaneGeometry(1, 1);
      const probeMaterial = new THREE.MeshStandardMaterial();
      bindPreviewShadowsOnce(probeMaterial);
      const probe = new THREE.Mesh(probeGeometry, probeMaterial);
      renderer.compile(probe, snapshot.camera, snapshot.scene);
      probeGeometry.dispose();
      probeMaterial.dispose();
    }

    const images = new Set<HTMLImageElement>();
    snapshot.scene.traverse((object) => {
      if (!(object as THREE.Mesh).isMesh) return;
      const material = (object as THREE.Mesh).material;
      for (const m of Array.isArray(material) ? material : [material])
        for (const value of Object.values(m))
          if (value instanceof THREE.Texture && value.image instanceof HTMLImageElement)
            images.add(value.image);
    });
    if (images.size) {
      report('preparing', 'Ladataan materiaaleja ja tekstuureja');
      await yieldRenderUI(signal);
      await prepareWithin(
        Promise.all(
          [...images].map((image) =>
            image.complete && image.naturalWidth ? undefined : image.decode(),
          ),
        ),
        signal,
      );
    }
    check();

    const requestedScale = options.supersample ?? 1;
    const maxDim = renderer.capabilities.maxTextureSize;
    const maxScaleByDim = maxDim / Math.max(width, height);
    const maxScaleByPixels = Math.sqrt(16_777_216 / (width * height));
    const scale = Math.min(requestedScale, maxScaleByDim, maxScaleByPixels);
    if (scale > 1.05) {
      const sw = Math.min(maxDim, Math.round(width * scale));
      const sh = Math.min(maxDim, Math.round(height * scale));
      // Avoid MSAA render targets here: Three.js transmission passes switch FBOs
      // mid-frame and can corrupt resolves on multisampled half-float targets.
      supersampleTarget = new THREE.WebGLRenderTarget(sw, sh, {
        type: THREE.HalfFloatType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: true,
      });
      blitMaterial = new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: { map: { value: null } },
        vertexShader: screenVertex,
        fragmentShader: /* glsl */ `
          varying vec2 vUv;
          uniform sampler2D map;
          void main() {
            gl_FragColor = texture2D(map, vUv);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `,
      });
      blitQuad = new FullScreenQuad(blitMaterial);
    }

    const drawCurrentFrame = () => {
      if (supersampleTarget && blitQuad && blitMaterial) {
        const prev = renderer!.getRenderTarget();
        try {
          renderer!.setRenderTarget(supersampleTarget);
          renderer!.render(snapshot.scene, snapshot.camera);
        } finally {
          renderer!.setRenderTarget(prev);
        }
        if (look.active) look.draw(renderer!, supersampleTarget.texture);
        else {
          blitMaterial.uniforms.map.value = supersampleTarget.texture;
          renderer!.setRenderTarget(null);
          blitQuad.render(renderer!);
        }
      } else {
        look.renderScene(renderer!, snapshot.scene, snapshot.camera, Infinity);
      }
    };

    const stillFrame = stillFrameTracker();
    let hasRenderedCanvas = false;
    let lastYield = performance.now();
    let lastPreview = 0;
    let lastReport = 0;

    for (frame = 0; frame < frames; frame++) {
      if (options.shouldFinish?.()) break;
      check();
      if (renderer.getContext().isContextLost())
        throw new Error('Näytönohjaimen yhteys katkesi. Kokeile pienempää kuvakokoa.');
      if (options.skipFrames?.has(frame)) {
        applyFrame(frame);
        stillFrame(snapshot.camera, false);
        hasRenderedCanvas = false;
        continue;
      }
      const frameStarted = performance.now();
      frameRendered = false;
      const geometryChanged = applyFrame(frame);
      tuneRasterCamera();
      const same = stillFrame(snapshot.camera, geometryChanged);
      if (options.reuseStillFrames && same && hasRenderedCanvas) {
        const writingStarted = performance.now();
        frameRendered = true;
        await saveFrame(renderer.domElement, frame);
        check();
        reusedFrames++;
        recentFrames.push({
          frame,
          reused: true,
          preparationMs: writingStarted - frameStarted,
          samplingMs: 0,
          firstSampleMs: 0,
          finishingMs: 0,
          writingMs: performance.now() - writingStarted,
          pathGpuMs: 0,
          presentationGpuMs: 0,
        });
        if (recentFrames.length > 8) recentFrames.shift();
      } else {
        const updateStart = performance.now();
        if (frame === 0 || geometryChanged) {
          snapshot.scene.updateMatrixWorld(true);
          renderer.shadowMap.needsUpdate = true;
          sceneUpdates++;
          sceneUpdateMs += performance.now() - updateStart;
        } else {
          cameraUpdates++;
        }
        const renderStart = performance.now();
        drawCurrentFrame();
        const renderEnd = performance.now();
        frameRendered = true;
        hasRenderedCanvas = true;
        const writingStarted = performance.now();
        await saveFrame(renderer.domElement, frame);
        check();
        recentFrames.push({
          frame,
          preparationMs: renderStart - frameStarted,
          samplingMs: renderEnd - renderStart,
          firstSampleMs: renderEnd - renderStart,
          finishingMs: 0,
          writingMs: performance.now() - writingStarted,
          pathGpuMs: 0,
          presentationGpuMs: 0,
        });
        if (recentFrames.length > 8) recentFrames.shift();
      }
      const now = performance.now();
      const isEdgeFrame = frame === 0 || frame === frames - 1;
      if (isEdgeFrame || now - lastReport >= 150) {
        report('saving', 'Renderöidään nopeaa PBR-animaatiota');
        lastReport = now;
      }
      if (onPreview && (isEdgeFrame || now - lastPreview >= 200)) {
        onPreview(renderer.domElement, { frame, samples: 1, complete: true });
        lastPreview = now;
      }
      if (isEdgeFrame) {
        await yieldRenderUI(signal);
        lastYield = performance.now();
      } else if (now - lastYield >= 45) {
        await yieldRenderWork(signal);
        lastYield = performance.now();
      }
    }
  } finally {
    blitQuad?.dispose();
    blitMaterial?.dispose();
    supersampleTarget?.dispose();
    fallbackEnv?.dispose();
    look.dispose();
    snapshot.scene.traverse((object) => {
      if (object instanceof THREE.DirectionalLight || object instanceof THREE.SpotLight)
        object.shadow.dispose();
    });
    snapshot.dispose();
    renderer?.dispose();
    renderer?.forceContextLoss();
  }
}
