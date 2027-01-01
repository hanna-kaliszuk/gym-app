import type { Metric } from '../db/types';
import { T } from '../texts';

/** The name of a built-in measurement in the language of the app: the saved one is from the day the app was installed. */
export function named(metric: Metric): Metric {
  const name = Object.entries(T.metrics).find(([id]) => id === metric.id)?.[1];
  return name === undefined ? metric : { ...metric, name };
}
