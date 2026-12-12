import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MyQualificationsDto, QualificationState } from '@hockeyspare/contracts';
import { I18nService } from '../../core/i18n/i18n.service';
import { LocalDatePipe, TranslatePipe } from '../../core/i18n/t.pipe';
import { LeaguesApiService } from '../../core/services/leagues-api.service';
import { AlertComponent } from '../../shared/ui/alert';
import { apiErrorMessage } from '../../shared/utils/api-error';

/** A player sees their own qualifications in a league: what is valid, expiring, expired or missing. */
@Component({
  selector: 'app-league-my-qualifications',
  standalone: true,
  imports: [CommonModule, RouterLink, AlertComponent, TranslatePipe, LocalDatePipe],
  templateUrl: './league-my-qualifications.html',
})
export class LeagueMyQualificationsComponent implements OnInit {
  private readonly api = inject(LeaguesApiService);
  private readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);

  readonly view = signal<MyQualificationsDto | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    const leagueId = this.route.snapshot.paramMap.get('id') ?? '';
    this.api.getMyQualifications(leagueId).subscribe({
      next: (v) => {
        this.view.set(v);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(apiErrorMessage(err, this.i18n.t('Could not load this page.')));
        this.loading.set(false);
      },
    });
  }

  stateLabel(state: QualificationState): string {
    return this.i18n.t(
      { VALID: 'Valid', EXPIRING: 'Expiring soon', EXPIRED: 'Expired', MISSING: 'Missing' }[state],
    );
  }

  stateClass(state: QualificationState): string {
    return { VALID: 'text-bg-success', EXPIRING: 'text-bg-warning', EXPIRED: 'text-bg-danger', MISSING: 'text-bg-secondary' }[state];
  }
}
