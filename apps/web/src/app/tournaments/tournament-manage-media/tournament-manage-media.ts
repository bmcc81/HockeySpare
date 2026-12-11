import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Output, WritableSignal, inject, signal } from '@angular/core';
import { Observable, finalize } from 'rxjs';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { TournamentsApiService } from '../../core/services/tournaments-api.service';
import { AlertComponent } from '../../shared/ui/alert';
import { runAction } from '../../shared/utils/run-action';
import { trackById } from '../../shared/utils/track-by';
import { TournamentStateService } from '../tournament-manage/tournament-state.service';

/**
 * Logo, rulebook PDF and photo gallery. Logo and rulebook uploads return the
 * updated tournament, which goes straight into the shared state. Gallery
 * changes emit `changed` so the page reloads the tournament.
 */
@Component({
  selector: 'app-tournament-manage-media',
  standalone: true,
  imports: [CommonModule, AlertComponent, TranslatePipe],
  templateUrl: './tournament-manage-media.html',
})
export class TournamentManageMediaComponent {
  private readonly api = inject(TournamentsApiService);
  private readonly i18n = inject(I18nService);
  private readonly state = inject(TournamentStateService);

  @Output() changed = new EventEmitter<void>();

  readonly tournament = this.state.tournament;
  readonly fileStorageStatus = this.state.fileStorageStatus;
  readonly trackById = trackById;

  readonly uploadingLogo = signal(false);
  readonly logoError = signal<string | null>(null);
  readonly uploadingRulebook = signal(false);
  readonly rulebookError = signal<string | null>(null);

  readonly captionDraft = signal('');
  readonly uploadingMedia = signal(false);
  readonly mediaError = signal<string | null>(null);
  readonly deletingAssetId = signal<string | null>(null);

  uploadLogo(event: Event): void {
    this.upload(event, (file) => this.api.uploadLogo(this.state.tournamentId, file), {
      busy: this.uploadingLogo,
      error: this.logoError,
      failMessage: this.i18n.t('Could not upload this logo.'),
      onSuccess: (tournament) => this.state.tournament.set(tournament),
    });
  }

  uploadRulebook(event: Event): void {
    this.upload(event, (file) => this.api.uploadRulebook(this.state.tournamentId, file), {
      busy: this.uploadingRulebook,
      error: this.rulebookError,
      failMessage: this.i18n.t('Could not upload the rulebook.'),
      onSuccess: (tournament) => this.state.tournament.set(tournament),
    });
  }

  updateCaption(event: Event): void {
    this.captionDraft.set((event.target as HTMLInputElement).value);
  }

  uploadPhoto(event: Event): void {
    const caption = this.captionDraft().trim() || undefined;

    this.upload(event, (file) => this.api.addMediaAsset(this.state.tournamentId, file, caption), {
      busy: this.uploadingMedia,
      error: this.mediaError,
      failMessage: this.i18n.t('Could not upload this photo.'),
      onSuccess: () => {
        this.captionDraft.set('');
        this.changed.emit();
      },
    });
  }

  removeAsset(assetId: string): void {
    runAction(this.api.deleteMediaAsset(this.state.tournamentId, assetId), {
      busy: this.deletingAssetId,
      id: assetId,
      error: this.mediaError,
      failMessage: this.i18n.t('Could not remove this photo.'),
      onSuccess: () => this.changed.emit(),
    });
  }

  /** Takes the chosen file, runs the upload, and clears the file input either way so the same file can be picked again. */
  private upload<T>(
    event: Event,
    send: (file: File) => Observable<T>,
    options: {
      busy: WritableSignal<boolean>;
      error: WritableSignal<string | null>;
      failMessage: string;
      onSuccess: (result: T) => void;
    },
  ): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];

    if (!file) {
      return;
    }

    runAction(send(file).pipe(finalize(() => (input.value = ''))), options);
  }
}
