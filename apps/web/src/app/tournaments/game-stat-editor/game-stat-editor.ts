import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output, inject, signal } from '@angular/core';
import { TournamentGame, TournamentTeamPlayer } from '@hockeyspare/contracts';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { TournamentsApiService } from '../../core/services/tournaments-api.service';
import { AlertComponent } from '../../shared/ui/alert';
import { runAction } from '../../shared/utils/run-action';
import { trackById } from '../../shared/utils/track-by';
import { TournamentStateService } from '../tournament-manage/tournament-state.service';
import { StatDrafts, draftsFromGame } from '../tournament-manage-schedule/game-stats';

/** Per-player goals, assists, penalty minutes and +/- for one game. Each line is saved on its own. */
@Component({
  selector: 'app-game-stat-editor',
  standalone: true,
  imports: [CommonModule, AlertComponent, TranslatePipe],
  templateUrl: './game-stat-editor.html',
})
export class GameStatEditorComponent {
  private readonly api = inject(TournamentsApiService);
  private readonly i18n = inject(I18nService);
  private readonly state = inject(TournamentStateService);

  @Input({ required: true }) game!: TournamentGame;

  @Input({ required: true }) set roster(roster: TournamentTeamPlayer[]) {
    this._roster = roster;

    // Start from what is saved. Lines already edited here stay as typed.
    this.drafts.update((current) => ({ ...draftsFromGame(this.game, roster), ...current }));
  }
  get roster(): TournamentTeamPlayer[] {
    return this._roster;
  }
  private _roster: TournamentTeamPlayer[] = [];

  /** Stat lines read from a scoresheet photo; replaces the drafts for review. */
  @Input() set prefill(drafts: StatDrafts | null) {
    if (drafts) {
      this.drafts.set(drafts);
      this.error.set(null);
    }
  }

  /** Emits after a line is saved so the page reloads the tournament. */
  @Output() changed = new EventEmitter<void>();

  readonly trackById = trackById;
  readonly drafts = signal<StatDrafts>({});
  readonly savingPlayerId = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  updateDraft(
    playerId: string,
    field: 'goals' | 'assists' | 'penaltyMins' | 'plusMinus',
    event: Event,
  ): void {
    const value = Number((event.target as HTMLInputElement).value) || 0;

    this.drafts.update((drafts) => ({
      ...drafts,
      [playerId]: { ...drafts[playerId], [field]: value },
    }));
  }

  save(playerId: string): void {
    const draft = this.drafts()[playerId];

    if (!draft) {
      return;
    }

    runAction(
      this.api.upsertGamePlayerStat(this.state.tournamentId, this.game.id, {
        teamPlayerId: playerId,
        goals: draft.goals,
        assists: draft.assists,
        penaltyMins: draft.penaltyMins,
        plusMinus: draft.plusMinus,
      }),
      {
        busy: this.savingPlayerId,
        id: playerId,
        error: this.error,
        failMessage: this.i18n.t('Could not save this stat line.'),
        onSuccess: () => this.changed.emit(),
      },
    );
  }
}
