import { DataFrame, FieldType, toDataFrame } from '@grafana/data';
import { csvToFrame } from '../testing/fixtures';
import { withLabelledSeries } from './series';

const devices = csvToFrame('device,rack,position\nsw-01,R1,40\nsw-02,R1,39\npp-01,R1,42\n', 'A');
const values = (frame: DataFrame, name: string) => frame.fields.find((f) => f.name === name)?.values;

describe('withLabelledSeries', () => {
  it('adds a column per metric from one wide frame of labelled series, as Zabbix sends it', () => {
    const wide = toDataFrame({
      refId: 'B',
      fields: [
        { name: 'Time', type: FieldType.time, values: [1000, 2000] },
        {
          name: 'sw-01: Device up',
          type: FieldType.number,
          values: [1, 1],
          labels: { host: 'sw-01', item: 'Device up' },
        },
        {
          name: 'sw-01: Temperature',
          type: FieldType.number,
          values: [40, 41],
          labels: { host: 'sw-01', item: 'Temperature' },
          config: { unit: 'celsius' },
        },
        {
          name: 'sw-02: Device up',
          type: FieldType.number,
          values: [1, 0],
          labels: { host: 'sw-02', item: 'Device up' },
        },
        {
          name: 'sw-02: Temperature',
          type: FieldType.number,
          values: [50, null],
          labels: { host: 'sw-02', item: 'Temperature' },
        },
      ],
    });
    const { frame } = withLabelledSeries(devices, [wide], devices.fields[0], ['device', 'host']);
    expect(values(frame, 'Device up')).toEqual([1, 0, undefined]);
    // The last value that is not empty.
    expect(values(frame, 'Temperature')).toEqual([41, 50, undefined]);
    expect(frame.fields.find((f) => f.name === 'Temperature')?.config.unit).toBe('celsius');
  });

  it('reads one frame per series, the metric from __name__, as Prometheus sends them', () => {
    const series = ['sw-01', 'sw-02'].map((device, i) =>
      toDataFrame({
        fields: [
          { name: 'Time', type: FieldType.time, values: [1000] },
          { name: 'Value', type: FieldType.number, values: [i], labels: { __name__: 'up', device, job: 'snmp' } },
        ],
      })
    );
    expect(values(withLabelledSeries(devices, series, devices.fields[0], ['device', 'host']).frame, 'up')).toEqual([
      0,
      1,
      undefined,
    ]);
  });

  it('leaves the devices frame as it is without labelled series, and keeps its own columns first', () => {
    const table = csvToFrame('device,temperature\nsw-01,40\n', 'C');
    expect(withLabelledSeries(devices, [table], devices.fields[0], ['device', 'host']).frame).toBe(devices);
    const position = toDataFrame({
      fields: [{ name: 'Value', type: FieldType.number, values: [7], labels: { host: 'sw-01', item: 'position' } }],
    });
    expect(values(withLabelledSeries(devices, [position], devices.fields[0], ['host']).frame, 'position')).toEqual(
      devices.fields[2].values
    );
  });
});

describe('old measures of the series', () => {
  const MINUTE = 60_000;
  const HOUR = 60 * MINUTE;
  const NOW = 1_800_000_000_000;
  const staleness = { after: 10 * MINUTE, until: NOW };
  /** Series of a device with these values, one per minute, the last one `age` before now; without age, no time. */
  const series = (device: string, data: Array<number | null>, age?: number, labels = {}) =>
    toDataFrame({
      fields: [
        ...(age === undefined
          ? []
          : [
              {
                name: 'Time',
                type: FieldType.time,
                values: data.map((_, i) => NOW - age - (data.length - 1 - i) * MINUTE),
              },
            ]),
        { name: 'Value', type: FieldType.number, values: data, labels: { __name__: 'temp', device, ...labels } },
      ],
    });
  /** Value and age of the temperature of sw-01, then of sw-02. */
  const read = (frames: DataFrame[], s?: typeof staleness) => {
    const { frame, old } = withLabelledSeries(devices, frames, devices.fields[0], ['device'], s);
    const field = frame.fields.find((f) => f.name === 'temp')!;
    return [0, 1].map((row) => [field.values[row], old.get(field)?.get(row)]);
  };

  it('keeps the value of a silent series and tells its age', () => {
    const frames = [series('sw-01', [40, 41], 5 * HOUR), series('sw-02', [50, 51], MINUTE)];
    expect(read(frames, staleness)).toEqual([
      [41, 5 * HOUR],
      [51, undefined],
    ]);
    expect(withLabelledSeries(devices, frames, devices.fields[0], ['device']).old.size).toBe(0);
  });

  it('counts the age from the last real value, not from the empty points after it', () => {
    expect(read([series('sw-01', [41, NaN, null], 9 * MINUTE)], staleness)[0]).toEqual([41, 11 * MINUTE]);
  });

  it('takes the recent series of a metric when an exporter came back with other labels', () => {
    const before = series('sw-01', [40], 5 * HOUR, { instance: 'a' });
    const after = series('sw-01', [45], MINUTE, { instance: 'b' });
    expect(read([before, after], staleness)[0]).toEqual([45, undefined]);
    expect(read([after, before], staleness)[0]).toEqual([45, undefined]);
    // Without threshold the first one counts, as before.
    expect(read([before, after])[0]).toEqual([40, undefined]);
    const older = series('sw-01', [45], 6 * HOUR, { instance: 'b' });
    expect(read([before, older], staleness)[0]).toEqual([40, 5 * HOUR]);
  });

  it('never calls old a series without time', () => {
    expect(read([series('sw-01', [40])], staleness)[0]).toEqual([40, undefined]);
  });
});
