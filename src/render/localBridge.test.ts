import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseProject, type Body } from '../model/project';
import { defaultAppearance } from '../model/materials';
import { animationRenderPlan } from './animationRender';
import {
  buildBridgeLighting,
  buildLocalBridgeJobSpec,
  buildLocalBridgeStillJobSpec,
  computeSceneCacheKey,
  checkBridgeUploadSize,
  detectLocalGpuBridge,
  normalizeBridgeUrl,
  packBridgePayload,
} from './localBridge';
import { renderDefaults } from './scene';
import type { BodyMesh } from '../cad/protocol';

describe('GPU bridge connection feedback', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('accepts a legacy-sized packet without an additional probe', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    await checkBridgeUploadSize(512 * 1024 ** 2, 'http://localhost:47291', '');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('accepts 834 MiB on the updated service and checks its exact packet limit', async () => {
    const limit = 2 * 1024 ** 3;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ ok: true, maxUploadBytes: limit })),
    );
    await checkBridgeUploadSize(834 * 1024 ** 2, 'http://localhost:47291', '');
    await checkBridgeUploadSize(limit, 'http://localhost:47291', '');
    await expect(checkBridgeUploadSize(limit + 1, 'http://localhost:47291', '')).rejects.toThrow(
      '2048 MiB',
    );
  });

  it('identifies an old service when a large packet needs the update', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ ok: true, version: 3 })),
    );
    await expect(
      checkBridgeUploadSize(834 * 1024 ** 2, 'http://localhost:47291', ''),
    ).rejects.toThrow('käynnistä palvelu uudelleen');
  });

  it('explains a denied loopback permission when the browser rejects the connection', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const query = vi.fn().mockResolvedValue({ state: 'denied' });
    vi.stubGlobal('navigator', { permissions: { query } });
    const info = await detectLocalGpuBridge();
    expect(query).toHaveBeenCalledWith({ name: 'loopback-network' });
    expect(info.ok).toBe(false);
    expect(info.error).toContain('sivusto-oikeuksissa');
  });

  it('provides a service check when the permission API is unavailable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    vi.stubGlobal('navigator', {});
    expect((await detectLocalGpuBridge()).error).toContain('npm run render:gpu');
  });

  it('preserves the service error from a reachable bridge', async () => {
    const reply = { ok: false, error: 'Blender-tunnistus aikakatkaistiin.' };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(reply)));
    expect(await detectLocalGpuBridge()).toEqual(reply);
  });
});

function boxMesh(id: string, w: number, d: number, h: number): BodyMesh {
  const vertices = [
    0,
    0,
    0,
    w,
    0,
    0,
    w,
    d,
    0,
    0,
    d,
    0, // bottom 0..3
    0,
    0,
    h,
    w,
    0,
    h,
    w,
    d,
    h,
    0,
    d,
    h, // top 4..7
  ];
  const normals = [0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1];
  const triangles = [
    0,
    2,
    1,
    0,
    3,
    2, // bottom
    4,
    5,
    6,
    4,
    6,
    7, // top
    0,
    1,
    5,
    0,
    5,
    4, // front
    2,
    3,
    7,
    2,
    7,
    6, // back
    1,
    2,
    6,
    1,
    6,
    5, // right
    3,
    0,
    4,
    3,
    4,
    7, // left
  ];
  return {
    id,
    vertices,
    normals,
    triangles,
    edges: [],
    volume: w * d * h,
    verticesCAD: [],
    midpointsCAD: [],
    edgesCAD: [],
    boundaries: [],
    faces: [
      {
        index: 0,
        ref: 'z:min',
        start: 0,
        count: 6,
        normal: [0, 0, -1],
        center: [w / 2, d / 2, 0],
        planar: true,
      },
      {
        index: 1,
        ref: 'z:max',
        start: 6,
        count: 6,
        normal: [0, 0, 1],
        center: [w / 2, d / 2, h],
        planar: true,
      },
      {
        index: 2,
        ref: 'y:min',
        start: 12,
        count: 6,
        normal: [0, -1, 0],
        center: [w / 2, 0, h / 2],
        planar: true,
      },
      {
        index: 3,
        ref: 'y:max',
        start: 18,
        count: 6,
        normal: [0, 1, 0],
        center: [w / 2, d, h / 2],
        planar: true,
      },
      {
        index: 4,
        ref: 'x:max',
        start: 24,
        count: 6,
        normal: [1, 0, 0],
        center: [w, d / 2, h / 2],
        planar: true,
      },
      {
        index: 5,
        ref: 'x:min',
        start: 30,
        count: 6,
        normal: [-1, 0, 0],
        center: [0, d / 2, h / 2],
        planar: true,
      },
    ],
  };
}

