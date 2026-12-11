import { CommonModule } from '@angular/common';
import { Component, Input, OnInit, computed, inject, signal } from '@angular/core';
import { LeagueSuspensionDto, TeamDto } from '@hockeyspare/contracts';
import { I18nService } from '../../core/i18n/i18n.service';
import { LocalDatePipe, TranslatePipe } from '../../core/i18n/t.pipe';
import { LeaguesApiService } from '../../core/services/leagues-api.service';
import { AlertComponent } from '../../shared/ui/alert';
import { runAction } from '../../shared/utils/run-action';
import { trackById } from '../../shared/utils/track-by';

type Length = 'GAMES' | 'DATE' | 'OPEN';

/**
 * League managers record suspensions here: a player, a reason, and how long
 * (a number of the team's games, until a day, or until lifted). While a player
 * is suspended they are not asked to fill in as a spare, and the score sheet
 * warns if they are on it. Lifting keeps the record; deleting is for mistakes.
 */
@Component({
  selector: 'app-league-suspensions',
  standalone: true,
  imports: [CommonModule, AlertComponent, TranslatePipe, LocalDatePipe],
  templateUrl: './league-suspensions.html',
})
export class LeagueSuspensionsComponent implements OnInit {
  private readonly api = inject(LeaguesApiService);
  private readonly i18n = inject(I18nService);

  @Input({ required: true }) leagueId = '';
  @Input() set teams(value: TeamDto[] | null | undefined) {
    this.teamList.set(value ?? []);
  }

  readonly trackById = trackById;
  private readonly teamList = signal<TeamDto[]>([]);

  /** Everyone on a team in this league, by team, for the picker. */
  readonly players = computed(() =>
    this.teamList().flatMap((team) =>
      (team.members ?? []).map((m) => ({ id: m.id, label: `${m.displayName} (${team.name})` })),
    ),
  );

  readonly items = signal<LeagueSuspensionDto[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly memberId = signal('');
  readonly reason = signal('');
  readonly length = signal<Length>('GAMES');
  readonly games = signal(1);
  readonly endsOn = signal('');
  readonly saving = signal(false);
  readonly busyId = signal<string | null>(null);

  ngOnInit(): void {
    this.reload();
  }

  get canSave(): boolean {
    const lengthOk =
      this.length() === 'OPEN' ||
      (this.length() === 'GAMES' && this.games() >= 1) ||
      (this.length() === 'DATE' && this.endsOn().length > 0);

    return !!this.memberId() && this.reason().trim().length > 0 && lengthOk && !this.saving();
  }

  save(): void {
    if (!this.canSave) {
      return;
    }

    runAction(
      this.api.createSuspension(this.leagueId, {
        memberId: this.memberId(),
        reason: this.reason().trim(),
        ...(this.length() === 'GAMES' ? { games: this.games() } : {}),
        ...(this.length() === 'DATE' ? { endsOn: this.endsOn() } : {}),
      }),
      {
        busy: this.saving,
        error: this.error,
        failMessage: this.i18n.t('Could not save the suspension.'),
        onSuccess: () => {
          this.reason.set('');
          this.memberId.set('');
          this.reload();
        },
      },
    );
  }

  lift(item: LeagueSuspensionDto): void {
    runAction(this.api.liftSuspension(this.leagueId, item.id), {
      busy: this.busyId,
      id: item.id,
      error: this.error,
      failMessage: this.i18n.t('Could not lift the suspension.'),
      onSuccess: () => this.reload(),
    });
  }

  remove(item: LeagueSuspensionDto): void {
    if (!window.confirm(this.i18n.t('Delete this suspension? Lift it instead to keep a record.'))) {
      return;
    }

    runAction(this.api.deleteSuspension(this.leagueId, item.id), {
      busy: this.busyId,
      id: item.id,
      error: this.error,
      failMessage: this.i18n.t('Could not delete the suspension.'),
      onSuccess: () => this.reload(),
    });
  }

  private reload(): void {
    this.api.listSuspensions(this.leagueId).subscribe({
      next: (items) => {
        this.items.set(items);
        this.loading.set(false);
      },
      error: () => this.loading.set(false), // must not hide the rest of the league page
    });
  }
}
