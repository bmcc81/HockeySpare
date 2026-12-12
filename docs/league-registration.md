# League registration settings (Phase 5a)

League managers set up team sign-up on the league page, in the **Team registration** box. Captains cannot sign a team up yet; that is Phase 5b.

## What is saved
- **League Stripe account**: `League.stripeAccountId` / `stripePayoutsEnabled`. Created with the Accounts v2 helpers on `StripeService`. Money for sign-ups goes to this account.
- **Settings** (`LeagueRegistrationSettings`, one per league): open/closed, season fee, deposit, optional first instalment amount, two instalment due dates, waiver text, optional team limit. Amounts are cents (CAD).
- **Discount codes** (`LeagueDiscountCode`): percent or fixed amount, optional expiry and use limit, on/off. Codes are stored in capitals, no spaces, 3 to 20 letters, numbers, `-` or `_`.

## Rules (`apps/api/src/leagues/registration/registration-rules.ts`)
- The balance after the deposit is split into two equal halves; the first gets the odd cent. A set first instalment overrides that.
- Sign-up can only be opened when Stripe payouts are on, and the fee, deposit, waiver and (when there is a balance) both ordered due dates are set.
- A deposit cannot be more than the fee. The deposit is refundable (decided in the Phase 5 scope).

## API (league managers only)
`GET/PUT /api/leagues/:id/registration`, `POST /registration/codes`, `PATCH/DELETE /registration/codes/:codeId`, `POST /registration/stripe/connect`, `POST /registration/stripe/refresh`. Stripe returns to `/leagues/:id?stripeReturn=1`, which refreshes the payouts status.

## Deploy
1. Run `apps/api/src/prisma/migrations/20261211260000_league_registration_settings/migration.sql` on the Pi (safe to run twice).
2. If run as `postgres`: `ALTER TABLE "LeagueRegistrationSettings" OWNER TO hockeyspare;` and `ALTER TABLE "LeagueDiscountCode" OWNER TO hockeyspare;`.
3. Needs `APP_URL` and the Stripe keys already set on the Pi.
