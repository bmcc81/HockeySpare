-- Player waivers and emergency contacts for a league (Phase 5c). Safe to run more than once.
-- Run as-is with psql -f (not inside a transaction block): ADD VALUE must commit before it is used.
-- If you run this by hand as the postgres user, finish with:
--   ALTER TABLE "LeaguePlayerWaiver" OWNER TO hockeyspare;
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'LEAGUE_WAIVER_REQUEST';

CREATE TABLE IF NOT EXISTS "LeaguePlayerWaiver" (
    "id" TEXT NOT NULL,
    "leagueId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "waiverText" TEXT NOT NULL,
    "acceptedAt" TIMESTAMP(3) NOT NULL,
    "emergencyName" TEXT NOT NULL,
    "emergencyPhone" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LeaguePlayerWaiver_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "LeaguePlayerWaiver_leagueId_userId_key" ON "LeaguePlayerWaiver"("leagueId", "userId");
CREATE INDEX IF NOT EXISTS "LeaguePlayerWaiver_userId_idx" ON "LeaguePlayerWaiver"("userId");

DO $$ BEGIN
  ALTER TABLE "LeaguePlayerWaiver" ADD CONSTRAINT "LeaguePlayerWaiver_leagueId_fkey"
    FOREIGN KEY ("leagueId") REFERENCES "League"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "LeaguePlayerWaiver" ADD CONSTRAINT "LeaguePlayerWaiver_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
