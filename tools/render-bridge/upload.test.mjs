import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { receiveScene } from './upload.mjs';

describe('streaming a framed GPU job', () => {
  const jobSpec = { name: 'Työhuone', sceneHash: 'abcd1234' };
  const json = Buffer.from(JSON.stringify(jobSpec));
  const header = Buffer.alloc(4);
  header.writeUInt32BE(json.length);
  const scene = Buffer.from([0x67, 0x6c, 0x54, 0x46, 0, 255, 1, 7]);
  const packet = Buffer.concat([header, json, scene]);
  let dir, file;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'nivo-test-upload-'));
    file = join(dir, 'scene.glb');
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  function request(chunks, headers = {}) {
    return Object.assign(Readable.from(chunks), { headers });
  }
  it('preserves UTF-8 metadata and scene bytes across every possible single split', async () => {
    for (let i = 1; i < packet.length; i++) {
      const target = join(dir, `${i}.glb`);
      const result = await receiveScene(
        request([packet.subarray(0, i), packet.subarray(i)]),
        target,
        packet.length,
      );
      expect(result).toEqual({ jobSpec, sceneBytes: scene.length });
      expect(await readFile(target)).toEqual(scene);
    }
  });
  it('accepts a cache-only render with zero geometry bytes', async () => {
    expect(await receiveScene(request([header, json]), file)).toEqual({ jobSpec, sceneBytes: 0 });
  });
  it('reports an oversized declared or chunked body as HTTP 413', async () => {
    await expect(
      receiveScene(
        request([], { 'content-length': String(packet.length) }),
        file,
        packet.length - 1,
      ),
    ).rejects.toMatchObject({ statusCode: 413 });
    await expect(
      receiveScene(request([header, json, scene]), file, packet.length - 1),
    ).rejects.toMatchObject({ statusCode: 413 });
  });
  it('rejects a truncated metadata block before publishing a scene', async () => {
    await expect(receiveScene(request([header, json.subarray(0, -1)]), file)).rejects.toThrow(
      'jäi kesken',
    );
  });
});
