-- League announcements. Safe to run more than once.
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'LEAGUE_ANNOUNCEMENT';

CREATE TABLE IF NOT EXISTS "LeagueAnnouncement" (
    "id" TEXT NOT NULL,
    "leagueId" TEXT NOT NULL,
    "authorId" TEXT,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "pinned" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LeagueAnnouncement_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "LeagueAnnouncement_leagueId_pinned_createdAt_idx"
    ON "LeagueAnnouncement"("leagueId", "pinned", "createdAt");

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'LeagueAnnouncement_leagueId_fkey') THEN
    ALTER TABLE "LeagueAnnouncement" ADD CONSTRAINT "LeagueAnnouncement_leagueId_fkey"
      FOREIGN KEY ("leagueId") REFERENCES "League"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'LeagueAnnouncement_authorId_fkey') THEN
    ALTER TABLE "LeagueAnnouncement" ADD CONSTRAINT "LeagueAnnouncement_authorId_fkey"
      FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
