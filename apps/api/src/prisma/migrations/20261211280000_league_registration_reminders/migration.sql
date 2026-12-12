-- Reminders for league sign-up payments. Safe to run more than once.
-- Run this file as-is (not inside a transaction block): ADD VALUE must commit before the value is used.
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'LEAGUE_PAYMENT_DUE';

ALTER TABLE "LeagueRegistrationPayment" ADD COLUMN IF NOT EXISTS "reminderSentAt" TIMESTAMP(3);
