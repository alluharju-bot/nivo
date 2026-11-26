import { describe, expect, it } from 'vitest';
import { createEtaTracker, formatDuration, frameSampleWeights } from './eta';

describe('live animation ETA estimator', () => {
  it('formats seconds, minutes and hours cleanly in Finnish', () => {
    expect(formatDuration(0)).toBe('0 s');
    expect(formatDuration(42)).toBe('42 s');
    expect(formatDuration(462)).toBe('7 min 42 s');
    expect(formatDuration(4325)).toBe('1 h 12 min 5 s');
  });

  it('weights moving, still and reused frames accurately without vanishing after holds', () => {
    const weights = frameSampleWeights(
      ['still', 'reused', 'reused', 'moving', 'moving', 'still', 'reused'],
      7,
      64,
      16,
    );
    expect(weights).toEqual([64, 0, 0, 16, 16, 64, 0]);
    const eta = createEtaTracker({ frameWeights: weights });
    expect(eta.remaining(0)).toBeUndefined();
    // Frame 0 (64 samples) took 64s -> 1s/sample
    eta.record(0, 64, false);
    // Remaining after frame 0..2 (3 done, starting frame 3): 16 + 16 + 64 = 96 samples + 1 reused (~0.03s)
    expect(eta.remaining(3, 3, 0)).toBeCloseTo(96.03, 1);
    // Halfway through frame 3 (8 of 16 samples done): 8 + 16 + 64 = 88 samples
    expect(eta.remaining(3, 3, 8)).toBeCloseTo(88.03, 1);
    // Warm frame 3 (16 samples) took 8s -> replaces cold frame 0 rate (0.5s/sample)
    eta.record(3, 8, true);
    // Remaining from frame 4: 16 + 64 = 80 samples * 0.5 = 40s
    expect(eta.remaining(4, 4, 0)).toBeCloseTo(40.03, 1);
  });

  it('adapts smoothly when a later scene becomes heavier', () => {
    const weights = [16, 16, 16, 16, 16];
    const eta = createEtaTracker({ frameWeights: weights, alpha: 0.5 });
    eta.record(0, 16, false);
    eta.record(1, 16, true); // 1.0 s/sample
    eta.record(2, 32, true); // heavier scene: 2.0 s/sample -> EWMA = 1.5 s/sample
    // Remaining frames 3 & 4 = 32 samples * 1.5 = 48s
    expect(eta.remaining(3, 3, 0)).toBeCloseTo(48, 1);
  });
});
