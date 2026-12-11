# Public league page

Anyone with the link can see a league's standings, upcoming games, recent results and scoring leaders, with no account.
A league manager turns it on from the league page (**Public page** > *Show this league on a public page*). It is off by default.

**Address:** `/league/:id` (web). **API:** `GET /api/public/leagues/:id`, no login. A league that is private or does
not exist both answer 404, so the page cannot be used to find out which leagues exist.

**Turning it on or off:** `PATCH /api/leagues/:id/visibility` with `{ "isPublic": true|false }`, league managers and admins only.

**What is shown:** league name and season; standings (finalized score sheets only); games from now on that have no result;
the 30 most recent finalized results; up to 20 scoring leaders for the league's season (all seasons if none is set).
**Announcements:** the 10 latest (pinned first), title, body and date only, no author. See `docs/league-announcements.md`.
**Never shown:** emails, phone numbers, user ids, rosters, members, fees. A test fails if those words appear in the payload.

**Database:** adds `League.isPublic` (default false). Apply it before deploying the API:

    cd /opt/hockeyspare/apps/api && npx prisma migrate deploy

or run `ALTER TABLE "League" ADD COLUMN IF NOT EXISTS "isPublic" BOOLEAN NOT NULL DEFAULT false;` by hand.

**Code:** `apps/api/src/leagues/public/` (service + controller), `apps/web/src/app/leagues/league-public/` (page).
The visibility switch is in `league-detail`.
