import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TournamentAnnouncement } from '@hockeyspare/contracts';
import { I18nService } from '../../core/i18n/i18n.service';
import { LocalDatePipe, TranslatePipe } from '../../core/i18n/t.pipe';
import { TournamentsApiService } from '../../core/services/tournaments-api.service';
import { AlertComponent } from '../../shared/ui/alert';
import { StateMessageComponent } from '../../shared/ui/state-message';
import { StatusBadgeComponent } from '../../shared/ui/status-badge';
import { apiErrorMessage } from '../../shared/utils/api-error';
import { trackById } from '../../shared/utils/track-by';

/**
 * Owner panel for posting and removing tournament announcements (general or weather alerts).
 *
 * Gets its data from the parent as inputs and never edits it directly: every
 * change goes to the API and then emits `changed` so the parent reloads.
 */
@Component({
  selector: 'app-tournament-manage-announcements',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, TranslatePipe, LocalDatePipe, AlertComponent, StateMessageComponent, StatusBadgeComponent],
  templateUrl: './tournament-manage-announcements.html',
})
export class TournamentManageAnnouncementsComponent {
  private readonly tournamentsApi = inject(TournamentsApiService);
  private readonly i18n = inject(I18nService);
  private readonly fb = inject(NonNullableFormBuilder);

  /** The tournament being managed. */
  @Input({ required: true }) tournamentId!: string;
  /** The tournament's current announcements. */
  @Input({ required: true }) announcements!: TournamentAnnouncement[];
  /** Emitted after a successful change, so the parent can reload the tournament. */
  @Output() changed = new EventEmitter<void>();

  readonly trackById = trackById;

  saving = signal(false);
  error = signal<string | null>(null);

  deletingId = signal<string | null>(null);

  form = this.fb.group({
    body: ['', Validators.required],
    type: ['GENERAL' as 'GENERAL' | 'WEATHER'],
  });

  post(): void {
    if (this.form.invalid || this.saving()) {
      this.form.markAllAsTouched();
      return;
    }

    const value = this.form.getRawValue();

    this.saving.set(true);
    this.error.set(null);

    this.tournamentsApi
      .addAnnouncement(this.tournamentId, {
        body: value.body.trim(),
        type: value.type,
      })
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.form.reset({ body: '', type: 'GENERAL' });
          this.changed.emit();
        },
        error: (err) => {
          this.error.set(
            apiErrorMessage(err, this.i18n.t('Could not post this announcement.')),
          );
          this.saving.set(false);
        },
      });
  }

  remove(announcementId: string): void {
    this.deletingId.set(announcementId);
    this.error.set(null);

    this.tournamentsApi
      .deleteAnnouncement(this.tournamentId, announcementId)
      .subscribe({
        next: () => {
          this.deletingId.set(null);
          this.changed.emit();
        },
        error: () => {
          this.error.set(this.i18n.t('Could not remove this announcement.'));
          this.deletingId.set(null);
        },
      });
  }
}
