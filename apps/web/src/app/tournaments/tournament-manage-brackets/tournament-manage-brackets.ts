import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Output, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TournamentBracket, TournamentBracketMatch, TournamentTeam } from '@hockeyspare/contracts';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { TournamentsApiService } from '../../core/services/tournaments-api.service';
import { AlertComponent } from '../../shared/ui/alert';
import { StateMessageComponent } from '../../shared/ui/state-message';
import { apiErrorMessage } from '../../shared/utils/api-error';
import { trackById } from '../../shared/utils/track-by';
import { TournamentStateService } from '../tournament-manage/tournament-state.service';

/**
 * Playoff brackets: build one from seeded teams, show the rounds, schedule a
 * match as a game. Reads teams and brackets from the shared tournament state
 * and emits `changed` after any edit so the page reloads the tournament.
 */
@Component({
  selector: 'app-tournament-manage-brackets',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, AlertComponent, StateMessageComponent, TranslatePipe],
  templateUrl: './tournament-manage-brackets.html',
})
export class TournamentManageBracketsComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(TournamentsApiService);
  private readonly i18n = inject(I18nService);
  private readonly state = inject(TournamentStateService);

  @Output() changed = new EventEmitter<void>();

  readonly trackById = trackById;

  teams = (): TournamentTeam[] => this.state.tournament()?.teams ?? [];
  brackets = (): TournamentBracket[] => this.state.tournament()?.brackets ?? [];

  // --- New bracket ---

  readonly form = this.fb.group({
    name: ['Playoffs', Validators.required],
    division: [''],
  });

  readonly showBuilder = signal(false);
  /** Team ids in seed order: first is the #1 seed. */
  readonly seedTeamIds = signal<string[]>([]);
  readonly creating = signal(false);
  readonly error = signal<string | null>(null);
  readonly deletingId = signal<string | null>(null);

  openBuilder(): void {
    this.showBuilder.set(true);
    this.seedTeamIds.set([]);
    this.error.set(null);
    this.form.reset({ name: 'Playoffs', division: '' });
  }

  cancelBuilder(): void {
    this.showBuilder.set(false);
    this.seedTeamIds.set([]);
    this.error.set(null);
  }

  isSeeded(teamId: string): boolean {
    return this.seedTeamIds().includes(teamId);
  }

  toggleSeedTeam(teamId: string): void {
    this.seedTeamIds.update((ids) =>
      ids.includes(teamId) ? ids.filter((id) => id !== teamId) : [...ids, teamId],
    );
  }

  moveSeedTeam(index: number, direction: -1 | 1): void {
    this.seedTeamIds.update((ids) => {
      const target = index + direction;

      if (target < 0 || target >= ids.length) {
        return ids;
      }

      const next = [...ids];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  teamNameById(teamId: string): string {
    return this.teams().find((team) => team.id === teamId)?.name ?? this.i18n.t('Unknown team');
  }

  create(): void {
    if (this.form.invalid || this.creating()) {
      this.form.markAllAsTouched();
      return;
    }

    const seedTeamIds = this.seedTeamIds();

    if (seedTeamIds.length < 2) {
      this.error.set(this.i18n.t('Select at least 2 teams to seed a bracket.'));
      return;
    }

    const value = this.form.getRawValue();

    this.creating.set(true);
    this.error.set(null);

    this.api
      .createBracket(this.state.tournamentId, {
        name: value.name.trim(),
        division: value.division.trim() || null,
        teamIds: seedTeamIds,
      })
      .subscribe({
        next: () => {
          this.creating.set(false);
          this.showBuilder.set(false);
          this.seedTeamIds.set([]);
          this.changed.emit();
        },
        error: (err) => {
          this.error.set(apiErrorMessage(err, this.i18n.t('Could not create this bracket.')));
          this.creating.set(false);
        },
      });
  }

  remove(bracketId: string): void {
    this.deletingId.set(bracketId);
    this.error.set(null);

    this.api.deleteBracket(this.state.tournamentId, bracketId).subscribe({
      next: () => {
        this.deletingId.set(null);
        this.changed.emit();
      },
      error: (err) => {
        this.error.set(apiErrorMessage(err, this.i18n.t('Could not remove this bracket.')));
        this.deletingId.set(null);
      },
    });
  }

  // --- Reading a bracket ---

  matchesByRound(bracket: TournamentBracket): TournamentBracketMatch[][] {
    const rounds = new Map<number, TournamentBracketMatch[]>();

    for (const match of bracket.matches) {
      const roundMatches = rounds.get(match.round) ?? [];
      roundMatches.push(match);
      rounds.set(match.round, roundMatches);
    }

    return Array.from(rounds.keys())
      .sort((a, b) => a - b)
      .map((round) => (rounds.get(round) ?? []).sort((a, b) => a.position - b.position));
  }

  roundLabel(roundIndex: number, totalRounds: number): string {
    const remaining = totalRounds - roundIndex;

    if (remaining === 1) return this.i18n.t('Final@@round');
    if (remaining === 2) return this.i18n.t('Semifinals');
    if (remaining === 3) return this.i18n.t('Quarterfinals');
    return this.i18n.t('Round {n}', { n: roundIndex + 1 });
  }

  // --- Scheduling a match as a game ---

  readonly scheduleForm = this.fb.group({
    startsAt: ['', Validators.required],
    arenaName: [''],
    notes: [''],
  });

  /** `bracketId:matchId` of the match whose schedule form is open. */
  readonly schedulingKey = signal<string | null>(null);
  readonly savingSchedule = signal(false);
  readonly scheduleError = signal<string | null>(null);

  canSchedule(match: TournamentBracketMatch): boolean {
    return !!match.team1Id && !!match.team2Id && !match.gameId && !match.isBye;
  }

  openSchedule(match: TournamentBracketMatch): void {
    this.schedulingKey.set(`${match.bracketId}:${match.id}`);
    this.scheduleError.set(null);
    this.scheduleForm.reset({ startsAt: '', arenaName: '', notes: '' });
  }

  cancelSchedule(): void {
    this.schedulingKey.set(null);
    this.scheduleError.set(null);
  }

  isScheduling(match: TournamentBracketMatch): boolean {
    return this.schedulingKey() === `${match.bracketId}:${match.id}`;
  }

  saveSchedule(match: TournamentBracketMatch): void {
    if (this.scheduleForm.invalid || this.savingSchedule()) {
      this.scheduleForm.markAllAsTouched();
      return;
    }

    const value = this.scheduleForm.getRawValue();

    this.savingSchedule.set(true);
    this.scheduleError.set(null);

    this.api
      .scheduleMatchGame(this.state.tournamentId, match.bracketId, match.id, {
        startsAt: new Date(value.startsAt).toISOString(),
        arenaName: value.arenaName.trim() || null,
        notes: value.notes.trim() || null,
      })
      .subscribe({
        next: () => {
          this.savingSchedule.set(false);
          this.schedulingKey.set(null);
          this.changed.emit();
        },
        error: (err) => {
          this.scheduleError.set(
            apiErrorMessage(err, this.i18n.t('Could not schedule this match.')),
          );
          this.savingSchedule.set(false);
        },
      });
  }
}
