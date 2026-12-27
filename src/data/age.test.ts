import { ageText, oldAge, parseDuration } from './age';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const NOW = 1_800_000_000_000;

describe('parseDuration', () => {
  it.each([
    ['90s', 90_000],
    ['10m', 600_000],
    ['1h', 3_600_000],
    ['1d', 86_400_000],
    ['1w', 604_800_000],
    [' 10m ', 600_000],
    ['1.5h', 5_400_000],
  ])('reads %p', (text, ms) => {
    expect(parseDuration(text)).toBe(ms);
  });

  // Grafana reads 1h30m as 1h, and accepts -5m.
  it.each(['', '10', '10 min', '1h30m', '-5m', '0m', '$x'])('refuses %p', (text) => {
    expect(parseDuration(text)).toBeUndefined();
  });
});

describe('ageText', () => {
  it.each([
    [400, '0s'],
    [45_000, '45s'],
    [719_000, '11m'],
    [5 * HOUR + 59 * MINUTE, '5h'],
    [72 * HOUR, '3d'],
  ])('writes %p ms in its largest whole unit', (ms, text) => {
    expect(ageText(ms)).toBe(text);
  });
});

describe('oldAge', () => {
  const staleness = { after: 10 * MINUTE, until: NOW };
  /** Times of points every `step`, the last one `age` before the end. */
  const points = (step: number, age: number) => Array.from({ length: 30 }, (_, i) => NOW - age - (29 - i) * step);

  it('is the age of the last point past the threshold only', () => {
    expect(oldAge([NOW - 10 * MINUTE], staleness)).toBeUndefined();
    expect(oldAge([NOW - 10 * MINUTE - 1], staleness)).toBe(10 * MINUTE + 1);
    expect(oldAge(points(30_000, 11 * MINUTE), staleness)).toBe(11 * MINUTE);
  });

  it('never calls old a point after the end, nor data without time', () => {
    expect(oldAge([NOW + MINUTE], staleness)).toBeUndefined();
    expect(oldAge([], staleness)).toBeUndefined();
    expect(oldAge([-Infinity], staleness)).toBeUndefined();
  });

  it('waits for longer than the usual gap between two points', () => {
    expect(oldAge(points(HOUR, 50 * MINUTE), staleness)).toBeUndefined();
    expect(oldAge(points(HOUR, 5 * HOUR), staleness)).toBe(5 * HOUR);
    // A source polled every 10 minutes, a little late.
    expect(oldAge(points(10 * MINUTE, 11 * MINUTE), staleness)).toBeUndefined();
  });
});
