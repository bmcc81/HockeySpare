import type { RawSheet } from './tournament-import-parser';

interface ReadExcelFile {
  default: (input: Buffer) => Promise<{ sheet: string; data: unknown[][] }[]>;
}

/**
 * Reads every sheet of an .xlsx file. Throws if the file is not a valid .xlsx.
 *
 * `require` rather than `import`: the package ships a CommonJS build, but its
 * type declarations are ESM-only and do not load under this project's module
 * settings.
 */
export async function readWorkbook(buffer: Buffer): Promise<RawSheet[]> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const lib = require('read-excel-file/node') as ReadExcelFile;
  const sheets = await lib.default(buffer);

  return sheets.map((s) => ({ sheet: s.sheet, data: s.data }));
}
