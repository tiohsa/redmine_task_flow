export type LogContext = Record<string, unknown>;

function emit(
  method: 'debug' | 'info' | 'warn' | 'error',
  event: string,
  context?: LogContext,
): void {
  if (context === undefined) {
    console[method](event);
    return;
  }
  console[method](event, context);
}

/**
 * Structured frontend logger wrapper (use instead of raw console.* calls).
 */
export const logger = {
  debug(event: string, context?: LogContext): void {
    emit('debug', event, context);
  },
  info(event: string, context?: LogContext): void {
    emit('info', event, context);
  },
  warn(event: string, context?: LogContext): void {
    emit('warn', event, context);
  },
  error(event: string, context?: LogContext): void {
    emit('error', event, context);
  },
};
