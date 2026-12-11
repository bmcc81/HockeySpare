# Tournament spreadsheet import

Organizers fill in one workbook and import it into an existing tournament.

**Flow:** manage page → download the template → fill it in → upload → preview → import.

**API** (organizer, co-organizer or admin only):

- `GET  /api/tournaments/:id/import/template` downloads the blank workbook.
- `POST /api/tournaments/:id/import?dryRun=true&timeZone=America/Toronto` with a multipart `file`.
  `dryRun=true` only reports; leave it out to import. `timeZone` is the arena's IANA zone,
  used to turn "14:30" in the sheet into a real moment.

The report has `ok`, `applied`, `errors` and `warnings` (each with sheet and row), `counts`
per sheet (`add` / `skip`) and `details` (`set` / `kept`).

**Rules**

- Add only. A venue or team with the same name, a player with the same name on the same team, and a game with the same
  matchup at the same time are skipped. Tournament details are filled only where still empty.
- All or nothing. Any error means nothing is written; the whole import runs in one transaction.
- A game whose team is not listed is still imported by name only (a warning). An Event needs only a title.
- Text in French is accepted for stages and positions (for example "Éliminatoires", "Gardien").

**Code** (`apps/api/src/modules/tournaments/import/`)

| File | Role |
| --- | --- |
| `import-spec.ts` | Sheet and column layout. The one place to change it. |
| `tournament-import-parser.ts` | Pure: sheet rows in, validated rows and errors out. |
| `tournament-import.service.ts` | Plans against existing data, previews, writes in a transaction. |
| `tournament-import.controller.ts` | The two endpoints. |
| `tournament-import-template.xlsx` | The committed blank workbook. |

**Changing the layout:** edit `import-spec.ts`, then run `npm run build:import-template -w api` and commit
the new `.xlsx`. A test fails if the committed file and the spec disagree.

## Language of the messages

`POST /api/tournaments/:id/import` takes an optional `lang=en|fr` query parameter (the web page sends the site language). The problem list, warnings and errors then come back in that language; anything else gives English. All the text is in `import/import-messages.ts`, one entry per message in both languages. Sheet names and column headings stay as written in the template.

