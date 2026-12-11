# League spreadsheet import

League managers fill in one workbook and import it into an existing league.

**Flow:** league page → Import from a spreadsheet → download the template → fill it in → choose the file → preview → import.

**API** (league manager or app admin only):

- `GET  /api/leagues/:id/import/template` downloads the blank workbook.
- `POST /api/leagues/:id/import?dryRun=true&timeZone=America/Toronto&lang=en&sendInvites=false` with a multipart `file`.
  `dryRun=true` only reports; leave it out to import. `timeZone` is the arena's IANA zone, used to turn "19:30"
  into a real moment. `lang=en|fr` sets the language of the messages. `sendInvites=true` emails each player that is added.

The report has `ok`, `applied`, `errors` and `warnings` (each with sheet and row), `counts` per sheet
(`arenas`, `teams`, `players`, `games`, `results`, `stats`, each `add` / `skip`) and `invites`.

**Sheets:** Arenas, Teams, Players, Games, Results, Player stats. Games, Results and Player stats rows find their game by
date, start time, home team and away team.

**Rules**

- Add only. An arena or team with the same name, a player with the same email on the same team, and a game with the same
  matchup at the same time are skipped. Teams are matched only inside this league; a manager's other teams are never pulled in.
- A Results row creates a FINALIZED score sheet. A game that already has a result is never overwritten: its Results and
  Player stats rows are skipped with a warning.
- A Results row must match a game on the Games sheet or one already in the league. Period scores are optional, but if any
  is filled in they must add up to the final score.
- Player stats are per-game lines. They need a Results row for the same game, a team that played it, and a player that is
  already on that team or on the Players sheet. They update `PlayerStat` the same way finalising a score sheet does, so the
  league must have a season set.
- Every player needs an email. A player whose email matches an account is linked to it.
- Invitation emails are only sent when asked for (the web checkbox starts unticked), after the data is saved. A failed
  email never fails the import.
- All or nothing. Any error means nothing is written; the whole import runs in one transaction.

**Code** (`apps/api/src/leagues/import/`, shared pieces in `apps/api/src/common/spreadsheet-import/`)

| File | Role |
| --- | --- |
| `league-import-spec.ts` | Sheet and column layout. The one place to change it. |
| `league-import-parser.ts` | Pure: sheet rows in, validated rows and errors out. |
| `league-import-messages.ts` | Every message in English and French. |
| `league-import.service.ts` | Plans against existing data, previews, writes in a transaction. |
| `league-import.controller.ts` | The two endpoints. |
| `league-import-template.xlsx` | The committed blank workbook. |

**Changing the layout:** edit `league-import-spec.ts`, then run `npm run build:league-import-template -w api` and commit
the new `.xlsx`. A test fails if the committed file and the spec disagree. Also update the sheet guide in
`apps/web/src/app/leagues/league-import/league-import.html` (with its French in `core/i18n/fr.ts`) and the help article
`import-league-spreadsheet` in `apps/api/src/ai/help-seed.ts`.

**Web:** `apps/web/src/app/leagues/league-import/`, shown on the league page to league managers.
