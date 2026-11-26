import { CatmullRomCurve3, Matrix4, Quaternion, Vector3 } from 'three';
import { z } from 'zod';
import { renderViewSchema } from './renderViews';

export type CameraPose = Omit<z.infer<typeof renderViewSchema>, 'id' | 'name'>;
export interface AnimationCameraBridge {
  capture(): CameraPose;
  show(view: CameraPose): void;
}
export const cameraKeySchema = renderViewSchema
  .safeExtend({
    time: z.number().finite().min(0).max(3600),
    hold: z.number().finite().min(0).max(3600),
    interpolation: z.enum(['smooth', 'linear', 'cut']),
    zoom: z
      .object({
        target: z.tuple([
          z.number().finite().min(-1e9).max(1e9),
          z.number().finite().min(-1e9).max(1e9),
          z.number().finite().min(-1e9).max(1e9),
        ]),
        focalLength: z.number().finite().min(12).max(200),
        start: z.number().finite().min(0).max(3600).optional(),
        duration: z.number().finite().positive().max(3600).optional(),
      })
      .optional(),
  })
  .refine(
    (k) => !k.zoom || new Vector3(...k.position).distanceTo(new Vector3(...k.zoom.target)) > 0.01,
    'Zoomin kohde ei voi olla kameran kohdalla.',
  );
export const cameraTrackSchema = z.object({
  keys: z.array(cameraKeySchema).max(500),
  constantSpeed: z.boolean().optional(),
});
export type CameraKey = z.infer<typeof cameraKeySchema>;
export type CameraTrack = z.infer<typeof cameraTrackSchema>;

/** Arrival times are absolute, so actor tracks keep their existing timing. */
export function validateCameraTrack(track: CameraTrack, duration: number): string | undefined {
  if (new Set(track.keys.map((k) => k.id)).size !== track.keys.length)
    return 'Kamerapisteen tunniste toistuu.';
  for (let i = 0; i < track.keys.length; i++) {
    const k = track.keys[i],
      previous = track.keys[i - 1];
    if (k.time + k.hold > duration + 1e-8) return 'Pysähdyksen pitää mahtua klipin kestoon.';
    if (previous) {
      if (previous.interpolation === 'cut') {
        if (k.time < previous.time + previous.hold - 1e-8)
          return 'Leikkauksen seuraava scene ei voi alkaa ennen edellisen pysähdyksen loppua.';
        if (k.time <= previous.time + 1e-8)
          return 'Kahdella kamerapisteellä ei voi olla samaa saapumisaikaa.';
      } else if (k.time <= previous.time + previous.hold + 1e-8) {
        return 'Pysähdysten väliin tarvitaan aikaa kameran liikkeelle.';
      }
    }
    if (k.zoom && k.hold <= 0) return 'Yksityiskohtazoom tarvitsee pysähdysajan.';
    if (k.zoom && (k.zoom.start ?? 0) + (k.zoom.duration ?? k.hold) > k.hold + 1e-8)
      return 'Zoomin alun ja keston pitää mahtua pysähdykseen.';
  }
}

type SegmentArcTable = {
  /** Cumulative arc lengths at N+1 uniform parameter samples across one segment. */
  lengths: number[];
  total: number;
};
type CurveRun = {
  start: number;
  end: number;
  curve?: CatmullRomCurve3;
  arcs: SegmentArcTable[];
};
const runCache = new WeakMap<CameraTrack, CurveRun[]>();
const ARC_SUBSTEPS = 32;

