import { CommonModule } from '@angular/common';
import { Component, effect, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Tournament } from '@hockeyspare/contracts';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { TournamentsApiService } from '../../core/services/tournaments-api.service';
import { AlertComponent } from '../../shared/ui/alert';
import { toDateInputValue, toDateTimeInputValue } from '../../shared/utils/date-input';
import { runAction } from '../../shared/utils/run-action';
import { TournamentStateService } from '../tournament-manage/tournament-state.service';

/**
 * Name, dates, registration settings, rules and public contact info.
 * The form refills whenever the page reloads the tournament (`state.loaded`),
 * and saving puts the updated tournament into the shared state.
 */
@Component({
  selector: 'app-tournament-manage-details',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, AlertComponent, TranslatePipe],
  templateUrl: './tournament-manage-details.html',
})
export class TournamentManageDetailsComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(TournamentsApiService);
  private readonly i18n = inject(I18nService);
  private readonly state = inject(TournamentStateService);

  readonly isOwner = this.state.isOwner;

  readonly form = this.fb.group({
    name: ['', Validators.required],
    description: [''],
    rules: [''],
    startDate: [''],
    endDate: [''],
    registrationMode: ['OPEN' as 'OPEN' | 'WAITLIST' | 'CLOSED'],
    registrationDeadline: [''],
    registrationFeeDollars: [0, [Validators.min(0)]],
    contactName: [''],
    contactEmail: ['', [Validators.email]],
    contactPhone: [''],
  });

  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly success = signal<string | null>(null);
  /** Flips the button label from "Save" to "Update" after the first save. */
  readonly hasSaved = signal(false);

  constructor() {
    effect(() => {
      const tournament = this.state.loaded();

      if (tournament) {
        this.fill(tournament);
      }
    });
  }

  save(): void {
    if (this.form.invalid || this.saving()) {
      this.form.markAllAsTouched();
      return;
    }

    const value = this.form.getRawValue();

    this.success.set(null);

    runAction(
      this.api.update(this.state.tournamentId, {
        name: value.name.trim(),
        description: value.description.trim() || null,
        rules: value.rules.trim() || null,
        startDate: value.startDate || null,
        endDate: value.endDate || null,
        registrationMode: value.registrationMode,
        registrationDeadline: value.registrationDeadline
          ? new Date(value.registrationDeadline).toISOString()
          : null,
        registrationFeeCents: value.registrationFeeDollars
          ? Math.round(Number(value.registrationFeeDollars) * 100)
          : null,
        contactName: value.contactName.trim() || null,
        contactEmail: value.contactEmail.trim() || null,
        contactPhone: value.contactPhone.trim() || null,
      }),
      {
        busy: this.saving,
        error: this.error,
        failMessage: this.i18n.t('Could not save tournament details.'),
        onSuccess: (tournament) => {
          this.state.tournament.set(tournament);
          this.success.set(this.i18n.t('Saved.'));
          this.hasSaved.set(true);
        },
      },
    );
  }

  private fill(tournament: Tournament): void {
    this.form.patchValue({
      name: tournament.name,
      description: tournament.description ?? '',
      rules: tournament.rules ?? '',
      startDate: toDateInputValue(tournament.startDate),
      endDate: toDateInputValue(tournament.endDate),
      registrationMode: tournament.registrationMode,
      registrationDeadline: toDateTimeInputValue(tournament.registrationDeadline),
      registrationFeeDollars: tournament.registrationFeeCents
        ? tournament.registrationFeeCents / 100
        : 0,
      contactName: tournament.contactName ?? '',
      contactEmail: tournament.contactEmail ?? '',
      contactPhone: tournament.contactPhone ?? '',
    });
  }
}
