import { CommonModule } from '@angular/common';
import { Component, Input, inject, signal } from '@angular/core';
import { TournamentAuditLogEntry } from '@hockeyspare/contracts';
import { TournamentsApiService } from '../../core/services/tournaments-api.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe, LocalDatePipe } from '../../core/i18n/t.pipe';
import { trackById } from '../../shared/utils/track-by';
import { StateMessageComponent } from '../../shared/ui/state-message';

/** Plain-language names for the audit log's action codes (translated when shown). */
const AUDIT_ACTION_LABELS: Record<string, string> = {
  ANNOUNCEMENT_DELETED: 'Announcement removed',
  ANNOUNCEMENT_POSTED: 'Announcement posted',
  API_KEY_CREATED: 'API key created',
  API_KEY_REVOKED: 'API key revoked',
  BRACKET_CREATED: 'Bracket created',
  BRACKET_DELETED: 'Bracket removed',
  CO_ORGANIZER_ADDED: 'Co-organizer added',
  CO_ORGANIZER_REMOVED: 'Co-organizer removed',
  FINAL_TEAMS_CLEARED: 'Final reset (semi-final changed)',
  GAME_ADDED: 'Game added',
  GAME_DELETED: 'Game deleted',
  GAME_SCORE_UPDATED: 'Score updated',
  GAME_TEAMS_SET: 'Teams set',
  INFO_LISTING_ADDED: 'Listing added',
  INFO_LISTING_REMOVED: 'Listing removed',
  INFO_LISTING_UPDATED: 'Listing updated',
  LOGO_UPLOADED: 'Logo uploaded',
  LOST_FOUND_ITEM_ADDED: 'Lost & found item added',
  LOST_FOUND_ITEM_REMOVED: 'Lost & found item removed',
  LOST_FOUND_ITEM_UPDATED: 'Lost & found item updated',
  MEDIA_ADDED: 'Photo added',
  MEDIA_DELETED: 'Photo removed',
  REFEREE_ADDED: 'Referee added',
  REFEREE_ASSIGNED: 'Referee assigned',
  REFEREE_REMOVED: 'Referee removed',
  REFEREE_UNASSIGNED: 'Referee unassigned',
  REGISTRATION_DELETED: 'Registration removed',
  REGISTRATION_STATUS_CHANGED: 'Registration status changed',
  RULEBOOK_UPLOADED: 'Rulebook uploaded',
  SCORESHEET_SCANNED: 'Scoresheet scanned',
  SPONSOR_ADDED: 'Sponsor added',
  SPREADSHEET_IMPORTED: 'Spreadsheet imported',
  SPONSOR_DELETED: 'Sponsor removed',
  SPONSOR_UPDATED: 'Sponsor updated',
  TEAM_ADDED: 'Team added',
  TEAM_DELETED: 'Team removed',
  TEAM_UPDATED: 'Team updated',
  TOURNAMENT_UPDATED: 'Tournament details updated',
  VENUE_ADDED: 'Venue added',
  VENUE_DELETED: 'Venue removed',
  VENUE_UPDATED: 'Venue updated',
  VOLUNTEER_ADDED: 'Volunteer added',
  VOLUNTEER_REMOVED: 'Volunteer removed',
  VOLUNTEER_SHIFT_ADDED: 'Volunteer shift added',
  VOLUNTEER_SHIFT_REMOVED: 'Volunteer shift removed',
  VOLUNTEER_SHIFT_UPDATED: 'Volunteer shift updated',
  WEATHER_ALERT_POSTED: 'Weather alert posted',
  WEBHOOK_ADDED: 'Webhook added',
  WEBHOOK_REMOVED: 'Webhook removed',
};

/** Owner-only, collapsible log of every change made to a tournament. Loads lazily on first open. */
@Component({
  selector: 'app-tournament-manage-audit-log',
  standalone: true,
  imports: [CommonModule, TranslatePipe, LocalDatePipe, StateMessageComponent],
  templateUrl: './tournament-manage-audit-log.html',
})
export class TournamentManageAuditLogComponent {
  private readonly tournamentsApi = inject(TournamentsApiService);
  private readonly i18n = inject(I18nService);

  @Input({ required: true }) tournamentId!: string;

  readonly trackById = trackById;

  log = signal<TournamentAuditLogEntry[]>([]);
  showLog = signal(false);
  loading = signal(false);
  filter = signal('');

  toggle(): void {
    this.showLog.set(!this.showLog());

    if (this.showLog() && this.log().length === 0) {
      this.loading.set(true);

      this.tournamentsApi.listAuditLog(this.tournamentId).subscribe({
        next: (entries) => {
          this.log.set(entries);
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
        },
      });
    }
  }

  /** Who made a change: their name, else their email, else "System". */
  auditWho(entry: TournamentAuditLogEntry): string {
    const user = entry.user;

    if (!user) {
      return this.i18n.t('System');
    }

    const name = `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim();

    return name || user.email || this.i18n.t('Unknown');
  }

  /** The audit action as readable text in the current language. */
  actionLabel(action: string): string {
    const label = AUDIT_ACTION_LABELS[action];
    return label ? this.i18n.t(label) : action;
  }

  /** The log narrowed by a search box: matches who, action or detail (e.g. "A3" or a name). */
  filtered(): TournamentAuditLogEntry[] {
    const query = this.filter().trim().toLowerCase();

    if (!query) {
      return this.log();
    }

    return this.log().filter((entry) =>
      [
        this.auditWho(entry),
        entry.user?.email ?? '',
        entry.action,
        this.actionLabel(entry.action),
        entry.detail ?? '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(query),
    );
  }

  setFilter(event: Event): void {
    this.filter.set((event.target as HTMLInputElement).value);
  }
}
