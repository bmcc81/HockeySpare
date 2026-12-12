import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import {
  CreateLeagueAnnouncementInput,
  CreateLeagueAnnouncementResult,
  CreateLeagueGameInput,
  CreateLeagueDiscountCodeInput,
  CreateLeagueSuspensionInput,
  CreateLeagueInput,
  CreateLeagueTeamInput,
  LeagueAnnouncementDto,
  LeagueDto,
  LeagueRegistrationDto,
  AcceptLeaguePlayerWaiverInput,
  CreateLeagueOfficialInput,
  CreateLeagueQualificationInput,
  LeagueOfficialDto,
  LeagueQualificationDto,
  LeagueQualificationsOverviewDto,
  MyQualificationsDto,
  SetQualificationRecordInput,
  CreateLeagueSignupInput,
  LeaguePlayerWaiverOfferDto,
  LeagueWaiverOverviewDto,
  LeagueWaiverRemindResultDto,
  LeagueSignupOfferDto,
  LeagueSignupQuoteDto,
  LeagueSignupVerifyDto,
  LeagueTeamRegistrationDto,
  LeagueSuspensionDto,
  SaveLeagueRegistrationInput,
  TeamDto,
  TeamGameDto,
  AddLeagueTeamMemberInput,
  BulkAddLeagueTeamMembersResult,
  LeagueStandingRow,
  TeamMember,
} from '@hockeyspare/contracts';
import { Observable } from 'rxjs';
import { LeagueArenaDto } from '@hockeyspare/contracts';
import { PublicLeague } from '../../leagues/league-public/public-league';
import { LeagueImportReport } from '../../leagues/league-import/league-import-report';

@Injectable({
  providedIn: 'root',
})
export class LeaguesApiService {
  private readonly http = inject(HttpClient);

  list(): Observable<LeagueDto[]> {
    return this.http.get<LeagueDto[]>('/api/leagues');
  }

  create(input: CreateLeagueInput): Observable<LeagueDto> {
    return this.http.post<LeagueDto>('/api/leagues', input);
  }

  getById(id: string): Observable<LeagueDto> {
    return this.http.get<LeagueDto>(`/api/leagues/${id}`);
  }

  listTeams(leagueId: string): Observable<TeamDto[]> {
    return this.http.get<TeamDto[]>(`/api/leagues/${leagueId}/teams`);
  }

  addTeam(leagueId: string, input: CreateLeagueTeamInput): Observable<TeamDto> {
    return this.http.post<TeamDto>(`/api/leagues/${leagueId}/teams`, input);
  }

  /** Takes the team out of the league; `permanent` deletes it (only when no player has an account). */
  removeTeam(leagueId: string, teamId: string, permanent = false) {
    return this.http.delete<{ teamId: string; name: string; removed: boolean; deleted: boolean }>(
      `/api/leagues/${leagueId}/teams/${teamId}`,
      { params: permanent ? { permanent: 'true' } : {} },
    );
  }

  listGames(leagueId: string): Observable<TeamGameDto[]> {
    return this.http.get<TeamGameDto[]>(`/api/leagues/${leagueId}/games`);
  }

  getStandings(leagueId: string): Observable<LeagueStandingRow[]> {
    return this.http.get<LeagueStandingRow[]>(
      `/api/leagues/${leagueId}/standings`,
    );
  }

  addGame(
    leagueId: string,
    teamId: string,
    input: CreateLeagueGameInput,
  ): Observable<TeamGameDto> {
    return this.http.post<TeamGameDto>(
      `/api/leagues/${leagueId}/teams/${teamId}/games`,
      input,
    );
  }

  addArena(
    leagueId: string,
    payload: { name: string; address?: string | null },
  ) {
    return this.http.post<LeagueArenaDto>(
      `/api/leagues/${leagueId}/arenas`,
      payload,
    );
  }

  deleteArena(leagueId: string, arenaId: string) {
    return this.http.delete<void>(`/api/leagues/${leagueId}/arenas/${arenaId}`);
  }

  deleteGame(leagueId: string, teamId: string, gameId: string) {
    return this.http.delete<{ id: string; title: string; deleted: boolean }>(
      `/api/leagues/${leagueId}/teams/${teamId}/games/${gameId}`,
    );
  }

  addTeamMember(
    leagueId: string,
    teamId: string,
    input: AddLeagueTeamMemberInput,
  ) {
    return this.http.post<TeamMember>(
      `/api/leagues/${leagueId}/teams/${teamId}/members`,
      input,
    );
  }

  bulkAddTeamMembers(
    leagueId: string,
    teamId: string,
    members: AddLeagueTeamMemberInput[],
  ) {
    return this.http.post<BulkAddLeagueTeamMembersResult>(
      `/api/leagues/${leagueId}/teams/${teamId}/members/bulk`,
      { members },
    );
  }

