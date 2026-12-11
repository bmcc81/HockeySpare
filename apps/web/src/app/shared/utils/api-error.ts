/**
 * Returns the server-provided error message from an HTTP error response
 * (`err.error.message`), or `fallback` when there is none.
 */
export function apiErrorMessage(err: unknown, fallback: string): string {
  const body = (err as { error?: { message?: string } } | null | undefined)?.error;
  return body?.message || fallback;
}
