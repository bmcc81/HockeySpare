import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AdminTeamSummary } from '@hockeyspare/contracts';
import { TeamService } from '../../core/services/team';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { I18nService } from '../../core/i18n/i18n.service';
import { trackById } from '../../shared/utils/track-by';
import { apiErrorMessage } from '../../shared/utils/api-error';
import { AlertComponent } from '../../shared/ui/alert';

@Component({
  selector: 'app-all-teams',
  standalone: true,
  imports: [AlertComponent, CommonModule, TranslatePipe],
  templateUrl: './all-teams.html',
})
export class AllTeamsComponent implements OnInit {
  private readonly teamService = inject(TeamService);
  private readonly i18n = inject(I18nService);
  private readonly router = inject(Router);

  teams = signal<AdminTeamSummary[]>([]);
  loading = signal(false);
  error = signal<string | null>(null);
  search = signal('');

  filteredTeams(): AdminTeamSummary[] {
    const query = this.search().trim().toLowerCase();

    if (!query) {
      return this.teams();
    }

    return this.teams().filter(
      (team) =>
        team.name.toLowerCase().includes(query) ||
        (team.league?.name ?? '').toLowerCase().includes(query),
    );
  }

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);

    this.teamService.listAllTeamsForAdmin().subscribe({
      next: (teams) => {
        this.teams.set(teams);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(
          apiErrorMessage(err, this.i18n.t('Could not load teams.')),
        );
        this.loading.set(false);
      },
    });
  }

  setSearch(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.search.set(input.value);
  }

  manageTeam(team: AdminTeamSummary): void {
    this.router.navigate(['/my-team'], {
      queryParams: { teamId: team.id },
    });
  }

  readonly trackById = trackById;
}