describe('local GPU render bridge payload', () => {
  it('builds a deterministic Cycles v3 job spec with reused hold frames and Nivo lighting', () => {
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
      denoiser: 'optix' as const,
      bloom: true,
      fastGi: true,
      motionBlur: true,
      dof: true,
      bevelMm: 1.0,
      physicalSky: true,
      verticalShift: true,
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
    expect(spec.version).toBe(3);
    expect(spec.sceneHash).toBe('s_1234567890abcdef');
    expect(spec.archGlass).toBe(true);
    expect(spec.agxContrast).toBe(true);
    expect(spec.bloom).toBe(true);
    expect(spec.fastGi).toBe(true);
    expect(spec.motionBlur).toBe(true);
    expect(spec.dof).toBe(true);
    expect(spec.denoiser).toBe('optix');
    expect(spec.bevelMm).toBe(1.0);
    expect(spec.physicalSky).toBe(true);
    expect(spec.verticalShift).toBe(true);
    expect(spec.frames).toHaveLength(plan.frames);
    expect(spec.frames[0].reuseOf).toBeNull();
    expect(spec.frames[1].reuseOf).toBe(0);
    // Moving frames carry prevCamera/nextCamera for Cycles motion blur; holds do not.
    const movingFrame = spec.frames.find((f) => f.prevCamera && f.nextCamera);
    expect(movingFrame).toBeDefined();
    expect(movingFrame?.moving).toBe(true);
    expect(spec.frames[0].prevCamera).toBeUndefined();
    expect(spec.lighting.studioPanels).toHaveLength(2);
    expect(spec.lighting.sun).toBeDefined();
    expect(spec.lighting.shadows).toBe(true);
    expect(spec.samples).toBe(128);
    expect(spec.bounces).toBe(8);
  });

  it('promotes rectangular surface LED strips to analytic Cycles AREA lights and extracts painted-face spots', () => {
    const ledBody: Body = {
      id: 'led-strip-1',
      name: 'LED-lista',
      kind: 'cad',
      purpose: 'model',
      locked: false,
      hidden: false,
      origin: [0, 0, 2000],
      color: '#fff4d6',
      material: 'matte',
      appearance: {
        ...defaultAppearance('matte'),
        emission: {
          enabled: true,
          type: 'surface',
          color: '#fff4d6',
          intensity: 12,
          direction: '-z',
          angle: 60,
        },
      },
      feature: { type: 'rectangle-extrusion', width: 1200, depth: 20, height: 10 },
    };
    const spotFaceBody: Body = {
      id: 'ceiling-panel',
      name: 'Kattopaneeli',
      kind: 'cad',
      purpose: 'model',
      locked: false,
      hidden: false,
      origin: [0, 0, 2400],
      color: '#ffffff',
      material: 'matte',
      faceMaterials: {
        '0': {
          color: '#ffeedd',
          appearance: {
            ...defaultAppearance('matte'),
            emission: {
              enabled: true,
              type: 'spot',
              color: '#ffeedd',
              intensity: 8,
              direction: '-z',
              angle: 50,
            },
          },
        },
      },
      feature: { type: 'rectangle-extrusion', width: 600, depth: 600, height: 20 },
    };
    const meshesById = new Map<string, BodyMesh>([
      [ledBody.id, boxMesh(ledBody.id, 1200, 20, 10)],
      [spotFaceBody.id, boxMesh(spotFaceBody.id, 600, 600, 20)],
    ]);
    const project = parseProject(readFileSync('public/examples/kamerakierros.nivo', 'utf8'));
    expect(
      buildBridgeLighting([], new Map(), project.settings.render ?? renderDefaults).pointLights,
    ).toEqual([]);
    project.settings.render = {
      ...renderDefaults,
      pointLights: [
        { id: 'sauna', position: [1100, -250, 1500], power: 0.3, color: '#ffe2bb' },
        { id: 'off', position: [0, 0, 0], power: 0, color: '#ffffff' },
        {
          id: 'attached',
          fixtureId: ledBody.id,
          position: [600, 10, -5],
          power: 1,
          color: '#ffffff',
        },
      ],
    };
    const saved = parseProject(JSON.stringify(project));
    const lighting = buildBridgeLighting(
      [ledBody, spotFaceBody],
      meshesById,
      saved.settings.render!,
    );
    expect(lighting.pointLights).toEqual([
      { position: [1.1, -0.25, 1.5], intensity: 0.3, color: '#ffe2bb' },
      { bodyId: ledBody.id, position: [0.6, 0.01, 1.995], intensity: 1, color: '#ffffff' },
    ]);
    expect(lighting.areaLights).toHaveLength(2);
    expect(lighting.areaLights[0].shape).toBe('RECTANGLE');
    expect(lighting.areaLights[0].bodyId).toBe('led-strip-1');
    expect(lighting.analyticEmitterBodyIds).toContain('led-strip-1');
    expect(lighting.spotLights).toHaveLength(1);
    expect(lighting.spotLights[0].bodyId).toBe('ceiling-panel');
    expect(lighting.spotLights[0].angleDeg).toBe(50);
  });

  it('builds single-still and multi-view batch Cycles v3 job specs for RenderStage', () => {
    const body: Body = {
      id: 'cube-1',
      name: 'Kuutio',
      kind: 'cad',
      purpose: 'model',
      locked: false,
      hidden: false,
      origin: [0, 0, 0],
      color: '#d8c8a7',
      material: 'wood',
      feature: { type: 'rectangle-extrusion', width: 500, depth: 500, height: 500 },
    };
    const mesh = boxMesh(body.id, 500, 500, 500);
    const spec = buildLocalBridgeStillJobSpec(
      {
        bodies: [body],
        meshes: [mesh],
        settings: renderDefaults,
        views: [
          {
            name: 'Keittiö etu',
            position: [1200, -1500, 900],
            target: [250, 250, 250],
            focalLength: 35,
          },
          {
            name: 'Yksityiskohta',
            position: [600, -700, 450],
            target: [250, 250, 250],
            focalLength: 50,
          },
        ],
        width: 3840,
        height: 2160,
        samples: 128,
        denoiser: 'oidn-accurate',
        bevelMm: 1.0,
        physicalSky: true,
        verticalShift: true,
        name: 'keittio',
      },
      's_abcdef1234567890',
    );
    expect(spec.version).toBe(3);
    expect(spec.width).toBe(3840);
    expect(spec.height).toBe(2160);
    expect(spec.bevelMm).toBe(1.0);
    expect(spec.verticalShift).toBe(true);
    expect(spec.frames).toHaveLength(2);
    expect(spec.frames[0].filename).toMatch(/^01-keitti.*\.png$/);
    expect(spec.frames[1].filename).toMatch(/^02-yksityiskohta\.png$/);
  });

  it('normalizes local and LAN bridge URLs cleanly', () => {
    expect(normalizeBridgeUrl('')).toBe('http://127.0.0.1:47291');
    expect(normalizeBridgeUrl('192.168.1.50:47291/')).toBe('http://192.168.1.50:47291');
    expect(normalizeBridgeUrl('https://pc.tailnet.ts.net/')).toBe('https://pc.tailnet.ts.net');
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
