import React from 'react';
import { render, screen } from '@testing-library/react';
import { DataFrame, getPanelDataSummary } from '@grafana/data';
import { RackPanel } from './components/RackPanel';
import { plugin } from './module';
import { csvToFrame, loadFixture } from './testing/fixtures';
import { panelProps } from './testing/panel';
import { RackElevationOptions } from './types';

const presets = (frames: DataFrame[]) => plugin.getPresets({ dataSummary: getPanelDataSummary(frames) }) ?? [];

/** Options of the panel after a click on a preset: Grafana merges them, one level deep. */
const applied = (name: string, options: Partial<RackElevationOptions> = {}) => ({
  ...options,
  ...presets(loadFixture('multi-rack')).find((p) => p.name === name)!.options,
});

describe('presets', () => {
  it('offers the front, both faces and the room when a frame has device and rack columns', () => {
    expect(presets(loadFixture('multi-rack')).map((p) => p.name)).toEqual(['Front', 'Both faces', 'Room']);
    expect(presets([csvToFrame('Device,RACK\nsrv-01,R1\n', 'A')])).toHaveLength(3);
  });

  it('starts the description with the name, since the card only shows the description', () => {
    const all = presets(loadFixture('multi-rack'));
    expect(all.filter((p) => !p.description?.startsWith(`${p.name}: `))).toEqual([]);
  });

  it('is not offered when the preview would have nothing to draw', () => {
    expect(presets([csvToFrame('name,cabinet\nsrv-01,R1\n', 'A')])).toEqual([]);
    expect(presets(loadFixture('multi-rack').filter((f) => f.name === 'racks'))).toEqual([]);
    expect(plugin.getPresets()).toBeUndefined();
  });

  it('changes the display only', () => {
    for (const { options, fieldConfig, cardOptions } of presets(loadFixture('multi-rack'))) {
      expect(Object.keys(options!).sort()).toEqual([
        'autoUnitHeight',
        'face',
        'fitToPanel',
        'showLegend',
        'showRackState',
        'showRackSummary',
        'showUnitNumbers',
        'showZeroU',
      ]);
      // No threshold nor colour: those of the panel stay.
      expect(fieldConfig).toEqual({ defaults: {}, overrides: [] });
      expect(cardOptions).toMatchObject({ maxRows: 200 });
    }
  });

  it('goes from any preset to any other', () => {
    const room = applied('Room');
    expect(applied('Front', room)).toEqual(applied('Front'));
    expect(applied('Both faces', room)).toEqual(applied('Both faces'));
    expect(applied('Room', applied('Both faces'))).toEqual(room);
  });

  it('draws the racks as the preset says', () => {
    const draw = (name: string) => {
      const { unmount } = render(<RackPanel {...panelProps(loadFixture('multi-rack'), applied(name))} />);
      const seen = {
        faces: [...new Set(screen.getAllByTestId(/^rack-PAR/).map((r) => r.getAttribute('data-face')))],
        fitted: screen.getByTestId('rack-svg').hasAttribute('viewBox'),
        numbers: screen.queryAllByTestId('unit-numbers').length > 0,
      };
      unmount();
      return seen;
    };
    expect(draw('Front')).toEqual({ faces: ['front'], fitted: false, numbers: true });
    expect(draw('Both faces')).toEqual({ faces: ['front', 'rear'], fitted: false, numbers: true });
    expect(draw('Room')).toEqual({ faces: ['front'], fitted: true, numbers: false });
  });
});
