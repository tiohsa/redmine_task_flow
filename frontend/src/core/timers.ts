/**
 * Schedules a browser timeout when window is available.
 */
export function scheduleTimeout(
  callback: () => void,
  delayMs: number,
): number | undefined {
  if (typeof window === 'undefined') return undefined;
  return window.setTimeout(callback, delayMs);
}
