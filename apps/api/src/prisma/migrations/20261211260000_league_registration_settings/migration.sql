-- League registration settings, discount codes and the league's own Stripe account. Safe to run more than once.
-- If you run this by hand as the postgres user, finish with:
--   ALTER TABLE "LeagueRegistrationSettings" OWNER TO hockeyspare;
--   ALTER TABLE "LeagueDiscountCode" OWNER TO hockeyspare;
-- (The two new columns on "League" need no owner change.)
ALTER TABLE "League" ADD COLUMN IF NOT EXISTS "stripeAccountId" TEXT;
ALTER TABLE "League" ADD COLUMN IF NOT EXISTS "stripePayoutsEnabled" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS "LeagueRegistrationSettings" (
    "id" TEXT NOT NULL,
    "leagueId" TEXT NOT NULL,
    "isOpen" BOOLEAN NOT NULL DEFAULT false,
    "seasonFeeCents" INTEGER NOT NULL DEFAULT 0,
    "depositCents" INTEGER NOT NULL DEFAULT 0,
    "instalment1Cents" INTEGER,
    "instalment1DueAt" TIMESTAMP(3),
    "instalment2DueAt" TIMESTAMP(3),
    "waiverText" TEXT,
    "teamLimit" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LeagueRegistrationSettings_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "LeagueDiscountCode" (
    "id" TEXT NOT NULL,
    "leagueId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "percentOff" INTEGER,
    "amountOffCents" INTEGER,
    "expiresAt" TIMESTAMP(3),
    "maxUses" INTEGER,
    "usedCount" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LeagueDiscountCode_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "League_stripeAccountId_key" ON "League"("stripeAccountId");
CREATE UNIQUE INDEX IF NOT EXISTS "LeagueRegistrationSettings_leagueId_key" ON "LeagueRegistrationSettings"("leagueId");
CREATE UNIQUE INDEX IF NOT EXISTS "LeagueDiscountCode_leagueId_code_key" ON "LeagueDiscountCode"("leagueId", "code");
CREATE INDEX IF NOT EXISTS "LeagueDiscountCode_leagueId_idx" ON "LeagueDiscountCode"("leagueId");

DO $$ BEGIN
  ALTER TABLE "LeagueRegistrationSettings" ADD CONSTRAINT "LeagueRegistrationSettings_leagueId_fkey"
    FOREIGN KEY ("leagueId") REFERENCES "League"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "LeagueDiscountCode" ADD CONSTRAINT "LeagueDiscountCode_leagueId_fkey"
    FOREIGN KEY ("leagueId") REFERENCES "League"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
