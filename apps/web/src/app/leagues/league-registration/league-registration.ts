import { CommonModule } from '@angular/common';
import { Component, Input, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import {
  LeagueDiscountCodeDto,
  LeagueRegistrationDto,
  LeagueTeamRegistrationDto,
  LeagueWaiverOverviewDto,
} from '@hockeyspare/contracts';
import { I18nService } from '../../core/i18n/i18n.service';
import { LocalDatePipe, TranslatePipe } from '../../core/i18n/t.pipe';
import { LeaguesApiService } from '../../core/services/leagues-api.service';
import { AlertComponent } from '../../shared/ui/alert';
import { apiErrorMessage } from '../../shared/utils/api-error';
import { runAction } from '../../shared/utils/run-action';
import { trackById } from '../../shared/utils/track-by';
import {
  centsToDollars,
  dayToIso,
  dollarsToCents,
  formatMoney,
  isoToDay,
} from './registration-form';

/**
 * League managers set up team sign-up here: connect the league's own Stripe account, set the
 * season fee, deposit, instalment dates and waiver, and make discount codes. The sign-up form
 * for captains comes in the next piece. Only league managers see this.
 */
@Component({
  selector: 'app-league-registration',
  standalone: true,
  imports: [CommonModule, AlertComponent, TranslatePipe, LocalDatePipe],
  templateUrl: './league-registration.html',
})
export class LeagueRegistrationComponent implements OnInit {
  private readonly api = inject(LeaguesApiService);
  private readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);

  @Input({ required: true }) leagueId = '';

  readonly trackById = trackById;
  readonly trackByTeam = (_: number, t: { teamId: string }) => t.teamId;
  readonly trackByMember = (_: number, p: { memberId: string }) => p.memberId;
  readonly formatMoney = formatMoney;

  readonly view = signal<LeagueRegistrationDto | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly saved = signal(false);
  readonly saving = signal(false);
  readonly connecting = signal(false);
  readonly busyCodeId = signal<string | null>(null);
  readonly addingCode = signal(false);
  readonly signups = signal<LeagueTeamRegistrationDto[]>([]);
  readonly linkCopied = signal(false);
  readonly busyPaymentId = signal<string | null>(null);
  readonly busyRegistrationId = signal<string | null>(null);
  readonly cancelingId = signal<string | null>(null);
  readonly refundDeposit = signal(true);
  readonly signupNotice = signal<string | null>(null);
  readonly waivers = signal<LeagueWaiverOverviewDto | null>(null);
  readonly reminding = signal(false);
  readonly waiverNotice = signal<string | null>(null);

  get waiverLink(): string {
    return `${window.location.origin}/leagues/${this.leagueId}/player-waiver`;
  }

  remindPlayers(): void {
    this.waiverNotice.set(null);
    runAction(this.api.remindPlayers(this.leagueId), {
      busy: this.reminding,
      error: this.error,
      failMessage: this.i18n.t('Could not send the reminders.'),
      onSuccess: (r) =>
        this.waiverNotice.set(
          `${this.i18n.t('Reminded')} ${r.notified} ${this.i18n.t('players')}` +
            (r.noAccount ? `. ${r.noAccount} ${this.i18n.t('have no account yet and were not reached.')}` : '.'),
        ),
    });
  }

  label(kind: string): string {
    return kind === 'DEPOSIT'
      ? this.i18n.t('Deposit')
      : kind === 'INSTALMENT_1'
        ? this.i18n.t('Instalment 1')
        : this.i18n.t('Instalment 2');
  }

  /** The deposit has to be paid before an instalment can be marked paid. */
  canMarkPaid(r: LeagueTeamRegistrationDto, p: LeagueTeamRegistrationDto['payments'][number]): boolean {
    if (r.status === 'CANCELED' || p.status !== 'DUE') return false;
    return p.kind === 'DEPOSIT' || r.payments.every((x) => x.kind !== 'DEPOSIT' || x.status === 'PAID');
  }

  hasCardDeposit(r: LeagueTeamRegistrationDto): boolean {
    return r.payments.some((p) => p.kind === 'DEPOSIT' && p.status === 'PAID' && p.paidMethod === 'CARD');
  }

  markPaid(paymentId: string): void {
    this.signupNotice.set(null);
    runAction(this.api.markRegistrationPaid(paymentId), {
      busy: this.busyPaymentId,
      id: paymentId,
      error: this.error,
      failMessage: this.i18n.t('Could not mark the payment as paid.'),
      onSuccess: (updated) => this.replaceSignup(updated),
    });
  }

  startCancel(r: LeagueTeamRegistrationDto): void {
    this.refundDeposit.set(true);
    this.cancelingId.set(r.id);
  }

  confirmCancel(r: LeagueTeamRegistrationDto): void {
    this.signupNotice.set(null);
    runAction(this.api.cancelRegistration(r.id, this.refundDeposit()), {
      busy: this.busyRegistrationId,
      id: r.id,
      error: this.error,
      failMessage: this.i18n.t('Could not cancel the registration.'),
      onSuccess: (result) => {
        this.cancelingId.set(null);
        this.replaceSignup(result.registration);
        this.signupNotice.set(
          result.refunded
            ? this.i18n.t('Registration canceled and the deposit refunded.')
            : result.manualDepositPaid
              ? this.i18n.t('Registration canceled. The deposit was paid outside the app, so give it back yourself.')
              : this.i18n.t('Registration canceled.'),
        );
      },
    });
  }

  private replaceSignup(updated: LeagueTeamRegistrationDto): void {
    this.signups.update((rows) => rows.map((row) => (row.id === updated.id ? updated : row)));
  }

  // Settings form (dollars and days as typed).
  readonly isOpen = signal(false);
  readonly fee = signal('');
  readonly deposit = signal('');
  readonly instalment1 = signal('');
  readonly due1 = signal('');
  readonly due2 = signal('');
  readonly teamLimit = signal('');
  readonly waiver = signal('');

  // New code form.
  readonly codeText = signal('');
  readonly codeKind = signal<'PERCENT' | 'AMOUNT'>('PERCENT');
  readonly codeValue = signal('');
  readonly codeExpires = signal('');
  readonly codeMaxUses = signal('');

  get signupLink(): string {
    return `${window.location.origin}/leagues/${this.leagueId}/register`;
  }

  copyLink(): void {
    void navigator.clipboard?.writeText(this.signupLink).then(
      () => this.linkCopied.set(true),
      () => undefined,
    );
  }

  ngOnInit(): void {
    this.api.getWaiverOverview(this.leagueId).subscribe({
      next: (overview) => this.waivers.set(overview),
      error: () => undefined,
    });
    this.api.listRegistrations(this.leagueId).subscribe({
      next: (rows) => this.signups.set(rows),
      error: () => undefined, // the list is a bonus; settings still load
    });
    const returning = this.route.snapshot.queryParamMap.get('stripeReturn') === '1';
    const request$ = returning
      ? this.api.refreshLeagueStripe(this.leagueId)
      : this.api.getRegistration(this.leagueId);

    request$.subscribe({
      next: (view) => {
        this.apply(view);
        this.loading.set(false);
      },
      error: () => this.loading.set(false), // must not hide the rest of the league page
    });
  }

  /** Dollars and instalment amounts the way the form will save them, for the preview. */
  get preview(): { deposit: number; first: number; second: number } | null {
    const total = dollarsToCents(this.fee());
    const deposit = dollarsToCents(this.deposit()) ?? 0;
    if (total == null || total <= 0 || deposit > total) return null;
    const balance = total - deposit;
    const set = dollarsToCents(this.instalment1());
    const first = set != null && set <= balance ? set : Math.ceil(balance / 2);
    return { deposit, first, second: balance - first };
  }

  save(): void {
    if (this.saving()) return;

    this.saved.set(false);
    runAction(
      this.api.saveRegistration(this.leagueId, {
        isOpen: this.isOpen(),
        seasonFeeCents: dollarsToCents(this.fee()) ?? 0,
        depositCents: dollarsToCents(this.deposit()) ?? 0,
        instalment1Cents: dollarsToCents(this.instalment1()),
        instalment1DueAt: dayToIso(this.due1()),
        instalment2DueAt: dayToIso(this.due2()),
        waiverText: this.waiver().trim() || null,
        teamLimit: this.teamLimit().trim() ? Math.max(1, Math.round(+this.teamLimit())) : null,
      }),
      {
        busy: this.saving,
        error: this.error,
        failMessage: this.i18n.t('Could not save the sign-up settings.'),
        onSuccess: (view) => {
          this.apply(view);
          this.saved.set(true);
        },
      },
    );
  }

  connectStripe(): void {
    if (this.connecting()) return;

    this.connecting.set(true);
    this.error.set(null);
    this.api.connectLeagueStripe(this.leagueId).subscribe({
      next: (result) => {
        window.location.href = result.url;
      },
      error: (err) => {
        this.connecting.set(false);
        this.error.set(apiErrorMessage(err, this.i18n.t('Could not start Stripe onboarding.')));
      },
    });
  }

  get canAddCode(): boolean {
    const value = dollarsToCents(this.codeValue());
    return this.codeText().trim().length >= 3 && value != null && value > 0 && !this.addingCode();
  }

  addCode(): void {
    if (!this.canAddCode) return;

    const value = this.codeValue();
    const maxUses = this.codeMaxUses().trim();

    runAction(
      this.api.createDiscountCode(this.leagueId, {
        code: this.codeText().trim(),
        ...(this.codeKind() === 'PERCENT'
          ? { percentOff: Math.round(+value) }
          : { amountOffCents: dollarsToCents(value) }),
        expiresAt: dayToIso(this.codeExpires()),
        maxUses: maxUses ? Math.max(1, Math.round(+maxUses)) : null,
      }),
      {
        busy: this.addingCode,
        error: this.error,
        failMessage: this.i18n.t('Could not add the code.'),
        onSuccess: (view) => {
          this.view.set(view);
          this.codeText.set('');
          this.codeValue.set('');
          this.codeExpires.set('');
          this.codeMaxUses.set('');
        },
      },
    );
  }

  toggleCode(code: LeagueDiscountCodeDto): void {
    runAction(this.api.setDiscountCodeActive(this.leagueId, code.id, !code.active), {
      busy: this.busyCodeId,
      id: code.id,
      error: this.error,
      failMessage: this.i18n.t('Could not change the code.'),
      onSuccess: (view) => this.view.set(view),
    });
  }

  removeCode(code: LeagueDiscountCodeDto): void {
    if (!window.confirm(this.i18n.t('Delete this code?'))) return;

    runAction(this.api.deleteDiscountCode(this.leagueId, code.id), {
      busy: this.busyCodeId,
      id: code.id,
      error: this.error,
      failMessage: this.i18n.t('Could not delete the code.'),
      onSuccess: (view) => this.view.set(view),
    });
  }

  private apply(view: LeagueRegistrationDto): void {
    const s = view.settings;
    this.view.set(view);
    this.isOpen.set(s.isOpen);
    this.fee.set(centsToDollars(s.seasonFeeCents));
    this.deposit.set(centsToDollars(s.depositCents));
    this.instalment1.set(centsToDollars(s.instalment1Cents));
    this.due1.set(isoToDay(s.instalment1DueAt));
    this.due2.set(isoToDay(s.instalment2DueAt));
    this.teamLimit.set(s.teamLimit != null ? String(s.teamLimit) : '');
    this.waiver.set(s.waiverText ?? '');
  }
}