function buildRuns(track: CameraTrack): CurveRun[] {
  const cached = runCache.get(track);
  if (cached) return cached;
  const keys = track.keys;
  const runs: CurveRun[] = [];
  let start = 0;
  while (start < keys.length) {
    let end = start;
    while (end + 1 < keys.length && keys[end].interpolation !== 'cut') end++;
    const count = end - start + 1;
    const curve =
      count > 2
        ? new CatmullRomCurve3(
            keys.slice(start, end + 1).map((k) => vector(k.position)),
            false,
            'centripetal',
          )
        : undefined;
    const arcs: SegmentArcTable[] = [];
    for (let seg = 0; seg < count - 1; seg++) {
      const lengths = [0];
      let acc = 0;
      const sampleAt = (v: number) =>
        curve
          ? curve.getPoint((seg + v) / (count - 1))
          : vector(keys[start + seg].position).lerp(vector(keys[start + seg + 1].position), v);
      let prev = sampleAt(0);
      for (let s = 1; s <= ARC_SUBSTEPS; s++) {
        const pt = sampleAt(s / ARC_SUBSTEPS);
        acc += pt.distanceTo(prev);
        lengths.push(acc);
        prev = pt;
      }
      arcs.push({ lengths, total: acc });
    }
    runs.push({ start, end, curve, arcs });
    start = end + 1;
  }
  runCache.set(track, runs);
  return runs;
}

/** Map normalized arc-length fraction f in [0, 1] to curve segment parameter v in [0, 1]. */
function arcLengthParameter(table: SegmentArcTable, f: number): number {
  if (table.total <= 1e-9 || f <= 0) return 0;
  if (f >= 1) return 1;
  const target = f * table.total;
  const arr = table.lengths;
  let lo = 0,
    hi = arr.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (arr[mid] <= target) lo = mid;
    else hi = mid;
  }
  const span = arr[hi] - arr[lo];
  const frac = span > 1e-12 ? (target - arr[lo]) / span : 0;
  return (lo + frac) / (arr.length - 1);
}

const smooth = (t: number) => t * t * (3 - 2 * t);
const vector = (v: number[]) => new Vector3(...v);
function orientation(p: CameraPose) {
  return new Quaternion().setFromRotationMatrix(
    new Matrix4().lookAt(vector(p.position), vector(p.target), new Vector3(0, 0, 1)),
  );
}
function mix(
  a: CameraPose,
  b: CameraPose,
  t: number,
  position = vector(a.position).lerp(vector(b.position), t),
): CameraPose {
  const rotation = orientation(a).slerp(orientation(b), t);
  const distance =
    vector(a.position).distanceTo(vector(a.target)) * (1 - t) +
    vector(b.position).distanceTo(vector(b.target)) * t;
  // Interpolate orientation rather than crossing through a coincident look-at point.
  const target = new Vector3(0, 0, -1)
    .applyQuaternion(rotation)
    .multiplyScalar(distance)
    .add(position);
  return {
    position: position.toArray(),
    target: target.toArray(),
    focalLength: a.focalLength + (b.focalLength - a.focalLength) * t,
  };
}
const endPose = (k: CameraKey): CameraPose => (k.zoom ? { ...k, ...k.zoom } : k);

export function evaluateCamera(
  track: CameraTrack | undefined,
  time: number,
): CameraPose | undefined {
  if (!track?.keys.length) return;
  const keys = track.keys;
  if (time <= keys[0].time) return keys[0];
  let i = 0;
  while (i + 1 < keys.length && keys[i + 1].time <= time) i++;
  const a = keys[i],
    b = keys[i + 1];
  if (time <= a.time + a.hold && a.hold > 0) {
    if (!a.zoom) return a; // Avoid quaternion roundoff during an exact still hold.
    const start = a.zoom?.start ?? 0,
      duration = a.zoom?.duration ?? a.hold;
    return mix(a, endPose(a), smooth(Math.max(0, Math.min(1, (time - a.time - start) / duration))));
  }
  if (!b) return endPose(a);
  if (a.interpolation === 'cut') return endPose(a);
  const travel = b.time - a.time - a.hold;
  const t = travel > 1e-12 ? Math.max(0, Math.min(1, (time - a.time - a.hold) / travel)) : 1;
  const u = a.interpolation === 'smooth' && !track.constantSpeed ? smooth(t) : t;
  let position: Vector3 | undefined;
  if (a.interpolation === 'smooth') {
    const run = buildRuns(track).find((r) => i >= r.start && i < r.end);
    if (run?.curve) {
      const localSeg = i - run.start;
      const segParam = track.constantSpeed ? arcLengthParameter(run.arcs[localSeg], u) : u;
      position = run.curve.getPoint((localSeg + segParam) / (run.end - run.start));
    }
  }
  return mix(endPose(a), b, u, position);
}

