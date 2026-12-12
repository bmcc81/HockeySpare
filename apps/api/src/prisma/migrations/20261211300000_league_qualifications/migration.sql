-- League qualifications for players and officials (Phase 6). Safe to run more than once.
-- Run as-is with psql -f (not inside a transaction block): ADD VALUE must commit before it is used.
-- If you run this by hand as the postgres user, finish with:
--   ALTER TABLE "LeagueQualification" OWNER TO hockeyspare;
--   ALTER TABLE "LeagueOfficial" OWNER TO hockeyspare;
--   ALTER TABLE "LeagueQualificationRecord" OWNER TO hockeyspare;
--   ALTER TYPE "QualificationAppliesTo" OWNER TO hockeyspare;
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'LEAGUE_QUALIFICATION_EXPIRING';

DO $$ BEGIN
  CREATE TYPE "QualificationAppliesTo" AS ENUM ('PLAYER', 'OFFICIAL');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "LeagueQualification" (
    "id" TEXT NOT NULL,
    "leagueId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "appliesTo" "QualificationAppliesTo" NOT NULL,
    "required" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LeagueQualification_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "LeagueOfficial" (
    "id" TEXT NOT NULL,
    "leagueId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "kind" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LeagueOfficial_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "LeagueQualificationRecord" (
    "id" TEXT NOT NULL,
    "leagueId" TEXT NOT NULL,
    "qualificationId" TEXT NOT NULL,
    "memberId" TEXT,
    "officialId" TEXT,
    "grantedOn" TIMESTAMP(3),
    "expiresOn" TIMESTAMP(3),
    "note" TEXT,
    "recordedById" TEXT,
    "reminderSentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LeagueQualificationRecord_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "LeagueQualificationRecord_one_holder" CHECK (("memberId" IS NULL) <> ("officialId" IS NULL))
);

CREATE UNIQUE INDEX IF NOT EXISTS "LeagueQualification_leagueId_name_key" ON "LeagueQualification"("leagueId", "name");
CREATE INDEX IF NOT EXISTS "LeagueOfficial_leagueId_idx" ON "LeagueOfficial"("leagueId");
CREATE UNIQUE INDEX IF NOT EXISTS "LeagueQualificationRecord_qualificationId_memberId_key" ON "LeagueQualificationRecord"("qualificationId", "memberId");
CREATE UNIQUE INDEX IF NOT EXISTS "LeagueQualificationRecord_qualificationId_officialId_key" ON "LeagueQualificationRecord"("qualificationId", "officialId");
CREATE INDEX IF NOT EXISTS "LeagueQualificationRecord_leagueId_expiresOn_idx" ON "LeagueQualificationRecord"("leagueId", "expiresOn");

DO $$ BEGIN
  ALTER TABLE "LeagueQualification" ADD CONSTRAINT "LeagueQualification_leagueId_fkey"
    FOREIGN KEY ("leagueId") REFERENCES "League"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "LeagueOfficial" ADD CONSTRAINT "LeagueOfficial_leagueId_fkey"
    FOREIGN KEY ("leagueId") REFERENCES "League"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "LeagueQualificationRecord" ADD CONSTRAINT "LeagueQualificationRecord_leagueId_fkey"
    FOREIGN KEY ("leagueId") REFERENCES "League"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "LeagueQualificationRecord" ADD CONSTRAINT "LeagueQualificationRecord_qualificationId_fkey"
    FOREIGN KEY ("qualificationId") REFERENCES "LeagueQualification"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "LeagueQualificationRecord" ADD CONSTRAINT "LeagueQualificationRecord_memberId_fkey"
    FOREIGN KEY ("memberId") REFERENCES "TeamMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "LeagueQualificationRecord" ADD CONSTRAINT "LeagueQualificationRecord_officialId_fkey"
    FOREIGN KEY ("officialId") REFERENCES "LeagueOfficial"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
