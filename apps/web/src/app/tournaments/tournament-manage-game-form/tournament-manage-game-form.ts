import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output, computed, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TournamentGame, TournamentGameStage } from '@hockeyspare/contracts';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { TournamentsApiService } from '../../core/services/tournaments-api.service';
import { AlertComponent } from '../../shared/ui/alert';
import { toDateTimeInputValue } from '../../shared/utils/date-input';
import { runAction } from '../../shared/utils/run-action';
import { trackById } from '../../shared/utils/track-by';
import { TournamentStateService } from '../tournament-manage/tournament-state.service';

const BLANK = {
  homeTeamId: '',
  awayTeamId: '',
  homeTeamName: '',
  awayTeamName: '',
  gameNumber: '',
  division: '',
  stage: 'ROUND_ROBIN' as TournamentGameStage,
  startsAt: '',
  arenaName: '',
  notes: '',
  livestreamUrl: '',
};

/**
 * Add a game to the schedule, or edit one. Pass the game to edit as `game`
 * (null to add). Emits `saved` after saving and `cancelled` when an edit is
 * abandoned.
 */
@Component({
  selector: 'app-tournament-manage-game-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, AlertComponent, TranslatePipe],
  templateUrl: './tournament-manage-game-form.html',
})
export class TournamentManageGameFormComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(TournamentsApiService);
  private readonly i18n = inject(I18nService);
  private readonly state = inject(TournamentStateService);

  /** The game being edited, or null to add a new one. */
  @Input() set game(game: TournamentGame | null) {
    this.editingId.set(game?.id ?? null);
    this.error.set(null);
    this.form.reset(game ? this.fromGame(game) : BLANK);
  }

  @Output() saved = new EventEmitter<void>();
  @Output() cancelled = new EventEmitter<void>();

  readonly trackById = trackById;
  readonly teams = computed(() => this.state.tournament()?.teams ?? []);

  readonly form = this.fb.group({
    homeTeamId: [''],
    awayTeamId: [''],
    homeTeamName: ['', Validators.required],
    // Optional at the form level because an EVENT (e.g. an opening
    // ceremony) has only one name; save() enforces it for real games.
    awayTeamName: [''],
    gameNumber: [''],
    division: [''],
    stage: ['ROUND_ROBIN' as TournamentGameStage],
    startsAt: ['', Validators.required],
    arenaName: [''],
    notes: [''],
    livestreamUrl: [''],
  });

  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly editingId = signal<string | null>(null);

  constructor() {
    // Picking a team from the list copies its name into the name field.
    this.form.controls.homeTeamId.valueChanges.subscribe((id) => this.copyTeamName('home', id));
    this.form.controls.awayTeamId.valueChanges.subscribe((id) => this.copyTeamName('away', id));
  }

  save(): void {
    if (this.form.invalid || this.saving()) {
      this.form.markAllAsTouched();
      return;
    }

    const value = this.form.getRawValue();

    if (value.stage !== 'EVENT' && !value.awayTeamName.trim()) {
      this.error.set(this.i18n.t('Enter both team names (or choose the Event stage).'));
      return;
    }

    const payload = {
      homeTeamName: value.homeTeamName.trim(),
      awayTeamName: value.awayTeamName.trim(),
      homeTeamId: value.homeTeamId || null,
      awayTeamId: value.awayTeamId || null,
      gameNumber: value.gameNumber.trim() || null,
      division: value.division.trim() || null,
      stage: value.stage,
      startsAt: new Date(value.startsAt).toISOString(),
      arenaName: value.arenaName.trim() || null,
      notes: value.notes.trim() || null,
      livestreamUrl: value.livestreamUrl.trim() || null,
    };

    const editingId = this.editingId();
    const request = editingId
      ? this.api.updateGame(this.state.tournamentId, editingId, payload)
      : this.api.addGame(this.state.tournamentId, payload);

    runAction(request, {
      busy: this.saving,
      error: this.error,
      failMessage: this.i18n.t('Could not save this game.'),
      onSuccess: () => {
        this.editingId.set(null);
        this.saved.emit();
      },
    });
  }

  cancelEdit(): void {
    this.editingId.set(null);
    this.error.set(null);
    this.cancelled.emit();
  }

  private fromGame(game: TournamentGame): typeof BLANK {
    return {
      homeTeamId: game.homeTeamId ?? '',
      awayTeamId: game.awayTeamId ?? '',
      homeTeamName: game.homeTeamName,
      awayTeamName: game.awayTeamName,
      gameNumber: game.gameNumber ?? '',
      division: game.division ?? '',
      stage: game.stage ?? 'ROUND_ROBIN',
      startsAt: toDateTimeInputValue(game.startsAt),
      arenaName: game.arenaName ?? '',
      notes: game.notes ?? '',
      livestreamUrl: game.livestreamUrl ?? '',
    };
  }

  private copyTeamName(side: 'home' | 'away', teamId: string): void {
    const team = teamId ? this.teams().find((t) => t.id === teamId) : undefined;

    if (team) {
      this.form.patchValue(side === 'home' ? { homeTeamName: team.name } : { awayTeamName: team.name });
    }
  }
}
