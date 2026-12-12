import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  LeagueSignupOfferDto,
  LeagueSignupQuoteDto,
  LeagueTeamRegistrationDto,
} from '@hockeyspare/contracts';
import { I18nService } from '../../core/i18n/i18n.service';
import { LocalDatePipe, TranslatePipe } from '../../core/i18n/t.pipe';
import { LeaguesApiService } from '../../core/services/leagues-api.service';
import { AlertComponent } from '../../shared/ui/alert';
import { apiErrorMessage } from '../../shared/utils/api-error';
import { runAction } from '../../shared/utils/run-action';
import { trackById } from '../../shared/utils/track-by';
import { formatMoney } from '../league-registration/registration-form';

/**
 * A team captain signs the team up for a league here, then pays the deposit and the two
 * instalments (each one opens Stripe Checkout). The page is the link a league shares with captains.
 */
@Component({
  selector: 'app-league-signup',
  standalone: true,
  imports: [CommonModule, RouterLink, AlertComponent, TranslatePipe, LocalDatePipe],
  templateUrl: './league-signup.html',
})
export class LeagueSignupComponent implements OnInit {
  private readonly api = inject(LeaguesApiService);
  private readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);

  readonly trackById = trackById;
  readonly formatMoney = formatMoney;

  leagueId = '';
  readonly offer = signal<LeagueSignupOfferDto | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly submitting = signal(false);
  readonly checking = signal(false);
  readonly payingId = signal<string | null>(null);
  readonly quote = signal<LeagueSignupQuoteDto | null>(null);
  readonly codeError = signal<string | null>(null);

  readonly teamId = signal('');
  readonly contactName = signal('');
  readonly contactEmail = signal('');
  readonly contactPhone = signal('');
  readonly contactPosition = signal('');
  readonly emergencyName = signal('');
  readonly emergencyPhone = signal('');
  readonly code = signal('');
  readonly accepted = signal(false);

  ngOnInit(): void {
    this.leagueId = this.route.snapshot.paramMap.get('id') ?? '';
    const sessionId = this.route.snapshot.queryParamMap.get('paymentSessionId');

    this.api.getSignup(this.leagueId).subscribe({
      next: (offer) => {
        this.setOffer(offer);
        this.loading.set(false);
        if (sessionId) this.confirmPayment(sessionId);
      },
      error: (err) => {
        this.error.set(apiErrorMessage(err, this.i18n.t('Could not load this sign-up page.')));
        this.loading.set(false);
      },
    });
  }

  get canSubmit(): boolean {
    return (
      !!this.teamId() &&
      !!this.contactName().trim() &&
      this.contactEmail().includes('@') &&
      !!this.contactPhone().trim() &&
      !!this.emergencyName().trim() &&
      !!this.emergencyPhone().trim() &&
      this.accepted() &&
      !this.submitting()
    );
  }

  /** What the team would owe: the quote when a code is applied, else the league's standard terms. */
  get terms(): { totalCents: number; discountCents: number; plan: LeagueSignupQuoteDto['plan'] } | null {
    const o = this.offer();
    if (!o) return null;
    const q = this.quote();
    if (q) return q;
    return { totalCents: o.seasonFeeCents, discountCents: 0, plan: o.plan };
  }

  applyCode(): void {
    const text = this.code().trim();
    this.codeError.set(null);
    if (!text) {
      this.quote.set(null);
      return;
    }
    this.api.quoteSignup(this.leagueId, text).subscribe({
      next: (q) => this.quote.set(q),
      error: (err) => {
        this.quote.set(null);
        this.codeError.set(apiErrorMessage(err, this.i18n.t('That code is not valid.')));
      },
    });
  }

  submit(): void {
    if (!this.canSubmit) return;
    this.notice.set(null);
    runAction(
      this.api.createSignup(this.leagueId, {
        teamId: this.teamId(),
        contactName: this.contactName().trim(),
        contactEmail: this.contactEmail().trim(),
        contactPhone: this.contactPhone().trim(),
        contactPosition: this.contactPosition().trim() || undefined,
        emergencyName: this.emergencyName().trim(),
        emergencyPhone: this.emergencyPhone().trim(),
        waiverAccepted: this.accepted(),
        code: this.code().trim() || undefined,
      }),
      {
        busy: this.submitting,
        error: this.error,
        failMessage: this.i18n.t('Could not sign the team up.'),
        onSuccess: (registration) => {
          this.notice.set(this.i18n.t('Your team is signed up. Pay the deposit to hold your spot.'));
          this.reload(registration);
        },
      },
    );
  }

  pay(paymentId: string): void {
    runAction(this.api.payRegistration(paymentId), {
      busy: this.payingId,
      id: paymentId,
      error: this.error,
      failMessage: this.i18n.t('Could not open the payment page.'),
      onSuccess: ({ url }) => {
        window.location.href = url;
      },
    });
  }

  label(kind: string): string {
    return kind === 'DEPOSIT'
      ? this.i18n.t('Deposit')
      : kind === 'INSTALMENT_1'
        ? this.i18n.t('Instalment 1')
        : this.i18n.t('Instalment 2');
  }

  /** The deposit comes first; later payments wait for it. */
  canPay(registration: LeagueTeamRegistrationDto, paymentId: string): boolean {
    const payment = registration.payments.find((p) => p.id === paymentId);
    if (!payment || payment.status !== 'DUE' || registration.status === 'CANCELED') return false;
    if (payment.kind === 'DEPOSIT') return true;
    return registration.payments.every((p) => p.kind !== 'DEPOSIT' || p.status === 'PAID');
  }

  private confirmPayment(sessionId: string): void {
    this.checking.set(true);
    this.api.verifySignupPayment(sessionId).subscribe({
      next: (result) => {
        this.checking.set(false);
        this.notice.set(
          result.status === 'PAID'
            ? this.i18n.t('Payment received. Thank you!')
            : this.i18n.t('We have not received that payment yet. Refresh in a moment.'),
        );
        this.reload(result.registration);
      },
      error: (err) => {
        this.checking.set(false);
        this.error.set(apiErrorMessage(err, this.i18n.t('Could not confirm the payment.')));
      },
    });
  }

  private reload(_registration: LeagueTeamRegistrationDto): void {
    this.api.getSignup(this.leagueId).subscribe({
      next: (offer) => this.setOffer(offer),
      error: () => undefined,
    });
  }

  private setOffer(offer: LeagueSignupOfferDto): void {
    this.offer.set(offer);
    if (!this.teamId() && offer.teams.length === 1) this.teamId.set(offer.teams[0].id);
  }
}
