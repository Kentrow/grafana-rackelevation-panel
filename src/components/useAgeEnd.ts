import { useState } from 'react';
import { LoadingState, PanelData } from '@grafana/data';

/**
 * Time up to which the ages of the measures are counted: the end of the range, or the time of the request for a range
 * that ends in the future, such as Today. While a refresh is loading, Grafana gives the previous data with the new
 * request: the previous time is kept, or all the devices would look stale until the new data arrives. Undefined when
 * the option is off, so that it changes nothing.
 */
export function useAgeEnd({ state, timeRange, request }: PanelData, enabled: boolean): number | undefined {
  const current = Math.min(timeRange.to.valueOf(), request?.startTime ?? Infinity);
  const [loaded, setLoaded] = useState<number>();
  if (!enabled) {
    return undefined;
  }
  if (state === LoadingState.Loading) {
    return loaded ?? current;
  }
  if (loaded !== current) {
    setLoaded(current);
  }
  return current;
}
