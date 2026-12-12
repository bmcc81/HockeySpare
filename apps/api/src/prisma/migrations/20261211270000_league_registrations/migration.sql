-- Team registrations for a league and what each team owes. Safe to run more than once.
-- If you run this by hand as the postgres user, finish with:
--   ALTER TABLE "LeagueRegistration" OWNER TO hockeyspare;
--   ALTER TABLE "LeagueRegistrationPayment" OWNER TO hockeyspare;
--   ALTER TYPE "LeagueRegistrationStatus" OWNER TO hockeyspare;
--   ALTER TYPE "LeagueRegistrationPaymentKind" OWNER TO hockeyspare;
--   ALTER TYPE "LeagueRegistrationPaymentStatus" OWNER TO hockeyspare;
DO $$ BEGIN
  CREATE TYPE "LeagueRegistrationStatus" AS ENUM ('PENDING', 'ACTIVE', 'CANCELED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "LeagueRegistrationPaymentKind" AS ENUM ('DEPOSIT', 'INSTALMENT_1', 'INSTALMENT_2');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "LeagueRegistrationPaymentStatus" AS ENUM ('DUE', 'PAID', 'REFUNDED', 'CANCELED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "LeagueRegistration" (
    "id" TEXT NOT NULL,
    "leagueId" TEXT NOT NULL,
    "teamId" TEXT,
    "createdById" TEXT,
    "teamName" TEXT NOT NULL,
    "contactName" TEXT NOT NULL,
    "contactEmail" TEXT NOT NULL,
    "contactPhone" TEXT NOT NULL,
    "contactPosition" TEXT,
    "emergencyName" TEXT NOT NULL,
    "emergencyPhone" TEXT NOT NULL,
    "waiverText" TEXT NOT NULL,
    "waiverAcceptedAt" TIMESTAMP(3) NOT NULL,
    "discountCodeId" TEXT,
    "discountCode" TEXT,
    "seasonFeeCents" INTEGER NOT NULL,
    "discountCents" INTEGER NOT NULL DEFAULT 0,
    "totalCents" INTEGER NOT NULL,
    "status" "LeagueRegistrationStatus" NOT NULL DEFAULT 'PENDING',
    "canceledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LeagueRegistration_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "LeagueRegistrationPayment" (
    "id" TEXT NOT NULL,
    "registrationId" TEXT NOT NULL,
    "leagueId" TEXT NOT NULL,
    "kind" "LeagueRegistrationPaymentKind" NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "dueAt" TIMESTAMP(3),
    "status" "LeagueRegistrationPaymentStatus" NOT NULL DEFAULT 'DUE',
    "paidAt" TIMESTAMP(3),
    "paidMethod" TEXT,
    "stripeCheckoutSessionId" TEXT,
    "stripePaymentIntentId" TEXT,
    "refundedAt" TIMESTAMP(3),
    "stripeRefundId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LeagueRegistrationPayment_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "LeagueRegistration_leagueId_status_idx" ON "LeagueRegistration"("leagueId", "status");
CREATE INDEX IF NOT EXISTS "LeagueRegistration_teamId_idx" ON "LeagueRegistration"("teamId");
CREATE INDEX IF NOT EXISTS "LeagueRegistration_createdById_idx" ON "LeagueRegistration"("createdById");
CREATE UNIQUE INDEX IF NOT EXISTS "LeagueRegistrationPayment_stripeCheckoutSessionId_key" ON "LeagueRegistrationPayment"("stripeCheckoutSessionId");
CREATE UNIQUE INDEX IF NOT EXISTS "LeagueRegistrationPayment_stripePaymentIntentId_key" ON "LeagueRegistrationPayment"("stripePaymentIntentId");
CREATE UNIQUE INDEX IF NOT EXISTS "LeagueRegistrationPayment_registrationId_kind_key" ON "LeagueRegistrationPayment"("registrationId", "kind");
CREATE INDEX IF NOT EXISTS "LeagueRegistrationPayment_leagueId_status_idx" ON "LeagueRegistrationPayment"("leagueId", "status");

DO $$ BEGIN
  ALTER TABLE "LeagueRegistration" ADD CONSTRAINT "LeagueRegistration_leagueId_fkey"
    FOREIGN KEY ("leagueId") REFERENCES "League"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "LeagueRegistration" ADD CONSTRAINT "LeagueRegistration_teamId_fkey"
    FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "LeagueRegistration" ADD CONSTRAINT "LeagueRegistration_createdById_fkey"
    FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "LeagueRegistrationPayment" ADD CONSTRAINT "LeagueRegistrationPayment_registrationId_fkey"
    FOREIGN KEY ("registrationId") REFERENCES "LeagueRegistration"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "LeagueRegistrationPayment" ADD CONSTRAINT "LeagueRegistrationPayment_leagueId_fkey"
    FOREIGN KEY ("leagueId") REFERENCES "League"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
