import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { GameLineupDto } from '@hockeyspare/contracts';
import { Observable } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class LineupsApiService {
  private readonly http = inject(HttpClient);

  private url(gameId: string, teamId: string): string {
    return `/api/lineups/games/${gameId}/teams/${teamId}`;
  }

  get(gameId: string, teamId: string): Observable<GameLineupDto> {
    return this.http.get<GameLineupDto>(this.url(gameId, teamId));
  }

  save(gameId: string, teamId: string, memberIds: string[]): Observable<GameLineupDto> {
    return this.http.put<GameLineupDto>(this.url(gameId, teamId), { memberIds });
  }

  confirm(gameId: string, teamId: string): Observable<GameLineupDto> {
    return this.http.post<GameLineupDto>(`${this.url(gameId, teamId)}/confirm`, {});
  }

  reopen(gameId: string, teamId: string): Observable<GameLineupDto> {
    return this.http.delete<GameLineupDto>(`${this.url(gameId, teamId)}/confirm`);
  }
}
