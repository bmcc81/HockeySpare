import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TournamentSponsor, TournamentSponsorTier } from '@hockeyspare/contracts';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { TournamentsApiService } from '../../core/services/tournaments-api.service';
import { AlertComponent } from '../../shared/ui/alert';
import { StateMessageComponent } from '../../shared/ui/state-message';
import { trackById } from '../../shared/utils/track-by';

/**
 * Owner panel for a tournament's sponsors: add, edit (name, logo, link, tier) and remove.
 *
 * Gets its data from the parent as inputs and never edits it directly: every
 * change goes to the API and then emits `changed` so the parent reloads.
 */
@Component({
  selector: 'app-tournament-manage-sponsors',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, TranslatePipe, AlertComponent, StateMessageComponent],
  templateUrl: './tournament-manage-sponsors.html',
})
export class TournamentManageSponsorsComponent {
  private readonly tournamentsApi = inject(TournamentsApiService);
  private readonly i18n = inject(I18nService);
  private readonly fb = inject(NonNullableFormBuilder);

  /** The tournament being managed. */
  @Input({ required: true }) tournamentId!: string;
  /** The tournament's current sponsors. */
  @Input({ required: true }) sponsors!: TournamentSponsor[];
  /** Emitted after a successful change, so the parent can reload the tournament. */
  @Output() changed = new EventEmitter<void>();

  readonly trackById = trackById;

  saving = signal(false);
  error = signal<string | null>(null);

  deletingId = signal<string | null>(null);
  editingId = signal<string | null>(null);

  form = this.fb.group({
    name: ['', Validators.required],
    logoUrl: [''],
    linkUrl: [''],
    tier: ['' as TournamentSponsorTier | ''],
  });

  openEdit(sponsor: TournamentSponsor): void {
    this.editingId.set(sponsor.id);
    this.error.set(null);
    this.form.reset({
      name: sponsor.name,
      logoUrl: sponsor.logoUrl ?? '',
      linkUrl: sponsor.linkUrl ?? '',
      tier: sponsor.tier ?? '',
    });
  }

  cancelEdit(): void {
    this.editingId.set(null);
    this.error.set(null);
    this.form.reset({ name: '', logoUrl: '', linkUrl: '', tier: '' });
  }

  save(): void {
    if (this.form.invalid || this.saving()) {
      this.form.markAllAsTouched();
      return;
    }

    const value = this.form.getRawValue();
    const editingId = this.editingId();

    this.saving.set(true);
    this.error.set(null);

    const payload = {
      name: value.name.trim(),
      logoUrl: value.logoUrl.trim() || null,
      linkUrl: value.linkUrl.trim() || null,
      tier: value.tier || null,
    };

    const request = editingId
      ? this.tournamentsApi.updateSponsor(this.tournamentId, editingId, payload)
      : this.tournamentsApi.addSponsor(this.tournamentId, payload);

    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.editingId.set(null);
        this.form.reset({ name: '', logoUrl: '', linkUrl: '', tier: '' });
        this.changed.emit();
      },
      error: (err) => {
        this.error.set(
          err?.error?.message ||
            (editingId
              ? this.i18n.t('Could not save this sponsor.')
              : this.i18n.t('Could not add this sponsor.')),
        );
        this.saving.set(false);
      },
    });
  }

  remove(sponsorId: string): void {
    this.deletingId.set(sponsorId);
    this.error.set(null);

    this.tournamentsApi.deleteSponsor(this.tournamentId, sponsorId).subscribe({
      next: () => {
        this.deletingId.set(null);
        this.changed.emit();
      },
      error: () => {
        this.error.set(this.i18n.t('Could not remove this sponsor.'));
        this.deletingId.set(null);
      },
    });
  }
}
