import { Component, computed, inject } from '@angular/core';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { downloadCsv } from '../../shared/utils/csv';
import { TournamentStateService } from '../tournament-manage/tournament-state.service';

/** CSV downloads of registrations, teams and payments, from the shared tournament state. */
@Component({
  selector: 'app-tournament-manage-reports',
  standalone: true,
  imports: [TranslatePipe],
  templateUrl: './tournament-manage-reports.html',
})
export class TournamentManageReportsComponent {
  private readonly state = inject(TournamentStateService);

  readonly registrations = this.state.registrations;
  readonly payments = this.state.payments;
  readonly teams = computed(() => this.state.tournament()?.teams ?? []);

  exportRegistrations(): void {
    const header = [
      'Team Name',
      'Division',
      'Contact Name',
      'Contact Email',
      'Contact Phone',
      'Status',
      'Paid',
      'Submitted',
    ];

    const rows = this.registrations().map((r) => [
      r.teamName,
      r.division ?? '',
      r.contactName,
      r.contactEmail,
      r.contactPhone ?? '',
      r.status,
      r.paid ? 'Yes' : 'No',
      r.createdAt,
    ]);

    downloadCsv(`registrations-${this.state.tournamentId}.csv`, header, rows);
  }

  exportTeams(): void {
    const header = ['Team Name', 'Division', 'Coach', 'Player Count'];

    const rows = this.teams().map((t) => [
      t.name,
      t.division ?? '',
      t.coachName ?? '',
      String(t.players.length),
    ]);

    downloadCsv(`teams-${this.state.tournamentId}.csv`, header, rows);
  }

  exportPayments(): void {
    const header = ['Team Name', 'Contact Email', 'Amount', 'Currency', 'Status', 'Date'];

    const rows = this.payments().map((p) => [
      p.registration.teamName,
      p.registration.contactEmail,
      (p.amountCents / 100).toFixed(2),
      p.currency.toUpperCase(),
      p.status,
      p.createdAt,
    ]);

    downloadCsv(`payments-${this.state.tournamentId}.csv`, header, rows);
  }
}
