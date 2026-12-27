import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  createTheme,
  DataFrame,
  dateTime,
  FieldType,
  getDisplayProcessor,
  LoadingState,
  toDataFrame,
} from '@grafana/data';
import { csvToFrame } from '../testing/fixtures';
import { panelProps } from '../testing/panel';
import { RackElevationOptions } from '../types';
import { RackPanel } from './RackPanel';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const NOW = Date.UTC(2026, 11, 27, 12);

/** A series of one point, of this age. */
function metric(name: string, value: number, age: number, unit?: string): DataFrame {
  const frame = toDataFrame({
    fields: [
      { name: 'Time', type: FieldType.time, values: [NOW - age] },
      {
        name: 'Value',
        type: FieldType.number,
        values: [value],
        labels: { __name__: name, device: 'srv-01' },
        config: { unit },
      },
    ],
  });
  const field = frame.fields[1];
  field.display = getDisplayProcessor({ field, theme: createTheme() });
  return frame;
}

const SILENT = [metric('up', 1, 5 * HOUR), metric('temperature', 48.4, 5 * HOUR, 'celsius')];

function panel(
  series: DataFrame[],
  options: Partial<RackElevationOptions> = {},
  { to = NOW, startTime = NOW, state = LoadingState.Done, variables = {} as Record<string, string[]> } = {}
) {
  const props = panelProps(
    [csvToFrame('device,rack,position,u_height\nsrv-01,R1,10,2\n', 'A'), ...series],
    {
      columns: { status: 'up' },
      valueFields: ['temperature'],
      unitHeight: 20,
      autoUnitHeight: false,
      staleAfter: '10m',
      ...options,
    },
    variables
  );
  const range = { from: dateTime(to - 6 * HOUR), to: dateTime(to) };
  const timeRange = { ...range, raw: range };
  const request = { startTime } as NonNullable<typeof props.data.request>;
  return <RackPanel {...props} data={{ ...props.data, state, timeRange, request }} timeRange={timeRange} />;
}

const device = () => screen.getByTestId('device-srv-01');
const card = () => {
  fireEvent.mouseMove(device().querySelector('rect')!);
  return Object.fromEntries(
    [...screen.getByTestId('device-tooltip').querySelectorAll('tr')].map((tr) => [
      tr.querySelector('th')!.textContent,
      tr.querySelector('td')!.textContent,
    ])
  );
};

