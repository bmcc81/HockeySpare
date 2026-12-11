import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Output, inject, signal } from '@angular/core';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { TournamentsApiService } from '../../core/services/tournaments-api.service';
import { AlertComponent } from '../../shared/ui/alert';
import { StateMessageComponent } from '../../shared/ui/state-message';
import { StatusBadgeComponent } from '../../shared/ui/status-badge';
import { apiErrorMessage } from '../../shared/utils/api-error';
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
    this.savingId.set(registrationId);
    this.error.set(null);

    this.api.updateRegistration(this.state.tournamentId, registrationId, { status }).subscribe({
      next: () => {
        this.savingId.set(null);
        this.state.refreshRegistrations();
      },
      error: (err) => {
        this.error.set(apiErrorMessage(err, this.i18n.t('Could not update this registration.')));
        this.savingId.set(null);
      },
    });
  }

  remove(registrationId: string): void {
    this.deletingId.set(registrationId);
    this.error.set(null);

    this.api.deleteRegistration(this.state.tournamentId, registrationId).subscribe({
      next: () => {
        this.deletingId.set(null);
        this.state.refreshRegistrations();
      },
      error: () => {
        this.error.set(this.i18n.t('Could not remove this registration.'));
        this.deletingId.set(null);
      },
    });
  }

  createTeam(registrationId: string): void {
    this.creatingTeamId.set(registrationId);
    this.error.set(null);

    this.api.createTeamFromRegistration(this.state.tournamentId, registrationId).subscribe({
      next: () => {
        this.creatingTeamId.set(null);
        this.changed.emit();
      },
      error: (err) => {
        this.error.set(
          apiErrorMessage(err, this.i18n.t('Could not create a team from this registration.')),
        );
        this.creatingTeamId.set(null);
      },
    });
  }
}
