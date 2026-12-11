import { CommonModule } from '@angular/common';
import { Component, Input, OnChanges, computed, inject, signal } from '@angular/core';
import { GameLineupDto, LineupCandidateDto } from '@hockeyspare/contracts';
import { switchMap } from 'rxjs';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { LineupsApiService } from '../../core/services/lineups-api.service';
import { AlertComponent } from '../../shared/ui/alert';
import { runAction } from '../../shared/utils/run-action';

/**
 * Who plays in one game. A captain or general manager ticks players, mostly those who
 * said they are available, and confirms the lineup; confirming tells the players who are
 * in. Everyone else on the team sees the confirmed lineup. Suspended players cannot be picked.
 */
@Component({
  selector: 'app-game-lineup',
  standalone: true,
  imports: [CommonModule, AlertComponent, TranslatePipe],
  templateUrl: './game-lineup.html',
})
export class GameLineupComponent implements OnChanges {
  private readonly api = inject(LineupsApiService);
  private readonly i18n = inject(I18nService);

  @Input({ required: true }) gameId = '';
  @Input({ required: true }) teamId = '';

  trackByMember(_index: number, candidate: LineupCandidateDto): string {
    return candidate.memberId;
  }

  readonly lineup = signal<GameLineupDto | null>(null);
  readonly picked = signal<ReadonlySet<string>>(new Set());
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly busy = signal(false);

  /** Picks that differ from what is saved. */
  readonly dirty = computed(() => {
    const saved = new Set(
      (this.lineup()?.candidates ?? []).filter((c) => c.selected).map((c) => c.memberId),
    );
    const now = this.picked();
    return saved.size !== now.size || [...now].some((id) => !saved.has(id));
  });

  ngOnChanges(): void {
    if (this.gameId && this.teamId) {
      this.load();
    }
  }

  isPicked(memberId: string): boolean {
    return this.picked().has(memberId);
  }

  toggle(candidate: LineupCandidateDto): void {
    if (candidate.suspended || this.busy() || this.lineup()?.locked) {
      return;
    }
    const next = new Set(this.picked());
    if (!next.delete(candidate.memberId)) {
      next.add(candidate.memberId);
    }
    this.picked.set(next);
  }

  /** Everyone who said they are available and may play. */
  pickAvailable(): void {
    this.picked.set(
      new Set(
        (this.lineup()?.candidates ?? [])
          .filter((c) => c.availability === 'AVAILABLE' && !c.suspended)
          .map((c) => c.memberId),
      ),
    );
  }

  save(): void {
    runAction(this.api.save(this.gameId, this.teamId, [...this.picked()]), {
      busy: this.busy,
      error: this.error,
      failMessage: this.i18n.t('Could not save the lineup.'),
      onSuccess: (dto) => this.show(dto),
    });
  }

  confirm(): void {
    runAction(
      this.api
        .save(this.gameId, this.teamId, [...this.picked()])
        .pipe(switchMap(() => this.api.confirm(this.gameId, this.teamId))),
      {
        busy: this.busy,
        error: this.error,
        failMessage: this.i18n.t('Could not confirm the lineup.'),
        onSuccess: (dto) => this.show(dto),
      },
    );
  }

  reopen(): void {
    runAction(this.api.reopen(this.gameId, this.teamId), {
      busy: this.busy,
      error: this.error,
      failMessage: this.i18n.t('Could not reopen the lineup.'),
      onSuccess: (dto) => this.show(dto),
    });
  }

  availabilityLabel(status: LineupCandidateDto['availability']): string {
    switch (status) {
      case 'AVAILABLE':
        return this.i18n.t('Available');
      case 'UNAVAILABLE':
        return this.i18n.t('Unavailable');
      case 'NEED_SPARE':
        return this.i18n.t('Needs a spare');
      default:
        return this.i18n.t('No reply');
    }
  }

  private load(): void {
    this.api.get(this.gameId, this.teamId).subscribe({
      next: (dto) => {
        this.show(dto);
        this.loading.set(false);
      },
      error: () => this.loading.set(false), // must not hide the rest of the team page
    });
  }

  private show(dto: GameLineupDto): void {
    this.lineup.set(dto);
    this.picked.set(new Set(dto.candidates.filter((c) => c.selected).map((c) => c.memberId)));
  }
}
