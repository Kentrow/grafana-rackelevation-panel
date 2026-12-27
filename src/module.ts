import {
  DataFrame,
  FieldColorModeId,
  FieldType,
  FieldConfigProperty,
  PanelPlugin,
  SelectableValue,
  VisualizationSuggestionScore,
} from '@grafana/data';
import { RackPanel } from './components/RackPanel';
import { buildModel } from './model';
import { extraFields, findField, toText } from './data/mapping';
import { DEFAULT_UP_VALUES } from './data/status';
import { FrameSelect } from './editor/FrameSelect';
import { migrateOptions } from './migrations';
import { presetsSupplier } from './presets';
import { COLUMNS, DEFAULT_OPTIONS, LabelPart, RackElevationOptions } from './types';

const DATA = ['Data'];
const COLUMN_MAPPING = ['Columns'];
const DISPLAY = ['Display'];
const LABELS = ['Labels'];
const INTERACTIONS = ['Interactions'];

/**
 * Options of a multi-select, typed as addMultiSelect wants them. Its TOption is the type of the value, an array, while
 * its options hold one item each: the only cast of the module, kept here.
 */
const multiOptions = <T>(options: Array<SelectableValue<T>>) => options as unknown as Array<SelectableValue<T[]>>;

const LABEL_PARTS: Array<{ value: LabelPart; label: string }> = [
  { value: 'name', label: 'Name' },
  { value: 'model', label: 'Model' },
  { value: 'value', label: 'Value' },
  { value: 'role', label: 'Role' },
];

/** Numeric fields of the data, offered as colour fields. */
/** Devices frame of the panel, with the columns of the labelled series, as the panel reads it. */
function devicesFrameOf(frames: DataFrame[] | undefined, options: Partial<RackElevationOptions> | undefined) {
  return buildModel(frames ?? [], {
    ...DEFAULT_OPTIONS,
    ...options,
    racks: [],
  }).devicesFrame;
}

/** Columns that a column of the contract can be mapped to: those of the devices frame, labelled series included. */
async function columnNamesOf(frames: DataFrame[] | undefined, options: Partial<RackElevationOptions> | undefined) {
  const names = new Set<string>();
  const devices = devicesFrameOf(frames, options);
  for (const frame of [...(devices ? [devices] : []), ...(frames ?? [])]) {
    frame.fields.filter((f) => !f.labels).forEach((f) => names.add(f.config.displayName || f.name));
  }
  return [...names].map((name) => ({ value: name, label: name }));
}

/** Numeric columns for the colour: those of the devices frame, labelled series included, and of the other tables. */
async function fieldNamesOf(frames: DataFrame[] | undefined, options: Partial<RackElevationOptions> | undefined) {
  const names = new Set<string>();
  const devices = devicesFrameOf(frames, options);
  for (const frame of [...(devices ? [devices] : []), ...(frames ?? [])]) {
    frame.fields
      .filter((f) => f.type === FieldType.number && !f.labels)
      .forEach((f) => names.add(f.config.displayName || f.name));
  }
  return [...names].map((name) => ({ value: name, label: name }));
}

/** Roles found in the data, offered by the role filter. */
/** Extra columns of the devices frame, found as the panel finds it: those the card can show. */
async function cardColumnsOf(frames: DataFrame[] | undefined, options: Partial<RackElevationOptions> | undefined) {
  const devices = devicesFrameOf(frames, options);
  return (devices ? extraFields(devices, options?.columns ?? {}, options?.valueFields ?? []) : []).map((f) => {
    const name = f.config.displayName || f.name;
    return { value: name, label: name };
  });
}

async function rolesOf(frames: DataFrame[] | undefined, roleColumn: string | undefined) {
  const roles = new Set<string>();
  for (const frame of frames ?? []) {
    const field = findField(frame, roleColumn || 'role');
    field?.values.forEach((v) => {
      const role = toText(v);
      if (role) {
        roles.add(role);
      }
    });
  }
  return [...roles].sort().map((role) => ({ value: role, label: role }));
}

