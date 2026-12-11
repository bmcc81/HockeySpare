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

  @Input({ required: true }) tournamentId!: string;
  @Input({ required: true }) sponsors!: TournamentSponsor[];
  @Output() changed = new EventEmitter<void>();

  readonly trackById = trackById;

  savingSponsor = signal(false);
  sponsorError = signal<string | null>(null);

  deletingSponsorId = signal<string | null>(null);
  editingSponsorId = signal<string | null>(null);

  sponsorForm = this.fb.group({
    name: ['', Validators.required],
    logoUrl: [''],
    linkUrl: [''],
    tier: ['' as TournamentSponsorTier | ''],
  });

  openEditSponsor(sponsor: TournamentSponsor): void {
    this.editingSponsorId.set(sponsor.id);
    this.sponsorError.set(null);
    this.sponsorForm.reset({
      name: sponsor.name,
      logoUrl: sponsor.logoUrl ?? '',
      linkUrl: sponsor.linkUrl ?? '',
      tier: sponsor.tier ?? '',
    });
  }

  cancelSponsorEdit(): void {
    this.editingSponsorId.set(null);
    this.sponsorError.set(null);
    this.sponsorForm.reset({ name: '', logoUrl: '', linkUrl: '', tier: '' });
  }

  addSponsor(): void {
    if (this.sponsorForm.invalid || this.savingSponsor()) {
      this.sponsorForm.markAllAsTouched();
      return;
    }

    const value = this.sponsorForm.getRawValue();
    const editingId = this.editingSponsorId();

    this.savingSponsor.set(true);
    this.sponsorError.set(null);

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
        this.savingSponsor.set(false);
        this.editingSponsorId.set(null);
        this.sponsorForm.reset({ name: '', logoUrl: '', linkUrl: '', tier: '' });
        this.changed.emit();
      },
      error: (err) => {
        this.sponsorError.set(
          err?.error?.message ||
            (editingId
              ? this.i18n.t('Could not save this sponsor.')
              : this.i18n.t('Could not add this sponsor.')),
        );
        this.savingSponsor.set(false);
      },
    });
  }

  deleteSponsor(sponsorId: string): void {
    this.deletingSponsorId.set(sponsorId);
    this.sponsorError.set(null);

    this.tournamentsApi.deleteSponsor(this.tournamentId, sponsorId).subscribe({
      next: () => {
        this.deletingSponsorId.set(null);
        this.changed.emit();
      },
      error: () => {
        this.sponsorError.set(this.i18n.t('Could not remove this sponsor.'));
        this.deletingSponsorId.set(null);
      },
    });
  }
}
