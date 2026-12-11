/** `YYYY-MM-DD` for an `<input type="date">`, from an API date string. */
export function toDateInputValue(value?: string | null): string {
  if (!value) {
    return '';
  }

  return value.slice(0, 10);
}

/**
 * `YYYY-MM-DDTHH:mm` for an `<input type="datetime-local">`.
 *
 * Dates come back from the API as UTC ISO strings, but a datetime-local input
 * is wall-clock time in the browser's zone. Slicing the UTC string would show
 * the wrong hour and shift the time on save, so this converts to local time.
 */
export function toDateTimeInputValue(value?: string | null): string {
  if (!value) {
    return '';
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const pad = (n: number) => String(n).padStart(2, '0');

  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
}
