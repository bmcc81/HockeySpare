# Game lineups

A captain or general manager picks who plays in a game and confirms it. League managers and app admins can do the same
for any team in their league. Each team in a game has its own lineup (a game has a home team and an opponent).

**Where.** My Team page, the **Lineup** box under each upcoming game.

**Draft, then confirmed**
- A lineup starts as a **draft**. Only people who can manage the team see it. Saving a draft tells nobody.
- **Confirm lineup** needs at least one player. It tells each picked player who has the app and "notify by app" on
  (in-app notice, type `GAME_LINEUP`, link `/my-team`). Players on the team can then see who is in.
- Editing a **confirmed** lineup keeps it confirmed and tells only the players added ("You're in the lineup") or removed
  ("Lineup change"). Confirming an already confirmed lineup tells nobody again.
- **Reopen** returns it to a draft and tells nobody.
- The box has a quick "Pick everyone available" that ticks players who replied *Available* and are not suspended.
  Anyone can still be ticked, including people who said *Unavailable* or have not replied; the box shows their reply.

**Rules**
- Every player must be an active member of that team.
- A suspended player cannot be saved or confirmed (see `docs/league-suspensions.md`). If someone in a draft is suspended
  later, confirming fails until they are removed.
- Once the game's score sheet is **finalized**, the lineup is closed.

**Score sheet.** For a draft sheet, each player line gets `inLineup`: `true` or `false` when that player's team has a
confirmed lineup, `null` when it has none. The page shows a **Not in lineup** tag and a warning above the list. It does
**not** block saving or finalizing: the timekeeper decides. Finalized sheets are history and are not re-judged.

**API** (login required)

| | |
|---|---|
| `GET /api/lineups/games/:gameId/teams/:teamId` | Team members: the confirmed lineup. Managers: also the draft and every candidate with `availability`, `suspended`, `selected` |
| `PUT /api/lineups/games/:gameId/teams/:teamId` | `{ memberIds: string[] }` replaces the picks (managers only) |
| `POST /api/lineups/games/:gameId/teams/:teamId/confirm` | managers only |
| `DELETE /api/lineups/games/:gameId/teams/:teamId/confirm` | reopen; managers only |

**Database.** Adds `GameLineup` and `GameLineupPlayer` and the `GAME_LINEUP` notification type. The migration
(`20261211250000_game_lineups`) can be run more than once. If you paste it into `psql` as the `postgres` user, **also** run
`ALTER TABLE "GameLineup" OWNER TO hockeyspare;` and `ALTER TABLE "GameLineupPlayer" OWNER TO hockeyspare;` (use the app's
database user), or the API gets "permission denied".

**Not built yet.** Reminders before puck drop, asking a spare to take an open spot from the lineup box, a player
confirming their own spot ("I'll be there"), and an email or text version of the notice.

**Code:** `apps/api/src/modules/lineups/` (service, controller, rules), `apps/web/src/app/teams/game-lineup/`. The score
sheet flag is in `score-sheets.service.ts` (`getScoreSheetOrThrow`).
