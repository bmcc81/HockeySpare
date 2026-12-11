-- Game lineups. Safe to run more than once.
-- If you run this by hand as the postgres user, finish with:
--   ALTER TABLE "GameLineup" OWNER TO hockeyspare;
--   ALTER TABLE "GameLineupPlayer" OWNER TO hockeyspare;
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'GAME_LINEUP';

CREATE TABLE IF NOT EXISTS "GameLineup" (
    "id" TEXT NOT NULL,
    "gameId" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "confirmedAt" TIMESTAMP(3),
    "confirmedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GameLineup_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "GameLineupPlayer" (
    "id" TEXT NOT NULL,
    "lineupId" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GameLineupPlayer_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "GameLineup_gameId_teamId_key" ON "GameLineup"("gameId", "teamId");
CREATE UNIQUE INDEX IF NOT EXISTS "GameLineupPlayer_lineupId_memberId_key" ON "GameLineupPlayer"("lineupId", "memberId");
CREATE INDEX IF NOT EXISTS "GameLineupPlayer_memberId_idx" ON "GameLineupPlayer"("memberId");

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GameLineup_gameId_fkey') THEN
    ALTER TABLE "GameLineup" ADD CONSTRAINT "GameLineup_gameId_fkey"
      FOREIGN KEY ("gameId") REFERENCES "TeamGame"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GameLineup_teamId_fkey') THEN
    ALTER TABLE "GameLineup" ADD CONSTRAINT "GameLineup_teamId_fkey"
      FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GameLineup_confirmedById_fkey') THEN
    ALTER TABLE "GameLineup" ADD CONSTRAINT "GameLineup_confirmedById_fkey"
      FOREIGN KEY ("confirmedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GameLineupPlayer_lineupId_fkey') THEN
    ALTER TABLE "GameLineupPlayer" ADD CONSTRAINT "GameLineupPlayer_lineupId_fkey"
      FOREIGN KEY ("lineupId") REFERENCES "GameLineup"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'GameLineupPlayer_memberId_fkey') THEN
    ALTER TABLE "GameLineupPlayer" ADD CONSTRAINT "GameLineupPlayer_memberId_fkey"
      FOREIGN KEY ("memberId") REFERENCES "TeamMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
