import type { SupabaseClient } from '@supabase/supabase-js';
import { cloudServer } from './client';

const partSize = 6 * 1024 * 1024;
const bucket = 'nivo-renders';
export type RenderEntry = {
  id: string;
  owner_id: string;
  filename: string;
  mime: string;
  bytes: number;
  parts: number;
  created_at: string;
};
export type PendingRender = {
  id: string;
  scope: string;
  owner: string;
  filename: string;
  blob: Blob;
};
export const renderScope = (owner: string) => cloudServer + '|' + owner;
let pendingDB: Promise<IDBDatabase> | undefined;
async function queueStore(mode: IDBTransactionMode) {
  pendingDB ??= new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open('nivo-render-uploads', 1);
    open.onupgradeneeded = () => {
      open.result.createObjectStore('files', { keyPath: 'id' }).createIndex('scope', 'scope');
    };
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  }).catch((error) => {
    pendingDB = undefined;
    throw error;
  });
  return (await pendingDB).transaction('files', mode).objectStore('files');
}
async function request<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
) {
  const store = await queueStore(mode);
  return new Promise<T>((resolve, reject) => {
    const op = action(store);
    store.transaction.oncomplete = () => resolve(op.result);
    store.transaction.onabort = () => reject(store.transaction.error ?? op.error);
  });
}
export const queueRender = (file: PendingRender) => request('readwrite', (s) => s.put(file));
export const queuedRenderIds = (scope: string) =>
  request('readonly', (s) => s.index('scope').getAllKeys(scope));
export const queuedRender = (id: IDBValidKey): Promise<PendingRender | undefined> =>
  request('readonly', (s) => s.get(id));
export const forgetRender = (id: string) => request('readwrite', (s) => s.delete(id));

function path(owner: string, id: string, part: number) {
  return [owner, id, String(part)].join('/');
}
export async function uploadRender(client: SupabaseClient, file: PendingRender) {
  const store = client.storage.from(bucket);
  const parts = Math.ceil(file.blob.size / partSize);
  const existing = new Set<string>();
  if (parts > 1) {
    // Resume large uploads without transferring already committed parts again.
    for (let offset = 0; ; offset += 100) {
      const { data, error } = await store.list(file.owner + '/' + file.id, {
        limit: 100,
        offset,
        sortBy: { column: 'name', order: 'asc' },
      });
      if (error) throw error;
      for (const part of data) existing.add(part.name);
      if (data.length < 100) break;
    }
  }
  for (let i = 0; i < parts; i++) {
    if (existing.has(String(i))) continue;
    const data = file.blob.slice(i * partSize, (i + 1) * partSize, 'application/octet-stream');
    const { error } = await store.upload(path(file.owner, file.id, i), data, {
      contentType: data.type,
    });
    // Immutable part names also make resuming after a lost response idempotent.
    if (
      error &&
      String('statusCode' in error ? error.statusCode : '') !== '409' &&
      !/already exists|duplicate/i.test(error.message)
    )
      throw error;
  }
  const { error } = await client.from('nivo_renders').insert({
    id: file.id,
    owner_id: file.owner,
    filename: file.filename,
    mime: file.blob.type,
    bytes: file.blob.size,
    parts,
  });
  if (error && error.code !== '23505') throw error;
}
export async function listRenders(client: SupabaseClient, owner: string) {
  const rows: RenderEntry[] = [];
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await client
      .from('nivo_renders')
      .select('*')
      .eq('owner_id', owner)
      .order('created_at', { ascending: false })
      .order('id')
      .range(offset, offset + 99);
    if (error) throw error;
    rows.push(...(data as RenderEntry[]));
    if (data.length < 100) return rows;
  }
}
export async function readRender(client: SupabaseClient, entry: RenderEntry) {
  const pieces: Blob[] = [];
  for (let i = 0; i < entry.parts; i++) {
    const { data, error } = await client.storage
      .from(bucket)
      .download(path(entry.owner_id, entry.id, i));
    if (error) throw error;
    if (data.size !== Math.min(partSize, entry.bytes - i * partSize))
      throw new Error('Ladattu renderitiedosto jäi vajaaksi.');
    pieces.push(data);
  }
  return new Blob(pieces, { type: entry.mime });
}
