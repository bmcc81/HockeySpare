import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TournamentVenue } from '@hockeyspare/contracts';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { TournamentsApiService } from '../../core/services/tournaments-api.service';
import { AlertComponent } from '../../shared/ui/alert';
import { apiErrorMessage } from '../../shared/utils/api-error';
import { trackById } from '../../shared/utils/track-by';

@Component({
  selector: 'app-tournament-manage-venues',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, TranslatePipe, AlertComponent],
  templateUrl: './tournament-manage-venues.html',
})
export class TournamentManageVenuesComponent {
  private readonly tournamentsApi = inject(TournamentsApiService);
  private readonly i18n = inject(I18nService);
  private readonly fb = inject(NonNullableFormBuilder);

  @Input({ required: true }) tournamentId!: string;
  @Input({ required: true }) venues!: TournamentVenue[];
  @Output() changed = new EventEmitter<void>();

  readonly trackById = trackById;

  showVenueForm = signal(false);
  savingVenue = signal(false);

  venueError = signal<string | null>(null);
  editingVenueId = signal<string | null>(null);

  deletingVenueId = signal<string | null>(null);

  venueForm = this.fb.group({
    name: ['', Validators.required],
    address: [''],
    parkingInfo: [''],
    dressingRoomInfo: [''],
    concessionsInfo: [''],
  });

  openAddVenue(): void {
    this.showVenueForm.set(true);
    this.editingVenueId.set(null);
    this.venueError.set(null);
    this.venueForm.reset({
      name: '',
      address: '',
      parkingInfo: '',
      dressingRoomInfo: '',
      concessionsInfo: '',
    });
  }

  openEditVenue(venue: TournamentVenue): void {
    this.showVenueForm.set(true);
    this.editingVenueId.set(venue.id);
    this.venueError.set(null);
    this.venueForm.reset({
      name: venue.name,
      address: venue.address ?? '',
      parkingInfo: venue.parkingInfo ?? '',
      dressingRoomInfo: venue.dressingRoomInfo ?? '',
      concessionsInfo: venue.concessionsInfo ?? '',
    });
  }

  cancelVenueEdit(): void {
    this.showVenueForm.set(false);
    this.editingVenueId.set(null);
    this.venueError.set(null);
  }

  saveVenue(): void {
    if (this.venueForm.invalid || this.savingVenue()) {
      this.venueForm.markAllAsTouched();
      return;
    }

    const value = this.venueForm.getRawValue();
    const editingId = this.editingVenueId();

    const payload = {
      name: value.name.trim(),
      address: value.address.trim() || null,
      parkingInfo: value.parkingInfo.trim() || null,
      dressingRoomInfo: value.dressingRoomInfo.trim() || null,
      concessionsInfo: value.concessionsInfo.trim() || null,
    };

    this.savingVenue.set(true);
    this.venueError.set(null);

    const request = editingId
      ? this.tournamentsApi.updateVenue(this.tournamentId, editingId, payload)
      : this.tournamentsApi.addVenue(this.tournamentId, payload);

    request.subscribe({
      next: () => {
        this.savingVenue.set(false);
        this.editingVenueId.set(null);
        this.showVenueForm.set(false);
        this.changed.emit();
      },
      error: (err) => {
        this.venueError.set(
          apiErrorMessage(err, this.i18n.t('Could not save this venue.')),
        );
        this.savingVenue.set(false);
      },
    });
  }

  deleteVenue(venueId: string): void {
    this.deletingVenueId.set(venueId);
    this.venueError.set(null);

    this.tournamentsApi.deleteVenue(this.tournamentId, venueId).subscribe({
      next: () => {
        this.deletingVenueId.set(null);
        this.changed.emit();
      },
      error: () => {
        this.venueError.set(this.i18n.t('Could not remove this venue.'));
        this.deletingVenueId.set(null);
      },
    });
  }
}
