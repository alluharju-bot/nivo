import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseProject } from '../model/project';
import { animationRenderPlan } from './animationRender';
import { buildLocalBridgeJobSpec, computeSceneCacheKey, packBridgePayload } from './localBridge';

describe('local GPU render bridge payload', () => {
  it('builds a deterministic Cycles job spec with reused hold frames and Nivo lighting', () => {
    const project = parseProject(readFileSync('public/examples/kamerakierros.nivo', 'utf8'));
    const data = project.animation!,
      clip = data.clips[0];
    const settings = {
      width: 1920,
      height: 1080,
      fps: 24,
      start: 0,
      end: 3,
      samples: 128,
      bounces: 8,
      denoise: true,
      bloom: true,
      fastGi: true,
      motionBlur: true,
      dof: true,
    };
    const plan = animationRenderPlan(settings, clip.duration);
    const spec = buildLocalBridgeJobSpec(
      project,
      [],
      data,
      clip,
      settings,
      plan,
      'mp4',
      'testi',
      undefined,
      's_1234567890abcdef',
    );
    expect(spec.version).toBe(2);
    expect(spec.sceneHash).toBe('s_1234567890abcdef');
    expect(spec.archGlass).toBe(true);
    expect(spec.agxContrast).toBe(true);
    expect(spec.bloom).toBe(true);
    expect(spec.fastGi).toBe(true);
    expect(spec.motionBlur).toBe(true);
    expect(spec.dof).toBe(true);
    expect(spec.frames).toHaveLength(plan.frames);
    expect(spec.frames[0].reuseOf).toBeNull();
    expect(spec.frames[1].reuseOf).toBe(0);
    // Moving frames carry prevCamera/nextCamera for Cycles motion blur; holds do not.
    const movingFrame = spec.frames.find((f) => f.prevCamera && f.nextCamera);
    expect(movingFrame).toBeDefined();
    expect(spec.frames[0].prevCamera).toBeUndefined();
    expect(spec.lighting.studioPanels).toHaveLength(2);
    expect(spec.lighting.sun).toBeDefined();
    expect(spec.samples).toBe(128);
    expect(spec.bounces).toBe(8);
  });

  it('computes stable scene cache keys that change when geometry or materials change', () => {
    const project = parseProject(readFileSync('public/examples/kamerakierros.nivo', 'utf8'));
    const clip = project.animation!.clips[0];
    const keyA = computeSceneCacheKey(
      project.bodies,
      new Map(),
      project.assets,
      clip,
      project.groups,
      project.motions,
    );
    const keyB = computeSceneCacheKey(
      project.bodies,
      new Map(),
      project.assets,
      clip,
      project.groups,
      project.motions,
    );
    expect(keyA).toBe(keyB);
    expect(keyA).toMatch(/^s_[0-9a-f]{16}$/);
    const modifiedBodies = project.bodies.map((b, i) => (i === 0 ? { ...b, color: '#ff0000' } : b));
    const keyC = computeSceneCacheKey(
      modifiedBodies,
      new Map(),
      project.assets,
      clip,
      project.groups,
      project.motions,
    );
    expect(keyC).not.toBe(keyA);
  });

  it('frames JSON header + GLB payload cleanly into binary packet', () => {
    const glb = new Uint8Array([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0]).buffer;
    const packet = packBridgePayload({ hello: 'nivo' }, glb);
    const view = new DataView(packet.buffer);
    const jsonLen = view.getUint32(0, false);
    const decoded = JSON.parse(new TextDecoder().decode(packet.subarray(4, 4 + jsonLen)));
    expect(decoded).toEqual({ hello: 'nivo' });
    expect([...packet.subarray(4 + jsonLen)]).toEqual([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0]);
  });
});
