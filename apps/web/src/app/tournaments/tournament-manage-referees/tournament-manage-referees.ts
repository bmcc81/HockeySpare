import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { TournamentsApiService } from '../../core/services/tournaments-api.service';
import { AlertComponent } from '../../shared/ui/alert';
import { StateMessageComponent } from '../../shared/ui/state-message';
import { runAction } from '../../shared/utils/run-action';
import { trackById } from '../../shared/utils/track-by';
import { TournamentStateService } from '../tournament-manage/tournament-state.service';

/** Organizer's referee roster: add and remove referees. Reads the list from the shared tournament state. */
@Component({
  selector: 'app-tournament-manage-referees',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, AlertComponent, StateMessageComponent, TranslatePipe],
  templateUrl: './tournament-manage-referees.html',
})
export class TournamentManageRefereesComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(TournamentsApiService);
  private readonly i18n = inject(I18nService);
  private readonly state = inject(TournamentStateService);

  readonly referees = this.state.referees;
  readonly trackById = trackById;

  readonly form = this.fb.group({
    name: ['', Validators.required],
    email: [''],
    phone: [''],
  });

  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly deletingId = signal<string | null>(null);

  add(): void {
    if (this.form.invalid || this.saving()) {
      this.form.markAllAsTouched();
      return;
    }

    const value = this.form.getRawValue();

    runAction(
      this.api.createReferee(this.state.tournamentId, {
        name: value.name.trim(),
        email: value.email.trim() || null,
        phone: value.phone.trim() || null,
      }),
      {
        busy: this.saving,
        error: this.error,
        failMessage: this.i18n.t('Could not add this referee.'),
        onSuccess: () => {
          this.form.reset({ name: '', email: '', phone: '' });
          this.state.refreshReferees();
        },
      },
    );
  }

  remove(refereeId: string): void {
    runAction(this.api.deleteReferee(this.state.tournamentId, refereeId), {
      busy: this.deletingId,
      id: refereeId,
      error: this.error,
      failMessage: this.i18n.t('Could not remove this referee.'),
      onSuccess: () => this.state.refreshReferees(),
    });
  }
}
