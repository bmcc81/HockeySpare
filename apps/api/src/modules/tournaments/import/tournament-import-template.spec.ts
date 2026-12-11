import ExcelJS from 'exceljs';
import { join } from 'node:path';
import { COLUMNS, DETAIL_FIELDS, SHEET } from './import-spec';
import { readWorkbook } from '../../../common/spreadsheet-import/read-workbook';
import { parseTournamentWorkbook } from './tournament-import-parser';
import { readFile } from 'node:fs/promises';

const TEMPLATE = join(__dirname, 'tournament-import-template.xlsx');

describe('committed import template', () => {
  it('has every sheet and column the parser expects (re-run npm run build:import-template if not)', async () => {
    const sheets = await readWorkbook(await readFile(TEMPLATE));
    const names = sheets.map((s) => s.sheet);

    expect(names).toEqual([SHEET.instructions, SHEET.details, SHEET.venues, SHEET.teams, SHEET.players, SHEET.games]);

    for (const [sheet, columns] of [
      [SHEET.venues, COLUMNS.venues],
      [SHEET.teams, COLUMNS.teams],
      [SHEET.players, COLUMNS.players],
      [SHEET.games, COLUMNS.games],
    ] as const) {
      expect(sheets.find((s) => s.sheet === sheet)!.data[0]).toEqual(columns.map((c) => c.header));
    }

    const details = sheets.find((s) => s.sheet === SHEET.details)!.data;
    expect(details.slice(1).map((r) => r[0])).toEqual(DETAIL_FIELDS.map((f) => f.label));
  });

  it('is empty as shipped, so importing it unchanged adds nothing', async () => {
    const parsed = parseTournamentWorkbook(await readWorkbook(await readFile(TEMPLATE)), 'UTC');

    expect(parsed.errors).toEqual([]);
    expect(parsed.teams.length + parsed.players.length + parsed.games.length + parsed.venues.length).toBe(0);
  });

  it('round-trips a filled-in copy saved by Excel', async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(TEMPLATE);

    const teams = wb.getWorksheet(SHEET.teams)!;
    teams.getCell('A2').value = 'Hawks';
    teams.getCell('B2').value = 'A';

    const games = wb.getWorksheet(SHEET.games)!;
    games.getCell('B2').value = 'Round robin';
    games.getCell('D2').value = 'Hawks';
    games.getCell('E2').value = 'Owls';
    games.getCell('F2').value = new Date(Date.UTC(2026, 11, 20));
    games.getCell('G2').value = new Date(Date.UTC(1899, 11, 30, 14, 30));

    const buffer = Buffer.from(await wb.xlsx.writeBuffer());
    const parsed = parseTournamentWorkbook(await readWorkbook(buffer), 'America/Toronto');

    expect(parsed.errors).toEqual([]);
    expect(parsed.teams.map((t) => t.name)).toEqual(['Hawks']);
    expect(parsed.games[0].startsAt.toISOString()).toBe('2026-12-20T19:30:00.000Z');
  });
});
