import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Output, inject, signal } from '@angular/core';
import { TournamentGame } from '@hockeyspare/contracts';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { StateMessageComponent } from '../../shared/ui/state-message';
import { trackById } from '../../shared/utils/track-by';
import { TournamentStateService } from '../tournament-manage/tournament-state.service';
import { TournamentManageGameFormComponent } from '../tournament-manage-game-form/tournament-manage-game-form';
import { TournamentManageGameRowComponent } from '../tournament-manage-game-row/tournament-manage-game-row';

/**
 * The schedule: the add/edit game form (owners only) above the list of games.
 *
 * The form, each game row, and the score and stat editors under a row are
 * their own components. This one only joins them: pressing Edit on a row
 * loads that game into the form. Anything saved or removed emits `changed`
 * so the page reloads the tournament.
 */
@Component({
  selector: 'app-tournament-manage-schedule',
  standalone: true,
  imports: [
    CommonModule,
    StateMessageComponent,
    TranslatePipe,
    TournamentManageGameFormComponent,
    TournamentManageGameRowComponent,
  ],
  templateUrl: './tournament-manage-schedule.html',
})
export class TournamentManageScheduleComponent {
  private readonly state = inject(TournamentStateService);

  @Output() changed = new EventEmitter<void>();

  readonly trackById = trackById;
  readonly tournament = this.state.tournament;
  readonly isOwner = this.state.isOwner;

  /** The game loaded into the form, or null when adding a new one. */
  readonly editing = signal<TournamentGame | null>(null);
}
