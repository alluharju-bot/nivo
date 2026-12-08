import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  Scene,
  Group,
  Mesh,
  BoxGeometry,
  MeshStandardMaterial,
  PerspectiveCamera,
  ACESFilmicToneMapping,
} from 'three';
import { parseProject } from '../model/project';
import {
  animationRenderPlan,
  animationRenderPosition,
  animationResolutions,
  classifyAnimationFrames,
  poseAnimationFrame,
  scaledTraceSize,
} from './animationRender';
import { inspectResumePngDirectory } from './animationOutput';
import { prepareTraceMaterials } from './traceMaterials';

const options = {
  width: 1920,
  height: 1080,
  fps: 30,
  start: 0,
  end: 23,
  samples: 16384,
  denoise: true,
};
describe('offline camera animation', () => {
  it('does not double-count a saved frame while its previous progress report is still visible', () => {
    const progress = {
      phase: 'rendering' as const,
      frame: 0,
      samples: 1024,
      target: 1024,
      elapsed: 30,
      width: 1280,
      height: 720,
    };
    expect(animationRenderPosition(0, 10)).toBe(0);
    expect(animationRenderPosition(0, 10, { ...progress, samples: 512 })).toBe(0.5);
    expect(animationRenderPosition(1, 10, progress)).toBe(1);
    expect(animationRenderPosition(1, 10, { ...progress, phase: 'saving' })).toBe(1);
    expect(
      animationRenderPosition(1, 10, { ...progress, phase: 'preparing', frame: 1, samples: 0 }),
    ).toBe(1);
    expect(animationRenderPosition(1, 10, { ...progress, frame: 1, samples: 512 })).toBe(1.5);
    expect(animationRenderPosition(10, 10, { ...progress, frame: 9 })).toBe(10);
  });
  it('samples exact frame times, independent of render duration, without duplicating the endpoint', () => {
    const plan = animationRenderPlan(options, 23);
    expect(plan.frames).toBe(690);
    expect(plan.time(689)).toBeCloseTo(22.966666667);
    expect(animationRenderPlan({ ...options, start: 9, end: 9.1 }, 23).frames).toBe(3);
    expect(animationRenderPlan({ ...options, start: 9, end: 9.11 }, 23).frames).toBe(4);
  });
  it('accepts all native resolution presets and rejects invalid or unbounded jobs', () => {
    for (const fps of [0.5, 7, 10, 12.5, 23.976, 144]) {
      const plan = animationRenderPlan({ ...options, start: 1, end: 11, fps }, 23);
      expect(plan.frames).toBe(Math.ceil(10 * fps));
      expect(plan.time(1)).toBeCloseTo(1 + 1 / fps, 9);
      expect(plan.duration).toBeCloseTo(plan.frames / fps, 9);
    }
    for (const resolution of animationResolutions)
      expect(animationRenderPlan({ ...options, ...resolution }, 23).frames).toBe(690);
    for (const patch of [
      { samples: 65537 },
      { samples: NaN },
      { bounces: 0 },
      { bounces: 17 },
      { bounces: NaN },
      { end: 24 },
      { start: 23 },
      { fps: 0 },
      { fps: -1 },
      { fps: NaN },
      { fps: Infinity },
      { fps: 10000, end: 23 },
      { width: 8000 },
      { width: 1921 },
    ])
      expect(() => animationRenderPlan({ ...options, ...patch }, 23)).toThrow();
  });
  it('updates animated material groups and their attached lights with absolute poses', () => {
    const project = parseProject(readFileSync('public/examples/kamerakierros.nivo', 'utf8'));
    const data = project.animation!,
      clip = data.clips[0];
    const bodyId = data.nodes.find((n) => clip.tracks.some((t) => t.nodeId === n.id))!.bodyId!;
    const scene = new Scene(),
      geometry = new BoxGeometry();
    const material = new MeshStandardMaterial();
    const mesh = new Mesh(geometry, [material, material, material, material, material, material]);
    mesh.userData.bodyId = bodyId;
    scene.add(mesh);
    const lightGroup = new Group();
    lightGroup.userData.bodyId = bodyId;
    scene.add(lightGroup);
    const snapshot = {
      scene,
      camera: new PerspectiveCamera(),
      aspect: 16 / 9,
      exposure: 1,
      toneMapping: ACESFilmicToneMapping,
      dispose() {},
    };
    const release = prepareTraceMaterials(scene);
    try {
      poseAnimationFrame(snapshot, data, clip, 0);
      const original = lightGroup.matrix.clone();
      expect(poseAnimationFrame(snapshot, data, clip, 20)).toBe(true);
      expect(lightGroup.matrix.equals(original)).toBe(false);
      const atEnd = lightGroup.matrix.clone();
      expect(poseAnimationFrame(snapshot, data, clip, 20)).toBe(false);
      expect(lightGroup.matrix.equals(atEnd)).toBe(true);
      expect(
        scene.children
          .filter((o) => o.userData.bodyId === bodyId)
          .every((o) => o.matrix.equals(atEnd)),
      ).toBe(true);
      poseAnimationFrame(snapshot, data, clip, 0);
      expect(lightGroup.matrix.equals(original)).toBe(true);
      expect(snapshot.camera.aspect).toBe(16 / 9);
    } finally {
      release();
      geometry.dispose();
      material.dispose();
    }
  });
  it('computes even scaled trace dimensions and rejects invalid fast-pipeline options', () => {
    expect(scaledTraceSize(1920, 1080, 1)).toEqual({ width: 1920, height: 1080 });
    expect(scaledTraceSize(1920, 1080, 0.75)).toEqual({ width: 1440, height: 810 });
    expect(scaledTraceSize(1920, 1080, 0.5)).toEqual({ width: 960, height: 540 });
    expect(scaledTraceSize(1280, 720, 0.75)).toEqual({ width: 960, height: 540 });
    expect(
      animationRenderPlan(
        {
          ...options,
          engine: 'pbr',
          supersample: 1.5,
          renderScale: 0.75,
          motionSamples: 16,
          filterGlossy: 0.5,
        },
        23,
      ).frames,
    ).toBe(690);
    for (const patch of [
      { renderScale: 0.25 },
      { renderScale: 1.5 },
      { motionSamples: 0 },
      { filterGlossy: -0.1 },
      { filterGlossy: 2 },
      { supersample: 4 as unknown as 2 },
      { engine: 'invalid' as unknown as 'trace' },
    ])
      expect(() => animationRenderPlan({ ...options, ...patch }, 23)).toThrow();
  });
  it('classifies moving, still-anchor and reused frames accurately on kamerakierros', () => {
    const project = parseProject(readFileSync('public/examples/kamerakierros.nivo', 'utf8'));
    const data = project.animation!,
      clip = data.clips[0];
    const plan = animationRenderPlan({ ...options, start: 0, end: 5, fps: 24 }, clip.duration);
    const summary = classifyAnimationFrames(data, clip, plan);
    expect(summary.kinds).toHaveLength(plan.frames);
    expect(summary.moving + summary.still + summary.reused).toBe(plan.frames);
    expect(summary.still).toBeGreaterThan(0);
    expect(summary.reused).toBeGreaterThan(0);
    expect(summary.moving).toBeGreaterThan(0);
    expect(summary.kinds[0]).toBe('still');
    expect(summary.kinds[1]).toBe('reused');
  });
  it('detects existing PNG frames when resuming an interrupted directory export', async () => {
    const mockDir = {
      async *entries() {
        yield ['render.json', { kind: 'file' }];
        yield ['frame-000000.png', { kind: 'file' }];
        yield ['frame-000001.png', { kind: 'file' }];
        yield ['frame-000012.png', { kind: 'file' }];
        yield ['other.png', { kind: 'file' }];
        yield ['frame-000005.png', { kind: 'directory' }];
      },
    } as unknown as FileSystemDirectoryHandle;
    const { existingFrames } = await inspectResumePngDirectory(mockDir);
    expect([...existingFrames].sort((a, b) => a - b)).toEqual([0, 1, 12]);
  });
});
