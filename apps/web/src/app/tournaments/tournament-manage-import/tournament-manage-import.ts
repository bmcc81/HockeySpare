import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Component, EventEmitter, Output, inject, signal } from '@angular/core';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { TournamentsApiService } from '../../core/services/tournaments-api.service';
import { AlertComponent } from '../../shared/ui/alert';
import { downloadBlob } from '../../shared/utils/download';
import { runAction } from '../../shared/utils/run-action';
import { TournamentStateService } from '../tournament-manage/tournament-state.service';
import { ImportReport, hasChanges } from './import-report';

/**
 * Fill in a spreadsheet, preview what it would do, then import it.
 *
 * Choosing a file runs a preview that writes nothing. The Import button only
 * appears when the preview has no errors, and sends the same file again for
 * real. Times in the sheet are read in this browser's time zone.
 */
@Component({
  selector: 'app-tournament-manage-import',
  standalone: true,
  imports: [CommonModule, RouterLink, AlertComponent, TranslatePipe],
  templateUrl: './tournament-manage-import.html',
})
export class TournamentManageImportComponent {
  private readonly api = inject(TournamentsApiService);
  private readonly i18n = inject(I18nService);
  private readonly state = inject(TournamentStateService);

  /** The tournament changed: the page reloads it. */
  @Output() changed = new EventEmitter<void>();

  readonly timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  readonly hasChanges = hasChanges;

  readonly file = signal<File | null>(null);
  readonly report = signal<ImportReport | null>(null);
  readonly previewing = signal(false);
  readonly importing = signal(false);
  readonly downloading = signal(false);
  readonly error = signal<string | null>(null);
  readonly imported = signal<ImportReport | null>(null);

  downloadTemplate(): void {
    runAction(this.api.downloadImportTemplate(this.state.tournamentId), {
      busy: this.downloading,
      error: this.error,
      failMessage: this.i18n.t('Could not download the template.'),
      onSuccess: (blob) => downloadBlob('hockeyspare-tournament-template.xlsx', blob),
    });
  }

  fileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;

    this.imported.set(null);
    this.report.set(null);
    this.file.set(file);

    if (!file) {
      return;
    }

    runAction(this.api.importSpreadsheet(this.state.tournamentId, file, true, this.timeZone, this.i18n.lang()), {
      busy: this.previewing,
      error: this.error,
      failMessage: this.i18n.t('Could not read this file.'),
      onSuccess: (report) => this.report.set(report),
    });
  }

  runImport(): void {
    const file = this.file();

    if (!file || this.importing()) {
      return;
    }

    runAction(this.api.importSpreadsheet(this.state.tournamentId, file, false, this.timeZone, this.i18n.lang()), {
      busy: this.importing,
      error: this.error,
      failMessage: this.i18n.t('Could not import this file.'),
      onSuccess: (report) => {
        this.imported.set(report);
        this.report.set(null);
        this.file.set(null);
        this.changed.emit();
      },
    });
  }

  cancel(): void {
    this.file.set(null);
    this.report.set(null);
    this.error.set(null);
  }
}
