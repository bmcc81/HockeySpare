import { Routes } from '@angular/router';
import { adminGuard } from './auth/admin.guard';
import { authGuard } from './auth/auth.guard';
import { guestGuard } from './auth/guest.guard';
import type { SeoRouteData } from './core/seo/seo.service';
import { tournamentIdResolver } from './tournaments/tournament-public/tournament-id.resolver';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./home/home/home').then((m) => m.HomeComponent),
  },
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./auth/login/login').then((m) => m.LoginComponent),
  },
  {
    path: 'register',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./auth/register/register').then((m) => m.RegisterComponent),
  },
  {
    path: 'requests',
    data: {
      seo: {
        title: 'Spare requests - HockeySpare',
        description:
          'Teams looking for a spare player or goalie, and players offering to fill in. Post a request or an offer in minutes.',
      } satisfies SeoRouteData,
    },
    loadComponent: () =>
      import('./requests/request-list/request-list').then(
        (m) => m.RequestListComponent,
      ),
  },
  {
    path: 'requests/team/new',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./requests/team-request-create/team-request-create').then(
        (m) => m.TeamRequestCreateComponent,
      ),
  },
  {
    path: 'requests/player/new',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./requests/player-offer-create/player-offer-create').then(
        (m) => m.PlayerOfferCreateComponent,
      ),
  },
  {
    path: 'requests/:id',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./requests/request-detail/request-detail').then(
        (m) => m.RequestDetailComponent,
      ),
  },
  {
    path: 'profile/player',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./profiles/player-profile/player-profile').then(
        (m) => m.PlayerProfileComponent,
      ),
  },
  {
    path: 'profile/team',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./profiles/team-profile/team-profile').then(
        (m) => m.TeamProfileComponent,
      ),
  },
  {
    path: 'my-team',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./teams/my-team/my-team').then((m) => m.MyTeamComponent),
  },

  // League routes
  {
    path: 'leagues',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./leagues/leagues-list/leagues-list').then(
        (m) => m.LeaguesListComponent,
      ),
  },
  {
    path: 'leagues/new',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./leagues/create-league/create-league').then(
        (m) => m.CreateLeagueComponent,
      ),
  },
  {
    path: 'settings',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./settings/app-settings').then((m) => m.AppSettingsComponent),
  },
  {
    path: 'leagues/:id/player-waiver',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./leagues/league-player-waiver/league-player-waiver').then(
        (m) => m.LeaguePlayerWaiverComponent,
      ),
  },
  {
    path: 'leagues/:id/qualifications',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./leagues/league-my-qualifications/league-my-qualifications').then(
        (m) => m.LeagueMyQualificationsComponent,
      ),
  },
  {
    path: 'leagues/:id/register',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./leagues/league-signup/league-signup').then(
        (m) => m.LeagueSignupComponent,
      ),
  },
  {
    path: 'leagues/:id',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./leagues/league-detail/league-detail').then(
        (m) => m.LeagueDetailComponent,
      ),
  },
  {
    // Public - no auth guard. A league has to turn its public page on first.
    path: 'league/:id',
    data: { seo: { keep: true } satisfies SeoRouteData },
    loadComponent: () =>
      import('./leagues/league-public/league-public').then(
        (m) => m.LeaguePublicComponent,
      ),
  },
  {
    path: 'score-sheets/games/:gameId',
    loadComponent: () =>
      import('./score-sheets/score-sheet.component').then(
        (m) => m.ScoreSheetComponent,
      ),
    canActivate: [authGuard],
  },
  {
    path: 'messages',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./messaging/chat-list/chat-list').then(
        (m) => m.ChatListComponent,
      ),
  },
  {
    path: 'messages/:id',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./messaging/chat-window/chat-window').then(
        (m) => m.ChatWindowComponent,
      ),
  },
  {
    path: 'my-bookings',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./matches/my-bookings/my-bookings').then(
        (m) => m.MyBookingsComponent,
      ),
  },
  {
    path: 'bookings/incoming',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./bookings/incoming-bookings/incoming-bookings').then(
        (m) => m.IncomingBookingsComponent,
      ),
  },
  {
    path: 'help',
    loadComponent: () =>
      import('./help-center/help-center').then((m) => m.HelpCenterComponent),
  },
  {
    path: 'help-ai',
    loadComponent: () =>
      import('./help-ai/help-ai.component').then(
        (m) => m.HelpAiComponent),
  },

  // Tournament routes
  {
    path: 'tournaments',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./tournaments/tournaments-list/tournaments-list').then(
        (m) => m.TournamentsListComponent,
      ),
  },
  {
    path: 'tournaments/new',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./tournaments/create-tournament/create-tournament').then(
        (m) => m.CreateTournamentComponent,
      ),
  },
  {
    path: 'tournaments/:id/manage',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./tournaments/tournament-manage/tournament-manage').then(
        (m) => m.TournamentManageComponent,
      ),
  },
  {
    // Phone-first score entry for organizers working the rinks.
    path: 'tournaments/:id/scores',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./tournaments/tournament-scores/tournament-scores').then(
        (m) => m.TournamentScoresComponent,
      ),
  },
  {
    // Public - no auth guard. Meant for an arena TV/projector.
    path: 'tournaments/:id/scoreboard',
    loadComponent: () =>
      import('./tournaments/tournament-scoreboard/tournament-scoreboard').then(
        (m) => m.TournamentScoreboardComponent,
      ),
  },
  {
    // Public - no auth guard. Print-optimized schedule/teams/sponsors handout.
    path: 'tournaments/:id/volunteer-sheet',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./tournaments/volunteer-sheet/volunteer-sheet').then(
        (m) => m.VolunteerSheetComponent,
      ),
  },
  {
    path: 'tournaments/:id/program',
    loadComponent: () =>
      import('./tournaments/tournament-program/tournament-program').then(
        (m) => m.TournamentProgramComponent,
      ),
  },
  {
    // Public - no auth guard. Anyone with the link can bid in the silent auction.
    path: 'tournaments/:id/auction/my-bids',
    loadComponent: () =>
      import('./tournaments/auction-my-bids/auction-my-bids').then(
        (m) => m.AuctionMyBidsComponent,
      ),
  },
  {
    // Public - no auth guard. Anyone with the link can bid in the silent auction.
    path: 'tournaments/:id/auction',
    loadComponent: () =>
      import('./tournaments/tournament-auction/tournament-auction').then(
        (m) => m.TournamentAuctionComponent,
      ),
  },
  {
    // Public - the short address for the volunteer sign-up: it opens the
    // tournament page on its Volunteer tab.
    path: 'tournaments/:id/volunteers',
    resolve: { tournamentId: tournamentIdResolver },
    data: { openTab: 'volunteer' },
    loadComponent: () =>
      import('./tournaments/tournament-public/tournament-public').then(
        (m) => m.TournamentPublicComponent,
      ),
  },
  {
    // Public - no auth guard. Anyone with the link can view the schedule/rules.
    // The address is the tournament's name and start date (or its id).
    path: 'tournaments/:id',
    resolve: { tournamentId: tournamentIdResolver },
    data: { seo: { keep: true } satisfies SeoRouteData },
    loadComponent: () =>
      import('./tournaments/tournament-public/tournament-public').then(
        (m) => m.TournamentPublicComponent,
      ),
  },

  // Admin routes
  {
    path: 'admin/teams',
    canActivate: [authGuard, adminGuard],
    loadComponent: () =>
      import('./admin/all-teams/all-teams').then((m) => m.AllTeamsComponent),
  },

  {
    path: 'terms',
    data: {
      seo: {
        title: 'Terms of Service - HockeySpare',
        description: 'The terms for using HockeySpare to find spares and run leagues and tournaments.',
      } satisfies SeoRouteData,
    },
    loadComponent: () =>
      import('./legal/terms/terms').then((m) => m.TermsComponent),
  },

  {
    path: 'privacy',
    data: {
      seo: {
        title: 'Privacy Policy - HockeySpare',
        description: 'How HockeySpare collects, uses and protects your information.',
      } satisfies SeoRouteData,
    },
    loadComponent: () =>
      import('./legal/privacy-policy/privacy-policy').then(
        (m) => m.PrivacyPolicyComponent,
      ),
  },

  { path: '**', redirectTo: '' },
];
