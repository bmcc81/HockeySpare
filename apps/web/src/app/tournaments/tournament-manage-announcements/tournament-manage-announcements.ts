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

  @Input({ required: true }) tournamentId!: string;
  @Input({ required: true }) announcements!: TournamentAnnouncement[];
  @Output() changed = new EventEmitter<void>();

  readonly trackById = trackById;

  savingAnnouncement = signal(false);
  announcementError = signal<string | null>(null);

  deletingAnnouncementId = signal<string | null>(null);

  announcementForm = this.fb.group({
    body: ['', Validators.required],
    type: ['GENERAL' as 'GENERAL' | 'WEATHER'],
  });

  addAnnouncement(): void {
    if (this.announcementForm.invalid || this.savingAnnouncement()) {
      this.announcementForm.markAllAsTouched();
      return;
    }

    const value = this.announcementForm.getRawValue();

    this.savingAnnouncement.set(true);
    this.announcementError.set(null);

    this.tournamentsApi
      .addAnnouncement(this.tournamentId, {
        body: value.body.trim(),
        type: value.type,
      })
      .subscribe({
        next: () => {
          this.savingAnnouncement.set(false);
          this.announcementForm.reset({ body: '', type: 'GENERAL' });
          this.changed.emit();
        },
        error: (err) => {
          this.announcementError.set(
            apiErrorMessage(err, this.i18n.t('Could not post this announcement.')),
          );
          this.savingAnnouncement.set(false);
        },
      });
  }

  deleteAnnouncement(announcementId: string): void {
    this.deletingAnnouncementId.set(announcementId);
    this.announcementError.set(null);

    this.tournamentsApi
      .deleteAnnouncement(this.tournamentId, announcementId)
      .subscribe({
        next: () => {
          this.deletingAnnouncementId.set(null);
          this.changed.emit();
        },
        error: () => {
          this.announcementError.set(this.i18n.t('Could not remove this announcement.'));
          this.deletingAnnouncementId.set(null);
        },
      });
  }
}
