import type { SupabaseClient } from '@supabase/supabase-js';
import { expect, it, vi } from 'vitest';
import { readRender, uploadRender, type RenderEntry } from './renderLibrary';

it('resumes a multipart render after a network failure and publishes the original bytes once complete', async () => {
  const size = 6 * 1024 * 1024;
  const bytes = new Uint8Array(size + 128).map((_, i) => i % 251);
  const file = {
    scope: 'test|owner',
    owner: 'owner',
    id: 'job',
    filename: 'kierros.mp4',
    blob: new Blob([bytes], { type: 'video/mp4' }),
  };
  const parts = new Map<string, Blob>();
  let row: RenderEntry | undefined;
  let offline = true;
  const upload = vi.fn(async (path: string, part: Blob) => {
    if (offline && path.endsWith('/1')) return { error: new Error('offline') };
    parts.set(path, part);
    return { error: null };
  });
  const client = {
    storage: {
      from: () => ({
        upload,
        list: async () => ({
          data: [...parts.keys()].map((path) => ({ name: path.split('/').pop() })),
          error: null,
        }),
        download: async (path: string) => ({ data: parts.get(path), error: null }),
      }),
    },
    from: () => ({
      insert: async (entry: RenderEntry) => {
        row = entry;
        return { error: null };
      },
    }),
  } as unknown as SupabaseClient;
  await expect(uploadRender(client, file)).rejects.toThrow('offline');
  expect(row).toBeUndefined();
  offline = false;
  await uploadRender(client, file);
  expect(upload.mock.calls.map(([path]) => path)).toEqual([
    'owner/job/0',
    'owner/job/1',
    'owner/job/1',
  ]);
  expect(row).toMatchObject({ filename: 'kierros.mp4', parts: 2, bytes: bytes.length });
  const result = await readRender(client, row!);
  expect(Buffer.from(await result.arrayBuffer()).equals(Buffer.from(bytes))).toBe(true);
});
