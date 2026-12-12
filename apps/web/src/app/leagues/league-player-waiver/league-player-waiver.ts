import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LeaguePlayerWaiverOfferDto } from '@hockeyspare/contracts';
import { I18nService } from '../../core/i18n/i18n.service';
import { LocalDatePipe, TranslatePipe } from '../../core/i18n/t.pipe';
import { LeaguesApiService } from '../../core/services/leagues-api.service';
import { AlertComponent } from '../../shared/ui/alert';
import { apiErrorMessage } from '../../shared/utils/api-error';
import { runAction } from '../../shared/utils/run-action';

/** A player confirms the league's waiver and gives an emergency contact. */
@Component({
  selector: 'app-league-player-waiver',
  standalone: true,
  imports: [CommonModule, RouterLink, AlertComponent, TranslatePipe, LocalDatePipe],
  templateUrl: './league-player-waiver.html',
})
export class LeaguePlayerWaiverComponent implements OnInit {
  private readonly api = inject(LeaguesApiService);
  private readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);

  leagueId = '';
  readonly offer = signal<LeaguePlayerWaiverOfferDto | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly saving = signal(false);
  readonly saved = signal(false);

  readonly emergencyName = signal('');
  readonly emergencyPhone = signal('');
  readonly accepted = signal(false);

  ngOnInit(): void {
    this.leagueId = this.route.snapshot.paramMap.get('id') ?? '';
    this.api.getPlayerWaiver(this.leagueId).subscribe({
      next: (offer) => {
        this.apply(offer);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(apiErrorMessage(err, this.i18n.t('Could not load this page.')));
        this.loading.set(false);
      },
    });
  }

  get canSave(): boolean {
    return this.accepted() && !!this.emergencyName().trim() && !!this.emergencyPhone().trim() && !this.saving();
  }

  save(): void {
    if (!this.canSave) return;
    this.saved.set(false);
    runAction(
      this.api.acceptPlayerWaiver(this.leagueId, {
        waiverAccepted: true,
        emergencyName: this.emergencyName().trim(),
        emergencyPhone: this.emergencyPhone().trim(),
      }),
      {
        busy: this.saving,
        error: this.error,
        failMessage: this.i18n.t('Could not save your waiver.'),
        onSuccess: (offer) => {
          this.apply(offer);
          this.saved.set(true);
        },
      },
    );
  }

  private apply(offer: LeaguePlayerWaiverOfferDto): void {
    this.offer.set(offer);
    if (offer.accepted) {
      this.emergencyName.set(offer.accepted.emergencyName);
      this.emergencyPhone.set(offer.accepted.emergencyPhone);
    }
  }
}
