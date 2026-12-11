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

  @Input({ required: true }) tournamentId!: string;
  @Input({ required: true }) items!: TournamentLostFoundItem[];
  @Output() changed = new EventEmitter<void>();

  readonly trackById = trackById;

  savingLostFoundItem = signal(false);
  lostFoundError = signal<string | null>(null);

  updatingLostFoundItemId = signal<string | null>(null);
  deletingLostFoundItemId = signal<string | null>(null);

  lostFoundForm = this.fb.group({
    description: ['', Validators.required],
    imageUrl: [''],
    contactInfo: [''],
  });

  addLostFoundItem(): void {
    if (this.lostFoundForm.invalid || this.savingLostFoundItem()) {
      this.lostFoundForm.markAllAsTouched();
      return;
    }

    const value = this.lostFoundForm.getRawValue();

    this.savingLostFoundItem.set(true);
    this.lostFoundError.set(null);

    this.tournamentsApi
      .createLostFoundItem(this.tournamentId, {
        description: value.description.trim(),
        imageUrl: value.imageUrl.trim() || null,
        contactInfo: value.contactInfo.trim() || null,
      })
      .subscribe({
        next: () => {
          this.savingLostFoundItem.set(false);
          this.lostFoundForm.reset({
            description: '',
            imageUrl: '',
            contactInfo: '',
          });
          this.changed.emit();
        },
        error: (err) => {
          this.lostFoundError.set(
            apiErrorMessage(err, this.i18n.t('Could not add this item.')),
          );
          this.savingLostFoundItem.set(false);
        },
      });
  }

  toggleLostFoundClaimed(item: TournamentLostFoundItem): void {
    this.updatingLostFoundItemId.set(item.id);
    this.lostFoundError.set(null);

    this.tournamentsApi
      .updateLostFoundItem(this.tournamentId, item.id, {
        status: item.status === 'CLAIMED' ? 'UNCLAIMED' : 'CLAIMED',
      })
      .subscribe({
        next: () => {
          this.updatingLostFoundItemId.set(null);
          this.changed.emit();
        },
        error: (err) => {
          this.lostFoundError.set(
            apiErrorMessage(err, this.i18n.t('Could not update this item.')),
          );
          this.updatingLostFoundItemId.set(null);
        },
      });
  }

  deleteLostFoundItem(itemId: string): void {
    this.deletingLostFoundItemId.set(itemId);
    this.lostFoundError.set(null);

    this.tournamentsApi
      .deleteLostFoundItem(this.tournamentId, itemId)
      .subscribe({
        next: () => {
          this.deletingLostFoundItemId.set(null);
          this.changed.emit();
        },
        error: (err) => {
          this.lostFoundError.set(
            apiErrorMessage(err, this.i18n.t('Could not remove this item.')),
          );
          this.deletingLostFoundItemId.set(null);
        },
      });
  }
}
