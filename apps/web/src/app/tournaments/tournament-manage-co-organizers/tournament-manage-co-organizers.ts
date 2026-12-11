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

/** Invite and remove co-organizers. Shown to the creator (or an admin) only. */
@Component({
  selector: 'app-tournament-manage-co-organizers',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, AlertComponent, StateMessageComponent, TranslatePipe],
  templateUrl: './tournament-manage-co-organizers.html',
})
export class TournamentManageCoOrganizersComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(TournamentsApiService);
  private readonly i18n = inject(I18nService);
  private readonly state = inject(TournamentStateService);

  readonly coOrganizers = this.state.coOrganizers;
  readonly trackById = trackById;

  readonly form = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
  });

  readonly adding = signal(false);
  readonly error = signal<string | null>(null);
  readonly removingId = signal<string | null>(null);

  add(): void {
    if (this.form.invalid || this.adding()) {
      this.form.markAllAsTouched();
      return;
    }

    runAction(
      this.api.addCoOrganizer(this.state.tournamentId, {
        email: this.form.getRawValue().email.trim(),
      }),
      {
        busy: this.adding,
        error: this.error,
        failMessage: this.i18n.t('Could not add this co-organizer.'),
        onSuccess: () => {
          this.form.reset({ email: '' });
          this.state.refreshCoOrganizers();
        },
      },
    );
  }

  remove(coOrganizerId: string): void {
    runAction(this.api.removeCoOrganizer(this.state.tournamentId, coOrganizerId), {
      busy: this.removingId,
      id: coOrganizerId,
      error: this.error,
      failMessage: this.i18n.t('Could not remove this co-organizer.'),
      onSuccess: () => this.state.refreshCoOrganizers(),
    });
  }
}
