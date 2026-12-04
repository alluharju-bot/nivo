import type { Projection, SectionResult } from '../cad/protocol';

const MAX_ENTRIES = 32;
const projectionMap = new Map<string, Projection>();
const sectionMap = new Map<string, SectionResult>();

function touch<T>(map: Map<string, T>, key: string): T | undefined {
  const value = map.get(key);
  if (value !== undefined) {
    map.delete(key);
    map.set(key, value);
  }
  return value;
}

function store<T>(map: Map<string, T>, key: string, value: T) {
  map.delete(key);
  map.set(key, value);
  while (map.size > MAX_ENTRIES) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
}

export function getCachedProjection(key: string): Projection | undefined {
  return touch(projectionMap, key);
}

export function setCachedProjection(key: string, value: Projection) {
  store(projectionMap, key, value);
}

export function getCachedSection(key: string): SectionResult | undefined {
  return touch(sectionMap, key);
}

export function setCachedSection(key: string, value: SectionResult) {
  store(sectionMap, key, value);
}
