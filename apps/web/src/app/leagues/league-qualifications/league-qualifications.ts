import { CommonModule } from '@angular/common';
import { Component, Input, OnInit, computed, inject, signal } from '@angular/core';
import {
  LeagueQualificationDto,
  LeagueQualificationsOverviewDto,
  QualificationAppliesTo,
  QualificationCellDto,
  QualificationPersonDto,
  QualificationState,
} from '@hockeyspare/contracts';
import { I18nService } from '../../core/i18n/i18n.service';
import { LocalDatePipe, TranslatePipe } from '../../core/i18n/t.pipe';
import { LeaguesApiService } from '../../core/services/leagues-api.service';
import { AlertComponent } from '../../shared/ui/alert';
import { apiErrorMessage } from '../../shared/utils/api-error';
import { runAction } from '../../shared/utils/run-action';
import { trackById } from '../../shared/utils/track-by';

type Editing = { kind: 'PLAYER' | 'OFFICIAL'; personId: string; qualificationId: string } | null;

/**
 * League managers: what the league tracks (certifications for players and officials), and who
 * holds each one, with dates. A required player qualification warns in the lineup picker.
 */
@Component({
  selector: 'app-league-qualifications',
  standalone: true,
  imports: [CommonModule, AlertComponent, TranslatePipe, LocalDatePipe],
  templateUrl: './league-qualifications.html',
})
export class LeagueQualificationsComponent implements OnInit {
  private readonly api = inject(LeaguesApiService);
  private readonly i18n = inject(I18nService);

  @Input({ required: true }) leagueId = '';

  readonly trackById = trackById;
  readonly trackByCell = (_: number, c: QualificationCellDto) => c.qualificationId;
  readonly trackByTeam = (_: number, t: { teamId: string }) => t.teamId;

  readonly view = signal<LeagueQualificationsOverviewDto | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly busy = signal(false);
  readonly busyId = signal<string | null>(null);

  readonly newName = signal('');
  readonly newAppliesTo = signal<QualificationAppliesTo>('PLAYER');
  readonly newRequired = signal(false);

  readonly officialName = signal('');
  readonly officialEmail = signal('');
  readonly officialKind = signal('');

  readonly editing = signal<Editing>(null);
  readonly grantedOn = signal('');
  readonly expiresOn = signal('');
  readonly note = signal('');

  readonly qualifications = computed(() => this.view()?.qualifications ?? []);
  readonly playerQualifications = computed(() => this.qualifications().filter((q) => q.appliesTo === 'PLAYER'));
  readonly officialQualifications = computed(() => this.qualifications().filter((q) => q.appliesTo === 'OFFICIAL'));

  ngOnInit(): void {
    this.reload();
  }

  reload(): void {
    this.api.getQualifications(this.leagueId).subscribe({
      next: (v) => {
        this.view.set(v);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(apiErrorMessage(err, this.i18n.t('Could not load the qualifications.')));
        this.loading.set(false);
      },
    });
  }

  stateLabel(state: QualificationState): string {
    return this.i18n.t(
      { VALID: 'Valid', EXPIRING: 'Expiring soon', EXPIRED: 'Expired', MISSING: 'Missing' }[state],
    );
  }

  stateClass(state: QualificationState): string {
    return { VALID: 'text-bg-success', EXPIRING: 'text-bg-warning', EXPIRED: 'text-bg-danger', MISSING: 'text-bg-secondary' }[state];
  }

  addQualification(): void {
    const name = this.newName().trim();
    if (!name) return;
    runAction(
      this.api.createQualification(this.leagueId, {
        name,
        appliesTo: this.newAppliesTo(),
        required: this.newAppliesTo() === 'PLAYER' && this.newRequired(),
      }),
      {
        busy: this.busy,
        error: this.error,
        failMessage: this.i18n.t('Could not add the qualification.'),
        onSuccess: () => {
          this.newName.set('');
          this.newRequired.set(false);
          this.reload();
        },
      },
    );
  }

  toggleRequired(q: LeagueQualificationDto): void {
    runAction(this.api.setQualificationRequired(this.leagueId, q.id, !q.required), {
      busy: this.busyId,
      id: q.id,
      error: this.error,
      failMessage: this.i18n.t('Could not change the qualification.'),
      onSuccess: () => this.reload(),
    });
  }

  removeQualification(q: LeagueQualificationDto): void {
    if (!window.confirm(this.i18n.t('Delete "{name}"? Everyone\'s record of it is erased too.', { name: q.name }))) return;
    runAction(this.api.deleteQualification(this.leagueId, q.id), {
      busy: this.busyId,
      id: q.id,
      error: this.error,
      failMessage: this.i18n.t('Could not delete the qualification.'),
      onSuccess: () => this.reload(),
    });
  }

  addOfficial(): void {
    const name = this.officialName().trim();
    if (!name) return;
    runAction(
      this.api.createOfficial(this.leagueId, {
        name,
        email: this.officialEmail().trim() || null,
        kind: this.officialKind().trim() || null,
      }),
      {
        busy: this.busy,
        error: this.error,
        failMessage: this.i18n.t('Could not add the official.'),
        onSuccess: () => {
          this.officialName.set('');
          this.officialEmail.set('');
          this.officialKind.set('');
          this.reload();
        },
      },
    );
  }

  removeOfficial(p: QualificationPersonDto): void {
    if (!window.confirm(this.i18n.t('Remove "{name}" and their records?', { name: p.name }))) return;
    runAction(this.api.deleteOfficial(this.leagueId, p.id), {
      busy: this.busyId,
      id: p.id,
      error: this.error,
      failMessage: this.i18n.t('Could not remove the official.'),
      onSuccess: () => this.reload(),
    });
  }

  isEditing(kind: 'PLAYER' | 'OFFICIAL', personId: string, qualificationId: string): boolean {
    const e = this.editing();
    return !!e && e.kind === kind && e.personId === personId && e.qualificationId === qualificationId;
  }

  edit(kind: 'PLAYER' | 'OFFICIAL', personId: string, cell: QualificationCellDto): void {
    this.editing.set({ kind, personId, qualificationId: cell.qualificationId });
    this.grantedOn.set(cell.grantedOn ?? '');
    this.expiresOn.set(cell.expiresOn ?? '');
    this.note.set(cell.note ?? '');
    this.error.set(null);
  }

  cancelEdit(): void {
    this.editing.set(null);
  }

  saveRecord(): void {
    const e = this.editing();
    if (!e) return;
    runAction(
      this.api.setQualificationRecord(this.leagueId, e.qualificationId, {
        ...(e.kind === 'PLAYER' ? { memberId: e.personId } : { officialId: e.personId }),
        grantedOn: this.grantedOn() || null,
        expiresOn: this.expiresOn() || null,
        note: this.note().trim() || null,
      }),
      {
        busy: this.busy,
        error: this.error,
        failMessage: this.i18n.t('Could not save.'),
        onSuccess: () => {
          this.editing.set(null);
          this.reload();
        },
      },
    );
  }

  clearRecord(cell: QualificationCellDto): void {
    if (!cell.recordId) return;
    runAction(this.api.deleteQualificationRecord(this.leagueId, cell.recordId), {
      busy: this.busyId,
      id: cell.recordId,
      error: this.error,
      failMessage: this.i18n.t('Could not clear the record.'),
      onSuccess: () => {
        this.editing.set(null);
        this.reload();
      },
    });
  }

  qualificationName(id: string): string {
    return this.qualifications().find((q) => q.id === id)?.name ?? '';
  }
}
