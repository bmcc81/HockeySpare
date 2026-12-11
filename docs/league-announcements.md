# League announcements

League managers post to their league from the league page (**Announcements**). Everyone in the league can read them.
If the league has a [public page](public-league-page.md), the 10 latest also show there, pinned first.

**Who can post, pin or delete:** league managers and app admins (`assertUserIsLeagueManager`). Anyone who can see the
league can list. A post from another league is "not found", so an id cannot be used across leagues.

**API** (login required)

| | |
|---|---|
| `GET /api/leagues/:id/announcements` | newest first, pinned on top, up to 50, with `authorName` |
| `POST /api/leagues/:id/announcements` | `{ title (≤120), body (≤4000), pinned?, notifyByApp? (default true), notifyByEmail? (default false) }` → `{ announcement, sent: { app, email } }` |
| `PATCH /api/leagues/:id/announcements/:aid/pin` | `{ pinned }` |
| `DELETE /api/leagues/:id/announcements/:aid` | |

**Who gets notified:** league members plus every active team member in the league, once each, never the author.
App notices go to people with an account (type `LEAGUE_ANNOUNCEMENT`, link `/leagues/:id`). Email goes to everyone with an
address, including invited players with no account yet, capped at 500. A failed address is logged and skipped; it never
undoes the post. This ignores each member's own notification switches on purpose: the manager chooses the channel.
Email is off by default so a post does not email a whole league by accident.

**Database:** adds the `LeagueAnnouncement` table and the `LEAGUE_ANNOUNCEMENT` notification type. The migration
(`20261211230000_league_announcements`) can be run more than once. Apply it before deploying the API, either with
`npx prisma migrate deploy` (see `database-migrations.md`) or by pasting the SQL file into `psql`.

**Code:** `apps/api/src/leagues/announcements/`, `apps/web/src/app/leagues/league-announcements/`.
