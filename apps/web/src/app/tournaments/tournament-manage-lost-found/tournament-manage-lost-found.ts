import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TournamentLostFoundItem } from '@hockeyspare/contracts';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { TournamentsApiService } from '../../core/services/tournaments-api.service';
import { AlertComponent } from '../../shared/ui/alert';
import { StateMessageComponent } from '../../shared/ui/state-message';
import { apiErrorMessage } from '../../shared/utils/api-error';
import { trackById } from '../../shared/utils/track-by';

/**
 * Owner panel for lost & found: log an item, mark it claimed or unclaimed, and remove it.
 *
 * Gets its data from the parent as inputs and never edits it directly: every
 * change goes to the API and then emits `changed` so the parent reloads.
 */
@Component({
  selector: 'app-tournament-manage-lost-found',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, TranslatePipe, AlertComponent, StateMessageComponent],
  templateUrl: './tournament-manage-lost-found.html',
})
export class TournamentManageLostFoundComponent {
  private readonly tournamentsApi = inject(TournamentsApiService);
  private readonly i18n = inject(I18nService);
  private readonly fb = inject(NonNullableFormBuilder);

  /** The tournament being managed. */
  @Input({ required: true }) tournamentId!: string;
  /** The tournament's current lost & found items. */
  @Input({ required: true }) items!: TournamentLostFoundItem[];
  /** Emitted after a successful change, so the parent can reload the tournament. */
  @Output() changed = new EventEmitter<void>();

  readonly trackById = trackById;

  saving = signal(false);
  error = signal<string | null>(null);

  updatingId = signal<string | null>(null);
  deletingId = signal<string | null>(null);

  form = this.fb.group({
    description: ['', Validators.required],
    imageUrl: [''],
    contactInfo: [''],
  });

  add(): void {
    if (this.form.invalid || this.saving()) {
      this.form.markAllAsTouched();
      return;
    }

    const value = this.form.getRawValue();

    this.saving.set(true);
    this.error.set(null);

    this.tournamentsApi
      .createLostFoundItem(this.tournamentId, {
        description: value.description.trim(),
        imageUrl: value.imageUrl.trim() || null,
        contactInfo: value.contactInfo.trim() || null,
      })
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.form.reset({
            description: '',
            imageUrl: '',
            contactInfo: '',
          });
          this.changed.emit();
        },
        error: (err) => {
          this.error.set(
            apiErrorMessage(err, this.i18n.t('Could not add this item.')),
          );
          this.saving.set(false);
        },
      });
  }

  toggleClaimed(item: TournamentLostFoundItem): void {
    this.updatingId.set(item.id);
    this.error.set(null);

    this.tournamentsApi
      .updateLostFoundItem(this.tournamentId, item.id, {
        status: item.status === 'CLAIMED' ? 'UNCLAIMED' : 'CLAIMED',
      })
      .subscribe({
        next: () => {
          this.updatingId.set(null);
          this.changed.emit();
        },
        error: (err) => {
          this.error.set(
            apiErrorMessage(err, this.i18n.t('Could not update this item.')),
          );
          this.updatingId.set(null);
        },
      });
  }

  remove(itemId: string): void {
    this.deletingId.set(itemId);
    this.error.set(null);

    this.tournamentsApi
      .deleteLostFoundItem(this.tournamentId, itemId)
      .subscribe({
        next: () => {
          this.deletingId.set(null);
          this.changed.emit();
        },
        error: (err) => {
          this.error.set(
            apiErrorMessage(err, this.i18n.t('Could not remove this item.')),
          );
          this.deletingId.set(null);
        },
      });
  }
}