const COLUMN_HELP: Record<string, string> = {
  device: 'Unique device name, the join key with the alerts frame.',
  rack: 'Rack the device is in.',
  position: 'Lowest-numbered unit occupied (NetBox). Empty for 0U devices.',
  u_height: 'Height in units, 1 by default.',
  face: 'front or rear, front by default.',
  is_full_depth: 'Seen from both faces, true by default.',
  role: 'Used by the role filter and the label.',
  model: 'Shown in the tooltip and the label.',
  status: 'In service when one of the In service values; no value means not monitored.',
  parent_device: 'Child devices are listed in the tooltip of their parent instead of being placed.',
};

export const plugin = new PanelPlugin<RackElevationOptions>(RackPanel)
  .setMigrationHandler(migrateOptions)
  // Standard options apply to the colour field: thresholds, colour scheme, value mappings, unit, decimals, links.
  .useFieldConfig({
    // The panel never draws an empty value, and has no actions. Min and max stay: they place the percent thresholds and
    // the continuous colour schemes.
    disableStandardOptions: [FieldConfigProperty.Actions, FieldConfigProperty.NoValue],
    standardOptions: {
      [FieldConfigProperty.Color]: {
        settings: { byValueSupport: true, bySeriesSupport: false, preferThresholdsMode: true },
        defaultValue: { mode: FieldColorModeId.Thresholds },
      },
    },
  })
  .setPanelOptions((builder) => {
    builder
      .addCustomEditor({
        id: 'frames.devices',
        path: 'frames.devices',
        name: 'Devices frame',
        description: 'Query refId or frame name. Empty: the frame with device and position or u_height columns.',
        category: DATA,
        editor: FrameSelect,
      })
      .addCustomEditor({
        id: 'frames.racks',
        path: 'frames.racks',
        name: 'Racks frame',
        description: 'Optional. Empty: the frame with a rack column and no device column.',
        category: DATA,
        editor: FrameSelect,
      })
      .addCustomEditor({
        id: 'frames.alerts',
        path: 'frames.alerts',
        name: 'Alerts frame',
        description: 'Optional. Empty: the frame with an alertname column.',
        category: DATA,
        editor: FrameSelect,
      })
      .addStringArray({
        path: 'upValues',
        name: 'In service values',
        description: 'Status values that mean in service, ignoring case. Any other value means out of service.',
        category: DATA,
        defaultValue: DEFAULT_UP_VALUES,
      })
      .addTextInput({
        path: 'seriesLabel',
        name: 'Series device label',
        description:
          'Label of the time series that names their device, such as host for Zabbix: each series gives its device a column named after its metric (item, __name__), with its last value, without a join. Empty: the device column name, then host.',
        category: DATA,
        defaultValue: DEFAULT_OPTIONS.seriesLabel,
        settings: { placeholder: 'device, then host' },
      })
      .addStringArray({
        path: 'criticalSeverities',
        name: 'Critical severities',
        description: 'Severities of the alerts frame drawn as critical, in red, ignoring case: 4 and 5 for Zabbix.',
        category: DATA,
        defaultValue: DEFAULT_OPTIONS.criticalSeverities,
      })
      .addTextInput({
        path: 'staleAfter',
        name: 'Stale after',
        description:
          'Age from which a measure is no longer drawn as current, such as 10m or 1h, or a variable. A device without recent state or value is drawn as stale. Counted to the end of the time range; data without time never gets old. Empty: off.',
        category: DATA,
        defaultValue: DEFAULT_OPTIONS.staleAfter,
        settings: { placeholder: 'off' },
      });
    builder.addMultiSelect({
      path: 'valueFields',
      name: 'Colour fields',
      description:
        'Fields giving the colour, in order: each device takes the first one with a value, for instance temperature for servers and current for PDUs. Each field keeps its own thresholds and unit with an override "Fields with name". Empty: the value column.',
      category: DATA,
      defaultValue: DEFAULT_OPTIONS.valueFields,
      settings: {
        allowCustomValue: true,
        options: [],
        getOptions: async (context) => multiOptions(await fieldNamesOf(context.data, context.options)),
      },
    });
    // The value column is replaced by the colour fields above.
    // A select of our own rather than the field name picker of Grafana: it also offers the metrics of the labelled
    // series, such as the "Device up" item of Zabbix, and accepts a typed name.
    for (const column of COLUMNS.filter((c) => c !== 'value')) {
      builder.addSelect({
        path: `columns.${column}`,
        name: column,
        description: COLUMN_HELP[column],
        category: COLUMN_MAPPING,
        settings: {
          allowCustomValue: true,
          isClearable: true,
          placeholder: `${column} (default)`,
          options: [],
          getOptions: async (context) => columnNamesOf(context.data, context.options),
        },
      });
    }
    return builder
      .addStringArray({
        path: 'racks',
        name: 'Racks',
        description:
          'Racks to show, in this order, by id or name. Variables allowed, multi-value included. Empty: all.',
        category: DISPLAY,
        defaultValue: DEFAULT_OPTIONS.racks,
      })
      .addRadio({
        path: 'face',
        name: 'Face',
        category: DISPLAY,
        defaultValue: DEFAULT_OPTIONS.face,
        settings: {
          options: [
            { value: 'front', label: 'Front' },
            { value: 'rear', label: 'Rear' },
            { value: 'both', label: 'Both' },
          ],
        },
      })
      .addBooleanSwitch({
        path: 'autoUnitHeight',
        name: 'Auto unit height',
        description: 'The tallest rack fills the panel height; the racks scroll sideways if they are too wide.',
        category: DISPLAY,
        defaultValue: DEFAULT_OPTIONS.autoUnitHeight,
        showIf: (o) => !o.fitToPanel,
      })
      .addNumberInput({
        path: 'unitHeight',
        name: 'Unit height',
        description: 'Height of one rack unit, in pixels. Labels are hidden below 10.',
        category: DISPLAY,
        defaultValue: DEFAULT_OPTIONS.unitHeight,
        settings: { min: 4, max: 60, integer: true },
        showIf: (o) => o.fitToPanel || !o.autoUnitHeight,
      })
      .addBooleanSwitch({
        path: 'fitToPanel',
        name: 'Fit to panel',
        description: 'Scale the racks to the panel size instead of scrolling.',
        category: DISPLAY,
        defaultValue: DEFAULT_OPTIONS.fitToPanel,
      })
      .addBooleanSwitch({
        path: 'showZeroU',
        name: 'Show 0U band',
        description: 'Devices without position, such as PDUs, in a band right of the rack.',
        category: DISPLAY,
        defaultValue: DEFAULT_OPTIONS.showZeroU,
      })
      .addBooleanSwitch({
        path: 'showUnitNumbers',
        name: 'Show unit numbers',
        category: DISPLAY,
        defaultValue: DEFAULT_OPTIONS.showUnitNumbers,
      })
      .addBooleanSwitch({
        path: 'showRackSummary',
        name: 'Show free units',
        description: 'Number of free units of the face under the rack name.',
        category: DISPLAY,
        defaultValue: DEFAULT_OPTIONS.showRackSummary,
      })
      .addBooleanSwitch({
        path: 'showRackState',
        name: 'Show rack state',
        description:
          'A dot next to the rack name: red when a device is out of service, green when all monitored devices are in service, grey when none is monitored; and the count of active alerts.',
        category: DISPLAY,
        defaultValue: DEFAULT_OPTIONS.showRackState,
      })
      .addTextInput({
        path: 'freeSpace',
        name: 'Free space for',
        description:
          'Units of a new device, such as 2, or a variable such as $space: the blocks of free units where it fits are outlined on each face. Empty: off.',
        category: DISPLAY,
        defaultValue: DEFAULT_OPTIONS.freeSpace,
        settings: { placeholder: '2' },
      })
      .addBooleanSwitch({
        path: 'freeSpaceFullDepth',
        name: 'Full-depth device',
        description: 'The new device needs its units free on both faces; off, on the face drawn only.',
        category: DISPLAY,
        defaultValue: DEFAULT_OPTIONS.freeSpaceFullDepth,
        showIf: (options) => Boolean(options.freeSpace?.trim()),
      })
      .addBooleanSwitch({
        path: 'showLegend',
        name: 'Show legend',
        description: 'Devices in service, out of service and not monitored, and active alerts, at the bottom.',
        category: DISPLAY,
        defaultValue: DEFAULT_OPTIONS.showLegend,
      })
      .addTextInput({
        path: 'labelTemplate',
        name: 'Label template',
        description:
          'Optional. {column} is replaced with any column of the device row, such as {device} · {ip}; {value} is the colour value with its unit. Replaces the label parts below.',
        category: LABELS,
        defaultValue: DEFAULT_OPTIONS.labelTemplate,
        settings: { placeholder: '{device} · {value}' },
      })
      .addMultiSelect({
        path: 'label',
        name: 'Label',
        description: 'Parts of the device label, in the order picked, on one line.',
        category: LABELS,
        defaultValue: DEFAULT_OPTIONS.label,
        showIf: (options) => !options.labelTemplate?.trim(),
        settings: { options: multiOptions(LABEL_PARTS) },
      })
      .addTextInput({
        path: 'labelSeparator',
        name: 'Separator',
        category: LABELS,
        defaultValue: DEFAULT_OPTIONS.labelSeparator,
        showIf: (options) => !options.labelTemplate?.trim(),
      })
      .addMultiSelect({
        path: 'roles',
        name: 'Role filter',
        description:
          'Devices of other roles are faded and inert, the racks keep their shape. Type a variable such as $role to follow the dashboard. Empty: all.',
        category: INTERACTIONS,
        defaultValue: DEFAULT_OPTIONS.roles,
        settings: {
          allowCustomValue: true,
          options: [],
          getOptions: async (context) => multiOptions(await rolesOf(context.data, context.options?.columns?.role)),
        },
      })
      .addTextInput({
        path: 'highlightVariable',
        name: 'Highlight variable',
        description:
          'Dashboard variable holding device names, written with its $ so that the panel follows its changes: those devices get a thick border and the others fade, for instance when arriving from an alert with var-device=<name>. A * in a value stands for any characters, as in sw-a1-*. Nothing happens if the dashboard has no such variable.',
        category: INTERACTIONS,
        defaultValue: DEFAULT_OPTIONS.highlightVariable,
      })
      .addBooleanSwitch({
        path: 'showTooltip',
        name: 'Tooltip',
        description: 'Device card on hover: inventory, state, value, extra columns, alerts and child devices.',
        category: INTERACTIONS,
        defaultValue: DEFAULT_OPTIONS.showTooltip,
      })
      .addMultiSelect({
        path: 'cardColumns',
        name: 'Card columns',
        description:
          'Columns written in the device card under its inventory, in this order. Empty: every column that is not in the data contract.',
        category: INTERACTIONS,
        defaultValue: DEFAULT_OPTIONS.cardColumns,
        showIf: (options) => options.showTooltip,
        settings: {
          allowCustomValue: true,
          options: [],
          getOptions: async (context) => multiOptions(await cardColumnsOf(context.data, context.options)),
        },
      });
  })
  // Offered in the visualization picker when a frame has rack and position columns.
  .setSuggestionsSupplier((summary) => {
    const fits = summary.rawFrames?.some((f) => findField(f, 'rack') && findField(f, 'position'));
    return fits ? [{ name: 'Rack elevation', score: VisualizationSuggestionScore.Good }] : undefined;
  })
  .setPresetsSupplier(presetsSupplier);
