-- A league's public page is off until a league manager turns it on.
ALTER TABLE "League" ADD COLUMN IF NOT EXISTS "isPublic" BOOLEAN NOT NULL DEFAULT false;
