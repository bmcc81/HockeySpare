# Frontend conventions (apps/web)

How the shared pieces and the big "manage" pages are organised, so new code
looks like the old code.

## Shared building blocks

| What | Where | Use it for |
| --- | --- | --- |
| `<app-alert>` | `shared/ui/alert.ts` | Error/success banners (`tone` input, default `danger`) |
| `<app-state-message>` | `shared/ui/state-message.ts` | "Loading..." and "Nothing yet" text (`kind="loading" \| "empty"`) |
| `<app-status-badge>` | `shared/ui/status-badge.ts` | Static status pills (`tone`, optional `pill`). Badges whose colour changes at runtime stay as plain `span.badge`. |
| `trackById` | `shared/utils/track-by.ts` | `*ngFor="...; trackBy: trackById"` for anything with an `id` |
| `apiErrorMessage(err, fallback)` | `shared/utils/api-error.ts` | Turning an HTTP error into the message to show |
| `initials(name)` | `shared/utils/initials.ts` | Avatar initials |

Prefer these over copy-pasting the Bootstrap markup.

## Splitting up a big page (tournament-manage)

`tournaments/tournament-manage` is the page shell: it loads the tournament,
lays the sections out and reloads when one reports a change. Every section is
its own component next to it, `tournament-manage-<section>/`.

Data that several sections use lives in `TournamentStateService`
(`tournament-manage/tournament-state.service.ts`). The page provides it, so each
visit gets a fresh copy. It holds the tournament, registrations, referees,
payments, co-organizers, and the `isOwner` / `isPrimaryOwner` checks. Its
`reload()` only shows the full-page spinner on the first load, so later reloads
do not close open panels or scroll the page to the top.

There are three kinds of section:

- **Shared-state sections** (details, media, reports, schedule, referees, teams, brackets,
  registrations, payments, co-organizers, per-game referee assignment) inject the service and read its signals. The
  ones that change the tournament itself (teams, brackets) emit `(changed)`
  and the page answers with `load()`. The ones that only change a shared list
  (referees, co-organizers) call the service's `refresh...()` method.
- **List-style sections** (venues, sponsors, announcements, info listings,
  lost & found) take `[tournamentId]` and their list as inputs, do their own
  API calls, and emit `(changed)`. The page answers with `load()`.
- **Self-loading sections** (API access, audit log) take only `[tournamentId]`
  and fetch their own data.

The schedule shows how a big section is split further. `tournament-manage-schedule`
only joins its parts: the add/edit game form, one row component per game
(`tournament-manage-game-row`, which also owns that row's QR, referee and
scoresheet-scan panels), and the score and stat editors that open under a row.
The stat maths (roster, drafts, applying a scoresheet scan) is plain functions in
`game-stats.ts` with unit tests. A scan pre-fills the editors through a
`[prefill]` input and never saves; the organizer still presses Save.

Conventions inside a section component:

- Short member names: `form`, `saving`, `error`, `editingId`, `deletingId`,
  and verbs like `save()`, `remove()`, `openEdit()`, `cancelEdit()`.
- Save, delete and update buttons go through `runAction()`
  (`shared/utils/run-action.ts`). It marks the busy signal, clears `error`,
  sends the request, then on success switches busy off and calls `onSuccess`
  (reset the form, `changed.emit()`), on failure shows the server message or
  your `failMessage`. Use `busy: this.saving` for a flag, or
  `busy: this.deletingId, id` for a per-row id. Validation and building the
  payload stay in the component.
- Class, inputs and outputs carry a short doc comment.

To split another section out: move its template, signals, forms and methods
together; replace `this.load()` with `this.changed.emit()` (or a service
`refresh...()`); add it to the page's `imports`; run the build and the browser
tests. If the section needs a list that only the page loads today, add that list
and its `refresh...()` to `TournamentStateService` first.

## Tests

- Unit: `cd apps/web && npm test` (Vitest, specs next to the code).
- Browser: `cd apps/web && npm run e2e` (Playwright, `apps/web/e2e/*.e2e.ts`).
  It starts `ng serve` and mocks every `/api` call, so no backend or database
  is needed. Shared fixtures (owner user, empty tournament, mock helpers) are in
  `e2e/support.ts`. Set `E2E_CHROME_PATH` to use a specific Chrome.
  Add a test whenever a section is moved or a page's behaviour changes.
