import { Field } from '@grafana/data';
import { Device } from '../types';

/** From when a measure is too old to be drawn as current. */
export interface Staleness {
  /** Threshold, in milliseconds. */
  after: number;
  /** Time up to which ages are counted, in milliseconds. */
  until: number;
}

/** Ages in milliseconds of the measures that are too old, by field then row. A measure not listed is current. */
export type OldMeasures = Map<Field, Map<number, number>>;

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const UNITS: Record<string, number> = { ms: 1, s: SECOND, m: MINUTE, h: HOUR, d: DAY, w: 7 * DAY };

/** Milliseconds of a duration such as 90s, 10m or 1h; undefined for anything else, and for zero. */
export function parseDuration(text: string): number | undefined {
  const match = /^(\d+(?:\.\d+)?)(ms|s|m|h|d|w)$/.exec(text.trim());
  return match ? Number(match[1]) * UNITS[match[2]] || undefined : undefined;
}

/** Age in its largest whole unit: 45s, 11m, 5h, 3d. */
export function ageText(ms: number): string {
  const unit = ms >= DAY ? 'd' : ms >= HOUR ? 'h' : ms >= MINUTE ? 'm' : 's';
  return `${Math.floor(ms / UNITS[unit])}${unit}`;
}

/** Gaps that tell the usual one: enough for an outage not to count, few enough for a long series. */
const LAST_GAPS = 20;
/** Points to read at the end of a series to know its usual gap. */
export const LAST_POINTS = LAST_GAPS + 1;

/** Median of the last gaps between two points, 0 with a single point. */
function usualGap(times: number[]): number {
  const last = times.slice(-LAST_POINTS);
  const gaps = last.slice(1).map((time, i) => time - last[i]);
  return gaps.sort((a, b) => a - b)[Math.floor(gaps.length / 2)] ?? 0;
}

/**
 * Age of the last of these times, in ascending order, when it is too old, else undefined. Points usually further apart
 * than the threshold, as over a range of 30 days, are given the time to come: half more than their usual gap.
 */
export function oldAge(times: number[], { after, until }: Staleness): number | undefined {
  const age = until - times[times.length - 1];
  return Number.isFinite(age) && age > after && age > 1.5 * usualGap(times) ? age : undefined;
}

/** Age of a stale device: the one of its state, else of its value. Undefined for a device in another state. */
export const staleAge = ({ state, old }: Device): number | undefined =>
  state === 'stale' ? (old?.status?.age ?? old?.value?.age) : undefined;
