import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { TournamentsApiService } from '../../core/services/tournaments-api.service';
import { AlertComponent } from '../../shared/ui/alert';
import { StateMessageComponent } from '../../shared/ui/state-message';
import { StatusBadgeComponent } from '../../shared/ui/status-badge';
import { apiErrorMessage } from '../../shared/utils/api-error';
import { TournamentStateService } from '../tournament-manage/tournament-state.service';

/**
 * Stripe payout settings for the organizer. Also handles the return from
 * Stripe onboarding (`?stripeReturn=1`) by re-checking the account status.
 */
@Component({
  selector: 'app-tournament-manage-payments',
  standalone: true,
  imports: [CommonModule, AlertComponent, StateMessageComponent, StatusBadgeComponent, TranslatePipe],
  templateUrl: './tournament-manage-payments.html',
})
export class TournamentManagePaymentsComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(TournamentsApiService);
  private readonly i18n = inject(I18nService);
  private readonly state = inject(TournamentStateService);

  readonly paymentsStatus = this.state.paymentsStatus;
  readonly paymentsStatusLoading = this.state.paymentsStatusLoading;

  readonly connecting = signal(false);
  readonly error = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);

  ngOnInit(): void {
    if (this.route.snapshot.queryParamMap.get('stripeReturn') === '1') {
      this.confirmStripeReturn();
    }
  }

  connect(): void {
    if (this.connecting()) {
      return;
    }

    this.connecting.set(true);
    this.error.set(null);

    this.api.connectStripe(this.state.tournamentId).subscribe({
      next: (result) => {
        window.location.href = result.url;
      },
      error: (err) => {
        this.connecting.set(false);
        this.error.set(apiErrorMessage(err, this.i18n.t('Could not start Stripe onboarding.')));
      },
    });
  }

  private confirmStripeReturn(): void {
    this.api.refreshStripeStatus(this.state.tournamentId).subscribe({
      next: (status) => {
        this.state.paymentsStatus.set(status);

        this.successMessage.set(
          status.payoutsEnabled
            ? this.i18n.t('Stripe account connected. You can now collect registration payments.')
            : this.i18n.t('Stripe onboarding is not finished yet. Connect again to continue.'),
        );
      },
      error: () => {
        this.error.set(this.i18n.t('Could not confirm Stripe connection status.'));
      },
    });
  }
}