  updateTeamMemberRole(
    leagueId: string,
    teamId: string,
    memberId: string,
    role: 'PLAYER' | 'CAPTAIN' | 'GENERAL_MANAGER',
  ) {
    return this.http.patch<TeamMember>(
      `/api/leagues/${leagueId}/teams/${teamId}/members/${memberId}/role`,
      { role },
    );
  }

  /** The public league page's data. No login; 404 unless the league turned it on. */
  getPublic(leagueId: string): Observable<PublicLeague> {
    return this.http.get<PublicLeague>(`/api/public/leagues/${leagueId}`);
  }

  setVisibility(leagueId: string, isPublic: boolean): Observable<{ id: string; isPublic: boolean }> {
    return this.http.patch<{ id: string; isPublic: boolean }>(`/api/leagues/${leagueId}/visibility`, { isPublic });
  }

  listSuspensions(leagueId: string): Observable<LeagueSuspensionDto[]> {
    return this.http.get<LeagueSuspensionDto[]>(`/api/leagues/${leagueId}/suspensions`);
  }

  createSuspension(leagueId: string, input: CreateLeagueSuspensionInput): Observable<{ id: string }> {
    return this.http.post<{ id: string }>(`/api/leagues/${leagueId}/suspensions`, input);
  }

  liftSuspension(leagueId: string, id: string): Observable<{ id: string }> {
    return this.http.patch<{ id: string }>(`/api/leagues/${leagueId}/suspensions/${id}/lift`, {});
  }

  deleteSuspension(leagueId: string, id: string): Observable<{ deleted: boolean }> {
    return this.http.delete<{ deleted: boolean }>(`/api/leagues/${leagueId}/suspensions/${id}`);
  }

  listAnnouncements(leagueId: string): Observable<LeagueAnnouncementDto[]> {
    return this.http.get<LeagueAnnouncementDto[]>(`/api/leagues/${leagueId}/announcements`);
  }

  createAnnouncement(leagueId: string, input: CreateLeagueAnnouncementInput): Observable<CreateLeagueAnnouncementResult> {
    return this.http.post<CreateLeagueAnnouncementResult>(`/api/leagues/${leagueId}/announcements`, input);
  }

  setAnnouncementPinned(leagueId: string, announcementId: string, pinned: boolean): Observable<{ id: string; pinned: boolean }> {
    return this.http.patch<{ id: string; pinned: boolean }>(`/api/leagues/${leagueId}/announcements/${announcementId}/pin`, { pinned });
  }

  deleteAnnouncement(leagueId: string, announcementId: string): Observable<{ deleted: boolean }> {
    return this.http.delete<{ deleted: boolean }>(`/api/leagues/${leagueId}/announcements/${announcementId}`);
  }

  downloadImportTemplate(leagueId: string): Observable<Blob> {
    return this.http.get(`/api/leagues/${leagueId}/import/template`, { responseType: 'blob' });
  }

  /** With `dryRun` the server only reports what it would do. */
  importSpreadsheet(
    leagueId: string,
    file: File,
    dryRun: boolean,
    timeZone: string,
    /** Language of the messages the server sends back. */
    lang: 'en' | 'fr' = 'en',
    sendInvites = false,
  ): Observable<LeagueImportReport> {
    const formData = new FormData();
    formData.append('file', file);

    return this.http.post<LeagueImportReport>(`/api/leagues/${leagueId}/import`, formData, {
      params: { dryRun: String(dryRun), timeZone, lang, sendInvites: String(sendInvites) },
    });
  }

  getRegistration(leagueId: string): Observable<LeagueRegistrationDto> {
    return this.http.get<LeagueRegistrationDto>(`/api/leagues/${leagueId}/registration`);
  }

  saveRegistration(leagueId: string, input: SaveLeagueRegistrationInput): Observable<LeagueRegistrationDto> {
    return this.http.put<LeagueRegistrationDto>(`/api/leagues/${leagueId}/registration`, input);
  }

  createDiscountCode(leagueId: string, input: CreateLeagueDiscountCodeInput): Observable<LeagueRegistrationDto> {
    return this.http.post<LeagueRegistrationDto>(`/api/leagues/${leagueId}/registration/codes`, input);
  }

  setDiscountCodeActive(leagueId: string, id: string, active: boolean): Observable<LeagueRegistrationDto> {
    return this.http.patch<LeagueRegistrationDto>(`/api/leagues/${leagueId}/registration/codes/${id}`, { active });
  }

  deleteDiscountCode(leagueId: string, id: string): Observable<LeagueRegistrationDto> {
    return this.http.delete<LeagueRegistrationDto>(`/api/leagues/${leagueId}/registration/codes/${id}`);
  }

  connectLeagueStripe(leagueId: string): Observable<{ url: string }> {
    return this.http.post<{ url: string }>(`/api/leagues/${leagueId}/registration/stripe/connect`, {});
  }

  refreshLeagueStripe(leagueId: string): Observable<LeagueRegistrationDto> {
    return this.http.post<LeagueRegistrationDto>(`/api/leagues/${leagueId}/registration/stripe/refresh`, {});
  }

