import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Output, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TournamentPlayerPosition, TournamentTeam } from '@hockeyspare/contracts';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { TournamentsApiService } from '../../core/services/tournaments-api.service';
import { AlertComponent } from '../../shared/ui/alert';
import { StateMessageComponent } from '../../shared/ui/state-message';
import { apiErrorMessage } from '../../shared/utils/api-error';
import { trackById } from '../../shared/utils/track-by';
import { TournamentStateService } from '../tournament-manage/tournament-state.service';

/**
 * Teams and their rosters. Reads the team list from the shared tournament state
 * and emits `changed` after any edit so the page reloads the tournament.
 */
@Component({
  selector: 'app-tournament-manage-teams',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, AlertComponent, StateMessageComponent, TranslatePipe],
  templateUrl: './tournament-manage-teams.html',
})
export class TournamentManageTeamsComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(TournamentsApiService);
  private readonly i18n = inject(I18nService);
  private readonly state = inject(TournamentStateService);

  @Output() changed = new EventEmitter<void>();

  readonly trackById = trackById;

  /** Always an array: the page only renders this once the tournament is loaded. */
  teams = (): TournamentTeam[] => this.state.tournament()?.teams ?? [];

  readonly form = this.fb.group({
    name: ['', Validators.required],
    division: [''],
    logoUrl: [''],
    coachName: [''],
  });

  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly editingId = signal<string | null>(null);
  readonly deletingId = signal<string | null>(null);

  // Roster of the team that is expanded (one at a time).
  readonly rosterTeamId = signal<string | null>(null);
  readonly playerForm = this.fb.group({
    displayName: ['', Validators.required],
    position: ['' as TournamentPlayerPosition | ''],
    jerseyNumber: [''],
  });
  readonly savingPlayer = signal(false);
  readonly playerError = signal<string | null>(null);
  readonly deletingPlayerId = signal<string | null>(null);

  openEdit(team: TournamentTeam): void {
    this.editingId.set(team.id);
    this.error.set(null);
    this.form.reset({
      name: team.name,
      division: team.division ?? '',
      logoUrl: team.logoUrl ?? '',
      coachName: team.coachName ?? '',
    });
  }

  cancelEdit(): void {
    this.editingId.set(null);
    this.error.set(null);
  }

  save(): void {
    if (this.form.invalid || this.saving()) {
      this.form.markAllAsTouched();
      return;
    }

    const value = this.form.getRawValue();
    const editingId = this.editingId();
    const input = {
      name: value.name.trim(),
      division: value.division.trim() || null,
      logoUrl: value.logoUrl.trim() || null,
      coachName: value.coachName.trim() || null,
    };

    this.saving.set(true);
    this.error.set(null);

    const request = editingId
      ? this.api.updateTeam(this.state.tournamentId, editingId, input)
      : this.api.addTeam(this.state.tournamentId, input);

    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.editingId.set(null);
        this.changed.emit();
      },
      error: (err) => {
        this.error.set(apiErrorMessage(err, this.i18n.t('Could not save this team.')));
        this.saving.set(false);
      },
    });
  }

  remove(teamId: string): void {
    this.deletingId.set(teamId);
    this.error.set(null);

    this.api.deleteTeam(this.state.tournamentId, teamId).subscribe({
      next: () => {
        this.deletingId.set(null);
        this.changed.emit();
      },
      error: (err) => {
        this.error.set(apiErrorMessage(err, this.i18n.t('Could not remove this team.')));
        this.deletingId.set(null);
      },
    });
  }

  toggleRoster(teamId: string): void {
    this.rosterTeamId.set(this.rosterTeamId() === teamId ? null : teamId);
    this.playerError.set(null);
    this.playerForm.reset({ displayName: '', position: '', jerseyNumber: '' });
  }

  addPlayer(teamId: string): void {
    if (this.playerForm.invalid || this.savingPlayer()) {
      this.playerForm.markAllAsTouched();
      return;
    }

    const value = this.playerForm.getRawValue();

    this.savingPlayer.set(true);
    this.playerError.set(null);

    this.api
      .addTeamPlayer(this.state.tournamentId, teamId, {
        displayName: value.displayName.trim(),
        position: value.position || null,
        jerseyNumber: value.jerseyNumber ? Number(value.jerseyNumber) : null,
      })
      .subscribe({
        next: () => {
          this.savingPlayer.set(false);
          this.playerForm.reset({ displayName: '', position: '', jerseyNumber: '' });
          this.changed.emit();
        },
        error: (err) => {
          this.playerError.set(apiErrorMessage(err, this.i18n.t('Could not add this player.')));
          this.savingPlayer.set(false);
        },
      });
  }

  removePlayer(teamId: string, playerId: string): void {
    this.deletingPlayerId.set(playerId);
    this.playerError.set(null);

    this.api.removeTeamPlayer(this.state.tournamentId, teamId, playerId).subscribe({
      next: () => {
        this.deletingPlayerId.set(null);
        this.changed.emit();
      },
      error: (err) => {
        this.playerError.set(apiErrorMessage(err, this.i18n.t('Could not remove this player.')));
        this.deletingPlayerId.set(null);
      },
    });
  }
}