describe('stale devices', () => {
  it('draws a silent device in plain grey with a dashed border and the age after its label', () => {
    render(panel(SILENT));
    expect(device()).toHaveAttribute('data-state', 'stale');
    expect(device().querySelector('text')).toHaveTextContent('srv-01 · 5h');
    expect(device().querySelector('text')).not.toHaveAttribute('text-decoration');
    // One rectangle: no hatching over it.
    expect(device().querySelectorAll('rect')).toHaveLength(1);
    expect(device().querySelector('rect')).toHaveAttribute('stroke-dasharray', '4 2');
    expect(device()).toHaveAccessibleName('srv-01 · 5h · stale, last data 5h ago');
    expect(screen.getByTestId('rack-state')).toHaveAttribute('data-state', 'stale');
  });

  it('keeps the solid border of the highlight', () => {
    render(panel(SILENT, { highlightVariable: '$device' }, { variables: { device: ['srv-01'] } }));
    expect(device().querySelector('rect')).not.toHaveAttribute('stroke-dasharray');
  });

  it('shows the last measures and their age in the card', () => {
    render(panel(SILENT));
    expect(card()).toMatchObject({ 'Last state': 'In service, 5h ago', Value: '48.4 °C, 5h ago' });
    expect(screen.getByTestId('device-tooltip')).toHaveTextContent('Stale');
  });

  it('draws by its state a device whose value alone is old, and keeps the old value in the card', () => {
    render(panel([metric('up', 1, MINUTE), SILENT[1]]));
    expect(device()).toHaveAttribute('data-state', 'up');
    expect(device().querySelector('text')).toHaveTextContent(/^srv-01$/);
    const rows = card();
    expect(rows.Value).toBe('48.4 °C, 5h ago');
    expect(rows).not.toHaveProperty('Last state');
    expect(screen.getByTestId('device-tooltip')).toHaveTextContent('In service');
  });

  it('keeps in the card the old value of a colour field that gave way to the next one', () => {
    render(panel([...SILENT, metric('current', 6, MINUTE, 'amp')], { valueFields: ['temperature', 'current'] }));
    expect(card()).toMatchObject({ Value: '6 A', temperature: '48.4 °C, 5h ago' });
  });

  it('gives the age of the old power and extra columns in the card', () => {
    const series = [metric('up', 1, MINUTE), metric('watts', 300, 5 * HOUR), metric('fans', 4, 2 * HOUR)];
    render(panel(series, { columns: { status: 'up', power: 'watts' } }));
    expect(card()).toMatchObject({ Power: '300 W, 5h ago', fans: '4, 2h ago' });
    expect(screen.queryByTestId('rack-power')).toBeNull();
  });

  it('leaves an old measure out of the label template, and ends the label with the age', () => {
    render(panel(SILENT, { labelTemplate: '{device} {temperature} {value}' }));
    expect(device().querySelector('text')).toHaveTextContent(/^srv-01 · 5h$/);
  });

  it('counts the stale devices in the legend with the option only', () => {
    const { rerender } = render(panel(SILENT));
    expect(screen.getByTestId('rack-legend')).toHaveTextContent('0 in service0 out of service1 stale0 not monitored');
    rerender(panel(SILENT, { staleAfter: '' }));
    expect(screen.getByTestId('rack-legend')).toHaveTextContent('1 in service0 out of service0 not monitored');
    rerender(panel(SILENT, { staleAfter: 'soon' }));
    expect(screen.getByTestId('rack-legend')).not.toHaveTextContent('stale');
    expect(screen.getByTestId('rack-errors')).toBeInTheDocument();
  });

  it('counts the ages to the request when the range ends in the future', () => {
    render(panel([metric('up', 1, MINUTE)], {}, { to: NOW + 12 * HOUR }));
    expect(device()).toHaveAttribute('data-state', 'up');
  });

  it('counts the ages to the end of a past range', () => {
    render(panel([metric('up', 1, 24 * HOUR)], {}, { to: NOW - 24 * HOUR + MINUTE }));
    expect(device()).toHaveAttribute('data-state', 'up');
  });

  it('reads the threshold from a variable', () => {
    render(panel(SILENT, { staleAfter: '$stale' }, { variables: { stale: ['10m'] } }));
    expect(device()).toHaveAttribute('data-state', 'stale');
  });

  it('does not age the previous data while a refresh is loading', () => {
    // The end of the range is Today at midnight: Grafana gives the previous points with the time of the new request.
    const to = NOW + 12 * HOUR;
    const { rerender } = render(panel([metric('up', 1, MINUTE)], {}, { to }));
    rerender(panel([metric('up', 1, MINUTE)], {}, { to, startTime: NOW + 15 * MINUTE, state: LoadingState.Loading }));
    expect(device()).toHaveAttribute('data-state', 'up');
    rerender(panel([metric('up', 1, MINUTE)], {}, { to, startTime: NOW + 15 * MINUTE }));
    expect(device()).toHaveAttribute('data-state', 'stale');
  });

  it('does not call not monitored a device whose state is old and whose value is recent', () => {
    render(panel([metric('up', 0, 5 * HOUR), metric('temperature', 40, MINUTE, 'celsius')]));
    expect(card()).toMatchObject({ 'Last state': 'Out of service, 5h ago', Value: '40 °C' });
    expect(screen.getByTestId('device-tooltip')).toHaveTextContent('No recent state');
    expect(screen.getByTestId('device-tooltip')).not.toHaveTextContent('Not monitored');
    expect(device()).toHaveAccessibleName('srv-01 · 40 °C · no recent state');
  });
});
