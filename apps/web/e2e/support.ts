import { Page } from '@playwright/test';

/** Id of the tournament every manage-page test opens. */
export const TID = 't1';

/** An admin, which the manage page treats as the tournament owner. */
export const OWNER = {
  id: 'u1',
  email: 'o@x.com',
  firstName: 'Olive',
  lastName: 'Owner',
  createdAt: '2026-01-01T00:00:00Z',
  appRole: 'ADMIN',
};

/** A minimal tournament with every list the manage page reads, all empty. */
export function emptyTournament(): Record<string, unknown> {
  return {
    id: TID,
    name: 'Test Cup',
    description: 'd',
    rules: 'r',
    startDate: '2026-12-20T00:00:00Z',
    endDate: '2026-12-21T00:00:00Z',
    registrationMode: 'OPEN',
    registrationDeadline: null,
    registrationFeeCents: 0,
    contactName: '',
    contactEmail: '',
    contactPhone: '',
    createdById: OWNER.id,
    status: 'PUBLISHED',
    logoUrl: null,
    games: [],
    teams: [],
    brackets: [],
    sponsors: [],
    announcements: [],
    venues: [],
    mediaAssets: [],
    volunteerShifts: [],
    infoListings: [],
    lostFoundItems: [],
  };
}

/** Starts every page in this test already signed in as the owner. */
export async function signInAsOwner(page: Page): Promise<void> {
  await page.addInitScript((user) => {
    sessionStorage.setItem('token', 'tok');
    sessionStorage.setItem('auth_user', JSON.stringify(user));
  }, OWNER);
}

/** Reply helper for `page.route` handlers. */
export function jsonReply(route: import('@playwright/test').Route) {
  return (data: unknown, status = 200) =>
    route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });
}

/** The `/api/...` path of a request, without the prefix or query string. */
export function apiPath(route: import('@playwright/test').Route): string {
  return new URL(route.request().url()).pathname.replace(/^\/api/, '');
}
