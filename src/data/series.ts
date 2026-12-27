import { DataFrame, Field, FieldType } from '@grafana/data';
import { LAST_POINTS, oldAge, OldMeasures, Staleness } from './age';
import { toText, toTime } from './mapping';

/** Last points of a series that are not empty, the most recent first. */
function lastPoints(field: Field, count: number): number[] {
  const points: number[] = [];
  for (let i = field.values.length - 1; i >= 0 && points.length < count; i--) {
    const value = field.values[i];
    if (value !== null && value !== undefined && !(typeof value === 'number' && Number.isNaN(value))) {
      points.push(i);
    }
  }
  return points;
}

/** Last value of a series that is not empty, the current state, and its age when it is too old. */
interface Reading {
  value: unknown;
  age?: number;
}

function lastReading(field: Field, time: Field | undefined, staleness: Staleness | undefined): Reading {
  if (!staleness || !time) {
    return { value: field.values[lastPoints(field, 1)[0]] };
  }
  const points = lastPoints(field, LAST_POINTS);
  const times = points.map((i) => toTime(time.values[i])).reverse();
  // A last point without time never gets old, whatever the time of the points before it.
  const dated = Number.isFinite(times[times.length - 1]);
  return { value: field.values[points[0]], age: dated ? oldAge(times.filter(Number.isFinite), staleness) : undefined };
}

/** Name of the metric of a series: the item for Zabbix, the metric name for Prometheus, else its name. */
function metricOf(field: Field): string {
  return field.labels?.item ?? field.labels?.__name__ ?? field.name;
}

interface Metric {
  source: Field;
  byDevice: Map<string, Reading>;
}

/**
 * Devices frame with a column per metric of the labelled series of the other frames, so that time series of a
 * monitoring work without a join: a series whose label (device, host...) names a device gives that device the last
 * value of the series, in a column named after its metric (item for Zabbix, __name__ for Prometheus). The columns of
 * the devices frame come first; a metric named like one of them is left out. Unchanged without labelled series.
 * With a staleness, the values that are too old are kept, and listed with their age.
 */
export function withLabelledSeries(
  devices: DataFrame,
  others: DataFrame[],
  deviceField: Field,
  labels: string[],
  staleness?: Staleness
): { frame: DataFrame; old: OldMeasures } {
  const metrics = new Map<string, Metric>();
  for (const frame of others) {
    const time = frame.fields.find((f) => f.type === FieldType.time);
    for (const field of frame.fields) {
      if (field.type !== FieldType.number || !field.labels) {
        continue;
      }
      const label = labels.find((l) => field.labels?.[l] !== undefined);
      if (!label) {
        continue;
      }
      const name = metricOf(field);
      const metric = metrics.get(name) ?? { source: field, byDevice: new Map() };
      const device = field.labels[label];
      // With several series of the same metric for a device, such as two sensors, the first one counts; but an old one
      // gives way to a recent one, since an exporter that comes back with other labels starts another series.
      const known = metric.byDevice.get(device);
      if (!known || known.age !== undefined) {
        const reading = lastReading(field, time, staleness);
        if (!known || reading.age === undefined) {
          metric.byDevice.set(device, reading);
        }
      }
      metrics.set(name, metric);
    }
  }
  const old: OldMeasures = new Map();
  const own = new Set(devices.fields.map((f) => f.name.toLowerCase()));
  const added = [...metrics.entries()]
    .filter(([name]) => !own.has(name.toLowerCase()))
    .map(([name, { source, byDevice }]): Field => {
      // The name of the series, such as "sw-01: Temperature", is not the name of the column.
      const { displayName, displayNameFromDS, ...config } = source.config;
      const readings = Array.from({ length: devices.length }, (_, row) =>
        byDevice.get(toText(deviceField.values[row]) ?? '')
      );
      const field = {
        name,
        type: FieldType.number,
        config,
        values: readings.map((r) => r?.value),
        display: source.display,
      };
      const ages = readings.flatMap((r, row): Array<[number, number]> => (r?.age === undefined ? [] : [[row, r.age]]));
      if (ages.length > 0) {
        old.set(field, new Map(ages));
      }
      return field;
    });
  return { frame: added.length ? { ...devices, fields: [...devices.fields, ...added] } : devices, old };
}
