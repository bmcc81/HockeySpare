import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TournamentGame } from '@hockeyspare/contracts';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { TournamentsApiService } from '../../core/services/tournaments-api.service';
import { AlertComponent } from '../../shared/ui/alert';
import { runAction } from '../../shared/utils/run-action';
import { TournamentStateService } from '../tournament-manage/tournament-state.service';

/** The score and status of one game. `prefill` (from a scoresheet scan) overwrites the form but never saves. */
@Component({
  selector: 'app-game-score-editor',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, AlertComponent, TranslatePipe],
  templateUrl: './game-score-editor.html',
})
export class GameScoreEditorComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(TournamentsApiService);
  private readonly i18n = inject(I18nService);
  private readonly state = inject(TournamentStateService);

  @Input({ required: true }) set game(game: TournamentGame) {
    const first = !this._game || this._game.id !== game.id;

    this._game = game;

    // Only fill when opened. A reload after saving or scanning hands us a new
    // game object, and must not wipe what the organizer is typing.
    if (first) {
      this.fill(game.homeScore ?? 0, game.awayScore ?? 0);
    }
  }
  get game(): TournamentGame {
    return this._game;
  }
  private _game!: TournamentGame;

  /** Scores read from a scoresheet photo; fills the form for review. */
  @Input() set prefill(scores: { homeScore: number | null; awayScore: number | null } | null) {
    if (scores) {
      this.fill(scores.homeScore ?? this.game.homeScore ?? 0, scores.awayScore ?? this.game.awayScore ?? 0);
    }
  }

  @Output() saved = new EventEmitter<void>();
  @Output() closed = new EventEmitter<void>();

  readonly form = this.fb.group({
    homeScore: [0, [Validators.required, Validators.min(0)]],
    awayScore: [0, [Validators.required, Validators.min(0)]],
    status: ['LIVE' as 'SCHEDULED' | 'LIVE' | 'FINAL', Validators.required],
  });

  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  save(): void {
    if (this.form.invalid || this.saving()) {
      this.form.markAllAsTouched();
      return;
    }

    const value = this.form.getRawValue();

    runAction(
      this.api.updateGameScore(this.state.tournamentId, this.game.id, {
        homeScore: Number(value.homeScore),
        awayScore: Number(value.awayScore),
        status: value.status,
      }),
      {
        busy: this.saving,
        error: this.error,
        failMessage: this.i18n.t('Could not update the score.'),
        onSuccess: () => {
          this.closed.emit();
          this.saved.emit();
        },
      },
    );
  }

  private fill(homeScore: number, awayScore: number): void {
    this.error.set(null);
    this.form.reset({
      homeScore,
      awayScore,
      status: this.game.status === 'SCHEDULED' ? 'LIVE' : this.game.status,
    });
  }
}
