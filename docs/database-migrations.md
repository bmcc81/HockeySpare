# Database migrations (production)

## Where things stand

- The schema has ~78 models and enums, but `apps/api/src/prisma/migrations/` only has 6 old migrations that create 3 tables.
  Production was therefore built another way (most likely `prisma db push`), and **its history does not match the folder**.
  Running `prisma migrate deploy` against it as-is will fail or try to re-create tables.
- The Raspberry Pi is 32-bit ARM (armv7l). Prisma's schema engine does not exist for it, so `migrate deploy` **cannot run on the Pi**.
  The deploy workflow also does not run migrations.
- So: run migrations **from your own computer** against the production database, through an SSH tunnel.

## One-time setup (baseline)

Do this once, with a backup first (`pg_dump` the production database).

1. Open a tunnel to the Pi's Postgres (leave it running), for example:
   `ssh -L 5433:localhost:5432 pi@<your-pi>`
2. In `apps/api`, point Prisma at production through the tunnel (PowerShell):
   `$env:DATABASE_URL = "postgresql://USER:PASSWORD@localhost:5433/DBNAME"`
3. See what production thinks its history is:
   `npx prisma migrate status --schema=src/prisma/schema.prisma`
   - "No migration found / table `_prisma_migrations` does not exist" is the expected answer.
4. Replace the 6 stale migrations with one baseline of the **current** schema:
   ```
   git rm -r src/prisma/migrations/2026*
   mkdir src/prisma/migrations/20260101000000_baseline
   npx prisma migrate diff --from-empty --to-schema src/prisma/schema.prisma --script > src/prisma/migrations/20260101000000_baseline/migration.sql
   ```
   Keep `migration_lock.toml`. Keep newer migrations such as `20261211210000_league_is_public` (it is idempotent, so it is safe
   whether or not the baseline already includes the column).
5. Tell production the baseline is already applied (this changes no tables, it only records history):
   `npx prisma migrate resolve --applied 20260101000000_baseline --schema=src/prisma/schema.prisma`
6. Apply anything newer than the baseline:
   `npx prisma migrate deploy --schema=src/prisma/schema.prisma`
7. Commit the baseline folder and open a PR.

## Every schema change after that

1. Change `schema.prisma`, then create the migration on your computer against a **local** database:
   `npx prisma migrate dev --name what_changed --schema=src/prisma/schema.prisma`
2. Commit the new folder in `migrations/` with the code.
3. Before deploying the API, with the tunnel open and `DATABASE_URL` set as above:
   `npx prisma migrate deploy --schema=src/prisma/schema.prisma`
4. Then run the deploy workflow.

If you would rather not use a tunnel, the same SQL is in each `migration.sql` and can be run by hand with `psql`.
