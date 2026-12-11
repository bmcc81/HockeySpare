import { Injectable, computed, inject, signal } from '@angular/core';
import {
  FileStorageStatus,
  ScoresheetOcrStatus,
  Tournament,
  TournamentCoOrganizer,
  TournamentPaymentRow,
  TournamentPaymentsStatus,
  TournamentReferee,
  TournamentRegistration,
} from '@hockeyspare/contracts';
import { AuthStateService } from '../../auth/auth-state.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { TournamentsApiService } from '../../core/services/tournaments-api.service';

/**
 * Shared state for the organizer page (`/tournaments/:id/manage`).
 *
 * The page is split into section components (referees, teams, brackets,
 * payments, ...). Anything more than one section needs lives here: the
 * tournament itself, the lists loaded for organizers, and who may manage it.
 *
 * Provided by `TournamentManageComponent` (not root), so each visit to the
 * page gets a fresh instance and nothing leaks between tournaments.
 *
 * Sections read the signals and call `reload()` after they change something.
 * They keep their own form and "saving / error" state.
 */
@Injectable()
export class TournamentStateService {
  private readonly api = inject(TournamentsApiService);
  private readonly authState = inject(AuthStateService);
  private readonly i18n = inject(I18nService);

  /** Set once by the page via `init()`. */
  tournamentId = '';

  readonly tournament = signal<Tournament | null>(null);

  /**
   * The tournament as of the last `reload()`. Unlike `tournament`, it is not
   * touched when a section swaps in an updated copy (a logo upload, saving the
   * details), so forms can refill from it without losing unsaved edits.
   */
  readonly loaded = signal<Tournament | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  // Organizer-only data. Empty until `reload()` finds the user may manage.
  readonly registrations = signal<TournamentRegistration[]>([]);
  readonly referees = signal<TournamentReferee[]>([]);
  readonly payments = signal<TournamentPaymentRow[]>([]);
  readonly paymentsStatus = signal<TournamentPaymentsStatus | null>(null);
  readonly paymentsStatusLoading = signal(false);
  readonly coOrganizers = signal<TournamentCoOrganizer[]>([]);
  readonly fileStorageStatus = signal<FileStorageStatus | null>(null);
  readonly scoresheetOcrStatus = signal<ScoresheetOcrStatus | null>(null);

  private readonly coOrganizerUserIds = computed(() =>
    this.coOrganizers().map((c) => c.user.id),
  );

  /** Creator, admin, or co-organizer: may edit everything on the page. */
  readonly isOwner = computed(() => {
    const userId = this.authState.user()?.id;
    if (!userId) {
      return false;
    }

    return (
      this.authState.isAdmin() ||
      this.tournament()?.createdById === userId ||
      this.coOrganizerUserIds().includes(userId)
    );
  });

  /** Only the creator (or an admin) may invite or remove co-organizers. */
  readonly isPrimaryOwner = computed(() => {
    const userId = this.authState.user()?.id;
    if (!userId) {
      return false;
    }

    return this.authState.isAdmin() || this.tournament()?.createdById === userId;
  });

  init(tournamentId: string): void {
    this.tournamentId = tournamentId;
  }

  /** Loads the tournament, then the organizer-only lists. */
  reload(): void {
    // Only the first load swaps the page for a spinner. Later reloads refresh
    // the data in place, so open panels (an expanded roster, a half-filled
    // form) are not torn down and the page does not jump back to the top.
    this.loading.set(this.tournament() === null);
    this.error.set(null);

    this.api.getPublic(this.tournamentId).subscribe({
      next: (tournament) => {
        this.tournament.set(tournament);
        this.loaded.set(tournament);
        this.loading.set(false);

        if (this.isOwner()) {
          this.loadOwnerData();
          this.refreshCoOrganizers();
        } else if (this.authState.user()?.id) {
          // Not the creator, but might be a co-organizer. The list is itself
          // owner-gated, so a 403 just means "not authorized".
          this.refreshCoOrganizers(true);
        }
      },
      error: () => {
        this.error.set(this.i18n.t('Could not load this tournament.'));
        this.loading.set(false);
      },
    });
  }

  refreshCoOrganizers(probingAccess = false): void {
    this.api.listCoOrganizers(this.tournamentId).subscribe({
      next: (coOrganizers) => {
        this.coOrganizers.set(coOrganizers);

        if (probingAccess && this.isOwner()) {
          this.loadOwnerData();
        }
      },
      error: () => this.coOrganizers.set([]),
    });
  }

  refreshRegistrations(): void {
    this.api.listRegistrations(this.tournamentId).subscribe({
      next: (registrations) => this.registrations.set(registrations),
      error: () => this.registrations.set([]),
    });
  }

  refreshReferees(): void {
    this.api.listReferees(this.tournamentId).subscribe({
      next: (referees) => this.referees.set(referees),
      error: () => this.referees.set([]),
    });
  }

  refreshPayments(): void {
    this.api.listPayments(this.tournamentId).subscribe({
      next: (payments) => this.payments.set(payments),
      error: () => this.payments.set([]),
    });
  }

  refreshPaymentsStatus(): void {
    this.paymentsStatusLoading.set(true);

    this.api.getPaymentsStatus(this.tournamentId).subscribe({
      next: (status) => {
        this.paymentsStatus.set(status);
        this.paymentsStatusLoading.set(false);
      },
      error: () => {
        this.paymentsStatus.set(null);
        this.paymentsStatusLoading.set(false);
      },
    });
  }

  /** The lists only organizers can read. */
  private loadOwnerData(): void {
    this.refreshRegistrations();
    this.refreshPaymentsStatus();
    this.refreshPayments();
    this.refreshReferees();

    this.api.getFileStorageStatus(this.tournamentId).subscribe({
      next: (status) => this.fileStorageStatus.set(status),
      error: () => this.fileStorageStatus.set(null),
    });

    this.api.getScoresheetOcrStatus(this.tournamentId).subscribe({
      next: (status) => this.scoresheetOcrStatus.set(status),
      error: () => this.scoresheetOcrStatus.set(null),
    });
  }
}
