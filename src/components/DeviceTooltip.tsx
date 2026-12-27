import React from 'react';
import { css } from '@emotion/css';
import { DataFrame, formattedValueToString, GrafanaTheme2 } from '@grafana/data';
import { useStyles2 } from '@grafana/ui';
import { ageText, OldMeasures } from '../data/age';
import { cardFields, toText } from '../data/mapping';
import { unitRange } from '../layout/errors';
import { powerText } from '../layout/health';
import { ColumnMapping, Device, Rack } from '../types';
import { DeviceLook } from './deviceLook';

interface Props {
  device: Device;
  rack: Rack;
  look?: DeviceLook;
  frame?: DataFrame;
  columns: ColumnMapping;
  valueFields: string[];
  /** Extra columns to show, in this order; all of them when empty. */
  cardColumns?: string[];
  /** Measures of the frame that are too old, shown with their age. */
  old: OldMeasures;
}

const STATES = { up: 'In service', down: 'Out of service', stale: 'Stale', unknown: 'Not monitored' };

/** State of a device in words. One whose state is old but whose value is recent is monitored: only its state is missing. */
const stateText = ({ state, old }: Device) => (state === 'unknown' && old?.status ? 'No recent state' : STATES[state]);

/** Text of a measure, followed by its age when it is too old: `48.4 °C, 5h ago`. */
const aged = (text: string, age: number | undefined) => (age === undefined ? text : `${text}, ${ageText(age)} ago`);

/** Old value of a colour field: the Value row, or a row of its own when another field gives the colour. */
function oldValueRow({ value, old }: Device, frame: DataFrame | undefined): Array<[string, string]> {
  if (!old?.value) {
    return [];
  }
  const field = frame?.fields[old.value.valueField];
  const text = field?.display ? formattedValueToString(field.display(old.value.value)) : String(old.value.value);
  const name = value === undefined ? 'Value' : field?.config.displayName || field?.name || 'Value';
  return [[name, aged(text, old.value.age)]];
}

/**
 * Fields of the devices frame that no column uses, as name and text for one row. Their values are shown as they are:
 * the unit of the field config is meant for the colour field, not for a serial number or a port count.
 */
function extraValues(
  frame: DataFrame | undefined,
  columns: ColumnMapping,
  valueFields: string[],
  cardColumns: string[] | undefined,
  old: OldMeasures,
  row: number
): Array<[string, string]> {
  if (!frame) {
    return [];
  }
  return cardFields(frame, columns, valueFields, cardColumns).flatMap((field): Array<[string, string]> => {
    const text = toText(field.values[row]);
    if (text === undefined) {
      return [];
    }
    return [[field.config.displayName || field.name, aged(text, old.get(field)?.get(row))]];
  });
}

/** Device card shown on hover. */
export const DeviceTooltip = ({ device, rack, look, frame, columns, valueFields, cardColumns, old }: Props) => {
  const styles = useStyles2(getStyles);
  const units =
    device.position === undefined || device.uHeight <= 0
      ? '0U'
      : unitRange(device.position, Math.max(device.position, device.position + device.uHeight - 1));
  const oldStatus = device.old?.status;
  const power = device.power ?? device.old?.power?.watts;
  const rows: Array<[string, string | undefined]> = [
    ['Last state', oldStatus && aged(STATES[oldStatus.state], oldStatus.age)],
    ['Model', device.model],
    ['Role', device.role],
    ['Rack', rack.name],
    ['Units', units],
    ['Face', `${device.face}${device.fullDepth ? ', full depth' : ''}`],
    ['Value', look?.valueText],
    ...oldValueRow(device, frame),
    ['Power', power !== undefined ? aged(powerText({ draw: power }) ?? '', device.old?.power?.age) : undefined],
    ...extraValues(frame, columns, valueFields, cardColumns, old, device.row),
  ];
  return (
    <div data-testid="device-tooltip">
      <div className={styles.header}>
        <strong>{device.name}</strong>
        <span className={styles.state[device.state]}>{stateText(device)}</span>
      </div>
      <table className={styles.table}>
        <tbody>
          {rows
            .filter(([, value]) => value !== undefined && value !== '')
            // Keyed by position: an extra column can be named like a row of the card, such as Units.
            .map(([name, value], i) => (
              <tr key={i}>
                <th>{name}</th>
                <td>{value}</td>
              </tr>
            ))}
        </tbody>
      </table>
      {device.alerts.length > 0 && (
        <div className={styles.section} data-testid="device-tooltip-alerts">
          <div className={styles.title}>Active alerts</div>
          {device.alerts.map((a, i) => (
            <div key={i}>
              {a.name ?? 'Alert'}
              {a.severity && <span className={styles.muted}> · {a.severity}</span>}
            </div>
          ))}
        </div>
      )}
      {device.children.length > 0 && (
        <div className={styles.section} data-testid="device-tooltip-children">
          <div className={styles.title}>Child devices</div>
          {device.children.map((c) => (
            <div key={c.name}>
              {c.name}
              <span className={styles.muted}>{[c.model, stateText(c)].filter(Boolean).map((t) => ` · ${t}`)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const getStyles = (theme: GrafanaTheme2) => ({
  header: css({
    display: 'flex',
    justifyContent: 'space-between',
    gap: theme.spacing(2),
    marginBottom: theme.spacing(0.5),
  }),
  state: {
    up: css({ color: theme.colors.success.text }),
    down: css({ color: theme.colors.error.text }),
    stale: css({ color: theme.colors.text.secondary }),
    unknown: css({ color: theme.colors.text.secondary }),
  },
  table: css({
    borderCollapse: 'collapse',
    th: {
      fontWeight: theme.typography.fontWeightRegular,
      color: theme.colors.text.secondary,
      paddingRight: theme.spacing(1.5),
      textAlign: 'left',
      verticalAlign: 'top',
      whiteSpace: 'nowrap',
    },
    td: { wordBreak: 'break-word' },
  }),
  section: css({
    marginTop: theme.spacing(0.75),
    paddingTop: theme.spacing(0.75),
    borderTop: `1px solid ${theme.colors.border.weak}`,
  }),
  title: css({
    color: theme.colors.text.secondary,
    marginBottom: theme.spacing(0.25),
  }),
  muted: css({ color: theme.colors.text.secondary }),
});
