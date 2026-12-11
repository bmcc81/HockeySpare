import { CommonModule } from '@angular/common';
import { Component, Input, OnInit, inject, signal } from '@angular/core';
import { LeagueAnnouncementDto } from '@hockeyspare/contracts';
import { I18nService } from '../../core/i18n/i18n.service';
import { LocalDatePipe, TranslatePipe } from '../../core/i18n/t.pipe';
import { LeaguesApiService } from '../../core/services/leagues-api.service';
import { AlertComponent } from '../../shared/ui/alert';
import { runAction } from '../../shared/utils/run-action';
import { trackById } from '../../shared/utils/track-by';

/**
 * A league's announcements. Everyone in the league reads them; league managers
 * also write, pin and delete them. A new post can be sent to the league's
 * people as an in-app notification (on by default) and as an email (off by
 * default). Posts also show on the league's public page when it is turned on.
 */
@Component({
  selector: 'app-league-announcements',
  standalone: true,
  imports: [CommonModule, AlertComponent, TranslatePipe, LocalDatePipe],
  templateUrl: './league-announcements.html',
})
export class LeagueAnnouncementsComponent implements OnInit {
  private readonly api = inject(LeaguesApiService);
  private readonly i18n = inject(I18nService);

  @Input({ required: true }) leagueId = '';
  @Input() canManage = false;

  readonly trackById = trackById;

  readonly items = signal<LeagueAnnouncementDto[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly title = signal('');
  readonly body = signal('');
  readonly pinned = signal(false);
  readonly notifyByApp = signal(true);
  readonly notifyByEmail = signal(false);
  readonly posting = signal(false);
  readonly busyId = signal<string | null>(null);
  readonly result = signal<{ app: number; email: number } | null>(null);

  ngOnInit(): void {
    this.reload();
  }

  get canPost(): boolean {
    return this.title().trim().length > 0 && this.body().trim().length > 0 && !this.posting();
  }

  post(): void {
    if (!this.canPost) {
      return;
    }

    this.result.set(null);

    runAction(
      this.api.createAnnouncement(this.leagueId, {
        title: this.title().trim(),
        body: this.body().trim(),
        pinned: this.pinned(),
        notifyByApp: this.notifyByApp(),
        notifyByEmail: this.notifyByEmail(),
      }),
      {
        busy: this.posting,
        error: this.error,
        failMessage: this.i18n.t('Could not post the announcement.'),
        onSuccess: (r) => {
          this.result.set(r.sent);
          this.title.set('');
          this.body.set('');
          this.pinned.set(false);
          this.reload();
        },
      },
    );
  }

  togglePin(item: LeagueAnnouncementDto): void {
    runAction(this.api.setAnnouncementPinned(this.leagueId, item.id, !item.pinned), {
      busy: this.busyId,
      id: item.id,
      error: this.error,
      failMessage: this.i18n.t('Could not update the announcement.'),
      onSuccess: () => this.reload(),
    });
  }

  remove(item: LeagueAnnouncementDto): void {
    if (!window.confirm(this.i18n.t('Delete this announcement?'))) {
      return;
    }

    runAction(this.api.deleteAnnouncement(this.leagueId, item.id), {
      busy: this.busyId,
      id: item.id,
      error: this.error,
      failMessage: this.i18n.t('Could not delete the announcement.'),
      onSuccess: () => this.reload(),
    });
  }

  private reload(): void {
    this.api.listAnnouncements(this.leagueId).subscribe({
      next: (items) => {
        this.items.set(items);
        this.loading.set(false);
      },
      error: () => {
        // The list is a nicety: a failure here must not hide the rest of the league page.
        this.loading.set(false);
      },
    });
  }
}
