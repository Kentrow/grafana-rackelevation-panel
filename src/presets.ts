import { VisualizationPresetsSupplier, VisualizationSuggestion } from '@grafana/data';
import { findField } from './data/mapping';
import { RackElevationOptions } from './types';

/** Rows of each frame given to the preview of a preset: a few racks are enough for a card. */
const PREVIEW_ROWS = 200;

/** Display options set by every preset, so that each one can replace any other. */
const DISPLAY = {
  face: 'front',
  autoUnitHeight: true,
  fitToPanel: false,
  showUnitNumbers: true,
  showRackSummary: true,
  showRackState: true,
  showLegend: true,
  // Also in the room: without the band, a PDU out of service would not be seen.
  showZeroU: true,
} satisfies Partial<RackElevationOptions>;

// Grafana only shows the description on hover: it starts with the name.
const PRESETS: Array<VisualizationSuggestion<RackElevationOptions>> = [
  { name: 'Front', description: 'Front: the front of the racks, at the height of the panel', options: DISPLAY },
  {
    name: 'Both faces',
    description: 'Both faces: front and rear of each rack side by side, at the height of the panel',
    options: { ...DISPLAY, face: 'both' },
  },
  {
    name: 'Room',
    description: 'Room: the front of every rack, scaled down to the panel, without unit numbers',
    options: { ...DISPLAY, fitToPanel: true, showUnitNumbers: false, showRackSummary: false },
  },
];

/**
 * Presets of the Panel styles section of the panel editor. Grafana merges their options with those of the panel, but
 * draws their previews without the latter: mapped columns are unknown there, so the presets are only offered when a
 * frame has the device and rack columns under their own names.
 */
export const presetsSupplier: VisualizationPresetsSupplier<RackElevationOptions> = ({ dataSummary }) => {
  const drawable = dataSummary?.rawFrames?.some((f) => findField(f, 'device') && findField(f, 'rack'));
  return drawable
    ? PRESETS.map((p) => ({ ...p, options: { ...p.options }, cardOptions: { maxRows: PREVIEW_ROWS } }))
    : undefined;
};
