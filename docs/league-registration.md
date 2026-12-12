# League registration settings (Phase 5a)

League managers set up team sign-up on the league page, in the **Team registration** box. Captains sign a team up at `/leagues/:id/register` (Phase 5b-1, below).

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

# Team sign-up and payments (Phase 5b-1)

A captain or general manager opens `/leagues/:id/register` (the link is shown in the Team registration box), picks a team that is in no league, fills in contact and emergency details, accepts the league's waiver (the text is saved with the date), and may apply a discount code.

## Data
- `LeagueRegistration`: one per sign-up. Saves the team name, contacts, waiver text and date, the discount code, and the fee, discount and total in cents. Status `PENDING` (deposit unpaid), `ACTIVE` (deposit paid) or `CANCELED`.
- `LeagueRegistrationPayment`: one per payment (`DEPOSIT`, `INSTALMENT_1`, `INSTALMENT_2`), unique per registration and kind. `DUE`, `PAID`, `REFUNDED` or `CANCELED`; saves the Stripe session and payment intent.
- Zero amounts are not created. A code that leaves nothing to pay makes the registration `ACTIVE` at once.

## Flow
1. `POST /api/leagues/:id/signup` creates the registration and its payments. The code use is counted in the same transaction (guarded by its use limit). Refused when sign-up is closed, Stripe is not ready, the team is in a league, already registered, or the league is full.
2. `POST /api/league-registrations/payments/:paymentId/checkout` opens Stripe Checkout on the league's own account (CAD). The deposit comes first. The deposit is refused when the league filled up in between.
3. Stripe's webhook (`checkout.session.completed`, metadata `type: league_registration`) and `POST /api/league-registrations/verify` (on return) both call one atomic claim, so a payment counts once. A paid deposit makes the registration `ACTIVE` and sets `Team.leagueId`.
4. `GET /api/leagues/:id/registrations` (league managers) lists registrations and what was paid.

## Not yet (Phase 5b-2)
Due-date reminders, marking a payment paid by hand, and canceling a registration with a deposit refund.

## Deploy
1. Run `apps/api/src/prisma/migrations/20261211270000_league_registrations/migration.sql` on the Pi (safe to run twice).
2. If run as `postgres`, set the owner of the 2 tables and 3 types to `hockeyspare` (the `ALTER` lines are at the top of the file).
3. Deploy, then test on a league with sign-up open. The existing Stripe webhook already receives `checkout.session.completed`; connected-account events must reach it too (see the Stripe dashboard webhook for Connect events).
