// Supabase can throw either an Error or a plain PostgREST error object.
export function errorMessage(cause: unknown, fallback = 'Unable to complete the request.'): string {
  if (
    cause &&
    typeof cause === 'object' &&
    'message' in cause &&
    typeof cause.message === 'string' &&
    cause.message.trim()
  ) {
    return cause.message
  }
  return fallback
}
