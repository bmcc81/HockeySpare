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

  @Input({ required: true }) tournamentId!: string;
  @Input({ required: true }) listings!: TournamentInfoListing[];
  @Output() changed = new EventEmitter<void>();

  readonly trackById = trackById;

  showInfoListingForm = signal(false);
  savingInfoListing = signal(false);

  infoListingError = signal<string | null>(null);
  editingInfoListingId = signal<string | null>(null);

  deletingInfoListingId = signal<string | null>(null);

  infoListingForm = this.fb.group({
    category: ['HOTEL' as TournamentInfoListingCategory, Validators.required],
    title: ['', Validators.required],
    description: [''],
    url: [''],
    imageUrl: [''],
  });

  openAddInfoListing(): void {
    this.showInfoListingForm.set(true);
    this.editingInfoListingId.set(null);
    this.infoListingError.set(null);
    this.infoListingForm.reset({
      category: 'HOTEL',
      title: '',
      description: '',
      url: '',
      imageUrl: '',
    });
  }

  openEditInfoListing(listing: TournamentInfoListing): void {
    this.showInfoListingForm.set(true);
    this.editingInfoListingId.set(listing.id);
    this.infoListingError.set(null);
    this.infoListingForm.reset({
      category: listing.category,
      title: listing.title,
      description: listing.description ?? '',
      url: listing.url ?? '',
      imageUrl: listing.imageUrl ?? '',
    });
  }

  cancelInfoListingEdit(): void {
    this.showInfoListingForm.set(false);
    this.editingInfoListingId.set(null);
    this.infoListingError.set(null);
  }

  saveInfoListing(): void {
    if (this.infoListingForm.invalid || this.savingInfoListing()) {
      this.infoListingForm.markAllAsTouched();
      return;
    }

    const value = this.infoListingForm.getRawValue();
    const editingId = this.editingInfoListingId();

    const payload = {
      category: value.category,
      title: value.title.trim(),
      description: value.description.trim() || null,
      url: value.url.trim() || null,
      imageUrl: value.imageUrl.trim() || null,
    };

    this.savingInfoListing.set(true);
    this.infoListingError.set(null);

    const request = editingId
      ? this.tournamentsApi.updateInfoListing(
          this.tournamentId,
          editingId,
          payload,
        )
      : this.tournamentsApi.createInfoListing(this.tournamentId, payload);

    request.subscribe({
      next: () => {
        this.savingInfoListing.set(false);
        this.showInfoListingForm.set(false);
        this.editingInfoListingId.set(null);
        this.changed.emit();
      },
      error: (err) => {
        this.infoListingError.set(
          apiErrorMessage(err, this.i18n.t('Could not save this listing.')),
        );
        this.savingInfoListing.set(false);
      },
    });
  }

  deleteInfoListing(listingId: string): void {
    this.deletingInfoListingId.set(listingId);
    this.infoListingError.set(null);

    this.tournamentsApi
      .deleteInfoListing(this.tournamentId, listingId)
      .subscribe({
        next: () => {
          this.deletingInfoListingId.set(null);
          this.changed.emit();
        },
        error: (err) => {
          this.infoListingError.set(
            apiErrorMessage(err, this.i18n.t('Could not remove this listing.')),
          );
          this.deletingInfoListingId.set(null);
        },
      });
  }

  // --- Lost & found ---
}
