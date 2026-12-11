import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output, inject, signal } from '@angular/core';
import { TournamentGame } from '@hockeyspare/contracts';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { TournamentsApiService } from '../../core/services/tournaments-api.service';
import { AlertComponent } from '../../shared/ui/alert';
import { StatusBadgeComponent } from '../../shared/ui/status-badge';
import { runAction } from '../../shared/utils/run-action';
import { trackById } from '../../shared/utils/track-by';
import { TournamentStateService } from '../tournament-manage/tournament-state.service';

/**
 * Panel under a game row for assigning referees from the roster.
 * Emits `changed` after an assignment is made or removed (the parent reloads
 * the games) and `closed` when the user closes the panel.
 */
@Component({
  selector: 'app-game-referee-assignment',
  standalone: true,
  imports: [CommonModule, AlertComponent, StatusBadgeComponent, TranslatePipe],
  templateUrl: './game-referee-assignment.html',
})
export class GameRefereeAssignmentComponent {
  private readonly api = inject(TournamentsApiService);
  private readonly i18n = inject(I18nService);
  private readonly state = inject(TournamentStateService);

  @Input({ required: true }) game!: TournamentGame;
  @Output() changed = new EventEmitter<void>();
  @Output() closed = new EventEmitter<void>();

  readonly referees = this.state.referees;
  readonly trackById = trackById;
  readonly error = signal<string | null>(null);
  readonly assigning = signal(false);
  readonly unassigningId = signal<string | null>(null);

  private selectedRefereeId = '';

  select(event: Event): void {
    this.selectedRefereeId = (event.target as HTMLSelectElement).value;
  }

  assign(): void {
    if (!this.selectedRefereeId) {
      return;
    }

    runAction(
      this.api.assignRefereeToGame(this.state.tournamentId, this.game.id, {
        refereeId: this.selectedRefereeId,
      }),
      {
        busy: this.assigning,
        error: this.error,
        failMessage: this.i18n.t('Could not assign this referee.'),
        onSuccess: () => {
          this.closed.emit();
          this.changed.emit();
        },
      },
    );
  }

  unassign(assignmentId: string): void {
    runAction(
      this.api.unassignRefereeFromGame(this.state.tournamentId, this.game.id, assignmentId),
      {
        busy: this.unassigningId,
        id: assignmentId,
        error: this.error,
        failMessage: this.i18n.t('Could not remove this referee assignment.'),
        onSuccess: () => this.changed.emit(),
      },
    );
  }
}
