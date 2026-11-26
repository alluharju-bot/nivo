import type { AnimationFrameKind } from './animationRender';

/** Format a remaining duration cleanly in Finnish, e.g. "7 min 42 s" or "1 h 12 min 5 s". */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hours > 0) return `${hours} h ${minutes} min ${secs} s`;
  if (minutes > 0) return `${minutes} min ${secs} s`;
  return `${secs} s`;
}

export type EtaTrackerOptions = {
  /** Number of samples/work units for each frame (0 for reused still frames). */
  frameWeights: readonly number[];
  /** Exponential moving average weight for newer frames (0..1). Higher adapts faster to scene changes. */
  alpha?: number;
};

/** Adaptive remaining-time estimator that accounts for reused still frames and
 * differing per-frame sample budgets (still anchors vs moving frames), using an
 * EWMA over recent computed frames so the estimate adapts smoothly to heavier or
 * lighter scenes without ever disappearing after a hold. */
export function createEtaTracker(options: EtaTrackerOptions) {
  const { frameWeights, alpha = 0.35 } = options;
  const totalFrames = frameWeights.length;
  let secondsPerUnit: number | undefined;
  let computedFrames = 0;

  return {
    /** Record one completed non-reused frame. Excludes frame 0's cold startup once
     * we have a warm measurement, while still providing an initial rough estimate. */
    record(frameIndex: number, elapsedSeconds: number, isWarm = computedFrames > 0) {
      const units = Math.max(1, frameWeights[frameIndex] ?? 1);
      if (!Number.isFinite(elapsedSeconds) || elapsedSeconds <= 0) return;
      const rate = elapsedSeconds / units;
      if (secondsPerUnit === undefined || (computedFrames === 1 && isWarm)) {
        secondsPerUnit = rate;
      } else {
        secondsPerUnit = secondsPerUnit * (1 - alpha) + rate * alpha;
      }
      computedFrames++;
    },

    /** Estimate remaining seconds from the current frame index and its completed units. */
    remaining(
      completedCount: number,
      currentFrameIndex?: number,
      currentFrameDoneUnits = 0,
      reusedOverheadSeconds = 0.03,
    ): number | undefined {
      if (secondsPerUnit === undefined) return undefined;
      const startFrame = Math.max(0, Math.min(totalFrames, currentFrameIndex ?? completedCount));
      if (completedCount >= totalFrames) return 0;
      let remainingUnits = 0;
      let remainingReused = 0;
      for (let i = startFrame; i < totalFrames; i++) {
        const w = frameWeights[i] ?? 0;
        if (w <= 0) {
          remainingReused++;
        } else if (i === currentFrameIndex) {
          remainingUnits += Math.max(0, w - currentFrameDoneUnits);
        } else {
          remainingUnits += w;
        }
      }
      return remainingUnits * secondsPerUnit + remainingReused * reusedOverheadSeconds;
    },

    get hasEstimate() {
      return secondsPerUnit !== undefined;
    },
  };
}

/** Build per-frame work weights from frame classification and sample counts. */
export function frameSampleWeights(
  kinds: readonly AnimationFrameKind[] | undefined,
  totalFrames: number,
  stillSamples: number,
  movingSamples: number,
  skipFrames?: ReadonlySet<number>,
): number[] {
  const weights: number[] = [];
  for (let i = 0; i < totalFrames; i++) {
    if (skipFrames?.has(i)) {
      weights.push(0);
      continue;
    }
    const kind = kinds?.[i];
    if (kind === 'reused') weights.push(0);
    else if (kind === 'moving') weights.push(Math.max(1, movingSamples));
    else weights.push(Math.max(1, stillSamples));
  }
  return weights;
}
