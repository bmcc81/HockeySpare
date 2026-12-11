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

`tournaments/tournament-manage` owns the tournament and everything that shares
state (schedule, teams, brackets, registrations, payments, media, referees,
co-organizers). Sections that don't share state live next to it as
`tournament-manage-<section>/`:

- **List-style sections** (venues, sponsors, announcements, info listings,
  lost & found) take `[tournamentId]` and their list as inputs, do their own
  API calls, and emit `(changed)`. The parent answers with `load()`.
- **Self-loading sections** (API access, audit log) take only `[tournamentId]`
  and fetch their own data.

Conventions inside a section component:

- Short member names: `form`, `saving`, `error`, `editingId`, `deletingId`,
  and verbs like `save()`, `remove()`, `openEdit()`, `cancelEdit()`.
- Every request does: set `saving`/`deletingId`, clear `error`, call the API,
  then on success reset state and `changed.emit()`, on failure set `error`
  with `apiErrorMessage(err, this.i18n.t('Could not ...'))`.
- Class, inputs and outputs carry a short doc comment.

To split another section out: move its template, signals, forms and methods
together; replace `this.load()` with `this.changed.emit()`; add it to the
parent's `imports`; run the build and the browser tests. If a section reads or
writes state that other sections also use (referees feed the schedule,
co-organizers feed the owner check), it needs a shared service first.

## Tests

- Unit: `cd apps/web && npm test` (Vitest, specs next to the code).
- Browser: `cd apps/web && npm run e2e` (Playwright, `apps/web/e2e/*.e2e.ts`).
  It starts `ng serve` and mocks every `/api` call, so no backend or database
  is needed. Shared fixtures (owner user, empty tournament, mock helpers) are in
  `e2e/support.ts`. Set `E2E_CHROME_PATH` to use a specific Chrome.
  Add a test whenever a section is moved or a page's behaviour changes.
