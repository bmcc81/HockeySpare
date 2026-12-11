/** Quotes a CSV field when it contains a comma, a quote or a newline. */
export function csvEscape(value: string): string {
  if (value.includes(',') || value.includes('"') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`;
  }

  return value;
}

/** Joins a header and rows into CSV text (rows separated by `\n`). */
export function buildCsv(header: string[], rows: string[][]): string {
  return [header.join(','), ...rows.map((row) => row.map(csvEscape).join(','))].join('\n');
}

/** Saves CSV text as a file download in the browser. */
export function downloadCsv(filename: string, header: string[], rows: string[][]): void {
  const blob = new Blob([buildCsv(header, rows)], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
