-- League suspensions. Safe to run more than once.
-- If you run this by hand as the postgres user, also run:
--   ALTER TABLE "LeagueSuspension" OWNER TO <the app's database user>;
CREATE TABLE IF NOT EXISTS "LeagueSuspension" (
    "id" TEXT NOT NULL,
    "leagueId" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "startsOn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "games" INTEGER,
    "endsOn" TIMESTAMP(3),
    "liftedAt" TIMESTAMP(3),
    "issuedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LeagueSuspension_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "LeagueSuspension_leagueId_liftedAt_idx" ON "LeagueSuspension"("leagueId", "liftedAt");
CREATE INDEX IF NOT EXISTS "LeagueSuspension_memberId_liftedAt_idx" ON "LeagueSuspension"("memberId", "liftedAt");

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'LeagueSuspension_leagueId_fkey') THEN
    ALTER TABLE "LeagueSuspension" ADD CONSTRAINT "LeagueSuspension_leagueId_fkey"
      FOREIGN KEY ("leagueId") REFERENCES "League"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'LeagueSuspension_memberId_fkey') THEN
    ALTER TABLE "LeagueSuspension" ADD CONSTRAINT "LeagueSuspension_memberId_fkey"
      FOREIGN KEY ("memberId") REFERENCES "TeamMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'LeagueSuspension_issuedById_fkey') THEN
    ALTER TABLE "LeagueSuspension" ADD CONSTRAINT "LeagueSuspension_issuedById_fkey"
      FOREIGN KEY ("issuedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
