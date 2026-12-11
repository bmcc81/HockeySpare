import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Output, inject, signal } from '@angular/core';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { TournamentsApiService } from '../../core/services/tournaments-api.service';
import { AlertComponent } from '../../shared/ui/alert';
import { StateMessageComponent } from '../../shared/ui/state-message';
import { StatusBadgeComponent } from '../../shared/ui/status-badge';
import { runAction } from '../../shared/utils/run-action';
import { trackById } from '../../shared/utils/track-by';
import { TournamentStateService } from '../tournament-manage/tournament-state.service';

/**
 * Team registrations: confirm or waitlist, remove, and turn one into a team.
 * Reads registrations and the tournament from the shared state. Creating a
 * team changes the tournament, so it emits `changed` for the page to reload.
 */
@Component({
  selector: 'app-tournament-manage-registrations',
  standalone: true,
  imports: [CommonModule, AlertComponent, StateMessageComponent, StatusBadgeComponent, TranslatePipe],
  templateUrl: './tournament-manage-registrations.html',
})
export class TournamentManageRegistrationsComponent {
  private readonly api = inject(TournamentsApiService);
  private readonly i18n = inject(I18nService);
  private readonly state = inject(TournamentStateService);

  @Output() changed = new EventEmitter<void>();

  readonly registrations = this.state.registrations;
  readonly tournament = this.state.tournament;
  readonly trackById = trackById;

  readonly error = signal<string | null>(null);
  readonly savingId = signal<string | null>(null);
  readonly deletingId = signal<string | null>(null);
  readonly creatingTeamId = signal<string | null>(null);

  hasTeam(registrationId: string): boolean {
    return (
      this.tournament()?.teams.some((team) => team.registrationId === registrationId) ?? false
    );
  }

  setStatus(registrationId: string, status: 'CONFIRMED' | 'WAITLISTED'): void {
    runAction(this.api.updateRegistration(this.state.tournamentId, registrationId, { status }), {
      busy: this.savingId,
      id: registrationId,
      error: this.error,
      failMessage: this.i18n.t('Could not update this registration.'),
      onSuccess: () => this.state.refreshRegistrations(),
    });
  }

  remove(registrationId: string): void {
    runAction(this.api.deleteRegistration(this.state.tournamentId, registrationId), {
      busy: this.deletingId,
      id: registrationId,
      error: this.error,
      failMessage: this.i18n.t('Could not remove this registration.'),
      onSuccess: () => this.state.refreshRegistrations(),
    });
  }

  createTeam(registrationId: string): void {
    runAction(this.api.createTeamFromRegistration(this.state.tournamentId, registrationId), {
      busy: this.creatingTeamId,
      id: registrationId,
      error: this.error,
      failMessage: this.i18n.t('Could not create a team from this registration.'),
      onSuccess: () => this.changed.emit(),
    });
  }
}
