import ExcelJS from 'exceljs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { readWorkbook } from '../../common/spreadsheet-import/read-workbook';
import { COLUMNS, SHEET } from './league-import-spec';
import { parseLeagueWorkbook } from './league-import-parser';

const TEMPLATE = join(__dirname, 'league-import-template.xlsx');

describe('committed league import template', () => {
  it('has every sheet and column the parser expects (re-run npm run build:league-import-template if not)', async () => {
    const sheets = await readWorkbook(await readFile(TEMPLATE));
    expect(sheets.map((s) => s.sheet)).toEqual([SHEET.instructions, SHEET.arenas, SHEET.teams, SHEET.players, SHEET.games, SHEET.results, SHEET.stats]);

    for (const [sheet, columns] of [
      [SHEET.arenas, COLUMNS.arenas],
      [SHEET.teams, COLUMNS.teams],
      [SHEET.players, COLUMNS.players],
      [SHEET.games, COLUMNS.games],
      [SHEET.results, COLUMNS.results],
      [SHEET.stats, COLUMNS.stats],
    ] as const) {
      expect(sheets.find((s) => s.sheet === sheet)!.data[0]).toEqual(columns.map((c) => c.header));
    }
  });

  it('is empty as shipped, so importing it unchanged adds nothing', async () => {
    const parsed = parseLeagueWorkbook(await readWorkbook(await readFile(TEMPLATE)), 'UTC');
    expect(parsed.errors).toEqual([]);
    expect(parsed.teams.length + parsed.players.length + parsed.games.length + parsed.results.length + parsed.stats.length + parsed.arenas.length).toBe(0);
  });

  it('round-trips a filled-in copy saved by Excel', async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(TEMPLATE);
    wb.getWorksheet(SHEET.teams)!.getCell('A2').value = 'Hawks';
    const results = wb.getWorksheet(SHEET.results)!;
    results.getCell('A2').value = new Date(Date.UTC(2026, 11, 20));
    results.getCell('B2').value = new Date(Date.UTC(1899, 11, 30, 19, 30));
    results.getCell('C2').value = 'Hawks';
    results.getCell('D2').value = 'Owls';
    results.getCell('E2').value = 3;
    results.getCell('F2').value = 2;

    const parsed = parseLeagueWorkbook(await readWorkbook(Buffer.from(await wb.xlsx.writeBuffer())), 'America/Toronto');
    expect(parsed.errors).toEqual([]);
    expect(parsed.results[0]).toMatchObject({ home: 'Hawks', homeScore: 3, awayScore: 2 });
    expect(parsed.results[0].startsAt.toISOString()).toBe('2026-12-21T00:30:00.000Z');
  });
});
