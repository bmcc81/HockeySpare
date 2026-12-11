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

/**
 * Owner panel for a tournament's venues (arenas): list, add, edit and remove.
 *
 * Gets its data from the parent as inputs and never edits it directly: every
 * change goes to the API and then emits `changed` so the parent reloads.
 */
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

  /** The tournament being managed. */
  @Input({ required: true }) tournamentId!: string;
  /** The tournament's current venues. */
  @Input({ required: true }) venues!: TournamentVenue[];
  /** Emitted after a successful change, so the parent can reload the tournament. */
  @Output() changed = new EventEmitter<void>();

  readonly trackById = trackById;

  showForm = signal(false);
  saving = signal(false);

  error = signal<string | null>(null);
  editingId = signal<string | null>(null);

  deletingId = signal<string | null>(null);

  form = this.fb.group({
    name: ['', Validators.required],
    address: [''],
    parkingInfo: [''],
    dressingRoomInfo: [''],
    concessionsInfo: [''],
  });

  openAdd(): void {
    this.showForm.set(true);
    this.editingId.set(null);
    this.error.set(null);
    this.form.reset({
      name: '',
      address: '',
      parkingInfo: '',
      dressingRoomInfo: '',
      concessionsInfo: '',
    });
  }

  openEdit(venue: TournamentVenue): void {
    this.showForm.set(true);
    this.editingId.set(venue.id);
    this.error.set(null);
    this.form.reset({
      name: venue.name,
      address: venue.address ?? '',
      parkingInfo: venue.parkingInfo ?? '',
      dressingRoomInfo: venue.dressingRoomInfo ?? '',
      concessionsInfo: venue.concessionsInfo ?? '',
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
      name: value.name.trim(),
      address: value.address.trim() || null,
      parkingInfo: value.parkingInfo.trim() || null,
      dressingRoomInfo: value.dressingRoomInfo.trim() || null,
      concessionsInfo: value.concessionsInfo.trim() || null,
    };

    this.saving.set(true);
    this.error.set(null);

    const request = editingId
      ? this.tournamentsApi.updateVenue(this.tournamentId, editingId, payload)
      : this.tournamentsApi.addVenue(this.tournamentId, payload);

    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.editingId.set(null);
        this.showForm.set(false);
        this.changed.emit();
      },
      error: (err) => {
        this.error.set(
          apiErrorMessage(err, this.i18n.t('Could not save this venue.')),
        );
        this.saving.set(false);
      },
    });
  }

  remove(venueId: string): void {
    this.deletingId.set(venueId);
    this.error.set(null);

    this.tournamentsApi.deleteVenue(this.tournamentId, venueId).subscribe({
      next: () => {
        this.deletingId.set(null);
        this.changed.emit();
      },
      error: () => {
        this.error.set(this.i18n.t('Could not remove this venue.'));
        this.deletingId.set(null);
      },
    });
  }
}
