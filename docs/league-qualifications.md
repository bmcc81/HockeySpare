# League qualifications (Phase 6)

League managers track certifications for **players** and **officials** (referees and others), with expiry dates.

## Model
- `LeagueQualification`: per league, a name, who it is for (PLAYER or OFFICIAL) and a `required` flag (players only).
- `LeagueOfficial`: a referee or other official the league tracks (name, optional email, role). The app has no league referees otherwise.
- `LeagueQualificationRecord`: one person's hold on one qualification: granted on, expires on (empty = never), note. Exactly one of `memberId` (a player) or `officialId` is set (a CHECK constraint), and each person has one record per qualification.
- State (`qualification-rules.ts`): `VALID`, `EXPIRING` (30 days or less), `EXPIRED`, `MISSING`. Valid through the end of the expiry day (UTC). Days are stored at noon UTC.

## API
League managers: `GET/POST /api/leagues/:id/qualifications`, `PATCH/DELETE .../qualifications/:qid`, `PUT .../qualifications/:qid/records`, `DELETE .../qualification-records/:rid`, `POST /api/leagues/:id/officials`, `DELETE .../officials/:oid`.
Any signed-in player: `GET /api/leagues/:id/my-qualifications`.

## Reminders
`LeagueQualificationReminderScheduler` runs hourly. A record whose expiry is within 30 days is reminded once (claimed with `reminderSentAt`; a new expiry date clears it). Players with an account and in-app notices on get a `LEAGUE_QUALIFICATION_EXPIRING` notice; email goes to a player only with email notices on, and to an official who has an email.

## Lineup warning
`QualificationLookupService.missingFor` lists the required player qualifications a member does not hold. The lineup picker shows them as a warning badge (`missingQualifications` on each candidate). It never blocks (suspensions still block).

## Not built
Member upload of proof and an approval queue, warnings on spare invites or score sheets, assigning officials to games, reminders to managers.

## Deploy
Run `apps/api/src/prisma/migrations/20261211300000_league_qualifications/migration.sql` with `psql -f` on the Pi, then set owner to `hockeyspare` on the three tables and the enum (listed at the top of the file).
