import { createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { constants as bufferLimits } from 'node:buffer';

export const MAX_UPLOAD_BYTES = 2 * 1024 ** 3;

/** Unpack [uint32BE JSON length][UTF-8 job][GLB] while writing the GLB directly to disk. */
export async function receiveScene(request, scenePath, limit = MAX_UPLOAD_BYTES) {
  const tooLarge = () =>
    Object.assign(
      new Error(`Mallipaketti ylittää GPU-palvelun rajan (${limit / 1024 ** 2} MiB).`),
      { statusCode: 413 },
    );
  if (Number(request.headers['content-length']) > limit) throw tooLarge();

  const header = Buffer.alloc(4);
  let received = 0,
    jsonLength = 0,
    jsonRead = 0,
    jobSpec;
  const jsonChunks = [];
  async function* geometry() {
    // Keep the socket available for an HTTP error response even for chunked uploads.
    for await (let chunk of request.iterator({ destroyOnReturn: false })) {
      const previous = received;
      received += chunk.length;
      if (received > limit) throw tooLarge();
      if (previous < 4) {
        const n = Math.min(4 - previous, chunk.length);
        chunk.copy(header, previous, 0, n);
        chunk = chunk.subarray(n);
        if (received < 4) continue;
        jsonLength = header.readUInt32BE();
        if (jsonLength < 2 || jsonLength > Math.min(limit - 4, bufferLimits.MAX_STRING_LENGTH))
          throw new Error('Virheellinen paketin otsikko.');
      }
      if (jsonRead < jsonLength) {
        const n = Math.min(jsonLength - jsonRead, chunk.length);
        jsonChunks.push(chunk.subarray(0, n));
        chunk = chunk.subarray(n);
        jsonRead += n;
        if (jsonRead < jsonLength) continue;
        jobSpec = JSON.parse(Buffer.concat(jsonChunks, jsonLength).toString('utf8'));
        jsonChunks.length = 0;
        if (!jobSpec || typeof jobSpec !== 'object' || Array.isArray(jobSpec))
          throw new Error('Virheelliset renderöintityön tiedot.');
      }
      if (chunk.length) yield chunk;
    }
    if (!jobSpec) throw new Error('Renderöintipaketti jäi kesken.');
  }
  await pipeline(geometry(), createWriteStream(scenePath, { flags: 'wx' }));
  return { jobSpec, sceneBytes: received - 4 - jsonLength };
}
