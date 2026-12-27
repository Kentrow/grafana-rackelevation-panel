import React from 'react';
import { css } from '@emotion/css';
import { GrafanaTheme2 } from '@grafana/data';
import { Icon, useStyles2 } from '@grafana/ui';
import { Device } from '../types';

export const LEGEND_HEIGHT = 24;

interface Props {
  /** Devices drawn in the panel and not out of the role filter. */
  devices: Device[];
  /** Count the stale devices: only with the Stale after option. */
  showStale: boolean;
}

/**
 * Device counts by state, with the categories of the drawing: a device with a value but no status is drawn as in
 * service, so it counts as such.
 */
export function legendCounts(devices: Device[]) {
  const counts = { up: 0, down: 0, stale: 0, unknown: 0, alerts: 0 };
  for (const d of devices) {
    counts[d.state === 'unknown' && d.value !== undefined ? 'up' : d.state]++;
    counts.alerts += d.alerts.length;
  }
  return counts;
}

/** One line at the bottom of the panel, to read the state of the racks before looking at them one by one. */
/** Memoized: the panel renders again on hover, the counts only change with the data and the filters. */
export const Legend = React.memo(({ devices, showStale }: Props) => {
  const styles = useStyles2(getStyles);
  const { up, down, stale, unknown, alerts } = legendCounts(devices);
  return (
    <div className={styles.legend} style={{ height: LEGEND_HEIGHT }} data-testid="rack-legend">
      <span>
        <i className={`${styles.dot} ${styles.up}`} />
        {up} in service
      </span>
      <span>
        <i className={`${styles.dot} ${styles.down}`} />
        {down} out of service
      </span>
      {showStale && (
        <span>
          <i className={`${styles.dot} ${styles.stale}`} />
          {stale} stale
        </span>
      )}
      <span>
        <i className={`${styles.dot} ${styles.unknown}`} />
        {unknown} not monitored
      </span>
      {alerts > 0 && (
        <span className={styles.alerts}>
          <Icon name="bell" size="sm" />
          {alerts} active {alerts === 1 ? 'alert' : 'alerts'}
        </span>
      )}
    </div>
  );
});
Legend.displayName = 'Legend';

const getStyles = (theme: GrafanaTheme2) => ({
  legend: css({
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: theme.spacing(2),
    overflow: 'hidden',
    color: theme.colors.text.secondary,
    fontSize: theme.typography.bodySmall.fontSize,
    span: { display: 'inline-flex', alignItems: 'center', gap: theme.spacing(0.5), whiteSpace: 'nowrap' },
  }),
  dot: css({
    display: 'inline-block',
    width: 10,
    height: 10,
    borderRadius: theme.shape.radius.circle,
  }),
  up: css({ background: theme.colors.success.main }),
  down: css({ background: theme.colors.error.main }),
  stale: css({ background: theme.colors.background.secondary, border: `1px dashed ${theme.colors.border.strong}` }),
  unknown: css({
    background: `repeating-linear-gradient(45deg, ${theme.colors.border.medium} 0 2px, ${theme.colors.background.secondary} 2px 4px)`,
    border: `1px solid ${theme.colors.border.medium}`,
  }),
  alerts: css({ color: theme.colors.warning.text }),
});
