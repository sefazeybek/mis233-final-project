import { FUTURE_TOLERANCE_MS, liveWindow, mergeMeasurements } from './mergeMeasurements';
import type { Measurement } from './types';

const NOW = 1_700_000_000_000;
const WINDOW_MS = 15 * 60_000;

function measurement(ms: number): Measurement {
  return {
    time: new Date(ms).toISOString(),
    target: 'demo-api',
    responseMs: 42,
    status: 200,
    ok: true,
    chaos: null,
    error: null,
  };
}

describe('liveWindow', () => {
  it('accepts live measurements from a server clock slightly ahead', () => {
    const { fromMs, toMs } = liveWindow(NOW, WINDOW_MS);
    const row = measurement(NOW + 30000);

    expect(mergeMeasurements([], [row], fromMs, toMs)).toEqual([row]);
  });

  it('rejects measurements beyond the clock tolerance', () => {
    const { fromMs, toMs } = liveWindow(NOW, WINDOW_MS);
    const row = measurement(NOW + FUTURE_TOLERANCE_MS + 1);

    expect(mergeMeasurements([], [row], fromMs, toMs)).toEqual([]);
  });
});
