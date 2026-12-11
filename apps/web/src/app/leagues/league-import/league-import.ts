import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Component, EventEmitter, Input, Output, inject, signal } from '@angular/core';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { LeaguesApiService } from '../../core/services/leagues-api.service';
import { AlertComponent } from '../../shared/ui/alert';
import { downloadBlob } from '../../shared/utils/download';
import { runAction } from '../../shared/utils/run-action';
import { LEAGUE_IMPORT_ROWS, LeagueImportReport, hasChanges } from './league-import-report';

/**
 * Fill in a spreadsheet, preview what it would do, then import it into this
 * league. Choosing a file runs a preview that writes nothing; the Import
 * button only appears when the preview has no errors, and sends the same file
 * again for real. Invite emails are only sent when the box is ticked, and it
 * starts unticked. Times in the sheet are read in this browser's time zone.
 */
@Component({
  selector: 'app-league-import',
  standalone: true,
  imports: [CommonModule, RouterLink, AlertComponent, TranslatePipe],
  templateUrl: './league-import.html',
})
export class LeagueImportComponent {
  private readonly api = inject(LeaguesApiService);
  private readonly i18n = inject(I18nService);

  @Input({ required: true }) leagueId = '';

  /** The league changed: the page reloads it. */
  @Output() changed = new EventEmitter<void>();

  readonly timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  readonly rows = LEAGUE_IMPORT_ROWS;
  readonly hasChanges = hasChanges;

  readonly file = signal<File | null>(null);
  readonly report = signal<LeagueImportReport | null>(null);
  readonly sendInvites = signal(false);
  readonly previewing = signal(false);
  readonly importing = signal(false);
  readonly downloading = signal(false);
  readonly error = signal<string | null>(null);
  readonly imported = signal<LeagueImportReport | null>(null);

  downloadTemplate(): void {
    runAction(this.api.downloadImportTemplate(this.leagueId), {
      busy: this.downloading,
      error: this.error,
      failMessage: this.i18n.t('Could not download the template.'),
      onSuccess: (blob) => downloadBlob('hockeyspare-league-template.xlsx', blob),
    });
  }

  fileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;

    this.imported.set(null);
    this.report.set(null);
    this.file.set(file);

    if (file) {
      this.preview(file);
    }
  }

  /** Changing the invite box changes the preview's invite count, so ask again. */
  setSendInvites(checked: boolean): void {
    this.sendInvites.set(checked);
    const file = this.file();

    if (file && !this.importing()) {
      this.preview(file);
    }
  }

  runImport(): void {
    const file = this.file();

    if (!file || this.importing()) {
      return;
    }

    runAction(this.api.importSpreadsheet(this.leagueId, file, false, this.timeZone, this.i18n.lang(), this.sendInvites()), {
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

  private preview(file: File): void {
    runAction(this.api.importSpreadsheet(this.leagueId, file, true, this.timeZone, this.i18n.lang(), this.sendInvites()), {
      busy: this.previewing,
      error: this.error,
      failMessage: this.i18n.t('Could not read this file.'),
      onSuccess: (report) => this.report.set(report),
    });
  }
}