  getSignup(leagueId: string): Observable<LeagueSignupOfferDto> {
    return this.http.get<LeagueSignupOfferDto>(`/api/leagues/${leagueId}/signup`);
  }

  quoteSignup(leagueId: string, code: string | null): Observable<LeagueSignupQuoteDto> {
    return this.http.post<LeagueSignupQuoteDto>(`/api/leagues/${leagueId}/signup/quote`, { code });
  }

  createSignup(leagueId: string, input: CreateLeagueSignupInput): Observable<LeagueTeamRegistrationDto> {
    return this.http.post<LeagueTeamRegistrationDto>(`/api/leagues/${leagueId}/signup`, input);
  }

  payRegistration(paymentId: string): Observable<{ url: string }> {
    return this.http.post<{ url: string }>(`/api/league-registrations/payments/${paymentId}/checkout`, {});
  }

  verifySignupPayment(sessionId: string): Observable<LeagueSignupVerifyDto> {
    return this.http.post<LeagueSignupVerifyDto>('/api/league-registrations/verify', { sessionId });
  }

  markRegistrationPaid(paymentId: string): Observable<LeagueTeamRegistrationDto> {
    return this.http.post<LeagueTeamRegistrationDto>(`/api/league-registrations/payments/${paymentId}/mark-paid`, {});
  }

  cancelRegistration(
    registrationId: string,
    refundDeposit: boolean,
  ): Observable<{ registration: LeagueTeamRegistrationDto; refunded: boolean; manualDepositPaid: boolean }> {
    return this.http.post<{ registration: LeagueTeamRegistrationDto; refunded: boolean; manualDepositPaid: boolean }>(
      `/api/league-registrations/${registrationId}/cancel`,
      { refundDeposit },
    );
  }

  getPlayerWaiver(leagueId: string): Observable<LeaguePlayerWaiverOfferDto> {
    return this.http.get<LeaguePlayerWaiverOfferDto>(`/api/leagues/${leagueId}/player-waiver`);
  }

  acceptPlayerWaiver(leagueId: string, input: AcceptLeaguePlayerWaiverInput): Observable<LeaguePlayerWaiverOfferDto> {
    return this.http.post<LeaguePlayerWaiverOfferDto>(`/api/leagues/${leagueId}/player-waiver`, input);
  }

  getWaiverOverview(leagueId: string): Observable<LeagueWaiverOverviewDto> {
    return this.http.get<LeagueWaiverOverviewDto>(`/api/leagues/${leagueId}/player-waivers`);
  }

  remindPlayers(leagueId: string): Observable<LeagueWaiverRemindResultDto> {
    return this.http.post<LeagueWaiverRemindResultDto>(`/api/leagues/${leagueId}/player-waivers/remind`, {});
  }

  getQualifications(leagueId: string): Observable<LeagueQualificationsOverviewDto> {
    return this.http.get<LeagueQualificationsOverviewDto>(`/api/leagues/${leagueId}/qualifications`);
  }

  getMyQualifications(leagueId: string): Observable<MyQualificationsDto> {
    return this.http.get<MyQualificationsDto>(`/api/leagues/${leagueId}/my-qualifications`);
  }

  createQualification(leagueId: string, input: CreateLeagueQualificationInput): Observable<LeagueQualificationDto> {
    return this.http.post<LeagueQualificationDto>(`/api/leagues/${leagueId}/qualifications`, input);
  }

  setQualificationRequired(leagueId: string, qualificationId: string, required: boolean): Observable<LeagueQualificationDto> {
    return this.http.patch<LeagueQualificationDto>(`/api/leagues/${leagueId}/qualifications/${qualificationId}`, { required });
  }

  deleteQualification(leagueId: string, qualificationId: string) {
    return this.http.delete<{ deleted: boolean }>(`/api/leagues/${leagueId}/qualifications/${qualificationId}`);
  }

  setQualificationRecord(leagueId: string, qualificationId: string, input: SetQualificationRecordInput) {
    return this.http.put<{ id: string; state: string }>(`/api/leagues/${leagueId}/qualifications/${qualificationId}/records`, input);
  }

  deleteQualificationRecord(leagueId: string, recordId: string) {
    return this.http.delete<{ deleted: boolean }>(`/api/leagues/${leagueId}/qualification-records/${recordId}`);
  }

  createOfficial(leagueId: string, input: CreateLeagueOfficialInput): Observable<LeagueOfficialDto> {
    return this.http.post<LeagueOfficialDto>(`/api/leagues/${leagueId}/officials`, input);
  }

  deleteOfficial(leagueId: string, officialId: string) {
    return this.http.delete<{ deleted: boolean }>(`/api/leagues/${leagueId}/officials/${officialId}`);
  }

  listRegistrations(leagueId: string): Observable<LeagueTeamRegistrationDto[]> {
    return this.http.get<LeagueTeamRegistrationDto[]>(`/api/leagues/${leagueId}/registrations`);
  }
}
