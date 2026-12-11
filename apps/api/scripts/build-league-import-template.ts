/**
 * Builds the blank workbook league managers download from the league page.
 *
 *   npm run build:league-import-template -w api
 *
 * The result is committed (src/leagues/import/league-import-template.xlsx) so
 * the server needs no spreadsheet-writing library. A unit test fails if the
 * committed file stops matching src/leagues/import/league-import-spec.ts.
 */
import ExcelJS from 'exceljs';
import { join } from 'node:path';
import { COLUMNS, SHEET } from '../src/leagues/import/league-import-spec';

const OUT = join(__dirname, '../src/leagues/import/league-import-template.xlsx');
const ROWS = 500;
const HEADER_FILL: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F3A5F' } };
const REQUIRED_FILL: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF9C2F2F' } };

const INSTRUCTIONS: [string, string][] = [
  ['HockeySpare league import', 'Importation de ligue HockeySpare'],
  ['', ''],
  ['1. Fill in the sheets you need. You can leave any sheet empty.', '1. Remplissez les feuilles dont vous avez besoin. Vous pouvez laisser une feuille vide.'],
  ['2. Red column headings are required. Hover over a heading for help.', '2. Les titres de colonne en rouge sont obligatoires. Survolez un titre pour de l\'aide.'],
  ['3. Do not rename the sheets or the column headings, and keep the headings in row 1.', '3. Ne renommez pas les feuilles ni les titres de colonne, et gardez les titres à la ligne 1.'],
  ['4. Use team names exactly as on the Teams sheet (or as they already are in the league).', '4. Utilisez les noms d\'équipe exactement comme dans la feuille Teams (ou comme ils sont déjà dans la ligue).'],
  ['5. Dates look like 2026-12-20. Times look like 19:30 or 7:30 PM, in the arena\'s local time.', '5. Les dates ressemblent à 2026-12-20. Les heures ressemblent à 19:30 ou 7:30 PM, à l\'heure locale de l\'aréna.'],
  ['6. Save as .xlsx, then upload it on the league page. You see a preview before anything is saved.', '6. Enregistrez en .xlsx, puis téléversez le fichier sur la page de la ligue. Un aperçu s\'affiche avant toute sauvegarde.'],
  ['', ''],
  ['The import only adds. An arena, team, player or game that is already in the league is skipped, and a game that already has a result is never changed.', 'L\'importation ne fait qu\'ajouter. Une aréna, une équipe, un joueur ou un match déjà dans la ligue est ignoré, et un match qui a déjà un résultat n\'est jamais modifié.'],
  ['If any row has a problem, nothing is imported and the preview lists each problem with its sheet and row number.', 'Si une ligne comporte un problème, rien n\'est importé et l\'aperçu indique chaque problème avec sa feuille et son numéro de ligne.'],
  ['', ''],
  ['Past games: list the game on Games, its final score on Results, and each player\'s line for that game on Player stats (one row per player per game).', 'Matchs passés : inscrivez le match dans Games, son pointage final dans Results et la ligne de chaque joueur pour ce match dans Player stats (une ligne par joueur et par match).'],
  ['Player stats need a Results row for the same game, and the league must have a season set.', 'Les statistiques de joueur exigent une ligne Results pour le même match, et la ligue doit avoir une saison définie.'],
  ['Positions: Goalie, Defense, Forward. Types: Regular, Spare. Roles: Player, Captain, General manager.', 'Positions : Goalie (gardien), Defense (défenseur), Forward (attaquant). Types : Regular (régulier), Spare (substitut). Rôles : Player (joueur), Captain (capitaine), General manager (directeur général).'],
];

async function main(): Promise<void> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'HockeySpare';

  const info = wb.addWorksheet(SHEET.instructions, { views: [{ showGridLines: false }] });
  info.columns = [{ width: 80 }, { width: 80 }];
  INSTRUCTIONS.forEach(([en, fr], i) => {
    const row = info.addRow([en, fr]);
    row.alignment = { wrapText: true, vertical: 'top' };
    if (i === 0) row.font = { bold: true, size: 14 };
  });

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
          // Dropdown of team names, but typing another name (a team already in the league) is allowed.
          target.dataValidation = { type: 'list', allowBlank: true, formulae: [listFrom[c.key]], showErrorMessage: false };
        }
      }
    });
    return ws;
  };

  addTable(SHEET.arenas, COLUMNS.arenas);
  addTable(SHEET.teams, COLUMNS.teams);
  const teamList = `${SHEET.teams}!$A$2:$A$${ROWS + 1}`;
  addTable(SHEET.players, COLUMNS.players, { team: teamList });
  addTable(SHEET.games, COLUMNS.games, { home: teamList, away: teamList });
  addTable(SHEET.results, COLUMNS.results, { home: teamList, away: teamList });
  addTable(SHEET.stats, COLUMNS.stats, { home: teamList, away: teamList, team: teamList });

  await wb.xlsx.writeFile(OUT);
  console.log(`Wrote ${OUT}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
