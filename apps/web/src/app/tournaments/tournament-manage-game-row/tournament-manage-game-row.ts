import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output, computed, inject, signal } from '@angular/core';
import { ScoresheetExtraction, ScoresheetPlayerExtraction, TournamentGame } from '@hockeyspare/contracts';
import { I18nService } from '../../core/i18n/i18n.service';
import { LocalDatePipe, TranslatePipe } from '../../core/i18n/t.pipe';
import { TournamentsApiService } from '../../core/services/tournaments-api.service';
import { AlertComponent } from '../../shared/ui/alert';
import { StatusBadgeComponent } from '../../shared/ui/status-badge';
import { apiErrorMessage } from '../../shared/utils/api-error';
import { runAction } from '../../shared/utils/run-action';
import { GameRefereeAssignmentComponent } from '../game-referee-assignment/game-referee-assignment';
import { GameScoreEditorComponent } from '../game-score-editor/game-score-editor';
import { GameStatEditorComponent } from '../game-stat-editor/game-stat-editor';
import { QrCodeComponent } from '../shared/qr-code/qr-code';
import { TournamentStateService } from '../tournament-manage/tournament-state.service';
import { StatDrafts, applyExtraction, draftsFromGame, gameRoster } from '../tournament-manage-schedule/game-stats';

/**
 * One game in the organizer's schedule: its table row plus the panels that
 * open under it (referees, QR code, score, player stats, scoresheet scan).
 * Panel open/closed state is local, so rows are independent.
 */
@Component({
  selector: 'app-tournament-manage-game-row',
  standalone: true,
  imports: [
    CommonModule,
    AlertComponent,
    StatusBadgeComponent,
    QrCodeComponent,
    GameRefereeAssignmentComponent,
    GameScoreEditorComponent,
    GameStatEditorComponent,
    TranslatePipe,
    LocalDatePipe,
  ],
  templateUrl: './tournament-manage-game-row.html',
  // A row is several <tr>s; the host must not be a block that breaks the table.
  host: { style: 'display: contents' },
})
export class TournamentManageGameRowComponent {
  private readonly api = inject(TournamentsApiService);
  private readonly i18n = inject(I18nService);
  private readonly state = inject(TournamentStateService);

  @Input({ required: true }) game!: TournamentGame;

  /** Edit was pressed: the schedule loads this game into the form. */
  @Output() edit = new EventEmitter<TournamentGame>();
  /** Something about this game changed on the server; the page reloads. */
  @Output() changed = new EventEmitter<void>();

  readonly isOwner = this.state.isOwner;
  readonly referees = this.state.referees;
  readonly scoresheetOcrStatus = this.state.scoresheetOcrStatus;

  readonly showScore = signal(false);
  readonly showStats = signal(false);
  readonly showRefs = signal(false);
  readonly showQr = signal(false);

  readonly deleting = signal(false);
  readonly error = signal<string | null>(null);

  readonly scanning = signal(false);
  readonly scanError = signal<string | null>(null);
  readonly extraction = signal<{
    extraction: ScoresheetExtraction;
    unmatchedPlayers: ScoresheetPlayerExtraction[];
  } | null>(null);
  readonly scorePrefill = signal<{ homeScore: number | null; awayScore: number | null } | null>(null);
  readonly statPrefill = signal<StatDrafts | null>(null);

  readonly roster = computed(() => gameRoster(this.game, this.state.tournament()?.teams ?? []));

  qrValue(): string {
    return `${window.location.origin}/tournaments/${this.state.tournamentId}#game-${this.game.id}`;
  }

  remove(): void {
    if (this.deleting()) {
      return;
    }

    runAction(this.api.deleteGame(this.state.tournamentId, this.game.id), {
      busy: this.deleting,
      error: this.error,
      failMessage: this.i18n.t('Could not delete this game.'),
      onSuccess: () => this.changed.emit(),
    });
  }

  scan(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];

    if (!file) {
      return;
    }

    this.scanning.set(true);
    this.scanError.set(null);
    this.extraction.set(null);

    this.api.scanScoresheet(this.state.tournamentId, this.game.id, file).subscribe({
      next: ({ game, extraction }) => {
        this.scanning.set(false);
        input.value = '';
        this.prefillFromScan(game, extraction);
        this.changed.emit();
      },
      error: (err) => {
        this.scanError.set(apiErrorMessage(err, this.i18n.t('Could not scan this scoresheet.')));
        this.scanning.set(false);
        input.value = '';
      },
    });
  }

  /**
   * Fills the score and stat editors from the scan and opens them. Nothing is
   * saved: the organizer reviews and presses Save, as if typing it by hand.
   */
  private prefillFromScan(game: TournamentGame, extraction: ScoresheetExtraction): void {
    const roster = gameRoster(game, this.state.tournament()?.teams ?? []);
    const { drafts, unmatched } = applyExtraction(draftsFromGame(game, roster), roster, extraction);

    this.scorePrefill.set({ homeScore: extraction.homeScore, awayScore: extraction.awayScore });
    this.statPrefill.set(drafts);
    this.showScore.set(true);
    this.showStats.set(true);
    this.extraction.set({ extraction, unmatchedPlayers: unmatched });
  }
}
