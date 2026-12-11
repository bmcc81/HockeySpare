import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TournamentInfoListing, TournamentInfoListingCategory } from '@hockeyspare/contracts';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { TournamentsApiService } from '../../core/services/tournaments-api.service';
import { AlertComponent } from '../../shared/ui/alert';
import { StatusBadgeComponent } from '../../shared/ui/status-badge';
import { apiErrorMessage } from '../../shared/utils/api-error';
import { trackById } from '../../shared/utils/track-by';

/**
 * Owner panel for the hotels, merchandise and vendor listings shown to visitors: add, edit and remove.
 *
 * Gets its data from the parent as inputs and never edits it directly: every
 * change goes to the API and then emits `changed` so the parent reloads.
 */
@Component({
  selector: 'app-tournament-manage-info-listings',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, TranslatePipe, AlertComponent, StatusBadgeComponent],
  templateUrl: './tournament-manage-info-listings.html',
})
export class TournamentManageInfoListingsComponent {
  private readonly tournamentsApi = inject(TournamentsApiService);
  private readonly i18n = inject(I18nService);
  private readonly fb = inject(NonNullableFormBuilder);

  /** The tournament being managed. */
  @Input({ required: true }) tournamentId!: string;
  /** The tournament's current info listings. */
  @Input({ required: true }) listings!: TournamentInfoListing[];
  /** Emitted after a successful change, so the parent can reload the tournament. */
  @Output() changed = new EventEmitter<void>();

  readonly trackById = trackById;

  showForm = signal(false);
  saving = signal(false);

  error = signal<string | null>(null);
  editingId = signal<string | null>(null);

  deletingId = signal<string | null>(null);

  form = this.fb.group({
    category: ['HOTEL' as TournamentInfoListingCategory, Validators.required],
    title: ['', Validators.required],
    description: [''],
    url: [''],
    imageUrl: [''],
  });

  openAdd(): void {
    this.showForm.set(true);
    this.editingId.set(null);
    this.error.set(null);
    this.form.reset({
      category: 'HOTEL',
      title: '',
      description: '',
      url: '',
      imageUrl: '',
    });
  }

  openEdit(listing: TournamentInfoListing): void {
    this.showForm.set(true);
    this.editingId.set(listing.id);
    this.error.set(null);
    this.form.reset({
      category: listing.category,
      title: listing.title,
      description: listing.description ?? '',
      url: listing.url ?? '',
      imageUrl: listing.imageUrl ?? '',
    });
  }

  cancelEdit(): void {
    this.showForm.set(false);
    this.editingId.set(null);
    this.error.set(null);
  }

  save(): void {
    if (this.form.invalid || this.saving()) {
      this.form.markAllAsTouched();
      return;
    }

    const value = this.form.getRawValue();
    const editingId = this.editingId();

    const payload = {
      category: value.category,
      title: value.title.trim(),
      description: value.description.trim() || null,
      url: value.url.trim() || null,
      imageUrl: value.imageUrl.trim() || null,
    };

    this.saving.set(true);
    this.error.set(null);

    const request = editingId
      ? this.tournamentsApi.updateInfoListing(
          this.tournamentId,
          editingId,
          payload,
        )
      : this.tournamentsApi.createInfoListing(this.tournamentId, payload);

    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.showForm.set(false);
        this.editingId.set(null);
        this.changed.emit();
      },
      error: (err) => {
        this.error.set(
          apiErrorMessage(err, this.i18n.t('Could not save this listing.')),
        );
        this.saving.set(false);
      },
    });
  }

  remove(listingId: string): void {
    this.deletingId.set(listingId);
    this.error.set(null);

    this.tournamentsApi
      .deleteInfoListing(this.tournamentId, listingId)
      .subscribe({
        next: () => {
          this.deletingId.set(null);
          this.changed.emit();
        },
        error: (err) => {
          this.error.set(
            apiErrorMessage(err, this.i18n.t('Could not remove this listing.')),
          );
          this.deletingId.set(null);
        },
      });
  }

  // --- Lost & found ---
}
