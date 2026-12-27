import { staleAge } from './data/age';
import { DEFAULT_UP_VALUES } from './data/status';
import { rackPower } from './layout/health';
import { buildModel, ModelOptions } from './model';
import { DataFrame, FieldType, toDataFrame } from '@grafana/data';
import { csvToFrame, describeModel, loadFixture } from './testing/fixtures';

const options = (o: Partial<ModelOptions> = {}): ModelOptions => ({
  frames: {},
  columns: {},
  valueFields: [],
  upValues: DEFAULT_UP_VALUES,
  racks: [],
  ...o,
});

const model = (fixture: string, o?: Partial<ModelOptions>) => buildModel(loadFixture(fixture), options(o));

describe('fixtures', () => {
  // The snapshots are the reviewed reference layouts: positions, faces, heights, errors.
  it.each([
    'basic',
    'two-faces',
    'desc-units',
    'zero-u',
    'collisions',
    'auto-height',
    'multi-rack',
    'prometheus-auto',
    'children',
    'ten-inch',
  ])('%s', (fixture) => {
    expect(describeModel(model(fixture))).toMatchSnapshot();
  });

  it('multi-rack, racks ordered by the options', () => {
    const m = model('multi-rack', { racks: ['PAR1-A5', 'Paris A1', 'PAR1-A3'] });
    expect(m.racks.map((r) => r.rack.id)).toEqual(['PAR1-A5', 'PAR1-A1', 'PAR1-A3']);
    expect(m.errors).toEqual([]);
  });

  it('basic, every state', () => {
    const states = model('basic').racks[0].front.map((p) => p.device.state);
    expect(new Set(states)).toEqual(new Set(['up', 'down', 'unknown']));
  });

  it('multi-rack, temperature for most devices and current for the PDUs', () => {
    const m = model('multi-rack', { valueFields: ['value', 'current'] });
    const pdu = m.racks[0].zeroU.find((d) => d.name === 'pdu-a3-a');
    const sw = m.racks[0].front.find((p) => p.device.name === 'sw-a3-tor-01')?.device;
    expect([pdu?.value, m.devicesFrame?.fields[pdu!.valueField!].name]).toEqual([10.3, 'current']);
    expect([sw?.value, m.devicesFrame?.fields[sw!.valueField!].name]).toEqual([48.4, 'value']);
  });

  it('multi-rack, alerts on their devices', () => {
    const devices = model('multi-rack').racks.flatMap((r) => r.front.map((p) => p.device));
    const sw = devices.find((d) => d.name === 'sw-a3-tor-01');
    expect(sw?.alerts.map((a) => a.name)).toEqual(['InterfaceErrors', 'HighCpu']);
  });
});

describe('labelled series', () => {
  const inventory = () => csvToFrame('device,rack,position\nsw-01,R1,40\nsw-02,R1,39\n', 'A');
  const wide = (host = 'host') =>
    toDataFrame({
      refId: 'B',
      fields: [
        { name: 'Time', type: FieldType.time, values: [1000] },
        { name: 'a', type: FieldType.number, values: [1], labels: { [host]: 'sw-01', item: 'Device up' } },
        { name: 'b', type: FieldType.number, values: [0], labels: { [host]: 'sw-02', item: 'Device up' } },
        { name: 'c', type: FieldType.number, values: [44], labels: { [host]: 'sw-01', item: 'Temperature' } },
      ],
    });
  const states = (m: ReturnType<typeof buildModel>) =>
    m.racks.flatMap((r) => r.front.map((p) => [p.device.name, p.device.state, p.device.value]));

  it('gives the devices the last values of the series whose host or device label names them, without a join', () => {
    const m = buildModel(
      [inventory(), wide()],
      options({ columns: { status: 'Device up' }, valueFields: ['Temperature'] })
    );
    expect(states(m)).toEqual([
      ['sw-01', 'up', 44],
      ['sw-02', 'down', undefined],
    ]);
    expect(m.errors).toEqual([]);
  });

  it('reads the label named in the options', () => {
    const m = buildModel(
      [inventory(), wide('hostname')],
      options({ columns: { status: 'Device up' }, seriesLabel: 'hostname' })
    );
    expect(states(m).map((s) => s[1])).toEqual(['up', 'down']);
  });
});

