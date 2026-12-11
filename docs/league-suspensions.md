# League suspensions

League managers record suspensions on the league page (**Suspensions**). Only league managers and app admins can see,
add, lift or delete them. Players are not told, and other screens only learn "suspended: yes or no".

**How long.** Exactly one of:
- **games** (1 to 99): the player's team's *finalized* games in this league from the start date. Home or away. Games with
  no finalized score sheet do not count. Done when the count reaches the number.
- **end day** (inclusive): active through that whole day in UTC (a Toronto evening can fall on the next UTC day).
- **neither**: active until a manager lifts it.
A start day in the future makes it "upcoming". Lifting sets `liftedAt` and keeps the row as history; deleting is for mistakes.

**What it does**
- **Spares:** when a regular is unavailable or needs a spare, suspended spares are not invited
  (`spareSuspendedSkippedCount` in the response says how many were skipped).
- **Score sheet:** each player line has `suspended: true` while the sheet is a draft and the player is suspended. The page
  shows a tag on the line and a warning above the list. It does **not** block saving or finalizing: the timekeeper decides.
  Finalized sheets are history and are not re-judged.

**API** (login required, league managers only)

| | |
|---|---|
| `GET /api/leagues/:id/suspensions` | newest first, up to 100, each with `state` (`ACTIVE`, `UPCOMING`, `SERVED`, `LIFTED`), `gamesLeft`, `gamesServed` |
| `POST /api/leagues/:id/suspensions` | `{ memberId, reason (≤500), games? or endsOn? (YYYY-MM-DD), startsOn? }`. The player must be on a team in this league |
| `PATCH /api/leagues/:id/suspensions/:sid/lift` | |
| `DELETE /api/leagues/:id/suspensions/:sid` | |

**Database.** Adds the `LeagueSuspension` table. The migration (`20261211240000_league_suspensions`) can be run more than
once. If you paste it into `psql` as the `postgres` user, **also** run
`ALTER TABLE "LeagueSuspension" OWNER TO hockeyspare;` (use the app's database user), or the API gets "permission denied".

**Not built yet.** Penalty types (minor, major, misconduct) and a penalty log per game: the score sheet still records only
penalty minutes. Telling the suspended player by app or email.

**Code:** `apps/api/src/modules/suspensions/` (rules and the shared lookup), `apps/api/src/leagues/suspensions/`
(manager API), `apps/web/src/app/leagues/league-suspensions/`. The spare filter is in `teams.service.ts`
(`notifySparesForGame`), the score sheet flag in `score-sheets.service.ts` (`getScoreSheetOrThrow`).
