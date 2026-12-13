import { findAlarms, scoreAlarms } from './rules';
import { findIncidents } from './incidents';
import type { MeasurementPoint } from './measurements';

const T0 = 1_700_000_000_000;

/** Her 2 saniyede bir ölçüm: [yanıt süresi, etiket?] */
function series(values: Array<[number, string?]>): MeasurementPoint[] {
  return values.map(([responseMs, chaos = ''], i) => ({
    time: T0 + i * 2000,
    responseMs,
    ok: true,
    status: 200,
    error: '',
    chaos,
  }));
}

describe('findAlarms', () => {
  const slowdown = series([[40], [1229, 'slowdown'], [1259, 'slowdown'], [1260, 'slowdown'], [40]]);

  it('rule A alarms on the first slow measurement', () => {
    expect(findAlarms(slowdown, 1000, 1)).toEqual([T0 + 2000]);
  });

  it('rule B alarms on the third slow measurement in a row', () => {
    expect(findAlarms(slowdown, 1000, 3)).toEqual([T0 + 6000]);
  });

  it('raises only one alarm per slow period', () => {
    const long = series([[1200], [1200], [1200], [1200], [1200], [1200]]);
    expect(findAlarms(long, 1000, 1)).toHaveLength(1);
    expect(findAlarms(long, 1000, 3)).toHaveLength(1);
  });

  it('resets the streak when there is a gap in measurements', () => {
    const points = series([[1200], [1200], [1200]]);
    points[2].time = points[1].time + 10_000; // 10 sn boşluk
    expect(findAlarms(points, 1000, 3)).toEqual([]);
  });
});

describe('scoreAlarms', () => {
  // Önce tek bir sıçrama (yanlış alarm tuzağı), sonra 4 ölçümlük gerçek yavaşlama
  const points = series([
    [40],
    [1548, 'spike'],
    [40],
    [1229, 'slowdown'],
    [1259, 'slowdown'],
    [1260, 'slowdown'],
    [1240, 'slowdown'],
    [40],
  ]);
  const incidents = findIncidents(points);

  it('rule A catches the slowdown immediately but also fires on the spike', () => {
    const score = scoreAlarms(findAlarms(points, 1000, 1), incidents);
    expect(score.detected).toBe(1);
    expect(score.missed).toBe(0);
    expect(score.falseAlarms).toBe(1);
    expect(score.meanDelayMs).toBe(0);
  });

  it('rule B ignores the spike but detects the slowdown 4 seconds later', () => {
    const score = scoreAlarms(findAlarms(points, 1000, 3), incidents);
    expect(score.detected).toBe(1);
    expect(score.missed).toBe(0);
    expect(score.falseAlarms).toBe(0);
    expect(score.meanDelayMs).toBe(4000);
  });

  it('reports a missed slowdown when the rule never fires', () => {
    const short = series([[40], [1200, 'slowdown'], [1200, 'slowdown'], [40]]);
    const score = scoreAlarms(findAlarms(short, 1000, 3), findIncidents(short));
    expect(score.detected).toBe(0);
    expect(score.missed).toBe(1);
    expect(score.meanDelayMs).toBeNull();
  });
});
