import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { I18nService } from '../../core/i18n/i18n.service';
import { LocalDatePipe, TranslatePipe } from '../../core/i18n/t.pipe';
import { LeaguesApiService } from '../../core/services/leagues-api.service';
import { AlertComponent } from '../../shared/ui/alert';
import { trackById } from '../../shared/utils/track-by';
import { PublicLeague } from './public-league';

/**
 * The page anyone with the link can open, no login: standings, upcoming games,
 * recent results and player leaders. A league has to turn it on first; until
 * then (or if the league does not exist) the page says it was not found.
 */
@Component({
  selector: 'app-league-public',
  standalone: true,
  imports: [CommonModule, AlertComponent, TranslatePipe, LocalDatePipe],
  templateUrl: './league-public.html',
  styleUrl: './league-public.scss',
})
export class LeaguePublicComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(LeaguesApiService);
  private readonly i18n = inject(I18nService);

  readonly trackById = trackById;
  readonly leagueId = this.route.snapshot.paramMap.get('id') ?? '';

  readonly league = signal<PublicLeague | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  constructor() {
    this.api.getPublic(this.leagueId).subscribe({
      next: (league) => {
        this.league.set(league);
        this.loading.set(false);
      },
      error: (err: { status?: number }) => {
        this.error.set(
          err?.status === 404
            ? this.i18n.t('This league page is not available. It may be private, or the link may be wrong.')
            : this.i18n.t('Could not load this league.'),
        );
        this.loading.set(false);
      },
    });
  }
}
