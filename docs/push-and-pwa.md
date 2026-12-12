# Installable app and push notifications (Phase 7)

## What it does
- **Push notifications.** Every in-app notice (`NotificationsService.create`) is also sent as a web push to each device the person turned push on for. Sending is best effort and never blocks or fails the notice.
- **Install.** Settings → "Install the app": a button where the browser supports `beforeinstallprompt`, Add to Home Screen steps on iPhone/iPad.
- **Offline.** A banner shows while `navigator.onLine` is false. The existing service worker (`ngsw-config.json`) serves the app shell and recently fetched `/api` data.

## Server setup (once)
1. Create the table: migration `20261211310000_push_subscriptions` (run by hand as `postgres`, then `ALTER TABLE "PushSubscription" OWNER TO hockeyspare;`).
2. Install the package on the Pi (the deploy does not run `npm install`): `web-push` 3.x in `apps/api` (`npm install web-push@3.6.7`; 4.x is ESM-only and the Pi service runs on Node 18).
3. Generate keys on the Pi with `npx web-push generate-vapid-keys` and add to `apps/api/.env`:
   `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, optional `VAPID_SUBJECT` (defaults to `APP_URL`). Never share the private key. Restart `hockeyspare-api.service`.
4. Without keys or the package, push is simply off and Settings says it is not set up.

## API (`/api/push`, signed in)
- `GET config` → `{ enabled, publicKey }`
- `POST subscriptions` `{ endpoint, keys: { p256dh, auth } }`: upsert by endpoint (a browser belongs to whoever signed in last)
- `POST subscriptions/remove` `{ endpoint }`
- `POST test` → `{ delivered }`

Dead subscriptions (HTTP 404/410 from the push service) are deleted automatically.

## Notes
- Opt-in is per device and off by default.
- Tapping an alert opens the notice's link (`APP_URL` + link) via the Angular service worker.
- iPhone needs the app added to the Home Screen before push works.
- Push only runs in the production build (the service worker is disabled in dev).