describe('stale data', () => {
  const MINUTE = 60_000;
  const HOUR = 60 * MINUTE;
  const NOW = 1_800_000_000_000;
  const RECENT = MINUTE;
  const OLD = 5 * HOUR;
  const metric = (name: string, value: number, age: number) =>
    toDataFrame({
      fields: [
        { name: 'Time', type: FieldType.time, values: [NOW - age] },
        { name: 'Value', type: FieldType.number, values: [value], labels: { __name__: name, device: 'srv-01' } },
      ],
    });
  const build = (frames: DataFrame[], o: Partial<ModelOptions> = {}) =>
    buildModel(
      [csvToFrame('device,rack,position\nsrv-01,R1,10\n', 'A'), ...frames],
      options({ columns: { status: 'up' }, valueFields: ['temp', 'current'], staleAfter: '10m', until: NOW, ...o })
    );
  const device = (m: ReturnType<typeof buildModel>) => m.racks[0].front[0].device;

  // The table of the specification: age of the status, age of the value, then the state and the value drawn.
  it.each([
    [RECENT, RECENT, 'up', 40],
    [RECENT, OLD, 'up', undefined],
    [RECENT, undefined, 'up', undefined],
    [OLD, RECENT, 'unknown', 40],
    [undefined, RECENT, 'unknown', 40],
    [OLD, OLD, 'stale', undefined],
    [OLD, undefined, 'stale', undefined],
    [undefined, OLD, 'stale', undefined],
    [undefined, undefined, 'unknown', undefined],
  ])('status aged %p and value aged %p: %p', (status, value, state, drawn) => {
    const d = device(
      build([
        ...(status === undefined ? [] : [metric('up', 1, status)]),
        ...(value === undefined ? [] : [metric('temp', 40, value)]),
      ])
    );
    expect([d.state, d.value]).toEqual([state, drawn]);
    expect(d.old?.status).toEqual(status === OLD ? { state: 'up', age: OLD } : undefined);
    expect(d.old?.value).toEqual(value === OLD ? { value: 40, valueField: expect.any(Number), age: OLD } : undefined);
  });

  it('gives the age of the state, else of the value, to a stale device only', () => {
    expect(staleAge(device(build([metric('up', 1, OLD), metric('temp', 40, 2 * OLD)])))).toBe(OLD);
    expect(staleAge(device(build([metric('temp', 40, 2 * OLD)])))).toBe(2 * OLD);
    expect(staleAge(device(build([metric('up', 1, RECENT), metric('temp', 40, OLD)])))).toBeUndefined();
  });

  it('is stale too when the last known state was out of service', () => {
    const d = device(build([metric('up', 0, OLD)]));
    expect([d.state, d.old?.status?.state]).toEqual(['stale', 'down']);
  });

  it('takes the next colour field when the first one is old', () => {
    const m = build([metric('temp', 40, OLD), metric('current', 6, RECENT)]);
    expect([device(m).value, m.devicesFrame?.fields[device(m).valueField!].name]).toEqual([6, 'current']);
  });

  it('leaves an old power draw out of the rack', () => {
    const o = { columns: { status: 'up', power: 'watts' } };
    const m = build([metric('up', 1, RECENT), metric('watts', 300, OLD)], o);
    expect(device(m).power).toBeUndefined();
    expect(device(m).old?.power).toEqual({ watts: 300, age: OLD });
    expect(rackPower(m.racks[0]).draw).toBeUndefined();
  });

  it('is off without threshold', () => {
    const m = build([metric('up', 1, OLD), metric('temp', 40, OLD)], { staleAfter: '' });
    expect([device(m).state, device(m).value, device(m).old]).toEqual(['up', 40, undefined]);
    expect(m.errors).toEqual([]);
  });

  it.each(['10 min', '$stale'])('lists the unreadable threshold %p and draws the racks as without it', (staleAfter) => {
    const m = build([metric('up', 1, OLD)], { staleAfter });
    expect(m.errors).toEqual([
      { kind: 'option', message: `Stale after "${staleAfter}" is not a duration such as 10m or 1h.` },
    ]);
    expect(device(m).state).toBe('up');
  });

  it('never calls stale the devices of data without time', () => {
    const m = buildModel(loadFixture('basic'), options({ staleAfter: '10m', until: NOW }));
    expect(describeModel(m)).toBe(describeModel(model('basic')));
  });

  describe('of joined tables', () => {
    // What Join by field gives: the device, then the fields of each query, each with its own time.
    const joined = (inventoryAge: number, temperatureAge: number, statusAge: number, status: number) =>
      toDataFrame({
        refId: 'A',
        fields: [
          { name: 'device', type: FieldType.string, values: ['srv-01'] },
          { name: 'Time', type: FieldType.time, values: [NOW - inventoryAge] },
          { name: 'rack', type: FieldType.string, values: ['R1'] },
          { name: 'position', type: FieldType.number, values: [10] },
          { name: 'Time', type: FieldType.time, values: [NOW - temperatureAge] },
          { name: 'temp', type: FieldType.number, values: [40] },
          { name: 'Time', type: FieldType.time, values: [NOW - statusAge] },
          { name: 'status', type: FieldType.number, values: [status] },
        ],
      });
    const read = (frame: DataFrame) =>
      device(buildModel([frame], options({ valueFields: ['temp'], staleAfter: '10m', until: NOW })));

    it.each([
      ['a device out of service now, with an old temperature', 0, OLD, RECENT, 0, 'down', undefined],
      ['a device in service now, with an old temperature', 0, OLD, RECENT, 1, 'up', undefined],
      ['an old state with a recent temperature', 0, RECENT, OLD, 1, 'unknown', 40],
      ['old measures joined to an inventory of now', 0, OLD, OLD, 1, 'stale', undefined],
      ['recent measures joined to an old inventory', OLD, RECENT, RECENT, 1, 'up', 40],
    ])('dates each measure by the time of its own query: %s', (_, inventory, temperature, at, status, state, value) => {
      const d = read(joined(inventory, temperature, at, status));
      expect([d.state, d.value]).toEqual([state, value]);
    });
  });

  it('keeps the usual gap of a table with several rows per device at the same time', () => {
    const times = Array.from({ length: 24 }, (_, i) => NOW - 40 * MINUTE - (23 - i) * HOUR).flatMap((t) => [
      t,
      t,
      t,
      t,
    ]);
    const frame = toDataFrame({
      refId: 'A',
      fields: [
        { name: 'Time', type: FieldType.time, values: times },
        { name: 'device', type: FieldType.string, values: times.map(() => 'srv-01') },
        { name: 'rack', type: FieldType.string, values: times.map(() => 'R1') },
        { name: 'position', type: FieldType.number, values: times.map(() => 10) },
        { name: 'status', type: FieldType.number, values: times.map(() => 1) },
      ],
    });
    expect(device(buildModel([frame], options({ staleAfter: '10m', until: NOW }))).state).toBe('up');
  });

  it.each([
    ['alone', [null]],
    ['after a dated point', [NOW - OLD, null]],
  ])('never calls old a point of a series without time, %s', (_, times) => {
    const series = toDataFrame({
      fields: [
        { name: 'Time', type: FieldType.time, values: times },
        {
          name: 'Value',
          type: FieldType.number,
          values: times.map(() => 1),
          labels: { __name__: 'up', device: 'srv-01' },
        },
      ],
    });
    expect(device(build([series])).state).toBe('up');
  });
});