/** Redistribute moving segment arrival times proportionally to 3D path length so
 * the camera travels at a uniform speed across the entire route while keeping
 * every hold, zoom, cut, and total travel budget intact. */
export function balanceCameraTrackTiming(track: CameraTrack, duration: number) {
  const keys = track.keys;
  if (keys.length < 2) {
    return {
      camera: cameraTrackSchema.parse({ ...track, constantSpeed: true }),
      duration,
      speedMmPerSec: 0,
    };
  }
  const runs = buildRuns(track);
  const segLengths: number[] = [];
  let totalTravelTime = 0;
  let totalWeight = 0;

  for (let i = 0; i + 1 < keys.length; i++) {
    const a = keys[i],
      b = keys[i + 1];
    if (a.interpolation === 'cut') {
      segLengths.push(0);
      continue;
    }
    totalTravelTime += Math.max(0, b.time - a.time - a.hold);
    let len = vector(a.position).distanceTo(vector(b.position));
    if (a.interpolation === 'smooth') {
      const run = runs.find((r) => i >= r.start && i < r.end);
      if (run) len = run.arcs[i - run.start]?.total ?? len;
    }
    // For stationary turns (zero translation), weight by orientation angle so the turn still takes time.
    const angle = orientation(endPose(a)).angleTo(orientation(b));
    const weight = Math.max(len, angle * 1000, 100);
    segLengths.push(weight);
    totalWeight += weight;
  }

  const nextKeys: CameraKey[] = [{ ...keys[0] }];
  for (let i = 0; i + 1 < keys.length; i++) {
    const prev = nextKeys[i];
    const origNext = keys[i + 1];
    if (prev.interpolation === 'cut') {
      const cutTime = prev.time + (prev.hold > 0 ? prev.hold : 0.1);
      nextKeys.push({ ...origNext, time: Number(cutTime.toFixed(3)) });
    } else {
      const segTime =
        totalWeight > 0
          ? Math.max(0.2, (totalTravelTime * segLengths[i]) / totalWeight)
          : Math.max(0.5, origNext.time - keys[i].time - keys[i].hold);
      nextKeys.push({
        ...origNext,
        time: Number((prev.time + prev.hold + segTime).toFixed(3)),
      });
    }
  }

  const next = cameraTrackSchema.parse({ ...track, keys: nextKeys, constantSpeed: true });
  const nextDuration = Math.max(duration, ...next.keys.map((k) => k.time + k.hold));
  if (nextDuration > 3600) throw new Error('Klipin enimmäiskesto on 3600 sekuntia.');
  const error = validateCameraTrack(next, nextDuration);
  if (error) throw new Error(error);
  const actualTravel = nextKeys.reduce((sum, k, i) => {
    const n = nextKeys[i + 1];
    if (!n || k.interpolation === 'cut') return sum;
    return sum + Math.max(0, n.time - k.time - k.hold);
  }, 0);
  const actualDist = segLengths.reduce((a, b) => a + b, 0);
  return {
    camera: next,
    duration: nextDuration,
    speedMmPerSec: actualTravel > 0 ? actualDist / actualTravel : 0,
  };
}

/** One atomic edit, sorted and validated before it reaches project history. */
export function putCameraKey(track: CameraTrack | undefined, key: CameraKey, duration: number) {
  const parsed = cameraKeySchema.parse(key);
  const next = cameraTrackSchema.parse({
    ...(track?.constantSpeed ? { constantSpeed: true } : {}),
    keys: [...(track?.keys.filter((k) => k.id !== key.id) ?? []), parsed].sort(
      (a, b) => a.time - b.time,
    ),
  });
  const nextDuration = Math.max(duration, ...next.keys.map((k) => k.time + k.hold));
  if (nextDuration > 3600) throw new Error('Klipin enimmäiskesto on 3600 sekuntia.');
  const error = validateCameraTrack(next, nextDuration);
  if (error) throw new Error(error);
  return { camera: next, duration: nextDuration };
}
