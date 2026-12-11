/**
 * Builds the blank workbook organizers download from the manage page.
 *
 *   npm run build:import-template -w api
 *
 * The result is committed (src/modules/tournaments/import/tournament-import-template.xlsx)
 * so the server needs no spreadsheet-writing library. A unit test fails if the
 * committed file stops matching src/modules/tournaments/import/import-spec.ts.
 */
import ExcelJS from 'exceljs';
import { join } from 'node:path';
import { COLUMNS, DETAIL_FIELDS, SHEET } from '../src/modules/tournaments/import/import-spec';

const OUT = join(__dirname, '../src/modules/tournaments/import/tournament-import-template.xlsx');
const ROWS = 500;
const HEADER_FILL: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F3A5F' } };
const REQUIRED_FILL: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF9C2F2F' } };

const INSTRUCTIONS: [string, string][] = [
  ['HockeySpare tournament import', 'Importation de tournoi HockeySpare'],
  ['', ''],
  ['1. Fill in the sheets you need. You can leave any sheet empty.', '1. Remplissez les feuilles dont vous avez besoin. Vous pouvez laisser une feuille vide.'],
  ['2. Red column headings are required. Hover over a heading for help.', '2. Les titres de colonne en rouge sont obligatoires. Survolez un titre pour de l\'aide.'],
  ['3. Do not rename the sheets or the column headings, and keep the headings in row 1.', '3. Ne renommez pas les feuilles ni les titres de colonne, et gardez les titres à la ligne 1.'],
  ['4. On the Players and Games sheets, use team names exactly as on the Teams sheet.', '4. Dans les feuilles Players et Games, utilisez les noms d\'équipe exactement comme dans la feuille Teams.'],
  ['5. Dates look like 2026-12-20. Times look like 14:30 or 2:30 PM, in the arena\'s local time.', '5. Les dates ressemblent à 2026-12-20. Les heures ressemblent à 14:30 ou 2:30 PM, à l\'heure locale de l\'aréna.'],
  ['6. Save as .xlsx, then upload it on the tournament\'s manage page. You see a preview before anything is saved.', '6. Enregistrez en .xlsx, puis téléversez le fichier sur la page de gestion du tournoi. Un aperçu s\'affiche avant toute sauvegarde.'],
  ['', ''],
  ['The import only adds. A venue, team, player or game that is already in the tournament is skipped, and tournament details that already have a value are left alone.', 'L\'importation ne fait qu\'ajouter. Un lieu, une équipe, un joueur ou un match déjà dans le tournoi est ignoré, et les détails du tournoi déjà remplis ne sont pas modifiés.'],
  ['If any row has a problem, nothing is imported and the preview lists each problem with its sheet and row number.', 'Si une ligne comporte un problème, rien n\'est importé et l\'aperçu indique chaque problème avec sa feuille et son numéro de ligne.'],
  ['', ''],
  ['Game stages: Round robin, Playoff, Exhibition, Event (an Event, such as a ceremony, needs only a title in "Home team").', 'Étapes : Round robin (ronde), Playoff (éliminatoires), Exhibition (hors-concours), Event (événement : seul un titre est requis dans « Home team »).'],
  ['Positions: Goalie, Defense, Forward.', 'Positions : Goalie (gardien), Defense (défenseur), Forward (attaquant).'],
];

async function main(): Promise<void> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'HockeySpare';

  // --- Instructions ---
  const info = wb.addWorksheet(SHEET.instructions, { views: [{ showGridLines: false }] });
  info.columns = [{ width: 80 }, { width: 80 }];
  INSTRUCTIONS.forEach(([en, fr], i) => {
    const row = info.addRow([en, fr]);
    row.alignment = { wrapText: true, vertical: 'top' };
    if (i === 0) row.font = { bold: true, size: 14 };
  });

  // --- Tournament details (a list of fields) ---
  const details = wb.addWorksheet(SHEET.details, { views: [{ state: 'frozen', ySplit: 1 }] });
  details.columns = [{ width: 24 }, { width: 50 }, { width: 50 }];
  const dHead = details.addRow(['Field', 'Value', 'Help']);
  dHead.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  dHead.fill = HEADER_FILL;
  for (const f of DETAIL_FIELDS) {
    const row = details.addRow([f.label, null, f.help]);
    row.getCell(3).font = { color: { argb: 'FF666666' } };
    row.getCell(2).alignment = { wrapText: true, vertical: 'top' };
    if (f.key === 'startDate' || f.key === 'endDate') row.getCell(2).numFmt = 'yyyy-mm-dd';
    if (f.key === 'registrationFee') row.getCell(2).numFmt = '0.00';
  }

  // --- Table sheets ---
  const addTable = (name: string, columns: (typeof COLUMNS)[keyof typeof COLUMNS], listFrom?: Record<string, string>) => {
    const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
    ws.columns = columns.map((c) => ({ width: c.width }));
    const head = ws.addRow(columns.map((c) => c.header));
    head.font = { bold: true, color: { argb: 'FFFFFFFF' } };

    columns.forEach((c, i) => {
      const cell = head.getCell(i + 1);
      cell.fill = c.required ? REQUIRED_FILL : HEADER_FILL;
      cell.note = c.help;
      const letter = String.fromCharCode(65 + i);

      for (let r = 2; r <= ROWS + 1; r++) {
        const target = ws.getCell(`${letter}${r}`);
        if (c.key === 'date') target.numFmt = 'yyyy-mm-dd';
        if (c.key === 'time') target.numFmt = 'hh:mm';
        if (c.options) {
          target.dataValidation = { type: 'list', allowBlank: true, formulae: [`"${c.options.join(',')}"`], showErrorMessage: true, errorTitle: c.header, error: `Choose one of: ${c.options.join(', ')}` };
        } else if (listFrom?.[c.key]) {
          // Dropdown of team names, but typing another name is still allowed.
          target.dataValidation = { type: 'list', allowBlank: true, formulae: [listFrom[c.key]], showErrorMessage: false };
        }
      }
    });
    return ws;
  };

  addTable(SHEET.venues, COLUMNS.venues);
  addTable(SHEET.teams, COLUMNS.teams);
  const teamList = `${SHEET.teams}!$A$2:$A$${ROWS + 1}`;
  addTable(SHEET.players, COLUMNS.players, { team: teamList });
  addTable(SHEET.games, COLUMNS.games, { home: teamList, away: teamList });

  await wb.xlsx.writeFile(OUT);
  console.log(`Wrote ${OUT}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
