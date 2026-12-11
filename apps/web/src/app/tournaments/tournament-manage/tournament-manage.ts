import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { VolunteerManagerComponent } from '../shared/volunteer-manager/volunteer-manager';
import { ThankYouManagerComponent } from '../shared/thank-you-manager/thank-you-manager';
import { TournamentManageApiAccessComponent } from '../tournament-manage-api-access/tournament-manage-api-access';
import { TournamentManageVenuesComponent } from '../tournament-manage-venues/tournament-manage-venues';
import { TournamentManageSponsorsComponent } from '../tournament-manage-sponsors/tournament-manage-sponsors';
import { TournamentManageAnnouncementsComponent } from '../tournament-manage-announcements/tournament-manage-announcements';
import { TournamentManageInfoListingsComponent } from '../tournament-manage-info-listings/tournament-manage-info-listings';
import { TournamentManageLostFoundComponent } from '../tournament-manage-lost-found/tournament-manage-lost-found';
import { TournamentManageRefereesComponent } from '../tournament-manage-referees/tournament-manage-referees';
import { TournamentManagePaymentsComponent } from '../tournament-manage-payments/tournament-manage-payments';
import { TournamentManageCoOrganizersComponent } from '../tournament-manage-co-organizers/tournament-manage-co-organizers';
import { TournamentManageTeamsComponent } from '../tournament-manage-teams/tournament-manage-teams';
import { TournamentManageBracketsComponent } from '../tournament-manage-brackets/tournament-manage-brackets';
import { TournamentManageRegistrationsComponent } from '../tournament-manage-registrations/tournament-manage-registrations';
import { TournamentManageImportComponent } from '../tournament-manage-import/tournament-manage-import';
import { TournamentManageReportsComponent } from '../tournament-manage-reports/tournament-manage-reports';
import { TournamentManageMediaComponent } from '../tournament-manage-media/tournament-manage-media';
import { TournamentManageDetailsComponent } from '../tournament-manage-details/tournament-manage-details';
import { TournamentManageAuditLogComponent } from '../tournament-manage-audit-log/tournament-manage-audit-log';
import { TournamentManageAuctionComponent } from '../tournament-manage-auction/tournament-manage-auction';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { TournamentStateService } from './tournament-state.service';
import { AlertComponent } from '../../shared/ui/alert';
import { StateMessageComponent } from '../../shared/ui/state-message';
import { TournamentManageScheduleComponent } from '../tournament-manage-schedule/tournament-manage-schedule';

/**
 * Organizer page for one tournament (`/tournaments/:id/manage`).
 *
 * This component is the page shell: it loads the tournament, lays the
 * sections out, and reloads when one of them reports a change. Everything
 * else (details, media, the schedule and scoring of games, the exports) is a
 * section component.
 *
 * Data that several sections share (the tournament, registrations, referees,
 * payments, co-organizers, and who may manage) lives in `TournamentStateService`,
 * provided here, so each section reads it directly instead of through inputs.
 *
 * Every other section is its own component:
 *  - Reads the shared state: ...RefereesComponent, GameRefereeAssignmentComponent,
 *    ...TeamsComponent, ...BracketsComponent, ...PaymentsComponent,
 *    ...CoOrganizersComponent, ...RegistrationsComponent, ...DetailsComponent,
 *    ...MediaComponent, ...ImportComponent, ...ReportsComponent, ...ScheduleComponent. The ones that edit the tournament emit
 *    `(changed)`, which calls `load()`.
 *  - Take `[tournamentId]` plus their list: ...VenuesComponent, ...SponsorsComponent,
 *    ...AnnouncementsComponent, ...InfoListingsComponent, ...LostFoundComponent.
 *  - Load their own data: ...ApiAccessComponent, ...AuditLogComponent.
 *
 * To split another section out, follow `docs/frontend-conventions.md`.
 */
@Component({
  selector: 'app-tournament-manage',
  standalone: true,
  imports: [
    StateMessageComponent,
    AlertComponent,
    CommonModule,
    RouterLink,
    TournamentManageAuctionComponent,
    TournamentManageApiAccessComponent,
    TournamentManageVenuesComponent,
    TournamentManageSponsorsComponent,
    TournamentManageAnnouncementsComponent,
    TournamentManageInfoListingsComponent,
    TournamentManageLostFoundComponent,
    TournamentManageAuditLogComponent,
    TournamentManageDetailsComponent,
    TournamentManageMediaComponent,
    TournamentManageImportComponent,
    TournamentManageReportsComponent,
    TournamentManageScheduleComponent,
    TournamentManageRegistrationsComponent,
    TournamentManageBracketsComponent,
    TournamentManageTeamsComponent,
    TournamentManagePaymentsComponent,
    TournamentManageCoOrganizersComponent,
    TournamentManageRefereesComponent,
    VolunteerManagerComponent,
    ThankYouManagerComponent,
    TranslatePipe,
  ],
  templateUrl: './tournament-manage.html',
  providers: [TournamentStateService],
})
export class TournamentManageComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly state = inject(TournamentStateService);

  tournamentId = this.route.snapshot.paramMap.get('id') ?? '';

  readonly tournament = this.state.tournament;
  readonly loading = this.state.loading;
  readonly error = this.state.error;

  get isOwner(): boolean {
    return this.state.isOwner();
  }

  /** Only the tournament creator (or an admin) can invite/remove co-organizers. */
  get isPrimaryOwner(): boolean {
    return this.state.isPrimaryOwner();
  }

  get publicUrl(): string {
    return `${window.location.origin}/tournaments/${this.tournamentId}`;
  }

  ngOnInit(): void {
    this.state.init(this.tournamentId);
    this.load();
  }

  load(): void {
    this.state.reload();
  }

  setVolunteersOpen(open: boolean): void {
    this.tournament.update((t) => (t ? { ...t, volunteersOpen: open } : t));
  }
}
