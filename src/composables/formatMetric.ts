import { STAT_UNKNOWN } from '@/composables/patientStats'

/**
 * A progress_metrics value with its unit, or a dash when it was never recorded. A real 0 is "0".
 * Nothing writes progress_metrics yet (H-22), so a missing value must not be drawn as 0.
 */
export function formatMetric(value: number | string | null | undefined, unit = ''): string {
  if (value === null || value === undefined || value === '') return STAT_UNKNOWN
  const n = Number(value)
  return Number.isNaN(n) ? STAT_UNKNOWN : `${n}${unit}`
}
